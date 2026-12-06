// Exhaust trails: little particles left behind the rocket's flames. Players unlock them with long answer streaks.
import { Buf, scaledURL } from './pixel.js';

/**
 * streak = best answer streak (in one mission) that unlocks the trail, or null if always available.
 * Order here is the order the hangar shows them.
 */
export const TRAILS = [
  { id: 'none', name: 'Plain', streak: null },
  { id: 'sparkle', name: 'Sparkles', streak: 8 },
  { id: 'stardust', name: 'Stardust', streak: 15 },
  { id: 'rainbow', name: 'Rainbow', streak: 25 },
  { id: 'hearts', name: 'Hearts', streak: 40 },
];

export const trailById = (id) => TRAILS.find((t) => t.id === id) || TRAILS[0];

const SPARKLE = ['#ffffff', '#fff4a0', '#ffd84a'];
const DUST = ['#c8a8ff', '#8ab0ff', '#ffb0e8', '#ffffff'];
const RAINBOW = ['#ff4a5a', '#ffa040', '#ffe04a', '#5ad86a', '#4ab0ff', '#a878f0'];
const HEART = ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'];

/**
 * How each style is made. rate = particles per second from the core nozzle (side nozzles make half,
 * or none when side is false). make(p) fills in a new particle's look and motion.
 */
const STYLES = {
  sparkle: {
    rate: 26, side: true,
    make: (p) => Object.assign(p, { vx: (Math.random() - 0.5) * 24, vy: 35 + Math.random() * 30, life: 0.9, c: SPARKLE[(Math.random() * 3) | 0], big: Math.random() < 0.2 }),
  },
  stardust: {
    rate: 18, side: true,
    make: (p) => Object.assign(p, { vx: (Math.random() - 0.5) * 12, vy: 22 + Math.random() * 18, life: 1.6, c: DUST[(Math.random() * 4) | 0], s: Math.random() < 0.3 ? 2 : 1 }),
  },
  rainbow: {
    rate: 34, side: false,
    make: (p) => Object.assign(p, { vx: 0, vy: 60, life: 0.9 }),
  },
  hearts: {
    rate: 5, side: false,
    make: (p) => Object.assign(p, { vx: (Math.random() - 0.5) * 30, vy: 30 + Math.random() * 20, life: 1.5, c: Math.random() < 0.5 ? '#ff7ac8' : '#ff4a6a' }),
  },
};

export class TrailFx {
  constructor() {
    this.style = 'none';
    this.ps = [];
    this.acc = [0, 0, 0, 0, 0];
    this.t = 0;
  }

  setStyle(id) {
    if (id === this.style) return;
    this.style = trailById(id).id;
    this.clear();
  }

  clear() {
    this.ps = [];
    this.acc = [0, 0, 0, 0, 0];
  }

  /**
   * Emit from this frame's sources, move every particle and draw them.
   * sources: [{ i (nozzle index, 2 = core), x, y }] where the flames end.
   */
  step(c, dt, sources = []) {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const S = STYLES[this.style];
    if (S) for (const s of sources) {
      const core = s.i === 2;
      if (!core && !S.side) continue;
      this.acc[s.i] += dt * S.rate * (core ? 1 : 0.5);
      while (this.acc[s.i] >= 1) {
        this.acc[s.i] -= 1;
        const p = S.make({ x: s.x + (core ? 0 : (Math.random() - 0.5) * 2), y: s.y, seed: Math.random() * 10 });
        p.max = p.life;
        this.ps.push(p);
      }
    }
    this.ps = this.ps.filter((p) => (p.life -= dt) > 0);
    for (const p of this.ps) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this.draw(c, p);
    }
  }

  draw(c, p) {
    const f = 1 - p.life / p.max; // 0 new .. 1 gone
    const x = Math.round(p.x), y = Math.round(p.y);
    switch (this.style) {
      case 'sparkle': {
        if (((this.t * 14 + p.seed) | 0) % 3 === 0) return; // twinkle
        c.fillStyle = p.c;
        c.fillRect(x, y, 1, 1);
        if (p.big && f < 0.6) { c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3); }
        return;
      }
      case 'stardust': {
        c.globalAlpha = Math.min(1, p.life / 0.5);
        c.fillStyle = p.c;
        c.fillRect(Math.round(p.x + Math.sin(this.t * 4 + p.seed) * 1.5), y, p.s, p.s);
        c.globalAlpha = 1;
        return;
      }
      case 'rainbow': {
        // A ribbon of 1-px stripes that narrows and wiggles as it falls away
        const n = f < 0.5 ? 6 : f < 0.8 ? 4 : 2;
        const x0 = x - n / 2 + Math.round(Math.sin(p.y / 7 + this.t * 3) * f * 2);
        const skip = (6 - n) / 2;
        for (let k = 0; k < n; k++) {
          c.fillStyle = RAINBOW[k + skip];
          c.fillRect(x0 + k, y, 1, 2);
        }
        return;
      }
      case 'hearts': {
        c.globalAlpha = Math.min(1, p.life / 0.4);
        c.fillStyle = p.c;
        const hx = Math.round(p.x + Math.sin(this.t * 3 + p.seed) * 2) - 2;
        HEART.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'x') c.fillRect(hx + i, y + j, 1, 1); }));
        c.fillStyle = '#ffffff';
        c.fillRect(hx + 1, y + 1, 1, 1);
        c.globalAlpha = 1;
        return;
      }
    }
  }
}

/** A still picture of a trail for the hangar's buttons (16x20 pixels, as a data URL). */
const iconCache = new Map();
export function trailIconURL(id, scale = 1) {
  const k = id + scale;
  if (iconCache.has(k)) return iconCache.get(k);
  const b = new Buf(16, 20);
  // A small flame at the top, then the trail below it
  ['.yyy.', '.ywy.', '..y..'].forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') b.set(5 + x, y, ch === 'w' ? '#ffffff' : '#ffb040'); }));
  if (id === 'none') {
    for (let y = 4; y < 9; y++) b.set(7, y, '#ffd84a');
    b.set(7, 10, '#ff8040');
  } else if (id === 'sparkle') {
    for (const [x, y, c] of [[7, 5, 0], [4, 9, 1], [10, 11, 2], [6, 14, 0], [11, 17, 1], [3, 17, 2]]) b.set(x, y, SPARKLE[c]);
    for (const [x, y] of [[7, 5], [6, 14]]) { b.set(x - 1, y, '#fff4a0'); b.set(x + 1, y, '#fff4a0'); b.set(x, y - 1, '#fff4a0'); b.set(x, y + 1, '#fff4a0'); }
  } else if (id === 'stardust') {
    for (const [x, y, c, s] of [[7, 5, 0, 2], [5, 9, 1, 1], [9, 10, 2, 2], [6, 13, 3, 1], [10, 15, 0, 1], [4, 16, 2, 2], [8, 18, 1, 1]])
      for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) b.set(x + i, y + j, DUST[c]);
  } else if (id === 'rainbow') {
    for (let y = 4; y < 20; y++) {
      const n = y < 11 ? 6 : y < 16 ? 4 : 2, sk = (6 - n) / 2, x0 = 8 - n / 2 + Math.round(Math.sin(y / 3) * (y / 12));
      for (let i = 0; i < n; i++) b.set(x0 + i, y, RAINBOW[i + sk]);
    }
  } else if (id === 'hearts') {
    for (const [x, y, c] of [[5, 5, '#ff7ac8'], [8, 12, '#ff4a6a'], [3, 14, '#ff7ac8']]) {
      HEART.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'x') b.set(x + i, y + j, c); }));
      b.set(x + 1, y + 1, '#ffffff');
    }
  }
  const url = scaledURL(b, scale);
  iconCache.set(k, url);
  return url;
}
