// ---------------------------------------------------------------------------
// Image Editing — client-side manual editor (no server, no AI)
//   1. Adjust          brightness, contrast, blur, JPEG, beauty, smoothness …
//   2. Crop & replace  select a region, erase it, paste another image (e.g. a
//                      signature) as a movable layer, crop; edits go into a
//                      ground-truth manipulation mask
//   3. Capture         screenshot / print & scan / mobile capture / viewpoint /
//                      glare / occlusion / blur / low-res / JPEG simulation
//   4. Save            JPG, PNG, PDF, WebP under a file-size limit; batch ZIP
// ---------------------------------------------------------------------------

import { $, $$, LS } from "./common.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const DEG = Math.PI / 180;

// =========================================================================
// Parameter schemas
// =========================================================================
const ADJ = [
  { k: "brightness", l: "Brightness", min: -100, max: 100, d: 0 },
  { k: "contrast", l: "Contrast", min: -100, max: 100, d: 0 },
  { k: "saturation", l: "Saturation", min: -100, max: 100, d: 0 },
  { k: "gamma", l: "Gamma", min: 0.3, max: 3, step: 0.01, d: 1 },
  { k: "temperature", l: "Warmth", min: -50, max: 50, d: 0 },
  { k: "sharpen", l: "Sharpen", min: 0, max: 100, d: 0 },
  { k: "blur", l: "Blur (px)", min: 0, max: 20, step: 0.1, d: 0 },
  { k: "smooth", l: "Smoothness (keeps edges)", min: 0, max: 100, d: 0 },
  { k: "beauty", l: "Beauty (skin smoothing)", min: 0, max: 100, d: 0 },
  { k: "noise", l: "Noise / grain", min: 0, max: 50, d: 0 },
  { k: "jpegQ", l: "JPEG quality (100 = off)", min: 5, max: 100, d: 100 },
  { k: "jpegRounds", l: "JPEG re-compressions", min: 1, max: 5, d: 1 },
];

const LAYER = [
  { k: "opacity", l: "Opacity %", min: 0, max: 100, d: 100 },
  { k: "white", l: "Remove white background", min: 0, max: 100, d: 35 },
  { k: "lbright", l: "Brightness", min: -100, max: 100, d: 0 },
  { k: "lcontrast", l: "Contrast", min: -100, max: 100, d: 0 },
  { k: "lblur", l: "Blur (px)", min: 0, max: 6, step: 0.1, d: 0 },
  { k: "feather", l: "Feather edges %", min: 0, max: 50, d: 0 },
  { k: "rot", l: "Rotation °", min: -45, max: 45, step: 0.5, d: 0 },
];

const ACQ_GROUPS = [
  { t: "Viewpoint & perspective", items: [
    { k: "yaw", l: "Yaw: left/right tilt °", min: -45, max: 45, step: 0.5, d: 0 },
    { k: "pitch", l: "Pitch: top/bottom tilt °", min: -45, max: 45, step: 0.5, d: 0 },
    { k: "roll", l: "Roll: rotation °", min: -180, max: 180, step: 0.5, d: 0 },
    { k: "zoom", l: "Card size in frame", min: 0.3, max: 1.5, step: 0.01, d: 1 },
    { k: "margin", l: "Extra frame around card %", min: 0, max: 100, d: 0 },
    { k: "offX", l: "Shift X %", min: -40, max: 40, step: 0.5, d: 0 },
    { k: "offY", l: "Shift Y %", min: -40, max: 40, step: 0.5, d: 0 },
    { k: "lens", l: "Lens: low = wide angle, strong perspective", min: 0.6, max: 5, step: 0.05, d: 1.6 },
  ]},
  { t: "Background surface", items: [
    { k: "bg", l: "Surface", type: "select", d: "desk", opts: [["desk", "Wooden desk"], ["table", "Grey table"], ["fabric", "Dark fabric"], ["paper", "White paper / scanner lid"], ["black", "Black"], ["custom", "Custom colour"], ["image", "Your photo…"]] },
    { k: "bgColor", l: "Custom colour", type: "color", d: "#6f7d8c" },
    { k: "castShadow", l: "Card shadow", min: 0, max: 100, d: 35 },
  ]},
  { t: "Print & scan", items: [
    { k: "print", l: "Print fading & ink bleed", min: 0, max: 100, d: 0 },
    { k: "halftone", l: "Halftone dots", min: 0, max: 100, d: 0 },
    { k: "paper", l: "Paper texture & tint", min: 0, max: 100, d: 0 },
    { k: "scanLines", l: "Scanner streaks", min: 0, max: 100, d: 0 },
  ]},
  { t: "Screenshot & screen recapture", items: [
    { k: "shot", l: "Phone screenshot frame", type: "select", d: "off", opts: [["off", "Off"], ["portrait", "Portrait phone"], ["landscape", "Landscape phone"]] },
    { k: "shotTheme", l: "Viewer theme", type: "select", d: "dark", opts: [["dark", "Dark"], ["light", "Light"]] },
    { k: "shotFill", l: "Card fills screen %", min: 50, max: 100, d: 94 },
    { k: "shotRes", l: "Screen resolution %", min: 20, max: 100, d: 60 },
    { k: "moire", l: "Moiré (photo of a screen)", min: 0, max: 100, d: 0 },
  ]},
  { t: "Lighting & glare", items: [
    { k: "light", l: "Uneven lighting", min: 0, max: 100, d: 0 },
    { k: "lightAngle", l: "Light direction °", min: 0, max: 360, d: 135 },
    { k: "glare", l: "Glare intensity", min: 0, max: 100, d: 0 },
    { k: "glareX", l: "Glare X %", min: 0, max: 100, d: 65 },
    { k: "glareY", l: "Glare Y %", min: 0, max: 100, d: 40 },
    { k: "glareSize", l: "Glare size %", min: 3, max: 80, d: 22 },
    { k: "vignette", l: "Vignette", min: 0, max: 100, d: 0 },
    { k: "exposure", l: "Exposure", min: -100, max: 100, d: 0 },
    { k: "temp", l: "Colour cast: cool ↔ warm", min: -50, max: 50, d: 0 },
  ]},
  { t: "Partial occlusion", items: [
    { k: "occ", l: "Occluder", type: "select", d: "none", opts: [["none", "None"], ["finger", "Finger / thumb"], ["shadow", "Hand or phone shadow"], ["paper", "Paper / sticker"], ["clip", "Dark object (pen, clip)"]] },
    { k: "occX", l: "Position X %", min: 0, max: 100, d: 88 },
    { k: "occY", l: "Position Y %", min: 0, max: 100, d: 78 },
    { k: "occSize", l: "Size %", min: 3, max: 60, d: 16 },
    { k: "occAngle", l: "Angle °", min: -180, max: 180, d: 35 },
  ]},
  { t: "Blur", items: [
    { k: "defocus", l: "Defocus blur (px)", min: 0, max: 15, step: 0.1, d: 0 },
    { k: "motion", l: "Motion blur length (px)", min: 0, max: 60, step: 0.5, d: 0 },
    { k: "motionAngle", l: "Motion direction °", min: 0, max: 180, d: 0 },
  ]},
  { t: "Sensor, resolution & compression", items: [
    { k: "lowres", l: "Resolution %", min: 5, max: 100, d: 100 },
    { k: "lowresRestore", l: "Upscale back to the original size", type: "check", d: false },
    { k: "sensorNoise", l: "Sensor noise", min: 0, max: 50, d: 0 },
    { k: "cjpegQ", l: "JPEG quality (100 = off)", min: 5, max: 100, d: 100 },
    { k: "cjpegRounds", l: "JPEG re-compressions", min: 1, max: 5, d: 1 },
  ]},
];
const ACQ_ITEMS = ACQ_GROUPS.flatMap((g) => g.items);
const ACQ_BY_KEY = Object.fromEntries(ACQ_ITEMS.map((i) => [i.k, i]));

const ICON = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
// Each chip: fixed values, or [min, max, default] ranges, or { pick: [...], d } choices.
const CHIPS = [
  { id: "digital", l: "Digital original", icon: ICON('<circle cx="9" cy="8" r="2"/><path d="M3 19l6-6 4 4 3-3 5 5H3z"/>') },
  { id: "mobile", l: "Mobile capture", icon: ICON('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>'),
    set: { yaw: [-10, 10, 7], pitch: [-12, 12, -8], roll: [-6, 6, -3], zoom: [0.75, 0.95, 0.85], margin: [18, 40, 28], lens: [1.2, 2, 1.5], bg: { pick: ["desk", "table", "fabric"], d: "desk" }, castShadow: [25, 50, 35], light: [10, 35, 22], vignette: [10, 35, 22], sensorNoise: [3, 9, 5], defocus: [0, 1.2, 0.6], temp: [-6, 14, 8], cjpegQ: [70, 90, 82] } },
  { id: "print", l: "Print and scan", icon: ICON('<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>'),
    set: { print: [35, 70, 50], halftone: [15, 45, 28], paper: [30, 70, 45], scanLines: [10, 40, 20], roll: [-2, 2, 0.8], zoom: [0.92, 0.98, 0.95], margin: [4, 10, 6], bg: "paper", castShadow: [0, 10, 4], light: [5, 15, 8], sensorNoise: [1, 4, 2], cjpegQ: [80, 95, 90] } },
  { id: "screenshot", l: "Screenshot", icon: ICON('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M9.5 8h5v6h-5z"/>'),
    set: { shot: { pick: ["portrait", "landscape"], d: "portrait" }, shotTheme: { pick: ["dark", "light"], d: "dark" }, shotRes: [40, 85, 60], shotFill: [85, 100, 94] } },
  { id: "screen", l: "Screen recapture", icon: ICON('<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/><path d="M6 7l12 6M6 10l9 5"/>'),
    set: { moire: [30, 75, 45], yaw: [-8, 8, 4], pitch: [-8, 8, -5], zoom: [0.85, 1, 0.92], margin: [10, 25, 14], bg: "black", castShadow: 0, sensorNoise: [3, 8, 5], cjpegQ: [70, 90, 80], vignette: [10, 30, 18] } },
  { id: "perspective", l: "Perspective variation", icon: ICON('<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/>'),
    set: { yaw: [-30, 30, 22], pitch: [-30, 30, -18], roll: [-15, 15, 6], zoom: [0.6, 0.85, 0.72], margin: [30, 60, 40], lens: [0.9, 1.6, 1.1], bg: { pick: ["table", "desk", "fabric"], d: "table" }, castShadow: [20, 45, 30] } },
  { id: "glare", l: "Light and glare", icon: ICON('<circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>'),
    set: { glare: [45, 90, 70], glareX: [15, 85, 62], glareY: [15, 85, 38], glareSize: [12, 35, 22], light: [15, 40, 25], lightAngle: [0, 360, 135] } },
  { id: "occlusion", l: "Partial occlusion", icon: ICON('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M13 19c0-4 2-7 8-8"/>'),
    set: { occ: { pick: ["finger", "shadow", "paper", "clip"], d: "finger" }, occX: [5, 95, 88], occY: [55, 95, 78], occSize: [10, 22, 16], occAngle: [-90, 90, 35] } },
  { id: "jpeg", l: "JPEG compression", icon: ICON('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M10 9v2M10 13v2M10 17v1"/>'),
    set: { cjpegQ: [12, 55, 30], cjpegRounds: [1, 3, 2] } },
  { id: "motion", l: "Motion blur", icon: ICON('<path d="M3 8h7M2 12h9M3 16h7"/><circle cx="16" cy="12" r="4"/>'),
    set: { motion: [5, 24, 12], motionAngle: [0, 180, 15] } },
  { id: "lowres", l: "Low resolution", icon: ICON('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h6v6H3M9 15h6v6M15 3v6h6"/>'),
    set: { lowres: [15, 45, 30], lowresRestore: false } },
];
const CHIP_BY_ID = Object.fromEntries(CHIPS.map((c) => [c.id, c]));

const defaults = (schema) => Object.fromEntries(schema.map((i) => [i.k, i.d]));

// =========================================================================
// State
// =========================================================================
const state = {
  queue: [],            // { id, name, file, url, base?, mask?, log?, edited }
  cur: -1,
  orig: null,           // original canvas (for compare)
  base: null,           // committed image (full res)
  mask: null,           // manipulation mask (full res, white = edited)
  log: [],              // edit log
  undo: [], redo: [],
  basePrev: null,       // { s, canvas }
  adj: defaults(ADJ),
  adjScope: "whole",
  acq: { ...defaults(ACQ_ITEMS), seed: 1 },
  chips: new Set(),
  sel: null,            // { x, y, w, h } full-res coords
  layer: null,          // floating layer
  ly: defaults(LAYER),
  tab: "adjust",
  zoom: 1,
  previewMax: 1800,
  bgImage: null,
  showOrig: false, showMask: false,
  tok: 0,
  lastOut: null,        // { w, h } full-res output size of the last preview
  fnameDirty: false,
};

// =========================================================================
// Canvas & pixel helpers
// =========================================================================
function mk(w, h) { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const ctx2 = (c) => c.getContext("2d", { willReadFrequently: true });
function clone(c) { const n = mk(c.width, c.height); n.getContext("2d").drawImage(c, 0, 0); return n; }
function scaleCanvas(src, w, h) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  let c = src;
  while (c.width / 2 >= w && c.height / 2 >= h) {
    const n = mk(c.width / 2, c.height / 2); const x = n.getContext("2d");
    x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, n.width, n.height); c = n;
  }
  const out = mk(w, h); const x = out.getContext("2d");
  x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, w, h); return out;
}
function crop(src, r) { const c = mk(r.w, r.h); c.getContext("2d").drawImage(src, -Math.round(r.x), -Math.round(r.y)); return c; }
function blankMask(w, h) { const m = mk(w, h); const x = m.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, w, h); return m; }
function hexRgb(h) { const n = parseInt(h.replace("#", ""), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rngFor = (seed, salt) => mulberry32((seed * 7919 + salt * 104729) | 0);
const gauss = (r) => (r() + r() + r() - 1.5) * 2;

function encode(c, type, q) {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Encoding failed (image too large for this browser?)"))), type, q));
}
async function blobToCanvas(b) {
  const bmp = await createImageBitmap(b, { imageOrientation: "from-image" }).catch(() => createImageBitmap(b));
  const c = mk(bmp.width, bmp.height); c.getContext("2d").drawImage(bmp, 0, 0); bmp.close?.(); return c;
}
async function jpegRound(c, q, n) { for (let i = 0; i < n; i++) c = await blobToCanvas(await encode(c, "image/jpeg", q)); return c; }

// ---- separable box blur (nc channels), 3 passes ≈ gaussian
function boxH(src, dst, w, h, r, nc) {
  const k = 1 / (r + r + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w * nc;
    for (let c = 0; c < nc; c++) {
      const first = src[row + c], last = src[row + (w - 1) * nc + c];
      let acc = (r + 1) * first;
      for (let j = 0; j < r; j++) acc += src[row + Math.min(j, w - 1) * nc + c];
      for (let x = 0; x < w; x++) {
        const xa = x + r, xs = x - r - 1;
        acc += (xa < w ? src[row + xa * nc + c] : last) - (xs >= 0 ? src[row + xs * nc + c] : first);
        dst[row + x * nc + c] = acc * k;
      }
    }
  }
}
function boxV(src, dst, w, h, r, nc) {
  const k = 1 / (r + r + 1), stride = w * nc;
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < nc; c++) {
      const col = x * nc + c;
      const first = src[col], last = src[(h - 1) * stride + col];
      let acc = (r + 1) * first;
      for (let j = 0; j < r; j++) acc += src[Math.min(j, h - 1) * stride + col];
      for (let y = 0; y < h; y++) {
        const ya = y + r, ys = y - r - 1;
        acc += (ya < h ? src[ya * stride + col] : last) - (ys >= 0 ? src[ys * stride + col] : first);
        dst[y * stride + col] = acc * k;
      }
    }
  }
}
function boxesForGauss(sigma, n = 3) {
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(wIdeal); if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  return Array.from({ length: n }, (_, i) => (i < m ? wl : wu));
}
/** Gaussian blur of a Float32Array / typed array in place. */
function blurArr(arr, w, h, sigma, nc) {
  if (sigma < 0.25) return arr;
  const a = arr instanceof Float32Array ? arr : new Float32Array(arr);
  const tmp = new Float32Array(a.length);
  for (const b of boxesForGauss(sigma)) { const r = Math.max(0, (b - 1) >> 1); if (!r) continue; boxH(a, tmp, w, h, r, nc); boxV(tmp, a, w, h, r, nc); }
  if (a !== arr) arr.set(a);
  return arr;
}
/** Gaussian blur a canvas (fast path for big sigma: blur at reduced size). */
function blurCanvas(c, sigma) {
  if (sigma < 0.25) return c;
  if (sigma > 6) {
    const f = 3 / sigma;
    const small = scaleCanvas(c, c.width * f, c.height * f);
    blurCanvas(small, 3);
    const x = c.getContext("2d"); x.clearRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = "high"; x.drawImage(small, 0, 0, c.width, c.height); return c;
  }
  const x = ctx2(c), img = x.getImageData(0, 0, c.width, c.height);
  blurArr(img.data, c.width, c.height, sigma, 4); x.putImageData(img, 0, 0); return c;
}

/** Smooth value noise in [-1, 1]. */
function noiseField(w, h, cell, rng) {
  cell = Math.max(1, cell);
  const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2;
  const g = new Float32Array(gw * gh); for (let i = 0; i < g.length; i++) g[i] = rng() * 2 - 1;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y / cell, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < w; x++) {
      const fx = x / cell, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
      const i0 = iy * gw + ix, a = g[i0], b = g[i0 + 1], c = g[i0 + gw], d = g[i0 + gw + 1];
      out[y * w + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    }
  }
  return out;
}

// =========================================================================
// 1 · Adjustments
// =========================================================================
const adjNeutral = (p) => ADJ.every((i) => p[i.k] === i.d);

/** Edge-preserving smoothing: blend toward a blur where the local difference is small. */
function edgePreserve(d, w, h, amt, sigma, k, weightMask) {
  const b = blurArr(new Float32Array(d), w, h, sigma, 4);
  const inv = 1 / (2 * k * k);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const dy = 0.299 * (d[i] - b[i]) + 0.587 * (d[i + 1] - b[i + 1]) + 0.114 * (d[i + 2] - b[i + 2]);
    let wgt = Math.exp(-dy * dy * inv) * amt;
    if (weightMask) wgt *= weightMask[p];
    if (wgt <= 0.001) continue;
    d[i] += (b[i] - d[i]) * wgt; d[i + 1] += (b[i + 1] - d[i + 1]) * wgt; d[i + 2] += (b[i + 2] - d[i + 2]) * wgt;
  }
}
function skinMask(d, w, h, s) {
  const m = new Float32Array(w * h);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    m[p] = cb > 77 && cb < 127 && cr > 133 && cr < 173 && y > 40 ? 1 : 0;
  }
  return blurArr(m, w, h, 4 * s, 1);
}

async function applyAdjust(c, p, s, seed) {
  if (adjNeutral(p)) return c;
  const w = c.width, h = c.height, x = ctx2(c);
  const img = x.getImageData(0, 0, w, h), d = img.data;
  if (p.smooth > 0) { const a = p.smooth / 100; edgePreserve(d, w, h, a, (1.5 + 5 * a) * s, 8 + 22 * a); }
  if (p.beauty > 0) {
    const a = p.beauty / 100, m = skinMask(d, w, h, s);
    edgePreserve(d, w, h, Math.min(1, a * 1.1), (2.5 + 6 * a) * s, 14 + 26 * a, m);
    for (let i = 0, q = 0; i < d.length; i += 4, q++) {
      const t = m[q] * a; if (t < 0.01) continue;
      d[i] += 14 * t; d[i + 1] += 9 * t; d[i + 2] += 6 * t;
    }
  }
  if (p.blur > 0) blurArr(d, w, h, p.blur * s, 4);
  if (p.sharpen > 0) {
    const b = blurArr(new Float32Array(d), w, h, Math.max(0.6, 1.2 * s), 4), amt = (p.sharpen / 100) * 1.8;
    for (let i = 0; i < d.length; i += 4) { d[i] += (d[i] - b[i]) * amt; d[i + 1] += (d[i + 1] - b[i + 1]) * amt; d[i + 2] += (d[i + 2] - b[i + 2]) * amt; }
  }
  // tone curve
  const lut = new Float32Array(256);
  const cc = p.contrast * 2.55, cf = (259 * (cc + 255)) / (255 * (259 - cc));
  for (let v = 0; v < 256; v++) {
    let o = 255 * Math.pow(v / 255, 1 / p.gamma);
    o = cf * (o - 128) + 128 + p.brightness * 1.28;
    lut[v] = o;
  }
  const sat = 1 + p.saturation / 100, tmp = p.temperature * 0.8;
  const rng = rngFor(seed, 11), ns = p.noise;
  for (let i = 0; i < d.length; i += 4) {
    let r = lut[d[i]], g = lut[d[i + 1]], b = lut[d[i + 2]];
    if (sat !== 1) { const Y = 0.299 * r + 0.587 * g + 0.114 * b; r = Y + (r - Y) * sat; g = Y + (g - Y) * sat; b = Y + (b - Y) * sat; }
    if (tmp) { r += tmp; b -= tmp; }
    if (ns) { const n = gauss(rng) * ns; r += n + gauss(rng) * ns * 0.25; g += n; b += n + gauss(rng) * ns * 0.25; }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  x.putImageData(img, 0, 0);
  if (p.jpegQ < 100) c = await jpegRound(c, p.jpegQ / 100, p.jpegRounds);
  return c;
}

async function adjustScoped(c, p, s, sel, scope, seed) {
  if (adjNeutral(p)) return c;
  if (scope === "sel") {
    if (!sel) return c;
    const r = { x: Math.round(sel.x * s), y: Math.round(sel.y * s), w: Math.max(1, Math.round(sel.w * s)), h: Math.max(1, Math.round(sel.h * s)) };
    const sub = await applyAdjust(crop(c, r), p, s, seed);
    c.getContext("2d").drawImage(sub, r.x, r.y, r.w, r.h);
    return c;
  }
  return applyAdjust(c, p, s, seed);
}

// =========================================================================
// 3 · Capture / acquisition simulation
// =========================================================================
const geomActive = (a) => a.yaw || a.pitch || a.roll || a.zoom !== 1 || a.margin || a.offX || a.offY;

function printScan(c, a, s, seed) {
  const w = c.width, h = c.height, x = ctx2(c), img = x.getImageData(0, 0, w, h), d = img.data;
  const fa = a.print / 100, ht = a.halftone / 100;
  if (fa > 0) {
    const cf = 1 - 0.22 * fa, lift = 22 * fa, sat = 1 - 0.3 * fa;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i], g = d[i + 1], b = d[i + 2];
      const Y = 0.299 * r + 0.587 * g + 0.114 * b;
      r = Y + (r - Y) * sat; g = Y + (g - Y) * sat; b = Y + (b - Y) * sat;
      d[i] = (r - 128) * cf + 128 + lift - 5 * fa; d[i + 1] = (g - 128) * cf + 128 + lift; d[i + 2] = (b - 128) * cf + 128 + lift + 2 * fa;
    }
  }
  if (ht > 0) {
    const cell = Math.max(2.2, 4.2 * s), ang = [15 * DEG, 75 * DEG, 45 * DEG], k = (2 * Math.PI) / cell;
    const cs = ang.map(Math.cos), sn = ang.map(Math.sin);
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const i = (y * w + xx) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const u = xx * cs[ch] + y * sn[ch], v = -xx * sn[ch] + y * cs[ch];
        const pat = (Math.cos(u * k) + Math.cos(v * k)) * 0.25 + 0.5;
        const ink = 1 - d[i + ch] / 255;
        const dot = ink > pat ? 0 : 255;
        d[i + ch] += (dot - d[i + ch]) * ht * 0.85;
      }
    }
  }
  x.putImageData(img, 0, 0);
  if (fa > 0 || ht > 0) blurCanvas(c, (0.35 + 1.1 * Math.max(fa, ht * 0.8)) * s);
  const pa = a.paper / 100, sl = a.scanLines / 100;
  if (pa > 0 || sl > 0) {
    const img2 = x.getImageData(0, 0, w, h), e = img2.data;
    const rng = rngFor(seed, 21);
    const big = pa > 0 ? noiseField(w, h, 60 * s, rng) : null, fine = pa > 0 ? noiseField(w, h, 2.5 * s, rng) : null;
    const tint = [250, 245, 232];
    const cols = new Float32Array(w);
    if (sl > 0) {
      const n = Math.round(4 + 14 * sl);
      for (let j = 0; j < n; j++) {
        const cx = Math.floor(rng() * w), wd = Math.max(1, Math.round((1 + rng() * 3) * s)), dv = (rng() < 0.5 ? -1 : 1) * (6 + rng() * 18) * sl;
        for (let q = cx; q < Math.min(w, cx + wd); q++) cols[q] += dv;
      }
    }
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const p = y * w + xx, i = p * 4;
      let k = 1, add = cols[xx];
      if (pa > 0) k = 1 + (big[p] * 0.035 + fine[p] * 0.05) * pa;
      for (let ch = 0; ch < 3; ch++) {
        let v = e[i + ch];
        if (pa > 0) v = v * (1 - pa * 0.6 + pa * 0.6 * (tint[ch] / 255));
        e[i + ch] = v * k + add;
      }
    }
    x.putImageData(img2, 0, 0);
  }
  return c;
}

function drawPhoneUI(x, SW, SH, orient, dark) {
  const u = Math.min(SW, SH) / 100, fg = dark ? "#f2f2f2" : "#151515";
  x.fillStyle = fg; x.strokeStyle = fg;
  const sb = orient === "portrait" ? 6.5 * u : 4.8 * u;
  x.font = `600 ${3.4 * u}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  x.textBaseline = "middle";
  x.fillText("9:41", 6 * u, sb / 2 + 0.6 * u);
  // battery, wifi, signal
  const by = sb / 2 + 0.6 * u, bx = SW - 6 * u - 6.5 * u;
  x.lineWidth = 0.35 * u; x.strokeRect(bx, by - 1.4 * u, 5.6 * u, 2.8 * u); x.fillRect(bx + 0.5 * u, by - 0.9 * u, 3.8 * u, 1.8 * u); x.fillRect(bx + 5.7 * u, by - 0.6 * u, 0.5 * u, 1.2 * u);
  for (let i = 0; i < 4; i++) x.fillRect(bx - 12 * u + i * 1.2 * u, by + 1.2 * u - (i + 1) * 0.65 * u, 0.8 * u, (i + 1) * 0.65 * u);
  x.beginPath(); x.arc(bx - 3 * u, by + 1.1 * u, 2.3 * u, -0.75 * Math.PI, -0.25 * Math.PI); x.stroke();
  x.beginPath(); x.arc(bx - 3 * u, by + 1.1 * u, 1.2 * u, -0.75 * Math.PI, -0.25 * Math.PI); x.stroke();
  if (orient === "portrait") {
    const ay = sb + 5 * u;
    x.font = `500 ${3.4 * u}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    x.lineWidth = 0.5 * u; x.beginPath(); x.moveTo(8 * u, ay); x.lineTo(5 * u, ay); x.moveTo(6.5 * u, ay - 1.6 * u); x.lineTo(5 * u, ay); x.lineTo(6.5 * u, ay + 1.6 * u); x.stroke();
    x.fillText("IMG_20261206_094112.jpg", 12 * u, ay);
    for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(SW - 6 * u, ay - 1.4 * u + i * 1.4 * u, 0.35 * u, 0, 7); x.fill(); }
    const ty = SH - 13 * u, labels = ["Share", "Edit", "Like", "Delete"];
    x.font = `${2.6 * u}px system-ui, sans-serif`; x.textAlign = "center";
    labels.forEach((t, i) => {
      const cx = SW * (i + 1) / 5;
      x.lineWidth = 0.4 * u; x.strokeRect(cx - 1.8 * u, ty - 3.8 * u, 3.6 * u, 3.6 * u);
      x.fillText(t, cx, ty + 2 * u);
    });
    x.textAlign = "start";
  }
  x.globalAlpha = 0.7; const pw = 34 * u, ph = 1.3 * u;
  x.beginPath(); x.roundRect ? x.roundRect(SW / 2 - pw / 2, SH - 3.2 * u, pw, ph, ph / 2) : x.rect(SW / 2 - pw / 2, SH - 3.2 * u, pw, ph); x.fill();
  x.globalAlpha = 1;
}

function screenshot(src, a, isMask) {
  const res = a.shotRes / 100, fill = a.shotFill / 100, ratio = 19.5 / 9;
  const dw = src.width * res, dh = src.height * res;
  let SW, SH;
  if (a.shot === "portrait") { SW = dw / fill; SH = SW * ratio; } else { SH = dh / fill; SW = SH * ratio; if (dw > SW * 0.9) { SW = dw / 0.9; SH = SW / ratio; } }
  const out = mk(SW, SH), x = out.getContext("2d");
  const dark = a.shotTheme === "dark";
  x.fillStyle = isMask ? "#000" : dark ? "#000" : "#fafafa"; x.fillRect(0, 0, out.width, out.height);
  const sw = dw, sh = dh, ox = (out.width - sw) / 2, oy = (out.height - sh) / 2 - (a.shot === "portrait" ? out.height * 0.01 : 0);
  x.imageSmoothingQuality = "high"; x.drawImage(src, ox, oy, sw, sh);
  if (!isMask) drawPhoneUI(x, out.width, out.height, a.shot, dark);
  return out;
}

function solveLinear(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let piv = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    [A[i], A[piv]] = [A[piv], A[i]]; [b[i], b[piv]] = [b[piv], b[i]];
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  return x;
}
/** Homography mapping points p -> q (4 pairs). */
function homography(p, q) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = p[i], [u, v] = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  return [...solveLinear(A, b), 1];
}
function projectCorners(W, H, a, OW, OH) {
  const yw = a.yaw * DEG, pt = a.pitch * DEG, rl = a.roll * DEG, f = Math.max(W, H) * a.lens;
  const cx = OW / 2 + (a.offX / 100) * OW, cy = OH / 2 + (a.offY / 100) * OH;
  return [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]].map(([X, Y]) => {
    let x = X * Math.cos(rl) - Y * Math.sin(rl), y = X * Math.sin(rl) + Y * Math.cos(rl), z = 0;
    [y, z] = [y * Math.cos(pt) - z * Math.sin(pt), y * Math.sin(pt) + z * Math.cos(pt)];
    [x, z] = [x * Math.cos(yw) + z * Math.sin(yw), -x * Math.sin(yw) + z * Math.cos(yw)];
    const k = (f / (f + z)) * a.zoom;
    return [cx + x * k, cy + y * k];
  });
}

let bgCache = { key: "", canvas: null };
function makeBackground(OW, OH, a, s, quad) {
  const key = [OW, OH, a.bg, a.bg === "custom" ? a.bgColor : "", a.bg === "image" ? state.bgImageId : "", a.seed, s.toFixed(4)].join("|");
  if (bgCache.key !== key) bgCache = { key, canvas: bgTexture(OW, OH, a, s) };
  const c = clone(bgCache.canvas), x = c.getContext("2d");
  if (a.castShadow > 0) {
    const sc = 0.125, sh = mk(OW * sc, OH * sc), sx = sh.getContext("2d");
    const ox = OW * 0.012, oy = OH * 0.022;
    sx.fillStyle = "#000"; sx.beginPath();
    quad.forEach(([u, v], i) => (i ? sx.lineTo((u + ox) * sc, (v + oy) * sc) : sx.moveTo((u + ox) * sc, (v + oy) * sc)));
    sx.closePath(); sx.fill();
    blurCanvas(sh, Math.max(OW, OH) * 0.012 * sc);
    x.globalAlpha = (a.castShadow / 100) * 0.75; x.drawImage(sh, 0, 0, OW, OH); x.globalAlpha = 1;
  }
  return c;
}
function bgTexture(OW, OH, a, s) {
  const c = mk(OW, OH), x = ctx2(c);
  const rng = rngFor(a.seed, 31);
  if (a.bg === "image" && state.bgImage) {
    const bi = state.bgImage, k = Math.max(OW / bi.width, OH / bi.height);
    x.drawImage(bi, (OW - bi.width * k) / 2, (OH - bi.height * k) / 2, bi.width * k, bi.height * k);
  } else {
    const base = { desk: [118, 80, 50], table: [148, 148, 144], fabric: [36, 42, 56], paper: [238, 236, 230], black: [14, 14, 16], custom: hexRgb(a.bgColor), image: [120, 120, 120] }[a.bg] || [128, 128, 128];
    const img = x.createImageData(OW, OH), d = img.data;
    const n1 = noiseField(OW, OH, Math.max(OW, OH) / 5, rng), n2 = noiseField(OW, OH, Math.max(1.2, 2.5 * s), rng);
    // wood: long horizontal fibres = noise sampled on a horizontally squashed grid
    const SQ = 14, fw = Math.ceil(OW / SQ) + 2;
    const fib = a.bg === "desk" ? noiseField(fw, OH, Math.max(1.5, 3 * s), rng) : null;
    const ring = a.bg === "desk" ? noiseField(fw, OH, Math.max(6, 40 * s), rng) : null;
    for (let y = 0; y < OH; y++) for (let xx = 0; xx < OW; xx++) {
      const p = y * OW + xx, i = p * 4;
      let k = 1 + n1[p] * 0.09 + n2[p] * 0.035;
      if (a.bg === "desk") {
        const fx = xx / SQ, ix = fx | 0, t = fx - ix, q = y * fw + ix;
        const f = fib[q] + (fib[q + 1] - fib[q]) * t, rg = ring[q] + (ring[q + 1] - ring[q]) * t;
        const st = 0.5 + 0.5 * Math.sin(y / Math.max(3, 11 * s) + rg * 5 + n1[p] * 2);
        k = (1 + n1[p] * 0.07) * (0.84 + 0.12 * st * st + f * 0.06) + n2[p] * 0.015;
      }
      else if (a.bg === "fabric") k *= 1 + 0.06 * Math.sin(xx * 1.3 / Math.max(s, 0.3)) * Math.sin(y * 1.3 / Math.max(s, 0.3));
      d[i] = base[0] * k; d[i + 1] = base[1] * k; d[i + 2] = base[2] * k; d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }
  return c;
}

function warp(src, a, s, isMask) {
  const W = src.width, H = src.height, m = a.margin / 100;
  const OW = Math.round(W * (1 + m)), OH = Math.round(H * (1 + m));
  const quad = projectCorners(W, H, a, OW, OH);
  const Hm = homography(quad, [[0, 0], [W, 0], [W, H], [0, H]]);
  const out = mk(OW, OH), oc = ctx2(out);
  let od;
  if (isMask) { od = oc.createImageData(OW, OH); for (let i = 3; i < od.data.length; i += 4) od.data[i] = 255; }
  else od = ctx2(makeBackground(OW, OH, a, s, quad)).getImageData(0, 0, OW, OH);
  const o = od.data, sd = ctx2(src).getImageData(0, 0, W, H).data;
  // bounding box of the quad to skip background-only pixels
  const xs = quad.map((q) => q[0]), ys = quad.map((q) => q[1]);
  const x0 = clamp(Math.floor(Math.min(...xs)) - 1, 0, OW), x1 = clamp(Math.ceil(Math.max(...xs)) + 1, 0, OW);
  const y0 = clamp(Math.floor(Math.min(...ys)) - 1, 0, OH), y1 = clamp(Math.ceil(Math.max(...ys)) + 1, 0, OH);
  const [h0, h1, h2, h3, h4, h5, h6, h7] = Hm;
  for (let y = y0; y < y1; y++) {
    const py = y + 0.5;
    for (let xx = x0; xx < x1; xx++) {
      const px = xx + 0.5, wz = h6 * px + h7 * py + 1;
      const u = (h0 * px + h1 * py + h2) / wz - 0.5, v = (h3 * px + h4 * py + h5) / wz - 0.5;
      const cov = clamp(Math.min(u + 1, v + 1, W - u, H - v), 0, 1);
      if (cov <= 0) continue;
      const ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy;
      const xa = clamp(ix, 0, W - 1), xb = clamp(ix + 1, 0, W - 1), ya = clamp(iy, 0, H - 1), yb = clamp(iy + 1, 0, H - 1);
      const i00 = (ya * W + xa) * 4, i10 = (ya * W + xb) * 4, i01 = (yb * W + xa) * 4, i11 = (yb * W + xb) * 4;
      const oi = (y * OW + xx) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const top = sd[i00 + ch] + (sd[i10 + ch] - sd[i00 + ch]) * fx;
        const bot = sd[i01 + ch] + (sd[i11 + ch] - sd[i01 + ch]) * fx;
        const val = top + (bot - top) * fy;
        o[oi + ch] = o[oi + ch] * (1 - cov) + val * cov;
      }
    }
  }
  oc.putImageData(od, 0, 0);
  return out;
}

function moire(c, a, s, seed) {
  const w = c.width, h = c.height, x = ctx2(c), img = x.getImageData(0, 0, w, h), d = img.data;
  const rng = rngFor(seed, 41), amt = (a.moire / 100) * 0.28;
  const p1 = (7 + rng() * 6) * s, p2 = p1 * (1.04 + rng() * 0.06);
  const t1 = (rng() * 30 - 15) * DEG, t2 = t1 + (2 + rng() * 6) * DEG;
  const k1 = (2 * Math.PI) / p1, k2 = (2 * Math.PI) / p2;
  const c1 = Math.cos(t1), s1 = Math.sin(t1), c2 = Math.cos(t2), s2 = Math.sin(t2);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = (y * w + xx) * 4;
    const a1 = (xx * c1 + y * s1) * k1, g2 = Math.sin((xx * c2 + y * s2) * k2);
    for (let ch = 0; ch < 3; ch++) {
      const m = Math.sin(a1 + ch * 2.1) * g2;
      d[i + ch] *= 1 + amt * m;
    }
  }
  x.putImageData(img, 0, 0);
}

function lighting(c, a) {
  const W = c.width, H = c.height, x = c.getContext("2d");
  if (a.light > 0) {
    const l = a.light / 100, ang = a.lightAngle * DEG, R = Math.hypot(W, H) / 2;
    const cx = W / 2, cy = H / 2, dx = Math.cos(ang) * R, dy = Math.sin(ang) * R;
    const g = x.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    const dark = Math.round(255 * (1 - 0.62 * l));
    g.addColorStop(0, `rgb(${dark},${dark},${Math.round(dark * 0.97)})`); g.addColorStop(1, "#fff");
    x.globalCompositeOperation = "multiply"; x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = "screen"; x.globalAlpha = 0.18 * l;
    const g2 = x.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy); g2.addColorStop(0, "#000"); g2.addColorStop(1, "#fff8ec");
    x.fillStyle = g2; x.fillRect(0, 0, W, H); x.globalAlpha = 1;
  }
  if (a.glare > 0) {
    const gI = a.glare / 100, gx = (a.glareX / 100) * W, gy = (a.glareY / 100) * H, R = (a.glareSize / 100) * Math.max(W, H);
    x.save(); x.globalCompositeOperation = "screen"; x.translate(gx, gy); x.rotate(-20 * DEG); x.scale(1.7, 1);
    let g = x.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, `rgba(255,255,255,${0.95 * gI})`); g.addColorStop(0.25, `rgba(255,255,252,${0.75 * gI})`);
    g.addColorStop(0.6, `rgba(255,250,240,${0.25 * gI})`); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(-R, -R, 2 * R, 2 * R);
    x.globalCompositeOperation = "lighter";
    g = x.createRadialGradient(0, 0, 0, 0, 0, R * 0.28);
    g.addColorStop(0, `rgba(255,255,255,${0.9 * gI})`); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(-R, -R, 2 * R, 2 * R);
    x.restore();
  }
  if (a.vignette > 0) {
    const v = a.vignette / 100, R = Math.hypot(W, H) / 2;
    const g = x.createRadialGradient(W / 2, H / 2, R * 0.35, W / 2, H / 2, R);
    const e = Math.round(255 * (1 - 0.7 * v));
    g.addColorStop(0, "#fff"); g.addColorStop(1, `rgb(${e},${e},${e})`);
    x.globalCompositeOperation = "multiply"; x.fillStyle = g; x.fillRect(0, 0, W, H);
  }
  x.globalCompositeOperation = "source-over";
}

function occlusion(c, a) {
  if (a.occ === "none") return;
  const W = c.width, H = c.height, x = c.getContext("2d");
  const cx = (a.occX / 100) * W, cy = (a.occY / 100) * H, ang = a.occAngle * DEG;
  const w = (a.occSize / 100) * Math.min(W, H), L = Math.hypot(W, H) * 1.2;
  x.save(); x.translate(cx, cy); x.rotate(ang);
  if (a.occ === "finger") {
    x.shadowColor = "rgba(0,0,0,.45)"; x.shadowBlur = w * 0.55; x.shadowOffsetX = w * 0.1; x.shadowOffsetY = w * 0.16;
    const g = x.createLinearGradient(0, -w / 2, 0, w / 2);
    g.addColorStop(0, "#94603f"); g.addColorStop(0.28, "#cf9672"); g.addColorStop(0.55, "#e0ab88"); g.addColorStop(1, "#86543a");
    x.fillStyle = g; x.beginPath();
    x.moveTo(w / 2, -w / 2); x.lineTo(L, -w * 0.62); x.lineTo(L, w * 0.62); x.lineTo(w / 2, w / 2);
    x.arc(w / 2, 0, w / 2, Math.PI / 2, Math.PI * 1.5); x.closePath(); x.fill();
    x.shadowColor = "transparent";
    x.fillStyle = "rgba(246,208,196,.85)"; x.strokeStyle = "rgba(140,85,65,.45)"; x.lineWidth = w * 0.03;
    x.beginPath(); x.ellipse(w * 0.62, 0, w * 0.4, w * 0.3, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    x.strokeStyle = "rgba(110,62,42,.35)"; x.lineWidth = w * 0.025;
    for (let i = 0; i < 3; i++) { x.beginPath(); x.ellipse(w * (2.2 + i * 0.12), 0, w * 0.08, w * 0.36, 0, -Math.PI / 2, Math.PI / 2); x.stroke(); }
  } else if (a.occ === "paper") {
    x.shadowColor = "rgba(0,0,0,.35)"; x.shadowBlur = w * 0.25; x.shadowOffsetX = w * 0.05; x.shadowOffsetY = w * 0.08;
    x.fillStyle = "#f6f5f0"; x.fillRect(0, -w, L, 2 * w);
    x.shadowColor = "transparent"; x.fillStyle = "rgba(0,0,0,.05)";
    for (let i = 1; i < 6; i++) x.fillRect(w * 0.3, -w + i * w * 0.32, Math.min(L, w * 3), w * 0.04);
  } else if (a.occ === "clip") {
    x.shadowColor = "rgba(0,0,0,.5)"; x.shadowBlur = w * 0.4; x.shadowOffsetX = w * 0.1; x.shadowOffsetY = w * 0.12;
    const t = w * 0.4, g = x.createLinearGradient(0, -t / 2, 0, t / 2);
    g.addColorStop(0, "#2a2d33"); g.addColorStop(0.4, "#5a5f69"); g.addColorStop(1, "#16181c");
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(t * 1.4, -t / 2); x.lineTo(L, -t / 2); x.lineTo(L, t / 2); x.lineTo(t * 1.4, t / 2); x.closePath(); x.fill();
  }
  x.restore();
  if (a.occ === "shadow") {
    const sc = 0.125, sh = mk(W * sc, H * sc), sx = sh.getContext("2d");
    sx.translate(cx * sc, cy * sc); sx.rotate(ang); sx.fillStyle = "#000";
    sx.beginPath(); sx.ellipse(w * 0.9 * sc, 0, w * 1.0 * sc, w * 0.75 * sc, 0, 0, Math.PI * 2); sx.fill();
    sx.fillRect(w * 0.9 * sc, -w * 0.75 * sc, L * sc, w * 1.5 * sc);
    sx.setTransform(1, 0, 0, 1, 0, 0);
    blurCanvas(sh, w * 0.35 * sc);
    const tmp = mk(W, H), tx = tmp.getContext("2d");
    tx.fillStyle = "#fff"; tx.fillRect(0, 0, W, H); tx.globalAlpha = 0.55; tx.drawImage(sh, 0, 0, W, H);
    x.globalCompositeOperation = "multiply"; x.drawImage(tmp, 0, 0); x.globalCompositeOperation = "source-over";
  }
}

function motionBlur(c, len, angle) {
  const n = Math.min(32, Math.max(2, Math.round(len)));
  const src = clone(c), x = c.getContext("2d"), dx = Math.cos(angle * DEG) * len, dy = Math.sin(angle * DEG) * len;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5;
    x.globalAlpha = 1 / (i + 1);
    x.drawImage(src, dx * t, dy * t);
  }
  x.globalAlpha = 1;
}

function lowres(c, a, isMask) {
  const f = a.lowres / 100;
  if (f >= 1) return c;
  const small = scaleCanvas(c, c.width * f, c.height * f);
  if (!a.lowresRestore) return small;
  const out = mk(c.width, c.height), x = out.getContext("2d");
  x.imageSmoothingEnabled = !isMask; x.drawImage(small, 0, 0, out.width, out.height); return out;
}

function sensor(c, a, seed) {
  if (!a.exposure && !a.temp && !a.sensorNoise) return;
  const x = ctx2(c), img = x.getImageData(0, 0, c.width, c.height), d = img.data;
  const ef = Math.pow(2, a.exposure / 60), t = a.temp * 0.7, ns = a.sensorNoise, rng = rngFor(seed, 51);
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] * ef + t, g = d[i + 1] * ef + t * 0.15, b = d[i + 2] * ef - t;
    if (ns) {
      const shot = 0.5 + 0.5 * Math.sqrt((r + g + b) / 765);
      const n = gauss(rng) * ns * shot;
      r += n + gauss(rng) * ns * 0.35; g += n; b += n + gauss(rng) * ns * 0.45;
    }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  x.putImageData(img, 0, 0);
}

/** Full acquisition pipeline. s = preview scale (1 = full resolution). */
async function acquire(c, a, s) {
  const seed = a.seed | 0;
  if (a.print || a.halftone || a.paper || a.scanLines) printScan(c, a, s, seed);
  if (a.shot !== "off") c = screenshot(c, a, false);
  if (geomActive(a)) c = warp(c, a, s, false);
  if (a.moire) moire(c, a, s, seed);
  if (a.light || a.glare || a.vignette) lighting(c, a);
  occlusion(c, a);
  if (a.defocus) blurCanvas(c, a.defocus * s);
  if (a.motion) motionBlur(c, a.motion * s, a.motionAngle);
  c = lowres(c, a, false);
  sensor(c, a, seed);
  if (a.cjpegQ < 100) c = await jpegRound(c, a.cjpegQ / 100, a.cjpegRounds);
  return c;
}
/** Same geometry for the ground-truth mask (no photometric effects). */
function acquireMask(m, a, s) {
  let c = m;
  if (a.shot !== "off") c = screenshot(c, a, true);
  if (geomActive(a)) c = warp(c, a, s, true);
  c = lowres(c, a, true);
  const x = ctx2(c), img = x.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = d[i] > 127 ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  x.putImageData(img, 0, 0);
  return c;
}

// =========================================================================
// 2 · Floating layer & region edits
// =========================================================================
function processLayer() {
  const L = state.layer; if (!L) return;
  const p = state.ly, src = L.src, w = src.width, h = src.height;
  const c = clone(src), x = ctx2(c), img = x.getImageData(0, 0, w, h), d = img.data;
  const cc = p.lcontrast * 2.55, cf = (259 * (cc + 255)) / (255 * (259 - cc)), br = p.lbright * 1.28;
  const cut = 255 - p.white * 2.2, soft = 28;
  const tint = $("#lyTint").checked ? hexRgb($("#lyTintColor").value) : null;
  const fpx = (p.feather / 100) * Math.min(w, h);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = (y * w + xx) * 4;
    let r = cf * (d[i] - 128) + 128 + br, g = cf * (d[i + 1] - 128) + 128 + br, b = cf * (d[i + 2] - 128) + 128 + br;
    const Y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let al = d[i + 3] / 255;
    if (p.white > 0) al *= clamp((cut - Y) / soft + 0.5, 0, 1);
    if (fpx > 0) al *= clamp(Math.min(xx, y, w - 1 - xx, h - 1 - y) / fpx, 0, 1);
    if (tint) { const k = clamp(1 - Y / 235, 0, 1); r = 255 + (tint[0] - 255) * k; g = 255 + (tint[1] - 255) * k; b = 255 + (tint[2] - 255) * k; }
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = al * 255;
  }
  x.putImageData(img, 0, 0);
  if (p.lblur > 0) blurCanvas(c, p.lblur * (w / Math.max(1, L.w)));
  L.proc = c;
}
function drawLayer(x, s) {
  const L = state.layer; if (!L || !L.proc) return;
  if (L.cover) { // paper background over the whole selected region (hides the old signature)
    const c = L.cover; x.save();
    if (c.canvas) x.drawImage(c.canvas, c.x * s, c.y * s, c.w * s, c.h * s); else { x.fillStyle = c.color; x.fillRect(c.x * s, c.y * s, c.w * s, c.h * s); }
    x.restore();
  }
  x.save();
  x.globalAlpha = state.ly.opacity / 100;
  x.globalCompositeOperation = $("#lyBlend").value;
  x.translate((L.x + L.w / 2) * s, (L.y + L.h / 2) * s);
  x.rotate(state.ly.rot * DEG);
  x.imageSmoothingQuality = "high";
  x.drawImage(L.proc, (-L.w / 2) * s, (-L.h / 2) * s, L.w * s, L.h * s);
  x.restore();
}
function fitRectInto(srcW, srcH, r, pad = 0.06) {
  const k = Math.min((r.w * (1 - pad)) / srcW, (r.h * (1 - pad)) / srcH);
  const w = srcW * k, h = srcH * k;
  return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
}
function newLayer(src, rect, name, kind) {
  state.layer = { src, proc: null, ...rect, name, kind };
  if (kind === "copy") { state.ly.white = 0; state.ly.lblur = 0; $("#lyBlend").value = "source-over"; }
  else if (kind === "drawn") { Object.assign(state.ly, defaults(LAYER), { white: 0 }); $("#lyBlend").value = "multiply"; }
  else { state.ly.white = LAYER.find((i) => i.k === "white").d; $("#lyBlend").value = "multiply"; }
  syncSliders("#layerSliders", LAYER, state.ly);
  processLayer();
  $("#layerPanel").hidden = false;
  render();
}
function commitLayer() {
  const L = state.layer; if (!L) return;
  pushHistory();
  const bx = state.base.getContext("2d"); drawLayer(bx, 1);
  const mx = state.mask.getContext("2d");
  if ($("#maskMode").value === "pixel") {
    const fp = clone(L.proc), fx = fp.getContext("2d");
    fx.globalCompositeOperation = "source-in"; fx.fillStyle = "#fff"; fx.fillRect(0, 0, fp.width, fp.height);
    mx.save(); mx.translate(L.x + L.w / 2, L.y + L.h / 2); mx.rotate(state.ly.rot * DEG);
    mx.drawImage(fp, -L.w / 2, -L.h / 2, L.w, L.h); mx.restore();
  } else {
    mx.save(); mx.fillStyle = "#fff"; mx.translate(L.x + L.w / 2, L.y + L.h / 2); mx.rotate(state.ly.rot * DEG);
    mx.fillRect(-L.w / 2, -L.h / 2, L.w, L.h); mx.restore();
  }
  if (L.cover) { mx.fillStyle = "#fff"; mx.fillRect(L.cover.x, L.cover.y, L.cover.w, L.cover.h); }
  state.log.push({ op: L.kind === "copy" ? "copy-move" : L.kind === "drawn" ? "draw-signature" : "paste", source: L.name, rect: roundRect(L), rotation: state.ly.rot, blend: $("#lyBlend").value, opacity: state.ly.opacity, white_removal: state.ly.white });
  discardLayer(false);
  baseChanged();
  toast("Layer applied to the image.");
}
function discardLayer(doRender = true) { state.layer = null; $("#layerPanel").hidden = true; if (doRender) render(); }
const roundRect = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
function clipSel(r) {
  if (!r || !state.base) return null;
  const W = state.base.width, H = state.base.height;
  const x = clamp(Math.round(r.x), 0, W - 1), y = clamp(Math.round(r.y), 0, H - 1);
  const w = clamp(Math.round(r.w), 1, W - x), h = clamp(Math.round(r.h), 1, H - y);
  return { x, y, w, h };
}
function markMask(r) { const x = state.mask.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(r.x, r.y, r.w, r.h); }

/**
 * Clean a region (e.g. an old signature) back to plain paper.
 *  1. paper colour = the dominant light colour in and around the selection
 *  2. frame lines inside the selection (box borders) are detected and kept:
 *     only the paper inside the innermost frame is filled
 *  3. the fill blends the paper colour seen around the fill area (ink, frame and
 *     border colours are ignored) + a faint paper-like texture
 * Returns the rectangle that was actually filled.
 */
function eraseFill(r, noiseAmt, color, measureOnly = false) {
  const W = state.base.width, H = state.base.height, band = 6;
  const ex = Math.max(0, r.x - band), ey = Math.max(0, r.y - band);
  const ew = Math.min(W, r.x + r.w + band) - ex, eh = Math.min(H, r.y + r.h + band) - ey;
  const x = ctx2(state.base), img = x.getImageData(ex, ey, ew, eh), d = img.data;
  const at = (xx, yy) => ((yy - ey) * ew + (xx - ex)) * 4;
  const lum = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

  // 1) paper colour: most common colour among the brightest 60 % of pixels
  const ys = []; for (let i = 0; i < d.length; i += 16) ys.push(lum(i));
  ys.sort((a, b) => a - b); const yCut = ys[Math.floor(ys.length * 0.4)] || 0;
  const hist = new Map();
  for (let i = 0; i < d.length; i += 8) {
    if (lum(i) < yCut) continue;
    const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
    hist.set(k, (hist.get(k) || 0) + 1);
  }
  let best = 0, bk = 0; for (const [k, n] of hist) if (n > best) { best = n; bk = k; }
  const mode = [((bk >> 10) & 31) * 8 + 4, ((bk >> 5) & 31) * 8 + 4, (bk & 31) * 8 + 4];
  const dist = (i, c) => Math.abs(d[i] - c[0]) + Math.abs(d[i + 1] - c[1]) + Math.abs(d[i + 2] - c[2]);
  let ps = [0, 0, 0], pn = 0, s1 = 0, s2 = 0;
  for (let i = 0; i < d.length; i += 4) if (dist(i, mode) < 30) { ps[0] += d[i]; ps[1] += d[i + 1]; ps[2] += d[i + 2]; pn++; const y = lum(i); s1 += y; s2 += y * y; }
  const paper = pn ? ps.map((v) => v / pn) : mode;
  const pstd = pn ? Math.sqrt(Math.max(0, s2 / pn - (s1 / pn) ** 2)) : 2;
  const isPaper = (i) => dist(i, paper) < 36;

  // 2) shrink to the inside of frame lines found in the outer 30 % of each side
  let x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h;
  if (!color) {
    const colLine = (cx) => { let n = 0, t = 0; for (let yy = r.y + Math.floor(r.h * 0.15); yy < r.y + r.h * 0.85; yy++, t++) if (!isPaper(at(cx, yy))) n++; return t && n / t > 0.6; };
    const rowLine = (cy) => { let n = 0, t = 0; for (let xx = r.x + Math.floor(r.w * 0.15); xx < r.x + r.w * 0.85; xx++, t++) if (!isPaper(at(xx, cy))) n++; return t && n / t > 0.6; };
    const mx = Math.floor(r.w * 0.3), my = Math.floor(r.h * 0.3);
    for (let c = r.x; c < r.x + mx; c++) if (colLine(c)) x0 = c + 2;
    for (let c = r.x + r.w - 1; c >= r.x + r.w - mx; c--) if (colLine(c)) x1 = c - 1;
    for (let c = r.y; c < r.y + my; c++) if (rowLine(c)) y0 = c + 2;
    for (let c = r.y + r.h - 1; c >= r.y + r.h - my; c--) if (rowLine(c)) y1 = c - 1;
    if (x1 - x0 < 4 || y1 - y0 < 4) { x0 = r.x; y0 = r.y; x1 = r.x + r.w; y1 = r.y + r.h; }
  }
  const fw = x1 - x0, fh = y1 - y0;
  if (measureOnly) return { x: x0, y: y0, w: fw, h: fh }; // just find the paper area inside the frame

  // 3) paper colour along each edge of the fill area (non-paper samples ignored)
  const edge = (len, sample) => {
    const a = new Float32Array(len * 3);
    for (let k = 0; k < len; k++) {
      let n = 0, acc = [0, 0, 0];
      for (const i of sample(k)) if (i >= 0 && isPaper(i)) { acc[0] += d[i]; acc[1] += d[i + 1]; acc[2] += d[i + 2]; n++; }
      for (let c = 0; c < 3; c++) a[k * 3 + c] = n ? acc[c] / n : paper[c];
    }
    return blurArr(a, len, 1, 6, 3);
  };
  const inside = (xx, yy) => (xx >= ex && xx < ex + ew && yy >= ey && yy < ey + eh ? at(xx, yy) : -1);
  const ring = (fixed, horiz, dir) => (k) => { const o = []; for (let t = 1; t <= 4; t++) o.push(horiz ? inside(x0 + k, fixed + dir * t) : inside(fixed + dir * t, y0 + k)); return o; };
  const T = edge(fw, ring(y0, true, -1)), B = edge(fw, ring(y1 - 1, true, 1));
  const Lf = edge(fh, ring(x0, false, -1)), Rt = edge(fh, ring(x1 - 1, false, 1));

  const nAmp = Math.min(pstd, 3.5) * noiseAmt, rng = mulberry32((Date.now() & 0xffff) + 7);
  const solid = color ? hexRgb(color) : null;
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
    const o = at(x0 + i, y0 + j), n = gauss(rng) * nAmp;
    if (solid) { for (let c = 0; c < 3; c++) d[o + c] = solid[c] + n; continue; }
    const wl = 1 / (i + 1), wr = 1 / (fw - i), wt = 1 / (j + 1), wb = 1 / (fh - j), ws = wl + wr + wt + wb;
    for (let c = 0; c < 3; c++) {
      const v = (Lf[j * 3 + c] * wl + Rt[j * 3 + c] * wr + T[i * 3 + c] * wt + B[i * 3 + c] * wb) / ws;
      d[o + c] = v + n;
    }
  }
  x.putImageData(img, ex, ey);
  return { x: x0, y: y0, w: fw, h: fh };
}

// =========================================================================
// History
// =========================================================================
function snapshot() { return { base: clone(state.base), mask: clone(state.mask), log: state.log.map((e) => ({ ...e })) }; }
function pushHistory() { state.undo.push(snapshot()); if (state.undo.length > 15) state.undo.shift(); state.redo = []; updateHistBtns(); }
function restore(snap) { state.base = snap.base; state.mask = snap.mask; state.log = snap.log; baseChanged(); }
function undo() { if (!state.undo.length) return; state.redo.push(snapshot()); restore(state.undo.pop()); updateHistBtns(); }
function redo() { if (!state.redo.length) return; state.undo.push(snapshot()); restore(state.redo.pop()); updateHistBtns(); }
function updateHistBtns() { $("#undoBtn").disabled = !state.undo.length; $("#redoBtn").disabled = !state.redo.length; }
function baseChanged() {
  state.basePrev = null;
  const it = state.queue[state.cur]; if (it) { it.edited = state.log.length > 0; renderQueue(); }
  render();
}

// =========================================================================
// Rendering
// =========================================================================
const view = $("#view"), overlay = $("#overlay");
function previewScale() { const m = Math.max(state.base.width, state.base.height); return Math.min(1, state.previewMax / m); }
function getBasePrev(s) {
  if (s === 1) return state.base;
  if (!state.basePrev || state.basePrev.s !== s) state.basePrev = { s, canvas: scaleCanvas(state.base, state.base.width * s, state.base.height * s) };
  return state.basePrev.canvas;
}
function blit(c) {
  if (view.width !== c.width || view.height !== c.height) { view.width = c.width; view.height = c.height; layoutWrap(); }
  view.getContext("2d").drawImage(c, 0, 0);
}
let renderTimer = 0;
function scheduleRender(ms = 90) { clearTimeout(renderTimer); renderTimer = setTimeout(render, ms); }

async function render() {
  if (!state.base) return;
  const tok = ++state.tok;
  if (state.showOrig || state.showMask) {
    const src = state.showOrig ? state.orig : state.mask, k = previewScale();
    blit(scaleCanvas(src, src.width * k, src.height * k)); drawOverlay(); return;
  }
  const tab = state.tab;
  if (tab === "replace") {
    const B = state.base;
    if (view.width !== B.width || view.height !== B.height) { view.width = B.width; view.height = B.height; layoutWrap(); }
    const vx = view.getContext("2d"); vx.clearRect(0, 0, B.width, B.height); vx.drawImage(B, 0, 0); drawLayer(vx, 1);
    state.lastOut = { w: B.width, h: B.height }; drawOverlay(); setStatus(); return;
  }
  $("#busy").hidden = false;
  try {
    const s = previewScale();
    let c = clone(getBasePrev(s));
    drawLayer(c.getContext("2d"), s);
    c = await adjustScoped(c, state.adj, s, state.sel, state.adjScope, state.acq.seed);
    if (tok !== state.tok) return;
    if (tab === "capture" || tab === "export") { c = await acquire(c, state.acq, s); if (tok !== state.tok) return; }
    blit(c);
    state.lastOut = { w: Math.round(c.width / s), h: Math.round(c.height / s) };
    drawOverlay(); setStatus();
  } catch (e) {
    console.error(e); setStatus("Preview failed: " + e.message);
  } finally {
    if (tok === state.tok) $("#busy").hidden = true;
  }
}

function setStatus(extra) {
  const it = state.queue[state.cur]; if (!it || !state.base) return;
  const o = state.lastOut;
  let t = `${it.name} · ${state.base.width}×${state.base.height}`;
  if (o && (o.w !== state.base.width || o.h !== state.base.height)) t += ` → output ≈ ${o.w}×${o.h}`;
  if (state.sel) t += ` · selection ${Math.round(state.sel.w)}×${Math.round(state.sel.h)} at (${Math.round(state.sel.x)}, ${Math.round(state.sel.y)})`;
  if (state.log.length) t += ` · ${state.log.length} edit${state.log.length > 1 ? "s" : ""}`;
  $("#status").textContent = extra || t;
}
function toast(msg) { setStatus(msg); clearTimeout(toast.t); toast.t = setTimeout(() => setStatus(), 3500); }

// ---- layout & zoom
const stage = $("#stage"), wrap = $("#wrap");
function layoutWrap() {
  if (!view.width) return;
  const sw = stage.clientWidth - 26, sh = stage.clientHeight - 26;
  const fitW = Math.max(50, Math.min(sw, (sh * view.width) / view.height));
  wrap.style.width = `${fitW * state.zoom}px`;
  $("#zoomLbl").textContent = `${Math.round(state.zoom * 100)}%`;
  sizeOverlay();
}
function sizeOverlay() {
  const dpr = window.devicePixelRatio || 1, r = wrap.getBoundingClientRect();
  overlay.width = Math.round(r.width * dpr); overlay.height = Math.round(r.height * dpr);
  drawOverlay();
}
new ResizeObserver(() => layoutWrap()).observe(stage);
function setZoom(z) { state.zoom = clamp(z, 0.25, 8); layoutWrap(); }
$("#zoomIn").onclick = () => setZoom(state.zoom * 1.25);
$("#zoomOut").onclick = () => setZoom(state.zoom / 1.25);
$("#zoomFit").onclick = () => setZoom(1);
stage.addEventListener("wheel", (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(state.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } }, { passive: false });

// ---- overlay (selection + layer box)
const editTabs = () => state.tab === "adjust" || state.tab === "replace";
function imgToOv() { return overlay.width / state.base.width; }
function drawOverlay() {
  const x = overlay.getContext("2d"); x.clearRect(0, 0, overlay.width, overlay.height);
  if (!state.base || !editTabs() || state.showOrig || state.showMask) return;
  const k = imgToOv(), dpr = window.devicePixelRatio || 1;
  if (state.sel) {
    const r = state.sel;
    x.save();
    x.fillStyle = "rgba(0,0,0,.28)";
    x.beginPath(); x.rect(0, 0, overlay.width, overlay.height); x.rect(r.x * k, r.y * k, r.w * k, r.h * k); x.fill("evenodd");
    x.lineWidth = 1.5 * dpr; x.strokeStyle = "#fff"; x.setLineDash([6 * dpr, 4 * dpr]); x.strokeRect(r.x * k, r.y * k, r.w * k, r.h * k);
    x.strokeStyle = "#e8590c"; x.lineDashOffset = 5 * dpr; x.strokeRect(r.x * k, r.y * k, r.w * k, r.h * k);
    x.setLineDash([]); handles(x, r, k, "#fff", dpr);
    x.restore();
  }
  if (state.layer && state.tab === "replace") {
    const L = state.layer;
    x.save(); x.translate((L.x + L.w / 2) * k, (L.y + L.h / 2) * k); x.rotate(state.ly.rot * DEG);
    x.strokeStyle = "#1c7ed6"; x.lineWidth = 1.5 * dpr; x.strokeRect((-L.w / 2) * k, (-L.h / 2) * k, L.w * k, L.h * k);
    x.restore();
    handles(x, L, k, "#1c7ed6", dpr);
  }
}
function handles(x, r, k, col, dpr) {
  const hs = 5 * dpr;
  x.fillStyle = col; x.strokeStyle = "#000"; x.lineWidth = 1;
  for (const [cx, cy] of [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]) {
    x.fillRect(cx * k - hs, cy * k - hs, hs * 2, hs * 2); x.strokeRect(cx * k - hs, cy * k - hs, hs * 2, hs * 2);
  }
}

// ---- pointer interaction
function evToImg(e) {
  const r = overlay.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * state.base.width, y: ((e.clientY - r.top) / r.height) * state.base.height };
}
function hit(r, p, tol) {
  if (!r) return null;
  const cs = { nw: [r.x, r.y], ne: [r.x + r.w, r.y], se: [r.x + r.w, r.y + r.h], sw: [r.x, r.y + r.h] };
  for (const [k, [cx, cy]] of Object.entries(cs)) if (Math.abs(p.x - cx) <= tol && Math.abs(p.y - cy) <= tol) return k;
  if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return "in";
  return null;
}
function resizeRect(o, mode, dx, dy, aspect) {
  let { x, y, w, h } = o;
  if (mode.includes("e")) w = o.w + dx;
  if (mode.includes("w")) { w = o.w - dx; x = o.x + dx; }
  if (mode.includes("s")) h = o.h + dy;
  if (mode.includes("n")) { h = o.h - dy; y = o.y + dy; }
  if (aspect) { const nh = w / aspect; if (mode.includes("n")) y = o.y + o.h - nh; h = nh; }
  if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
  return { x, y, w: Math.max(2, w), h: Math.max(2, h) };
}
let drag = null;
overlay.addEventListener("pointerdown", (e) => {
  if (!state.base || !editTabs() || e.button !== 0) return;
  overlay.setPointerCapture(e.pointerId);
  const p = evToImg(e), tol = (8 * state.base.width) / overlay.getBoundingClientRect().width;
  const lh = state.tab === "replace" && state.layer ? hit(state.layer, p, tol) : null;
  if (lh) { drag = { target: "layer", mode: lh === "in" ? "move" : lh, p0: p, o: { ...state.layer } }; return; }
  const sh = hit(state.sel, p, tol);
  if (sh) { drag = { target: "sel", mode: sh === "in" ? "move" : sh, p0: p, o: { ...state.sel } }; return; }
  drag = { target: "sel", mode: "new", p0: p };
  state.sel = { x: p.x, y: p.y, w: 0, h: 0 };
});
overlay.addEventListener("pointermove", (e) => {
  if (!state.base || !editTabs()) return;
  const p = evToImg(e);
  if (!drag) {
    const tol = (8 * state.base.width) / overlay.getBoundingClientRect().width;
    const h = (state.tab === "replace" && state.layer && hit(state.layer, p, tol)) || hit(state.sel, p, tol);
    overlay.style.cursor = !h ? "crosshair" : h === "in" ? "move" : h === "nw" || h === "se" ? "nwse-resize" : "nesw-resize";
    return;
  }
  const dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
  if (drag.target === "sel") {
    if (drag.mode === "new") {
      const W = state.base.width, H = state.base.height;
      const x0 = clamp(Math.min(drag.p0.x, p.x), 0, W), y0 = clamp(Math.min(drag.p0.y, p.y), 0, H);
      state.sel = { x: x0, y: y0, w: clamp(Math.max(drag.p0.x, p.x), 0, W) - x0, h: clamp(Math.max(drag.p0.y, p.y), 0, H) - y0 };
    } else if (drag.mode === "move") state.sel = { ...drag.o, x: drag.o.x + dx, y: drag.o.y + dy };
    else state.sel = resizeRect(drag.o, drag.mode, dx, dy, null);
    drawOverlay(); syncSelInputs();
  } else {
    const L = state.layer;
    if (drag.mode === "move") { L.x = drag.o.x + dx; L.y = drag.o.y + dy; }
    else Object.assign(L, resizeRect(drag.o, drag.mode, dx, dy, $("#lyAspect").checked ? drag.o.w / drag.o.h : null));
    requestAnimationFrame(render);
  }
});
overlay.addEventListener("pointerup", () => {
  if (!drag) return;
  // a tap (no movement) inside the selection on the replace tab opens the signature pad
  if (drag.target === "sel" && drag.mode === "move" && !state.layer &&
      Math.abs(state.sel.x - drag.o.x) < 1 && Math.abs(state.sel.y - drag.o.y) < 1) {
    drag = null; if (state.tab !== "replace") setTab("replace"); openPad(); return;
  }
  if (drag.target === "sel") {
    state.sel = state.sel && state.sel.w > 3 && state.sel.h > 3 ? clipSel(state.sel) : null;
    syncSelInputs(); drawOverlay(); setStatus();
    if (state.tab === "adjust" && state.adjScope === "sel") scheduleRender(10);
  } else if (drag.mode !== "move" && state.layer) processLayer(), render();
  drag = null;
});

// ---- keyboard
document.addEventListener("keydown", (e) => {
  if (!state.base || document.querySelector("#drawDlg")?.open) return;
  const tag = (e.target.tagName || "").toLowerCase();
  const typing = tag === "input" || tag === "textarea" || tag === "select";
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !typing) { e.preventDefault(); redo(); return; }
  if (typing) return;
  const step = e.shiftKey ? 10 : 1;
  const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (mv && editTabs()) {
    e.preventDefault();
    const t = state.tab === "replace" && state.layer ? state.layer : state.sel;
    if (!t) return;
    t.x += mv[0]; t.y += mv[1];
    if (t === state.sel) { syncSelInputs(); drawOverlay(); } else render();
  }
  if (e.key === "Enter" && state.layer && state.tab === "replace") { e.preventDefault(); commitLayer(); }
  // D = draw a signature into the current selection
  if ((e.key === "d" || e.key === "D") && !e.ctrlKey && !e.metaKey && !e.altKey && editTabs()) {
    e.preventDefault();
    if (state.tab !== "replace") setTab("replace");
    openPad();
  }
  if (e.key === "Escape") { if (state.layer) discardLayer(); else { state.sel = null; syncSelInputs(); drawOverlay(); } }
});

// =========================================================================
// UI builders
// =========================================================================
function slider(spec, obj, onChange) {
  const step = spec.step ?? 1;
  const row = document.createElement("div"); row.className = "sl"; row.dataset.k = spec.k;
  row.innerHTML = `<label>${spec.l}</label><input type="range" min="${spec.min}" max="${spec.max}" step="${step}"><input type="number" min="${spec.min}" max="${spec.max}" step="${step}">`;
  const [rg, nm] = row.querySelectorAll("input");
  const set = (v, fire = true) => {
    v = clamp(Number(v), spec.min, spec.max); if (Number.isNaN(v)) return;
    obj[spec.k] = v; rg.value = v; nm.value = v; row.classList.toggle("changed", v !== spec.d);
    if (fire) onChange(spec.k, v);
  };
  rg.oninput = () => set(rg.value); nm.onchange = () => set(nm.value);
  rg.ondblclick = () => set(spec.d);
  row._set = (v) => set(v, false);
  set(obj[spec.k], false);
  return row;
}
function field(spec, obj, onChange) {
  if (!spec.type) return slider(spec, obj, onChange);
  const row = document.createElement("div"); row.className = "fieldrow"; row.dataset.k = spec.k;
  if (spec.type === "select") {
    row.innerHTML = `<label>${spec.l}<select>${spec.opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>`;
    const el = row.querySelector("select"); el.value = obj[spec.k];
    el.onchange = () => { obj[spec.k] = el.value; onChange(spec.k, el.value); };
    row._set = (v) => { el.value = v; };
  } else if (spec.type === "color") {
    row.innerHTML = `<label class="check">${spec.l} <input type="color"></label>`;
    const el = row.querySelector("input"); el.value = obj[spec.k];
    el.oninput = () => { obj[spec.k] = el.value; onChange(spec.k, el.value); };
    row._set = (v) => { el.value = v; };
  } else if (spec.type === "check") {
    row.innerHTML = `<label class="check small"><input type="checkbox"> ${spec.l}</label>`;
    const el = row.querySelector("input"); el.checked = !!obj[spec.k];
    el.onchange = () => { obj[spec.k] = el.checked; onChange(spec.k, el.checked); };
    row._set = (v) => { el.checked = !!v; };
  }
  return row;
}
function syncSliders(sel, schema, obj) { $$(`${sel} [data-k]`).forEach((r) => r._set?.(obj[r.dataset.k])); }

// ---- adjust tab
const adjBox = $("#adjSliders");
ADJ.forEach((s) => adjBox.append(slider(s, state.adj, () => scheduleRender())));
$("#adjReset").onclick = () => { Object.assign(state.adj, defaults(ADJ)); syncSliders("#adjSliders", ADJ, state.adj); render(); };
$$("#adjScope button").forEach((b) => (b.onclick = () => {
  state.adjScope = b.dataset.v; $$("#adjScope button").forEach((o) => o.classList.toggle("on", o === b));
  $("#adjScopeHint").hidden = state.adjScope !== "sel"; render();
}));
$("#adjBake").onclick = async () => {
  if (adjNeutral(state.adj)) return toast("Nothing to apply: all sliders are at their defaults.");
  if (state.adjScope === "sel" && !state.sel) return toast("Select a region first.");
  pushHistory();
  const before = { ...state.adj };
  const out = await adjustScoped(clone(state.base), state.adj, 1, state.sel, state.adjScope, state.acq.seed);
  state.base.getContext("2d").drawImage(out, 0, 0, state.base.width, state.base.height);
  if (state.adjScope === "sel") { markMask(state.sel); state.log.push({ op: "local-adjust", rect: roundRect(state.sel), params: nonDefault(before, ADJ) }); }
  else state.log.push({ op: "global-adjust", params: nonDefault(before, ADJ) });
  Object.assign(state.adj, defaults(ADJ)); syncSliders("#adjSliders", ADJ, state.adj);
  baseChanged(); toast("Adjustments written into the image.");
};
const nonDefault = (o, schema) => Object.fromEntries(schema.filter((i) => o[i.k] !== i.d).map((i) => [i.k, o[i.k]]));

// ---- layer sliders
const lyBox = $("#layerSliders");
LAYER.forEach((s) => lyBox.append(slider(s, state.ly, (k) => { if (k === "opacity" || k === "rot") render(); else { processLayer(); render(); } })));
["#lyBlend"].forEach((id) => ($(id).onchange = () => render()));
["#lyTint", "#lyTintColor"].forEach((id) => ($(id).oninput = () => { processLayer(); render(); }));
$("#lyMerge").onclick = commitLayer;
$("#lyDiscard").onclick = () => discardLayer();
$("#lyFit").onclick = () => {
  if (!state.layer || !state.sel) return toast("Make a selection first.");
  Object.assign(state.layer, fitRectInto(state.layer.src.width, state.layer.src.height, state.sel)); processLayer(); render();
};

// ---- selection inputs & region actions
function syncSelInputs() {
  const r = state.sel;
  [["#selX", "x"], ["#selY", "y"], ["#selW", "w"], ["#selH", "h"]].forEach(([id, k]) => ($(id).value = r ? Math.round(r[k]) : ""));
}
["#selX", "#selY", "#selW", "#selH"].forEach((id) => ($(id).onchange = () => {
  if (!state.base) return;
  const v = (i) => Number($(i).value) || 0;
  state.sel = clipSel({ x: v("#selX"), y: v("#selY"), w: Math.max(4, v("#selW")), h: Math.max(4, v("#selH")) });
  syncSelInputs(); drawOverlay(); setStatus();
}));
const needSel = () => { if (!state.sel) { toast("Drag on the image to select a region first."); return false; } return true; };
$("#eraseBtn").onclick = () => {
  if (!needSel()) return;
  pushHistory(); const r = clipSel(state.sel);
  const f = eraseFill(r, Number($("#fillNoise").value), null); markMask(f);
  state.log.push({ op: "erase", rect: f }); baseChanged();
};
$("#fillBtn").onclick = () => {
  if (!needSel()) return;
  pushHistory(); const r = clipSel(state.sel);
  eraseFill(r, Number($("#fillNoise").value), $("#fillColor").value); markMask(r);
  state.log.push({ op: "fill", rect: r, color: $("#fillColor").value }); baseChanged();
};
$("#copyBtn").onclick = () => {
  if (!needSel()) return;
  const r = clipSel(state.sel);
  newLayer(crop(state.base, r), { x: r.x + 20, y: r.y + 20, w: r.w, h: r.h }, `region(${r.x},${r.y},${r.w},${r.h})`, "copy");
  toast("Region copied as a layer. Drag it where you want it, then Apply.");
};
$("#importBtn").onclick = () => $("#importInput").click();
$("#importInput").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f || !state.base) return;
  const src = await blobToCanvas(f);
  const target = state.sel || { x: state.base.width * 0.25, y: state.base.height * 0.25, w: state.base.width * 0.5, h: state.base.height * 0.5 };
  newLayer(src, fitRectInto(src.width, src.height, target), f.name, "paste");
  toast("Image placed. Use Remove white background + Multiply for signatures, then Apply.");
};
$("#cropBtn").onclick = () => {
  if (!needSel()) return;
  pushHistory(); const r = clipSel(state.sel);
  state.base = crop(state.base, r); state.mask = crop(state.mask, r); state.orig = crop(state.orig, r);
  state.log.push({ op: "crop", rect: r }); state.sel = null; syncSelInputs(); state.zoom = 1; baseChanged();
};
$("#saveSelBtn").onclick = async () => {
  if (!needSel()) return;
  const r = clipSel(state.sel);
  download(await encode(crop(state.base, r), "image/png"), `${stem()}_region_${r.x}_${r.y}.png`);
};
$("#loadMaskBtn").onclick = () => $("#maskInput").click();
$("#maskInput").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f || !state.base) return;
  pushHistory(); state.mask = maskFrom(await blobToCanvas(f), state.base.width, state.base.height);
  state.log.push({ op: "load-mask", source: f.name }); baseChanged(); toast("Mask loaded.");
};
function maskFrom(c, w, h) {
  const m = blankMask(w, h), x = ctx2(m); x.drawImage(c, 0, 0, w, h);
  const img = x.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = d[i] + d[i + 1] + d[i + 2] > 382 ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  x.putImageData(img, 0, 0); return m;
}
$("#clearMaskBtn").onclick = () => { pushHistory(); state.mask = blankMask(state.base.width, state.base.height); baseChanged(); };
holdButton($("#showMaskBtn"), "showMask");
holdButton($("#compareBtn"), "showOrig");
function holdButton(btn, key) {
  const on = (e) => { e.preventDefault(); if (!state.base) return; state[key] = true; render(); };
  const off = () => { if (!state[key]) return; state[key] = false; render(); };
  btn.addEventListener("pointerdown", on); ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => btn.addEventListener(ev, off));
}
$("#undoBtn").onclick = undo; $("#redoBtn").onclick = redo;

// ---- default signature box
// Measured on the CVPR Lab card template (3171 x 2280): the paper inside the signature box's
// frame is x 115, y 1774, 829 x 244 (= 44, 680, 318 x 94 on a 1216 x 874 card).
// Stored as fractions of the image so it scales to any resolution; can be changed from the UI.
const SIGBOX_DEFAULT = { x: 115 / 3171, y: 1774 / 2280, w: 829 / 3171, h: 244 / 2280 };
// the blank signature box cut from the same template, used as the paper behind a drawn signature
const sigBlank = new Image(); sigBlank.src = "assets/sigbox-blank.png";
const sigBoxFrac = () => LS.get("ies.sigbox") || SIGBOX_DEFAULT;
function sigBoxFor(W, H) { const f = sigBoxFrac(); return { x: f.x * W, y: f.y * H, w: f.w * W, h: f.h * H }; }
function selectSigBox() { if (!state.base) return; state.sel = clipSel(sigBoxFor(state.base.width, state.base.height)); syncSelInputs(); drawOverlay(); setStatus(); }

// ---- draw signature pad
const dlg = $("#drawDlg"), pad = $("#pad");
const padState = { strokes: [], cur: null, ink: "#1b2a7a", rect: null };
function openPad() {
  if (!state.base) return;
  if (!state.sel) selectSigBox(); // no selection: use the default signature box
  if (state.layer) return toast("Apply or discard the current layer first.");
  const r = clipSel(state.sel); padState.rect = r;
  const aspect = clamp(r.w / r.h, 1.2, 8);
  // internal resolution: at least the selection's pixel size, at least ~1600 px wide for smooth strokes
  const W = Math.round(Math.max(r.w, 1600)), H = Math.round(W / aspect);
  pad.width = W; pad.height = H;
  padState.strokes = []; padState.cur = null;
  if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  // keep the box fully visible on short screens
  const maxH = window.innerHeight * 0.55;
  pad.style.maxHeight = maxH + "px"; pad.style.width = Math.min(dlg.clientWidth - 34, maxH * aspect) + "px";
  pad.style.margin = "0 auto";
  drawPad();
}
function penWidth(p, base, vk) {
  const pr = p.pt === "pen" && p.pr > 0 ? 0.35 + p.pr * 1.1 : 1;
  const sp = 1 / (1 + p.v * vk);           // faster strokes → thinner
  return base * pr * clamp(sp, 0.35, 1.25);
}
/** Render strokes onto ctx; k scales pad coords to target pixels. */
/** k = geometry scale, wk = pen-width scale, (ox, oy) = offset in pad coords. */
function renderStrokes(x, strokes, k, wk = k, ox = 0, oy = 0) {
  const base = Number($("#penW").value) * (pad.width / 900), vk = Number($("#penV").value) / 100 * 1.6;
  x.lineCap = "round"; x.lineJoin = "round";
  for (const st of strokes) {
    const pts = st.pts; if (!pts.length) continue;
    x.strokeStyle = st.ink; x.fillStyle = st.ink;
    const X = (p) => (p.x + ox) * k, Y = (p) => (p.y + oy) * k;
    if (pts.length === 1) { x.beginPath(); x.arc(X(pts[0]), Y(pts[0]), (penWidth(pts[0], base, vk) * wk) / 2, 0, 7); x.fill(); continue; }
    let w = penWidth(pts[0], base, vk);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const m0 = i === 1 ? a : { x: (pts[i - 2].x + a.x) / 2, y: (pts[i - 2].y + a.y) / 2 };
      const m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      w = w * 0.6 + penWidth(b, base, vk) * 0.4;                 // smooth width changes
      x.lineWidth = Math.max(0.6, w * wk);
      x.beginPath(); x.moveTo(X(m0), Y(m0)); x.quadraticCurveTo(X(a), Y(a), X(m1), Y(m1)); x.stroke();
    }
    const l = pts[pts.length - 1], p2 = pts[pts.length - 2], lm = { x: (l.x + p2.x) / 2, y: (l.y + p2.y) / 2 };
    x.beginPath(); x.moveTo(X(lm), Y(lm)); x.lineTo(X(l), Y(l)); x.stroke();
  }
}
function drawPad() {
  const x = pad.getContext("2d"); x.clearRect(0, 0, pad.width, pad.height);
  renderStrokes(x, padState.cur ? [...padState.strokes, padState.cur] : padState.strokes, 1);
}
function padPt(e, prev) {
  const r = pad.getBoundingClientRect();
  const p = { x: ((e.clientX - r.left) / r.width) * pad.width, y: ((e.clientY - r.top) / r.height) * pad.height, t: e.timeStamp, pr: e.pressure, pt: e.pointerType, v: 0 };
  if (prev) { const dt = Math.max(1, p.t - prev.t); p.v = prev.v * 0.6 + (Math.hypot(p.x - prev.x, p.y - prev.y) / dt) * (900 / pad.width) * 0.4; }
  return p;
}
pad.addEventListener("pointerdown", (e) => {
  e.preventDefault(); pad.setPointerCapture(e.pointerId);
  padState.cur = { ink: padState.ink, pts: [padPt(e)] }; drawPad();
});
pad.addEventListener("pointermove", (e) => {
  if (!padState.cur) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const ev of evs.length ? evs : [e]) {
    const pts = padState.cur.pts, prev = pts[pts.length - 1], p = padPt(ev, prev);
    if (Math.hypot(p.x - prev.x, p.y - prev.y) > 0.8) pts.push(p);
  }
  drawPad();
});
["pointerup", "pointercancel"].forEach((ev) => pad.addEventListener(ev, () => {
  if (padState.cur) { padState.strokes.push(padState.cur); padState.cur = null; drawPad(); }
}));
$$("#inks .ink").forEach((b) => (b.onclick = () => {
  padState.ink = b.dataset.c; $("#inkCustom").value = b.dataset.c;
  $$("#inks .ink").forEach((o) => o.classList.toggle("on", o === b));
}));
$("#inkCustom").oninput = () => { padState.ink = $("#inkCustom").value; $$("#inks .ink").forEach((o) => o.classList.remove("on")); };
["#penW", "#penV"].forEach((id) => ($(id).oninput = drawPad));
$("#padUndo").onclick = () => { padState.strokes.pop(); drawPad(); };
$("#padClear").onclick = () => { padState.strokes = []; drawPad(); };
$("#padCancel").onclick = () => dlg.close();
$("#drawBtn").onclick = openPad;
$("#sigBoxBtn").onclick = () => { selectSigBox(); toast("Signature box selected. Tap inside it or press D to draw."); };
$("#sigBoxSave").onclick = () => {
  if (!state.sel || !state.base) return toast("Select a region first.");
  const W = state.base.width, H = state.base.height, r = state.sel;
  LS.set("ies.sigbox", { x: r.x / W, y: r.y / H, w: r.w / W, h: r.h / H });
  toast(`Default signature box saved: ${Math.round(r.x)}, ${Math.round(r.y)}, ${Math.round(r.w)} × ${Math.round(r.h)} (scales with image size).`);
};
$("#sigBoxReset").onclick = () => { try { localStorage.removeItem("ies.sigbox"); } catch {} selectSigBox(); toast("Default signature box reset to the card template's box (44, 680, 318 × 94 on 1216 × 874 cards)."); };
// remember the pad options (default: draw on top, keep the original box untouched)
// remember the pad options in this browser
for (const id of ["drawFit", "drawMode", "padPaper", "padPaperStyle"]) {
  const el = $("#" + id), v = LS.get("ies.pad." + id), isBox = el.type === "checkbox";
  if (v !== null) isBox ? (el.checked = v) : (el.value = v);
  el.addEventListener("input", () => LS.set("ies.pad." + id, isBox ? el.checked : el.value));
  el.addEventListener("change", () => LS.set("ies.pad." + id, isBox ? el.checked : el.value));
}
const useTemplatePaper = () => $("#padPaperStyle").value === "template" && sigBlank.complete && sigBlank.naturalWidth > 0;
function syncPaper() {
  const w = $(".padwrap");
  w.style.setProperty("--paper", $("#padPaper").value);
  w.style.backgroundImage = $("#padPaperStyle").value === "template" ? `url(${sigBlank.src})` : "";
  $("#padPaper").hidden = $("#padPaperStyle").value === "template";
}
/** The paper that replaces the selected region (w x h image pixels). */
function paperCanvas(w, h) {
  const c = mk(w, h), x = c.getContext("2d");
  if (useTemplatePaper()) { x.imageSmoothingQuality = "high"; x.drawImage(sigBlank, 0, 0, c.width, c.height); }
  else { x.fillStyle = $("#padPaper").value; x.fillRect(0, 0, c.width, c.height); }
  return c;
}
["#padPaper", "#padPaperStyle"].forEach((id) => $(id).addEventListener("input", syncPaper));
$("#padPaperStyle").addEventListener("change", syncPaper); syncPaper();
$("#padUse").onclick = () => {
  if (!padState.strokes.length) return;
  dlg.close();
  document.activeElement?.blur(); // focus would return to "Draw signature…", and Enter would reopen the pad
  let r = padState.rect;
  const mode = $("#drawMode").value, sel = r;
  if (mode === "erase") {
    pushHistory(); const f = eraseFill(r, Number($("#fillNoise").value), null); markMask(f);
    state.log.push({ op: "erase", rect: f }); state.basePrev = null;
    r = f; // place the signature inside the cleaned paper area (inside the box frame)
  } else if (mode === "top") r = eraseFill(r, 0, null, true); // nothing is changed: only measure the paper area inside the frame
  // Source area: the drawn strokes only (auto-fit) or the whole pad (keep as drawn)
  let src = { x: 0, y: 0, w: pad.width, h: pad.height };
  if ($("#drawFit").checked) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const st of padState.strokes) for (const p of st.pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const m = Number($("#penW").value) * (pad.width / 900) * 1.2 + 2;   // room for the pen width
    src = { x: x0 - m, y: y0 - m, w: Math.max(8, x1 - x0 + 2 * m), h: Math.max(8, y1 - y0 + 2 * m) };
  }
  // fill the selection (8% breathing room when auto-fitting), keep the drawing's aspect ratio
  const box = fitRectInto(src.w, src.h, r, $("#drawFit").checked ? 0.08 : 0);
  const res = Math.min(2, 3000 / box.w);                       // render at up to 2x the box's pixel size
  const out = mk(box.w * res, box.h * res);
  const g = out.width / src.w;                                  // geometry: stretch the strokes to fill
  // pen thickness follows the box, not the enlargement (a small scribble scaled up stays a pen line),
  // with a gentle boost so it does not look hairline
  const enlarge = Math.max(1, (box.w / src.w) / (r.w / pad.width));
  const wk = (r.w / pad.width) * res * Math.pow(enlarge, 0.35);
  renderStrokes(out.getContext("2d"), padState.strokes, g, wk, -src.x, -src.y);
  // ink softness: tiny blur + slight opacity variation like real pen ink
  const soft = Number($("#penSoft").value) / 100;
  if (soft > 0) blurCanvas(out, (0.3 + soft * 1.2) * res);
  if (mode === "paper") {
    // exactly what the drawing box shows: the whole selection becomes the pad's paper colour
    // (fixed, hides the old signature) and the ink on top is a movable layer
    newLayer(out, box, "hand-drawn signature", "drawn");
    state.layer.cover = { x: sel.x, y: sel.y, w: sel.w, h: sel.h, color: $("#padPaper").value, canvas: paperCanvas(sel.w, sel.h) };
    $("#lyBlend").value = "source-over"; state.ly.opacity = 100;
    syncSliders("#layerSliders", LAYER, state.ly); render();
    toast("Selected area replaced with the drawing's paper, signature on top. Press Enter to apply.");
    return;
  }
  newLayer(out, box, "hand-drawn signature", "drawn");
  state.ly.opacity = Math.round(88 + (1 - soft) * 10);
  syncSliders("#layerSliders", LAYER, state.ly); render();
  toast("Signature placed on top of the original. Move/resize it if needed, then press Enter to apply.");
};

// ---- capture tab
const chipBox = $("#chips");
CHIPS.forEach((c) => {
  const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dataset.id = c.id;
  b.innerHTML = `${c.icon}<span>${c.l}</span>`; b.onclick = () => toggleChip(c.id); chipBox.append(b);
});
const acqBox = $("#acqGroups");
ACQ_GROUPS.forEach((g, gi) => {
  const det = document.createElement("details"); det.className = "grp"; det.dataset.g = gi;
  det.innerHTML = `<summary>${g.t}</summary>`;
  g.items.forEach((it) => det.append(field(it, state.acq, onAcqChange)));
  if (gi === 1) {
    const b = document.createElement("button"); b.type = "button"; b.className = "ghost small"; b.textContent = "Upload background photo…";
    b.onclick = () => $("#bgInput").click(); det.append(b);
  }
  acqBox.append(det);
});
function onAcqChange(k) {
  if (k === "bg" && state.acq.bg === "image" && !state.bgImage) $("#bgInput").click();
  markGroups(); updateFname(); scheduleRender(120);
}
$("#bgInput").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  state.bgImage = await blobToCanvas(f); state.bgImageId = (state.bgImageId || 0) + 1; state.acq.bg = "image"; syncAcqUI(); render();
};
function markGroups() {
  $$("#acqGroups details").forEach((d) => {
    const g = ACQ_GROUPS[d.dataset.g];
    const changed = g.items.some((i) => state.acq[i.k] !== i.d && !["bg", "bgColor", "castShadow", "lens", "lightAngle", "glareX", "glareY", "glareSize", "occX", "occY", "occSize", "occAngle", "motionAngle", "shotTheme", "shotFill", "shotRes", "cjpegRounds", "lowresRestore"].includes(i.k));
    const sum = d.querySelector("summary"); sum.innerHTML = g.t + (changed ? '<span class="dot"></span>' : "");
  });
}
function syncAcqUI() { syncSliders("#acqGroups", ACQ_ITEMS, state.acq); $("#seed").value = state.acq.seed; markGroups(); updateChipUI(); updateFname(); }
function updateChipUI() { $$("#chips .chip").forEach((b) => b.classList.toggle("on", b.dataset.id === "digital" ? state.chips.size === 0 : state.chips.has(b.dataset.id))); }
function chipDefault(v) { return Array.isArray(v) ? v[2] : v && typeof v === "object" ? v.d : v; }
function chipRandom(k, v, rng) {
  if (Array.isArray(v)) { const step = ACQ_BY_KEY[k]?.step ?? 1; const r = v[0] + rng() * (v[1] - v[0]); return +(Math.round(r / step) * step).toFixed(4); }
  if (v && typeof v === "object") return v.pick[Math.floor(rng() * v.pick.length)];
  return v;
}
function applyChipDefaults(id, a) { for (const [k, v] of Object.entries(CHIP_BY_ID[id].set)) a[k] = chipDefault(v); }
function toggleChip(id) {
  const a = state.acq;
  if (id === "digital") { state.chips.clear(); Object.assign(a, defaults(ACQ_ITEMS)); }
  else if (state.chips.has(id)) {
    state.chips.delete(id);
    for (const k of Object.keys(CHIP_BY_ID[id].set)) a[k] = ACQ_BY_KEY[k].d;
    state.chips.forEach((o) => applyChipDefaults(o, a));
  } else { state.chips.add(id); applyChipDefaults(id, a); }
  syncAcqUI(); scheduleRender(30);
}
/** Random values inside the active chips' ranges (deterministic for a seed). */
function randomizedAcq(base, chips, seed) {
  const a = { ...base, seed }, rng = mulberry32(seed * 2654435761);
  chips.forEach((id) => { for (const [k, v] of Object.entries(CHIP_BY_ID[id].set)) a[k] = chipRandom(k, v, rng); });
  return a;
}
$("#randBtn").onclick = () => {
  const seed = Math.floor(Math.random() * 1e6);
  if (!state.chips.size) toast("Tip: pick one or more conditions first. Randomise varies values within their ranges.");
  Object.assign(state.acq, randomizedAcq(state.acq, state.chips, seed)); syncAcqUI(); render();
};
$("#seed").onchange = () => { state.acq.seed = Number($("#seed").value) | 0; render(); };

// ---- tabs
$$(".tabs button").forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
function setTab(t) {
  state.tab = t;
  $$(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  $$(".pane").forEach((p) => (p.hidden = p.dataset.pane !== t));
  overlay.style.pointerEvents = editTabs() ? "auto" : "none";
  if (t === "export") { updateFname(); syncReplaceUI(); }
  render();
}

// =========================================================================
// Loading images / queue
// =========================================================================
let qid = 0;
async function addFiles(files, handles = []) {
  const imgs = [...files].map((f, i) => ({ f, h: handles[i] || null })).filter(({ f }) => f.type.startsWith("image/"));
  if (!imgs.length) return;
  const first = state.queue.length;
  imgs.forEach(({ f, h }) => state.queue.push({ id: ++qid, name: f.name, file: f, handle: h, url: URL.createObjectURL(f), edited: false }));
  $("#landing").hidden = true; $("#editor").hidden = false;
  renderQueue();
  if (state.cur < 0) await openItem(first);
}
function stashCurrent() {
  const it = state.queue[state.cur]; if (!it || !state.base) return;
  if (state.layer) commitLayer();
  if (state.log.length) { it.base = state.base; it.mask = state.mask; it.orig = state.orig; it.log = state.log; it.edited = true; }
}
async function openItem(i) {
  if (i === state.cur) return;
  stashCurrent();
  const prevW = state.base?.width, prevH = state.base?.height;
  const it = state.queue[i]; state.cur = i;
  try {
    const orig = it.orig || (await blobToCanvas(it.file));
    state.orig = orig;
    state.base = it.base || clone(orig);
    state.mask = it.mask || blankMask(orig.width, orig.height);
    state.log = it.log || [];
  } catch (e) { toast(`Could not open ${it.name}: ${e.message}`); return; }
  state.undo = []; state.redo = []; updateHistBtns();
  state.basePrev = null; state.layer = null; $("#layerPanel").hidden = true;
  if (state.sel && prevW && (prevW !== state.base.width || prevH !== state.base.height)) {
    // same place on a card of another resolution: scale the selection
    const kx = state.base.width / prevW, ky = state.base.height / prevH, r = state.sel;
    state.sel = { x: r.x * kx, y: r.y * ky, w: r.w * kx, h: r.h * ky };
  }
  if (state.sel) state.sel = clipSel(state.sel);
  else state.sel = clipSel(sigBoxFor(state.base.width, state.base.height)); // default: the signature box
  view.width = 0; state.fnameDirty = false;
  renderQueue(); syncSelInputs(); updateFname(); syncReplaceUI();
  await render();
}
function renderQueue() {
  const q = $("#queue"); q.innerHTML = "";
  if (state.queue.length < 2 && !state.queue.some((i) => i.edited)) return;
  state.queue.forEach((it, i) => {
    const b = document.createElement("button"); b.type = "button";
    b.className = "qitem" + (i === state.cur ? " on" : "") + (it.edited ? " edited" : "");
    b.title = it.name; b.innerHTML = `<img alt="" src="${it.url}"><span>${i + 1}. ${it.name}</span>`;
    b.onclick = () => openItem(i); q.append(b);
  });
}
function closeAll() {
  state.queue.forEach((i) => URL.revokeObjectURL(i.url));
  Object.assign(state, { queue: [], cur: -1, base: null, mask: null, orig: null, log: [], undo: [], redo: [], layer: null, sel: null, basePrev: null });
  $("#editor").hidden = true; $("#landing").hidden = false; $("#queue").innerHTML = ""; view.width = 0;
}
$("#closeBtn").onclick = () => { if (state.queue.some((i) => i.edited) && !confirm("Close all images? Unsaved edits will be lost.")) return; closeAll(); };

const drop = $("#drop"), fileInput = $("#fileInput");
// Chrome / Edge: open through the file picker so the original file can be replaced on save
async function pickFiles() {
  if (!window.showOpenFilePicker) return fileInput.click();
  try {
    const hs = await window.showOpenFilePicker({ multiple: true, types: [{ description: "Images", accept: { "image/*": [".png", ".jpg", ".jpeg", ".jfif", ".webp", ".gif", ".bmp", ".avif"] } }] });
    await addFiles(await Promise.all(hs.map((h) => h.getFile())), hs);
  } catch (e) { if (e.name !== "AbortError") fileInput.click(); }
}
drop.onclick = pickFiles;
drop.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickFiles(); } };
fileInput.onchange = () => { addFiles(fileInput.files); fileInput.value = ""; };
$("#addBtn").onclick = pickFiles;
["dragenter", "dragover"].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
document.addEventListener("drop", async (e) => {
  const dt = e.dataTransfer; if (!dt?.files?.length) return;
  const files = [...dt.files];
  // Chrome / Edge give a file handle for dropped files too (lets "Replace the original" write back)
  const items = [...dt.items].filter((i) => i.kind === "file");
  const hs = items[0]?.getAsFileSystemHandle ? await Promise.all(items.map((i) => i.getAsFileSystemHandle().catch(() => null))) : [];
  addFiles(files, hs.length === files.length ? hs.map((h) => (h?.kind === "file" ? h : null)) : []);
});
document.addEventListener("paste", (e) => {
  const files = [...(e.clipboardData?.items || [])].filter((i) => i.type.startsWith("image/")).map((i) => i.getAsFile()).filter(Boolean);
  if (files.length) addFiles(files.map((f, i) => new File([f], f.name && f.name !== "image.png" ? f.name : `pasted_${Date.now()}_${i}.png`, { type: f.type })));
});
$("#previewQ").onchange = () => { state.previewMax = Number($("#previewQ").value); state.basePrev = null; render(); };

// =========================================================================
// 4 · Export
// =========================================================================
const stem = (name) => (name || state.queue[state.cur]?.name || "image").replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N} ._-]+/gu, "_");
function suffix() {
  const parts = [...state.chips];
  if (!adjNeutral(state.adj)) parts.unshift("adj");
  return parts.length ? "_" + parts.join("-") : "";
}
function updateFname() { if (!state.fnameDirty && state.base) $("#fname").value = stem() + (state.log.length ? "_edited" : "") + suffix(); }
$("#fname").oninput = () => (state.fnameDirty = true);
const extOf = (f) => ({ jpeg: "jpg", png: "png", pdf: "pdf", webp: "webp" })[f];
function limitBytes() {
  const v = $("#limit").value;
  return v === "custom" ? Math.max(5, Number($("#customLimit").value) || 0) * 1024 : Number(v) * 1024;
}
$("#limit").onchange = () => ($("#customLimitRow").hidden = $("#limit").value !== "custom");
$("#fmt").onchange = () => { $("#pdfPageRow").hidden = $("#fmt").value !== "pdf"; $("#qualityRow").hidden = $("#fmt").value === "png"; };
const human = (b) => (b >= 1048576 ? (b / 1048576).toFixed(2) + " MB" : (b / 1024).toFixed(0) + " KB");

/** Encode under a byte limit: lower quality first, then resolution. */
async function encodeWithLimit(c, fmt, limit, qMax, qMin) {
  const type = fmt === "png" ? "image/png" : fmt === "webp" ? "image/webp" : "image/jpeg";
  let cur = c;
  for (let attempt = 0; attempt < 14; attempt++) {
    if (type === "image/png") {
      const b = await encode(cur, type);
      if (!limit || b.size <= limit) return { blob: b, q: null, w: cur.width, h: cur.height };
      const f = Math.sqrt(limit / b.size) * 0.96;
      cur = scaleCanvas(c, cur.width * f, cur.height * f); continue;
    }
    const top = await encode(cur, type, qMax);
    if (!limit || top.size <= limit) return { blob: top, q: qMax, w: cur.width, h: cur.height };
    const low = await encode(cur, type, qMin);
    if (low.size <= limit) {
      let lo = qMin, hi = qMax, best = { blob: low, q: qMin };
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2, b = await encode(cur, type, mid);
        if (b.size <= limit) { best = { blob: b, q: mid }; lo = mid; } else hi = mid;
      }
      return { ...best, w: cur.width, h: cur.height };
    }
    const f = Math.sqrt(limit / low.size) * 0.95;
    cur = scaleCanvas(c, cur.width * f, cur.height * f);
  }
  throw new Error("Could not get under the size limit. Try a larger limit.");
}

function buildPdf(jpg, iw, ih, page) {
  let pw = (iw * 72) / 300, ph = (ih * 72) / 300;
  if (page === "a4p") { pw = 595.28; ph = 841.89; } else if (page === "a4l") { pw = 841.89; ph = 595.28; }
  const m = page === "fit" ? 0 : 36, k = Math.min((pw - 2 * m) / iw, (ph - 2 * m) / ih);
  const dw = iw * k, dh = ih * k, dx = (pw - dw) / 2, dy = (ph - dh) / 2;
  const f = (n) => n.toFixed(2);
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const push = (p) => { const b = typeof p === "string" ? enc.encode(p) : p; parts.push(b); len += b.length; };
  push("%PDF-1.4\n%âãÏÓ\n");
  offs[1] = len; push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  offs[2] = len; push("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  offs[3] = len; push(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(pw)} ${f(ph)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
  offs[4] = len; push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
  push(jpg); push("\nendstream\nendobj\n");
  const content = `q ${f(dw)} 0 0 ${f(dh)} ${f(dx)} ${f(dy)} cm /Im0 Do Q`;
  offs[5] = len; push(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);
  const xref = len;
  push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((i) => String(offs[i]).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

function exportOpts() {
  return {
    fmt: $("#fmt").value, limit: limitBytes(),
    qMax: clamp(Number($("#qMax").value) || 95, 10, 100) / 100,
    qMin: clamp(Number($("#qMin").value) || 50, 5, 100) / 100,
    resize: $("#resize").value, pdfPage: $("#pdfPage").value,
    wantMask: $("#wantMask").checked, wantJson: $("#wantJson").checked,
  };
}
/** Render one image at full resolution and encode it. */
async function produce({ base, mask, adj, scope, sel, acq }, o) {
  let c = await adjustScoped(clone(base), adj, 1, sel, scope, acq.seed);
  c = await acquire(c, acq, 1);
  let m = o.wantMask && mask ? acquireMask(clone(mask), acq, 1) : null;
  if (o.resize !== "orig") {
    const max = Number(o.resize), k = Math.min(1, max / Math.max(c.width, c.height));
    if (k < 1) { c = scaleCanvas(c, c.width * k, c.height * k); if (m) m = acquireMask(scaleCanvas(m, c.width, c.height), { ...ACQ_NEUTRAL }, 1); }
  }
  let res;
  if (o.fmt === "pdf") {
    const r = await encodeWithLimit(c, "jpeg", o.limit ? Math.max(2048, o.limit - 1500) : 0, o.qMax, o.qMin);
    const blob = buildPdf(new Uint8Array(await r.blob.arrayBuffer()), r.w, r.h, o.pdfPage);
    res = { ...r, blob };
  } else res = await encodeWithLimit(c, o.fmt, o.limit, o.qMax, o.qMin);
  if (m && (m.width !== res.w || m.height !== res.h)) m = acquireMask(scaleCanvas(m, res.w, res.h), { ...ACQ_NEUTRAL }, 1);
  const maskBlob = m ? await encode(m, "image/png") : null;
  return { ...res, maskBlob };
}
const ACQ_NEUTRAL = defaults(ACQ_ITEMS);
function meta(name, srcName, r, o, acq, adj, scope, log, chips) {
  return {
    output: name, source: srcName, format: o.fmt, bytes: r.blob.size, width: r.w, height: r.h,
    quality: r.q != null ? Math.round(r.q * 100) : null, size_limit_bytes: o.limit || null,
    conditions: chips.length ? chips : ["digital"],
    capture: nonDefault(acq, ACQ_ITEMS), seed: acq.seed,
    adjust: nonDefault(adj, ADJ), adjust_scope: scope,
    edits: log, manipulated: log.some((e) => e.op !== "global-adjust"),
    tool: "image-edit-studio/manual-studio", created: new Date().toISOString(),
  };
}
function download(blob, name) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$("#exportBtn").onclick = async () => {
  if (!state.base) return;
  const btn = $("#exportBtn"), msg = $("#exportMsg");
  if (state.layer) commitLayer();
  btn.disabled = true; btn.textContent = "Rendering at full resolution…"; msg.className = "msg ok"; msg.textContent = "";
  try {
    const o = exportOpts(), it = state.queue[state.cur], replace = $("#replaceOrig").checked;
    let name = ($("#fname").value.trim() || stem()).replace(/[^\p{L}\p{N} ._()-]+/gu, "_");
    if (replace) {
      const f = origFormat(it.name);
      if (!f) throw new Error(`Can't write a .${(it.name.split(".").pop() || "").toLowerCase()} file. Untick "Replace the original" and save as JPG/PNG.`);
      o.fmt = f; name = stem(it.name);
    }
    const r = await produce({ base: state.base, mask: state.mask, adj: state.adj, scope: state.adjScope, sel: state.sel, acq: state.acq }, o);
    const file = replace ? it.name : `${name}.${extOf(o.fmt)}`;
    let how = "downloaded";
    if (replace) how = await writeBack(it, r.blob);
    else download(r.blob, file);
    if (r.maskBlob) download(r.maskBlob, `${name}_mask.png`);
    if (o.wantJson) download(new Blob([JSON.stringify(meta(file, state.queue[state.cur].name, r, o, state.acq, state.adj, state.adjScope, state.log, [...state.chips]), null, 2)], { type: "application/json" }), `${name}.json`);
    msg.textContent = (how === "replaced" ? `Replaced the original ${file}: ` : how === "saved-as" ? `Saved over ${file} (chosen in the Save dialog): ` : replace ? `Your browser can't overwrite files, so ${file} was downloaded instead: ` : `Saved ${file}: `) + `${human(r.blob.size)} · ${r.w}×${r.h}` + (r.q != null ? ` · quality ${Math.round(r.q * 100)}` : "") + (o.limit && r.w < state.lastOut?.w ? " (resolution reduced to fit the limit)" : "");
  } catch (e) { console.error(e); msg.className = "msg bad"; msg.textContent = "Save failed: " + e.message; }
  finally { btn.disabled = false; btn.textContent = "Save image"; }
};

// ---- replace the original file
const origFormat = (n) => ({ jpg: "jpeg", jpeg: "jpeg", jfif: "jpeg", png: "png", webp: "webp" })[(n.split(".").pop() || "").toLowerCase()] || null;
/** Overwrite the original file: its handle (picker / drop / Open with), else a Save dialog, else a download. */
async function writeBack(it, blob) {
  let h = it.handle, how = "replaced";
  if (!h && window.showSaveFilePicker) {
    const ext = "." + (it.name.split(".").pop() || "png");
    h = await window.showSaveFilePicker({ suggestedName: it.name, types: [{ description: "Image", accept: { [blob.type]: [ext] } }] });
    how = "saved-as";
  }
  if (!h) { download(blob, it.name); return "downloaded"; }
  if (h.queryPermission && (await h.queryPermission({ mode: "readwrite" })) !== "granted" &&
      (await h.requestPermission({ mode: "readwrite" })) !== "granted") throw new Error("Permission to overwrite the file was not given.");
  const w = await h.createWritable(); await w.write(blob); await w.close();
  it.handle = h;
  it.file = new File([blob], it.name, { type: blob.type });       // the queue now holds the saved version
  URL.revokeObjectURL(it.url); it.url = URL.createObjectURL(blob); renderQueue();
  return how;
}
function syncReplaceUI() {
  const on = $("#replaceOrig").checked, it = state.queue[state.cur];
  $("#fname").disabled = on; $("#fmt").disabled = on;
  const note = $("#replaceNote");
  if (!on || !it) { note.hidden = true; return; }
  const f = origFormat(it.name);
  note.hidden = false;
  note.textContent = !f ? `“${it.name}” can't be written in its own format. Untick this to save as JPG/PNG.`
    : it.handle ? `Will overwrite “${it.name}” (${f === "jpeg" ? "JPG" : f.toUpperCase()}) on your computer. Size limit and resolution still apply.`
    : window.showSaveFilePicker ? `This image wasn't opened with file access, so a Save dialog opens on “${it.name}”: pick the original to overwrite it.`
    : `This browser can't overwrite files: “${it.name}” will be downloaded with the same name.`;
}
$("#replaceOrig").addEventListener("change", syncReplaceUI);

// ---- batch
const MASK_SUFFIX = /([_-](mask|gt|groundtruth|label))$/i;
$("#batchBtn").onclick = async () => {
  if (!state.queue.length) return;
  const btn = $("#batchBtn"), msg = $("#batchMsg");
  stashCurrent();
  btn.disabled = true; msg.className = "msg ok";
  const o = exportOpts(), K = clamp(Number($("#variants").value) || 1, 1, 20), rand = $("#batchRand").checked;
  const maskFiles = new Map([...$("#batchMasks").files].map((f) => [stem(f.name).replace(MASK_SUFFIX, "").toLowerCase(), f]));
  if (maskFiles.size) o.wantMask = true;
  try {
    const { default: JSZip } = await import("https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm");
    const zip = new JSZip(), manifest = [];
    const chips = [...state.chips], sfx = suffix();
    let n = 0; const total = state.queue.length * K;
    for (const it of state.queue) {
      const orig = it.orig || (await blobToCanvas(it.file));
      const base = it.base || orig;
      let mask = it.mask || null;
      const mf = maskFiles.get(stem(it.name).toLowerCase());
      if (mf) mask = maskFrom(await blobToCanvas(mf), base.width, base.height);
      if (!mask && o.wantMask) mask = blankMask(base.width, base.height);
      for (let k = 0; k < K; k++) {
        n++; msg.textContent = `Rendering ${n} / ${total}: ${it.name}`;
        const seed = rand ? (state.acq.seed * 1000 + n) | 0 : state.acq.seed;
        const acq = rand && chips.length ? randomizedAcq(state.acq, chips, seed) : { ...state.acq, seed };
        const scope = state.adjScope === "sel" ? "whole" : state.adjScope;
        const adj = state.adjScope === "sel" ? defaults(ADJ) : state.adj;
        const r = await produce({ base, mask, adj, scope, sel: null, acq }, o);
        const name = `${stem(it.name)}${it.edited ? "_edited" : ""}${sfx}${K > 1 ? `_v${k + 1}` : ""}`;
        const file = `${name}.${extOf(o.fmt)}`;
        zip.file(`images/${file}`, r.blob);
        if (r.maskBlob) zip.file(`masks/${name}_mask.png`, r.maskBlob);
        manifest.push(meta(file, it.name, r, o, acq, adj, scope, it.log || (mf ? [{ op: "load-mask", source: mf.name }] : []), chips));
        await new Promise((res) => setTimeout(res, 0));
      }
    }
    zip.file("manifest.json", JSON.stringify(manifest, null, 2));
    msg.textContent = "Zipping…";
    const blob = await zip.generateAsync({ type: "blob" });
    download(blob, `manual-studio_${chips.join("-") || "digital"}_${Date.now()}.zip`);
    msg.textContent = `Done: ${total} image${total > 1 ? "s" : ""}, ${human(blob.size)} ZIP.` + (state.adjScope === "sel" ? " Selection-only adjustments were skipped in batch." : "");
  } catch (e) { console.error(e); msg.className = "msg bad"; msg.textContent = "Batch failed: " + e.message; }
  finally { btn.disabled = false; }
};

// =========================================================================
// Installed app: files opened with the app, or shared to it
// =========================================================================
if ("launchQueue" in window) {
  window.launchQueue.setConsumer(async (params) => {
    if (!params.files?.length) return;
    const files = await Promise.all(params.files.map((h) => h.getFile()));
    const before = state.queue.length;
    await addFiles(files, params.files);
    if (state.cur !== before && state.queue[before]) await openItem(before); // jump to the newly opened image
  });
}
(async () => {
  const q = new URLSearchParams(location.search);
  if (!q.has("shared") || !("caches" in window)) return;
  history.replaceState(null, "", location.pathname);
  try {
    const inbox = await caches.open("share-inbox"), keys = await inbox.keys(), files = [];
    for (const k of keys) {
      const r = await inbox.match(k);
      const name = decodeURIComponent(r.headers.get("X-File-Name") || "shared.png");
      files.push(new File([await r.blob()], name, { type: r.headers.get("Content-Type") || "image/png" }));
      await inbox.delete(k);
    }
    if (files.length) await addFiles(files); else toast("Nothing was received from the share.");
  } catch (e) { console.warn("share inbox", e); }
})();

// initial UI state
syncAcqUI();
setTab("adjust");
window.__studio = state; // handy for debugging in the console
