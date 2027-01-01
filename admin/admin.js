/* =====================================================================
   OddBox – admin page
   ---------------------------------------------------------------------
   Talks to the Worker at /api/admin/* (only reachable after signing in
   with Cloudflare Access). All texts are inserted as plain text – never
   as HTML. Photos are shrunk and re-saved in the browser before upload,
   which also removes hidden data such as the phone's GPS location.
   ===================================================================== */
(function () {
  "use strict";

  const MB = 1024 * 1024;
  const PHOTO_MAX_SIDE = 1600;
  const BADGES = [
    ["new", "New"],
    ["bestseller", "Bestseller"],
    ["sold-out", "Sold out"],
    ["coming-soon", "Coming soon"]
  ];

  const state = {
    data: null, // { initialized, settings, products, reviews, submissions, reviewForm, email, storage, limits }
    tab: "products",
    editor: null, // { kind, draft, isNew, original, submission }
    dirty: false
  };
  const pendingUploads = new Set(); // uploaded but not saved yet (deleted again on cancel)

  /* ------------------------------ helpers ------------------------------ */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const str = (v) => (v == null ? "" : String(v));
  const clone = (v) => JSON.parse(JSON.stringify(v == null ? null : v));

  /** h("button", { class: "btn", onclick: fn }, "Save") – text is always plain text. */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((key) => {
        const val = attrs[key];
        if (val == null || val === false) return;
        if (key === "class") el.className = val;
        else if (key === "text") el.textContent = val;
        else if (key === "value") el.value = val;
        else if (key === "checked") el.checked = !!val;
        else if (key === "selected") el.selected = !!val;
        else if (key === "disabled") el.disabled = !!val;
        else if (key.slice(0, 2) === "on" && typeof val === "function") el.addEventListener(key.slice(2), val);
        else el.setAttribute(key, val === true ? "" : String(val));
      });
    }
    (function add(kids) {
      kids.forEach((c) => {
        if (c == null || c === false || c === "") return;
        if (Array.isArray(c)) add(c);
        else el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
      });
    })(Array.prototype.slice.call(arguments, 2));
    return el;
  }
  function fill(el, kids) {
    el.textContent = "";
    (Array.isArray(kids) ? kids : [kids]).forEach((k) => { if (k) el.appendChild(k); });
  }

  let toastTimer = 0;
  function toast(message, isError) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.toggle("is-error", !!isError);
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), isError ? 6000 : 2800);
  }

  function notice(message, actionLabel, action) {
    const el = $("#notice");
    if (!message) { el.hidden = true; return; }
    fill(el, [h("span", { text: message }), actionLabel ? h("button", { type: "button", class: "btn btn-sm", onclick: action, text: actionLabel }) : null]);
    el.hidden = false;
  }

  function sessionExpired() {
    notice("Your sign-in has expired. Sign in again to keep working (unsaved changes on this screen will be lost).", "Sign in again", () => location.reload());
  }

  const FRIENDLY = {
    "not-signed-in": "Please sign in again.",
    "expired": "Your sign-in has expired – reload the page.",
    "not-allowed": "This email isn’t allowed to manage the shop.",
    "not-configured": "The admin sign-in isn’t fully set up yet (see README).",
    "cross-site-request": "Blocked for safety – please use the admin page directly."
  };

  async function api(method, path, body) {
    let res;
    try {
      res = await fetch(path, {
        method,
        credentials: "same-origin",
        redirect: "manual", // an expired sign-in answers with a redirect to the login page
        headers: body !== undefined ? { "Content-Type": "application/json" } : {},
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw new Error("Can’t reach the server – check your internet connection.");
    }
    if (res.type === "opaqueredirect" || res.status === 401) {
      sessionExpired();
      throw new Error("Your sign-in has expired.");
    }
    let out = null;
    try { out = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok) throw new Error((out && (FRIENDLY[out.error] || out.error)) || "Server error " + res.status);
    return out;
  }

  /** Upload a file with a progress callback (0…1). Resolves with its reference, e.g. "media/….jpg". */
  function upload(blob, kind, posterFor, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/admin/media");
      xhr.setRequestHeader("Content-Type", blob.type || "application/octet-stream");
      xhr.setRequestHeader("X-Media-Kind", kind);
      if (posterFor) xhr.setRequestHeader("X-Poster-For", posterFor);
      xhr.upload.onprogress = (e) => { if (onProgress && e.lengthComputable) onProgress(e.loaded / e.total); };
      xhr.onload = () => {
        let body = null;
        try { body = JSON.parse(xhr.responseText); } catch (e) { /* not JSON */ }
        if (xhr.status >= 200 && xhr.status < 300 && body && body.ref) {
          pendingUploads.add(body.ref);
          if (kind === "poster") pendingUploads.delete(body.ref); // removed together with its video
          resolve(body.ref);
        } else if (xhr.status === 401 || xhr.status === 0) {
          sessionExpired();
          reject(new Error("Upload failed – your sign-in may have expired."));
        } else {
          reject(new Error((body && (FRIENDLY[body.error] || body.error)) || "Upload failed (" + xhr.status + ")."));
        }
      };
      xhr.onerror = () => reject(new Error("Upload failed – check your internet connection."));
      xhr.send(blob);
    });
  }

  /** Where to show a stored file: "media/x.jpg" → /media/x.jpg · "bike.jpg" → /images/products/bike.jpg */
  function refUrl(ref, folder) {
    ref = str(ref).replace(/^\.?\/+/, "");
    if (!ref) return "";
    if (ref.indexOf("pending/") === 0) return "/api/admin/" + ref; // a customer's photo waiting for approval
    return "/" + (ref.indexOf("/") === -1 ? folder + ref : ref);
  }
  const posterOf = (videoRef) => refUrl(str(videoRef).replace(/\.[a-z0-9]+$/i, ".jpg"), "videos/");

  function slugify(value) {
    return str(value).trim().toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^\p{L}\p{N}_-]+/gu, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
  }

  function formatPrice(price) {
    if (price === "" || price == null) return "DM for price";
    return str(price).replace(/\s*-\s*/, "–") + " JOD";
  }

  const today = () => {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  };

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src + "?v=" + Date.now();
      s.onload = resolve;
      s.onerror = () => reject(new Error("Couldn’t load " + src));
      document.head.appendChild(s);
    });
  }

  /* --------------------------- photo handling -------------------------- */
  async function decodeImage(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) { /* try the other way */ }
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } catch (e) {
      throw new Error("This photo format can’t be opened here. Please use a JPG or PNG photo.");
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
  }

  /** Shrink and re-save a photo (JPEG, or PNG to keep a transparent logo). opts: png, maxSide, quality */
  async function preparePhoto(file, opts) {
    opts = opts || {};
    const type = opts.png ? "image/png" : "image/jpeg";
    const src = await decodeImage(file);
    const w = src.width || src.naturalWidth;
    const hgt = src.height || src.naturalHeight;
    if (!w || !hgt) throw new Error("This photo couldn’t be read.");
    const scale = Math.min(1, (opts.maxSide || PHOTO_MAX_SIDE) / Math.max(w, hgt));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(hgt * scale));
    const ctx = canvas.getContext("2d");
    if (type === "image/jpeg") {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    if (src.close) src.close();
    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("This photo couldn’t be processed."))), type, opts.quality || 0.82);
    });
  }

  /** Check a video is MP4/MOV with H.264 (plays on every phone). Returns it as an MP4 blob. */
  async function prepareVideo(file) {
    const limit = (state.data.limits && state.data.limits.videoMB) || 60;
    if (file.size > limit * MB) throw new Error("This video is too big (max " + limit + " MB). Try a shorter clip.");
    const buf = new Uint8Array(await file.arrayBuffer());
    const fourcc = (i) => String.fromCharCode(buf[i], buf[i + 1], buf[i + 2], buf[i + 3]);
    if (buf.length < 12 || fourcc(4) !== "ftyp") throw new Error("Please choose an MP4 (or iPhone MOV) video.");
    let avc = false;
    let hevc = false;
    for (let i = 0; i < buf.length - 4; i++) {
      if (buf[i] === 0x61 && buf[i + 1] === 0x76 && buf[i + 2] === 0x63 && buf[i + 3] === 0x31) { avc = true; break; } // "avc1"
      if (buf[i] === 0x68 && (buf[i + 1] === 0x76 || buf[i + 1] === 0x65) && (buf[i + 2] === 0x63 || buf[i + 2] === 0x76) && buf[i + 3] === 0x31) hevc = true; // "hvc1" / "hev1"
    }
    if (!avc && hevc) {
      throw new Error("This video is in HEVC format, which many Android phones can’t play. On iPhone: Settings → Camera → Formats → “Most Compatible”, then record again – or convert it to MP4 (H.264) first.");
    }
    return new Blob([buf], { type: "video/mp4" });
  }

  /** A still picture from the video, shown before it plays. Resolves null if the browser can't. */
  function videoPoster(blob) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const v = document.createElement("video");
      let finished = false;
      const done = (result) => {
        if (finished) return;
        finished = true;
        URL.revokeObjectURL(url);
        resolve(result);
      };
      const timer = setTimeout(() => done(null), 20000);
      v.muted = true;
      v.playsInline = true;
      v.preload = "auto";
      v.addEventListener("loadeddata", () => { v.currentTime = Math.min(1, (v.duration || 3) / 3); }, { once: true });
      v.addEventListener("seeked", () => {
        try {
          const scale = Math.min(1, 1080 / Math.max(v.videoWidth, v.videoHeight));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(v.videoWidth * scale);
          canvas.height = Math.round(v.videoHeight * scale);
          canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((b) => { clearTimeout(timer); done(b); }, "image/jpeg", 0.8);
        } catch (e) {
          clearTimeout(timer);
          done(null);
        }
      }, { once: true });
      v.addEventListener("error", () => { clearTimeout(timer); done(null); }, { once: true });
      v.src = url;
      v.load();
    });
  }

  async function discardPendingUploads() {
    const refs = Array.from(pendingUploads);
    pendingUploads.clear();
    if (!refs.length) return;
    try { await api("DELETE", "/api/admin/media", { refs }); } catch (e) { /* not important */ }
  }

  /* ------------------------------ start ------------------------------- */
  async function start() {
    try {
      state.data = await api("GET", "/api/admin/state");
    } catch (err) {
      fill($("#app"), h("div", { class: "card" }, h("h2", { text: "Couldn’t load the admin page" }), h("p", { text: err.message }),
        h("button", { type: "button", class: "btn", onclick: () => location.reload(), text: "Try again" })));
      return;
    }
    $("#who").textContent = state.data.email || "";
    if (!state.data.storage) {
      notice("Photo and video uploads are off: the R2 storage bucket isn’t connected yet (see README).");
    }
    $$(".tab").forEach((b) => b.addEventListener("click", () => switchTab(b.getAttribute("data-tab"))));
    window.addEventListener("popstate", onPopState);
    window.addEventListener("beforeunload", (e) => {
      if (state.dirty) { e.preventDefault(); e.returnValue = ""; }
    });
    const fromHash = location.hash.replace("#", "");
    render(["products", "reviews", "site"].indexOf(fromHash) > -1 ? fromHash : "products");
  }

  function switchTab(tab) {
    if (state.dirty && !confirm("You have unsaved changes. Leave without saving?")) return;
    state.dirty = false;
    discardPendingUploads();
    render(tab);
  }

  function render(tab) {
    if (tab) state.tab = tab;
    state.editor = null;
    const tabs = $("#tabs");
    if (!state.data.initialized) {
      tabs.hidden = true;
      return renderSetup();
    }
    tabs.hidden = false;
    $$(".tab").forEach((b) => b.setAttribute("aria-current", b.getAttribute("data-tab") === state.tab ? "page" : "false"));
    const waiting = (state.data.submissions || []).length;
    $('.tab[data-tab="reviews"]').textContent = waiting ? "Reviews (" + waiting + " new)" : "Reviews";
    try { history.replaceState(null, "", "#" + state.tab); } catch (e) { /* ignore */ }
    if (state.tab === "reviews") renderReviewList();
    else if (state.tab === "site") renderSite();
    else renderProductList();
    window.scrollTo(0, 0);
  }

  /* ------------------------- first-time setup -------------------------- */
  function renderSetup() {
    const btn = h("button", { type: "button", class: "btn btn-primary btn-lg", text: "Copy my current website content" });
    const status = h("p", { class: "muted", role: "status" });
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      status.textContent = "Copying…";
      try {
        await Promise.all([loadScript("/data/products.js"), loadScript("/data/reviews.js")]);
        const result = await api("POST", "/api/admin/import", {
          settings: window.ODDBOX_CONFIG || null,
          products: window.PRODUCTS || [],
          reviews: window.REVIEWS || []
        });
        toast("Done! " + result.products + " products and " + result.reviews + " reviews copied.");
        state.data = await api("GET", "/api/admin/state");
        render("products");
      } catch (err) {
        status.textContent = err.message;
        btn.disabled = false;
      }
    });
    fill($("#app"), h("section", { class: "card setup" },
      h("h1", { text: "Welcome to your admin page 👋" }),
      h("p", { text: "One-time step: copy the products, reviews and texts that are on your website now into the database. After that you manage everything here – no more editing files." }),
      h("p", { class: "muted", text: "Your website keeps showing the same content while this runs. It takes a few seconds." }),
      btn,
      status
    ));
  }

  /* ============================== PRODUCTS ============================= */
  function productThumb(p) {
    const src = p.images && p.images[0] ? refUrl(p.images[0], "images/products/") : "/images/placeholder.svg";
    return h("img", { class: "thumb", src, alt: "", loading: "lazy", width: 64, height: 96 });
  }

  function renderProductList() {
    const products = state.data.products;
    const list = h("ul", { class: "rows" }, products.map((p, i) =>
      h("li", { class: "row" + (p.published ? "" : " is-hidden") },
        productThumb(p),
        h("div", { class: "row-main" },
          h("strong", { class: "row-title", dir: "auto", text: p.name || p.nameAr || "(no name)" }),
          h("span", { class: "row-meta", text: [formatPrice(p.price), p.category].filter(Boolean).join(" · ") }),
          h("span", { class: "row-tags" },
            !p.published ? h("span", { class: "tag tag-hidden", text: "Hidden" }) : null,
            (p.badges || []).map((b) => h("span", { class: "tag", text: (BADGES.find((x) => x[0] === b) || [b, b])[1] }))
          )
        ),
        h("div", { class: "row-actions" },
          h("button", { type: "button", class: "icon-btn", "aria-label": "Move up", title: "Move up", disabled: i === 0, onclick: () => moveProduct(i, -1), text: "↑" }),
          h("button", { type: "button", class: "icon-btn", "aria-label": "Move down", title: "Move down", disabled: i === products.length - 1, onclick: () => moveProduct(i, 1), text: "↓" }),
          h("button", { type: "button", class: "btn btn-sm", onclick: () => openProduct(p), text: "Edit" })
        )
      )
    ));
    fill($("#app"), h("section", null,
      h("div", { class: "section-head" },
        h("h1", { text: "Products (" + products.length + ")" }),
        h("button", { type: "button", class: "btn btn-primary", onclick: () => openProduct(null), text: "+ Add product" })
      ),
      h("p", { class: "muted", text: "The shop shows products in this order. Use ↑ ↓ to change it. Hidden products aren’t shown on the website." }),
      products.length ? list : h("p", { class: "empty", text: "No products yet. Tap “+ Add product”." })
    ));
  }

  async function moveProduct(index, step) {
    const list = state.data.products.slice();
    const target = index + step;
    if (target < 0 || target >= list.length) return;
    const moved = list.splice(index, 1)[0];
    list.splice(target, 0, moved);
    state.data.products = list;
    renderProductList();
    try {
      await api("PUT", "/api/admin/products-order", { ids: list.map((p) => p.id) });
    } catch (err) {
      toast(err.message, true);
    }
  }

  function emptyProduct() {
    return {
      name: "", nameAr: "", shortDescription: "", shortDescriptionAr: "", description: "", descriptionAr: "",
      category: "", categoryAr: "", price: "", images: [], videos: [], badges: ["new"], checkoutUrl: "",
      dateAdded: today(), published: true
    };
  }

  /** preset: starting values for a new item, e.g. { screenshot: true } */
  function openEditor(kind, item, submission, preset) {
    const isNew = !item || !!submission;
    const draft = submission ? reviewFromSubmission(submission)
      : isNew ? Object.assign(kind === "product" ? emptyProduct() : emptyReview(), preset || {})
      : kind === "review" ? Object.assign({ source: "", screenshot: false }, clone(item)) : clone(item);
    state.editor = { kind, isNew, original: submission ? null : item, submission: submission || null, draft };
    state.dirty = false;
    $("#tabs").hidden = true;
    try { history.pushState({ adminEditor: true }, "", location.hash || "#" + state.tab); } catch (e) { /* ignore */ }
    if (kind === "product") renderProductEditor(); else renderReviewEditor();
    window.scrollTo(0, 0);
  }
  const openProduct = (p) => openEditor("product", p);

  function onPopState() {
    if (!state.editor) return;
    if (state.dirty && !confirm("You have unsaved changes. Leave without saving?")) {
      try { history.pushState({ adminEditor: true }, "", location.hash); } catch (e) { /* ignore */ }
      return;
    }
    state.dirty = false;
    discardPendingUploads();
    render();
  }

  /** Leave the editor (the phone's Back button does the same). */
  function closeEditor() {
    if (history.state && history.state.adminEditor) history.back();
    else onPopState();
  }

  const markDirty = () => { state.dirty = true; };

  let fieldCount = 0;

  /*
   * A text field bound to draft[key].
   * opts: ar, multiline, rows, max, placeholder, hint, type, inputmode, list (datalist id),
   *       number (store as a number), tidy (function that cleans the value when leaving the field)
   */
  function field(draft, key, label, opts) {
    opts = opts || {};
    const id = "f-" + key + "-" + (++fieldCount);
    const attrs = {
      id,
      value: str(draft[key]),
      dir: opts.ar ? "rtl" : "auto",
      lang: opts.ar ? "ar" : null,
      placeholder: opts.placeholder || null,
      maxlength: opts.max && opts.type !== "number" ? opts.max : null,
      inputmode: opts.inputmode || null,
      type: opts.type || null,
      list: opts.list || null,
      oninput: (e) => { draft[key] = opts.number ? Number(e.target.value) || 0 : e.target.value; markDirty(); },
      onchange: (e) => {
        if (!opts.tidy) return;
        const v = opts.tidy(e.target.value);
        e.target.value = v;
        draft[key] = v;
      }
    };
    const input = opts.multiline ? h("textarea", Object.assign(attrs, { rows: opts.rows || 5 })) : h("input", attrs);
    return h("div", { class: "field" + (opts.ar ? " is-ar" : "") },
      h("label", { for: id, text: label }),
      input,
      opts.hint ? h("small", { class: "hint", text: opts.hint }) : null
    );
  }

  /* English + Arabic side by side (stacked on phones). */
  function pair(draft, key, label, opts) {
    opts = opts || {};
    return h("div", { class: "pair" },
      field(draft, key, label + " – English", opts),
      field(draft, key + "Ar", label + " – العربية", Object.assign({}, opts, { ar: true, hint: opts.hintAr || null }))
    );
  }

  function checkbox(label, checked, onChange) {
    return h("label", { class: "check" },
      h("input", { type: "checkbox", checked, onchange: (e) => { onChange(e.target.checked); markDirty(); } }),
      h("span", { text: label })
    );
  }

  const isVideoRef = (ref) => /\.mp4$/i.test(str(ref));

  /** The order customers swipe through. Older products: cover photo, then videos, then the other photos. */
  function mediaOrder(d) {
    const images = (d.images || []).slice();
    const videos = (d.videos || []).slice();
    const saved = (Array.isArray(d.media) ? d.media : []).filter((r) => images.indexOf(r) > -1 || videos.indexOf(r) > -1);
    const order = saved.length ? saved : images.slice(0, 1).concat(videos, images.slice(1));
    images.concat(videos).forEach((r) => { if (order.indexOf(r) < 0) order.push(r); });
    return order;
  }

  /*
   * Drag to reorder the tiles in `grid` (those matching `selector`).
   *   Mouse / pen: press on a tile and move.
   *   Touch: press and hold a tile for a moment, then move (a quick swipe still scrolls the page).
   * onEnd(from, to) runs after every drag (from === to when nothing changed or it was cancelled).
   */
  function makeSortable(grid, selector, onEnd) {
    const HOLD_MS = 280;
    let drag = null;
    const tiles = () => $$(selector, grid);

    grid.addEventListener("pointerdown", (e) => {
      if (drag || (e.pointerType === "mouse" && e.button !== 0)) return;
      const el = e.target.closest(selector);
      if (!el || !grid.contains(el) || e.target.closest("button, a, input, label, select, textarea")) return;
      drag = { el, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, from: tiles().indexOf(el), active: false, touch: e.pointerType !== "mouse" };
      if (drag.touch) drag.timer = setTimeout(begin, HOLD_MS);
      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
      window.addEventListener("keydown", onKey);
    });
    // While dragging on a phone, the page must not scroll.
    grid.addEventListener("touchmove", (e) => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
    grid.addEventListener("contextmenu", (e) => { if (drag) e.preventDefault(); });
    grid.addEventListener("dragstart", (e) => e.preventDefault());

    function begin() {
      if (!drag || drag.active) return;
      drag.active = true;
      const r = drag.el.getBoundingClientRect();
      drag.dx = drag.x0 - r.left;
      drag.dy = drag.y0 - r.top;
      drag.ghost = drag.el.cloneNode(true);
      drag.ghost.classList.add("drag-ghost");
      drag.ghost.setAttribute("aria-hidden", "true");
      document.body.appendChild(drag.ghost);
      drag.el.classList.add("is-dragging");
      grid.classList.add("is-sorting");
      place();
      drag.raf = requestAnimationFrame(autoScroll);
    }

    function place() {
      drag.ghost.style.transform = "translate(" + (drag.x - drag.dx) + "px, " + (drag.y - drag.dy) + "px) scale(1.06)";
    }

    function swapUnder() {
      const hit = document.elementFromPoint(drag.x, drag.y);
      const over = hit && hit.closest(selector);
      if (!over || over === drag.el || !grid.contains(over)) return;
      const list = tiles();
      if (list.indexOf(drag.el) < list.indexOf(over)) over.after(drag.el);
      else over.before(drag.el);
    }

    // Scroll the page when dragging near the top or bottom of the screen.
    function autoScroll() {
      if (!drag || !drag.active) return;
      const edge = 70;
      const step = drag.y < edge ? -12 : drag.y > window.innerHeight - edge ? 12 : 0;
      if (step) { window.scrollBy(0, step); swapUnder(); }
      drag.raf = requestAnimationFrame(autoScroll);
    }

    function onMove(e) {
      if (!drag || e.pointerId !== drag.id) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (!drag.active) {
        const moved = Math.hypot(drag.x - drag.x0, drag.y - drag.y0);
        if (drag.touch) { if (moved > 8) finish(false); return; } // a swipe: let the page scroll
        if (moved < 5) return;
        begin();
      }
      e.preventDefault();
      place();
      swapUnder();
    }

    function onUp(e) { if (drag && e.pointerId === drag.id) finish(true); }
    function onCancel(e) { if (drag && e.pointerId === drag.id) finish(false); }
    function onKey(e) { if (drag && e.key === "Escape") { e.preventDefault(); finish(false); } }

    function finish(keep) {
      const d = drag;
      drag = null;
      clearTimeout(d.timer);
      cancelAnimationFrame(d.raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
      if (!d.active) return; // just a tap or click
      d.ghost.remove();
      d.el.classList.remove("is-dragging");
      grid.classList.remove("is-sorting");
      // Swallow the click that some browsers send right after a drag.
      const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener("click", stop, true);
      setTimeout(() => window.removeEventListener("click", stop, true), 60);
      onEnd(d.from, keep ? tiles().indexOf(d.el) : d.from);
    }
  }

  /** Photos and videos of a product in one list: reorder, remove, add. */
  function mediaEditor(draft) {
    const wrap = h("div", { class: "media-grid" });
    const status = h("p", { class: "upload-status muted", role: "status" });
    draft.media = mediaOrder(draft);
    const maxVideoMB = (state.data.limits && state.data.limits.videoMB) || 60;

    function sync() {
      draft.images = draft.media.filter((r) => !isVideoRef(r));
      draft.videos = draft.media.filter(isVideoRef);
    }
    sync();

    function redraw() {
      const items = draft.media;
      const cover = items.find((r) => !isVideoRef(r));
      fill(wrap, items.map((ref, i) => {
        const video = isVideoRef(ref);
        return h("figure", { class: "media-item" + (video ? " is-video" : ""), "data-ref": ref, title: "Drag to move" },
          h("img", { src: video ? posterOf(ref) : refUrl(ref, "images/products/"), alt: "", loading: "lazy", draggable: "false", onerror: (e) => { e.target.onerror = null; e.target.src = "/images/placeholder.svg"; } }),
          h("span", { class: "order-tag", text: String(i + 1) }),
          video ? h("span", { class: "cover-tag", text: "▶ Video" }) : ref === cover ? h("span", { class: "cover-tag", text: "Card photo" }) : null,
          h("figcaption", null,
            h("button", { type: "button", class: "icon-btn", "aria-label": "Move earlier", disabled: i === 0, onclick: () => move(i, -1), text: "◀" }),
            h("button", { type: "button", class: "icon-btn", "aria-label": "Move later", disabled: i === items.length - 1, onclick: () => move(i, 1), text: "▶" }),
            h("button", { type: "button", class: "icon-btn danger", "aria-label": "Remove", onclick: () => remove(i), text: "✕" })
          )
        );
      }).concat(state.data.storage ? [addButton(false), addButton(true)] : []));
    }
    function move(i, step) {
      const items = draft.media;
      const j = i + step;
      if (j < 0 || j >= items.length) return;
      items.splice(j, 0, items.splice(i, 1)[0]);
      sync();
      markDirty();
      redraw();
    }
    makeSortable(wrap, ".media-item", (from, to) => {
      if (from !== to && from > -1 && to > -1) {
        draft.media.splice(to, 0, draft.media.splice(from, 1)[0]);
        sync();
        markDirty();
      }
      redraw(); // also puts everything back if the drag was cancelled
    });
    function remove(i) {
      draft.media.splice(i, 1);
      sync();
      markDirty();
      redraw();
    }
    function addButton(isVideo) {
      const input = h("input", {
        type: "file",
        accept: isVideo ? "video/mp4,video/quicktime" : "image/*",
        multiple: !isVideo,
        class: "visually-hidden",
        onchange: (e) => { handleFiles(Array.prototype.slice.call(e.target.files), isVideo); e.target.value = ""; }
      });
      return h("label", { class: "media-add" }, input, h("span", { text: isVideo ? "+ Add video" : "+ Add photos" }));
    }
    async function handleFiles(files, isVideo) {
      for (let n = 0; n < files.length; n++) {
        const file = files[n];
        const label = files.length > 1 ? " (" + (n + 1) + " of " + files.length + ")" : "";
        if (isVideo ? draft.videos.length >= 6 : draft.images.length >= 20) {
          toast(isVideo ? "Up to 6 videos per product." : "Up to 20 photos per product.", true);
          return;
        }
        try {
          if (isVideo) {
            status.textContent = "Checking video…";
            const blob = await prepareVideo(file);
            status.textContent = "Uploading video… 0%";
            const ref = await upload(blob, "video", "", (f) => { status.textContent = "Uploading video… " + Math.round(f * 100) + "%"; });
            status.textContent = "Making the cover picture…";
            const poster = await videoPoster(blob);
            if (poster) await upload(poster, "poster", ref);
            draft.media.push(ref);
            status.textContent = poster ? "" : "Video added (no cover picture could be made in this browser).";
          } else {
            status.textContent = "Preparing photo" + label + "…";
            const blob = await preparePhoto(file);
            status.textContent = "Uploading photo" + label + "…";
            const ref = await upload(blob, "image", "", null);
            draft.media.push(ref);
            status.textContent = "";
          }
          sync();
          markDirty();
          redraw();
        } catch (err) {
          status.textContent = "";
          toast(err.message, true);
        }
      }
    }
    redraw();
    return h("div", null,
      h("p", { class: "muted", text: "This is the order customers swipe through. Drag a tile to move it (on a phone: press and hold, then drag), or use ◀ ▶. The first photo is also the picture on the product card and in link previews. Tall photos (like your posters) look best; photos are made smaller automatically. Videos: MP4, up to " + maxVideoMB + " MB." }),
      wrap, status);
  }

  function renderProductEditor() {
    const ed = state.editor;
    const d = ed.draft;
    const categories = Array.from(new Set(state.data.products.map((p) => p.category).filter(Boolean)));
    const categoriesAr = Array.from(new Set(state.data.products.map((p) => p.categoryAr).filter(Boolean)));
    const saveBtn = h("button", { type: "button", class: "btn btn-primary btn-lg", text: ed.isNew ? "Add product" : "Save changes" });

    saveBtn.addEventListener("click", async () => {
      saveBtn.disabled = true;
      try {
        const item = Object.assign({}, d);
        delete item.id; delete item.position; delete item.updatedAt;
        let saved;
        if (ed.isNew) {
          saved = (await api("POST", "/api/admin/products", { item })).item;
          state.data.products.unshift(saved);
        } else {
          saved = (await api("PUT", "/api/admin/products/" + encodeURIComponent(ed.original.id), { item })).item;
          state.data.products = state.data.products.map((p) => (p.id === saved.id ? saved : p));
        }
        pendingUploads.clear();
        state.dirty = false;
        toast(ed.isNew ? "Product added." : "Saved.");
        closeEditor();
      } catch (err) {
        toast(err.message, true);
        saveBtn.disabled = false;
      }
    });

    const deleteBtn = ed.isNew ? null : h("button", {
      type: "button",
      class: "btn btn-danger",
      text: "Delete product",
      onclick: async () => {
        if (!confirm("Delete “" + (d.name || d.nameAr) + "” for good? Its uploaded photos are deleted too.\n\nTip: to just take it off the website for now, untick “Show on the website” instead.")) return;
        try {
          await api("DELETE", "/api/admin/products/" + encodeURIComponent(ed.original.id));
          state.data.products = state.data.products.filter((p) => p.id !== ed.original.id);
          state.dirty = false;
          toast("Product deleted.");
          closeEditor();
        } catch (err) {
          toast(err.message, true);
        }
      }
    });

    const link = ed.isNew ? null : location.origin + "/p/" + encodeURIComponent(ed.original.id);

    fill($("#app"), h("section", { class: "editor" },
      h("div", { class: "editor-head" },
        h("button", { type: "button", class: "btn btn-ghost", onclick: closeEditor, text: "← Back" }),
        h("h1", { text: ed.isNew ? "New product" : "Edit product" })
      ),
      link ? h("p", { class: "muted" }, "Link: ", h("a", { href: link, target: "_blank", rel: "noopener", text: link })) : null,

      h("fieldset", { class: "card" },
        h("legend", { text: "Photos & videos" }),
        mediaEditor(d)
      ),
      h("fieldset", { class: "card" },
        h("legend", { text: "Texts" }),
        pair(d, "name", "Name", { max: 120 }),
        pair(d, "shortDescription", "Short line (on the card)", { max: 300 }),
        pair(d, "description", "Full description (when opened)", { multiline: true, rows: 8, max: 6000, hint: "New line = new paragraph. Start a line with • for a list." }),
        h("div", { class: "pair" },
          field(d, "category", "Category – English", { max: 60, list: "cat-list", hint: "Same spelling = same filter button." }),
          field(d, "categoryAr", "Category – العربية", { max: 60, list: "cat-list-ar", ar: true })
        ),
        h("datalist", { id: "cat-list" }, categories.map((c) => h("option", { value: c }))),
        h("datalist", { id: "cat-list-ar" }, categoriesAr.map((c) => h("option", { value: c })))
      ),
      h("fieldset", { class: "card" },
        h("legend", { text: "Price & labels" }),
        field(d, "price", "Price (JOD)", { max: 40, inputmode: "decimal", placeholder: "e.g. 19", hint: "A number like 19 or 12.5 · different sizes: 48-56 · leave empty for “DM for price”." }),
        h("div", { class: "checks" }, BADGES.map((b) => checkbox(b[1], (d.badges || []).indexOf(b[0]) > -1, (on) => {
          d.badges = (d.badges || []).filter((x) => x !== b[0]);
          if (on) d.badges.push(b[0]);
        }))),
        h("p", { class: "muted", text: "“Sold out” keeps the product visible (greyed out) with an “Ask about restock” button." }),
        checkbox("Show on the website", d.published !== false, (on) => { d.published = on; }),
        field(d, "checkoutUrl", "“Buy now” link (optional)", { type: "url", placeholder: "https://…", max: 500, hint: "Only if you sell this product through an online payment link." })
      ),
      h("div", { class: "save-bar" }, saveBtn, h("button", { type: "button", class: "btn btn-ghost", onclick: closeEditor, text: "Cancel" })),
      deleteBtn ? h("div", { class: "danger-zone" }, deleteBtn) : null
    ));
  }

  /* =============================== REVIEWS ============================= */
  function emptyReview() {
    return { name: "", city: "", rating: 5, text: "", date: today(), productId: "", photo: "", source: "", screenshot: false, published: true };
  }

  /** Where a review was first posted (same list as REVIEW_SOURCES in worker/validate.js). */
  const SOURCES = [
    ["", "Sent to us / the website form"],
    ["google", "Google"],
    ["facebook", "Facebook"],
    ["instagram", "Instagram"],
    ["whatsapp", "WhatsApp"],
    ["tiktok", "TikTok"],
    ["other", "Somewhere else"]
  ];
  const sourceName = (key) => { const s = key && SOURCES.find((x) => x[0] === key); return s ? s[1] : ""; };

  /** Screenshots keep more detail than photos, so the text in them stays sharp. */
  const prepareScreenshot = (file) => preparePhoto(file, { maxSide: 2400, quality: 0.9 });

  const starText = (n) => (n > 0 ? "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n) : "No stars");
  const productName = (id) => {
    const p = state.data.products.find((x) => x.id === id);
    return p ? p.name || p.nameAr : "";
  };

  function reviewFromSubmission(sub) {
    return { name: str(sub.name), city: "", rating: Number(sub.rating) || 5, text: str(sub.text), date: sub.date || today(), productId: str(sub.productId), photo: str(sub.photo), source: "", screenshot: false, published: true };
  }

  /** Phone numbers, @usernames or links – worth a second look before publishing. */
  const looksPrivate = (value) => /\d[\d\s-]{6,}\d|@[A-Za-z0-9_.]{2,}|https?:\/\/|www\./i.test(str(value));

  async function setReviewForm(on, input) {
    input.disabled = true;
    const s = settingsDraft();
    s.customerReviews = on;
    try {
      const result = await api("PUT", "/api/admin/settings", { settings: s });
      state.data.settings = result.settings;
      toast(on ? "The review form is on." : "The review form is off.");
    } catch (err) {
      input.checked = !on;
      toast(err.message, true);
    }
    input.disabled = false;
  }

  function reviewFormCard() {
    const rf = state.data.reviewForm || {};
    const ready = !!rf.ready && !!state.data.storage;
    const on = !(state.data.settings && state.data.settings.customerReviews === false);
    const input = h("input", { type: "checkbox", checked: on, disabled: !ready, onchange: (e) => setReviewForm(e.target.checked, e.target) });
    return h("div", { class: "card" },
      h("strong", { text: "“Write a review” form on the shop" }),
      h("label", { class: "check" }, input, h("span", { text: "Let customers send reviews from the website" })),
      !rf.ready
        ? h("p", { class: "warn", text: "Not set up yet: add the two Turnstile secrets in Cloudflare (README → “Customer reviews”). Until then the shop shows the Instagram / form button instead." })
        : !state.data.storage
          ? h("p", { class: "warn", text: "Needs the photo storage (R2 bucket) connected." })
          : h("p", { class: "muted", text: "Sent reviews wait below until you publish them – nothing shows on the shop by itself. Each visitor can send up to " + rf.perDay + " a day." })
    );
  }

  async function publishWaiting(sub, btn) {
    btn.disabled = true;
    try {
      await api("POST", "/api/admin/submissions/" + encodeURIComponent(sub.id) + "/publish", {});
      state.data = await api("GET", "/api/admin/state");
      toast("Published on the shop.");
      render("reviews");
    } catch (err) {
      btn.disabled = false;
      toast(err.message, true);
    }
  }

  async function deleteWaiting(sub) {
    if (!confirm("Delete this review? It won’t be shown on the shop.")) return false;
    try {
      await api("DELETE", "/api/admin/submissions/" + encodeURIComponent(sub.id));
      state.data.submissions = (state.data.submissions || []).filter((x) => x.id !== sub.id);
      toast("Deleted.");
      return true;
    } catch (err) {
      toast(err.message, true);
      return false;
    }
  }

  function waitingList() {
    const subs = state.data.submissions || [];
    if (!subs.length) return null;
    return h("section", { class: "waiting" },
      h("h2", { text: "Waiting for approval (" + subs.length + ")" }),
      h("p", { class: "muted", text: "Before publishing, check for phone numbers, addresses, or other people’s names and faces. “Edit first” lets you fix the text, remove the photo or add a city." }),
      h("ul", { class: "rows" }, subs.map((sub) => h("li", { class: "row is-waiting" },
        sub.photo
          ? h("a", { class: "thumb-link", href: refUrl(sub.photo), target: "_blank", rel: "noopener", "aria-label": "Open the photo" }, h("img", { class: "thumb", src: refUrl(sub.photo), alt: "", loading: "lazy", width: 64, height: 64 }))
          : h("span", { class: "thumb thumb-empty", text: "“" }),
        h("div", { class: "row-main" },
          h("strong", { class: "row-title", dir: "auto", text: sub.name || "(no name – shown as “Customer”)" }),
          h("span", { class: "row-meta stars", text: starText(sub.rating) + "  sent " + str(sub.createdAt).slice(0, 10) }),
          h("span", { class: "row-text is-full", dir: "auto", text: sub.text }),
          h("span", { class: "row-tags" },
            sub.productId ? h("span", { class: "tag", text: productName(sub.productId) || sub.productId }) : null,
            sub.photo ? h("span", { class: "tag", text: "Photo" }) : null,
            looksPrivate(sub.text + " " + sub.name) ? h("span", { class: "tag tag-warn", text: "⚠ May contain a phone number or link" }) : null
          )
        ),
        h("div", { class: "row-actions is-stacked" },
          h("button", { type: "button", class: "btn btn-sm btn-primary", onclick: (e) => publishWaiting(sub, e.currentTarget), text: "Publish" }),
          h("button", { type: "button", class: "btn btn-sm", onclick: () => openEditor("review", null, sub), text: "Edit first" }),
          h("button", { type: "button", class: "btn btn-sm btn-danger", onclick: async () => { if (await deleteWaiting(sub)) render("reviews"); }, text: "Delete" })
        )
      )))
    );
  }

  function renderReviewList() {
    const reviews = state.data.reviews;
    fill($("#app"), h("section", null,
      reviewFormCard(),
      waitingList(),
      h("div", { class: "section-head" },
        h("h1", { text: "Reviews on the shop (" + reviews.length + ")" }),
        h("div", { class: "head-actions" },
          h("button", { type: "button", class: "btn", onclick: () => openEditor("review", null, null, { screenshot: true, rating: 0 }), text: "+ Add screenshot" }),
          h("button", { type: "button", class: "btn btn-primary", onclick: () => openEditor("review", null), text: "+ Add review" })
        )
      ),
      h("p", { class: "muted", text: "Newest first (by the review date)." }),
      reviews.length ? h("ul", { class: "rows" }, reviews.map((r) =>
        h("li", { class: "row" + (r.published ? "" : " is-hidden") },
          r.photo ? h("img", { class: "thumb", src: refUrl(r.photo, "images/reviews/"), alt: "", loading: "lazy", width: 64, height: 64 }) : h("span", { class: "thumb thumb-empty", text: "“" }),
          h("div", { class: "row-main" },
            h("strong", { class: "row-title", dir: "auto", text: (r.name || (r.screenshot ? "Screenshot" : "Customer")) + (r.city ? " · " + r.city : "") }),
            h("span", { class: "row-meta stars", text: starText(r.rating) + (r.date ? "  " + r.date : "") }),
            r.text ? h("span", { class: "row-text", dir: "auto", text: r.text }) : null,
            h("span", { class: "row-tags" },
              !r.published ? h("span", { class: "tag tag-hidden", text: "Hidden" }) : null,
              r.screenshot ? h("span", { class: "tag", text: "Screenshot" }) : null,
              r.source ? h("span", { class: "tag", text: "From " + sourceName(r.source) }) : null,
              r.productId ? h("span", { class: "tag", text: productName(r.productId) || r.productId }) : null
            )
          ),
          h("div", { class: "row-actions" }, h("button", { type: "button", class: "btn btn-sm", onclick: () => openEditor("review", r), text: "Edit" }))
        )
      )) : h("p", { class: "empty", text: "No reviews yet. Customers can send one from the shop. Tap “+ Add review” for one they sent you on Instagram, or “+ Add screenshot” for a review from Google, Facebook…" })
    ));
  }

  function renderReviewEditor() {
    const ed = state.editor;
    const d = ed.draft;
    const photoBox = h("div", { class: "media-grid" });
    const photoStatus = h("p", { class: "upload-status muted", role: "status" });

    function drawPhoto() {
      const input = h("input", {
        type: "file", accept: "image/*", class: "visually-hidden",
        onchange: async (e) => {
          const file = e.target.files[0];
          e.target.value = "";
          if (!file) return;
          try {
            photoStatus.textContent = d.screenshot ? "Uploading screenshot…" : "Uploading photo…";
            const ref = await upload(await (d.screenshot ? prepareScreenshot(file) : preparePhoto(file)), "image", "", null);
            d.photo = ref;
            markDirty();
            photoStatus.textContent = "";
            drawPhoto();
          } catch (err) {
            photoStatus.textContent = "";
            toast(err.message, true);
          }
        }
      });
      fill(photoBox, [
        d.photo ? h("figure", { class: "media-item" + (d.screenshot ? " is-wide" : "") }, // screenshots: shown whole, not cropped
          h("img", { src: refUrl(d.photo, "images/reviews/"), alt: "" }),
          h("figcaption", null, h("button", { type: "button", class: "icon-btn danger", "aria-label": d.screenshot ? "Remove screenshot" : "Remove photo", onclick: () => { d.photo = ""; markDirty(); drawPhoto(); }, text: "✕" }))
        ) : null,
        state.data.storage
          ? h("label", { class: "media-add" }, input, h("span", { text: d.screenshot ? (d.photo ? "Replace screenshot" : "+ Add screenshot") : (d.photo ? "Replace photo" : "+ Add photo") }))
          : h("p", { class: "warn", text: "Uploads need the photo storage (R2 bucket) connected." })
      ]);
    }
    drawPhoto();

    const sub = ed.submission;
    const saveBtn = h("button", { type: "button", class: "btn btn-primary btn-lg", text: sub ? "Publish review" : ed.isNew ? "Add review" : "Save changes" });
    saveBtn.addEventListener("click", async () => {
      saveBtn.disabled = true;
      try {
        const item = Object.assign({}, d);
        delete item.id; delete item.position; delete item.updatedAt;
        if (sub) {
          await api("POST", "/api/admin/submissions/" + encodeURIComponent(sub.id) + "/publish", { item });
        } else if (ed.isNew) {
          await api("POST", "/api/admin/reviews", { item });
        } else {
          await api("PUT", "/api/admin/reviews/" + encodeURIComponent(ed.original.id), { item });
        }
        state.data = await api("GET", "/api/admin/state"); // reviews are sorted by date on the server
        pendingUploads.clear();
        state.dirty = false;
        toast(sub ? "Published on the shop." : ed.isNew ? "Review added." : "Saved.");
        closeEditor();
      } catch (err) {
        toast(err.message, true);
        saveBtn.disabled = false;
      }
    });

    const ratingSelect = h("select", { id: "f-rating", onchange: (e) => { d.rating = Number(e.target.value); markDirty(); } },
      [5, 4, 3, 2, 1, 0].map((n) => h("option", { value: String(n), selected: Number(d.rating) === n, text: n ? starText(n) + "  (" + n + ")" : "No stars" }))
    );
    const productSelect = h("select", { id: "f-product", onchange: (e) => { d.productId = e.target.value; markDirty(); } },
      h("option", { value: "", text: "— Not about one product —" }),
      state.data.products.map((p) => h("option", { value: p.id, selected: d.productId === p.id, text: p.name || p.nameAr }))
    );
    const sourceSelect = h("select", { id: "f-source", onchange: (e) => { d.source = e.target.value; markDirty(); } },
      SOURCES.map((s) => h("option", { value: s[0], selected: str(d.source) === s[0], text: s[1] }))
    );
    // Switching between "photo" and "screenshot" redraws the editor (the draft keeps everything typed).
    const photoCard = h("fieldset", { class: "card" },
      h("legend", { text: d.screenshot ? "Screenshot of the review" : "Photo (optional)" }),
      h("p", { class: "muted", text: d.screenshot
        ? "A screenshot from Google, Facebook, Instagram, WhatsApp… It’s shown on the shop in full, and opens bigger when tapped."
        : "A photo of the product they received, or a DM screenshot (with name and picture covered)." }),
      photoBox,
      photoStatus,
      checkbox("This is a screenshot of the review", !!d.screenshot, (on) => { d.screenshot = on; renderReviewEditor(); })
    );

    fill($("#app"), h("section", { class: "editor" },
      h("div", { class: "editor-head" },
        h("button", { type: "button", class: "btn btn-ghost", onclick: closeEditor, text: "← Back" }),
        h("h1", { text: sub ? "Check & publish review" : ed.isNew ? (d.screenshot ? "New review from a screenshot" : "New review") : "Edit review" })
      ),
      d.screenshot ? h("div", { class: "card tip" },
        h("strong", { text: "Before you upload a screenshot" }),
        h("ul", null,
          h("li", { text: "Only real reviews of OddBox – from your Google, Facebook or Instagram page, or a DM." }),
          h("li", { text: "Crop it to just the review: no other people’s comments, phone numbers or addresses." }),
          h("li", { text: "Cover the reviewer’s profile picture and surname (iPhone: open the screenshot → Edit → Markup; Android: Edit → Draw)." }),
          h("li", { text: "One screenshot per review reads best. A screenshot with several reviews also works – leave the stars on “No stars”." })
        )
      ) : h("div", { class: "card tip" },
        h("strong", { text: "Before you post a review" }),
        h("ul", null,
          h("li", { text: "Ask the customer if you may show it on the website." }),
          h("li", { text: "First name or initials only (e.g. “Lina” or “R. A.”)." }),
          h("li", { text: "In DM screenshots, cover their username and profile picture." }),
          h("li", { text: "Never show phone numbers, addresses or order numbers." })
        )
      ),
      d.screenshot ? photoCard : null,
      h("fieldset", { class: "card" },
        h("legend", { text: d.screenshot ? "About the review" : "Review" }),
        h("div", { class: "field" },
          h("label", { for: "f-source", text: "Where was it posted?" }), sourceSelect,
          h("small", { class: "hint", text: "The shop shows e.g. “On Google” on the review." })
        ),
        h("div", { class: "pair" },
          field(d, "name", d.screenshot ? "Name (optional – first name or initials)" : "Name (first name or initials)", { max: 60 }),
          field(d, "city", "City (optional)", { max: 60 })
        ),
        h("div", { class: "field" },
          h("label", { for: "f-rating", text: "Stars" }), ratingSelect,
          d.screenshot ? h("small", { class: "hint", text: "Choose the stars shown in the screenshot, so they count in your average rating." }) : null
        ),
        field(d, "text", d.screenshot ? "What they said (optional)" : "What they said", {
          multiline: true, rows: d.screenshot ? 3 : 5, max: 3000,
          hint: d.screenshot ? "Typing their words too helps Google and people using screen readers." : "Write it in their language – Arabic or English."
        }),
        h("div", { class: "pair" },
          field(d, "date", "Date", { type: "date" }),
          h("div", { class: "field" }, h("label", { for: "f-product", text: "Product (optional)" }), productSelect)
        )
      ),
      d.screenshot ? null : photoCard,
      h("div", { class: "card" }, checkbox("Show on the website", d.published !== false, (on) => { d.published = on; })),
      h("div", { class: "save-bar" }, saveBtn, h("button", { type: "button", class: "btn btn-ghost", onclick: closeEditor, text: "Cancel" })),
      sub ? h("div", { class: "danger-zone" }, h("button", {
        type: "button",
        class: "btn btn-danger",
        text: "Delete this review",
        onclick: async () => {
          if (!(await deleteWaiting(sub))) return;
          state.dirty = false;
          closeEditor();
        }
      })) : null,
      ed.isNew ? null : h("div", { class: "danger-zone" }, h("button", {
        type: "button",
        class: "btn btn-danger",
        text: "Delete review",
        onclick: async () => {
          if (!confirm("Delete this review for good?")) return;
          try {
            await api("DELETE", "/api/admin/reviews/" + encodeURIComponent(ed.original.id));
            state.data.reviews = state.data.reviews.filter((r) => r.id !== ed.original.id);
            state.dirty = false;
            toast("Review deleted.");
            closeEditor();
          } catch (err) {
            toast(err.message, true);
          }
        }
      }))
    ));
  }

  /* ============================ SITE & TEXTS =========================== */
  const LABELS = {
    announcement: "Message",
    tagline: "Main headline",
    heroLine: "Line under the headline",
    metaDescription: "Description for Google & link previews",
    deliveryTitle: "Delivery – title", deliveryText: "Delivery – text",
    paymentTitle: "Payment – title", paymentText: "Payment – text",
    realTitle: "Real photos – title", realText: "Real photos – text",
    trustNoReviewsTitle: "Before the first review – title", trustNoReviewsText: "Before the first review – text",
    productsTitle: "Title", productsSubtitle: "Line under the title", currency: "Currency", dmForPrice: "Text when there’s no price",
    noProducts: "Text when there are no products",
    reviewsTitle: "Title", reviewsSubtitle: "Line under the title", noReviews: "Text when there are no reviews",
    reviewFrom: "Label on reviews from Google, Facebook… ({source} = the name)", reviewScreenshot: "Label on screenshot reviews (place not named)",
    reviewScreenshotAlt: "Screenshot – description read aloud to blind visitors",
    leaveReview: "Review form link button (Google Form)", sendReviewDm: "“Send review on Instagram” button", writeReview: "“Write a review” button",
    reviewFormTitle: "Form title", reviewFormIntro: "Line under the title", reviewFormRating: "Stars – label", reviewFormStar: "Stars – read aloud ({n} = number)",
    reviewFormProduct: "Product – label", reviewFormProductNone: "Product – empty choice", reviewFormText: "Review – label", reviewFormTextPlaceholder: "Review – example text",
    reviewFormName: "Name – label", reviewFormNameHint: "Name – hint", reviewFormPhoto: "Photo – button", reviewFormPhotoHint: "Photo – hint", reviewFormPhotoRemove: "Photo – remove button",
    reviewFormPrivacy: "Privacy note", reviewFormSend: "Send button", reviewFormSending: "While sending", reviewFormChecking: "While checking (robot check)",
    reviewFormThanksTitle: "Thank you – title", reviewFormThanks: "Thank you – text",
    reviewFormNeedRating: "Error – no stars", reviewFormNeedText: "Error – no text", reviewFormErrorPhoto: "Error – photo", reviewFormErrorLimit: "Error – too many today",
    reviewFormErrorCheck: "Error – robot check", reviewFormErrorOff: "Error – form switched off", reviewFormError: "Error – other",
    howToTitle: "Title", howToSubtitle: "Line under the title",
    faqTitle: "Title",
    returnsShort: "Short policy line", rights: "“All rights reserved”", footerCall: "Call link ({phone} = your number)", footerWhatsapp: "WhatsApp link",
    whatsappMessage: "Order message", whatsappSoldOutMessage: "Sold-out (restock) message", whatsappComingSoonMessage: "Pre-order message", whatsappGeneralMessage: "General question message",
    orderInstagramDm: "Instagram order button", orderWhatsapp: "WhatsApp order button",
    askRestockInstagram: "Instagram restock button", askRestockWhatsapp: "WhatsApp restock button",
    preorderInstagram: "Instagram pre-order button", preorderWhatsapp: "WhatsApp pre-order button",
    buyNow: "“Buy now” button", callUs: "Call button", share: "Share button", dmTip: "Tip under the order buttons"
  };

  const TEXT_GROUPS = [
    { title: "Announcement bar", help: "A short message at the very top of the shop – e.g. “Free delivery this week!”. Leave empty to hide it.", keys: ["announcement"] },
    { title: "Top of the page", keys: ["tagline", "heroLine", "metaDescription"] },
    { title: "Trust bar", keys: ["deliveryTitle", "deliveryText", "paymentTitle", "paymentText", "realTitle", "realText", "trustNoReviewsTitle", "trustNoReviewsText"] },
    { title: "Products section", keys: ["productsTitle", "productsSubtitle", "currency", "dmForPrice", "noProducts"] },
    { title: "Reviews section", keys: ["reviewsTitle", "reviewsSubtitle", "noReviews", "writeReview", "leaveReview", "sendReviewDm", "reviewFrom", "reviewScreenshot", "reviewScreenshotAlt"] },
    { title: "“Write a review” form", help: "The form customers fill in on the shop.", keys: ["reviewFormTitle", "reviewFormIntro", "reviewFormRating", "reviewFormStar", "reviewFormProduct", "reviewFormProductNone", "reviewFormText", "reviewFormTextPlaceholder", "reviewFormName", "reviewFormNameHint", "reviewFormPhoto", "reviewFormPhotoHint", "reviewFormPhotoRemove", "reviewFormPrivacy", "reviewFormSend", "reviewFormSending", "reviewFormChecking", "reviewFormThanksTitle", "reviewFormThanks", "reviewFormNeedRating", "reviewFormNeedText", "reviewFormErrorPhoto", "reviewFormErrorLimit", "reviewFormErrorCheck", "reviewFormErrorOff", "reviewFormError"] },
    { title: "How to order", keys: ["howToTitle", "howToSubtitle"], list: "steps" },
    { title: "Questions (FAQ)", keys: ["faqTitle"], list: "faq" },
    { title: "Footer", keys: ["returnsShort", "rights", "footerCall", "footerWhatsapp"] },
    { title: "WhatsApp messages", help: "{product} and {link} are filled in automatically – keep them as they are.", keys: ["whatsappMessage", "whatsappSoldOutMessage", "whatsappComingSoonMessage", "whatsappGeneralMessage"] },
    { title: "Product buttons", keys: ["orderInstagramDm", "orderWhatsapp", "askRestockInstagram", "askRestockWhatsapp", "preorderInstagram", "preorderWhatsapp", "buyNow", "callUs", "share", "dmTip"] },
    { title: "All other buttons & labels", help: "Small texts used around the site. You rarely need these.", keys: "rest" }
  ];

  function merge(base, over) {
    if (!over || typeof over !== "object" || Array.isArray(over)) return over === undefined ? clone(base) : clone(over);
    const out = base && typeof base === "object" && !Array.isArray(base) ? clone(base) : {};
    Object.keys(over).forEach((k) => {
      const v = over[k];
      out[k] = v && typeof v === "object" && !Array.isArray(v) ? merge(out[k], v) : clone(v);
    });
    return out;
  }

  const humanize = (key) => key.replace(/_one$/, " (for 1)").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());

  function settingsDraft() {
    const defaults = clone(window.ODDBOX_CONFIG || {});
    const draft = merge(defaults, state.data.settings || {});
    draft.text = draft.text || {};
    draft.text.en = draft.text.en || {};
    draft.text.ar = draft.text.ar || {};
    if (!Array.isArray(draft.languages) || !draft.languages.length) draft.languages = ["en"];
    return draft;
  }

  async function downloadBackup() {
    try {
      const data = await api("GET", "/api/admin/state");
      const backup = { exportedAt: new Date().toISOString(), settings: data.settings, products: data.products, reviews: data.reviews };
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
      const a = h("a", { href: url, download: "oddbox-backup-" + today() + ".json" });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      toast(err.message, true);
    }
  }

  /** 0794606009 → 962794606009 */
  function tidyWhatsapp(value) {
    let v = str(value).replace(/\D/g, "");
    if (v.indexOf("00") === 0) v = v.slice(2);
    if (/^07\d{8}$/.test(v)) v = "962" + v.slice(1);
    return v;
  }
  /** 0794606009 → +962794606009 */
  function tidyPhone(value) {
    let v = str(value).replace(/[^\d+]/g, "");
    if (/^07\d{8}$/.test(v)) v = "+962" + v.slice(1);
    return v;
  }

  function renderSite() {
    const s = settingsDraft();
    state.dirty = false;
    const en = s.text.en;
    const ar = s.text.ar;
    const allKeys = Array.from(new Set(Object.keys(en).concat(Object.keys(ar)))).filter((k) => k !== "steps" && k !== "faq");
    const listed = new Set();
    TEXT_GROUPS.forEach((g) => { if (Array.isArray(g.keys)) g.keys.forEach((k) => listed.add(k)); });
    ["announcement", "metaDescription"].forEach((k) => { if (allKeys.indexOf(k) < 0) allKeys.push(k); });

    function textRow(key) {
      const long = (str(en[key]).length > 70 || str(en[key]).indexOf("\n") > -1 || /message|description|Line|tip/i.test(key));
      const opts = { multiline: long, rows: 3, max: 2000 };
      const label = LABELS[key] || humanize(key);
      return h("div", { class: "pair" },
        field(en, key, label + " – English", Object.assign({}, opts)),
        field(ar, key, label + " – العربية", Object.assign({}, opts, { ar: true }))
      );
    }

    function listEditor(lang, listKey) {
      const texts = s.text[lang];
      texts[listKey] = Array.isArray(texts[listKey]) ? texts[listKey] : [];
      const isFaq = listKey === "faq";
      const wrap = h("div", { class: "list-editor" + (lang === "ar" ? " is-ar" : "") });
      function redraw() {
        const items = texts[listKey];
        fill(wrap, [h("h3", { text: (isFaq ? "Questions" : "Steps") + " – " + (lang === "ar" ? "العربية" : "English") })]
          .concat(items.map((item, i) => h("div", { class: "list-item" },
            h("div", { class: "list-item-head" },
              h("strong", { text: (isFaq ? "Question " : "Step ") + (i + 1) }),
              h("span", null,
                h("button", { type: "button", class: "icon-btn", "aria-label": "Move up", disabled: i === 0, onclick: () => move(i, -1), text: "↑" }),
                h("button", { type: "button", class: "icon-btn", "aria-label": "Move down", disabled: i === items.length - 1, onclick: () => move(i, 1), text: "↓" }),
                h("button", { type: "button", class: "icon-btn danger", "aria-label": "Remove", onclick: () => { items.splice(i, 1); markDirty(); redraw(); }, text: "✕" })
              )
            ),
            field(item, isFaq ? "q" : "title", isFaq ? "Question" : "Title", { ar: lang === "ar", max: isFaq ? 300 : 120 }),
            field(item, isFaq ? "a" : "text", isFaq ? "Answer" : "Text", { ar: lang === "ar", multiline: true, rows: 3, max: 3000 })
          )))
          .concat([h("button", {
            type: "button", class: "btn btn-sm",
            text: isFaq ? "+ Add question" : "+ Add step",
            onclick: () => { items.push(isFaq ? { q: "", a: "" } : { title: "", text: "" }); markDirty(); redraw(); }
          })]));
      }
      function move(i, step) {
        const items = texts[listKey];
        const j = i + step;
        if (j < 0 || j >= items.length) return;
        items.splice(j, 0, items.splice(i, 1)[0]);
        markDirty();
        redraw();
      }
      redraw();
      return wrap;
    }

    function imageSetting(key, label, hint, opts) {
      const box = h("div", { class: "media-grid" });
      const status = h("p", { class: "upload-status muted", role: "status" });
      function draw() {
        const input = h("input", {
          type: "file", accept: "image/*", class: "visually-hidden",
          onchange: async (e) => {
            const file = e.target.files[0];
            e.target.value = "";
            if (!file) return;
            try {
              status.textContent = "Uploading…";
              const ref = await upload(await preparePhoto(file, opts), "image", "", null);
              s[key] = ref;
              markDirty();
              status.textContent = "";
              draw();
            } catch (err) {
              status.textContent = "";
              toast(err.message, true);
            }
          }
        });
        fill(box, [
          s[key] ? h("figure", { class: "media-item is-wide" }, h("img", { src: refUrl(s[key], "images/"), alt: "" })) : h("p", { class: "muted", text: "None – the shop name is shown as text." }),
          state.data.storage ? h("label", { class: "media-add" }, input, h("span", { text: "Upload new" })) : null,
          opts.defaultRef && s[key] !== opts.defaultRef ? h("button", { type: "button", class: "btn btn-sm btn-ghost", onclick: () => { s[key] = opts.defaultRef; markDirty(); draw(); }, text: "Use the original" }) : null
        ]);
      }
      draw();
      return h("div", { class: "field" }, h("span", { class: "label", text: label }), hint ? h("small", { class: "hint", text: hint }) : null, box, status);
    }

    const langChecks = h("div", { class: "checks" },
      checkbox("English", s.languages.indexOf("en") > -1, (on) => toggleLang("en", on)),
      checkbox("العربية (Arabic)", s.languages.indexOf("ar") > -1, (on) => toggleLang("ar", on))
    );
    function toggleLang(lang, on) {
      s.languages = s.languages.filter((l) => l !== lang);
      if (on) s.languages.push(lang);
      s.languages.sort();
      if (!s.languages.length) s.languages = ["en"];
      if (s.languages.indexOf(s.defaultLanguage) < 0) s.defaultLanguage = s.languages[0];
      defaultLangSelect.value = s.defaultLanguage;
    }
    const defaultLangSelect = h("select", { id: "f-defaultLanguage", onchange: (e) => { s.defaultLanguage = e.target.value; markDirty(); } },
      h("option", { value: "en", selected: s.defaultLanguage === "en", text: "English" }),
      h("option", { value: "ar", selected: s.defaultLanguage === "ar", text: "العربية" })
    );

    const saveBtn = h("button", { type: "button", class: "btn btn-primary btn-lg", text: "Save all changes" });
    saveBtn.addEventListener("click", async () => {
      saveBtn.disabled = true;
      try {
        const result = await api("PUT", "/api/admin/settings", { settings: s });
        state.data.settings = result.settings;
        pendingUploads.clear();
        state.dirty = false;
        toast("Saved – the shop is updated.");
        renderSite();
      } catch (err) {
        toast(err.message, true);
      }
      saveBtn.disabled = false;
    });

    const groups = TEXT_GROUPS.map((g) => {
      const keys = g.keys === "rest" ? allKeys.filter((k) => !listed.has(k)) : g.keys;
      return h("details", { class: "card group" },
        h("summary", { text: g.title }),
        g.help ? h("p", { class: "muted", text: g.help }) : null,
        keys.map(textRow),
        g.list ? h("div", { class: "pair" }, listEditor("en", g.list), listEditor("ar", g.list)) : null
      );
    });

    fill($("#app"), h("section", { class: "site" },
      h("div", { class: "section-head" }, h("h1", { text: "Site & texts" })),
      h("p", { class: "muted", text: "Everything here shows on the shop as soon as you save. Empty Arabic fields use the English text." }),
      h("details", { class: "card group", open: true },
        h("summary", { text: "Contact" }),
        h("div", { class: "pair" },
          field(s, "instagramHandle", "Instagram username (without @)", { max: 60, placeholder: "oddbox.jo" }),
          field(s, "whatsappNumber", "WhatsApp number", { max: 20, inputmode: "tel", tidy: tidyWhatsapp, hint: "International format without + (962 = Jordan): 0794606009 → 962794606009. Empty = no WhatsApp buttons." })
        ),
        h("div", { class: "pair" },
          field(s, "phoneNumber", "Phone number for “Call us”", { max: 20, inputmode: "tel", tidy: tidyPhone, hint: "e.g. +962794606009. Empty = no call buttons." }),
          field(s, "phoneDisplay", "Phone number as shown", { max: 40, placeholder: "079 460 6009" })
        ),
        field(s, "reviewFormUrl", "Outside review form link (optional)", { type: "url", max: 500, placeholder: "https://forms.gle/…", hint: "e.g. a Google Form. Only needed if you don’t use the shop’s own “Write a review” form (Reviews tab)." })
      ),
      h("details", { class: "card group" },
        h("summary", { text: "Shop name, logo & link preview" }),
        field(s, "shopName", "Shop name", { max: 60 }),
        imageSetting("logoImage", "Logo", "PNG with a transparent background looks best.", { png: true, maxSide: 1200, defaultRef: "images/logo.png" }),
        imageSetting("ogImage", "Link preview picture", "Shown when someone shares your shop link in WhatsApp, Instagram or Facebook. Best size: 1200 × 630.", { maxSide: 1200, defaultRef: "images/og-image.png" })
      ),
      h("details", { class: "card group" },
        h("summary", { text: "Languages, prices & reviews" }),
        h("div", { class: "field" }, h("span", { class: "label", text: "Languages on the site" }), langChecks),
        h("div", { class: "field" }, h("label", { for: "f-defaultLanguage", text: "Language on the first visit" }), defaultLangSelect),
        checkbox("Show prices (untick to show “DM for price” everywhere)", s.showPrices !== false, (on) => { s.showPrices = on; }),
        field(s, "reviewsPerPage", "Reviews shown before “Show more”", { type: "number", number: true })
      ),
      groups,
      h("div", { class: "card group" },
        h("strong", { text: "Backup" }),
        h("p", { class: "muted", text: "Download everything (products, reviews, texts) as one file. Keep it somewhere safe – it can be used to restore the shop. Photos stay on Cloudflare." }),
        h("button", { type: "button", class: "btn btn-sm", onclick: downloadBackup, text: "Download backup" })
      ),
      h("div", { class: "save-bar" }, saveBtn)
    ));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
