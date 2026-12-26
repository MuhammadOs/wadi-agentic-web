// A write that a site shares with other agent sites, such as a booking request. Adapted
// from the agentify-website skill's templates/bridge/write-window.js (Apache-2.0,
// cognizant-ai-labs/agentic-web), made generic and bilingual.
//
// A partner's write runs in a window on this site that the visitor sees, not in the
// partner's page. The window shows what will happen and a form for the visitor's own
// details. The calling assistant gets back only a reference and what was done, never
// what the visitor typed.

/**
 * Builds a shared write from a site's config.
 */
export class WriteWindow {
  /**
   * :param config: name, description, callers, inputSchema, siteName, title, confirm,
   *   fields, styles, check(args), summary(args), detailErrors(args, details),
   *   submit(args, details), result(done).
   */
  constructor(config) {
    this.config = config;
  }

  /**
   * The action definition for bridge-actions.js.
   *
   * :return: The definition.
   */
  definition() {
    return {
      name: this.config.name,
      description: this.config.description,
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: this.config.callers,
      confirmsInWindow: true,
      inputSchema: this.config.inputSchema,
      execute: this.start.bind(this),
    };
  }

  /**
   * Check the request with the site's rules, then ask the visitor in this window.
   *
   * :param args: The validated request.
   * :param context: The bridge's call details, with the calling site's origin.
   * :return: A refusal now, or a promise of the result or the visitor's cancel.
   */
  start(args, context) {
    const problem = this.config.check(args);
    if (!problem.ok) {
      return { ok: false, reason: problem.reason };
    }
    const state = { request: args, caller: WriteWindow.hostOf(context?.callerOrigin), done: false };
    return new Promise(this.showForm.bind(this, state));
  }

  /**
   * The window's language: the visitor's choice on this site, else the browser's.
   *
   * :return: "ar" or "en".
   */
  static language() {
    try {
      const saved = localStorage.getItem("agentify.lang");
      if (saved === "ar" || saved === "en") {
        return saved;
      }
    } catch {
      // Storage blocked.
    }
    return (navigator.language || "").toLowerCase().startsWith("ar") ? "ar" : "en";
  }

  /**
   * Show what will happen and the details form, and wait for the visitor.
   *
   * :param state: The request, the caller and whether the form is done.
   * :param resolve: Resolves the action with its result.
   */
  showForm(state, resolve) {
    state.resolve = resolve;
    const lang = WriteWindow.language();
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = this.config.siteName[lang];
    for (const href of this.config.styles) {
      const sheet = document.createElement("link");
      sheet.rel = "stylesheet";
      sheet.href = href;
      document.head.append(sheet);
    }
    const header = WriteWindow.el("header", "", "site");
    const headerWrap = WriteWindow.el("div", "", "wrap");
    headerWrap.append(WriteWindow.bi("span", this.config.siteName, "brand"));
    header.append(headerWrap);
    const main = WriteWindow.el("main", "", "wrap write-window");
    main.style.padding = "24px 16px";
    main.style.display = "grid";
    main.style.gap = "16px";
    main.style.maxWidth = "640px";
    const intro = WriteWindow.el("section", "");
    intro.append(
      WriteWindow.bi("h1", this.config.title),
      WriteWindow.bi("p", {
        en: `The assistant on ${state.caller} asked us to do this for you. Type your details here, not in the chat. When you confirm, its chat gets only the reference and what was done, not your details.`,
        ar: `طلب منا المساعد على ${state.caller} القيام بهذا نيابةً عنك. اكتب بياناتك هنا وليس في المحادثة. عند التأكيد، تحصل المحادثة على رقم الطلب وما تم فقط، وليس بياناتك.`,
      }, "lead"),
    );
    const summary = WriteWindow.el("section", "", "panel");
    summary.setAttribute("aria-label", lang === "ar" ? "ما الذي تؤكده" : "What you are confirming");
    for (const line of this.config.summary(state.request)) {
      summary.append(WriteWindow.bi("p", line));
    }
    main.append(intro, summary, this.form(state, main, lang));
    document.body.append(header, main);
    state.form.elements[this.config.fields[0].name].focus();
  }

  /**
   * Make the details form, with the confirm button and Cancel.
   *
   * :param state: The window's state. The form and its error lines are stored on it.
   * :param box: The window's content, replaced once the visitor confirms or cancels.
   * :param lang: The window's language.
   * :return: The form.
   */
  form(state, box, lang) {
    const form = WriteWindow.el("form", "", "panel");
    form.noValidate = true;
    state.form = form;
    state.messages = { request: WriteWindow.message("request") };
    state.messages.request.setAttribute("role", "alert");
    const fieldset = document.createElement("fieldset");
    fieldset.style.border = "0";
    fieldset.style.padding = "0";
    fieldset.style.display = "grid";
    fieldset.style.gap = "12px";
    fieldset.append(WriteWindow.bi("legend", { en: "Your details", ar: "بياناتك" }));
    for (const field of this.config.fields) {
      const id = `write-${field.name}`;
      const label = WriteWindow.bi("label", field.label);
      label.htmlFor = id;
      const input = document.createElement("input");
      input.id = id;
      input.name = field.name;
      input.type = field.type;
      input.autocomplete = field.autocomplete;
      input.maxLength = field.maxLength;
      input.required = field.required !== false;
      if (field.dir) {
        input.dir = field.dir;
      }
      state.messages[field.name] = WriteWindow.message(field.name);
      input.setAttribute("aria-describedby", state.messages[field.name].id);
      label.append(input);
      fieldset.append(label, state.messages[field.name]);
    }
    const confirmButton = WriteWindow.el("button", this.config.confirm[lang], "btn p");
    confirmButton.type = "submit";
    const cancelButton = WriteWindow.el("button", lang === "ar" ? "إلغاء" : "Cancel", "btn o");
    cancelButton.type = "button";
    const actions = WriteWindow.el("div", "", "form-actions");
    actions.append(confirmButton, cancelButton);
    form.append(state.messages.request, fieldset, actions);
    form.addEventListener("submit", this.submit.bind(this, state, box, lang));
    cancelButton.addEventListener("click", this.cancel.bind(this, state, box, lang));
    return form;
  }

  /**
   * Check the details with the site's rules, and make the change when they pass.
   *
   * :param state: The window's state.
   * :param box: The window's content.
   * :param lang: The window's language.
   * :param event: The submit event.
   */
  submit(state, box, lang, event) {
    event.preventDefault();
    if (state.done) {
      return;
    }
    const details = {};
    for (const field of this.config.fields) {
      details[field.name] = state.form.elements[field.name].value;
    }
    const errors = this.config.detailErrors(state.request, details);
    let first = null;
    for (const name of Object.keys(state.messages)) {
      const text = errors[name] ? errors[name][lang] : "";
      state.messages[name].textContent = text;
      state.messages[name].hidden = !text;
      const input = state.form.elements[name];
      if (input) {
        input.setAttribute("aria-invalid", text ? "true" : "false");
        if (text && !first) {
          first = input;
        }
      }
    }
    if (Object.keys(errors).length) {
      first?.focus();
      return;
    }
    const done = this.config.submit(state.request, details);
    if (!done.ok) {
      state.messages.request.textContent = lang === "ar" ? done.reasonAr || done.reason : done.reason;
      state.messages.request.hidden = false;
      return;
    }
    state.done = true;
    const confirmation = WriteWindow.el("section", "", "notice ok");
    confirmation.append(
      WriteWindow.bi("h2", { en: "Request sent", ar: "تم إرسال الطلب" }),
      WriteWindow.bi("p", { en: `Your reference is ${done.code}.`, ar: `رقم طلبك ${done.code}.` }),
      WriteWindow.bi("p", { en: `This window closes now. The chat on ${state.caller} shows the reference too.`, ar: `تُغلق هذه النافذة الآن. تعرض المحادثة على ${state.caller} رقم الطلب أيضاً.` }),
    );
    box.replaceChildren(confirmation);
    state.resolve(this.config.result(done));
  }

  /**
   * End the action without a change, after the visitor clicks Cancel.
   *
   * :param state: The window's state.
   * :param box: The window's content.
   */
  cancel(state, box) {
    if (state.done) {
      return;
    }
    state.done = true;
    const notice = WriteWindow.el("section", "", "notice info");
    notice.append(
      WriteWindow.bi("h2", { en: "Cancelled", ar: "تم الإلغاء" }),
      WriteWindow.bi("p", { en: `Nothing was sent. This window closes now, and the chat on ${state.caller} carries on.`, ar: `لم يُرسل شيء. تُغلق هذه النافذة الآن، وتستمر المحادثة على ${state.caller}.` }),
    );
    box.replaceChildren(notice);
    state.resolve({ ok: false, reason: "The visitor cancelled in this site's window. Nothing was sent." });
  }

  /**
   * The host of the calling site, for the window's text.
   *
   * :param origin: The caller's origin.
   * :return: The host, or "another site".
   */
  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  /**
   * Make an element with text and a class.
   *
   * :param tag: The tag.
   * :param text: The text.
   * :param className: The class, or "".
   * :return: The element.
   */
  static el(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  /**
   * Make an element with a text in both languages.
   *
   * :param tag: The tag.
   * :param pair: {en, ar}.
   * :param className: The class, or "".
   * :return: The element.
   */
  static bi(tag, pair, className = "") {
    const element = WriteWindow.el(tag, "", className);
    for (const lang of ["en", "ar"]) {
      const span = document.createElement("span");
      span.dataset.l = lang;
      span.lang = lang;
      span.textContent = pair[lang];
      element.append(span);
    }
    return element;
  }

  /**
   * A hidden error line for one field.
   *
   * :param name: The field's name.
   * :return: The element.
   */
  static message(name) {
    const line = WriteWindow.el("p", "", "field-error");
    line.id = `write-${name}-error`;
    line.hidden = true;
    return line;
  }
}
