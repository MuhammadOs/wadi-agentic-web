// Mounts the assistant in the hotel page. Loaded with <script type="module" src="site.js">.
import { AssistantMount } from "./shared/assistant-mount.js";
import { money } from "./shared/money.js";
import { App } from "./js/page.js";

AssistantMount.GREETING = {
  en: "Hello! I'm the Yasmina Garden Suites assistant. I can check free apartments and prices for your dates, answer questions about the apartments and house rules, fill in the booking form, and send a booking request once you confirm it.",
  ar: "أهلاً! أنا مساعد أجنحة حديقة ياسمينة. أستطيع التحقق من الشقق المتاحة والأسعار لتواريخك، والإجابة عن أسئلتك حول الشقق وقواعد الإقامة، وتعبئة نموذج الحجز، وإرسال طلب الحجز بعد تأكيدك.",
};

AssistantMount.DIALOGS = {
  request_booking: {
    en: {
      title: "Send this booking request?",
      sentence: "We will send this request to reception. It is not a confirmed booking until reception calls you back.",
      confirm: "Send the request",
      decline: "Don't send",
    },
    ar: {
      title: "هل نرسل طلب الحجز هذا؟",
      sentence: "سنرسل هذا الطلب إلى الاستقبال. لا يُعتبر حجزاً مؤكداً حتى يتصل بك الاستقبال.",
      confirm: "أرسل الطلب",
      decline: "لا ترسل",
    },
  },
};

/**
 * The booking request's details, from the page's own read-only check.
 *
 * :param action: The action name.
 * :param args: The arguments.
 * :param lang: "en" or "ar".
 * :return: Details by label, or {refusal}.
 */
AssistantMount.reviewDetails = (action, args, lang) => {
  if (action !== "request_booking") {
    return {};
  }
  const check = App.page.checkBookingRequest(args);
  if (!check.ok) {
    return { refusal: check.reason };
  }
  const quote = check.quote;
  if (lang === "ar") {
    return {
      "الشقة": quote.unit.ar,
      "الوصول": quote.checkIn.ar,
      "المغادرة": quote.checkOut.ar,
      "عدد الليالي": quote.nights,
      "النزلاء": args.guests,
      "الإجمالي (يُدفع عند الوصول)": money(quote.total.amount).ar,
      "الاسم": check.name,
      "الهاتف": `\u2066${check.phone}\u2069`,
      "ملاحظات": check.notes || "—",
    };
  }
  return {
    "Apartment": quote.unit.en,
    "Check-in": quote.checkIn.en,
    "Check-out": quote.checkOut.en,
    "Nights": quote.nights,
    "Guests": args.guests,
    "Total (paid on arrival)": quote.total.en,
    "Name": check.name,
    "Phone": check.phone,
    "Notes": check.notes || "—",
  };
};

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  await AssistantMount.start(new URL("./", import.meta.url).href);
}

export { AssistantMount };
