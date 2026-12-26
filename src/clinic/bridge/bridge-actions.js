// The actions this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, the bridge loads it in a hidden frame on this site's origin, which has
// no page. Only the names in the manifest's "actions.agentTools" reach a partner's agents.
import { WriteWindow } from "../shared/write-window.js";
import { ClinicStore } from "../js/clinic-store.js";

/**
 * Shares two reads with every agent site (services, prices, hours and open times, all
 * shown on the public page), and one write, an appointment request made in this site's
 * own window, with the Wadi Al-Noor Concierge only.
 */
class BridgeActions {
  static EVERY_SITE = ["*"];

  /**
   * The sites that may open the appointment window: exact origins, never "*".
   */
  static WRITE_CALLERS = ["__CONCIERGE_ORIGIN__"];

  /**
   * Register the shared reads and the shared write.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.infoAction());
    actions.register(BridgeActions.slotsAction());
    actions.register(BridgeActions.appointmentWindow().definition());
  }

  /**
   * The shared read of the clinic's public facts.
   *
   * :return: The action definition.
   */
  static infoAction() {
    return {
      name: "get_clinic_info",
      description: "Read the clinic's services (length, price, what each is), opening hours, rules, policies, what the site cannot do, contact, location, today's date and the first and last dates for requests. It does not show the visitor's own form or requests. Call it before answering about the clinic.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({ ...new ClinicStore().facts(), siteLink: new URL("../", import.meta.url).href }),
    };
  }

  /**
   * The shared read of open appointment times.
   *
   * :return: The action definition.
   */
  static slotsAction() {
    return {
      name: "find_open_slots",
      description: "Find the open start times for one service on a date, or on up to 7 days from that date, with its price and length, the clinic's hours, payment and arrival terms and its link: enough to answer in one call. Changes nothing. Closed days and dates outside the request window come back with the reason.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "date"],
        properties: {
          serviceId: { type: "string", enum: ClinicStore.serviceIds(), description: "Service id from website_get_clinic_info." },
          date: { type: "string", format: "date", description: "Appointment date, YYYY-MM-DD." },
          days: { type: "integer", minimum: 1, maximum: 7, description: "How many days to look at from date. Leave out for one day." },
        },
      },
      execute: (args) => ({ ...new ClinicStore().findSlots(args), siteLink: new URL("../", import.meta.url).href }),
    };
  }

  /**
   * The appointment request made in this site's own window.
   *
   * :return: The write window.
   */
  static appointmentWindow() {
    const store = new ClinicStore();
    return new WriteWindow({
      name: "book_appointment",
      description: "Only for an explicit request to book, never to check open times or prices. Send an appointment request for one service at one open time, in one call, only once the visitor agrees. Call website_find_open_slots first and use its ids and times. A window opens on the clinic's site, where the visitor checks it and types the patient's own name and phone, so never ask for them. It returns once the visitor has confirmed or cancelled there: the request code and the appointment, or ok false with the reason. It is not a confirmed appointment until the clinic calls back.",
      callers: BridgeActions.WRITE_CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "date", "time"],
        properties: {
          serviceId: { type: "string", enum: ClinicStore.serviceIds(), description: "Service id from website_get_clinic_info." },
          date: { type: "string", format: "date", description: "Appointment date, YYYY-MM-DD." },
          time: { type: "string", maxLength: 5, description: "Open start time as HH:MM, from website_find_open_slots." },
        },
      },
      siteName: { en: "Lulu Dental Clinic", ar: "عيادة لؤلؤة لطب الأسنان" },
      title: { en: "Request your appointment", ar: "اطلب موعدك" },
      confirm: { en: "Send the appointment request", ar: "أرسل طلب الموعد" },
      styles: [new URL("../shared/base.css", import.meta.url).href, new URL("../theme.css", import.meta.url).href],
      fields: [
        { name: "name", label: { en: "Patient's full name", ar: "اسم المريض كاملاً" }, type: "text", autocomplete: "name", maxLength: 80 },
        { name: "phone", label: { en: "Phone, for the clinic's call-back", ar: "الهاتف لاتصال العيادة" }, type: "tel", autocomplete: "tel", maxLength: 24, dir: "ltr" },
        { name: "notes", label: { en: "Notes (optional)", ar: "ملاحظات (اختياري)" }, type: "text", autocomplete: "off", maxLength: 300, required: false },
      ],
      check: (args) => store.checkSlot(args),
      summary: (args) => {
        const slot = store.checkSlot(args);
        return [
          slot.service,
          { en: `${slot.date.en} at ${slot.time} (${slot.minutes} min)`, ar: `${slot.date.ar} الساعة ${slot.time} (${slot.minutes} دقيقة)` },
          slot.price,
          { en: "The clinic calls you back to confirm. Payment at the clinic. Please arrive 10 minutes early.", ar: "تتصل بك العيادة للتأكيد. الدفع في العيادة. يُرجى الحضور قبل الموعد بـ 10 دقائق." },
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
        summary: `${done.service.en}, ${done.date.date} at ${done.time} (${done.minutes} min), ${done.price.en}.`,
        status: done.status,
        note: "Done. The visitor checked it and typed the patient's details in the clinic's window.",
      }),
    });
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
