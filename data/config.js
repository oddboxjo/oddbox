/* =====================================================================
   OddBox – SHOP SETTINGS
   ---------------------------------------------------------------------
   This is the ONE file for contact details, texts, FAQ and policies.

   ★ On oddboxjo.com you now change all of this in the admin page
     (oddboxjo.com/admin → "Site & texts"). This file is only the starting
     point and a backup; changes here don't show once the admin page is in use.

   HOW TO EDIT (on github.com):
     open this file → click the pencil icon ✏️ → change the text between
     the quotes → click "Commit changes". The site updates in ~1 minute.

   RULES THAT KEEP THE FILE WORKING:
     • Keep the quotes "..." around text and the comma , at the end of lines.
     • Need a quote inside text? Use ’ (curly apostrophe) or write \"
     • Lines starting with // are notes for you – the website ignores them.
     • Lines marked ✏️ are the ones you should check before launch.
   ===================================================================== */

window.ODDBOX_CONFIG = {

  // ------------------------------------------------------------------
  // CONTACT
  // ------------------------------------------------------------------
  instagramHandle: "oddbox.jo",       // your Instagram username WITHOUT the @
  whatsappNumber: "962794606009",     // WhatsApp: 079 460 6009 in international format (962 = Jordan, first 0 removed). "" hides WhatsApp buttons.
  phoneNumber: "+962794606009",       // for the "Call us" buttons. Leave "" to hide them.
  phoneDisplay: "079 460 6009",       // how the phone number is written on the site
  reviewFormUrl: "",                  // ✏️ link to your Google Form for reviews. Leave "" to hide the "Leave a review" button.

  // ------------------------------------------------------------------
  // LOOK
  // ------------------------------------------------------------------
  shopName: "OddBox",
  logoImage: "images/logo.png",       // your logo file. Leave "" to use a text logo instead.

  // ------------------------------------------------------------------
  // PRICES
  // ------------------------------------------------------------------
  showPrices: true,                   // true = show prices · false = show "DM for price" on every product

  // ------------------------------------------------------------------
  // LANGUAGE
  //   ["en"]        → English only
  //   ["ar"]        → Arabic only (right-to-left)
  //   ["en", "ar"]  → both, with a language button in the header
  // ------------------------------------------------------------------
  languages: ["en", "ar"],            // ✏️
  defaultLanguage: "en",              // ✏️ language shown on the first visit

  // ------------------------------------------------------------------
  // REVIEWS
  // ------------------------------------------------------------------
  reviewsPerPage: 6,                  // how many reviews show before the "Show more" button

  // ==================================================================
  // TEXTS
  // Each language has its own block. If an Arabic text is missing,
  // the English one is used. {product}, {count} etc. are filled in
  // automatically – keep them as they are.
  // ==================================================================
  text: {

    // ================================================================
    // ENGLISH
    // ================================================================
    en: {
      languageName: "English",
      currency: "JOD",                                           // ✏️

      // ---------- Hero (top of the page) ----------
      tagline: "Trending finds you won’t see anywhere else",     // ✏️
      heroLine: "We’re often the first to bring the internet’s favourite products to Jordan.", // ✏️
      metaDescription: "",                                       // description for Google & link previews ("" = use heroLine)
      announcement: "",                                          // short message at the very top, e.g. "Free delivery this week!" ("" = hidden)

      // ---------- Trust bar ----------
      deliveryTitle: "Delivery all over Jordan",
      deliveryText: "Everywhere inside Jordan",
      paymentTitle: "Cash on delivery",
      paymentText: "See it before you pay",
      realTitle: "Real photos, real customers",
      realText: "Reviews shared with permission",

      // ---------- How to order ----------
      howToTitle: "How to order",
      howToSubtitle: "Four quick steps – no account needed.",
      steps: [
        { title: "Pick a product", text: "Browse the products and tap anything you like to see photos and details." },
        { title: "Message or call us", text: "Tap “Order” to message us on Instagram or WhatsApp, or call 079 460 6009." },
        { title: "Confirm details", text: "We confirm the product, your area and the delivery with you." },
        { title: "See it, then pay", text: "Your order arrives at your door. Check it first, then pay cash on delivery." }
      ],

      // ---------- FAQ ----------
      faqTitle: "Questions? We’ve got answers",
      faq: [
        {
          q: "Where do you deliver?",
          a: "Everywhere inside Jordan. We confirm the delivery details with you in the chat before you order."
        },
        {
          q: "How can I pay?",
          a: "Cash on delivery. You pay when your order arrives – we never ask for card details."
        },
        {
          q: "Can I see the product before I pay?",
          a: "Yes! You can see your order when it’s delivered, before you pay."
        },
        {
          q: "Can I return or exchange an item?",
          a: "You can check your order at delivery before paying. For any other questions about returns or exchanges, message us on Instagram or WhatsApp, or call 079 460 6009."
        },
        {
          q: "How do I choose the right balance bike size?",
          a: "12″ bike: ages 2–4, height 80–100 cm. 14″ bike: ages 3–6, height 95–125 cm. Your child should reach the ground comfortably while seated. Not sure? Send us your child’s age or height and we’ll help."
        },
        {
          q: "A product is sold out – will it come back?",
          a: "Often, yes! Open the product and tap “Ask about restock” and we’ll tell you when it’s back."
        }
      ],

      // ---------- Footer ----------
      returnsShort: "Delivery all over Jordan · Cash on delivery · See your order before you pay.",
      rights: "All rights reserved.",

      // ---------- WhatsApp messages (pre-filled for the customer) ----------
      whatsappMessage: "Hi OddBox! I’d like to order: {product}\n{link}",
      whatsappSoldOutMessage: "Hi OddBox! Will {product} be back in stock?\n{link}",
      whatsappComingSoonMessage: "Hi OddBox! I’d like to pre-order: {product}\n{link}",
      whatsappGeneralMessage: "Hi OddBox! I have a question.",

      // ---------- Buttons & labels (you rarely need to change these) ----------
      skipToProducts: "Skip to products",
      navLabel: "Page sections",
      navProducts: "Shop",
      navReviews: "Reviews",
      navHowTo: "How to order",
      navFaq: "FAQ",
      switchLanguage: "Switch language",
      browseProducts: "Browse products",
      orderInstagram: "Order on Instagram",
      followInstagram: "Follow us on Instagram",
      trustLabel: "Why shop with us",
      trustRatingTitle: "{avg} out of 5",
      trustRatingText: "from {count} reviews",
      trustRatingText_one: "from 1 review",
      trustNoReviewsTitle: "New & growing",
      trustNoReviewsText: "First reviews coming soon",
      productsTitle: "Our products",
      productsSubtitle: "Hard-to-find trending products, newest first.",
      filterLabel: "Filter by category",
      filterAll: "All",
      noProducts: "New products are on the way. Follow us on Instagram so you don’t miss them!",
      noProductsInCategory: "Nothing in this category right now.",
      dmForPrice: "DM for price",
      priceFormat: "{price} {currency}",
      badgeNew: "New",
      badgeBestseller: "Bestseller",
      badgeSoldOut: "Sold out",
      badgeComingSoon: "Coming soon",
      sample: "Sample",
      sampleBanner: "Preview mode: items marked “Sample” are placeholders, not real products or reviews.",
      reviewsTitle: "What our customers say",
      reviewsSubtitle: "Reviews from real orders, shared with the customer’s permission.",
      reviewsCount: "{count} reviews",
      reviewsCount_one: "1 review",
      noReviews: "No reviews yet. Bought from us? Be the first to share your experience!",
      showMore: "Show more reviews ({count})",
      leaveReview: "Bought from us? Leave a review",
      photoReview: "Photo review",
      anonymous: "Customer",
      aboutProduct: "About: {product}",
      reviewPhotoAlt: "Photo shared by {name}",
      reviewFrom: "On {source}",                                 // label on reviews from Google, Facebook… ({source} = the name)
      reviewScreenshot: "Screenshot",                            // label on a screenshot review when the place isn't named
      reviewScreenshotAlt: "Screenshot of a customer review",    // read aloud to blind visitors
      enlargePhoto: "Enlarge photo",
      starsLabel: "{rating} out of 5 stars",
      productReviewsTitle: "Reviews for this product",
      noProductReviews: "No reviews for this product yet.",
      seeReviews: "See reviews",
      orderInstagramDm: "Order via Instagram DM",
      orderWhatsapp: "Order via WhatsApp",
      askRestockInstagram: "Ask about restock on Instagram",
      askRestockWhatsapp: "Ask about restock on WhatsApp",
      preorderInstagram: "Pre-order on Instagram",
      preorderWhatsapp: "Pre-order on WhatsApp",
      buyNow: "Buy now",
      dmTip: "We copy the product link for you – just paste it in the chat.",
      linkCopied: "Link copied!",
      linkCopiedDm: "Product link copied – paste it in the chat",
      share: "Share this product",
      close: "Close",
      prevImage: "Previous photo",
      nextImage: "Next photo",
      imageOf: "Photo {n} of {total}",
      galleryLabel: "Photos of {name}",
      productImageAlt: "{name} – photo {n}",
      photoLabel: "Photo",
      callUs: "Call us",
      footerCall: "Call {phone}",
      videoTag: "Video",
      videoLabel: "Video of {name}",
      sendReviewDm: "Send us your review on Instagram",
      footerWhatsapp: "Chat on WhatsApp",

      // "Write a review" form (only shows when it's switched on in the admin page)
      writeReview: "Bought from us? Write a review",
      reviewFormTitle: "Write a review",
      reviewFormIntro: "Thank you for ordering from us! Your review appears on the website after we check it.",
      reviewFormRating: "Your rating",
      reviewFormStar: "{n} of 5 stars",
      reviewFormProduct: "Which product? (optional)",
      reviewFormProductNone: "Choose a product",
      reviewFormText: "Your review",
      reviewFormTextPlaceholder: "What did you like? How was the delivery?",
      reviewFormName: "Your name (optional)",
      reviewFormNameHint: "First name or initials only – it’s shown with your review.",
      reviewFormPhoto: "Add a photo (optional)",
      reviewFormPhotoHint: "A photo of what you received. Please don’t show faces, names or addresses.",
      reviewFormPhotoRemove: "Remove photo",
      reviewFormPrivacy: "We show your name, stars, review and photo on this website. We never ask for your phone number or email. To remove your review later, message us on Instagram.",
      reviewFormSend: "Send review",
      reviewFormSending: "Sending…",
      reviewFormChecking: "Checking you’re not a robot…",
      reviewFormThanksTitle: "Thank you!",
      reviewFormThanks: "We got your review. It will appear on the website after we check it.",
      reviewFormNeedRating: "Please choose how many stars.",
      reviewFormNeedText: "Please write a few words about your order.",
      reviewFormErrorPhoto: "This photo can’t be used. Please choose another JPG or PNG photo.",
      reviewFormErrorLimit: "You’ve sent a few reviews today already. Please try again tomorrow.",
      reviewFormErrorCheck: "The robot check didn’t work. Please try again.",
      reviewFormErrorOff: "Reviews can’t be sent right now. Please message us on Instagram instead.",
      reviewFormError: "Something went wrong. Please check your internet connection and try again."
    },

    // ================================================================
    // ARABIC – العربية
    // ================================================================
    ar: {
      languageName: "العربية",
      currency: "د.أ",                                            // ✏️

      // ---------- Hero ----------
      tagline: "منتجات رائجة لن تجدها في أي مكان آخر",            // ✏️
      heroLine: "غالباً نكون أول من يُحضر المنتجات الأكثر رواجاً على الإنترنت إلى الأردن.", // ✏️
      metaDescription: "",
      announcement: "",

      // ---------- Trust bar ----------
      deliveryTitle: "توصيل لجميع مناطق الأردن",
      deliveryText: "إلى أي مكان داخل الأردن",
      paymentTitle: "الدفع عند الاستلام",
      paymentText: "شاهد المنتج قبل أن تدفع",
      realTitle: "صور حقيقية، زبائن حقيقيون",
      realText: "تقييمات منشورة بإذن أصحابها",

      // ---------- How to order ----------
      howToTitle: "طريقة الطلب",
      howToSubtitle: "أربع خطوات سريعة – بدون إنشاء حساب.",
      steps: [
        { title: "اختر منتجك", text: "تصفّح المنتجات واضغط على أي منتج لترى الصور والتفاصيل." },
        { title: "راسلنا أو اتصل بنا", text: "اضغط «اطلب» لمراسلتنا على إنستغرام أو واتساب، أو اتصل على 0794606009." },
        { title: "أكّد التفاصيل", text: "نؤكد معك المنتج ومنطقتك وتفاصيل التوصيل." },
        { title: "شاهده ثم ادفع", text: "يصلك الطلب إلى باب بيتك. افحصه أولاً، ثم ادفع نقداً عند الاستلام." }
      ],

      // ---------- FAQ ----------
      faqTitle: "لديك سؤال؟ إليك الإجابات",
      faq: [
        {
          q: "أين توصلون؟",
          a: "إلى أي مكان داخل الأردن. نؤكد معك تفاصيل التوصيل في المحادثة قبل الطلب."
        },
        {
          q: "كيف أدفع؟",
          a: "الدفع نقداً عند الاستلام. تدفع عندما يصلك الطلب – ولا نطلب منك بيانات بطاقتك أبداً."
        },
        {
          q: "هل يمكنني رؤية المنتج قبل الدفع؟",
          a: "نعم! يمكنك رؤية طلبك عند التوصيل قبل أن تدفع."
        },
        {
          q: "هل يمكنني إرجاع أو استبدال المنتج؟",
          a: "يمكنك فحص طلبك عند التوصيل قبل الدفع. لأي أسئلة أخرى عن الإرجاع أو الاستبدال، راسلنا على إنستغرام أو واتساب، أو اتصل على 0794606009."
        },
        {
          q: "كيف أختار مقاس دراجة التوازن المناسب؟",
          a: "دراجة 12 إنش: من عمر 2 إلى 4 سنوات، والطول من 80 إلى 100 سم. دراجة 14 إنش: من عمر 3 إلى 6 سنوات، والطول من 95 إلى 125 سم. يجب أن يلمس طفلك الأرض بقدميه براحة وهو جالس. غير متأكد؟ أرسل لنا عمر طفلك أو طوله وسنساعدك."
        },
        {
          q: "منتج نفدت كميته – هل سيعود؟",
          a: "غالباً نعم! افتح المنتج واضغط «اسأل عن توفره» وسنخبرك عند عودته."
        }
      ],

      // ---------- Footer ----------
      returnsShort: "توصيل لجميع مناطق الأردن · الدفع عند الاستلام · شاهد طلبك قبل أن تدفع.",
      rights: "جميع الحقوق محفوظة.",

      // ---------- WhatsApp messages ----------
      whatsappMessage: "مرحباً OddBox! أرغب بطلب: {product}\n{link}",
      whatsappSoldOutMessage: "مرحباً OddBox! هل سيتوفر {product} مجدداً؟\n{link}",
      whatsappComingSoonMessage: "مرحباً OddBox! أرغب بحجز: {product}\n{link}",
      whatsappGeneralMessage: "مرحباً OddBox! لدي استفسار.",

      // ---------- Buttons & labels ----------
      skipToProducts: "انتقل إلى المنتجات",
      navLabel: "أقسام الصفحة",
      navProducts: "المنتجات",
      navReviews: "التقييمات",
      navHowTo: "طريقة الطلب",
      navFaq: "أسئلة شائعة",
      switchLanguage: "تغيير اللغة",
      browseProducts: "تصفّح المنتجات",
      orderInstagram: "اطلب عبر إنستغرام",
      followInstagram: "تابعنا على إنستغرام",
      trustLabel: "لماذا تتسوق معنا",
      trustRatingTitle: "{avg} من 5",
      trustRatingText: "عدد التقييمات: {count}",
      trustNoReviewsTitle: "متجر جديد ينمو",
      trustNoReviewsText: "أول التقييمات قريباً",
      productsTitle: "منتجاتنا",
      productsSubtitle: "منتجات رائجة يصعب إيجادها، الأحدث أولاً.",
      filterLabel: "تصفية حسب الفئة",
      filterAll: "الكل",
      noProducts: "منتجات جديدة في الطريق. تابعنا على إنستغرام حتى لا تفوتك!",
      noProductsInCategory: "لا توجد منتجات في هذه الفئة حالياً.",
      dmForPrice: "راسلنا للسعر",
      priceFormat: "{price} {currency}",
      badgeNew: "جديد",
      badgeBestseller: "الأكثر مبيعاً",
      badgeSoldOut: "نفدت الكمية",
      badgeComingSoon: "قريباً",
      sample: "مثال",
      sampleBanner: "وضع المعاينة: العناصر المعلّمة بـ «مثال» تجريبية وليست منتجات أو تقييمات حقيقية.",
      reviewsTitle: "ماذا يقول زبائننا",
      reviewsSubtitle: "تقييمات من طلبات حقيقية، منشورة بإذن أصحابها.",
      reviewsCount: "عدد التقييمات: {count}",
      noReviews: "لا توجد تقييمات بعد. اشتريت منا؟ كن أول من يشاركنا تجربته!",
      showMore: "عرض المزيد ({count})",
      leaveReview: "اشتريت منا؟ اترك تقييمك",
      photoReview: "تقييم مع صورة",
      anonymous: "زبون",
      aboutProduct: "عن: {product}",
      reviewPhotoAlt: "صورة شاركها {name}",
      reviewFrom: "على {source}",
      reviewScreenshot: "لقطة شاشة",
      reviewScreenshotAlt: "لقطة شاشة لتقييم زبون",
      enlargePhoto: "تكبير الصورة",
      starsLabel: "{rating} من 5 نجوم",
      productReviewsTitle: "تقييمات هذا المنتج",
      noProductReviews: "لا توجد تقييمات لهذا المنتج بعد.",
      seeReviews: "عرض التقييمات",
      orderInstagramDm: "اطلب عبر رسائل إنستغرام",
      orderWhatsapp: "اطلب عبر واتساب",
      askRestockInstagram: "اسأل عن توفره عبر إنستغرام",
      askRestockWhatsapp: "اسأل عن توفره عبر واتساب",
      preorderInstagram: "احجز عبر إنستغرام",
      preorderWhatsapp: "احجز عبر واتساب",
      buyNow: "اشترِ الآن",
      dmTip: "ننسخ لك رابط المنتج تلقائياً – فقط الصقه في المحادثة.",
      linkCopied: "تم نسخ الرابط!",
      linkCopiedDm: "تم نسخ رابط المنتج – الصقه في المحادثة",
      share: "شارك المنتج",
      close: "إغلاق",
      prevImage: "الصورة السابقة",
      nextImage: "الصورة التالية",
      imageOf: "الصورة {n} من {total}",
      galleryLabel: "صور {name}",
      productImageAlt: "{name} – صورة {n}",
      photoLabel: "صورة",
      callUs: "اتصل بنا",
      footerCall: "اتصل: {phone}",
      videoTag: "فيديو",
      videoLabel: "فيديو {name}",
      sendReviewDm: "أرسل لنا تقييمك عبر إنستغرام",
      footerWhatsapp: "تواصل عبر واتساب",

      writeReview: "اشتريت منا؟ اكتب تقييمك",
      reviewFormTitle: "اكتب تقييمك",
      reviewFormIntro: "شكراً لطلبك منا! يظهر تقييمك على الموقع بعد أن نراجعه.",
      reviewFormRating: "تقييمك",
      reviewFormStar: "{n} من 5 نجوم",
      reviewFormProduct: "أي منتج؟ (اختياري)",
      reviewFormProductNone: "اختر منتجاً",
      reviewFormText: "رأيك",
      reviewFormTextPlaceholder: "ما الذي أعجبك؟ كيف كان التوصيل؟",
      reviewFormName: "اسمك (اختياري)",
      reviewFormNameHint: "الاسم الأول أو الأحرف الأولى فقط – يظهر مع تقييمك.",
      reviewFormPhoto: "أضف صورة (اختياري)",
      reviewFormPhotoHint: "صورة لما استلمته. من فضلك لا تُظهر وجوهاً أو أسماء أو عناوين.",
      reviewFormPhotoRemove: "إزالة الصورة",
      reviewFormPrivacy: "نعرض اسمك ونجومك ورأيك وصورتك على هذا الموقع. لا نطلب رقم هاتفك أو بريدك أبداً. لحذف تقييمك لاحقاً، راسلنا على إنستغرام.",
      reviewFormSend: "أرسل التقييم",
      reviewFormSending: "جارٍ الإرسال…",
      reviewFormChecking: "نتحقق أنك لست روبوتاً…",
      reviewFormThanksTitle: "شكراً لك!",
      reviewFormThanks: "وصلنا تقييمك، وسيظهر على الموقع بعد أن نراجعه.",
      reviewFormNeedRating: "من فضلك اختر عدد النجوم.",
      reviewFormNeedText: "من فضلك اكتب بضع كلمات عن طلبك.",
      reviewFormErrorPhoto: "لا يمكن استخدام هذه الصورة. من فضلك اختر صورة أخرى بصيغة JPG أو PNG.",
      reviewFormErrorLimit: "أرسلت عدة تقييمات اليوم. من فضلك حاول مرة أخرى غداً.",
      reviewFormErrorCheck: "لم ينجح التحقق. من فضلك حاول مرة أخرى.",
      reviewFormErrorOff: "لا يمكن إرسال التقييمات الآن. من فضلك راسلنا على إنستغرام.",
      reviewFormError: "حدث خطأ. من فضلك تأكد من اتصالك بالإنترنت وحاول مرة أخرى."
    }
  }
};
