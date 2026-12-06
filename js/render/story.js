// The story pictures shown at a stop: each fills the rocket pane, with the words in a box along the bottom.
import { bayer, makeCanvas, hexToRgb } from './pixel.js';
import { drawText, textWidth } from './font.js';
import { CPS } from '../stops.js';

const INK = '#16142a', PAPER = '#f4ecd8';

// Each picture fills the pane. It is painted with curves and soft shading, then cut down to a small palette with
// ordered dithering, the way the story screens of old adventure games looked.
const PAL = [
  '#0a0818', '#16142a', '#221e42', '#2e2c5a', '#3e3c78', '#5654a0', '#7c7cc8', '#a8acf0',
  '#4a4a60', '#76768e', '#a4a4bc', '#d0d0e2', '#f4f4fa',
  '#3a1c22', '#5a2a2a', '#8e4a3a', '#c8785a', '#e8a682', '#f8cfa8',
  '#7a3a14', '#c86a1e', '#f0a030', '#ffd27a', '#fff4c0',
  '#a02a30', '#e04a3a', '#ff8a70',
  '#1a5a4a', '#3aa878', '#8ef0c0',
  '#123a78', '#1e5ab0', '#3a8ae0', '#7ac4f8', '#c8ecff',
].map(hexToRgb);
function quantize(cv, spread = 24) {
  const g = cv.getContext('2d'), im = g.getImageData(0, 0, cv.width, cv.height), d = im.data;
  for (let y = 0; y < cv.height; y++)
    for (let x = 0; x < cv.width; x++) {
      const i = (y * cv.width + x) * 4, o = (bayer(x, y) - 0.5) * spread;
      const r = d[i] + o, gg = d[i + 1] + o, bb = d[i + 2] + o;
      let best = PAL[0], bd = Infinity;
      for (const p of PAL) {
        const dd = (r - p[0]) ** 2 * 0.9 + (gg - p[1]) ** 2 * 1.2 + (bb - p[2]) ** 2 * 0.8;
        if (dd < bd) { bd = dd; best = p; }
      }
      d[i] = best[0]; d[i + 1] = best[1]; d[i + 2] = best[2]; d[i + 3] = 255;
    }
  g.putImageData(im, 0, 0);
}
/**
 * Paint a picture the size of the pane. fn draws in units where the picture is 100 wide, HH tall, and may return
 * labels to print on top. A pane wider than the picture shows B more units of background on each side.
 */
function paint(W, H, fn) {
  const cv = makeCanvas(W, H), g = cv.getContext('2d'), U = Math.min(W / 100, H / 122), B = (W / U - 100) / 2;
  g.save(); g.scale(U, U); g.translate(B, 0);
  cv.labels = fn(g, H / U, U, B) || [];
  g.restore();
  quantize(cv);
  return cv;
}

const TAU = Math.PI * 2;
const P = (g, fill, path) => { g.beginPath(); path(g); g.fillStyle = fill; g.fill(); };
const S = (g, col, lw, path) => { g.beginPath(); path(g); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); };
const lin = (g, x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
const rad = (g, x, y, r0, r1, stops) => { const gr = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
const rrect = (g, x, y, w, h, r) => { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const SK = ['#f8cfa8', '#e8a682', '#c8785a', '#8e4a3a', '#5a2a2a']; // skin, light to dark

/** A round window with the Earth going by. */
function porthole(g, x, y, r) {
  P(g, INK, (g) => g.arc(x, y, r + 3.2, 0, TAU));
  P(g, lin(g, x - r, y - r, x + r, y + r, [[0, '#f4f4fa'], [0.5, '#a4a4bc'], [1, '#4a4a60']]), (g) => g.arc(x, y, r + 2.4, 0, TAU));
  P(g, INK, (g) => g.arc(x, y, r + 0.6, 0, TAU));
  g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip();
  g.fillStyle = '#0a0818'; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  const ey = y + r * 1.75, er = r * 1.9;
  P(g, '#c8ecff', (g) => g.arc(x - 3, ey, er + 0.9, 0, TAU));
  P(g, rad(g, x - 8, ey - er * 0.7, 1, er * 1.2, [[0, '#7ac4f8'], [0.5, '#3a8ae0'], [1, '#123a78']]), (g) => g.arc(x - 3, ey, er, 0, TAU));
  P(g, '#3aa878', (g) => g.ellipse(x + 4, ey - er + 4, 4, 1.6, -0.2, 0, TAU));
  for (const [dx, dy, w, h] of [[-8, 4.5, 7, 1.8], [3, 7, 8, 2], [-3, 2.4, 4, 1.1]]) P(g, '#f4f4fa', (g) => g.ellipse(x - 3 + dx, ey - er + dy, w, h, 0.1, 0, TAU));
  g.globalAlpha = 0.22;
  P(g, '#ffffff', (g) => { g.moveTo(x - r, y - r * 0.2); g.lineTo(x - r * 0.2, y - r); g.lineTo(x + r * 0.25, y - r); g.lineTo(x - r, y + r * 0.3); });
  g.globalAlpha = 1;
  g.restore();
}

/** 'hatch': seen from the rocket's cabin, the hatch is open and someone floats in the light beyond. */
function sceneHatch(g, HH, U, B) {
  const cx = 53, cy = (HH - 30) / 2 + 3;
  g.fillStyle = lin(g, 0, 0, 100, HH, [[0, '#221e42'], [1, '#0a0818']]); g.fillRect(-B, 0, 100 + 2 * B, HH);
  // the cabin's padded wall
  for (let x = -B - 32; x < 100 + B; x += 16) S(g, '#16142a', 0.8, (g) => { g.moveTo(x, 0); g.lineTo(x + 26, HH); });
  for (let y = 6; y < HH + 24; y += 24) S(g, '#16142a', 0.8, (g) => { g.moveTo(-B, y); g.lineTo(100 + B, y - 12 - B / 4); });
  P(g, rad(g, cx, cy, 30, 84, [[0, 'rgba(255,210,122,.6)'], [1, 'rgba(255,210,122,0)']]), (g) => g.rect(-B, 0, 100 + 2 * B, HH));
  // the hatch ring and its bolts
  P(g, rad(g, cx, cy, 34, 50, [[0, '#d0d0e2'], [0.45, '#76768e'], [1, '#221e42']]), (g) => g.arc(cx, cy, 49, 0, TAU));
  S(g, INK, 1, (g) => g.arc(cx, cy, 49, 0, TAU));
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 + 0.26, bx = cx + Math.cos(a) * 44, by = cy + Math.sin(a) * 44;
    P(g, '#2e2c5a', (g) => g.arc(bx, by, 1.9, 0, TAU));
    P(g, '#d0d0e2', (g) => g.arc(bx - 0.4, by - 0.4, 0.9, 0, TAU));
  }
  // the tunnel, ring after ring
  [[39.5, '#221e42'], [34, '#2e2c5a'], [28.5, '#3e3c78'], [23.5, '#5654a0']].forEach(([r, col], i) => {
    P(g, col, (g) => g.arc(cx + i * 0.6, cy - i * 0.7, r, 0, TAU));
    S(g, INK, 0.7, (g) => g.arc(cx + i * 0.6, cy - i * 0.7, r, 0, TAU));
  });
  S(g, '#f0a030', 1.4, (g) => { g.moveTo(cx - 29, cy + 9); g.lineTo(cx - 23, cy + 15); });
  S(g, '#f0a030', 1.4, (g) => { g.moveTo(cx + 27, cy - 16); g.lineTo(cx + 31, cy - 8); });
  // the station beyond, full of light
  const ox = cx + 2.4, oy = cy - 2.8, r = 19.5;
  g.save(); g.beginPath(); g.arc(ox, oy, r, 0, TAU); g.clip();
  g.fillStyle = rad(g, ox, oy, 2, r, [[0, '#fff4c0'], [0.55, '#ffd27a'], [1, '#f0a030']]); g.fillRect(ox - r, oy - r, 2 * r, 2 * r);
  S(g, '#c86a1e', 0.6, (g) => { g.rect(ox - 6, oy - 7, 12, 14); for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(ox + sx * 6, oy + sy * 7); g.lineTo(ox + sx * 20, oy + sy * 22); } });
  // a crew member floating there, waving
  const fx = ox - 1, fy = oy + 1, DK = '#221e42';
  S(g, DK, 2.6, (g) => { g.moveTo(fx, fy - 2); g.lineTo(fx + 1.5, fy + 5); });
  S(g, DK, 2, (g) => { g.moveTo(fx + 1, fy + 5); g.lineTo(fx + 5, fy + 11); g.moveTo(fx + 2, fy + 5); g.lineTo(fx + 0.5, fy + 12.5); });
  S(g, DK, 1.7, (g) => { g.moveTo(fx - 0.5, fy - 1.5); g.lineTo(fx - 6, fy - 8.5); g.moveTo(fx + 1, fy - 1); g.lineTo(fx + 6.5, fy + 2); });
  P(g, DK, (g) => g.arc(fx - 0.4, fy - 6, 2.9, 0, TAU));
  g.restore();
  S(g, INK, 0.9, (g) => g.arc(ox, oy, r, 0, TAU));
  // light pouring into the cabin
  g.globalAlpha = 0.13;
  for (const a of [-2.5, -1.9, -0.9, 0.4, 1.2, 2.3]) P(g, '#fff4c0', (g) => { g.moveTo(ox + Math.cos(a) * 17, oy + Math.sin(a) * 17); g.lineTo(ox + Math.cos(a - 0.12) * 130, oy + Math.sin(a - 0.12) * 130); g.lineTo(ox + Math.cos(a + 0.12) * 130, oy + Math.sin(a + 0.12) * 130); });
  g.globalAlpha = 1;
  // the hatch door, swung open towards us, with its wheel
  const dx = -B - 13, door = (g) => g.ellipse(dx, cy + 8, 24, 47, 0.12, 0, TAU);
  P(g, lin(g, dx - 17, 0, dx + 25, 0, [[0, '#16142a'], [0.7, '#4a4a60'], [1, '#a4a4bc']]), door); S(g, INK, 1, door);
  S(g, INK, 3.2, (g) => g.ellipse(dx + 1, cy + 8, 9, 19, 0.12, -1.3, 1.5));
  S(g, '#a4a4bc', 1.6, (g) => g.ellipse(dx + 1, cy + 8, 9, 19, 0.12, -1.3, 1.5));
  for (const [x, y] of [[22, 12], [78, HH - 44], [88, 30], [30, HH - 52], [64, 9]]) P(g, 'rgba(255,244,192,.8)', (g) => g.arc(x, y, 0.55, 0, TAU)); // dust in the light
}

/** A thumbs-up, close to the lens. */
function thumb(g, x, y) {
  g.save(); g.translate(x, y); g.rotate(-0.16); g.scale(1.3, 1.3);
  const skin = lin(g, -9, 0, 10, 0, [[0, SK[0]], [0.5, SK[1]], [1, SK[2]]]);
  const sleeve = (g) => rrect(g, -8.5, 9.5, 18, 22, 2);
  P(g, lin(g, -8, 0, 10, 0, [[0, '#3a8ae0'], [1, '#123a78']]), sleeve); S(g, INK, 0.8, sleeve);
  P(g, '#f4f4fa', (g) => g.rect(-8.5, 9.5, 18, 2.6)); S(g, INK, 0.6, (g) => g.rect(-8.5, 9.5, 18, 2.6));
  const up = (g) => rrect(g, -8.5, -14, 7, 16, 3.4);
  P(g, skin, up); S(g, SK[4], 0.8, up);
  P(g, SK[0], (g) => rrect(g, -7.2, -13, 3.6, 4, 1.6)); // the nail
  const fist = (g) => rrect(g, -8, -2.5, 18, 13.5, 4.2);
  P(g, skin, fist); S(g, SK[4], 0.8, fist);
  for (const k of [1, 4.2, 7.4]) S(g, SK[3], 0.6, (g) => { g.moveTo(1, k); g.lineTo(9.6, k); });
  g.restore();
}

/**
 * 'face': the commander, close up, her hair floating. o.eyes: 'open' | 'closed' | 'joy';
 * o.mouth: 'smile' | 'talk' | 'grin'.
 */
function sceneFace(g, HH, o, B = 0) {
  // the station behind her, out of focus
  g.fillStyle = lin(g, 0, 0, 70, HH, [[0, '#5654a0'], [0.5, '#2e2c5a'], [1, '#16142a']]); g.fillRect(-B, 0, 100 + 2 * B, HH);
  for (const [x, y, w, h, col] of [[-4, 10, 20, 44, '#3e3c78'], [-4, 58, 16, 50, '#2e2c5a'], [84, 48, 20, 70, '#221e42'], [56, -4, 18, 14, '#3e3c78']]) {
    P(g, col, (g) => g.rect(x, y, w, h)); S(g, '#221e42', 0.7, (g) => g.rect(x, y, w, h));
  }
  P(g, rad(g, 30, 2, 1, 46, [[0, 'rgba(255,244,192,.7)'], [1, 'rgba(255,244,192,0)']]), (g) => g.rect(0, 0, 100, 52));
  P(g, '#fff4c0', (g) => g.rect(14, 1.5, 32, 2.6)); S(g, INK, 0.6, (g) => g.rect(14, 1.5, 32, 2.6));
  porthole(g, 84, 21, 11.5);
  S(g, INK, 1.3, (g) => { g.moveTo(58, 0); g.bezierCurveTo(60, 16, 66, 4, 70, 12); });
  S(g, '#e04a3a', 0.9, (g) => { g.moveTo(0, 56); g.bezierCurveTo(6, 52, 8, 60, 14, 57); });
  g.save(); g.translate(11, 31); g.rotate(-0.6); // a pencil floating by
  P(g, '#f0a030', (g) => g.rect(-6, -1, 11, 2)); P(g, '#f8cfa8', (g) => { g.moveTo(5, -1); g.lineTo(8, 0); g.lineTo(5, 1); }); P(g, '#ff8a70', (g) => g.rect(-7.6, -1, 1.8, 2));
  S(g, INK, 0.5, (g) => { g.moveTo(-7.6, -1); g.lineTo(5, -1); g.lineTo(8, 0); g.lineTo(5, 1); g.lineTo(-7.6, 1); g.closePath(); });
  g.restore();

  g.save(); g.translate(47, (HH - 30) / 2 + 7); g.rotate(-0.07); g.scale(1.36, 1.36);
  const HAIR = '#3a1c22', HAIR2 = '#8e4a3a';
  const head = (g) => { g.moveTo(0, -28); g.bezierCurveTo(16, -28, 23, -16, 22, -2); g.bezierCurveTo(21, 12, 13, 25, 0, 27.5); g.bezierCurveTo(-13, 25, -21, 12, -22, -2); g.bezierCurveTo(-23, -16, -16, -28, 0, -28); };
  // neck, then her flight suit over it
  P(g, lin(g, -8, 0, 9, 0, [[0, SK[1]], [1, SK[3]]]), (g) => g.rect(-8, 16, 16, 14));
  P(g, 'rgba(90,42,42,.5)', (g) => g.ellipse(1, 25, 9, 4.5, 0, 0, TAU));
  const suit = (g) => { g.moveTo(-10, 25); g.bezierCurveTo(-30, 28, -44, 36, -48, 60); g.lineTo(-50, 120); g.lineTo(56, 120); g.lineTo(50, 60); g.bezierCurveTo(46, 36, 30, 28, 10, 25); g.closePath(); };
  P(g, lin(g, -40, 30, 40, 90, [[0, '#3a8ae0'], [0.5, '#1e5ab0'], [1, '#123a78']]), suit); S(g, INK, 0.9, suit);
  P(g, '#f4f4fa', (g) => { g.moveTo(-8, 26); g.lineTo(0, 40); g.lineTo(8, 26); });
  const collar = (g) => { g.moveTo(-10, 24.5); g.lineTo(0, 41); g.lineTo(10, 24.5); g.lineTo(15, 30); g.lineTo(0, 52); g.lineTo(-15, 30); g.closePath(); };
  P(g, '#123a78', collar); S(g, INK, 0.7, collar);
  P(g, '#f4f4fa', (g) => g.arc(27, 54, 6, 0, TAU)); S(g, INK, 0.7, (g) => g.arc(27, 54, 6, 0, TAU)); P(g, '#e04a3a', (g) => g.arc(27, 54, 3.2, 0, TAU)); // mission patch
  // hair, floating as it does without gravity
  for (let i = 0; i < 8; i++) {
    const a = -1.3 + i * 0.37, len = 13 + 6 * Math.abs(Math.sin(i * 2.3 + 1)), bx = 21 * Math.sin(a), by = -14 - 19 * Math.cos(a);
    const tx = bx + len * Math.sin(a * 1.15) + 5 * Math.sin(i * 1.9 + 0.5), ty = by - len * Math.cos(a * 0.8);
    const nx = Math.cos(a) * 8.5, ny = Math.sin(a) * 8.5, curl = i % 2 ? 5 : -5;
    const tuft = (g) => { g.moveTo(bx - nx, by - ny); g.bezierCurveTo(bx - nx * 1.3 + (tx - bx) * 0.5, by - ny * 1.3 + (ty - by) * 0.5, tx - curl, ty + 2, tx, ty); g.bezierCurveTo(tx + curl * 0.6, ty + 5, bx + nx * 1.3 + (tx - bx) * 0.4, by + ny * 1.3 + (ty - by) * 0.4, bx + nx, by + ny); g.closePath(); };
    P(g, HAIR, tuft); S(g, INK, 0.5, tuft);
    S(g, HAIR2, 0.7, (g) => { g.moveTo(bx, by - 2); g.quadraticCurveTo((bx + tx) / 2 + curl * 0.3, (by + ty) / 2, bx + (tx - bx) * 0.75, by + (ty - by) * 0.75); });
  }
  P(g, HAIR, (g) => g.ellipse(0, -13, 25, 22, 0, 0, TAU));
  // ears, then the face
  for (const sx of [-1, 1]) { P(g, SK[2], (g) => g.ellipse(sx * 22.5, 1, 3.4, 6, 0, 0, TAU)); S(g, SK[4], 0.6, (g) => g.ellipse(sx * 22.5, 1, 3.4, 6, 0, 0, TAU)); }
  P(g, rad(g, -7, -8, 2, 34, [[0, SK[0]], [0.55, SK[1]], [1, SK[2]]]), head);
  g.save(); g.beginPath(); head(g); g.clip();
  P(g, 'rgba(142,74,58,.4)', (g) => g.ellipse(23, 6, 11, 30, 0.1, 0, TAU)); // the far cheek in shadow
  S(g, 'rgba(122,196,248,.95)', 1.7, (g) => { g.moveTo(21.5, -8); g.bezierCurveTo(21, 10, 14, 23, 4, 27); }); // Earth-light on the edge
  g.restore();
  S(g, SK[4], 0.8, head);
  // eyes
  for (const sx of [-1, 1]) {
    const ex = sx * 9.5, ey = -3.5;
    if (o.eyes === 'open') {
      const white = (g) => g.ellipse(ex, ey, 5.5, 4.4, 0, 0, TAU);
      P(g, '#f4f4fa', white);
      g.save(); g.beginPath(); white(g); g.clip();
      P(g, '#d0d0e2', (g) => g.rect(ex - 6, ey - 5, 12, 2.2)); // the lid's shadow
      P(g, rad(g, ex + 0.3, ey + 0.5, 0.5, 3.5, [[0, '#8ef0c0'], [0.6, '#3aa878'], [1, '#1a5a4a']]), (g) => g.arc(ex + 0.3, ey + 0.3, 3.5, 0, TAU));
      P(g, '#0a0818', (g) => g.arc(ex + 0.3, ey + 0.3, 1.6, 0, TAU));
      P(g, '#ffffff', (g) => g.arc(ex - 1, ey - 1.2, 1.05, 0, TAU));
      P(g, '#ffffff', (g) => g.arc(ex + 1.6, ey + 1.5, 0.5, 0, TAU));
      g.restore();
      S(g, HAIR, 1.3, (g) => { g.moveTo(ex - 6, ey - 0.4); g.quadraticCurveTo(ex, ey - 6.6, ex + 6, ey - 0.6); g.moveTo(ex + sx * 5.6, ey - 1.2); g.lineTo(ex + sx * 7.4, ey - 2.8); });
      S(g, SK[2], 0.6, (g) => { g.moveTo(ex - 4.6, ey + 3.2); g.quadraticCurveTo(ex, ey + 5.2, ex + 4.6, ey + 3.2); });
    } else if (o.eyes === 'joy') S(g, HAIR, 1.5, (g) => { g.moveTo(ex - 5.5, ey + 1.6); g.quadraticCurveTo(ex, ey - 4.8, ex + 5.5, ey + 1.6); });
    else S(g, HAIR, 1.3, (g) => { g.moveTo(ex - 5.5, ey); g.quadraticCurveTo(ex, ey + 3.4, ex + 5.5, ey); g.moveTo(ex + sx * 5.2, ey + 0.4); g.lineTo(ex + sx * 7, ey - 0.6); });
  }
  // nose, cheeks, freckles
  S(g, SK[2], 1, (g) => { g.moveTo(1.6, 0); g.quadraticCurveTo(3.8, 6.2, 1, 8.6); });
  S(g, SK[3], 0.8, (g) => { g.moveTo(-2.4, 9); g.quadraticCurveTo(0.4, 10.6, 2.8, 9.2); });
  P(g, SK[0], (g) => g.ellipse(-0.6, 5.6, 1.3, 1.8, 0, 0, TAU));
  for (const sx of [-1, 1]) P(g, 'rgba(255,138,112,.5)', (g) => g.ellipse(sx * 13.5, 7.5, 4.6, 3, 0, 0, TAU));
  for (const [x, y] of [[-12, 4], [-9.5, 5.6], [-14.5, 5.4], [11, 4.2], [13.6, 5.6], [9, 5.8]]) P(g, SK[2], (g) => g.arc(x, y, 0.45, 0, TAU));
  // mouth
  if (o.mouth === 'smile') {
    S(g, SK[4], 1.2, (g) => { g.moveTo(-7.5, 14.4); g.quadraticCurveTo(0, 20.6, 7.5, 14.4); });
    S(g, SK[3], 0.6, (g) => { g.moveTo(-8.6, 13.6); g.lineTo(-7.2, 14.8); g.moveTo(8.6, 13.6); g.lineTo(7.2, 14.8); });
  } else {
    const wide = o.mouth === 'grin' ? 9 : 6, deep = o.mouth === 'grin' ? 25.5 : 23.5;
    const m = (g) => { g.moveTo(-wide, 13.8); g.quadraticCurveTo(0, 16.2, wide, 13.8); g.quadraticCurveTo(0, deep, -wide, 13.8); };
    P(g, SK[4], m);
    g.save(); g.beginPath(); m(g); g.clip();
    P(g, '#f4f4fa', (g) => g.rect(-wide, 13, 2 * wide, o.mouth === 'grin' ? 3.6 : 3));
    P(g, '#e04a3a', (g) => g.ellipse(0, deep - 2.2, wide * 0.5, 2.4, 0, 0, TAU));
    g.restore();
    S(g, SK[4], 0.8, m);
  }
  // fringe, eyebrows over it
  const fringe = (g) => { g.moveTo(-22.6, -5); g.bezierCurveTo(-25, -26, -10, -32, 2, -30.5); g.bezierCurveTo(16, -30, 25, -22, 22.6, -5); g.quadraticCurveTo(20, -15, 13.5, -17); g.quadraticCurveTo(10, -12.5, 4, -17.5); g.quadraticCurveTo(-3, -21, -9, -16); g.quadraticCurveTo(-14, -12.5, -18, -15.5); g.quadraticCurveTo(-21.5, -12, -22.6, -5); };
  P(g, HAIR, fringe); S(g, INK, 0.5, fringe);
  for (const [x0, y0, x1, y1] of [[-14, -27, -8, -19], [-4, -29.5, -1, -21], [8, -28.5, 9, -20], [16, -24, 16, -18]]) S(g, HAIR2, 0.7, (g) => { g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 - 2, (y0 + y1) / 2, x1, y1); });
  const lift = o.eyes === 'joy' ? -1.6 : 0;
  for (const sx of [-1, 1]) S(g, HAIR, 1.5, (g) => { g.moveTo(sx * 15.5, -9.4 + lift); g.quadraticCurveTo(sx * 10, -13 + lift, sx * 4.2, -10.6 + lift); });
  // her headset
  S(g, INK, 2.6, (g) => { g.moveTo(-24.5, -4); g.bezierCurveTo(-28, -38, 28, -38, 24.5, -4); });
  S(g, '#76768e', 1.1, (g) => { g.moveTo(-24.5, -4); g.bezierCurveTo(-28, -38, 28, -38, 24.5, -4); });
  for (const sx of [-1, 1]) {
    const cup = (g) => rrect(g, sx * 25 - 3.6, -8, 7.2, 15, 2.6);
    P(g, lin(g, sx * 25 - 4, 0, sx * 25 + 4, 0, [[0, '#a4a4bc'], [1, '#4a4a60']]), cup); S(g, INK, 0.8, cup);
  }
  S(g, INK, 1.2, (g) => { g.moveTo(-25, 6); g.quadraticCurveTo(-23, 21, -11, 19); });
  P(g, INK, (g) => g.ellipse(-10, 19, 2.8, 1.9, -0.2, 0, TAU));
  g.restore();
  if (o.eyes === 'joy') thumb(g, 80, HH - 56);
}

/** 'cargo': the cargo, painted from the problem's own numbers. Returns the labels to print over it. */
function sceneCargo(g, HH, U, a, B = 0) {
  const labels = [], top = 9, bot = HH - 34;
  g.fillStyle = lin(g, 0, 0, 0, HH, [[0, '#3e3c78'], [0.7, '#2e2c5a'], [1, '#16142a']]); g.fillRect(-B, 0, 100 + 2 * B, HH);
  for (let x = -Math.ceil(B / 25) * 25; x <= 100 + B; x += 25) {
    S(g, '#221e42', 1, (g) => { g.moveTo(x, 0); g.lineTo(x, HH); });
    S(g, '#5654a0', 0.5, (g) => { g.moveTo(x + 1, 0); g.lineTo(x + 1, HH); });
    for (let y = 6; y < HH; y += 18) P(g, '#221e42', (g) => g.arc(x + 3, y, 0.7, 0, TAU));
  }
  P(g, rad(g, 50, 0, 1, 60, [[0, 'rgba(255,244,192,.55)'], [1, 'rgba(255,244,192,0)']]), (g) => g.rect(-B, 0, 100 + 2 * B, 60));
  P(g, '#fff4c0', (g) => g.rect(30, 1.2, 40, 2.4)); S(g, INK, 0.6, (g) => g.rect(30, 1.2, 40, 2.4));
  const label = (t, x, y) => labels.push({ t, x: Math.round((x + B) * U), y: Math.round(y * U) });

  const tank = (x, y, w, h) => {
    P(g, '#4a4a60', (g) => g.rect(x + w * 0.36, y, w * 0.28, h * 0.12)); S(g, INK, 0.6, (g) => g.rect(x + w * 0.36, y, w * 0.28, h * 0.12));
    P(g, '#a4a4bc', (g) => g.rect(x + w * 0.24, y + h * 0.05, w * 0.52, h * 0.05));
    const body = (g) => rrect(g, x, y + h * 0.12, w, h * 0.88, w * 0.3);
    P(g, lin(g, x, 0, x + w, 0, [[0, '#8ef0c0'], [0.24, '#ffffff'], [0.55, '#c8f0dc'], [1, '#3aa878']]), body);
    g.save(); g.beginPath(); body(g); g.clip();
    g.fillStyle = lin(g, x, 0, x + w, 0, [[0, '#3a8ae0'], [0.25, '#7ac4f8'], [1, '#123a78']]); g.fillRect(x, y + h * 0.44, w, h * 0.17);
    g.restore();
    S(g, INK, 0.8, body);
  };
  const hollow = (x, y, w, h) => {
    const body = (g) => rrect(g, x, y + h * 0.12, w, h * 0.88, w * 0.3);
    P(g, '#16142a', body);
    g.setLineDash([1.4, 1.4]); S(g, '#a8acf0', 0.7, body); g.setLineDash([]);
  };
  /** A rack with n places, the first `filled` holding a tank. Returns its height. */
  const rack = (cx, y, n, filled, perRow, tw, th) => {
    const gx = tw * 0.32, gy = th * 0.24, cols = Math.min(n, perRow), rows = Math.ceil(n / perRow);
    const w = cols * (tw + gx) + gx, h = rows * (th + gy) + gy, x0 = cx - w / 2;
    const frame = (g) => rrect(g, x0, y, w, h, 2);
    P(g, lin(g, 0, y, 0, y + h, [[0, '#76768e'], [1, '#4a4a60']]), frame); S(g, INK, 0.9, frame);
    P(g, '#2e2c5a', (g) => rrect(g, x0 + 1.4, y + 1.4, w - 2.8, h - 2.8, 1.4));
    for (let r = 1; r <= rows; r++) P(g, '#76768e', (g) => g.rect(x0 + 1.4, y + r * (th + gy) - 0.4, w - 2.8, 1.4));
    for (let i = 0; i < n; i++) (i < filled ? tank : hollow)(x0 + gx + (i % perRow) * (tw + gx), y + gy * 0.6 + Math.floor(i / perRow) * (th + gy), tw, th);
    return h;
  };
  const box = (x, y, w, h) => {
    const p = (g) => g.rect(x, y, w, h);
    P(g, lin(g, 0, y, 0, y + h, [[0, '#f0a030'], [1, '#c86a1e']]), p); S(g, INK, 0.9, p);
    P(g, '#7a3a14', (g) => g.rect(x + 1.6, y + 1.6, w - 3.2, h - 3.2));
    S(g, '#ffd27a', 0.6, (g) => { g.moveTo(x + 0.8, y + 0.8); g.lineTo(x + w - 0.8, y + 0.8); });
  };

  if (a.kind === 'slots') {
    const tw = 12.5, th = 27, rows = Math.ceil(a.need / 5), h = rows * (th + th * 0.24) + th * 0.24;
    const y = top + Math.max(0, (bot - top - h - 9) / 2);
    rack(50, y, a.need, a.have, 5, tw, th);
    label('AIR TANK RACK', 50, y + h + 3);
  } else if (a.kind === 'cargo') {
    const tw = 10, th = 20;
    const h = rack(50, top + 2, a.have, a.have, 6, tw, th);
    label('ON THE RACK', 50, top + 2 + h + 2.5);
    const cols = Math.min(a.bring, 5), rows = Math.ceil(a.bring / 5), cw = cols * (tw + 2.5) + 5, ch = rows * (th + 3) + 5, y = top + h + 12;
    box(50 - cw / 2, y, cw, ch);
    for (let i = 0; i < a.bring; i++) tank(50 - cw / 2 + 3.6 + (i % 5) * (tw + 2.5), y + 3.6 + Math.floor(i / 5) * (th + 3), tw, th);
    label('YOUR CARGO', 50, y + ch + 2.5);
  } else if (a.kind === 'crates') {
    const h = rack(50, top, a.have, a.have, 6, 9, 17);
    label('ON THE RACK', 50, top + h + 2);
    // the crates seen from above, each tank a round cap
    const cols = a.per <= 4 ? 2 : a.per <= 6 ? 3 : 4, rows = Math.ceil(a.per / cols), cw = cols * 6.4 + 4, ch = rows * 6.4 + 4;
    const perRow = Math.min(a.crates, 3), y = top + h + 11;
    for (let i = 0; i < a.crates; i++) {
      const inRow = Math.min(perRow, a.crates - Math.floor(i / perRow) * perRow);
      const x = 50 - (inRow * (cw + 4) - 4) / 2 + (i % perRow) * (cw + 4), yy = y + Math.floor(i / perRow) * (ch + 4);
      box(x, yy, cw, ch);
      for (let k = 0; k < a.per; k++) {
        const tx = x + 2 + 3.2 + (k % cols) * 6.4, ty = yy + 2 + 3.2 + Math.floor(k / cols) * 6.4;
        P(g, rad(g, tx - 0.8, ty - 0.8, 0.3, 3, [[0, '#ffffff'], [0.6, '#8ef0c0'], [1, '#3aa878']]), (g) => g.arc(tx, ty, 2.6, 0, TAU));
        S(g, INK, 0.6, (g) => g.arc(tx, ty, 2.6, 0, TAU));
        P(g, '#4a4a60', (g) => g.arc(tx, ty, 0.9, 0, TAU));
      }
    }
    label('YOUR CRATES', 50, y + Math.ceil(a.crates / perRow) * (ch + 4) - 1.5);
  } else {
    // a wall screen listing what is known
    const wpx = Math.max(...a.lines.map((l) => l.length)) * 6 + 24, hpx = a.lines.length * 12 + 14;
    const w = wpx / U, h = hpx / U, x = 50 - w / 2, y = top + Math.max(4, (bot - top - h) / 2 - 4);
    const bezel = (g) => rrect(g, x - 4, y - 4, w + 8, h + 8, 3);
    P(g, lin(g, 0, y - 4, 0, y + h + 4, [[0, '#d0d0e2'], [1, '#76768e']]), bezel); S(g, INK, 1, bezel);
    P(g, lin(g, 0, y, 0, y + h, [[0, '#1a5a4a'], [1, '#0a0818']]), (g) => g.rect(x, y, w, h)); S(g, INK, 0.7, (g) => g.rect(x, y, w, h));
    P(g, '#4a4a60', (g) => g.rect(47, y + h + 4, 6, 7)); S(g, INK, 0.7, (g) => g.rect(47, y + h + 4, 6, 7));
    P(g, '#e04a3a', (g) => g.arc(x + w + 1, y + h + 1.4, 0.9, 0, TAU));
    a.lines.forEach((l, i) => labels.push({ t: l, x: Math.round((x + B) * U) + 12, y: Math.round(y * U) + 8 + i * 12, color: '#8ef0c0', align: 'left' }));
  }
  return labels;
}

// ------------------------------------------------------------------ words

export function wrap(text, n) {
  const out = [];
  let line = '';
  for (const w of text.split(' ')) {
    if (line && (line + ' ' + w).length > n) { out.push(line); line = w; } else line = line ? line + ' ' + w : w;
  }
  if (line) out.push(line);
  return out;
}
function typed(lines, age) {
  let left = Math.floor(Math.max(0, age) * CPS);
  return lines.map((l) => { const s = l.slice(0, Math.max(0, left)); left -= l.length; return s; });
}

/** Seconds the typewriter needs for these lines. */
export const typeSecs = (lines) => lines.join('').length / CPS;

// ------------------------------------------------------------------ what the scene calls

/**
 * Paint the picture `kind` for a pane of W x H: 'hatch', 'cargo' (o.art, from the problem) or 'face'
 * (o.eyes: 'open' | 'closed' | 'joy'; o.mouth: 'smile' | 'talk' | 'grin'). Its labels are in .labels.
 */
export function paintPicture(W, H, kind, o = {}) {
  if (kind === 'hatch') return paint(W, H, sceneHatch);
  if (kind === 'cargo') return paint(W, H, (g, HH, U, B) => sceneCargo(g, HH, U, o.art, B));
  return paint(W, H, (g, HH, U, B) => sceneFace(g, HH, o, B));
}

/** Print a picture's labels over it, crisp. */
export function drawLabels(c, cv) {
  for (const l of cv.labels) drawText(c, l.t, l.x, l.y, { color: l.color || '#c8ecff', align: l.align || 'center', shadow: INK });
}

/** The story's words, in a box along the bottom of the picture, with the speaker's name on a tab. */
export function drawTextBox(c, W, H, who, lines, age, prompt, now) {
  const bh = 4 * 9 + 11, x = 4, w = W - 8, y = H - bh - 4;
  c.fillStyle = INK; c.fillRect(x, y, w, bh);
  c.fillStyle = PAPER; c.fillRect(x + 1, y + 1, w - 2, bh - 2);
  c.fillStyle = '#c86a1e';
  c.fillRect(x + 3, y + 3, w - 6, 1); c.fillRect(x + 3, y + bh - 4, w - 6, 1); c.fillRect(x + 3, y + 3, 1, bh - 6); c.fillRect(x + w - 4, y + 3, 1, bh - 6);
  if (who) {
    const tw = textWidth(who) + 8;
    c.fillStyle = INK; c.fillRect(x + 6, y - 10, tw, 11);
    c.fillStyle = '#ffd27a'; c.fillRect(x + 7, y - 9, tw - 2, 10);
    drawText(c, who, x + 10, y - 7, { color: INK });
  }
  typed(lines, age).forEach((l, i) => drawText(c, l, x + 9, y + 8 + i * 9, { color: INK }));
  if (prompt && ((now / 400) | 0) % 2) drawText(c, prompt, x + w - 9 - textWidth(prompt), y + bh - 13, { color: '#c86a1e' });
}
/** How many characters fit on a line of the text box in a pane W wide. */
export const boxChars = (W) => Math.floor((W - 26) / 6);

/** A round logbook stamp with two short lines on it. It lands a little big, then settles. */
export function drawStamp(c, cx, cy, age, lines) {
  if (age < 0.5) return;
  const r = age < 0.62 ? 21 : 18;
  for (let j = -r - 1; j <= r + 1; j++)
    for (let i = -r - 1; i <= r + 1; i++) {
      const d = Math.hypot(i, j);
      if (d > r + 1) continue;
      c.fillStyle = d > r ? INK : d > r - 2 ? '#e04a3a' : d > r - 4 ? PAPER : d > r - 5 ? '#e04a3a' : PAPER;
      c.fillRect(cx + i, cy + j, 1, 1);
    }
  drawText(c, lines[0], cx, cy - 8, { color: '#e04a3a', align: 'center' });
  drawText(c, lines[1], cx, cy + 2, { color: '#e04a3a', align: 'center' });
}

/** A stamp as a picture for the logbook list (a PNG data URL). locked = not earned yet. */
export function stampURL(lines, locked = false, scale = 2) {
  const cv = makeCanvas(40, 40), c = cv.getContext('2d');
  drawStamp(c, 20, 20, 9, locked ? ['?', '?'] : lines);
  const out = makeCanvas(40 * scale, 40 * scale), o = out.getContext('2d');
  o.imageSmoothingEnabled = false;
  if (locked) o.filter = 'grayscale(1) brightness(.6)';
  o.drawImage(cv, 0, 0, out.width, out.height);
  return out.toDataURL();
}

/** The card between two legs: time passes ("3 DAYS LATER..."). el = seconds it has been up. */
export function drawLaterCard(c, W, H, el, main, sub) {
  const cy = H >> 1;
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  c.fillStyle = PAPER; c.fillRect(20, cy - 34, W - 40, 1); c.fillRect(20, cy + 34, W - 40, 1);
  drawText(c, typed([main], el - 0.4)[0], Math.round(W / 2 - textWidth(main, 2) / 2), cy - 12, { scale: 2, color: PAPER });
  drawText(c, typed([sub], el - 1.3)[0], Math.round(W / 2 - textWidth(sub) / 2), cy + 12, { color: '#ffd27a' });
}
