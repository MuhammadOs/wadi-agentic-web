// Instant answers: rule-based replies from the clinic's own data, for visitors who have no
// AI key yet. No model, no network request.
import { Dates } from "../shared/dates.js";
import { bi, h, hasPage, notice, pair } from "../shared/ui.js";
import { ClinicData } from "./clinic-data.js";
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
    const select = box.querySelector("#q-service");
    for (const service of ClinicData.SERVICES) {
      select.append(h("option", { value: service.id, dataset: { en: service.name.en, ar: service.name.ar } }));
    }
    QuickAnswers.label();
    document.addEventListener("langchange", QuickAnswers.label);
    const date = box.querySelector("#q-date");
    date.value = Dates.addDays(Dates.today(), 1);
    date.min = Dates.addDays(Dates.today(), 1);
    box.querySelector("#q-go").addEventListener("click", QuickAnswers.onSlots);
  }

  /**
   * Label the service options in the page's language.
   */
  static label() {
    const lang = document.documentElement.lang === "ar" ? "ar" : "en";
    for (const option of document.querySelectorAll("#q-service option")) {
      option.textContent = option.dataset[lang];
    }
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
    const facts = App.page.store.facts();
    const answers = {
      prices: () => [h("ul", {}, ...facts.services.map((service) => h("li", {}, pair(service.name), ": ",
        bi(`${service.price.en} · ${service.minutes} min`, `${service.price.ar} · ${service.minutes} دقيقة`))))],
      hours: () => [
        h("p", {}, bi(`${facts.hours.days.en}, ${facts.hours.open}–${facts.hours.close}. Closed on ${facts.hours.closed.en}.`,
          `${facts.hours.days.ar}، من ${facts.hours.open} إلى ${facts.hours.close}. مغلقة يوم ${facts.hours.closed.ar}.`)),
        h("ul", {}, ...facts.policies.en.slice(1, 4).map((line, index) => h("li", {}, bi(line, facts.policies.ar[index + 1])))),
      ],
      contact: () => [
        h("p", {}, pair(facts.contact.address)),
        h("p", {}, h("span", { attrs: { dir: "ltr" } }, facts.contact.telephone), " · ", h("span", { attrs: { dir: "ltr" } }, facts.contact.email)),
        h("p", {}, pair(facts.contact.nearby)),
      ],
      assistant: () => [
        bi("With your own AI key, the assistant can:", "باستخدام مفتاح الذكاء الاصطناعي الخاص بك، يستطيع المساعد:", "p"),
        h("ul", {},
          h("li", {}, bi("answer in English or Arabic about services, prices and hours", "الرد بالعربية أو الإنجليزية عن الخدمات والأسعار والمواعيد")),
          h("li", {}, bi("find open appointment times", "البحث عن أوقات المواعيد المتاحة")),
          h("li", {}, bi("fill in the appointment form", "تعبئة نموذج الموعد")),
          h("li", {}, bi("send an appointment request after you confirm it", "إرسال طلب الموعد بعد تأكيدك")),
          h("li", {}, bi("never diagnose: it points you to the dentist", "لا يقوم بالتشخيص أبداً: يوجّهك إلى الطبيب"))),
      ],
    };
    QuickAnswers.answer.replaceChildren(...answers[event.currentTarget.dataset.q]());
  }

  /**
   * Answer "when is it open?" for a service and a date, over three days.
   */
  static onSlots() {
    const found = App.page.store.findSlots({
      serviceId: document.querySelector("#q-service").value,
      date: document.querySelector("#q-date").value,
      days: 3,
    });
    if (!found.ok) {
      QuickAnswers.answer.replaceChildren(notice("bad", bi(found.reason, found.reasonAr)));
      return;
    }
    QuickAnswers.answer.replaceChildren(
      h("p", {}, pair(found.service), " — ", bi(found.price.en, found.price.ar)),
      h("ul", {}, ...found.days.map((day) => h("li", {},
        bi(day.date.en, day.date.ar), ": ",
        day.times.length ? h("span", { attrs: { dir: "ltr" } }, day.times.slice(0, 6).join(", ") + (day.times.length > 6 ? " …" : ""))
          : bi(day.why || "no open times", day.whyAr || "لا توجد أوقات متاحة")))),
    );
  }
}

if (hasPage()) {
  QuickAnswers.start();
}
