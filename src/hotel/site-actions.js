// Registers the hotel page's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// Each action wraps a method of App.page, the same method the page's own buttons call,
// so the assistant and the page follow one set of rules (js/hotel-store.js).
import { App } from "./js/page.js";
import { HotelStore } from "./js/hotel-store.js";

/**
 * The hotel's actions: two reads, one write that fills the page's form, and the booking
 * request, which the visitor confirms in a dialog first.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.infoAction());
    actions.register(SiteActions.availabilityAction());
    actions.register(SiteActions.fillFormAction());
    actions.register(SiteActions.requestAction());
  }

  /**
   * The schema properties of a stay, shared by the actions.
   *
   * :return: unitId, checkIn, checkOut and guests.
   */
  static stayProperties() {
    return {
      unitId: {
        type: "string",
        enum: HotelStore.unitIds(),
        description: "Apartment id from website_get_hotel_info.",
      },
      checkIn: {
        type: "string",
        format: "date",
        description: "Check-in date, YYYY-MM-DD. Work it out from today's date in website_get_hotel_info.",
      },
      checkOut: {
        type: "string",
        format: "date",
        description: "Check-out date, YYYY-MM-DD (the morning the guests leave).",
      },
      guests: {
        type: "integer",
        minimum: 1,
        maximum: 12,
        description: "Number of guests the visitor gave, children included.",
      },
    };
  }

  /**
   * The read of the hotel's facts and the page's state.
   *
   * :return: The action definition.
   */
  static infoAction() {
    return {
      name: "get_hotel_info",
      description: "Read the hotel's apartments (beds, size, guest limit, weeknight and weekend rates, amenities), stay rules, policies, what the site cannot do, contact and location, nearby partner sites with links, today's date, the page's language, the booking form's values and the requests made in this browser. Call it before answering about the hotel, and again in each turn that needs today's date or the form.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /**
   * The read that checks free apartments and prices for a stay.
   *
   * :return: The action definition.
   */
  static availabilityAction() {
    const properties = SiteActions.stayProperties();
    return {
      name: "check_availability",
      description: "Check which apartments are free for a stay and what each costs, with beds, guest limits, check-in and check-out times, payment and cancellation terms: enough to answer in one call. Give unitId to check one apartment, or leave it out to check all. Changes nothing on the page. Returns ok false with a reason when the dates or guests break a rule.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["checkIn", "checkOut", "guests"],
        properties: properties,
      },
      execute: (args) => App.page.checkAvailability(args),
    };
  }

  /**
   * The write that puts a stay into the page's booking form.
   *
   * :return: The action definition.
   */
  static fillFormAction() {
    return {
      name: "fill_booking_form",
      description: "Call it only when the visitor asks to put a stay in the booking form. Fills the page's booking form with an apartment, dates and guests, so the visitor can see the price and send the request themselves. Sends nothing. Returns the form's values and the quote, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: SiteActions.stayProperties(),
      },
      execute: (args) => App.page.fillBookingForm(args),
    };
  }

  /**
   * The booking request, which the visitor confirms first.
   *
   * :return: The action definition.
   */
  static requestAction() {
    const properties = SiteActions.stayProperties();
    return {
      name: "request_booking",
      description: "Send a booking request for one apartment. First ask the visitor for the apartment, dates, guests, the guest's full name and a phone number for reception's call-back. The browser asks the visitor to confirm. Returns the request code: the request is not yet a confirmed booking, reception calls back within 3 hours. Returns ok false with the site's reason when it refuses.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["unitId", "checkIn", "checkOut", "guests", "name", "phone"],
        properties: {
          ...properties,
          name: {
            type: "string",
            maxLength: 80,
            description: "The guest's full name, as the visitor gave it.",
          },
          phone: {
            type: "string",
            maxLength: 24,
            description: "Phone number the visitor gave, for reception's call-back.",
          },
          notes: {
            type: "string",
            maxLength: 300,
            description: "Optional notes the visitor gave, such as arrival time or a baby crib.",
          },
        },
      },
      execute: (args) => App.page.requestBooking(args, "assistant"),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
