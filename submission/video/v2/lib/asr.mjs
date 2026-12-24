// Amazon Transcribe streaming: transcribe an audio file (anything ffmpeg
// reads) and return the final text and the words with start and end times in
// seconds. Used to check that every narration line is heard as written, and to
// time the short caption phrases. Region us-east-1; the caller's AWS profile.
import { TranscribeStreamingClient, StartStreamTranscriptionCommand } from "@aws-sdk/client-transcribe-streaming";
import { execFileSync } from "node:child_process";

const client = new TranscribeStreamingClient({ region: "us-east-1" });

export function pcm16k(file) {
  return execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-i", file, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], { maxBuffer: 1 << 28 });
}

async function* chunks(pcm) {
  const step = 3200; // 100 ms of 16 kHz 16-bit mono
  for (let i = 0; i < pcm.length; i += step) {
    yield { AudioEvent: { AudioChunk: pcm.subarray(i, Math.min(i + step, pcm.length)) } };
    await new Promise((r) => setTimeout(r, 20));
  }
  const tail = Buffer.alloc(3200); // 1.5 s of silence so the last words are final
  for (let k = 0; k < 15; k++) {
    yield { AudioEvent: { AudioChunk: tail } };
    await new Promise((r) => setTimeout(r, 20));
  }
}

export async function transcribe(file, languageCode = "en-IN") {
  const res = await client.send(new StartStreamTranscriptionCommand({
    LanguageCode: languageCode, MediaEncoding: "pcm", MediaSampleRateHertz: 16000, AudioStream: chunks(pcm16k(file)),
  }));
  const words = [];
  let text = "";
  for await (const ev of res.TranscriptResultStream) {
    for (const r of ev.TranscriptEvent?.Transcript?.Results ?? []) {
      if (r.IsPartial) continue;
      const alt = r.Alternatives?.[0];
      if (!alt) continue;
      text += (text ? " " : "") + alt.Transcript;
      for (const it of alt.Items ?? []) if (it.Type === "pronunciation") words.push({ w: it.Content, s: it.StartTime, e: it.EndTime });
    }
  }
  return { text, words };
}

// ---- normalising and word error rate ------------------------------------------
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function words999(n) {
  const out = [];
  if (n >= 100) { out.push(ONES[Math.floor(n / 100)], "hundred"); n %= 100; }
  if (n >= 20) { out.push(TENS[Math.floor(n / 10)]); if (n % 10) out.push(ONES[n % 10]); } else if (n || !out.length) out.push(ONES[n]);
  return out;
}
function numWords(n) {
  if (n >= 1000) return [...words999(Math.floor(n / 1000)), "thousand", ...(n % 1000 ? words999(n % 1000) : [])];
  return words999(n);
}
// Lower-case words, digits spelled out, "and"/"a" before "hundred" dropped, so
// "120", "a hundred and twenty" and "one hundred twenty" compare equal.
export function norm(s) {
  const t = s.toLowerCase().replace(/[’']/g, "").replace(/(\d),(\d)/g, "$1$2").replace(/-/g, " ").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean)
    .flatMap((x) => (/^\d+$/.test(x) && x.length < 7 ? numWords(Number(x)) : [x]));
  const out = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "and" && (t[i - 1] === "hundred" || t[i - 1] === "thousand")) continue;
    if ((t[i] === "a" || t[i] === "one") && t[i + 1] === "hundred") continue;
    out.push(t[i]);
  }
  return out;
}
export function wer(ref, hyp) {
  const a = norm(ref), b = norm(hyp);
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const errors = [];
  for (let i = a.length, j = b.length; i > 0 || j > 0;) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && d[i][j] === d[i - 1][j - 1]) { i--; j--; }
    else if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + 1) { errors.unshift(`${a[i - 1]}->${b[j - 1]}`); i--; j--; }
    else if (i > 0 && d[i][j] === d[i - 1][j] + 1) { errors.unshift(`${a[i - 1]}->_`); i--; }
    else { errors.unshift(`_->${b[j - 1]}`); j--; }
  }
  return { wer: a.length ? d[a.length][b.length] / a.length : 0, refWords: a.length, errors };
}
