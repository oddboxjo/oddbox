/* =====================================================================
   OddBox – checking and cleaning everything the admin page sends.
   Only known fields are kept, texts are length-limited, and links and
   file references must look exactly like what the site expects.
   ===================================================================== */

export const BADGES = ["new", "bestseller", "sold-out", "coming-soon"];
export const LANGUAGES = ["en", "ar"];
/** Where a review was first posted ("" = sent to OddBox directly or through the website). */
export const REVIEW_SOURCES = ["google", "facebook", "instagram", "whatsapp", "tiktok", "other"];

const MEDIA_EXT = /\.(jpe?g|png|webp|gif|svg|mp4)$/i;

export class InputError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

/** Plain text: no control characters, Windows line breaks fixed, trimmed, length-limited. */
export function text(value, max) {
  if (value == null) return "";
  return String(value)
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, max);
}

/** Same rules as the website: "Cloud Lamp!" → "cloud-lamp" (Arabic letters are kept). */
export function slugify(value) {
  return String(value == null ? "" : value).trim().toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}_-]+/gu, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

/** https:// links only (or empty). */
export function httpsUrl(value) {
  const v = text(value, 500);
  if (!v) return "";
  if (!/^https:\/\/[^\s<>"'`\\]+$/i.test(v)) throw new InputError("Links must start with https://");
  try {
    new URL(v);
  } catch (e) {
    throw new InputError("That link doesn't look right: " + v.slice(0, 60));
  }
  return v;
}

/**
 * A photo/video reference: an uploaded file ("media/<id>.jpg"), a file in the
 * website folders ("images/…", "videos/…"), or a plain file name ("bike.jpg").
 */
export function mediaRef(value) {
  let v = text(value, 220).replace(/^\.?\/+/, "");
  if (!v) return "";
  if (v.includes("..") || v.includes("\\") || v.includes(":") || v.includes("//")) {
    throw new InputError("Invalid file reference: " + v.slice(0, 60));
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._\/-]*$/.test(v) || !MEDIA_EXT.test(v)) {
    throw new InputError("Invalid file reference: " + v.slice(0, 60));
  }
  return v;
}

function list(value, max, each) {
  const arr = Array.isArray(value) ? value : (value == null || value === "" ? [] : String(value).split("|"));
  const out = [];
  for (const item of arr) {
    const v = each(item);
    if (v !== "" && v != null && !out.includes(v)) out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

function isoDate(value) {
  const v = text(value, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
}

/** 19 · "12.5" · "48-56" (sizes) · "" (DM for price) */
function price(value) {
  if (value == null || value === "") return "";
  if (typeof value === "number") {
    if (!isFinite(value) || value < 0 || value > 1e7) throw new InputError("Price must be a positive number.");
    return Math.round(value * 1000) / 1000;
  }
  const v = text(value, 40);
  if (!v) return "";
  if (/^\d+(?:[.,]\d+)?$/.test(v)) return price(Number(v.replace(",", ".")));
  return v; // a range like "48-56", or a short text shown as typed
}

const bool = (v, fallback) => (v === true || v === false ? v : fallback);

/* ------------------------------ Products ------------------------------ */
export function cleanProduct(input) {
  if (!input || typeof input !== "object") throw new InputError("Missing product.");
  const data = {
    name: text(input.name, 120),
    nameAr: text(input.nameAr, 120),
    shortDescription: text(input.shortDescription, 300),
    shortDescriptionAr: text(input.shortDescriptionAr, 300),
    description: text(input.description, 6000),
    descriptionAr: text(input.descriptionAr, 6000),
    category: text(input.category, 60),
    categoryAr: text(input.categoryAr, 60),
    price: price(input.price),
    images: list(input.images, 20, mediaRef),
    videos: list(input.videos, 6, mediaRef),
    media: [], // photos and videos in the order chosen in the admin page (see below)
    badges: list(input.badges, 4, (b) => {
      const v = text(b, 20).toLowerCase().replace(/[\s_]+/g, "-");
      return BADGES.includes(v) ? v : "";
    }),
    checkoutUrl: httpsUrl(input.checkoutUrl),
    dateAdded: isoDate(input.dateAdded)
  };
  // One ordered list of photos and videos (the order customers swipe through).
  // "images" and "videos" stay in step with it – the shop uses the first photo for
  // cards and link previews. Files missing from the order are added at the end.
  if (Array.isArray(input.media) && input.media.length) {
    const media = list(input.media, 26, mediaRef);
    for (const ref of data.images.concat(data.videos)) if (!media.includes(ref)) media.push(ref);
    data.images = media.filter((ref) => !/\.mp4$/i.test(ref)).slice(0, 20);
    data.videos = media.filter((ref) => /\.mp4$/i.test(ref)).slice(0, 6);
    data.media = media.filter((ref) => data.images.includes(ref) || data.videos.includes(ref));
  }
  if (!data.media.length) delete data.media;
  if (!data.name && !data.nameAr) throw new InputError("Give the product a name.");
  return { data, published: bool(input.published, true) };
}

/* ------------------------------ Reviews ------------------------------- */
export function cleanReview(input) {
  if (!input || typeof input !== "object") throw new InputError("Missing review.");
  let rating = Math.round(Number(input.rating));
  if (!(rating >= 1)) rating = 0;
  if (rating > 5) rating = 5;
  const data = {
    name: text(input.name, 60),
    city: text(input.city, 60),
    rating,
    text: text(input.text, 3000),
    date: isoDate(input.date),
    productId: slugify(input.productId),
    photo: mediaRef(input.photo),
    source: "",
    screenshot: false // true = the photo IS the review (a screenshot from Google, Facebook…)
  };
  const source = text(input.source, 20).toLowerCase();
  if (REVIEW_SOURCES.includes(source)) data.source = source;
  data.screenshot = input.screenshot === true && !!data.photo;
  if (!data.text && !data.photo) throw new InputError("A review needs a text, a photo or a screenshot.");
  return { data, published: bool(input.published, true) };
}

/**
 * A review sent by a customer through the shop's "Write a review" form.
 * Error messages are short codes – the shop shows them in the customer's language.
 * productIds: the products that are on the shop right now (anything else is dropped).
 */
export function cleanSubmission(input, productIds) {
  let rating = Math.round(Number(input.rating));
  if (!(rating >= 1 && rating <= 5)) throw new InputError("need-rating");
  const words = text(input.text, 1000);
  if (words.length < 2) throw new InputError("need-text");
  const productId = slugify(input.productId);
  return {
    name: text(input.name, 40).replace(/\s+/g, " "),
    rating,
    text: words,
    productId: productId && productIds.has(productId) ? productId : ""
  };
}

/* ------------------------------ Settings ------------------------------ */
const TEXT_KEY = /^[A-Za-z][A-Za-z0-9_]{0,60}$/;

function cleanTexts(input) {
  const out = {};
  if (!input || typeof input !== "object") return out;
  let count = 0;
  for (const key of Object.keys(input)) {
    if (!TEXT_KEY.test(key) || ++count > 400) continue;
    const v = input[key];
    if (key === "steps") {
      out.steps = (Array.isArray(v) ? v : []).slice(0, 12)
        .map((s) => ({ title: text(s && s.title, 120), text: text(s && s.text, 800) }))
        .filter((s) => s.title || s.text);
    } else if (key === "faq") {
      out.faq = (Array.isArray(v) ? v : []).slice(0, 50)
        .map((f) => ({ q: text(f && f.q, 300), a: text(f && f.a, 3000) }))
        .filter((f) => f.q || f.a);
    } else if (typeof v === "string" || typeof v === "number") {
      out[key] = text(v, 2000);
    }
  }
  return out;
}

export function cleanSettings(input) {
  if (!input || typeof input !== "object") throw new InputError("Missing settings.");
  const languages = list(input.languages, 2, (l) => (LANGUAGES.includes(l) ? l : ""));
  if (!languages.length) languages.push("en");
  const defaultLanguage = languages.includes(input.defaultLanguage) ? input.defaultLanguage : languages[0];
  const perPage = Math.round(Number(input.reviewsPerPage));

  const settings = {
    instagramHandle: text(input.instagramHandle, 80)
      .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
      .replace(/^@/, "")
      .replace(/[/?#].*$/, "")
      .replace(/[^A-Za-z0-9._]/g, ""),
    whatsappNumber: text(input.whatsappNumber, 30).replace(/\D/g, ""),
    phoneNumber: text(input.phoneNumber, 30).replace(/[^\d+]/g, ""),
    phoneDisplay: text(input.phoneDisplay, 40),
    reviewFormUrl: httpsUrl(input.reviewFormUrl),
    shopName: text(input.shopName, 60) || "OddBox",
    logoImage: mediaRef(input.logoImage),
    ogImage: mediaRef(input.ogImage),
    showPrices: bool(input.showPrices, true),
    languages,
    defaultLanguage,
    reviewsPerPage: perPage >= 1 && perPage <= 60 ? perPage : 6,
    customerReviews: bool(input.customerReviews, true), // "Write a review" form on the shop
    text: {}
  };
  const texts = input.text && typeof input.text === "object" ? input.text : {};
  for (const lang of LANGUAGES) settings.text[lang] = cleanTexts(texts[lang]);
  return settings;
}

/** Every uploaded file ("media/…") a piece of data points to. */
export function mediaRefsIn(value) {
  const found = new Set();
  (function walk(v) {
    if (typeof v === "string") {
      if (/^media\/[a-z0-9-]+\.(jpg|png|webp|mp4)$/.test(v)) found.add(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  })(value);
  return found;
}
