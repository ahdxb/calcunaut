// The big things the rocket flies past, close enough to fill the pane: the Moon and the Space Station.
// Each is drawn once into a picture far larger than the scene; the scene slides it under the rocket.
import { Buf, bayer, fbm, rng } from './pixel.js';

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
