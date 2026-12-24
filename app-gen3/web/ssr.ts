// Build-time pre-render of the landing page's recorded results (bundle.mjs
// runs this once and writes the HTML into public/index.html), so the page
// shows real result cards with no JavaScript and no backend call. The browser
// bundle uses the same renderers for the example tabs.
import exampleData from "./examples.json";
import { renderExamples, renderHero, renderTryBox, type ExampleData } from "./render.ts";

const data = exampleData as unknown as ExampleData;
export const hero = `${renderHero(data, "Wrong number")}<p class="fine">Recorded from this live app on ${new Date(data.capturedAt).toUTCString().slice(5, 16)}. Synthetic test team.</p>`;
export const examples = renderExamples(data, 0);
export const tryBox = renderTryBox(data);
