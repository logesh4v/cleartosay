// Number-word, date, weekday and money parsing. Pure code, no model.

import type { DatePart } from "./types.ts";

const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90,
};
const SCALES: Record<string, number> = {
  hundred: 100, thousand: 1000, lakh: 100000, crore: 10000000,
  million: 1000000, billion: 1000000000,
};
// Words with no fixed value => the clause is RELATIVE (HOLD, never parsed).
const RELATIVE_WORDS = new Set([
  "half", "third", "quarter", "double", "twice", "triple", "several",
  "dozens", "hundreds", "thousands", "lakhs", "crores", "millions",
]);

export interface NumberParse {
  value: number | null;
  relative: boolean;
  malformed?: boolean; // a number-shaped token with invalid structure (bad comma grouping)
}

// Parse a number from a surface string: digits (with , grouping) or number words.
// "a dozen" => 12, "half dozen" => 6. Relative words => relative:true, value null.
// Invalid comma grouping ("8,0") => malformed:true (never silently normalised).
export function parseNumber(surface: string): NumberParse {
  const s = surface.trim().toLowerCase();
  if (!s) return { value: null, relative: false };

  // A comma-bearing token must be valid thousands grouping: 1-3 digits then
  // groups of exactly 3. "8,0" is a malformed number, not 80 (REDTEAM A50).
  if (/,/.test(s) && /\d/.test(s)) {
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return { value: Number(s.replace(/,/g, "")), relative: false };
    return { value: null, relative: false, malformed: true };
  }

  // plain digits or decimal (decimals preserved; "1.5" stays 1.5, never 15)
  const spaceless = s.replace(/\s/g, "");
  if (/^\d+(\.\d+)?$/.test(spaceless)) return { value: Number(spaceless), relative: false };

  const words = s.split(/[\s-]+/).filter(Boolean);
  if (words.some((w) => RELATIVE_WORDS.has(w))) return { value: null, relative: true };

  // dozen handling
  if (words.includes("dozen")) {
    if (words.includes("half")) return { value: 6, relative: false };
    const mult = words.find((w) => ONES[w] !== undefined);
    return { value: (mult ? ONES[mult] : 1) * 12, relative: false };
  }

  let total = 0;
  let current = 0;
  let sawNumber = false;
  for (const w of words) {
    if (w === "a" || w === "an") continue;
    if (w === "and") continue;
    if (ONES[w] !== undefined) { current += ONES[w]; sawNumber = true; }
    else if (TENS[w] !== undefined) { current += TENS[w]; sawNumber = true; }
    else if (SCALES[w] !== undefined) {
      const scale = SCALES[w];
      if (scale >= 1000) { total += (current || 1) * scale; current = 0; }
      else { current = (current || 1) * scale; }
      sawNumber = true;
    } else {
      return { value: null, relative: false }; // an unknown token: not a pure number
    }
  }
  if (!sawNumber) return { value: null, relative: false };
  return { value: total + current, relative: false };
}

const MONTHS: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9,
  oct: 10, nov: 11, dec: 12,
};
const WEEKDAYS: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5,
  saturday: 6,
};

// Zeller-free weekday via JS Date (UTC, no tz drift) for a full y/m/d.
export function weekdayOf(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export interface DateParse {
  date: DatePart | null;
  weekdayMismatch: boolean; // stated weekday disagrees with the full date
  relative: boolean; // "next Friday", "tomorrow" => HOLD
  invalid: boolean; // impossible calendar date or clock time => HOLD
}

const RELATIVE_DATE = /\b(next|last|tomorrow|yesterday|today)\b/;
// Recognised time-zone labels. A stated zone is a compared slot (REDTEAM A13, A20).
const TZ = /\b(ist|utc|gmt|bst|pst|pdt|est|edt|cst|cdt|mst|mdt|cet|cest|jst|aest)\b/;

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month === 2 && (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) return 29;
  return lengths[month - 1] ?? 31;
}

// Numeric-date order for "dd/mm/yyyy" vs "mm/dd/yyyy". Fixed per team setting;
// the default is day-first (DMY) to match the written "13 March 2027" style.
export type DateOrder = "DMY" | "MDY";

// Parse a date/time surface. Handles "13 March 2027", "March 13, 2027",
// "Friday 13 March 2027", "13 March 2027, 9:30", "6 PM", "18:00", "6 PM IST",
// ISO "2027-03-13", numeric "03/04/2027", seconds "09:30:59", day ranges
// "13-14 March 2027". Impossible calendar/clock values => invalid (HOLD).
export function parseDate(surface: string, order: DateOrder = "DMY"): DateParse {
  const raw = surface.trim();
  const s = raw.toLowerCase();
  const none = { date: null, weekdayMismatch: false, relative: false, invalid: false };
  if (!s) return none;
  if (RELATIVE_DATE.test(s)) return { ...none, relative: true };

  const d: DatePart = {};
  let statedWeekday: number | undefined;
  let hasMonthWord = false;

  // ISO yyyy-mm-dd (parse first so its hyphens are not read as a day range)
  const iso = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  // numeric d/m/y or m/d/y
  const slash = s.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  if (iso) {
    d.year = Number(iso[1]); d.month = Number(iso[2]); d.day = Number(iso[3]);
  } else if (slash) {
    const a = Number(slash[1]), b = Number(slash[2]);
    d.day = order === "DMY" ? a : b;
    d.month = order === "DMY" ? b : a;
    let y = Number(slash[3]);
    d.year = y < 100 ? 2000 + y : y;
  } else {
    // weekday word
    for (const [w, n] of Object.entries(WEEKDAYS)) {
      if (new RegExp(`\\b${w}\\b`).test(s)) { statedWeekday = n; d.weekday = n; }
    }
    // month word
    let month: number | undefined;
    for (const [w, n] of Object.entries(MONTHS)) {
      if (w === "may" && !/\bmay\b/.test(s)) continue;
      if (new RegExp(`\\b${w}\\b`).test(s)) { month = n; break; }
    }
    if (month) { d.month = month; hasMonthWord = true; }
    const year = s.match(/\b(19|20)\d{2}\b/);
    if (year) d.year = Number(year[0]);
    // day range "13-14" (only when a month word anchors it as a date)
    const dayRange = hasMonthWord ? s.match(/\b(\d{1,2})\s*-\s*(\d{1,2})\b/) : null;
    if (dayRange) {
      d.day = Number(dayRange[1]); d.dayHigh = Number(dayRange[2]);
    } else {
      const dayMatch = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/);
      if (dayMatch) d.day = Number(dayMatch[1]);
    }
  }

  // time: seconds "09:30:59", "9:30", "18:00", "6 pm"
  const hms = s.match(/\b(\d{1,2}):(\d{2}):(\d{2})\b/);
  const hm = s.match(/\b(\d{1,2}):(\d{2})\b/);
  if (hms) { d.hour = Number(hms[1]); d.minute = Number(hms[2]); d.second = Number(hms[3]); }
  else if (hm) { d.hour = Number(hm[1]); d.minute = Number(hm[2]); }
  const ampm = s.match(/\b(\d{1,2})\s*(am|pm)\b/);
  if (ampm) {
    let h = Number(ampm[1]) % 12;
    if (ampm[2] === "pm") h += 12;
    d.hour = h;
    if (d.minute === undefined) d.minute = 0;
    // a bare "6 PM" day digit is a time, not a day-of-month
    if (d.day === Number(ampm[1]) && !hasMonthWord && d.year === undefined) delete d.day;
  }
  const tz = s.match(TZ);
  if (tz) d.tz = tz[1].toUpperCase();

  // calendar / clock validity
  let invalid = false;
  if (d.month !== undefined && (d.month < 1 || d.month > 12)) invalid = true;
  if (d.day !== undefined) {
    const maxDay = daysInMonth(d.year ?? 2000, d.month ?? 1);
    if (d.day < 1 || d.day > maxDay) invalid = true;
  }
  if (d.hour !== undefined && (d.hour < 0 || d.hour > 23)) invalid = true;
  if (d.minute !== undefined && (d.minute < 0 || d.minute > 59)) invalid = true;
  if (d.second !== undefined && (d.second < 0 || d.second > 59)) invalid = true;

  let weekdayMismatch = false;
  if (statedWeekday !== undefined && d.year && d.month && d.day) {
    weekdayMismatch = weekdayOf(d.year, d.month, d.day) !== statedWeekday;
  }

  const has = d.year || d.month || d.day || d.hour !== undefined || d.weekday !== undefined;
  return { date: has ? d : null, weekdayMismatch, relative: false, invalid };
}

export interface MoneyParse {
  value: number | null;
  unit: string | null;
}

// "Rs 500", "INR 500", "₹500", "$500", "USD 500", "500 Canadian dollars", "A$500"
// => value + currency id. A currency qualifier (Canadian/Australian/A$/C$) is
// honoured, so CAD/AUD never normalise to USD (REDTEAM A09, A10).
export function parseMoney(surface: string): MoneyParse {
  const s = surface.trim().toLowerCase();
  const num = s.match(/[\d,]+(\.\d+)?/);
  if (!num) return { value: null, unit: null };
  const value = Number(num[0].replace(/,/g, ""));
  let unit: string | null = null;
  if (/\bcanadian\b|\bcad\b|c\$|ca\$/.test(s)) unit = "CAD";
  else if (/\baustralian\b|\baud\b|a\$|au\$/.test(s)) unit = "AUD";
  else if (/\b(rs|inr|rupees?)\b|₹/.test(s)) unit = "INR";
  else if (/\b(usd|us dollars?)\b|us\$|\bdollars?\b|\$/.test(s)) unit = "USD";
  return { value, unit };
}

// URL normalization: scheme+host lower-cased, trailing slash dropped, path kept.
export function normalizeUrl(u: string): string {
  try {
    const url = new URL(u.trim());
    let path = url.pathname.replace(/\/$/, "");
    return `${url.protocol.toLowerCase()}//${url.host.toLowerCase()}${path}${url.search}`;
  } catch {
    return u.trim();
  }
}
