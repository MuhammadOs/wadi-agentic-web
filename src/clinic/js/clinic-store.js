// The clinic's business rules: opening hours, open slots and appointment requests. No page
// code here, so the page, the assistant's actions, the action bridge and the partner
// window all use the same rules, and Node tests can run them.
import { Dates, stablePercent } from "../shared/dates.js";
import { money, refuse } from "../shared/money.js";
import { JsonStore, newCode } from "../shared/store.js";
import { ClinicData } from "./clinic-data.js";

/**
 * Open slots and appointment requests for Lulu Dental Clinic.
 *
 * The schedule is the demo's fixed pattern of other patients' appointments (the same for
 * every visitor) minus the requests made in this browser, kept in localStorage.
 */
export class ClinicStore {
  /**
   * :param storage: Where appointment requests are kept; localStorage by default.
   */
  constructor(storage = new JsonStore("lulu.requests")) {
    this.storage = storage;
  }

  /**
   * The service ids, for schemas.
   *
   * :return: The ids.
   */
  static serviceIds() {
    return ClinicData.SERVICES.map((service) => service.id);
  }

  /**
   * Find a service.
   *
   * :param id: The service id.
   * :return: The service, or undefined.
   */
  static service(id) {
    return ClinicData.SERVICES.find((service) => service.id === id);
  }

  /**
   * Every slot start time of an open day, such as "12:00" to "19:30".
   *
   * :return: The times.
   */
  static dayTimes() {
    const times = [];
    const [openHour, openMinute] = ClinicData.HOURS.open.split(":").map(Number);
    const [closeHour, closeMinute] = ClinicData.HOURS.close.split(":").map(Number);
    for (let minute = openHour * 60 + openMinute; minute < closeHour * 60 + closeMinute; minute += ClinicData.HOURS.slotMinutes) {
      times.push(`${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);
    }
    return times;
  }

  /**
   * Price text for a service.
   *
   * :param service: The service.
   * :return: {en, ar}, such as "from EGP 1,200".
   */
  static priceText(service) {
    const amount = money(service.price);
    return service.from ? { en: `from ${amount.en}`, ar: `يبدأ من ${amount.ar}` } : { en: amount.en, ar: amount.ar };
  }

  /**
   * Tell whether the clinic is open on a date.
   *
   * :param date: YYYY-MM-DD.
   * :return: True on Saturday to Thursday.
   */
  static isOpenDay(date) {
    return !ClinicData.HOURS.closedWeekdays.includes(Dates.weekday(date));
  }

  /**
   * The requests made in this browser that still hold a slot.
   *
   * :return: The active requests, newest first.
   */
  requests() {
    return this.storage.read().filter((request) => request.status === "pending").reverse();
  }

  /**
   * Tell whether one 30-minute slot is taken.
   *
   * :param date: YYYY-MM-DD.
   * :param time: HH:MM.
   * :return: True when another patient's appointment or a request here holds it.
   */
  slotTaken(date, time) {
    if (stablePercent(`${date}|${time}`) < 42) {
      return true;
    }
    for (const request of this.requests()) {
      if (request.date === date && request.slots.includes(time)) {
        return true;
      }
    }
    return false;
  }

  /**
   * The slots a service starting at a time needs.
   *
   * :param service: The service.
   * :param time: HH:MM.
   * :return: The slot times, or null when it would run past closing.
   */
  static slotsFor(service, time) {
    const times = ClinicStore.dayTimes();
    const start = times.indexOf(time);
    const count = service.minutes / ClinicData.HOURS.slotMinutes;
    if (start < 0 || start + count > times.length) {
      return null;
    }
    return times.slice(start, start + count);
  }

  /**
   * Check a date against the booking window and opening days.
   *
   * :param date: YYYY-MM-DD.
   * :return: {ok: true} or a refusal.
   */
  checkDate(date) {
    const today = Dates.today();
    if (!Dates.isDate(date)) {
      return refuse("date", "Give the date as YYYY-MM-DD.", "اكتب التاريخ بالشكل YYYY-MM-DD.");
    }
    const ahead = Dates.daysBetween(today, date);
    if (ahead < ClinicData.RULES.earliestDaysAhead) {
      return refuse("date", `Online requests start tomorrow (${Dates.addDays(today, 1)}). For tooth pain today, call the clinic.`, `تبدأ الطلبات عبر الموقع من الغد (${Dates.addDays(today, 1)}). لألم الأسنان اليوم اتصل بالعيادة.`);
    }
    if (ahead > ClinicData.RULES.bookAheadDays) {
      return refuse("date", `Requests can be made up to ${ClinicData.RULES.bookAheadDays} days ahead, until ${Dates.addDays(today, ClinicData.RULES.bookAheadDays)}.`, `يمكن تقديم الطلبات حتى ${ClinicData.RULES.bookAheadDays} يوماً مقدماً، أي حتى ${Dates.addDays(today, ClinicData.RULES.bookAheadDays)}.`);
    }
    if (!ClinicStore.isOpenDay(date)) {
      return refuse("date", `The clinic is closed on Fridays, and ${date} is a Friday.`, `العيادة مغلقة يوم الجمعة، و${date} يوم جمعة.`);
    }
    return { ok: true };
  }

  /**
   * The open start times for a service on one date.
   *
   * :param serviceId: The service id.
   * :param date: YYYY-MM-DD.
   * :return: {ok: true, date, service, times} or a refusal.
   */
  openTimes(serviceId, date) {
    const service = ClinicStore.service(serviceId);
    if (!service) {
      return refuse("serviceId", `There is no service "${serviceId}".`, `لا توجد خدمة باسم "${serviceId}".`);
    }
    const check = this.checkDate(date);
    if (!check.ok) {
      return check;
    }
    const times = [];
    for (const time of ClinicStore.dayTimes()) {
      const slots = ClinicStore.slotsFor(service, time);
      if (slots && slots.every((slot) => !this.slotTaken(date, slot))) {
        times.push(time);
      }
    }
    return { ok: true, date: Dates.describe(date), service: service.name, minutes: service.minutes, times: times };
  }

  /**
   * The open start times for a service over several days, from a date.
   *
   * :param args: serviceId, date and optionally days (1 to 7).
   * :return: Each open day with its times; closed days and refusals say why.
   */
  findSlots(args) {
    const service = ClinicStore.service(args.serviceId);
    if (!service) {
      return refuse("serviceId", `There is no service "${args.serviceId}".`, `لا توجد خدمة باسم "${args.serviceId}".`);
    }
    if (!Dates.isDate(args.date)) {
      return refuse("date", "Give the date as YYYY-MM-DD.", "اكتب التاريخ بالشكل YYYY-MM-DD.");
    }
    const days = Math.min(7, Math.max(1, args.days || 1));
    const result = [];
    for (let index = 0; index < days; index += 1) {
      const date = Dates.addDays(args.date, index);
      const open = this.openTimes(service.id, date);
      result.push(open.ok
        ? { date: open.date, earliest: open.times.length ? { date: date, time: open.times[0] } : null, times: open.times }
        : { date: Dates.describe(date), times: [], why: open.reason, whyAr: open.reasonAr });
    }
    if (days === 1 && !result[0].times.length && result[0].why) {
      return refuse("date", result[0].why, result[0].whyAr);
    }
    return { ok: true, service: service.name, minutes: service.minutes, price: ClinicStore.priceText(service), days: result, visitTerms: ClinicStore.visitTerms() };
  }

  /**
   * The terms an answer about a visit needs, so one slot search is enough to answer.
   *
   * :return: Hours, payment, arrival and confirmation, in English.
   */
  static visitTerms() {
    return {
      hours: `Saturday to Thursday, ${ClinicData.HOURS.open} to ${ClinicData.HOURS.close}; closed on Fridays.`,
      payment: "Pay at the clinic, cash or card; no insurance billing, nothing charged online.",
      arrival: "Arrive 10 minutes early and bring any previous X-rays.",
      confirmation: "A request is confirmed by the clinic's call-back.",
    };
  }

  /**
   * Check an appointment request with every rule the page's own form uses. Changes nothing.
   *
   * :param args: serviceId, date, time, name, phone and optional notes.
   * :return: {ok: true, service, date, time, name, phone, notes} or a refusal.
   */
  checkRequest(args) {
    const name = String(args.name || "").trim();
    if (name.length < 2 || name.length > 80) {
      return refuse("name", "Give the patient's full name (2 to 80 characters).", "اكتب اسم المريض كاملاً (من 2 إلى 80 حرفاً).");
    }
    const phone = String(args.phone || "").trim();
    if (!/^\d{7,15}$/.test(phone.replace(/[\s()+-]/g, ""))) {
      return refuse("phone", "Give a phone number of 7 to 15 digits, so the clinic can call to confirm.", "اكتب رقم هاتف من 7 إلى 15 رقماً حتى تتصل بك العيادة للتأكيد.");
    }
    if (String(args.notes || "").length > 300) {
      return refuse("notes", "Keep the notes under 300 characters.", "اجعل الملاحظات أقل من 300 حرف.");
    }
    return this.checkSlot(args, { name: name, phone: phone, notes: String(args.notes || "").trim() });
  }

  /**
   * Check a service, date and time, without the patient's details.
   *
   * :param args: serviceId, date and time.
   * :param extra: Fields to add to a passing result.
   * :return: {ok: true, service, date, time, slots, ...extra} or a refusal.
   */
  checkSlot(args, extra = {}) {
    const service = ClinicStore.service(args.serviceId);
    if (!service) {
      return refuse("serviceId", `There is no service "${args.serviceId}".`, `لا توجد خدمة باسم "${args.serviceId}".`);
    }
    const dateCheck = this.checkDate(args.date);
    if (!dateCheck.ok) {
      return dateCheck;
    }
    const slots = ClinicStore.slotsFor(service, args.time);
    if (!slots) {
      return refuse("time", `Pick a start time on the half hour between ${ClinicData.HOURS.open} and ${ClinicData.HOURS.close}; a ${service.minutes}-minute visit must end by ${ClinicData.HOURS.close}.`, `اختر وقت بدء على رأس الساعة أو نصفها بين ${ClinicData.HOURS.open} و${ClinicData.HOURS.close}؛ ويجب أن تنتهي الزيارة (${service.minutes} دقيقة) قبل ${ClinicData.HOURS.close}.`);
    }
    if (slots.some((slot) => this.slotTaken(args.date, slot))) {
      return refuse("time", `${args.time} on ${args.date} is no longer free for a ${service.minutes}-minute visit. Pick another open time.`, `الساعة ${args.time} يوم ${args.date} لم تعد متاحة لزيارة مدتها ${service.minutes} دقيقة. اختر وقتاً آخر.`);
    }
    return { ok: true, service: service.name, serviceId: service.id, minutes: service.minutes, price: ClinicStore.priceText(service), date: Dates.describe(args.date), time: args.time, slots: slots, ...extra };
  }

  /**
   * Save an appointment request in this browser. The clinic would call back to confirm.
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
      code: newCode("LD", all.map((request) => request.code)),
      status: "pending",
      serviceId: check.serviceId,
      date: args.date,
      time: args.time,
      slots: check.slots,
      name: check.name,
      phone: check.phone,
      notes: check.notes,
      via: via,
      createdAt: new Date().toISOString(),
    };
    all.push(record);
    this.storage.write(all);
    return {
      ok: true,
      code: record.code,
      status: "Request received, not yet confirmed. The clinic calls back to confirm.",
      statusAr: "تم استلام الطلب ولم يُؤكَّد بعد. تتصل بك العيادة للتأكيد.",
      service: check.service,
      date: check.date,
      time: args.time,
      minutes: check.minutes,
      price: check.price,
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
   * Free 30-minute slots per day for the next days, for the page's overview.
   *
   * :param days: How many days from tomorrow.
   * :return: Each day with its open state and free slot count.
   */
  overview(days) {
    const start = Dates.addDays(Dates.today(), 1);
    const times = ClinicStore.dayTimes();
    const result = [];
    for (let index = 0; index < days; index += 1) {
      const date = Dates.addDays(start, index);
      const open = ClinicStore.isOpenDay(date);
      result.push({ date: date, open: open, free: open ? times.filter((time) => !this.slotTaken(date, time)).length : 0, total: times.length });
    }
    return result;
  }

  /**
   * A calendar fact in the form the actions take and in both languages.
   *
   * :param iso: YYYY-MM-DD.
   * :return: {iso, en, ar}.
   */
  static dayFact(iso) {
    const described = Dates.describe(iso);
    return { iso: iso, en: described.en, ar: described.ar };
  }

  /**
   * The public facts: services, prices, hours, rules, policies, contact and today's date.
   *
   * :return: Plain data for the read actions and the instant answers.
   */
  facts() {
    const today = Dates.today();
    return {
      clinic: ClinicData.NAME,
      // Calendar facts as {iso, en, ar}: "iso" is the YYYY-MM-DD form the actions take.
      today: ClinicStore.dayFact(today),
      firstRequestDate: ClinicStore.dayFact(Dates.addDays(today, ClinicData.RULES.earliestDaysAhead)),
      lastRequestDate: ClinicStore.dayFact(Dates.addDays(today, ClinicData.RULES.bookAheadDays)),
      hours: { days: { en: "Saturday to Thursday", ar: "السبت إلى الخميس" }, open: ClinicData.HOURS.open, close: ClinicData.HOURS.close, closed: { en: "Friday", ar: "الجمعة" } },
      services: ClinicData.SERVICES.map((service) => ({
        id: service.id,
        name: service.name,
        minutes: service.minutes,
        price: ClinicStore.priceText(service),
        about: service.about,
      })),
      policies: ClinicData.POLICIES,
      cannotDo: ClinicData.CANNOT,
      contact: ClinicData.CONTACT,
      neighbours: ClinicData.NEIGHBOURS,
      demoNote: "Fictional demo business. Requests are saved only in this browser; nobody will call.",
    };
  }
}
