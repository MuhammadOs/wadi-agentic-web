// Yasmina Garden Suites: the site's own data. A fictional business for the Open Agentic
// Web demo. Every name, price, address and phone number here is made up.
// The page, the assistant's actions and the action bridge all read this one module.

/**
 * The hotel's apartments, prices, rules and contact details, in English and Arabic.
 */
export class HotelData {
  static NAME = { en: "Yasmina Garden Suites", ar: "أجنحة حديقة ياسمينة" };

  static CURRENCY = "EGP";

  /**
   * Nights that cost the weekend rate: Thursday and Friday nights (weekday 4 and 5).
   */
  static WEEKEND_NIGHTS = [4, 5];

  static UNITS = [
    {
      id: "garden_studio",
      name: { en: "Garden Studio", ar: "استوديو الحديقة" },
      beds: { en: "1 queen bed", ar: "سرير كوين واحد" },
      maxGuests: 2,
      sizeM2: 32,
      weeknight: 1650,
      weekend: 1950,
      inventory: 3,
      amenities: {
        en: ["Kitchenette", "Garden view", "Fast Wi-Fi", "Air conditioning"],
        ar: ["مطبخ صغير", "إطلالة على الحديقة", "واي فاي سريع", "تكييف"],
      },
    },
    {
      id: "one_bedroom",
      name: { en: "One-Bedroom Apartment", ar: "شقة بغرفة نوم واحدة" },
      beds: { en: "1 king bed + sofa bed", ar: "سرير كينج + كنبة سرير" },
      maxGuests: 3,
      sizeM2: 55,
      weeknight: 2400,
      weekend: 2800,
      inventory: 2,
      amenities: {
        en: ["Full kitchen", "Balcony", "Washing machine", "Fast Wi-Fi"],
        ar: ["مطبخ كامل", "بلكونة", "غسالة ملابس", "واي فاي سريع"],
      },
    },
    {
      id: "family_two_bedroom",
      name: { en: "Two-Bedroom Family Apartment", ar: "شقة عائلية بغرفتي نوم" },
      beds: { en: "1 king + 2 single beds + sofa bed", ar: "سرير كينج + سريران فرديان + كنبة سرير" },
      maxGuests: 5,
      sizeM2: 90,
      weeknight: 3600,
      weekend: 4200,
      inventory: 2,
      amenities: {
        en: ["Two bathrooms", "Full kitchen", "Baby crib on request", "Living room"],
        ar: ["حمامان", "مطبخ كامل", "سرير أطفال عند الطلب", "صالة معيشة"],
      },
    },
    {
      id: "rooftop_penthouse",
      name: { en: "Rooftop Penthouse", ar: "بنتهاوس السطح" },
      beds: { en: "2 king beds", ar: "سريران كينج" },
      maxGuests: 4,
      sizeM2: 120,
      weeknight: 5900,
      weekend: 6900,
      inventory: 1,
      amenities: {
        en: ["Private roof terrace", "Full kitchen", "Two bathrooms", "City view"],
        ar: ["تراس خاص على السطح", "مطبخ كامل", "حمامان", "إطلالة على المدينة"],
      },
    },
  ];

  static RULES = {
    checkInFrom: "14:00",
    checkOutBy: "12:00",
    minNights: 1,
    maxNights: 21,
    bookAheadDays: 120,
  };

  static POLICIES = {
    en: [
      "Check-in from 2:00 pm, check-out by 12:00 noon. Reception is open 24 hours.",
      "A booking request is not a confirmed booking: reception calls back within 3 hours (9 am to 11 pm) to confirm it.",
      "Payment at reception on arrival, cash or card. No payment is taken online.",
      "Free cancellation up to 48 hours before arrival; later cancellations pay the first night.",
      "Stays of 1 to 21 nights, booked up to 120 days ahead.",
      "Thursday and Friday nights cost the weekend rate.",
      "No pets. No smoking indoors. Free parking for 8 cars, first come first served.",
      "Breakfast basket on request: EGP 250 per person per day, ordered at reception.",
    ],
    ar: [
      "تسجيل الدخول من الساعة 2 ظهراً، والمغادرة حتى 12 ظهراً. الاستقبال يعمل 24 ساعة.",
      "طلب الحجز ليس حجزاً مؤكداً: يتصل بك الاستقبال خلال 3 ساعات (من 9 صباحاً حتى 11 مساءً) لتأكيده.",
      "الدفع عند الوصول في الاستقبال، نقداً أو بالبطاقة. لا يوجد دفع إلكتروني.",
      "الإلغاء مجاني حتى 48 ساعة قبل الوصول؛ بعد ذلك تُحتسب الليلة الأولى.",
      "الإقامة من ليلة إلى 21 ليلة، والحجز متاح حتى 120 يوماً مقدماً.",
      "ليلتا الخميس والجمعة بسعر نهاية الأسبوع.",
      "غير مسموح بالحيوانات الأليفة أو التدخين داخل الشقق. موقف مجاني لـ 8 سيارات حسب الأسبقية.",
      "سلة إفطار عند الطلب: 250 جنيهاً للفرد يومياً، تُطلب من الاستقبال.",
    ],
  };

  static CANNOT = {
    en: "This site cannot take payment, confirm a booking instantly, arrange airport transfers, book tours or restaurants, or accept pets.",
    ar: "لا يمكن لهذا الموقع استلام مدفوعات، أو تأكيد الحجز فوراً، أو ترتيب التوصيل من المطار، أو حجز جولات أو مطاعم، أو استقبال الحيوانات الأليفة.",
  };

  static CONTACT = {
    address: {
      en: "14 Jasmine Garden Street, Wadi Al-Noor (a fictional town)",
      ar: "14 شارع حديقة الياسمين، وادي النور (مدينة خيالية)",
    },
    telephone: "+20 555 0101 (fictional)",
    email: "stay@yasmina-suites.example",
    reception: { en: "Reception open 24 hours, every day", ar: "الاستقبال مفتوح 24 ساعة يومياً" },
    nearby: {
      en: "5 minutes' walk to Lulu Dental Clinic; 10 minutes by car to the Old Market.",
      ar: "5 دقائق سيراً إلى عيادة لؤلؤة لطب الأسنان؛ 10 دقائق بالسيارة إلى السوق القديم.",
    },
  };

  /**
   * Partner sites, for the page's "Around us" links. The build replaces the origins.
   */
  static NEIGHBOURS = [
    {
      name: { en: "Lulu Dental Clinic", ar: "عيادة لؤلؤة لطب الأسنان" },
      url: "__CLINIC_ORIGIN__/",
    },
    {
      name: { en: "Wadi Al-Noor Concierge", ar: "كونسيرج وادي النور" },
      url: "__CONCIERGE_ORIGIN__/",
    },
  ];
}
