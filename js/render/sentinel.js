// Sentinel: on the pad, an ordinary sci-fi rocket: red nose cone, white body with a porthole, navy tail, a pod on each
// side. In space it does not let its pods go: it turns into a giant robot. The robot's chest is already inside: the upper
// body of the rocket is only a shell round it, with a round cutout through which the robot's blue chest gem shows (that is
// the porthole). Below the belt the tail is the robot's legs, in one piece. The pods ride up to become arms, the shell splits
// in two and falls away, the tail splits into two legs, the nose cone opens like a fairing into two spiked shoulder guards
// over a horned head, fists punch out of the pods' engines and the eyes light.
//
// Everything is drawn from one number, k (0 = rocket, 1 = robot), so the game can show any moment of the change. The
// drawing tools come from rockets.js (kit), which also builds the rocket for the pad and its close-up from frame(0). The
// two halves of the shell, once they come off, are pieces of their own that the scene draws flying away (pieces(k)).
// Nothing on the pad, the home screen or in the hangar shows the robot: the first flight to space is the surprise.
import { bayer, cropBuf, toU32 } from './pixel.js';

const clamp = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => a + (b - a) * t;
/** 0..1 as k goes from a to b, eased at both ends. */
const stage = (k, a, b) => { const v = clamp((k - a) / (b - a)); return v * v * (3 - 2 * v); };

// The change takes longer than other rockets' separations, and its last part is the robot holding still, revealed
const SECS = 3.6, HOLD = 0.82;

// When each stage of the change happens, as [from, to] in the robot's own progress (0..1 over the first HOLD of the separation)
const T_OUT = [0.02, 0.14]; // the pods let go and slide outward, as if they were about to fall away
const T_UP = [0.12, 0.36]; // ...then ride up to the shoulders instead, the upper arms telescoping out
const T_SHELL = [0.34, 0.9]; // the shell splits in two and falls away (it is one piece until the start of this)
const T_LEGS = [0.34, 0.58]; // the tail splits into two legs, which step apart; the middle engine pulls in
const T_NOSE = [0.5, 0.76]; // the nose cone opens into shoulder guards; the head rises
const T_BELL = [0.6, 0.7]; // the pods' engine bells pull in
const T_FIST = [0.68, 0.82]; // fists punch out; the horns grow; the chest plate flips
const T_EYES = [0.86, 0.94]; // the eyes and the chest gem light

/** What the scene does as the change goes on: [progress, effect, x, y] on the rocket's grid (see Scene.drawUnfold). */
const CUES = [
  [0.03, 'puff', 9, 50], [0.03, 'puff', 29, 50],
  [T_SHELL[0], 'clank', 11, 30], [T_SHELL[0], 'clank', 27, 30], // the latches let go
  [T_SHELL[0], 'puff', 19, 58], // the tail splits
  [0.5, 'spark', 19, 6],
  [0.7, 'clank', 5, 46], [0.7, 'clank', 33, 46],
  [0.88, 'reveal', 19, 9],
];

const HEAD = [
  '....YY....',
  '....YY....',
  '...WYYw...',
  '..WWYYww..',
  '.WWWRRwww.',
  'WWWWWwwwww',
  'WNKKKKKKnw',
  'WNEEKKEEnw',
  'WNKEKKEKnw',
  'WNNSSssnnw',
  '.NNSSssnn.',
  '..NSSssn..',
  '...KKKK...',
  '...KKKK...',
  '...KKKK...',
];
// Horn designs, drawn for the left side (the right is its mirror): rows from 2 above the top of the helmet (y = -2) downward, each
// 14 columns for x = 6..19, '#' where there is horn. The horn grows from its root (the bottom row) to its tip as the robot arms itself.
const HORN_DESIGNS = {
  current: [ // thin, curved out and up, with a hooked tip
    '..............', '..#...........', '..#...........', '..##..........', '..##..........', '..###.........', '...###........', '....####......', '......##......',
  ],
  bull: [ // bull horns: out from the temples, up, and the tip turns in
    '....#.........', '...##.........', '...##.........', '...##.........', '...###........', '....###.......', '.....#####....', '......####....',
  ],
  blades: [ // straight swept-back blades at 45 degrees, like a V-crest
    '.##...........', '.###..........', '..###.........', '...###........', '....###.......', '.....###......', '......####....', '.......###....',
  ],
  lyre: [ // thick horns out from the temples then up like a lyre, tips pointed
    '..#...........', '..##..........', '..###.........', '..###.........', '..####........', '..#######.....', '....#######...', '......####....',
  ],
  tusks: [ // chunky crescents hugging the helmet, tips turning in
    '......#.......', '.....##.......', '....###.......', '...###........', '...###........', '...####.......', '....#####.....', '......####....',
  ],
  fins: [ // chunky blunt-ended fins swept up and out, like a V-fin
    '..###.........', '..####........', '...####.......', '....####......', '.....####.....', '......####....', '.......###....', '........##....',
  ],
  brow: [ // a gold brow plate across the helmet with a short chunky horn at each end
    '........#.....', '........##....', '........###...', '.......####...', '......########', '.......#######',
  ],
};
export const HORN_STYLES = Object.keys(HORN_DESIGNS);
let hornStyle = 'lyre';
/** Choose the horn design the next robot is drawn with (for the preview page). */
export const setHornStyle = (id) => { if (HORN_DESIGNS[id]) hornStyle = id; };
/** A design as [[dy, [x, ...]], ...], root first. */
const hornRows = (id) => HORN_DESIGNS[id].map((row, i) => [i - 2, [...row].flatMap((ch, c) => (ch === '#' ? [6 + c] : []))]).filter(([, xs]) => xs.length).reverse();

const CONE_H = 17;
const coneW = (y) => (y < 2 ? 2 : Math.min(16, 2 + 14 * Math.pow((y - 1) / 15, 0.75)));

// Where things sit on the grid (the same in the rocket and in the robot)
const WY = 25; // the window, which is the robot's chest gem
const SHELL_Y0 = 19, SHELL_Y1 = 38; // the shell runs from under the collar to the belt
const HOLE = 3.9; // the radius of the cutout in the shell

export function sentinel(kit, T, paint) {
  const { nb, lathe, disc, poly, area, touch, outline, W } = kit;
  const o = T('#12121e');
  const Rd = (paint || ['#7a1420', '#b82030', '#e83c3c', '#ff8070']).map(T);
  const Wt = ['#8c92a8', '#c8ccd8', '#eef0f4', '#ffffff'].map(T);
  const Nv = ['#141a3c', '#22306a', '#3a50a0', '#6a88d8'].map(T);
  const Yl = ['#a86a10', '#e0a020', '#ffd040', '#fff0a0'].map(T);
  const K = ['#101018', '#1c1e2a', '#2e3040', '#4a4e60'].map(T);
  const G = ['#4e5268', '#7c8098', '#aeb2c4', '#e0e2ea'].map(T);
  const E = ['#2a2c38', '#4a4e60', '#7a7e94', '#a8acbe'].map(T);
  const glass = T('#6adcff'), glint = T('#ffffff');
  // Polished gold and the lights are not tinted and take no outline: they shine by themselves
  const Hn = ['#d89818', '#ffd648', '#fff6b0'];
  const eye = '#fff46a', gem = '#7af4ff', gemHi = '#f0ffff';
  const keep = [...Hn, eye, gem, gemHi];
  const boot = [Rd[0], Rd[0], Rd[1], Rd[2]]; // the rocket's skirt, the robot's boots
  const band = [K[1], K[1], K[2], K[3]];

  /** Clear a round hole in a buffer. */
  const punch = (b, cx, cy, r) => {
    const S = kit.scale();
    for (let Y = Math.max(0, Math.floor((cy - r) * S)); Y <= Math.min(b.h - 1, Math.ceil((cy + r) * S)); Y++)
      for (let X = Math.max(0, Math.floor((cx - r) * S)); X <= Math.min(b.w - 1, Math.ceil((cx + r) * S)); X++)
        if (((X + 0.5) / S - cx) ** 2 + ((Y + 0.5) / S - cy) ** 2 <= r * r) b.u32[Y * b.w + X] = 0;
  };

  /** Soften the outline round the window (after outlining): a pale grey rim instead of the hull's black, so it does not read as a second black band. */
  const softRim = (b) => {
    const S = kit.scale(), oc = toU32(o), rim = toU32(Wt[0]);
    for (let Y = Math.max(0, Math.floor((WY - HOLE - 2) * S)); Y <= Math.min(b.h - 1, Math.ceil((WY + HOLE + 2) * S)); Y++)
      for (let X = Math.max(0, Math.floor((19 - HOLE - 2) * S)); X <= Math.min(b.w - 1, Math.ceil((19 + HOLE + 2) * S)); X++)
        if (b.u32[Y * b.w + X] === oc && Math.hypot((X + 0.5) / S - 19, (Y + 0.5) / S - WY) <= HOLE + 1.6 / S) b.u32[Y * b.w + X] = rim;
  };

  /**
   * The shell: the white upper body of the rocket, with a round cutout for the window. side = 0 draws it whole; -1 and 1
   * just its left or right half, which are what fall away.
   */
  const shell = (b, side) => {
    lathe(b, 19, SHELL_Y0, SHELL_Y1 - SHELL_Y0, () => 16, (r, n) => {
      if (side && (side < 0) !== (n < 0)) return null;
      return Wt;
    });
    punch(b, 19, WY, HOLE);
    if (kit.closeup() && side === 0) {
      const sh = kit.shifter(Wt, Nv, K, Yl, Rd);
      kit.seams(b, sh, 0, W, [30], [Wt]);
      kit.rivets(b, sh, 0, W, [20, 36.4]);
    }
  };

  /**
   * One half (d = -1 left, 1 right) of the nose cone, shaded as the round cone it is part of. Its hinge, the outer corner
   * of its base, sits at (hx, hy); it is turned by ang about it (opening outward) and drawn sy times as long. Opened (open
   * = 0..1), the half on the dark side catches the light on what was its inside.
   */
  const petal = (b, d, hx, hy, ang, sy, open) => {
    const S = kit.scale(), ca = Math.cos(ang), sa = -d * Math.sin(ang);
    const pvx = 19 + d * 8, pvy = CONE_H;
    const gold = [Hn[0], Hn[0], Hn[1], Hn[2]];
    for (let Y = Math.max(0, Math.floor((hy - 20) * S)); Y < Math.min(b.h, Math.ceil((hy + 10) * S)); Y++)
      for (let X = Math.max(0, Math.floor((hx - 20) * S)); X < Math.min(b.w, Math.ceil((hx + 20) * S)); X++) {
        const dx = (X + 0.5) / S - hx, dy = (Y + 0.5) / S - hy;
        const lx = pvx + dx * ca - dy * sa, ly = pvy + (dx * sa + dy * ca) / sy;
        if (ly < 0 || ly >= CONE_H) continue;
        const hw = S === 1 ? Math.max(1, Math.round(coneW(Math.floor(ly)) / 2)) : coneW(ly) / 2;
        const n = (lx - 19) / hw;
        if (d < 0 ? n < -1 || n >= 0 : n < 0 || n >= 1) continue;
        const m = d > 0 ? mix(n, -n * 0.7, open) : n;
        const light = Math.max(0, -m * 0.55 + Math.sqrt(Math.max(0, 1 - m * m)) * 0.84);
        const q = Math.max(0, Math.min(3, Math.floor(light * 3.2 + (bayer(X, Y) - 0.5) * (S === 1 ? 0.8 : 0.5))));
        if (ly < 2 && open > 0.25) continue; // the gold tip stays with the rocket
        b.px(X, Y, (ly < 2 ? gold : Rd)[q]);
      }
  };

  /** The rocket (u = 0), the robot (u = 1) or any moment in between, outlined, on the 38x74 grid. The shell is not in it once it comes off. */
  const frame = (u) => {
    const k = Math.min(1, u / HOLD);
    const S1 = kit.scale() === 1, CU = kit.closeup();
    const R = (v) => (S1 ? Math.round(v) : v);
    // A round section from row ya down to row yb
    const seg = (b, cx, ya, yb, wf, rf) => { ya = R(ya); yb = R(yb); if (yb > ya) lathe(b, cx, ya, yb - ya, wf, rf); };
    const kOut = stage(k, ...T_OUT), kUp = stage(k, ...T_UP), kL = stage(k, ...T_LEGS), kN = stage(k, ...T_NOSE);
    const kBell = stage(k, ...T_BELL), kF = stage(k, ...T_FIST), kE = stage(k, ...T_EYES);
    const layers = []; // back to front; each takes its own outline
    const layer = () => { const b = nb(); layers.push(b); return b; };

    const back = layer(), legL = layer(), legR = layer(), head = layer(), core = layer();
    const cover = k < T_SHELL[0] ? layer() : null; // the shell, still in one piece, over the robot (and under the pods' braces)

    // ---- the tail, which is the legs: one tube on the pad, which splits in two
    const yT = 41, yK = 48, yS = 50, yF = 64, yB = 67;
    const dL = R(mix(4, 5.5, kL)); // how far each leg's centre is from the middle
    const wL = mix(8, 6.5, kL); // a leg's width: half the tail's to begin with, so the tube splits cleanly
    // The hips, behind the legs: red, coming to a point between them
    poly(back, [[13, 39], [25, 39], [25, 43], [20, 48.5], [18, 48.5], [13, 43]], Rd[1]);
    poly(back, [[13, 39], [19, 39], [19, 48.5], [18, 48.5], [13, 43]], Rd[2]);
    // The middle engine, under the hips, pulls in as the tail splits
    const hb = (72 - yB) * (1 - kL);
    if (hb >= 1) seg(back, 19, yB, yB + hb, (r) => (r < 2 ? 2 : 4), (r) => (r < 1 ? G : E));
    // A leg, or the whole tail at first: thigh, knee guard, shin and boot, w wide (the knee and boot a little more once it is a leg)
    const leg = (b, cx, w) => {
      const x = kL > 0 ? 1 : 0;
      seg(b, cx, yT, yK, () => w, () => Wt);
      seg(b, cx, yK, yS, () => w + x, () => Yl);
      seg(b, cx, yS, yF, () => w, () => Nv);
      seg(b, cx, yF, yB, () => w + x, () => boot);
      if (CU) {
        const sh = kit.shifter(Wt, Nv, Yl, E, G, Rd);
        kit.seams(b, sh, 0, W, [45], [Wt]);
        kit.rivets(b, sh, 0, W, [42, 63.4]);
        kit.frost(b, T, sh, 0, 51, W, 59, 27 + cx, [Nv], 0.62);
        kit.stringers(b, sh, 0, 64, W, 67, 0.8);
      }
    };
    const engine = (b, cx) => {
      seg(b, cx, yB, 72, (r) => (r < 1 ? 4 : 5), (r) => (r < 1 ? G : E));
      if (CU) kit.ribs(b, kit.shifter(E, G), cx, 67, 72);
    };
    if (kL <= 0) { leg(legL, 19, 16); engine(legL, 15); engine(legL, 23); }
    else for (const [b, d] of [[legL, -1], [legR, 1]]) { leg(b, 19 + d * dL, wL); engine(b, 19 + d * dL); }

    // ---- the body: collar, chest, waist and belt
    const yc0 = mix(17, 16, kN), yc1 = mix(19, 18, kN);
    const yW = 35, yB0 = 38, yB1 = 41;
    const chestRows = R(yW) - R(yc1);
    seg(core, 19, yc1, yW, (r) => (r < 9 ? 16 : 16 - (6 * (r - 8)) / Math.max(1, chestRows - 9)), () => Wt);
    seg(core, 19, yW, yB0, () => 10, (r) => (r % 2 ? K : band)); // a ribbed waist
    seg(core, 19, yB0, yB1, () => 16, (r) => (r % 2 ? K : band)); // the dark band round the rocket's middle is the robot's belt
    seg(core, 19, yc0, yc1, () => mix(16, 10, kN), () => Yl);
    if (!cover) { core.set(18, R(yB0), Yl[2]); core.set(19, R(yB0), Yl[1]); } // belt buckle, which the pad's rocket does not have
    // The chest plate: a red V that slides open from the middle
    const top = R(yc1);
    if (kF > 0) touch(core, 11, top, 27, R(yW), (gx, gy, X, Y) => {
      const ax = Math.abs(gx - 19), yy = gy - (WY - 5);
      if (ax > 8.5 * kF || gy < top + 1 || yy > 14.6 - ax * 1.7 || yy < 9.2 - ax * 1.8) return null;
      if (yy < 10.4 - ax * 1.8) return Yl[gx < 19 ? 2 : 1]; // gold trim along its inner edge
      return Rd[gx < 19 ? 2 : 1];
    });
    // The window: the gem on the robot's chest, which the shell's cutout frames
    const lit = kE > 0.5;
    disc(core, 19, WY, 4.2, Yl[1]);
    disc(core, 19, WY, 3.2, lit ? gem : glass);
    if (S1) { core.set(17, WY - 2, lit ? gemHi : glint); core.set(17, WY - 1, lit ? gemHi : glint); core.set(16, WY - 1, lit ? gemHi : glint); }
    else area(core, 16.2, WY - 2.4, 17.4, WY - 0.6, (gx, gy) => (Math.hypot(gx - 19, gy - WY) < 3.1 ? glint : null));

    // ---- the head, rising out of the collar as the nose cone opens
    if (kN > 0) {
      const hy = 2 + R(mix(7, 0, stage(kN, 0, 0.7)));
      const dim = T('#4a4212');
      head.map(HEAD, { W: Wt[3], w: Wt[1], N: Nv[2], n: Nv[1], K: K[0], E: lit ? eye : dim, S: G[3], s: G[1], Y: Hn[1], R: Rd[2] }, 14, hy);
      head.set(18, hy, Hn[2]); head.set(18, hy + 1, Hn[2]); head.set(19, hy + 4, Rd[1]);
      // The horns grow from the helmet, root first; lit on their outer edge, dark underneath
      const design = hornRows(hornStyle), rows = Math.round(kF * design.length);
      const has = new Set(design.flatMap(([y, xs]) => xs.map((x) => y * 100 + x)));
      design.slice(0, rows).forEach(([y, xs]) => xs.forEach((x) => {
        const col = !has.has(y * 100 + x - 1) ? Hn[2] : !has.has((y + 1) * 100 + x) ? Hn[0] : Hn[1];
        head.set(x, hy + y, col);
        head.set(W - 1 - x, hy + y, col);
      }));
    }

    // ---- the shell, still whole: the rocket's body
    if (cover) shell(cover, 0);

    // ---- the pods, which become the arms
    for (const d of [-1, 1]) {
      const b = layer();
      const cx = 19 + d * R(mix(12, 14, kOut));
      const yCap = mix(36, 18, kUp), capRows = R(mix(7, 5, kUp)), yCapB = R(yCap) + capRows;
      const yArm = mix(43, 30, kUp), yCuff = mix(57, 40, kUp), yEnd = mix(64, 45, kUp);
      const armRows = R(yCuff) - R(yArm);
      if (R(yArm) > yCapB) seg(b, cx, yCapB - 1, yArm + 1, () => 6, () => E); // the upper arm, telescoping out
      seg(b, cx, yCap, yCapB, (r) => 6 * Math.pow((r + 1) / capRows, mix(0.7, 0.3, kUp)), (r) => (r < 2 ? Rd : Nv)); // the pod's nose, which rounds off into the shoulder
      seg(b, cx, yArm, yCuff, (r) => mix(6, 6 + (2 * r) / Math.max(1, armRows - 1), kUp), (r) => (r >= 2 && r < 4 ? Rd : Wt)); // forearm
      seg(b, cx, yCuff, yEnd, () => mix(6, 8, kUp), () => Nv); // cuff
      // The pod's engine: a dark skirt and a bell, which pulls in; then the fist punches out
      const hs = 7 * (1 - kBell);
      if (hs >= 1) {
        seg(b, cx, yEnd, yEnd + Math.min(2, hs), () => mix(6, 8, kUp), () => K);
        if (hs > 2) seg(b, cx, yEnd + 2, yEnd + hs, (r) => (r < 3 ? 4 : 6), (r) => (r < 1 ? G : E));
      }
      const hf = 5 * kF;
      if (hf >= 1) seg(b, cx, yEnd, yEnd + hf, (r) => (r >= 4 ? 4 : 6), (r) => (r < 1 ? K : Rd));
      // On the pad, two braces hold each pod to the body
      if (k <= 0) for (const y of [47, 60]) {
        if (!kit.fine()) { for (const x of d < 0 ? [9, 10] : [27, 28]) { b.set(x, y, K[3]); b.set(x, y + 1, K[1]); } continue; }
        area(b, d < 0 ? 9.4 : 26.6, y, d < 0 ? 11.4 : 28.6, y + 1.8, (gx, gy) => (gy < y + 0.5 ? G[3] : gy < y + 1.2 ? G[2] : G[0]));
      }
      if (CU) {
        const sh = kit.shifter(Wt, Nv, K, E, G, Rd);
        kit.seams(b, sh, 0, W, [50], [Wt]);
        kit.rivets(b, sh, 0, W, [43.7, 56.4]);
        kit.frost(b, T, sh, 0, 47, W, 57, 5 + cx, [Wt], 0.64);
        kit.ribs(b, sh, cx, 67, 71);
      }
    }

    // ---- the nose cone, which opens into the shoulder guards
    if (kN <= 0) { petal(core, -1, 11, CONE_H, 0, 1, 0); petal(core, 1, 27, CONE_H, 0, 1, 0); }
    else for (const d of [-1, 1]) petal(layer(), d, 19 + d * mix(8, 7.5, kN), mix(CONE_H, 23, kN), kN * 1.36, mix(1, 0.7, kN), kN);

    if (CU) {
      const sh = kit.shifter(Wt, Nv, K, E, G, Rd, Yl);
      kit.pilot(core, 19, WY, 3.2, T('#4aa8d8'), glint);
      kit.bolts(core, 19, WY, 3.7, 8, 0.26, Yl[3]);
      // A hatch on the nose cone
      if (kit.fine()) touch(core, 14.4, 11, 17.2, 14.6, (gx, gy, X, Y, v) => (sh.in(v, Rd) && (gx < 14.7 || gx > 16.9 || gy < 11.3 || gy > 14.3) ? sh(v, -1) : null));
    }

    for (const b of layers) outline(b, o, keep);
    if (cover) softRim(cover);
    const out = nb();
    for (const b of layers) out.blit(b, 0, 0);
    return out;
  };

  // The two halves of the shell, built the first time they come off
  let halves = null;
  /**
   * The pieces that have left the rocket by now: [{ part, key, dx, dy, ang }], part being a cropped sprite ({ buf, ox, oy }) that
   * is drawn at its place on the grid plus (dx, dy), turned by ang. Nothing until the shell lets go; then the two halves swing
   * apart and tumble away, outward and down.
   */
  const pieces = (u) => {
    const k = Math.min(1, u / HOLD);
    if (k < T_SHELL[0]) return [];
    if (!halves) halves = [-1, 1].map((d) => { const b = nb(); shell(b, d); outline(b, o, keep); softRim(b); return cropBuf(b); });
    const q = clamp((k - T_SHELL[0]) / (T_SHELL[1] - T_SHELL[0]));
    return halves.map((part, i) => {
      const d = i ? 1 : -1;
      return { part, key: 'shell' + i, dx: d * (q * 9 + q * q * 56), dy: q * 4 + q * q * 240, ang: d * q * q * 1.5 };
    });
  };

  const PAD = [{ x: 7, y: 71, w: 4 }, { x: 15, y: 72, w: 3 }, { x: 19, y: 72, w: 4 }, { x: 23, y: 72, w: 3 }, { x: 31, y: 71, w: 4 }];
  /** Where the engines are at progress u: the pods' and the middle one go out early on (null once they have), the feet burn on. */
  const nozzlesAt = (u) => {
    const k = Math.min(1, u / HOLD);
    const d = Math.round(mix(4, 5.5, stage(k, ...T_LEGS))), out = Math.round(mix(12, 14, stage(k, ...T_OUT)));
    return [
      k < 0.12 ? { x: 19 - out, y: 71, w: 4 } : null,
      { x: 19 - d, y: 72, w: mix(3, 5, k) },
      k < T_LEGS[0] ? PAD[2] : null,
      { x: 19 + d, y: 72, w: mix(3, 5, k) },
      k < 0.12 ? { x: 19 + out, y: 71, w: 4 } : null,
    ];
  };

  return {
    parts: [nb(), nb(), frame(0), nb(), nb()],
    nozzles: PAD,
    spaceNozzles: nozzlesAt(1),
    sep: 'unfold',
    unfold: { frame, pieces, nozzlesAt, cues: CUES.map(([p, ...c]) => [p * HOLD, ...c]), banner: 'ROBOT\nMODE!', secs: SECS },
    glow: [gemHi, eye, Rd[3]],
    o,
    keep,
  };
}
