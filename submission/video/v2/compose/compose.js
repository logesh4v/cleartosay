// ClearToSay demo compositor. window.setup(timeline) once, then
// window.renderAt(t) for every frame: each scene, caption, camera move and
// animation is a pure function of t, so frames render identically in any
// order and on any worker. All motion uses fractional CSS transforms.
"use strict";
let TL = null;
const $ = (id) => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const easeOut = (u) => 1 - Math.pow(1 - u, 3);
const prog = (t, t0, d = 0.5) => easeOut(clamp((t - t0) / d));
const FADE = 0.7;
const pending = [];

function show(el, p, dy = 24, s0 = 1) {
  el.style.opacity = p.toFixed(4);
  el.style.transform = `translateY(${(dy * (1 - p)).toFixed(2)}px) scale(${(s0 + (1 - s0) * p).toFixed(4)})`;
}
function setSrc(img, src) {
  if (img.getAttribute("src") === src) return;
  img.setAttribute("src", src);
  pending.push(img.decode().catch(() => {}));
}
window.settle = () => Promise.all(pending.splice(0));

// ---- photos: cover the frame, slow push ----------------------------------------
const PHOTOS = {
  "ph-night": { file: "night-laptop.jpg", k: [1.05, 1.13], x: [0, -46], y: [0, -12] },
  "ph-seats": { file: "open-seating.jpg", k: [1.06, 1.15], x: [20, -30], y: [0, 10] },
  "ph-hall": { file: "packed-hall.jpg", k: [1.08, 1.13], x: [0, 0], y: [0, -10] },
};
function sizePhoto(img) {
  const w = img.naturalWidth, h = img.naturalHeight, base = Math.max(1924 / w, 1084 / h);
  img.style.width = `${w * base}px`;
  img.style.height = `${h * base}px`;
}
function kenBurns(id, u) {
  const p = PHOTOS[id], e = u; // constant speed reads as a real camera move
  const k = p.k[0] + (p.k[1] - p.k[0]) * e, x = p.x[0] + (p.x[1] - p.x[0]) * e, y = p.y[0] + (p.y[1] - p.y[0]) * e;
  $(id).style.transform = `translate(-50%, -50%) translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${k.toFixed(5)})`;
}

// ---- virtual camera over a page image (CSS px of the recorded window) ------------
function camTransform(el, pageW, pageH, cx, cy, z) {
  const hw = 720 / z, hh = 405 / z;
  cx = clamp(cx, hw, pageW - hw);
  cy = clamp(cy, hh, pageH - hh);
  const S = (1920 / 1440) * z;
  el.style.transform = `translate(${(960 - cx * S).toFixed(3)}px, ${(540 - cy * S).toFixed(3)}px) scale(${S.toFixed(5)})`;
}
const CREEP = 0.006, CREEP_MAX = 4;
function camAt(keys, t) {
  let i = 0;
  for (let k = 0; k < keys.length; k++) if (keys[k].t - keys[k].move <= t) i = k;
  const K = keys[i];
  const crept = (k, at) => keys[k].z * (1 + CREEP * clamp(at - keys[k].t, 0, CREEP_MAX));
  if (i > 0 && t < K.t) {
    const P = keys[i - 1], t0 = K.t - K.move, u = ease(clamp((t - t0) / K.move));
    const z0 = crept(i - 1, t0);
    return { cx: P.cx + (K.cx - P.cx) * u, cy: P.cy + (K.cy - P.cy) * u, z: z0 * Math.pow(K.z / z0, u) };
  }
  return { cx: K.cx, cy: K.cy, z: crept(i, t) };
}

// ---- seat map ------------------------------------------------------------------------
const SVGNS = "http://www.w3.org/2000/svg";
const svgEl = (name, attrs, parent) => { const e = document.createElementNS(SVGNS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent?.appendChild(e); return e; };
let seated = [], standing = [], seatRects = [];
function buildSeatMap() {
  const svg = $("cm-svg");
  const stage = svgEl("g", {}, svg);
  svgEl("rect", { x: 300, y: 8, width: 600, height: 34, rx: 10, fill: "rgba(255,255,255,.1)", stroke: "rgba(255,255,255,.3)", "stroke-width": 1.5 }, stage);
  svgEl("text", { x: 600, y: 32, "text-anchor": "middle", fill: "rgba(255,255,255,.75)", "font-family": "Avenir Next", "font-weight": 700, "font-size": 18, "letter-spacing": 4 }, stage).textContent = "STAGE";
  const W = 64, H = 46, GX = 14, GY = 12, AISLE = 84, X0 = (1200 - (10 * W + 8 * GX + AISLE)) / 2, Y0 = 80;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 10; c++) {
    const x = X0 + c * (W + GX) + (c >= 5 ? AISLE - GX : 0), y = Y0 + r * (H + GY);
    seatRects.push(svgEl("rect", { x, y, width: W, height: H, rx: 9, fill: "rgba(255,255,255,.05)", stroke: "rgba(255,255,255,.42)", "stroke-width": 2 }, svg));
    seated.push(svgEl("circle", { cx: x + W / 2, cy: y + H / 2, r: 14, fill: "#e9efe9", opacity: 0 }, svg));
  }
  // 40 people standing: in the aisle, at the sides and at the back (fixed pseudo-random spots)
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const spots = [];
  for (let i = 0; i < 8; i++) spots.push([600 + (rnd() - 0.5) * 34, Y0 + 24 + i * 58]);
  for (let i = 0; i < 12; i++) spots.push([70 + (i % 2) * 52 + rnd() * 14, Y0 + 10 + Math.floor(i / 2) * 78 + rnd() * 12]);
  for (let i = 0; i < 12; i++) spots.push([1078 + (i % 2) * 52 + rnd() * 14, Y0 + 10 + Math.floor(i / 2) * 78 + rnd() * 12]);
  for (let i = 0; i < 8; i++) spots.push([250 + i * 100 + rnd() * 30, Y0 + 8 * (H + GY) + 22 + rnd() * 14]);
  for (const [x, y] of spots) standing.push(svgEl("circle", { cx: x, cy: y, r: 15, fill: "#ef6a49", stroke: "#ffd2c5", "stroke-width": 2.5, opacity: 0 }, svg));
}

// ---- explainer sentence --------------------------------------------------------------
const SENT = [["The meetup", "who", "who"], [" "], ["is on", "what", "what"], [" "], ["23 January 2027", "date", "which date"], [". "], ["Hall B", "who", "who"], [" "], ["has", "what", "what"], [" "], ["120 seats", "num", "how many"], ["."]];
function buildSentence() {
  const box = $("ah-sent");
  for (const [txt, role, label] of SENT) {
    if (!role) { box.appendChild(document.createTextNode(txt)); continue; }
    const w = document.createElement("span");
    w.className = `w r-${role}`;
    w.dataset.role = role;
    w.innerHTML = `${txt}<u></u><s>${label}</s>`;
    box.appendChild(w);
  }
}

// ---- dot grids ----------------------------------------------------------------------
const grids = {};
function buildGrid(id, cols, rows, pitch, r) {
  const svg = $(id), dots = [];
  for (let i = 0; i < cols * rows; i++) {
    const c = i % cols, rr = Math.floor(i / cols);
    dots.push(svgEl("circle", { cx: pitch / 2 + c * pitch, cy: pitch / 2 + rr * pitch, r, fill: "rgba(255,255,255,.13)", stroke: "rgba(255,255,255,0)", "stroke-width": 3 }, svg));
  }
  grids[id] = dots;
}
// a spread-out order so dots light up across the grid, not row by row
const spread = (n) => Array.from({ length: n }, (_, i) => i).sort((a, b) => ((a * 37) % n) - ((b * 37) % n));

// ---- architecture connectors --------------------------------------------------------
const wires = [];
function buildWires() {
  const svg = $("ar-svg");
  const defs = svgEl("defs", {}, svg);
  const m = svgEl("marker", { id: "arr", viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, defs);
  svgEl("path", { d: "M0 0 L10 5 L0 10 z", fill: "#6fe0b0" }, m);
  for (const d of ["M392 435 L466 435", "M1252 362 L1326 362", "M1252 507 L1326 507", "M760 572 L760 621", "M1032 720 L1106 720"]) {
    const p = svgEl("path", { d, fill: "none", stroke: "#6fe0b0", "stroke-width": 3.5, "stroke-linecap": "round", "marker-end": "url(#arr)", opacity: 0 }, svg);
    wires.push(p);
  }
}

// ---- setup ---------------------------------------------------------------------------
window.setup = async (tl) => {
  TL = tl;
  const A = tl.assets;
  for (const [id, p] of Object.entries(PHOTOS)) { $(id).src = A + p.file; }
  $("la-img").src = A + "landing-full.png";
  $("la-img").style.width = "1440px";
  $("ap-img").style.width = "1440px";
  $("ap-img").style.height = `${tl.app.view.height}px`;
  $("ap-img").src = tl.app.framesDir + tl.app.frames[0].f;
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
  for (const id of Object.keys(PHOTOS)) sizePhoto($(id));
  $("la-img").style.height = `${($("la-img").naturalHeight / $("la-img").naturalWidth) * 1440}px`;
  buildSeatMap();
  buildSentence();
  buildGrid("pr-g1", 8, 8, 45, 15);
  buildGrid("pr-g2", 8, 8, 45, 15);
  buildGrid("pr-g3", 8, 6, 55, 18);
  buildWires();
  for (const g of tl.app.glows) {
    const d = document.createElement("div");
    d.className = `glow${g.color === "hold" ? " hold" : ""}`;
    Object.assign(d.style, { left: `${g.box.x}px`, top: `${g.box.y}px`, width: `${g.box.w}px`, height: `${g.box.h}px` });
    $("ap-glows").appendChild(d);
    g.el = d;
  }
  $("cl-credits").textContent = tl.credits;
  await document.fonts.ready;
};

// ---- per-scene renderers ----------------------------------------------------------------
const C = () => TL.cues;
const scene = (id) => TL.scenes.find((s) => s.id === id);
const R = {
  "cold-night"(t, s) {
    kenBurns("ph-night", (t - s.start) / (s.end - s.start));
    show($("cn-eye"), prog(t, 0.95, 0.7), 14);
    show($("cn-1"), prog(t, C().post - 0.2, 0.55), 30);
    show($("cn-2"), prog(t, C().members - 0.25, 0.6), 30);
  },
  "cold-seats"(t, s) {
    kenBurns("ph-seats", (t - s.start) / (s.end - s.start));
    show($("cs-120"), prog(t, C().poster120 - 0.18, 0.5), 40, 0.92);
    show($("cs-80"), prog(t, C().venue80 - 0.18, 0.5), 40, 0.92);
    show($("cs-ne"), prog(t, C().venue80 + 0.3, 0.45), 0, 0.6);
  },
  "cold-map"(t, s) {
    kenBurns("ph-hall", (t - s.start) / (s.end - s.start));
    show($("cm-head"), prog(t, s.start + 0.35, 0.6), 18);
    const pa = prog(t, s.start + 0.25, 0.5);
    $("cm-svg").style.opacity = pa.toFixed(3);
    const t0 = C().postThat + 0.05;
    seated.forEach((c, i) => c.setAttribute("opacity", prog(t, t0 + i * 0.0125, 0.22).toFixed(3)));
    const t1 = C().map40 - 0.12;
    standing.forEach((c, j) => {
      const p = prog(t, t1 + j * 0.021, 0.28);
      c.setAttribute("opacity", p.toFixed(3));
      c.setAttribute("r", (15 * (0.4 + 0.6 * p) + 3 * Math.sin(Math.PI * clamp(p)) * (1 - p)).toFixed(2));
    });
    show($("cm-label"), prog(t, C().nowhere - 0.25, 0.5), 20);
  },
  title(t, s) {
    const p = prog(t, s.start + 0.15, 0.65);
    $("ti-logo").style.opacity = p;
    $("ti-logo").style.transform = `scale(${(0.82 + 0.18 * p).toFixed(4)})`;
    const ck = $("ti-check"), u = ease(clamp((t - s.start - 0.45) / 0.65));
    ck.setAttribute("stroke-dasharray", "22");
    ck.setAttribute("stroke-dashoffset", (22 * (1 - u)).toFixed(3));
    show($("ti-word"), prog(t, s.start + 0.6, 0.7), 26);
    show($("ti-tag"), prog(t, s.start + 1.15, 0.7), 18);
    show($("ti-comp"), prog(t, C().built - 0.25, 0.6), 14);
  },
  landing(t, s) {
    const u = ease(clamp((t - s.start) / (s.end - s.start)));
    camTransform($("la-cam"), 1440, parseFloat($("la-img").style.height), 720, 345 + 6 * u, 1.19 + 0.07 * u);
  },
  app(t, s) {
    const A = TL.app;
    let r = 0;
    for (const m of A.map) { if (t <= m.o1) { r = m.r0 + Math.max(0, t - m.o0); break; } r = m.r0 + (m.o1 - m.o0); }
    let lo = 0, hi = A.frames.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (A.frames[mid].t <= r) lo = mid; else hi = mid - 1; }
    setSrc($("ap-img"), A.framesDir + A.frames[lo].f);
    const c = camAt(A.cam, t);
    camTransform($("ap-cam"), 1440, A.view.height, c.cx, c.cy, c.z);
    for (const g of A.glows) {
      const p = clamp((t - g.t0) / 0.3) * clamp((g.t1 - t) / 0.35);
      g.el.style.opacity = p.toFixed(3);
      g.el.style.transform = g.ring ? `scale(${(1.25 - 0.25 * easeOut(clamp((t - g.t0) / 0.4))).toFixed(4)})` : "none";
    }
  },
  aha(t, s) {
    show(document.querySelector("#s-aha .head"), prog(t, s.start + 0.35, 0.7), 20);
    show($("ah-1"), prog(t, s.start + 1.0, 0.6), 18);
    const at = { who: C().who, what: C().what, num: C().howMany, date: C().whichDate };
    document.querySelectorAll("#ah-sent .w").forEach((w) => {
      const p = prog(t, at[w.dataset.role] - 0.1, 0.4);
      w.querySelector("u").style.transform = `scaleX(${p.toFixed(4)})`;
      w.querySelector("s").style.opacity = p.toFixed(3);
    });
    show($("ah-2"), prog(t, C().plainCode - 0.25, 0.55), 18);
    show($("ah-rowA"), prog(t, C().plainCode + 0.2, 0.5), 16);
    show($("ah-rowB"), prog(t, C().slotBySlot - 0.15, 0.5), 16);
    show($("ah-3"), prog(t, C().wrongGuess - 0.15, 0.55), 16);
    const n = prog(t, C().neverClear - 0.1, 0.35);
    $("ah-never").style.textShadow = `0 0 ${(22 * n).toFixed(1)}px rgba(111,224,176,${(0.55 * n).toFixed(3)})`;
  },
  proof(t, s) {
    show(document.querySelector("#s-proof .head"), prog(t, s.start + 0.35, 0.7), 20);
    show($("pr-grids"), prog(t, C().tricky64 - 0.1, 0.6), 18);
    show($("pr-foot"), prog(t, C().tricky64 + 1.2, 0.6), 10);
    const g1 = grids["pr-g1"], g2 = grids["pr-g2"], g3 = grids["pr-g3"];
    const o1 = spread(64), t1 = C().called60 - 0.05;
    let lit = 0;
    o1.forEach((d, k) => {
      const el = g1[d];
      if (k < 60) {
        const p = prog(t, t1 + k * 0.017, 0.18);
        if (p > 0.5) lit++;
        el.setAttribute("fill", p > 0 ? `rgba(239,106,73,${(0.13 + 0.87 * p).toFixed(3)})` : "rgba(255,255,255,.13)");
      } else {
        const p = prog(t, t1 + 60 * 0.017, 0.3);
        el.setAttribute("stroke", `rgba(111,224,176,${p.toFixed(3)})`);
        el.setAttribute("fill", `rgba(255,255,255,${(0.13 * (1 - p)).toFixed(3)})`);
      }
    });
    $("pr-c1").firstChild.nodeValue = String(lit);
    $("pr-c1").style.color = lit ? "var(--hold)" : "var(--text)";
    const t2 = C().codeCheck - 0.05;
    spread(64).forEach((d, k) => {
      const p = prog(t, t2 + k * 0.013, 0.2);
      g2[d].setAttribute("stroke", `rgba(111,224,176,${p.toFixed(3)})`);
      g2[d].setAttribute("fill", `rgba(255,255,255,${(0.13 * (1 - p)).toFixed(3)})`);
    });
    const z = prog(t, C().zero - 0.1, 0.35);
    $("pr-c2").style.transform = `scale(${(1 + 0.12 * Math.sin(Math.PI * z) ).toFixed(4)})`;
    $("pr-c2").style.transformOrigin = "0 50%";
    show($("pr-trade"), prog(t, C().tradeOff - 0.15, 0.55), 18);
    const t3 = C().held17 - 0.1, o3 = spread(48);
    o3.forEach((d, k) => {
      const held = k < 17;
      const p = prog(t, t3 + (held ? k * 0.03 : 0.55 + (k - 17) * 0.008), 0.25);
      g3[d].setAttribute("fill", held ? `rgba(240,177,74,${(0.13 + 0.87 * p).toFixed(3)})` : `rgba(47,191,134,${(0.13 + 0.42 * p).toFixed(3)})`);
    });
    $("pr-c3").style.opacity = prog(t, t3, 0.4).toFixed(3);
  },
  arch(t, s) {
    show(document.querySelector("#s-arch .head"), prog(t, s.start + 0.35, 0.7), 20);
    const order = ["ar-browser", "ar-amp", "ar-nova", "ar-ver", "ar-rec", "ar-gw"];
    order.forEach((id, i) => show($(id), prog(t, s.start + 0.65 + i * 0.16, 0.55), 22));
    wires.forEach((w, i) => w.setAttribute("opacity", prog(t, s.start + 1.25 + i * 0.12, 0.4).toFixed(3)));
    const a = prog(t, C().amplify - 0.1, 0.4) * (1 - prog(t, C().database + 1.6, 0.5));
    $("ar-amp").style.boxShadow = `0 18px 44px rgba(0,0,0,.3), 0 0 0 ${(3 * a).toFixed(2)}px rgba(111,224,176,.55), 0 0 ${(40 * a).toFixed(1)}px rgba(111,224,176,${(0.35 * a).toFixed(3)})`;
    const pin = prog(t, C().sydney - 0.1, 0.4);
    $("ar-pin").style.color = pin > 0 ? "#b9ffe0" : "";
    $("ar-pin").style.textShadow = `0 0 ${(14 * pin).toFixed(1)}px rgba(111,224,176,${(0.7 * pin).toFixed(3)})`;
    const d = prog(t, C().database - 0.1, 0.4);
    $("ar-c3").style.background = `rgba(47,191,134,${(0.06 + 0.3 * d).toFixed(3)})`;
    $("ar-c3").style.borderColor = `rgba(111,224,176,${(0.14 + 0.7 * d).toFixed(3)})`;
    $("ar-c3").style.color = d > 0.5 ? "#fff" : "";
    show($("ar-cost"), prog(t, C().fraction - 0.25, 0.5), 14);
  },
  close(t, s) {
    const p = prog(t, s.start + 0.3, 0.6);
    $("cl-logo").style.opacity = p;
    $("cl-logo").style.transform = `scale(${(0.85 + 0.15 * p).toFixed(4)})`;
    show($("cl-word"), prog(t, s.start + 0.5, 0.7), 24);
    show($("cl-tag"), prog(t, s.start + 0.95, 0.6), 16);
    show($("cl-url"), prog(t, C().link - 0.6, 0.5), 14);
    show($("cl-hash"), prog(t, C().link - 0.3, 0.5), 14);
    show($("cl-built"), prog(t, C().link + 0.1, 0.5), 12);
    show($("cl-credits"), prog(t, C().link + 0.5, 0.6), 8);
  },
};

// ---- one frame ------------------------------------------------------------------------
window.renderAt = (t) => {
  const last = TL.scenes[TL.scenes.length - 1];
  TL.scenes.forEach((s, i) => {
    const el = $(`s-${s.id}`);
    // dissolve: the incoming scene fades in over the outgoing one, which stays opaque
    let op = i === 0 ? clamp(t / 0.6) : clamp((t - s.start) / (s.fade ?? FADE));
    if (s === last) op *= clamp((TL.total - t) / 1.3);
    const vis = t >= s.start && t <= s.end && op > 0;
    el.style.visibility = vis ? "visible" : "hidden";
    el.style.zIndex = String(i + 1);
    if (!vis) return;
    el.style.opacity = op.toFixed(4);
    R[s.id](t, s);
  });
  // live dot: a soft ring every 1.6 s
  const ph = (t % 1.6) / 1.6;
  document.querySelectorAll(".live i").forEach((d) => { d.style.boxShadow = `0 0 0 ${(10 * ph).toFixed(2)}px rgba(57,217,143,${(0.55 * (1 - ph)).toFixed(3)})`; });
  // caption
  const c = TL.captions.find((x) => t >= x.t0 && t < x.t1);
  const cap = $("cap");
  if (c) {
    if (cap.textContent !== c.text) cap.textContent = c.text;
    const a = (c.fadeIn ? clamp((t - c.t0) / 0.12) : 1) * (c.fadeOut ? clamp((c.t1 - t) / 0.15) : 1);
    cap.style.opacity = a.toFixed(3);
    cap.parentElement.style.opacity = "1";
  } else {
    cap.parentElement.style.opacity = "0";
  }
};
