// A tiny PNG reader and writer for the art tools: 8-bit RGB or RGBA, not interlaced. Images are
// { w, h, d } with d an RGBA Uint8ClampedArray.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';

export function readPng(path) {
  const buf = readFileSync(path);
  let pos = 8, w = 0, h = 0, type = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), name = buf.toString('ascii', pos + 4, pos + 8), data = buf.subarray(pos + 8, pos + 8 + len);
    if (name === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9];
      if (data[8] !== 8 || data[12] !== 0 || (type !== 2 && type !== 6)) throw new Error(`${path}: only 8-bit RGB/RGBA PNGs`);
    } else if (name === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, stride = w * bpp, raw = inflateSync(Buffer.concat(idat));
  const px = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, out = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? px[out + i - bpp] : 0, b = y ? px[out - stride + i] : 0, c = y && i >= bpp ? px[out - stride + i - bpp] : 0;
      let v = raw[src + i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[out + i] = v;
    }
  }
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, j = 0; i < w * h; i++, j += bpp) {
    d[i * 4] = px[j]; d[i * 4 + 1] = px[j + 1]; d[i * 4 + 2] = px[j + 2]; d[i * 4 + 3] = bpp === 4 ? px[j + 3] : 255;
  }
  return { w, h, d };
}

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (bufs) => { let c = 0xffffffff; for (const b of bufs) for (const v of b) c = crcTable[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** Write RGBA, or RGB when every pixel is opaque. */
export function writePng(path, { w, h, d }) {
  let alpha = false;
  for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) { alpha = true; break; }
  const bpp = alpha ? 4 : 3, raw = Buffer.alloc(h * (w * bpp + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < bpp; k++) raw[y * (w * bpp + 1) + 1 + x * bpp + k] = d[(y * w + x) * 4 + k];
  const chunk = (name, data) => {
    const t = Buffer.from(name, 'ascii'), len = Buffer.alloc(4), c = Buffer.alloc(4);
    len.writeUInt32BE(data.length); c.writeUInt32BE(crc([t, data]));
    return Buffer.concat([len, t, data, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = alpha ? 6 : 2;
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

export const blank = (w, h) => ({ w, h, d: new Uint8ClampedArray(w * h * 4) });

/** A crop of img, scaled up s times with square pixels: for looking at art closely. */
export function zoom(img, x0, y0, w, h, s) {
  const out = blank(w * s, h * s);
  for (let y = 0; y < h * s; y++) for (let x = 0; x < w * s; x++) {
    const sx = x0 + Math.floor(x / s), sy = y0 + Math.floor(y / s), o = (y * w * s + x) * 4;
    if (sx < 0 || sy < 0 || sx >= img.w || sy >= img.h) { out.d.set([255, 0, 255, 255], o); continue; }
    const i = (sy * img.w + sx) * 4, a = img.d[i + 3] / 255;
    // transparency shows as magenta
    out.d[o] = img.d[i] * a + 255 * (1 - a); out.d[o + 1] = img.d[i + 1] * a; out.d[o + 2] = img.d[i + 2] * a + 255 * (1 - a); out.d[o + 3] = 255;
  }
  return out;
}
