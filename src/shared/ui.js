// Small DOM helpers shared by the pages. They build elements with textContent only,
// never HTML strings, so no page text is ever parsed as markup.
import { Lang } from "./lang.js";

/**
 * Make an element.
 *
 * :param tag: The tag name.
 * :param props: Properties to set, such as className or textContent; "dataset" and
 *   "attrs" objects set data- and other attributes.
 * :param children: Child nodes or strings.
 * :return: The element.
 */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "dataset") {
      Object.assign(element.dataset, value);
    } else if (key === "attrs") {
      for (const [name, attr] of Object.entries(value)) {
        element.setAttribute(name, attr);
      }
    } else {
      element[key] = value;
    }
  }
  for (const child of children.flat()) {
    if (child !== null && child !== undefined && child !== false) {
      element.append(child);
    }
  }
  return element;
}

/**
 * Text in both languages.
 *
 * :param en: English.
 * :param ar: Arabic.
 * :param tag: The wrapper's tag.
 * :return: The element.
 */
export function bi(en, ar, tag = "span") {
  return Lang.el(tag, en, ar);
}

/**
 * Text from a {en, ar} object.
 *
 * :param pair: The object.
 * :param tag: The wrapper's tag.
 * :return: The element.
 */
export function pair(pair, tag = "span") {
  return Lang.el(tag, pair.en, pair.ar);
}

/**
 * A boxed message, such as a refusal or a receipt.
 *
 * :param kind: "ok", "bad" or "info".
 * :param children: The content.
 * :return: The element.
 */
export function notice(kind, ...children) {
  return h("div", { className: `notice ${kind}`, attrs: { role: kind === "bad" ? "alert" : "status" } }, ...children);
}

/**
 * Tell whether there is a page to draw on (false in Node tests).
 *
 * :return: True in a browser.
 */
export function hasPage() {
  return typeof document !== "undefined" && typeof document.createElement === "function" && typeof window !== "undefined";
}
