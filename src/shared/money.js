// Amounts as the page shows them, in English and Arabic.

/**
 * Format an amount in Egyptian pounds.
 *
 * :param amount: Whole pounds.
 * :return: The English and Arabic forms, such as "EGP 1,650" and "١٬٦٥٠ ج.م.".
 */
export function money(amount) {
  return {
    amount: amount,
    en: `EGP ${new Intl.NumberFormat("en-US").format(amount)}`,
    ar: `${new Intl.NumberFormat("ar-EG").format(amount)} ج.م.`,
  };
}

/**
 * A refusal in both languages, in the shape every site operation returns.
 *
 * :param field: The input that caused it, or "" for none.
 * :param en: The reason in English.
 * :param ar: The reason in Arabic.
 * :return: {ok: false, reason, reasonAr, field}.
 */
export function refuse(field, en, ar) {
  return { ok: false, reason: en, reasonAr: ar, field: field };
}
