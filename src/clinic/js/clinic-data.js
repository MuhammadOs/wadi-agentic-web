// Lulu Dental Clinic: the site's own data. A fictional business for the Open Agentic Web
// demo. Every name, price, address and phone number here is made up.

/**
 * The clinic's services, prices, hours, rules and contact details, in English and Arabic.
 */
export class ClinicData {
  static NAME = { en: "Lulu Dental Clinic", ar: "عيادة لؤلؤة لطب الأسنان" };

  /**
   * Opening hours: Saturday to Thursday, 12:00 to 20:00. Friday (weekday 5) closed.
   */
  static HOURS = { open: "12:00", close: "20:00", closedWeekdays: [5], slotMinutes: 30 };

  static RULES = { earliestDaysAhead: 1, bookAheadDays: 60 };

  static SERVICES = [
    { id: "checkup", name: { en: "Check-up & consultation", ar: "كشف واستشارة" }, minutes: 30, price: 400, from: false,
      about: { en: "Full exam and a written treatment plan.", ar: "فحص شامل وخطة علاج مكتوبة." } },
    { id: "cleaning", name: { en: "Scaling & polishing", ar: "تنظيف الجير والتلميع" }, minutes: 60, price: 900, from: false,
      about: { en: "Removes tartar and stains; keeps gums healthy.", ar: "إزالة الجير والتصبغات للحفاظ على صحة اللثة." } },
    { id: "filling", name: { en: "Tooth-coloured filling", ar: "حشو تجميلي بلون السن" }, minutes: 60, price: 1200, from: true,
      about: { en: "Composite filling matched to your tooth colour.", ar: "حشو كمبوزيت مطابق للون السن." } },
    { id: "root_canal", name: { en: "Root canal treatment", ar: "علاج العصب" }, minutes: 90, price: 3500, from: true,
      about: { en: "One visit for most front teeth; molars may need two.", ar: "زيارة واحدة لمعظم الأسنان الأمامية، وقد تحتاج الضروس زيارتين." } },
    { id: "whitening", name: { en: "Whitening session", ar: "جلسة تبييض" }, minutes: 90, price: 4000, from: false,
      about: { en: "In-clinic whitening in one session.", ar: "تبييض داخل العيادة في جلسة واحدة." } },
    { id: "implant_consult", name: { en: "Implant consultation with X-ray", ar: "استشارة زراعة مع أشعة" }, minutes: 30, price: 600, from: false,
      about: { en: "Panoramic X-ray and an implant plan with a written quote.", ar: "أشعة بانوراما وخطة زراعة مع عرض سعر مكتوب." } },
  ];

  static POLICIES = {
    en: [
      "Open Saturday to Thursday, 12:00 noon to 8:00 pm. Closed on Fridays.",
      "Online appointment requests are for tomorrow up to 60 days ahead. For tooth pain today, call the clinic.",
      "A request is not a confirmed appointment: the clinic calls back the same day (or the next open day) to confirm.",
      "Prices marked \"from\" are starting prices; the dentist confirms the final price after the check-up.",
      "Payment at the clinic, cash or card. No insurance billing and no online payment.",
      "Please arrive 10 minutes early and bring any previous X-rays.",
      "To cancel or move an appointment, call at least 24 hours before.",
      "Children are seen from age 4, with a parent.",
    ],
    ar: [
      "مفتوحة من السبت إلى الخميس، من 12 ظهراً حتى 8 مساءً. مغلقة يوم الجمعة.",
      "طلبات المواعيد عبر الموقع من الغد وحتى 60 يوماً مقدماً. لألم الأسنان اليوم، اتصل بالعيادة.",
      "الطلب ليس موعداً مؤكداً: تتصل بك العيادة في نفس اليوم (أو يوم العمل التالي) للتأكيد.",
      "الأسعار المكتوب عليها \"يبدأ من\" أسعار مبدئية، ويؤكد الطبيب السعر النهائي بعد الكشف.",
      "الدفع في العيادة نقداً أو بالبطاقة. لا يوجد تعامل مع التأمين ولا دفع إلكتروني.",
      "يُرجى الحضور قبل الموعد بـ 10 دقائق وإحضار أي أشعة سابقة.",
      "لإلغاء الموعد أو تغييره، اتصل قبل الموعد بـ 24 ساعة على الأقل.",
      "نستقبل الأطفال من عمر 4 سنوات بصحبة أحد الوالدين.",
    ],
  };

  static CANNOT = {
    en: "This site cannot diagnose or give medical advice, take payment, bill insurance, confirm an appointment instantly, book same-day emergencies or write prescriptions.",
    ar: "لا يمكن لهذا الموقع التشخيص أو تقديم نصيحة طبية، أو استلام مدفوعات، أو التعامل مع التأمين، أو تأكيد الموعد فوراً، أو حجز حالات طارئة في نفس اليوم، أو كتابة وصفات طبية.",
  };

  static CONTACT = {
    address: { en: "3 Pearl Square, Wadi Al-Noor (a fictional town)", ar: "3 ميدان اللؤلؤة، وادي النور (مدينة خيالية)" },
    telephone: "+20 555 0102 (fictional)",
    email: "hello@lulu-dental.example",
    nearby: {
      en: "5 minutes' walk from Yasmina Garden Suites, which has apartments for patients from out of town.",
      ar: "5 دقائق سيراً من أجنحة حديقة ياسمينة، وبها شقق للمرضى القادمين من خارج المدينة.",
    },
  };

  static NEIGHBOURS = [
    { name: { en: "Yasmina Garden Suites", ar: "أجنحة حديقة ياسمينة" }, url: "__HOTEL_ORIGIN__/" },
    { name: { en: "Wadi Al-Noor Concierge", ar: "كونسيرج وادي النور" }, url: "__CONCIERGE_ORIGIN__/" },
  ];
}
