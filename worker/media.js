/* =====================================================================
   OddBox – uploaded photos and videos (Cloudflare R2, private bucket)
   ---------------------------------------------------------------------
   Files are stored as media/<random id>.<ext>. The bucket itself is NOT
   public: visitors get the files through this Worker at /media/…
   The file type is decided from the file's own first bytes, never from
   its name, and only JPG / PNG / WebP photos and MP4 videos are allowed.
   ===================================================================== */

export const LIMITS = {
  image: 10 * 1024 * 1024, // 10 MB (the admin page shrinks photos to well under 1 MB)
  video: 60 * 1024 * 1024 // 60 MB
};

const MEDIA_KEY = /^media\/[a-z0-9-]{8,64}\.(jpg|png|webp|mp4)$/;
export const isMediaKey = (key) => MEDIA_KEY.test(key);

const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4" };

/** Detect the real file type from its first bytes. */
function sniff(bytes) {
  const b = bytes;
  const ascii = (from, to) => String.fromCharCode.apply(null, b.subarray(from, to));
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length > 8 && b[0] === 0x89 && ascii(1, 4) === "PNG" && b[4] === 0x0d && b[5] === 0x0a) return "png";
  if (b.length > 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (b.length > 12 && ascii(4, 8) === "ftyp") return "mp4";
  return "";
}

export class UploadError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status || 400;
  }
}

/**
 * Store an upload. kind: "image" | "video" | "poster".
 * A poster is the still picture shown before a video plays; it is stored
 * next to its video (media/abc.mp4 → media/abc.jpg).
 */
export async function storeUpload(env, request, kind, posterFor) {
  const declared = Number(request.headers.get("Content-Length") || 0);
  const max = kind === "video" ? LIMITS.video : LIMITS.image;
  if (declared > max) throw new UploadError("File too large (max " + Math.round(max / 1048576) + " MB).", 413);

  const body = new Uint8Array(await request.arrayBuffer());
  if (!body.length) throw new UploadError("Empty file.");
  if (body.length > max) throw new UploadError("File too large (max " + Math.round(max / 1048576) + " MB).", 413);

  const ext = sniff(body);
  const allowed = kind === "video" ? ["mp4"] : kind === "poster" ? ["jpg"] : ["jpg", "png", "webp"];
  if (!allowed.includes(ext)) {
    throw new UploadError(kind === "video" ? "Videos must be MP4 files." : "Photos must be JPG, PNG or WebP.", 415);
  }

  let key;
  if (kind === "poster") {
    if (!isMediaKey(posterFor) || !posterFor.endsWith(".mp4")) throw new UploadError("Unknown video for this cover picture.");
    if (!(await env.MEDIA.head(posterFor))) throw new UploadError("Upload the video first.", 404);
    key = posterFor.replace(/\.mp4$/, ".jpg");
  } else {
    key = "media/" + crypto.randomUUID() + "." + ext;
  }

  await env.MEDIA.put(key, body, {
    httpMetadata: { contentType: TYPES[ext], cacheControl: "public, max-age=31536000, immutable" }
  });
  return key;
}

/** Delete uploaded files (and a video's cover picture with it). */
export async function deleteMedia(env, keys) {
  const all = [];
  for (const key of keys) {
    if (!isMediaKey(key)) continue;
    all.push(key);
    if (key.endsWith(".mp4")) all.push(key.replace(/\.mp4$/, ".jpg"));
  }
  if (all.length) await env.MEDIA.delete(all);
  return all.length;
}

/** GET/HEAD /media/<file> – supports Range requests (needed for video on iPhone). */
export async function serveMedia(env, request, key) {
  if (!isMediaKey(key)) return null;
  const obj = await env.MEDIA.get(key, { onlyIf: request.headers, range: request.headers });
  if (obj === null) return null;

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("ETag", obj.httpEtag);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  headers.set("Content-Disposition", "inline");

  if (!("body" in obj) || !obj.body) return new Response(null, { status: 304, headers });

  if (request.headers.has("Range") && obj.range) {
    const r = obj.range;
    const offset = r.suffix != null ? obj.size - r.suffix : r.offset || 0;
    const length = r.suffix != null ? r.suffix : r.length != null ? r.length : obj.size - offset;
    headers.set("Content-Range", `bytes ${offset}-${offset + length - 1}/${obj.size}`);
    headers.set("Content-Length", String(length));
    return new Response(request.method === "HEAD" ? null : obj.body, { status: 206, headers });
  }
  headers.set("Content-Length", String(obj.size));
  return new Response(request.method === "HEAD" ? null : obj.body, { status: 200, headers });
}
