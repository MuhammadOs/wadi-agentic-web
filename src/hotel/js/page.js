// The hotel page: draws the units, the availability calendar, the booking form and the
// visitor's requests, and offers the operations that the page's buttons and the
// assistant's actions share. App.page is the one page object; site-actions.js and site.js
// import it from this URL.
import { Dates } from "../shared/dates.js";
import { Lang } from "../shared/lang.js";
import { money } from "../shared/money.js";
import { bi, h, hasPage, notice, pair } from "../shared/ui.js";
import { HotelData } from "./hotel-data.js";
import { HotelStore } from "./hotel-store.js";

/**
 * The booking page of Yasmina Garden Suites.
 */
export class HotelPage {
  static CALENDAR_DAYS = 14;

  /**
   * :param store: The hotel's business rules and requests.
   */
  constructor(store) {
    this.store = store;
    // The booking form's current values. The inputs show them; in Node there are none.
    this.draft = { unitId: "", checkIn: "", checkOut: "", guests: 2 };
  }

  /**
   * Draw the page and wire its controls. Does nothing outside a browser.
   */
  start() {
    if (!hasPage()) {
      return;
    }
    Lang.init();
    this.form = document.querySelector("#book-form");
    this.result = document.querySelector("#f-result");
    this.fillUnitSelect();
    this.drawUnits();
    this.drawCalendar();
    this.drawRequests();
    const today = Dates.today();
    for (const id of ["#f-in", "#f-out"]) {
      document.querySelector(id).min = today;
    }
    this.form.addEventListener("input", this.readForm.bind(this));
    this.form.addEventListener("submit", this.onSubmit.bind(this));
    document.querySelector("#f-check").addEventListener("click", this.onCheck.bind(this));
    document.querySelector("#requests").addEventListener("click", this.onWithdraw.bind(this));
  }

  // ---------- Operations shared by the page and the assistant ----------

  /**
   * Read the page's facts and state: units, prices, policies, contact, today's date, the
   * booking form and the requests made in this browser.
   *
   * :return: Plain JSON data.
   */
  getState() {
    return {
      ...this.store.facts(),
      pageLanguage: Lang.current(),
      // An empty field reads as null, not "", so it is never taken for a value.
      bookingForm: Object.fromEntries(Object.entries(this.draft).map(([key, value]) => [key, value === "" ? null : value])),
      requestsInThisBrowser: this.store.requests().map((request) => ({
        code: request.code,
        unitId: request.unitId,
        checkIn: request.checkIn,
        checkOut: request.checkOut,
        guests: request.guests,
        total: money(request.total).en,
        status: "pending: reception will call to confirm",
      })),
    };
  }

  /**
   * Check prices and free units for a stay, without changing the page.
   *
   * :param args: checkIn, checkOut, guests and optionally unitId.
   * :return: One unit's quote, or every unit's availability, or a refusal.
   */
  checkAvailability(args) {
    return args.unitId ? this.store.quote(args) : this.store.search(args);
  }

  /**
   * Put a stay into the page's booking form, so the visitor can see it and send it.
   * Changes no booking.
   *
   * :param args: Any of unitId, checkIn, checkOut and guests.
   * :return: The form's new values and the quote for them, or a refusal.
   */
  fillBookingForm(args) {
    if (args.unitId !== undefined && !HotelStore.unit(args.unitId)) {
      return { ok: false, reason: `There is no unit "${args.unitId}".`, field: "unitId" };
    }
    for (const field of ["checkIn", "checkOut"]) {
      if (args[field] !== undefined && !Dates.isDate(args[field])) {
        return { ok: false, reason: `Give ${field} as YYYY-MM-DD.`, field: field };
      }
    }
    Object.assign(this.draft, Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined)));
    const complete = this.draft.unitId && this.draft.checkIn && this.draft.checkOut && this.draft.guests;
    const quote = complete ? this.store.quote(this.draft) : null;
    if (hasPage()) {
      this.writeForm(true);
      this.showQuote(quote);
    }
    return {
      ok: true,
      bookingForm: { ...this.draft },
      quote: quote,
      note: "The booking form on the page now shows this stay. Nothing was sent.",
    };
  }

  /**
   * Check a booking request with the site's rules, without saving anything.
   *
   * :param args: The request.
   * :return: {ok: true, quote, ...} or a refusal.
   */
  checkBookingRequest(args) {
    return this.store.checkRequest(args);
  }

  /**
   * Save a booking request and show its receipt on the page.
   *
   * :param args: The request.
   * :param via: "page" or "assistant".
   * :return: The receipt, or a refusal that changes nothing.
   */
  requestBooking(args, via) {
    const receipt = this.store.submitRequest(args, via);
    if (hasPage()) {
      this.showReceipt(receipt);
      if (receipt.ok) {
        this.drawCalendar();
        this.drawRequests();
      }
    }
    return receipt;
  }

  // ---------- Page drawing ----------

  /**
   * Fill the unit drop-down from the data.
   */
  fillUnitSelect() {
    const select = document.querySelector("#f-unit");
    for (const unit of HotelData.UNITS) {
      const option = document.createElement("option");
      option.value = unit.id;
      option.dataset.en = unit.name.en;
      option.dataset.ar = unit.name.ar;
      select.append(option);
    }
    this.labelOptions();
    document.addEventListener("langchange", this.labelOptions.bind(this));
  }

  /**
   * Show the unit names in the page's language. Options cannot hold two spans.
   */
  labelOptions() {
    const lang = Lang.current();
    for (const option of document.querySelectorAll("#f-unit option[data-en]")) {
      option.textContent = option.dataset[lang];
    }
  }

  /**
   * Draw the unit cards.
   */
  drawUnits() {
    const grid = document.querySelector("#units");
    grid.replaceChildren(...HotelData.UNITS.map((unit) => h("article", { className: "card" },
      h("div", { className: "ic", attrs: { "aria-hidden": "true" } }, HotelPage.bedIcon()),
      pair(unit.name, "h3"),
      h("p", {}, pair(unit.beds), " · ", bi(`${unit.sizeM2} m²`, `${unit.sizeM2} م²`), " · ",
        bi(`up to ${unit.maxGuests} guests`, `حتى ${unit.maxGuests} نزلاء`)),
      h("p", { className: "price" }, bi(`${money(unit.weeknight).en} / night`, `${money(unit.weeknight).ar} / الليلة`)),
      h("p", { className: "meta" }, bi(`Thu & Fri nights: ${money(unit.weekend).en}`, `ليلتا الخميس والجمعة: ${money(unit.weekend).ar}`)),
      h("p", { className: "meta" }, bi(unit.amenities.en.join(" · "), unit.amenities.ar.join(" · "))),
    )));
  }

  /**
   * Draw the next nights' free units.
   */
  drawCalendar() {
    const calendar = this.store.calendar(HotelPage.CALENDAR_DAYS);
    const head = h("tr", {}, h("th", { scope: "col" }, bi("Apartment", "الوحدة")),
      ...calendar.nights.map((night) => h("th", { scope: "col" }, bi(Dates.short(night, "en"), Dates.short(night, "ar")))));
    const rows = calendar.units.map((unit) => h("tr", {}, h("th", { scope: "row" }, pair(unit.name)),
      ...unit.free.map((free, index) => h("td", { className: free > 0 ? "free" : "full", title: calendar.nights[index] },
        h("span", { className: "n" }, free > 0 ? String(free) : "×")))));
    document.querySelector("#calendar").replaceChildren(h("table", { className: "cal" }, h("thead", {}, head), h("tbody", {}, ...rows)));
  }

  /**
   * Draw the requests made in this browser, with a button to withdraw each.
   */
  drawRequests() {
    const list = document.querySelector("#requests");
    const requests = this.store.requests();
    if (!requests.length) {
      list.replaceChildren(h("li", { className: "empty" }, bi("No requests from this browser yet.", "لا توجد طلبات من هذا المتصفح بعد.")));
      return;
    }
    list.replaceChildren(...requests.map((request) => {
      const unit = HotelStore.unit(request.unitId);
      return h("li", {},
        h("span", {}, h("span", { className: "code" }, request.code), " · ", bi("waiting for reception's call", "في انتظار اتصال الاستقبال")),
        h("b", {}, pair(unit.name)),
        h("span", {}, `${request.checkIn} → ${request.checkOut} · `, bi(`${request.guests} guests · ${money(request.total).en}`, `${request.guests} نزلاء · ${money(request.total).ar}`)),
        h("span", {}, bi(`Sent from: ${request.via}`, `أُرسل من: ${HotelPage.viaAr(request.via)}`)),
        h("span", {}, h("button", { type: "button", className: "btn s", dataset: { withdraw: request.code } }, bi("Withdraw request", "سحب الطلب"))),
      );
    }));
  }

  /**
   * Show a quote, or why the stay cannot be booked, under the form.
   *
   * :param quote: The store's quote or refusal, or null to clear.
   */
  showQuote(quote) {
    if (!quote) {
      this.result.replaceChildren();
      return;
    }
    if (!quote.ok) {
      this.result.replaceChildren(notice("bad", bi(quote.reason, quote.reasonAr || quote.reason)));
      return;
    }
    this.result.replaceChildren(notice("info",
      h("b", {}, bi("Available", "متاحة"), " — ", pair(quote.unit)),
      h("div", { className: "quote-lines" },
        h("span", {}, bi(`${quote.checkIn.en} → ${quote.checkOut.en}`, `${quote.checkIn.ar} ← ${quote.checkOut.ar}`)),
        h("span", {}, bi(`${quote.nights} night(s), ${quote.guests} guest(s)`, `${quote.nights} ليلة، ${quote.guests} نزيل`)),
        h("span", { className: "total" }, bi(`Total ${quote.total.en}, paid at reception`, `الإجمالي ${quote.total.ar} يُدفع في الاستقبال`)),
      )));
  }

  /**
   * Show a request's receipt, or the site's refusal, under the form.
   *
   * :param receipt: The store's receipt or refusal.
   */
  showReceipt(receipt) {
    if (!receipt.ok) {
      this.result.replaceChildren(notice("bad", bi(receipt.reason, receipt.reasonAr || receipt.reason)));
      return;
    }
    this.result.replaceChildren(notice("ok",
      h("b", {}, bi(`Request ${receipt.code} received`, `تم استلام الطلب ${receipt.code}`)),
      h("div", { className: "quote-lines" },
        pair(receipt.unit),
        h("span", {}, `${receipt.checkIn.date} → ${receipt.checkOut.date}`),
        h("span", { className: "total" }, bi(receipt.total.en, receipt.total.ar)),
        bi(receipt.status, receipt.statusAr),
      )));
  }

  // ---------- The page's own controls ----------

  /**
   * Copy the inputs into the draft as the visitor types.
   */
  readForm() {
    const values = this.formValues();
    this.draft = { unitId: values.unitId, checkIn: values.checkIn, checkOut: values.checkOut, guests: values.guests };
  }

  /**
   * Read every input of the booking form.
   *
   * :return: The values, with guests as a number.
   */
  formValues() {
    const elements = this.form.elements;
    return {
      unitId: elements.unitId.value,
      checkIn: elements.checkIn.value,
      checkOut: elements.checkOut.value,
      guests: Number.parseInt(elements.guests.value, 10) || 0,
      name: elements.name.value,
      phone: elements.phone.value,
      notes: elements.notes.value,
    };
  }

  /**
   * Show the draft in the inputs. The assistant's changes flash, so the visitor sees them.
   *
   * :param flash: True to highlight the changed form.
   */
  writeForm(flash) {
    const elements = this.form.elements;
    elements.unitId.value = this.draft.unitId || "";
    elements.checkIn.value = this.draft.checkIn || "";
    elements.checkOut.value = this.draft.checkOut || "";
    elements.guests.value = String(this.draft.guests || 1);
    if (flash) {
      this.form.classList.remove("filled-by-agent");
      void this.form.offsetWidth;
      this.form.classList.add("filled-by-agent");
    }
  }

  /**
   * "Check price & availability": quote the stay in the form.
   */
  onCheck() {
    const values = this.formValues();
    this.showQuote(this.store.quote(values));
  }

  /**
   * "Send booking request": the same operation the assistant uses.
   *
   * :param event: The submit event.
   */
  onSubmit(event) {
    event.preventDefault();
    const receipt = this.requestBooking(this.formValues(), "page");
    if (receipt.ok) {
      this.form.elements.notes.value = "";
    } else if (receipt.field && this.form.elements[receipt.field]) {
      this.form.elements[receipt.field].focus();
    }
  }

  /**
   * Withdraw a request from the list.
   *
   * :param event: A click in the list.
   */
  onWithdraw(event) {
    const button = event.target.closest("[data-withdraw]");
    if (!button) {
      return;
    }
    this.store.withdraw(button.dataset.withdraw);
    this.drawRequests();
    this.drawCalendar();
  }

  /**
   * The Arabic name of who sent a request.
   *
   * :param via: "page", "assistant" or "partner window".
   * :return: The Arabic words.
   */
  static viaAr(via) {
    return { page: "نموذج الموقع", assistant: "المساعد الذكي", "partner window": "نافذة الحجز لموقع شريك" }[via] || via;
  }

  /**
   * The bed icon used on the cards.
   *
   * :return: An SVG element.
   */
  static bedIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M3 6v13h2v-3h14v3h2v-7a3 3 0 0 0-3-3h-7v5H5V6zm4 1.5A2.5 2.5 0 1 0 7 12.5 2.5 2.5 0 0 0 7 7.5z");
    svg.append(path);
    return svg;
  }
}

/**
 * Holds the one page object.
 */
export class App {
  static page = new HotelPage(new HotelStore());
}

if (hasPage()) {
  App.page.start();
}
