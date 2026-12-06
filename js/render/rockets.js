// The rocket designs players can unlock. Every design sits on the same 38x74 grid with
// five boosters (0 outer left, 1 inner left, 2 core, 3 inner right, 4 outer right),
// so the scene can swap one for another. A design with no side boosters (the Saturn V) uses
// the four side parts for its first stage instead, and drops them together. Each design
// also has its own way of letting go of its boosters (sep) when it reaches space.
import { Buf, bayer, fbm, lerpHex, toU32 } from './pixel.js';
import { rocketSprite, NOZZLES, ROCKET_W as W, ROCKET_H as H } from './sprites.js';
import { classicCloseup, CLASSIC_OX, CLASSIC_OY, GLYPHS, pilotPixel, suitColors } from './closeup.js';
import { sentinel } from './sentinel.js';

/**
 * unlock = index into MILESTONES (game.js) that unlocks the design, or null if always available.
 * Unlocks follow the order below, one per milestone where there is room, so new designs stay a long-term goal.
 * Order here is the order the home screen cycles through.
 */
export const ROCKETS = [
  { id: 'classic', name: 'Classic', unlock: null },
  { id: 'bubble', name: 'Bubble Buddy', unlock: 0 }, // Space
  { id: 'odyssey', name: 'Odyssey', unlock: 1 }, // the Space Station
  { id: 'tin', name: 'Tin Toy', unlock: 2 }, // Moon
  { id: 'starship', name: 'Starship', unlock: 3 }, // Mars
  { id: 'heavy', name: 'Heavy Lifter', unlock: 4 }, // Jupiter
  { id: 'kraken', name: 'Kraken', unlock: 5 }, // Saturn
  { id: 'checker', name: 'Checkers', unlock: 6 }, // Uranus
  { id: 'prism', name: 'Prism', unlock: 7 }, // Neptune
  { id: 'apollo', name: 'Saturn V', unlock: 8 }, // Pluto
  { id: 'nova', name: 'Nova', unlock: 9 }, // Voyager 1
  { id: 'shuttle', name: 'Space Shuttle', unlock: 10 }, // Proxima Centauri
  { id: 'sentinel', name: 'Sentinel', unlock: 10 }, // Proxima Centauri too: every milestone has its rocket, so the last one gives two
];

export const rocketById = (id) => ROCKETS.find((r) => r.id === id) || ROCKETS[0];

/**
 * Paint jobs: a 4-colour ramp (dark..light) that replaces each design's main colour (the Classic's
 * red trim, Bubble Buddy's mint body, Tin Toy's red, Heavy Lifter's orange tank, Nova's neon, the Saturn V's black roll pattern and fins).
 * rank = index into RANKS (hangar.js) that unlocks the paint, or null if always available.
 */
export const PAINTS = [
  { id: 'factory', name: 'Factory', rank: null, ramp: null, swatch: ['#e8454a', '#5ee0c8', '#ffa040'] },
  { id: 'ocean', name: 'Ocean', rank: 1, ramp: ['#1a3a7a', '#2a6ad0', '#4aa8f0', '#a8e0ff'] },
  { id: 'sunset', name: 'Sunset', rank: 2, ramp: ['#8a2a1a', '#e0602a', '#ffa040', '#ffe0a0'] },
  { id: 'lime', name: 'Lime', rank: 3, ramp: ['#2a6a1a', '#4ab02a', '#8ae04a', '#d8ffa0'] },
  { id: 'grape', name: 'Grape', rank: 4, ramp: ['#3a1a6a', '#7040c0', '#a878f0', '#e0c8ff'] },
  { id: 'gold', name: 'Gold', rank: 5, ramp: ['#7a5010', '#c89020', '#f0c840', '#fff4a0'] },
];

export const paintById = (id) => PAINTS.find((p) => p.id === id) || PAINTS[0];

// ---------------------------------------------------------------- drawing helpers
// The designs are written on the 38x74 grid. For a close-up they are drawn again S pixels per grid
// unit: round shapes, discs and polygons come out smooth at that size, and single grid cells set by
// hand become S x S blocks.

let S = 1;

/** A buffer for one part at the current scale; set() fills a whole grid cell, px() one pixel. */
class GridBuf extends Buf {
  constructor() {
    super(Math.ceil(W * S), Math.ceil(H * S));
    this.s = S;
  }
  set(x, y, col) {
    const s = this.s;
    if (s === 1) return super.set(x, y, col);
    for (let Y = Math.round(y * s); Y < Math.round((y + 1) * s); Y++)
      for (let X = Math.round(x * s); X < Math.round((x + 1) * s); X++) super.set(X, Y, col);
  }
  px(X, Y, col) {
    super.set(X, Y, col);
  }
}

const dk = (r) => [lerpHex(r[0], '#000000', 0.35), r[0], r[1], r[2]];

/** A shape that is round around a vertical axis. wf(row) = width, rf(row, n) = 4-colour ramp (dark..light), n = -1..1 across. */
function lathe(b, cx, y0, h, wf, rf) {
  if (S !== 1) return latheScaled(b, cx, y0, h, wf, rf);
  for (let r = 0; r < h; r++) {
    const w = Math.max(2, 2 * Math.round(wf(r) / 2));
    const x0 = cx - w / 2;
    for (let i = 0; i < w; i++) {
      const n = ((i + 0.5) / w) * 2 - 1;
      const ramp = rf(r, n);
      if (!ramp) continue;
      const light = Math.max(0, -n * 0.55 + Math.sqrt(Math.max(0, 1 - n * n)) * 0.84);
      const k = Math.max(0, Math.min(3, Math.floor(light * 3.2 + (bayer(x0 + i, y0 + r) - 0.5) * 0.8)));
      b.set(x0 + i, y0 + r, ramp[k]);
    }
  }
}

/** The same at S pixels per grid unit: widths blend smoothly from row to row, and the shading is finer. */
function latheScaled(b, cx, y0, h, wf, rf) {
  const wAt = (r) => wf(Math.max(0, Math.min(h - 1, r)));
  for (let Y = Math.floor(y0 * S); Y < Math.ceil((y0 + h) * S); Y++) {
    const yc = (Y + 0.5) / S - y0;
    if (yc < 0 || yc >= h) continue;
    const u = yc - 0.5, r0 = Math.floor(u), f = u - r0;
    const hw = Math.max(1, wAt(r0) * (1 - f) + wAt(r0 + 1) * f) / 2;
    for (let X = Math.floor((cx - hw) * S); X < Math.ceil((cx + hw) * S); X++) {
      const n = ((X + 0.5) / S - cx) / hw;
      if (n < -1 || n >= 1) continue;
      const ramp = rf(Math.floor(yc), n);
      if (!ramp) continue;
      const light = Math.max(0, -n * 0.55 + Math.sqrt(Math.max(0, 1 - n * n)) * 0.84);
      const k = Math.max(0, Math.min(3, Math.floor(light * 3.2 + (bayer(X, Y) - 0.5) * 0.5)));
      b.px(X, Y, ramp[k]);
    }
  }
}

/** Filled circle around a continuous centre (cx, cy). */
function disc(b, cx, cy, r, col) {
  for (let Y = Math.floor((cy - r) * S); Y <= Math.ceil((cy + r) * S); Y++)
    for (let X = Math.floor((cx - r) * S); X <= Math.ceil((cx + r) * S); X++)
      if (((X + 0.5) / S - cx) ** 2 + ((Y + 0.5) / S - cy) ** 2 <= r * r) b.px(X, Y, col);
}

function poly(b, pts, col) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  for (let Y = Math.floor(Math.min(...ys) * S); Y <= Math.ceil(Math.max(...ys) * S); Y++)
    for (let X = Math.floor(Math.min(...xs) * S); X <= Math.ceil(Math.max(...xs) * S); X++) {
      const px = (X + 0.5) / S, py = (Y + 0.5) / S;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside && X >= 0) b.px(X, Y, col);
    }
}

/** Darken every edge pixel to the outline colour, except glowing pixels listed in keep. */
function outline(b, o, keep = []) {
  const q = b.u32.slice();
  const k = new Set(keep.map(toU32));
  const oc = toU32(o);
  const w = b.w, h = b.h;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = q[y * w + x];
      if (!v || k.has(v)) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h || !q[Y * w + X]) { b.u32[y * w + x] = oc; break; }
      }
    }
}

const nb = () => new GridBuf();

// ---------------------------------------------------------------- close-up detail
// Drawn only in close-ups (CU is set): frost on the tanks, and from 1.8x panel seams, rivets, ribbed
// nozzles and each design's own touches; from 2.4x the pilot's helmet in a window that is big enough.

let CU = null; // { frost, helmet } while a close-up is being drawn
const fine = () => CU && S >= 1.8;
const roomy = () => CU && S >= 2.4;

/** Recolour pixels already drawn in a grid rectangle: fn(gx, gy, X, Y, v) returns a colour, or null to leave it. */
function touch(b, x0, y0, x1, y1, fn) {
  for (let Y = Math.max(0, Math.floor(y0 * S)); Y < Math.min(b.h, Math.ceil(y1 * S)); Y++)
    for (let X = Math.max(0, Math.floor(x0 * S)); X < Math.min(b.w, Math.ceil(x1 * S)); X++) {
      const v = b.u32[Y * b.w + X];
      if (!v) continue;
      const c = fn((X + 0.5) / S, (Y + 0.5) / S, X, Y, v);
      if (c) b.px(X, Y, c);
    }
}

/** Fill pixels in a grid rectangle, drawn or not: fn(gx, gy, X, Y) returns a colour, or null. */
function area(b, x0, y0, x1, y1, fn) {
  for (let Y = Math.max(0, Math.floor(y0 * S)); Y < Math.min(b.h, Math.ceil(y1 * S)); Y++)
    for (let X = Math.max(0, Math.floor(x0 * S)); X < Math.min(b.w, Math.ceil(x1 * S)); X++) {
      const c = fn((X + 0.5) / S, (Y + 0.5) / S, X, Y);
      if (c) b.px(X, Y, c);
    }
}

/**
 * Steps along the ramps a design is painted with: sh(v, -1) is the colour one shade darker than pixel v
 * (null if v is in none of them), sh.level(v) its place in its ramp (0..3, or -1), sh.in(v, ramp) whether it is in that one.
 */
function shifter(...ramps) {
  const m = new Map();
  for (const r of ramps) r.forEach((c, i) => { const u = toU32(c); if (!m.has(u)) m.set(u, [r, i]); });
  const sh = (v, d) => { const e = m.get(v); return e ? e[0][Math.max(0, Math.min(3, e[1] + d))] : null; };
  sh.level = (v) => (m.has(v) ? m.get(v)[1] : -1);
  sh.in = (v, ...rs) => rs.some((r) => r.some((c) => toU32(c) === v));
  return sh;
}

const onRow = (gy, rows) => rows.some((r) => Math.abs(gy - r) < 0.5 / S);
const every = (g, gap, from = 0) => ((((g - from) / gap) % 1) + 1) % 1 < 1 / (S * gap);

/** Panel seams: a shade darker along each row in rows. */
function seams(b, sh, x0, x1, rows, only) {
  if (!fine()) return;
  for (const r of rows) touch(b, x0, r - 0.5, x1, r + 0.5, (gx, gy, X, Y, v) => (onRow(gy, [r]) && (!only || sh.in(v, ...only)) ? sh(v, -1) : null));
}

/** Rows of rivets: dark dots on the lit side, light dots in the shade. */
function rivets(b, sh, x0, x1, rows, gap = 0.8) {
  if (!fine()) return;
  for (const r of rows) touch(b, x0, r - 0.5, x1, r + 0.5, (gx, gy, X, Y, v) => {
    if (!onRow(gy, [r]) || !every(gx, gap, 0.3)) return null;
    const l = sh.level(v);
    return l < 0 ? null : l >= 2 ? sh(v, 1 - l) : sh(v, 3 - l);
  });
}

/** Vertical stringers (corrugation) every gap grid units, a shade darker. */
function stringers(b, sh, x0, y0, x1, y1, gap = 1) {
  if (!fine()) return;
  touch(b, x0, y0, x1, y1, (gx, gy, X, Y, v) => (every(gx, gap, 0.5) ? sh(v, -1) : null));
}

/** An engine bell, ribbed, with a dark rim at the bottom. */
function ribs(b, sh, cx, y0, y1) {
  if (!fine()) return;
  touch(b, cx - 6, y0, cx + 6, y1, (gx, gy, X, Y, v) => {
    if (gy > y1 - 0.6) return sh(v, -3);
    return every(gx, 1, cx) ? sh(v, 1) : null;
  });
}

/** Ice on a tank before liftoff, in patches; only on pixels in the ramps listed (all, if none). */
function frost(b, T, sh, x0, y0, x1, y1, seed, only = null, k = 0.56) {
  if (!CU || !CU.frost) return;
  const F = [T('#c4ecff'), T('#ffffff')];
  touch(b, x0, y0, x1, y1, (gx, gy, X, Y, v) => {
    if (only && !sh.in(v, ...only)) return null;
    const f = fbm(gx * 0.7, gy * 0.45, seed, 3);
    return f > k + (bayer(X, Y) - 0.5) * 0.08 ? F[f > k + 0.06 ? 1 : 0] : null;
  });
}

/** Little round bolts on a window's frame. */
function bolts(b, cx, cy, r, n, rad, col, a0 = 0.39) {
  if (!roomy()) return;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2;
    disc(b, cx + Math.cos(a) * r, cy + Math.sin(a) * r, rad, col);
  }
}

/** The pilot's helmet behind round glass of radius r (from 2.4x, when the close-up has a helmet). */
function pilot(b, cx, cy, r, glass, glint, dy = 0, row = 9) {
  if (!roomy() || !CU.helmet) return false;
  const h = CU.helmet, suit = suitColors(glint);
  area(b, cx - r, cy - r, cx + r, cy + r, (gx, gy, X, Y) => {
    const dx = gx - cx, dyy = gy - cy, d = Math.hypot(dx, dyy);
    if (d >= r) return null;
    if (d > r - 0.9 && d < r - 0.45 && dx < -0.3 && dyy < -0.3) return glint; // reflection along the rim
    const hx = Math.floor(X - cx * S + 8), hy = Math.floor(Y - (cy + dy) * S + row);
    return pilotPixel(h, hx, hy, suit) || glass;
  });
  return true;
}

/** Text painted down a tank, reading bottom to top, centred on (cx, cy); from 2.6x. */
function vtext(b, text, cx, cy, col) {
  if (!CU || S < 2.6) return;
  const x0 = Math.round(cx * S - 2.5), yb = Math.round(cy * S + text.length * 2);
  [...text].forEach((ch, i) => GLYPHS[ch].forEach((row, gy) => [...row].forEach((v, gx) => {
    if (v === '1') b.px(x0 + gy, yb - i * 4 - gx - 1, col); // reading upward: a letter's left side is at its bottom
  })));
}

/** A soft glow on the hull pixels (in the ramps listed) touching a glowing pixel. */
function glowAround(b, sh, hull, neon, col) {
  if (!fine()) return;
  const q = b.u32.slice(), ns = new Set(neon.map(toU32)), w = b.w, h = b.h;
  for (let Y = 0; Y < h; Y++)
    for (let X = 0; X < w; X++) {
      const v = q[Y * w + X];
      if (!v || ns.has(v)) continue;
      const near = (X > 0 && ns.has(q[Y * w + X - 1])) || (X < w - 1 && ns.has(q[Y * w + X + 1]))
        || (Y > 0 && ns.has(q[(Y - 1) * w + X])) || (Y < h - 1 && ns.has(q[(Y + 1) * w + X]));
      if (near && sh.in(v, ...hull)) b.px(X, Y, col);
    }
}

/** A five-pointed star of radius r. */
function star(b, cx, cy, r, col) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  poly(b, pts, col);
}

// ---------------------------------------------------------------- designs
// Each takes T (a colour tint for the time of day) and returns { parts: [5 Bufs], nozzles, o, keep }, plus, optionally:
//   sep: how the side parts leave at separation (see SEP_STYLES; the Classic tumbles them outward, 'spread')
//   coreNozzle: where the core's flame comes from once the side parts are gone
//   tower: the escape tower's height in rows at the top of the core, jettisoned once in space
//   glow: [bright, main, accent] colours for effects such as the drones' neon streaks

/**
 * spread: tumble outward (Classic). drop: the whole first stage falls straight down (the Saturn V).
 * pop: pods wobble and burst into bubbles (Bubble Buddy). spring: pods shoot out on springs (Tin Toy).
 * chute: boosters peel away and drift down on parachutes (Heavy Lifter). drones: boosters fly off lit (Nova).
 * stay: nothing is let go; the side parts stay on the rocket and their engines just shut off (Checkers).
 * shuttle: the boosters peel away on parachutes (parts 0 and 4), then the big tank behind the orbiter (part 1) falls away.
 * swim: the long arms let go and swim off, wriggling and trailing glowing motes (Kraken).
 * shatter: the hovering shards shake, flash white and burst into glitter, inner ones first (Prism).
 * unfold: nothing is let go; the whole rocket unfolds into another shape, which flies on (Sentinel; see sentinel.js).
 */
export const SEP_STYLES = ['unfold', 'spread', 'drop', 'pop', 'spring', 'chute', 'drones', 'stay', 'shuttle', 'swim', 'shatter'];

/**
 * How each design fires its engines, to go with the way it lets go of them (SEP_STYLES). Used for every flame (pad, climb,
 * space, separation) and for lighting up and lifting off:
 *   ramp: flame colours hot..cool (the Classic uses SPACE.fire); coreRamp: the centre engine's own colours, if different
 *   core: the engines (nozzle numbers) that stay on the rocket after the side parts go, and that burn in coreRamp
 *   len, fat: flame length and width, as multiples of the Classic's
 *   mode: the flame's shape and flicker (see Scene.drawFlame)
 *   spit: what the flames throw off while they burn (see Scene.spit): bubbles, sparks, smoke, embers
 *   ignite: what an engine does as it lights on the pad (see Scene.igniteFx)
 *   plume: how big the liftoff smoke column is, as a multiple of the Classic's
 *   snd: which engine sounds to use (sfx.ignite and sfx.liftoff in audio.js)
 */
export const FIRES = {
  classic: { core: [2], ramp: null, coreRamp: null, len: 1, fat: 1, mode: 'plain', spit: null, ignite: 'puff', plume: 1, snd: 'classic' },
  // Orange pod flames in white smoke and three blue-white main engines; the two outer ones of those burn on from the robot's feet
  sentinel: { core: [1, 2, 3], ramp: ['#fff8d8', '#ffd878', '#ff8a30', '#d84a1c'], coreRamp: ['#ffffff', '#e4f6ff', '#8cc8ff', '#4a78e0'], len: 1.15, fat: 1.1, mode: 'roar', spit: 'smoke', ignite: 'smoke', plume: 1.3, snd: 'heavy' },
  // Short, round and minty, shedding bubbles; lights with a blub
  bubble: { core: [2], ramp: ['#ffffff', '#d8fff8', '#7af0d8', '#2ea8a0'], coreRamp: null, len: 0.78, fat: 1.35, mode: 'bubbly', spit: 'bubbles', ignite: 'bubbles', plume: 0.7, snd: 'bubble' },
  // A clockwork sputter: the flame stutters and spits sparks and sooty puffs
  tin: { core: [0, 1, 2, 3, 4], ramp: ['#fff6c0', '#ffe060', '#ff9a28', '#c8501c'], coreRamp: null, len: 0.9, fat: 1, mode: 'sputter', spit: 'sparks', ignite: 'sparks', plume: 0.9, snd: 'tin' },
  // Fat orange booster flames in a column of white smoke; the centre engine burns pale blue
  heavy: { core: [1, 2, 3], ramp: ['#fff4d0', '#ffd070', '#ff7a28', '#d03a18'], coreRamp: ['#ffffff', '#e4f6ff', '#8cc8ff', '#4a78e0'], len: 1.2, fat: 1.25, mode: 'roar', spit: 'smoke', ignite: 'smoke', plume: 1.6, snd: 'heavy' },
  // A thin neon beam that pulses, no smoke; charges up with a ring of light
  nova: { core: [2], ramp: ['#ffffff', '#b8ffff', '#6afcff', '#ff5ae0'], coreRamp: null, len: 1.25, fat: 0.7, mode: 'beam', spit: 'neon', ignite: 'charge', plume: 0.35, snd: 'nova' },
  // Five sooty F-1s: long, with embers, lighting in a billow of smoke along the ground
  apollo: { core: [2], ramp: ['#ffffff', '#ffe8a0', '#ff9a30', '#c03c1a'], coreRamp: null, len: 1.2, fat: 1, mode: 'plain', spit: 'embers', ignite: 'billow', plume: 1.3, snd: 'apollo' },
  // An ion drive: a long, thin, steady blue-white flame; the engine charges up with a ring of light
  odyssey: { core: [2], ramp: ['#ffffff', '#d8fbff', '#7ad8ff', '#3a7aff'], coreRamp: null, len: 1.4, fat: 0.8, mode: 'plain', spit: 'embers', ignite: 'charge', plume: 0.6, snd: 'odyssey' },
  // A jet of violet plasma that sheds glowing bubbles, like ink; lit with a blub and a ring of light
  kraken: { core: [2], ramp: ['#ffffff', '#f0a0ff', '#a050e0', '#5a2a90'], coreRamp: null, len: 1, fat: 1.1, mode: 'bubbly', spit: 'bubbles', ignite: 'bubbles', plume: 0.7, snd: 'kraken' },
  // A thin white beam that splits into pink, cyan and violet, throwing off glitter; the crystal charges up with a ring of light
  prism: { core: [2], ramp: ['#ffffff', '#ffd0f4', '#8cf0ff', '#b090ff'], coreRamp: null, len: 1.3, fat: 0.8, mode: 'beam', spit: 'neon', ignite: 'charge', plume: 0.4, snd: 'prism' },
  // Thirty-odd pale blue-white methane flames: huge, in a vast billow of smoke along the ground
  starship: { core: [2], ramp: ['#ffffff', '#e4f0ff', '#98c0ff', '#e0884a'], coreRamp: null, len: 1.3, fat: 1.35, mode: 'roar', spit: 'smoke', ignite: 'billow', plume: 2, snd: 'starship' },
  // Two fat solid-booster flames in a column of white smoke, and three pale blue-white main engines; lit in a billow of smoke
  shuttle: { core: [1, 2, 3], ramp: ['#fff8d8', '#ffd878', '#ff8a30', '#d84a1c'], coreRamp: ['#ffffff', '#eaf6ff', '#a8d4ff', '#5a8ae8'], len: 1.2, fat: 1.15, mode: 'roar', spit: 'smoke', ignite: 'billow', plume: 1.7, snd: 'shuttle' },
  // An atomic engine: a slim, steady green-white flame with glowing motes, lit with a ring of light and a rising hum
  checker: { core: [2], ramp: ['#ffffff', '#e8ffd8', '#8cff70', '#2ea83c'], coreRamp: null, len: 1.15, fat: 0.85, mode: 'plain', spit: 'embers', ignite: 'charge', plume: 0.8, snd: 'checker' },
};

/**
 * Bubble Buddy: a round balloon of a hull with a smile of four little bubble thrusters hanging under it (parts 0 and 4 the
 * big outer bubbles, 1 and 3 the small inner ones, lower), and its own engine in the middle.
 */
function bubble(T, paint) {
  const o = T('#1e2440');
  const Mn = (paint || ['#1a6a78', '#2ea8a0', '#5ee0c8', '#b0fff0']).map(T);
  const Y = ['#9a6018', '#e0a020', '#ffd84a', '#fff8b0'].map(T);
  const P = ['#7a2448', '#c83a6a', '#ff6a9a', '#ffb8d4'].map(T);
  const M = ['#4a4e70', '#7a80a8', '#b0b6d8', '#e0e4f8'].map(T);
  const c = nb();
  // The antenna, centred on the hull's axis (x = 19): a two-cell stem and an even-width ball
  for (let y = 3; y < 7; y++) { c.set(18, y, M[2]); c.set(19, y, M[1]); }
  disc(c, 19, 2, 1.7, P[2]);
  c.set(18, 1, P[3]);
  // The round hull, with a pink band low down, and the tail with its engine
  const egg = (r) => 32 * Math.sqrt(Math.max(0, 1 - ((r - 22) / 23) ** 2));
  lathe(c, 19, 5, 44, egg, (r) => (r >= 41 ? P : Mn));
  lathe(c, 19, 49, 9, (r) => 13 - Math.max(0, r - 2) * 0.7, () => Y); // the funnel takes over exactly where the egg ends
  lathe(c, 19, 58, 8, (r) => 8 + r * 0.2, () => M);
  lathe(c, 19, 66, 4, (r) => 6 + r, () => M);
  // Bubble window with a little astronaut
  disc(c, 19, 26, 6.7, Y[1]);
  disc(c, 19, 26, 5.9, Y[2]);
  disc(c, 19, 26, 5.1, T('#c8f0ff'));
  disc(c, 19, 27, 3.6, T('#ffffff'));
  c.set(21, 27, T('#d8dcef'));
  c.set(21, 28, T('#d8dcef'));
  for (let x = 17; x < 21; x++) { c.set(x, 26, T('#2a3a6a')); c.set(x, 27, T('#2a3a6a')); }
  c.set(17, 26, T('#8ad8ff'));
  c.set(15, 22, T('#ffffff'));
  c.set(16, 21, T('#ffffff'));
  // The star on the hull, centred on its axis (x = 19). Close up it is drawn smooth with a darker gold rim and a glint;
  // at game size, eight cells wide so it can be centred.
  if (S === 1) ['...##...', '...##...', '########', '.######.', '..####..', '.##..##.', '##....##'].forEach((row, y) =>
    [...row].forEach((ch, x) => { if (ch === '#') c.set(15 + x, 35 + y, y < 2 ? Y[3] : Y[2]); }));
  else {
    star(c, 19, 39, 4.6, Y[1]);
    star(c, 19, 39.1, 3.7, Y[2]);
    star(c, 18.6, 38.7, 1.9, Y[3]);
  }
  // One bubble thruster: a ball (radius r) round (cx, cy), a strut to the tail and its own little bell
  // Where each pod hangs: x, y, radius, which way the column is (d), its colours, the row of its arm and the column's edge there
  const POD = [
    { cx: 5.5, cy: 52, r: 4.6, d: -1, ramp: P, ay: 51.5, col: 12.5 },
    { cx: 8.9, cy: 64, r: 3.8, d: -1, ramp: Y, ay: 64, col: 14.4 },
    { cx: 29.1, cy: 64, r: 3.8, d: 1, ramp: Y, ay: 64, col: 23.6 },
    { cx: 32.5, cy: 52, r: 4.6, d: 1, ramp: P, ay: 51.5, col: 25.5 },
  ];
  // A strut: a thin rod from the pod with a collar on it, a thicker sleeve at the column, a dark ring where they meet
  const strut = (b, { cx, cy, r, d, ay, col }) => {
    const x0 = cx - d * Math.sqrt(Math.max(0, r * r - (ay - cy) ** 2)) + d * 0.5; // just inside the pod
    if (!fine()) {
      for (let x = Math.min(Math.round(x0), Math.round(col)); x <= Math.max(Math.round(x0), Math.round(col)); x++) { b.set(x, Math.round(ay) - 1, M[2]); b.set(x, Math.round(ay), M[1]); b.set(x, Math.round(ay) + 1, M[0]); }
      return;
    }
    const lo = Math.min(x0, col), hi = Math.max(x0, col), L = hi - lo, sleeve = Math.max(0.9, L * 0.45);
    area(b, lo, ay - 1.3, hi, ay + 1.3, (gx, gy) => {
      const u = Math.abs(gx - col), fromPod = L - u, ring = Math.abs(u - sleeve) < 0.17, collar = fromPod < 0.55;
      const half = ring ? 1.05 : collar ? 1.0 : u < sleeve ? 0.88 : 0.5;
      const t = (gy - ay) / half;
      if (Math.abs(t) > 1) return null;
      if (ring || collar && fromPod > 0.3) return t < -0.3 ? M[1] : M[0];
      return t < -0.55 ? M[3] : t < 0.05 ? M[2] : t < 0.6 ? M[1] : M[0]; // round: lit on top, dark underneath
    });
  };
  const orb = ({ cx, cy, r, d, ramp, ay, col }) => {
    const b = nb(), top = cy - r;
    lathe(b, cx, top, Math.ceil(r * 2), (k) => 2 * Math.sqrt(Math.max(0, r * r - (k + 0.5 - r) ** 2)), () => ramp);
    lathe(b, cx, Math.round(cy + r - 0.5), 3, (k) => 3 + k * 0.7, () => M);
    strut(b, { cx, cy, r, d, ay, col }); // its far end ends under a mounting plate on the column
    b.set(Math.round(cx - r * 0.45), Math.round(cy - r * 0.45), T('#ffffff'));
    b.set(Math.round(cx - r * 0.45), Math.round(cy - r * 0.45) + 1, ramp[3]);
    if (CU) {
      const sh = shifter(ramp, M);
      ballShine(b, sh, cx, cy, r, ramp);
      frost(b, T, sh, 0, cy, W, cy + r, 3 + cx, [ramp], 0.6);
      ribs(b, sh, cx, Math.round(cy + r), Math.round(cy + r) + 3);
    }
    return b;
  };
  // A cartoon glint on a ball: a short arc on its upper left
  function ballShine(b, sh, cx, cy, r, ramp) {
    if (!fine()) return;
    touch(b, cx - r, cy - r, cx, cy, (gx, gy, X, Yp, v) => {
      const d = Math.hypot(gx - cx, gy - cy), a = Math.atan2(gy - cy, gx - cx);
      return sh.in(v, ramp) && d > r * 0.58 && d < r * 0.8 && a > -2.8 && a < -1.9 ? lerpHex(sh(v, 3), T('#ffffff'), 0.6) : null;
    });
  }
  // The same on the egg: a streak that follows the curve of the hull, thick in the middle
  function eggShine(b, sh, frac, y0, y1, thick) {
    if (!fine()) return;
    touch(b, 0, y0, W, y1, (gx, gy, X, Yp, v) => {
      const t = (gy - y0) / (y1 - y0), th = thick * Math.sin(Math.PI * t) + 0.12;
      return sh.in(v, Mn) && Math.abs(gx - (19 - frac * egg(gy - 5) / 2)) < th ? lerpHex(sh(v, 3), T('#ffffff'), 0.6) : null;
    });
  }
  // A cartoon shine: a bright streak down the lit side
  function shine(b, sh, x, y0, y1, only, hw = 0.4) {
    return fine() && touch(b, x - hw, y0, x + hw, y1, (gx, gy, X, Yp, v) => (sh.in(v, ...only) ? lerpHex(sh(v, 3), T('#ffffff'), 0.6) : null));
  }
  if (CU) {
    const sh = shifter(Mn, Y, P, M);
    // The pilot in the bubble window, and bolts round its frame
    pilot(c, 19, 26, 5.1, T('#7ac8ec'), T('#ffffff'), 0.5, 11);
    bolts(c, 19, 26, 6.3, 12, 0.3, Y[3]);
    // Mounting plates on the column where the pod arms are bolted on
    if (fine()) for (const { col, ay } of POD) area(c, col - 0.85, ay - 2, col + 0.85, ay + 2, (gx, gy) => {
      const lx = gx - (col - 0.85), ly = gy - (ay - 2), e = 1 / S;
      if ((lx < e || lx > 1.7 - e) && (ly < e || ly > 4 - e)) return null; // rounded corners
      if (lx < e || lx > 1.7 - e || ly < e || ly > 4 - e) return M[0];
      if (Math.hypot(gx - col, Math.abs(gy - ay) - 1.25) < 0.3) return Y[3]; // a bolt at each end
      return ly < 1 ? M[3] : ly < 2.6 ? M[2] : M[1];
    });
    eggShine(c, sh, 0.68, 12, 36, 0.45);
    eggShine(c, sh, 0.68, 38, 42, 0.28);
    // Seams running from the top to the bottom like the segments of a melon
    if (fine()) touch(c, 0, 10.5, W, 45, (gx, gy, X, Yp, v) => (sh.in(v, Mn) && [-0.36, 0.36].some((f) => Math.abs(gx - (19 + f * egg(gy - 5) / 2)) < 0.5 / S) ? sh(v, -1) : null));
    // Polka dots on the pink band
    if (fine()) touch(c, 0, 45, W, 49, (gx, gy, X, Yp, v) => {
      const dx = ((((gx - 12.6) % 2.6) + 2.6) % 2.6) - 1.3;
      return sh.in(v, P) && Math.hypot(dx, gy - 46.5) < 0.6 ? P[3] : null;
    });
    seams(c, sh, 0, W, [10, 50.5], [Mn, Y]);
    frost(c, T, sh, 0, 8, W, 38, 7, [Mn], 0.6);
    rivets(c, sh, 0, W, [58.6, 64.4]);
    ribs(c, sh, 19, 66, 70);
  }
  return {
    // A smile of pods hanging from the hull: the big ones from the pink belt, the small ones lower, from the tail
    parts: [orb(POD[0]), orb(POD[1]), c, orb(POD[2]), orb(POD[3])],
    nozzles: [{ x: 6, y: 59, w: 4 }, { x: 9, y: 71, w: 4 }, { x: 19, y: 70, w: 7 }, { x: 29, y: 71, w: 4 }, { x: 32, y: 59, w: 4 }],
    sep: 'pop',
    glow: ['#ffffff', Mn[3], Y[3]],
    o,
  };
}

/**
 * The Space Shuttle, seen from the front: the orange external tank behind (part 1), the white orbiter in front of it (the core,
 * part 2) with its delta wings and three main engines (nozzles 1, 2 and 3, which burn on), and a white solid booster on each
 * side (parts 0 and 4). The boosters peel away on parachutes and the tank falls away, leaving the orbiter to fly on alone.
 */
function shuttle(T, paint) {
  const o = T('#14141e');
  const Wt = ['#8c92a8', '#c8ccd8', '#eef0f4', '#ffffff'].map(T);
  const K = ['#101018', '#1c1e2a', '#2e3040', '#4a4e60'].map(T);
  const O = (paint || ['#8a3c18', '#c8601f', '#f08a3c', '#ffb878']).map(T);
  const G = ['#4e5268', '#7c8098', '#aeb2c4', '#e0e2ea'].map(T);
  const E = ['#2a2c38', '#4a4e60', '#7a7e94', '#a8acbe'].map(T);
  const bell = (b, cx, y0, h, w0, w1) => {
    lathe(b, cx, y0, h, (r) => w0 + ((w1 - w0) * r) / Math.max(1, h - 1), (r) => (r < 1 ? G : E));
    if (CU) {
      const sh = shifter(E, G);
      ribs(b, sh, cx, y0 + 1, y0 + h);
      if (fine()) touch(b, cx - w1 / 2, y0 + h - 1.5, cx + w1 / 2, y0 + h, (gx, gy, X, Yp, v) => (sh.in(v, E) && Math.abs(gx - cx) < (w1 - 1.4) / 2 ? E[0] : null));
    }
  };
  // The external tank, a part of its own: a pointed nose with a thin lightning rod, then a long foam-orange cylinder with ribs
  const tank = nb();
  lathe(tank, 19, 0, 2.6, () => 1.2, () => Wt);
  lathe(tank, 19, 2, 11, (r) => 1.4 + 6.6 * Math.pow((r + 1) / 11, 0.7), () => O);
  lathe(tank, 19, 13, 53, () => 8, (r) => (r % 9 === 8 ? [O[0], O[0], O[1], O[2]] : O));
  lathe(tank, 19, 66, 2, () => 8, () => K);
  // The orbiter, the core: a black nose cap, dark cockpit windows, white body with a seam between the cargo-bay doors, delta
  // wings with a dark leading edge and grey elevons, and three main engines
  const c = nb();
  lathe(c, 19, 28, 36, (r) => (r < 9 ? 6 * Math.pow((r + 1) / 9, 0.65) : 6), (r, n) => (r < 2.5 ? K : r >= 6.2 && r < 7.8 && Math.abs(n) < 0.75 ? K : r >= 12 && r < 28 && Math.abs(n) < 0.1 ? G : Wt));
  lathe(c, 19, 62, 3, () => 6, () => K);
  for (const d of [-1, 1]) {
    const m = (x) => (d < 0 ? x : W - x);
    poly(c, [[16.2, 43], [6, 60], [6, 62.4], [16.2, 62.6]].map(([x, y]) => [m(x), y]), Wt[2]);
    poly(c, [[16.2, 43], [6, 60], [7.6, 60.4], [16.2, 45.6]].map(([x, y]) => [m(x), y]), K[1]);
    poly(c, [[6, 61.2], [16.2, 61.6], [16.2, 62.8], [6, 62.6]].map(([x, y]) => [m(x), y]), G[1]);
  }
  bell(c, 16.6, 65, 5, 2.2, 3.2);
  bell(c, 21.4, 65, 5, 2.2, 3.2);
  bell(c, 19, 65, 5, 2.6, 3.6);
  // A booster: a white body with a black nose cap and a dark skirt over its bell, braced to the tank
  const srb = (cx, d) => {
    const b = nb();
    lathe(b, cx, 12, 9, (r) => 4 * Math.pow((r + 1) / 9, 0.75), (r) => (r < 1.5 ? K : Wt));
    lathe(b, cx, 21, 41, () => 4, (r) => (r >= 19 && r < 21 ? K : Wt));
    lathe(b, cx, 62, 3, (r) => 4.2 + r * 0.7, () => K);
    bell(b, cx, 65, 5, 2.4, 4);
    for (const y of [27, 56]) {
      if (!fine()) { for (const x of d > 0 ? [13, 14] : [23, 24]) { b.set(x, y, K[3]); b.set(x, y + 1, K[1]); } continue; }
      const xa = cx + d * 1.8, xb = d > 0 ? 16 : 22, yc = y + 1;
      area(b, Math.min(xa, xb), yc - 0.9, Math.max(xa, xb), yc + 0.9, (gx, gy) => {
        const t = (gy - yc) / 0.8;
        return Math.abs(t) > 1 ? null : t < -0.5 ? G[3] : t < 0.1 ? G[2] : t < 0.6 ? G[1] : G[0];
      });
    }
    if (CU) {
      const sh = shifter(Wt, K, E);
      seams(b, sh, 0, W, [28, 36, 44, 52], [Wt]);
      rivets(b, sh, 0, W, [21.7, 30, 38.6]);
      stringers(b, sh, 0, 62, W, 65, 0.8);
      frost(b, T, sh, 0, 24, W, 61, 5 + cx, [Wt], 0.66);
    }
    return b;
  };
  if (CU) {
    const sh = shifter(Wt, K, O, G, E);
    // The tank's foam, mottled, with frost on it, welds between its sections and the game's name down its nose
    if (fine()) touch(tank, 0, 13, W, 66, (gx, gy, X, Yp, v) => {
      if (!sh.in(v, O) || Math.floor(gy - 13) % 9 === 8) return null;
      const f = fbm(gx * 1.8, gy * 1.1, 21, 2);
      return f > 0.68 ? sh(v, 1) : f < 0.32 ? sh(v, -1) : null;
    });
    frost(tank, T, sh, 0, 14, W, 65, 23, [O], 0.6);
    seams(tank, sh, 0, W, [22, 31, 40, 49, 58], [O]);
    vtext(tank, 'CALCUNAUT', 19, 21, O[0]);
    // The orbiter: panel seams and rivets
    seams(c, sh, 0, W, [44, 52], [Wt]);
    rivets(c, sh, 0, W, [41, 49, 57]);
  }
  return {
    parts: [srb(11, 1), tank, c, nb(), srb(27, -1)],
    nozzles: [{ x: 11, y: 70, w: 4 }, { x: 17, y: 69, w: 2 }, { x: 19, y: 69, w: 3 }, { x: 21, y: 69, w: 2 }, { x: 27, y: 70, w: 4 }],
    sep: 'shuttle',
    o,
  };
}

/**
 * Odyssey: a slim industrial ship in bone white and graphite with orange hazard markings, circled at the middle by a big steel
 * ring like a gyroscope. The ring is in three pieces: the two halves out at the sides (parts 0 and 4, with the spokes that
 * hold them) and a short front arc across the hull (part 2). At separation the halves peel away. A cyan-lit ion engine
 * under the tail.
 */
function odyssey(T, paint) {
  const o = T('#10121a');
  const Hb = ['#6a6860', '#a8a498', '#d8d4c8', '#f4f0e4'].map(T); // bone-white plating
  const Gr = ['#14161c', '#242830', '#3a404c', '#5a6272'].map(T); // graphite
  const Or = (paint || ['#a04010', '#e0701c', '#ff9a30', '#ffd080']).map(T); // hazard orange
  const Rg = ['#2a2e36', '#4a505e', '#8a94a8', '#c8d0e0'].map(T); // the ring's steel
  const Cp = ['#0a1830', '#143a6a', '#2a78c0', '#8ae0ff'].map(T); // cockpit glass
  // Glowing colours are not tinted: they light themselves.
  const cy = '#7ad8ff', cyD = '#3a9aff', hi = '#e8ffff', amb = '#ffb43a';
  const HW = 7.2, RY = 34, RX = 15.5, RY2 = 3.4; // hull width, and the ring's centre height and radii
  const c = nb();
  lathe(c, 19, 0, 14, (r) => 1.2 + (HW - 1.2) * Math.pow((r + 1) / 14, 0.7), (r) => (r < 3 ? Gr : Hb)); // nose
  lathe(c, 19, 14, 5, () => HW, (r, n) => (r >= 1 && r < 4 && Math.abs(n) < 0.85 ? Cp : Gr)); // the cockpit band
  lathe(c, 19, 19, 39, () => HW, (r, n) => (r >= 31 && r < 35 ? ((Math.floor((n + 1) * 2.5) + r) % 2 ? Or : Gr) : r % 13 === 12 ? Gr : Hb)); // body, with a hazard band
  lathe(c, 19, 58, 3, () => HW + 0.2, () => Gr);
  // The engine: a steel bell with a glowing mouth
  lathe(c, 19, 61, 8, (r) => 3.6 + r * 0.5, (r) => (r < 1 ? Gr : Rg));
  const mouth = (gx, gy) => ((gx - 19) / 2.9) ** 2 + ((gy - 68.4) / 1.1) ** 2 < 1;
  if (fine()) area(c, 15.5, 66.5, 22.5, 69.6, (gx, gy) => (mouth(gx, gy) ? (Math.hypot(gx - 19, gy - 68.4) < 1.0 ? hi : cy) : null));
  else { c.set(18, 68, cy); c.set(19, 68, cy); }
  // Stabiliser fins at the tail, with an orange tip
  for (const d of [-1, 1]) {
    const m = (x) => (d < 0 ? x : W - x);
    poly(c, [[16, 48], [11, 57.2], [11, 60.8], [16, 59.6]].map(([x, y]) => [m(x), y]), Gr[2]);
    poly(c, [[12, 55.4], [11, 57.2], [11, 60.8], [13, 59.8]].map(([x, y]) => [m(x), y]), Or[2]);
  }
  // The ring: an ellipse of steel tube. Each half out at the side, with a spoke to the hull; the front arc crosses the hull.
  const tube = (b, keep) => {
    for (let i = 0; i < 180; i++) {
      const th = (i / 180) * Math.PI * 2, x = 19 + RX * Math.cos(th), y = RY + RY2 * Math.sin(th);
      if (!keep(x, th)) continue;
      const front = Math.max(0, Math.sin(th)), lit = -Math.cos(th) * 0.8 - Math.sin(th) * 0.35;
      disc(b, x, y, 0.95 + 0.3 * front, Rg[Math.max(0, Math.min(3, Math.floor(1.6 + 1.5 * lit)))]);
    }
  };
  const half = (d) => {
    const b = nb(), m = (x) => (d < 0 ? x : W - x);
    tube(b, (x) => (d < 0 ? x < 15.7 : x > 22.3));
    // the spoke from the hull out to the ring
    area(b, d < 0 ? 5.2 : 21.4, RY - 0.7, d < 0 ? 16.6 : 32.8, RY + 0.7, (gx, gy) => (gy < RY - 0.25 ? Rg[3] : gy < RY + 0.3 ? Rg[2] : Rg[1]));
    // amber lights on the ring's inner edge
    if (fine()) for (const t of [0.35, 0.6, 0.85]) disc(b, 19 + (d < 0 ? -1 : 1) * (RX - 2.2 - t * 5.2), RY + 0.2, 0.34, amb);
    return b;
  };
  tube(c, (x, th) => x >= 15.7 && x <= 22.3 && Math.sin(th) > 0); // the front arc, across the hull
  if (CU) {
    const sh = shifter(Hb, Gr, Or, Rg);
    seams(c, sh, 0, W, [24, 30, 41, 48], [Hb]);
    rivets(c, sh, 0, W, [21, 27, 44]);
    // a panel vent and a small light strip
    if (fine()) {
      touch(c, 17, 38, 21, 40.4, (gx, gy, X, Yp, v) => (sh.in(v, Hb) && (gy % 0.8) < 0.4 ? sh(v, -1) : null));
      area(c, 18.6, 45.5, 19.4, 46.6, (gx, gy) => amb);
    }
  }
  return {
    parts: [half(-1), nb(), c, nb(), half(1)],
    nozzles: [{ x: 18, y: 69, w: 3 }, { x: 18, y: 69, w: 3 }, { x: 19, y: 69, w: 4 }, { x: 20, y: 69, w: 3 }, { x: 20, y: 69, w: 3 }],
    sep: 'spread',
    glow: [hi, cy, amb],
    o,
    keep: [cy, cyD, hi, amb],
  };
}

/**
 * Starship: the whole stack. The stainless ship on top (the core: a pointed nose, a black heat-shield side, small forward flaps
 * and bigger aft flaps, and its own engines) and the Super Heavy booster under it (part 1: grid fins on the sides, parts 0
 * and 4, and a cluster of engines), which drops away as one piece at separation. No logos: it is the shape that matters.
 */
function starship(T, paint) {
  const o = T('#14141e');
  const St = ['#5a6078', '#98a0b8', '#d0d6e6', '#f6f8ff'].map(T);
  const K = (paint || ['#101018', '#1c1e2a', '#2e3040', '#4a4e60']).map(T);
  const E = ['#2a2c38', '#4a4e60', '#7a7e94', '#a8acbe'].map(T);
  const G = ['#4e5268', '#7c8098', '#aeb2c4', '#e0e2ea'].map(T);
  const ring = (r) => Math.floor(r / 5); // welded barrel sections, each a touch different
  const steel = (r) => (ring(r) % 2 ? St : [St[0], St[1], St[2], St[2]]);
  const bell = (b, cx, y0, h, w0, w1) => {
    lathe(b, cx, y0, h, (r) => w0 + ((w1 - w0) * r) / Math.max(1, h - 1), (r) => (r < 1 ? G : E));
    if (CU) {
      const sh = shifter(E, G);
      ribs(b, sh, cx, y0 + 1, y0 + h);
      if (fine()) touch(b, cx - w1 / 2, y0 + h - 1.2, cx + w1 / 2, y0 + h, (gx, gy, X, Yp, v) => (sh.in(v, E) && Math.abs(gx - cx) < (w1 - 0.8) / 2 ? E[0] : null));
    }
  };
  // The ship
  const c = nb();
  lathe(c, 19, 0, 11, (r) => 2.4 + 4.6 * Math.pow((r + 1) / 11, 0.5), (r, n) => (r >= 2 && n > 0.3 + 0.12 * Math.sin(r * 0.7) ? K : steel(r)));
  lathe(c, 19, 11, 21, () => 7, (r, n) => (n > 0.3 + 0.12 * Math.sin((r + 11) * 0.7) ? K : steel(r + 11)));
  lathe(c, 19, 32, 2, () => 7, () => K); // the hot-stage ring
  for (const d of [-1, 1]) {
    const m = (x) => (d < 0 ? x : W - x), F = d < 0 ? St : K;
    poly(c, [[15.6, 12.4], [11.8, 13.6], [11.8, 16.8], [15.6, 17.4]].map(([x, y]) => [m(x), y]), F[d < 0 ? 2 : 1]); // forward flaps
    poly(c, [[15.6, 24], [10.4, 26.4], [10.4, 32.4], [15.6, 32.4]].map(([x, y]) => [m(x), y]), F[d < 0 ? 1 : 1]); // aft flaps
    if (fine()) {
      poly(c, [[15.6, 12.4], [11.8, 13.6], [11.8, 14.4], [15.6, 13.2]].map(([x, y]) => [m(x), y]), F[3]);
      poly(c, [[15.6, 24], [10.4, 26.4], [10.4, 27.2], [15.6, 24.8]].map(([x, y]) => [m(x), y]), F[3]);
    }
  }
  bell(c, 17.2, 34, 3, 1.6, 2.4);
  bell(c, 20.8, 34, 3, 1.6, 2.4);
  bell(c, 19, 34, 3.6, 2, 3);
  // The booster
  const b1 = nb();
  lathe(b1, 19, 34, 33, () => 7, (r) => steel(r + 2));
  lathe(b1, 19, 67, 2, () => 7.6, () => K);
  for (const x of [15.6, 17.3, 19, 20.7, 22.4]) bell(b1, x, 69, 4, 1.5, 2.1);
  // Grid fins at the top of the booster, one in each side part
  const fin = (d) => {
    const b = nb(), m = (x) => (d < 0 ? x : W - x), F = d < 0 ? St : K;
    poly(b, [[15.8, 35], [11.6, 35.6], [11.6, 39.4], [15.8, 39.8]].map(([x, y]) => [m(x), y]), F[1]);
    if (fine()) touch(b, 11, 34, 16.5, 41, (gx, gy, X, Yp, v) => (every(gx, 0.7) || every(gy, 0.7) ? F[0] : null));
    return b;
  };
  if (CU) {
    const sh = shifter(St, K, E, G);
    // Heat-shield tiles and welds on the ship, welds and frost on the booster
    if (fine()) touch(c, 0, 2, W, 32, (gx, gy, X, Yp, v) => (sh.in(v, K) && (every(gx, 0.9, 0.2) || every(gy, 0.9, 0.2)) ? sh(v, -1) : null));
    for (const r of [5, 10, 15, 20, 25, 30]) if (fine()) touch(c, 0, r - 0.4, W, r + 0.4, (gx, gy, X, Yp, v) => (onRow(gy, [r]) && sh.in(v, St) ? sh(v, -1) : null));
    for (const r of [39, 44, 49, 54, 59, 64]) if (fine()) touch(b1, 0, r - 0.4, W, r + 0.4, (gx, gy, X, Yp, v) => (onRow(gy, [r]) && sh.in(v, St) ? sh(v, -1) : null));
    frost(b1, T, sh, 0, 40, W, 66, 31, [St], 0.58);
  }
  return {
    parts: [fin(-1), b1, c, nb(), fin(1)],
    nozzles: [{ x: 16, y: 72, w: 3 }, { x: 17, y: 72, w: 3 }, { x: 19, y: 72, w: 4 }, { x: 21, y: 72, w: 3 }, { x: 22, y: 72, w: 3 }],
    coreNozzle: { x: 19, y: 37, w: 5 },
    sep: 'drop',
    o,
  };
}

/**
 * Tin Toy: a stubby retro rocket with a wind-up key in its side and two big swept fins (parts 0 and 4); all five of its
 * engines sit in a cluster under a flared skirt (the fins carry none, so the flames of parts 0 and 4 come from the base).
 */
function tin(T, paint) {
  const o = T('#2a1420');
  const R = (paint || ['#6a1830', '#a82838', '#e03c3c', '#ff7a6a']).map(T);
  const C = ['#8a6a68', '#c8a888', '#f4dcb4', '#fff2d8'].map(T);
  const M = ['#4a5478', '#8a98bc', '#ccd6ec', '#ffffff'].map(T);
  const Yl = ['#a86a10', '#e0a020', '#ffd040', '#fff0a0'].map(T);
  const glass = T('#6adcff'), glint = T('#ffffff');
  const Ex = ['#2c3050', '#5a6488', '#98a4c8', '#dfe6fa'].map(T); // darker steel for the exhausts
  // An exhaust: a gold collar, then a steel bell that flares from w0 to w1 wide, ribbed, with a dark mouth
  const nozzle = (b, cx, y0, h, w0, w1) => {
    lathe(b, cx, y0, h, (r) => w0 + ((w1 - w0) * r) / Math.max(1, h - 1), (r) => (r < 1 ? Yl : Ex));
    if (CU) {
      const sh = shifter(Ex, Yl);
      ribs(b, sh, cx, y0 + 1, y0 + h);
      if (fine()) touch(b, cx - w1 / 2, y0 + h - 1.5, cx + w1 / 2, y0 + h, (gx, gy, X, Yp, v) => (sh.in(v, Ex) && Math.abs(gx - cx) < (w1 - 1.8) / 2 ? Ex[0] : null)); // the dark mouth
    }
  };
  const c = nb();
  lathe(c, 19, 0, 66,
    (r) => (r < 30 ? 14 * Math.pow(Math.sin(((r + 1) / 30) * Math.PI / 2), 0.9) : r < 60 ? 14 - ((r - 30) / 36) * 5 : 14 - (30 / 36) * 5 + (r - 60) * 1.7), // the hull narrows, then flares into a skirt that carries the engines
    (r) => (r < 11 || (r >= 45 && r < 49) || r >= 59 ? R : r < 13 ? M : C));
  disc(c, 19, 22, 3.4, M[1]);
  disc(c, 19, 22, 2.5, glass);
  c.set(17, 20, glint); c.set(18, 20, glint); c.set(17, 21, glint);
  disc(c, 19, 31.5, 2.8, M[1]);
  disc(c, 19, 31.5, 1.9, glass);
  c.set(18, 30, glint);
  disc(c, 19, 40, 2.4, M[1]);
  disc(c, 19, 40, 1.6, glass);
  c.set(18, 39, glint);
  for (let y = 48; y < 66; y++) { c.set(18, y, R[3]); c.set(19, y, R[1]); }
  // Five engines in a cluster under the skirt (the fins carry none)
  for (const x of [11, 27, 15, 23]) nozzle(c, x, 66, 5, 3.2, 3.9);
  nozzle(c, 19, 66, 5, 4.2, 5.4);
  // The wind-up key in the left side, all in one piece: a butterfly bow (two lobes with holes), a round stem and a collar on the hull
  const KY = 38; // the stem's row
  const lobe = (gx, gy, cy) => Math.hypot(gx - 4.2, gy - cy) < 2.4;
  area(c, 1.5, 32, 7, 44, (gx, gy) => {
    const inLobe = lobe(gx, gy, 35.2) || lobe(gx, gy, 40.8), waist = gx > 3.1 && gx < 5.3 && gy > 35.2 && gy < 40.8;
    if (!inLobe && !waist) return null;
    if (fine() && (Math.hypot(gx - 4.2, gy - 35.2) < 0.95 || Math.hypot(gx - 4.2, gy - 40.8) < 0.95)) return null; // the holes in the bow
    const t = (gx - 4.2) + (gy - KY) * 0.35;
    return t < -1.2 ? M[3] : t < 0.9 ? M[2] : M[1];
  });
  area(c, 5, KY - 1, 12.8, KY + 1, (gx, gy) => { // the stem, round
    const t = (gy - KY) / 1;
    return t < -0.45 ? M[3] : t < 0.15 ? M[2] : t < 0.6 ? M[1] : M[0];
  });
  area(c, 10.9, KY - 2.1, 12.6, KY + 2.1, (gx, gy) => { // the collar where it meets the hull
    const t = (gy - KY) / 2.1;
    return t < -0.5 ? M[2] : t < 0.3 ? M[1] : M[0];
  });
  // A fin: a swept blade with a cream stripe, and a small engine hanging from its tip
  const fin = (d) => {
    const b = nb(), m = (x) => (d < 0 ? x : W - x);
    // The fin runs on in under the hull (drawn on top of it), so its root is joined to the body all the way down
    poly(b, [[m(16), 35.7], [m(0.5), 60], [m(0.5), 64.5], [m(16), 65.4]], d < 0 ? R[2] : R[1]);
    poly(b, [[m(16), 35.7], [m(0.5), 60], [m(2.5), 60], [m(16), 40.1]], R[3]);
    poly(b, [[m(9), 55], [m(3), 62], [m(3), 64], [m(9), 61]], C[2]);
    if (CU) {
      const sh = shifter(R, C, M);
      touch(b, 0, 40, W, 68, (gx, gy, X, Yp, v) => (sh.in(v, R) && Math.abs(gx - (d < 0 ? 5 : 33) - (gy - 60) * 0.5 * -d) < 0.3 / S ? sh(v, -1) : null));
    }
    return b;
  };
  if (CU) {
    const sh = shifter(R, C, M);
    // The pilot at the top window; bolts round both
    pilot(c, 19, 22, 2.5, lerpHex(M[1], glass, 0.4), glint);
    bolts(c, 19, 22, 2.95, 8, 0.27, M[3]);
    bolts(c, 19, 31.5, 2.3, 6, 0.22, M[3], 0);
    bolts(c, 19, 40, 1.95, 6, 0.2, M[3], 0);
    // The tabs that hold the tin band on
    if (fine()) {
      for (const tx of [15.4, 22.6])
        touch(c, tx - 0.45, 45.3, tx + 0.45, 48.7, (gx) => (gx < tx - 0.15 ? R[3] : R[0]));
    }
    rivets(c, sh, 0, W, [11.5, 13.6, 44.4, 49.6, 58.4, 62.5]);
    seams(c, sh, 0, W, [28], [C]);
    frost(c, T, sh, 0, 50, W, 58.5, 9, [C]);
  }
  return {
    parts: [fin(-1), nb(), c, nb(), fin(1)],
    nozzles: [{ x: 11, y: 70, w: 3 }, { x: 15, y: 70, w: 3 }, { x: 19, y: 70, w: 5 }, { x: 23, y: 70, w: 3 }, { x: 27, y: 70, w: 3 }],
    sep: 'spring',
    o,
  };
}

/**
 * Heavy Lifter: a tall orange core with two fat white boosters (parts 0 and 4), braced to it, and a cluster of three main
 * engines (1, 2 and 3) that burn on after the boosters have gone. The top is a smooth rounded capsule with no tower and no windows.
 */
function heavy(T, paint) {
  const o = T('#14141e');
  const Wt = ['#8c92a8', '#c8ccd8', '#eef0f4', '#ffffff'].map(T);
  const K = ['#101018', '#1c1e2a', '#2e3040', '#4a4e60'].map(T);
  const O = (paint || ['#7a3a20', '#c0602a', '#f08a3c', '#ffb070']).map(T);
  const G = ['#4e5268', '#7c8098', '#aeb2c4', '#e0e2ea'].map(T);
  const E = ['#2a2c38', '#4a4e60', '#7a7e94', '#a8acbe'].map(T);
  const Rd = ['#a02020', '#c83030', '#e84848', '#ff8080'].map(T);
  const c = nb();
  // An engine bell: a grey collar, then a flared steel bell, ribbed, with a dark mouth
  const bell = (b, cx, y0, h, w0, w1) => {
    lathe(b, cx, y0, h, (r) => w0 + ((w1 - w0) * r) / Math.max(1, h - 1), (r) => (r < 1 ? G : E));
    if (CU) {
      const sh = shifter(E, G);
      ribs(b, sh, cx, y0 + 1, y0 + h);
      if (fine()) touch(b, cx - w1 / 2, y0 + h - 1.5, cx + w1 / 2, y0 + h, (gx, gy, X, Yp, v) => (sh.in(v, E) && Math.abs(gx - cx) < (w1 - 1.8) / 2 ? E[0] : null));
    }
  };
  lathe(c, 19, 2, 12, (r) => 10 * Math.pow(Math.sin(((r + 1) / 12) * Math.PI / 2), 0.6), () => Wt); // the capsule: a smooth dome, no tip and no windows
  lathe(c, 19, 14, 2, () => 10, () => K);
  lathe(c, 19, 16, 4, (r) => 10 + r * 0.65, () => Wt);
  lathe(c, 19, 20, 17, () => 12, (r, n) => ((r >= 1 && r < 8 && n < 0) || (r >= 8 && r < 15 && n >= 0) ? K : Wt)); // roll pattern
  lathe(c, 19, 37, 3, () => 12, () => K);
  lathe(c, 19, 40, 24, () => 12, (r) => (r % 8 === 7 ? [O[0], O[0], O[1], O[2]] : O)); // fuel tank
  lathe(c, 19, 64, 4, () => 12, () => K);
  bell(c, 15, 68, 5, 2.6, 3.8);
  bell(c, 23, 68, 5, 2.6, 3.8);
  bell(c, 19, 68, 5, 3.4, 4.6);
  // A booster: a black-tipped nose, a long white body, a dark skirt and a bell, with two braces to the core
  const srb = (cx, d) => {
    const b = nb();
    lathe(b, cx, 16, 10, (r) => 9 * Math.sqrt(Math.max(0, 1 - ((9.5 - r) / 10.5) ** 2)), (r) => (r < 2 ? K : Wt));
    lathe(b, cx, 26, 37, () => 9, (r) => (r >= 21 && r < 23 ? K : r >= 32 && r < 34 ? [Rd[0], Rd[1], Rd[2], Rd[3]] : Wt));
    lathe(b, cx, 63, 3, (r) => 9.6 + r * 0.8, () => K);
    bell(b, cx, 66, 5, 4.6, 7.4);
    // Two braces to the core: round steel bars with a clamp round the booster; the core end hides under a plate on the core
    for (const y of [30, 55]) {
      if (!fine()) { for (const x of d > 0 ? [11, 12] : [25, 26]) { b.set(x, y, K[3]); b.set(x, y + 1, K[1]); b.set(x, y + 2, K[0]); } continue; }
      const xa = cx + d * 4.3, xb = d > 0 ? 14 : 24, yc = y + 1.2;
      area(b, Math.min(xa, xb), yc - 1, Math.max(xa, xb), yc + 1, (gx, gy) => {
        const t = (gy - yc) / 0.9;
        return Math.abs(t) > 1 ? null : t < -0.5 ? G[3] : t < 0.1 ? G[2] : t < 0.6 ? G[1] : G[0];
      });
      area(b, cx + d * 3.6 - 0.7, yc - 1.5, cx + d * 3.6 + 0.7, yc + 1.5, (gx, gy) => ((gy - yc) < -0.6 ? E[3] : (gy - yc) < 0.4 ? E[2] : E[1])); // the clamp
    }
    if (CU) {
      const sh = shifter(Wt, K, E, Rd);
      seams(b, sh, 0, W, [36, 44, 51], [Wt]);
      rivets(b, sh, 0, W, [26.7, 37.7, 44.7]);
      stringers(b, sh, 0, 63, W, 66, 0.8);
      frost(b, T, sh, 0, 40, W, 62, 5 + cx, [Wt], 0.66);
    }
    return b;
  };
  if (CU) {
    const sh = shifter(Wt, K, O, G, E, Rd);
    // The plates where the booster braces are bolted on
    if (fine()) {
      for (const px of [13, 25]) for (const py of [31.2, 56.2]) area(c, px - 0.8, py - 1.8, px + 0.8, py + 1.8, (gx, gy) => {
        const lx = gx - (px - 0.8), ly = gy - (py - 1.8), e = 1 / S;
        if ((lx < e || lx > 1.6 - e) && (ly < e || ly > 3.6 - e)) return null;
        if (lx < e || lx > 1.6 - e || ly < e || ly > 3.6 - e) return E[0];
        if (Math.hypot(gx - px, Math.abs(gy - py) - 1.1) < 0.28) return G[3];
        return ly < 1 ? G[3] : ly < 2.4 ? G[2] : G[1];
      });
    }
    seams(c, sh, 0, W, [8, 19], [Wt]);
    rivets(c, sh, 0, W, [16.7, 19.4, 20.6, 36.4]);
    stringers(c, sh, 0, 37, W, 40, 0.8);
    stringers(c, sh, 0, 64, W, 68, 0.8);
    // The tank's foam, mottled, with frost on it, a feed line down its side and the game's name
    if (fine()) touch(c, 0, 40, W, 64, (gx, gy, X, Yp, v) => {
      if (!sh.in(v, O) || Math.floor(gy - 40) % 8 === 7) return null; // not on the ribs
      const f = fbm(gx * 1.4, gy * 0.9, 11, 2);
      return f > 0.64 ? sh(v, 1) : f < 0.36 ? sh(v, -1) : null;
    });
    frost(c, T, sh, 0, 41, W, 63, 13, [O], 0.6);
    if (fine()) {
      touch(c, 23.3, 40.4, 24.5, 64, (gx) => (gx < 23.7 ? O[3] : gx < 24.1 ? O[2] : O[0]));
      for (const by of [44, 50, 56]) touch(c, 22.9, by, 24.9, by + 0.5, () => K[2]);
    }
    vtext(c, 'CALCUNAUT', 18.4, 51.5, O[0]);
  }
  return {
    parts: [srb(6, 1), nb(), c, nb(), srb(32, -1)],
    nozzles: [{ x: 6, y: 70, w: 5 }, { x: 15, y: 73, w: 3 }, { x: 19, y: 73, w: 5 }, { x: 23, y: 73, w: 3 }, { x: 32, y: 70, w: 5 }],
    sep: 'chute',
    o,
  };
}

/**
 * Nova: a slim needle with four blade wings in an X (0 and 4 the lower pair, 1 and 3 the upper pair), each a drone with a
 * glowing edge and its own thruster at the tip. The needle keeps its main engine.
 */
function nova(T, paint) {
  const o = T('#0a0a18');
  const Hu = ['#1a1e40', '#2e3460', '#545e90', '#9aa4d8'].map(T);
  const D = ['#0e1028', '#1a1e40', '#2e3460', '#4a5288'].map(T);
  // Glowing colours are not tinted: they light themselves.
  const [cyB, cyD, cy, hi] = paint ? [paint[1], lerpHex(paint[1], paint[2], 0.5), paint[2], paint[3]] : ['#2a9ab8', '#20b8e0', '#6afcff', '#e8ffff'];
  const mg = '#ff5ae0', mgH = '#ffb0f0';
  const c = nb();
  lathe(c, 19, 0, 24, (r) => 2 + 10 * Math.pow(r / 23, 1.3), () => Hu);
  lathe(c, 19, 24, 35, (r) => 12 - 2 * Math.sin((Math.PI * r) / 34), () => Hu);
  lathe(c, 19, 59, 9, (r) => 12 + r * 0.25, (r) => (r === 1 ? [mg, mg, mg, mgH] : D));
  lathe(c, 19, 68, 5, (r) => 8 + r * 0.5, () => D);
  if (fine()) {
    // The cockpit lens: a long teardrop of glowing glass, brighter at the top, with a glint
    area(c, 16.4, 11.2, 21.6, 21.8, (gx, gy) => {
      const dx = (gx - 19) / 2.4, dy = (gy - 16.4) / 5.0, d = dx * dx + dy * dy;
      if (d > 1) return null;
      if (d > 0.74) return cyB;
      if (dx < -0.2 && dy < 0.05 && dy > -0.75 && d > 0.2 && d < 0.55) return hi;
      return lerpHex(cy, cyD, Math.max(0, Math.min(1, (gy - 12.5) / 8)));
    });
  } else {
    for (let y = 12; y <= 20; y++) {
      const hw = y >= 14 && y <= 18 ? 1 : 0;
      for (let x = 18 - hw; x <= 19 + hw; x++) c.set(x, y, cy);
    }
    c.set(18, 13, hi);
    c.set(17, 15, hi);
  }
  for (let y = 26; y < 57; y++) if ((y - 26) % 8 < 6) { c.set(18, y, cy); c.set(19, y, cyD); }
  // A line from (x0, y0) to (x1, y1) in one colour
  const seg = (b, x0, y0, x1, y1, col) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * S * 2);
    for (let i = 0; i <= n; i++) b.px(Math.floor((x0 + ((x1 - x0) * i) / n) * S), Math.floor((y0 + ((y1 - y0) * i) / n) * S), col);
  };
  // A blade wing. up: the upper pair, sweeping up and out; else the lower pair, sweeping down and out. d = -1 left, 1 right.
  const blade = (up, d) => {
    const b = nb(), m = (x) => (d < 0 ? x : W - x), hh = d < 0 ? Hu : [Hu[0], Hu[0], Hu[1], Hu[2]], ne = d < 0 ? cy : cyB;
    const tip = up ? 27 : 66, ty = up ? [36, 40] : [64, 69];
    // The blade, a slim wedge from the needle out to its tip; a plate at its root runs on under the hull (drawn on top of it),
    // so the wing is joined to the body
    const edge = up
      ? [[m(16), 37], [m(12), 37], [m(1), 27], [m(1), 32], [m(12), 48], [m(16), 48]]
      : [[m(16), 50], [m(12), 50], [m(1), 64], [m(1), 70], [m(12), 63], [m(16), 63]];
    poly(b, edge, hh[2]);
    poly(b, up ? [[m(16), 37], [m(12), 37], [m(1), 27], [m(2.8), 29], [m(12), 40], [m(16), 40]] : [[m(16), 50], [m(12), 50], [m(1), 64], [m(2.8), 64], [m(12), 53], [m(16), 53]], hh[3]);
    // The glowing edge along the outer face, and a thruster at the tip
    seg(b, m(11), up ? 37.5 : 63.5, m(1.5), up ? 31.5 : 69.5, ne);
    seg(b, m(11), up ? 38.5 : 62.5, m(2.5), up ? 32.5 : 68.5, d < 0 ? cyD : cyB);
    // The thruster at the tip: a dark nacelle with a glowing ring round it (it is a drone's motor)
    lathe(b, m(2.5), up ? 31.5 : 65.5, 5, (r) => (r < 4 ? 3.2 : 3.8), (r) => (r === 1 ? [cyD, cyD, cy, hi] : D));
    void tip; void ty;
    if (CU) {
      const sh = shifter(hh, D);
      glowAround(b, sh, [hh], [ne, cyD], lerpHex(hh[2], ne, 0.45));
      ribs(b, sh, m(2.5), up ? 35 : 69, up ? 38 : 72);
    }
    return b;
  };
  if (CU) {
    const sh = shifter(Hu, D);
    // Hull plates: rings in the gaps between the neon dashes, and staggered joints
    seams(c, sh, 0, W, [8, 24, 33, 41, 49, 57], [Hu]);
    if (fine()) touch(c, 0, 25, W, 57, (gx, gy, X, Yp, v) => {
      const j = Math.floor((gy - 25) / 8) % 2 ? 5 : 3.5;
      return sh.in(v, Hu) && (Math.abs(gx - 19 - j) < 0.5 / S || Math.abs(gx - 19 + j) < 0.5 / S) ? sh(v, -1) : null;
    });
    glowAround(c, sh, [Hu], [cy, cyD, hi], lerpHex(Hu[2], cy, 0.45));
    // Cooling vents above the engine, and a light at the tip
    if (fine()) touch(c, 15.5, 62.4, 22.5, 67, (gx, gy) => {
      const f = (gy - 62.4) % 1.5;
      return f < 0.6 ? D[0] : f < 0.85 ? D[3] : null;
    });
    if (fine()) disc(c, 19, 0.7, 0.55, mgH);
    ribs(c, sh, 19, 68, 73);
  }
  return {
    parts: [blade(false, -1), blade(true, -1), c, blade(true, 1), blade(false, 1)],
    nozzles: [{ x: 2.5, y: 71, w: 3 }, { x: 2.5, y: 38, w: 3 }, { x: 19, y: 73, w: 8 }, { x: 35.5, y: 38, w: 3 }, { x: 35.5, y: 71, w: 3 }],
    sep: 'drones',
    glow: [hi, cy, mg],
    o,
    keep: [cy, cyD, cyB, mg, mgH, hi],
  };
}

/**
 * The Saturn V that took Apollo 11 to the Moon: one tall stack with no side boosters, laid out like the real one from the top:
 * escape tower, command and service modules, the long adapter, the slim third stage, the checkered flare, the second stage,
 * the big black and white interstage, and the first stage with the flag and the black patches at its foot. The first
 * stage is split across the side parts (1 = body with the inner left and centre engines, 0 and 4 = fin, fairing and outer
 * engine, 3 = inner right engine), so it drops away as one piece, and the upper stages (the core) fly on.
 */
function apollo(T, paint) {
  const o = T('#14141e');
  const Wt = ['#8c92a8', '#c8ccd8', '#eef0f4', '#ffffff'].map(T);
  const K = (paint || ['#101018', '#1c1e2a', '#2e3040', '#4a4e60']).map(T);
  const G = ['#4e5268', '#7c8098', '#aeb2c4', '#e0e2ea'].map(T);
  const E = ['#2a2c38', '#4a4e60', '#7a7e94', '#a8acbe'].map(T);
  const Rd = ['#a02020', '#c83030', '#e84848', '#ff8080'].map(T);
  const red = T('#c8303a');
  const c = nb();
  const Sm = ['#9aa6bc', '#bcc6d8', '#d8e0ee', '#eef3fb'].map(T); // the service module's pale, translucent blue-grey
  if (!fine()) lathe(c, 19, 0, 6, () => 2, (r) => (r < 4 ? Wt : G)); // escape tower: a white rod over a lattice, as small as this size allows
  else {
    // The escape tower as it is: a very thin white rod, a small dark ring round its foot, and a little X-braced lattice
    lathe(c, 19, 0, 3.9, () => 1, () => Wt);
    area(c, 18.1, 3.9, 19.9, 4.4, (gx, gy) => K[1]);
    for (const x of [18.15, 19.45]) poly(c, [[x, 4.4], [x + 0.4, 4.4], [x + 0.4, 6], [x, 6]], G[2]);
    poly(c, [[18.5, 4.5], [18.9, 4.5], [19.5, 5.9], [19.1, 5.9]], G[1]);
    poly(c, [[19.5, 4.5], [19.1, 4.5], [18.5, 5.9], [18.9, 5.9]], G[1]);
  }
  lathe(c, 19, 6, 4, (r) => 2 + r * 0.7, () => Wt); // command module under its cover
  lathe(c, 19, 10, 3, () => 4, () => Sm); // service module
  lathe(c, 19, 13, 6, (r) => 4 + r * 0.4, () => Wt); // the long adapter, widening to the third stage
  lathe(c, 19, 19, 1, () => 6, () => K); // black ring at its foot
  lathe(c, 19, 20, 8, () => 6, () => Wt); // third stage
  lathe(c, 19, 28, 3, (r) => 6 + r * 1.6, (r, n) => ((r < 1.5) === (n >= 0) ? K : Wt)); // the flare, checkered
  lathe(c, 19, 31, 10, () => 10, () => Wt); // second stage
  lathe(c, 19, 41, 8, () => 10, (r, n) => (r < 1 || n < -0.88 || (n >= -0.15 && n < 0.62) ? K : Wt)); // the interstage: black panels round a white one
  const bell = (b, cx) => lathe(b, cx, 68, 4, (r) => 2.4 + r * 0.55, (r) => (r < 1.5 ? K : E)); // a black thrust cone over a grey nozzle
  // First stage: the flag on the white, black patches at its foot
  const s1 = nb();
  lathe(s1, 19, 49, 19, () => 10, (r, n) => (r >= 6 && (n < -0.62 || n >= 0.1) ? K : Wt)); // the lower two thirds: a black strip, a white one, and a big black block
  bell(s1, 15);
  bell(s1, 19);
  // A side part: a short flat fin and a cone fairing over an engine, white on the lit side and dark on the other
  const side = (d) => {
    const b = nb(), m = (x) => (d < 0 ? x : W - x), lit = d < 0, F = lit ? Wt : K;
    poly(b, [[14.2, 64.2], [9.8, 66.2], [9.8, 68.2], [14.2, 68.2]].map(([x, y]) => [m(x), y]), F[lit ? 1 : 1]); // the fin: a short trapezoid with a flat bottom
    if (fine()) poly(b, [[14.2, 64.2], [9.8, 66.2], [9.8, 66.8], [14.2, 64.9]].map(([x, y]) => [m(x), y]), F[3]); // its lit top edge
    lathe(b, m(14.2), 62, 6.4, (r) => 0.9 + r * 0.5, () => F); // the fairing: a narrow cone, point up
    if (CU) {
      const sh = shifter(Wt, K);
      rivets(b, sh, 0, W, [66.4]);
    }
    return b;
  };
  const inner = nb();
  bell(inner, 23);
  if (CU) {
    const sh = shifter(Wt, K, G, E, Rd, Sm);
    // The service module's panels
    stringers(c, sh, 0, 10, W, 13, 1.3);
    // Third stage, flare, second stage and interstage: seams, rivets, corrugated skirts, frost, a vent on the white panel
    rivets(c, sh, 0, W, [20.4, 27.4, 31.6, 40.4]);
    seams(c, sh, 0, W, [24, 36, 38.5], [Wt]);
    stringers(c, sh, 0, 28, W, 31, 0.7);
    frost(c, T, sh, 0, 32, W, 41, 21, [Wt]);
    if (fine()) touch(c, 15.3, 43, 16.9, 45.8, (gx, gy, X, Yp, v) => (sh.in(v, Wt) ? (gx < 15.5 || gx > 16.7 || gy < 43.2 || gy > 45.6 ? G[1] : G[3]) : null));
    // The flag on the first stage
    if (roomy()) {
      const x0 = Math.round(15.2 * S), y0 = Math.round(50.8 * S), fw = Math.round(4.4 * S), fh = Math.max(5, Math.round(2.8 * S) | 1);
      const wh = T('#ffffff'), blue = T('#2a3a8a');
      for (let y = 0; y < fh; y++)
        for (let x = 0; x < fw; x++) {
          const canton = x < fw * 0.42 && y < fh * 0.55;
          s1.px(x0 + x, y0 + y, canton ? ((x + y) % 2 === 0 && x % 2 ? wh : blue) : y % 2 ? wh : red);
        }
    }
    // First stage: frost on the tank, seams, rivets and a corrugated thrust section
    frost(s1, T, sh, 0, 52, W, 62, 23, [Wt]);
    seams(s1, sh, 0, W, [62], [Wt, K]);
    rivets(s1, sh, 0, W, [49.6, 61.4]);
    stringers(s1, sh, 0, 64, W, 68, 0.7);
    for (const [b, cx] of [[s1, 15], [s1, 19], [inner, 23]]) ribs(b, sh, cx, 68, 72);
  }
  return {
    parts: [side(-1), s1, c, inner, side(1)],
    // Five flames, as on the real stage: the front pair and the middle engine show as bells, the other two engines sit right behind the front pair
    nozzles: [{ x: 15, y: 72, w: 4 }, { x: 16, y: 72, w: 3 }, { x: 19, y: 72, w: 4 }, { x: 22, y: 72, w: 3 }, { x: 23, y: 72, w: 4 }],
    coreNozzle: { x: 19, y: 49, w: 6 },
    sep: 'drop',
    tower: 6,
    o,
  };
}

/**
 * Checkers: a slim red moon rocket in the style of Tintin's, with a pointed nose and a band of red and white checks. It has
 * three curved landing legs ending in rounded feet (the two you see from the front are parts 0 and 4), but no engine in
 * them: all the thrust comes from the one engine at the centre of the tail (part 2), so all five flames start there. The legs
 * stay on at separation; the outer flames go out and the middle one burns on. No window.
 */
function checker(T, paint) {
  const o = T('#2a0e10');
  const R = (paint || ['#6a1410', '#b82a1e', '#e84a30', '#ff8a64']).map(T);
  const Wt = ['#9a8e8c', '#d4ccc8', '#f4f0ec', '#ffffff'].map(T);
  const white = T('#ffffff'), dark = T('#2a1a1c');
  // Proportions from the Tintin Moon Rocket plan: a slim hull, a pointed ogive nose (18% of the height), five rows of checks
  // (each 6.2 rows tall, about 43% of the height), the plain hull tapering below them
  const NOSE = 13.3, ROW = 6.2, CHECKS = NOSE + 5 * ROW, BODY = 62;
  const Eg = ['#2a2c38', '#4a4e60', '#7a7e94', '#a8acbe'].map(T); // the engine's steel
  // A foot: an egg, narrow at the top where the leg joins and widest two thirds down, standing on rows y0..y0+h-1, with a flat
  // bottom and a darker ring. The legs are landing legs: all the thrust comes from the one engine at the centre of the tail.
  // Close up, a glossy streak runs down its lit side.
  const pod = (b, cx, y0, h, w) => {
    const wf = (r) => {
      const t = r / (h - 1);
      return t < 0.62 ? w * (0.5 + 0.5 * Math.sin((t / 0.62) * Math.PI / 2)) : w * (1 - 0.1 * ((t - 0.62) / 0.38));
    };
    lathe(b, cx, y0, h, wf, (r) => (r >= h - 2 ? [R[0], R[0], R[1], R[2]] : R));
    if (S === 1) {
      b.set(Math.round(cx - w * 0.2), y0 + Math.round(h * 0.4), white);
      b.set(Math.round(cx - w * 0.2), y0 + Math.round(h * 0.4) + 1, R[3]);
    }
    if (CU) {
      const sh = shifter(R);
      if (fine()) {
        touch(b, cx - w / 2, y0 + h * 0.25, cx, y0 + h - 2.4, (gx, gy, X, Yp, v) => (sh.in(v, R) && Math.abs(gx - (cx - w * 0.22)) < 0.3 ? lerpHex(sh(v, 3), white, 0.6) : null)); // the gloss
      }
    }
  };
  const c = nb();
  // The body: a pointed ogive nose, then a slim barrel that swells a little and tapers towards a flat tail. The checks run in
  // five rows and three columns equal in angle round the cylinder, so the two outer columns look half as wide as the middle one.
  lathe(c, 19, 0, BODY,
    (r) => (r < NOSE ? 0.8 + 10.6 * Math.pow(r / NOSE, 0.62) : r < CHECKS ? 11.4 + 0.6 * Math.sin((Math.PI * (r - NOSE)) / (CHECKS - NOSE)) : 11.4 - 2 * Math.pow((r - CHECKS) / (BODY - CHECKS), 1.4)),
    (r, n) => {
      if (r < NOSE || r >= CHECKS) return R;
      const col = n < -0.5 ? 0 : n < 0.5 ? 1 : 2;
      return (Math.floor((r - NOSE) / ROW) + col) % 2 === 0 ? Wt : R;
    });
  // The one engine, at the centre of the tail: a collar, then a bell that flares a little, ribbed, with a dark mouth
  lathe(c, 19, BODY - 1, 10, (r) => 5.4 + r * 0.32, (r) => (r < 1.5 ? R : Eg));
  if (CU) {
    const shE = shifter(Eg, R);
    ribs(c, shE, 19, BODY, BODY + 9);
    if (fine()) touch(c, 16, BODY + 6.5, 22, BODY + 9, (gx, gy, X, Yp, v) => (shE.in(v, Eg) && Math.abs(gx - 19) < 2.3 ? Eg[0] : null));
  }
  // A leg: a slim tube arcing out of the hull low down and down into a pod. Lit from the upper left, whichever side it is on.
  const curve = (p0, ctl, p1, n = 28) => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return [u * u * p0[0] + 2 * u * t * ctl[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * ctl[1] + t * t * p1[1]];
  });
  const fin = (d) => {
    const b = nb(), m = (x) => (d < 0 ? x : W - x);
    const path = curve([16, 52], [8.5, 50.5], [7.4, 62]).map(([x, y]) => [m(x), y]);
    for (const [x, y] of path) disc(b, x, y, 3.1, R[1]);
    for (const [x, y] of path) disc(b, x - 0.7, y - 0.8, 2.3, R[2]);
    for (const [x, y] of path) disc(b, x - 1.3, y - 1.4, 0.8, R[3]);
    pod(b, m(7), 61, 13, 7.4);
    if (CU) {
      const sh = shifter(R);
      frost(b, T, sh, 0, 46, W, 74, 17 + d, [R], 0.66);
    }
    return b;
  };
  if (CU) {
    const sh = shifter(R, Wt);
    seams(c, sh, 0, W, [NOSE, CHECKS], [R, Wt]);
    rivets(c, sh, 0, W, [CHECKS + 2, BODY - 3]);
    frost(c, T, sh, 0, CHECKS, W, BODY - 1, 15, [R], 0.6);
  }
  return {
    parts: [fin(-1), nb(), c, nb(), fin(1)],
    // All five flames come from the one engine at the centre of the tail; at separation the outer ones go out and the middle one burns on
    nozzles: [{ x: 17, y: 71, w: 3 }, { x: 18, y: 71, w: 3 }, { x: 19, y: 71, w: 5 }, { x: 20, y: 71, w: 3 }, { x: 21, y: 71, w: 3 }],
    sep: 'stay',
    glow: [Wt[3], R[2], '#8cff70'],
    o,
  };
}

/**
 * Kraken: a star squid in violet, with big fins, glowing teal spots and two round eyes, seen from the front. The core is its
 * body, head and a short fringe of arms (and its jet); the four long arms are the side parts (0 and 4 the long outer pair, 1 and
 * 3 the inner pair), each glowing at the tip. At separation they let go and swim away.
 */
function kraken(T, paint) {
  const o = T('#12081e');
  const K = (paint || ['#3a1450', '#7a2a90', '#c050c8', '#f0a0e8']).map(T); // the skin
  // Glowing colours are not tinted: they light themselves.
  const te = '#6afce0', wh = '#f4fff8', ink = '#14102a';
  const c = nb();
  const half = (r) => 1.2 + 7.8 * Math.sqrt(Math.max(0, r) / 29);
  // Fins first, so the mantle covers where they join it
  poly(c, [[13.5, 8], [5, 12.5], [4, 16.5], [13, 22]], K[2]);
  poly(c, [[24.5, 8], [33, 12.5], [34, 16.5], [25, 22]], K[1]);
  // Mantle, widest near the head, and the head under it
  lathe(c, 19, 3, 30, (r) => 2 * half(r), () => K);
  lathe(c, 19, 33, 10, (r) => 2 * (9 - r * 0.3), () => K);
  lathe(c, 19, 43, 8, () => 12, () => K);
  [[16, 14], [21, 18], [14, 24], [23, 27], [18, 31], [12, 32], [25, 35], [19, 38], [20, 9]].forEach(([x, y]) => disc(c, x + 0.5, y + 0.5, 0.6, te));
  // A tapering curl of discs hanging from the head, glowing at its tip. m = -1 curls out to the left, 1 to the right.
  const arm = (b, x0, y0, out, len, ph, m, glow) => {
    const n = Math.round(len * 2);
    let ex = x0, ey = y0;
    for (let s = 0; s <= n; s++) {
      const tn = s / n, x = x0 + m * (out * tn + Math.sin(tn * 5 + ph) * 1.4 * tn), y = y0 + len * tn, r = (glow ? 1.75 : 1.4) - (glow ? 0.8 : 0.6) * tn;
      disc(b, x + 0.3, y + 0.3, r, K[1]);
      disc(b, x, y, r, glow && tn > 0.85 ? te : K[2]);
      if (tn < 0.7) disc(b, x - r * 0.35, y - 0.25, r * 0.3, K[3]);
      ex = x; ey = y;
    }
    return [ex, ey];
  };
  // The short fringe the squid keeps
  for (let i = 0; i < 4; i++) arm(c, 15.4 + i * 2.4, 50.5, (i - 1.5) * 0.9, 7, i * 1.3, 1, false);
  // Two big round eyes, looking a little down
  for (const ex of [15.6, 22.4]) {
    disc(c, ex, 47, 2.4, wh);
    disc(c, ex + 0.1, 47.5, 1.25, ink);
    disc(c, ex - 0.5, 46.7, 0.45, wh);
  }
  const a0 = nb(), a1 = nb(), a3 = nb(), a4 = nb();
  const t0 = arm(a0, 14.6, 51, 9.6, 21, 0.3, -1, true), t1 = arm(a1, 16.9, 51, 5.8, 16, 1.9, -1, true);
  const t3 = arm(a3, 21.1, 51, 5.8, 16, 3.5, 1, true), t4 = arm(a4, 23.4, 51, 9.6, 21, 5.1, 1, true);
  if (CU) {
    const sh = shifter(K);
    // Mottled skin, and a pale line down the mantle
    if (fine()) touch(c, 8, 3, 30, 52, (gx, gy, X, Y, v) => (sh.in(v, K) && fbm(gx * 0.5, gy * 0.35, 5, 3) > 0.64 ? sh(v, -1) : null));
    if (fine()) touch(c, 18.7, 3, 19.3, 43, (gx, gy, X, Y, v) => (sh.in(v, K) ? sh(v, 1) : null));
  }
  const at = (t) => ({ x: Math.round(t[0]), y: Math.round(t[1]) + 1, w: 3 });
  return {
    parts: [a0, a1, c, a3, a4],
    nozzles: [at(t0), at(t1), { x: 19, y: 56, w: 5 }, at(t3), at(t4)],
    sep: 'swim',
    glow: [wh, te, K[3]],
    o,
    keep: [te],
  };
}

/**
 * Prism: a ship grown from one tall blue crystal, with four smaller shards hovering beside it that never touch the hull
 * (parts 0 and 4 the big violet pair, 1 and 3 the small blue pair). At separation the shards shake, flash and burst into glitter.
 * A thin beam of light comes from the crystal's tip, and from the foot of each shard.
 */
function prism(T, paint) {
  const o = T('#0c1030');
  const C = (paint || ['#2a3a8a', '#4a8ae0', '#8ad8ff', '#e8ffff']).map(T); // the crystal
  const Pu = ['#6a2a8a', '#c05ae0', '#f0a0ff', '#fff0ff'].map(T); // the big shards
  // Glowing colours are not tinted: they light themselves.
  const cy = '#8ad8ff', wh = '#ffffff', sp = '#b8d8ff';
  // A crystal: a pointed top, a straight middle in three faces and a pointed bottom, drawn as flat facets
  const crystal = (b, cx, y0, ht, hm, hb, hw, R) => {
    const y1 = y0 + ht, y2 = y1 + hm, y3 = y2 + hb, t3 = hw / 3;
    poly(b, [[cx, y0], [cx - hw, y1], [cx, y1]], R[3]);
    poly(b, [[cx, y0], [cx, y1], [cx + hw, y1]], R[2]);
    poly(b, [[cx - hw, y1], [cx - t3, y1], [cx - t3, y2], [cx - hw, y2]], R[2]);
    poly(b, [[cx - t3, y1], [cx + t3, y1], [cx + t3, y2], [cx - t3, y2]], R[3]);
    poly(b, [[cx + t3, y1], [cx + hw, y1], [cx + hw, y2], [cx + t3, y2]], R[1]);
    poly(b, [[cx - hw, y2], [cx, y2], [cx, y3]], R[1]);
    poly(b, [[cx, y2], [cx + hw, y2], [cx, y3]], R[0]);
  };
  // A four-pointed glint
  const glint = (b, x, y) => {
    if (S === 1) { b.set(x, y, wh); [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy]) => b.set(x + dx, y + dy, sp)); return; }
    const X = x + 0.5, Y = y + 0.5, r = 1.7, q = 0.5;
    poly(b, [[X, Y - r], [X + q, Y - q], [X + r, Y], [X + q, Y + q], [X, Y + r], [X - q, Y + q], [X - r, Y], [X - q, Y - q]], wh);
  };
  const c = nb();
  crystal(c, 19, 2, 30, 18, 16, 6.5, C);
  // Beads of light that hold each shard beside the hull
  for (const [x, y] of [[9, 42], [10.5, 42], [12, 42], [13.4, 56], [14.4, 56], [24.6, 56], [25.6, 56], [26, 42], [27.5, 42], [29, 42]]) disc(c, x + 0.5, y + 0.5, 0.45, cy);
  glint(c, 24, 9); glint(c, 12, 26); glint(c, 22, 44);
  const mk = (cx, y0, ht, hm, hb, hw, R) => { const b = nb(); crystal(b, cx, y0, ht, hm, hb, hw, R); return b; };
  const sh0 = mk(5.5, 30, 9, 6, 9, 2.5, Pu), sh4 = mk(32.5, 30, 9, 6, 9, 2.5, Pu);
  const sh1 = mk(10.5, 48, 6, 4, 7, 2, C), sh3 = mk(27.5, 48, 6, 4, 7, 2, C);
  if (CU) {
    const sh = shifter(C, Pu);
    // A pale ridge down the crystal's axis and a bright edge on each shard's lit side
    if (fine()) touch(c, 18.7, 2, 19.3, 66, (gx, gy, X, Y, v) => (sh.in(v, C) ? sh(v, 1) : null));
    if (fine()) for (const b of [sh0, sh4, sh1, sh3]) touch(b, 0, 0, W, H, (gx, gy, X, Y, v) => (sh.level(v) === 0 && bayer(X, Y) > 0.7 ? sh(v, 1) : null));
  }
  return {
    parts: [sh0, sh1, c, sh3, sh4],
    nozzles: [{ x: 6, y: 54, w: 3 }, { x: 11, y: 65, w: 3 }, { x: 19, y: 66, w: 5 }, { x: 27, y: 65, w: 3 }, { x: 32, y: 54, w: 3 }],
    sep: 'shatter',
    glow: [wh, Pu[2], cy],
    o,
    keep: [cy, wh, sp],
  };
}

const BUILDERS = { bubble, odyssey, starship, shuttle, tin, heavy, nova, apollo, checker, kraken, prism };

// A design kept in a file of its own is handed the drawing tools it needs from this one.
const KIT = {
  nb, lathe, disc, poly, area, touch, outline, shifter, seams, rivets, stringers, ribs, frost, bolts, pilot, fine, roomy, W, H,
  scale: () => S,
  closeup: () => CU,
};
BUILDERS.sentinel = (T, paint) => sentinel(KIT, T, paint);

// Time-of-day tint, matched to how the classic rocket's colours shift in each palette.
const TINTS = {
  day: (c) => c,
  dusk: (c) => lerpHex(c, '#ffb890', 0.28),
  night: (c) => lerpHex(c, '#5a64a8', 0.35),
};

/**
 * Build a rocket design for a palette, in a paint job (an id from PAINTS). Returns { full, core, parts, nozzles,
 * coreNozzle, sep, tower, bare, glow, fire } where parts[i] is the side booster for nozzle i (parts[2] is undefined),
 * all on the 38x74 grid. coreNozzle is where the core's flame comes from once it flies alone; sep is one of
 * SEP_STYLES; fire is the design's entry in FIRES; tower and bare (the core without it) are null for designs with no escape tower.
 * A design that unfolds (sep 'unfold') has no side parts to let go: its core is the shape it flies on in, spaceNozzles are that
 * shape's engines (null where it has none), and unfold = { frame(k), nozzlesAt(k), cues, banner } plays the change, k = 0..1.
 */
export function buildRocket(id, P, paintId = 'factory') {
  const T = TINTS[P.key] || TINTS.day;
  const ramp = paintById(paintId).ramp;
  if (!BUILDERS[id]) {
    const R = ramp ? { ...P.rocket, accSh: T(ramp[1]), acc: T(ramp[2]), accHi: T(ramp[3]) } : P.rocket;
    return { ...rocketSprite(R), nozzles: NOZZLES, coreNozzle: NOZZLES[2], sep: 'spread', tower: null, bare: null, glow: null, fire: FIRES.classic };
  }
  const d = BUILDERS[id](T, ramp);
  // Split off the escape tower before outlining, so both pieces get a clean edge where they meet
  let tower = null, bare = null;
  if (d.tower) {
    tower = nb();
    bare = nb();
    const src = d.parts[2];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = src.u32[y * W + x];
        if (v) (y < d.tower ? tower : bare).u32[y * W + x] = v;
      }
    outline(tower, d.o, d.keep);
    outline(bare, d.o, d.keep);
  }
  for (const p of d.parts) outline(p, d.o, d.keep);
  const full = nb();
  for (const i of [0, 4, 1, 3, 2]) full.blit(d.parts[i], 0, 0);
  // A design that keeps its side parts (sep 'stay') carries them in its core, so only their engines go out at separation
  if (d.sep === 'stay') {
    const merged = nb();
    for (const i of [0, 4, 1, 3, 2]) merged.blit(d.parts[i], 0, 0);
    d.parts = [nb(), nb(), merged, nb(), nb()];
  }
  const parts = d.parts.slice();
  let core = parts[2], unfold = null;
  parts[2] = undefined;
  if (d.unfold) {
    // The frames of the change are drawn the first time each is shown; the last one is the shape that flies on
    const N = 64, frames = new Map();
    const frame = (k) => {
      const i = Math.round(Math.max(0, Math.min(1, k)) * N);
      if (!frames.has(i)) frames.set(i, d.unfold.frame(i / N));
      return frames.get(i);
    };
    core = frame(1);
    unfold = { ...d.unfold, frame };
  }
  return { full, core, parts, nozzles: d.nozzles, coreNozzle: d.coreNozzle || d.nozzles[2], spaceNozzles: d.spaceNozzles || null, unfold, sep: d.sep || 'spread', tower, bare, glow: d.glow || null, fire: FIRES[id] || FIRES.classic };
}

/**
 * The whole rocket drawn s times bigger (s > 1) and sharp at that size, for close-ups on the launch pad.
 * frost = ice on the tanks before liftoff; helmet = 16x16 colours of the pilot's helmet (or null), for
 * designs with a window big enough to see in. Returns { buf, ox, oy }: draw buf with its top-left at grid
 * point (-ox, -oy).
 */
export function rocketCloseup(id, P, paintId, s, { frost = false, helmet = null } = {}) {
  const T = TINTS[P.key] || TINTS.day;
  const ramp = paintById(paintId).ramp;
  if (!BUILDERS[id]) {
    const R = ramp ? { ...P.rocket, accSh: T(ramp[1]), acc: T(ramp[2]), accHi: T(ramp[3]) } : P.rocket;
    return { buf: classicCloseup(R, s, frost, helmet && helmet.map((c) => c && T(c))), ox: CLASSIC_OX, oy: CLASSIC_OY };
  }
  S = s;
  CU = { frost, helmet: helmet && helmet.map((c) => c && T(c)) };
  try {
    const d = BUILDERS[id](T, ramp);
    for (const p of d.parts) outline(p, d.o, d.keep);
    const full = nb();
    for (const i of [0, 4, 1, 3, 2]) full.blit(d.parts[i], 0, 0);
    return { buf: full, ox: 0, oy: 0 };
  } finally {
    S = 1;
    CU = null;
  }
}

/** A dark silhouette of a rocket, for designs that are still locked. */
export function silhouette(full, fill = '#1c1830', edge = '#4a4468') {
  const b = nb();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!full.has(x, y)) continue;
      const rim = !full.has(x - 1, y) || !full.has(x + 1, y) || !full.has(x, y - 1) || !full.has(x, y + 1);
      b.set(x, y, rim ? edge : fill);
    }
  return b;
}
