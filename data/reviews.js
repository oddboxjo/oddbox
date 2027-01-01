/* =====================================================================
   OddBox – CUSTOMER REVIEWS
   ---------------------------------------------------------------------
   BEFORE YOU ADD A REVIEW
     • Ask the customer if you may post it on the website.
     • Use their FIRST NAME or INITIALS only (e.g. "Lina" or "R. A.").
     • In DM screenshots, blur/cover their username and profile picture.
     • Never post phone numbers, addresses or order numbers.

   HOW TO ADD A REVIEW (on github.com):
     1. (Optional) Upload the customer photo or DM screenshot into
        images/reviews/  ("Add file" → "Upload files" → Commit changes).
     2. Open this file → pencil icon ✏️.
     3. Copy the TEMPLATE below and paste it on a new line directly under
        window.REVIEWS = [
     4. Fill it in and click "Commit changes".

   The order in this file doesn't matter – the newest "date" shows first.

   ---------------------------- TEMPLATE ------------------------------
   (copy from the { line to the }, line – including the final comma)

    {
      name: "Lina",                     // first name or initials ONLY
      rating: 5,                        // 1 to 5
      text: "My son learned to ride in one week!",
      date: "2026-12-29",               // YYYY-MM-DD
      productId: "balance-bike",        // optional: the product's id (from products.js) – or ""
      photo: "",                        // optional: file name in images/reviews/, e.g. "lina-bike.jpg" – or ""
      city: "Amman",                    // optional – or ""
      source: "",                       // optional: where it was posted – "google", "facebook", "instagram", "whatsapp", "tiktok", "other" – or ""
      screenshot: false                 // true = the photo IS the review (a screenshot). Then "text" may be ""
    },

   --------------------------------------------------------------------
   ===================================================================== */

window.REVIEWS = [

  // Paste real customer reviews here (see the TEMPLATE above).

];
