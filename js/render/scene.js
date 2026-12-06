// Renders every game phase onto a low-res canvas. The game owns the state; the scene only draws it.
import { Buf, vgradient, bayer, fbm, rng, lerpHex, cropBuf, rotateBuf } from './pixel.js';
import * as S from './sprites.js';
import { SPACE } from './palettes.js';
import { drawText, fancyText, textWidth } from './font.js';
import { buildRocket, silhouette, rocketCloseup, FIRES } from './rockets.js';
import { TrailFx } from './trails.js';
import * as V from './visitors.js';
import { PadLevels, DEPTHS } from './padzoom.js';
import { GroundLife } from './ground.js';
import { season, today } from '../sightings.js';
import { moonBig, stationBig, STATION, PORT, marsBig, jupiterBig, beltBig, finish } from './flyby.js';

// Big bodies painted a few rows at a time, so they can be got ready during the leg before (Scene.warm)
const PAINTERS = {
  marsBig: (W) => marsBig(Math.round(W * 1.15)), // it fills the pane, like the Moon
  jupiterBig: (W) => jupiterBig(Math.round(W * 1.5)), // bigger still: only its left side comes into view
  beltBig: (W, H) => beltBig(W, H),
};
import * as Story from './story.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
function hash(i, j = 0) {
  let h = (Math.imul(i, 374761393) + Math.imul(j + 1, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// The launch pad camera: it starts tight on the rocket once a mission starts (up to 3 times the wide
// shot, less on a short screen so the rocket still fits between the countdown and the lamps), and pulls
// back to the wide shot as the rocket lifts off.
const MAX_ZOOM = 3;
const ZOOM_IN_SECS = 1.2;
const LIFT_SECS = 4; // liftoff length the camera plans for (the game sends the real one)
const NONE = [false, false, false, false, false];
const ALL = [true, true, true, true, true];
const PUFF_R = [3, 4, 5, 6, 7, 9];
const DARK_R = [4, 6, 8, 10];
const DARK_SMOKE = ['#8a8a96', '#5a5a66', '#3a3a44'];
const TOWER_SECS = 1.4; // how long the escape tower takes to fly away once jettisoned
const SPACE_ENTRY_SECS = 1.1;
const DEPARTURE_SECS = 2.2;
// Pixel offsets of a small (r=1) and a larger (r=2) bubble outline
const BUBBLE_RINGS = [1, 2].reduce((m, r) => {
  m[r] = [];
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) if (Math.abs(Math.hypot(x, y) - r) < 0.6) m[r].push([x, y]);
  return m;
}, {});

const PLANE = [
  '..............rr.',
  '.............rrr.',
  '..wwwwwwwwwwwwwr.',
  '.wcwcwcwcwcwwwwww',
  'wwwwwwwwwwwwwwww.',
  '.....ssssss......',
  '......ssss.......',
];

function balloonSprite() {
  const b = new Buf(13, 22);
  const cols = ['#ff6a6a', '#ffd84a', '#6ac8ff'];
  for (let y = -6; y <= 9; y++)
    for (let x = -6; x <= 6; x++) {
      const inside = y <= 0 ? x * x + y * y <= 36 : Math.abs(x) <= 6 - y * 0.62;
      if (!inside) continue;
      let c = cols[Math.floor((x + 7) / 3) % 3];
      if (x >= 4 || (x === 3 && y > 2)) c = '#a83a5a';
      if (x <= -4 && y < -1) c = '#ffffff';
      b.set(6 + x, 6 + y, c);
    }
  b.set(4, 16, '#5a3a2a'); b.set(8, 16, '#5a3a2a');
  b.set(4, 17, '#5a3a2a'); b.set(8, 17, '#5a3a2a');
  b.rect(4, 18, 5, 3, '#a86a3a');
  b.rect(4, 18, 5, 1, '#d89a5a');
  return b;
}

function earthSprite(r) {
  const s = r * 2 + 9, c = r + 4;
  const b = new Buf(s, s);
  const ocean = ['#9ad8ff', '#3a8ae0', '#1e5ab0', '#123a78'];
  const land = ['#c8f0a0', '#6ac06a', '#3a8a4a', '#1e5a3a'];
  const L = [-0.55, -0.6, 0.58];
  for (let y = -r - 4; y <= r + 4; y++)
    for (let x = -r - 4; x <= r + 4; x++) {
      const d = Math.hypot(x, y);
      if (d > r) {
        if (d < r + 4 && 1 - (d - r) / 4 > bayer(x + c, y + c) + 0.1) b.set(c + x, c + y, d < r + 1.5 ? '#bfe8ff' : '#5aa8f0');
        continue;
      }
      const nx = x / r, ny = y / r, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const lit = nx * L[0] + ny * L[1] + nz * L[2];
      const v = (lit + 0.35) * 2.4 + (bayer(x + c, y + c) - 0.5) * 0.8;
      const idx = Math.max(0, Math.min(3, 3 - Math.floor(v)));
      const isLand = fbm(x * 0.035 + 3, y * 0.05, 61, 4) > 0.56;
      const cloud = fbm(x * 0.06 + 9, y * 0.12, 62, 3) > 0.64;
      let col = (isLand ? land : ocean)[idx];
      if (cloud) col = idx >= 3 ? '#5a6a8a' : idx === 2 ? '#c8d4e8' : '#ffffff';
      b.set(c + x, c + y, col);
    }
  return b;
}

const PLANET_DEFS = {
  moon: [13, ['#f4f2e6', '#c8c4b0', '#8a8678', '#4a4842'], { craters: 7 }],
  mars: [12, ['#ffc8a0', '#e8744a', '#a84a30', '#5a2420'], { mottled: true }],
  jupiter: [26, ['#fff0d0', '#e8b880', '#b87850', '#6a4030'], { bands: true }],
  saturn: [19, ['#fff4c8', '#e8cc88', '#b0905a', '#6a5034'], { bands: true, ring: { colors: ['#fff0c0', '#a08860'], tilt: 0.28 } }],
  uranus: [15, ['#e0fffa', '#90e8e0', '#4ab0b8', '#1e6a7a'], {}],
  neptune: [15, ['#c0d8ff', '#4a7af0', '#2a4ab0', '#162a6a'], { bands: true }],
  pluto: [8, ['#fff0e0', '#d8b8a0', '#9a7a6a', '#5a4440'], { craters: 3 }],
  star: [22, ['#ffffff', '#fff8c0', '#ffd870', '#ff9a40'], {}],
};

export class Scene {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = canvas.width;
    this.H = canvas.height;
    this.particles = [];
    this.sepDone = {}; // one-off effects already fired during this separation
    this.flightView = null;
    this.spaceScroll = 0;
    this.banners = [];
    this.flashA = 0;
    this.flashColor = '#ffffff';
    this.shakeAmt = 0;
    this.shakeUntil = 0;
    this.lastT = 0;
    this.rotCache = new Map();
    this.noseRows = new WeakMap(); // how far down each rocket picture its tip is
    this.rocketId = 'classic';
    this.fire = FIRES.classic; // how this design's engines burn (FIRES in rockets.js)
    this.spitAcc = [0, 0, 0, 0, 0];
    this.rocketLocked = false;
    this.paint = 'factory';
    this.trail = new TrailFx();
    this.onSight = null; // called with a sighting id each time something rare flies past
    this.visitors = [];
    this.nextVisit = {};
    this.zone = null;
    this.dt = 0;
    this.helmet = null;
    this.closeups = new Map();
    this.pcam = null; // the pad camera while it is zoomed in (particles are drawn through it)
    this.hangarOpen = 0; // how far the hangar's doors are open (0..1) on the home screen
    this.hangarTarget = 0;
    this.skyVariant = -1; // the sky behind the hangar doors (see drawHangar)
    Story.preloadPictures();
  }

  resize(w, h) {
    if (w === this.W && h === this.H) return;
    this.cv.width = this.W = w;
    this.cv.height = this.H = h;
    if (this.P) this.setPalette(this.P);
  }

  setPalette(P) {
    this.P = P;
    const { W, H } = this;
    this.ctx.imageSmoothingEnabled = false;
    this.groundY = Math.round(H * 0.8);
    this.padTop = this.groundY - 3;
    this.padCx = Math.round(W * 0.42);
    this.flightY = Math.round(H * 0.4);
    this.closeZ = clamp(Math.floor(((H - 96) / 78) * 4) / 4, 1.5, MAX_ZOOM);
    this.buildRocketSprites();
    this.clouds = [
      S.cloudSprite(P.cloud, 5, 48, 16),
      S.cloudSprite(P.cloud, 7, 34, 12),
      S.cloudSprite(P.cloud, 11, 64, 20),
      S.cloudSprite(P.cloud, 13, 26, 10),
    ].map((b) => b.canvas);
    this.puffs = PUFF_R.map((r) => S.smokePuff(P.smoke, r).canvas);
    this.darkPuffs = DARK_R.map((r) => S.smokePuff(DARK_SMOKE, r).canvas);
    this.puffCache = new Map();
    const plane = new Buf(17, 7);
    plane.map(PLANE, { w: '#f4f4fa', c: '#3a6ab0', r: '#e8454a', s: '#b8bcd0' });
    this.plane = plane.canvas;
    this.balloon = balloonSprite().canvas;
    this.satellite = S.satelliteSprite().canvas;
    this.season = season(today());
    if (!this.ufo) this.buildVisitorSprites();
    this.buildPadLayers();
    if (this.ground) this.ground.build();
    else this.ground = new GroundLife(this);
    this.planPadZoom();
    this.buildSpace();
    this.flightKey = null;
  }

  // ================================================================ static layers

  paintSun(b) {
    const { W, H, P } = this;
    const s = P.sun;
    const cx = Math.round(W * s.x), cy = Math.round(H * s.y), r = s.r;
    const haloW = s.kind === 'sunset' ? 12 : 7;
    for (let y = -r - haloW; y <= r + haloW; y++)
      for (let x = -r - haloW; x <= r + haloW; x++) {
        const d = Math.hypot(x, y);
        if (d <= r || d > r + haloW) continue;
        if (1 - (d - r) / haloW > bayer(cx + x, cy + y) + 0.15) b.set(cx + x, cy + y, s.halo);
      }
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r) continue;
        let c = s.base;
        if (s.kind === 'sunset') {
          const k = y - 2;
          if (k > 0) {
            const band = Math.floor(k / 6);
            if (k % 6 >= 6 - Math.min(4, band + 1)) continue;
          }
          if (y < -r * 0.3 && (x + 3) ** 2 + (y + 3) ** 2 < (r * 0.75) ** 2) c = s.core;
        } else if (s.kind === 'moon') {
          if (x > r * 0.25 + (bayer(cx + x, cy + y) - 0.5) * 4) c = s.shade;
          if ((x + 4) ** 2 + (y + 4) ** 2 < 10) c = s.core;
        } else if ((x + 2) ** 2 + (y + 2) ** 2 < (r - 3) ** 2) c = s.core;
        b.set(cx + x, cy + y, c);
      }
    if (s.kind === 'moon')
      for (const [dx, dy, cr] of [[-4, 3, 2], [3, -5, 1.5], [1, 5, 1.2], [-6, -2, 1]]) {
        b.disc(cx + dx, cy + dy, cr, s.shade);
        b.set(cx + dx - 1, cy + dy - 1, s.core);
      }
  }

  /** padBack = sky, stars, sun. padFront = everything standing on the ground (transparent sky). */
  buildPadLayers() {
    const { W, H, P } = this;
    const gy = this.groundY;
    const back = new Buf(W, H);
    vgradient(back, 0, 0, W, H, P.sky);
    this.twinklers = [];
    if (P.stars) {
      const r = rng(42);
      for (let i = 0; i < P.stars; i++) {
        const x = (r() * W) | 0;
        const y = (Math.pow(r(), 1.4) * gy * P.starSpan) | 0;
        const bright = r() < 0.25;
        back.set(x, y, bright ? P.starColors[0] : P.starColors[1]);
        if (bright && r() < 0.3) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) back.set(x + dx, y + dy, P.starColors[1]);
        if (i % 6 === 0) this.twinklers.push({ x, y, ph: r() * 6.28 });
      }
    }
    this.paintSun(back);
    this.padBack = back.canvas;

    const b = new Buf(W, H);
    // Far mountains with snow (or sunlit) caps and haze at their feet
    const farBase = Math.round(H * 0.7);
    const ridge = [];
    for (let x = -2; x < W + 2; x++) ridge[x + 2] = farBase - Math.round(Math.max(0, fbm(x * 0.016, 1.3, 5, 4) - 0.25) * 115);
    const rd = (x) => ridge[clamp(x + 2, 0, W + 3)];
    const horizon = P.sky[P.sky.length - 1];
    for (let x = 0; x < W; x++) {
      const top = rd(x);
      const slope = rd(x + 1) - rd(x - 1);
      for (let y = top; y < gy; y++) {
        const depth = y - top;
        let c = P.far[0];
        if (slope > 0 && depth < 16 + bayer(x, y) * 10) c = P.far[1];
        if (top < farBase - 34 && depth < 3 + bayer(x, y) * 4 && slope <= 0) c = P.far[2];
        if (y > farBase - 8 && bayer(x, y) < (y - (farBase - 8)) / 14) c = horizon;
        b.set(x, y, c);
      }
    }
    // Near hills
    const snowy = this.season.snow;
    const NEAR = snowy ? P.snow : P.near;
    const nearBase = Math.round(H * 0.77);
    const hill = [];
    for (let x = 0; x < W; x++) hill[x] = nearBase - Math.round(8 + 6 * Math.sin(x * 0.028 + 0.8) + 12 * fbm(x * 0.035, 7.7, 11, 3));
    for (let x = 0; x < W; x++)
      for (let y = hill[x]; y < gy; y++) {
        const depth = y - hill[x];
        let c = NEAR[1];
        if (depth < 2 || (depth < 6 && bayer(x, y) > (depth - 2) / 4)) c = NEAR[0];
        if (y > gy - 6 && bayer(x, y) < (y - (gy - 6)) / 6) c = NEAR[2];
        b.set(x, y, c);
      }
    // Floodlight beams (night)
    if (P.beam) {
      for (const lx of [this.padCx - 46, this.padCx + 50]) {
        const ly = gy;
        const ax = this.padCx - lx, ay = this.padTop - 50 - ly;
        const al = Math.hypot(ax, ay);
        const edge = Math.cos(0.12);
        for (let y = 0; y < gy; y++)
          for (let x = 0; x < W; x++) {
            const vx = x - lx, vy = y - ly, d = Math.hypot(vx, vy);
            if (d < 2 || d > 170) continue;
            const cos = (vx * ax + vy * ay) / (d * al);
            if (cos < edge) continue;
            const k = ((cos - edge) / (1 - edge)) * (1 - d / 170);
            if (k * 1.6 > bayer(x, y) + 0.12) b.set(x, y, P.beam);
          }
      }
    }
    // Trees
    let pine = S.pineSprite(P.tree), bush = S.bushSprite(P.tree);
    if (snowy) { pine = V.snowCap(pine, P.snow[0], P.snow[1]); bush = V.snowCap(bush, P.snow[0], P.snow[1]); }
    const r = rng(9);
    const trees = [];
    for (let i = 0; i < 40; i++) {
      const x = (r() * (W + 8)) | 0;
      trees.push({ x, y: hill[clamp(x, 0, W - 1)] - 12 + r() * 12, bush: r() < 0.35 });
    }
    trees.sort((a, c) => a.y - c.y).forEach((t) => b.blit(t.bush ? bush : pine, t.x - 4, Math.round(t.bush ? t.y + 8 : t.y)));
    // Ground
    const G = snowy ? P.snow : P.grass;
    for (let y = gy; y < H; y++)
      for (let x = 0; x < W; x++) {
        let c;
        if (y === gy) c = G[0];
        else {
          const n = fbm(x * 0.09, y * 0.2, 21, 3) + (bayer(x, y) - 0.5) * 0.14 + ((y - gy) / (H - gy)) * 0.22;
          c = n < 0.46 ? G[0] : n < 0.56 ? G[1] : n < 0.66 ? G[2] : G[3];
        }
        b.set(x, y, c);
      }
    const rt = rng(17);
    for (let i = 0; i < 90; i++) {
      const x = (rt() * W) | 0, y = gy + 2 + ((rt() * (H - gy - 2)) | 0);
      b.set(x, y, G[0]); b.set(x, y - 1, G[0]); b.set(x + 1, y, G[1]);
      if (P.flowers && !snowy && rt() < 0.35) b.set(x, y - 2, P.flowers[(rt() * 3) | 0]);
    }
    // Road and mission control
    const C = P.concrete;
    const roadY = gy + 9;
    for (let x = 0; x < this.padCx - 26; x++) {
      b.set(x, roadY, C[0]);
      b.rect(x, roadY + 1, 1, 4, C[1]);
      b.set(x, roadY + 5, C[2]);
      if (x % 8 < 4) b.set(x, roadY + 3, C[0]);
    }
    const building = S.buildingSprite(P);
    b.blit(snowy ? V.snowCap(building, P.snow[0], P.snow[1]) : building, 6, gy - 25);
    if (snowy) b.blit(V.snowmanSprite(P.snow), this.padCx + 58, gy - 14);
    b.rect(28, gy + 5, 6, 4, C[1]);
    // The hangar, at the right edge (tap it on the home screen)
    this.bunker = { x: W - S.BUNKER.w - 4, y: gy + 3 - S.BUNKER.h, frames: new Map() };
    b.blit(S.bunkerSprite(P, snowy), this.bunker.x, this.bunker.y);
    // Launch pad
    const pw = 66, px = this.padCx - 33, pt = this.padTop;
    for (let y = 0; y < 12; y++)
      for (let x = 0; x < pw; x++) {
        let c = y === 0 ? C[0] : C[1];
        if (y === 7 || y === 8) c = Math.floor((x + y) / 2) % 2 ? '#f2c230' : C[3]; // hazard stripes
        if (x === 0) c = C[0];
        if (x >= pw - 2 || y === 11) c = C[2];
        b.set(px + x, pt + y, c);
      }
    b.rect(this.padCx - 9, pt + 3, 18, 8, C[3]);
    b.rect(this.padCx - 9, pt + 3, 18, 1, C[2]);
    for (let x = this.padCx - 7; x < this.padCx + 8; x += 3) b.set(x, pt + 6, C[2]);
    for (const lx of [px + 2, px + pw - 4]) b.rect(lx, pt - 3, 1, 3, C[3]); // posts for the warning lights
    // Launch tower
    const T = P.tower;
    const tx = this.padCx + 25, top = pt - 124;
    for (let y = top; y < pt; y++) { b.set(tx, y, T[0]); b.set(tx + 9, y, T[1]); }
    for (let cell = top; cell < pt; cell += 8) {
      for (let x = tx; x <= tx + 9; x++) b.set(x, cell, T[1]);
      for (let k = 0; k < 8 && cell + k < pt; k++) { b.set(tx + 1 + k, cell + k, T[2]); b.set(tx + 8 - k, cell + k, T[2]); }
    }
    for (const py of [top + 20, top + 60, top + 100]) {
      b.rect(tx + 10, py, 6, 2, T[1]);
      b.set(tx + 15, py - 1, T[2]); b.set(tx + 15, py - 2, T[2]);
      b.rect(tx + 10, py - 3, 6, 1, T[2]);
    }
    b.rect(tx - 14, top, 24, 2, T[1]);
    b.rect(tx - 14, top + 2, 2, 6, T[2]);
    b.rect(tx + 4, top - 14, 1, 14, T[2]);
    this.beacon = { x: tx + 4, y: top - 15 };
    b.rect(tx - 2, pt - 2, 14, 2, C[2]);
    if (P.beam)
      for (const lx of [this.padCx - 46, this.padCx + 50]) {
        b.rect(lx - 2, gy - 3, 5, 3, C[2]);
        b.rect(lx - 1, gy - 4, 3, 1, '#fff6c8');
      }
    this.padFront = b.canvas;

    // Gantry arms on their own layer so they can swing away at liftoff
    const arms = new Buf(W, H);
    const arm = (y, toX) => {
      for (let x = toX; x < tx; x++) {
        arms.set(x, y, T[0]);
        arms.set(x, y + 1, T[1]);
        arms.set(x, y + 2, (x + y) % 3 === 0 ? T[2] : T[1]);
        arms.set(x, y + 3, T[2]);
      }
    };
    arm(pt - 62, this.padCx + 6);
    arm(pt - 34, this.padCx + 12);
    this.arms = arms.canvas;
    this.towerX = tx;
  }

  buildSpace() {
    const { W, H } = this;
    const b = new Buf(W, H);
    vgradient(b, 0, 0, W, H, SPACE.bg);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const m = (fbm(x * 0.016, y * 0.02, 77, 5) - 0.47) * 7 + (bayer(x, y) - 0.5) * 0.8;
        if (m > 0) b.set(x, y, SPACE.nebula[Math.min(3, Math.floor(m))]);
        else {
          const m2 = (fbm(x * 0.022 + 40, y * 0.018, 91, 4) - 0.56) * 8 + (bayer(x + 1, y) - 0.5) * 0.8;
          if (m2 > 0) b.set(x, y, SPACE.nebula2[Math.min(2, Math.floor(m2))]);
        }
      }
    this.spaceLayer = b.canvas;
    this.starLayers = [0, 1, 2].map((i) => {
      const s = new Buf(W, H);
      const r = rng(100 + i);
      const n = Math.round([110, 50, 16][i] * (W * H) / (240 * 334));
      for (let k = 0; k < n; k++) {
        const x = (r() * W) | 0, y = (r() * H) | 0;
        s.set(x, y, SPACE.stars[i]);
        if (i === 2 && r() < 0.5) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) s.set(x + dx, y + dy, SPACE.stars[1]);
      }
      return s.canvas;
    });
    this.planetCache = {};
    this.painting = null; // { key, job }: a big body being got ready a little each frame
    this.storyPics = {}; // story pictures, painted for this pane size the first time each is shown
    this.storyArt = this.storyShown = this.storyWipe = null;
    this.rocks = [3, 5, 7].map((r, i) => S.rockSprite(r, SPACE.rock, 30 + i).canvas);
    this.fields = [0, 1, 2, 3].map((k) => S.fieldSprite(25, 49, SPACE.field, k));
  }

  planet(key) {
    if (!this.planetCache[key]) {
      if (key === 'earth') this.planetCache[key] = earthSprite(Math.round(this.W * 0.75)).canvas;
      else if (key === 'iss') this.planetCache[key] = this.satellite;
      else if (key === 'moonBig') this.planetCache[key] = moonBig(Math.round(this.W * 1.15)); // it fills the pane
      else if (key === 'stationBig') this.planetCache[key] = stationBig();
      else if (PAINTERS[key]) {
        const job = this.painting?.key === key ? this.painting.job : PAINTERS[key](this.W, this.H);
        this.planetCache[key] = finish(job);
        this.painting = null;
      }
      else if (key === 'earthFar') this.planetCache[key] = S.planetSprite(6, ['#bfe8ff', '#3a8ae0', '#1e5ab0', '#123a78'], { mottled: true }).canvas;
      else {
        const [r, cols, opts] = PLANET_DEFS[key] || PLANET_DEFS.moon;
        this.planetCache[key] = S.planetSprite(r, cols, opts).canvas;
      }
    }
    return this.planetCache[key];
  }

  /** Spend up to ms milliseconds getting a big body ready, so it is there when the rocket reaches it. */
  warm(key, ms) {
    if (this.planetCache[key] || !PAINTERS[key]) return;
    if (this.painting?.key !== key) this.painting = { key, job: PAINTERS[key](this.W, this.H) };
    const end = performance.now() + ms;
    while (performance.now() < end) {
      const r = this.painting.job.next();
      if (r.done) { this.planetCache[key] = r.value; this.painting = null; return; }
    }
  }

  rotated(key, buf, angle) {
    const q = Math.round(angle / 0.12);
    const k = key + ':' + q;
    let cv = this.rotCache.get(k);
    if (!cv) {
      cv = rotateBuf(buf, q * 0.12).canvas;
      this.rotCache.set(k, cv);
    }
    return cv;
  }

  // ================================================================ effects

  shake(amount, ms, t) {
    this.shakeAmt = amount;
    this.shakeUntil = t + ms;
  }

  flash(color = '#ffffff', a = 0.8) {
    this.flashColor = color;
    this.flashA = a;
  }

  /** Show a big banner. style: 'good' | 'bad' | 'info' */
  banner(text, t, style = 'good', ms = 1800) {
    this.banners = [{ text, t0: t, ms, style }];
  }

  explode(x, y, big = 1) {
    const F = SPACE.fire;
    this.particles.push({ kind: 'ring', x, y, life: 0.35, max: 0.35, r: 4 * big });
    for (let i = 0; i < 46 * big; i++) {
      const a = Math.random() * Math.PI * 2, sp = (20 + Math.random() * 70) * big;
      this.particles.push({ kind: 'fire', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 10, life: 0.5 + Math.random() * 0.7, max: 1.2, s: 1 + ((Math.random() * 3) | 0) });
    }
    for (let i = 0; i < 14 * big; i++) {
      const a = Math.random() * Math.PI * 2, sp = 10 + Math.random() * 30;
      this.particles.push({ kind: 'smoke', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 12, life: 1.2 + Math.random() * 1.2, max: 2.4, s: (Math.random() * 3) | 0 });
    }
    for (let i = 0; i < 16 * big; i++) {
      const a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 80;
      this.particles.push({ kind: 'debris', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 1 + Math.random(), max: 2, c: Math.random() < 0.5 ? this.P.rocket.base : this.P.rocket.acc, g: 1 });
    }
    void F;
  }

  sparks(x, y, color = SPACE.field[0], n = 14) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 60;
      this.particles.push({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.3 + Math.random() * 0.4, max: 0.7, c: color });
    }
  }

  puff(x, y, n = 4, dark = false) {
    for (let i = 0; i < n; i++)
      this.particles.push({ kind: dark ? 'smoke' : 'puff', x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 16, vy: (Math.random() - 0.5) * 10, life: 0.8 + Math.random() * 0.6, max: 1.4, s: (Math.random() * 3) | 0 });
  }

  updateAndDrawParticles(dt) {
    const c = this.ctx, F = SPACE.fire;
    // Particles live in world pixels; on a zoomed-in launch pad they are drawn through its camera
    const m = this.pcam, z = m ? m.z : 1, k = m ? m.zi : 1;
    const X = m ? (x) => x * z + m.ox : (x) => x, Y = m ? (y) => y * z + m.oy : (y) => y;
    this.particles = this.particles.filter((p) => (p.life -= dt) > 0);
    for (const p of this.particles) {
      if (p.vx !== undefined) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const drag = p.kind === 'smoke' || p.kind === 'puff' ? 0.9 : 0.97;
        p.vx *= Math.pow(drag, dt * 60);
        p.vy *= Math.pow(drag, dt * 60);
        if (p.g) p.vy += 120 * dt;
        if (p.kind === 'smoke') p.vy -= 8 * dt;
        if (p.up) p.vy -= 14 * dt;
      }
      const f = 1 - p.life / p.max;
      if (p.kind === 'ring') {
        const r = (p.r + f * 40) * z;
        c.fillStyle = f < 0.5 ? '#ffffff' : p.c || F[1];
        for (let a = 0; a < 64; a++) {
          if ((a + ((f * 10) | 0)) % 3 === 0) continue;
          const an = (a / 64) * Math.PI * 2;
          c.fillRect(Math.round(X(p.x) + Math.cos(an) * r), Math.round(Y(p.y) + Math.sin(an) * r), k, k);
        }
      } else if (p.kind === 'fire') {
        const R = p.ramp || F;
        c.fillStyle = f < 0.15 ? R[0] : f < 0.35 ? R[1] : f < 0.6 ? R[2] : f < 0.8 ? R[3] : '#5a4a54';
        c.fillRect(Math.round(X(p.x)), Math.round(Y(p.y)), p.s * k, p.s * k);
      } else if (p.kind === 'smoke') {
        const i = Math.min(3, p.s + Math.floor(f * 2));
        const cv = m ? this.puffAt(DARK_R[i] * z, true) : this.darkPuffs[i];
        c.globalAlpha = Math.min(1, p.life / 0.6);
        c.drawImage(cv, Math.round(X(p.x) - cv.width / 2), Math.round(Y(p.y) - cv.height / 2));
        c.globalAlpha = 1;
      } else if (p.kind === 'puff') {
        const i = Math.min(5, p.s + Math.floor(f * 3));
        const cv = m ? this.puffAt(PUFF_R[i] * z) : this.puffs[i];
        c.globalAlpha = Math.min(1, p.life / 0.5);
        c.drawImage(cv, Math.round(X(p.x) - cv.width / 2), Math.round(Y(p.y) - cv.height / 2));
        c.globalAlpha = 1;
      } else if (p.kind === 'spark') {
        c.fillStyle = p.c;
        c.fillRect(Math.round(X(p.x)), Math.round(Y(p.y)), k, k);
        c.fillRect(Math.round(X(p.x - p.vx * 0.02)), Math.round(Y(p.y - p.vy * 0.02)), k, k);
      } else if (p.kind === 'bubble') {
        if (p.life < 0.4 && ((p.life * 20) | 0) % 2) continue; // blink out
        c.fillStyle = p.c;
        for (const [dx, dy] of BUBBLE_RINGS[p.r]) c.fillRect(Math.round(X(p.x)) + dx * k, Math.round(Y(p.y)) + dy * k, k, k);
      } else if (p.kind === 'debris') {
        c.fillStyle = p.c;
        c.fillRect(Math.round(X(p.x)), Math.round(Y(p.y)), 2 * k, 2 * k);
        c.fillStyle = this.P.rocket.o;
        c.fillRect(Math.round(X(p.x)) + k, Math.round(Y(p.y)) + k, k, k);
      }
    }
  }

  // ================================================================ sprites in motion

  /**
   * Which rocket design to draw, in which paint job and with which exhaust trail.
   * locked = show it as a dark silhouette (home screen preview).
   */
  setRocket(id, locked = false, look = {}) {
    this.trail.setStyle(look.trail || 'none');
    const paint = look.paint || 'factory';
    if (id === this.rocketId && locked === this.rocketLocked && paint === this.paint) return;
    this.rocketId = id;
    this.rocketLocked = locked;
    this.paint = paint;
    if (this.P && this.padBack) this.buildRocketSprites();
  }

  /** The pilot's helmet (16x16 colours, from avatarPixels), seen through the window in close-ups. */
  setPilot(helmet) {
    if (JSON.stringify(helmet) === JSON.stringify(this.helmet)) return;
    this.helmet = helmet;
    this.closeups = new Map();
  }

  buildRocketSprites() {
    this.closeups = new Map();
    const rk = buildRocket(this.rocketId || 'classic', this.P, this.paint);
    const full = this.rocketLocked ? silhouette(rk.full) : rk.full;
    this.rocket = full.canvas;
    this.rocketBuf = full;
    this.coreRocket = rk.core.canvas;
    this.parts = rk.parts.map((p) => p && cropBuf(p));
    this.nozzles = rk.nozzles;
    this.coreNozzle = rk.coreNozzle;
    this.sepStyle = rk.sep;
    this.fire = rk.fire;
    this.glow = rk.glow;
    this.unfold = rk.unfold; // set for a design that unfolds into another shape instead of letting parts go
    this.spaceNozzles = rk.spaceNozzles;
    this.tower = rk.tower && cropBuf(rk.tower);
    this.coreBare = rk.bare && rk.bare.canvas;
    this.rotCache.clear();
  }

  /** Is the logical point (x, y) on the hangar? */
  hangarHit(x, y) {
    const k = this.bunker;
    return !!k && x >= k.x - 2 && x < k.x + S.BUNKER.w + 2 && y >= k.y - 6 && y < k.y + S.BUNKER.h + 4;
  }

  /**
   * The hangar with its doors part open (drawn over the wide shot, whose doors are shut). Behind the doors is a night
   * sky, a different one each time the hangar opens, redrawn four times a second as it creeps along.
   */
  drawHangar(t) {
    const k = this.bunker;
    const gap = Math.round(S.BUNKER.gap * ease(this.hangarOpen));
    if (!gap) { this.skyFresh = true; return; }
    if (this.skyFresh !== false) { // the doors have just started to open: pick another sky
      let v = (Math.random() * S.HANGAR_SKIES) | 0;
      if (v === this.skyVariant) v = (v + 1) % S.HANGAR_SKIES;
      this.skyVariant = v; this.skyT0 = t; this.skyFresh = false; this.skyKey = null;
    }
    const key = Math.floor((t - this.skyT0) / 250);
    if (key !== this.skyKey) {
      this.skyKey = key;
      this.skyCanvas = S.hangarSky(this.skyVariant, (t - this.skyT0) / 1000).canvas;
    }
    if (!k.frames.has(gap)) k.frames.set(gap, S.bunkerSprite(this.P, this.season.snow, gap).canvas);
    this.ctx.drawImage(this.skyCanvas, k.x + S.BUNKER_OPEN.x, k.y + S.BUNKER_OPEN.y);
    this.ctx.drawImage(k.frames.get(gap), k.x, k.y);
  }

  /** "HANGAR" with a yellow arrow bobbing down at the bunker: something new is waiting in there. */
  drawHangarLabel(t) {
    const c = this.ctx, k = this.bunker;
    const x = k.x + S.BUNKER.w / 2, pulse = ((t / 400) | 0) % 2;
    drawText(c, 'HANGAR', x, k.y - 16, { color: '#ffffff', outline: '#14081e', align: 'center' });
    const ay = k.y - 7 + pulse, ax = Math.round(x) - 3;
    c.fillStyle = '#14081e';
    c.fillRect(ax - 1, ay - 1, 7, 2);
    c.fillRect(ax, ay + 1, 5, 1);
    c.fillRect(ax + 1, ay + 2, 3, 1);
    c.fillRect(ax + 2, ay + 3, 1, 1);
    c.fillStyle = '#ffd84a';
    c.fillRect(ax, ay, 5, 1);
    c.fillRect(ax + 1, ay + 1, 3, 1);
    c.fillRect(ax + 2, ay + 2, 1, 1);
  }

  /** Is the logical point (x, y) on the rocket standing on the launch pad? */
  rocketHit(x, y) {
    const rx = this.padCx - 19, ry = this.padTop - 73;
    return x >= rx - 8 && x <= rx + 46 && y >= ry - 26 && y <= ry + 80;
  }

  /**
   * A flame len rows long below (x, y), burning the way this design's engines do (this.fire). seed is the nozzle (2 = the
   * centre engine). z = zoom: up close it gets a hot inner core and, for the main engine (core), shock diamonds.
   */
  drawFlame(x, y, w, len, t, seed, c = this.ctx, z = 1, core = false) {
    const fs = this.fire, mode = fs.mode;
    const F = (fs.core.includes(seed) && fs.coreRamp) || fs.ramp || SPACE.fire;
    w *= fs.fat;
    len *= fs.len;
    if (mode === 'sputter') { // putt-putt: the length jumps about, and now and then the engine almost dies
      const h = hash((t / 85) | 0, seed + 11);
      len *= h < 0.12 ? 0.3 : 0.75 + h * 0.4;
    } else if (mode === 'beam') len *= 1 + 0.12 * Math.sin(t / 110 + seed * 2);
    len += ((t / 70 + seed * 3) | 0) % 3;
    const n = Math.round(len * z), d = Math.max(1, Math.round(z));
    for (let j = 0; j < n; j++) {
      const f = j / n;
      let fw = Math.max(1, Math.round((w * (1 - f * 0.7) + (f < 0.3 ? 1 : 0)) * z));
      if (mode === 'bubbly') fw = Math.max(1, Math.round(w * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, 0.12 + f * 0.95))) * (1 - f * 0.45) * z));
      else if (mode === 'beam') fw = Math.max(1, Math.round(w * (1 - f * 0.4) * z));
      else if (mode === 'roar') {
        if ((j * 7 + seed * 3 + ((t / 55) | 0)) % 3 === 0) fw += d; // ragged edges
        if (f > 0.65 && ((j + ((t / 60) | 0) + seed) & 1)) fw = Math.max(1, fw - d);
      } else if (f > 0.6 && ((j + ((t / 60) | 0) + seed) & 1)) fw = Math.max(1, fw - d);
      c.fillStyle = f < 0.12 ? F[0] : f < 0.35 ? F[1] : f < 0.7 ? F[2] : F[3];
      if (mode === 'beam' && (j + ((t / 45) | 0)) % 5 === 0) c.fillStyle = F[0]; // pulses racing down the beam
      c.fillRect(Math.round(x - fw / 2), Math.round(y + j), fw, 1);
      if (z >= 1.8 && f < 0.5) {
        const iw = Math.round(fw * 0.4 * (1 - f));
        if (iw > 0) { c.fillStyle = f < 0.3 ? F[0] : F[1]; c.fillRect(Math.round(x - iw / 2), Math.round(y + j), iw, 1); }
      }
    }
    if (core && z >= 1.8 && len > 12) {
      c.fillStyle = F[0];
      for (let i = 0; i < 4; i++) {
        const dc = (0.22 + i * 0.16) * n, hl = 0.05 * n, hw0 = w * z * 0.3 * (1 - i * 0.2);
        for (let j = Math.ceil(dc - hl); j <= dc + hl; j++) {
          const hw = Math.round(hw0 * (1 - Math.abs(j - dc) / hl));
          if (hw > 0) c.fillRect(Math.round(x - hw), Math.round(y + j), hw * 2, 1);
        }
      }
    }
    if (len > 10) {
      c.fillStyle = F[2];
      const k = ((t / 50) | 0) + seed;
      c.fillRect(Math.round(x + ((k % 5) - 2) * d), Math.round(y + n + (k % 3) * d), d, d);
    }
  }

  /**
   * What nozzle i's flame throws off while it burns, in the design's own way (fire.spit): bubbles, sparks and soot, white
   * smoke, neon sparks or embers. (wx, wy) is where the flame ends, in world pixels; call once a frame per lit nozzle.
   */
  spit(wx, wy, i, dt) {
    const kind = this.fire.spit;
    if (!kind || this.rocketLocked) return;
    const core = i === 2, F = this.fire.ramp || SPACE.fire, P = this.particles;
    const rate = { bubbles: core ? 8 : 5, sparks: core ? 16 : 8, smoke: core ? 5 : 9, neon: core ? 16 : 10, embers: core ? 14 : 8 }[kind];
    this.spitAcc[i] += Math.min(dt, 0.1) * rate;
    for (; this.spitAcc[i] >= 1; this.spitAcc[i]--) {
      const x = wx + (Math.random() - 0.5) * (core ? 5 : 3);
      if (kind === 'bubbles') {
        P.push({ kind: 'bubble', x, y: wy, vx: (Math.random() - 0.5) * 16, vy: 22 + Math.random() * 18, life: 0.9 + Math.random() * 0.8, max: 1.7, r: Math.random() < (core ? 0.45 : 0.2) ? 2 : 1, c: F[1 + ((Math.random() * 3) | 0) % 3], up: 1 });
      } else if (kind === 'sparks') {
        P.push({ kind: 'spark', x, y: wy - 2, vx: (Math.random() - 0.5) * 50, vy: 25 + Math.random() * 45, life: 0.4 + Math.random() * 0.4, max: 0.8, c: Math.random() < 0.5 ? F[1] : F[2] });
      } else if (kind === 'smoke') {
        P.push({ kind: 'puff', x, y: wy + 2, vx: (Math.random() - 0.5) * 20, vy: 26 + Math.random() * 22, life: 0.9 + Math.random() * 0.5, max: 1.4, s: 1 + ((Math.random() * 2) | 0) });
      } else if (kind === 'neon') {
        P.push({ kind: 'spark', x: wx + (Math.random() - 0.5) * 2, y: wy, vx: (Math.random() - 0.5) * 14, vy: 55 + Math.random() * 40, life: 0.35 + Math.random() * 0.3, max: 0.65, c: Math.random() < 0.55 ? F[1] : F[3] });
      } else if (kind === 'embers') {
        P.push({ kind: 'fire', x, y: wy, vx: (Math.random() - 0.5) * 22, vy: 40 + Math.random() * 40, life: 0.5 + Math.random() * 0.4, max: 0.9, s: 1, ramp: F });
      }
    }
  }

  /** Engine i lighting on the pad, in the design's own way (fire.ignite). */
  igniteFx(i) {
    const n = this.nozzles[i], x = this.padCx - 19 + n.x, y = this.padTop - 2;
    const F = this.fire.ramp || SPACE.fire, P = this.particles;
    switch (this.fire.ignite) {
      case 'bubbles':
        this.puff(x, y, 2);
        for (let j = 0; j < 9; j++) P.push({ kind: 'bubble', x: x + (Math.random() - 0.5) * 6, y, vx: (Math.random() - 0.5) * 26, vy: -(8 + Math.random() * 26), life: 1 + Math.random() * 0.8, max: 1.8, r: j % 3 === 0 ? 2 : 1, c: F[1 + (j % 3)], up: 1 });
        break;
      case 'sparks':
        this.sparks(x, y, F[1], 9);
        this.puff(x, y, 1);
        break;
      case 'smoke':
        this.puff(x, y, 7);
        this.sparks(x, y, F[2], 6);
        this.shake(1, 220, performance.now());
        break;
      case 'charge':
        P.push({ kind: 'ring', x, y, life: 0.3, max: 0.3, r: 2, c: F[2] });
        this.sparks(x, y, F[1], 7);
        this.sparks(x, y, F[3], 7);
        break;
      case 'billow': // a low roll of smoke spreading out along the pad
        for (let j = 0; j < 8; j++) {
          const dir = j % 2 ? 1 : -1;
          P.push({ kind: j < 3 ? 'smoke' : 'puff', x: x + (Math.random() - 0.5) * 6, y: y + 2, vx: dir * (22 + Math.random() * 30), vy: -Math.random() * 5, life: 1.1 + Math.random() * 0.7, max: 1.8, s: 1 + ((Math.random() * 2) | 0) });
        }
        this.sparks(x, y, F[1], 5);
        this.shake(1, 200, performance.now());
        break;
      default:
        this.puff(x, y, 3);
    }
  }

  /** Draw the rocket (full or core only) with flames from lit nozzles, and its exhaust trail once it is flying. */
  drawRocket(x, y, lit, t, flameLen, coreOnly = false, trail = false) {
    x = Math.round(x); y = Math.round(y);
    const ends = [], core = this.fire.core;
    // Flying alone, the core's flame comes from its own base (higher up on a rocket that drops a whole stage), and
    // from the other engines that stay with it (this.fire.core)
    // (a design that changes shape has its own set of engines in space, with null where the new shape has none)
    const nozzles = coreOnly ? this.spaceNozzles || this.nozzles.map((n, i) => (i === 2 ? this.coreNozzle : n)) : this.nozzles;
    const on = (i) => (coreOnly ? lit[2] && core.includes(i) && !!nozzles[i] : lit[i]);
    const lenOf = (i) => (core.includes(i) ? flameLen * 1.4 : flameLen);
    if (trail && !this.rocketLocked) nozzles.forEach((n, i) => {
      if (on(i)) ends.push({ i, x: x + n.x, y: y + n.y + Math.round(lenOf(i) * 0.7) });
    });
    this.trail.step(this.ctx, this.dt, ends);
    nozzles.forEach((n, i) => {
      if (!on(i)) return;
      const len = lenOf(i);
      this.drawFlame(x + n.x, y + n.y, n.w - (i === 2 ? 2 : 1), Math.round(len), t, i);
      this.spit(x + n.x, y + n.y + len * this.fire.len * 0.8, i, this.dt);
    });
    this.ctx.drawImage(coreOnly ? (this.towerGone && this.coreBare) || this.coreRocket : this.rocket, x, y);
  }

  drawClouds(list) {
    for (const cl of list) this.ctx.drawImage(this.clouds[cl.s], Math.round(cl.x), Math.round(cl.y));
  }

  drawBirds(t, n = 5, baseY = this.H * 0.3) {
    if (!this.P.bird) return;
    const c = this.ctx;
    c.fillStyle = this.P.bird;
    const lead = ((t / 45) % (this.W + 60)) - 30;
    for (let i = 0; i < n; i++) {
      const bx = Math.round(lead - Math.abs(i - 2) * 7);
      const by = Math.round(baseY + Math.abs(i - 2) * 4);
      const fr = S.BIRD_FRAMES[(((t / 160) | 0) + i) % 2];
      fr.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'x') c.fillRect(bx + x, by + y, 1, 1); }));
    }
  }

  drawTwinkles(t, dy = 0) {
    const c = this.ctx;
    for (const s of this.twinklers) {
      if (Math.sin(t / 380 + s.ph) <= 0.75) continue;
      c.fillStyle = '#ffffff';
      c.fillRect(s.x, s.y + dy, 1, 1);
      c.fillStyle = this.P.starColors[1];
      c.fillRect(s.x - 1, s.y + dy, 1, 1); c.fillRect(s.x + 1, s.y + dy, 1, 1);
      c.fillRect(s.x, s.y - 1 + dy, 1, 1); c.fillRect(s.x, s.y + 1 + dy, 1, 1);
    }
  }

  /** The tower's beacon and a shooting star. cam = the pad camera, when the pad is drawn through it. */
  drawNightExtras(t, dy = 0, cam = null) {
    const c = this.ctx;
    if (((t / 600) | 0) % 2) {
      const X = (x) => (cam ? cam.sx(x) : x), Y = (y) => (cam ? cam.sy(y) : y + dy), k = cam ? cam.zi : 1;
      c.fillStyle = '#ff4a4a';
      c.fillRect(X(this.beacon.x - 1), Y(this.beacon.y), 3 * k, 2 * k);
      c.fillStyle = '#ffd0d0';
      c.fillRect(X(this.beacon.x), Y(this.beacon.y), k, k);
    }
    const p = (t % 7000) / 900;
    if (p < 1) {
      const sx = this.W * 0.9 - p * 90, sy = 18 + p * 40;
      for (let k = 0; k < 10; k++) {
        c.fillStyle = k === 0 ? '#ffffff' : k < 4 ? '#c8d0ff' : '#5a64a8';
        c.fillRect(Math.round(sx + k * 2), Math.round(sy - k * 0.9), 1, 1);
      }
    }
  }

  padClouds(t) {
    return this.cloudLayer(t, 0, false);
  }

  /**
   * Clouds drifting sideways, scrolled vertically by the camera (scroll = px climbed at ground depth).
   * Each cloud sits at its own depth (f) and wraps around a band taller than the screen; every wrap
   * is a cloud higher up, and none are left above the cloud ceiling. At scroll 0 this is the pad sky.
   */
  cloudLayer(t, scroll, flying) {
    const { W, H } = this;
    const night = this.P.key === 'night';
    const top = -Math.round(H * 0.55), span = H * 1.6 + 40;
    const kmPerPx = 28 / (H * 1.05);
    const defs = [
      { s: 2, xs: 90, xo: 30, xw: 70, xd: 66, y: 0.14, f: 1.3, ceil: 46 },
      { s: 0, xs: 120, xo: 170, xw: 60, xd: 50, y: 0.27, f: 1.6, ceil: 40 },
      // At night the pad sky only has the first two; these two wait above the screen instead
      { s: 1, xs: 75, xo: 90, xw: 40, xd: 36, y: night ? -0.2 : 0.4, f: 1.9, ceil: 44 },
      { s: 3, xs: 140, xo: 200, xw: 30, xd: 28, y: night ? -0.42 : 0.5, f: 2.2, ceil: 38 },
    ];
    if (flying) defs.push(
      { s: 0, xs: 105, xo: 20, xw: 60, xd: 50, y: -0.15, f: 1.45, ceil: 42 },
      { s: 2, xs: 160, xo: 130, xw: 70, xd: 66, y: -0.32, f: 1.75, ceil: 48 },
      { s: 3, xs: 85, xo: 60, xw: 30, xd: 28, y: -0.48, f: 2.05, ceil: 36 },
    );
    const list = [];
    for (const d of defs) {
      const pos = d.y * H - top + scroll * d.f;
      const lap = Math.floor(pos / span); // 0 = the cloud we started under, 1 = the next one up...
      if (lap * span * kmPerPx / d.f > d.ceil) continue;
      list.push({ s: d.s, x: ((t / d.xs + d.xo) % (W + d.xw)) - d.xd, y: top + pos - lap * span });
    }
    return list;
  }

  // ================================================================ visitors (rare things flying past)

  buildVisitorSprites() {
    this.santa = V.santaFrames(3);
    this.ufo = V.ufoSprite();
    this.galaxies = V.GALAXY_LOOKS.map((g, i) => V.galaxySprite(g.R, g.tilt, g.turn, g.cols, g.arms, i + 5).canvas);
    const cm = V.cometSprite();
    this.comet = { canvas: cm.buf.canvas, head: cm.head };
    this.shootStar = V.shootingStar(12).canvas;
    this.chute = V.parachute().canvas;
    this.wxBalloons = {};
  }

  sight(id) {
    this.onSight?.(id);
  }

  /** Each part of the trip (pad, flight, space) has its own visitors and timers. */
  enterZone(zone) {
    if (zone === this.zone) return;
    this.zone = zone;
    this.visitors = [];
    this.nextVisit = {};
    this.auroraSeen = false;
    this.wxDone = false;
    this.ufoReady = 0;
  }

  /** Time for another `key`? The first comes `first` s after entering the zone, then every min..max s. */
  due(key, t, first, min, max) {
    const n = this.nextVisit;
    if (n[key] === undefined) n[key] = t + first * 1000;
    if (t < n[key]) return false;
    n[key] = t + (min + Math.random() * (max - min)) * 1000;
    return true;
  }

  visit(kind, t, o = {}) {
    const layer = kind === 'ufo' ? 'front' : 'back';
    this.visitors.push({ kind, layer, t0: t, ...o });
    this.sight({ santa: 'santa', wx: null, shoot: 'shootingstar', galaxy: 'galaxy', comet: 'comet', sattrain: 'sattrain', ufo: 'ufo' }[kind]);
  }

  spawnVisitors(t, v) {
    const { W, H } = this;
    const R = Math.random;
    const side = () => (R() < 0.5 ? -1 : 1);
    if (this.zone === 'pad') {
      if (this.season.santa && this.due('santa', t, 6, 30, 50)) this.visit('santa', t, { y: H * (0.22 + R() * 0.1), sp: 30, dy: 0 }); // below the logo
    } else if (this.zone === 'flight') {
      const alt = clamp(v.alt);
      if (this.season.santa && alt < 0.55 && this.due('santa', t, 4, 25, 40)) this.visit('santa', t, { y: H * (0.06 + R() * 0.12), sp: 42, dy: 14 });
      if (!this.wxDone && alt > 0.22 && alt < 0.34) {
        this.wxDone = true;
        this.visit('wx', t, { x: W * (R() < 0.5 ? 0.2 : 0.8), km0: alt * 100 + 4 });
      }
      if (alt > 0.72 && this.due('shoot', t, 0.3, 0.8, 2.6)) this.visit('shoot', t, { x: W * (0.3 + R() * 0.8), y: H * R() * 0.35 });
    } else {
      if (this.due('galaxy', t, 3, 22, 38)) {
        const g = (R() * this.galaxies.length) | 0;
        const cv = this.galaxies[g];
        const room = Math.max(0, W * 0.36 - cv.width); // keep clear of the rocket in the middle
        this.visit('galaxy', t, { g, x: side() < 0 ? R() * room : W - cv.width - R() * room, y: -cv.height + R() * (H * 0.3 + cv.height) });
      }
      if (this.due('comet', t, 16, 40, 70)) this.visit('comet', t, { dir: side(), y0: H * (0.04 + R() * 0.2) });
      if ((v.milestone ?? 0) <= 1 && this.due('sattrain', t, 6, 35, 50)) this.visit('sattrain', t, { dir: side(), y0: H * (0.06 + R() * 0.3) });
      if ((v.streak || 0) >= 5 && t >= this.ufoReady && !this.visitors.some((o) => o.kind === 'ufo')) {
        this.ufoReady = t + 45000;
        this.visit('ufo', t, { side: side(), y: H * (0.12 + R() * 0.1) });
      }
    }
  }

  drawVisitors(t, layer) {
    this.visitors = this.visitors.filter((o) => o.layer !== layer || this['draw_' + o.kind](o, t) !== false);
  }

  draw_santa(o, t) {
    const c = this.ctx, s = this.santa;
    const age = (t - o.t0) / 1000;
    const x = Math.round(this.W + 8 - age * o.sp);
    if (x < -s.w - 30) return false;
    const y = Math.round(o.y + Math.sin(age * 2.5) * 3 + age * o.dy);
    const f = ((t / 180) | 0) % 2;
    c.drawImage(s.frames[f], x, y);
    if (((t / 300) | 0) % 2) {
      c.fillStyle = 'rgba(255,90,90,0.45)';
      c.fillRect(x + s.nose.x - 1, y + s.nose.y - f - 1, 3, 3);
    }
    if (Math.random() < 0.5)
      this.particles.push({ kind: 'spark', x: x + s.w - 2, y: y + 9, vx: 18 + Math.random() * 14, vy: (Math.random() - 0.5) * 10, life: 0.5, max: 0.7, c: Math.random() < 0.5 ? '#ffe680' : '#ffffff' });
  }

  wxBalloon(r) {
    return (this.wxBalloons[r] ||= V.weatherBalloon(r).canvas);
  }

  draw_wx(o, t) {
    // Pinned to a real altitude (like the plane and balloon in drawFlightPhase), so it slides past as the rocket climbs
    const c = this.ctx, H = this.H;
    const age = (t - o.t0) / 1000;
    const popAt = 9;
    const km = age < popAt ? o.km0 + age * 0.5 : o.km0 + popAt * 0.5 - (age - popAt) * 1.2;
    const y = Math.round(H * 0.3 + ((this.flightCam ?? 0) - km * ((H * 1.05) / 28)) * 1.6);
    const x = o.x + Math.sin(age * 0.9) * 4;
    if (y > -30 && y < H && !o.seen) { o.seen = true; this.sight('wxballoon'); }
    if (age < popAt) {
      // Swells as the air thins
      const r = Math.round(3 + age * 0.6);
      const cv = this.wxBalloon(r);
      c.drawImage(cv, Math.round(x - cv.width / 2), y - r - 1);
      return;
    }
    if (!o.popped) {
      o.popped = true;
      if (o.seen && y > -10 && y < H + 10) {
        this.sparks(x, y, '#ffffff', 22);
        this.puff(x, y, 2);
      }
    }
    if (age > 40) return false;
    c.drawImage(this.chute, Math.round(x - 4), y);
  }

  draw_shoot(o, t) {
    const c = this.ctx;
    const age = (t - o.t0) / 1000;
    if (age > 0.7) return false;
    c.globalAlpha = 1 - age / 0.7;
    c.drawImage(this.shootStar, Math.round(o.x - age * 170), Math.round(o.y + age * 94));
    c.globalAlpha = 1;
  }

  draw_galaxy(o, t) {
    const c = this.ctx, cv = this.galaxies[o.g];
    o.y += this.dt * 5 * (0.5 + (this.spd ?? 0.5));
    if (o.y > this.H + 2) return false;
    c.globalAlpha = 0.9 * clamp((t - o.t0) / 2500);
    c.drawImage(cv, Math.round(o.x), Math.round(o.y));
    c.globalAlpha = 1;
  }

  draw_comet(o, t) {
    const c = this.ctx, cm = this.comet, W = this.W;
    const p = (t - o.t0) / 13000;
    if (p > 1) return false;
    const x = o.dir > 0 ? -70 + p * (W + 140) : W + 70 - p * (W + 140);
    const y = o.y0 + p * this.H * 0.3;
    c.drawImage(cm.canvas, Math.round(x - cm.head.x), Math.round(y - cm.head.y));
  }

  draw_sattrain(o, t) {
    const c = this.ctx, W = this.W;
    const age = (t - o.t0) / 1000;
    const n = 12, gap = 7, d = Math.hypot(1, 0.3);
    const ux = o.dir / d, uy = 0.3 / d;
    const lead = age * 15;
    if (lead - n * gap > W + 20) return false;
    const x0 = o.dir > 0 ? -5 : W + 5;
    for (let i = 0; i < n; i++) {
      const s = lead - i * gap;
      c.fillStyle = ((t / 220 + i * 1.7) | 0) % 6 === 0 ? '#ffffff' : '#b8bce0';
      c.fillRect(Math.round(x0 + ux * s), Math.round(o.y0 + uy * s), 1, 1);
    }
  }

  draw_ufo(o, t) {
    const c = this.ctx, u = this.ufo, W = this.W;
    const age = (t - o.t0) / 1000;
    if (age > 8) return false;
    const hoverX = o.side < 0 ? W * 0.17 : W * 0.83;
    const offX = o.side < 0 ? -30 : W + 30;
    let x = hoverX, y = o.y + Math.sin(age * 3) * 2;
    if (age < 1.4) x = offX + (hoverX - offX) * ease(age / 1.4);
    else if (age > 6.6) {
      const k = (age - 6.6) / 1.4;
      x = hoverX - o.side * k * k * (W * 0.9);
      y -= k * k * 140;
    }
    x = Math.round(x - 9); y = Math.round(y);
    if (age > 1.6 && age < 6.4) {
      // Tractor beam, sweeping bands of light
      for (let k = 0; k < 34; k++) {
        const hw = 2 + k * 0.33;
        const band = ((k - ((t / 50) | 0)) % 7 + 7) % 7 === 0;
        c.fillStyle = band ? 'rgba(200,255,200,0.4)' : 'rgba(140,255,170,0.18)';
        c.fillRect(Math.round(x + 9 - hw), y + 9 + k, Math.round(hw * 2 + 1), 1);
      }
    }
    c.drawImage(u.canvas, x, y);
    const cols = ['#ff5a5a', '#ffd84a', '#5aff8a', '#5ab8ff'];
    u.lights.forEach((l, i) => {
      c.fillStyle = cols[(((t / 140) | 0) + i) % 4];
      c.fillRect(x + l.x, y + l.y, 1, 1);
    });
  }

  // ================================================================ seasonal decorations

  drawTowerLights(t, dy = 0, cam = null) {
    if (!this.season.lights) return;
    const c = this.ctx, tx = this.towerX, top = this.padTop - 124 + (cam ? 0 : dy);
    if (!cam && top > this.H) return;
    const X = (x) => (cam ? cam.sx(x) : x), Y = (y) => (cam ? cam.sy(y) : y), k = cam ? cam.zi : 1;
    const box = (x, y, w, h) => c.fillRect(X(x), Y(y), w * k, h * k);
    const cols = ['#ff4a4a', '#ffd84a', '#5ae07a', '#5ab8ff'];
    const step = (t / 450) | 0;
    let i = 0;
    for (let y = top + 4; y < top + 120; y += 6, i++) {
      c.fillStyle = cols[(i + step) % 4];
      box(tx - 1, y, 1, 2);
      c.fillStyle = cols[(i + step + 2) % 4];
      box(tx + 10, y + 3, 1, 2);
    }
    for (let x = tx - 13; x < tx + 10; x += 4, i++) {
      c.fillStyle = cols[(i + step) % 4];
      box(x, top + 2, 1, 1);
    }
    // A star on top of the antenna
    c.fillStyle = ((t / 700) | 0) % 2 ? '#fff6b0' : '#ffd84a';
    const sx = tx + 4, sy = top - 18;
    box(sx - 1, sy, 3, 1);
    box(sx, sy - 1, 1, 3);
  }

  drawSnowfall(t) {
    if (!this.season.snow) return;
    const { ctx: c, W, H } = this;
    c.fillStyle = this.P.key === 'night' ? '#c8d0f4' : '#ffffff';
    for (let i = 0; i < 48; i++) {
      const sp = 0.012 + (i % 5) * 0.005;
      const y = ((i * 137.7 + t * sp) % (H + 10)) - 5;
      const x = ((((i * 89.3 + Math.sin(t / 900 + i) * 6) % W) + W) % W);
      const big = i % 4 === 0;
      c.fillRect(Math.round(x), Math.round(y), big ? 2 : 1, big ? 2 : 1);
    }
  }

  // ================================================================ HUD

  drawLamps(lit, t, alarm = false) {
    const c = this.ctx, Hd = this.P.hud;
    const lw = Math.min(34, Math.floor((this.W - 30) / 5) - 10);
    const gap = 10;
    const x0 = Math.round((this.W - (5 * lw + 4 * gap)) / 2), y = this.H - 24;
    lit.forEach((on, i) => {
      const x = x0 + i * (lw + gap);
      c.fillStyle = Hd.frame;
      c.fillRect(x - 2, y - 2, lw + 4, 16);
      c.fillRect(x - 1, y - 3, lw + 2, 18);
      const red = alarm && ((t / 200) | 0) % 2;
      c.fillStyle = red ? '#ff4a4a' : on ? Hd.on : Hd.off;
      c.fillRect(x, y, lw, 12);
      c.fillStyle = on || red ? '#ffffff' : 'rgba(255,255,255,0.18)';
      c.fillRect(x + 2, y + 2, on && ((t / 300) | 0) % 2 ? 8 : 5, 2);
      if (!on) {
        c.fillStyle = 'rgba(0,0,0,0.18)';
        c.fillRect(x, y + 9, lw, 3);
      }
    });
  }

  drawCountdown(t, value, max) {
    const c = this.ctx, W = this.W;
    const sec = Math.max(0, Math.ceil(value));
    const urgent = value <= 3;
    if (sec !== this.lastSec) { this.lastSec = sec; this.secT = t; }
    const pop = t - (this.secT || 0) < 140;
    const pw = 128, ph = 62;
    const px = Math.round(W / 2 - pw / 2), py = 6;
    // Plate
    c.fillStyle = 'rgba(8,6,24,0.62)';
    c.fillRect(px + 1, py, pw - 2, ph);
    c.fillRect(px, py + 1, pw, ph - 2);
    const blink = urgent && ((t / 220) | 0) % 2;
    c.fillStyle = blink ? '#ff4a4a' : 'rgba(255,255,255,0.35)';
    c.fillRect(px + 1, py, pw - 2, 1);
    c.fillRect(px, py + 1, 1, ph - 2);
    c.fillStyle = blink ? '#a01a2a' : 'rgba(0,0,0,0.45)';
    c.fillRect(px + 1, py + ph - 1, pw - 2, 1);
    c.fillRect(px + pw - 1, py + 1, 1, ph - 2);
    c.fillStyle = '#c8c8d8';
    for (const [rx, ry] of [[3, 3], [pw - 5, 3], [3, ph - 5], [pw - 5, ph - 5]]) c.fillRect(px + rx, py + ry, 2, 2);
    drawText(c, 'LAUNCH IN', W / 2, py + 5, { color: urgent ? '#ff9a8a' : '#c8d0ff', align: 'center' });
    // Digits
    const grad = urgent ? ['#ffffff', '#ffc0b0', '#ff6a5a', '#d02a3a'] : ['#ffffff', '#fff6b0', '#ffd040', '#ff9020'];
    const extrude = urgent ? '#6a0a1a' : '#8a3a1a';
    const scale = pop ? 5 : 4;
    const digits = fancyText(String(sec).padStart(2, '0'), { scale, grad, extrude, depth: scale === 5 ? 3 : 2, outline: '#14081e' });
    const tm = fancyText('T-', { scale: 2, grad: ['#ffffff', '#c8d0ff', '#8a94d8'], extrude: '#2a2a5a', depth: 1, outline: '#14081e' });
    const jx = urgent ? (((t / 40) | 0) % 3) - 1 : 0;
    const dy = py + 15 - (pop ? 3 : 0);
    const total = tm.width + 2 + digits.width;
    const x0 = Math.round(W / 2 - total / 2) + jx;
    c.drawImage(tm, x0, py + 25);
    c.drawImage(digits, x0 + tm.width + 2, dy);
    // LED bar
    const segs = 16, sw = 6, gap = 1;
    const bw = segs * (sw + gap) - gap;
    const bx = Math.round(W / 2 - bw / 2), by = py + ph - 9;
    const frac = clamp(value / max);
    const litN = Math.ceil(segs * frac);
    for (let i = 0; i < segs; i++) {
      const on = i < litN;
      const col = frac > 0.5 ? '#6ae06a' : frac > 0.25 ? '#ffd84a' : '#ff5a4a';
      c.fillStyle = on ? col : '#2a2840';
      c.fillRect(bx + i * (sw + gap), by, sw, 4);
      if (on) { c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(bx + i * (sw + gap), by, sw, 1); }
    }
  }

  drawAltGauge(alt, t) {
    const c = this.ctx, H = this.H, W = this.W;
    const gx = W - 12, gy0 = 30, gh = H - 70;
    c.fillStyle = 'rgba(8,6,24,0.55)';
    c.fillRect(gx - 2, gy0 - 2, 9, gh + 4);
    // Danger zone
    const dz = Math.round(gh * 0.15);
    for (let y = 0; y < dz; y++) {
      c.fillStyle = ((y + ((t / 120) | 0)) >> 1) % 2 ? '#ff4a4a' : '#7a1a2a';
      c.fillRect(gx, gy0 + gh - dz + y, 5, 1);
    }
    c.fillStyle = '#3a3a6a';
    c.fillRect(gx, gy0, 5, gh - dz);
    const my = Math.round(gy0 + gh - gh * clamp(alt));
    const low = alt < 0.15;
    if (!low) {
      c.fillStyle = '#6ad8f0';
      c.fillRect(gx + 1, my, 3, gy0 + gh - dz - my);
    }
    // Ticks every 10 km
    c.fillStyle = 'rgba(255,255,255,0.5)';
    for (let k = 0; k <= 10; k++) c.fillRect(gx - 2, Math.round(gy0 + gh - (gh * k) / 10), 2, 1);
    // Marker
    c.fillStyle = low && ((t / 200) | 0) % 2 ? '#ff4a4a' : '#ffffff';
    c.fillRect(gx - 4, my - 1, 11, 3);
    drawText(c, 'KM', gx + 3, gy0 - 12, { color: '#ffffff', shadow: '#000000', align: 'center' });
  }

  drawShieldBar(field, t) {
    const c = this.ctx, W = this.W, H = this.H;
    const bw = W - 60, bx = 30, by = H - 20;
    c.fillStyle = 'rgba(8,6,24,0.7)';
    c.fillRect(bx - 3, by - 3, bw + 6, 12);
    const low = field < 0.3;
    const segs = 20;
    const sw = (bw - (segs - 1)) / segs;
    for (let i = 0; i < segs; i++) {
      const on = i < Math.ceil(segs * clamp(field));
      const f = i / segs;
      let col = f < 0.3 ? '#ff5a4a' : f < 0.55 ? '#ffd84a' : SPACE.field[1];
      if (low && on && ((t / 180) | 0) % 2) col = '#ffffff';
      c.fillStyle = on ? col : '#22203a';
      c.fillRect(Math.round(bx + i * (sw + 1)), by, Math.round(sw), 6);
    }
    drawText(c, 'SHIELD', bx, by - 12, { color: low ? '#ff8a8a' : SPACE.field[0], shadow: '#000000' });
  }

  logoScale() {
    let scale = 4;
    while (scale > 2 && textWidth('CALCUNAUT', scale) > this.W - 20) scale--;
    return scale;
  }

  /** The lowest row the home-screen logo reaches as it bobs. */
  logoBottom() {
    return 16 + 7 * this.logoScale() + 7;
  }

  drawLogo(t) {
    const c = this.ctx;
    const scale = this.logoScale();
    const logo = fancyText('CALCUNAUT', { scale, grad: ['#ffffff', '#fff6b0', '#ffd040', '#ff9020', '#e8454a'], extrude: '#5a1a3a', depth: 3, outline: '#14081e' });
    const bob = Math.round(Math.sin(t / 700) * 2);
    c.drawImage(logo, Math.round(this.W / 2 - logo.width / 2), 14 + bob);
  }

  /** Home screen: the rocket's name with tap arrows, a hint if it is locked, and one dot per design. */
  drawRocketLabel(t, info) {
    const c = this.ctx;
    const x = this.padCx, top = this.padTop - 73;
    const pulse = ((t / 400) | 0) % 2;
    const name = info.locked ? 'LOCKED' : info.name.toUpperCase();
    const w = textWidth(name, 1);
    let y = top - (info.locked ? 30 : 20);
    drawText(c, name, x, y, { color: info.locked ? '#c8c0e0' : '#ffffff', outline: '#14081e', align: 'center' });
    drawText(c, '<', x - w / 2 - 8 - pulse, y, { color: '#ffd84a', outline: '#14081e', align: 'center' });
    drawText(c, '>', x + w / 2 + 8 + pulse, y, { color: '#ffd84a', outline: '#14081e', align: 'center' });
    if (info.locked) {
      y += 10;
      drawText(c, info.hint.toUpperCase(), x, y, { color: '#ffd84a', outline: '#14081e', align: 'center' });
    }
    y += 10;
    const n = info.count, gap = 5, x0 = Math.round(x - ((n - 1) * gap) / 2);
    for (let i = 0; i < n; i++) {
      const cx = x0 + i * gap;
      c.fillStyle = '#14081e';
      c.fillRect(cx - 2, y - 1, 4, 4);
      c.fillStyle = i === info.index ? '#ffd84a' : info.unlocked[i] ? '#ffffff' : '#5a5274';
      c.fillRect(cx - 1, y, 2, 2);
    }
  }

  drawBanners(t) {
    const c = this.ctx;
    this.banners = this.banners.filter((b) => t - b.t0 < b.ms);
    for (const b of this.banners) {
      const age = t - b.t0;
      if (age < 0) continue;
      const grad = b.style === 'bad'
        ? ['#ffffff', '#ffc0b0', '#ff5a4a', '#b02030']
        : b.style === 'info'
          ? ['#ffffff', '#c8f8ff', '#6ad8f0', '#3a8ad0']
          : ['#ffffff', '#fff6b0', '#ffd040', '#ff9020'];
      const extrude = b.style === 'bad' ? '#5a0a1a' : b.style === 'info' ? '#1a2a6a' : '#8a3a1a';
      const lines = b.text.split('\n');
      let scale = 4;
      while (scale > 2 && Math.max(...lines.map((l) => textWidth(l, scale))) > this.W - 16) scale--;
      if (age < 120) scale += 1;
      const y0 = Math.round(this.H * 0.12);
      if (age > b.ms - 250 && ((age / 60) | 0) % 2) continue;
      lines.forEach((ln, i) => {
        const cv = fancyText(ln, { scale, grad, extrude, depth: 2 });
        c.drawImage(cv, Math.round(this.W / 2 - cv.width / 2), y0 + i * (7 * scale + 8));
      });
    }
  }

  // ================================================================ phases

  render(t, v) {
    const dt = Math.min(0.05, Math.max(0, (t - this.lastT) / 1000));
    this.lastT = t;
    this.dt = dt;
    this.enterZone({ flight: 'flight', crash: 'flight', separation: 'space', space: 'space', destroyed: 'space', approach: 'space', docked: 'space', story: 'space', later: 'space' }[v.phase] || 'pad');
    const c = this.ctx;
    c.save();
    c.fillStyle = '#000';
    c.fillRect(0, 0, this.W, this.H);
    if (t < this.shakeUntil) {
      const a = this.shakeAmt;
      c.translate(Math.round((Math.random() - 0.5) * 2 * a), Math.round((Math.random() - 0.5) * 2 * a));
    }
    this.pcam = null;
    switch (v.phase) {
      case 'home':
      case 'pad':
        if (this.flightView) {
          this.flightView = null;
          this.sepDone = {};
          this.spaceScroll = 0;
        }
        this.drawPadPhase(t, v);
        break;
      case 'liftoff':
      case 'abort':
        this.drawPadPhase(t, v);
        break;
      case 'flight':
      case 'crash':
        this.drawFlightPhase(t, v);
        break;
      case 'separation':
      case 'space':
      case 'destroyed':
      case 'approach':
      case 'docked':
        this.drawSpacePhase(t, v);
        break;
      case 'story':
        this.drawStory(t, v.story);
        break;
      case 'later':
        Story.drawLaterCard(c, this.W, this.H, v.later.el, v.later.main, v.later.sub);
        if (v.later.warm) this.planet(v.later.warm); // nothing moves on the card: a good moment to draw the next big body
        break;
    }
    this.updateAndDrawParticles(dt);
    c.restore();
    // HUD (not shaken)
    if (v.phase === 'home') {
      this.drawLogo(t);
      if (v.rocket) this.drawRocketLabel(t, v.rocket);
      if (v.hangarNew) this.drawHangarLabel(t);
    } else if (v.phase === 'pad') {
      this.drawLamps(v.boosters, t);
      this.drawCountdown(t, v.countdown, v.countdownMax);
    } else if (v.phase === 'abort') {
      this.drawLamps(v.boosters, t, true);
    } else if (v.phase === 'flight') {
      this.drawAltGauge(v.alt, t);
    } else if (v.phase === 'separation' && this.flightView && v.sepT < 0.3) {
      c.globalAlpha = 1 - ease(clamp(v.sepT / 0.3));
      this.drawAltGauge(this.flightView.alt, t);
      c.globalAlpha = 1;
    } else if (v.phase === 'space' || v.phase === 'approach') {
      c.globalAlpha = ease(clamp((v.spaceAge ?? SPACE_ENTRY_SECS) / SPACE_ENTRY_SECS));
      this.drawShieldBar(v.field, t);
      c.globalAlpha = 1;
    }
    this.drawBanners(t);
    if (this.flashA > 0.01) {
      c.globalAlpha = this.flashA;
      c.fillStyle = this.flashColor;
      c.fillRect(0, 0, this.W, this.H);
      c.globalAlpha = 1;
      this.flashA *= Math.pow(0.02, dt);
    }
    // Spare time on the home screen, or while the countdown runs, goes to drawing the close-ups ahead
    if (v.phase === 'home' || (v.phase === 'pad' && v.padT > ZOOM_IN_SECS)) this.warmPadZoom(3);
  }

  // ================================================================ launch pad, close up and wide

  /** Where the rocket stands (its top-left, in world pixels) lt seconds into a liftoff of dur seconds (lt < 0: on the pad). */
  padRocketAt(lt, dur, sway = 0) {
    // Climb progress 0..1; it also drifts the rocket from the pad over to where drawFlightPhase draws it
    // (centred, swaying), so the hand-over to flight has no sideways jump
    const f = lt > 0 ? ease(clamp((lt - 0.4) / (dur - 0.4)) ** 1.6) : 0;
    return { x: this.padCx + (this.W / 2 - this.padCx + sway) * f - 19, y: this.padTop - 73 - (this.padTop - 73 - this.flightY) * f };
  }

  /**
   * The camera at zoom z with the rocket's top-left at (rx, ry): close up, the rocket sits a little left of
   * centre (so the tower shows) with its middle between the countdown and the lamps; zoomed out, it heads
   * for exactly the wide shot the flight phase starts from. The view never leaves the world.
   */
  /** The camera's zoom lt seconds into a liftoff of dur seconds. */
  liftZoom(lt, dur) {
    return this.closeZ ** (1 - ease(clamp((lt - 0.3) / (dur - 0.3))));
  }

  camFor(z, rx, ry) {
    const { W, H } = this;
    const k = clamp((this.closeZ - z) / (this.closeZ - 1));
    const cx = rx + 28 - 9 * k, cy = ry + 38.5 - 21 / z + (0.1 * H - 38.5 + 21 / z) * k;
    const hw = W / (2 * z), hh = H / (2 * z);
    return { z, cx: clamp(cx, hw, W - hw), cy: clamp(cy, hh, H - hh) };
  }

  /** What one depth of the scenery shows through the camera: its zoom, centre and world rectangle. */
  layerView(cam, layer) {
    const { W, H } = this, d = DEPTHS[layer];
    const zl = 1 + (cam.z - 1) * d, cx = W / 2 + (cam.cx - W / 2) * d, cy = H / 2 + (cam.cy - H / 2) * d;
    return { zl, cx, cy, rect: [cx - W / (2 * zl), cy - H / (2 * zl), cx + W / (2 * zl), cy + H / (2 * zl)] };
  }

  /** Work out which bits of the scenery the pad camera can see at each zoom, before any of it is drawn. */
  planPadZoom() {
    const pl = new PadLevels(this);
    const look = (z, rx, ry) => {
      const cam = this.camFor(Math.round(z * 40) / 40, rx, ry);
      for (const layer in DEPTHS) {
        const lv = this.layerView(cam, layer), [x0, y0, x1, y1] = lv.rect, m = 4; // room for shake and sway
        if (lv.zl > 1) pl.cover(layer, lv.zl, x0 - m, y0 - m, x1 + m, y1 + m);
      }
    };
    const r0 = this.padRocketAt(-1, LIFT_SECS);
    for (let i = 1; i <= 160; i++) look(this.closeZ ** (i / 160), r0.x, r0.y); // zooming in
    for (let lt = 0; lt <= LIFT_SECS; lt += 0.01) { // pulling back
      const r = this.padRocketAt(lt, LIFT_SECS);
      look(this.liftZoom(lt, LIFT_SECS), r.x, r.y);
    }
    pl.plan();
    this.padLevels = pl;
    this.puffCache = new Map();
  }

  /** The rocket drawn close up at zoom z (cached per 1/40 of zoom). */
  closeup(z) {
    const q = Math.round(z * 40);
    let cu = this.closeups.get(q);
    if (!cu) {
      const { buf, ox, oy } = rocketCloseup(this.rocketId || 'classic', this.P, this.paint, q / 40, { frost: true, helmet: this.helmet });
      cu = { cv: buf.canvas, ox, oy };
      this.closeups.set(q, cu);
    }
    return cu;
  }

  /** Spend up to ms milliseconds drawing close-up scenery and rockets before they are needed. */
  warmPadZoom(ms) {
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      if (this.padLevels.step()) continue;
      if (this.rocketLocked) return;
      let q = 41;
      const top = Math.round(this.closeZ * 40);
      while (q <= top && this.closeups.has(q)) q++;
      if (q > top) return;
      this.closeup(q / 40);
    }
  }

  /** A smoke puff of radius r (in screen pixels), cached. */
  puffAt(r, dark = false) {
    r = Math.max(1, Math.round(r));
    const key = (dark ? 'd' : 'l') + r;
    let cv = this.puffCache.get(key);
    if (!cv) {
      cv = S.smokePuff(dark ? DARK_SMOKE : this.P.smoke, r).canvas;
      this.puffCache.set(key, cv);
    }
    return cv;
  }

  drawPadPhase(t, v) {
    const { ctx: c, H } = this;
    const onPad = v.phase !== 'home';
    const lifting = v.phase === 'liftoff';
    const lt = lifting ? v.liftT || 0 : -1, dur = v.liftDur || LIFT_SECS;
    const lit = lifting ? ALL : v.boosters || NONE;
    const count = lit.filter(Boolean).length;
    const rk = this.padRocketAt(lt, dur, Math.round(Math.sin(t / 500) * 2));
    // Zoom: in from the wide shot as the mission starts, held through the countdown, out again at liftoff
    let z = lifting ? this.liftZoom(lt, dur) : onPad ? this.closeZ ** ease(clamp((v.padT ?? 99) / ZOOM_IN_SECS)) : 1;
    z = Math.round(z * 40) / 40;
    const cam = this.camFor(z, rk.x, rk.y);
    cam.ox = Math.round(this.W / 2 - cam.cx * z);
    cam.oy = Math.round(H / 2 - cam.cy * z);
    cam.zi = Math.max(1, Math.round(z));
    cam.fx = (x) => x * z + cam.ox;
    cam.fy = (y) => y * z + cam.oy;
    cam.sx = (x) => Math.round(x * z) + cam.ox;
    cam.sy = (y) => Math.round(y * z) + cam.oy;
    if (z > 1) this.pcam = cam;

    c.drawImage(this.padBack, 0, 0);
    this.drawTwinkles(t);
    this.drawClouds(this.padClouds(t));
    this.drawBirds(t, 5, H * 0.32);
    if (this.P.key === 'night') this.drawNightExtras(t, 0, cam);
    this.spawnVisitors(t, v);
    this.drawVisitors(t, 'back');
    if (z === 1) c.drawImage(this.padFront, 0, 0);
    else this.drawPadLevels(cam);
    if (v.phase === 'home') { // the hangar doors slide open when it is tapped, and shut again on the way back
      const d = this.hangarTarget - this.hangarOpen;
      this.hangarOpen += Math.sign(d) * Math.min(Math.abs(d), this.dt / 0.45);
      if (z === 1) this.drawHangar(t);
    } else this.hangarOpen = this.hangarTarget = 0;
    this.drawTowerLights(t, 0, cam);
    if (onPad && ((t / 400) | 0) % 2) { // warning lights on the pad
      c.fillStyle = '#ffb020';
      for (const lx of [this.padCx - 31, this.padCx + 29]) c.fillRect(cam.sx(lx), cam.sy(this.padTop - 4), cam.zi, cam.zi);
    }
    this.drawArms(lt, cam);
    if (v.phase === 'home') this.ground.draw(c, t); // little scenes on the ground now and then
    else this.ground.reset();
    // Smoke
    const smoke = lifting ? 5 + Math.min(10, lt * 6) : v.phase === 'abort' ? 6 : count;
    if (smoke > 0) this.drawPadSmoke(t, smoke, cam);
    if (lifting) this.drawExhaust(lt, dur, cam);
    if (v.phase === 'abort' && Math.random() < 0.15) this.puff(this.padCx + (Math.random() - 0.5) * 30, this.padTop - 4, 1, true);
    // Rocket and flames; with four boosters lit it strains against the clamps
    const flame = lifting ? 8 + Math.min(14, lt * 10) : 3 + count;
    const shake = !lifting && count >= 4 ? (((t / 45) | 0) % 2) : 0;
    if (z === 1) this.drawRocket(rk.x + shake, rk.y, lit, t, flame, false, lifting);
    else this.drawCloseRocket(rk, lit, t, flame, lifting, shake * Math.min(2, cam.zi), cam);
    if (onPad) {
      this.drawSteam(t, lt, cam);
      if (count > 0) this.drawDeluge(t, cam);
      if (lifting) this.drawIce(lt, dur, cam);
    }
    this.drawSnowfall(t);
  }

  /** The three depths of scenery, each from its zoom level nearest above, shrunk a little to fit. */
  drawPadLevels(cam) {
    const c = this.ctx, { W, H } = this;
    for (const layer of ['far', 'near', 'ground']) {
      const v = this.layerView(cam, layer);
      const lv = this.padLevels.get(layer, v.zl, v.rect);
      const k = v.zl / lv.L;
      const x = layer === 'ground' ? cam.sx(lv.x0) : Math.round((lv.x0 - v.cx) * v.zl + W / 2);
      const y = layer === 'ground' ? cam.sy(lv.y0) : Math.round((lv.y0 - v.cy) * v.zl + H / 2);
      c.drawImage(lv.cv, x, y, Math.round(lv.cv.width * k), Math.round(lv.cv.height * k));
    }
  }

  /** Gantry arms: wide, they swing away at liftoff; close up, they pull back into the tower. */
  drawArms(lt, cam) {
    const c = this.ctx, z = cam.z;
    if (z === 1) {
      if (lt < 0) c.drawImage(this.arms, 0, 0);
      else if (lt < 0.6) c.drawImage(this.arms, Math.round(lt * 30), 0);
      return;
    }
    const T = this.P.tower, tx = this.towerX, k = lt <= 0 ? 0 : ease(clamp(lt / 0.7));
    for (const [ay, ax0] of [[this.padTop - 62, this.padCx + 6], [this.padTop - 34, this.padCx + 12]]) {
      const xs = ax0 + (tx - 1 - ax0) * k;
      if (xs >= tx - 1.01) continue;
      for (let Y = cam.sy(ay); Y < cam.sy(ay + 4); Y++)
        for (let X = cam.sx(xs); X < cam.sx(tx); X++) {
          const wx = (X + 0.5 - cam.ox) / z, wy = (Y + 0.5 - cam.oy) / z, ry = wy - ay;
          let col;
          if (ry < 1) col = T[0];
          else if (ry >= 3) col = T[2];
          else if (z >= 1.8) { // a little truss
            const u = (((wx - tx) % 3) + 3) % 3;
            if (Math.abs(u - (ry - 1) * 1.5) < 0.45 || u < 0.4) col = T[1];
            else continue;
          } else col = (Math.floor(wx) + Math.floor(wy)) % 3 === 0 ? T[2] : T[1];
          if (wx - xs < 1) col = this.P.concrete[3];
          c.fillStyle = col;
          c.fillRect(X, Y, 1, 1);
        }
    }
  }

  /** The rocket close up, with its flames (and exhaust trail once it lifts off). dx = shake in screen pixels. */
  drawCloseRocket(rk, lit, t, flameLen, lifting, dx, cam) {
    const c = this.ctx, z = cam.z;
    const ends = [];
    const lenOf = (i) => (this.fire.core.includes(i) ? flameLen * 1.4 : flameLen);
    if (lifting && !this.rocketLocked) this.nozzles.forEach((n, i) => {
      if (lit[i]) ends.push({ i, x: cam.sx(rk.x + n.x) + dx, y: cam.sy(rk.y + n.y + Math.round(lenOf(i) * 0.7)) });
    });
    this.trail.step(c, this.dt, ends);
    this.nozzles.forEach((n, i) => {
      if (!lit[i]) return;
      const len = lenOf(i);
      this.drawFlame(cam.sx(rk.x + n.x) + dx, cam.sy(rk.y + n.y), n.w - (i === 2 ? 2 : 1), Math.round(len), t, i, c, z, i === 2);
      this.spit(rk.x + n.x, rk.y + n.y + len * this.fire.len * 0.8, i, this.dt);
    });
    const cu = this.closeup(z);
    c.drawImage(cu.cv, cam.sx(rk.x - cu.ox) + dx, cam.sy(rk.y - cu.oy));
  }

  drawPadSmoke(t, level, cam) {
    const c = this.ctx, z = cam.z;
    const n = Math.round(4 + level * 3);
    for (let i = 0; i < n; i++) {
      const ph = ((t / 1400) + i / n) % 1;
      const side = i % 2 ? 1 : -1;
      const x = this.padCx + side * (8 + ph * (16 + level * 9));
      const y = this.padTop + 4 - ph * (6 + (i % 3) * 3 + level);
      const j = Math.min(5, Math.floor(ph * 3 + level * 0.4));
      const puff = z === 1 ? this.puffs[j] : this.puffAt(PUFF_R[j] * z);
      c.drawImage(puff, Math.round(cam.fx(x) - puff.width / 2), Math.round(cam.fy(y) - puff.height / 2));
    }
  }

  /** A column of exhaust smoke left behind by the climbing rocket, gone by the time the flight phase takes over. */
  drawExhaust(lt, dur, cam) {
    const c = this.ctx, fade = clamp((dur - lt) / 0.8);
    for (let k = 15; k * 0.04 <= lt; k++) {
      const lk = k * 0.04, a = lt - lk;
      if (a > 2.6) continue;
      let r = (2 + a * 3.4) * (0.8 + hash(k, 2) * 0.4) * fade * this.fire.plume;
      if (a > 2.1) r *= (2.6 - a) / 0.5;
      if (r < 0.6) continue;
      const r0 = this.padRocketAt(lk, dur);
      const cv = this.puffAt(r * cam.z);
      const x = r0.x + 19 + (hash(k, 1) - 0.5) * (2 + a * 12) * Math.max(1, this.fire.plume), y = r0.y + 74 + (8 + Math.min(14, lk * 10)) * 0.9 + a * 4;
      c.drawImage(cv, Math.round(cam.fx(x) - cv.width / 2), Math.round(cam.fy(y) - cv.height / 2));
    }
  }

  /** Steam venting where the upper gantry arm meets the rocket, until just after liftoff. */
  drawSteam(t, lt, cam) {
    const c = this.ctx, ts = t / 1000, stop = lt >= 0 ? ts - lt + 0.2 : Infinity;
    for (let k = Math.floor((ts - 1.8) / 0.14); k * 0.14 <= ts; k++) {
      const tk = k * 0.14, a = ts - tk;
      if (a < 0 || a > 1.8 || tk > stop) continue;
      const cv = this.puffAt((0.8 + a * 2.2) * cam.z);
      c.globalAlpha = 0.8 * (1 - a / 1.8);
      c.drawImage(cv, Math.round(cam.fx(this.padCx + 7 + a * 9 + hash(k, 1) * 2) - cv.width / 2), Math.round(cam.fy(this.padTop - 60 - a * 5 - hash(k, 2) * 2) - cv.height / 2));
    }
    c.globalAlpha = 1;
  }

  /** Water arcing onto the pad from both sides, once a booster is lit. */
  drawDeluge(t, cam) {
    const c = this.ctx, ts = t / 1000, d = Math.max(1, Math.round(cam.z * 0.6));
    for (const side of [-1, 1])
      for (let i = 0; i < 26; i++) {
        const ph = (ts * 1.1 + i / 26 + (side > 0 ? 0.5 : 0)) % 1;
        c.fillStyle = i % 3 ? '#bfe6ff' : '#ffffff';
        c.fillRect(cam.sx(this.padCx + side * 31 - side * ph * 20), cam.sy(this.padTop - 1 - Math.sin(ph * Math.PI) * 9 * (0.7 + hash(i, side) * 0.3)), d, d);
      }
  }

  /** Ice shaken off the tanks as the rocket starts to climb. */
  drawIce(lt, dur, cam) {
    const c = this.ctx, d = Math.max(1, Math.round(cam.z * 0.6));
    for (let i = 0; i < 36; i++) {
      const ts = 0.3 + i * 0.045, a = lt - ts;
      if (a < 0 || a > 1.4) continue;
      const r0 = this.padRocketAt(ts, dur);
      c.fillStyle = i % 2 ? '#ffffff' : '#cfe8ff';
      c.fillRect(cam.sx(r0.x + 13 + hash(i, 1) * 12 + (hash(i, 2) - 0.5) * a * 8), cam.sy(r0.y + 46 + hash(i, 3) * 14 + 4 * a + 30 * a * a), d, d);
    }
  }

  skyForAltitude(alt) {
    const key = Math.round(clamp(alt) * 40);
    if (key === this.flightKey) return this.flightSky;
    this.flightKey = key;
    const k = clamp((key / 40 - 0.1) / 0.9) ** 1.2;
    const { W, H, P } = this;
    const stops = P.sky.map((col, i) => lerpHex(col, SPACE.bg[Math.min(SPACE.bg.length - 1, Math.floor((i / P.sky.length) * SPACE.bg.length))], k));
    const b = new Buf(W, H);
    vgradient(b, 0, 0, W, H, stops);
    if (k > 0.35) {
      const r = rng(55);
      const n = Math.round((k - 0.35) * 160 * (W * H) / (240 * 334));
      for (let i = 0; i < n; i++) b.set((r() * W) | 0, (r() * H) | 0, r() < 0.3 ? '#ffffff' : '#8a90c8');
    }
    this.flightSky = b.canvas;
    return this.flightSky;
  }

  /**
   * v: { alt 0..1 (sky), altKm (camera altitude), climb -1..1, boosters, speed, crashT? }
   * Everything in the world scrolls from the one camera altitude, each layer at its own depth, so
   * the scenery always moves the way the rocket really goes: down while climbing, up while falling.
   */
  drawFlightBackground(t, v) {
    const { ctx: c, W, H, P } = this;
    const alt = clamp(v.alt);
    const pxPerKm = (H * 1.05) / 28; // ground depth: the ground has dropped off screen by 28 km
    const cam = Math.max(0, v.altKm ?? v.alt * 100) * pxPerKm;
    const drop = Math.round(Math.min(cam, H * 1.05));
    // Camera speed in px/s at ground depth (+ = climbing), smoothed, for the speed lines
    const fdt = this.flightT == null || t - this.flightT > 200 ? 0 : (t - this.flightT) / 1000;
    const vel = fdt > 0 ? (cam - this.flightCam) / fdt : 0;
    this.flightT = t;
    this.flightCam = cam;
    this.camVel = (this.camVel || 0) + (vel - (this.camVel || 0)) * Math.min(1, fdt * 8);
    c.drawImage(this.skyForAltitude(alt), 0, 0);
    // Sun and stars are too far away to move; they just fade into the darker sky
    const backA = 1 - clamp((alt - 0.03) / 0.09);
    if (backA > 0) {
      c.globalAlpha = backA;
      c.drawImage(this.padBack, 0, 0);
      this.drawTwinkles(t);
      c.globalAlpha = 1;
    }
    if (drop < H) {
      c.drawImage(this.padFront, 0, drop);
      this.drawTowerLights(t, drop);
    }
    // Things at a fixed altitude: where they sit on screen seen from there, plus parallax (f = depth)
    const at = (km, f, y) => Math.round(y + (cam - km * pxPerKm) * f);
    const by = at(0, 1.3, H * 0.32);
    if (by < H + 10) this.drawBirds(t, 5, by);
    const py = at(11, 1.5, H * 0.25);
    if (py > -40 && py < H + 20) {
      const pp = (t / 7000) % 1;
      c.drawImage(this.plane, Math.round(W - pp * (W + 40)), py + Math.round(pp * 24));
    }
    const ly = at(31, 1.8, H * 0.3 + Math.sin(t / 1100) * 2);
    if (P.key !== 'night' && ly > -40 && ly < H + 10) c.drawImage(this.balloon, 22, ly);
    this.drawClouds(this.cloudLayer(t, cam, true));
    const ay = at(93, 1, H * 0.2);
    if (ay > -30 && ay < H) {
      if (!this.auroraSeen) { this.auroraSeen = true; this.sight('aurora'); }
      // Aurora ribbons near the edge of space
      for (let x = 0; x < W; x++) {
        const y = Math.round(ay + Math.sin(x * 0.05 + t / 900) * 10 + Math.sin(x * 0.13) * 4);
        c.fillStyle = (x + ((t / 100) | 0)) % 3 ? 'rgba(90,255,170,0.35)' : 'rgba(150,120,255,0.35)';
        c.fillRect(x, y, 1, 10 + ((x * 7) % 6));
      }
    }
    if (v.phase === 'flight') this.spawnVisitors(t, v);
    this.drawVisitors(t, 'back');
    // Speed lines: air rushing past, stretched by how fast we go (whichever way)
    c.fillStyle = alt > 0.5 ? 'rgba(200,210,255,0.45)' : 'rgba(255,255,255,0.5)';
    const stretch = Math.min(14, Math.abs(this.camVel) / 18);
    for (let i = 0; i < 14; i++) {
      const x = (i * 37 + 11) % W;
      const len = Math.round(2 + stretch * (0.6 + (i % 3) * 0.25));
      const y = ((((i * 53 + cam * 3) % (H + 30)) + H + 30) % (H + 30)) - 15;
      c.fillRect(x, Math.round(y), 1, len);
    }
    return drop;
  }

  drawFlightPhase(t, v) {
    const { W, H, ctx: c } = this;
    if (v.phase === 'flight') this.flightView = v;
    const drop = this.drawFlightBackground(t, v);
    const sway = Math.round(Math.sin(t / 500) * 2);
    let rx = W / 2 - 19 + sway;
    let ry = this.flightY - (v.climb || 0) * H * 0.1;
    if (v.phase === 'crash') {
      const ct = v.crashT || 0;
      const fallY = ry + ct * ct * 140;
      const ang = Math.min(1.4, ct * 1.1);
      const groundHit = this.groundY + drop - 30;
      if (fallY < groundHit) {
        const cv = this.rotated('full', this.rocketBuf, ang);
        if (Math.random() < 0.3) this.puff(rx + 19, fallY + 60, 1, true);
        c.drawImage(cv, Math.round(rx + 19 - cv.width / 2), Math.round(fallY + 37 - cv.height / 2));
      } else if (!this.crashed) {
        this.crashed = true;
        this.explode(rx + 19, groundHit + 20, 1.5);
        this.flash('#fff0c0', 0.9);
        this.shake(4, 900, t);
      }
      return;
    }
    this.crashed = false;
    this.drawRocket(rx, ry, v.boosters, t, 12 + Math.round((v.speed ?? 0.5) * 10), false, true);
  }

  /** sepT grows past 1 after separation so the detached parts can continue moving. */
  drawSpacePhase(t, v) {
    const { ctx: c, W, H } = this;
    const sep = v.phase === 'separation';
    const sepT = sep ? clamp(v.sepT) : 1;
    const flight = this.flightView;
    const skyMix = sep ? ease(clamp(sepT / 0.65)) : 1;
    if (skyMix < 1) {
      if (flight) {
        this.drawFlightBackground(t, { ...flight, phase: 'separation',
          alt: flight.alt + (1 - flight.alt) * skyMix,
          altKm: flight.altKm + (100 - flight.altKm) * skyMix,
        });
      } else c.drawImage(this.skyForAltitude(1), 0, 0);
    }
    c.globalAlpha = skyMix;
    c.drawImage(this.spaceLayer, 0, 0);
    const spd = 0.5 + (v.speed ?? 0.5);
    this.spd = v.speed ?? 0.5;
    this.spaceScroll += this.dt * 1000 * spd;
    this.starLayers.forEach((L, i) => {
      const off = Math.round((this.spaceScroll * [0.004, 0.01, 0.022][i]) % H);
      c.drawImage(L, 0, off - H);
      c.drawImage(L, 0, off);
    });
    c.globalAlpha = 1;
    const entry = ease(clamp((v.spaceAge ?? SPACE_ENTRY_SECS) / SPACE_ENTRY_SECS));
    if (v.phase === 'space') this.spawnVisitors(t, v);
    this.drawVisitors(t, 'back');
    for (const p of v.planets || []) {
      const cv = this.planet(p.key);
      const y = p.key === 'earth' && entry < 1 ? H + (p.y - cv.height / 2 - H) * entry : p.y - cv.height / 2;
      c.drawImage(cv, Math.round(p.x - cv.width / 2), Math.round(y));
    }
    const settle = sep ? ease(clamp(sepT / 0.45)) : 1;
    const sway = Math.round((Math.sin(t / 500) * (1 - settle) + Math.sin(t / 600) * settle) * 2);
    if (v.flyby) this.drawFlyby(v.flyby);
    if (v.warm) this.warm(v.warm, 4);
    if (v.station) this.drawStation(v.station, sway);
    this.drawVisitors(t, 'front');
    const rx = W / 2 - 19 + sway;
    const ry = this.flightY - (flight?.climb || 0) * H * 0.1 * (1 - settle);
    this.towerGone = false;
    if (sep) {
      if (sepT > 0.6) this.planet('earth');
      if (sepT === 0 && flight) {
        this.drawRocket(rx, ry, flight.boosters, t, 12 + Math.round(flight.speed * 10), false, true);
        return;
      }
      if (this.unfold) { this.drawUnfold(rx, ry, sepT, t); return; }
      this.drawSeparation(rx, ry, sepT, t);
      this.drawRocket(rx, ry, [false, false, true, false, false], t, 16, true, true);
      return;
    }
    if (v.spaceAge != null && v.spaceAge < DEPARTURE_SECS) {
      const departure = clamp(v.spaceAge / DEPARTURE_SECS);
      c.globalAlpha = 1 - ease(clamp((departure - 0.75) / 0.25));
      if (this.unfold) this.drawUnfoldPieces(rx, ry + H * departure ** 2, 1);
      else this.drawSeparation(rx, ry, v.sepT, t, H * departure ** 2);
      c.globalAlpha = 1;
    } else this.sepDone = {};
    // Once in space, a rocket with an escape tower jettisons it
    const towerT = this.tower && v.towerT >= 0 ? v.towerT : -1;
    this.towerGone = towerT >= 0;
    if (towerT < 0) this.towerPuffed = false;
    if (v.phase === 'destroyed') {
      if (!this.boom) {
        this.boom = true;
        this.explode(rx + 19, ry + 36, 1.6);
        this.flash('#ffffff', 0.9);
        this.shake(4, 700, t);
      }
    } else if (v.phase === 'docked') {
      this.drawRocket(rx, ry, NONE, t, 0, true, false); // engines off: it hangs from the docking ring
    } else {
      this.boom = false;
      this.drawRocket(rx, ry, [false, false, true, false, false], t, 18 + (v.speed ?? 0.5) * 8, true, true);
      if (towerT >= 0 && towerT < TOWER_SECS) this.drawTower(rx, ry, towerT / TOWER_SECS, t);
      this.drawField(rx + 19, ry + 34, v.field, t, v.fieldFlash || 0, entry);
    }
    for (const m of v.meteors || []) this.drawMeteor(m);
  }

  /** How many rows down its picture the flying rocket's tip is. */
  noseRow() {
    const cv = (this.tower && this.coreBare) || this.coreRocket;
    let n = this.noseRows.get(cv);
    if (n === undefined) {
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      n = 0;
      while (n < cv.height - 1 && !d.subarray(n * cv.width * 4, (n + 1) * cv.width * 4).some((a, i) => i % 4 === 3 && a)) n++;
      this.noseRows.set(cv, n);
    }
    return n;
  }

  /**
   * A stop's station, far bigger than the pane, with its truss running up it. st.k (0..1) brings it down from above
   * until its docking ring sits on the rocket's nose; st.away then lets it drift off below.
   */
  drawStation(st, sway) {
    const cv = this.planet('stationBig');
    const docked = this.flightY + this.noseRow() - PORT.y, above = -STATION.h - 10;
    const x = this.W / 2 - PORT.x + sway * ease(clamp((st.k - 0.7) / 0.3));
    this.ctx.drawImage(cv, Math.round(x), Math.round(above + (docked - above) * st.k + st.away));
  }

  /**
   * A big body sliding under the rocket: f.p goes 0..1 as it crosses the pane, drifting a little sideways
   * (ox: where its centre sits right of the middle, in radii, and how far that drifts). Moons ride along with it.
   */
  drawFlyby(f) {
    const { ctx: c, W, H } = this, pic = this.planet(f.key), p = clamp(f.p);
    if (pic.items) return this.drawBelt(pic, p);
    const cv = pic.cv || pic, R = pic.R ?? (cv.width - 1) / 2, [o0, o1] = pic.ox || [0.6, -0.22];
    if (f.key === 'moonBig') {
      const far = this.planet('earthFar'); // home, small and far behind
      c.drawImage(far, Math.round(W * 0.2 - far.width / 2), Math.round(H * 0.16 + p * 68));
    }
    const x = Math.round(W / 2 + R * (o0 + o1 * p) - cv.width / 2), y = Math.round(-R - 10 + p * (H + 2 * R + 20) - cv.height / 2);
    c.drawImage(cv, x, y);
    for (const m of pic.moons || []) c.drawImage(m.cv, x + m.x, y + m.y);
  }

  /** The asteroid belt: every rock comes in from the top at its own time t0 and crosses at its own speed v. */
  drawBelt(pic, p) {
    const { ctx: c, H } = this;
    for (const it of pic.items) {
      const h = it.cv.height, f = (p - it.t0) * it.v;
      if (f <= 0 || f >= 1) continue;
      c.drawImage(it.cv, Math.round(it.x - it.cv.width / 2), Math.round(-h + f * (H + h)));
    }
  }

  /** A brief fade carries one ISS shot into the next. */
  drawStory(t, s) {
    const { ctx: c, W, H } = this;
    this.particles = [];
    const key = s.mood === 'joy' ? 'joy' : s.picture;
    let cv;
    if (s.art) {
      if (this.storyArt !== s.art) {
        this.storyArtPic = Story.paintPicture(W, H, s.picture, { art: s.art });
        if (this.storyArtPic) this.storyArt = s.art;
      }
      cv = this.storyArtPic;
    } else cv = this.storyPics[key] ||= Story.paintPicture(W, H, s.picture, { mood: s.mood });
    const kind = `${s.seq}:${key}`;
    if (cv && this.storyShown?.kind !== kind) {
      this.storyWipe = { from: this.storyShown?.seq === s.seq ? this.storyShown.cv : null, t0: t };
      this.storyShown = { kind, seq: s.seq, cv };
    }
    if (cv) {
      const q = ease(clamp((t - this.storyWipe.t0) / 230));
      if (q < 1 && this.storyWipe.from) c.drawImage(this.storyWipe.from, 0, 0);
      c.globalAlpha = q;
      c.drawImage(cv, 0, 0);
      c.globalAlpha = 1;
    } else if (this.storyShown?.seq === s.seq) {
      c.drawImage(this.storyShown.cv, 0, 0);
    }
    if (s.stamp) Story.drawStamp(c, 30, 32, s.stamp.age, s.stamp.lines);
    if (!s.externalCaption) {
      const lines = Story.wrap(s.text, Story.boxChars(W));
      const done = s.age > Story.typeSecs(lines) + 0.4;
      Story.drawTextBox(c, W, H, s.who, lines, s.age, done ? s.prompt : '', t);
    }
  }

  /** Draw side part i centred on (cx, cy), turned by ang, or stretched by (sx, sy) when not turned. */
  drawPart(i, cx, cy, ang = 0, sx = 1, sy = 1) {
    const part = this.parts[i], c = this.ctx;
    if (ang === 0 && (sx !== 1 || sy !== 1)) {
      const w = Math.round(part.buf.w * sx), h = Math.round(part.buf.h * sy);
      c.drawImage(part.buf.canvas, Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
      return;
    }
    const cv = ang === 0 ? part.buf.canvas : this.rotated('p' + i, part.buf, ang);
    c.drawImage(cv, Math.round(cx - cv.width / 2), Math.round(cy - cv.height / 2));
  }

  /** Run fn once per separation for the given key (puffs, bursts). */
  sepOnce(key, fn) {
    if (this.sepDone[key]) return;
    this.sepDone[key] = true;
    fn();
  }

  /**
   * The side parts leaving the core, k = 0..1 through the separation, in the design's own style (SEP_STYLES
   * in rockets.js). The core itself is drawn afterwards by the caller.
   */
  drawSeparation(rx, ry, k, t, chaseDrop = 0) {
    const c = this.ctx, style = this.sepStyle;
    const home = (i) => {
      const p = this.parts[i];
      return [rx + p.ox + p.buf.w / 2, ry + p.oy + p.buf.h / 2, p.buf.w, p.buf.h];
    };
    const has = (i) => this.parts[i] && this.parts[i].buf.w > 1; // a design may leave some of the four slots empty
    const order = [0, 4, 1, 3].filter(has); // back parts first
    const side = (i) => (i < 2 ? -1 : 1);
    const isOuter = (i) => i === 0 || i === 4;

    if (style === 'stay') {
      // Nothing leaves: the side engines cut out with a puff of smoke, and the rocket flies on with its legs
      if (k > 0.02) this.sepOnce('puff', () => [0, 4].forEach((i) => this.puff(rx + this.nozzles[i].x, ry + this.nozzles[i].y + 2, 2)));
      return;
    }

    if (style === 'drop') {
      // The first stage drops straight down as one piece, its engines dying out
      const dy = Math.round(k * 14 + k * k * 120), cn = this.coreNozzle;
      if (k > 0.02) this.sepOnce('puff', () => { this.puff(rx + cn.x - 7, ry + cn.y + 1, 3); this.puff(rx + cn.x + 7, ry + cn.y + 1, 3); });
      if (k < 0.25) this.nozzles.forEach((n, i) => this.drawFlame(rx + n.x, ry + n.y + dy, n.w - 1, Math.round(8 * (1 - k * 4)), t, i));
      for (const i of order) c.drawImage(this.parts[i].buf.canvas, rx + this.parts[i].ox, ry + this.parts[i].oy + dy);
      return;
    }

    if (style === 'pop') {
      // Pods drift off, wobble as they swell, then burst into bubbles (inner pods first)
      const [white, main, accent] = this.glow || ['#ffffff', '#b0fff0', '#fff8b0'];
      for (const i of order) {
        const [hx, hy, , h] = home(i), dir = side(i), pk = isOuter(i) ? 0.42 : 0.32;
        if (k < pk) {
          const a = k / pk, w = Math.sin(k * 70) * 0.12 * a;
          const cx = hx + dir * k * 14, cy = hy + k * 8;
          if (k < 0.12) this.drawFlame(cx, cy + h / 2, 3, Math.round(5 * (1 - k * 8)), t, i);
          this.drawPart(i, cx, cy, 0, 1 + w + a * 0.08, 1 - w + a * 0.04);
        } else {
          this.sepOnce('pop' + i, () => {
            const cx = hx + dir * pk * 14, cy = hy + pk * 8;
            this.sparks(cx, cy, white, 8);
            for (let j = 0; j < 11; j++) {
              const an = (j / 11) * Math.PI * 2 + i, sp = 14 + Math.random() * 18;
              this.particles.push({ kind: 'bubble', x: cx + Math.cos(an) * 2, y: cy + Math.sin(an) * 4, vx: Math.cos(an) * sp + dir * 6, vy: Math.sin(an) * sp * 1.3 - 6, life: 1 + Math.random() * 0.8, max: 1.8, r: j % 3 === 0 ? 2 : 1, c: [white, main, accent][j % 3], up: 1 });
            }
          });
        }
      }
      return;
    }

    if (style === 'spring') {
      // Pods squash, shoot out on coiled springs with a little overshoot, then tumble away
      const a = Math.min(1, k / 0.22);
      const backOut = 1 + 2.70158 * Math.pow(a - 1, 3) + 1.70158 * Math.pow(a - 1, 2);
      const nearest = [1, 3].filter(has).length ? [1, 3].filter(has) : [0, 4].filter(has); // the pods next to the core
      for (const i of nearest) {
        if (k >= 0.3) break;
        const [hx, hy, , h] = home(i), dir = side(i);
        const dx = k < 0.22 ? dir * backOut * 8 : dir * (8 + ((k - 0.22) / 0.78) * 30);
        const coreEdge = rx + 19 + dir * 6, podEdge = hx - dir * 3 + dx;
        this.drawSpring(coreEdge, podEdge, Math.round(hy - h * 0.18));
        this.drawSpring(coreEdge, podEdge, Math.round(hy + h * 0.18));
      }
      for (const i of order) {
        const [hx, hy] = home(i), dir = side(i), outer = isOuter(i);
        if (k < 0.22) {
          const sq = 1 - Math.sin(a * Math.PI) * 0.12;
          this.drawPart(i, hx + dir * backOut * 8, hy, 0, 1 / sq, sq);
        } else {
          const q = (k - 0.22) / 0.78;
          const dx = dir * (8 + q * 30 + q * q * (outer ? 34 : 22));
          const dy = q * q * (outer ? 110 : 90) - Math.sin(Math.min(1, q * 2.2) * Math.PI) * 10;
          this.drawPart(i, hx + dx, hy + dy, dir * q * q * (outer ? 3.4 : 2.6));
        }
      }
      return;
    }

    if (style === 'chute' || style === 'shuttle') {
      // Separation motors puff at both ends, the boosters peel away, then float down on parachutes. (On the shuttle the big tank
      // behind the orbiter, part 1, then falls away and tumbles.)
      const list = style === 'shuttle' ? order.filter(isOuter) : order;
      if (style === 'shuttle' && has(1)) {
        const [tx, ty, , th] = home(1), q = Math.max(0, (k - 0.15) / 0.85);
        if (k > 0.15) this.sepOnce('tankpuff', () => { this.puff(tx - 4, ty + th / 2 - 6, 2); this.puff(tx + 4, ty + th / 2 - 6, 2); });
        this.drawPart(1, tx + q * q * 14, ty + q * 10 + q * q * 170 + chaseDrop, q * q * 0.9);
      }
      if (k > 0.02) this.sepOnce('puff', () => list.forEach((i) => {
        const [hx, hy, , h] = home(i);
        this.puff(hx + side(i) * 2, hy - h / 2 + 3, 1);
        this.puff(hx + side(i) * 2, hy + h / 2 - 4, 1);
      }));
      const kc = 0.38;
      for (const i of list) {
        const [hx, hy, , h] = home(i), dir = side(i), outer = isOuter(i), kk = Math.min(k, kc);
        let dx = dir * (kk * 10 + kk * kk * (outer ? 40 : 28)), dy = kk * kk * 110, ang = dir * kk * 1.3;
        if (k > kc) {
          const q = (k - kc) / (1 - kc);
          dx += dir * q * 6;
          dy += q * 30 + chaseDrop;
          ang *= Math.max(0, 1 - q * 2.5); // swings upright under the canopy
          this.drawChute(hx + dx, hy + dy - h / 2, Math.min(1, q * 5));
        }
        if (k < 0.2) this.drawFlame(hx + dx, hy + dy + h / 2, 3, Math.round(6 * (1 - k * 5)), t, i);
        this.drawPart(i, hx + dx, hy + dy, ang);
      }
      return;
    }

    if (style === 'drones') {
      // Boosters stay lit and peel off in formation, leaving neon streaks
      const [bright, main, accent] = this.glow || ['#e8ffff', '#6afcff', '#ff5ae0'];
      const alpha = c.globalAlpha;
      for (const i of order) {
        const [hx, hy, , h] = home(i), dir = side(i), outer = isOuter(i);
        const at = (kk) => {
          const ang = dir * kk * 0.9;
          const x = hx + dir * (kk * 6 + kk * kk * (outer ? 70 : 52)), y = hy - kk * kk * (outer ? 40 : 70) + kk * 6;
          return [x, y, ang, x - Math.sin(ang) * h / 2, y + Math.cos(ang) * h / 2];
        };
        for (let j = 12; j >= 1; j--) {
          const kk = k - j * 0.02;
          if (kk < 0) continue;
          const [, , , tx, ty] = at(kk);
          c.globalAlpha = alpha * (1 - j / 12) * 0.9;
          c.fillStyle = j < 4 ? bright : main;
          c.fillRect(Math.round(tx), Math.round(ty), 1, 1);
          if (j % 3 === 0) { c.fillStyle = accent; c.fillRect(Math.round(tx) + dir, Math.round(ty), 1, 1); }
        }
        c.globalAlpha = alpha;
        const [x, y, ang, tx, ty] = at(k);
        this.drawFlame(tx, ty, 3, 5, t, i);
        this.drawPart(i, x, y, ang);
      }
      return;
    }

    if (style === 'swim') {
      // The arms let go and swim away, wriggling and trailing glowing motes (the outer pair first)
      const [bright, main, accent] = this.glow || ['#f4fff8', '#6afce0', '#f0a0e8'];
      const alpha = c.globalAlpha;
      if (k > 0.02) this.sepOnce('ink', () => { // a cloud of glowing bubbles where the arms were
        this.sparks(rx + 19, ry + 54, main, 8);
        for (let j = 0; j < 12; j++) this.particles.push({ kind: 'bubble', x: rx + 19 + (Math.random() - 0.5) * 12, y: ry + 56, vx: (Math.random() - 0.5) * 30, vy: 6 + Math.random() * 22, life: 1 + Math.random() * 0.8, max: 1.8, r: j % 4 === 0 ? 2 : 1, c: j % 2 ? main : accent, up: 1 });
      });
      for (const i of order) {
        const [hx, hy] = home(i), dir = side(i), outer = isOuter(i);
        const at = (kk) => {
          const q = Math.max(0, (kk - (outer ? 0 : 0.1)) / (outer ? 1 : 0.9));
          return [hx + dir * (q * 8 + q * q * (outer ? 52 : 40)), hy + q * 10 + q * q * 60, dir * q * 0.5 + Math.sin(kk * 24 + i * 1.7) * 0.34 * Math.min(1, q * 5)];
        };
        for (let j = 10; j >= 1; j--) {
          const kk = k - j * 0.025;
          if (kk <= 0.02) continue;
          const [x, y] = at(kk);
          c.globalAlpha = alpha * (1 - j / 10) * 0.8;
          c.fillStyle = j % 3 ? main : bright;
          c.fillRect(Math.round(x), Math.round(y), 1, 1);
        }
        c.globalAlpha = alpha;
        const [x, y, ang] = at(k);
        this.drawPart(i, x, y, ang);
      }
      return;
    }

    if (style === 'shatter') {
      // The shards shake, flash white, then burst into glitter (the small inner ones first)
      const [white, main, accent] = this.glow || ['#ffffff', '#f0a0ff', '#8ad8ff'];
      for (const i of order) {
        const [hx, hy] = home(i), dir = side(i), pk = isOuter(i) ? 0.42 : 0.3;
        if (k < pk) {
          const a = k / pk, jit = Math.floor(k * 90) % 2 ? 1 : -1;
          const cx = hx + (a > 0.25 ? jit * 0.9 * a : 0), cy = hy - a * 2;
          this.drawPart(i, cx, cy);
          if (a > 0.65 && Math.floor(k * 30) % 2) { // a white flash, flickering
            c.globalCompositeOperation = 'lighter';
            c.globalAlpha = 0.8;
            this.drawPart(i, cx, cy);
            c.globalAlpha = 1;
            c.globalCompositeOperation = 'source-over';
          }
        } else {
          const cx = hx, cy = hy - 2;
          this.sepOnce('shatter' + i, () => {
            this.particles.push({ kind: 'ring', x: cx, y: cy, life: 0.35, max: 0.35, r: 5 });
            this.sparks(cx, cy, white, 10); this.sparks(cx, cy, main, 10); this.sparks(cx, cy, accent, 10);
            for (let j = 0; j < 7; j++) {
              const an = (j / 7) * Math.PI * 2 + i, sp = 20 + Math.random() * 26;
              this.particles.push({ kind: 'debris', x: cx, y: cy, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 14, life: 0.9 + Math.random() * 0.7, max: 1.6, c: [main, accent, white][j % 3], g: 1 });
            }
          });
          if (k - pk < 0.3 && Math.random() < 0.6) // a shower of glitter drifts down after the burst
            this.particles.push({ kind: 'spark', x: cx + (Math.random() - 0.5) * 14, y: cy + (Math.random() - 0.5) * 24, vx: (Math.random() - 0.5) * 10, vy: 8 + Math.random() * 14, life: 0.5 + Math.random() * 0.5, max: 1, c: [white, main, accent][(Math.random() * 3) | 0] });
        }
      }
      return;
    }

    // spread (the Classic): side boosters tumble outward
    if (k > 0.02) this.sepOnce('puff', () => { this.puff(rx + 8, ry + 34, 4); this.puff(rx + 30, ry + 34, 4); });
    for (const i of [0, 1, 3, 4].filter(has)) {
      const [hx, hy, , h] = home(i), dir = side(i), outer = isOuter(i);
      const dx = dir * (k * 10 + k * k * (outer ? 46 : 30));
      const dy = k * k * (outer ? 150 : 120);
      if (k < 0.25) this.drawFlame(hx + dx, hy + dy + h / 2, 3, Math.round(6 * (1 - k * 4)), t, i);
      this.drawPart(i, hx + dx, hy + dy, dir * k * k * (outer ? 2.6 : 1.9));
    }
  }

  /**
   * A rocket that unfolds into the shape it flies on in (sep 'unfold'), k = 0..1 through the separation. The design draws
   * each moment itself (unfold.frame) and says where its engines are (unfold.nozzlesAt): those the new shape keeps burn on,
   * the others die as it starts. Pieces it sheds (unfold.pieces) are drawn flying away. Its cues set off the effects on the way, and the reveal at the end.
   */
  drawUnfold(rx, ry, k, t) {
    const u = this.unfold, c = this.ctx;
    rx = Math.round(rx); ry = Math.round(ry);
    const keeps = (i) => this.fire.core.includes(i) && !!this.spaceNozzles[i];
    const flames = [], ends = [];
    u.nozzlesAt(k).forEach((n, i) => {
      if (!n) return;
      const len = keeps(i) ? 16 * 1.4 : Math.round(9 * (1 - k * 12));
      if (len < 1) return;
      flames.push([n, i, len]);
      if (keeps(i)) ends.push({ i, x: rx + n.x, y: ry + n.y + Math.round(len * 0.7) });
    });
    this.trail.step(c, this.dt, ends);
    for (const [n, i, len] of flames) {
      this.drawFlame(rx + n.x, ry + n.y, n.w - 1, Math.round(len), t, i);
      if (keeps(i)) this.spit(rx + n.x, ry + n.y + len * this.fire.len * 0.8, i, this.dt);
    }
    c.drawImage(u.frame(k).canvas, rx, ry);
    this.drawUnfoldPieces(rx, ry, k);
    const [bright, main] = this.glow || ['#ffffff', '#fff46a'];
    for (const [at, fx, x, y] of u.cues) {
      if (k < at) continue;
      this.sepOnce(fx + x + ':' + y, () => {
        const X = rx + x, Y = ry + y;
        if (fx === 'puff') this.puff(X, Y, 3);
        else if (fx === 'spark') this.sparks(X, Y, '#ffffff', 9);
        else if (fx === 'clank') { this.sparks(X, Y, '#ffffff', 7); this.shake(1, 160, t); }
        else if (fx === 'reveal') { // the new shape stands revealed: its eyes flash, a ring of light, and its name
          this.sparks(X - 3, Y, main, 10);
          this.sparks(X + 3, Y, main, 10);
          this.particles.push({ kind: 'ring', x: rx + 19, y: ry + 30, life: 0.45, max: 0.45, r: 6, c: bright });
          this.flash('#ffffff', 0.45);
          this.shake(2, 320, t);
          if (u.banner) this.banner(u.banner, t, 'good', 2000);
        }
      });
    }
  }

  drawUnfoldPieces(rx, ry, k) {
    for (const p of this.unfold.pieces?.(k) ?? []) {
      const cv = p.ang === 0 ? p.part.buf.canvas : this.rotated(p.key, p.part.buf, p.ang);
      const cx = rx + p.part.ox + p.part.buf.w / 2 + p.dx, cy = ry + p.part.oy + p.part.buf.h / 2 + p.dy;
      this.ctx.drawImage(cv, Math.round(cx - cv.width / 2), Math.round(cy - cv.height / 2));
    }
  }

  /** A coiled spring between two x positions, as a zigzag of pixels. */
  drawSpring(xa, xb, y) {
    const c = this.ctx, s = Math.sign(xb - xa) || 1, n = Math.abs(Math.round(xb - xa));
    for (let i = 0; i <= n; i++) {
      const m = i % 4;
      c.fillStyle = m === 0 ? '#ffffff' : '#ccd6ec';
      c.fillRect(Math.round(xa + s * i), y + (m === 0 ? -1 : m === 2 ? 1 : 0), 1, 1);
    }
  }

  /** A red and white parachute opening (s = 0..1) above a booster whose nose is at (x, top). */
  drawChute(x, top, s) {
    const c = this.ctx;
    const w = Math.max(2, Math.round(11 * s)), h = Math.max(1, Math.round(5 * s));
    const cx = Math.round(x), cy = Math.round(top) - 12;
    for (let j = 0; j < h; j++) {
      const hw = Math.round((Math.sqrt(1 - ((h - j - 0.5) / h) ** 2) * w) / 2);
      for (let i = -hw; i < hw; i++) {
        c.fillStyle = Math.floor((i + 20) / 2) % 2 ? '#e84848' : '#ffffff';
        c.fillRect(cx + i, cy + j, 1, 1);
      }
    }
    // Shroud lines from the canopy's rim to the booster's nose
    const l = cx - Math.floor(w / 2), r = cx + Math.floor(w / 2) - 1, b = cy + h, n = Math.round(top) - b;
    c.fillStyle = '#aeb2c4';
    for (let j = 0; j <= n; j++) {
      const f = n ? j / n : 1;
      c.fillRect(Math.round(l + (cx - 1 - l) * f), b + j, 1, 1);
      c.fillRect(Math.round(r + (cx + 1 - r) * f), b + j, 1, 1);
    }
  }

  /** The escape tower flying off on its own motor, q = 0..1 through the jettison. */
  drawTower(rx, ry, q, t) {
    const tw = this.tower;
    const hx = rx + tw.ox + tw.buf.w / 2, hy = ry + tw.oy + tw.buf.h / 2;
    if (!this.towerPuffed) {
      this.towerPuffed = true;
      this.sparks(hx, hy + tw.buf.h / 2, '#ffffff', 8);
    }
    const dx = q * q * 26, dy = -q * 16 - q * q * 50, ang = q * q * 1.2;
    if (q < 0.6) this.drawFlame(hx + dx - (Math.sin(ang) * tw.buf.h) / 2, hy + dy + (Math.cos(ang) * tw.buf.h) / 2, 2, 4, t, 7);
    const cv = this.rotated('tower', tw.buf, ang);
    this.ctx.drawImage(cv, Math.round(hx + dx - cv.width / 2), Math.round(hy + dy - cv.height / 2));
  }

  /** Where the space rocket's centre is, for the game's collision checks. */
  get shipCenter() {
    return { x: this.W / 2, y: this.flightY + 34, rx: 25, ry: 49 };
  }

  drawMeteor(m) {
    const c = this.ctx, cv = this.rocks[m.s];
    const F = SPACE.fire;
    const sp = Math.hypot(m.vx || -1, m.vy || 1);
    const ux = -(m.vx || -1) / sp, uy = -(m.vy || 1) / sp;
    const len = 6 + m.s * 4;
    for (let j = 1; j <= len; j++) {
      c.fillStyle = j < 3 ? F[1] : j < len * 0.6 ? F[2] : F[3];
      const w = Math.max(1, Math.round((cv.width / 2) * (1 - j / len)));
      c.fillRect(Math.round(m.x + ux * j * 1.3 - w / 2), Math.round(m.y + uy * j * 1.3 - w / 2), w, w);
    }
    c.drawImage(cv, Math.round(m.x - cv.width / 2), Math.round(m.y - cv.height / 2));
  }

  drawField(cx, cy, strength, t, flashK, visibility = 1) {
    const c = this.ctx, F = SPACE.field;
    if (strength <= 0.01 || visibility <= 0) return;
    const level = strength > 0.66 ? 0 : strength > 0.45 ? 1 : strength > 0.3 ? 2 : 3;
    if (level === 3 && Math.random() < 0.3) return; // flicker when weak
    const spr = this.fields[level];
    const pulse = 0.85 + 0.15 * Math.sin(t / 260);
    c.globalAlpha = visibility * clamp((0.45 + 0.55 * strength) * pulse);
    c.drawImage(spr.canvas, Math.round(cx - spr.cx), Math.round(cy - spr.cy));
    c.globalAlpha = 1;
    // Glints racing round the rim
    for (const off of [0, Math.PI]) {
      const a0 = t / 700 + off;
      for (let k = 0; k < 14; k++) {
        const a = a0 - k * 0.035;
        c.fillStyle = k < 3 ? F[0] : F[1];
        c.globalAlpha = visibility * (1 - k / 14) * clamp(strength + 0.2);
        c.fillRect(Math.round(cx + Math.cos(a) * 25), Math.round(cy + Math.sin(a) * 49), 1 + (k < 2 ? 1 : 0), 1 + (k < 2 ? 1 : 0));
      }
    }
    c.globalAlpha = 1;
    if (flashK > 0) {
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = visibility * clamp(flashK);
      c.drawImage(spr.canvas, Math.round(cx - spr.cx), Math.round(cy - spr.cy));
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
    }
  }
}
