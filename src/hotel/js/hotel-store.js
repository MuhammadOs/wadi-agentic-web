// The hotel's business rules: availability, prices and booking requests. No page code
// here, so the page, the assistant's actions, the action bridge and the partner window
// all use the same rules, and Node tests can run them.
import { Dates, stablePercent } from "../shared/dates.js";
import { money, refuse } from "../shared/money.js";
import { JsonStore, newCode } from "../shared/store.js";
import { HotelData } from "./hotel-data.js";

/**
 * Availability, prices and booking requests for Yasmina Garden Suites.
 *
 * Availability is the demo's fixed pattern of other guests' stays (the same for every
 * visitor) minus the requests made in this browser, which are kept in localStorage.
 */
export class HotelStore {
  /**
   * :param storage: Where booking requests are kept; localStorage by default.
   */
  constructor(storage = new JsonStore("yasmina.requests")) {
    this.storage = storage;
  }

  /**
   * List the unit ids, for schemas.
   *
   * :return: The ids.
   */
  static unitIds() {
    return HotelData.UNITS.map((unit) => unit.id);
  }

  /**
   * Find a unit.
   *
   * :param id: The unit id.
   * :return: The unit, or undefined.
   */
  static unit(id) {
    return HotelData.UNITS.find((unit) => unit.id === id);
  }

  /**
   * The rate for one night.
   *
   * :param unit: The unit.
   * :param night: The night's date (the evening the guest sleeps there).
   * :return: The price in pounds.
   */
  static rate(unit, night) {
    return HotelData.WEEKEND_NIGHTS.includes(Dates.weekday(night)) ? unit.weekend : unit.weeknight;
  }

  /**
   * How many of a unit other guests already have on a night, in the demo's fixed pattern.
   *
   * :param unit: The unit.
   * :param night: The night's date.
   * :return: A count from 0 to the unit's inventory.
   */
  static seededTaken(unit, night) {
    const roll = stablePercent(`${unit.id}|${night}`);
    const weekend = HotelData.WEEKEND_NIGHTS.includes(Dates.weekday(night));
    if (roll < (weekend ? 30 : 16)) {
      return unit.inventory;
    }
    if (roll < 48) {
      return Math.max(0, unit.inventory - 1);
    }
    return 0;
  }

  /**
   * The booking requests made in this browser that still hold a unit.
   *
   * :return: The active requests, newest first.
   */
  requests() {
    return this.storage.read().filter((request) => request.status === "pending").reverse();
  }

  /**
   * How many of a unit are free on a night.
   *
   * :param unit: The unit.
   * :param night: The night's date.
   * :return: The free count.
   */
  freeCount(unit, night) {
    let held = 0;
    for (const request of this.requests()) {
      if (request.unitId === unit.id && request.checkIn <= night && night < request.checkOut) {
        held += 1;
      }
    }
    return Math.max(0, unit.inventory - HotelStore.seededTaken(unit, night) - held);
  }

  /**
   * Check dates and guests that apply to any unit.
   *
   * :param args: checkIn, checkOut and guests.
   * :return: {ok: true, nights} or a refusal.
   */
  checkDates(args) {
    const today = Dates.today();
    if (!Dates.isDate(args.checkIn)) {
      return refuse("checkIn", "Give the check-in date as YYYY-MM-DD.", "اكتب تاريخ الوصول بالشكل YYYY-MM-DD.");
    }
    if (!Dates.isDate(args.checkOut)) {
      return refuse("checkOut", "Give the check-out date as YYYY-MM-DD.", "اكتب تاريخ المغادرة بالشكل YYYY-MM-DD.");
    }
    if (args.checkIn < today) {
      return refuse("checkIn", `Check-in cannot be in the past. Today is ${today}.`, `لا يمكن أن يكون تاريخ الوصول في الماضي. اليوم هو ${today}.`);
    }
    const ahead = Dates.daysBetween(today, args.checkIn);
    if (ahead > HotelData.RULES.bookAheadDays) {
      return refuse("checkIn", `We take requests up to ${HotelData.RULES.bookAheadDays} days ahead, so check-in must be on or before ${Dates.addDays(today, HotelData.RULES.bookAheadDays)}.`, `نستقبل الطلبات حتى ${HotelData.RULES.bookAheadDays} يوماً مقدماً، فيجب أن يكون الوصول في موعد أقصاه ${Dates.addDays(today, HotelData.RULES.bookAheadDays)}.`);
    }
    const nights = Dates.daysBetween(args.checkIn, args.checkOut);
    if (nights < HotelData.RULES.minNights) {
      return refuse("checkOut", "Check-out must be at least one day after check-in.", "يجب أن تكون المغادرة بعد الوصول بيوم واحد على الأقل.");
    }
    if (nights > HotelData.RULES.maxNights) {
      return refuse("checkOut", `The longest stay is ${HotelData.RULES.maxNights} nights.`, `أطول إقامة ${HotelData.RULES.maxNights} ليلة.`);
    }
    if (!Number.isInteger(args.guests) || args.guests < 1) {
      return refuse("guests", "Give the number of guests, at least 1.", "اكتب عدد النزلاء، واحد على الأقل.");
    }
    return { ok: true, nights: nights };
  }

  /**
   * Price one unit for a stay and check that it is free every night.
   *
   * :param args: unitId, checkIn, checkOut and guests.
   * :return: The quote with each night's rate and the total, or a refusal.
   */
  quote(args) {
    const unit = HotelStore.unit(args.unitId);
    if (!unit) {
      return refuse("unitId", `There is no unit "${args.unitId}".`, `لا توجد وحدة باسم "${args.unitId}".`);
    }
    const dates = this.checkDates(args);
    if (!dates.ok) {
      return dates;
    }
    if (args.guests > unit.maxGuests) {
      return refuse("guests", `The ${unit.name.en} sleeps up to ${unit.maxGuests} guests.`, `${unit.name.ar} تتسع لـ ${unit.maxGuests} نزلاء كحد أقصى.`);
    }
    const nightly = [];
    const fullNights = [];
    let total = 0;
    for (let index = 0; index < dates.nights; index += 1) {
      const night = Dates.addDays(args.checkIn, index);
      const rate = HotelStore.rate(unit, night);
      total += rate;
      nightly.push({ night: night, rate: money(rate).en, weekend: rate === unit.weekend });
      if (this.freeCount(unit, night) < 1) {
        fullNights.push(night);
      }
    }
    if (fullNights.length) {
      return refuse("checkIn", `The ${unit.name.en} is fully booked on the night(s) of ${fullNights.join(", ")}.`, `${unit.name.ar} محجوزة بالكامل ليلة ${fullNights.join("، ")}.`);
    }
    return {
      ok: true,
      unitId: unit.id,
      unit: unit.name,
      checkIn: Dates.describe(args.checkIn),
      checkOut: Dates.describe(args.checkOut),
      nights: dates.nights,
      guests: args.guests,
      nightly: nightly,
      total: money(total),
      stayTerms: HotelStore.stayTerms(),
    };
  }

  /**
   * Find which units are free for a stay, and what each would cost.
   *
   * :param args: checkIn, checkOut and guests.
   * :return: Each unit with available true and its total, or false and why; or a refusal.
   */
  search(args) {
    const dates = this.checkDates(args);
    if (!dates.ok) {
      return dates;
    }
    const results = [];
    for (const unit of HotelData.UNITS) {
      const quote = this.quote({ ...args, unitId: unit.id });
      results.push(quote.ok
        ? { unitId: unit.id, unit: unit.name, beds: unit.beds.en, available: true, maxGuests: unit.maxGuests, total: quote.total }
        : { unitId: unit.id, unit: unit.name, beds: unit.beds.en, available: false, maxGuests: unit.maxGuests, why: quote.reason, whyAr: quote.reasonAr });
    }
    return {
      ok: true,
      checkIn: Dates.describe(args.checkIn),
      checkOut: Dates.describe(args.checkOut),
      nights: dates.nights,
      guests: args.guests,
      results: results,
      stayTerms: HotelStore.stayTerms(),
    };
  }

  /**
   * The terms an answer about a stay needs, so one availability check is enough to answer.
   *
   * :return: Check-in and check-out times, payment and cancellation, in English.
   */
  static stayTerms() {
    return {
      checkInFrom: HotelData.RULES.checkInFrom,
      checkOutBy: HotelData.RULES.checkOutBy,
      payment: "Pay at reception on arrival, cash or card; nothing is charged online.",
      cancellation: "Free cancellation up to 48 hours before arrival; later, the first night is charged.",
      confirmation: "A booking request is confirmed by reception's call-back within 3 hours.",
    };
  }

  /**
   * Check a booking request with every rule the page's own form uses. Changes nothing.
   *
   * :param args: unitId, checkIn, checkOut, guests, name, phone and optional notes.
   * :return: {ok: true, quote} or a refusal.
   */
  checkRequest(args) {
    const name = String(args.name || "").trim();
    if (name.length < 2 || name.length > 80) {
      return refuse("name", "Give the guest's full name (2 to 80 characters).", "اكتب اسم النزيل كاملاً (من 2 إلى 80 حرفاً).");
    }
    const phone = String(args.phone || "").trim();
    const digits = phone.replace(/[\s()+-]/g, "");
    if (!/^\d{7,15}$/.test(digits)) {
      return refuse("phone", "Give a phone number of 7 to 15 digits, so reception can call to confirm.", "اكتب رقم هاتف من 7 إلى 15 رقماً حتى يتصل بك الاستقبال للتأكيد.");
    }
    if (String(args.notes || "").length > 300) {
      return refuse("notes", "Keep the notes under 300 characters.", "اجعل الملاحظات أقل من 300 حرف.");
    }
    const quote = this.quote(args);
    if (!quote.ok) {
      return quote;
    }
    return { ok: true, quote: quote, name: name, phone: phone, notes: String(args.notes || "").trim() };
  }

  /**
   * Save a booking request in this browser. Reception would call back to confirm it.
   *
   * :param args: The request, as checkRequest takes it.
   * :param via: Who made it: "page", "assistant" or "partner window".
   * :return: The receipt with the request code, or a refusal that changes nothing.
   */
  submitRequest(args, via) {
    const check = this.checkRequest(args);
    if (!check.ok) {
      return check;
    }
    const all = this.storage.read();
    const record = {
      code: newCode("YS", all.map((request) => request.code)),
      status: "pending",
      unitId: args.unitId,
      checkIn: args.checkIn,
      checkOut: args.checkOut,
      guests: args.guests,
      name: check.name,
      phone: check.phone,
      notes: check.notes,
      total: check.quote.total.amount,
      via: via,
      createdAt: new Date().toISOString(),
    };
    all.push(record);
    this.storage.write(all);
    return {
      ok: true,
      code: record.code,
      status: "Request received, not yet confirmed. Reception calls back within 3 hours to confirm it.",
      statusAr: "تم استلام الطلب ولم يُؤكَّد بعد. يتصل بك الاستقبال خلال 3 ساعات لتأكيده.",
      unit: check.quote.unit,
      checkIn: check.quote.checkIn,
      checkOut: check.quote.checkOut,
      nights: check.quote.nights,
      guests: args.guests,
      total: check.quote.total,
    };
  }

  /**
   * Withdraw a request made in this browser.
   *
   * :param code: The request code.
   * :return: {ok: true} or a refusal.
   */
  withdraw(code) {
    const all = this.storage.read();
    const record = all.find((request) => request.code === code && request.status === "pending");
    if (!record) {
      return refuse("code", `No open request ${code} in this browser.`, `لا يوجد طلب مفتوح بالرمز ${code} في هذا المتصفح.`);
    }
    record.status = "withdrawn";
    this.storage.write(all);
    return { ok: true, code: code };
  }

  /**
   * Free units per night for the next days, for the page's calendar.
   *
   * :param days: How many nights to show.
   * :return: The nights and, per unit, the free count of each night.
   */
  calendar(days) {
    const today = Dates.today();
    const nights = [];
    for (let index = 0; index < days; index += 1) {
      nights.push(Dates.addDays(today, index));
    }
    return {
      nights: nights,
      units: HotelData.UNITS.map((unit) => ({
        id: unit.id,
        name: unit.name,
        free: nights.map((night) => this.freeCount(unit, night)),
      })),
    };
  }

  /**
   * The public facts: units, prices, rules, policies, contact and today's date.
   *
   * :return: Plain data for the read actions and the instant answers.
   */
  facts() {
    const today = Dates.today();
    return {
      hotel: HotelData.NAME,
      today: Dates.describe(today),
      lastCheckInDate: Dates.describe(Dates.addDays(today, HotelData.RULES.bookAheadDays)),
      units: HotelData.UNITS.map((unit) => ({
        id: unit.id,
        name: unit.name,
        beds: unit.beds,
        maxGuests: unit.maxGuests,
        sizeM2: unit.sizeM2,
        weeknightRate: money(unit.weeknight),
        weekendRate: money(unit.weekend),
        amenities: unit.amenities,
      })),
      weekendNights: "Thursday and Friday nights",
      rules: HotelData.RULES,
      policies: HotelData.POLICIES,
      cannotDo: HotelData.CANNOT,
      contact: HotelData.CONTACT,
      neighbours: HotelData.NEIGHBOURS,
      demoNote: "Fictional demo business. Requests are saved only in this browser; nobody will call.",
    };
  }
}
