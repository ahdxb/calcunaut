// A 5x7 pixel font for in-canvas text (countdown, banners).
import { bayer } from './pixel.js';
const G = {
  '0': ' ### |#   #|#  ##|# # #|##  #|#   #| ### ',
  '1': '  #  | ##  |  #  |  #  |  #  |  #  | ### ',
  '2': ' ### |#   #|    #|   # |  #  | #   |#####',
  '3': '#####|   # |  #  |   # |    #|#   #| ### ',
  '4': '   # |  ## | # # |#  # |#####|   # |   # ',
  '5': '#####|#    |#### |    #|    #|#   #| ### ',
  '6': '  ## | #   |#    |#### |#   #|#   #| ### ',
  '7': '#####|    #|   # |  #  | #   | #   | #   ',
  '8': ' ### |#   #|#   #| ### |#   #|#   #| ### ',
  '9': ' ### |#   #|#   #| ####|    #|   # | ##  ',
  A: ' ### |#   #|#   #|#####|#   #|#   #|#   #',
  B: '#### |#   #|#   #|#### |#   #|#   #|#### ',
  C: ' ### |#   #|#    |#    |#    |#   #| ### ',
  D: '#### |#   #|#   #|#   #|#   #|#   #|#### ',
  E: '#####|#    |#    |#### |#    |#    |#####',
  F: '#####|#    |#    |#### |#    |#    |#    ',
  G: ' ### |#   #|#    |# ###|#   #|#   #| ####',
  H: '#   #|#   #|#   #|#####|#   #|#   #|#   #',
  I: ' ### |  #  |  #  |  #  |  #  |  #  | ### ',
  J: '  ###|   # |   # |   # |   # |#  # | ##  ',
  K: '#   #|#  # |# #  |##   |# #  |#  # |#   #',
  L: '#    |#    |#    |#    |#    |#    |#####',
  M: '#   #|## ##|# # #|# # #|#   #|#   #|#   #',
  N: '#   #|##  #|# # #|#  ##|#   #|#   #|#   #',
  O: ' ### |#   #|#   #|#   #|#   #|#   #| ### ',
  P: '#### |#   #|#   #|#### |#    |#    |#    ',
  Q: ' ### |#   #|#   #|#   #|# # #|#  # | ## #',
  R: '#### |#   #|#   #|#### |# #  |#  # |#   #',
  S: ' ####|#    |#    | ### |    #|    #|#### ',
  T: '#####|  #  |  #  |  #  |  #  |  #  |  #  ',
  U: '#   #|#   #|#   #|#   #|#   #|#   #| ### ',
  V: '#   #|#   #|#   #|#   #|#   #| # # |  #  ',
  W: '#   #|#   #|#   #|# # #|# # #|## ##|#   #',
  X: '#   #|#   #| # # |  #  | # # |#   #|#   #',
  Y: '#   #|#   #| # # |  #  |  #  |  #  |  #  ',
  Z: '#####|    #|   # |  #  | #   |#    |#####',
  '!': '  #  |  #  |  #  |  #  |  #  |     |  #  ',
  '?': ' ### |#   #|    #|   # |  #  |     |  #  ',
  '-': '     |     |     | ### |     |     |     ',
  '+': '     |  #  |  #  |#####|  #  |  #  |     ',
  '=': '     |     |#####|     |#####|     |     ',
  ':': '     |  #  |  #  |     |  #  |  #  |     ',
  '.': '     |     |     |     |     |     |  #  ',
  '/': '    #|    #|   # |  #  | #   |#    |#    ',
  '<': '   # |  #  | #   |#    | #   |  #  |   # ',
  '>': ' #   |  #  |   # |    #|   # |  #  | #   ',
  "'": '  #  |  #  |     |     |     |     |     ',
  ' ': '     |     |     |     |     |     |     ',
};
const GLYPHS = Object.fromEntries(Object.entries(G).map(([k, v]) => [k, v.split('|')]));

const fancyCache = new Map();

/**
 * Chunky display text rendered to an offscreen canvas: vertical gradient fill, top-edge shine,
 * 3D extrusion below and a dark outline around everything. Cached by text + style.
 */
export function fancyText(text, { scale = 4, grad, outline = '#1a0e28', extrude = '#6a2a3a', depth = 2, shine = '#ffffff' }) {
  text = String(text).toUpperCase();
  const key = [text, scale, grad.join(), outline, extrude, depth, shine].join('|');
  if (fancyCache.has(key)) return fancyCache.get(key);
  const tw = textWidth(text, scale), th = 7 * scale;
  const W = tw + 2, H = th + 2 + depth;
  const glyph = new Uint8Array(W * H);
  [...text].forEach((ch, i) => {
    const g = GLYPHS[ch] || GLYPHS['?'];
    for (let r = 0; r < 7; r++)
      for (let c = 0; c < 5; c++)
        if (g[r][c] === '#')
          for (let y = 0; y < scale; y++)
            for (let x = 0; x < scale; x++) glyph[(1 + r * scale + y) * W + 1 + (i * 6 + c) * scale + x] = 1;
  });
  const solid = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let d = 0; d <= depth; d++) if (y - d >= 0 && glyph[(y - d) * W + x]) { solid[y * W + x] = 1; break; }
  const cv = document.createElement('canvas');
  cv.width = W + 2; cv.height = H + 2;
  const ctx = cv.getContext('2d');
  const put = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x + 1, y + 1, 1, 1); };
  const at = (arr, x, y) => x >= 0 && y >= 0 && x < W && y < H && arr[y * W + x];
  for (let y = -1; y <= H; y++)
    for (let x = -1; x <= W; x++) {
      if (at(solid, x, y)) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (at(solid, x + dx, y + dy)) { near = true; break; }
      if (near) put(x, y, outline);
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!solid[y * W + x]) continue;
      if (!glyph[y * W + x]) { put(x, y, extrude); continue; }
      const f = (y - 1) / th;
      const v = f * (grad.length - 1);
      const i0 = Math.min(grad.length - 2, Math.floor(v));
      const pick = v - i0 > bayer(x, y) ? i0 + 1 : i0;
      let c = grad[pick];
      if (!at(glyph, x, y - 1) && f < 0.6) c = shine;
      put(x, y, c);
    }
  fancyCache.set(key, cv);
  return cv;
}

export function textWidth(text, scale = 1) {
  return text.length * 6 * scale - scale;
}

/** Draw pixel text. align: 'left' | 'center' | 'right'. shadow draws a 1-pixel drop shadow (in scaled px). */
export function drawText(ctx, text, x, y, { scale = 1, color = '#fff', shadow = null, outline = null, align = 'left' } = {}) {
  text = String(text).toUpperCase();
  const w = textWidth(text, scale);
  let x0 = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const paint = (ox, oy, col) => {
    ctx.fillStyle = col;
    [...text].forEach((ch, i) => {
      const g = GLYPHS[ch] || GLYPHS['?'];
      for (let r = 0; r < 7; r++)
        for (let c = 0; c < 5; c++)
          if (g[r][c] === '#') ctx.fillRect(x0 + ox + (i * 6 + c) * scale, y + oy + r * scale, scale, scale);
    });
  };
  if (outline) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) paint(dx * scale, dy * scale, outline);
  if (shadow) paint(scale, scale, shadow);
  paint(0, 0, color);
}
