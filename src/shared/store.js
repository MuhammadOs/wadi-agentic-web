// A list of records kept in this browser's localStorage, with an in-memory fallback for
// Node tests and for browsers that block storage. Nothing here leaves the browser.

/**
 * Keeps a JSON list under one localStorage key.
 */
export class JsonStore {
  /**
   * :param key: The localStorage key.
   */
  constructor(key) {
    this.key = key;
    this.memory = [];
  }

  /**
   * Give the storage area, or null when there is none or it is blocked.
   *
   * :return: localStorage, or null.
   */
  area() {
    try {
      if (typeof localStorage !== "undefined" && localStorage) {
        return localStorage;
      }
    } catch {
      // Storage blocked, such as in a sandboxed frame.
    }
    return null;
  }

  /**
   * Read the list.
   *
   * :return: A copy of the stored records, oldest first.
   */
  read() {
    const area = this.area();
    if (area) {
      try {
        const parsed = JSON.parse(area.getItem(this.key) || "[]");
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return structuredClone(this.memory);
  }

  /**
   * Replace the list.
   *
   * :param records: The new records.
   */
  write(records) {
    this.memory = structuredClone(records);
    const area = this.area();
    if (area) {
      try {
        area.setItem(this.key, JSON.stringify(records));
      } catch {
        // Full or blocked storage keeps the in-memory copy only.
      }
    }
  }
}

/**
 * Make a short reference code, such as "YS-7KQ2", that is not already in a list.
 *
 * :param prefix: The site's prefix.
 * :param taken: Codes already used.
 * :return: The new code.
 */
export function newCode(prefix, taken) {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    let code = `${prefix}-`;
    for (let index = 0; index < 4; index += 1) {
      code += letters[Math.floor(Math.random() * letters.length)];
    }
    if (!taken.includes(code)) {
      return code;
    }
  }
}
