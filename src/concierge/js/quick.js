// Instant answers for the concierge: rule-based help for visitors who have no AI key yet.
// No model is used. Only the "look up" button contacts the partner sites, when pressed.
import { Dates } from "../shared/dates.js";
import { bi, h, hasPage, notice, pair } from "../shared/ui.js";
import { ConciergeData } from "./concierge-data.js";
import { App } from "./page.js";

/**
 * The "Instant answers" box beside the chat.
 */
export class QuickAnswers {
  /**
   * Wire the buttons in #quick.
   */
  static start() {
    const box = document.querySelector("#quick");
    QuickAnswers.answer = box.querySelector(".qanswer");
    for (const button of box.querySelectorAll("[data-q]")) {
      button.addEventListener("click", QuickAnswers.onTopic);
    }
    const date = box.querySelector("#q-date");
    date.value = Dates.addDays(Dates.today(), 14);
    date.min = Dates.addDays(Dates.today(), 1);
    box.querySelector("#q-go").addEventListener("click", QuickAnswers.onDraft);
  }

  /**
   * Answer one of the fixed questions.
   *
   * :param event: The click.
   */
  static onTopic(event) {
    for (const button of document.querySelectorAll("#quick [data-q]")) {
      button.setAttribute("aria-pressed", String(button === event.currentTarget));
    }
    const answers = {
      partners: () => [h("ul", {}, ...ConciergeData.PARTNERS.map((partner) => h("li", {},
        h("a", { href: partner.link }, pair(partner.name)), " — ", pair(partner.offers))))],
      how: () => [h("ol", {},
        h("li", {}, bi("You ask the concierge in English or Arabic.", "تسأل الكونسيرج بالعربية أو الإنجليزية.")),
        h("li", {}, bi("Before it contacts a partner site, a card shows the site and the request. Nothing is sent until you allow it.", "قبل التواصل مع أي موقع شريك، تظهر بطاقة توضح الموقع والطلب. لا يُرسل شيء حتى توافق.")),
        h("li", {}, bi("Your browser loads the partner's published agent network and runs it here, on your own AI key. The partner never sees your key or this chat.", "يحمّل متصفحك شبكة وكلاء الموقع الشريك المنشورة ويشغّلها هنا بمفتاحك. لا يرى الشريك مفتاحك ولا هذه المحادثة.")),
        h("li", {}, bi("Live facts (free dates, open times) come from the partner's own code, in a hidden frame on its site.", "الحقائق الحية (التواريخ والأوقات المتاحة) تأتي من كود الشريك نفسه داخل إطار مخفي على موقعه.")),
        h("li", {}, bi("To book, the partner opens its own window, where you confirm and type your details.", "للحجز، يفتح الشريك نافذته الخاصة حيث تؤكد وتكتب بياناتك.")))],
      examples: () => [h("ul", {},
        h("li", { attrs: { dir: "auto" } }, "I need an implant consultation and two nights nearby for 2 people, starting two weeks from today. Plan it."),
        h("li", { attrs: { dir: "auto" } }, "What does a whitening session cost, and which apartment is cheapest for one person?"),
        h("li", { attrs: { dir: "auto" } }, "جاي وادي النور أعمل تنظيف أسنان، محتاج شقة لشخصين ليلتين الأسبوع الجاي. رتّبلي الزيارة."))],
    };
    QuickAnswers.answer.replaceChildren(...answers[event.currentTarget.dataset.q]());
  }

  /**
   * Draft a plan template from the arrival date and nights, with no AI and no partner
   * contact. Times come from nothing but the template, so it says what to confirm.
   */
  static onDraft() {
    const arrival = document.querySelector("#q-date").value;
    const nights = Number.parseInt(document.querySelector("#q-nights").value, 10);
    if (!Dates.isDate(arrival)) {
      QuickAnswers.answer.replaceChildren(notice("bad", bi("Pick an arrival date.", "اختر تاريخ الوصول.")));
      return;
    }
    const result = App.page.setPlan([
      { date: arrival, title: "Arrive in Wadi Al-Noor · الوصول إلى وادي النور", source: "visitor" },
      { date: arrival, title: "Check in at Yasmina Garden Suites · تسجيل الدخول", place: "Yasmina Garden Suites", source: "yasmina_suites", note: "To confirm: ask the concierge for free apartments and prices." },
      { date: Dates.addDays(arrival, 1), title: "Dental appointment · موعد الأسنان", place: "Lulu Dental Clinic", source: "lulu_dental", note: "To confirm: ask the concierge for an open time." },
      { date: Dates.addDays(arrival, nights), title: "Check out · تسجيل المغادرة", place: "Yasmina Garden Suites", source: "yasmina_suites" },
    ]);
    QuickAnswers.answer.replaceChildren(result.ok
      ? notice("info", bi("A plan template is on the page. With an AI key, ask the concierge to fill in real prices and open times from the partner sites.", "تمت إضافة قالب خطة إلى الصفحة. باستخدام مفتاح ذكاء اصطناعي، اطلب من الكونسيرج إضافة الأسعار والأوقات الحقيقية من المواقع الشريكة."))
      : notice("bad", bi(result.reason, result.reasonAr)));
  }
}

if (hasPage()) {
  QuickAnswers.start();
}
