// Renders every narration line of script.json with Amazon Polly (one call per
// line, so each line's length is exact), trims the silence at both ends, then
// checks each line with Amazon Transcribe: the words it heard, the word error
// rate against the script, and the word timings used for the caption phrases.
//
//   node tts.mjs [work dir]        (default ./work)
//
// Writes <work>/tts/<id>.mp3 (Polly), <id>.wav (48 kHz mono, trimmed) and
// <work>/tts/tts.json. Re-renders only lines whose text or voice changed.
import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { transcribe, wer } from "./lib/asr.mjs";

const HERE = new URL(".", import.meta.url).pathname;
const WORK = process.argv[2] ?? `${HERE}work`;
const DIR = `${WORK}/tts`;
mkdirSync(DIR, { recursive: true });
const script = JSON.parse(readFileSync(`${HERE}script.json`, "utf8"));
const { id: VoiceId, engine: Engine, language: LanguageCode, rate } = script.voice;
const polly = new PollyClient({ region: "us-east-1" });
const old = existsSync(`${DIR}/tts.json`) ? Object.fromEntries(JSON.parse(readFileSync(`${DIR}/tts.json`, "utf8")).map((r) => [r.id, r])) : {};

const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ssml = (say) => `<speak><prosody rate="${rate}">${xml(say).replace(/\[pause (\d+)\]/g, '<break time="$1ms"/>')}</prosody></speak>`;
const spoken = (say) => say.replace(/\[pause \d+\]\s*/g, "");
const dur = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());

// Effective errors: the Transcribe errors minus the ones listed in the line's
// asrOk (spellings of a name the recogniser cannot know, hyphens).
const effective = (line, errors) => errors.filter((e) => !(line.asrOk ?? []).includes(e));

async function take(line, n) {
  const mp3 = `${DIR}/${line.id}.t${n}.mp3`, wav = `${DIR}/${line.id}.t${n}.wav`;
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await polly.send(new SynthesizeSpeechCommand({ Engine, VoiceId, LanguageCode, OutputFormat: "mp3", SampleRate: "24000", TextType: "ssml", Text: ssml(line.say) }));
      writeFileSync(mp3, Buffer.from(await r.AudioStream.transformToByteArray()));
      break;
    } catch (e) {
      if (attempt >= 5) throw e;
      await new Promise((res) => setTimeout(res, 800 * attempt));
    }
  }
  // Trim leading and trailing silence (below -50 dB), keep 30 ms of air at each end.
  execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", mp3, "-af",
    "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03,areverse,aresample=48000",
    "-ac", "1", "-c:a", "pcm_s16le", wav]);
  const asr = await transcribe(wav, LanguageCode);
  const w = wer(spoken(line.say), asr.text);
  const words = spoken(line.say).split(/\s+/).length;
  const errs = effective(line, w.errors);
  return { take: n, mp3, wav, dur: +dur(wav).toFixed(3), errors: errs, allErrors: w.errors, wer: +((errs.length / Math.max(1, w.refWords)) * 100).toFixed(1), wpm: Math.round((words / dur(wav)) * 60), heard: asr.text, words: asr.words };
}

// Up to MAX_TAKES takes per line (Polly's generative voice varies a little per
// render); stop at the first take with no effective error, else keep the take
// with the fewest errors. The kept take is copied to <id>.wav / <id>.mp3.
const MAX_TAKES = 3;
async function render(line) {
  const key = createHash("sha256").update(JSON.stringify([VoiceId, Engine, LanguageCode, rate, line.say, line.asrOk ?? []])).digest("hex").slice(0, 16);
  const prev = old[line.id];
  if (prev && prev.key === key && existsSync(`${DIR}/${line.id}.wav`)) return prev;
  const takes = [];
  for (let n = 1; n <= MAX_TAKES; n++) {
    const t = await take(line, n);
    takes.push(t);
    if (t.errors.length === 0) break;
  }
  takes.sort((a, b) => a.errors.length - b.errors.length || a.take - b.take);
  const best = takes[0];
  execFileSync("cp", [best.wav, `${DIR}/${line.id}.wav`]);
  execFileSync("cp", [best.mp3, `${DIR}/${line.id}.mp3`]);
  return { id: line.id, key, take: best.take, takes: takes.length, dur: best.dur, wpm: best.wpm, wer: best.wer, errors: best.errors, asrOnly: best.allErrors.filter((e) => !best.errors.includes(e)), heard: best.heard, words: best.words };
}

// A few at a time: Polly generative and Transcribe streaming both have rate limits.
const out = [];
const queue = [...script.lines];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let l = queue.shift(); l; l = queue.shift()) out.push(await render(l));
}));
out.sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(`${DIR}/tts.json`, JSON.stringify(out, null, 1));
let total = 0, refWords = 0, errWords = 0;
for (const r of out) {
  total += r.dur;
  const n = spoken(script.lines.find((l) => l.id === r.id).say).split(/\s+/).length;
  refWords += n; errWords += Math.round((r.wer / 100) * n);
  console.log(`${r.id} take ${r.take}/${r.takes} ${r.dur.toFixed(2).padStart(5)}s ${String(r.wpm).padStart(3)} wpm  WER ${String(r.wer).padStart(4)}%  ${r.errors.length ? JSON.stringify(r.errors) : ""}${r.asrOnly?.length ? "  (accepted: " + r.asrOnly.join(", ") + ")" : ""}`);
}
console.log(`total speech ${total.toFixed(1)} s, ${refWords} words, ${Math.round((refWords / total) * 60)} wpm, overall WER ${((errWords / refWords) * 100).toFixed(1)}%`);
