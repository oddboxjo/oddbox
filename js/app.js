/* =====================================================================
   OddBox – website logic (plain JavaScript, no build step)
   ---------------------------------------------------------------------
   You normally DON'T need to edit this file.
   On oddboxjo.com, products, reviews and texts come from the admin page
   (oddboxjo.com/admin) – the server puts them into the page.
   Without the server (opening index.html from a folder) the files are used:
     • products  → data/products.js
     • reviews   → data/reviews.js
     • texts, contact details, FAQ, languages → data/config.js
     • colours   → css/style.css (section 1)

   Contents
     1. Setup & small helpers
     2. Language (English / Arabic)
     3. Data – read and clean products & reviews
     4. Links – Instagram, WhatsApp, share links
     5. Shared UI pieces – stars, badges, icons
     6. Render – header, hero, trust bar
     7. Render – products & category filters
     8. Render – reviews
     9. Render – how to order, FAQ, footer, sample banner
    10. Popups (layers) – focus trap, Esc to close, background lock
    11. Product details popup & photo gallery
    12. Photo lightbox
    12b. "Write a review" form
    13. Share links – #product=<id>
    14. Floating button, toast messages, copy to clipboard
    15. Start
   ===================================================================== */
(function () {
  "use strict";

  /* ===================================================================
     1. SETUP & SMALL HELPERS
     =================================================================== */
  /** Settings saved in the admin page win; data/config.js fills in anything missing. */
  function merge(base, over) {
    if (!over || typeof over !== "object" || Array.isArray(over)) return over === undefined ? base : over;
    const out = Object.assign({}, base && typeof base === "object" && !Array.isArray(base) ? base : {});
    Object.keys(over).forEach((k) => {
      const v = over[k];
      out[k] = v && typeof v === "object" && !Array.isArray(v) ? merge(out[k], v) : v;
    });
    return out;
  }

  const CONFIG = merge(window.ODDBOX_CONFIG || {}, window.ODDBOX_SETTINGS || {});
  const TEXTS = CONFIG.text || {};
  // Products & reviews from the database (only when the page comes from the oddboxjo.com server).
  const SERVER_DATA = window.ODDBOX_DATA && Array.isArray(window.ODDBOX_DATA.products) ? window.ODDBOX_DATA : null;
  // Set by the server when customers may send reviews from the shop (switched on in the admin page).
  const REVIEW_FORM = window.ODDBOX_REVIEW_FORM && typeof window.ODDBOX_REVIEW_FORM.siteKey === "string" ? window.ODDBOX_REVIEW_FORM : null;

  if (!window.ODDBOX_CONFIG && !window.ODDBOX_SETTINGS) {
    console.error("[OddBox] data/config.js did not load. Check it for a missing comma, quote or bracket.");
  }

  const PATHS = {
    products: "images/products/",
    reviews: "images/reviews/",
    videos: "videos/",
    images: "images/",
    placeholder: "images/placeholder.svg"
  };
  const BADGES = ["new", "bestseller", "sold-out", "coming-soon"];
  const BADGE_TEXT = { "new": "badgeNew", "bestseller": "badgeBestseller", "sold-out": "badgeSoldOut", "coming-soon": "badgeComingSoon" };
  const RTL_LANGUAGES = ["ar"];
  const LOCALES = { en: "en-GB", ar: "ar-JO-u-nu-latn" }; // date formats (Western digits in Arabic)
  const STORAGE_KEY = "oddbox-lang";
  // Parts of the page that are made "inert" (not clickable / not read aloud) while a popup is open.
  const BACKGROUND = [".skip-link", "#announcement", "#sample-banner", ".site-header", "#main", ".site-footer", "#floating-cta"];

  const state = {
    lang: "en",
    products: [],
    productsById: {},
    reviews: [],
    category: "all",
    reviewsShown: 0,
    openProductId: "",
    gallery: null
  };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const str = (v) => (v == null ? "" : String(v).trim());
  const reducedMotion = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /**
   * Create an element: h("a", { class: "btn", href: "#" }, "child", otherNode)
   * Text is always inserted as plain text (never as HTML), so data can't break the page.
   */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((key) => {
        const val = attrs[key];
        if (val == null || val === false) return;
        if (key === "class") el.className = val;
        else if (key === "text") el.textContent = val;
        else if (key.slice(0, 2) === "on" && typeof val === "function") el.addEventListener(key.slice(2), val);
        else el.setAttribute(key, val === true ? "" : String(val));
      });
    }
    appendAll(el, Array.prototype.slice.call(arguments, 2));
    return el;
  }
  function appendAll(el, kids) {
    (function add(c) {
      if (c == null || c === false || c === "") return;
      if (Array.isArray(c)) c.forEach(add);
      else el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
    })(kids);
  }
  function fill(el, kids) {
    if (!el) return;
    el.textContent = "";
    appendAll(el, kids);
  }

  /** "a|b" or ["a","b"] → ["a","b"] */
  function toList(value) {
    if (Array.isArray(value)) return value.map(str).filter(Boolean);
    return str(value).split("|").map(str).filter(Boolean);
  }

  /** "Cloud Lamp!" → "cloud-lamp" (keeps Arabic letters too) */
  function slugify(value) {
    return str(value).toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^\p{L}\p{N}_-]+/gu, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
  }

  /** "2026-12-29" → Date (local time, so the day never shifts) */
  function parseDate(value) {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(str(value));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }

  function formatDate(value) {
    const d = parseDate(value);
    if (!d) return str(value);
    try {
      return new Intl.DateTimeFormat(LOCALES[state.lang] || state.lang, { year: "numeric", month: "short", day: "numeric" }).format(d);
    } catch (e) {
      return str(value);
    }
  }

  // Unicode isolate marks: keep numbers like "48–56" or "079 460 6009" in the right order inside Arabic text.
  const ltr = (text) => "\u2066" + text + "\u2069";

  function formatAmount(n) {
    return Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  }

  /**
   * Price → "18 JOD", or a range "48-56" → "48–56 JOD" (for products with sizes).
   * Returns "" when there's no price (→ "DM for price").
   */
  function formatPrice(price) {
    if (CONFIG.showPrices === false) return "";
    if (price == null || str(price) === "") return "";
    const range = /^(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)$/.exec(str(price));
    if (range) {
      const min = Number(range[1].replace(",", "."));
      const max = Number(range[2].replace(",", "."));
      return t("priceFormat", { price: ltr(formatAmount(min) + "–" + formatAmount(max)), currency: t("currency") });
    }
    const n = typeof price === "number" ? price : Number(str(price).replace(",", "."));
    if (!isFinite(n)) return str(price); // e.g. "from 10 JOD" – shown exactly as typed
    if (n <= 0) return "";
    return t("priceFormat", { price: formatAmount(n), currency: t("currency") });
  }

  /**
   * Turn a file name into a usable image path:
   *   "lamp.jpg"                 → "images/products/lamp.jpg"
   *   "images/other/lamp.jpg"    → kept as is
   *   "https://…/lamp.jpg"       → kept as is
   * A leading "/" is removed so the site works inside a sub-folder (GitHub Pages).
   */
  function imagePath(src, folder) {
    src = str(src);
    if (!src) return "";
    if (/^https?:\/\//i.test(src)) return src;
    src = src.replace(/^\.?\/+/, "");
    return src.indexOf("/") === -1 ? folder + src : src;
  }

  /** Only allow https:// links from data files. */
  function safeUrl(url) {
    url = str(url);
    return /^https:\/\//i.test(url) ? url : "";
  }

  /** <img> that lazy-loads and falls back to a placeholder when missing/broken. */
  function makeImage(src, alt, opts) {
    opts = opts || {};
    const el = h("img", {
      alt: alt || "",
      width: opts.width || 800,
      height: opts.height || 1000,
      decoding: "async",
      loading: opts.eager ? "eager" : "lazy"
    });
    const fallback = () => {
      el.removeEventListener("error", fallback);
      el.classList.add("is-placeholder");
      el.src = PATHS.placeholder;
    };
    el.addEventListener("error", fallback);
    if (src) el.src = src;
    else fallback();
    return el;
  }

  /**
   * <video> for product videos. Only downloads when the customer presses play.
   * Poster image: same file name with .jpg (e.g. videos/bike.mp4 -> videos/bike.jpg).
   */
  function makeVideo(src, label) {
    const video = h("video", {
      controls: true,
      playsinline: true,
      "webkit-playsinline": true,
      preload: "none",
      poster: src.replace(/\.[a-z0-9]+$/i, ".jpg"),
      "aria-label": label
    });
    video.src = src;
    return video;
  }

  /* ===================================================================
     2. LANGUAGE
     =================================================================== */
  function availableLanguages() {
    const list = (Array.isArray(CONFIG.languages) ? CONFIG.languages : ["en"]).filter((l) => TEXTS[l]);
    return list.length ? list : [Object.keys(TEXTS)[0] || "en"];
  }
  const isRTL = () => RTL_LANGUAGES.indexOf(state.lang) > -1;

  /** Translate: t("showMore", { count: 3 }) → "Show more reviews (3)". Falls back to English. */
  function t(key, vars) {
    let val = (TEXTS[state.lang] || {})[key];
    if (val == null || val === "") val = (TEXTS.en || {})[key];
    if (val == null) val = "";
    if (vars && typeof val === "string") {
      val = val.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
    }
    return val;
  }
  /** Like t(), but uses "<key>_one" for a count of 1 when the language has it. */
  function tCount(key, count, vars) {
    const dict = TEXTS[state.lang] || {};
    return t(count === 1 && dict[key + "_one"] ? key + "_one" : key, vars);
  }

  /** Pick the right language version of a product field (e.g. nameAr in Arabic). */
  function loc(item, field) {
    const ar = item[field + "Ar"];
    const en = item[field];
    return state.lang === "ar" ? (ar || en) : (en || ar);
  }

  function setLanguage(lang, remember) {
    state.lang = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = isRTL() ? "rtl" : "ltr";
    if (!remember) return;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* private mode – ignore */ }
    try {
      // Keep a ?lang= in the address bar in sync, if there is one.
      const url = new URL(location.href);
      if (url.searchParams.has("lang")) {
        url.searchParams.set("lang", lang);
        history.replaceState(history.state, "", url.pathname + url.search + url.hash);
      }
    } catch (e) { /* ignore */ }
  }

  function shopName() {
    return str(CONFIG.shopName) || "OddBox";
  }
  function pageTitle() {
    const tagline = t("tagline");
    return tagline ? shopName() + " – " + tagline : shopName();
  }

  /* ===================================================================
     3. DATA
     From the database (oddboxjo.com: products in the order set in the
     admin page), or from data/products.js and data/reviews.js.
     Only loadData() knows where data comes from – everything else works
     with the cleaned lists.
     =================================================================== */
  function loadData() {
    const rawProducts = SERVER_DATA ? SERVER_DATA.products : window.PRODUCTS;
    const rawReviews = SERVER_DATA ? SERVER_DATA.reviews : window.REVIEWS;
    if (!Array.isArray(rawProducts)) {
      console.error("[OddBox] data/products.js did not load or has a typo (missing comma, quote or bracket?).");
    }
    if (!Array.isArray(rawReviews)) {
      console.error("[OddBox] data/reviews.js did not load or has a typo (missing comma, quote or bracket?).");
    }

    const usedIds = {};
    state.products = (Array.isArray(rawProducts) ? rawProducts : [])
      .map(normalizeProduct)
      .filter(Boolean)
      .map((p) => {
        // Make every id unique, even if two products were given the same one.
        let id = p.id;
        let n = 2;
        while (usedIds[id]) id = p.id + "-" + n++;
        usedIds[id] = true;
        p.id = id;
        return p;
      });
    if (!SERVER_DATA) state.products.sort(newestFirst); // the database list is already in the chosen order

    state.productsById = {};
    state.products.forEach((p) => { state.productsById[p.id] = p; });

    state.reviews = (Array.isArray(rawReviews) ? rawReviews : [])
      .map(normalizeReview)
      .filter(Boolean)
      .sort(newestFirst);
  }

  function newestFirst(a, b) {
    return (b.time - a.time) || (a.order - b.order);
  }

  function normalizeProduct(raw, i) {
    if (!raw || typeof raw !== "object") return null;
    const name = str(raw.name);
    const nameAr = str(raw.nameAr);
    if (!name && !nameAr) return null;
    const badges = toList(raw.badges)
      .map((b) => b.toLowerCase().replace(/[\s_]+/g, "-"))
      .filter((b) => BADGES.indexOf(b) > -1);
    const date = parseDate(raw.dateAdded);
    return {
      id: slugify(raw.id) || slugify(name || nameAr) || "product-" + (i + 1),
      name: name,
      nameAr: nameAr,
      shortDescription: str(raw.shortDescription),
      shortDescriptionAr: str(raw.shortDescriptionAr),
      description: str(raw.description),
      descriptionAr: str(raw.descriptionAr),
      category: str(raw.category),
      categoryAr: str(raw.categoryAr),
      price: raw.price,
      images: toList(raw.images).map((s) => imagePath(s, PATHS.products)).filter(Boolean),
      videos: toList(raw.videos).map((s) => imagePath(s, PATHS.videos)).filter(Boolean),
      // Optional: photos and videos in one chosen order (set in the admin page).
      media: toList(raw.media).map((s) => (/\.mp4$/i.test(s)
        ? { type: "video", src: imagePath(s, PATHS.videos) }
        : { type: "image", src: imagePath(s, PATHS.products) })).filter((m) => m.src),
      badges: badges,
      soldOut: badges.indexOf("sold-out") > -1,
      comingSoon: badges.indexOf("coming-soon") > -1,
      checkoutUrl: safeUrl(raw.checkoutUrl),
      time: date ? date.getTime() : 0,
      sample: raw.sample === true,
      order: i
    };
  }

  function normalizeReview(raw, i) {
    if (!raw || typeof raw !== "object") return null;
    const text = str(raw.text);
    const photo = imagePath(raw.photo, PATHS.reviews);
    if (!text && !photo) return null;
    let rating = Math.round(Number(raw.rating));
    if (!(rating >= 1)) rating = 0; // 0 = no stars shown
    if (rating > 5) rating = 5;
    const date = parseDate(raw.date);
    return {
      name: str(raw.name),
      rating: rating,
      text: text,
      date: str(raw.date),
      time: date ? date.getTime() : 0,
      productId: slugify(raw.productId),
      photo: photo,
      city: str(raw.city),
      source: Object.prototype.hasOwnProperty.call(REVIEW_SOURCES, raw.source) ? raw.source : "",
      screenshot: raw.screenshot === true && !!photo, // the photo IS the review (from Google, Facebook…)
      sample: raw.sample === true,
      order: i
    };
  }

  /** Where a review was first posted. Brand names stay the same in every language. */
  const REVIEW_SOURCES = { google: "Google", facebook: "Facebook", instagram: "Instagram", whatsapp: "WhatsApp", tiktok: "TikTok", other: "" };

  function categoryKey(p) {
    return (p.category || p.categoryAr).toLowerCase();
  }

  function reviewsFor(productId) {
    return state.reviews.filter((r) => r.productId === productId);
  }

  function ratingStats(reviews) {
    const rated = reviews.filter((r) => r.rating > 0);
    const sum = rated.reduce((total, r) => total + r.rating, 0);
    return { count: rated.length, avg: rated.length ? sum / rated.length : 0 };
  }

  /** Shop-wide rating. Uses real reviews only; falls back to samples (clearly labelled) for previews. */
  function shopStats() {
    const real = state.reviews.filter((r) => !r.sample);
    const stats = ratingStats(real.length ? real : state.reviews);
    stats.sample = !real.length && stats.count > 0;
    return stats;
  }

  const formatRating = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

  /* ===================================================================
     4. LINKS
     =================================================================== */
  function instagramHandle() {
    return str(CONFIG.instagramHandle)
      .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
      .replace(/^@/, "")
      .replace(/[/?#].*$/, "");
  }
  function instagramDmUrl() {
    const handle = instagramHandle();
    return handle ? "https://ig.me/m/" + encodeURIComponent(handle) : "";
  }
  function instagramProfileUrl() {
    const handle = instagramHandle();
    return handle ? "https://www.instagram.com/" + encodeURIComponent(handle) + "/" : "";
  }
  function whatsappNumber() {
    let n = str(CONFIG.whatsappNumber).replace(/\D/g, "");
    if (n.indexOf("00") === 0) n = n.slice(2);
    return n.length >= 8 ? n : "";
  }
  function whatsappUrl(message) {
    const n = whatsappNumber();
    if (!n) return "";
    return "https://wa.me/" + n + (message ? "?text=" + encodeURIComponent(message) : "");
  }

  /** "Call us" link: tel:+962... ("" when no phone number is set). */
  function phoneUrl() {
    const n = str(CONFIG.phoneNumber).replace(/[^\d+]/g, "");
    return n.replace(/\D/g, "").length >= 8 ? "tel:" + n : "";
  }
  const phoneLabel = () => ltr(str(CONFIG.phoneDisplay) || str(CONFIG.phoneNumber));

  /**
   * Shareable link that opens a product directly (keeps the current language).
   * On oddboxjo.com: https://oddboxjo.com/p/<id> – shows the product's own photo in link previews.
   */
  function productUrl(p) {
    const langs = availableLanguages();
    const langPart = langs.length > 1 && state.lang !== (CONFIG.defaultLanguage || langs[0]) ? "?lang=" + state.lang : "";
    if (SERVER_DATA && /^https?:$/.test(location.protocol)) {
      return location.origin + "/p/" + encodeURIComponent(p.id) + langPart;
    }
    const base = location.href.split(/[?#]/)[0];
    return base + langPart + "#product=" + encodeURIComponent(p.id);
  }

  /* ===================================================================
     5. SHARED UI PIECES
     =================================================================== */
  const SVG = (inner, filled) =>
    '<svg viewBox="0 0 24 24" ' +
    (filled ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') +
    ">" + inner + "</svg>";

  const ICONS = {
    instagram: SVG('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none"/>'),
    whatsapp: SVG('<path d="M3.5 20.5l1.3-4.3a8.5 8.5 0 1 1 3.1 3.1z"/><path d="M9.2 8.3c.3 2.9 3.4 6.1 6.4 6.4l.9-1.5-1.9-.9-.8.7c-.9-.4-1.9-1.4-2.4-2.4l.7-.8-.9-1.9z" fill="currentColor" stroke="none"/>'),
    star: SVG('<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/>', true),
    truck: SVG('<path d="M2.5 6.5h11v10h-11z"/><path d="M13.5 10h4l3.5 3.5v3h-7.5"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'),
    wallet: SVG('<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10.5h18"/><path d="M7 15h3"/>'),
    camera: SVG('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    chevronLeft: SVG('<path d="M15 5l-7 7 7 7"/>'),
    chevronRight: SVG('<path d="M9 5l7 7-7 7"/>'),
    chevronDown: SVG('<path d="M6 9l6 6 6-6"/>'),
    share: SVG('<path d="M12 3v12"/><path d="M7.5 7.5L12 3l4.5 4.5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
    phone: SVG('<path d="M5 3.5h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.6 6.6l1.4-2.3 4.5 1.8V19a2 2 0 0 1-2 2A16.5 16.5 0 0 1 3 5.5a2 2 0 0 1 2-2z"/>'),
    expand: SVG('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    play: SVG('<path d="M7 4.5v15l12.5-7.5z"/>', true)
  };

  function icon(name) {
    const tpl = document.createElement("template");
    tpl.innerHTML = ICONS[name] || ""; // static icon code only – never data
    const svg = tpl.content.firstElementChild;
    if (svg) {
      svg.setAttribute("class", "icon");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
    }
    return svg;
  }

  /** ★★★★☆ with a screen-reader label. Supports decimals (4.8). */
  function stars(value, large) {
    const pct = Math.max(0, Math.min(100, (value / 5) * 100));
    return h("span", { class: "stars" + (large ? " stars-lg" : ""), role: "img", "aria-label": t("starsLabel", { rating: formatRating(value) }) },
      h("span", { class: "stars-base", "aria-hidden": "true" }, "★★★★★"),
      h("span", { class: "stars-fill", "aria-hidden": "true", style: "width:" + pct + "%" }, "★★★★★")
    );
  }

  function badgeList(p) {
    if (!p.badges.length) return null;
    return h("span", { class: "badges" },
      p.badges.map((b) => h("span", { class: "badge badge-" + b, text: t(BADGE_TEXT[b]) }))
    );
  }

  const sampleTag = () => h("span", { class: "sample-tag", text: t("sample") });

  /* ===================================================================
     6. RENDER – HEADER, HERO, TRUST BAR
     =================================================================== */
  function textLogo() {
    const name = shopName();
    // "OddBox" → "Odd" + highlighted "Box". Other names are shown as they are.
    const m = /^(.+?)(box)$/i.exec(name);
    return h("span", { class: "logo-text" }, m ? [m[1], h("span", { class: "logo-box", text: m[2] })] : name);
  }

  function renderLogo(el) {
    if (!el) return;
    const logo = str(CONFIG.logoImage);
    if (!logo) return fill(el, textLogo());
    const img = h("img", { class: "logo-img", alt: shopName(), src: imagePath(logo, PATHS.images) });
    img.addEventListener("error", () => img.replaceWith(textLogo()));
    fill(el, img);
  }

  function applyStaticTexts() {
    $$("[data-i18n]").forEach((el) => { el.textContent = t(el.getAttribute("data-i18n")); });
    $$("[data-i18n-aria]").forEach((el) => { el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria"))); });
  }

  function renderHeader() {
    renderLogo($("#brand"));
    $("#brand").setAttribute("aria-label", shopName());

    // Instagram buttons (header, hero, floating)
    const ig = instagramDmUrl();
    $$("[data-ig-link]").forEach((a) => {
      if (ig) { a.href = ig; a.hidden = false; }
      else a.hidden = true;
    });

    // Language toggle
    const btn = $("#lang-toggle");
    const langs = availableLanguages();
    if (langs.length < 2) { btn.hidden = true; return; }
    const next = langs[(langs.indexOf(state.lang) + 1) % langs.length];
    const nextName = (TEXTS[next] && TEXTS[next].languageName) || next.toUpperCase();
    btn.hidden = false;
    btn.textContent = nextName;
    btn.setAttribute("lang", next);
    btn.setAttribute("aria-label", t("switchLanguage") + ": " + nextName);
    btn.dataset.lang = next;
  }

  function renderHero() {
    renderLogo($("#hero-logo"));
    $("#hero-title").textContent = t("tagline") || shopName();
    $("#hero-line").textContent = t("heroLine");

    // Decorative photo collage on larger screens: the 3 newest products with photos.
    const picks = state.products.filter((p) => p.images.length && !p.soldOut).slice(0, 3);
    fill($("#hero-collage"), picks.map((p) =>
      h("a", { class: "collage-item", href: productUrl(p), "data-product-link": p.id, tabindex: "-1" },
        makeImage(p.images[0], "", {})
      )
    ));
  }

  function renderTrust() {
    const stats = shopStats();
    const items = [];
    if (stats.count) {
      items.push({
        icon: "star",
        title: t("trustRatingTitle", { avg: stats.avg.toFixed(1) }),
        text: tCount("trustRatingText", stats.count, { count: stats.count }),
        href: "#reviews",
        sample: stats.sample
      });
    } else {
      items.push({ icon: "star", title: t("trustNoReviewsTitle"), text: t("trustNoReviewsText") });
    }
    items.push({ icon: "truck", title: t("deliveryTitle"), text: t("deliveryText") });
    items.push({ icon: "wallet", title: t("paymentTitle"), text: t("paymentText") });
    items.push({ icon: "camera", title: t("realTitle"), text: t("realText") });

    fill($("#trust-grid"), items.filter((it) => it.title).map((it) => {
      const inner = [
        h("span", { class: "trust-icon trust-icon-" + it.icon }, icon(it.icon)),
        h("span", { class: "trust-copy" },
          h("strong", { class: "trust-title", text: it.title }),
          it.text ? h("span", { class: "trust-text" }, it.text, it.sample ? [" ", sampleTag()] : null) : null
        )
      ];
      return h("li", null, it.href
        ? h("a", { class: "trust-item", href: it.href }, inner)
        : h("div", { class: "trust-item" }, inner));
    }));
  }

  /* ===================================================================
     7. RENDER – PRODUCTS & FILTERS
     =================================================================== */
  function categories() {
    const map = {};
    const list = [];
    state.products.forEach((p) => {
      const key = categoryKey(p);
      if (!key) return;
      if (!map[key]) { map[key] = { key: key, label: loc(p, "category") }; list.push(map[key]); }
      else if (state.lang === "ar" && p.categoryAr) map[key].label = p.categoryAr;
    });
    return list.sort((a, b) => a.label.localeCompare(b.label, state.lang));
  }

  function renderFilters() {
    const wrap = $("#category-filters");
    const cats = categories();
    if (cats.length < 2) {
      wrap.hidden = true;
      state.category = "all";
      return;
    }
    if (state.category !== "all" && !cats.some((c) => c.key === state.category)) state.category = "all";
    wrap.hidden = false;
    fill(wrap, [{ key: "all", label: t("filterAll") }].concat(cats).map((c) =>
      h("button", {
        type: "button",
        class: "chip",
        "aria-pressed": String(c.key === state.category),
        "data-category": c.key,
        text: c.label,
        onclick: () => {
          state.category = c.key;
          $$(".chip", wrap).forEach((chip) => chip.setAttribute("aria-pressed", String(chip.getAttribute("data-category") === c.key)));
          renderProducts();
        }
      })
    ));
  }

  function renderProducts() {
    const grid = $("#product-grid");
    if (!state.products.length) {
      const ig = instagramProfileUrl();
      fill(grid, h("li", { class: "empty-state" },
        h("p", { text: t("noProducts") }),
        ig ? h("a", { class: "btn btn-primary", href: ig, target: "_blank", rel: "noopener" }, icon("instagram"), h("span", { text: t("followInstagram") })) : null
      ));
      return;
    }
    const list = state.products.filter((p) => state.category === "all" || categoryKey(p) === state.category);
    if (!list.length) return fill(grid, h("li", { class: "empty-state" }, h("p", { text: t("noProductsInCategory") })));
    fill(grid, list.map(productCard));
  }

  function productCard(p) {
    const name = loc(p, "name");
    const short = loc(p, "shortDescription");
    const category = loc(p, "category");
    const price = formatPrice(p.price);
    const stats = ratingStats(reviewsFor(p.id));

    return h("li", { class: "product-item" },
      h("a", {
        class: "product-card" + (p.soldOut ? " is-sold-out" : ""),
        href: productUrl(p),
        "data-product-link": p.id
      },
        h("span", { class: "product-media" },
          makeImage(p.images[0], name, {}),
          badgeList(p),
          p.videos.length ? h("span", { class: "media-tag" }, icon("play"), h("span", { text: t("videoTag") })) : null,
          p.sample ? sampleTag() : null
        ),
        h("span", { class: "product-info" },
          category ? h("span", { class: "product-cat", text: category }) : null,
          h("span", { class: "product-name", dir: "auto", text: name }),
          short ? h("span", { class: "product-short", text: short }) : null,
          h("span", { class: "product-meta" },
            h("span", { class: "product-price" + (price ? "" : " is-dm"), text: price || t("dmForPrice") }),
            stats.count ? h("span", {
              class: "mini-rating",
              role: "img",
              "aria-label": t("starsLabel", { rating: formatRating(stats.avg) }) + " · " + tCount("reviewsCount", stats.count, { count: stats.count })
            }, h("span", { class: "mini-star", "aria-hidden": "true" }, "★"), " " + stats.avg.toFixed(1) + " (" + stats.count + ")") : null
          )
        )
      )
    );
  }

  /* ===================================================================
     8. RENDER – REVIEWS
     =================================================================== */
  const perPage = () => Math.max(1, parseInt(CONFIG.reviewsPerPage, 10) || 6);

  function renderReviews() {
    state.reviewsShown = Math.min(perPage(), state.reviews.length);

    // Summary (average + count)
    const stats = shopStats();
    const summary = $("#reviews-summary");
    summary.hidden = !stats.count;
    if (stats.count) {
      fill(summary, [
        h("span", { class: "summary-score", text: stats.avg.toFixed(1) }),
        h("span", { class: "summary-meta" },
          stars(stats.avg, true),
          h("span", { class: "summary-count" }, tCount("reviewsCount", stats.count, { count: stats.count }), stats.sample ? [" ", sampleTag()] : null)
        )
      ]);
    }

    // "Write a review" (the shop's own form) – or else a "Leave a review" link to an outside form
    $("#write-review").hidden = !REVIEW_FORM;
    const form = REVIEW_FORM ? "" : safeUrl(CONFIG.reviewFormUrl);
    const formLink = $("#review-form-link");
    formLink.hidden = !form;
    if (form) formLink.href = form;

    renderReviewList();
  }

  function renderReviewList() {
    const grid = $("#review-grid");
    const more = $("#reviews-more");
    if (!state.reviews.length) {
      const ig = instagramDmUrl();
      const formSet = !!REVIEW_FORM || !!safeUrl(CONFIG.reviewFormUrl);
      fill(grid, h("div", { class: "empty-state" },
        h("p", { text: t("noReviews") }),
        ig && !formSet ? h("a", { class: "btn btn-outline btn-sm", href: ig, target: "_blank", rel: "noopener" }, icon("instagram"), h("span", { text: t("sendReviewDm") })) : null
      ));
      more.hidden = true;
      return;
    }
    fill(grid, state.reviews.slice(0, state.reviewsShown).map((r) => reviewCard(r, false)));
    const left = state.reviews.length - state.reviewsShown;
    more.hidden = left <= 0;
    more.textContent = t("showMore", { count: left });
  }

  function reviewCard(r, compact) {
    const product = !compact && r.productId ? state.productsById[r.productId] : null;
    // A screenshot already shows who wrote it, so "Customer" isn't added when no name is typed.
    const name = r.name || (r.screenshot ? "" : t("anonymous"));
    const source = REVIEW_SOURCES[r.source] || "";
    const foot = [
      name ? h("span", { class: "review-name", dir: "auto", text: name }) : null,
      r.city ? h("span", { dir: "auto", text: r.city }) : null,
      r.date ? h("time", { datetime: r.date, text: formatDate(r.date) }) : null
    ].filter(Boolean);
    return h("article", { class: "review-card" + (r.photo && !r.screenshot ? " has-photo" : "") + (r.screenshot ? " is-screenshot" : "") + (compact ? " is-compact" : "") },
      h("div", { class: "review-top" },
        r.rating ? stars(r.rating) : h("span"),
        h("span", { class: "review-tags" },
          source ? h("span", { class: "source-tag", text: t("reviewFrom", { source: source }) }) : null,
          r.screenshot && !source ? h("span", { class: "source-tag", text: t("reviewScreenshot") }) : null,
          r.photo && !r.screenshot ? h("span", { class: "photo-tag" }, icon("camera"), h("span", { text: t("photoReview") })) : null,
          r.sample ? sampleTag() : null
        )
      ),
      r.photo && r.screenshot ? reviewPhoto(r, name, source) : null,
      r.text ? h("p", { class: "review-text", dir: "auto", text: r.text }) : null,
      r.photo && !r.screenshot ? reviewPhoto(r, name, source) : null,
      foot.length ? h("p", { class: "review-foot" }, foot) : null,
      product ? h("a", {
        class: "review-product",
        href: productUrl(product),
        "data-product-link": product.id,
        text: t("aboutProduct", { product: loc(product, "name") })
      }) : null
    );
  }

  function reviewPhoto(r, name, source) {
    const alt = r.screenshot
      ? t("reviewScreenshotAlt") + (source ? " (" + source + ")" : "")
      : t("reviewPhotoAlt", { name: name || t("anonymous") });
    const caption = [name, r.city, source && t("reviewFrom", { source: source })].filter(Boolean).join(" · ");
    return h("button", {
      type: "button",
      class: "review-photo" + (r.screenshot ? " is-screenshot" : ""),
      "aria-label": t("enlargePhoto") + ": " + alt,
      onclick: () => openLightbox(r.photo, alt, caption)
    },
      makeImage(r.photo, alt, r.screenshot ? { width: 800, height: 1000 } : { width: 800, height: 600 }),
      h("span", { class: "review-photo-zoom" }, icon("expand"))
    );
  }

  /* ===================================================================
     9. RENDER – HOW TO ORDER, FAQ, FOOTER, SAMPLE BANNER
     =================================================================== */
  function renderSteps() {
    const steps = (Array.isArray(t("steps")) ? t("steps") : []).filter((s) => s && s.title);
    $("#how-to-order").hidden = !steps.length;
    $('#site-nav a[href="#how-to-order"]').hidden = !steps.length;
    fill($("#steps"), steps.map((s, i) =>
      h("li", { class: "step" },
        h("span", { class: "step-num", "aria-hidden": "true", text: String(i + 1) }),
        h("span", { class: "step-copy" },
          h("h3", { class: "step-title", text: s.title }),
          s.text ? h("p", { class: "step-text", text: s.text }) : null
        )
      )
    ));
  }

  function renderFaq() {
    const items = (Array.isArray(t("faq")) ? t("faq") : []).filter((f) => f && f.q);
    $("#faq").hidden = !items.length;
    $('#site-nav a[href="#faq"]').hidden = !items.length;
    fill($("#faq-list"), items.map((f) =>
      h("details", { class: "faq-item" },
        h("summary", null, h("span", { text: f.q }), icon("chevronDown")),
        h("div", { class: "faq-answer", text: f.a || "" })
      )
    ));
  }

  function renderFooter() {
    renderLogo($("#footer-brand"));
    $("#footer-tagline").textContent = t("tagline");
    $("#footer-returns").textContent = t("returnsShort");
    $("#footer-year").textContent = String(new Date().getFullYear());
    $("#footer-name").textContent = shopName();

    const ig = instagramProfileUrl();
    $("#footer-instagram-item").hidden = !ig;
    if (ig) {
      $("#footer-instagram").href = ig;
      $("#footer-instagram-text").textContent = "@" + instagramHandle();
    }
    const wa = whatsappUrl(t("whatsappGeneralMessage"));
    $("#footer-whatsapp-item").hidden = !wa;
    if (wa) $("#footer-whatsapp").href = wa;

    const tel = phoneUrl();
    $("#footer-phone-item").hidden = !tel;
    if (tel) {
      $("#footer-phone").href = tel;
      $("#footer-phone-text").textContent = t("footerCall", { phone: phoneLabel() });
    }
  }

  function renderAnnouncement() {
    const el = $("#announcement");
    if (!el) return;
    const msg = str(t("announcement"));
    el.hidden = !msg;
    el.textContent = msg;
  }

  function renderSampleBanner() {
    const hasSamples = state.products.some((p) => p.sample) || state.reviews.some((r) => r.sample);
    const banner = $("#sample-banner");
    banner.hidden = !hasSamples;
    banner.textContent = hasSamples ? t("sampleBanner") : "";
  }

  function renderAll() {
    applyStaticTexts();
    renderHeader();
    renderHero();
    renderTrust();
    renderFilters();
    renderProducts();
    renderReviews();
    renderSteps();
    renderFaq();
    renderFooter();
    renderAnnouncement();
    renderSampleBanner();
    document.title = pageTitle();
  }

  /* ===================================================================
     10. POPUPS (LAYERS)
     A small stack so the photo lightbox can open on top of a product.
     =================================================================== */
  const layers = []; // { el, onRequestClose, returnFocus }

  const isOpen = (el) => layers.some((l) => l.el === el);

  function setInert(el, on) {
    if (!el) return;
    if (on) { el.setAttribute("inert", ""); el.setAttribute("aria-hidden", "true"); }
    else { el.removeAttribute("inert"); el.removeAttribute("aria-hidden"); }
  }

  function openLayer(el, onRequestClose) {
    if (isOpen(el)) return;
    const below = layers[layers.length - 1];
    if (below) setInert(below.el, true);
    else {
      BACKGROUND.forEach((sel) => setInert($(sel), true));
      document.documentElement.classList.add("has-layer");
    }
    layers.push({ el: el, onRequestClose: onRequestClose, returnFocus: document.activeElement });
    el.hidden = false;
    const dialog = $("[role=dialog]", el) || el;
    dialog.focus({ preventScroll: true });
  }

  function closeLayer(el) {
    const i = layers.findIndex((l) => l.el === el);
    if (i < 0) return;
    const entry = layers.splice(i, 1)[0];
    el.hidden = true;
    const top = layers[layers.length - 1];
    if (top) setInert(top.el, false);
    else {
      BACKGROUND.forEach((sel) => setInert($(sel), false));
      document.documentElement.classList.remove("has-layer");
    }
    const back = entry.returnFocus;
    if (back && back.focus && document.contains(back) && back !== document.body) back.focus({ preventScroll: true });
  }

  function trapFocus(e, root) {
    const focusable = $$('a[href], button:not([disabled]), summary, input:not([disabled]):not([type="hidden"]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])', root)
      .filter((el) => !el.hidden && el.getClientRects().length > 0);
    if (!focusable.length) { e.preventDefault(); return; }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    const outside = !root.contains(active) || focusable.indexOf(active) < 0;
    if (e.shiftKey && (active === first || outside)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (active === last || outside)) { e.preventDefault(); first.focus(); }
  }

  function onKeyDown(e) {
    const top = layers[layers.length - 1];
    if (!top) return;
    if (e.key === "Escape" || e.key === "Esc") {
      e.preventDefault();
      top.onRequestClose();
    } else if (e.key === "Tab") {
      trapFocus(e, top.el);
    } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && top.el.id === "product-modal" && state.gallery) {
      if (e.target.closest && e.target.closest("summary, input, textarea, select, video")) return;
      e.preventDefault();
      const forward = (e.key === "ArrowRight") !== isRTL(); // in Arabic, "next" is to the left
      if (forward) state.gallery.next(); else state.gallery.prev();
    }
  }

  /* ===================================================================
     11. PRODUCT DETAILS POPUP & GALLERY
     =================================================================== */
  function showProduct(p) {
    const modal = $("#product-modal");
    if (isOpen(modal) && state.openProductId === p.id) return;
    state.openProductId = p.id;
    const body = $("#pm-body");
    fill(body, productDetails(p));
    body.scrollTop = 0;
    document.title = loc(p, "name") + " – " + shopName();
    if (!isOpen(modal)) openLayer(modal, requestCloseProduct);
    else $("[role=dialog]", modal).focus({ preventScroll: true });
  }

  function hideProduct() {
    const modal = $("#product-modal");
    if (!isOpen(modal)) return;
    if (isOpen($("#lightbox"))) closeLayer($("#lightbox"));
    closeLayer(modal);
    state.openProductId = "";
    state.gallery = null;
    fill($("#pm-body"), null);
    document.title = pageTitle();
  }

  function productDetails(p) {
    const name = loc(p, "name");
    const short = loc(p, "shortDescription");
    const description = loc(p, "description");
    const category = loc(p, "category");
    const price = formatPrice(p.price);
    const productReviews = reviewsFor(p.id);
    const stats = ratingStats(productReviews);
    const gallery = buildGallery(p, name);
    state.gallery = gallery;

    // Order buttons change wording for sold-out / coming-soon items.
    const mode = p.soldOut ? "soldOut" : p.comingSoon ? "comingSoon" : "order";
    const igLabel = { order: "orderInstagramDm", soldOut: "askRestockInstagram", comingSoon: "preorderInstagram" }[mode];
    const waLabel = { order: "orderWhatsapp", soldOut: "askRestockWhatsapp", comingSoon: "preorderWhatsapp" }[mode];
    const waMessage = { order: "whatsappMessage", soldOut: "whatsappSoldOutMessage", comingSoon: "whatsappComingSoonMessage" }[mode];

    const ig = instagramDmUrl();
    const wa = whatsappUrl(t(waMessage, { product: name, link: productUrl(p) }));

    const actions = h("div", { class: "pm-actions" },
      // Optional hosted checkout (e.g. Stripe Payment Link) – add checkoutUrl to a product to show it.
      p.checkoutUrl && !p.soldOut ? h("a", { class: "btn btn-accent btn-block", href: p.checkoutUrl, target: "_blank", rel: "noopener", text: t("buyNow") }) : null,
      ig ? h("a", {
        class: "btn btn-primary btn-block",
        href: ig,
        target: "_blank",
        rel: "noopener",
        // Instagram can't pre-fill a message, so copy the product link for the customer to paste.
        onclick: () => copyText(name + " – " + productUrl(p)).then((ok) => { if (ok) toast(t("linkCopiedDm")); })
      }, icon("instagram"), h("span", { text: t(igLabel) })) : null,
      wa ? h("a", { class: "btn btn-whatsapp btn-block", href: wa, target: "_blank", rel: "noopener" }, icon("whatsapp"), h("span", { text: t(waLabel) })) : null,
      ig ? h("p", { class: "pm-tip", text: t("dmTip") }) : null,
      h("div", { class: "pm-secondary" },
        phoneUrl() ? h("a", { class: "btn btn-outline btn-sm", href: phoneUrl() }, icon("phone"), h("span", { text: t("callUs") + " · " + phoneLabel() })) : null,
        h("button", { type: "button", class: "btn btn-ghost btn-sm", onclick: () => shareProduct(p) }, icon("share"), h("span", { text: t("share") }))
      )
    );

    return h("div", { class: "pm-layout" },
      h("div", { class: "pm-gallery" }, gallery.el),
      h("div", { class: "pm-details" },
        (p.badges.length || p.sample) ? h("div", { class: "pm-badges" }, badgeList(p), p.sample ? sampleTag() : null) : null,
        category ? h("p", { class: "pm-cat", text: category }) : null,
        h("h2", { class: "pm-title", id: "pm-title", dir: "auto", text: name }),
        stats.count ? h("button", {
          type: "button",
          class: "pm-rating",
          onclick: () => { const el = $("#pm-reviews"); if (el) el.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" }); }
        }, stars(stats.avg), h("span", { text: stats.avg.toFixed(1) + " · " + tCount("reviewsCount", stats.count, { count: stats.count }) })) : null,
        h("p", { class: "pm-price" + (price ? "" : " is-dm"), text: price || t("dmForPrice") }),
        short ? h("p", { class: "pm-short", dir: "auto", text: short }) : null,
        description ? h("div", { class: "pm-desc", dir: "auto", text: description }) : null,
        actions,
        h("section", { class: "pm-reviews", id: "pm-reviews", "aria-labelledby": "pm-reviews-title" },
          h("h3", { id: "pm-reviews-title", text: t("productReviewsTitle") }),
          productReviews.length
            ? h("div", { class: "pm-review-list" }, productReviews.map((r) => reviewCard(r, true)))
            : h("p", { class: "muted", text: t("noProductReviews") }),
          REVIEW_FORM ? h("button", { type: "button", class: "btn btn-outline btn-sm pm-write-review", onclick: () => openReviewForm(p.id), text: t("writeReview") }) : null
        )
      )
    );
  }

  /** Order: as chosen in the admin page; otherwise cover photo, then videos, then the other photos. */
  function galleryItems(p) {
    if (p.media.length) return p.media.slice();
    const media = [];
    if (p.images.length) media.push({ type: "image", src: p.images[0] });
    p.videos.forEach((src) => media.push({ type: "video", src: src }));
    p.images.slice(1).forEach((src) => media.push({ type: "image", src: src }));
    return media;
  }

  /**
   * Swipeable gallery (native scroll-snap) with arrows, dots and keyboard support.
   * Returns { el, next(), prev() }.
   */
  function buildGallery(p, name) {
    const media = galleryItems(p);
    if (!media.length) media.push({ type: "image", src: "" });
    const total = media.length;
    let photoNumber = 0;

    const track = h("div", { class: "gallery-track", role: "group", "aria-label": t("galleryLabel", { name: name }), tabindex: total > 1 ? "0" : null },
      media.map((m, i) =>
        h("div", { class: "gallery-slide" + (m.type === "video" ? " is-video" : ""), role: "group", "aria-label": t("imageOf", { n: i + 1, total: total }) },
          m.type === "video"
            ? makeVideo(m.src, t("videoLabel", { name: name }))
            : makeImage(m.src, t("productImageAlt", { name: name, n: ++photoNumber }), { eager: true })
        )
      )
    );
    const root = h("div", { class: "gallery" }, track);
    const api = { el: root, next: () => {}, prev: () => {} };
    if (total < 2) return api;

    let index = 0;
    const dots = media.map((m, i) =>
      h("button", { type: "button", class: "gallery-dot" + (m.type === "video" ? " is-video" : ""), "aria-label": t("imageOf", { n: i + 1, total: total }), onclick: () => go(i) })
    );
    root.append(
      h("button", { type: "button", class: "icon-btn gallery-arrow is-prev", "aria-label": t("prevImage"), onclick: () => go(index - 1) }, icon("chevronLeft")),
      h("button", { type: "button", class: "icon-btn gallery-arrow is-next", "aria-label": t("nextImage"), onclick: () => go(index + 1) }, icon("chevronRight")),
      h("div", { class: "gallery-dots" }, dots)
    );

    function setIndex(i) {
      if (i !== index) $$("video", track).forEach((v) => { if (!v.paused) v.pause(); }); // stop a video when swiping away
      index = i;
      dots.forEach((d, j) => d.setAttribute("aria-current", j === i ? "true" : "false"));
    }
    function go(i) {
      i = (i + total) % total; // wrap around
      const width = track.clientWidth;
      // In right-to-left pages, scrollLeft counts negative.
      track.scrollTo({ left: i * width * (isRTL() ? -1 : 1), behavior: reducedMotion() ? "auto" : "smooth" });
      setIndex(i);
    }
    let frame = 0;
    track.addEventListener("scroll", () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const width = track.clientWidth || 1;
        setIndex(Math.min(total - 1, Math.round(Math.abs(track.scrollLeft) / width)));
      });
    }, { passive: true });

    setIndex(0);
    api.next = () => go(index + 1);
    api.prev = () => go(index - 1);
    return api;
  }

  /* ===================================================================
     12. PHOTO LIGHTBOX
     =================================================================== */
  function openLightbox(src, alt, caption) {
    const lb = $("#lightbox");
    const img = $("#lightbox-img");
    img.classList.remove("is-placeholder");
    img.src = src || PATHS.placeholder;
    img.alt = alt || "";
    $("#lightbox-caption").textContent = caption || "";
    openLayer(lb, () => closeLayer(lb));
  }

  /* ===================================================================
     12b. "WRITE A REVIEW" FORM
     Sends to /api/reviews. Nothing appears on the shop until it's
     approved in the admin page. Cloudflare Turnstile (the "are you
     human" check) is only loaded when the form is opened.
     =================================================================== */
  const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  const REVIEW_ERRORS = {
    "need-rating": "reviewFormNeedRating",
    "need-text": "reviewFormNeedText",
    "photo-too-big": "reviewFormErrorPhoto",
    "photo-type": "reviewFormErrorPhoto",
    "too-many": "reviewFormErrorLimit",
    "check-failed": "reviewFormErrorCheck",
    "check-unavailable": "reviewFormErrorCheck",
    "reviews-off": "reviewFormErrorOff",
    "busy": "reviewFormErrorOff"
  };
  const review = { rating: 0, text: "", name: "", productId: "", photo: null, photoUrl: "", sending: false };
  const human = { loading: null, widget: null, token: "", waiting: [], failed: false };

  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (!human.loading) {
      human.loading = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = TURNSTILE_SRC;
        s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
        s.onerror = () => { human.loading = null; reject(new Error("turnstile")); };
        document.head.appendChild(s);
      });
    }
    return human.loading;
  }

  function gotToken(value) {
    human.token = value || "";
    human.waiting.splice(0).forEach((fn) => fn(human.token));
  }

  /** The check usually finishes on its own while the customer types. */
  function waitForToken(ms) {
    if (human.token || human.failed) return Promise.resolve(human.token);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        human.waiting = human.waiting.filter((fn) => fn !== done);
        resolve("");
      }, ms);
      function done(tok) { clearTimeout(timer); resolve(tok); }
      human.waiting.push(done);
    });
  }

  function startHumanCheck(box) {
    human.token = "";
    human.failed = false;
    loadTurnstile().then((ts) => {
      if (!document.contains(box)) return;
      if (human.widget != null) { try { ts.remove(human.widget); } catch (e) { /* already gone */ } }
      human.widget = ts.render(box, {
        sitekey: REVIEW_FORM.siteKey,
        action: "review",
        theme: "dark",
        size: "flexible",
        appearance: "interaction-only", // only visible if Cloudflare needs the customer to tick a box
        language: state.lang,
        callback: gotToken,
        "expired-callback": () => { human.token = ""; },
        "error-callback": () => { gotToken(""); }
      });
    }).catch(() => { human.failed = true; gotToken(""); }); // blocked or offline
  }

  function resetHumanCheck() {
    human.token = "";
    if (window.turnstile && human.widget != null) { try { window.turnstile.reset(human.widget); } catch (e) { /* ignore */ } }
  }

  /** Shrink and re-save the photo as JPEG – this also removes hidden data like the GPS location. */
  async function preparePhoto(file) {
    let src = null;
    if (window.createImageBitmap) {
      try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) { src = null; }
    }
    if (!src) {
      const url = URL.createObjectURL(file);
      try {
        src = new Image();
        src.src = url;
        await src.decode();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    }
    const w = src.width || src.naturalWidth;
    const hgt = src.height || src.naturalHeight;
    if (!w || !hgt) throw new Error("photo");
    const scale = Math.min(1, 1600 / Math.max(w, hgt));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(hgt * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    if (src.close) src.close();
    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("photo"))), "image/jpeg", 0.82);
    });
  }

  function setReviewPhoto(blob) {
    if (review.photoUrl) URL.revokeObjectURL(review.photoUrl);
    review.photo = blob;
    review.photoUrl = blob ? URL.createObjectURL(blob) : "";
  }

  function resetReview() {
    setReviewPhoto(null);
    review.rating = 0;
    review.text = "";
    review.name = "";
    review.productId = "";
  }

  function openReviewForm(productId) {
    if (!REVIEW_FORM) return;
    if (productId) review.productId = productId;
    const modal = $("#review-modal");
    fill($("#rf-body"), reviewFormView());
    if (!isOpen(modal)) openLayer(modal, closeReviewForm);
  }

  function closeReviewForm() {
    if (review.sending) return;
    closeLayer($("#review-modal"));
  }

  function reviewFormView() {
    const status = h("p", { class: "rf-status", role: "status", "aria-live": "polite" });
    const say = (key) => { status.textContent = key ? t(key) : ""; status.classList.toggle("is-error", !!key); };

    // Stars
    const starInputs = [];
    const starRow = h("div", { class: "rf-stars" }, [1, 2, 3, 4, 5].map((n) => {
      const input = h("input", { type: "radio", name: "rf-rating", value: n, checked: review.rating === n, "aria-label": t("reviewFormStar", { n: n }) });
      input.addEventListener("change", () => { review.rating = n; paintStars(); say(""); });
      starInputs.push(input);
      return h("label", { class: "rf-star" }, input, h("span", { "aria-hidden": "true", text: "★" }));
    }));
    function paintStars() {
      starInputs.forEach((input, i) => input.parentNode.classList.toggle("is-on", i < review.rating));
    }
    paintStars();

    // Product
    const product = h("select", { id: "rf-product", class: "rf-input" },
      h("option", { value: "", text: t("reviewFormProductNone") }),
      state.products.map((p) => h("option", { value: p.id, selected: review.productId === p.id, text: loc(p, "name") }))
    );
    product.addEventListener("change", () => { review.productId = product.value; });

    // Text & name
    const text = h("textarea", { id: "rf-text", class: "rf-input", rows: 4, maxlength: 1000, dir: "auto", placeholder: t("reviewFormTextPlaceholder") });
    text.value = review.text;
    text.addEventListener("input", () => { review.text = text.value; });
    const name = h("input", { id: "rf-name", class: "rf-input", type: "text", maxlength: 40, dir: "auto", autocomplete: "given-name", "aria-describedby": "rf-name-hint" });
    name.value = review.name;
    name.addEventListener("input", () => { review.name = name.value; });

    // Photo
    const photoBox = h("div", { class: "rf-photo" });
    function drawPhoto() {
      const input = h("input", { type: "file", accept: "image/*", class: "visually-hidden", "aria-describedby": "rf-photo-hint" });
      input.addEventListener("change", async () => {
        const file = input.files && input.files[0];
        input.value = "";
        if (!file) return;
        try {
          setReviewPhoto(await preparePhoto(file));
          say("");
        } catch (e) {
          setReviewPhoto(null);
          say("reviewFormErrorPhoto");
        }
        drawPhoto();
      });
      fill(photoBox, review.photo
        ? [h("img", { src: review.photoUrl, alt: "" }),
          h("button", { type: "button", class: "btn btn-outline btn-sm", onclick: () => { setReviewPhoto(null); drawPhoto(); }, text: t("reviewFormPhotoRemove") })]
        : [h("label", { class: "btn btn-outline btn-sm rf-photo-add" }, input, icon("camera"), h("span", { text: t("reviewFormPhoto") }))]);
    }
    drawPhoto();

    // Hidden from people (robots fill it in)
    const trap = h("input", { type: "text", name: "website", tabindex: "-1", autocomplete: "off" });
    const humanBox = h("div", { class: "rf-turnstile" });
    const send = h("button", { type: "submit", class: "btn btn-primary btn-block", text: t("reviewFormSend") });

    const form = h("form", { class: "rf-form", novalidate: true },
      h("fieldset", { class: "rf-field" }, h("legend", { text: t("reviewFormRating") }), starRow),
      h("div", { class: "rf-field" }, h("label", { for: "rf-text", text: t("reviewFormText") }), text),
      state.products.length ? h("div", { class: "rf-field" }, h("label", { for: "rf-product", text: t("reviewFormProduct") }), product) : null,
      h("div", { class: "rf-field" },
        h("label", { for: "rf-name", text: t("reviewFormName") }), name,
        h("small", { id: "rf-name-hint", class: "rf-hint", text: t("reviewFormNameHint") })
      ),
      h("div", { class: "rf-field" }, photoBox, h("small", { id: "rf-photo-hint", class: "rf-hint", text: t("reviewFormPhotoHint") })),
      h("div", { class: "rf-trap", "aria-hidden": "true" }, h("label", null, "Website", trap)),
      humanBox,
      h("p", { class: "rf-privacy", text: t("reviewFormPrivacy") }),
      status,
      send
    );

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (review.sending) return;
      if (!review.rating) { say("reviewFormNeedRating"); starInputs[4].focus(); return; }
      if (str(review.text).length < 2) { say("reviewFormNeedText"); text.focus(); return; }

      review.sending = true;
      send.disabled = true;
      say("");
      send.textContent = t("reviewFormChecking");
      const token = await waitForToken(30000);
      if (!token) {
        review.sending = false;
        send.disabled = false;
        send.textContent = t("reviewFormSend");
        say("reviewFormErrorCheck");
        resetHumanCheck();
        return;
      }

      send.textContent = t("reviewFormSending");
      const body = new FormData();
      body.append("rating", String(review.rating));
      body.append("text", review.text);
      body.append("name", review.name);
      body.append("productId", review.productId);
      body.append("website", trap.value);
      body.append("token", token);
      if (review.photo) body.append("photo", review.photo, "photo.jpg");

      let code = "";
      try {
        const res = await fetch("/api/reviews", { method: "POST", body: body, credentials: "same-origin" });
        if (!res.ok) {
          let out = null;
          try { out = await res.json(); } catch (err) { /* not JSON */ }
          code = (out && out.error) || "error";
        }
      } catch (err) {
        code = "error";
      }
      review.sending = false;
      resetHumanCheck(); // each check can only be used once

      if (!code) {
        resetReview();
        fill($("#rf-body"), h("div", { class: "rf-done" },
          h("p", { class: "rf-done-icon", "aria-hidden": "true", text: "★" }),
          h("h2", { id: "rf-title", text: t("reviewFormThanksTitle") }),
          h("p", { class: "muted", text: t("reviewFormThanks") }),
          h("button", { type: "button", class: "btn btn-primary", "data-close": true, text: t("close") })
        ));
        $("#review-modal [role=dialog]").focus({ preventScroll: true });
        return;
      }
      send.disabled = false;
      send.textContent = t("reviewFormSend");
      say(REVIEW_ERRORS[code] || "reviewFormError");
    });

    startHumanCheck(humanBox);

    return h("div", { class: "rf" },
      h("h2", { id: "rf-title", text: t("reviewFormTitle") }),
      h("p", { class: "muted rf-intro", text: t("reviewFormIntro") }),
      form
    );
  }

  /* ===================================================================
     13. SHARE LINKS – #product=<id>
     Opening a product adds a history entry, so the phone's Back button
     closes the popup instead of leaving the site.
     =================================================================== */
  function productIdFromLocation() {
    const m = /^\/p\/([^/]+)\/?$/.exec(location.pathname) || /^#product=(.+)$/.exec(location.hash);
    if (!m) return "";
    try { return slugify(decodeURIComponent(m[1])); } catch (e) { return slugify(m[1]); }
  }

  function syncProductLocation() {
    const id = productIdFromLocation();
    const p = id ? state.productsById[id] : null;
    if (p) return showProduct(p);
    hideProduct();
    if (id) {
      // Unknown product (maybe removed) – clean the address and show the product list.
      try { history.replaceState(null, "", shopLocation()); } catch (e) { /* ignore */ }
      const list = $("#products");
      if (list) list.scrollIntoView();
    }
  }

  function shopLocation() {
    const path = /^\/p\//.test(location.pathname) ? "/" : location.pathname;
    return path + location.search;
  }

  function goToProduct(id) {
    const product = state.productsById[id];
    if (!product) return;
    const target = productUrl(product);
    if (location.href === target) return syncProductLocation();
    try {
      if (isOpen($("#product-modal"))) history.replaceState(history.state, "", target);
      else history.pushState({ oddboxProduct: true }, "", target);
    } catch (e) {
      location.assign(target);
      return;
    }
    syncProductLocation();
  }

  function requestCloseProduct() {
    if (history.state && history.state.oddboxProduct) {
      history.back(); // "popstate" will close the popup
      return;
    }
    try { history.replaceState(null, "", shopLocation()); } catch (e) { /* ignore */ }
    hideProduct();
  }

  function onDocumentClick(e) {
    const link = e.target.closest && e.target.closest("[data-product-link]");
    if (!link) return;
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // allow "open in new tab"
    e.preventDefault();
    goToProduct(link.getAttribute("data-product-link"));
  }

  function shareProduct(p) {
    const url = productUrl(p);
    const title = loc(p, "name") + " – " + shopName();
    if (navigator.share) {
      navigator.share({ title: title, url: url }).catch((err) => {
        if (!err || err.name !== "AbortError") copyAndTell(url);
      });
    } else {
      copyAndTell(url);
    }
  }
  function copyAndTell(url) {
    copyText(url).then((ok) => toast(ok ? t("linkCopied") : url));
  }

  /* ===================================================================
     14. FLOATING BUTTON, TOAST, CLIPBOARD
     =================================================================== */
  function initFloatingButton() {
    const btn = $("#floating-cta");
    const heroButtons = $(".hero-actions");
    if (!btn || btn.hidden) return;
    if (!("IntersectionObserver" in window) || !heroButtons) { btn.classList.add("is-visible"); return; }
    // Show the floating button once the hero buttons have scrolled out of view.
    new IntersectionObserver((entries) => {
      btn.classList.toggle("is-visible", !entries[0].isIntersecting);
    }).observe(heroButtons);
  }

  let toastTimer = 0;
  function toast(message) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2800);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(() => true, () => legacyCopy(text));
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    const active = document.activeElement;
    const area = h("textarea", { readonly: "", "aria-hidden": "true", style: "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;" });
    area.value = text;
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    area.remove();
    if (active && active.focus) active.focus({ preventScroll: true });
    return ok;
  }

  /* ===================================================================
     15. START
     =================================================================== */
  function start() {
    const langs = availableLanguages();
    const fromHtml = document.documentElement.lang;
    const fallback = langs.indexOf(CONFIG.defaultLanguage) > -1 ? CONFIG.defaultLanguage : langs[0];
    setLanguage(langs.indexOf(fromHtml) > -1 ? fromHtml : fallback, false);

    loadData();

    const productSummary = $("#server-product");
    if (productSummary) productSummary.remove();

    renderAll();

    // Language button
    $("#lang-toggle").addEventListener("click", (e) => {
      setLanguage(e.currentTarget.dataset.lang, true);
      renderAll();
    });

    // "Show more reviews"
    $("#reviews-more").addEventListener("click", () => {
      const before = state.reviewsShown;
      state.reviewsShown = Math.min(state.reviews.length, before + perPage());
      renderReviewList();
      const firstNew = $("#review-grid").children[before];
      if (firstNew) { firstNew.setAttribute("tabindex", "-1"); firstNew.focus({ preventScroll: true }); }
    });

    // "Write a review"
    $("#write-review").addEventListener("click", () => openReviewForm(""));

    // Popups: close buttons / backdrop
    $$(".layer").forEach((layer) => {
      layer.addEventListener("click", (e) => {
        if (!e.target.closest("[data-close]")) return;
        const entry = layers.find((l) => l.el === layer);
        if (entry) entry.onRequestClose();
      });
    });
    const lbImg = $("#lightbox-img");
    lbImg.addEventListener("error", () => {
      if (lbImg.classList.contains("is-placeholder")) return;
      lbImg.classList.add("is-placeholder");
      lbImg.src = PATHS.placeholder;
    });

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("click", onDocumentClick);
    window.addEventListener("popstate", syncProductLocation);
    window.addEventListener("hashchange", syncProductLocation);

    initFloatingButton();

    // Open a shared product link (#product=...) or jump to a section (#reviews)
    if (productIdFromLocation()) syncProductLocation();
    else if (location.hash.length > 1) {
      let target = null;
      try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { /* ignore */ }
      if (target) target.scrollIntoView();
    }

    document.documentElement.classList.add("is-ready");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
