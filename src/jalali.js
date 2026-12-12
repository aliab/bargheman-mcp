// Solar Hijri (Jalali) dates, which the Bargheman API uses as "YYYY/MM/DD". Uses the built-in ICU calendar.
const fmt = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Tehran",
});

export function toJalali(date = new Date()) {
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}/${parts.month}/${parts.day}`;
}

export function jalaliTodayPlus(days = 0) {
  return toJalali(new Date(Date.now() + days * 86400000));
}

export function gregorianToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date());
}

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Normalise user input like "۱۴۰۵-۹-۲۱" to "1405/09/21". Returns input unchanged if it does not look like a date. */
export function normalizeJalali(input) {
  if (input == null) return input;
  const ascii = String(input).replace(/[۰-۹٠-٩]/g, (d) => {
    const i = PERSIAN_DIGITS.indexOf(d);
    return String(i >= 0 ? i : ARABIC_DIGITS.indexOf(d));
  });
  const m = ascii.trim().match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (!m) return ascii.trim();
  return `${m[1]}/${m[2].padStart(2, "0")}/${m[3].padStart(2, "0")}`;
}

export function currentJalaliYear() {
  return toJalali().slice(0, 4);
}
