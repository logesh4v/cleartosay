// Tries wording variants for one line and reports how Transcribe hears each,
// to pick the clearest. node lib/variants.mjs "<variant 1>" "<variant 2>" ...
import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { transcribe, wer } from "./asr.mjs";

const HERE = new URL("..", import.meta.url).pathname;
const { voice } = JSON.parse(readFileSync(`${HERE}script.json`, "utf8"));
const polly = new PollyClient({ region: "us-east-1" });
const dir = "/tmp/ctsv/work/variants";
mkdirSync(dir, { recursive: true });
const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const rows = await Promise.all(process.argv.slice(2).map(async (say, i) => {
  const ssml = `<speak><prosody rate="${voice.rate}">${xml(say).replace(/\[pause (\d+)\]/g, '<break time="$1ms"/>')}</prosody></speak>`;
  const r = await polly.send(new SynthesizeSpeechCommand({ Engine: voice.engine, VoiceId: voice.id, LanguageCode: voice.language, OutputFormat: "mp3", SampleRate: "24000", TextType: "ssml", Text: ssml }));
  const f = `${dir}/v${i}.mp3`;
  writeFileSync(f, Buffer.from(await r.AudioStream.transformToByteArray()));
  const a = await transcribe(f, voice.language);
  const spoken = say.replace(/\[pause \d+\]\s*/g, "");
  return { say, wer: +(wer(spoken, a.text).wer * 100).toFixed(1), errors: wer(spoken, a.text).errors, heard: a.text };
}));
for (const r of rows) console.log(`WER ${String(r.wer).padStart(4)}% ${JSON.stringify(r.errors)}\n   say:   ${r.say}\n   heard: ${r.heard}`);
