// Builds the home-screen icons from the game's own pixel sprites.
// Usage: node tools/make-icons.mjs   (writes icons/icon-180.png, icon-192.png, icon-512.png)
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

// Minimal DOM shim: the sprite code only needs ImageData-backed canvases.
globalThis.document = {
  createElement: () => ({
    getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }),
  }),
};

const { Buf, vgradient, rng, bayer } = await import('../js/render/pixel.js');
const S = await import('../js/render/sprites.js');
const { SPACE, PALETTES } = await import('../js/render/palettes.js');

const N = 96;
const b = new Buf(N, N);
vgradient(b, 0, 0, N, N, ['#120a30', '#1e1050', '#34186a', '#4c2478']);
const r = rng(3);
for (let i = 0; i < 40; i++) {
  const x = (r() * N) | 0, y = (r() * N) | 0;
  b.set(x, y, r() < 0.3 ? '#ffffff' : '#9a9ad0');
}
for (const [x, y] of [[14, 14], [80, 22], [70, 70]]) {
  b.set(x, y, '#ffffff');
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) b.set(x + dx, y + dy, '#9a9ad0');
}
const planet = S.planetSprite(14, ['#ffe0b0', '#f0a868', '#c06848', '#7a3a3a'], { bands: true, ring: { colors: ['#ffe8b0', '#b89068'], tilt: 0.3 } });
b.blit(planet, 70 - planet.cx, 76 - planet.cy);
const rocket = S.rocketSprite(PALETTES.day.rocket).full;
const rx = Math.round(N / 2 - 19), ry = 4;
// Flames under the five nozzles
S.NOZZLES.forEach((n, i) => {
  const len = i === 2 ? 16 : 10;
  for (let j = 0; j < len; j++) {
    const f = j / len;
    const w = Math.max(1, Math.round((n.w - 1) * (1 - f * 0.7) + (f < 0.3 ? 1 : 0)));
    const col = f < 0.12 ? SPACE.fire[0] : f < 0.35 ? SPACE.fire[1] : f < 0.7 ? SPACE.fire[2] : SPACE.fire[3];
    for (let k = 0; k < w; k++) if (!(f > 0.7 && bayer(k, j) > 0.6)) b.set(rx + n.x - Math.floor(w / 2) + k, ry + n.y + j, col);
  }
});
b.blit(rocket, rx, ry);

function png(buf, scale, size, crop = 0) {
  const W = size, H = size;
  const raw = Buffer.alloc((W * 4 + 1) * H);
  const inner = (N - crop * 2) * scale;
  const off = Math.floor((size - inner) / 2);
  const bg = [0x12, 0x0a, 0x30];
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    for (let x = 0; x < W; x++) {
      let px = bg;
      const sx = Math.floor((x - off) / scale) + crop, sy = Math.floor((y - off) / scale) + crop;
      if (x >= off && y >= off && sx < N - crop && sy < N - crop) {
        const v = buf.u32[sy * N + sx];
        px = [v & 255, (v >> 8) & 255, (v >> 16) & 255];
      }
      const o = y * (W * 4 + 1) + 1 + x * 4;
      raw[o] = px[0]; raw[o + 1] = px[1]; raw[o + 2] = px[2]; raw[o + 3] = 255;
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (bufs) => { let c = 0xffffffff; for (const bb of bufs) for (const v of bb) c = crcTable[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const t = Buffer.from(type, 'ascii');
    const c = Buffer.alloc(4); c.writeUInt32BE(crc([t, data]));
    return Buffer.concat([len, t, data, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync(new URL('../icons/', import.meta.url), { recursive: true });
writeFileSync(new URL('../icons/icon-192.png', import.meta.url), png(b, 2, 192));
writeFileSync(new URL('../icons/icon-180.png', import.meta.url), png(b, 2, 180, 3));
writeFileSync(new URL('../icons/icon-512.png', import.meta.url), png(b, 5, 512));
console.log('icons written');
