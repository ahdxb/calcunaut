// Turns the illustrated Space Station frames in design/iss-src into the game's pixel art in assets/iss.
// Usage: node tools/iss-art.mjs
//
// Every frame comes out on one grid (an art pixel is 2×2 game pixels: 192×192 art for a 384 frame) and in
// one shared palette, so a cut from one frame to the next keeps the same pixel size and the same colours.
// On the way it fixes a few things in the sources:
//  - the hatch door's hinges move to the edge that meets the frame (the near, taller edge is the free one);
//  - the corridor and hatch are brought down to the portrait's light level;
//  - the smiling portrait takes only the face from its source, so nothing else shifts between the two.
import { readPng, writePng, blank } from './png.mjs';

const SRC = 'design/iss-src', OUT = 'assets/iss';
const GRID = 2; // game pixels per art pixel
const COLORS = 64;
const load = (name) => readPng(`${SRC}/${name}.png`);
const at = (img, x, y) => (y * img.w + x) * 4;
const diff = (a, i, b, j) => Math.abs(a.d[i] - b.d[j]) + Math.abs(a.d[i + 1] - b.d[j + 1]) + Math.abs(a.d[i + 2] - b.d[j + 2]);

// ------------------------------------------------------------------ the hatch door's hinges

/**
 * The door is drawn swung towards us, its taller left edge the near, free one. Its hinges belong on the far
 * right edge where it meets the frame: lift each one off the left edge, mirror it and set it there, a little
 * smaller and nearer the horizon as that edge is further away.
 */
function moveHinges(img) {
  const HORIZON = 192, FAR = 0.87, RIGHT = 129; // the far edge's scale; where the knuckles end
  const hinges = [
    { x0: 47, x1: 77, y0: 85, y1: 130, clean: 136 },
    { x0: 47, x1: 77, y0: 241, y1: 284, clean: 236 },
  ];
  const lifted = hinges.map((h) => {
    const w = h.x1 - h.x0, ht = h.y1 - h.y0, patch = blank(w, ht);
    for (let y = h.y0; y < h.y1; y++) for (let x = h.x0; x < h.x1; x++) {
      const i = at(img, x, y), c = at(img, x, h.clean);
      // the door's edge and face run straight down here, so a clean row shows what lies under the hinge
      if (diff(img, i, img, c) > 40) patch.d.set(img.d.subarray(i, i + 4), ((y - h.y0) * w + x - h.x0) * 4);
    }
    return patch;
  });
  hinges.forEach((h) => {
    for (let y = h.y0; y < h.y1; y++) for (let x = h.x0; x < h.x1; x++) img.d.copyWithin(at(img, x, y), at(img, x, h.clean), at(img, x, h.clean) + 4);
  });
  hinges.forEach((h, n) => {
    const p = lifted[n], w = Math.round(p.w * 0.8), ht = Math.round(p.h * FAR);
    const cy = HORIZON + ((h.y0 + h.y1) / 2 - HORIZON) * FAR, y0 = Math.round(cy - ht / 2), x0 = RIGHT - w;
    for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
      const sx = p.w - 1 - Math.floor((x * p.w) / w), sy = Math.floor((y * p.h) / ht), s = (sy * p.w + sx) * 4;
      if (p.d[s + 3]) img.d.set(p.d.subarray(s, s + 4), at(img, x0 + x, y0 + y));
    }
  });
}

// ------------------------------------------------------------------ light level

const lightness = (img) => {
  let sum = 0, n = 0;
  for (let i = 0; i < img.d.length; i += 4) {
    if (img.d[i + 3] < 128) continue;
    const r = img.d[i], g = img.d[i + 1], b = img.d[i + 2];
    sum += (Math.max(r, g, b) + Math.min(r, g, b)) / 2; n++;
  }
  return sum / n;
};

/** Darken the midtones (the lamps stay bright) and cool the pink cast the corridor lamps put on the walls. */
function settle(img, gamma) {
  for (let i = 0; i < img.d.length; i += 4) {
    const r = img.d[i], g = img.d[i + 1], b = img.d[i + 2];
    const warm = Math.max(0, Math.min(1, (r - g) / 120)) * Math.max(0, Math.min(1, (b - g) / 60)); // lilac-pink, not orange
    img.d[i] = 255 * ((r / 255) ** gamma) * (1 - 0.12 * warm);
    img.d[i + 1] = 255 * ((g / 255) ** gamma);
    img.d[i + 2] = 255 * ((b / 255) ** gamma);
  }
}

// ------------------------------------------------------------------ the smile

/** The neutral portrait with only the face (eyes, brows, cheeks, mouth) from the smiling one. */
function smileOnto(neutral, happy) {
  const box = { x0: 150, x1: 275, y0: 110, y1: 225 };
  const hit = new Uint8Array(neutral.w * neutral.h);
  for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) {
    const i = at(neutral, x, y);
    if (diff(neutral, i, happy, i) > 60) hit[y * neutral.w + x] = 1;
  }
  // grow the changed spots so the patch takes whole features, then fill each row between its ends
  const R = 5, grown = new Uint8Array(hit.length);
  for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) {
    if (!hit[y * neutral.w + x]) continue;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R) grown[(y + dy) * neutral.w + x + dx] = 1;
  }
  const out = { w: neutral.w, h: neutral.h, d: new Uint8ClampedArray(neutral.d) };
  for (let y = box.y0 - R; y < box.y1 + R; y++) {
    let a = -1, b = -1;
    for (let x = box.x0 - R; x < box.x1 + R; x++) if (grown[y * neutral.w + x]) { if (a < 0) a = x; b = x; }
    for (let x = a; a >= 0 && x <= b; x++) { const i = at(neutral, x, y); out.d.set(happy.d.subarray(i, i + 4), i); }
  }
  return out;
}

// ------------------------------------------------------------------ onto the grid

/** Shrink to w×h by averaging every source pixel each art pixel covers (alpha-weighted). */
function shrink(img, w, h) {
  const out = blank(w, h), sx = img.w / w, sy = img.h / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0, area = 0;
    for (let yy = Math.floor(y * sy); yy < Math.ceil((y + 1) * sy); yy++) {
      const cy = Math.min(yy + 1, (y + 1) * sy) - Math.max(yy, y * sy);
      for (let xx = Math.floor(x * sx); xx < Math.ceil((x + 1) * sx); xx++) {
        const cover = cy * (Math.min(xx + 1, (x + 1) * sx) - Math.max(xx, x * sx)), i = at(img, xx, yy), al = img.d[i + 3] / 255;
        r += img.d[i] * al * cover; g += img.d[i + 1] * al * cover; b += img.d[i + 2] * al * cover; a += al * cover; area += cover;
      }
    }
    const o = at(out, x, y);
    // hard edges: an art pixel is either there or not
    if (a / area >= 0.5) out.d.set([r / a, g / a, b / a, 255], o);
  }
  return out;
}

const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
function oklab(r, g, b) {
  r = lin(r); g = lin(g); b = lin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** One palette for every frame: k-means in OKLab over all their pixels. */
function palette(images, k) {
  const pts = [], rgb = [];
  for (const img of images) for (let i = 0; i < img.d.length; i += 4) {
    if (!img.d[i + 3]) continue;
    pts.push(oklab(img.d[i], img.d[i + 1], img.d[i + 2])); rgb.push([img.d[i], img.d[i + 1], img.d[i + 2]]);
  }
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // k-means++ with a fixed seed, so the palette is the same on every run
  let seed = 7;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const centers = [pts[Math.floor(rand() * pts.length)]];
  const best = pts.map((p) => d2(p, centers[0]));
  while (centers.length < k) {
    let total = best.reduce((s, v) => s + v, 0), pick = rand() * total, i = 0;
    while ((pick -= best[i]) > 0 && i < pts.length - 1) i++;
    centers.push(pts[i]);
    pts.forEach((p, j) => { best[j] = Math.min(best[j], d2(p, pts[i])); });
  }
  const owner = new Int32Array(pts.length);
  for (let it = 0; it < 16; it++) {
    pts.forEach((p, j) => { let m = 0, md = Infinity; centers.forEach((c, n) => { const v = d2(p, c); if (v < md) { md = v; m = n; } }); owner[j] = m; });
    const sum = centers.map(() => [0, 0, 0, 0]);
    pts.forEach((p, j) => { const s = sum[owner[j]]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
    sum.forEach((s, n) => { if (s[3]) centers[n] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  // each colour is the average sRGB of the pixels it took, so it is one the artwork really uses
  const col = centers.map(() => [0, 0, 0, 0]);
  rgb.forEach((c, j) => { const s = col[owner[j]]; s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; s[3]++; });
  return col.filter((s) => s[3]).map((s) => { const c = [s[0] / s[3], s[1] / s[3], s[2] / s[3]].map(Math.round); return { rgb: c, lab: oklab(...c) }; });
}

function quantize(img, pal) {
  const memo = new Map();
  for (let i = 0; i < img.d.length; i += 4) {
    if (!img.d[i + 3]) continue;
    const key = (img.d[i] << 16) | (img.d[i + 1] << 8) | img.d[i + 2];
    let c = memo.get(key);
    if (!c) {
      const p = oklab(img.d[i], img.d[i + 1], img.d[i + 2]);
      let md = Infinity;
      for (const e of pal) { const v = (p[0] - e.lab[0]) ** 2 + (p[1] - e.lab[1]) ** 2 + (p[2] - e.lab[2]) ** 2; if (v < md) { md = v; c = e.rgb; } }
      memo.set(key, c);
    }
    img.d.set(c, i);
  }
}

/** Unsharp mask: keeps small dark features (eyes, mouth) from averaging away when a figure is shrunk a lot. */
function sharpen(img, r, amount) {
  const out = { w: img.w, h: img.h, d: new Uint8ClampedArray(img.d) };
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const i = at(img, x, y);
    if (!img.d[i + 3]) continue;
    const sum = [0, 0, 0]; let n = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= img.w || yy >= img.h || !img.d[at(img, xx, yy) + 3]) continue;
      const j = at(img, xx, yy); sum[0] += img.d[j]; sum[1] += img.d[j + 1]; sum[2] += img.d[j + 2]; n++;
    }
    for (let k = 0; k < 3; k++) out.d[i + k] = img.d[i + k] + amount * (img.d[i + k] - sum[k] / n);
  }
  return out;
}

/** Pad by one art pixel and ring the figure with the palette's darkest colour, as the backdrops outline their shapes. */
function outline(img, pal) {
  const out = blank(img.w + 2, img.h + 2);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) out.d.set(img.d.subarray(at(img, x, y), at(img, x, y) + 4), at(out, x + 1, y + 1));
  const ink = pal.reduce((a, b) => (a.lab[0] < b.lab[0] ? a : b)).rgb;
  const solid = (x, y) => x >= 0 && y >= 0 && x < out.w && y < out.h && out.d[at(out, x, y) + 3] === 255;
  const ring = [];
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
    if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) ring.push(at(out, x, y));
  }
  for (const i of ring) out.d.set([...ink, 255], i);
  return out;
}

function grow(img, s) {
  const out = blank(img.w * s, img.h * s);
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
    const i = at(img, Math.floor(x / s), Math.floor(y / s));
    out.d.set(img.d.subarray(i, i + 4), at(out, x, y));
  }
  return out;
}

// ------------------------------------------------------------------ run

const hatch = load('station-hatch'), corridor = load('station-corridor'), face = load('commander-maya');
moveHinges(hatch);
// the corridor and hatch share the foreground, so they get the same treatment
const target = lightness(face) + 3;
let gamma = 1;
for (let lo = 1, hi = 2, i = 0; i < 20; i++) {
  gamma = (lo + hi) / 2;
  const test = { ...corridor, d: new Uint8ClampedArray(corridor.d) };
  settle(test, gamma);
  if (lightness(test) > target) lo = gamma; else hi = gamma;
}
settle(corridor, gamma); settle(hatch, gamma);

// MAYA_HEIGHT in js/render/issHatch.js: her height in game pixels, a whole number of art pixels
const MAYA_HEIGHT = 186;
const maya = load('maya-at-hatch');
const frames = {
  'station-corridor': corridor,
  'station-hatch': hatch,
  'commander-maya': face,
  'commander-maya-happy': smileOnto(face, load('commander-maya-happy')),
  'cargo-bay': load('cargo-bay'),
};
const art = Object.fromEntries(Object.entries(frames).map(([k, v]) => [k, shrink(v, v.w / GRID, v.h / GRID)]));
// she is shrunk to leave room for the outline that goes round her
const inner = MAYA_HEIGHT / GRID - 2;
art['maya-at-hatch'] = shrink(sharpen(maya, 3, 0.9), Math.round((maya.w * inner) / maya.h), inner);
const pal = palette(Object.values(art), COLORS);
for (const img of Object.values(art)) quantize(img, pal);
art['maya-at-hatch'] = outline(art['maya-at-hatch'], pal);
for (const [name, img] of Object.entries(art)) writePng(`${OUT}/${name}.png`, grow(img, GRID));
console.log(`gamma ${gamma.toFixed(3)}, ${pal.length} colours; maya ${art['maya-at-hatch'].w * GRID}×${MAYA_HEIGHT}`);
