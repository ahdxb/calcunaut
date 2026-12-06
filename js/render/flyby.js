// The big things the rocket flies past, close enough to fill the pane: the Moon, the Space Station, Mars, the
// asteroid belt and Jupiter. Each is drawn once into a picture far larger than the scene; the scene slides it
// under the rocket. Mars, the belt and Jupiter are painted a few rows at a time (generators) so the scene can
// get them ready during the leg before, without a stutter; finish() paints one straight through.
import { Buf, bayer, fbm, vnoise, rng } from './pixel.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------------ the Moon

const MOON_RAMP = ['#0c0a18', '#1a1826', '#33313a', '#4a4842', '#676459', '#8a8678', '#a8a494', '#c8c4b0', '#e2decc', '#f8f6ea'];
const DEG = Math.PI / 180;
/** A point on the near side from its latitude and longitude (east positive), as a unit vector: x right, y down, z towards us. */
const sph = (lat, lon) => [Math.cos(lat * DEG) * Math.sin(lon * DEG), -Math.sin(lat * DEG), Math.cos(lat * DEG) * Math.cos(lon * DEG)];
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The seas: [latitude, longitude, radius in degrees]. Real places, so the face is the one seen from Earth.
const MARIA = [
  [33, -16, 19], // Imbrium
  [28, 17, 11], // Serenitatis
  [9, 31, 14], // Tranquillitatis
  [17, 59, 8], // Crisium
  [-8, 51, 10], // Fecunditatis
  [-15, 35, 6], // Nectaris
  [26, -58, 16], [8, -52, 14], [-8, -42, 10], [8, -30, 8], // Oceanus Procellarum, down to Mare Cognitum
  [-21, -17, 11], // Nubium
  [-24, -39, 7], // Humorum
  [56, -32, 5], [57, -12, 5], [56, 8, 5], [55, 27, 5], // Frigoris
  [13, 4, 4], // Vaporum
].map(([la, lo, r]) => [sph(la, lo), r * DEG]);

// Named craters: [latitude, longitude, radius in degrees, kind, length of its bright rays in degrees]
const CRATERS = [
  [-43, -11, 1.4, 'bright', 38], // Tycho
  [10, -20, 1.5, 'bright', 13], // Copernicus
  [8, -38, 0.6, 'bright', 7], // Kepler
  [24, -47, 0.7, 'bright', 5], // Aristarchus
  [16, 47, 0.5, 'bright', 5], // Proclus
  [52, -9, 1.7, 'dark'], // Plato
  [-5.5, -68.5, 2.9, 'dark'], // Grimaldi
  [-58, -14, 3.8], // Clavius
  [-50, -6, 3.2], // Maginus
  [-49.5, -22, 2.4], // Longomontanus
  [-44, -55, 3.5], // Schickard
  [-9, -2, 2.5], [-13.5, -3, 1.8], [-18, -2, 1.6], // Ptolemaeus, Alphonsus, Arzachel
  [-11.5, 26, 1.65], // Theophilus
  [-25, 60, 2.9], // Petavius
  [-9, 61, 2.2], // Langrenus
  [29.7, -4, 1.35], // Archimedes
  [14.5, -11.3, 1.0], // Eratosthenes
  [50, 17, 1.45], [44, 16, 1.1], // Aristoteles, Eudoxus
  [32, 30, 1.6], // Posidonius
  [-17.5, -40, 1.8], // Gassendi
  [-20.7, -22, 1.0], // Bullialdus
];

function mareAt(x, y, z) {
  let m = -1;
  for (const [C, a] of MARIA) m = Math.max(m, 1 - Math.hypot(x - C[0], y - C[1], z - C[2]) / a);
  return m + (fbm(x * 6 + 3, y * 6 + z * 2, 31, 4) - 0.5) * 0.7 + (fbm(x * 15, y * 15 + 4, 33, 2) - 0.5) * 0.22; // ragged shores
}

/** The Moon's near side at radius Rm pixels: seas, named craters with their rays, a few hundred small ones, and a day/night line. */
export function moonBig(Rm) {
  const S = 2 * Rm + 1, b = new Buf(S, S), c0 = Rm;
  const dl = new Float32Array(S * S), al = new Float32Array(S * S); // relief (light added or taken) and brightness of the ground
  const Lv = norm([-0.52, -0.42, 0.74]);
  const L2 = norm([Lv[0], Lv[1], 0]);
  const rr = rng(7);
  const craters = CRATERS.map(([la, lo, deg, kind, ray]) => ({ C: sph(la, lo), a: deg * DEG, kind, ray }));
  for (let n = 0; n < 340; n++) {
    const x = rr() * 2 - 1, y = rr() * 2 - 1;
    if (x * x + y * y > 0.96) continue;
    const z = Math.sqrt(1 - x * x - y * y);
    if (mareAt(x, y, z) > 0 && rr() < 0.82) continue; // the seas are young and smooth
    craters.push({ C: [x, y, z], a: (0.25 + Math.pow(rr(), 3) * 1.7) * DEG, kind: rr() < 0.07 ? 'bright' : '' });
  }
  const each = (C, reach, fn) => {
    const ext = Math.ceil(reach * Rm) + 1, sx = Math.round(c0 + C[0] * Rm), sy = Math.round(c0 + C[1] * Rm);
    for (let py = Math.max(0, sy - ext); py <= Math.min(S - 1, sy + ext); py++)
      for (let px = Math.max(0, sx - ext); px <= Math.min(S - 1, sx + ext); px++) {
        const nx = (px - c0) / Rm, ny = (py - c0) / Rm, q = nx * nx + ny * ny;
        if (q >= 1) continue;
        const nz = Math.sqrt(1 - q);
        fn(py * S + px, nx - C[0], ny - C[1], nz - C[2]);
      }
  };
  for (const cr of craters) {
    const pr = cr.a * Rm, K = Math.min(1, 0.45 + pr * 0.08);
    each(cr.C, cr.a * 1.35, (i, dx, dy, dz) => {
      const r = Math.hypot(dx, dy, dz) / cr.a;
      if (r > 1.35) return;
      const toSun = (dx * L2[0] + dy * L2[1]) / (Math.hypot(dx, dy) || 1);
      if (r < 0.9) {
        // the bowl: its wall on the Sun's side is in shadow, the far wall is lit; big craters have a flat floor
        dl[i] -= K * toSun * (pr > 5 ? clamp((r - 0.35) / 0.55) : r / 0.9);
        if (cr.kind === 'dark') al[i] -= 0.24;
      } else dl[i] += K * toSun * (1 - (r - 0.9) / 0.45) * 0.8; // the raised rim outside
      if (pr > 6 && r < 0.16 && cr.kind !== 'dark') dl[i] += K * toSun * 0.9; // central peak
      if (cr.kind === 'bright') al[i] += 0.14 * (1 - r / 1.35);
    });
    if (cr.ray) {
      const len = cr.ray * DEG, e1 = norm(cross(cr.C, [0, 1, 0])), e2 = cross(cr.C, e1), seed = Math.round(cr.ray * 7);
      each(cr.C, len, (i, dx, dy, dz) => {
        const d = Math.hypot(dx, dy, dz);
        if (d < cr.a * 1.2 || d > len) return;
        const th = Math.atan2(dot([dx, dy, dz], e2), dot([dx, dy, dz], e1));
        const streak = clamp((fbm(Math.cos(th) * 7 + seed, Math.sin(th) * 7, seed, 3) - 0.5) / 0.16);
        al[i] += 0.2 * streak * Math.pow(1 - d / len, 1.3);
      });
    }
  }
  const N = MOON_RAMP.length - 1;
  for (let py = 0; py < S; py++)
    for (let px = 0; px < S; px++) {
      const nx = (px - c0) / Rm, ny = (py - c0) / Rm, q = nx * nx + ny * ny;
      if (q > 1) continue;
      const nz = Math.sqrt(1 - q), i = py * S + px;
      const sun = nx * Lv[0] + ny * Lv[1] + nz * Lv[2];
      const mare = mareAt(nx, ny, nz);
      let alb = mare > 0 ? 0.5 - Math.min(0.08, mare * 0.2) : 0.84 + (fbm(nx * 4, ny * 4 + 9, 12, 2) - 0.5) * 0.12;
      alb += (fbm(nx * 14 + 7, ny * 14, 5, 3) - 0.5) * 0.16 + al[i];
      let v = 0.04; // the night side: just a hint of earthshine
      if (sun > 0) {
        const d = Math.pow(sun, 0.6);
        v = d * alb + dl[i] * 0.3 * (0.5 + 0.8 * (1 - d)); // relief shows most near the day/night line
      }
      const idx = Math.floor(clamp(v) * N + (bayer(px, py) - 0.5) * 0.6 + 0.5);
      b.set(px, py, MOON_RAMP[Math.max(sun > 0 ? 1 : 0, Math.min(N, idx))]);
    }
  return b.canvas;
}

// ------------------------------------------------------------------ the Space Station

// Seen from close by, like the Moon: its long truss runs up the pane, and the rocket flies along it, over
// the solar wings, up to a docking ring under the middle modules. Only the half the rocket passes is drawn.
export const STATION = { w: 300, h: 400, tx: 150 };
/** Where the tip of a docked rocket's nose sits in the station's picture: just inside the docking ring. */
export const PORT = { x: 214, y: 156 };
export function stationBig() {
  const b = new Buf(STATION.w, STATION.h), TX = STATION.tx, PX = PORT.x, O = '#1a1a2e';
  const TONE = ['#ffffff', '#e4e4f0', '#c4c4d8', '#9c9cb4', '#74748c', '#54546c'];
  const cylTone = (f, x, y, dark) => {
    const t = f < 0.3 ? ((0.3 - f) / 0.3) * 1.3 : ((f - 0.3) / 0.7) * 4.2;
    return TONE[Math.max(0, Math.min(5, Math.floor(t + (bayer(x, y) - 0.5) * 0.9 + 0.5) + dark))];
  };
  /** A module: a cylinder lit from the left (upright) or from above (lying down), with seams and darker ends. */
  const cyl = (x, y, w, h, upright, seam = 13, dark = 0) => {
    b.rect(x - 1, y - 1, w + 2, h + 2, O);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const f = upright ? i / (w - 1) : j / (h - 1), along = upright ? j : i, len = upright ? h : w;
        const rim = along < 2 || along >= len - 2 || along % seam === seam - 1;
        b.set(x + i, y + j, cylTone(f, x + i, y + j, dark + (rim ? 1 : 0)));
      }
  };
  /** A solar wing lying across the pane: two blankets of cells either side of a mast, with a slow glint. */
  const wing = (x, y, len) => {
    b.rect(x, y, len, 46, O);
    for (let j = 1; j < 45; j++)
      for (let i = 1; i < len - 1; i++) {
        const px = x + i, py = y + j;
        if (j >= 21 && j <= 24) { b.set(px, py, j === 21 ? '#e4e4f0' : j === 24 ? '#74748c' : '#b4b4c8'); continue; }
        const jj = j < 21 ? j - 1 : j - 25;
        if (jj === 0 || jj === 19) { b.set(px, py, '#c89a3a'); continue; }
        const glint = Math.max(0, 1 - Math.abs(((px + py * 1.6) % 150) / 150 - 0.5) * 5);
        const v = 1.1 + 1.9 * glint + (bayer(px, py) - 0.5) * 0.9;
        b.set(px, py, i % 7 === 0 || jj % 6 === 0 ? '#16306e' : ['#22409a', '#2e52b8', '#4a7ae0', '#7aa6f8'][Math.max(0, Math.min(3, Math.floor(v)))]);
      }
  };
  const windowAt = (x, y) => { b.rect(x - 1, y - 1, 5, 5, O); b.rect(x, y, 3, 3, '#1e5ab0'); b.set(x, y, '#9ad8ff'); };
  const rail = (x, y, w = 4) => b.rect(x, y, w, 1, '#e8b830');

  // the truss: a lattice girder
  b.rect(TX - 10, 0, 20, STATION.h - 2, O);
  for (let j = 0; j < STATION.h - 3; j++)
    for (let i = 0; i < 18; i++) {
      let col = '#34344c';
      if (i < 2) col = '#e4e4f0';
      else if (i > 15) col = '#74748c';
      else if (j % 26 < 2) col = '#9c9cb4';
      else if ((i + j) % 13 === 0 || (i - j + 1300) % 13 === 0) col = '#c4c4d8';
      b.set(TX - 9 + i, j, col);
    }
  // two pairs of solar wings, each on its turning joint
  for (const y of [270, 330]) {
    wing(TX - 140, y, 130); wing(TX + 10, y, 130);
    b.rect(TX - 14, y + 13, 28, 20, O);
    for (let j = 0; j < 18; j++) for (let i = 0; i < 26; i++) b.set(TX - 13 + i, y + 14 + j, i < 3 ? '#ffffff' : j % 6 === 5 ? '#74748c' : i > 21 ? '#74748c' : '#b4b4c8');
  }
  // radiators, folded like a fan
  for (const y of [182, 204, 226]) {
    b.rect(TX - 82, y, 72, 19, O);
    for (let j = 1; j < 18; j++) for (let i = 1; i < 71; i++) b.set(TX - 82 + i, y + j, i % 6 === 5 ? '#9c9cb4' : j < 3 ? '#ffffff' : j > 14 ? '#c4c4d8' : '#ececf6');
  }
  // the modules: one left of the truss, the lab, the node with its docking ring, one to the right, one going up
  cyl(TX - 88, 97, 78, 28, false);
  cyl(TX + 10, 96, PX - 21 - (TX + 10), 30, false, 50);
  cyl(PX + 21, 98, 62, 26, false);
  cyl(PX - 14, 28, 28, 62, true);
  cyl(PX - 10, 2, 20, 25, true, 40, 1); // a capsule docked at the far end, with its own little wings
  for (const x of [PX - 36, PX + 12]) {
    b.rect(x, 8, 24, 11, O);
    for (let j = 1; j < 10; j++) for (let i = 1; i < 23; i++) b.set(x + i, 8 + j, i % 6 === 0 || j === 5 ? '#16306e' : '#2e52b8');
  }
  cyl(PX - 21, 90, 42, 42, true, 60);
  b.rect(TX + 15, 96, 3, 30, '#e04a3a'); // a red stripe round the lab
  b.rect(PX - 9, 101, 19, 13, O); // the big window in the node
  for (let k = 0; k < 3; k++) { b.rect(PX - 8 + k * 6, 102, 5, 11, '#1e5ab0'); b.rect(PX - 8 + k * 6, 102, 5, 3, '#9ad8ff'); }
  for (const x of [PX + 32, PX + 46, PX + 60]) windowAt(x, 108);
  for (const x of [TX - 76, TX - 52, TX - 28]) windowAt(x, 108);
  windowAt(PX - 6, 44); windowAt(PX - 6, 66);
  b.rect(PX + 3, 40, 7, 5, '#e04a3a'); b.rect(PX + 3, 46, 7, 2, '#1e5ab0'); // a name plate
  for (const [x, y] of [[TX - 80, 100], [TX - 60, 100], [TX - 40, 100], [PX + 28, 101], [PX + 50, 101], [PX + 70, 101], [PX - 18, 122], [PX + 12, 122]]) rail(x, y);
  // a robot arm reaching out from the truss
  const arm = (x0, y0, x1, y1) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) b.disc(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 2.3, O);
    for (let i = 0; i <= n; i++) b.disc(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1.2, '#ececf6');
  };
  arm(TX + 9, 62, TX + 34, 40); arm(TX + 34, 40, TX + 40, 74);
  for (const [x, y] of [[TX + 9, 62], [TX + 34, 40], [TX + 40, 74]]) { b.disc(x, y, 3.2, O); b.disc(x, y, 2, '#9c9cb4'); }
  // the docking port under the node
  cyl(PX - 11, 133, 22, 19, true, 40, 2);
  b.rect(PX - 16, 152, 32, 7, O);
  b.rect(PX - 15, 153, 30, 5, '#c89a3a'); b.rect(PX - 15, 153, 30, 1, '#fff0a0'); b.rect(PX - 15, 157, 30, 1, '#8a6a18');
  return b.canvas;
}

// ------------------------------------------------------------------ shared by Mars, the belt and Jupiter

/** Run a painter that works a few rows at a time straight to the end, and return what it painted. */
export function finish(job) {
  for (;;) {
    const r = job.next();
    if (r.done) return r.value;
  }
}

const SUN = norm([-0.52, -0.42, 0.74]); // the Moon's light: from the upper left, a little in front
const SUN2 = norm([SUN[0], SUN[1], 0]);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * A planet seen from latitude lat0 above its equator, with lon0 as the middle of the face. body() turns a
 * point of the disc (x right, y down, z towards us) into the planet's own frame, the same axes as sph();
 * screen() goes back.
 */
function view(lat0) {
  const s = Math.sin(lat0 * DEG), c = Math.cos(lat0 * DEG);
  return {
    body: (x, y, z) => [x, y * c - z * s, y * s + z * c],
    screen: ([x, y, z]) => [x, y * c + z * s, -y * s + z * c],
  };
}
const latOf = (yb) => -Math.asin(clamp(yb, -1, 1)) / DEG;

/** Call fn(i, nx, ny, nz) for the pixels of a disc (centre c0, radius R, columns up to xmax) within reach of the point C. */
function near(S, c0, R, xmax, C, reach, fn) {
  if (C[2] < -reach) return;
  const ext = Math.ceil(reach * R) + 1, sx = Math.round(c0 + C[0] * R), sy = Math.round(c0 + C[1] * R);
  for (let py = Math.max(0, sy - ext); py <= Math.min(S - 1, sy + ext); py++)
    for (let px = Math.max(0, sx - ext); px <= Math.min(xmax, sx + ext); px++) {
      const nx = (px - c0) / R, ny = (py - c0) / R, q = nx * nx + ny * ny;
      if (q < 1) fn(py * S + px, nx, ny, Math.sqrt(1 - q));
    }
}

/** Pick a colour from a dark-to-light ramp for a brightness v (0..1), dithered on the pixel grid. */
function tone(ramp, v, px, py, lo = 1) {
  const N = ramp.length - 1;
  return ramp[Math.max(lo, Math.min(N, Math.floor(clamp(v) * N + (bayer(px, py) - 0.5) * 0.7 + 0.5)))];
}

// ------------------------------------------------------------------ Mars

const MARS_DUST = ['#1e0c0e', '#3a1612', '#5c2418', '#80361e', '#a04a26', '#bc5e30', '#d4763e', '#e69252', '#f2b070', '#fcd29a'];
const MARS_DARK = ['#160a0e', '#26100e', '#3a1a14', '#50241a', '#643020', '#7a3e28', '#8e4e32', '#a2603e', '#b6744e', '#c88a62'];
const MARS_ICE = ['#2e2638', '#4e4658', '#767088', '#a4a2b6', '#cccede', '#e8ecf4', '#fafcff'];
const MARS_LON0 = -80; // the middle of the face: the side the pane sees has Olympus Mons, the Tharsis volcanoes and the canyon
// Real places: [latitude, longitude, radius in degrees]
const OLYMPUS = [18.4, -134, 6.8];
const THARSIS = [[-8.3, -120.5, 3.6], [0.8, -113, 3.4], [11.8, -104.5, 3.5]]; // Arsia, Pavonis, Ascraeus Mons
// Valles Marineris, west to east: [latitude, longitude, half-width in degrees]
const VALLES = [[-6.5, -95, 0.9], [-8, -88, 1.3], [-9.5, -80, 1.8], [-10, -72, 2.3], [-10.5, -64, 2.1], [-11, -56, 1.6], [-9, -48, 1.4], [-6.5, -42, 1.6], [-4, -36, 2.0]];
const CANDOR = [[-5, -80, 0.8], [-5.5, -74, 1.4], [-6.5, -67, 1.2], [-8, -62, 0.7]]; // the twin chasm north of it

/** Mars at radius R pixels, seen a little from the north: its ice cap, the big volcanoes, the great canyon, old cratered south. */
export function* marsBig(R) {
  const P = 3, S = 2 * R + 1 + 2 * P, c0 = R + P, b = new Buf(S, S);
  const xmax = Math.min(S - 1, Math.ceil(c0 + 0.16 * R)); // the pane never shows the far side of the disc: leave it out
  const k = R / 294; // relief is sized for the pane the game was drawn for
  const vw = view(24), pt = (la, lo) => vw.screen(sph(la, lo - MARS_LON0));
  const hgt = new Float32Array(S * S), dark = new Float32Array(S * S);
  const each = (C, reach, fn) => near(S, c0, R, xmax, C, reach, fn);
  const dist = (C, nx, ny, nz) => Math.hypot(nx - C[0], ny - C[1], nz - C[2]);

  /** A shield volcano: a cone of lava flows (streaked light and dark), a caldera at the top; Olympus Mons also has its cliff. */
  const volcano = (la, lo, rd, tall, cliff) => {
    const C = pt(la, lo), a = rd * DEG, up = norm(cross(C, [1, 0, 0])), side = cross(C, up);
    each(C, a * (cliff ? 1.7 : 1.15), (i, nx, ny, nz) => {
      const r = dist(C, nx, ny, nz) / a, th = Math.atan2(dot([nx, ny, nz], up), dot([nx, ny, nz], side));
      if (r < 1) {
        const cone = cliff ? (r > 0.86 ? ((1 - r) / 0.14) * 8 : 8 + tall * Math.pow(1 - r / 0.86, 1.5)) : tall * Math.pow(1 - r, 1.5);
        hgt[i] += cone * k;
        dark[i] += (vnoise(th * 9 + 20, r * 2.5, 75) - 0.5) * 1.1 * (1 - r); // lava flows running down
      } else if (cliff) hgt[i] += Math.max(0, 1.7 - r) * (fbm(nx * 60, ny * 60, 71, 2) - 0.5) * 3 * k; // the ridged ground round it
      const cal = cliff ? 0.2 : 0.24;
      if (r < cal) hgt[i] -= (cliff ? 8 : 6) * (1 - Math.pow(r / cal, 5)) * k;
    });
  };
  volcano(...OLYMPUS, 22, true);
  for (const [la, lo, rd] of THARSIS) volcano(la, lo, rd * 1.3, 19, false); // the three Tharsis volcanoes in a row
  yield;
  // Valles Marineris: a long trench with a flat, dark floor, and the maze of Noctis Labyrinthus at its head
  {
    const deep = new Float32Array(S * S).fill(9);
    for (const line of [VALLES, CANDOR])
      for (let s = 0; s < line.length - 1; s++) {
        const [la0, lo0, w0] = line[s], [la1, lo1, w1] = line[s + 1];
        const steps = Math.ceil(Math.hypot(la1 - la0, lo1 - lo0) / 0.5);
        for (let j = 0; j < steps; j++) {
          const f = j / steps, w = (w0 + (w1 - w0) * f) * 1.3 * DEG;
          const C = pt(la0 + (la1 - la0) * f, lo0 + (lo1 - lo0) * f);
          each(C, w * 1.2, (i, nx, ny, nz) => { deep[i] = Math.min(deep[i], dist(C, nx, ny, nz) / w); });
        }
      }
    const NOC = pt(-7, -101);
    each(NOC, 7 * DEG, (i, nx, ny, nz) => {
      const fade = 1 - dist(NOC, nx, ny, nz) / (7 * DEG);
      if (fade <= 0) return;
      const [xb, yb, zb] = vw.body(nx, ny, nz);
      const ridge = Math.abs(fbm(xb * 26 + 3, yb * 26 + zb * 9, 73, 3) - 0.5);
      if (ridge < 0.04 * fade) deep[i] = Math.min(deep[i], 0.35 + ridge / (0.04 * fade) * 0.6);
    });
    for (let i = 0; i < S * S; i++) {
      const r = deep[i];
      if (r >= 1) continue;
      hgt[i] -= 8 * (1 - smooth(0.62, 1, r)) * k;
      dark[i] += 0.4 * (1 - smooth(0.5, 0.9, r));
    }
  }
  yield;
  // craters: crowded in the old south, few on the lava of Tharsis and the smooth northern plains
  {
    const rr = rng(23);
    for (let n = 0; n < 900; n++) {
      const x = rr() * 2 - 1, y = rr() * 2 - 1;
      if (x * x + y * y > 0.97 || c0 + x * R > xmax + 8) continue;
      const C = [x, y, Math.sqrt(1 - x * x - y * y)], [xb, yb, zb] = vw.body(...C);
      const la = latOf(yb), lo = Math.atan2(xb, zb) / DEG + MARS_LON0;
      const tharsis = Math.hypot(la - 2, (lo + 112) * 0.8) < 30;
      if (rr() > (tharsis ? 0.06 : la > 25 ? 0.12 : la > 0 ? 0.35 : 0.85)) continue;
      const a = (0.22 + Math.pow(rr(), 3.2) * 2.6) * DEG, pr = a * R, depth = Math.min(5, pr * 0.32) * (0.7 + k * 0.3), dk = rr() < 0.3;
      each(C, a * 1.4, (i, nx, ny, nz) => {
        const r = dist(C, nx, ny, nz) / a;
        if (r > 1.4) return;
        if (r < 0.9) {
          hgt[i] -= depth * (pr > 7 ? 1 - smooth(0.5, 0.9, r) : 1 - (r / 0.9) ** 2);
          if (dk) dark[i] += 0.3;
        } else hgt[i] += depth * 0.35 * (1 - (r - 0.9) / 0.5);
      });
    }
  }
  yield;
  // paint: ice, dark ground or bright dust, lit from the upper left, with the relief catching the light
  for (let py = 0; py < S; py++) {
    for (let px = 0; px <= xmax; px++) {
      const nx = (px - c0) / R, ny = (py - c0) / R, q = nx * nx + ny * ny, i = py * S + px;
      if (q > 1) {
        // a thin haze of dust round the lit edge
        const d = Math.sqrt(q), out = (d - 1) * R, facing = (nx * SUN2[0] + ny * SUN2[1]) / d;
        if (out < 1.2 && facing > 0.05) b.set(px, py, facing > 0.4 ? '#e0a27c' : '#9a5040');
        else if (out < 2.6 && facing > 0.3 && bayer(px, py) < facing) b.set(px, py, '#4a2028');
        continue;
      }
      const nz = Math.sqrt(1 - q), [xb, yb, zb] = vw.body(nx, ny, nz);
      const la = latOf(yb), lo = Math.atan2(xb, zb) / DEG + MARS_LON0, coslat = Math.cos(la * DEG);
      // where the ground is dark: a broad belt in the south, the "eye" of Solis Lacus, the northern plains; Tharsis is dusty
      const pat = fbm(xb * 3.1 + zb * 1.3 + 5, yb * 3.1 - zb * 0.7, 51, 5);
      let dk = dark[i] + clamp((pat - 0.5) * 6 + 0.95 * Math.exp(-(((la + 24 + (pat - 0.5) * 16) / 13) ** 2)) - 0.18);
      dk += 0.7 * Math.exp(-((la + 26) ** 2 + ((lo + 87) * coslat) ** 2) / 22) * (fbm(xb * 20, yb * 20, 53, 2) > 0.4 ? 1 : 0.4);
      dk += clamp((la - 40) / 12) * (pat > 0.42 ? 0.45 : 0.15);
      dk -= 0.55 * Math.exp(-((la - 2) ** 2 + ((lo + 112) * coslat) ** 2) / 700);
      // the north polar cap, its edge ragged with frost, cut by dark spiral troughs
      const colat = 90 - la;
      let ice = colat < 12 + (fbm(xb * 7, zb * 7, 61, 3) - 0.5) * 8 || (colat < 21 && fbm(xb * 11 + 3, zb * 11, 63, 3) > 0.66);
      const lane = ice && colat > 2.5 && Math.cos(3 * (lo * DEG + colat * 0.24)) > 0.8;
      const sun = nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
      if (sun <= 0) { b.set(px, py, '#0e0610'); continue; }
      const gx = (hgt[i + 1] - hgt[i - 1]) / 2, gy = (hgt[i + S] - hgt[i - S]) / 2;
      const d = Math.pow(sun, 0.65);
      let v = d * (0.9 + (fbm(xb * 40, yb * 40 + zb * 13, 57, 2) - 0.5) * 0.2) - (gx * SUN2[0] + gy * SUN2[1]) * 0.5 * (0.5 + 0.9 * (1 - d));
      if (lane) v *= 0.62;
      const ramp = ice ? MARS_ICE : dk > 0.5 + (bayer(px + 2, py + 1) - 0.5) * 0.3 ? MARS_DARK : MARS_DUST;
      b.set(px, py, tone(ramp, v, px, py));
    }
    if (py % 6 === 5) yield;
  }
  return { cv: b.canvas, R, ox: [0.6, -0.22] };
}

// ------------------------------------------------------------------ Jupiter

const JUP = {
  zone: ['#241c22', '#463830', '#6e5c4c', '#988068', '#bea686', '#dcc6a4', '#f0e2c6', '#fff8ea'],
  belt: ['#20120e', '#3a2016', '#583020', '#76442a', '#925a38', '#ac724a', '#c48e62', '#d8ac80'],
  red: ['#2a0e0c', '#4e1812', '#762618', '#9a3822', '#b84e2e', '#d06a40', '#e28a58', '#f0ac7c'],
  blue: ['#12141e', '#202838', '#323e54', '#48586e', '#62748a', '#8496aa'],
  pole: ['#141418', '#242226', '#38342f', '#4e4840', '#665e50', '#7e7462', '#968c76'],
};
// Bands from north to south: [southern edge in degrees, family, brightness]
const BANDS = [[48, 'pole', 0.85], [40, 'belt', 0.86], [33, 'zone', 0.9], [25, 'belt', 0.88], [18, 'zone', 1], [7, 'belt', 0.84], [-7, 'zone', 0.97],
  [-18, 'belt', 0.88], [-27, 'zone', 1], [-34, 'belt', 0.86], [-44, 'zone', 0.93], [-52, 'belt', 0.84], [-91, 'pole', 0.85]];
const GRS = { la: -22, lo: -46, a: 11, b: 6.2 }; // the Great Red Spot, its half-width and half-height in degrees
const OVALS = [[-40.5, -74], [-41, -30], [-40, -14]]; // white storms in the south
const IO_SHADOW = [13, -63]; // where the moon Io's shadow falls

function bandAt(la) {
  let k = 0;
  while (la < BANDS[k][0]) k++;
  return k;
}

/** Jupiter at radius R pixels: its belts and zones in turmoil, the Great Red Spot, white ovals, and Io with its shadow. */
export function* jupiterBig(R) {
  const S = 2 * R + 1, c0 = R, b = new Buf(S, S);
  const xmax = Math.min(S - 1, Math.ceil(c0 - 0.2 * R)); // it passes so close that the pane only sees its left side
  const vw = view(0);
  const shadow = vw.screen(sph(...IO_SHADOW));
  const shadowR = Math.max(3, Math.round(R * 0.024));
  for (let py = 0; py < S; py++) {
    for (let px = 0; px <= xmax; px++) {
      const nx = (px - c0) / R, ny = (py - c0) / R, q = nx * nx + ny * ny;
      if (q > 1) continue;
      const nz = Math.sqrt(1 - q), [xb, yb, zb] = vw.body(nx, ny, nz);
      let la = latOf(yb), lo = Math.atan2(xb, zb) / DEG;
      const sun = nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
      if (sun <= 0) { b.set(px, py, '#0a0810'); continue; }
      // the storm turns the clouds round it: swirl the coordinates near the Great Red Spot
      let u = (lo - GRS.lo) * Math.cos(la * DEG) / GRS.a, w = (la - GRS.la) / GRS.b, e = Math.hypot(u, w);
      if (e < 2.2) {
        const ang = 1.5 * Math.pow((2.2 - e) / 2.2, 2) * (e < 1 ? 1.8 : 1);
        const cu = Math.cos(ang), su = Math.sin(ang);
        [u, w] = [u * cu - w * su, u * su + w * cu];
        la = GRS.la + w * GRS.b;
        lo = GRS.lo + (u * GRS.a) / Math.cos(la * DEG);
      }
      // ragged band edges, and long streaks along each band
      const wob = (fbm(lo * 0.09 + 3, la * 0.32, 41, 4) - 0.5) * 3.8 + (fbm(lo * 0.32, la * 1.1 + 7, 43, 3) - 0.5) * 1.8;
      const lt = la + wob * (e < 2.2 ? 0.4 : 1);
      let k = bandAt(lt);
      const top = k ? BANDS[k - 1][0] : 90, bottom = BANDS[k][0], th = bayer(px + 1, py + 3);
      if (top - lt < 1.1 && k > 0 && (1.1 - (top - lt)) / 2.2 > th) k--;
      else if (lt - bottom < 1.1 && k < BANDS.length - 1 && (1.1 - (lt - bottom)) / 2.2 > th) k++;
      let [, fam, bright] = BANDS[k];
      bright += (fbm(lo * 0.05 + 11, la * 1.7, 47, 3) - 0.5) * 0.26 + (fbm(lo * 0.4, la * 3, 49, 2) - 0.5) * 0.08;
      // festoons: blue-grey plumes hanging from the north belt into the bright equator
      if (lt < 7.5 && lt > 2.5) {
        const cell = Math.floor((lo + 400) / 17), strong = vnoise(cell * 1.7, 3, 77);
        const plume = Math.abs(((((lo + (7.5 - lt) * (2 + strong * 2.5)) % 17) + 17) % 17) - 8.5);
        const reach = (lt - 2.5) * (0.18 + strong * 0.22);
        if (strong > 0.3 && plume < reach + (bayer(px, py + 2) - 0.5) * 0.5) { fam = 'blue'; bright = 0.8 + (lt - 2.5) * 0.03; }
      }
      // the Great Red Spot and the pale hollow round it
      const E = Math.hypot((lo - GRS.lo) * Math.cos(la * DEG) / GRS.a, (la - GRS.la) / GRS.b);
      if (e < 1) { fam = 'red'; bright = 0.82 + 0.1 * Math.sin(e * 10 + Math.atan2(w, u) * 2) + (e < 0.35 ? 0.1 : 0) + (fbm(u * 3, w * 3, 79, 2) - 0.5) * 0.2; }
      else if (e < 1.08 + (fbm(u * 4 + 2, w * 4, 83, 2) - 0.5) * 0.3) { fam = 'zone'; bright = 1.02; }
      else if (E < 2.6 && lo > GRS.lo && fam === 'belt') bright += (fbm(lo * 0.5, la * 0.9, 45, 3) - 0.5) * 0.5; // the churning wake
      // white ovals with a dark rim
      for (const [ola, olo] of OVALS) {
        const o = Math.hypot((lo - olo) * Math.cos(la * DEG) / 3.2, (la - ola) / 2.1);
        if (o < 1) { fam = 'zone'; bright = 1.2 - o * 0.15; }
        else if (o < 1.18 && bayer(px, py) < (1.18 - o) / 0.12) { fam = 'belt'; bright = 0.9; }
      }
      // the shadow of Io
      if (Math.hypot(nx - shadow[0], ny - shadow[1]) * R < shadowR) { b.set(px, py, '#08060a'); continue; }
      const limb = Math.pow(nz, 0.25);
      b.set(px, py, tone(JUP[fam], Math.pow(sun, 0.5) * bright * (0.55 + 0.45 * limb), px, py));
    }
    if (py % 5 === 4) yield;
  }
  // Io floats in front, its shadow down and to the right of it: a small yellow world spotted with volcanoes
  const ir = Math.max(4, Math.round(R * 0.026)), io = new Buf(2 * ir + 1, 2 * ir + 1);
  for (let y = -ir; y <= ir; y++)
    for (let x = -ir; x <= ir; x++) {
      const q = (x * x + y * y) / (ir * ir);
      if (q > 1) continue;
      const nx = x / ir, ny = y / ir, nz = Math.sqrt(1 - q), sun = nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
      const spot = fbm(nx * 3 + 4, ny * 3, 81, 3);
      const ramp = spot > 0.62 ? ['#1a0c08', '#4a1c0c', '#7a3010', '#a84a18', '#c86a2a'] : spot < 0.36 ? ['#2a2618', '#6a6448', '#b0aa80', '#e8e4c4', '#fffff0'] : ['#2a200a', '#6a5014', '#b08a1e', '#e0be3a', '#fff07a'];
      io.set(x + ir, y + ir, tone(ramp, sun > 0 ? Math.pow(sun, 0.6) : 0, x, y, 0));
    }
  const ioAt = [Math.round(c0 + shadow[0] * R - 3.2 * shadowR - ir), Math.round(c0 + shadow[1] * R - 2.4 * shadowR - ir)];
  return { cv: b.canvas, R, ox: [0.72, -0.12], moons: [{ cv: io.canvas, x: ioAt[0], y: ioAt[1] }] };
}

// ------------------------------------------------------------------ the asteroid belt

const ROCK_STONY = ['#0e0c10', '#1e1a1e', '#2e2826', '#403632', '#54483e', '#6a5c4c', '#80705c', '#988670', '#b2a088', '#ccbca2'];
const ROCK_DARK = ['#0a0a0e', '#16161c', '#222228', '#302e34', '#3e3c42', '#4e4a50', '#605a60', '#746e72', '#8a8486'];

/**
 * A lumpy rock of mean radius r: a bumpy outline stretched along a turned axis, a domed surface with craters
 * (big = with a huge basin and grooves, like Vesta), shaded from its own slopes.
 */
function* lumpyRock(r, seed, ramp, big = false) {
  const rr = rng(seed), stretch = 1 + rr() * 0.45, rot = rr() * Math.PI;
  const ext = Math.ceil(r * 1.25 * stretch) + 2, S = 2 * ext + 1, b = new Buf(S, S);
  const cr = Math.cos(rot), sr = Math.sin(rot), hgt = new Float32Array(S * S);
  const rad = (a) => r * (0.84 + 0.3 * vnoise(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4 + 5, seed) + 0.12 * (vnoise(Math.cos(a) * 4 + 9, Math.sin(a) * 4, seed + 3) - 0.5));
  const local = (x, y) => [(x * cr + y * sr) / stretch, -x * sr + y * cr];
  for (let y = -ext; y <= ext; y++) {
    for (let x = -ext; x <= ext; x++) {
      const [u, v] = local(x, y), d = Math.hypot(u, v), u2 = d / rad(Math.atan2(v, u));
      if (u2 >= 1) continue;
      hgt[(y + ext) * S + x + ext] = r * 0.85 * Math.sqrt(1 - u2 * u2) + (fbm(x * 0.09 + seed, y * 0.09, seed, 4) - 0.5) * r * 0.22 + 0.01;
    }
    if (y % 40 === 39) yield;
  }
  const pits = [];
  const nPits = big ? 70 : Math.round(2 + r * 0.4);
  for (let n = 0; n < nPits; n++) pits.push([(rr() * 2 - 1) * r * stretch, (rr() * 2 - 1) * r, Math.max(1.2, r * (0.05 + Math.pow(rr(), 3) * 0.28))]);
  if (big) pits.push([r * 0.25, r * 0.5, r * 0.55, 'basin']);
  yield;
  for (const [n, [px, py, pr, kind]] of pits.entries()) {
    if (n % 20 === 19) yield;
    for (let y = Math.floor(py - pr * 1.4); y <= Math.ceil(py + pr * 1.4); y++)
      for (let x = Math.floor(px - pr * 1.4); x <= Math.ceil(px + pr * 1.4); x++) {
        const i = (y + ext) * S + x + ext;
        if (x < -ext || x > ext || y < -ext || y > ext || !hgt[i]) continue;
        const q = Math.hypot(x - px, y - py) / pr;
        if (q < 0.9) hgt[i] -= pr * 0.38 * (1 - (q / 0.9) ** 2) - (kind && q < 0.18 ? pr * 0.3 * (1 - q / 0.18) : 0);
        else if (q < 1.4) hgt[i] += pr * 0.12 * (1 - (q - 0.9) / 0.5);
      }
  }
  if (big)
    for (let y = -ext; y <= ext; y++)
      for (let x = -ext; x <= ext; x++) {
        const i = (y + ext) * S + x + ext, g = (((x * 0.42 - y * 0.91) % 11) + 11) % 11;
        if (hgt[i] && g < 1.4 && Math.abs(x * 0.91 + y * 0.42) < r * 0.8) hgt[i] -= 1.4 * (1 - g / 1.4); // grooves round its middle
      }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      if (!hgt[i]) continue;
      const gx = ((hgt[i + 1] || 0) - (hgt[i - 1] || 0)) / 2, gy = ((hgt[i + S] || 0) - (hgt[i - S] || 0)) / 2;
      const l = Math.hypot(gx, gy, 1), lam = (-gx * SUN[0] - gy * SUN[1] + SUN[2]) / l;
      const v = Math.max(0, lam) * 0.92 + 0.04 + (fbm(x * 0.2 + seed, y * 0.2, seed + 7, 2) - 0.5) * 0.14;
      b.set(x, y, tone(ramp, v, x, y));
    }
    if (y % 40 === 39) yield;
  }
  return b.canvas;
}

/**
 * The asteroid belt for a pane W x H: a big lumpy asteroid passing on the right, and rocks of every size
 * drifting by on the way, the near ones faster. Each item: { cv, x (centre), t0 (when it comes in), v (how fast) }.
 */
export function* beltBig(W, H) {
  const k = W / 256, rr = rng(91), items = [];
  items.push({ cv: yield* lumpyRock(Math.round(W * 0.3), 5, ROCK_STONY, true), x: W * 0.78, t0: 0, v: 1 });
  function* add(n, r0, r1, v0, v1, side) {
    for (let j = 0; j < n; j++) {
      const r = Math.max(1.5, (r0 + rr() * (r1 - r0)) * k), v = v0 + rr() * (v1 - v0);
      const x = side ? W * (0.04 + rr() * 0.42) : W * (0.03 + rr() * 0.94);
      const cv = yield* lumpyRock(r, 200 + items.length * 7, rr() < 0.4 ? ROCK_DARK : ROCK_STONY);
      items.push({ cv, x, t0: rr() * (0.96 - 1 / v), v });
    }
  }
  yield* add(16, 1.5, 3, 1.05, 1.25); // far away: specks
  yield* add(9, 4, 8, 1.4, 1.9);
  yield* add(4, 11, 19, 2.3, 3.1, true); // close by: big and fast, on the side away from the big one
  items.sort((a, c) => a.v - c.v);
  return { items };
}
