// The launch pad seen up close. The scenery is split into three depths that slide at different rates
// as the camera zooms (mountains barely move, hills a little, the ground with the pad and tower as fast
// as the rocket). Each depth is drawn sharp at a few zoom levels, only around where the camera can look
// at that zoom; the scene fills the zooms in between by shrinking the next level up a little.
// Levels are drawn a strip of rows at a time, so the work can be spread over idle frames.
import { Buf, bayer, fbm, rng } from './pixel.js';
import * as S from './sprites.js';
import * as V from './visitors.js';

/** How far the camera's zoom reaches each depth (1 = moves with the rocket). */
export const DEPTHS = { far: 0.125, near: 0.5, ground: 1 };
const LEVELS = {
  far: [1.125, 1.25],
  near: [1.125, 1.25, 1.375, 1.5, 1.625, 1.75, 2],
  ground: [1.125, 1.25, 1.375, 1.5, 1.625, 1.75, 2, 2.25, 2.5, 2.75, 3],
};
const ROWS = 12; // rows drawn per step

function hash(i, j) {
  let h = (Math.imul(i, 374761393) + Math.imul(j + 1, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class PadLevels {
  /** sc = the scene (its size, palette, season and pad coordinates are read once, here). */
  constructor(sc) {
    this.W = sc.W;
    this.H = sc.H;
    this.P = sc.P;
    this.snowy = sc.season.snow;
    this.gy = sc.groundY;
    this.pt = sc.padTop;
    this.pcx = sc.padCx;
    this.tx = sc.towerX;
    this.lv = {};
    for (const k in LEVELS) this.lv[k] = LEVELS[k].map((L) => ({ L, rect: null, buf: null, row: 0, cv: null }));
  }

  /** The level that draws depth `layer` at zoom zl (the smallest one at least that big). */
  pick(layer, zl) {
    const list = this.lv[layer];
    return list.find((l) => l.L >= zl - 1e-6) || list[list.length - 1];
  }

  /** Note that the camera can look at this world rectangle of `layer` at zoom zl. */
  cover(layer, zl, x0, y0, x1, y1) {
    const l = this.pick(layer, zl);
    const r = l.rect;
    l.rect = r ? [Math.min(r[0], x0), Math.min(r[1], y0), Math.max(r[2], x1), Math.max(r[3], y1)] : [x0, y0, x1, y1];
  }

  /** Round every rectangle out to whole world pixels inside the world, ready to draw. */
  plan() {
    for (const k in this.lv)
      for (const l of this.lv[k]) {
        if (!l.rect) continue;
        const [x0, y0, x1, y1] = l.rect;
        l.rect = [Math.max(0, Math.floor(x0)), Math.max(0, Math.floor(y0)), Math.min(this.W, Math.ceil(x1)), Math.min(this.H, Math.ceil(y1))];
      }
  }

  /**
   * The finished level for depth `layer` at zoom zl: { cv, x0, y0, L }, drawing whatever is left of it now.
   * view = the world rectangle on screen; a level planned too small for it is widened and drawn again.
   */
  get(layer, zl, view) {
    const l = this.pick(layer, zl);
    const [x0, y0, x1, y1] = [Math.max(0, view[0]), Math.max(0, view[1]), Math.min(this.W, view[2]), Math.min(this.H, view[3])];
    const r = l.rect;
    if (!r || x0 < r[0] || y0 < r[1] || x1 > r[2] || y1 > r[3]) {
      l.rect = r ? [Math.min(r[0], x0), Math.min(r[1], y0), Math.max(r[2], x1), Math.max(r[3], y1)] : [x0, y0, x1, y1];
      l.rect = [Math.floor(l.rect[0]), Math.floor(l.rect[1]), Math.ceil(l.rect[2]), Math.ceil(l.rect[3])];
      l.buf = null;
      l.row = 0;
      l.cv = null;
    }
    while (!l.cv) this.stepLevel(layer, l);
    return { cv: l.cv, x0: l.rect[0], y0: l.rect[1], L: l.L };
  }

  /** Draw one strip of the next unfinished level. Returns false when everything is done. */
  step() {
    for (const k of ['ground', 'near', 'far'])
      for (const l of this.lv[k])
        if (l.rect && !l.cv) { this.stepLevel(k, l); return true; }
    return false;
  }

  stepLevel(layer, l) {
    const [x0, y0, x1, y1] = l.rect, L = l.L;
    if (!l.buf) l.buf = new Buf(Math.ceil((x1 - x0) * L), Math.ceil((y1 - y0) * L));
    const Y1 = Math.min(l.buf.h, l.row + ROWS);
    const d = { b: l.buf, L, x0, y0, Y0: l.row, Y1 };
    if (layer === 'far') this.drawFar(d);
    else if (layer === 'near') this.drawNear(d);
    else this.drawGround(d);
    l.row = Y1;
    if (l.row >= l.buf.h) { l.cv = l.buf.canvas; l.buf = null; }
  }

  // ---------------------------------------------------------------- drawing, in world coordinates

  /** Run fn over the level pixels covering a world rectangle; fn(wx, wy, X, Y) returns a colour or null. */
  area(d, x0, y0, x1, y1, fn) {
    const { b, L } = d;
    const X0 = Math.max(0, Math.floor((x0 - d.x0) * L)), X1 = Math.min(b.w, Math.ceil((x1 - d.x0) * L));
    const Y0 = Math.max(d.Y0, Math.floor((y0 - d.y0) * L)), Y1 = Math.min(d.Y1, Math.ceil((y1 - d.y0) * L));
    for (let Y = Y0; Y < Y1; Y++) {
      const wy = d.y0 + (Y + 0.5) / L;
      for (let X = X0; X < X1; X++) {
        const c = fn(d.x0 + (X + 0.5) / L, wy, X, Y);
        if (c) b.set(X, Y, c);
      }
    }
  }
  rect(d, x, y, w, h, col) {
    this.area(d, x, y, x + w, y + h, () => col);
  }
  drawFar(d) {
    const { P, H } = this;
    const farBase = Math.round(H * 0.7);
    const ridge = (x) => farBase - Math.max(0, fbm(x * 0.016, 1.3, 5, 4) - 0.25) * 115;
    const horizon = P.sky[P.sky.length - 1];
    const { b, L } = d;
    for (let X = 0; X < b.w; X++) {
      const wx = d.x0 + (X + 0.5) / L;
      const top = ridge(wx), slope = ridge(wx + 1) - ridge(wx - 1);
      for (let Y = d.Y0; Y < d.Y1; Y++) {
        const wy = d.y0 + (Y + 0.5) / L;
        if (wy < top || wy >= this.gy + 1) continue;
        const depth = wy - top, dd = bayer(X, Y);
        let c = P.far[0];
        if (slope > 0 && depth < 16 + dd * 10) c = P.far[1];
        if (top < farBase - 34 && depth < 3 + dd * 4 && slope <= 0) c = P.far[2];
        if (wy > farBase - 8 && dd < (wy - (farBase - 8)) / 14) c = horizon;
        b.set(X, Y, c);
      }
    }
  }

  drawNear(d) {
    const { P, H, W, gy } = this;
    const N = this.snowy ? P.snow : P.near;
    const nearBase = Math.round(H * 0.77);
    const hill = (x) => nearBase - (8 + 6 * Math.sin(x * 0.028 + 0.8) + 12 * fbm(x * 0.035, 7.7, 11, 3));
    const { b, L } = d;
    for (let X = 0; X < b.w; X++) {
      const top = hill(d.x0 + (X + 0.5) / L);
      for (let Y = d.Y0; Y < d.Y1; Y++) {
        const wy = d.y0 + (Y + 0.5) / L;
        if (wy < top || wy >= gy + 1) continue;
        const depth = wy - top;
        let c = N[1];
        if (depth < 2 || (depth < 6 && bayer(X, Y) > (depth - 2) / 4)) c = N[0];
        if (wy > gy - 6 && bayer(X, Y) < (wy - (gy - 6)) / 6) c = N[2];
        b.set(X, Y, c);
      }
    }
    // The same trees as the wide shot, in the same places
    let pine = S.pineSprite(P.tree), bush = S.bushSprite(P.tree);
    if (this.snowy) { pine = V.snowCap(pine, P.snow[0], P.snow[1]); bush = V.snowCap(bush, P.snow[0], P.snow[1]); }
    const hillRow = (x) => nearBase - Math.round(8 + 6 * Math.sin(x * 0.028 + 0.8) + 12 * fbm(x * 0.035, 7.7, 11, 3));
    const r = rng(9);
    const trees = [];
    for (let i = 0; i < 40; i++) {
      const x = (r() * (W + 8)) | 0;
      trees.push({ x, y: hillRow(Math.max(0, Math.min(W - 1, x))) - 12 + r() * 12, bush: r() < 0.35 });
    }
    trees.sort((a, c) => a.y - c.y).forEach((t) => this.spriteU32(d, t.bush ? bush : pine, t.x - 4, Math.round(t.bush ? t.y + 8 : t.y)));
  }

  /** Reconstruct diagonal edges at the level's resolution, keeping straight lines and isolated details. */
  spriteU32(d, spr, x, y) {
    const { b, L } = d;
    const X0 = Math.max(0, Math.floor((x - d.x0) * L)), X1 = Math.min(b.w, Math.ceil((x + spr.w - d.x0) * L));
    const Y0 = Math.max(d.Y0, Math.floor((y - d.y0) * L)), Y1 = Math.min(d.Y1, Math.ceil((y + spr.h - d.y0) * L));
    for (let Y = Y0; Y < Y1; Y++) {
      const fy = d.y0 + (Y + 0.5) / L - y;
      const sy = Math.floor(fy), dy = fy - sy - 0.5;
      if (sy < 0 || sy >= spr.h) continue;
      for (let X = X0; X < X1; X++) {
        const fx = d.x0 + (X + 0.5) / L - x;
        const sx = Math.floor(fx), dx = fx - sx - 0.5;
        if (sx < 0 || sx >= spr.w) continue;
        let v = spr.u32[sy * spr.w + sx];
        // Clip a corner only when both adjacent texels agree and the opposite edges differ.
        if (Math.abs(dx) + Math.abs(dy) > 0.5) {
          const left = sx > 0 ? spr.u32[sy * spr.w + sx - 1] : 0;
          const right = sx + 1 < spr.w ? spr.u32[sy * spr.w + sx + 1] : 0;
          const up = spr.u32[(sy - 1) * spr.w + sx] || 0;
          const down = spr.u32[(sy + 1) * spr.w + sx] || 0;
          const horizontal = dx < 0 ? left : right, vertical = dy < 0 ? up : down;
          if (left !== right && up !== down && horizontal === vertical) v = horizontal;
        }
        if (v) b.u32[Y * b.w + X] = v;
      }
    }
  }

  drawGround(d) {
    const { P, W, H, gy, pt, pcx, tx } = this;
    const snowy = this.snowy;
    const G = snowy ? P.snow : P.grass, C = P.concrete, T = P.tower;
    const area = (x0, y0, x1, y1, fn) => this.area(d, x0, y0, x1, y1, fn);
    const rect = (x, y, w, h, col) => this.rect(d, x, y, w, h, col);
    // Floodlight beams (night)
    if (P.beam)
      for (const lx of [pcx - 46, pcx + 50]) {
        const ax = pcx - lx, ay = pt - 50 - gy, al = Math.hypot(ax, ay), edge = Math.cos(0.12);
        area(lx - 170, gy - 170, lx + 170, gy, (wx, wy, X, Y) => {
          const vx = wx - lx, vy = wy - gy, dd = Math.hypot(vx, vy);
          if (dd < 2 || dd > 170) return null;
          const cos = (vx * ax + vy * ay) / (dd * al);
          if (cos < edge) return null;
          return ((cos - edge) / (1 - edge)) * (1 - dd / 170) * 1.6 > bayer(X, Y) + 0.12 ? P.beam : null;
        });
      }
    // Grass (or snow)
    area(0, gy, W, H, (wx, wy, X, Y) => {
      if (wy < gy + 1) return G[0];
      const n = fbm(wx * 0.09, wy * 0.2, 21, 3) + (bayer(X, Y) - 0.5) * 0.14 + ((wy - gy) / (H - gy)) * 0.22;
      return n < 0.46 ? G[0] : n < 0.56 ? G[1] : n < 0.66 ? G[2] : G[3];
    });
    // Tufts: the wide shot's, plus more the closer you get, each a few fine pixels
    const tuft = (x, y, flower) => {
      const X = Math.floor((x - d.x0) * d.L), Y = Math.floor((y - d.y0) * d.L);
      const put = (px, py, c) => { if (py >= d.Y0 && py < d.Y1) d.b.set(px, py, c); };
      put(X, Y, G[0]); put(X, Y - 1, G[0]); put(X + 1, Y, G[1]);
      if (flower) put(X, Y - 2, flower);
    };
    const rt = rng(17);
    for (let i = 0; i < 90; i++) {
      const x = ((rt() * W) | 0) + 0.5, y = gy + 2 + ((rt() * (H - gy - 2)) | 0) + 0.5;
      tuft(x, y, P.flowers && !snowy && rt() < 0.35 ? P.flowers[(rt() * 3) | 0] : null);
    }
    const rx = rng(23);
    for (let i = 0, n = Math.round(90 * (d.L * d.L - 1)); i < n; i++) {
      const x = rx() * W, y = gy + 2 + rx() * (H - gy - 2), fl = rx(), fc = rx();
      tuft(x, y, P.flowers && !snowy && fl < 0.3 ? P.flowers[(fc * 3) | 0] : null);
    }
    // Road
    const roadY = gy + 9;
    area(0, roadY, pcx - 26, roadY + 6, (wx, wy) => {
      const ry = wy - roadY;
      if (ry < 1) return C[0];
      if (ry >= 5) return C[2];
      return ry >= 3 && ry < 4 && wx % 8 < 4 ? C[0] : C[1];
    });
    // Mission control, the snowman, the car park
    const building = S.buildingSprite(P);
    this.spriteU32(d, snowy ? V.snowCap(building, P.snow[0], P.snow[1]) : building, 6, gy - 25);
    if (snowy) this.spriteU32(d, V.snowmanSprite(P.snow), pcx + 58, gy - 14);
    rect(28, gy + 5, 6, 4, C[1]);
    this.spriteU32(d, S.bunkerSprite(P, snowy), W - S.BUNKER.w - 4, gy + 3 - S.BUNKER.h); // the hangar
    // Launch pad: deck, hazard stripes, speckled concrete
    const pw = 66, px = pcx - 33;
    area(px, pt, px + pw, pt + 12, (wx, wy, X, Y) => {
      const u = wx - px, v = wy - pt;
      if (u >= pw - 2 || v >= 11) return C[2];
      if (v < 1 || u < 1) return C[0];
      if (v >= 7 && v < 9) return Math.floor((Math.floor(u) + Math.floor(v)) / 2) % 2 ? '#f2c230' : C[3];
      return d.L >= 1.5 && hash(X, Y) < 0.05 ? C[2] : C[1];
    });
    // Flame trench with its grate
    area(pcx - 9, pt + 3, pcx + 9, pt + 11, (wx, wy) => {
      const v = wy - pt - 3;
      if (v < 1) return C[2];
      return v > 2 && v < 4 && (wx - pcx + 9) % 3 < Math.max(1 / d.L, 0.7) ? C[2] : C[3];
    });
    // Posts for the warning lights
    for (const lx of [px + 2, px + pw - 4]) rect(lx, pt - 3, 1, 3, C[3]);
    // Launch tower: rails, rungs and cross-bracing, fine enough to stay a lattice up close
    const top = pt - 124;
    area(tx, top, tx + 10, pt, (wx, wy) => {
      const u = wx - tx, cv = (wy - top) % 8;
      if (u < 1) return u > 0.62 && d.L >= 2 ? T[1] : T[0];
      if (u >= 9) return T[1];
      if (cv < Math.max(1 / d.L, 0.67)) return T[1];
      const a = u - 1.5, c = cv - 0.5, th = Math.max(0.5 / d.L, 0.32);
      if (Math.abs(a - c) < th || Math.abs(a - (7 - c)) < th) return T[2];
      return null;
    });
    for (const py of [top + 20, top + 60, top + 100]) {
      area(tx + 10, py, tx + 16, py + 2, (wx) => ((wx - tx) % 1 < 0.35 && d.L >= 2 ? T[2] : T[1]));
      rect(tx + 15, py - 2, 1, 2, T[2]);
      rect(tx + 10, py - 3, 6, Math.max(1 / d.L, 0.67), T[2]);
    }
    rect(tx - 14, top, 24, 2, T[1]);
    rect(tx - 14, top + 2, 2, 6, T[2]);
    rect(tx + 4, top - 14, 1, 14, T[2]);
    rect(tx - 2, pt - 2, 14, 2, C[2]);
    if (P.beam)
      for (const lx of [pcx - 46, pcx + 50]) {
        rect(lx - 2, gy - 3, 5, 3, C[2]);
        rect(lx - 1, gy - 4, 3, 1, '#fff6c8');
      }
  }
}
