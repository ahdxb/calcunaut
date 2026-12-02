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
  { x: 10, y: 69, w: 4 },
  { x: 19, y: 73, w: 8 },
  { x: 28, y: 69, w: 4 },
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
  core.disc(18.5, 24.5, 3.6, R.frame);
  core.disc(18.5, 24.5, 2.5, R.glass);
  core.set(17, 23, R.glassHi);
  core.set(18, 23, R.glassHi);
  core.set(17, 24, R.glassHi);
  nozzle(core, 19, 68, 6, 10, 5, R.eng, R.o);

  const parts = [outer(3, -1), inner(7), undefined, inner(25), outer(29, 1)];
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

export function buildingSprite(P, seed = 3) {
  const B = P.building;
  const W = 48, H = 30;
  const b = new Buf(W, H);
  const r = rng(seed);
  // Roof slab
  b.rect(0, 7, W, 2, B[2]);
  b.rect(1, 6, W - 2, 1, B[1]);
  // Wall
  b.rect(1, 9, W - 2, H - 9, B[1]);
  b.rect(1, 9, W - 2, 1, B[0]);
  b.rect(W - 3, 9, 2, H - 9, B[2]);
  b.rect(1, 9, 1, H - 9, B[0]);
  // Windows
  for (const wy of [12, 19]) {
    for (let wx = 4; wx < W - 8; wx += 7) {
      if (wx >= 20 && wx <= 27 && wy === 19) continue;
      b.rect(wx, wy, 5, 4, B[2]);
      const lit = P.windowLit ? r() > 0.35 : true;
      const glass = lit ? P.window[0] : P.window[1];
      b.rect(wx + 1, wy + 1, 3, 2, glass);
      if (!P.windowLit) b.set(wx + 1, wy + 1, '#ffffff');
    }
  }
  // Door
  b.rect(21, 22, 6, 8, B[2]);
  b.rect(22, 23, 4, 7, P.windowLit ? P.window[0] : P.window[1]);
  // Dish antenna
  b.rect(38, 2, 1, 5, B[2]);
  b.map([
    'aaaaaaa',
    '.abbbb.',
    '..bbb..',
  ], { a: B[0], b: B[2] }, 35, 0);
  b.set(38, 0, B[2]);
  // Antenna mast
  b.rect(8, 0, 1, 6, B[2]);
  b.set(8, 0, P.windowLit ? '#ff4040' : B[2]);
  return b;
}

/** The hangar: a bunker in a mound at the edge of the launch site. h is its height above the light it spills when open. */
export const BUNKER = { w: 60, h: 34 };

/**
 * The hangar bunker: a mound of snow (or grass) with a concrete front and blast doors.
 * gap = how far each door has slid aside (0 = shut, 15 = wide open); open doors show a lit inside with a
 * rocket's nose, and light spills onto the ground in the 6 rows below the sprite's base.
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
  const px = 10, pw = 40, py = 15;
  b.rect(px, py, pw, H - py, C[1]);
  b.rect(px, py, pw, 1, snowy ? P.snow[0] : C[0]);
  b.rect(px + pw - 2, py, 2, H - py, C[2]);
  b.rect(W / 2 - 2, py + 2, 4, 1, C[3]);
  b.rect(W / 2 - 1, py + 3, 2, 1, P.windowLit || C[0]);
  // Blast doors in front of a lit inside
  const dw = 30, dh = 13, dx = px + (pw - dw) / 2, dy = H - dh;
  b.rect(dx - 1, dy - 1, dw + 2, dh + 1, C[3]);
  b.rect(dx, dy, dw, dh, lit);
  if (gap > 0) {
    const cx = dx + dw / 2;
    for (let j = 0; j < dh; j++) {
      const half = Math.min(4, 1 + (j >> 1));
      b.rect(cx - half, dy + j, half * 2, 1, j < 4 ? '#c03848' : '#c8c4d4');
      b.set(cx + half - 1, dy + j, j < 4 ? '#8a2434' : '#9894a8');
    }
  }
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
