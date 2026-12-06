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

// Lay out the problem in rack coordinates, then rasterize each shape onto whole scene pixels.
function sceneCargo(g, HH, U, a, B, offsetY) {
  const X = (x) => Math.round((x + B) * U);
  const Y = (y) => offsetY + Math.round(y * U);
  const labels = [], top = 7, bot = HH - 8;
  const label = (t, x, y) => labels.push({ t, x: X(x), y: Y(y) });

  function rect(x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(X(x), Y(y), Math.max(1, X(x + w) - X(x)), Math.max(1, Y(y + h) - Y(y)));
  }

  // Scanline endpoints are integers, including the corners of the tanks and their round caps.
  function rounded(x, y, w, h, radius, color) {
    const left = X(x), right = X(x + w), top = Y(y), bottom = Y(y + h);
    const r = Math.min(radius * U, (right - left) / 2, (bottom - top) / 2);
    g.fillStyle = color;
    for (let row = top; row < bottom; row++) {
      const dy = Math.max(0, r - Math.min(row + 0.5 - top, bottom - row - 0.5));
      const inset = Math.round(r - Math.sqrt(Math.max(0, r * r - dy * dy)));
      g.fillRect(left + inset, row, right - left - 2 * inset, 1);
    }
  }

  function panel(x, y, w, h, r, rim, fill) {
    rounded(x, y, w, h, r, rim);
    const inset = 1 / U;
    rounded(x + inset, y + inset, w - 2 * inset, h - 2 * inset, Math.max(0, r - inset), fill);
  }

  function tank(x, y, w, h) {
    rect(x + w * .36, y, w * .28, h * .13, '#3e477d');
    rect(x + w * .24, y + h * .05, w * .52, h * .05, '#ffae4d');
    panel(x, y + h * .12, w, h * .88, w * .3, '#0d1530', '#31537e');
    rounded(x + w * .12, y + h * .17, w * .68, h * .76, w * .18, '#7dbbdb');
    rect(x + w * .18, y + h * .19, w * .38, h * .66, '#cfedfb');
    rect(x + w * .07, y + h * .47, w * .86, h * .17, '#263270');
    rect(x + w * .16, y + h * .47, w * .62, h * .06, '#ffae4d');
  }
  function hollow(x, y, w, h) {
    panel(x, y + h * .12, w, h * .88, w * .3, '#8097c1', '#101834');
  }

  const rack = (cx, y, n, filled, perRow, tw, th) => {
    const gx = tw * 0.32, gy = th * 0.24, cols = Math.min(n, perRow), rows = Math.ceil(n / perRow);
    const w = cols * (tw + gx) + gx, h = rows * (th + gy) + gy, x0 = cx - w / 2;
    panel(x0, y, w, h, 2, INK, '#515e9d');
    rounded(x0 + 1.4, y + 1.4, w - 2.8, h - 2.8, 1.4, '#202955');
    rect(x0 + 2, y + 0.5, w - 4, 0.55, '#8abbdc');
    for (let r = 1; r <= rows; r++) rect(x0 + 1.4, y + r * (th + gy) - 0.4, w - 2.8, 1.4, '#4c6398');
    for (let i = 0; i < n; i++) (i < filled ? tank : hollow)(x0 + gx + (i % perRow) * (tw + gx), y + gy * 0.6 + Math.floor(i / perRow) * (th + gy), tw, th);
    return h;
  };
  const box = (x, y, w, h) => {
    panel(x, y, w, h, 0, INK, '#b36b43');
    rect(x + 1.6, y + 1.6, w - 3.2, h - 3.2, '#282c58');
    rect(x + 0.8, y + 0.8, w - 1.6, 0.6, '#ffd27a');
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
        panel(tx - 2.6, ty - 2.6, 5.2, 5.2, 2.6, INK, '#9dd6eb');
        rounded(tx - .9, ty - .9, 1.8, 1.8, .9, '#a3633b');
      }
    }
    label('YOUR CRATES', 50, y + Math.ceil(a.crates / perRow) * (ch + 4) - 1.5);
  } else {
    // a wall screen listing what is known
    const wpx = Math.max(...a.lines.map((l) => l.length)) * 6 + 24, hpx = a.lines.length * 12 + 14;
    const w = wpx / U, h = hpx / U, x = 50 - w / 2, y = top + Math.max(4, (bot - top - h) / 2 - 4);
    panel(x - 4, y - 4, w + 8, h + 8, 3, INK, '#515e9d');
    panel(x, y, w, h, 0, INK, '#111b38');
    panel(47, y + h + 4, 6, 7, 0, INK, '#353c70');
    rounded(x + w, y + h + .5, 1.8, 1.8, .9, '#ffae4d');
    a.lines.forEach((t, i) => labels.push({ t, x: X(x) + 12, y: Y(y) + 8 + i * 12, color: '#b6e8ff', align: 'left' }));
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

const FRAME = 384; // the native width and height of each illustrated shot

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
  const spareY = H - FRAME;
  if (kind === 'cargo') {
    const bayY = Math.round(spareY / 2);
    if (img.naturalWidth) g.drawImage(cargoBay(img, 2 * Math.ceil(W / 2)), 0, bayY);
    const height = { slots: 88, cargo: 134, crates: 113, board: 70 }[o.art.kind];
    const visible = Math.min(H, FRAME), room = visible * 0.59;
    const U = Math.min(W / 108, room / height), B = (W / U - 100) / 2;
    const y = Math.round(Math.max(0, bayY) + visible * 0.17 + (room - height * U) / 2);
    cv.labels = sceneCargo(g, height, U, o.art, B, y);
    drawLabels(g, cv);
  } else if (img.naturalWidth || kind === 'hatch') {
    // Keep the subject in shot when cropping. Extra space is a matte around the native artwork.
    const crop = Math.max(0, FRAME - W);
    const left = kind === 'hatch' ? Math.min(crop, Math.max(crop * 0.6, FRAME * 0.88 - W)) : crop / 2;
    const x = W >= FRAME ? (W - FRAME) / 2 : -left;
    const y = spareY >= 0 ? spareY * .35 : kind === 'face'
      ? Math.max(spareY * .42, -FRAME * .09) : Math.max(spareY * .58, -FRAME * .24);
    const art = kind === 'hatch' ? composeHatch(pictures.hatchCorridor, img, pictures.hatchMaya) : img;
    g.drawImage(art, Math.round(x), Math.round(y));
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
export function stampURL(lines, locked = false, scale = 1) {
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
