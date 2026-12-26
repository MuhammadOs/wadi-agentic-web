// The clinic page: draws the services, the next days' free slots, the appointment form and
// the visitor's requests, and offers the operations that the page's buttons and the
// assistant's actions share. App.page is the one page object.
import { Dates } from "../shared/dates.js";
import { Lang } from "../shared/lang.js";
import { bi, h, hasPage, notice, pair } from "../shared/ui.js";
import { ClinicData } from "./clinic-data.js";
import { ClinicStore } from "./clinic-store.js";

/**
 * The appointment page of Lulu Dental Clinic.
 */
export class ClinicPage {
  static OVERVIEW_DAYS = 14;

  /**
   * :param store: The clinic's business rules and requests.
   */
  constructor(store) {
    this.store = store;
    this.draft = { serviceId: "", date: "", time: "" };
  }

  /**
   * Draw the page and wire its controls. Does nothing outside a browser.
   */
  start() {
    if (!hasPage()) {
      return;
    }
    Lang.init();
    this.form = document.querySelector("#appt-form");
    this.result = document.querySelector("#f-result");
    this.fillServiceSelect();
    this.drawServices();
    this.drawOverview();
    this.drawRequests();
    const dateInput = document.querySelector("#f-date");
    dateInput.min = Dates.addDays(Dates.today(), 1);
    dateInput.max = Dates.addDays(Dates.today(), ClinicData.RULES.bookAheadDays);
    this.form.addEventListener("change", this.onFormChange.bind(this));
    this.form.addEventListener("submit", this.onSubmit.bind(this));
    document.querySelector("#requests").addEventListener("click", this.onWithdraw.bind(this));
    document.querySelector("#overview").addEventListener("click", this.onPickDay.bind(this));
  }

  // ---------- Operations shared by the page and the assistant ----------

  /**
   * Read the page's facts and state.
   *
   * :return: Plain JSON data.
   */
  getState() {
    return {
      ...this.store.facts(),
      pageLanguage: Lang.current(),
      // An empty field reads as null, not "", so it is never taken for a value.
      appointmentForm: Object.fromEntries(Object.entries(this.draft).map(([key, value]) => [key, value === "" ? null : value])),
      requestsInThisBrowser: this.store.requests().map((request) => ({
        code: request.code,
        serviceId: request.serviceId,
        date: request.date,
        time: request.time,
        status: "pending: the clinic will call to confirm",
      })),
    };
  }

  /**
   * Find open start times for a service, without changing the page.
   *
   * :param args: serviceId, date and optionally days.
   * :return: The open times per day, or a refusal.
   */
  findSlots(args) {
    return this.store.findSlots(args);
  }

  /**
   * Put a service, date and time into the page's appointment form. Sends nothing.
   *
   * :param args: Any of serviceId, date and time.
   * :return: The form's values and the check of that slot, or a refusal.
   */
  fillAppointmentForm(args) {
    if (args.serviceId !== undefined && !ClinicStore.service(args.serviceId)) {
      return { ok: false, reason: `There is no service "${args.serviceId}".`, field: "serviceId" };
    }
    if (args.date !== undefined && !Dates.isDate(args.date)) {
      return { ok: false, reason: "Give the date as YYYY-MM-DD.", field: "date" };
    }
    Object.assign(this.draft, Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined)));
    const complete = this.draft.serviceId && this.draft.date && this.draft.time;
    const check = complete ? this.store.checkSlot(this.draft) : null;
    if (hasPage()) {
      this.writeForm(true);
      this.showCheck(check);
    }
    return { ok: true, appointmentForm: { ...this.draft }, slot: check, note: "The appointment form on the page now shows this. Nothing was sent." };
  }

  /**
   * Check an appointment request with the site's rules, without saving anything.
   *
   * :param args: The request.
   * :return: {ok: true, ...} or a refusal.
   */
  checkAppointmentRequest(args) {
    return this.store.checkRequest(args);
  }

  /**
   * Save an appointment request and show its receipt on the page.
   *
   * :param args: The request.
   * :param via: "page" or "assistant".
   * :return: The receipt, or a refusal that changes nothing.
   */
  requestAppointment(args, via) {
    const receipt = this.store.submitRequest(args, via);
    if (hasPage()) {
      this.showReceipt(receipt);
      if (receipt.ok) {
        this.drawOverview();
        this.drawRequests();
        this.fillTimes();
      }
    }
    return receipt;
  }

  // ---------- Page drawing ----------

  /**
   * Fill the service drop-down from the data.
   */
  fillServiceSelect() {
    const select = document.querySelector("#f-service");
    for (const service of ClinicData.SERVICES) {
      const option = document.createElement("option");
      option.value = service.id;
      option.dataset.en = `${service.name.en} (${service.minutes} min)`;
      option.dataset.ar = `${service.name.ar} (${service.minutes} دقيقة)`;
      select.append(option);
    }
    this.labelOptions();
    document.addEventListener("langchange", this.labelOptions.bind(this));
  }

  /**
   * Show option labels in the page's language.
   */
  labelOptions() {
    const lang = Lang.current();
    for (const option of document.querySelectorAll("#appt-form option[data-en]")) {
      option.textContent = option.dataset[lang];
    }
  }

  /**
   * Draw the service cards.
   */
  drawServices() {
    document.querySelector("#services-grid").replaceChildren(...ClinicData.SERVICES.map((service) => {
      const price = ClinicStore.priceText(service);
      return h("article", { className: "card" },
        h("div", { className: "ic", attrs: { "aria-hidden": "true" } }, ClinicPage.toothIcon()),
        pair(service.name, "h3"),
        pair(service.about, "p"),
        h("p", { className: "price" }, bi(price.en, price.ar)),
        h("p", { className: "meta" }, bi(`${service.minutes} minutes`, `${service.minutes} دقيقة`)));
    }));
  }

  /**
   * Draw the next days' free slots. A click on a day puts it in the form.
   */
  drawOverview() {
    const days = this.store.overview(ClinicPage.OVERVIEW_DAYS);
    const head = h("tr", {}, h("th", { scope: "col" }, bi("Day", "اليوم")),
      ...days.map((day) => h("th", { scope: "col" }, bi(Dates.short(day.date, "en"), Dates.short(day.date, "ar")))));
    const row = h("tr", {}, h("th", { scope: "row" }, bi("Free 30-min slots", "فترات متاحة (30 دقيقة)")),
      ...days.map((day) => h("td", { className: day.open ? (day.free ? "free" : "full") : "closed" },
        day.open
          ? h("button", { type: "button", className: "linklike", dataset: { day: day.date }, title: day.date, style: "border:0;background:none;cursor:pointer;font:inherit" },
            h("span", { className: "n" }, String(day.free)))
          : bi("closed", "مغلق"))));
    document.querySelector("#overview").replaceChildren(h("table", { className: "cal" }, h("thead", {}, head), h("tbody", {}, row)));
  }

  /**
   * Draw the requests made in this browser.
   */
  drawRequests() {
    const list = document.querySelector("#requests");
    const requests = this.store.requests();
    if (!requests.length) {
      list.replaceChildren(h("li", { className: "empty" }, bi("No requests from this browser yet.", "لا توجد طلبات من هذا المتصفح بعد.")));
      return;
    }
    list.replaceChildren(...requests.map((request) => {
      const service = ClinicStore.service(request.serviceId);
      const date = Dates.describe(request.date);
      return h("li", {},
        h("span", {}, h("span", { className: "code" }, request.code), " · ", bi("waiting for the clinic's call", "في انتظار اتصال العيادة")),
        h("b", {}, pair(service.name)),
        h("span", {}, bi(`${date.en} at ${request.time}`, `${date.ar} الساعة ${request.time}`)),
        h("span", {}, h("button", { type: "button", className: "btn s", dataset: { withdraw: request.code } }, bi("Withdraw request", "سحب الطلب"))));
    }));
  }

  /**
   * Fill the time drop-down with the open times for the chosen service and date.
   */
  fillTimes() {
    const select = this.form.elements.time;
    const keep = this.draft.time;
    const options = [h("option", { value: "", dataset: { en: "Choose a time", ar: "اختر الوقت" } })];
    let reason = null;
    if (this.draft.serviceId && this.draft.date) {
      const open = this.store.openTimes(this.draft.serviceId, this.draft.date);
      if (open.ok) {
        for (const time of open.times) {
          options.push(h("option", { value: time, dataset: { en: time, ar: time } }));
        }
        if (!open.times.length) {
          reason = { en: "No open times that day for this service. Try another day.", ar: "لا توجد أوقات متاحة في هذا اليوم لهذه الخدمة. جرّب يوماً آخر." };
        }
      } else {
        reason = { en: open.reason, ar: open.reasonAr };
      }
    }
    // A time the assistant chose that is no longer open stays visible, so the check says why.
    if (keep && !options.some((option) => option.value === keep)) {
      options.push(h("option", { value: keep, dataset: { en: `${keep} (not open)`, ar: `${keep} (غير متاح)` } }));
    }
    select.replaceChildren(...options);
    select.value = keep || "";
    this.labelOptions();
    if (reason) {
      this.result.replaceChildren(notice("bad", bi(reason.en, reason.ar)));
    }
  }

  /**
   * Show a slot check under the form.
   *
   * :param check: The store's check, or null to clear.
   */
  showCheck(check) {
    if (!check) {
      return;
    }
    if (!check.ok) {
      this.result.replaceChildren(notice("bad", bi(check.reason, check.reasonAr || check.reason)));
      return;
    }
    this.result.replaceChildren(notice("info",
      h("b", {}, bi("This time is open", "هذا الوقت متاح"), " — ", pair(check.service)),
      h("div", { className: "quote-lines" },
        h("span", {}, bi(`${check.date.en} at ${check.time} (${check.minutes} min)`, `${check.date.ar} الساعة ${check.time} (${check.minutes} دقيقة)`)),
        h("span", { className: "total" }, bi(check.price.en, check.price.ar)))));
  }

  /**
   * Show a request's receipt, or the site's refusal.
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
        pair(receipt.service),
        h("span", {}, bi(`${receipt.date.en} at ${receipt.time}`, `${receipt.date.ar} الساعة ${receipt.time}`)),
        h("span", { className: "total" }, bi(receipt.price.en, receipt.price.ar)),
        bi(receipt.status, receipt.statusAr))));
  }

  // ---------- The page's own controls ----------

  /**
   * Keep the draft in step with the form, and refresh the open times.
   *
   * :param event: A change in the form.
   */
  onFormChange(event) {
    const elements = this.form.elements;
    this.draft = { serviceId: elements.serviceId.value, date: elements.date.value, time: elements.time.value };
    if (event.target.name === "serviceId" || event.target.name === "date") {
      this.result.replaceChildren();
      this.fillTimes();
    } else if (event.target.name === "time" && this.draft.time) {
      this.showCheck(this.store.checkSlot(this.draft));
    }
  }

  /**
   * Show the draft in the form. The assistant's changes flash, so the visitor sees them.
   *
   * :param flash: True to highlight the form.
   */
  writeForm(flash) {
    const elements = this.form.elements;
    elements.serviceId.value = this.draft.serviceId || "";
    elements.date.value = this.draft.date || "";
    this.fillTimes();
    if (flash) {
      this.form.classList.remove("filled-by-agent");
      void this.form.offsetWidth;
      this.form.classList.add("filled-by-agent");
    }
  }

  /**
   * "Send appointment request": the same operation the assistant uses.
   *
   * :param event: The submit event.
   */
  onSubmit(event) {
    event.preventDefault();
    const elements = this.form.elements;
    const receipt = this.requestAppointment({
      serviceId: elements.serviceId.value,
      date: elements.date.value,
      time: elements.time.value,
      name: elements.name.value,
      phone: elements.phone.value,
      notes: elements.notes.value,
    }, "page");
    if (receipt.ok) {
      elements.notes.value = "";
    } else if (receipt.field && elements[receipt.field]) {
      elements[receipt.field].focus();
    }
  }

  /**
   * Put a day from the overview into the form.
   *
   * :param event: A click in the overview.
   */
  onPickDay(event) {
    const button = event.target.closest("[data-day]");
    if (!button) {
      return;
    }
    this.draft.date = button.dataset.day;
    this.draft.time = "";
    this.writeForm(false);
    this.form.elements.date.focus();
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
    this.drawOverview();
    this.fillTimes();
  }

  /**
   * The tooth icon used on the cards.
   *
   * :return: An SVG element.
   */
  static toothIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M12 3c-2-1.3-5-1.3-6.5.5S4 8 5 11c.7 2 1 4 1.3 6.5.3 2 1 3.5 2 3.5s1.4-1.4 1.7-3.2c.3-1.6.8-2.8 2-2.8s1.7 1.2 2 2.8c.3 1.8.7 3.2 1.7 3.2s1.7-1.5 2-3.5C18 15 18.3 13 19 11c1-3 1-5.7-.5-7.5S14 1.7 12 3z");
    svg.append(path);
    return svg;
  }
}

/**
 * Holds the one page object.
 */
export class App {
  static page = new ClinicPage(new ClinicStore());
}

if (hasPage()) {
  App.page.start();
}
