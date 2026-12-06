// The story pictures shown at a stop: each fills the rocket pane, with the words in a box along the bottom.
import { makeCanvas } from './pixel.js';
import { drawText, textWidth } from './font.js';
import { composeHatch } from './issHatch.js';
import { CPS } from '../stops.js';

const INK = '#101728', PAPER = '#fff0d6';

let pictures;
export function preloadPictures() {
  pictures ||= Object.fromEntries(Object.entries({
    hatch: 'station-hatch',
    hatchCorridor: 'station-corridor',
    hatchMaya: 'maya-at-hatch',
    face: 'commander-maya',
    joy: 'commander-maya-happy',
    cargo: 'cargo-bay',
  }).map(([kind, file]) => {
    const image = new Image();
    image.src = new URL(`../../assets/iss/${file}.png`, import.meta.url).href;
    return [kind, image];
  }));
}

const TAU = Math.PI * 2;
const P = (g, fill, path) => { g.beginPath(); path(g); g.fillStyle = fill; g.fill(); };
const S = (g, col, lw, path) => { g.beginPath(); path(g); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); };
const rrect = (g, x, y, w, h, r) => { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

/** Keep the numbers and silhouettes legible on the illustrated cargo-bay backdrop. */
function sceneCargo(g, HH, U, a, B) {
  const labels = [], top = 7, bot = HH - 8;
  const label = (t, x, y) => labels.push({ t, x: Math.round((x + B) * U), y: Math.round(y * U) });

  const tank = (x, y, w, h) => {
    P(g, '#3e477d', (g) => g.rect(x + w * 0.36, y, w * 0.28, h * 0.12));
    P(g, '#ffae4d', (g) => g.rect(x + w * 0.24, y + h * 0.05, w * 0.52, h * 0.05));
    const body = (g) => rrect(g, x, y + h * 0.12, w, h * 0.88, w * 0.3);
    P(g, '#31537e', body);
    g.save(); g.beginPath(); body(g); g.clip();
    // Flat light, midtone and shadow planes follow the cyan rim lighting in Maya's portrait.
    g.fillStyle = '#7dbbdb'; g.fillRect(x + w * 0.12, y, w * 0.68, h);
    g.fillStyle = '#cfedfb'; g.fillRect(x + w * 0.18, y + h * 0.19, w * 0.38, h * 0.66);
    g.fillStyle = '#263270'; g.fillRect(x, y + h * 0.47, w, h * 0.17);
    g.fillStyle = '#ffae4d'; g.fillRect(x + w * 0.16, y + h * 0.47, w * 0.62, h * 0.06);
    g.restore();
    S(g, '#0d1530', 0.8, body);
  };
  const hollow = (x, y, w, h) => {
    const body = (g) => rrect(g, x, y + h * 0.12, w, h * 0.88, w * 0.3);
    P(g, '#101834', body);
    g.setLineDash([1.4, 1.4]); S(g, '#8097c1', 0.7, body); g.setLineDash([]);
  };
  /** A rack with n places, the first `filled` holding a tank. Returns its height. */
  const rack = (cx, y, n, filled, perRow, tw, th) => {
    const gx = tw * 0.32, gy = th * 0.24, cols = Math.min(n, perRow), rows = Math.ceil(n / perRow);
    const w = cols * (tw + gx) + gx, h = rows * (th + gy) + gy, x0 = cx - w / 2;
    const frame = (g) => rrect(g, x0, y, w, h, 2);
    P(g, '#515e9d', frame); S(g, INK, 0.9, frame);
    P(g, '#202955', (g) => rrect(g, x0 + 1.4, y + 1.4, w - 2.8, h - 2.8, 1.4));
    P(g, '#8abbdc', (g) => g.rect(x0 + 2, y + 0.5, w - 4, 0.55));
    for (let r = 1; r <= rows; r++) P(g, '#4c6398', (g) => g.rect(x0 + 1.4, y + r * (th + gy) - 0.4, w - 2.8, 1.4));
    for (let i = 0; i < n; i++) (i < filled ? tank : hollow)(x0 + gx + (i % perRow) * (tw + gx), y + gy * 0.6 + Math.floor(i / perRow) * (th + gy), tw, th);
    return h;
  };
  const box = (x, y, w, h) => {
    const p = (g) => g.rect(x, y, w, h);
    P(g, '#b36b43', p); S(g, INK, 0.9, p);
    P(g, '#282c58', (g) => g.rect(x + 1.6, y + 1.6, w - 3.2, h - 3.2));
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
        P(g, '#9dd6eb', (g) => g.arc(tx, ty, 2.6, 0, TAU));
        S(g, INK, 0.6, (g) => g.arc(tx, ty, 2.6, 0, TAU));
        P(g, '#a3633b', (g) => g.arc(tx, ty, 0.9, 0, TAU));
      }
    }
    label('YOUR CRATES', 50, y + Math.ceil(a.crates / perRow) * (ch + 4) - 1.5);
  } else {
    // a wall screen listing what is known
    const wpx = Math.max(...a.lines.map((l) => l.length)) * 6 + 24, hpx = a.lines.length * 12 + 14;
    const w = wpx / U, h = hpx / U, x = 50 - w / 2, y = top + Math.max(4, (bot - top - h) / 2 - 4);
    const bezel = (g) => rrect(g, x - 4, y - 4, w + 8, h + 8, 3);
    P(g, '#515e9d', bezel); S(g, INK, 1, bezel);
    P(g, '#111b38', (g) => g.rect(x, y, w, h)); S(g, INK, 0.7, (g) => g.rect(x, y, w, h));
    P(g, '#353c70', (g) => g.rect(47, y + h + 4, 6, 7)); S(g, INK, 0.7, (g) => g.rect(47, y + h + 4, 6, 7));
    P(g, '#ffae4d', (g) => g.arc(x + w + 1, y + h + 1.4, 0.9, 0, TAU));
    a.lines.forEach((l, i) => labels.push({ t: l, x: Math.round((x + B) * U) + 12, y: Math.round(y * U) + 8 + i * 12, color: '#b6e8ff', align: 'left' }));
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

// The pictures are 384 pixels square, drawn on a grid of 192 art pixels (see tools/iss-art.mjs).
const FRAME = 384, ART = 192;

/**
 * How big to draw a frame so it covers a pane `side` pixels long: a whole number of game pixels to each art
 * pixel, so every frame shows the same pixel size, unless that would crop off more than a fifth of it.
 */
function frameSize(side) {
  const k = Math.ceil(side / ART);
  return k * ART <= side * 1.25 ? k * ART : side;
}

/**
 * The cargo bay made `wide` source pixels wide without squashing it: both sides of the frame stay whole and
 * the middle is taken in (or let out). When the lamp in the middle is taken out, a short lamp and plate are
 * put back from its two ends.
 */
function cargoBay(img, wide) {
  const cv = makeCanvas(wide, FRAME), g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  const piece = (sx, sw, dx, sh = FRAME) => g.drawImage(img, sx, 0, sw, sh, dx, 0, sw, sh);
  const mid = FRAME / 2;
  if (wide >= FRAME) {
    piece(0, mid, 0);
    piece(mid, mid, wide - mid);
    // the stretch of lamp, plate and window between the rivets repeats cleanly
    for (let x = mid; x < wide - mid; x += 20) piece(152, Math.min(20, wide - mid - x), x);
    return cv;
  }
  const half = wide / 2, inner = 128, end = 24;
  if (half >= inner) {
    piece(0, half, 0);
    piece(FRAME - half, half, half);
  } else {
    // narrower still: trim the outer edges instead, so the window's corners stay whole
    piece(inner - half, half, 0);
    piece(FRAME - inner, half, half);
  }
  if (half < inner + end) {
    piece(inner, end, half - end, 80);
    piece(FRAME - inner - end, end, half, 80);
  }
  return cv;
}

/** Fit the portrait and hatch to the pane, then draw any mission-specific cargo over its backdrop. */
export function paintPicture(W, H, kind, o = {}) {
  preloadPictures();
  const img = pictures[kind === 'face' && o.mood === 'joy' ? 'joy' : kind];
  if (!img.complete || (kind === 'hatch' && (!pictures.hatchCorridor.complete || !pictures.hatchMaya.complete))) return null;
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = INK;
  g.fillRect(0, 0, W, H);
  cv.labels = [];
  const side = Math.max(W, H), D = frameSize(side), u = D / ART; // game pixels to an art pixel
  // Offsets in whole art pixels, so the art's grid lines up with the pane's pixels.
  const snap = (v) => Math.round(Math.floor(v / u) * u);
  if (kind === 'cargo') {
    if (img.naturalWidth) {
      const s = D / FRAME, wide = Math.ceil(W / s / 4) * 4;
      g.drawImage(cargoBay(img, wide), -snap((wide * s - W) / 2), -snap((D - H) / 2), wide * s, D);
    }
    // Two racks or rows of crates need more height than a single rack.
    const height = { slots: 88, cargo: 134, crates: 113, board: 70 }[o.art.kind];
    const room = H * 0.59, U = Math.min(W / 108, room / height), B = (W / U - 100) / 2;
    const y = Math.round(H * 0.17 + (room - height * U) / 2);
    g.save();
    g.scale(U, U);
    g.translate(B, y / U);
    cv.labels = sceneCargo(g, height, U, o.art, B);
    for (const label of cv.labels) label.y += y;
    g.restore();
    drawLabels(g, cv);
  } else if (img.naturalWidth || kind === 'hatch') {
    // Frame the deck in landscape without cutting off the top of Maya's head.
    const top = kind === 'hatch' ? Math.min((D - H) * 0.58, D * 0.24) : (D - H) * 0.42;
    const overhang = D - W;
    // Bias the hatch crop toward Maya so her raised hand stays visible in portrait.
    const left = kind === 'hatch' ? Math.min(overhang, Math.max(overhang * 0.6, D * 0.88 - W)) : overhang * 0.5;
    // Keep Maya's highest curl in the frame when the portrait fills a wide screen.
    const art = kind === 'hatch' ? composeHatch(pictures.hatchCorridor, img, pictures.hatchMaya) : img;
    g.drawImage(art, -snap(left), -snap(kind === 'face' ? Math.min(top, D * 0.09) : top), D, D);
  }
  return cv;
}

/** Print a picture's labels over it, crisp. */
function drawLabels(c, cv) {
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
  const cx = W >> 1, cy = H >> 1;
  const titleScale = Math.max(1, Math.min(3, Math.floor((W - 24) / textWidth(main))));
  const rule = Math.min(cx - 6, Math.round(textWidth(main, titleScale) / 2) + 12);
  c.fillStyle = '#0c1325'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#b47d47';
  c.fillRect(cx - rule, cy - 34, rule * 2, 1);
  c.fillRect(cx - rule, cy + 33, rule * 2, 1);
  drawText(c, typed([main], el - 0.4)[0], cx - Math.round(textWidth(main, titleScale) / 2), cy - 19, { scale: titleScale, color: PAPER });
  drawText(c, typed([sub], el - 1.3)[0], cx - Math.round(textWidth(sub) / 2), cy + 15, { color: '#ffd27a' });
}
