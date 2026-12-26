// The visitor's trip plan, kept in this browser's localStorage. No page code here, so Node
// tests can run the rules.
import { Dates } from "../shared/dates.js";
import { refuse } from "../shared/money.js";
import { JsonStore } from "../shared/store.js";

/**
 * A day-by-day plan of up to 12 items.
 */
export class PlanStore {
  static MAX_ITEMS = 12;

  static SOURCES = ["yasmina_suites", "lulu_dental", "visitor", "concierge"];

  /**
   * :param storage: Where the plan is kept; localStorage by default.
   */
  constructor(storage = new JsonStore("wadi.plan")) {
    this.storage = storage;
  }

  /**
   * The plan, sorted by date and time.
   *
   * :return: The items.
   */
  items() {
    return this.storage.read();
  }

  /**
   * Check and save a whole new plan, replacing the old one.
   *
   * :param items: Each with date, title and optional time, place, source and note.
   * :return: {ok: true, items} or a refusal that changes nothing.
   */
  setPlan(items) {
    if (!Array.isArray(items) || items.length > PlanStore.MAX_ITEMS) {
      return refuse("items", `Give a list of up to ${PlanStore.MAX_ITEMS} plan items.`, `اكتب قائمة من ${PlanStore.MAX_ITEMS} عناصر كحد أقصى.`);
    }
    const today = Dates.today();
    const clean = [];
    for (const [index, item] of items.entries()) {
      const where = `Item ${index + 1}`;
      if (!Dates.isDate(item.date)) {
        return refuse("items", `${where}: give the date as YYYY-MM-DD.`, `العنصر ${index + 1}: اكتب التاريخ بالشكل YYYY-MM-DD.`);
      }
      if (item.date < today) {
        return refuse("items", `${where}: ${item.date} is in the past. Today is ${today}.`, `العنصر ${index + 1}: ${item.date} في الماضي. اليوم هو ${today}.`);
      }
      if (item.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)) {
        return refuse("items", `${where}: give the time as HH:MM (24-hour), or leave it out.`, `العنصر ${index + 1}: اكتب الوقت بالشكل HH:MM أو اتركه فارغاً.`);
      }
      const title = String(item.title || "").trim();
      if (!title) {
        return refuse("items", `${where}: give a short title.`, `العنصر ${index + 1}: اكتب عنواناً قصيراً.`);
      }
      clean.push({
        date: item.date,
        time: item.time || "",
        title: title.slice(0, 120),
        place: String(item.place || "").trim().slice(0, 120),
        source: PlanStore.SOURCES.includes(item.source) ? item.source : "concierge",
        note: String(item.note || "").trim().slice(0, 200),
      });
    }
    clean.sort((a, b) => `${a.date} ${a.time || "99:99"}`.localeCompare(`${b.date} ${b.time || "99:99"}`));
    this.storage.write(clean);
    return { ok: true, items: clean, note: "The plan on the page now shows these items. Nothing was booked." };
  }
}
