// Procedural pixel-art sprites. Each returns a Buf (use .canvas to draw it).
import { Buf, bayer, rng, fbm, vnoise, withAlpha } from './pixel.js';

// ---------- Rocket ----------

function shadeIndex(i, w) {
  if (i === 0 || i === w - 1) return 'o';
  const t = (i - 1) / Math.max(1, w - 3);
  if (t < 0.2) return 'hi';
  if (t > 0.72) return 'sh';
  return 'base';
}

function cylinder(b, x, y, w, h, S, accentRows = []) {
  const acc = new Set(accentRows);
  for (let r = 0; r < h; r++)
    for (let i = 0; i < w; i++) {
      const k = shadeIndex(i, w);
      const col = k === 'o' ? S.o : acc.has(r) ? S[{ hi: 'accHi', base: 'acc', sh: 'accSh' }[k]] : S[k];
      b.set(x + i, y + r, col);
    }
}

function cone(b, x, y, w, h, S) {
  for (let r = 0; r < h; r++) {
    let cw = Math.max(2, Math.round(w * Math.pow((r + 1) / h, 0.65)));
    if ((w - cw) % 2) cw += 1;
    cw = Math.min(w, cw);
    const x0 = x + (w - cw) / 2;
    for (let i = 0; i < cw; i++) {
      const k = r === 0 ? 'o' : shadeIndex(i, cw);
      b.set(x0 + i, y + r, k === 'o' ? S.o : S[{ hi: 'accHi', base: 'acc', sh: 'accSh' }[k]]);
    }
  }
}

function nozzle(b, cx, y, topW, botW, h, E, o) {
  for (let r = 0; r < h; r++) {
    const w = Math.round(topW + (botW - topW) * (r / Math.max(1, h - 1)));
    const x0 = Math.round(cx - w / 2);
    for (let i = 0; i < w; i++) {
      const c = i === 0 || i === w - 1 || r === h - 1 ? o : i === 1 ? E[0] : i >= w - 2 ? E[2] : E[1];
      b.set(x0 + i, y + r, c);
    }
  }
}

/**
 * The 5-booster rocket. Boosters are indexed left to right:
 * 0 = outer left, 1 = inner left, 2 = core, 3 = inner right, 4 = outer right.
 */
export const ROCKET_W = 38;
export const ROCKET_H = 74;
export const NOZZLES = [
  { x: 6, y: 69, w: 4 },
  { x: 11, y: 69, w: 4 },
  { x: 19, y: 73, w: 8 },
  { x: 27, y: 69, w: 4 },
  { x: 32, y: 69, w: 4 },
];

/**
 * The 5-booster rocket, built as separable parts (all on the same 38x74 grid).
 * Booster/nozzle indices, left to right: 0 outer left, 1 inner left, 2 core, 3 inner right, 4 outer right.
 * Returns { full, core, parts } where parts[i] is the side booster for nozzle i (parts[2] is undefined).
 */
export function rocketSprite(R) {
  const mk = () => new Buf(ROCKET_W, ROCKET_H);
  const back = { ...R, hi: R.base, base: R.sh, sh: R.sh2, accHi: R.acc, acc: R.accSh };

  const outer = (x, finSide) => {
    const b = mk();
    cone(b, x, 36, 6, 8, back);
    cylinder(b, x, 44, 6, 22, back, [0, 1, 17]);
    nozzle(b, x + 3, 66, 4, 6, 3, R.eng, R.o);
    for (let r = 0; r < 10; r++) {
      const fw = Math.min(3, 1 + (r >> 2));
      for (let i = 0; i < fw; i++) {
        const edge = i === fw - 1 || r === 9;
        if (finSide < 0) b.set(2 - i, 56 + r, edge ? R.o : R.acc);
        else b.set(35 + i, 56 + r, edge ? R.o : R.accSh);
      }
    }
    return b;
  };
  const inner = (x) => {
    const b = mk();
    cone(b, x, 28, 6, 8, R);
    cylinder(b, x, 36, 6, 30, R, [0, 1, 24]);
    nozzle(b, x + 3, 66, 4, 6, 3, R.eng, R.o);
    return b;
  };

  const core = mk();
  cone(core, 13, 0, 12, 16, R);
  cylinder(core, 13, 16, 12, 52, R, [0, 1, 26, 27, 28, 46, 47]);
  for (let x = 15; x < 24; x += 2) { core.set(x, 36, R.sh); core.set(x, 56, R.sh); }
  // The window: eight pixels across, so it sits dead centre on the twelve-pixel core
  for (let y = 20; y < 30; y++)
    for (let x = 14; x < 24; x++) {
      const d = Math.hypot(x + 0.5 - 19, y + 0.5 - 25);
      if (d < 4) core.set(x, y, d < 2.9 ? R.glass : R.frame);
    }
  core.set(17, 23, R.glassHi);
  core.set(18, 23, R.glassHi);
  core.set(17, 24, R.glassHi);
  nozzle(core, 19, 68, 6, 10, 5, R.eng, R.o);

  // The inner boosters tuck one pixel under the core, so the two share a single outline
  const parts = [outer(3, -1), inner(8), undefined, inner(24), outer(29, 1)];
  const full = mk();
  for (const i of [0, 4, 1, 3]) full.blit(parts[i], 0, 0);
  full.blit(core, 0, 0);
  return { full, core, parts };
}

// ---------- Force field ----------

/**
 * A glowing elliptical shield. F = [white, bright, mid, deep]. crack 0..3 knocks gaps in the rim.
 * Returns a Buf centred on the ellipse (cx, cy stored on it).
 */
export function fieldSprite(rx, ry, F, crack = 0) {
  const pad = 9;
  const W = rx * 2 + pad * 2 + 1, H = ry * 2 + pad * 2 + 1;
  const cx = rx + pad, cy = ry + pad;
  const b = new Buf(W, H);
  const gapSeed = 1234;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const nx = (x - cx) / rx, ny = (y - cy) / ry;
      const d = Math.hypot(nx, ny);
      const th = Math.atan2(ny, nx);
      const rl = Math.hypot(rx * Math.cos(th), ry * Math.sin(th));
      const e = (d - 1) * rl; // signed pixel distance from the rim (negative = inside)
      if (e > 8 || e < -16) continue;
      // Cracks: whole angular segments go dark
      const seg = Math.floor(((th + Math.PI) / (Math.PI * 2)) * 28);
      const segHash = ((seg * 2654435761 + gapSeed) >>> 0) % 100 / 100;
      const broken = crack > 0 && segHash < crack * 0.17;
      const lightDir = -Math.cos(th + Math.PI * 0.75); // >0 on the upper-left
      const by = bayer(x, y);
      if (e >= -3.2 && e <= 0.8) {
        if (broken) { if (by < 0.25) b.set(x, y, withAlpha(F[3], 0.6)); continue; }
        let k = e > -0.6 ? 0 : e > -1.8 ? 1 : 2; // white edge -> bright -> mid
        if (lightDir > 0.45 && k > 0) k -= 1;
        if (lightDir < -0.55 && k < 2 && by > 0.5) k += 1;
        b.set(x, y, F[k]);
      } else if (e > 0.8) {
        if (broken) continue;
        const a = 0.6 * (1 - (e - 0.8) / 7.2) ** 1.6;
        const q = a > 0.38 ? 0.5 : a > 0.2 ? 0.3 : a > 0.07 ? 0.15 : 0;
        if (q && by < 0.85) b.set(x, y, withAlpha(F[1], q));
      } else {
        // Inner glow fading toward the centre, plus a faint hex grid
        const t = (-e - 3.2) / 12.8;
        const a = 0.34 * (1 - t) ** 1.8;
        const hx = x - cx, hy = y - cy;
        const q2 = hy / 6, q1 = (hx / 5.2 - hy / 12);
        const hexLine = Math.abs(q2 - Math.round(q2)) < 0.09 || Math.abs(q1 - Math.round(q1)) < 0.1 || Math.abs((q1 + q2) - Math.round(q1 + q2)) < 0.1;
        if (hexLine && a > 0.05) b.set(x, y, withAlpha(F[1], Math.min(0.45, a * 1.5)));
        else if (a > 0.04) b.set(x, y, withAlpha(F[2], a));
      }
    }
  b.cx = cx;
  b.cy = cy;
  return b;
}

export function satelliteSprite() {
  const b = new Buf(23, 9);
  b.map([
    '.........ggg.........',
    'bbbbbbbb.gwg.bbbbbbbb',
    'BbBbBbBb-gwg-BbBbBbBb',
    'bbbbbbbb.gwg.bbbbbbbb',
    'BbBbBbBb-gwg-BbBbBbBb',
    'bbbbbbbb.gwg.bbbbbbbb',
    '.........ggg.........',
    '..........r..........',
  ], { b: '#4a7ae0', B: '#2a4aa0', g: '#a8a8b8', w: '#e8e8f0', '-': '#808090', r: '#ff4a4a' }, 1, 1);
  return b;
}

// ---------- Clouds ----------

export function cloudSprite(C, seed, w, h) {
  const b = new Buf(w, h);
  const r = rng(seed);
  const mask = new Uint8Array(w * h);
  const base = h - 1;
  const n = 3 + Math.floor(w / 12);
  for (let i = 0; i < n; i++) {
    const cx = 4 + ((i + 0.5) / n) * (w - 8) + (r() - 0.5) * 4;
    const peak = Math.sin(Math.PI * ((i + 0.5) / n));
    const rad = h * (0.28 + 0.42 * peak) + r() * 2;
    const cy = base - rad * 0.55;
    for (let y = Math.floor(cy - rad); y <= base; y++)
      for (let x = Math.floor(cx - rad); x <= cx + rad; x++)
        if (x >= 0 && x < w && y >= 0 && (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) mask[y * w + x] = 1;
  }
  const m = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x];
  const bottomZone = h * 0.38;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!m(x, y)) continue;
      let c = C[1];
      if (!m(x, y - 1) || (!m(x, y - 2) && bayer(x, y) > 0.4) || (!m(x - 1, y) && !m(x - 1, y - 1))) c = C[0];
      const d = (y - (h - bottomZone)) / bottomZone;
      if (d > 0 && d > bayer(x, y) * 1.1) c = C[2];
      if (!m(x + 1, y) && y > h * 0.4) c = C[2];
      b.set(x, y, c);
    }
  return b;
}

// ---------- Small scenery ----------

export function pineSprite(T) {
  const b = new Buf(9, 15);
  b.map([
    '....a....',
    '...aab...',
    '...aab...',
    '..aaabb..',
    '...aab...',
    '..aaabb..',
    '.aaaabbb.',
    '..aaabb..',
    '.aaaabbb.',
    'aaaaabbbb',
    '.aaaabbb.',
    'aaaaabbbb',
    '....t....',
    '....t....',
    '....t....',
  ], { a: T[0], b: T[1], t: T[2] });
  return b;
}

export function bushSprite(T) {
  const b = new Buf(9, 6);
  b.map([
    '..aaab...',
    '.aaaabb..',
    'aaaaabbb.',
    'aaaabbbbb',
    '.aabbbbb.',
    '...t.t...',
  ], { a: T[0], b: T[1], t: T[2] });
  return b;
}

export const BIRD_FRAMES = [
  ['x...x', '.x.x.', '..x..'],
  ['.....', 'xx.xx', '..x..'],
];

/**
 * Mission control, 48 x 30, symmetric around x = 23.5: a tall control room in the middle (wide window strip, radar
 * dome, canopy over the door) between two low wings with two floors of windows. The door glass must stay at x 22..25,
 * y 23..29: Ground.openDoor() lights it, and the doorstep in the scene sits under it.
 */
export function buildingSprite(P, seed = 3) {
  const B = P.building, T = P.tower;
  const W = 48, H = 30;
  const b = new Buf(W, H);
  const r = rng(seed);
  const win = (x, y, lit) => {
    b.rect(x, y, 4, 4, B[2]);
    b.rect(x + 1, y + 1, 2, 2, lit ? P.window[0] : P.window[1]);
    if (!P.windowLit) b.set(x + 1, y + 1, '#ffffff');
  };
  // Wings: roof slab, wall, lit from the left
  for (const x0 of [0, 34]) {
    b.rect(x0, 14, 14, 2, B[2]);
    b.rect(x0 + 1, 13, 12, 1, B[1]);
    b.rect(x0 + 1, 16, 13, H - 16, B[1]);
  }
  b.rect(1, 16, 1, H - 16, B[0]);
  b.rect(W - 3, 16, 2, H - 16, B[2]);
  // Control room, a lighter block standing in front
  b.rect(13, 8, 22, 2, B[2]);
  b.rect(14, 7, 20, 1, B[1]);
  b.rect(14, 10, 20, H - 10, B[0]);
  b.rect(32, 10, 2, H - 10, B[1]);
  // A stripe in the launch tower's colour all the way across
  b.rect(1, 16, W - 2, 1, T[1]);
  // Window wall of the control room: three big panes, always lit
  b.rect(16, 11, 16, 5, B[2]);
  for (const x of [17, 22, 27]) {
    b.rect(x, 12, 4, 3, P.window[0]);
    if (!P.windowLit) b.set(x, 12, '#ffffff');
  }
  // Wing windows, two floors
  for (const y of [18, 24]) {
    for (const x of [3, 8, 36, 41]) win(x, y, P.windowLit ? r() > 0.35 : true);
  }
  // Ground floor windows beside the door
  win(16, 24, P.windowLit ? r() > 0.35 : true);
  win(28, 24, P.windowLit ? r() > 0.35 : true);
  // Canopy and door
  b.rect(18, 20, 12, 2, T[1]);
  b.rect(18, 20, 12, 1, T[0]);
  b.rect(21, 22, 6, 8, B[2]);
  b.rect(22, 23, 4, 7, P.windowLit ? P.window[0] : P.window[1]);
  // Radar dome on the control room roof
  b.map([
    '..oooo..',
    '.ohhhbo.',
    'ohhbbbbo',
    'oooooooo',
  ], { o: B[2], h: B[0], b: B[1] }, 20, 4);
  // Antenna mast with a crossbar and a beacon on the left wing
  b.rect(5, 3, 1, 11, B[2]);
  b.rect(3, 6, 5, 1, B[2]);
  b.set(5, 2, P.windowLit ? '#ff4040' : B[2]);
  // Dish antenna on the right wing
  b.rect(42, 11, 1, 3, B[2]);
  b.map([
    'aaaaaaa',
    '.abbbb.',
    '..bbb..',
  ], { a: B[0], b: B[2] }, 39, 8);
  return b;
}

/** The hangar: a bunker in a mound at the edge of the launch site. h is its height above the light it spills when open. */
export const BUNKER = { w: 60, h: 34, gap: 17 }; // gap: how far each door slides when fully open
/** The opening the doors slide apart over, in the bunker sprite's pixels. hangarSky() fills exactly this. */
export const BUNKER_OPEN = { x: 13, y: 17, w: 34, h: 17 };

/**
 * The hangar bunker: a mound of snow (or grass) with a concrete front and blast doors.
 * gap = how far each door has slid aside (0 = shut, BUNKER.gap = wide open). The opening behind the doors is left
 * transparent for the scene to fill with hangarSky(); light spills onto the ground in the 6 rows below the base.
 */
export function bunkerSprite(P, snowy, gap = 0) {
  const { w: W, h: H } = BUNKER;
  const M = snowy ? P.snow : [P.grass[0], P.near[0], P.near[1], P.near[2]];
  const C = P.concrete, HAZARD = '#f2c230', lit = P.windowLit || '#fff0c0';
  const b = new Buf(W, H + 6);
  // The mound, lit from the left, with a darker rim so it still reads against snow in daylight
  const top = [];
  for (let x = 0; x < W; x++) top[x] = Math.round(H - 30 * Math.sqrt(Math.max(0, 1 - ((x + 0.5 - W / 2) / (W / 2)) ** 2)));
  for (let x = 0; x < W; x++)
    for (let y = top[x]; y < H; y++) {
      const rim = y === top[x] || x === 0 || x === W - 1 || y < top[x - 1] || y < top[x + 1];
      const shade = (x - W * 0.55) / (W * 0.2) > bayer(x, y);
      b.set(x, y, rim ? M[3] : y - top[x] < 3 ? M[0] : shade ? M[2] : M[1]);
    }
  // Concrete front with a lamp over the doors
  const px = 10, pw = 40, py = 12;
  b.rect(px, py, pw, H - py, C[1]);
  b.rect(px, py, pw, 1, snowy ? P.snow[0] : C[0]);
  b.rect(px + pw - 2, py, 2, H - py, C[2]);
  b.rect(W / 2 - 2, py + 1, 4, 1, C[3]);
  b.rect(W / 2 - 1, py + 2, 2, 1, P.windowLit || C[0]);
  // Blast doors over the opening
  const { w: dw, h: dh, x: dx, y: dy } = BUNKER_OPEN;
  b.rect(dx - 1, dy - 1, dw + 2, dh + 1, C[3]);
  // The opening itself is left clear: the scene draws the sky from hangarSky() into it first, then this sprite over it.
  b.rect(dx, dy, dw, dh, '#00000000');
  for (const side of [0, 1])
    for (let i = 0; i < dw / 2; i++) {
      const x = side ? dx + dw / 2 + gap + i : dx - gap + i;
      if (x < dx || x >= dx + dw) continue;
      for (let y = dy; y < H; y++) {
        const stripe = y >= H - 3 ? (Math.floor((x + y) / 2) % 2 ? HAZARD : C[3]) : null;
        b.set(x, y, stripe || (i === (side ? 0 : dw / 2 - 1) ? C[3] : (y - dy) % 4 === 0 ? C[0] : C[1]));
      }
    }
  b.rect(px, H - 1, pw, 1, C[3]);
  // Light spilling out onto the ground
  if (gap > 2)
    for (let j = 0; j < 6; j++)
      for (let i = -gap - j * 2; i < gap + j * 2; i++) if (j < 3 || (i + j) % 2 === 0) b.set(dx + dw / 2 + i, H + j, j < 2 ? lit : M[0]);
  return b;
}

// ---------- The view from the hangar doors ----------

const skyCache = new Map();
const cachedSprite = (key, make) => {
  if (!skyCache.has(key)) skyCache.set(key, make());
  return skyCache.get(key);
};
const RING_SATURN = { colors: ['#fff0c0', '#a08860'], tilt: 0.3 };
const EARTH = ['#bfe6ff', '#4a90e8', '#2a5ab0', '#14306a'];
const MOON = ['#f4f2e6', '#c8c4b0', '#8a8678', '#4a4842'];

/** A sky-and-floor backdrop: a dithered gradient down to the two floor rows. */
function skyBackdrop(b, bg) {
  for (let y = 0; y < b.h - 2; y++)
    for (let x = 0; x < b.w; x++) {
      const t = (y / (b.h - 3)) * (bg.length - 1), i = Math.min(bg.length - 2, Math.floor(t));
      b.set(x, y, bg[i + (t - i > bayer(x, y) ? 1 : 0)]);
    }
}

/** Stars in three layers: the far ones stand still, nearer ones creep sideways, all of them twinkle now and then. */
function skyStars(b, variant, age) {
  const r = rng(40 + variant);
  [[10, 0], [6, 0.15], [4, 0.3]].forEach(([n, speed], layer) => {
    for (let k = 0; k < n; k++) {
      const x0 = r() * b.w, y = (r() * (b.h - 3)) | 0, phase = (r() * 6) | 0;
      const dim = (Math.floor(age * 0.8) + phase) % 6 === 0;
      b.set((x0 + age * speed) % b.w, y, dim ? '#6a6ea8' : layer === 2 ? '#ffffff' : '#c8ccf0');
    }
  });
}

/** A shooting star now and then, a different moment in each sky. */
function skyStreak(b, variant, age) {
  const p = ((age + variant * 5) % 19) / 1.6;
  if (p >= 1) return;
  const hx = -3 + p * (b.w + 6), hy = 1 + (variant % 3) + p * 9;
  for (let t = 1; t <= 7; t++) b.set(hx - t, hy - Math.round(t * 0.4), t < 3 ? '#ffd060' : t < 5 ? '#ff8a3a' : '#a04030');
  b.rect(Math.round(hx), Math.round(hy), 2, 2, '#ffffff');
}

/** The hangar floor, the same in every sky. */
function skyFloor(b) {
  b.rect(0, b.h - 2, b.w, 1, '#8a86a8');
  b.rect(0, b.h - 1, b.w, 1, '#5e5a7c');
  for (let x = 1; x < b.w; x += 4) b.rect(x, b.h - 1, 2, 1, '#f2c230');
}

/** Where a drifting sprite w wide is at `age` seconds, wrapping round once it has left one side. */
const skyDrift = (b, x0, speed, w, age) => ((((x0 + w + age * speed) % (b.w + w)) + b.w + w) % (b.w + w)) - w;

const SKIES = [
  // Saturn and a small moon
  (b, age) => {
    skyBackdrop(b, ['#0c0e2c', '#14164a', '#1e2060']);
    skyStars(b, 0, age);
    const moon = cachedSprite('moon2', () => planetSprite(2, MOON, { craters: 3 }));
    b.blit(moon, skyDrift(b, 3, 0.12, moon.w, age), 2);
    const sat = cachedSprite('saturn4', () => planetSprite(4, ['#fff4c8', '#e8cc88', '#b0905a', '#6a5034'], { bands: true, ring: RING_SATURN }));
    b.blit(sat, skyDrift(b, 14, 0.3, sat.w, age), 8 - sat.cy);
  },
  // Mars with its two tiny moons circling
  (b, age) => {
    skyBackdrop(b, ['#1a0c28', '#2a1230', '#3a1c34']);
    skyStars(b, 1, age);
    const mars = cachedSprite('mars6', () => planetSprite(6, ['#ffc8a0', '#e8744a', '#a84a30', '#5a2420'], { mottled: true }));
    const mx = skyDrift(b, 12, 0.2, mars.w, age) + mars.cx;
    const moons = [[11, 3, 0.16, 0, '#d8d0c8'], [15, 5, 0.09, 2, '#a89c94']].map(([rx, ry, sp, ph, col]) => {
      const a = age * sp + ph;
      return { x: mx + Math.cos(a) * rx, y: 7 + Math.sin(a) * ry, back: Math.sin(a) < 0, col };
    });
    for (const m of moons) if (m.back) b.rect(m.x, m.y, 2, 2, m.col);
    b.blit(mars, mx - mars.cx, 8 - mars.cy);
    for (const m of moons) if (!m.back) b.rect(m.x, m.y, 2, 2, m.col);
  },
  // Earth from orbit: its limb along the bottom, clouds and land turning past, a space station crossing
  (b, age) => {
    skyBackdrop(b, ['#080a22', '#0c1038', '#101a50']);
    skyStars(b, 2, age);
    const cx = 17, cy = 36, R = 27;
    for (let y = 8; y < b.h - 2; y++)
      for (let x = 0; x < b.w; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), depth = R - d;
        if (depth < -1.3) continue;
        if (depth < 0) { b.set(x, y, '#2a4a9a'); continue; }
        if (depth < 1) { b.set(x, y, '#bfe6ff'); continue; }
        if (depth < 2) { b.set(x, y, '#6ab4ff'); continue; }
        const land = fbm(x * 0.09 + age * 0.03, y * 0.16, 61, 3) > 0.56;
        const cloud = fbm(x * 0.07 + age * 0.05 + 9, y * 0.2, 62, 3) > 0.63;
        const dark = (x - cx) / 17 > bayer(x, y);
        b.set(x, y, cloud ? (dark ? '#c8d4e8' : '#ffffff') : land ? (dark ? '#2a7a3a' : '#4aa84a') : dark ? '#1e50b0' : '#2a6ad8');
      }
    const sx = skyDrift(b, 4, 0.7, 5, age);
    b.map(['bb.bb', 'bbWbb', 'bb.bb'], { b: '#58b0ff', W: '#ffffff' }, sx, 4);
  },
  // A nebula: slow clouds of purple and pink round a bright star
  (b, age) => {
    skyBackdrop(b, ['#0a0820', '#120a30', '#1a0c3a']);
    for (let y = 0; y < b.h - 2; y++)
      for (let x = 0; x < b.w; x++) {
        const n = (fbm(x * 0.1 + age * 0.02, y * 0.17, 71, 3) - 0.42) * 7 + (bayer(x, y) - 0.5) * 0.9;
        if (n > 0) b.set(x, y, ['#3a1a5a', '#6a2a8a', '#a84aa8', '#ff8ad0'][Math.min(3, Math.floor(n))]);
      }
    skyStars(b, 3, age);
    const sx = skyDrift(b, 22, 0.1, 5, age) + 2, big = Math.floor(age * 0.6) % 4 === 0;
    b.set(sx, 7, '#ffffff');
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) b.set(sx + dx, 7 + dy, big ? '#ffffff' : '#bfd0ff');
    if (big) for (const dx of [-2, 2]) b.set(sx + dx, 7, '#6a7ee8');
  },
  // A sun with a small planet crossing its face
  (b, age) => {
    skyBackdrop(b, ['#0c0c26', '#1a1030', '#2a1430']);
    skyStars(b, 4, age);
    const cx = 24, cy = 8, r = 6, pulse = 0.55 + 0.35 * Math.sin(age * 0.8);
    for (let y = cy - r - 3; y <= cy + r + 3; y++)
      for (let x = cx - r - 3; x <= cx + r + 3; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r) b.set(x, y, d < r * 0.5 ? '#fffbe0' : d < r * 0.8 ? '#ffe070' : '#ffb030');
        else if (d <= r + 3 && (r + 3 - d) / 3 * pulse > bayer(x, y)) b.set(x, y, d < r + 1.5 ? '#ff9a30' : '#8a3a20');
      }
    const px = 18 + ((age * 0.12) % 14);
    b.rect(px, 8, 2, 2, '#3a1a08');
  },
  // The moon's surface with a flag, and the Earth hanging in the sky
  (b, age) => {
    skyBackdrop(b, ['#06061a', '#0a0c26', '#10143a']);
    skyStars(b, 5, age);
    const earth = cachedSprite('earth3', () => planetSprite(3, EARTH, { mottled: true }));
    b.blit(earth, skyDrift(b, 9, 0.12, earth.w, age), 3);
    for (let x = 0; x < b.w; x++) {
      const gy = 11 + Math.floor(fbm(x * 0.12, 3, 77, 2) * 3);
      b.set(x, gy, '#d8d4c8');
      for (let y = gy + 1; y < b.h - 2; y++) b.set(x, y, bayer(x, y) < 0.3 ? '#8a867c' : '#a8a49a');
    }
    for (const [x, y, w] of [[5, 13, 5], [18, 14, 4], [29, 13, 3]]) { b.rect(x, y, w, 1, '#6a665e'); b.rect(x, y - 1, w, 1, '#c8c4b8'); }
    b.rect(25, 6, 1, 8, '#e8e8f0');
    const wave = Math.floor(age * 0.7) % 2;
    b.rect(26, 6, 4, 2, '#e04040'); b.rect(26, 8, 4, 1, '#f4f4f8');
    b.set(29, 6 + wave, '#e04040'); b.set(29, 8 - wave, '#f4f4f8');
  },
];

export const HANGAR_SKIES = SKIES.length;

/**
 * The view from the open hangar doors: one of HANGAR_SKIES night skies, BUNKER_OPEN big. `age` is how many seconds
 * the hangar has been open; everything creeps along with it, so redraw a few times a second.
 */
export function hangarSky(variant, age) {
  const b = new Buf(BUNKER_OPEN.w, BUNKER_OPEN.h);
  SKIES[variant % SKIES.length](b, age);
  skyStreak(b, variant, age);
  skyFloor(b);
  return b;
}

export function smokePuff(Sm, r) {
  const s = Math.ceil(r) * 2 + 1;
  const b = new Buf(s, s);
  const c = Math.ceil(r);
  for (let y = -c; y <= c; y++)
    for (let x = -c; x <= c; x++) {
      const d = Math.sqrt(x * x + y * y);
      if (d > r) continue;
      const lit = (-x - y) / (r * 1.4) + 0.2;
      const col = lit > 0.35 ? Sm[0] : lit > -0.3 + (bayer(x + c, y + c) - 0.5) * 0.3 ? Sm[1] : Sm[2];
      b.set(c + x, c + y, col);
    }
  return b;
}

// ---------- Space ----------

/**
 * A shaded planet. colors = [highlight, base, shade, deep shade].
 * Options: bands (gas giant stripes), ring {colors:[a,b], tilt}, craters.
 */
export function planetSprite(r, colors, opts = {}) {
  const ring = opts.ring;
  const rx = ring ? Math.round(r * 1.9) : r;
  const pad = 2;
  const W = rx * 2 + pad * 2 + 1, H = r * 2 + pad * 2 + 1;
  const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
  const b = new Buf(W, H);
  const L = [-0.62, -0.5, 0.6];
  const ll = Math.hypot(...L);
  const ringPx = (front) => {
    if (!ring) return;
    const ry = Math.max(2, Math.round(r * (ring.tilt ?? 0.32)));
    for (let a = 0; a < 720; a++) {
      const t = (a / 720) * Math.PI * 2;
      for (const k of [0, 1, 2]) {
        const x = Math.round(cx + Math.cos(t) * (rx - k));
        const y = Math.round(cy + Math.sin(t) * (ry - k * 0.35));
        const isFront = Math.sin(t) >= 0;
        if (isFront !== front) continue;
        if (!front && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) continue;
        b.set(x, y, ring.colors[k === 1 ? 0 : 1]);
      }
    }
  };
  ringPx(false);
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r) continue;
      const nx = x / r, ny = y / r, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      let d = (nx * L[0] + ny * L[1] + nz * L[2]) / ll;
      if (opts.bands) d += 0.28 * Math.sin(ny * 9 + vnoise(nx * 3, ny * 6, 4) * 3) * 0.6;
      if (opts.mottled) d += (fbm(x * 0.25 + 10, y * 0.25, 9, 3) - 0.5) * 0.5;
      const v = (d + 0.35) * 2.6 + (bayer(x + cx, y + cy) - 0.5) * 0.9;
      const idx = Math.max(0, Math.min(3, 3 - Math.floor(v)));
      b.set(cx + x, cy + y, colors[idx]);
    }
  if (opts.craters) {
    const rr = rng(opts.craters);
    for (let i = 0; i < 4; i++) {
      const a = rr() * 6.28, d = rr() * r * 0.6, cr = 1 + rr() * r * 0.18;
      const px = Math.round(cx + Math.cos(a) * d), py = Math.round(cy + Math.sin(a) * d);
      for (let y = -cr; y <= cr; y++)
        for (let x = -cr; x <= cr; x++)
          if (x * x + y * y <= cr * cr && b.has(px + x, py + y)) b.set(px + x, py + y, x + y > 0 ? colors[3] : colors[2]);
      b.set(px + Math.round(cr * 0.7), py + Math.round(cr * 0.7), colors[0]);
    }
  }
  ringPx(true);
  b.cx = cx;
  b.cy = cy;
  return b;
}

/** A lumpy shaded asteroid. colors = [hi, base, shade, outline]. */
export function rockSprite(r, colors, seed) {
  const s = Math.ceil(r * 1.3) * 2 + 3;
  const b = new Buf(s, s);
  const c = Math.floor(s / 2);
  const rad = (a) => r * (0.78 + 0.38 * vnoise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, seed));
  for (let y = -c; y <= c; y++)
    for (let x = -c; x <= c; x++) {
      const d = Math.hypot(x, y);
      const rr = rad(Math.atan2(y, x));
      if (d > rr) continue;
      const edge = d > rr - 1;
      const lit = (-x * 0.7 - y * 0.7) / r + (fbm(x * 0.5, y * 0.5, seed, 2) - 0.5) * 0.8;
      const col = edge ? colors[3] : lit > 0.35 ? colors[0] : lit > -0.35 + (bayer(x + c, y + c) - 0.5) * 0.4 ? colors[1] : colors[2];
      b.set(c + x, c + y, col);
    }
  // A crater
  const cxp = c + Math.round(r * 0.2), cyp = c + Math.round(r * 0.1);
  if (r >= 4) {
    b.set(cxp, cyp, colors[2]);
    b.set(cxp + 1, cyp, colors[2]);
    b.set(cxp, cyp + 1, colors[0]);
  }
  return b;
}
