// Comparison candidates. Only the host selects a mode, shared by every screen.
export const MODES = Object.freeze({
  A: Object.freeze({ width: 295, height: 205 }),
  B: Object.freeze({ width: 393, height: 273 }),
  C: Object.freeze({ width: 472, height: 328 }),
});

export const DEFAULT_MODE = 'A';

// Viewport and pointer coordinates are CSS pixels relative to the display surface.
// Centre using device pixels so the first pixel is as sharp as the last.
export function fitDisplay(mode, width, height, dpr) {
  if (!Object.hasOwn(MODES, mode) || ![width, height, dpr].every(n => Number.isFinite(n) && n > 0)) {
    throw new RangeError('Invalid display configuration');
  }
  if (height >= width) return { state: 'rotate' };
  const raster = MODES[mode];
  const w = Math.floor(width * dpr), h = Math.floor(height * dpr);
  const scale = Math.floor(Math.min(w / raster.width, h / raster.height));
  if (scale < 1) return { state: 'expand' };
  return {
    state: 'ready', pitch: scale / dpr,
    left: Math.floor((w - scale * raster.width) / 2) / dpr,
    top: Math.floor((h - scale * raster.height) / 2) / dpr,
    ...raster,
  };
}

export function gamePoint(display, x, y) {
  if (display.state !== 'ready') return null;
  const u = Math.floor((x - display.left) / display.pitch);
  const v = Math.floor((y - display.top) / display.pitch);
  return u >= 0 && u < display.width && v >= 0 && v < display.height ? { x: u, y: v } : null;
}
