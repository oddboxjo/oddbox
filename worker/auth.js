/* =====================================================================
   OddBox – admin sign-in check
   ---------------------------------------------------------------------
   Signing in is done by Cloudflare Access (Zero Trust → Access →
   Applications). Access only lets your email through to /admin and
   /api/admin, and adds a signed pass (a JWT) to every request it allows.
   This file double-checks that pass on every admin request:
     • signed by YOUR Access team (RS256, keys from the team's certs URL)
     • made for the OddBox admin application (audience tag)
     • not expired
     • for an email listed in ADMIN_EMAILS
   Until the three Worker secrets below are set, every admin request is
   refused.
     ACCESS_TEAM_DOMAIN  e.g. "oddbox" or "oddbox.cloudflareaccess.com"
     ACCESS_AUD          the application's "Application Audience (AUD) Tag"
     ADMIN_EMAILS        your email (several: separate with commas)
   ===================================================================== */

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const KEY_CACHE_MS = 10 * 60 * 1000;
let keyCache = { url: "", at: 0, keys: [] };

function base64UrlBytes(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const base64UrlJson = (s) => JSON.parse(decoder.decode(base64UrlBytes(s)));

/** "oddbox" / "oddbox.cloudflareaccess.com" / "https://oddbox.cloudflareaccess.com" → "https://oddbox.cloudflareaccess.com" */
export function accessTeamOrigin(env) {
  let team = String(env.ACCESS_TEAM_DOMAIN || "").trim().toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
  if (!team) return "";
  if (!team.endsWith(".cloudflareaccess.com")) team += ".cloudflareaccess.com";
  return /^[a-z0-9-]+\.cloudflareaccess\.com$/.test(team) ? "https://" + team : "";
}

function adminEmails(env) {
  return String(env.ADMIN_EMAILS || "").toLowerCase().split(/[\s,;]+/).filter((e) => e.includes("@"));
}

/** Local testing only (wrangler dev on 127.0.0.1): test keys instead of Cloudflare's. */
function localTestKeys(env, url) {
  const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  if (!local || !env.ACCESS_TEST_JWKS) return null;
  return JSON.parse(env.ACCESS_TEST_JWKS).keys || [];
}

async function signingKeys(certsUrl, refresh) {
  const age = keyCache.url === certsUrl ? Date.now() - keyCache.at : Infinity;
  // Re-download at most once a minute, even when asked to refresh.
  if (age < KEY_CACHE_MS && (!refresh || age < 60 * 1000)) return keyCache.keys;
  const res = await fetch(certsUrl);
  if (!res.ok) throw new Error("Access certs: HTTP " + res.status);
  const body = await res.json();
  keyCache = { url: certsUrl, at: Date.now(), keys: Array.isArray(body.keys) ? body.keys : [] };
  return keyCache.keys;
}

const deny = (status, reason) => ({ ok: false, status, reason });

/**
 * Returns { ok: true, email } for a signed-in admin, otherwise
 * { ok: false, status, reason }. Never throws.
 */
export async function checkAdmin(request, env) {
  const url = new URL(request.url);
  const team = accessTeamOrigin(env);
  const audience = String(env.ACCESS_AUD || "").trim();
  const allowed = adminEmails(env);
  if (!team || !audience || !allowed.length) return deny(503, "not-configured");

  const token = request.headers.get("Cf-Access-Jwt-Assertion") || "";
  const parts = token.split(".");
  if (parts.length !== 3) return deny(401, "not-signed-in");

  try {
    const header = base64UrlJson(parts[0]);
    const claims = base64UrlJson(parts[1]);
    if (header.alg !== "RS256" || typeof header.kid !== "string") return deny(401, "bad-token");

    const testKeys = localTestKeys(env, url);
    const certsUrl = team + "/cdn-cgi/access/certs";
    let keys = testKeys || (await signingKeys(certsUrl, false));
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk && !testKeys) {
      keys = await signingKeys(certsUrl, true); // Cloudflare rotates keys every few weeks
      jwk = keys.find((k) => k.kid === header.kid);
    }
    if (!jwk || jwk.kty !== "RSA") return deny(401, "unknown-key");

    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const signed = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      base64UrlBytes(parts[2]),
      encoder.encode(parts[0] + "." + parts[1])
    );
    if (!signed) return deny(401, "bad-signature");

    const now = Math.floor(Date.now() / 1000);
    if (typeof claims.exp !== "number" || claims.exp < now - 30) return deny(401, "expired");
    if (typeof claims.nbf === "number" && claims.nbf > now + 60) return deny(401, "not-yet-valid");
    if (claims.iss !== team) return deny(401, "wrong-issuer");
    const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!auds.includes(audience)) return deny(401, "wrong-audience");

    const email = String(claims.email || "").toLowerCase();
    if (!email || !allowed.includes(email)) return deny(403, "not-allowed");
    return { ok: true, email };
  } catch (err) {
    console.error("[admin auth]", err && err.message);
    return deny(401, "bad-token");
  }
}
