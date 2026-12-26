// Mounts the assistant in the clinic page. Loaded with <script type="module" src="site.js">.
import { AssistantMount } from "./shared/assistant-mount.js";
import { App } from "./js/page.js";

AssistantMount.GREETING = {
  en: "Hello! I'm the Lulu Dental Clinic assistant. I can tell you about our services, prices and hours, find an open appointment time, fill in the appointment form, and send an appointment request once you confirm it. I can't give medical advice.",
  ar: "أهلاً! أنا مساعد عيادة لؤلؤة لطب الأسنان. أستطيع إخبارك بخدماتنا وأسعارنا ومواعيد العمل، والبحث عن موعد متاح، وتعبئة نموذج الموعد، وإرسال طلب الموعد بعد تأكيدك. لا أقدّم نصائح طبية.",
};

AssistantMount.DIALOGS = {
  request_appointment: {
    en: {
      title: "Send this appointment request?",
      sentence: "We will send this request to the clinic. It is not a confirmed appointment until the clinic calls you back.",
      confirm: "Send the request",
      decline: "Don't send",
    },
    ar: {
      title: "هل نرسل طلب الموعد هذا؟",
      sentence: "سنرسل هذا الطلب إلى العيادة. لا يُعتبر موعداً مؤكداً حتى تتصل بك العيادة.",
      confirm: "أرسل الطلب",
      decline: "لا ترسل",
    },
  },
};

/**
 * The appointment request's details, from the page's own read-only check.
 *
 * :param action: The action name.
 * :param args: The arguments.
 * :param lang: "en" or "ar".
 * :return: Details by label, or {refusal}.
 */
AssistantMount.reviewDetails = (action, args, lang) => {
  if (action !== "request_appointment") {
    return {};
  }
  const check = App.page.checkAppointmentRequest(args);
  if (!check.ok) {
    return { refusal: check.reason };
  }
  if (lang === "ar") {
    return {
      "الخدمة": check.service.ar,
      "التاريخ": check.date.ar,
      "الوقت": `${check.time} (${check.minutes} دقيقة)`,
      "السعر": check.price.ar,
      "الاسم": check.name,
      "الهاتف": `\u2066${check.phone}\u2069`,
      "ملاحظات": check.notes || "—",
    };
  }
  return {
    "Service": check.service.en,
    "Date": check.date.en,
    "Time": `${check.time} (${check.minutes} min)`,
    "Price": check.price.en,
    "Name": check.name,
    "Phone": check.phone,
    "Notes": check.notes || "—",
  };
};

if (typeof window !== "undefined") {
  await AssistantMount.start(new URL("./", import.meta.url).href);
}

export { AssistantMount };
