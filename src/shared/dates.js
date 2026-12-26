// Date helpers shared by the three sites. Dates are plain "YYYY-MM-DD" strings in the
// visitor's own calendar, so a stay or an appointment never shifts with time zones.

/**
 * Works with calendar dates as "YYYY-MM-DD" strings.
 *
 * The AI model has no clock, so every read action returns today's date, worked out
 * here each time it is read, never once when the page loads.
 */
export class Dates {
  /**
   * A fixed "today" for tests, or null to use the visitor's clock.
   */
  static fixedToday = null;

  /**
   * Pin today's date, for tests.
   *
   * :param iso: The date as YYYY-MM-DD, or null to use the clock again.
   */
  static setToday(iso) {
    Dates.fixedToday = iso;
  }

  /**
   * Give today's date in the visitor's time zone.
   *
   * :return: Today as YYYY-MM-DD.
   */
  static today() {
    if (Dates.fixedToday) {
      return Dates.fixedToday;
    }
    const now = new Date();
    return Dates.format(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  /**
   * Write a date as YYYY-MM-DD.
   *
   * :param year: The year.
   * :param month: The month, 1 to 12.
   * :param day: The day of the month.
   * :return: The date string.
   */
  static format(year, month, day) {
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  /**
   * Tell whether a string is a real calendar date written as YYYY-MM-DD.
   *
   * :param iso: The string.
   * :return: True for a real date such as 2027-02-28, false for 2027-02-30 or "soon".
   */
  static isDate(iso) {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      return false;
    }
    const [year, month, day] = iso.split("-").map(Number);
    const time = new Date(Date.UTC(year, month - 1, day));
    return time.getUTCFullYear() === year && time.getUTCMonth() === month - 1 && time.getUTCDate() === day;
  }

  /**
   * Turn a date into a UTC timestamp at midnight, for day arithmetic.
   *
   * :param iso: The date as YYYY-MM-DD.
   * :return: Milliseconds since 1970 at UTC midnight of that date.
   */
  static utc(iso) {
    const [year, month, day] = iso.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  }

  /**
   * Add days to a date.
   *
   * :param iso: The date as YYYY-MM-DD.
   * :param days: How many days to add; negative goes back.
   * :return: The new date as YYYY-MM-DD.
   */
  static addDays(iso, days) {
    const time = new Date(Dates.utc(iso) + days * 86400000);
    return Dates.format(time.getUTCFullYear(), time.getUTCMonth() + 1, time.getUTCDate());
  }

  /**
   * Count the days from one date to another.
   *
   * :param from: The first date.
   * :param to: The second date.
   * :return: The number of days, negative when "to" comes first.
   */
  static daysBetween(from, to) {
    return Math.round((Dates.utc(to) - Dates.utc(from)) / 86400000);
  }

  /**
   * Give the weekday of a date.
   *
   * :param iso: The date as YYYY-MM-DD.
   * :return: 0 for Sunday through 6 for Saturday.
   */
  static weekday(iso) {
    return new Date(Dates.utc(iso)).getUTCDay();
  }

  /**
   * Describe a date for people and for the model, in English and Arabic.
   *
   * :param iso: The date as YYYY-MM-DD.
   * :return: The date, its English and Arabic forms and its English weekday.
   */
  static describe(iso) {
    const time = new Date(Dates.utc(iso));
    const options = { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" };
    return {
      date: iso,
      en: new Intl.DateTimeFormat("en-GB", options).format(time),
      ar: new Intl.DateTimeFormat("ar-EG", { ...options, weekday: "long", month: "long" }).format(time),
    };
  }

  /**
   * A short label for a calendar cell, such as "Tue 12".
   *
   * :param iso: The date as YYYY-MM-DD.
   * :param lang: "en" or "ar".
   * :return: The label.
   */
  static short(iso, lang) {
    const time = new Date(Dates.utc(iso));
    const locale = lang === "ar" ? "ar-EG" : "en-GB";
    return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", timeZone: "UTC" }).format(time);
  }
}

/**
 * A small, stable hash, so the demo's "already booked" pattern is the same for every
 * visitor and every reload.
 *
 * :param text: Any text.
 * :return: A number from 0 to 99.
 */
export function stablePercent(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 100;
}
