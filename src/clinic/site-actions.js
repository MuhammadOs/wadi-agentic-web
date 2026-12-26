// Registers the clinic page's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// Each action wraps a method of App.page, the same method the page's own form calls.
import { App } from "./js/page.js";
import { ClinicStore } from "./js/clinic-store.js";

/**
 * The clinic's actions: two reads, one write that fills the page's form, and the
 * appointment request, which the visitor confirms in a dialog first.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.infoAction());
    actions.register(SiteActions.slotsAction());
    actions.register(SiteActions.fillFormAction());
    actions.register(SiteActions.requestAction());
  }

  /**
   * The service id field.
   *
   * :return: The schema.
   */
  static serviceField() {
    return { type: "string", enum: ClinicStore.serviceIds(), description: "Service id from website_get_clinic_info." };
  }

  /**
   * The date field.
   *
   * :return: The schema.
   */
  static dateField() {
    return { type: "string", format: "date", description: "Appointment date, YYYY-MM-DD. Work it out from today's date in website_get_clinic_info." };
  }

  /**
   * The time field.
   *
   * :return: The schema.
   */
  static timeField() {
    return { type: "string", maxLength: 5, description: "Start time as HH:MM on the half hour, from website_find_open_slots." };
  }

  /**
   * The read of the clinic's facts and the page's state.
   *
   * :return: The action definition.
   */
  static infoAction() {
    return {
      name: "get_clinic_info",
      description: "Read the clinic's services (length, price, what each is), opening hours, rules, policies, what the site cannot do, contact and location, nearby partner sites with links, today's date, the first and last dates for requests, the page's language, the appointment form's values and the requests made in this browser. Call it before answering about the clinic, and again in each turn that needs today's date or the form.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /**
   * The read that finds open appointment times.
   *
   * :return: The action definition.
   */
  static slotsAction() {
    return {
      name: "find_open_slots",
      description: "Find the open start times for one service on a date, or on up to 7 days from that date, with its price and length and the clinic's hours, payment and arrival terms: enough to answer in one call. Changes nothing on the page. Closed days and dates outside the request window come back with the reason.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "date"],
        properties: {
          serviceId: SiteActions.serviceField(),
          date: SiteActions.dateField(),
          days: { type: "integer", minimum: 1, maximum: 7, description: "How many days to look at from date. Leave out for one day." },
        },
      },
      execute: (args) => App.page.findSlots(args),
    };
  }

  /**
   * The write that puts an appointment into the page's form.
   *
   * :return: The action definition.
   */
  static fillFormAction() {
    return {
      name: "fill_appointment_form",
      description: "Call it only when the visitor asks to put an appointment in the form. Fills the page's appointment form with a service, date and time, so the visitor can check it and send it themselves. Sends nothing. Returns the form's values and whether that time is open, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          serviceId: SiteActions.serviceField(),
          date: SiteActions.dateField(),
          time: SiteActions.timeField(),
        },
      },
      execute: (args) => App.page.fillAppointmentForm(args),
    };
  }

  /**
   * The appointment request, which the visitor confirms first.
   *
   * :return: The action definition.
   */
  static requestAction() {
    return {
      name: "request_appointment",
      description: "Send an appointment request. First ask the visitor for the service, date and an open time from website_find_open_slots, the patient's full name and a phone number for the clinic's call-back. The browser asks the visitor to confirm. Returns the request code: it is not yet a confirmed appointment, the clinic calls back to confirm. Returns ok false with the site's reason when it refuses.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "date", "time", "name", "phone"],
        properties: {
          serviceId: SiteActions.serviceField(),
          date: SiteActions.dateField(),
          time: SiteActions.timeField(),
          name: { type: "string", maxLength: 80, description: "The patient's full name, as the visitor gave it." },
          phone: { type: "string", maxLength: 24, description: "Phone number the visitor gave, for the clinic's call-back." },
          notes: { type: "string", maxLength: 300, description: "Optional notes the visitor gave, such as which tooth hurts. Never add your own medical advice." },
        },
      },
      execute: (args) => App.page.requestAppointment(args, "assistant"),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
