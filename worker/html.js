/* =====================================================================
   OddBox – building the web page
   ---------------------------------------------------------------------
   The page itself is index.html. Before sending it, the Worker:
     • puts the products, reviews and settings from the database straight
       into the page (no extra loading step, works on slow phones)
     • fills in the title and link-preview tags – for /p/<product> links
       with that product's own name, text and photo
     • adds a one-time code (nonce) to the page's own scripts, so the
       browser refuses any script that isn't ours.
   ===================================================================== */

export function makeNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode.apply(null, bytes)).replace(/=+$/, "");
}

/** JSON that is safe to place inside a <script> tag. */
export function scriptJson(value) {
  return JSON.stringify(value == null ? null : value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

const TURNSTILE = "https://challenges.cloudflare.com";

/** turnstile: allow Cloudflare's "are you human" check (only when the review form is on). */
export function pageCsp(nonce, turnstile) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'` + (turnstile ? " " + TURNSTILE : ""),
    turnstile ? "frame-src " + TURNSTILE : "frame-src 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "img-src 'self' data: blob:", // blob: = preview of a photo chosen in the review form
    "media-src 'self'",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests"
  ].join("; ");
}

/** "bike.jpg" → https://oddboxjo.com/images/products/bike.jpg · "media/x.jpg" → https://oddboxjo.com/media/x.jpg */
export function absoluteUrl(origin, ref, folder) {
  ref = String(ref || "").replace(/^\.?\/+/, "");
  if (!ref) return "";
  if (/^https:\/\//i.test(ref)) return ref;
  return origin + "/" + (ref.includes("/") ? ref : folder + ref);
}

function pickLanguage(settings, requested) {
  const langs = (settings && Array.isArray(settings.languages) && settings.languages.length) ? settings.languages : ["en"];
  if (langs.includes(requested)) return requested;
  return langs.includes(settings && settings.defaultLanguage) ? settings.defaultLanguage : langs[0];
}

function textsFor(settings, lang) {
  const all = (settings && settings.text) || {};
  return Object.assign({}, all.en || {}, all[lang] || {});
}

const local = (item, field, lang) => (lang === "ar" ? item[field + "Ar"] || item[field] : item[field] || item[field + "Ar"]) || "";

function escapeHtml(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
}

function productData(product, meta, origin) {
  const badges = product.badges || [];
  const availability = badges.includes("sold-out") ? "OutOfStock" :
    badges.includes("coming-soon") ? "PreOrder" : "InStock";
  const price = String(product.price ?? "").trim();
  const single = /^\d+(?:\.\d+)?$/.test(price);
  const range = /^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)$/.exec(price);
  const offer = { priceCurrency: "JOD", availability: "https://schema.org/" + availability, url: meta.url };
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: local(product, "name", meta.lang),
    description: local(product, "description", meta.lang) || meta.description,
    image: (product.images || []).map((image) => absoluteUrl(origin, image, "images/products/")).filter(Boolean),
    url: meta.url,
    offers: single ? { "@type": "Offer", ...offer, price } :
      range ? { "@type": "AggregateOffer", ...offer, lowPrice: range[1], highPrice: range[2] } : undefined
  };
}

function shorten(s, max) {
  s = String(s || "").replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1).replace(/\s+\S*$/, "") + "…" : s;
}

/**
 * Render index.html.
 *   data       – result of publicData() (or null when the database isn't set up)
 *   product    – a product for /p/<id> pages (optional)
 *   reviewForm – { siteKey } when customers may write reviews (optional)
 */
export async function renderPage(env, request, data, product, reviewForm) {
  const url = new URL(request.url);
  const origin = url.origin;
  const page = await env.ASSETS.fetch(new Request(origin + "/", { headers: { Accept: "text/html" } }));
  if (!page.ok) return page;

  const nonce = makeNonce();
  const useDb = !!(data && data.initialized);
  const storedSettings = useDb ? data.settings : null;
  const settings = storedSettings && (!storedSettings.shopName || storedSettings.shopName === "OddBox")
    ? { ...storedSettings, shopName: "OddBox JO" }
    : storedSettings;

  // Titles and link previews (only when the database is in use; otherwise index.html's own tags stay).
  let meta = null;
  if (useDb) {
    const lang = pickLanguage(settings, url.searchParams.get("lang"));
    const T = textsFor(settings, lang);
    const shop = (settings && settings.shopName) || "OddBox";
    const defaultImage = absoluteUrl(origin, settings && settings.ogImage, "images/") || origin + "/images/og-image.png";
    const langSuffix = lang !== pickLanguage(settings, "") ? "?lang=" + lang : "";
    if (product) {
      const name = local(product, "name", lang);
      meta = {
        lang,
        title: name + " – " + shop,
        description: shorten(local(product, "shortDescription", lang) || local(product, "description", lang) || T.tagline, 200),
        image: absoluteUrl(origin, (product.images || [])[0], "images/products/") || defaultImage,
        url: origin + "/p/" + encodeURIComponent(product.id) + langSuffix
      };
    } else {
      meta = {
        lang,
        title: T.tagline ? shop + " – " + T.tagline : shop,
        description: shorten(T.metaDescription || (lang === "ar"
          ? "اودد بوكس (" + shop + ") متجر إلكتروني في الأردن للألعاب والمنتجات الرائجة. " + (T.heroLine || "")
          : shop + " is an online shop in Jordan for toys, games and trending finds. " + (T.heroLine || "")), 200),
        image: defaultImage,
        url: origin + "/" + langSuffix
      };
    }
    meta.siteName = shop;
  }

  const setContent = (value) => ({ element(el) { if (value) el.setAttribute("content", value); } });

  let rewriter = new HTMLRewriter()
    .on("script", {
      element(el) {
        const src = el.getAttribute("src");
        if (!src) { el.setAttribute("nonce", nonce); return; }
        if (!useDb) return;
        if (src === "data/products.js" || src === "data/reviews.js") el.remove();
        else if (src === "data/config.js") {
          el.after(
            `<script nonce="${nonce}">window.ODDBOX_SETTINGS=${scriptJson(storedSettings)};` +
            `window.ODDBOX_DATA=${scriptJson({ products: data.products, reviews: data.reviews })};` +
            `window.ODDBOX_REVIEW_FORM=${scriptJson(reviewForm || null)};</script>`,
            { html: true }
          );
        }
      }
    });

  if (useDb) {
    rewriter = rewriter
      .on("head", { element(el) { el.prepend('<base href="/">', { html: true }); } })
      .on("#hero-line", { element(el) { el.setAttribute("hidden", ""); } });
  }

  if (meta) {
    rewriter = rewriter
      .on("html", { element(el) { el.setAttribute("lang", meta.lang); el.setAttribute("dir", meta.lang === "ar" ? "rtl" : "ltr"); } })
      .on("title", { element(el) { el.setInnerContent(meta.title); } })
      .on('meta[name="description"]', setContent(meta.description))
      .on('meta[property="og:site_name"]', setContent(meta.siteName))
      .on('meta[property="og:title"]', setContent(meta.title))
      .on('meta[property="og:description"]', setContent(meta.description))
      .on('meta[property="og:url"]', setContent(meta.url))
      .on('meta[property="og:image"]', setContent(meta.image))
      .on('meta[name="twitter:title"]', setContent(meta.title))
      .on('meta[name="twitter:description"]', setContent(meta.description))
      .on('meta[name="twitter:image"]', setContent(meta.image))
      .on('link[rel="canonical"]', { element(el) { el.setAttribute("href", meta.url); } });
    // Product photos aren't 1200×630 – let the apps measure them.
    if (product) {
      const details = productData(product, meta, origin);
      rewriter = rewriter
        .on("head", { element(el) {
          el.append(`<script type="application/ld+json" nonce="${nonce}">${scriptJson(details)}</script>`, { html: true });
        } })
        .on("main", { element(el) {
          const price = String(product.price ?? "").trim();
          const description = escapeHtml(details.description).replace(/\r?\n/g, "<br>");
          const intro = `<section class="section" id="server-product"><h1>${escapeHtml(details.name)}</h1>` +
            `<p>${description}</p>` + (price ? `<p>${escapeHtml(price)} JOD</p>` : "") +
            `<a href="/">${meta.lang === "ar" ? "كل المنتجات" : "Browse all products"}</a></section>`;
          el.prepend(intro, { html: true });
        } });
    } else {
      const jordanBrand = meta.siteName === "OddBox JO";
      const website = {
        "@context": "https://schema.org",
        "@type": "WebSite",
        url: origin + "/",
        name: meta.siteName,
        alternateName: jordanBrand ? ["اودد بوكس", "Odd Box JO", "OddBox"] : undefined,
        publisher: jordanBrand ? { "@id": origin + "/#organization" } : undefined
      };
      const organization = {
        "@context": "https://schema.org",
        "@type": "OnlineStore",
        "@id": origin + "/#organization",
        name: "OddBox JO",
        alternateName: "اودد بوكس",
        url: origin + "/",
        description: meta.lang === "ar"
          ? "متجر إلكتروني للألعاب والمنتجات الرائجة في الأردن."
          : "An online store for toys, games and trending products in Jordan.",
        areaServed: { "@type": "Country", name: "Jordan" },
        sameAs: ["https://www.instagram.com/oddbox.jo/", "https://www.facebook.com/61593908042480/"]
      };
      rewriter = rewriter
        .on("head", { element(el) {
          el.append(`<script type="application/ld+json" nonce="${nonce}">${scriptJson(website)}</script>`, { html: true });
          if (jordanBrand) {
            el.append(`<script type="application/ld+json" nonce="${nonce}">${scriptJson(organization)}</script>`, { html: true });
          }
        } })
        .on("#hero-title", { element(el) { el.setInnerContent(textsFor(settings, meta.lang).tagline || meta.siteName); } });
    }
    const languages = (settings?.languages || []).filter((lang) => lang === "en" || lang === "ar");
    if (languages.length > 1) {
      const base = new URL(meta.url);
      const defaultLanguage = pickLanguage(settings, "");
      rewriter = rewriter.on("head", { element(el) {
        for (const lang of languages) {
          base.search = lang === defaultLanguage ? "" : "?lang=" + lang;
          el.append(`<link rel="alternate" hreflang="${lang}" href="${escapeHtml(base.href)}">`, { html: true });
        }
      } });
    }
    rewriter = rewriter.on("#product-grid", { element(el) {
      const suffix = new URL(meta.url).search;
      const links = data.products.map((item) => {
        const href = "/p/" + encodeURIComponent(item.id) + suffix;
        return `<li><a href="${escapeHtml(href)}">${escapeHtml(local(item, "name", meta.lang))}</a></li>`;
      });
      el.setInnerContent(links.join(""), { html: true });
    } });
  }

  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-cache",
    "Content-Security-Policy": pageCsp(nonce, !!(useDb && reviewForm))
  });
  return rewriter.transform(new Response(page.body, { status: 200, headers }));
}

/** Simple page for "not signed in / not allowed" on /admin. */
export function adminBlockedPage(status, reason) {
  const messages = {
    "not-configured": "The admin page isn’t switched on yet. Finish the setup steps in the README (Cloudflare Access and the three Worker secrets).",
    "not-allowed": "This email address isn’t allowed to manage the shop.",
    "not-signed-in": "Please sign in first."
  };
  const msg = messages[reason] || "Please sign in again.";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>OddBox admin</title><link rel="stylesheet" href="/admin/admin.css"></head>` +
    `<body class="blocked"><main class="blocked-card"><h1>OddBox admin</h1><p>${msg}</p>` +
    `<p><a class="btn" href="/cdn-cgi/access/logout">Sign out</a> <a class="btn btn-ghost" href="/">Go to the shop</a></p></main></body></html>`;
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    }
  });
}
