/* =====================================================================
   OddBox – database (Cloudflare D1)
   ---------------------------------------------------------------------
   Every item is stored as one JSON document plus a few columns used for
   sorting and hiding. New product/review fields therefore need no
   database change. The tables are created automatically on first use.
   To add a change later: append a step to MIGRATIONS (never edit old ones).
   ===================================================================== */
import { slugify, mediaRefsIn } from "./validate.js";

const MIGRATIONS = [
  [
    `CREATE TABLE IF NOT EXISTS products (
       id TEXT PRIMARY KEY,
       position REAL NOT NULL DEFAULT 0,
       published INTEGER NOT NULL DEFAULT 1,
       data TEXT NOT NULL,
       created_at TEXT NOT NULL,
       updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS reviews (
       id TEXT PRIMARY KEY,
       position REAL NOT NULL DEFAULT 0,
       published INTEGER NOT NULL DEFAULT 1,
       data TEXT NOT NULL,
       created_at TEXT NOT NULL,
       updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS settings (
       key TEXT PRIMARY KEY,
       data TEXT NOT NULL,
       updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS meta (
       key TEXT PRIMARY KEY,
       value TEXT NOT NULL)`
  ],
  // 2: reviews sent by customers through the shop (waiting for approval),
  //    and a daily counter per visitor (a scrambled code, never the real IP address).
  [
    `CREATE TABLE IF NOT EXISTS submissions (
       id TEXT PRIMARY KEY,
       data TEXT NOT NULL,
       created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS review_limits (
       key TEXT PRIMARY KEY,
       day TEXT NOT NULL,
       count INTEGER NOT NULL)`
  ]
];

let ready = null;

export function ensureSchema(db) {
  if (!ready) {
    ready = (async () => {
      await db.batch(MIGRATIONS[0].map((sql) => db.prepare(sql)));
      const row = await db.prepare("SELECT value FROM meta WHERE key = 'schema'").first();
      let version = row ? Number(row.value) : 1;
      for (let v = version; v < MIGRATIONS.length; v++) {
        await db.batch(MIGRATIONS[v].map((sql) => db.prepare(sql)));
      }
      if (!row || version < MIGRATIONS.length) {
        await db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('schema', ?)").bind(String(MIGRATIONS.length)).run();
      }
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

const now = () => new Date().toISOString();
const parse = (row) => ({ id: row.id, ...JSON.parse(row.data), published: row.published === 1, position: row.position, updatedAt: row.updated_at });

/* ------------------------------ Reading ------------------------------- */
const PRODUCT_ORDER = "ORDER BY position ASC, created_at DESC";
const REVIEW_ORDER = "ORDER BY COALESCE(json_extract(data, '$.date'), '') DESC, created_at DESC";

/** Everything the public website needs, in one round trip. */
export async function publicData(db) {
  const [products, reviews, settings, init] = await db.batch([
    db.prepare(`SELECT id, data, published, position, updated_at FROM products WHERE published = 1 ${PRODUCT_ORDER}`),
    db.prepare(`SELECT id, data, published, position, updated_at FROM reviews WHERE published = 1 ${REVIEW_ORDER}`),
    db.prepare("SELECT data FROM settings WHERE key = 'site'"),
    db.prepare("SELECT value FROM meta WHERE key = 'initialized'")
  ]);
  return {
    initialized: init.results.length > 0,
    settings: settings.results.length ? JSON.parse(settings.results[0].data) : null,
    products: products.results.map(publicItem),
    reviews: reviews.results.map(publicItem)
  };
}

function publicItem(row) {
  const item = parse(row);
  delete item.published;
  delete item.position;
  delete item.updatedAt;
  return item;
}

export async function adminData(db) {
  const [products, reviews, settings, init, submissions] = await db.batch([
    db.prepare(`SELECT id, data, published, position, updated_at FROM products ${PRODUCT_ORDER}`),
    db.prepare(`SELECT id, data, published, position, updated_at FROM reviews ${REVIEW_ORDER}`),
    db.prepare("SELECT data FROM settings WHERE key = 'site'"),
    db.prepare("SELECT value FROM meta WHERE key = 'initialized'"),
    db.prepare("SELECT id, data, created_at FROM submissions ORDER BY created_at DESC")
  ]);
  return {
    initialized: init.results.length > 0,
    settings: settings.results.length ? JSON.parse(settings.results[0].data) : null,
    products: products.results.map(parse),
    reviews: reviews.results.map(parse),
    submissions: submissions.results.map(parseSubmission)
  };
}

export async function getItem(db, table, id) {
  const row = await db.prepare(`SELECT id, data, published, position, updated_at FROM ${table} WHERE id = ?`).bind(id).first();
  return row ? parse(row) : null;
}

/* ------------------------------ Writing ------------------------------- */
async function uniqueProductId(db, wanted) {
  const base = slugify(wanted) || "product";
  let id = base;
  for (let n = 2; await db.prepare("SELECT 1 FROM products WHERE id = ?").bind(id).first(); n++) {
    id = base.slice(0, 74) + "-" + n;
  }
  return id;
}

const randomId = (prefix) => prefix + crypto.randomUUID().replace(/-/g, "").slice(0, 12);

const markInitialized = (db) => db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('initialized', ?)").bind(now());

/** New product goes to the top of the list. */
export async function createProduct(db, clean) {
  const id = await uniqueProductId(db, clean.data.name || clean.data.nameAr);
  const top = await db.prepare("SELECT MIN(position) AS p FROM products").first();
  const position = top && top.p != null ? top.p - 1 : 0;
  const t = now();
  await db.batch([
    db.prepare("INSERT INTO products (id, position, published, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, position, clean.published ? 1 : 0, JSON.stringify(clean.data), t, t),
    markInitialized(db)
  ]);
  return getItem(db, "products", id);
}

/** New review goes to the top of the list. */
export async function createReview(db, clean) {
  const id = randomId("r-");
  const t = now();
  await db.batch([
    db.prepare("INSERT INTO reviews (id, position, published, data, created_at, updated_at) VALUES (?, 0, ?, ?, ?, ?)")
      .bind(id, clean.published ? 1 : 0, JSON.stringify(clean.data), t, t),
    markInitialized(db)
  ]);
  return getItem(db, "reviews", id);
}

export async function updateItem(db, table, id, clean) {
  const res = await db.prepare(`UPDATE ${table} SET data = ?, published = ?, updated_at = ? WHERE id = ?`)
    .bind(JSON.stringify(clean.data), clean.published ? 1 : 0, now(), id).run();
  return res.meta.changes ? getItem(db, table, id) : null;
}

export async function deleteItem(db, table, id) {
  const res = await db.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
  return res.meta.changes > 0;
}

/** Save the product order shown in the admin list (ids from top to bottom). */
export async function setProductOrder(db, ids) {
  const rows = await db.prepare("SELECT id FROM products").all();
  const known = new Set(rows.results.map((r) => r.id));
  const order = ids.filter((id) => known.has(id));
  if (!order.length) return 0;
  await db.batch(order.map((id, i) => db.prepare("UPDATE products SET position = ? WHERE id = ?").bind(i, id)));
  return order.length;
}

export async function saveSettings(db, settings) {
  await db.batch([
    db.prepare("INSERT OR REPLACE INTO settings (key, data, updated_at) VALUES ('site', ?, ?)").bind(JSON.stringify(settings), now()),
    markInitialized(db)
  ]);
}

/** First-time copy of the website files into the database. */
export async function importAll(db, { settings, products, reviews }) {
  const t = now();
  const usedIds = new Set();
  const statements = [];
  products.forEach((p, i) => {
    let base = slugify(p.id) || slugify(p.data.name || p.data.nameAr) || "product";
    let id = base;
    for (let n = 2; usedIds.has(id); n++) id = base + "-" + n;
    usedIds.add(id);
    statements.push(db.prepare("INSERT OR REPLACE INTO products (id, position, published, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, i, p.published ? 1 : 0, JSON.stringify(p.data), t, t));
  });
  reviews.forEach((r) => {
    statements.push(db.prepare("INSERT INTO reviews (id, position, published, data, created_at, updated_at) VALUES (?, 0, ?, ?, ?, ?)")
      .bind(randomId("r-"), r.published ? 1 : 0, JSON.stringify(r.data), t, t));
  });
  if (settings) {
    statements.push(db.prepare("INSERT OR REPLACE INTO settings (key, data, updated_at) VALUES ('site', ?, ?)").bind(JSON.stringify(settings), t));
  }
  statements.push(markInitialized(db));
  await db.batch(statements);
}

export async function isInitialized(db) {
  return !!(await db.prepare("SELECT 1 FROM meta WHERE key = 'initialized'").first());
}

/** Uploaded files that nothing points to any more (safe to delete). */
export async function unusedMedia(db, refs) {
  const unused = [];
  for (const ref of refs) {
    const hit = await db.prepare(
      "SELECT 1 FROM products WHERE instr(data, ?1) > 0 UNION ALL SELECT 1 FROM reviews WHERE instr(data, ?1) > 0 UNION ALL SELECT 1 FROM settings WHERE instr(data, ?1) > 0 LIMIT 1"
    ).bind(JSON.stringify(ref)).first();
    if (!hit) unused.push(ref);
  }
  return unused;
}

/* ------------------- Reviews sent by customers ------------------------ */
const parseSubmission = (row) => ({ id: row.id, ...JSON.parse(row.data), createdAt: row.created_at });

export async function countSubmissions(db) {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM submissions").first();
  return row ? row.n : 0;
}

export async function createSubmission(db, data) {
  const id = randomId("s-");
  await db.prepare("INSERT INTO submissions (id, data, created_at) VALUES (?, ?, ?)").bind(id, JSON.stringify(data), now()).run();
  return id;
}

export async function getSubmission(db, id) {
  const row = await db.prepare("SELECT id, data, created_at FROM submissions WHERE id = ?").bind(id).first();
  return row ? parseSubmission(row) : null;
}

export async function deleteSubmission(db, id) {
  const res = await db.prepare("DELETE FROM submissions WHERE id = ?").bind(id).run();
  return res.meta.changes > 0;
}

/** How many reviews this visitor sent today. */
export async function sentToday(db, key, day) {
  const row = await db.prepare("SELECT count FROM review_limits WHERE key = ? AND day = ?").bind(key, day).first();
  return row ? row.count : 0;
}

/** Count one more review for this visitor, and forget counters older than yesterday. */
export async function countSent(db, key, day, yesterday) {
  await db.batch([
    db.prepare("INSERT INTO review_limits (key, day, count) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET count = count + 1").bind(key, day),
    db.prepare("DELETE FROM review_limits WHERE day < ?").bind(yesterday)
  ]);
}

export { mediaRefsIn };
