/* =====================================================================
   OddBox – Cloudflare Worker (the small server behind oddboxjo.com)
   ---------------------------------------------------------------------
   Public (anyone):
     /              the shop, with products/reviews/texts from the database
     /p/<id>        the shop opened on one product (with its own link preview)
     /media/<file>  uploaded photos and videos
     /api/site      the same shop data as JSON (for future apps)
     /api/reviews   the "Write a review" form (POST; waits for your approval)
     /sitemap.xml, /robots.txt
   Admin (only you – protected by Cloudflare Access AND checked here):
     /admin/        the admin page
     /api/admin/*   saving products, reviews, settings and uploads
   Everything else (css, js, images…) is served straight from the files.
   ===================================================================== */
import { checkAdmin } from "./auth.js";
import * as db from "./db.js";
import { cleanProduct, cleanReview, cleanSettings, mediaRefsIn, slugify, InputError } from "./validate.js";
import { storeUpload, deleteMedia, serveMedia, isMediaKey, UploadError, LIMITS } from "./media.js";
import { renderPage, adminBlockedPage } from "./html.js";
import * as reviewForm from "./reviews.js";

const JSON_LIMIT = 2 * 1024 * 1024;

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Strict-Transport-Security": "max-age=31536000",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin"
};

const ADMIN_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'"
].join("; ");

function json(body, status, extra) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, extra || {})
  });
}
const fail = (status, error) => json({ error }, status);

function withSecurityHeaders(response) {
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!res.headers.has(k)) res.headers.set(k, v);
  return res;
}

async function notFound(env, url) {
  const page = await env.ASSETS.fetch(new Request(new URL("/404.html", url)));
  return new Response(page.ok ? page.body : "Not found", {
    status: 404,
    headers: { "Content-Type": page.ok ? "text/html; charset=utf-8" : "text/plain; charset=utf-8" }
  });
}

const hasDatabase = (env) => !!(env.DB && typeof env.DB.prepare === "function");

async function loadPublic(env) {
  if (!hasDatabase(env)) return null;
  try {
    await db.ensureSchema(env.DB);
    return await db.publicData(env.DB);
  } catch (err) {
    console.error("[db]", err && err.message);
    return null; // the shop still works from the files in data/
  }
}

export default {
  async fetch(request, env, ctx) {
    try {
      return withSecurityHeaders(await route(request, env, ctx));
    } catch (err) {
      const status = err && err.status;
      if (status >= 400 && status < 500) return withSecurityHeaders(fail(status, err.message));
      console.error("[oddbox]", err && (err.stack || err.message));
      return withSecurityHeaders(fail(500, "Something went wrong on the server. Please try again."));
    }
  }
};

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  // www.oddboxjo.com → oddboxjo.com (one address for everything)
  if (url.hostname.startsWith("www.")) {
    url.hostname = url.hostname.slice(4);
    return Response.redirect(url.toString(), 301);
  }

  if (path.startsWith("/api/admin/") || path === "/admin" || path.startsWith("/admin/")) {
    return admin(request, env, url);
  }

  const readOnly = method === "GET" || method === "HEAD";

  if (path === "/" || path === "/index.html") {
    if (!readOnly) return fail(405, "Method not allowed");
    const data = await loadPublic(env);
    return renderPage(env, request, data, null, reviewForm.reviewFormInfo(env, data));
  }

  const productMatch = /^\/p\/([^/]+)\/?$/.exec(path);
  if (productMatch) {
    if (!readOnly) return fail(405, "Method not allowed");
    let id = "";
    try { id = slugify(decodeURIComponent(productMatch[1])); } catch (e) { id = ""; }
    const data = await loadPublic(env);
    const product = data && data.initialized ? data.products.find((p) => p.id === id) : null;
    if (!product) {
      if (data && data.initialized) return notFound(env, url);
      // Static shops still open their bundled products via the legacy links.
      const target = new URL("/", url);
      target.search = url.search;
      if (id && !(data && data.initialized)) target.hash = "product=" + encodeURIComponent(id);
      return Response.redirect(target.toString(), 302);
    }
    return renderPage(env, request, data, product, reviewForm.reviewFormInfo(env, data));
  }

  if (path.startsWith("/media/")) {
    if (!readOnly) return fail(405, "Method not allowed");
    const res = env.MEDIA ? await serveMedia(env, request, path.slice(1)) : null;
    return res || notFound(env, url);
  }

  if (path === "/api/site") {
    if (!readOnly) return fail(405, "Method not allowed");
    const data = await loadPublic(env);
    if (!data || !data.initialized) return fail(404, "The shop data is in the website files (data/).");
    return json(data, 200, { "Cache-Control": "public, max-age=60", "Access-Control-Allow-Origin": "*" });
  }

  if (path === "/api/reviews") {
    if (method !== "POST") return fail(405, "Method not allowed");
    if (!hasDatabase(env) || !env.MEDIA) return fail(403, "reviews-off");
    await db.ensureSchema(env.DB);
    return json(await reviewForm.receiveReview(request, env, url), 201);
  }

  if (path === "/robots.txt") {
    return new Response(`User-agent: *\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${url.origin}/sitemap.xml\n`, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" }
    });
  }

  if (path === "/sitemap.xml") return sitemap(env, url);

  return env.ASSETS.fetch(request);
}

/* ------------------------------ Sitemap ------------------------------- */
const xml = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]));

async function sitemap(env, url) {
  const data = await loadPublic(env);
  const urls = [`  <url><loc>${xml(url.origin + "/")}</loc></url>`];
  if (data && data.initialized) {
    for (const p of data.products) urls.push(`  <url><loc>${xml(url.origin + "/p/" + encodeURIComponent(p.id))}</loc></url>`);
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}

/* =============================== ADMIN =============================== */
async function admin(request, env, url) {
  const isApi = url.pathname.startsWith("/api/admin/");
  const auth = await checkAdmin(request, env);
  if (!auth.ok) {
    return isApi ? fail(auth.status, auth.reason) : adminBlockedPage(auth.status, auth.reason);
  }

  if (!isApi) {
    if (request.method !== "GET" && request.method !== "HEAD") return fail(405, "Method not allowed");
    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    out.headers.set("Content-Security-Policy", ADMIN_CSP);
    out.headers.set("Cache-Control", "no-store");
    out.headers.set("X-Robots-Tag", "noindex");
    return out;
  }

  // Changes must come from the admin page itself (blocks other websites from sending them).
  if (request.method !== "GET" && request.method !== "HEAD") {
    const origin = request.headers.get("Origin");
    const site = request.headers.get("Sec-Fetch-Site");
    if (origin !== url.origin || (site && site !== "same-origin")) return fail(403, "cross-site-request");
  }

  if (!hasDatabase(env)) return fail(503, "The database isn't connected yet (see README: D1 database binding \"DB\").");
  await db.ensureSchema(env.DB);
  return adminApi(request, env, url, auth);
}

async function readJson(request) {
  const type = request.headers.get("Content-Type") || "";
  if (!type.startsWith("application/json")) throw new InputError("Expected JSON.");
  if (Number(request.headers.get("Content-Length") || 0) > JSON_LIMIT) throw new InputError("Too much data in one request.");
  const raw = await request.text();
  if (raw.length > JSON_LIMIT) throw new InputError("Too much data in one request.");
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new InputError("Invalid JSON.");
  }
}

/** Delete uploaded files that were used before a change and aren't used anywhere now. */
async function cleanUpMedia(env, before, after) {
  if (!env.MEDIA) return;
  const removed = [...mediaRefsIn(before)].filter((ref) => !mediaRefsIn(after).has(ref));
  if (!removed.length) return;
  const unused = await db.unusedMedia(env.DB, removed);
  if (unused.length) await deleteMedia(env, unused);
}

/**
 * Publish a review a customer sent. The body may contain { item } with the
 * admin's edits (from the review editor); otherwise it's published as sent.
 * The waiting photo is moved to media/ only if the review still uses it.
 */
async function publishSubmission(request, env, waiting) {
  const body = await readJson(request);
  const item = body && body.item && typeof body.item === "object"
    ? Object.assign({}, body.item)
    : { name: waiting.name, rating: waiting.rating, text: waiting.text, productId: waiting.productId, photo: waiting.photo, date: waiting.date, published: true };
  const keepsPhoto = !!waiting.photo && item.photo === waiting.photo;
  let moved = "";
  if (keepsPhoto) {
    if (!env.MEDIA) return fail(503, "Photo storage isn't connected.");
    moved = await reviewForm.movePendingPhoto(env, waiting.photo);
    item.photo = moved;
  }
  let review;
  try {
    review = await db.createReview(env.DB, cleanReview(item));
  } catch (err) {
    if (moved) await deleteMedia(env, [moved]);
    throw err;
  }
  await db.deleteSubmission(env.DB, waiting.id);
  await reviewForm.deletePending(env, waiting.photo);
  return json({ ok: true, item: review }, 201);
}

const ITEM_ROUTE = /^\/api\/admin\/(products|reviews)(?:\/([^/]+))?$/;

async function adminApi(request, env, url, auth) {
  const path = url.pathname;
  const method = request.method;
  const D = env.DB;

  if (path === "/api/admin/state" && method === "GET") {
    const data = await db.adminData(D);
    return json(Object.assign(data, {
      email: auth.email,
      storage: !!env.MEDIA,
      reviewForm: { ready: reviewForm.turnstileReady(env), perDay: reviewForm.PER_DAY, maxWaiting: reviewForm.MAX_WAITING },
      limits: { imageMB: LIMITS.image / 1048576, videoMB: LIMITS.video / 1048576 }
    }));
  }

  // Reviews sent by customers: see the photo, publish, or delete.
  const pending = /^\/api\/admin\/(pending\/[0-9a-f-]{36}\.jpg)$/.exec(path);
  if (pending && method === "GET") {
    return (await reviewForm.servePending(env, pending[1])) || fail(404, "Photo not found.");
  }
  const sub = /^\/api\/admin\/submissions\/(s-[0-9a-f]{12})(\/publish)?$/.exec(path);
  if (sub) {
    const waiting = await db.getSubmission(D, sub[1]);
    if (!waiting) return fail(404, "This review was already published or deleted.");
    if (sub[2] && method === "POST") return publishSubmission(request, env, waiting);
    if (!sub[2] && method === "DELETE") {
      await db.deleteSubmission(D, waiting.id);
      await reviewForm.deletePending(env, waiting.photo);
      return json({ ok: true });
    }
  }

  if (path === "/api/admin/import" && method === "POST") {
    if (await db.isInitialized(D)) return fail(409, "The database already has your content.");
    const body = await readJson(request);
    const products = (Array.isArray(body.products) ? body.products : []).slice(0, 500).map((p) => {
      const clean = cleanProduct(Object.assign({}, p, { published: true }));
      clean.id = p && p.id;
      return clean;
    });
    const reviews = (Array.isArray(body.reviews) ? body.reviews : []).slice(0, 2000)
      .filter((r) => r && r.sample !== true)
      .map((r) => cleanReview(Object.assign({}, r, { published: true })));
    const settings = body.settings ? cleanSettings(body.settings) : null;
    await db.importAll(D, { settings, products, reviews });
    return json({ ok: true, products: products.length, reviews: reviews.length });
  }

  if (path === "/api/admin/settings" && method === "PUT") {
    const body = await readJson(request);
    const before = (await db.adminData(D)).settings;
    const settings = cleanSettings(body.settings);
    await db.saveSettings(D, settings);
    await cleanUpMedia(env, before, settings);
    return json({ ok: true, settings });
  }

  if (path === "/api/admin/products-order" && method === "PUT") {
    const body = await readJson(request);
    const ids = (Array.isArray(body.ids) ? body.ids : []).map(String).slice(0, 1000);
    return json({ ok: true, updated: await db.setProductOrder(D, ids) });
  }

  if (path === "/api/admin/media") {
    if (!env.MEDIA) return fail(503, "Photo storage isn't connected yet (see README: R2 bucket binding \"MEDIA\").");
    if (method === "POST") {
      const kind = request.headers.get("X-Media-Kind");
      if (!["image", "video", "poster"].includes(kind)) return fail(400, "Unknown upload type.");
      const ref = await storeUpload(env, request, kind, request.headers.get("X-Poster-For") || "");
      return json({ ok: true, ref });
    }
    if (method === "DELETE") {
      // Used when an upload is cancelled before saving. Files still in use are kept.
      const body = await readJson(request);
      const refs = (Array.isArray(body.refs) ? body.refs : []).map(String).filter(isMediaKey).slice(0, 50);
      const unused = await db.unusedMedia(D, refs);
      await deleteMedia(env, unused);
      return json({ ok: true, deleted: unused.length });
    }
  }

  const m = ITEM_ROUTE.exec(path);
  if (m) {
    const table = m[1]; // "products" or "reviews" (fixed by the pattern above)
    const clean = table === "products" ? cleanProduct : cleanReview;
    let id = "";
    if (m[2]) {
      try { id = decodeURIComponent(m[2]); } catch (e) { return fail(400, "Bad id."); }
    }

    if (!id && method === "POST") {
      const body = await readJson(request);
      const item = table === "products" ? await db.createProduct(D, clean(body.item)) : await db.createReview(D, clean(body.item));
      return json({ ok: true, item }, 201);
    }
    if (id && method === "PUT") {
      const body = await readJson(request);
      const before = await db.getItem(D, table, id);
      if (!before) return fail(404, "Not found – it may have been deleted.");
      const cleaned = clean(body.item);
      const item = await db.updateItem(D, table, id, cleaned);
      await cleanUpMedia(env, before, cleaned.data);
      return json({ ok: true, item });
    }
    if (id && method === "DELETE") {
      const before = await db.getItem(D, table, id);
      if (!before) return fail(404, "Not found – it may have been deleted already.");
      await db.deleteItem(D, table, id);
      await cleanUpMedia(env, before, null);
      return json({ ok: true });
    }
  }

  return fail(404, "Unknown admin request.");
}

export { UploadError };
