// The concierge page: draws the partner directory and the visitor's trip plan, and offers
// the operations the page's buttons and the assistant's actions share. App.page is the
// one page object.
import { Dates } from "../shared/dates.js";
import { Lang } from "../shared/lang.js";
import { bi, h, hasPage, notice, pair } from "../shared/ui.js";
import { ConciergeData } from "./concierge-data.js";
import { PlanStore } from "./plan-store.js";

/**
 * The trip-planning page of the Wadi Al-Noor Concierge.
 */
export class ConciergePage {
  /**
   * :param store: The trip plan.
   */
  constructor(store) {
    this.store = store;
  }

  /**
   * Draw the page and wire its controls. Does nothing outside a browser.
   */
  start() {
    if (!hasPage()) {
      return;
    }
    Lang.init();
    this.drawPartners();
    this.drawPlan();
    document.querySelector("#plan-clear").addEventListener("click", this.onClear.bind(this));
    document.querySelector("#explore").addEventListener("click", this.explore.bind(this));
  }

  // ---------- Operations shared by the page and the assistant ----------

  /**
   * Read today's date, the plan, the partner sites and the page's language.
   *
   * :return: Plain JSON data.
   */
  getState() {
    const today = Dates.today();
    return {
      concierge: ConciergeData.NAME,
      today: Dates.describe(today),
      tomorrow: Dates.describe(Dates.addDays(today, 1)),
      pageLanguage: Lang.current(),
      partners: ConciergeData.PARTNERS.map((partner) => ({
        tool: partner.tool,
        name: partner.name,
        kind: partner.kind,
        offers: partner.offers,
        link: partner.link,
        networkUrl: partner.network,
      })),
      cannotDo: ConciergeData.CANNOT,
      plan: this.store.items(),
      demoNote: "Fictional demo. The plan is saved only in this browser.",
    };
  }

  /**
   * Replace the trip plan and show it on the page.
   *
   * :param items: The plan items.
   * :return: The saved plan, or a refusal that changes nothing.
   */
  setPlan(items) {
    const result = this.store.setPlan(items);
    if (hasPage() && result.ok) {
      this.drawPlan(true);
    }
    return result;
  }

  // ---------- Page drawing ----------

  /**
   * Draw the partner cards.
   */
  drawPartners() {
    document.querySelector("#partners").replaceChildren(...ConciergeData.PARTNERS.map((partner) => h("article", { className: "card", id: `partner-${partner.id}` },
      h("span", { className: "kicker" }, pair(partner.kind)),
      h("h3", {}, h("a", { href: partner.link }, pair(partner.name))),
      pair(partner.offers, "p"),
      h("p", { className: "meta" }, bi("Network URL: ", "رابط الشبكة: "), h("code", { attrs: { dir: "ltr" } }, partner.network)),
      h("div", { className: "explored" }))));
  }

  /**
   * Draw the plan as a day-by-day timeline.
   *
   * :param flash: True to highlight it, after the assistant changed it.
   */
  drawPlan(flash = false) {
    const box = document.querySelector("#plan");
    const items = this.store.items();
    if (!items.length) {
      box.replaceChildren(h("p", { className: "empty" }, bi("No plan yet. Ask the concierge, or draft one with the instant answers.", "لا توجد خطة بعد. اسأل الكونسيرج، أو أنشئ مسودة من الإجابات الفورية.")));
      return;
    }
    const days = new Map();
    for (const item of items) {
      if (!days.has(item.date)) {
        days.set(item.date, []);
      }
      days.get(item.date).push(item);
    }
    box.replaceChildren(...[...days.entries()].map(([date, dayItems]) => {
      const label = Dates.describe(date);
      return h("section", { className: "plan-day" },
        h("h3", {}, bi(label.en, label.ar)),
        h("ol", { className: "plan-items" }, ...dayItems.map((item) => h("li", { className: `src-${item.source}` },
          h("span", { className: "plan-time", attrs: { dir: "ltr" } }, item.time || "—"),
          h("span", { className: "plan-body" },
            h("b", { attrs: { dir: "auto" } }, item.title),
            item.place ? h("span", { className: "meta", attrs: { dir: "auto" } }, item.place) : null,
            item.note ? h("span", { className: "meta", attrs: { dir: "auto" } }, item.note) : null),
          h("span", { className: "plan-src" }, ConciergePage.sourceLabel(item.source))))));
    }));
    if (flash) {
      box.classList.remove("filled-by-agent");
      void box.offsetWidth;
      box.classList.add("filled-by-agent");
    }
  }

  /**
   * A label for where a plan item came from.
   *
   * :param source: The source id.
   * :return: The label element.
   */
  static sourceLabel(source) {
    const partner = ConciergeData.PARTNERS.find((entry) => entry.tool === source);
    if (partner) {
      return pair(partner.name);
    }
    return source === "visitor" ? bi("you", "أنت") : bi("concierge", "الكونسيرج");
  }

  /**
   * "Clear the plan".
   */
  onClear() {
    this.setPlan([]);
    this.drawPlan();
  }

  /**
   * Read each partner's published manifest and network file and show its agents. This
   * contacts the partner sites, so it runs only when the visitor presses the button,
   * which names them. It sends no key, cookie or personal data: plain public GETs.
   */
  async explore() {
    const button = document.querySelector("#explore");
    button.disabled = true;
    for (const partner of ConciergeData.PARTNERS) {
      const box = document.querySelector(`#partner-${partner.id} .explored`);
      box.replaceChildren(bi("Reading its published files…", "جارٍ قراءة ملفاته المنشورة…", "p"));
      try {
        const manifestUrl = new URL("agent-manifest.json", `${partner.origin}/`).href;
        const manifest = await ConciergePage.getJson(manifestUrl);
        const entry = manifest.networks.find((network) => network.name === partner.tool);
        if (!entry) {
          throw new Error(`no network named ${partner.tool}`);
        }
        const network = await ConciergePage.getJson(new URL(entry.hocon, manifestUrl).href);
        const agents = network.tools.filter((tool) => tool.instructions);
        box.replaceChildren(
          h("p", {}, h("b", {}, bi("Agents: ", "الوكلاء: ")), h("span", { attrs: { dir: "ltr" } }, agents.map((agent) => agent.name).join(" → "))),
          h("p", {}, h("b", {}, bi("Front agent: ", "الوكيل الرئيسي: ")), entry.front_man),
          h("p", {}, h("b", {}, bi("Site actions: ", "إجراءات الموقع: ")), (manifest.actions?.agentTools || []).join(", ")),
          h("details", {}, h("summary", {}, bi("Sample questions it publishes", "أسئلة نموذجية ينشرها")),
            h("ul", {}, ...(entry.sample_queries || []).map((query) => h("li", { attrs: { dir: "auto" } }, query)))),
        );
      } catch (error) {
        box.replaceChildren(notice("bad", bi(`Could not read its files (${error.message}).`, `تعذّرت قراءة ملفاته (${error.message}).`)));
      }
    }
    button.disabled = false;
  }

  /**
   * Fetch a public JSON file from another site, without cookies.
   *
   * :param url: The file's address.
   * :return: The parsed JSON.
   */
  static async getJson(url) {
    const response = await fetch(url, { credentials: "omit", cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return response.json();
  }
}

/**
 * Holds the one page object.
 */
export class App {
  static page = new ConciergePage(new PlanStore());
}

if (hasPage()) {
  App.page.start();
}
