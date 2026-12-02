// Sprites for the rare things that fly past (Santa, balloons, comets, galaxies, UFOs), plus the Spotter's log icons.
import { Buf, bayer, rng } from './pixel.js';

const REINDEER = [
  [
    'a.a........',
    '.a.a.......',
    '..eh.......',
    'Nhhhh......',
    '..hhbbbbbt.',
    '...bbbbbbb.',
    '...uuuuuuu.',
    '..l.l..l.l.',
    '.l.....l...',
  ],
  [
    'a.a........',
    '.a.a.......',
    '..eh.......',
    'Nhhhh......',
    '..hhbbbbbt.',
    '...bbbbbbb.',
    '...uuuuuuu.',
    '...ll..ll..',
    '...l....l..',
  ],
];

const SLEIGH = [
  '.........w.......',
  '........rr.......',
  '.......rrr.......',
  '......fffr.......',
  '.....wwwwrr.xp...',
  '....kwwwrrrppppp.',
  'S.RRRRRRRRRRRRRRR',
  'S.ggggggggggggggR',
  'SS.RRRRRRRRRRRRR.',
  '.S...S......S....',
  '..SSSSSSSSSSSSSSS',
];

/**
 * Santa's sleigh facing left, pulled by `deer` reindeer (the lead one is Rudolph).
 * Returns two animation frames and where Rudolph's nose is, so it can glow.
 */
export function santaFrames(deer = 3) {
  const gap = 13;
  const sx = deer * gap;
  const w = sx + 17, h = 11;
  const frames = [0, 1].map((f) => {
    const b = new Buf(w, h);
    for (let x = 8; x < sx + 5; x++) b.set(x, 6, '#ffd84a'); // reins
    for (let i = 0; i < deer; i++)
      b.map(REINDEER[(f + i) % 2], {
        a: '#e0b880', e: '#1a1010', h: '#a46a44', b: '#8a5636', u: '#d8b088', t: '#f4ece0', l: '#5a3420',
        N: i === 0 ? '#ff3030' : '#3a2014',
      }, i * gap, 2 - ((f + i) % 2));
    b.map(SLEIGH, {
      w: '#ffffff', r: '#e8343a', f: '#ffd0b0', k: '#3a2a2a', x: '#4ad86a', p: '#8a5a3a',
      R: '#c8242e', g: '#ffd84a', S: '#ffd84a',
    }, sx, 0);
    return b.canvas;
  });
  return { frames, nose: { x: 0, y: 5 }, w, h };
}

const UFO = [
  '.......ccccc.......',
  '......cggggCc......',
  '.....cgEgEggCc.....',
  '.....cggggggCc.....',
  '...mmmmmmmmmmmmm...',
  '.MMMMMMMMMMMMMMMMM.',
  'MMMMMMMMMMMMMMMMMMM',
  '.DDDDDDDDDDDDDDDDD.',
  '....DDDDDDDDDDD....',
];

/** Flying saucer with a little green pilot. Its rim lights are drawn on top while it flies. */
export function ufoSprite() {
  const b = new Buf(19, 9);
  b.map(UFO, { c: '#8ae8ff', C: '#e0faff', g: '#6ad86a', E: '#102010', m: '#eef0f8', M: '#a8b0c4', D: '#5a6078' });
  return { canvas: b.canvas, lights: [2, 6, 9, 12, 16].map((x) => ({ x, y: 6 })) };
}

/** A small weather balloon of radius r with its instrument box hanging below. */
export function weatherBalloon(r) {
  const w = r * 2 + 3, h = r * 2 + 13, cx = r + 1, cy = r + 1;
  const b = new Buf(w, h);
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y * 1.08);
      if (d > r) continue;
      let c = '#f4f0e6';
      if (x + y > r * 0.6 + (bayer(x + cx, y + cy) - 0.5) * 3) c = '#c8c0b2';
      if ((x + r * 0.4) ** 2 + (y + r * 0.45) ** 2 < Math.max(1, r * 0.12) ** 2 + 1) c = '#ffffff';
      b.set(cx + x, cy + y, c);
    }
  b.set(cx, cy + r + 1, '#c8c0b2');
  for (let y = cy + r + 2; y < h - 3; y++) b.set(cx, y, '#8a8a9c');
  b.rect(cx - 1, h - 3, 3, 3, '#ff8a3a');
  b.rect(cx - 1, h - 3, 3, 1, '#ffd0a0');
  return b;
}

const CHUTE = [
  '..RWRWR..',
  '.RWRWRWR.',
  'RWRWRWRWR',
  'l.......l',
  '.l.....l.',
  '..l...l..',
  '...l.l...',
  '....l....',
  '...bbb...',
  '...BBB...',
];

export function parachute() {
  const b = new Buf(9, 10);
  b.map(CHUTE, { R: '#ff6a3a', W: '#ffffff', l: '#9a9aac', b: '#ffd0a0', B: '#ff8a3a' });
  return b;
}

/** Shooting star heading down-left, head at the bottom-left corner. */
export function shootingStar(len = 12) {
  const b = new Buf(len + 2, Math.ceil(len * 0.55) + 2);
  for (let k = 0; k < len; k++) {
    const x = 1 + k, y = b.h - 2 - Math.round(k * 0.55);
    b.set(x, y, k === 0 ? '#ffffff' : k < 3 ? '#fff4c0' : k < len * 0.6 ? '#c8d0ff' : '#5a64a8');
  }
  b.set(1, b.h - 1, '#c8d0ff'); b.set(0, b.h - 2, '#c8d0ff');
  return b;
}

/** Comet with its tails pointing up-right (away from the Sun, which is behind us, down-left). Head at `head`. */
export function cometSprite() {
  const w = 64, h = 44, hx = 7, hy = h - 7;
  const b = new Buf(w, h);
  // Dust tail: wide, curved, creamy
  for (let s = 0; s < 50; s++) {
    const f = s / 50;
    const ang = -0.22 - f * 0.22; // fans out below the ion tail, curving gently
    const x0 = hx + Math.cos(ang) * s, y0 = hy + Math.sin(ang) * s;
    const half = 1 + f * 4.5;
    for (let j = -half; j <= half; j += 0.5) {
      const x = x0 - Math.sin(ang) * j, y = y0 + Math.cos(ang) * j;
      const fade = f + Math.abs(j) / (half + 1) * 0.45;
      if (fade > 0.6 && bayer(x | 0, y | 0) < (fade - 0.6) * 1.6) continue;
      b.set(x, y, fade < 0.25 ? '#fff4d0' : fade < 0.55 ? '#e8c890' : '#9a7a5c');
    }
  }
  // Ion tail: straight, thin, blue
  for (let s = 0; s < 56; s++) {
    const f = s / 56;
    if (f > 0.5 && bayer(s, s * 3) < (f - 0.5) * 1.8) continue;
    const x = hx + s * 0.86, y = hy - s * 0.62;
    b.set(x, y, f < 0.2 ? '#e0f6ff' : f < 0.55 ? '#8acaf4' : '#4a7ac8');
  }
  // Coma and nucleus
  for (let y = -4; y <= 4; y++)
    for (let x = -4; x <= 4; x++) {
      const d = Math.hypot(x, y);
      if (d > 4 || (d > 2.4 && bayer(hx + x, hy + y) < (d - 2.4) / 1.8)) continue;
      b.set(hx + x, hy + y, d < 1.5 ? '#ffffff' : '#c8f0ff');
    }
  return { buf: b, head: { x: hx, y: hy } };
}

/** A spiral (or round, armless) galaxy, tilted and turned. cols: core to edge. */
export function galaxySprite(R, tilt, turn, cols, arms = true, seed = 1) {
  const S = R * 2 + 3, c = R + 1;
  const b = new Buf(S, S);
  const r0 = rng(seed);
  const ph = r0() * 6.28;
  const cs = Math.cos(turn), sn = Math.sin(turn);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = x - c, dy = y - c;
      const u = dx * cs + dy * sn, v = (-dx * sn + dy * cs) / tilt;
      const r = Math.hypot(u, v);
      if (r > R) continue;
      const core = Math.exp(-r / (R * (arms ? 0.16 : 0.32)));
      let val = core * 1.5;
      if (arms) {
        const th = Math.atan2(v, u);
        const arm = Math.pow(0.5 + 0.5 * Math.cos(2 * (th - Math.log(r + 1) * 2.4) + ph), 2);
        val += arm * (1 - r / R) * 1.2 + (1 - r / R) * 0.12;
      }
      val += (bayer(x, y) - 0.5) * 0.18;
      const col = val > 1 ? cols[0] : val > 0.55 ? cols[1] : val > 0.3 ? cols[2] : val > 0.16 ? cols[3] : null;
      if (col) b.set(x, y, col);
    }
  return b;
}

export const GALAXY_LOOKS = [
  { R: 15, tilt: 0.42, turn: 0.5, cols: ['#fff4dc', '#e0c8ff', '#8a6ad0', '#3e2c78'], arms: true },
  { R: 11, tilt: 0.85, turn: 1.9, cols: ['#ffffff', '#c8e4ff', '#6a9ae0', '#2a3c7a'], arms: true },
  { R: 8, tilt: 0.6, turn: 2.6, cols: ['#fff0d0', '#f0c890', '#a0705a', '#4a3040'], arms: false },
];

/** Snowman looking left. S: snow shades, light to dark. */
export function snowmanSprite(S) {
  const b = new Buf(11, 17);
  const ball = (cx, cy, r) => {
    for (let y = -Math.ceil(r); y <= Math.ceil(r); y++)
      for (let x = -Math.ceil(r); x <= Math.ceil(r); x++) {
        if (x * x + y * y > r * r) continue;
        b.set(cx + x, cy + y, x > r * 0.35 || y > r * 0.6 ? S[2] : S[0]);
      }
  };
  ball(5, 13, 3.5);
  ball(5, 8.5, 2.7);
  ball(5, 4, 2.2);
  b.rect(3, 0, 5, 2, '#24202e');
  b.rect(2, 2, 7, 1, '#24202e');
  b.set(4, 4, '#1a1a2a'); b.set(6, 4, '#1a1a2a');
  b.set(3, 5, '#ff8a2a'); b.set(2, 5, '#ff8a2a');
  b.rect(3, 6, 5, 1, '#e8454a'); b.set(6, 7, '#e8454a');
  b.set(5, 9, '#1a1a2a'); b.set(5, 11, '#1a1a2a');
  for (const [x, y] of [[2, 8], [1, 7], [0, 6], [8, 8], [9, 7], [10, 6], [9, 6]]) b.set(x, y, '#6a4430');
  return b;
}

/** Copy of a sprite with snow settled on every upward-facing edge. */
export function snowCap(src, col, col2 = col) {
  const b = new Buf(src.w, src.h);
  b.u32.set(src.u32);
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      if (!src.has(x, y) || src.has(x, y - 1)) continue;
      b.set(x, y, col);
      if ((x + y) % 3 === 0 && src.has(x, y + 1)) b.set(x, y + 1, col2);
    }
  return b;
}

// ------------------------------------------------------------------ Spotter's log icons

function center(dst, src, ox = 0, oy = 0) {
  dst.blit(src, Math.round((dst.w - src.w) / 2) + ox, Math.round((dst.h - src.h) / 2) + oy);
}

function fromCanvas(cv) {
  const b = new Buf(cv.width, cv.height);
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
  b.u32.set(new Uint32Array(d.data.buffer));
  return b;
}

const ICON_W = 40, ICON_H = 26;
const iconCache = new Map();

/** A pixel picture of a sighting for the Spotter's log, as a data URL. locked = dark silhouette. */
export function sightingIconURL(id, locked = false) {
  const key = id + (locked ? ':l' : '');
  if (iconCache.has(key)) return iconCache.get(key);
  const b = new Buf(ICON_W, ICON_H);
  if (id === 'santa') center(b, fromCanvas(santaFrames(1).frames[0]));
  else if (id === 'ufo') {
    const u = fromCanvas(ufoSprite().canvas);
    for (let y = 0; y < 13; y++) for (let x = -2 - y * 0.6; x <= 2 + y * 0.6; x++) if ((x + y) & 1) b.set(20 + x, 12 + y, '#9affaa');
    center(b, u, 0, -6);
  } else if (id === 'wxballoon') center(b, weatherBalloon(7));
  else if (id === 'shootingstar') {
    center(b, shootingStar(18));
    for (const [x, y] of [[5, 4], [33, 20], [30, 5]]) b.set(x, y, '#ffffff');
  } else if (id === 'aurora') {
    for (let x = 0; x < ICON_W; x++) {
      const y0 = Math.round(8 + Math.sin(x * 0.25) * 3);
      for (let k = 0; k < 9 + (x % 4); k++) if (bayer(x, y0 + k) < 1 - k / 13) b.set(x, y0 + k, x % 3 ? '#5affaa' : '#9a7aff');
    }
  } else if (id === 'sattrain') {
    for (let i = 0; i < 9; i++) b.set(4 + i * 4, 4 + i * 2, i % 3 ? '#e8ecff' : '#ffffff');
    b.set(25, 23, '#9a9ad0'); b.set(6, 20, '#9a9ad0');
  } else if (id === 'comet') {
    const cm = cometSprite();
    for (let y = 0; y < ICON_H; y++) for (let x = 0; x < ICON_W; x++) {
      const sx = x * 1.55, sy = y * 1.55 + 4;
      if (cm.buf.has(sx, sy)) b.u32[y * ICON_W + x] = cm.buf.u32[(sy | 0) * cm.buf.w + (sx | 0)];
    }
  } else if (id === 'galaxy') {
    const g = GALAXY_LOOKS[0];
    center(b, galaxySprite(12, g.tilt, g.turn, g.cols, true, 3));
  }
  const out = locked ? silhouetteOf(b) : b;
  const url = out.canvas.toDataURL();
  iconCache.set(key, url);
  return url;
}

function silhouetteOf(src) {
  const b = new Buf(src.w, src.h);
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      if (!src.has(x, y)) continue;
      const rim = !src.has(x - 1, y) || !src.has(x + 1, y) || !src.has(x, y - 1) || !src.has(x, y + 1);
      b.set(x, y, rim ? '#5a5478' : '#2a2440');
    }
  return b;
}
