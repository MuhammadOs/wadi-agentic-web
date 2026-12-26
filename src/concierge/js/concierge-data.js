// Wadi Al-Noor Concierge: the partner agent sites it calls. A fictional service for the
// Open Agentic Web demo. The build replaces the origin tokens with the real addresses.

/**
 * The concierge's partner sites, each an open agentic website with its own network.
 */
export class ConciergeData {
  static NAME = { en: "Wadi Al-Noor Concierge", ar: "كونسيرج وادي النور" };

  static PARTNERS = [
    {
      id: "hotel",
      tool: "yasmina_suites",
      name: { en: "Yasmina Garden Suites", ar: "أجنحة حديقة ياسمينة" },
      kind: { en: "Hotel apartments", ar: "شقق فندقية" },
      origin: "__HOTEL_ORIGIN__",
      network: "__HOTEL_ORIGIN__/yasmina_suites",
      link: "__HOTEL_ORIGIN__/",
      offers: {
        en: "Apartments, prices, free dates and booking requests (in its own window).",
        ar: "الشقق والأسعار والتواريخ المتاحة وطلبات الحجز (في نافذته الخاصة).",
      },
    },
    {
      id: "clinic",
      tool: "lulu_dental",
      name: { en: "Lulu Dental Clinic", ar: "عيادة لؤلؤة لطب الأسنان" },
      kind: { en: "Dental clinic", ar: "عيادة أسنان" },
      origin: "__CLINIC_ORIGIN__",
      network: "__CLINIC_ORIGIN__/lulu_dental",
      link: "__CLINIC_ORIGIN__/",
      offers: {
        en: "Dental services, prices, opening hours, open times and appointment requests (in its own window).",
        ar: "خدمات الأسنان والأسعار ومواعيد العمل والأوقات المتاحة وطلبات المواعيد (في نافذتها الخاصة).",
      },
    },
  ];

  static CANNOT = {
    en: "This site cannot book flights, taxis, tours or restaurants, take payment, or confirm a booking itself: the hotel and the clinic confirm by phone.",
    ar: "لا يمكن لهذا الموقع حجز طيران أو سيارات أجرة أو جولات أو مطاعم، أو استلام مدفوعات، أو تأكيد الحجز بنفسه: الفندق والعيادة يؤكدان بالهاتف.",
  };
}
