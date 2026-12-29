/* =====================================================================
   OddBox – PRODUCTS
   ---------------------------------------------------------------------
   HOW TO ADD A PRODUCT (on github.com):
     1. Upload the photos into the folder  images/products/
        (open the folder → "Add file" → "Upload files" → Commit changes).
        Videos (optional, .mp4) go into the folder  videos/
     2. Open this file → pencil icon ✏️.
     3. Copy the TEMPLATE below and paste it on a new line directly under
        window.PRODUCTS = [
     4. Fill it in, then click "Commit changes". Live in ~1 minute.

   ORDER: newest "dateAdded" first. Products with the same date keep the
   order they have in this file.

   ---------------------------- TEMPLATE ------------------------------
   (copy from the { line to the }, line – including the final comma)

    {
      id: "my-product-name",            // unique, lowercase, dashes instead of spaces. Share link: #product=my-product-name
      name: "My Product Name",
      shortDescription: "One line shown on the product card.",
      description: "Full description shown when the product is opened.\nWrite \n to start a new line.",
      price: 12.5,                      // number only (no currency). Sizes with different prices: "48-56". Use "" for "DM for price"
      category: "Toys",                 // use the exact same spelling for products in the same category
      images: ["my-product-1.jpg", "my-product-2.jpg"],  // file names in images/products/ – the FIRST one is the cover
      videos: [],                       // optional: file names in videos/, e.g. ["my-product.mp4"] (+ a cover picture my-product.jpg next to it)
      badges: ["new"],                  // any of "new", "bestseller", "sold-out", "coming-soon" – or [] for none
      dateAdded: "2026-12-29",          // YYYY-MM-DD
      nameAr: "",                       // Arabic (optional) – leave "" to use the English text
      shortDescriptionAr: "",
      descriptionAr: "",
      categoryAr: ""
    },

   --------------------------------------------------------------------
   OPTIONAL, FOR LATER
     checkoutUrl: "https://buy.stripe.com/...",  // adds a "Buy now" button (e.g. a Stripe Payment Link)

   MARK A PRODUCT SOLD OUT: change its badges to ["sold-out"]
   (it stays visible, greyed out, with an "Ask about restock" button).
   ===================================================================== */

window.PRODUCTS = [

  {
    id: "balance-bike",
    name: "Balance Bike + Free Helmet",
    shortDescription: "No pedals, no training wheels – just balance. Free helmet included!",
    description: "The easiest way for little ones to learn to ride. Kids push with their feet, build balance and confidence, and move on to a pedal bike much faster.\n\nFREE helmet with every bike.\n\nSizes & prices\n• 12″ bike – 48 JOD – ages 2–4, height 80–100 cm – available in 4 colours\n• 14″ bike – 56 JOD – ages 3–6, height 95–125 cm – available in 2 colours\n\nQuick tip: your child should be able to reach the ground comfortably while seated.\n\nWhen you order, tell us the size and colour you want. Not sure which size? Send us your child’s age or height and we’ll help you choose.",
    price: "48-56",
    category: "Outdoor",
    images: ["balance-bike.jpg", "balance-bike-colours.jpg", "balance-bike-sizes.jpg"],
    videos: ["balance-bike-ride.mp4"],
    badges: ["new"],
    dateAdded: "2026-12-29",
    nameAr: "دراجة التوازن + خوذة مجاناً",
    shortDescriptionAr: "بدون دواسات ولا عجلات مساعدة – توازن فقط. مع خوذة مجانية!",
    descriptionAr: "أسهل طريقة ليتعلّم الصغار ركوب الدراجة. يدفع الطفل بقدميه، فيكتسب التوازن والثقة، وينتقل إلى الدراجة العادية بشكل أسرع بكثير.\n\nخوذة مجانية مع كل دراجة.\n\nالمقاسات والأسعار\n• دراجة 12 إنش – بسعر 48 د.أ – من عمر 2 إلى 4 سنوات، والطول من 80 إلى 100 سم – متوفرة بـ 4 ألوان\n• دراجة 14 إنش – بسعر 56 د.أ – من عمر 3 إلى 6 سنوات، والطول من 95 إلى 125 سم – متوفرة بلونين\n\nنصيحة: يجب أن يستطيع طفلك لمس الأرض بقدميه براحة وهو جالس.\n\nعند الطلب، أخبرنا بالمقاس واللون الذي تريده. غير متأكد من المقاس؟ أرسل لنا عمر طفلك أو طوله وسنساعدك في الاختيار.",
    categoryAr: "ألعاب خارجية"
  },

  {
    id: "melody-rush",
    name: "Melody Rush",
    shortDescription: "The musical stress-relief game of colours & challenge.",
    description: "A fun musical game of colours and challenge! Press the big glowing buttons, follow the lights and the music, and see how far you can go.\n\n• 5 big, colourful light-up buttons\n• Comes with a colourful LED light strip\n• Fun for kids – and for the whole family\n• Ages 3+\n\nWant to see it in action? DM us and we’ll send you a video.",
    price: 19,
    category: "Games",
    images: ["melody-rush.jpg"],
    videos: [],
    badges: ["new"],
    dateAdded: "2026-12-29",
    nameAr: "ميلودي رَش",
    shortDescriptionAr: "لعبة موسيقية للتخلّص من التوتر – ألوان وتحدٍّ.",
    descriptionAr: "لعبة موسيقية ممتعة مليئة بالألوان والتحدي! اضغط على الأزرار الكبيرة المضيئة، تابع الأضواء والموسيقى، واكتشف إلى أي مستوى تستطيع الوصول.\n\n• 5 أزرار كبيرة ملونة ومضيئة\n• تأتي مع شريط إضاءة LED ملوّن\n• ممتعة للأطفال وللعائلة كلها\n• من عمر 3 سنوات فما فوق\n\nتريد أن تراها وهي تعمل؟ راسلنا ونرسل لك فيديو.",
    categoryAr: "ألعاب"
  },

  {
    id: "my-odd-friend",
    name: "My Odd Friend – Musical Plush",
    shortDescription: "Super-soft fruit friends that play music and react to the beat.",
    description: "Meet your new favourite toy! Super-soft fruit & veggie friends with funny faces – pick the banana, the carrot or the strawberry.\n\n• Touch musical – plays music when you touch it\n• Beat sensing – reacts to the beat\n• Interactive toy – fun, interactive, totally odd\n• Ages 3+\n\nAsk us which characters are in stock.",
    price: 10,
    category: "Plush",
    images: ["my-odd-friend-plush.jpg"],
    videos: ["my-odd-friend.mp4"],
    badges: ["new"],
    dateAdded: "2026-12-29",
    nameAr: "صديقي الغريب – دمية موسيقية",
    shortDescriptionAr: "أصدقاء فواكه ناعمون جداً يعزفون الموسيقى ويتفاعلون مع الإيقاع.",
    descriptionAr: "تعرّف على لعبتك المفضلة الجديدة! أصدقاء من الفواكه والخضار ناعمون جداً بوجوه مضحكة – اختر الموزة أو الجزرة أو الفراولة.\n\n• موسيقى باللمس – تعزف الموسيقى عند لمسها\n• استشعار الإيقاع – تتفاعل مع الإيقاع\n• لعبة تفاعلية – ممتعة، تفاعلية، وغريبة تماماً\n• من عمر 3 سنوات فما فوق\n\nاسألنا عن الشخصيات المتوفرة.",
    categoryAr: "دمى"
  },

  {
    id: "magic-gummy-bloc",
    name: "Magic Gummy Bloc",
    shortDescription: "Super-soft jelly building blocks – build, create & play!",
    description: "Squishy, see-through building blocks in bright jelly colours that shine in the light.\n\n• 40 pieces in the box\n• Ultra-soft & safe material\n• Stack perfectly – build animals, cars, towers and more\n• Sensory fun that helps develop fine motor skills\n• Ages 3+",
    price: 12,
    category: "Building",
    images: ["magic-gummy-bloc.jpg"],
    videos: [],
    badges: ["new"],
    dateAdded: "2026-12-29",
    nameAr: "مكعبات ماجيك جَمي",
    shortDescriptionAr: "مكعبات بناء جيلي ناعمة جداً – ابنِ، ابتكر، والعب!",
    descriptionAr: "مكعبات بناء طرية وشفافة بألوان الجيلي الزاهية تلمع في الضوء.\n\n• 40 قطعة في العلبة\n• مادة ناعمة جداً وآمنة\n• تتركّب بإحكام – ابنِ حيوانات وسيارات وأبراج وأكثر\n• متعة حسّية تساعد على تنمية المهارات الحركية الدقيقة\n• من عمر 3 سنوات فما فوق",
    categoryAr: "مكعبات"
  }

];
