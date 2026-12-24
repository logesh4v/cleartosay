// Builds work/timeline.json: when each scene runs, where each narration line
// starts, the caption phrases (timed from Transcribe word timings), word cues
// for animations, and for the live-app scene the output-to-recording time map,
// camera keyframes and highlight boxes (from the recorder's element boxes).
//
//   node plan.mjs [work dir]
import { readFileSync, writeFileSync } from "node:fs";
import { norm } from "./lib/asr.mjs";

const HERE = new URL(".", import.meta.url).pathname;
const WORK = process.argv[2] ?? `${HERE}work`;
const script = JSON.parse(readFileSync(`${HERE}script.json`, "utf8"));
const tts = Object.fromEntries(JSON.parse(readFileSync(`${WORK}/tts/tts.json`, "utf8")).map((r) => [r.id, r]));
const rec = JSON.parse(readFileSync(`${WORK}/rec/rec.json`, "utf8"));
const L = Object.fromEntries(script.lines.map((l) => [l.id, l]));
const dur = (id) => tts[id].dur;
const M = Object.fromEntries(rec.marks.map((m) => [m.name, m]));

// ---- tokens: caption text and Transcribe words in one comparable form ----------
const spokenForm = (s) => s.replace(/ClearToSay/g, "clear to say").replace(/AgentCore/g, "agent core").replace(/\[pause \d+\]/g, "");
const toks = (s) => norm(spokenForm(s));
function asrTokens(id) {
  const out = [];
  for (const w of tts[id].words) {
    const t = toks(w.w);
    t.forEach((x, i) => out.push({ x, s: i === 0 ? w.s : w.s + ((w.e - w.s) * i) / t.length, e: i === t.length - 1 ? w.e : w.s + ((w.e - w.s) * (i + 1)) / t.length }));
  }
  return out;
}

// ---- voice placement --------------------------------------------------------
const voice = [];
const place = (id, t) => { voice.push({ id, t: +t.toFixed(3), end: +(t + dur(id)).toFixed(3) }); return t + dur(id); };
const G = 0.45;

// Word cue: absolute time of the n-th token matching `word` in a placed line.
function cue(id, word, nth = 1, edge = "s") {
  const v = voice.find((x) => x.id === id);
  const at = asrTokens(id);
  const want = toks(word);
  let seen = 0;
  for (let i = 0; i < at.length; i++) {
    if (want.every((w, k) => at[i + k]?.x === w) && ++seen === nth) return +(v.t + (edge === "s" ? at[i].s : at[i + want.length - 1].e)).toFixed(3);
  }
  throw new Error(`cue ${id} "${word}" not found in: ${at.map((x) => x.x).join(" ")}`);
}

const scenes = [];
const scene = (id, start, end, extra = {}) => { scenes.push({ id, start: +start.toFixed(3), end: +end.toFixed(3), ...extra }); };

// ---- cold open --------------------------------------------------------------
let t = 0.75;
t = place("L01", t);
const sSeats = t + 0.15;
t = place("L02", sSeats + 0.55);
t = place("L03", t + 0.5);
const sMap = t + 0.25;
t = place("L04", sMap + 0.45);
const sTitle = t + 0.75;
scene("cold-night", 0, sSeats + 0.7);
scene("cold-seats", sSeats, sMap + 0.7);
scene("cold-map", sMap, sTitle + 0.7);
t = place("L05", sTitle + 0.7);
const sLanding = t + 0.25;
scene("title", sTitle, sLanding + 0.7);
t = place("L06", sLanding + 0.55);
const sApp = t + 0.45;
scene("landing", sLanding, sApp + 0.7);

// ---- live app ------------------------------------------------------------------
// 1) Narration in recording time, anchored to what happens on screen.
const recVoice = [];
const rplace = (id, r) => { recVoice.push({ id, r: +r.toFixed(3), end: +(r + dur(id)).toFixed(3) }); return r + dur(id); };
const tok = (id, x) => asrTokens(id).find((w) => w.x === x).s;
rplace("L07", 0.75);
rplace("L08", M.L08.t + 0.05);
rplace("L09", M.pasted.t - 0.6);
rplace("L10", M.verdict1.t + 0.15 - tok("L10", "hold"));
rplace("L11", recVoice.at(-1).end + 0.5);
rplace("L12", M.L12.t + 0.1);
rplace("L13", M.verdict2.t + 0.12);
rplace("L14", M.L14.t + 0.05);
rplace("L15", M.publishClick.t + 0.2);
rplace("L16", recVoice.at(-1).end + G);
rplace("L17", M.reused.t + 0.15 - tok("L17", "refused"));
rplace("L18", M.edited.t + 0.12 - tok("L18", "refused"));
// 2) Busy = narration or something moving on screen. Idle stretches longer than
//    1.3 s are cut down to 0.9 s (nothing moves there, so the cut is invisible).
const busy = recVoice.map((v) => [v.r - 0.3, v.end + 0.35]);
const act = (a, b, pre = 0.3, post = 0.5) => busy.push([M[a].t - pre, M[b].t + post]);
act("L08", "L08", 0.2, 1.2); act("L09", "pasted"); act("pasted", "check1"); act("check1", "verdict1", 0.3, 1.1);
act("L12", "fixed"); act("fixed", "check2"); act("check2", "verdict2"); act("L14", "publishClick", 0.2, 0.3);
act("publishClick", "published"); act("L17", "reused"); act("L18", "edited"); act("edited", "end", 0.2, 0);
busy.sort((x, y) => x[0] - y[0]);
const merged = [];
for (const [s, e] of busy) { if (merged.length && s <= merged.at(-1)[1]) merged.at(-1)[1] = Math.max(merged.at(-1)[1], e); else merged.push([s, e]); }
// the page is static after the last refusal, so the last frame can hold
const recEnd = Math.max(M.end.t + 0.35, recVoice.find((v) => v.id === "L18").end + 0.75);
const cuts = [];
let cursor = 0;
for (const [s, e] of [...merged, [recEnd, recEnd]]) {
  if (s - cursor > 1.3) cuts.push([+(cursor + 0.45).toFixed(3), +(s - 0.45).toFixed(3)]);
  cursor = Math.max(cursor, e);
}
const map = []; // { o0, o1, r0 }
{
  let r = 0, o = sApp;
  for (const [a2, b2] of [...cuts, [recEnd, recEnd]]) {
    map.push({ o0: +o.toFixed(3), o1: +(o + (a2 - r)).toFixed(3), r0: +r.toFixed(3) });
    o += a2 - r;
    r = b2;
  }
}
const r2o = (r) => {
  for (const m of map) { const span = m.o1 - m.o0; if (r >= m.r0 - 1e-6 && r <= m.r0 + span + 1e-6) return m.o0 + (r - m.r0); }
  for (const m of map) if (r < m.r0) return m.o0;
  return map[map.length - 1].o1;
};
const appEnd = map[map.length - 1].o1;
for (const v of recVoice) place(v.id, r2o(v.r));
if (voice.find((v) => v.id === "L18").end > appEnd + 0.2) throw new Error("L18 runs past the end of the recording");
scene("app", sApp, appEnd + 0.7, { fade: 0.45 });

// ---- explanation, proof, architecture, close ----------------------------------
const sAha = Math.max(appEnd, voice.at(-1).end + 0.35);
t = place("L19", sAha + 0.75);
t = place("L20", t + 0.5);
t = place("L21", t + 0.55);
t = place("L22", t + 0.5);
const sProof = t + 0.55;
scene("aha", sAha, sProof + 0.7);
t = place("L23", sProof + 0.7);
t = place("L24", t + 0.45);
t = place("L25", t + 0.6);
const sArch = t + 0.6;
scene("proof", sProof, sArch + 0.7);
t = place("L26", sArch + 0.65);
t = place("L27", t + 0.5);
t = place("L28", t + 0.5);
const sClose = t + 0.7;
scene("arch", sArch, sClose + 0.7);
t = place("L29", sClose + 0.7);
t = place("L30", t + 0.5);
const total = +(t + 4.0).toFixed(3);
scene("close", sClose, total);

// ---- captions: short phrases timed from Transcribe word timings ---------------------
const SPLIT_BEFORE = new Set(["and", "with", "to", "for", "that", "under", "after", "from", "against", "about", "behind", "then", "or", "but"]);
// Names that must stay on one caption line ("Hall B", "AWS Amplify", ...).
const KEEP = ["Hall B", "AWS Amplify", "Amplify Your Ideas", "Ideas Competition", "Amazon Nova", "Amazon Bedrock", "Bedrock AgentCore", "AgentCore Gateway", "Cedar policy", "Gen 3", "single-use receipt", "slot by slot", "clear to say", "second look"];
function phrases(text) {
  let s = text;
  for (const k of KEEP) s = s.split(k).join(k.replace(/ /g, "\u00a0"));
  // break after , . : ; ! ? only when a space or the end follows (keeps "4,000" whole)
  const parts = s.match(/(?:[^,.:;!?]|[,.:;!?](?=\S))+[,.:;!?]*/g).map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    const w = p.split(/ +/);
    if (w.length <= 6) { out.push(p); continue; }
    let best = Math.round(w.length / 2), bestScore = 1e9;
    for (let i = 3; i <= w.length - 2; i++) {
      const score = Math.abs(i - w.length / 2) - (SPLIT_BEFORE.has(w[i].toLowerCase()) ? 2.5 : 0);
      if (score < bestScore) { bestScore = score; best = i; }
    }
    out.push(w.slice(0, best).join(" "), w.slice(best).join(" "));
  }
  for (let i = out.length - 1; i > 0; i--) if (out[i].split(/ +/).length === 1 && out[i - 1].split(/ +/).length <= 5) { out[i - 1] += " " + out[i]; out.splice(i, 1); }
  return out.map((x) => x.replace(/\u00a0/g, " "));
}
const captions = [];
for (const v of voice) {
  const ph = L[v.id].cap ? L[v.id].cap.split("|").map((x) => x.trim()) : phrases(L[v.id].show);
  const at = asrTokens(v.id);
  const counts = ph.map((p) => toks(p).length);
  const nShow = counts.reduce((a, b) => a + b, 0);
  let acc = 0;
  ph.forEach((p, i) => {
    const a = Math.round((acc * at.length) / nShow), b = Math.round(((acc + counts[i]) * at.length) / nShow) - 1;
    acc += counts[i];
    const s = at[Math.min(Math.max(a, 0), at.length - 1)]?.s ?? (i / ph.length) * dur(v.id);
    const e = at[Math.min(Math.max(b, 0), at.length - 1)]?.e ?? ((i + 1) / ph.length) * dur(v.id);
    captions.push({ line: v.id, text: p, t0: +(v.t + s - 0.06).toFixed(3), t1: +(v.t + e).toFixed(3) });
  });
}
for (let i = 0; i < captions.length; i++) {
  const next = captions[i + 1];
  // phrases of one line join with no gap; a line's last phrase stays up 0.4 s
  const sameLine = next && next.line === captions[i].line;
  captions[i].t1 = +(sameLine ? next.t0 : Math.min(captions[i].t1 + 0.4, next ? next.t0 - 0.05 : 1e9)).toFixed(3);
  captions[i].fadeIn = !(i > 0 && captions[i - 1].line === captions[i].line);
  captions[i].fadeOut = !sameLine;
}

// ---- word cues used by the animations ----------------------------------------
const cues = {
  members: cue("L01", "4000"), post: cue("L01", "post"),
  poster120: cue("L02", "120"), venue80: cue("L03", "80"),
  map40: cue("L04", "40"), nowhere: cue("L04", "nowhere"), postThat: cue("L04", "post"),
  built: cue("L05", "built"),
  oneSays: cue("L08", "one"),
  dateMatches: cue("L11", "date"), seatCount: cue("L11", "seat"), exactly: cue("L11", "exactly"),
  gateway: cue("L16", "agent"), once: cue("L16", "once"),
  marks: cue("L20", "marks"), who: cue("L20", "who"), what: cue("L20", "what"), howMany: cue("L20", "how"), whichDate: cue("L20", "which"),
  plainCode: cue("L21", "plain"), slotBySlot: cue("L21", "slot"),
  wrongGuess: cue("L22", "wrong"), neverClear: cue("L22", "never"),
  tricky64: cue("L23", "64"), called60: cue("L23", "called"), sixty: cue("L23", "60", 2),
  codeCheck: cue("L24", "code"), zero: cue("L24", "0"),
  tradeOff: cue("L25", "trade"), held17: cue("L25", "17"),
  amplify: cue("L26", "amplify"), sydney: cue("L26", "sydney"),
  database: cue("L27", "database"), fraction: cue("L28", "fraction"),
  closeName: voice.find((v) => v.id === "L29").t, link: cue("L30", "link"),
};

// ---- live-app camera and highlights (page CSS px of the 1440x1600 window) ---------------
const B = (mark, sel, i = 0) => {
  const b = M[mark]?.boxes?.[sel]?.[i];
  if (!b) throw new Error(`no box ${mark} ${sel} ${i}`);
  return b;
};
const V = (id) => voice.find((v) => v.id === id);
const srcLi = M.L08.boxes["#sources li"];
const hall80 = srcLi[2]; // "Hall B has 80 seats." is the third approved source
const held = B("verdict1", "#result .fact.held");
const okDate = B("verdict1", "#result .fact.ok");
const marks = M.verdict1.boxes["#result mark"];
const steps = M.published.boxes[".steps li"];
const tamper = B("published", "#tamper");
// camera: { t (output s), cx, cy, z, move (s to ease in before t) }
const draft = B("start", "#draft"), panel = B("start", "#sourcesPanel"), res1 = B("verdict1", "#result .result"), res2 = B("verdict2", "#result .result");
const pub = B("verdict2", "#publishBox .publish"), logEdit = B("edited", "#t-log li", 0);
const mid = (b) => b.y + b.h / 2;
const cam = [
  { t: sApp, cx: 720, cy: 382, z: 1.06, move: 0 },
  { t: r2o(M.L08.t + 1.2), cx: panel.x + panel.w / 2, cy: (srcLi[0].y + srcLi[4].y + srcLi[4].h) / 2 + 10, z: 1.72, move: 1.5 },
  { t: r2o(M.L09.t + 0.85), cx: draft.x + draft.w / 2, cy: mid(draft) + 82, z: 1.58, move: 1.2 },
  { t: r2o(M.verdict1.t + 0.95), cx: res1.x + res1.w / 2 + 15, cy: mid(res1) - 2, z: 1.45, move: 1.0 },
  { t: V("L11").t + 0.9, cx: res1.x + res1.w / 2, cy: held.y + held.h * 0.68, z: 1.62, move: 1.1 },
  { t: r2o(M.L12.t + 0.75), cx: draft.x + draft.w / 2, cy: mid(draft) + 94, z: 1.58, move: 1.0 },
  { t: r2o(M.verdict2.t + 0.9), cx: res2.x + res2.w / 2, cy: mid(res2) + 12, z: 1.5, move: 1.0 },
  { t: r2o(M.L14.t + 1.25), cx: pub.x + pub.w / 2 + 15, cy: mid(pub) + 10, z: 1.45, move: 1.25 },
  { t: r2o(M.publishClick.t + 1.4), cx: pub.x + pub.w / 2, cy: (steps[0].y + steps[3].y + steps[3].h) / 2 + 40, z: 1.55, move: 1.2 },
  { t: r2o(M.L17.t + 1.05), cx: tamper.x + tamper.w / 2, cy: tamper.y + 95, z: 1.5, move: 1.2 },
  { t: r2o(M.L18.t + 1.2), cx: logEdit.x + logEdit.w / 2, cy: logEdit.y + 52, z: 1.5, move: 1.1 },
];
const box = (b, pad = 6) => ({ x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad });
const glows = [
  { t0: cues.oneSays, t1: V("L08").end + 0.5, box: box(hall80, 3), color: "acc" },
  { t0: cues.dateMatches - 0.1, t1: cues.seatCount - 0.15, box: box(okDate, 2), color: "acc" },
  ...marks.map((m) => ({ t0: cues.seatCount - 0.1, t1: V("L11").end + 0.6, box: { x: m.x - 4, y: m.y - 5, w: m.w + 8, h: m.h + 10 }, color: "hold", ring: true })),
  { t0: cues.gateway - 0.1, t1: cues.once - 0.3, box: box(steps[2], 2), color: "acc" },
  { t0: cues.once - 0.25, t1: V("L16").end + 0.6, box: box(steps[3], 2), color: "acc" },
  { t0: r2o(M.reused.t), t1: r2o(M.reused.t) + 1.9, box: box(B("reused", "#t-log li"), 2), color: "acc" },
  { t0: r2o(M.edited.t), t1: appEnd + 0.2, box: box(B("edited", "#t-log li", 0), 2), color: "acc" },
];
const clicks = ["check1", "check2", "publishClick", "reuseClick", "editClick"].map((n) => +r2o(M[n].t - 0.1).toFixed(3));

const recDay = new Date(rec.recordedAt).toUTCString().slice(5, 16);
const credits = `Photos via Wikimedia Commons: Jay Wennington (CC0, Unsplash) · Phil Roeder (CC BY 2.0) · LAMBGRABUSAM 73820T ONFAT (CC BY-SA 4.0). ` +
  `Music: "Dreamer" by Kevin MacLeod (incompetech.com), CC BY 4.0. Narration: Amazon Polly (Arjun, generative). ` +
  `App footage: the live app, recorded ${recDay}, synthetic test team, real time.`;
const tl = {
  fps: 60, credits, cuts, width: 1920, height: 1080, total, scenes, voice, captions, cues,
  app: { map, cam, glows, clicks, frames: rec.frames, view: rec.view, framesDir: `${WORK}/rec/frames/` },
  landing: { boxes: rec.landingBoxes },
  assets: `${WORK}/assets/`,
};
writeFileSync(`${WORK}/timeline.json`, JSON.stringify(tl, null, 1));
console.log(`total ${total.toFixed(2)} s (${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, "0")})`);
for (const s of scenes) console.log(`  ${s.id.padEnd(11)} ${s.start.toFixed(2).padStart(7)} - ${s.end.toFixed(2).padStart(7)}`);
console.log(`voice: ${voice.map((v) => `${v.id}@${v.t.toFixed(2)}`).join(" ")}`);
console.log(`captions: ${captions.length}; longest ${Math.max(...captions.map((c) => c.text.length))} chars`);
const overlaps = voice.slice(1).filter((v, i) => v.t < voice[i].end + 0.15).map((v) => v.id);
if (overlaps.length) throw new Error(`narration overlaps at ${overlaps.join(", ")}`);
