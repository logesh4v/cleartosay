// Encodes the rendered frames with the mixed soundtrack into the final MP4,
// then checks the result: streams and duration, loudness, black frames,
// a Transcribe pass over the final audio (word error rate against the whole
// script), and a contact sheet of frames every 4 seconds.
//
//   node finish.mjs <output.mp4> [work dir]
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { transcribe, wer } from "./lib/asr.mjs";

const HERE = new URL(".", import.meta.url).pathname;
const [OUT, WORK = `${HERE}work`] = process.argv.slice(2);
if (!OUT) throw new Error("usage: node finish.mjs <output.mp4> [work dir]");
const tl = JSON.parse(readFileSync(`${WORK}/timeline.json`, "utf8"));
const script = JSON.parse(readFileSync(`${HERE}script.json`, "utf8"));
const run = (args) => spawnSync("ffmpeg", ["-nostdin", "-hide_banner", ...args], { encoding: "utf8", maxBuffer: 1 << 26 });

// ---- encode ---------------------------------------------------------------------
const t0 = Date.now();
const enc = run(["-y", "-framerate", String(tl.fps), "-i", `${WORK}/frames/%06d.jpg`, "-i", `${WORK}/audio/mix.wav`,
  "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p",
  "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-profile:v", "high", "-tune", "film",
  "-x264-params", `keyint=${tl.fps * 2}:min-keyint=${tl.fps}`,
  "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
  "-t", tl.total.toFixed(3), "-movflags", "+faststart", OUT]);
if (enc.status !== 0) { console.error(enc.stderr.slice(-3000)); process.exit(1); }
console.log(`encoded in ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${OUT}`);

// ---- checks -----------------------------------------------------------------------
const report = {};
const p = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate,pix_fmt,color_space,sample_rate,channels,nb_frames", "-of", "json", OUT]).toString());
report.probe = { duration: +(+p.format.duration).toFixed(2), sizeMB: +(p.format.size / 1048576).toFixed(1), kbps: Math.round(p.format.bit_rate / 1000), streams: p.streams };
const lo = run(["-i", OUT, "-vn", "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"]).stderr;
const g = (re) => (lo.match(re) || [])[1];
report.loudness = { I: +g(/I:\s+(-?[\d.]+) LUFS/), LRA: +g(/LRA:\s+([\d.]+) LU/), truePeak: +g(/Peak:\s+(-?[\d.]+) dBFS/) };
const bd = run(["-i", OUT, "-an", "-vf", "blackdetect=d=0.2:pix_th=0.06", "-f", "null", "-"]).stderr;
report.black = [...bd.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => [+m[1], +m[2]]);
mkdirSync(`${WORK}/qa`, { recursive: true });
run(["-y", "-i", OUT, "-vn", "-ac", "1", "-ar", "16000", `${WORK}/qa/final.wav`]);
const asr = await transcribe(`${WORK}/qa/final.wav`, script.voice.language);
const ref = tl.voice.map((v) => script.lines.find((l) => l.id === v.id).say.replace(/\[pause \d+\]\s*/g, "")).join(" ");
const w = wer(ref, asr.text);
const accepted = script.lines.flatMap((l) => l.asrOk ?? []);
const real = w.errors.filter((e) => !accepted.includes(e));
report.speech = { refWords: w.refWords, errors: w.errors, werPct: +((real.length / w.refWords) * 100).toFixed(2), acceptedNameSpellings: w.errors.length - real.length, heard: asr.text };
rmSync(`${WORK}/qa/sheet.jpg`, { force: true });
run(["-y", "-i", OUT, "-vf", "fps=1/4,scale=480:-1,tile=6x7:padding=4:color=white", "-frames:v", "1", "-q:v", "3", `${WORK}/qa/sheet.jpg`]);
writeFileSync(`${WORK}/qa/report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ ...report, speech: { ...report.speech, heard: report.speech.heard.slice(0, 300) + "..." } }, null, 1));
