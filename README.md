# OddBox website

A fast website for the OddBox Instagram shop: products, real customer reviews, and
"Order on Instagram / WhatsApp / Call" buttons. It works on phones (including Instagram's in-app
browser), tablets and laptops, in English and Arabic.

- **Shop:** https://oddboxjo.com/
- **Admin page (only you):** https://oddboxjo.com/admin/

Everything is managed from the **admin page**: products, photos, videos, prices, reviews, the
announcement bar, all texts, FAQ, contact numbers, logo and link-preview picture.
You don't need to edit any file.

> **Don't upload the `myImages/` folder** to GitHub. It holds your original files (including a
> 34 MB zip). The website uses the optimised copies in `images/` and `videos/`.

---

## 1. How it works

| Part | What it does | Where |
|---|---|---|
| **GitHub** (`oddboxjo/oddbox`) | keeps the website's code and files | github.com |
| **Cloudflare Worker** `oddbox` | publishes the site at oddboxjo.com; updates itself whenever the GitHub files change | Cloudflare → Workers & Pages |
| **D1 database** `oddbox-db` | your products, reviews and texts | Cloudflare → Storage & databases → D1 |
| **R2 storage** `oddbox-media` | photos and videos you upload in the admin page (private – visitors get them through the site) | Cloudflare → Storage & databases → R2 |
| **Cloudflare Access** | the sign-in for the admin page: only your email gets in | Cloudflare → Zero Trust → Access |

The files in `data/` (`config.js`, `products.js`, `reviews.js`) are the **starting content and a
backup**. They are copied into the database once (section 3). After that, changes in those files
no longer show on the site.

---

## 2. One-time setup of the admin page

Do the steps **in this order**. The sign-in (step C) must be working before the new code is
uploaded (step E), so the admin page is never open to the public, not even for a minute.

### A. Photo storage (R2)
1. Cloudflare dashboard → **Storage & databases → R2 object storage**.
   The first time, Cloudflare asks you to activate R2 and add a card. The free plan includes
   10 GB, far more than the shop needs.
2. **Create bucket** → name: `oddbox-media` → location: Automatic → **Create bucket**.
3. Leave **Public access** switched **off**. The website shows the photos itself.

### B. Database (D1)
1. Cloudflare dashboard → **Storage & databases → D1 SQL database → Create database**.
2. Name: `oddbox-db` → **Create**.
3. Copy the **Database ID** (looks like `a1b2c3d4-…`). It goes into `wrangler.jsonc`
   (`database_id`). It isn't a password; it's fine for it to be in the public repo.

### C. Admin sign-in (Cloudflare Access)
1. Cloudflare dashboard → **Zero Trust** (may open as "Cloudflare One"). The first time, choose a
   **team name** (e.g. `oddbox`) and the **Free** plan. Cloudflare asks for payment details even
   on the Free plan, but doesn't charge you.
2. **Access controls → Applications** (older menus: Access → Applications) →
   **Create new application** → **Self-hosted and private**.
3. Application name: `OddBox admin`.
4. **Add public hostname** → Subdomain empty, Domain `oddboxjo.com`, Path `admin`.
   **Add public hostname** again → Domain `oddboxjo.com`, Path `api/admin`.
5. **Access policies → Create new policy**: name `Owner`, action **Allow**,
   **Include → Emails →** the email you log into Cloudflare with. Save, then select it in the application.
6. Login method: leave the default (sign in with your Cloudflare account). Optional: to get a code
   by email instead, add **Integrations → Identity providers → One-time PIN**.
7. **Create**. Then open the application again (**Edit**) and copy its
   **Application Audience (AUD) Tag**. Your team name is under **Zero Trust → Settings**.
8. Check: open https://oddboxjo.com/admin in a private window. You should see Cloudflare's
   sign-in page.

### D. Secrets for the Worker
Cloudflare → **Workers & Pages → oddbox → Settings → Variables and Secrets → Add**.
Choose type **Secret** for all three (so they're never in the public code):

| Name | Value |
|---|---|
| `ACCESS_TEAM_DOMAIN` | your team name from step C1, e.g. `oddbox` |
| `ACCESS_AUD` | the AUD tag from step C7 |
| `ADMIN_EMAILS` | your email (same as in the policy). Several people: separate with commas |

Until all three are set, the admin page refuses everyone.

### E. Upload the new code
1. In **Workers & Pages → oddbox → Settings → Build**, check:
   Build command **empty**, Deploy command `npx wrangler deploy`, Root directory `/`.
2. Upload the changed files to GitHub (**Add file → Upload files → Commit changes**).
   On a Mac, press **Cmd + Shift + .** in Finder first. That shows the hidden files
   `.assetsignore` and `.gitignore`, which must be uploaded too.
3. Cloudflare publishes the update in 1–2 minutes (**Workers & Pages → oddbox → Deployments**).

### F. First sign-in
1. Open https://oddboxjo.com/admin/ and sign in (with your Cloudflare account, or the emailed code if you turned on One-time PIN).
2. Tap **Copy my current website content**. Your products, reviews and texts move into the
   database. From now on you work in the admin page.

---

## 3. Using the admin page

**Products**
- **+ Add product** → add photos (the first one is the cover), optional videos, the name and texts
  in English and Arabic, category, price and labels → **Add product**.
- **Price:** `19`, `12.5`, sizes with different prices `48-56`, or empty for "DM for price".
- **Labels:** New, Bestseller, Sold out (stays visible, greyed, with "Ask about restock"),
  Coming soon (pre-order buttons).
- **Show on the website** unticked = hidden, without deleting it.
- **↑ ↓** in the list changes the order on the shop.
- **Delete product** removes it and its uploaded photos for good.

**Photos & videos**
- Photos are made smaller and re-saved automatically in your phone/computer before upload.
  This also removes hidden data such as GPS location. Tall photos (9:16 posters) look best.
  Cards show them at 2:3, and the full photo shows when the product is opened.
- Videos: **MP4**, up to 60 MB. iPhone videos work when the camera is set to
  **Settings → Camera → Formats → Most Compatible**. HEVC videos are refused because many
  Android phones can't play them. A cover picture is made automatically.

**Reviews**
- **+ Add review** → name, city, stars, text, date, product and an optional photo.
- Before posting: **ask the customer's permission**, use their **first name or initials only**,
  **cover usernames and profile pictures** in DM screenshots, and never show phone numbers,
  addresses or order numbers. **Never post invented reviews.**
- Want customers to send reviews through a form? Put a Google Form link in
  **Site & texts → Contact → Review form link**.

**Site & texts**
- **Contact:** Instagram, WhatsApp (`962…` format; typing `07…` converts automatically),
  phone number, review form link.
- **Shop name, logo & link preview** picture.
- **Languages, prices & reviews:** English/Arabic, first-visit language, hide all prices,
  number of reviews before "Show more".
- **Announcement bar:** a short message at the very top (e.g. "Free delivery this week!").
  Empty = hidden.
- Every text on the site in **English and Arabic**, including **How to order** steps and **FAQ**
  (add, remove, reorder). An empty Arabic field uses the English text.
- **Download backup:** saves products, reviews and texts in one file. Do this now and then.

Changes show on the shop as soon as you save. Refresh the shop page to see them.

**Sign-in:** a sign-in lasts about a day. If the admin page says your
sign-in expired, tap **Sign in again**.

---

## 4. Instagram bio and story links

- **Bio:** Instagram → Edit profile → **Links** → `https://oddboxjo.com`
- **One product in a story:** open the product on the site → **Share this product** (it copies the
  link) → in your story add the **Link sticker** and paste it. Links look like
  `https://oddboxjo.com/p/balance-bike`. When shared in WhatsApp or Instagram DMs they show
  **that product's** photo and name.
- Order buttons open an Instagram DM or WhatsApp (with the product name already typed), or call you.

---

## 5. Costs and limits

| Service | Plan | Cost |
|---|---|---|
| Domain `oddboxjo.com` (Cloudflare Registrar) | yearly, keep **auto-renew** on | ≈ $10.5 / year |
| Workers (the site) | Free: 100,000 requests a day | $0 |
| D1 database | Free: 5 GB | $0 |
| R2 storage | Free: 10 GB | $0 (card on file) |
| Zero Trust / Access | Free: up to 50 users | $0 |

A small shop stays well inside the free limits. If the shop ever gets very busy, the Workers
paid plan is $5/month. Cloudflare emails you before anything is charged.

---

## 6. If something goes wrong

- **Admin page says "isn't switched on yet":** one of the three secrets (section 2D) is missing or
  misspelled.
- **"This email address isn't allowed":** the email isn't in `ADMIN_EMAILS` or in the Access policy.
- **Uploads say storage isn't connected:** the R2 bucket isn't named `oddbox-media`, or the update
  wasn't deployed. Check **Workers & Pages → oddbox → Deployments**.
- **The deploy failed:** open the failed deployment's log. The usual cause is the `database_id` in
  `wrangler.jsonc` not matching the D1 database.
- **Shop shows old content:** refresh the page. If the database ever can't be reached, the
  shop automatically falls back to the files in `data/`.
- **Restore something:** Cloudflare keeps a short restore history of the database
  (D1 → oddbox-db → **Time Travel**), and you have your downloaded backups.

---

## 7. Your domain (oddboxjo.com)

- Registered at Cloudflare. Keep auto-renew on.
- Connected in **Workers & Pages → oddbox → Domains & Routes** (`oddboxjo.com` and
  `www.oddboxjo.com`; `www` automatically forwards to `oddboxjo.com`).
- Everything uses relative addresses, so a new domain only needs changing in Cloudflare and in
  the 3 lines marked ★ in `index.html` (the link previews used without the database).

---

## 8. Privacy & safety

- **No tracking or analytics.** No customer accounts, and no customer data is stored.
  The repository is **public**, so never put personal information or passwords in it.
- **Admin:** two locks. Cloudflare Access lets only your email reach `/admin` and `/api/admin`,
  and the Worker checks Cloudflare's signed sign-in pass on every admin request.
- **Uploads:** only real JPG/PNG/WebP photos and MP4 videos are accepted, checked from the file's
  contents. They are stored under random names in a private bucket.
- **Safety headers:** the site tells browsers to refuse scripts that aren't its own, to refuse
  showing the site inside other websites, and to use https only.
- The only outside service is the free **Google Fonts** font (Arabic text and headings).

---

## 9. For developers

| Path | Purpose |
|---|---|
| `index.html`, `css/`, `js/app.js` | the shop page (works with or without the server) |
| `admin/` | the admin page (`index.html`, `admin.js`, `admin.css`) |
| `worker/index.js` | the server: routes, page rendering, admin API |
| `worker/auth.js` | Cloudflare Access JWT check (RS256, team certs, AUD, email allow-list) |
| `worker/db.js` | D1 tables (created automatically) + queries. Add schema changes to `MIGRATIONS` |
| `worker/media.js` | R2 uploads (type sniffing, size limits) and serving (Range support) |
| `worker/validate.js` | cleaning of everything the admin sends |
| `worker/html.js` | puts the data and link-preview tags into `index.html`, CSP with nonce |
| `wrangler.jsonc` | Worker settings: bindings `DB`, `MEDIA`, `ASSETS`, routes handled by the Worker |
| `.assetsignore` | files that are **not** published (worker code, README, …) |
| `_headers` | security headers for the static files |
| `data/*.js` | starting content / fallback when there's no database |
| `404.html` | "page not found" |

- **Public JSON:** `GET /api/site` returns the published settings, products and reviews (for a
  future app or a Shopify move).
- **Local test:** `npx wrangler dev --local --ip 127.0.0.1`. Admin requests need a signed
  Access token. For local tests, put test keys in `ACCESS_TEST_JWKS`. These are only accepted
  on `127.0.0.1`/`localhost`.
- **Without a server:** double-click `index.html`. It runs from the `data/` files
  (handy to check the design offline).
- **Moving to Shopify later:** product fields map directly: `id` → Handle, `name` → Title,
  `description` → Body, `category` → Type, `price` → Variant Price, `badges` → Tags,
  `images` → Image Src (`https://oddboxjo.com/media/…`).
