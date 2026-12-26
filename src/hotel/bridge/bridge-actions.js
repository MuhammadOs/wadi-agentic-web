// The actions this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, the bridge loads it in a hidden frame on this site's origin, which has
// no page. Only the names in the manifest's "actions.agentTools" reach a partner's agents.
import { Dates } from "../shared/dates.js";
import { money } from "../shared/money.js";
import { WriteWindow } from "../shared/write-window.js";
import { HotelStore } from "../js/hotel-store.js";

/**
 * Shares two reads with every agent site (they return only what the public page shows:
 * apartments, prices, rules and free dates), and one write, a booking request made in
 * this site's own window, with the Wadi Al-Noor Concierge only.
 */
class BridgeActions {
  /**
   * Every site on the web: these reads return only public facts.
   */
  static EVERY_SITE = ["*"];

  /**
   * The sites that may open the booking window: exact origins, never "*".
   * The build replaces the token with the concierge's origin.
   */
  static WRITE_CALLERS = ["__CONCIERGE_ORIGIN__"];

  /**
   * Register the shared reads and the shared write.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.infoAction());
    actions.register(BridgeActions.availabilityAction());
    actions.register(BridgeActions.bookingWindow().definition());
  }

  /**
   * The schema properties of a stay, as the page's own actions take them.
   *
   * :return: The properties.
   */
  static stayProperties() {
    return {
      unitId: { type: "string", enum: HotelStore.unitIds(), description: "Apartment id from website_get_hotel_info." },
      checkIn: { type: "string", format: "date", description: "Check-in date, YYYY-MM-DD. Work it out from today's date in website_get_hotel_info." },
      checkOut: { type: "string", format: "date", description: "Check-out date, YYYY-MM-DD (the morning the guests leave)." },
      guests: { type: "integer", minimum: 1, maximum: 12, description: "Number of guests, children included." },
    };
  }

  /**
   * The shared read of the hotel's public facts.
   *
   * :return: The action definition.
   */
  static infoAction() {
    return {
      name: "get_hotel_info",
      description: "Read the hotel's apartments (beds, size, guest limit, weeknight and weekend rates, amenities), stay rules, policies, what the site cannot do, contact, location and today's date. It does not show the visitor's own form or requests. Call it before answering about the hotel.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({ ...new HotelStore().facts(), siteLink: new URL("../", import.meta.url).href }),
    };
  }

  /**
   * The shared read of free apartments and prices.
   *
   * :return: The action definition.
   */
  static availabilityAction() {
    return {
      name: "check_availability",
      description: "Check which apartments are free for a stay and what each costs, with beds, guest limits, check-in and check-out times, payment and cancellation terms and the hotel's link: enough to answer in one call. Give unitId to check one apartment, or leave it out to check all. Changes nothing. Returns ok false with a reason when the dates or guests break a rule.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["checkIn", "checkOut", "guests"],
        properties: BridgeActions.stayProperties(),
      },
      execute: (args) => {
        const store = new HotelStore();
        const result = args.unitId ? store.quote(args) : store.search(args);
        return { ...result, siteLink: new URL("../", import.meta.url).href };
      },
    };
  }

  /**
   * The booking request made in this site's own window.
   *
   * :return: The write window.
   */
  static bookingWindow() {
    const store = new HotelStore();
    return new WriteWindow({
      name: "book_stay",
      description: "Only for an explicit request to book, never to check dates or prices. Send a booking request for one apartment, in one call, only once the visitor agrees. Call website_check_availability first and use its ids. A window opens on the hotel's site, where the visitor checks the stay and types their own name and phone, so never ask for them. It returns once the visitor has confirmed or cancelled there: the request code and the stay, or ok false with the reason. The request is not a confirmed booking until reception calls back.",
      callers: BridgeActions.WRITE_CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["unitId", "checkIn", "checkOut", "guests"],
        properties: BridgeActions.stayProperties(),
      },
      siteName: { en: "Yasmina Garden Suites", ar: "أجنحة حديقة ياسمينة" },
      title: { en: "Request your stay", ar: "اطلب إقامتك" },
      confirm: { en: "Send the booking request", ar: "أرسل طلب الحجز" },
      styles: [new URL("../shared/base.css", import.meta.url).href, new URL("../theme.css", import.meta.url).href],
      fields: [
        { name: "name", label: { en: "Guest's full name", ar: "اسم النزيل كاملاً" }, type: "text", autocomplete: "name", maxLength: 80 },
        { name: "phone", label: { en: "Phone, for reception's call-back", ar: "الهاتف لاتصال الاستقبال" }, type: "tel", autocomplete: "tel", maxLength: 24, dir: "ltr" },
        { name: "notes", label: { en: "Notes (optional)", ar: "ملاحظات (اختياري)" }, type: "text", autocomplete: "off", maxLength: 300, required: false },
      ],
      check: (args) => store.quote(args),
      summary: (args) => {
        const quote = store.quote(args);
        return [
          quote.unit,
          { en: `${quote.checkIn.en} → ${quote.checkOut.en} (${quote.nights} nights)`, ar: `${quote.checkIn.ar} ← ${quote.checkOut.ar} (${quote.nights} ليلة)` },
          { en: `${args.guests} guest(s)`, ar: `${args.guests} نزيل` },
          { en: `Total ${quote.total.en}, paid at reception on arrival`, ar: `الإجمالي ${money(quote.total.amount).ar} يُدفع في الاستقبال عند الوصول` },
          { en: "Reception calls you back within 3 hours to confirm. Free cancellation up to 48 hours before arrival.", ar: "يتصل بك الاستقبال خلال 3 ساعات للتأكيد. الإلغاء مجاني حتى 48 ساعة قبل الوصول." },
        ];
      },
      detailErrors: (args, details) => {
        const check = store.checkRequest({ ...args, ...details });
        if (check.ok) {
          return {};
        }
        const field = ["name", "phone", "notes"].includes(check.field) ? check.field : "request";
        return { [field]: { en: check.reason, ar: check.reasonAr } };
      },
      submit: (args, details) => store.submitRequest({ ...args, ...details }, "partner window"),
      result: (done) => ({
        ok: true,
        code: done.code,
        summary: `${done.unit.en}, ${done.checkIn.date} to ${done.checkOut.date}, ${done.guests} guest(s), ${done.total.en} paid on arrival.`,
        status: done.status,
        note: "Done. The visitor checked it and typed their details in the hotel's window.",
        today: Dates.today(),
      }),
    });
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
