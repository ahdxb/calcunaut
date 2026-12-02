// Low-level pixel helpers: an ImageData-backed buffer, ordered dithering, noise, and RNG.

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bayer = (x, y) => BAYER4[((y & 3) << 2) | (x & 3)];

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const u32Cache = new Map();
export function toU32(hex) {
  let v = u32Cache.get(hex);
  if (v === undefined) {
    const n = parseInt(hex.slice(1, 7), 16);
    const a = hex.length === 9 ? parseInt(hex.slice(7, 9), 16) : 255;
    v = ((a << 24) | ((n & 255) << 16) | (n & 0xff00) | ((n >> 16) & 255)) >>> 0;
    u32Cache.set(hex, v);
  }
  return v;
}

export function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function lerpHex(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** A pixel buffer you draw into with exact colors, then turn into a canvas. */
export class Buf {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.cv = makeCanvas(w, h);
    this.ctx = this.cv.getContext('2d');
    this.img = this.ctx.createImageData(w, h);
    this.u32 = new Uint32Array(this.img.data.buffer);
  }
  set(x, y, col) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.u32[y * this.w + x] = toU32(col);
  }
  has(x, y) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return this.u32[y * this.w + x] !== 0;
  }
  rect(x, y, w, h, col) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, col);
  }
  disc(cx, cy, r, col) {
    const r2 = r * r;
    for (let y = Math.floor(-r); y <= Math.ceil(r); y++)
      for (let x = Math.floor(-r); x <= Math.ceil(r); x++)
        if (x * x + y * y <= r2) this.set(cx + x, cy + y, col);
  }
  /** Copy the non-transparent pixels of another Buf onto this one. */
  blit(src, ox, oy, flip = false) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const v = src.u32[y * src.w + (flip ? src.w - 1 - x : x)];
        if (!v) continue;
        const tx = (ox + x) | 0, ty = (oy + y) | 0;
        if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
        this.u32[ty * this.w + tx] = v;
      }
  }
  /** Draw a char-map sprite: rows of characters, each mapped to a color (space or '.' = transparent). */
  map(rows, colors, ox = 0, oy = 0) {
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (colors[ch]) this.set(ox + x, oy + y, colors[ch]); }));
  }
  get canvas() {
    this.ctx.putImageData(this.img, 0, 0);
    return this.cv;
  }
}

/** A Buf scaled up by a whole number with crisp pixels, as a PNG data URL (for <img> tags). */
export function scaledURL(buf, scale) {
  const c = makeCanvas(buf.w * scale, buf.h * scale);
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(buf.canvas, 0, 0, c.width, c.height);
  return c.toDataURL();
}

/** '#rrggbb' + alpha (0..1) -> '#rrggbbaa' */
export function withAlpha(hex, a) {
  return hex.slice(0, 7) + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');
}

/** Crop a Buf to its non-transparent bounding box. Returns { buf, ox, oy }. */
export function cropBuf(src) {
  let x0 = src.w, y0 = src.h, x1 = -1, y1 = -1;
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++)
      if (src.u32[y * src.w + x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) return { buf: new Buf(1, 1), ox: 0, oy: 0 };
  const b = new Buf(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) b.u32[(y - y0) * b.w + (x - x0)] = src.u32[y * src.w + x];
  return { buf: b, ox: x0, oy: y0 };
}

/** Nearest-neighbour rotation around the centre, keeping pixels crisp. The result is square and centred. */
export function rotateBuf(src, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const D = Math.ceil(Math.hypot(src.w, src.h)) + 2;
  const b = new Buf(D, D);
  const cx = src.w / 2, cy = src.h / 2, dc = D / 2;
  for (let y = 0; y < D; y++)
    for (let x = 0; x < D; x++) {
      const dx = x + 0.5 - dc, dy = y + 0.5 - dc;
      const sx = Math.floor(c * dx + s * dy + cx), sy = Math.floor(-s * dx + c * dy + cy);
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      b.u32[y * D + x] = src.u32[sy * src.w + sx];
    }
  return b;
}

/** Vertical gradient between color stops, ordered-dithered so it stays pixel-crisp. */
export function vgradient(buf, x0, y0, w, h, stops) {
  const n = stops.length - 1;
  for (let y = 0; y < h; y++) {
    const v = n === 0 ? 0 : (y / Math.max(1, h - 1)) * n;
    const i = Math.min(Math.max(n - 1, 0), Math.floor(v));
    const f = v - i;
    for (let x = 0; x < w; x++) {
      const c = n === 0 ? stops[0] : stops[f > bayer(x0 + x, y0 + y) ? i + 1 : i];
      buf.set(x0 + x, y0 + y, c);
    }
  }
}

export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function hash(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function vnoise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const s = (t) => t * t * (3 - 2 * t);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  const u = s(xf), v = s(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, seed = 0, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * vnoise(x * freq, y * freq, seed + i * 17);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}
