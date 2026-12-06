import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gamePixelSize, surfaceSize } from '../js/render/display.js';
import { readPng } from '../tools/png.mjs';
import { repeatedBlockSize } from './native-pixels.mjs';

test('split and full-screen surfaces cover their pane at the same whole device-pixel pitch', () => {
  for (const dpr of [0.75, 1, 1.25, 1.5, 2, 2.625, 3, 4]) {
    for (const [width, height] of [[320, 568], [844, 390], [719, 719], [820, 1180], [1365, 767], [3840, 2160]]) {
      const pixel = gamePixelSize(width, height, dpr);
      assert.ok(pixel * dpr >= 1);
      assert.ok(Math.abs(pixel * dpr - Math.round(pixel * dpr)) < 1e-10);
      const split = height >= width ? { width, height: height * 0.4 } : { width: width / 2, height };
      for (const pane of [split, { width, height }]) {
        const raster = surfaceSize(pane, pixel);
        for (const axis of ['width', 'height']) {
          assert.ok(Number.isInteger(raster[axis]));
          assert.ok(raster[axis] * pixel >= pane[axis] - 1e-10);
          assert.ok((raster[axis] - 1) * pixel < pane[axis]);
        }
      }
    }
  }
});

const assets = fileURLToPath(new URL('../assets/', import.meta.url));
const nativeSizes = JSON.parse(readFileSync(join(assets, 'pixel-art.json'), 'utf8'));

function pngFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (entry.isDirectory()) return pngFiles(join(dir, entry.name)).map(name => entry.name + '/' + name);
    return /\.png$/i.test(entry.name) ? [entry.name] : [];
  });
}

const files = pngFiles(assets);
test('every shipped PNG has a declared native size', () => {
  assert.deepEqual(files.slice().sort(), Object.keys(nativeSizes).sort(),
    'Declare the logical dimensions of each sprite in assets/pixel-art.json');
});

for (const name of files) {
  test(name + ' ships at its authored size', () => {
    // IHDR has the same dimensions for RGB, RGBA and indexed-colour PNGs.
    const png = readFileSync(join(assets, name));
    assert.equal(png.toString('ascii', 12, 16), 'IHDR', name);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], nativeSizes[name],
      name + ': export one texel per authored pixel');
  });
}

test('the ISS art pipeline produces hard edges and native detail', () => {
  for (const name of files.filter(name => name.startsWith('iss/'))) {
    const { w, h, d } = readPng(join(assets, name));
    const pixels = new Uint32Array(d.buffer, d.byteOffset, w * h);
    for (let i = 3; i < d.length; i += 4) {
      assert.ok(d[i] === 0 || d[i] === 255, name + ' has a partially covered pixel');
    }
    let horizontal = 0, vertical = 0;
    // A previously doubled sprite has identical neighbours throughout every aligned 2x2 block.
    for (let y = 0; y + 1 < h; y += 2) for (let x = 0; x + 1 < w; x += 2) {
      const i = y * w + x;
      if (pixels[i] !== pixels[i + 1]) horizontal++;
      if (pixels[i] !== pixels[i + w]) vertical++;
    }
    assert.ok(horizontal && vertical, name);
  }
});

test('recognizes exact integer enlargements and leaves solid fills alone', () => {
  for (const scale of [1, 2, 3, 4]) {
    const size = 2 * scale, pixels = new Uint8ClampedArray(size * size * 4).fill(255);
    assert.equal(repeatedBlockSize(pixels, size, size), 1);
    for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) {
      pixels[(y * size + x) * 4] = 0;
    }
    assert.equal(repeatedBlockSize(pixels, size, size), scale);
  }
});
