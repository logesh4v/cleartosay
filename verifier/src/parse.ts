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

// ---------------------------------------------------------------------------
// Exact rationals (REDTEAM4 P0). Every quantity is a reduced fraction n/d of
// BigInts, carried as the canonical string "n/d" so slots stay JSON-safe.
// Equality is string equality of reduced forms; ordering cross-multiplies.
// No JS Number ever holds a compared quantity, so 2^53 and 2^53+1 differ,
// 0.1 and 0.10000000000000001 differ, and a 309-digit value never becomes
// Infinity.
// ---------------------------------------------------------------------------
function bgcd(a: bigint, b: bigint): bigint {
  if (a < 0n) a = -a;
  if (b < 0n) b = -b;
  while (b) [a, b] = [b, a % b];
  return a;
}
export function ratKey(n: bigint, d: bigint = 1n): string {
  if (d === 0n) throw new Error("ratKey: zero denominator");
  if (d < 0n) { n = -n; d = -d; }
  const g = bgcd(n, d) || 1n;
  return `${n / g}/${d / g}`;
}
export function ratParts(k: string): [bigint, bigint] {
  const m = /^(-?\d+)\/(\d+)$/.exec(k);
  if (!m) throw new Error(`ratParts: not a rational key: ${k}`);
  return [BigInt(m[1]), BigInt(m[2])];
}
export function ratCmp(a: string, b: string): number {
  const [an, ad] = ratParts(a), [bn, bd] = ratParts(b);
  const l = an * bd, r = bn * ad;
  return l < r ? -1 : l > r ? 1 : 0;
}
export function ratMulInt(a: string, f: bigint): string {
  const [n, d] = ratParts(a);
  return ratKey(n * f, d);
}

// A digit string longer than this is not a plausible event quantity and is
// rejected as malformed rather than compared. shortcut: fixed cap, raise it if
// a real corpus carries longer exact counts.
const MAX_DIGITS = 30;

// "12", "1.5", "0.000000001" -> exact rational; anything else -> null.
function decimalRat(t: string): string | null {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(t);
  if (!m) return null;
  if (m[1].length + (m[2]?.length ?? 0) > MAX_DIGITS) return null;
  if (/^0\d/.test(m[1])) return null; // leading zero (REDTEAM2 "080")
  const frac = m[2] ?? "";
  return ratKey(BigInt(m[1] + frac), 10n ** BigInt(frac.length));
}

export interface NumberParse {
  value: string | null; // canonical rational "n/d"
  relative: boolean;
  malformed?: boolean; // number-shaped but structurally invalid
}

const BIG_SCALES: Record<string, bigint> = {
  thousand: 1000n, lakh: 100000n, million: 1000000n, crore: 10000000n, billion: 1000000000n,
};
const NUMBER_VOCAB = new Set([
  ...Object.keys(ONES), ...Object.keys(TENS), ...Object.keys(SCALES), "a", "an", "and", "dozen",
]);

// sub100 := ONES(0-19) | TENS | TENS ONES(1-9) | "TENS-ONES"
function sub100(ws: string[], i: number): [bigint, number] | null {
  const w = ws[i];
  if (w === undefined) return null;
  const hy = /^([a-z]+)-([a-z]+)$/.exec(w);
  if (hy) {
    const t = TENS[hy[1]], o = ONES[hy[2]];
    if (t === undefined || o === undefined || o < 1 || o > 9) return null;
    return [BigInt(t + o), i + 1];
  }
  if (ONES[w] !== undefined) return [BigInt(ONES[w]), i + 1];
  if (TENS[w] !== undefined) {
    const o = ONES[ws[i + 1] ?? ""];
    if (o !== undefined && o >= 1 && o <= 9) return [BigInt(TENS[w] + o), i + 2];
    return [BigInt(TENS[w]), i + 1];
  }
  return null;
}
// sub1000 := sub100 | (ONES(1-9)|a|an) hundred [ [and] sub100 ]
function sub1000(ws: string[], i: number): [bigint, number] | null {
  let lead: [bigint, number] | null = null;
  if ((ws[i] === "a" || ws[i] === "an") && ws[i + 1] === "hundred") lead = [1n, i + 1];
  else lead = sub100(ws, i);
  if (!lead) return null;
  if (ws[lead[1]] !== "hundred") return lead;
  if (lead[0] < 1n || lead[0] > 9n) return null; // "twenty hundred", "zero hundred"
  let v = lead[0] * 100n;
  let j = lead[1] + 1;
  if (ws[j] === "and") {
    const tail = sub100(ws, j + 1);
    if (!tail || tail[0] === 0n) return null; // "and" must introduce a real tail
    return [v + tail[0], tail[1]];
  }
  const tail = sub100(ws, j);
  if (tail && tail[0] > 0n) { v += tail[0]; j = tail[1]; }
  return [v, j];
}
// Strict English number-word grammar: groups joined by strictly decreasing big
// scales. "one-two", "one and two", "one hundred hundred", "one million
// million" are malformed (REDTEAM4 A40-A43), never summed.
function parseWords(ws: string[]): bigint | null {
  if (ws.length === 0) return null;
  // dozen: "dozen", "a dozen", "<one..nine> dozen" only.
  if (ws.includes("dozen")) {
    if (ws.length === 1) return 12n;
    if (ws.length === 2 && ws[1] === "dozen") {
      if (ws[0] === "a") return 12n;
      const o = ONES[ws[0]];
      if (o !== undefined && o >= 1 && o <= 9) return BigInt(o) * 12n;
    }
    return null;
  }
  if (ws.length === 1 && ws[0] === "zero") return 0n;
  let total = 0n;
  let lastScale: bigint | null = null;
  let i = 0;
  while (i < ws.length) {
    let g: [bigint, number] | null;
    if ((ws[i] === "a" || ws[i] === "an") && BIG_SCALES[ws[i + 1] ?? ""] !== undefined) g = [1n, i + 1];
    else g = sub1000(ws, i);
    if (!g || g[0] === 0n) return null;
    i = g[1];
    const sc = BIG_SCALES[ws[i] ?? ""];
    if (sc !== undefined) {
      if (lastScale !== null && sc >= lastScale) return null;
      lastScale = sc;
      total += g[0] * sc;
      i++;
      if (ws[i] === "and") i++; // "one thousand and five"
      continue;
    }
    total += g[0];
    if (i !== ws.length) return null; // anything after the units group
    lastScale = 1n;
  }
  return total;
}

// REDTEAM11: true for any word of the number-word grammar (ones, tens,
// "tens-ones", scales) or a relative quantity word. Used to keep quantities
// out of the opaque condition range (pipeline.ts parseConditionRange).
export function isNumberWord(w: string): boolean {
  const s = w.toLowerCase();
  const hy = /^([a-z]+)-([a-z]+)$/.exec(s);
  if (hy && TENS[hy[1]] !== undefined && ONES[hy[2]] !== undefined) return true;
  return ONES[s] !== undefined || TENS[s] !== undefined || SCALES[s] !== undefined || RELATIVE_WORDS.has(s) || s === "dozen";
}

// Parse a number from a surface string: digits (with , grouping), a decimal,
// or number words. Relative words => relative:true. Bad grouping, signs,
// exponents, leading zeros, over-long digit runs and ungrammatical word
// sequences => malformed:true (never silently normalised).
export function parseNumber(surface: string): NumberParse {
  const s = surface.trim().toLowerCase();
  if (!s) return { value: null, relative: false };
  const bad = { value: null, relative: false, malformed: true };

  // "1 000" is malformed, not 1000 (REDTEAM3 A61).
  if (/\d\s+\d/.test(s)) return bad;

  // comma grouping must be 1-3 digits then groups of exactly 3 (REDTEAM A50).
  if (/,/.test(s) && /\d/.test(s)) {
    if (!/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return bad;
    const v = decimalRat(s.replace(/,/g, ""));
    return v === null ? bad : { value: v, relative: false };
  }

  if (/\d/.test(s)) {
    const v = decimalRat(s);
    return v === null ? bad : { value: v, relative: false };
  }

  const words = s.split(/\s+/).filter(Boolean);
  if (words.some((w) => w.split("-").some((p) => RELATIVE_WORDS.has(p)))) return { value: null, relative: true };
  const allNumberVocab = words.every((w) => NUMBER_VOCAB.has(w) || /^[a-z]+-[a-z]+$/.test(w) && w.split("-").every((p) => NUMBER_VOCAB.has(p)));
  if (!allNumberVocab) return { value: null, relative: false }; // not a pure number
  const v = parseWords(words);
  return v === null ? bad : { value: ratKey(v), relative: false };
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

// Non-ASCII digits (Arabic, extended-Arabic, full-width). A date/time surface
// carrying any of these is rejected rather than silently mis-read (REDTEAM2 A36).
const NON_ASCII_DIGIT = /[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19]/;

// Parse a date/time surface, anchored to the WHOLE surface. Every supported
// shape is consumed piece by piece; anything left over (an extra year, an
// unknown zone, a bad separator, a stray token) makes the surface invalid =>
// HOLD. Supported: "13 March 2027", "March 13, 2027", "Friday 13 March 2027",
// "22-23 March 2027", "13 March 2027 9:30", ISO "2027-03-13", numeric DMY with a
// 4-digit year "03/04/2027", "6 PM", "18:00", "09:30:59", with a recognised zone
// "6 PM IST". Rejected: 2-digit-year / dotted / dashed all-numeric dates, en/em
// dash or invalid day ranges, zone offsets (UTC+5), unknown zones, 12-hour hours
// outside 1-12, extra trailing tokens, non-ASCII digits.
export function parseDate(surface: string, order: DateOrder = "DMY"): DateParse {
  const raw = surface.trim();
  const none = { date: null, weekdayMismatch: false, relative: false, invalid: false };
  if (!raw) return none;
  const low = raw.toLowerCase();
  if (RELATIVE_DATE.test(low)) return { ...none, relative: true };
  if (NON_ASCII_DIGIT.test(raw)) return { ...none, invalid: true };
  // '+' only ever appears here as an unsupported zone offset (UTC+5, IST+1).
  if (low.includes("+")) return { ...none, invalid: true };

  let rest = ` ${low} `;
  const strike = (re: RegExp): RegExpMatchArray | null => {
    const m = rest.match(re);
    if (m) rest = rest.replace(m[0], " ");
    return m;
  };

  const d: DatePart = {};
  let statedWeekday: number | undefined;

  // time zone (recognised labels only; offsets already rejected above)
  const tz = strike(TZ);
  if (tz) d.tz = tz[1].toUpperCase() === "GMT" ? "UTC" : tz[1].toUpperCase();

  // time: 12-hour "6 pm" / "6:30 pm", 24-hour "09:30:59" / "18:00"
  const ampm = strike(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (ampm) {
    const h12 = Number(ampm[1]);
    if (h12 < 1 || h12 > 12) return { ...none, invalid: true }; // 00 PM, 13 PM, 24 AM
    d.hour = (h12 % 12) + (ampm[3] === "pm" ? 12 : 0);
    d.minute = ampm[2] !== undefined ? Number(ampm[2]) : 0;
  } else {
    const hms = strike(/\b(\d{1,2}):(\d{2}):(\d{2})\b/);
    if (hms) { d.hour = Number(hms[1]); d.minute = Number(hms[2]); d.second = Number(hms[3]); }
    else {
      const hm = strike(/\b(\d{1,2}):(\d{2})\b/);
      if (hm) { d.hour = Number(hm[1]); d.minute = Number(hm[2]); }
      // REDTEAM24: exact "noon" is 12:00 and exact "midnight" is 00:00. Only
      // when no clock time was read, so "12 PM noon" or "noon 13:00" leave a
      // token and fail closed; "afternoon"/"midnight-ish" never match a word.
      else {
        const nm = strike(/(?<![\w-])(noon|midnight)(?![\w-])/);
        if (nm) { d.hour = nm[1] === "noon" ? 12 : 0; d.minute = 0; }
      }
    }
  }

  // weekday word. REDTEAM16: count every weekday token before any is consumed;
  // more than one is a contradictory or unparseable surface (RT16-F01-F06).
  const weekdayCount = Object.keys(WEEKDAYS).reduce((n, w) => n + (rest.match(new RegExp(`\\b${w}\\b`, "g"))?.length ?? 0), 0);
  if (weekdayCount > 1) return { ...none, invalid: true };
  for (const [w, n] of Object.entries(WEEKDAYS)) {
    if (strike(new RegExp(`\\b${w}\\b`))) { statedWeekday = n; d.weekday = n; }
  }

  // date: ISO, numeric DMY (4-digit year only), or month-word forms
  let hasMonthWord = false;
  const iso = strike(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  const slash = iso ? null : strike(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (iso) {
    d.year = Number(iso[1]); d.month = Number(iso[2]); d.day = Number(iso[3]);
  } else if (slash) {
    const a = Number(slash[1]), b = Number(slash[2]);
    d.day = order === "DMY" ? a : b;
    d.month = order === "DMY" ? b : a;
    d.year = Number(slash[3]);
  } else {
    let month: number | undefined;
    for (const [w, n] of Object.entries(MONTHS)) {
      if (w === "may" && !/\bmay\b/.test(rest)) continue;
      if (strike(new RegExp(`\\b${w}\\b`))) { month = n; break; }
    }
    if (month) { d.month = month; hasMonthWord = true; }
    const year = strike(/\b(\d{4})\b/);
    if (year) d.year = Number(year[0]);
    // a day (range) only reads as a date when a month word anchors it; a hyphen
    // (plain or en/em dash) forms a range whose high end must exceed the low end.
    if (hasMonthWord) {
      const range = strike(/\b(\d{1,2})\s*[-\u2013\u2014]\s*(\d{1,2})\b/);
      if (range) { d.day = Number(range[1]); d.dayHigh = Number(range[2]); }
      else {
        const dayMatch = strike(/\b(\d{1,2})(?:st|nd|rd|th)?\b/);
        if (dayMatch) d.day = Number(dayMatch[1]);
      }
    }
  }

  // nothing but separators may remain: a leftover token is an unsupported surface
  if (rest.replace(/[\s,]/g, "").length > 0) return { ...none, invalid: true };

  // calendar / clock validity
  let invalid = false;
  if (d.month !== undefined && (d.month < 1 || d.month > 12)) invalid = true;
  if (d.day !== undefined) {
    const maxDay = daysInMonth(d.year ?? 2000, d.month ?? 1);
    if (d.day < 1 || d.day > maxDay) invalid = true;
  }
  if (d.dayHigh !== undefined) {
    const maxDay = daysInMonth(d.year ?? 2000, d.month ?? 1);
    if (d.dayHigh < 1 || d.dayHigh > maxDay || d.dayHigh <= (d.day ?? 0)) invalid = true;
  }
  if (d.hour !== undefined && (d.hour < 0 || d.hour > 23)) invalid = true;
  if (d.minute !== undefined && (d.minute < 0 || d.minute > 59)) invalid = true;
  if (d.second !== undefined && (d.second < 0 || d.second > 59)) invalid = true;

  let weekdayMismatch = false;
  if (statedWeekday !== undefined && d.year && d.month && d.day) {
    weekdayMismatch = weekdayOf(d.year, d.month, d.day) !== statedWeekday;
    // REDTEAM21: once validated, the weekday is redundant identity. A wrong
    // weekday still HOLDs through weekdayMismatch before date comparison.
    if (!weekdayMismatch) delete d.weekday;
  }

  const has = d.year || d.month || d.day || d.hour !== undefined || d.weekday !== undefined;
  if (!has) return { ...none, invalid: true };
  return { date: d, weekdayMismatch, relative: false, invalid };
}

export interface MoneyParse {
  value: string | null; // canonical rational "n/d"
  unit: string | null;
}

// Strict numeric token: ASCII digits, optional 1-3 then exact groups of 3 comma
// grouping, optional single decimal. No sign, no leading zero, no exponent, no
// underscore, no stray characters. Anything else => null (REDTEAM2 money/count
// surfaces: 5,00 / 080 / 1e3 / 1_000 / +80).
function parseStrictDigits(tok: string): string | null {
  const t = tok.trim();
  if (!t || /[^\d.,]/.test(t)) return null; // only digits, comma, dot allowed
  if (t.includes(",")) {
    if (!/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return null; // bad grouping (5,00)
    return decimalRat(t.replace(/,/g, ""));
  }
  return decimalRat(t);
}

// Any currency marker at all: the surface is then money-only (REDTEAM5 inv 4).
// Supported EUR/GBP markers join the closed whole-surface money grammar below;
// SGD and any other code or symbol are flagged here but remain unsupported, so
// the caller fails closed.
export function hasCurrencyMarker(surface: string): boolean {
  const low = surface.toLowerCase();
  return /[$₹€£¥]/.test(low) || /\b(inr|rs|rupees?|usd|cad|aud|eur|gbp|sgd|dollars?|euros?|pounds?)\b/.test(low);
}

// "Rs 500", "INR 500", "₹ 500", "USD 500", "500 Canadian dollars", "A$25".
// REDTEAM5 invariant 4: the whole surface must be exactly CURRENCY AMOUNT or
// AMOUNT CURRENCY, with AMOUNT one strict digit token. No other word, no
// second number, no split digits ("INR 5 00", "INR five 500", "USD 5 seats 00").
const MONEY_PREFIX: Record<string, string> = {
  inr: "INR", rs: "INR", "rs.": "INR", "₹": "INR",
  usd: "USD", "us$": "USD", $: "USD",
  cad: "CAD", "c$": "CAD", "ca$": "CAD",
  aud: "AUD", "a$": "AUD", "au$": "AUD",
  eur: "EUR", "€": "EUR",
  gbp: "GBP", "£": "GBP",
};
const MONEY_SUFFIX: Record<string, string> = {
  inr: "INR", rupee: "INR", rupees: "INR",
  usd: "USD", dollar: "USD", dollars: "USD", "us dollar": "USD", "us dollars": "USD",
  cad: "CAD", "canadian dollar": "CAD", "canadian dollars": "CAD",
  aud: "AUD", "australian dollar": "AUD", "australian dollars": "AUD",
  eur: "EUR", euro: "EUR", euros: "EUR",
  gbp: "GBP", pound: "GBP", pounds: "GBP",
};
const MONEY_PREFIX_RE = /^(inr|rs\.?|usd|cad|aud|eur|gbp|us\$|ca\$|au\$|c\$|a\$|\$|₹|€|£)\s?([\d.,]+)$/;
const MONEY_SUFFIX_RE = /^([\d.,]+)\s+(inr|rupees?|usd|cad|aud|eur|gbp|euros?|pounds?|(?:us |canadian |australian )?dollars?)$/;
export function parseMoney(surface: string): MoneyParse {
  const low = surface.trim().toLowerCase();
  const none = { value: null, unit: null };
  if (!low) return none;
  const p = MONEY_PREFIX_RE.exec(low);
  const s = p ? null : MONEY_SUFFIX_RE.exec(low);
  // a word currency glued to its amount ("inr500") is not the written grammar
  if (p && /^[a-z]+$/.test(p[1]) && !/\s/.test(low.slice(p[1].length, p[1].length + 1))) return none;
  const unit = p ? MONEY_PREFIX[p[1]] : s ? MONEY_SUFFIX[s[2]] : undefined;
  if (!unit) return none;
  const amount = parseStrictDigits(p ? p[2] : s![1]);
  if (amount === null) return none;
  return { value: amount, unit };
}

// REDTEAM22 R27/R28: strict whole-surface two-bound money range. Exactly
// CUR LOW-[CUR]HIGH ("EUR 20-30", "£20-£30") or LOW-HIGH CUR ("20-30 euros").
// A repeated marker must be the same written marker as the first; both bounds
// are strict digit tokens and HIGH must exceed LOW. Mixed currency, a
// descending or equal range, any extra marker or word, malformed decimals and
// split digits do not match and the caller fails closed.
const MONEY_RANGE_PREFIX_RE = /^(inr|rs\.?|usd|cad|aud|eur|gbp|us\$|ca\$|au\$|c\$|a\$|\$|₹|€|£)(\s?)([\d.,]+)\s?[-\u2013]\s?((?:inr|rs\.?|usd|cad|aud|eur|gbp|us\$|ca\$|au\$|c\$|a\$|\$|₹|€|£)\s?)?([\d.,]+)$/;
const MONEY_RANGE_SUFFIX_RE = /^([\d.,]+)\s?[-\u2013]\s?([\d.,]+)\s+(inr|rupees|usd|cad|aud|eur|gbp|euros|pounds|(?:us |canadian |australian )?dollars)$/;
export function parseMoneyRange(surface: string): { low: string; high: string; unit: string } | null {
  const low = surface.trim().toLowerCase();
  let unit: string | undefined, a: string | undefined, b: string | undefined;
  const p = MONEY_RANGE_PREFIX_RE.exec(low);
  if (p) {
    // a word currency is written apart from its amount ("EUR 20"), a symbol may touch it
    if (/^[a-z]+$/.test(p[1]) && p[2] !== " ") return null;
    if (p[4] !== undefined && p[4].trim() !== p[1]) return null; // "£20-€30", "EUR 20-£30"
    if (p[4] !== undefined && /^[a-z]+$/.test(p[1]) && !/\s$/.test(p[4])) return null;
    unit = MONEY_PREFIX[p[1]];
    a = p[3]; b = p[5];
  } else {
    const s = MONEY_RANGE_SUFFIX_RE.exec(low);
    if (!s) return null;
    unit = MONEY_SUFFIX[s[3]];
    a = s[1]; b = s[2];
  }
  if (!unit) return null;
  const lo = parseStrictDigits(a), hi = parseStrictDigits(b);
  if (lo === null || hi === null || ratCmp(hi, lo) <= 0) return null;
  return { low: lo, high: hi, unit };
}

// URL normalization: scheme+host compared case-insensitively, the rest exactly.
// The fragment is kept, so "/watch#room-a" and "/watch#room-b" stay distinct
// (REDTEAM3 A46); dropping it let two different anchors compare equal.
// REDTEAM19: a trailing path slash is no longer folded (it was, for REDTEAM3
// C25): "/team/" and "/team" can route differently (RT19-B10).
// REDTEAM18: RFC 3986 equivalences on top of the WHATWG parse. A valid percent
// escape is upper-cased ("%2f" == "%2F"); an escape of an unreserved character
// (A-Z a-z 0-9 - . _ ~) is decoded ("%7E" == "~"); a reserved one such as
// "%2F" is never decoded, so "/a%2Fb" != "/a/b". The same rule applies to path,
// query and fragment. A terminal root dot on a DNS host is dropped
// ("example.org." == "example.org"). Malformed escapes never get here: the
// pipeline's linkReason HOLDs them first.
const UNRESERVED_CH = /^[A-Za-z0-9\-._~]$/;
function canonPercent(s: string): string {
  return s.replace(/%([0-9A-Fa-f]{2})/g, (_m, h: string) => {
    const ch = String.fromCharCode(parseInt(h, 16));
    return UNRESERVED_CH.test(ch) ? ch : `%${h.toUpperCase()}`;
  });
}
export function normalizeUrl(u: string): string {
  try {
    const url = new URL(u.trim());
    // REDTEAM19: the path keeps its trailing slash ("/team/" != "/team",
    // RT19-B10). WHATWG already writes an empty http(s) path as "/".
    const path = canonPercent(url.pathname);
    let hostname = url.hostname.toLowerCase();
    if (!hostname.startsWith("[") && hostname.endsWith(".")) hostname = hostname.slice(0, -1);
    const host = url.port ? `${hostname}:${url.port}` : hostname;
    // REDTEAM19: WHATWG returns "" for both an absent and an empty query or
    // fragment, so a present empty "?" / "#" is read from href and marked
    // (RT19-B11, B12). The mark holds a space, which no serialized URL can
    // contain, so it never collides with a real query or fragment.
    const hashAt = url.href.indexOf("#");
    const emptyQuery = url.search === "" && (hashAt < 0 ? url.href : url.href.slice(0, hashAt)).endsWith("?");
    const emptyFragment = url.hash === "" && hashAt >= 0;
    const marks = `${emptyQuery ? " empty-query" : ""}${emptyFragment ? " empty-fragment" : ""}`;
    return `${url.protocol.toLowerCase()}//${host}${path}${canonPercent(url.search)}${canonPercent(url.hash)}${marks}`;
  } catch {
    // a plain material location ("Event Page") is case-insensitive (REDTEAM3 C26).
    return u.trim().toLowerCase();
  }
}
