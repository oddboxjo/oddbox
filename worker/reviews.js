/* =====================================================================
   OddBox – reviews sent by customers ("Write a review" on the shop)
   ---------------------------------------------------------------------
   POST /api/reviews  (anyone – it's a public form)
     • must come from the shop page itself (not from another website)
     • must pass Cloudflare Turnstile (the "are you human" check)
     • at most PER_DAY reviews per visitor per day, and at most
       MAX_WAITING reviews waiting for approval in total
     • the optional photo must be a real JPG; hidden data (GPS location,
       camera details) is removed before it is stored
   Nothing is shown on the shop until it is approved in the admin page.
   Waiting photos are stored as pending/<id>.jpg – that folder is never
   served to the public (only /media/… is).
   ===================================================================== */
import * as db from "./db.js";
import { cleanSubmission } from "./validate.js";

export const PER_DAY = 3;
export const MAX_WAITING = 100;
export const PHOTO_LIMIT = 5 * 1024 * 1024; // the shop shrinks photos to well under 1 MB first
const BODY_LIMIT = PHOTO_LIMIT + 64 * 1024;
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const PENDING_KEY = /^pending\/[0-9a-f-]{36}\.jpg$/;
export const isPendingKey = (key) => PENDING_KEY.test(String(key || ""));

class FormError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

/** The two Turnstile keys are Worker secrets (see README → "Customer reviews"). */
export const turnstileReady = (env) => !!(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY);

/** What the shop page needs to show the form (null = don't show it). */
export function reviewFormInfo(env, data) {
  if (!turnstileReady(env) || !env.MEDIA || !data || !data.initialized) return null;
  if (data.settings && data.settings.customerReviews === false) return null;
  return { siteKey: String(env.TURNSTILE_SITE_KEY) };
}

const isLocal = (url) => url.hostname === "127.0.0.1" || url.hostname === "localhost";

async function passedTurnstile(env, token, ip, url) {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET_KEY);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  let out = null;
  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body: form, signal: AbortSignal.timeout(10000) });
    out = await res.json();
  } catch (err) {
    console.error("[turnstile]", err && err.message);
    throw new FormError(503, "check-unavailable");
  }
  if (!out || out.success !== true) return false;
  // Cloudflare's test keys (used on this computer only) report a dummy site and no action.
  if (!isLocal(url) && (out.hostname !== url.hostname || out.action !== "review")) return false;
  return true;
}

/** A daily code per visitor. It can't be turned back into the IP address, and changes every day. */
async function visitorKey(env, ip, day) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(env.TURNSTILE_SECRET_KEY)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("review-limit|" + day + "|" + ip)));
  return Array.from(sig.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Copy of a JPG without its hidden data: drops EXIF/XMP (APP1 – GPS location, camera,
 * date), Photoshop/IPTC (APP13), other app data and comments. Keeps colour data (APP2, APP14).
 * Returns null if the file isn't a well-formed JPG.
 */
export function stripJpeg(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const parts = [bytes.subarray(0, 2)];
  let i = 2;
  while (i + 1 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    if (marker === 0xff) { i += 1; continue; } // padding
    if (marker === 0xda) { parts.push(bytes.subarray(i)); break; } // image data starts – keep the rest
    if (marker === 0xd9) { parts.push(bytes.subarray(i, i + 2)); break; }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { parts.push(bytes.subarray(i, i + 2)); i += 2; continue; }
    if (i + 3 >= bytes.length) return null;
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    if (length < 2 || i + 2 + length > bytes.length) return null;
    const drop = (marker >= 0xe1 && marker <= 0xef && marker !== 0xe2 && marker !== 0xee) || marker === 0xfe;
    if (!drop) parts.push(bytes.subarray(i, i + 2 + length));
    i += 2 + length;
  }
  const last = parts[parts.length - 1];
  if (parts.length < 2 || (last[1] !== 0xda && last[1] !== 0xd9)) return null;
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const dayOf = (date) => date.toISOString().slice(0, 10);

/** POST /api/reviews */
export async function receiveReview(request, env, url) {
  // Only from the shop page itself.
  const origin = request.headers.get("Origin");
  const site = request.headers.get("Sec-Fetch-Site");
  if (origin !== url.origin || (site && site !== "same-origin")) throw new FormError(403, "cross-site-request");

  const D = env.DB;
  const data = await db.publicData(D);
  if (!reviewFormInfo(env, data)) throw new FormError(403, "reviews-off");

  if (!(request.headers.get("Content-Type") || "").startsWith("multipart/form-data")) throw new FormError(400, "bad-request");
  const declared = request.headers.get("Content-Length");
  if (declared == null) throw new FormError(411, "bad-request");
  if (Number(declared) > BODY_LIMIT) throw new FormError(413, "photo-too-big");

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = new Date();
  const day = dayOf(now);
  const visitor = await visitorKey(env, ip, day);
  if ((await db.sentToday(D, visitor, day)) >= PER_DAY) throw new FormError(429, "too-many");
  if ((await db.countSubmissions(D)) >= MAX_WAITING) throw new FormError(503, "busy");

  let form;
  try {
    form = await request.formData();
  } catch (err) {
    throw new FormError(400, "bad-request");
  }
  const field = (name) => {
    const v = form.get(name);
    return typeof v === "string" ? v : "";
  };

  // A field people can't see. Robots fill it in; pretend it worked and keep nothing.
  if (field("website")) return { ok: true };

  const review = cleanSubmission(
    { rating: field("rating"), text: field("text"), name: field("name"), productId: field("productId") },
    new Set(data.products.map((p) => p.id))
  );

  if (!(await passedTurnstile(env, field("token"), ip === "unknown" ? "" : ip, url))) throw new FormError(400, "check-failed");

  let photoKey = "";
  const photo = form.get("photo");
  if (photo && typeof photo === "object" && photo.size > 0) {
    if (photo.size > PHOTO_LIMIT) throw new FormError(413, "photo-too-big");
    const clean = stripJpeg(new Uint8Array(await photo.arrayBuffer()));
    if (!clean) throw new FormError(415, "photo-type");
    photoKey = "pending/" + crypto.randomUUID() + ".jpg";
    await env.MEDIA.put(photoKey, clean, { httpMetadata: { contentType: "image/jpeg" } });
  }

  try {
    await db.createSubmission(D, Object.assign(review, { photo: photoKey, date: day }));
  } catch (err) {
    if (photoKey) await env.MEDIA.delete(photoKey);
    throw err;
  }
  await db.countSent(D, visitor, day, dayOf(new Date(now.getTime() - 86400000)));
  return { ok: true };
}

/** GET /api/admin/pending/<id>.jpg – a waiting photo, for the admin page only. */
export async function servePending(env, key) {
  if (!env.MEDIA || !isPendingKey(key)) return null;
  const obj = await env.MEDIA.get(key);
  if (!obj) return null;
  return new Response(obj.body, {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(obj.size),
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition": "inline"
    }
  });
}

/** Approving: copy a waiting photo to media/ (where the shop can show it). Returns its new name. */
export async function movePendingPhoto(env, pendingKey) {
  if (!isPendingKey(pendingKey)) return "";
  const obj = await env.MEDIA.get(pendingKey);
  if (!obj) return "";
  const key = "media/" + crypto.randomUUID() + ".jpg";
  await env.MEDIA.put(key, await obj.arrayBuffer(), {
    httpMetadata: { contentType: "image/jpeg", cacheControl: "public, max-age=31536000, immutable" }
  });
  return key;
}

export async function deletePending(env, key) {
  if (env.MEDIA && isPendingKey(key)) await env.MEDIA.delete(key);
}

export { FormError };
