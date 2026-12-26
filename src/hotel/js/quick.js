// Instant answers: rule-based replies from the hotel's own data, for visitors who have no
// AI key yet. No model, no network request: the same store the assistant's actions use.
import { Dates } from "../shared/dates.js";
import { bi, h, hasPage, notice, pair } from "../shared/ui.js";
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
    date.value = Dates.addDays(Dates.today(), 7);
    date.min = Dates.today();
    box.querySelector("#q-go").addEventListener("click", QuickAnswers.onFree);
  }

  /**
   * Answer one of the fixed questions.
   *
   * :param event: The click.
   */
  static onTopic(event) {
    const topic = event.currentTarget.dataset.q;
    for (const button of document.querySelectorAll("#quick [data-q]")) {
      button.setAttribute("aria-pressed", String(button === event.currentTarget));
    }
    const facts = App.page.store.facts();
    const answers = {
      prices: () => [
        bi("Nightly rates (Thursday and Friday nights cost more):", "أسعار الليلة (ليلتا الخميس والجمعة أغلى):", "p"),
        h("ul", {}, ...facts.units.map((unit) => h("li", {}, pair(unit.name), ": ",
          bi(`${unit.weeknightRate.en} · weekend ${unit.weekendRate.en} · up to ${unit.maxGuests} guests`,
            `${unit.weeknightRate.ar} · نهاية الأسبوع ${unit.weekendRate.ar} · حتى ${unit.maxGuests} نزلاء`)))),
      ],
      policies: () => [h("ul", {}, ...facts.policies.en.map((line, index) => h("li", {}, bi(line, facts.policies.ar[index]))))],
      contact: () => [
        h("p", {}, pair(facts.contact.address)),
        h("p", {}, h("span", { attrs: { dir: "ltr" } }, facts.contact.telephone), " · ", h("span", { attrs: { dir: "ltr" } }, facts.contact.email)),
        h("p", {}, pair(facts.contact.reception)),
        h("p", {}, pair(facts.contact.nearby)),
      ],
      assistant: () => [
        bi("With your own AI key, the assistant can:", "باستخدام مفتاح الذكاء الاصطناعي الخاص بك، يستطيع المساعد:", "p"),
        h("ul", {},
          h("li", {}, bi("answer in English or Arabic from this page's data", "الرد بالعربية أو الإنجليزية من بيانات هذه الصفحة")),
          h("li", {}, bi("check free apartments and prices for your dates", "التحقق من الشقق المتاحة والأسعار لتواريخك")),
          h("li", {}, bi("fill in the booking form for you", "تعبئة نموذج الحجز نيابةً عنك")),
          h("li", {}, bi("send a booking request after you confirm it", "إرسال طلب حجز بعد تأكيدك")),
          h("li", {}, bi("be called by other agent sites, such as the Wadi Al-Noor Concierge", "أن تستدعيه مواقع وكلاء أخرى مثل كونسيرج وادي النور"))),
      ],
    };
    QuickAnswers.answer.replaceChildren(...answers[topic]());
  }

  /**
   * Answer "what is free?" for the chosen date, nights and guests.
   */
  static onFree() {
    const checkIn = document.querySelector("#q-date").value;
    const nights = Number.parseInt(document.querySelector("#q-nights").value, 10);
    const guests = Number.parseInt(document.querySelector("#q-guests").value, 10);
    const found = App.page.store.search({ checkIn: checkIn, checkOut: Dates.isDate(checkIn) ? Dates.addDays(checkIn, nights) : "", guests: guests });
    if (!found.ok) {
      QuickAnswers.answer.replaceChildren(notice("bad", bi(found.reason, found.reasonAr)));
      return;
    }
    const free = found.results.filter((result) => result.available);
    QuickAnswers.answer.replaceChildren(
      bi(`${found.checkIn.en} → ${found.checkOut.en}, ${guests} guest(s):`, `${found.checkIn.ar} ← ${found.checkOut.ar}، ${guests} نزيل:`, "p"),
      free.length
        ? h("ul", {}, ...free.map((result) => h("li", {}, pair(result.unit), " — ", bi(result.total.en, result.total.ar))))
        : bi("Nothing is free for these dates. Try other dates.", "لا توجد وحدات متاحة في هذه التواريخ. جرّب تواريخ أخرى.", "p"),
    );
  }
}

if (hasPage()) {
  QuickAnswers.start();
}
