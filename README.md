# OddBox website

A simple, fast website for the OddBox Instagram shop: products, real customer reviews, and
"Order on Instagram / WhatsApp" buttons. It works on phones (including Instagram's in-app
browser), tablets and laptops, in English and Arabic.

**Live address:** https://oddboxjo.github.io/oddbox/

You never need to touch HTML. Everything you'll change lives in **three files**:

| File | What it holds |
|---|---|
| `data/products.js` | your products |
| `data/reviews.js` | customer reviews |
| `data/config.js` | Instagram, WhatsApp, texts, FAQ, delivery/payment/returns, languages |

Photos go in `images/products/` and `images/reviews/`, product videos in `videos/`.

> **Don't upload the `myImages/` folder.** It holds your original files (including a 34 MB zip and
> the full-size videos). The website uses the optimised copies in `images/` and `videos/`.

<details>
<summary>All files in this folder</summary>

| Path | Purpose |
|---|---|
| `index.html` | the page itself (plus the link-preview settings) |
| `css/style.css` | look & colours |
| `js/app.js` | the logic – no need to edit |
| `data/config.js` | shop settings & texts |
| `data/products.js` | product list |
| `data/reviews.js` | review list |
| `images/products/` | product photos |
| `images/reviews/` | customer photos / DM screenshots |
| `videos/` | product videos (`.mp4`) + their cover pictures (`.jpg`, same name) |
| `images/logo.png` | your logo (transparent background) |
| `images/og-image.png` | picture shown when the link is shared (1200×630) |
| `images/favicon.svg`, `favicon-32.png`, `apple-touch-icon.png` | browser-tab / home-screen icons |
| `images/placeholder.svg` | shown automatically when a photo is missing |
| `.nojekyll` | tells GitHub Pages to publish the files as they are (keep it) |
| `.gitignore` | keeps `myImages/` out of the repository if you use git |

</details>

---

## 1. Put the site online (GitHub Pages)

1. Upload all the files to https://github.com/oddboxjo/oddbox (branch `main`):
   **Add file → Upload files**, drag in everything from this folder **except `myImages`**, then **Commit changes**.
   - On a Mac, `.nojekyll` is hidden. In Finder press **Cmd + Shift + .** to show it so it gets uploaded too.
2. In the repository go to **Settings → Pages**.
3. Under **Build and deployment → Source** choose **Deploy from a branch**.
4. Branch: **main**, folder: **/ (root)** → **Save**.
5. Wait 1–2 minutes. The site is live at **https://oddboxjo.github.io/oddbox/**

After that, every change you commit goes live automatically in about a minute.
(If you don't see a change, refresh the page, or open it in a private window.)

---

## 2. Add a product

**Step 1 – upload the photos**
1. Open the folder `images/products/` on github.com.
2. **Add file → Upload files** → drag in the photos → **Commit changes**.
3. Use simple file names: lowercase, no spaces, e.g. `cloud-lamp-1.jpg`, `cloud-lamp-2.jpg`.

**Step 2 – add the product details**
1. Open `data/products.js` → click the pencil ✏️ (top right).
2. At the top of the file there's a **TEMPLATE**. Copy it and paste it on a new line right under
   `window.PRODUCTS = [`.
3. Fill it in. Example:

```js
    {
      id: "cloud-lamp",
      name: "Cloud Sunset Lamp",
      shortDescription: "A soft, glowing cloud that makes any room feel cozy.",
      description: "Warm, dimmable light.\nUSB powered.\nGreat as a gift.",
      price: 18,
      category: "Home",
      images: ["cloud-lamp-1.jpg", "cloud-lamp-2.jpg"],
      badges: ["new"],
      dateAdded: "2026-12-29",
      nameAr: "مصباح الغيمة",
      shortDescriptionAr: "غيمة مضيئة بإضاءة ناعمة.",
      descriptionAr: "",
      categoryAr: "المنزل"
    },
```

4. **Commit changes**.

**Adding a video (optional)**
1. Export the video as **.mp4** (H.264), ideally **720 px wide** and **under ~8 MB**
   (on iPhone: share the video → "Save to Files" usually gives a smaller copy; or use a free tool
   like https://handbrake.fr with the "Fast 720p30" preset).
2. Upload it to the `videos/` folder, plus a **cover picture with the same name** ending in `.jpg`
   (e.g. `bike-ride.mp4` + `bike-ride.jpg`). The cover shows before the customer presses play.
3. In the product, add `videos: ["bike-ride.mp4"],`. The video appears as the 2nd slide and the card gets a "▶ Video" tag.
   Videos only download when a customer presses play, so they don't slow the site down.

Tips
- `id` must be unique: lowercase, dashes instead of spaces. It's used in share links
  (`#product=cloud-lamp`) and to connect reviews to the product.
- The **first** image is the cover photo on the product card.
- `price`: a number only, no currency. For sizes with different prices write a range, e.g. `price: "48-56"`
  (shows "48–56 JOD") and list each size's price in the description. Write `price: ""` to show "DM for price".
  To hide **all** prices, set `showPrices: false` in `data/config.js`.
- `\n` inside a description starts a new line.
- Arabic fields (`nameAr`, …) are optional. If empty, the English text is shown in Arabic mode.
- Keep the punctuation: every product is wrapped in `{ }` and followed by a comma `,`, and
  every text is inside quotes `" "`. Need an apostrophe? Use the curly one: `’`.
- Newest `dateAdded` shows first. Categories (filter buttons) are created automatically.

---

## 3. Add a customer review

**First, the rules (please follow them every time):**
- ✅ Ask the customer for permission to post their review.
- ✅ Use their **first name or initials only** (e.g. "Lina" or "R. A.").
- ✅ In DM screenshots, **blur or cover** their username and profile picture
  (on iPhone: Photos → Edit → Markup; on Android: Google Photos → Edit → Markup).
- ❌ Never post phone numbers, addresses or order numbers.
- ❌ Never write or post a review a real customer didn't give you.

**Steps**
1. (Optional) Upload the photo or screenshot to `images/reviews/`.
2. Open `data/reviews.js` → ✏️ → copy the TEMPLATE → paste it right under `window.REVIEWS = [`.
3. Fill it in:

```js
    {
      name: "Lina",
      rating: 5,
      text: "Exactly like the photos, arrived in 2 days!",
      date: "2026-12-29",
      productId: "cloud-lamp",
      photo: "lina-lamp.jpg",
      city: "Amman"
    },
```

4. **Commit changes**.

- `productId` (optional) is the product's `id`. The review then also shows inside that product.
- `photo` (optional): reviews with a photo get highlighted, and customers can tap to enlarge.
- The star average and review count at the top of the site are calculated automatically.

**Collecting reviews with a Google Form (optional):** create a form (name, rating, review,
permission checkbox), paste its link into `reviewFormUrl` in `data/config.js`, and a
"Bought from us? Leave a review" button appears. Form answers stay **private** in your Google
account. Copy only the approved ones into `data/reviews.js` by hand.

---

## 4. Mark a product sold out, new, bestseller or coming soon

In `data/products.js`, change the product's `badges`:

| You want | Write |
|---|---|
| New | `badges: ["new"]` |
| Bestseller | `badges: ["bestseller"]` |
| Sold out (stays visible, greyed out, with an "Ask about restock" button) | `badges: ["sold-out"]` |
| Coming soon (with a "Pre-order" button) | `badges: ["coming-soon"]` |
| Two at once | `badges: ["sold-out", "bestseller"]` |
| No badge | `badges: []` |

---

## 5. Photo tips

- **Size:** about **1200 px wide**. Bigger photos only make the site slower.
- **Format:** **JPG** or **WebP**, under **~300 KB** each.
  Free tool: https://squoosh.app (drop the photo in, pick WebP or MozJPEG, set width to 1200).
- **Shape:** your story-style posters (9:16) work well: cards show them at **2:3** (only the very top
  and bottom are trimmed) and the full poster is shown when the product is opened.
  Keep important text away from the top and bottom ~8% of a poster.
  If you later use normal square or 4:5 photos, change `--card-image-ratio` in `css/style.css`
  to `1 / 1` or `4 / 5`.
- Use your own photos: real photos build trust.
- File names: lowercase, no spaces (`blue-mug-1.jpg`, not `Blue Mug (1).JPG`).

---

## 6. Change contact info, texts, FAQ, colours, language, logo

**Contact & texts:** `data/config.js`. Lines marked ✏️ are the ones to check:
- `instagramHandle`: your username **without** @
- `whatsappNumber`: digits only, international format: Jordan `962` + your number without the first `0`
  (079 460 6009 → `"962794606009"`). Leave `""` to hide WhatsApp buttons.
- `phoneNumber` / `phoneDisplay`: the "Call us" number (`"+962794606009"`) and how it's written (`"079 460 6009"`). Leave `phoneNumber: ""` to hide the call buttons.
- `reviewFormUrl`: Google Form link, or `""`
- `tagline`, `heroLine`, delivery / payment texts, `steps` (How to order), `faq`, `returnsShort`
- Each text exists in an `en` (English) block and an `ar` (Arabic) block. Edit both.

**Language:** in `data/config.js`
- English only: `languages: ["en"]`
- Arabic only: `languages: ["ar"]` (the whole layout flips right-to-left)
- Both with a toggle button: `languages: ["en", "ar"]`, and `defaultLanguage` decides the first one shown.
- Tip: a link ending in `?lang=ar` always opens the Arabic version.

**Colours:** `css/style.css` → section **1. THEME** at the top. The site uses your brand colours:
black (`--color-bg: #0A0A0B`) and OddBox orange (`--color-primary: #FF6B1A`).
Keep dark text on bright colours (and the opposite) so it stays readable.

**Logo:** `images/logo.png` is your logo, converted from the PDF to a transparent PNG
(white text + orange box, made for the dark background). To change it, upload a new
`images/logo.png` with the same name. Set `logoImage: ""` in `data/config.js` to use a text logo instead.

**Link preview (what people see when you send the link in a DM or WhatsApp):**
- Picture: replace `images/og-image.png` with your own **1200 × 630** image (same file name).
- Title/description: these are at the top of `index.html` (the lines starting with `<meta property="og:`).
  This is the only reason to ever open `index.html`. Change only the text inside `content="…"`.
- Apps cache previews. After changing them, test with https://developers.facebook.com/tools/debug/
  (paste your link → "Scrape Again").

---

## 7. Instagram bio and story links

- **Bio:** Instagram → Edit profile → **Links** → add `https://oddboxjo.github.io/oddbox/`
- **Link one product in a story:** open the site, tap the product, tap **"Share this product"**
  (it copies the link), then in your story add the **Link sticker** and paste it.
  The link looks like `https://oddboxjo.github.io/oddbox/#product=cloud-lamp` and opens that
  product directly.
- Order buttons open an Instagram DM (`ig.me/m/yourhandle`) or WhatsApp with the product
  name already typed in.

---

## 8. Use your own domain later (e.g. oddbox.com)

A custom domain means your link never changes, even if you move to Shopify or another store later.

1. Buy the domain from any registrar (Namecheap, Cloudflare, GoDaddy, …).
2. GitHub repo → **Settings → Pages → Custom domain** → type `oddbox.com` → **Save**.
   (GitHub creates a `CNAME` file in the repo. Keep it.)
3. At your registrar, open the **DNS settings** and add:
   - four **A** records for `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - one **CNAME** record for `www` → `oddboxjo.github.io`
4. Wait (minutes to a few hours), then tick **Enforce HTTPS** in Settings → Pages.
5. In `index.html`, replace `https://oddboxjo.github.io/oddbox/` with `https://oddbox.com/` on the
   3 lines marked ★ (link previews).
6. Update the link in your Instagram bio.

Everything else keeps working because the site only uses relative paths.
GitHub's guide: https://docs.github.com/pages/configuring-a-custom-domain-for-your-github-pages-site

---

## About "Sample" entries

All sample products and invented sample reviews have been removed. The site now shows your 4 real
products and an honest "No reviews yet" message. If you ever add an entry with `sample: true`,
it gets a "Sample" label and a yellow "Preview mode" banner appears. Never use this for real reviews.

---

## If something breaks

- **Products or reviews disappeared after an edit?** Usually a missing comma `,`, quote `"` or bracket.
  Open the file → **History** (clock icon) → look at your last change, or click the change's
  **…** menu and revert it. Then make the edit again, carefully copying the template.
- **Photo not showing?** Check the file name in the data file matches exactly, including
  upper/lowercase and the extension (`.jpg` vs `.jpeg`). A grey placeholder appears instead
  of a broken image.
- **Test on your computer:** download the repo (Code → Download ZIP), unzip it, and double-click
  `index.html`. It works without internet, except the Arabic font.

---

## Pre-launch checklist

- [ ] `data/config.js` and `data/products.js`: contact details, prices, delivery/payment texts, FAQ answers and product details are all correct (English and Arabic).
- [ ] You have the parent's OK to show the child in `videos/balance-bike-ride.mp4`.
- [ ] Add your first real reviews (with permission) to `data/reviews.js`.
- [ ] **Phone:** open the site on iPhone and Android. Scroll everything, open products, swipe photos, tap a review photo, switch language.
- [ ] **Laptop:** check Chrome, Safari, Edge and Firefox. Use the photo arrows and keyboard ← →, Esc closes the popup.
- [ ] **Instagram in-app browser:** put the link in your bio, open it from your profile on a phone and test the buttons.
- [ ] **DM button** opens a chat with your account. **WhatsApp button** opens your number with the product name typed in.
- [ ] **Product share link** (`#product=…`) opens the right product, and the phone's Back button closes it.
- [ ] **Link preview:** send the link to yourself in Instagram DM and WhatsApp. Check the picture and title (or use the Facebook debugger above).
- [ ] Videos play on iPhone and Android (tap ▶ in the product's 2nd slide).

---

## Privacy & safety notes

- No tracking, analytics, cookies or customer data on this site. Don't add any personal
  information to the repository: it is **public**.
- The only outside service is the free **Google Fonts** "Cairo" font for Arabic text. To remove it,
  delete the `fonts.googleapis.com` / `fonts.gstatic.com` lines in `index.html`. Arabic then
  uses the phone's built-in font.
- Links from data files must start with `https://`. Other links are ignored.

---

## Growing later (no server needed)

- **More pages** (About, Blog, Size guide): copy `index.html` to e.g. `about.html`, keep the
  header/footer, replace the sections, and add a link to it in the header.
- **Online payments:** add `checkoutUrl: "https://buy.stripe.com/…"` (a Stripe Payment Link, or
  a Shopify checkout link) to any product and a **"Buy now"** button appears in its popup.
- **Order form:** link a Google Form (or a hosted form service) from the FAQ or a new button.
- **Moving to Shopify:** product fields are flat on purpose. In a Shopify product CSV:
  `id` → Handle, `name` → Title, `description` → Body (HTML), `category` → Type,
  `price` → Variant Price, `badges` → Tags, `images` → Image Src
  (use full links like `https://oddboxjo.github.io/oddbox/images/products/cloud-lamp-1.jpg`).
- **Google Sheet instead of files:** all data reading happens in one function, `loadData()` in
  `js/app.js`. It can be swapped for a published-CSV loader without changing anything else.
