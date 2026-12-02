// Little scenes on the ground of the home screen, one at a time, every few seconds: an astronaut strolling
// out to wave at the rocket, the crew van picking someone up, a rabbit hopping past, a mole popping up.
import { Buf, makeCanvas, lerpHex } from './pixel.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const R = Math.random;

const FIRST = [3, 6]; // seconds on the home screen before the first scene
const GAP = [5, 12]; // seconds between scenes
const KINDS = ['stroll', 'van', 'rabbit', 'mole'];

// Astronaut, facing right; rows 7-8 are swapped for the walking frames, and an arm is added to wave
const SPACEMAN = [
  '..hhh...',
  '.hhvvv..',
  '.hhvvg..',
  '..hhh...',
  '.bssss..',
  '.bsfss..',
  '..sdss..',
  '..s..s..',
  '..k..k..',
];
const STRIDE = [
  ['.s...s..', 'k....k..'],
  ['...ss...', '...kk...'],
];
const WAVES = [[[6, 3], [7, 2], [7, 1]], [[6, 3], [6, 2], [6, 1]]];

const VAN = [
  '.rrrrrrrrrrrr....',
  'rwwwwwwwwwwwwr...',
  'rwwwwwwwwwwwwwr..',
  'rwggwggwggwggwgr.',
  'rwggwggwggwggwggr',
  'rwwwwwwwwwwwwwwwr',
  'rsssssssssssssssr',
  'rwwwwwwwwwwwwwwwh',
  'rrkkkrrrrrrrkkkrr',
  '..kKk.......kKk..',
  '...k.........k...',
];

// Rabbit, facing right
const BUNNY_SIT = [
  '......e.e.',
  '......e.e.',
  '.....hhhh.',
  '....bhhkhn',
  '.tbbbbbhh.',
  '..bbbbbbb.',
  '...ff..ff.',
];
const BUNNY_TWITCH = ['.......e.e', '......e.e.'];
const BUNNY_HOP = [
  '..........',
  '.....ee...',
  '......eehh',
  '.tbbbbbhkn',
  'fbbbbbbbh.',
  'f.....ff..',
  '..........',
];

const MOLE = ['.mmm.', 'mmmmm', 'mEmEm', 'cmpmc', 'mmmmm'];
const MOLE_EYES = { mid: 'mEmEm', left: 'EmEmm', right: 'mmEmE', shut: 'mmmmm' };
const MOUND = ['..ddd..', '.ddDdd.', 'dddDddd'];

/** A canvas mirrored left to right. */
function flipped(cv) {
  const f = makeCanvas(cv.width, cv.height), x = f.getContext('2d');
  x.scale(-1, 1);
  x.drawImage(cv, -cv.width, 0);
  return f;
}

function sprite(rows, colors) {
  const b = new Buf(rows[0].length, rows.length);
  b.map(rows, colors);
  return b;
}

/** Both facings of a sprite: [right, left]. */
const pair = (buf) => { const cv = buf.canvas; return [cv, flipped(cv)]; };

export class GroundLife {
  constructor(scene) {
    this.s = scene;
    this.ev = null;
    this.next = null;
    this.last = null;
    this.prints = []; // rabbit tracks in the snow
    this.bits = []; // flying dirt
    this.build();
  }

  /** Sprites in the current palette's light: shaded at dusk and darker still at night. Lamps and lights stay bright. */
  build() {
    const { P } = this.s;
    const [to, k] = { day: ['#000000', 0], dusk: ['#3a2050', 0.15], night: ['#0c0e2a', 0.28] }[P.key] || ['#000000', 0];
    const t = (hex) => (k ? lerpHex(hex, to, k) : hex);
    this.tint = t;
    const snowy = this.s.season.snow;

    // An orange launch-day suit: it shows up on grass, snow and at night
    const suit = { h: t('#f4f4fa'), v: t('#2a3a6a'), g: '#9ad8ff', s: t('#ff8a3a'), d: t('#c85a2a'), b: t('#d8d8e4'), f: t('#3a6ab0'), k: t('#4a4a5e') };
    this.man = [SPACEMAN, [...SPACEMAN.slice(0, 7), ...STRIDE[0]], [...SPACEMAN.slice(0, 7), ...STRIDE[1]]].map((rows) => pair(sprite(rows, suit)));
    this.wave = WAVES.map((arm) => {
      const b = sprite(SPACEMAN, suit);
      for (const [x, y] of arm) b.set(x, y, suit.s);
      return pair(b);
    });
    this.van = pair(sprite(VAN, {
      r: t('#9aa0b8'), w: t('#eef0f6'), g: P.windowLit ? '#ffd86a' : t('#5a7898'), s: t('#e8673e'),
      h: '#fff6c8', k: t('#2a2a38'), K: t('#9a9aae'),
    }));
    const fur = { e: t('#a8805c'), h: t('#c8a07a'), b: t('#b48a64'), k: t('#2a1a1a'), n: t('#ff9ab0'), t: t('#ffffff'), f: t('#e8d8c0') };
    this.bunny = {
      sit: pair(sprite(BUNNY_SIT, fur)),
      twitch: pair(sprite([...BUNNY_TWITCH, ...BUNNY_SIT.slice(2)], fur)),
      hop: pair(sprite(BUNNY_HOP, fur)),
    };
    const moleCols = { m: t('#6a5a6a'), E: t('#14101c'), p: t('#ff8ab0'), c: t('#f0a8b0') };
    this.mole = Object.fromEntries(Object.entries(MOLE_EYES).map(([k2, eyes]) => [k2, sprite([MOLE[0], MOLE[1], eyes, ...MOLE.slice(3)], moleCols).canvas]));
    const dirt = [t('#8a5a3a'), t('#6a4430'), t('#a87050')]; // fresh earth, even through snow
    this.dirt = dirt;
    this.mound = sprite(MOUND, { d: dirt[0], D: dirt[1] }).canvas;
    this.printCol = snowy ? lerpHex(P.snow[3], '#3a4a6a', 0.3) : null;
    this.doorLit = P.windowLit ? '#fff2b0' : t('#fff8e0');
  }

  /** Off the home screen: stop whatever is playing and start the clock again next time. */
  reset() {
    this.ev = null;
    this.next = null;
    this.prints = [];
    this.bits = [];
  }

  /** Start a scene now (kind = one of KINDS, or a random one). */
  play(kind, t = performance.now()) {
    if (!kind) {
      const pool = KINDS.filter((k) => k !== this.last);
      kind = pool[(R() * pool.length) | 0];
    }
    this.last = kind;
    const { W } = this.s, dir = R() < 0.5 ? 1 : -1;
    this.ev = { kind, t0: t, dir, x: dir > 0 ? -12 : W + 2, hops: 3 + ((R() * 4) | 0), sits: 0, y: 17 + ((R() * 4) | 0) };
    if (kind === 'mole') this.ev.x = 10 + Math.round(R() * (W - 24));
  }

  draw(c, t) {
    const dt = this.s.dt;
    if (this.next === null) this.next = t + (FIRST[0] + R() * (FIRST[1] - FIRST[0])) * 1000;
    if (!this.ev && t >= this.next) this.play(null, t);
    this.drawPrints(c, t);
    if (this.ev && this['draw_' + this.ev.kind](c, t, (t - this.ev.t0) / 1000, dt) === false) {
      this.ev = null;
      this.next = t + (GAP[0] + R() * (GAP[1] - GAP[0])) * 1000;
    }
    this.drawBits(c, dt);
  }

  // ------------------------------------------------------------ astronaut

  /** Where an astronaut is `age` s into a walk through `pts` ([x, footY, pause s]...) at `speed` px/s. */
  walk(pts, age, speed = 12) {
    let t = age;
    for (let i = 0; i < pts.length; i++) {
      const [x, y, wait = 0] = pts[i];
      if (t < wait) return { x, y, moving: false, face: 0, i };
      t -= wait;
      const n = pts[i + 1];
      if (!n) return null;
      const d = Math.hypot(n[0] - x, n[1] - y), dur = d / speed;
      if (t < dur) {
        const k = t / dur;
        return { x: x + (n[0] - x) * k, y: y + (n[1] - y) * k, moving: true, face: Math.sign(n[0] - x), i };
      }
      t -= dur;
    }
    return null;
  }

  drawMan(c, x, footY, face, t, moving, wave = -1) {
    const f = face < 0 ? 1 : 0;
    const set = wave >= 0 ? this.wave[wave] : this.man[moving ? 1 + (((t / 160) | 0) % 2) : 0];
    c.drawImage(set[f], Math.round(x) - 4, Math.round(footY) - 8);
  }

  /** The mission control door, lit while it is open. */
  openDoor(c) {
    const gy = this.s.groundY;
    c.fillStyle = this.doorLit;
    c.fillRect(28, gy - 2, 4, 7);
  }

  draw_stroll(c, t, age) {
    const gy = this.s.groundY, door = 30, road = gy + 12, spot = this.s.padCx - 40;
    const pts = [[door, gy + 5, 0.6], [door, road], [spot, road, 0], [spot, road, 2.6], [door, road], [door, gy + 5, 0.5], [door, gy + 5]];
    const p = this.walk(pts, age);
    if (!p) return false;
    if (p.i === 0 || p.i >= 5) this.openDoor(c);
    // At the end of the road: turn to the rocket and wave
    if (p.i === 3 && !p.moving) {
      const k = age - (0.6 + (road - gy - 5) / 12 + (spot - door) / 12);
      const wave = k > 0.3 && k < 2.3 ? ((k * 5) | 0) % 2 : -1;
      this.drawMan(c, p.x, p.y, 1, t, false, wave);
      return;
    }
    this.drawMan(c, p.x, p.y, p.moving ? p.face : p.i >= 4 ? -1 : 1, t, p.moving);
  }

  // ------------------------------------------------------------ crew van

  draw_van(c, t, age) {
    const gy = this.s.groundY, stop = 22, top = gy + 3;
    const IN = 1.8, WAIT = 0.6, OUT = 2.4;
    const boardAt = IN + WAIT, leaveAt = boardAt + 2.2;
    if (age > leaveAt + OUT) return false;
    let x, moving = true;
    if (age < IN) x = -20 + (stop + 20) * (1 - (1 - age / IN) ** 2);
    else if (age < leaveAt) { x = stop; moving = false; }
    else x = stop - (stop + 20) * ((age - leaveAt) / OUT) ** 2;
    // The astronaut steps out of the door and down behind the van
    if (age > boardAt && age < leaveAt) {
      const p = this.walk([[30, gy + 5, 0.5], [30, gy + 11]], age - boardAt);
      this.openDoor(c);
      if (p) this.drawMan(c, p.x, p.y, 1, t, p.moving);
    }
    const night = this.s.P.key === 'night';
    if (night && age < IN) { // headlights
      c.fillStyle = 'rgba(255,240,190,0.18)';
      for (let i = 1; i < 16; i++) c.fillRect(Math.round(x) + 16 + i, top + 7 - (i >> 2), 1, 1 + (i >> 1));
    }
    c.drawImage(this.van[0], Math.round(x), top);
    if (moving && ((t / 250) | 0) % 2) { // amber light on the roof
      c.fillStyle = '#ffb020';
      c.fillRect(Math.round(x) + 5, top - 1, 2, 1);
    }
    if (age >= leaveAt) { // reversing lights
      c.fillStyle = '#ffffff';
      c.fillRect(Math.round(x), top + 7, 1, 1);
    }
  }

  // ------------------------------------------------------------ rabbit

  draw_rabbit(c, t, age, dt) {
    const o = this.ev, { W } = this.s, gy = this.s.groundY;
    const HOP = 0.3, LEN = 9;
    const footY = gy + o.y;
    o.mode ||= 'hop';
    o.k = (o.k || 0) + dt;
    let lift = 0, pose = 'sit';
    if (o.mode === 'hop') {
      const p = o.k / HOP;
      if (p >= 1) {
        o.x += LEN * o.dir;
        o.k = 0;
        if (this.printCol) this.prints.push({ x: Math.round(o.x) + (o.dir > 0 ? 6 : 3), y: footY, t });
        if (o.x < -14 || o.x > W + 4) return false;
        if (--o.hops <= 0 && o.sits < 2 && o.x > 10 && o.x < W - 20) { o.mode = 'sit'; o.wait = 0.8 + R() * 1.4; o.sits++; }
        else if (o.hops <= 0) o.hops = 2 + ((R() * 4) | 0);
      } else {
        pose = 'hop';
        lift = Math.sin(Math.PI * p) * 4;
      }
    } else if (o.k > o.wait) {
      o.mode = 'hop'; o.k = 0; o.hops = 3 + ((R() * 4) | 0);
      if (R() < 0.25) o.dir = -o.dir; // changes its mind
    } else if (((o.k * 4) | 0) % 3 === 1) pose = 'twitch';
    const p = pose === 'hop' ? clamp(o.k / HOP) : 0;
    const x = o.x + LEN * o.dir * ease(p);
    c.drawImage(this.bunny[pose][o.dir > 0 ? 0 : 1], Math.round(x), Math.round(footY - 6 - lift));
  }

  drawPrints(c, t) {
    if (!this.prints.length) return;
    this.prints = this.prints.filter((p) => t - p.t < 9000);
    c.fillStyle = this.printCol;
    for (const p of this.prints) {
      c.globalAlpha = 1 - (t - p.t) / 9000;
      c.fillRect(p.x, p.y, 1, 1);
      c.fillRect(p.x + 2, p.y, 1, 1);
    }
    c.globalAlpha = 1;
  }

  // ------------------------------------------------------------ mole

  draw_mole(c, t, age) {
    const o = this.ev, footY = this.s.groundY + o.y, x = o.x;
    if (age > 7.5) return false;
    // The mound heaps up, the mole comes out, has a look round and ducks back down
    const heap = clamp(age / 0.5);
    if (age < 0.6 && R() < 0.5) this.dig(x + 3, footY - 2);
    let rise = 0;
    if (age > 0.6 && age < 3.9) rise = Math.min(1, (age - 0.6) / 0.3, (3.9 - age) / 0.25);
    if (rise > 0) {
      const look = age < 1.4 ? 'mid' : age < 2 ? 'left' : age < 2.6 ? 'right' : age > 3.05 && age < 3.2 ? 'shut' : 'mid';
      c.save();
      c.beginPath();
      c.rect(x - 2, footY - 12, 11, 11);
      c.clip();
      c.drawImage(this.mole[look], x + 1, Math.round(footY - 1 - 5 * ease(rise)));
      c.restore();
    }
    if (age > 3.9 && age < 4.1 && R() < 0.5) this.dig(x + 3, footY - 2);
    c.globalAlpha = clamp((7.5 - age) / 1.5);
    const h = Math.ceil(heap * 3);
    c.drawImage(this.mound, 0, 3 - h, 7, h, x, footY - h + 1, 7, h);
    c.globalAlpha = 1;
  }

  dig(x, y) {
    this.bits.push({ x, y, vx: (R() - 0.5) * 30, vy: -20 - R() * 25, life: 0.6, c: this.dirt[(R() * 3) | 0], y0: y + 2 });
  }

  drawBits(c, dt) {
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0 && b.y <= b.y0);
    for (const b of this.bits) {
      b.vy += 120 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      c.fillStyle = b.c;
      c.fillRect(Math.round(b.x), Math.round(b.y), 1, 1);
    }
  }
}
