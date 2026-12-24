// Mixes the soundtrack: the narration lines at their timeline positions, the
// music bed (ducked under the voice, its own ending lined up with the video's
// end), and soft clicks where the recording clicks a button. Two-pass
// loudness normalisation to -14 LUFS integrated, -1.5 dBTP.
//
//   node mix.mjs <music file> [work dir]
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const HERE = new URL(".", import.meta.url).pathname;
const [MUSIC, WORK = `${HERE}work`] = process.argv.slice(2);
if (!MUSIC) throw new Error("usage: node mix.mjs <music file> [work dir]");
const tl = JSON.parse(readFileSync(`${WORK}/timeline.json`, "utf8"));
const out = `${WORK}/audio`;
mkdirSync(out, { recursive: true });
const ff = (args) => execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-y", ...args], { maxBuffer: 1 << 26 }).toString();
const probe = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());
const T = tl.total.toFixed(3);

// 1) narration: every line at its start time, lightly compressed, high-passed
const vin = [], vf = [];
tl.voice.forEach((v, i) => {
  vin.push("-i", `${WORK}/tts/${v.id}.wav`);
  const ms = Math.round(v.t * 1000);
  vf.push(`[${i}:a]aformat=sample_rates=48000:channel_layouts=mono,adelay=${ms}:all=1[v${i}]`);
});
vf.push(`${tl.voice.map((_, i) => `[v${i}]`).join("")}amix=inputs=${tl.voice.length}:normalize=0:dropout_transition=0,` +
  `highpass=f=70,acompressor=threshold=0.125:ratio=2.2:attack=6:release=140:makeup=1.2,apad=whole_dur=${T},atrim=0:${T}[vo]`);
ff([...vin, "-filter_complex", vf.join(";"), "-map", "[vo]", "-c:a", "pcm_s24le", `${out}/voice.wav`]);

// 2) music: aligned so the track's own ending lands at the end of the video
const mlen = probe(MUSIC);
const offset = Math.max(0, mlen - (tl.total - 0.25));
const fadeOutAt = (tl.total - 3.0).toFixed(3);
const tail = (tl.voice.at(-1).end + 0.25).toFixed(3); // after the last line the music comes up for the ending
ff(["-ss", offset.toFixed(3), "-i", MUSIC, "-af",
  `aresample=48000,aformat=channel_layouts=stereo,atrim=0:${T},asetpts=PTS-STARTPTS,volume=-10dB,volume='if(gt(t,${tail}),1.0+0.6*min(1,(t-${tail})/1.2),1)':eval=frame,afade=t=in:st=0:d=1.6,afade=t=out:st=${fadeOutAt}:d=3.0,apad=whole_dur=${T},atrim=0:${T}`,
  "-c:a", "pcm_s24le", `${out}/music.wav`]);

// 3) clicks: a 22 ms filtered noise tick at each recorded button press
ff(["-f", "lavfi", "-i", "anoisesrc=d=0.022:c=pink:a=0.5:r=48000", "-af", "highpass=f=1400,lowpass=f=7000,afade=t=out:st=0.003:d=0.019,volume=-17dB", "-ac", "1", `${out}/click.wav`]);
const cin = [], cf = [];
tl.app.clicks.forEach((c, i) => { cin.push("-i", `${out}/click.wav`); cf.push(`[${i}:a]adelay=${Math.round(c * 1000)}:all=1[c${i}]`); });
cf.push(`${tl.app.clicks.map((_, i) => `[c${i}]`).join("")}amix=inputs=${tl.app.clicks.length}:normalize=0,aformat=sample_rates=48000:channel_layouts=stereo,apad=whole_dur=${T},atrim=0:${T}[ck]`);
ff([...cin, "-filter_complex", cf.join(";"), "-map", "[ck]", "-c:a", "pcm_s24le", `${out}/clicks.wav`]);

// 4) mix: music ducked under the voice (sidechain), then sum
const graph = "[1:a]asplit=2[vk][vm];[0:a][vk]sidechaincompress=threshold=0.02:ratio=3:attack=30:release=600:makeup=1[md];[md]asplit=2[mduck][mqa];" +
  "[vm]aformat=channel_layouts=stereo[vs];[vs][mduck][2:a]amix=inputs=3:normalize=0:weights=1 1 1[mix]";
ff(["-i", `${out}/music.wav`, "-i", `${out}/voice.wav`, "-i", `${out}/clicks.wav`, "-filter_complex", graph, "-map", "[mix]", "-c:a", "pcm_s24le", `${out}/premix.wav`, "-map", "[mqa]", "-c:a", "pcm_s24le", `${out}/music-ducked.wav`]);

// 5) two-pass loudness normalisation
const s = spawnSync("ffmpeg", ["-nostdin", "-hide_banner", "-i", `${out}/premix.wav`, "-af", "loudnorm=I=-14:TP=-2.2:LRA=11:print_format=json", "-f", "null", "-"], { encoding: "utf8" });
const m = JSON.parse(s.stderr.slice(s.stderr.lastIndexOf("{"), s.stderr.lastIndexOf("}") + 1));
ff(["-i", `${out}/premix.wav`, "-af",
  `loudnorm=I=-14:TP=-2.2:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000`,
  "-c:a", "pcm_s24le", `${out}/mix.wav`]);
writeFileSync(`${out}/mix.json`, JSON.stringify({ music: MUSIC, musicOffset: +offset.toFixed(3), measured: m }, null, 1));
console.log(`music offset ${offset.toFixed(2)} s; premix ${m.input_i} LUFS, TP ${m.input_tp} -> ${out}/mix.wav`);
