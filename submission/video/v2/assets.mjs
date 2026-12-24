// Prepares the still assets the compositor reads: the three photos (sized for
// a slow push at 1920x1080) and the landing-page capture from the recorder.
//   node assets.mjs <photo dir> [work dir]
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
const HERE = new URL(".", import.meta.url).pathname;
const [src, WORK = `${HERE}work`] = process.argv.slice(2);
const out = `${WORK}/assets`;
mkdirSync(out, { recursive: true });
const jpg = (from, to, width) => execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", `${src}/${from}`, "-vf", `scale=${width}:-2:flags=lanczos`, "-q:v", "2", `${out}/${to}`]);
jpg("night-laptop.jpg", "night-laptop.jpg", 3600);
jpg("open-seating.jpg", "open-seating.jpg", 3600);
jpg("packed-hk-07.jpg", "packed-hall.jpg", 2400);
copyFileSync(`${WORK}/rec/landing-full.png`, `${out}/landing-full.png`);
console.log("assets ready in", out);
