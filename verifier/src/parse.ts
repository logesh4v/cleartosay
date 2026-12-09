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
}

// Parse a number from a surface string: digits (with , grouping) or number words.
// "a dozen" => 12, "half dozen" => 6. Relative words => relative:true, value null.
export function parseNumber(surface: string): NumberParse {
  const s = surface.trim().toLowerCase();
  if (!s) return { value: null, relative: false };

  // plain digits with optional comma/space grouping
  const digits = s.replace(/[,\s]/g, "");
  if (/^\d+(\.\d+)?$/.test(digits)) return { value: Number(digits), relative: false };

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
}

const RELATIVE_DATE = /\b(next|last|tomorrow|yesterday|today)\b/;

// Parse a date/time surface. Handles "13 March 2027", "March 13, 2027",
// "Friday 13 March 2027", "13 March 2027, 9:30", "6 PM", "18:00", "6 PM onwards".
export function parseDate(surface: string): DateParse {
  const raw = surface.trim();
  const s = raw.toLowerCase();
  if (!s) return { date: null, weekdayMismatch: false, relative: false };
  if (RELATIVE_DATE.test(s)) return { date: null, weekdayMismatch: false, relative: true };

  const d: DatePart = {};
  let statedWeekday: number | undefined;

  // weekday word
  for (const [w, n] of Object.entries(WEEKDAYS)) {
    if (new RegExp(`\\b${w}\\b`).test(s)) { statedWeekday = n; d.weekday = n; }
  }

  // month word + day + year, both orders
  let month: number | undefined;
  for (const [w, n] of Object.entries(MONTHS)) {
    if (w === "may" && !/\bmay\b/.test(s)) continue;
    if (new RegExp(`\\b${w}\\b`).test(s)) { month = n; break; }
  }
  if (month) d.month = month;
  const year = s.match(/\b(19|20)\d{2}\b/);
  if (year) d.year = Number(year[0]);
  // day: a 1-2 digit number not equal to the year
  const dayMatch = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/);
  if (dayMatch) d.day = Number(dayMatch[1]);

  // time: "9:30", "18:00", "6 pm", "6pm"
  const hm = s.match(/\b(\d{1,2}):(\d{2})\b/);
  if (hm) { d.hour = Number(hm[1]); d.minute = Number(hm[2]); }
  const ampm = s.match(/\b(\d{1,2})\s*(am|pm)\b/);
  if (ampm) {
    let h = Number(ampm[1]) % 12;
    if (ampm[2] === "pm") h += 12;
    d.hour = h;
    if (d.minute === undefined) d.minute = 0;
    // a bare "6 PM" day digit is a time, not a day-of-month
    if (d.day === Number(ampm[1]) && month === undefined && year === undefined) delete d.day;
  }

  let weekdayMismatch = false;
  if (statedWeekday !== undefined && d.year && d.month && d.day) {
    weekdayMismatch = weekdayOf(d.year, d.month, d.day) !== statedWeekday;
  }

  const has = d.year || d.month || d.day || d.hour !== undefined || d.weekday !== undefined;
  return { date: has ? d : null, weekdayMismatch, relative: false };
}

export interface MoneyParse {
  value: number | null;
  unit: string | null;
}

// "Rs 500", "INR 500", "₹500", "$500", "USD 500" => value + unit id.
export function parseMoney(surface: string): MoneyParse {
  const s = surface.trim().toLowerCase();
  const num = s.match(/[\d,]+(\.\d+)?/);
  if (!num) return { value: null, unit: null };
  const value = Number(num[0].replace(/,/g, ""));
  let unit: string | null = null;
  if (/\b(rs|inr|rupees?)\b|₹/.test(s)) unit = "INR";
  else if (/\b(usd|dollars?)\b|\$/.test(s)) unit = "USD";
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
