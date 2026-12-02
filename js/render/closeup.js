// The Classic rocket drawn close up, for the launch pad camera: the same shapes as its 38x74 sprite,
// redrawn s times bigger with detail that only shows up close (panel seams, rivets, frost on the fuel
// tanks, ribbed nozzles, the pilot's helmet in the window and the game's name down the core).
import { Buf, bayer, fbm, lerpHex, toU32 } from './pixel.js';

// Margins around the 38x74 grid (in grid units): the fins stick out a little past it.
export const CLASSIC_OX = 2, CLASSIC_OY = 1;

export const GLYPHS = {
  C: ['111', '100', '100', '100', '111'], A: ['010', '101', '111', '101', '101'], L: ['100', '100', '100', '100', '111'],
  U: ['101', '101', '101', '101', '111'], N: ['101', '111', '111', '111', '101'], T: ['111', '010', '010', '010', '010'],
};

function outline(b, o) {
  const q = b.u32.slice(), oc = toU32(o);
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      if (!q[y * b.w + x]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= b.w || Y >= b.h || !q[Y * b.w + X]) { b.u32[y * b.w + x] = oc; break; }
      }
    }
}

/**
 * R = the palette's rocket colours (with the paint job applied), s = pixels per grid unit (> 1),
 * frost = ice on the tanks (before liftoff), helmet = 14x14 colours of the pilot's helmet, or null.
 * Returns a Buf whose (0, 0) is grid point (-CLASSIC_OX, -CLASSIC_OY).
 */
export function classicCloseup(R, s, frost, helmet) {
  const E = R.eng, OX = CLASSIC_OX, OY = CLASSIC_OY;
  const CW = Math.ceil((38 + 2 * OX) * s), CH = Math.ceil((74 + 2 * OY) * s);
  const mk = () => new Buf(CW, CH);
  const dark = (c, k = 0.3) => lerpHex(c, '#000000', k);
  const BASE = [R.sh2, R.sh, R.base, R.hi], ACC = [dark(R.accSh), R.accSh, R.acc, R.accHi];
  const BACK = [dark(R.sh2, 0.2), R.sh2, R.sh, R.base], BACC = [dark(R.accSh, 0.45), dark(R.accSh), R.accSh, R.acc];
  const FROST = [lerpHex(R.hi, R.glass, 0.3), R.hi];
  const fine = s >= 1.8;

  // Fill pixels covering a grid rectangle; fn(gx, gy, X, Y) returns a colour or null.
  function area(b, x0, y0, x1, y1, fn) {
    for (let Y = Math.max(0, Math.floor((y0 + OY) * s)); Y < Math.min(b.h, Math.ceil((y1 + OY) * s)); Y++)
      for (let X = Math.max(0, Math.floor((x0 + OX) * s)); X < Math.min(b.w, Math.ceil((x1 + OX) * s)); X++) {
        const c = fn((X + 0.5) / s - OX, (Y + 0.5) / s - OY, X, Y);
        if (c) b.set(X, Y, c);
      }
  }
  // A shape that is round around a vertical axis: hwf(gy) = half width; colf picks the colour from the
  // shade band k (0 dark .. 3 lit) and n (-1..1 across).
  function lathe(b, cx, y0, y1, hwf, colf) {
    for (let Y = Math.floor((y0 + OY) * s); Y < Math.ceil((y1 + OY) * s); Y++) {
      const wy = (Y + 0.5) / s - OY;
      if (wy < y0 || wy >= y1) continue;
      const hw = hwf(wy);
      for (let X = Math.floor((cx - hw + OX) * s); X < Math.ceil((cx + hw + OX) * s); X++) {
        const wx = (X + 0.5) / s - OX, n = (wx - cx) / hw;
        if (n < -1 || n >= 1) continue;
        const tt = (n + 1) / 2 + (fine ? (bayer(X, Y) - 0.5) * 0.07 : 0);
        let k = tt < 0.2 ? 3 : tt > 0.72 ? 1 : 2;
        if (fine && tt > 0.87) k = 0;
        const c = colf(wx, wy, n, k, X, Y);
        if (c) b.set(X, Y, c);
      }
    }
  }
  const cone = (y0, h, hw) => (wy) => hw * Math.min(1, Math.pow((wy - y0 + 0.5) / h, 0.65));
  const inBand = (wy, bands) => bands.some(([a, c]) => wy >= a && wy < c);
  const onRow = (wy, rows) => rows.some((r) => Math.abs(wy - r) < 0.5 / s);
  const rivet = (wx) => (((wx * 1.25) % 1) + 1) % 1 < 1 / s;
  // A tank: bands in the accent colour, and up close, seams, rivets and frost
  const tank = (ramp, acc, bands, seams, rivets, frostRange) => (wx, wy, n, k, X, Y) => {
    if (inBand(wy, bands)) {
      if (fine && onRow(wy, rivets.filter((r) => inBand(r, bands))) && rivet(wx)) return k >= 2 ? acc[1] : acc[3];
      return acc[k];
    }
    if (frost && frostRange && wy > frostRange[0] && wy < frostRange[1]) {
      const f = fbm(wx * 0.7, wy * 0.45, 3, 3);
      if (f > 0.55 + (bayer(X, Y) - 0.5) * 0.08) return FROST[f > 0.61 ? 1 : 0];
    }
    let kk = k;
    if (fine) {
      if (onRow(wy, seams) || Math.abs(n - 0.4) < 0.5 / (s * 6)) kk = Math.max(0, kk - 1);
      if (onRow(wy, rivets) && rivet(wx)) return kk >= 2 ? ramp[1] : ramp[3];
    }
    return ramp[kk];
  };
  // Engine bell, ribbed up close
  const bell = (b, cx, y0, y1, hw0, hw1) => lathe(b, cx, y0, y1, (wy) => hw0 + ((hw1 - hw0) * (wy - y0)) / (y1 - y0), (wx, wy, n) => {
    if (fine && wy > y1 - 0.7) return E[0];
    if (fine && Math.abs(n) < 0.85 && ((((wx - cx) % 1) + 1) % 1) < 1 / s) return E[2];
    return n < -0.45 ? E[0] : n > 0.45 ? E[2] : E[1];
  });

  // Outer boosters (further back, so a shade darker), with fins
  const outer = (cx, side) => {
    const b = mk();
    lathe(b, cx, 36, 44, cone(36, 8, 3), (wx, wy, n, k) => BACC[k]);
    lathe(b, cx, 44, 66, () => 3, tank(BACK, BACC, [[44, 46], [61, 62]], [52], [46.6, 60.4], [48, 59]));
    bell(b, cx, 66, 69, 2, 3);
    const fx = side < 0 ? cx - 3 : cx + 3;
    area(b, fx - 3.5, 56, fx + 3.5, 66, (wx, wy) => {
      const fw = Math.min(3.2, 1 + (wy - 56) * 0.3), d = side < 0 ? fx - wx : wx - fx;
      if (d < 0 || d > fw) return null;
      return fine && d < 0.6 ? (side < 0 ? R.accHi : R.acc) : side < 0 ? R.acc : R.accSh;
    });
    outline(b, R.o);
    return b;
  };
  const inner = (cx) => {
    const b = mk();
    lathe(b, cx, 28, 36, cone(28, 8, 3), (wx, wy, n, k) => ACC[k]);
    lathe(b, cx, 36, 66, () => 3, tank(BASE, ACC, [[36, 38], [60, 61]], [44, 52], [38.6, 59.4], [46, 58]));
    bell(b, cx, 66, 69, 2, 3);
    outline(b, R.o);
    return b;
  };
  const core = mk();
  lathe(core, 19, 0, 16, cone(0, 16, 6), (wx, wy, n, k) => ACC[k]);
  lathe(core, 19, 16, 68, () => 6, tank(BASE, ACC, [[16, 18], [42, 45], [62, 64]], [30, 36, 50, 56], [18.6, 41.4, 45.6, 61.4], [46, 61.5]));
  bell(core, 19, 68, 73, 3, 5);
  outline(core, R.o);

  // Window, with the pilot's helmet behind the glass once there is room for it
  const wcx = 19, wcy = 25, glassIn = lerpHex(R.frame, R.glass, 0.4);
  area(core, wcx - 3.8, wcy - 3.8, wcx + 3.8, wcy + 3.8, (wx, wy, X, Y) => {
    const dx = wx - wcx, dy = wy - wcy, d = Math.hypot(dx, dy);
    if (d >= 3.6) return null;
    if (d >= 2.5) {
      if (fine && d > 3.6 - 1 / s) return R.o;
      if (s >= 2.4) for (let i = 0; i < 8; i++) { // bolts
        const a = (i / 8) * Math.PI * 2 + 0.39;
        if (Math.hypot(dx - Math.cos(a) * 3.05, dy - Math.sin(a) * 3.05) < 0.3) return R.hi;
      }
      const l = (-dx - dy) / d;
      return l > 0.4 ? lerpHex(R.frame, R.hi, 0.35) : l < -0.4 ? dark(R.frame) : R.frame;
    }
    if (fine && d > 1.45 && d < 1.95 && dx < -0.35 && dy < -0.35) return R.glassHi;
    if (fine && Math.hypot(dx + 0.9, dy + 0.9) < 0.35) return R.glassHi;
    if (!fine && dx < -0.5 && dy < -0.5 && d < 1.7) return R.glassHi;
    if (s >= 2.4 && helmet) {
      const hx = Math.floor(X - (wcx + OX) * s + 7), hy = Math.floor(Y - (wcy + OY) * s + 6);
      if (hx >= 0 && hy >= 0 && hx < 14 && hy < 14 && helmet[hy * 14 + hx]) return helmet[hy * 14 + hx];
      return glassIn;
    }
    return (dx + dy) / 2.5 + (bayer(X, Y) - 0.5) * 0.5 > 0.35 ? lerpHex(R.glass, R.frame, 0.4) : R.glass;
  });

  // The game's name painted down the core, reading bottom to top
  if (s >= 2.6) {
    const x0 = Math.round((17 + OX) * s) - 2, yb = Math.round((35.6 + OY) * s) + 18;
    [...'CALCUNAUT'].forEach((ch, i) => GLYPHS[ch].forEach((row, gy) => [...row].forEach((v, gx) => {
      if (v === '1') core.set(x0 + gy, yb - i * 4 - (2 - gx) - 1, R.accSh);
    })));
  }

  const full = mk();
  for (const part of [outer(6, -1), outer(32, 1), inner(10), inner(28), core]) full.blit(part, 0, 0);
  return full;
}
