// The rocket designs players can unlock. Every design sits on the same 38x74 grid with
// five boosters (0 outer left, 1 inner left, 2 core, 3 inner right, 4 outer right),
// so the scene can swap one for another. A design with no side boosters (Apollo 11) uses
// the four side parts for its first stage instead, and drops them together. Each design
// also has its own way of letting go of its boosters (sep) when it reaches space.
import { Buf, bayer, fbm, lerpHex, toU32 } from './pixel.js';
import { rocketSprite, NOZZLES, ROCKET_W as W, ROCKET_H as H } from './sprites.js';
import { classicCloseup, CLASSIC_OX, CLASSIC_OY, GLYPHS } from './closeup.js';

/**
 * unlock = index into MILESTONES (game.js) that unlocks the design, or null if always available.
 * Unlocks are spread out (every other milestone) so new designs stay a long-term goal.
 * Order here is the order the home screen cycles through.
 */
export const ROCKETS = [
  { id: 'classic', name: 'Classic', unlock: null },
  { id: 'bubble', name: 'Bubble Buddy', unlock: 0 }, // Space
  { id: 'tin', name: 'Tin Toy', unlock: 2 }, // Moon
  { id: 'heavy', name: 'Heavy Lifter', unlock: 4 }, // Jupiter
  { id: 'nova', name: 'Nova', unlock: 6 }, // Uranus
  { id: 'apollo', name: 'Apollo 11', unlock: 8 }, // Pluto
];

export const rocketById = (id) => ROCKETS.find((r) => r.id === id) || ROCKETS[0];

/**
 * Paint jobs: a 4-colour ramp (dark..light) that replaces each design's main colour (the Classic's
 * red trim, Bubble Buddy's mint body, Tin Toy's red, Heavy Lifter's orange tank, Nova's neon, Apollo 11's black roll pattern and fins).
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
function pilot(b, cx, cy, r, glass, glint, dy = 0) {
  if (!roomy() || !CU.helmet) return false;
  const h = CU.helmet;
  area(b, cx - r, cy - r, cx + r, cy + r, (gx, gy, X, Y) => {
    const dx = gx - cx, dyy = gy - cy, d = Math.hypot(dx, dyy);
    if (d >= r) return null;
    if (d > r - 0.9 && d < r - 0.45 && dx < -0.3 && dyy < -0.3) return glint; // reflection along the rim
    const hx = Math.floor(X - cx * S + 7), hy = Math.floor(Y - (cy + dy) * S + 6);
    if (hx >= 0 && hy >= 0 && hx < 14 && hy < 14 && h[hy * 14 + hx]) return h[hy * 14 + hx];
    return glass;
  });
  return true;
}

/** Text painted down a tank, reading bottom to top, centred on (cx, cy); from 2.6x. */
function vtext(b, text, cx, cy, col) {
  if (!CU || S < 2.6) return;
  const x0 = Math.round(cx * S - 2.5), yb = Math.round(cy * S + text.length * 2);
  [...text].forEach((ch, i) => GLYPHS[ch].forEach((row, gy) => [...row].forEach((v, gx) => {
    if (v === '1') b.px(x0 + gy, yb - i * 4 - (2 - gx) - 1, col);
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
 * spread: tumble outward (Classic). drop: the whole first stage falls straight down (Apollo 11).
 * pop: pods wobble and burst into bubbles (Bubble Buddy). spring: pods shoot out on springs (Tin Toy).
 * chute: boosters peel away and drift down on parachutes (Heavy Lifter). drones: boosters fly off lit (Nova).
 */
export const SEP_STYLES = ['spread', 'drop', 'pop', 'spring', 'chute', 'drones'];

function bubble(T, paint) {
  const o = T('#1e2440');
  const Mn = (paint || ['#1a6a78', '#2ea8a0', '#5ee0c8', '#b0fff0']).map(T);
  const Y = ['#9a6018', '#e0a020', '#ffd84a', '#fff8b0'].map(T);
  const P = ['#7a2448', '#c83a6a', '#ff6a9a', '#ffb8d4'].map(T);
  const M = ['#4a4e70', '#7a80a8', '#b0b6d8', '#e0e4f8'].map(T);
  const c = nb();
  for (let y = 3; y < 7; y++) c.set(18, y, M[1]);
  disc(c, 18.5, 2, 1.7, P[2]);
  c.set(18, 1, P[3]);
  lathe(c, 19, 6, 10, (r) => 16 * Math.sqrt(Math.max(0, 1 - ((9.5 - r) / 10) ** 2)), () => Mn);
  lathe(c, 19, 16, 41, () => 16, (r) => (r >= 30 && r < 33 ? P : Mn));
  lathe(c, 19, 57, 9, (r) => 16 - r * 0.75, () => Y);
  lathe(c, 19, 66, 4, (r) => 6 + r, () => M);
  // Bubble window with a little astronaut
  disc(c, 19, 26, 5.9, Y[1]);
  disc(c, 19, 26, 5.1, Y[2]);
  disc(c, 19, 26, 4.3, T('#c8f0ff'));
  disc(c, 19, 27, 3.1, T('#ffffff'));
  c.set(21, 27, T('#d8dcef'));
  c.set(21, 28, T('#d8dcef'));
  for (let x = 17; x < 21; x++) { c.set(x, 26, T('#2a3a6a')); c.set(x, 27, T('#2a3a6a')); }
  c.set(17, 26, T('#8ad8ff'));
  c.set(16, 23, T('#ffffff'));
  c.set(17, 22, T('#ffffff'));
  ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '##...##'].forEach((row, y) =>
    [...row].forEach((ch, x) => { if (ch === '#') c.set(16 + x, 36 + y, y < 2 ? Y[3] : Y[2]); }));
  const side = (cx, y0, back, d) => {
    const b = nb(), yy = back ? dk(Y) : Y, pp = back ? dk(P) : P, h = 66 - (y0 + 4);
    lathe(b, cx, y0, 4, (r) => 6 * Math.sqrt(Math.max(0, 1 - ((3.5 - r) / 4) ** 2)), () => yy);
    lathe(b, cx, y0 + 4, h, () => 6, (r) => ((r >= 3 && r < 5) || r >= h - 3 ? pp : yy));
    lathe(b, cx, 66, 3, (r) => 4 + r, () => (back ? dk(M) : M));
    if (d) poly(b, [[cx + 3 * d, 52], [cx + 5 * d, 56], [cx + 5 * d, 68], [cx + 3 * d, 66]], pp[2]);
    if (CU) {
      const sh = shifter(yy, pp, back ? dk(M) : M);
      frost(b, T, sh, 0, y0 + 10, W, 63, 3 + cx, [yy], 0.59);
      rivets(b, sh, 0, W, [y0 + 8, 64.5]);
      shine(b, sh, cx - 1.6, y0 + 2, 63, [yy], 0.3);
      ribs(b, sh, cx, 66, 69);
    }
    return b;
  };
  // A cartoon shine: a bright streak down the lit side
  const shine = (b, sh, x, y0, y1, only, hw = 0.4) =>
    fine() && touch(b, x - hw, y0, x + hw, y1, (gx, gy, X, Yp, v) => (sh.in(v, ...only) ? lerpHex(sh(v, 3), T('#ffffff'), 0.6) : null));
  if (CU) {
    const sh = shifter(Mn, Y, P, M);
    // The pilot in the bubble window, and bolts round its frame
    pilot(c, 19, 26, 4.3, T('#7ac8ec'), T('#ffffff'), 0.5);
    bolts(c, 19, 26, 5.5, 10, 0.3, Y[3]);
    shine(c, sh, 14.4, 9, 44, [Mn]);
    shine(c, sh, 14.4, 50, 56, [Mn]);
    // Polka dots on the pink band
    if (fine()) touch(c, 0, 46, W, 49, (gx, gy, X, Yp, v) => {
      const dx = ((((gx - 12.6) % 2.6) + 2.6) % 2.6) - 1.3;
      return sh.in(v, P) && Math.hypot(dx, gy - 47.5) < 0.6 ? P[3] : null;
    });
    seams(c, sh, 0, W, [16.5, 53], [Mn]);
    frost(c, T, sh, 0, 49.5, W, 57, 7, [Mn]);
    rivets(c, sh, 0, W, [58.6, 64.4]);
    ribs(c, sh, 19, 66, 70);
  }
  return {
    parts: [side(5, 36, true, -1), side(9, 30, false, 0), c, side(29, 30, false, 0), side(33, 36, true, 1)],
    nozzles: [{ x: 5, y: 69, w: 4 }, { x: 9, y: 69, w: 4 }, { x: 19, y: 70, w: 7 }, { x: 29, y: 69, w: 4 }, { x: 33, y: 69, w: 4 }],
    sep: 'pop',
    glow: ['#ffffff', Mn[3], Y[3]],
    o,
  };
}

function tin(T, paint) {
  const o = T('#2a1420');
  const R = (paint || ['#6a1830', '#a82838', '#e03c3c', '#ff7a6a']).map(T);
  const C = ['#8a6a68', '#c8a888', '#f4dcb4', '#fff2d8'].map(T);
  const M = ['#4a5478', '#8a98bc', '#ccd6ec', '#ffffff'].map(T);
  const glass = T('#6adcff'), glint = T('#ffffff');
  const c = nb();
  lathe(c, 19, 0, 66,
    (r) => (r < 30 ? 14 * Math.pow(Math.sin(((r + 1) / 30) * Math.PI / 2), 0.9) : 14 - ((r - 30) / 36) * 5),
    (r) => (r < 11 || (r >= 45 && r < 49) || r >= 59 ? R : r < 13 ? M : C));
  disc(c, 19, 22, 3.4, M[1]);
  disc(c, 19, 22, 2.5, glass);
  c.set(17, 20, glint); c.set(18, 20, glint); c.set(17, 21, glint);
  disc(c, 19, 33, 2.7, M[1]);
  disc(c, 19, 33, 1.8, glass);
  c.set(18, 32, glint);
  const fin = [[14, 50], [8, 63], [8, 70], [11, 70], [14, 64]];
  poly(c, fin, R[2]);
  poly(c, fin.map(([x, y]) => [38 - x, y]), R[1]);
  for (let y = 48; y < 66; y++) { c.set(18, y, R[3]); c.set(19, y, R[1]); }
  lathe(c, 19, 66, 4, (r) => 6 + r, () => M);
  const pod = (cx, y0, back, d) => {
    const b = nb(), rr = back ? dk(R) : R, mm = back ? dk(M) : M, h = 66 - y0;
    lathe(b, cx, y0, h,
      (r) => (r < 6 ? 6 * Math.sqrt(Math.max(0, 1 - ((6 - r) / 6.5) ** 2)) : r > h - 6 ? 6 - (r - (h - 6)) * 0.4 : 6),
      (r) => (r < 6 || (r >= 12 && r < 14) ? rr : mm));
    lathe(b, cx, 66, 3, (r) => 4 + r, () => mm);
    if (d) poly(b, [[cx + 2 * d, 50], [cx + 6 * d, 58], [cx + 6 * d, 68], [cx + 2 * d, 64]], rr[2]);
    if (CU) {
      const sh = shifter(rr, mm);
      frost(b, T, sh, 0, y0 + 15, W, 63, 5 + cx, [mm], 0.59);
      rivets(b, sh, 0, W, [y0 + 13, y0 + 15, 62.5]);
      seams(b, sh, 0, W, [y0 + 24], [mm]);
      ribs(b, sh, cx, 66, 69);
    }
    return b;
  };
  if (CU) {
    const sh = shifter(R, C, M);
    const Yl = ['#a86a10', '#e0a020', '#ffd040', '#fff0a0'].map(T);
    // The pilot at the top window; bolts round both
    pilot(c, 19, 22, 2.5, lerpHex(M[1], glass, 0.4), glint);
    bolts(c, 19, 22, 2.95, 8, 0.27, M[3]);
    bolts(c, 19, 33, 2.25, 6, 0.22, M[3], 0);
    // A printed star, like on a tin toy, and the tabs that hold the tin band on
    if (fine()) {
      star(c, 19, 40.2, 2.9, R[1]);
      star(c, 19, 40.2, 2.15, Yl[2]);
      star(c, 18.6, 39.6, 0.7, Yl[3]);
      for (const tx of [15.4, 22.6])
        touch(c, tx - 0.45, 45.3, tx + 0.45, 48.7, (gx) => (gx < tx - 0.15 ? R[3] : R[0]));
    }
    rivets(c, sh, 0, W, [11.5, 13.6, 44.4, 49.6, 58.4, 62.5]);
    seams(c, sh, 0, W, [28], [C]);
    frost(c, T, sh, 0, 50, W, 58.5, 9, [C]);
    ribs(c, sh, 19, 66, 70);
  }
  return {
    parts: [pod(6, 34, true, -1), pod(10, 26, false, 0), c, pod(28, 26, false, 0), pod(32, 34, true, 1)],
    nozzles: [NOZZLES[0], NOZZLES[1], { x: 19, y: 70, w: 7 }, NOZZLES[3], NOZZLES[4]],
    sep: 'spring',
    o,
  };
}

function heavy(T, paint) {
  const o = T('#14141e');
  const Wt = ['#8c92a8', '#c8ccd8', '#eef0f4', '#ffffff'].map(T);
  const K = ['#101018', '#1c1e2a', '#2e3040', '#4a4e60'].map(T);
  const O = (paint || ['#7a3a20', '#c0602a', '#f08a3c', '#ffb070']).map(T);
  const G = ['#4e5268', '#7c8098', '#aeb2c4', '#e0e2ea'].map(T);
  const E = ['#2a2c38', '#4a4e60', '#7a7e94', '#a8acbe'].map(T);
  const Rd = ['#a02020', '#c83030', '#e84848', '#ff8080'].map(T);
  const c = nb();
  lathe(c, 19, 0, 8, (r) => (r === 2 || r === 3 ? 4 : 2), (r) => (r === 0 ? Rd : G)); // escape tower
  lathe(c, 19, 8, 6, (r) => 4 + r * 1.2, () => Wt); // capsule
  if (!fine()) c.set(17, 11, K[1]);
  lathe(c, 19, 14, 2, () => 10, () => K);
  lathe(c, 19, 16, 6, (r) => 10 + r * 0.4, () => Wt);
  lathe(c, 19, 22, 14, () => 12, (r, n) => ((r >= 1 && r < 6 && n < 0) || (r >= 6 && r < 11 && n >= 0) ? K : Wt)); // roll pattern
  lathe(c, 19, 36, 3, () => 12, () => K);
  lathe(c, 19, 39, 25, () => 12, (r) => (r % 8 === 7 ? [O[0], O[0], O[1], O[2]] : O)); // fuel tank
  lathe(c, 19, 64, 4, () => 12, () => K);
  lathe(c, 19, 68, 5, (r) => 6 + r, () => E);
  const srb = (cx, y0, back) => {
    const b = nb(), ww = back ? dk(Wt) : Wt, kk = back ? dk(K) : K, h = 63 - (y0 + 8);
    lathe(b, cx, y0, 8, (r) => 2 + r * 0.6, (r) => (r < 2 ? kk : ww));
    lathe(b, cx, y0 + 8, h, () => 6, (r) => (r >= h - 12 && r < h - 10 ? kk : ww));
    lathe(b, cx, 63, 3, () => 8, () => kk);
    lathe(b, cx, 66, 3, (r) => 4 + r, () => E);
    if (CU) { // segment joints, and a ribbed skirt
      const sh = shifter(ww, kk, E), joints = [37, 44, 58].filter((r) => r > y0 + 9);
      seams(b, sh, 0, W, joints, [ww]);
      rivets(b, sh, 0, W, joints.map((r) => r + 0.7));
      stringers(b, sh, 0, 63, W, 66, 0.8);
      ribs(b, sh, cx, 66, 69);
    }
    return b;
  };
  if (CU) {
    const sh = shifter(Wt, K, O, G, E, Rd);
    // Two little windows on the capsule
    if (fine()) for (const wx of [17.3, 19.9])
      touch(c, wx - 0.6, 10.2, wx + 0.6, 11.4, (gx, gy) => (gx < wx - 0.25 && gy < 10.6 ? K[3] : K[1]));
    // A lattice escape tower
    if (fine()) touch(c, 0, 4, W, 8, (gx, gy, X, Yp, v) => (sh.in(v, G) && (X + Yp) % 3 && (X - Yp + 999) % 3 ? sh(v, -1) : null));
    seams(c, sh, 0, W, [19], [Wt]);
    rivets(c, sh, 0, W, [16.7, 21.4, 22.6, 35.4]);
    stringers(c, sh, 0, 36, W, 39, 0.8);
    stringers(c, sh, 0, 64, W, 68, 0.8);
    // The tank's foam, mottled, with frost on it, a feed line down its side and the game's name
    if (fine()) touch(c, 0, 39, W, 64, (gx, gy, X, Yp, v) => {
      if (!sh.in(v, O) || Math.floor(gy - 39) % 8 === 7) return null; // not on the ribs
      const f = fbm(gx * 1.4, gy * 0.9, 11, 2);
      return f > 0.64 ? sh(v, 1) : f < 0.36 ? sh(v, -1) : null;
    });
    frost(c, T, sh, 0, 40, W, 63, 13, [O], 0.6);
    if (fine()) {
      touch(c, 23.3, 39.4, 24.5, 64, (gx) => (gx < 23.7 ? O[3] : gx < 24.1 ? O[2] : O[0]));
      for (const by of [44, 50, 56]) touch(c, 22.9, by, 24.9, by + 0.5, () => K[2]);
    }
    vtext(c, 'CALCUNAUT', 18.4, 51.5, O[0]);
    ribs(c, sh, 19, 68, 73);
  }
  return { parts: [srb(6, 32, true), srb(10, 24, false), c, srb(28, 24, false), srb(32, 32, true)], nozzles: NOZZLES, sep: 'chute', tower: 8, o };
}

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
  for (let y = 12; y <= 20; y++) {
    const hw = y >= 14 && y <= 18 ? 1 : 0;
    for (let x = 18 - hw; x <= 19 + hw; x++) c.set(x, y, cy);
  }
  c.set(18, 13, hi);
  c.set(17, 15, hi);
  for (let y = 26; y < 57; y++) if ((y - 26) % 8 < 6) { c.set(18, y, cy); c.set(19, y, cyD); }
  const side = (cx, y0, back, d) => {
    const b = nb(), hh = back ? dk(Hu) : Hu, dd = back ? dk(D) : D, h = 66 - (y0 + 10), ne = back ? cyB : cy;
    lathe(b, cx, y0, 10, (r) => 2 + 4 * (r / 9), () => hh);
    lathe(b, cx, y0 + 10, h, () => 6, (r) => (r >= h - 3 ? dd : hh));
    for (let y = y0 + 12; y < 63; y++) if ((y - y0) % 6 < 4) b.set(cx - 1, y, ne);
    lathe(b, cx, 66, 3, (r) => 4 + r, () => dd);
    if (d) {
      poly(b, [[cx + 3 * d, 48], [cx + 6 * d, 58], [cx + 6 * d, 72], [cx + 4 * d, 70], [cx + 3 * d, 64]], dd[3]);
      for (let y = 60; y < 71; y++) b.set(d < 0 ? 0 : W - 1, y, ne);
    }
    if (CU) {
      const sh = shifter(hh, dd);
      seams(b, sh, 0, W, [y0 + 10, 44, 52, 60].filter((r) => r >= y0 + 10), [hh]);
      glowAround(b, sh, [hh], [ne], lerpHex(hh[2], ne, 0.45));
      ribs(b, sh, cx, 66, 69);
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
    parts: [side(6, 34, true, -1), side(10, 28, false, 0), c, side(28, 28, false, 0), side(32, 34, true, 1)],
    nozzles: NOZZLES,
    sep: 'drones',
    glow: [hi, cy, mg],
    o,
    keep: [cy, cyD, cyB, mg, mgH, hi],
  };
}

/**
 * Apollo 11's Saturn V: one tall stack with no side boosters. The first stage is split across the
 * side parts (1 = body with the inner left and centre engines, 0 and 4 = fin, fairing and outer
 * engine, 3 = inner right engine), so it drops away as one piece, and the upper stages fly on.
 */
function apollo(T, paint) {
  const o = T('#14141e');
  const Wt = ['#8c92a8', '#c8ccd8', '#eef0f4', '#ffffff'].map(T);
  const K = (paint || ['#101018', '#1c1e2a', '#2e3040', '#4a4e60']).map(T);
  const G = ['#4e5268', '#7c8098', '#aeb2c4', '#e0e2ea'].map(T);
  const E = ['#2a2c38', '#4a4e60', '#7a7e94', '#a8acbe'].map(T);
  const Rd = ['#a02020', '#c83030', '#e84848', '#ff8080'].map(T);
  const c = nb();
  lathe(c, 19, 0, 6, () => 2, (r) => (r < 2 ? Rd : G)); // escape tower
  lathe(c, 19, 6, 4, (r) => 2 + r * 0.7, () => Wt); // command module under its cover
  lathe(c, 19, 10, 5, () => 4, (r) => (r === 0 ? K : G)); // service module
  lathe(c, 19, 15, 6, (r) => 4 + r * 0.45, () => Wt); // lunar module adapter
  lathe(c, 19, 21, 10, () => 6, (r) => (r >= 7 ? K : Wt)); // third stage
  lathe(c, 19, 31, 3, (r) => 6 + r * 1.6, () => Wt); // flare
  lathe(c, 19, 34, 12, () => 10, (r) => (r === 0 ? K : Wt)); // second stage
  const bell = (b, cx) => lathe(b, cx, 68, 4, (r) => 2 + r * 0.7, () => E);
  // First stage: roll pattern at the top and bottom, "USA" down the side
  const s1 = nb();
  lathe(s1, 19, 46, 22, () => 10, (r, n) => (r < 6 ? ((r < 3) === (n < 0) ? K : Wt) : r >= 20 && n < 0 ? K : Wt));
  const USA = [['#.#', '#.#', '#.#', '###'], ['.##', '#..', '..#', '##.'], ['.#.', '#.#', '###', '#.#']];
  USA.forEach((letter, i) => letter.forEach((row, y) =>
    [...row].forEach((ch, x) => { if (ch === '#') s1.set(17 + x, 52 + i * 5 + y, K[1]); })));
  bell(s1, 16);
  bell(s1, 19);
  const side = (d) => {
    const b = nb(), m = (x) => (d < 0 ? x : W - x);
    lathe(b, m(14), 58, 10, (r) => 2 + r * 0.35, () => Wt); // engine fairing
    poly(b, [[13, 58], [7, 68], [7, 71], [11, 71], [13, 66]].map(([x, y]) => [m(x), y]), K[d < 0 ? 2 : 1]); // fin
    bell(b, m(12));
    if (CU) {
      const sh = shifter(Wt, K, E);
      rivets(b, sh, 0, W, [61.5, 65]);
      ribs(b, sh, m(12), 68, 72);
    }
    return b;
  };
  const inner = nb();
  bell(inner, 22);
  if (CU) {
    const sh = shifter(Wt, K, G, E, Rd);
    // A lattice escape tower, and radiator panels on the service module
    if (fine()) touch(c, 0, 2, W, 6, (gx, gy, X, Yp, v) => (sh.in(v, G) && (X + Yp) % 3 && (X - Yp + 999) % 3 ? sh(v, -1) : null));
    stringers(c, sh, 0, 11, W, 15, 0.7);
    // Third stage, interstage and second stage: seams, rivets, corrugated skirts, frost and the flag
    rivets(c, sh, 0, W, [20.4, 27.4, 35.2, 45.3]);
    seams(c, sh, 0, W, [24.5, 38.5, 42.5], [Wt]);
    stringers(c, sh, 0, 28, W, 34, 0.7);
    frost(c, T, sh, 0, 36, W, 45.5, 21, [Wt]);
    if (roomy()) {
      const x0 = Math.round(17.2 * S), y0 = Math.round(38.6 * S), fw = Math.round(3.6 * S), fh = Math.max(5, Math.round(2.4 * S) | 1);
      const red = T('#c8303a'), wh = T('#ffffff'), blue = T('#2a3a8a');
      for (let y = 0; y < fh; y++)
        for (let x = 0; x < fw; x++) {
          const canton = x < fw * 0.42 && y < fh * 0.55;
          c.px(x0 + x, y0 + y, canton ? ((x + y) % 2 === 0 && x % 2 ? wh : blue) : y % 2 ? wh : red);
        }
    }
    // First stage: frost on the tank (not on the letters), seams, rivets and a corrugated thrust section
    frost(s1, T, sh, 0, 52, W, 65, 23, [Wt]);
    seams(s1, sh, 0, W, [59.5], [Wt]);
    rivets(s1, sh, 0, W, [46.6, 51.4]);
    stringers(s1, sh, 0, 64, W, 68, 0.7);
    for (const [b, cx] of [[s1, 16], [s1, 19], [inner, 22]]) ribs(b, sh, cx, 68, 72);
  }
  return {
    parts: [side(-1), s1, c, inner, side(1)],
    nozzles: [{ x: 12, y: 72, w: 4 }, { x: 16, y: 72, w: 4 }, { x: 19, y: 72, w: 4 }, { x: 22, y: 72, w: 4 }, { x: 26, y: 72, w: 4 }],
    coreNozzle: { x: 19, y: 46, w: 6 },
    sep: 'drop',
    tower: 6,
    o,
  };
}

const BUILDERS = { bubble, tin, heavy, nova, apollo };

// Time-of-day tint, matched to how the classic rocket's colours shift in each palette.
const TINTS = {
  day: (c) => c,
  dusk: (c) => lerpHex(c, '#ffb890', 0.28),
  night: (c) => lerpHex(c, '#5a64a8', 0.35),
};

/**
 * Build a rocket design for a palette, in a paint job (an id from PAINTS). Returns { full, core, parts, nozzles,
 * coreNozzle, sep, tower, bare, glow } where parts[i] is the side booster for nozzle i (parts[2] is undefined),
 * all on the 38x74 grid. coreNozzle is where the core's flame comes from once it flies alone; sep is one of
 * SEP_STYLES; tower and bare (the core without it) are null for designs with no escape tower.
 */
export function buildRocket(id, P, paintId = 'factory') {
  const T = TINTS[P.key] || TINTS.day;
  const ramp = paintById(paintId).ramp;
  if (!BUILDERS[id]) {
    const R = ramp ? { ...P.rocket, accSh: T(ramp[1]), acc: T(ramp[2]), accHi: T(ramp[3]) } : P.rocket;
    return { ...rocketSprite(R), nozzles: NOZZLES, coreNozzle: NOZZLES[2], sep: 'spread', tower: null, bare: null, glow: null };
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
  const parts = d.parts.slice();
  const core = parts[2];
  parts[2] = undefined;
  return { full, core, parts, nozzles: d.nozzles, coreNozzle: d.coreNozzle || d.nozzles[2], sep: d.sep || 'spread', tower, bare, glow: d.glow || null };
}

/**
 * The whole rocket drawn s times bigger (s > 1) and sharp at that size, for close-ups on the launch pad.
 * frost = ice on the tanks before liftoff; helmet = 14x14 colours of the pilot's helmet (or null), for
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
