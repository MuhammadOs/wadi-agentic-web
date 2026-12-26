// English and Arabic on one page. Every text has both languages in the markup, marked
// data-l="en" or data-l="ar", and the stylesheet shows the one that matches <html lang>.
// Switching language never reloads the page, so the chat keeps its messages.

/**
 * Switches the page between English (left to right) and Arabic (right to left).
 */
export class Lang {
  static KEY = "agentify.lang";

  /**
   * The page's current language.
   *
   * :return: "ar" or "en".
   */
  static current() {
    if (typeof document === "undefined") {
      return "en";
    }
    return document.documentElement.lang === "ar" ? "ar" : "en";
  }

  /**
   * Wire the language buttons. lang-boot.js has already set the language.
   */
  static init() {
    for (const button of document.querySelectorAll("[data-lang-switch]")) {
      button.addEventListener("click", Lang.toggle);
    }
    Lang.apply(Lang.current());
  }

  /**
   * Switch to the other language.
   */
  static toggle() {
    Lang.apply(Lang.current() === "ar" ? "en" : "ar");
  }

  /**
   * Show the page in one language and remember the choice.
   *
   * :param lang: "ar" or "en".
   */
  static apply(lang) {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === "ar" ? "rtl" : "ltr";
    try {
      localStorage.setItem(Lang.KEY, lang);
    } catch {
      // Storage blocked: the choice lasts for this page only.
    }
    for (const button of document.querySelectorAll("[data-lang-switch]")) {
      button.setAttribute("aria-label", lang === "ar" ? "Switch to English" : "التبديل إلى العربية");
    }
    document.dispatchEvent(new CustomEvent("langchange", { detail: { lang: lang } }));
  }

  /**
   * Make an element that holds a text in both languages.
   *
   * :param tag: The tag of the wrapper, such as "span" or "p".
   * :param en: The English text.
   * :param ar: The Arabic text.
   * :param className: An optional class for the wrapper.
   * :return: The element.
   */
  static el(tag, en, ar, className = "") {
    const wrapper = document.createElement(tag);
    if (className) {
      wrapper.className = className;
    }
    wrapper.append(Lang.span(en, "en"), Lang.span(ar, "ar"));
    return wrapper;
  }

  /**
   * Make a span in one language.
   *
   * :param text: The text.
   * :param lang: "en" or "ar".
   * :return: The span.
   */
  static span(text, lang) {
    const span = document.createElement("span");
    span.dataset.l = lang;
    span.lang = lang;
    span.textContent = text;
    return span;
  }
}
