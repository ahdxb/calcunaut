// Exercise types, missions (levels) and the question picker.

const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lcm = (a, b) => (a / gcd(a, b)) * b;
const swap = (a, b) => (Math.random() < 0.5 ? [a, b] : [b, a]);

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/**
 * Each type: label, sym (short tag), t = expected seconds to answer (drives timers), gen() -> { text, answer }.
 * Text uses the real × and ÷ signs. A '?' in the text marks the missing number (7 + ? = 10);
 * without one, the missing number is the result and the screen adds "= ?".
 * gen() may also return its own t when some questions of a type are harder than others;
 * the type's t is then their average, used for the countdown.
 */
export const TYPES = {
  // Laika: mid-year Grade 1 (French CP, around February). Facts to know by heart get t = 4,
  // the rest (still worked out with a strategy at that age) get t = 6.
  add10: {
    label: 'Additions up to 10', sym: '+10', t: 4,
    gen() { const s = R(2, 10); const a = R(1, s - 1); return { text: `${a} + ${s - a}`, answer: s }; },
  },
  bond10: {
    label: 'Number bonds to 10', sym: '=10', t: 4,
    gen() {
      const a = R(1, 9), b = 10 - a;
      return pick([
        { text: `${a} + ? = 10`, answer: b },
        { text: `? + ${b} = 10`, answer: a },
        { text: `10 − ${a}`, answer: b },
      ]);
    },
  },
  double: {
    label: 'Doubles up to 10 + 10', sym: 'x2', t: 4,
    gen() { const n = R(1, 10); return { text: `${n} + ${n}`, answer: 2 * n }; },
  },
  cross10: {
    label: 'Additions crossing 10', sym: '+>10', t: 6,
    gen() {
      for (;;) {
        const a = R(2, 9), b = R(2, 9);
        if (a + b > 10) return { text: `${a} + ${b}`, answer: a + b };
      }
    },
  },
  sub10: {
    label: 'Subtractions up to 10', sym: '−10', t: 6,
    gen() { const a = R(3, 10); const b = R(1, a - 1); return { text: `${a} − ${b}`, answer: a - b }; },
  },
  steps: {
    label: 'Steps of 1, 2 and 10', sym: '±', t: 6,
    gen() {
      if (Math.random() < 1 / 3) { // ±10 on numbers up to 69
        if (Math.random() < 0.5) { const n = R(10, 59); return { text: `${n} + 10`, answer: n + 10 }; }
        const n = R(20, 69);
        return { text: `${n} − 10`, answer: n - 10 };
      }
      const d = R(1, 2);
      const up = Math.random() < 0.5;
      let n;
      if (Math.random() < 0.5) { // crossing a ten (39 + 1, 40 − 2): the skill being learned
        const ten = 10 * R(2, 5);
        n = up ? R(ten - d, ten - 1) : R(ten, ten + d - 1);
      } else { // staying inside the ten (46 + 2)
        do { n = R(11, 57); } while (Math.floor(n / 10) !== Math.floor((up ? n + d : n - d) / 10));
      }
      return up ? { text: `${n} + ${d}`, answer: n + d } : { text: `${n} − ${d}`, answer: n - d };
    },
  },
  // No longer asked; kept so older flights still show in the progress screen.
  add20: {
    label: 'Additions up to 20', sym: '+20', t: 5,
    gen() { const s = R(11, 20); const a = R(Math.max(2, s - 12), Math.min(12, s - 2)); return { text: `${a} + ${s - a}`, answer: s }; },
  },
  // Gagarin: end of Grade 1 (end of French CP). Facts to 20 are expected by heart in both directions.
  sub20: {
    label: 'Subtractions up to 20', sym: '−20', t: 5,
    gen() {
      if (Math.random() < 0.75) { // crossing the ten: 13 − 5
        const a = R(11, 18), b = R(a - 9, 9);
        return { text: `${a} − ${b}`, answer: a - b };
      }
      const a = R(13, 19), b = R(1, a - 10); // staying above ten: 17 − 3
      return { text: `${a} − ${b}`, answer: a - b };
    },
  },
  miss20: {
    label: 'Missing numbers up to 20', sym: '?20', t: 5,
    gen() {
      for (;;) {
        const a = R(2, 9), b = R(2, 9), s = a + b;
        if (s < 11) continue;
        return pick([
          { text: `${a} + ? = ${s}`, answer: b },
          { text: `? + ${b} = ${s}`, answer: a },
          { text: `${s} = ${a} + ?`, answer: b },
        ]);
      }
    },
  },
  halves: {
    label: 'Halves up to 20', sym: '/2', t: 4,
    gen() { const n = 2 * R(2, 10); return { text: `HALF OF ${n}`, answer: n / 2 }; },
  },
  tens: {
    label: 'Adding and taking away tens', sym: '±10s', t: 5,
    gen() {
      const r = Math.random();
      if (r < 0.4) { // 45 + 20
        const n = R(11, 79), T = 10 * R(2, Math.floor((99 - n) / 10));
        return { text: `${n} + ${T}`, answer: n + T };
      }
      if (r < 0.7) { // 78 − 40
        const n = R(31, 99), T = 10 * R(2, Math.floor(n / 10) - 1); // leaves at least 10
        return { text: `${n} − ${T}`, answer: n - T };
      }
      if (Math.random() < 0.5) { // 40 + 30
        const a = R(1, 8), b = R(1, 9 - a);
        return { text: `${10 * a} + ${10 * b}`, answer: 10 * (a + b) };
      }
      const a = R(2, 9), b = R(1, a - 1); // 90 − 50
      return { text: `${10 * a} − ${10 * b}`, answer: 10 * (a - b) };
    },
  },
  next10: {
    label: 'Up to the next ten', sym: '>10', t: 5,
    gen() {
      let n;
      do { n = R(11, 99); } while (n % 10 === 0);
      const up = 10 * Math.ceil(n / 10);
      return { text: `${n} + ? = ${up}`, answer: up - n };
    },
  },
  add100: {
    label: 'Additions up to 100', sym: '+100', t: 7.5,
    gen() {
      const r = Math.random();
      if (r < 0.45) { // no carry: 34 + 23
        const ta = R(1, 7), tb = R(1, 8 - ta), ua = R(0, 8), ub = R(1, 9 - ua); // not 45 + 30: that's a tens question
        const [a, b] = swap(10 * ta + ua, 10 * tb + ub);
        return { text: `${a} + ${b}`, answer: a + b, t: 7 };
      }
      if (r < 0.75) { // two digits + one digit, crossing a ten: 47 + 5
        const ua = R(2, 9), a = 10 * R(1, 8) + ua, b = R(10 - ua, 9);
        return { text: `${a} + ${b}`, answer: a + b, t: 7 };
      }
      const ta = R(1, 7), tb = R(1, 8 - ta), ua = R(1, 9), ub = R(10 - ua, 9); // with a carry: 27 + 15
      const [a, b] = swap(10 * ta + ua, 10 * tb + ub);
      return { text: `${a} + ${b}`, answer: a + b, t: 9 };
    },
  },
  repeat: {
    label: 'Repeated additions', sym: 'n+n+n', t: 7,
    gen() {
      const n = pick([2, 3, 4, 5, 6, 10]);
      const k = n === 10 ? 3 : R(3, 4);
      return { text: Array(k).fill(n).join(' + '), answer: n * k };
    },
  },
  mul10: {
    label: 'Multiplications up to 10', sym: '×10', t: 5,
    gen() { const [a, b] = swap(R(2, 10), R(2, 10)); return { text: `${a} × ${b}`, answer: a * b }; },
  },
  sub100: {
    label: 'Subtractions up to 100', sym: '−100', t: 8,
    gen() { const a = R(25, 100); const b = R(6, a - 4); return { text: `${a} − ${b}`, answer: a - b }; },
  },
  add1000: {
    label: 'Additions up to 1000', sym: '+1000', t: 10,
    gen() { const s = R(150, 1000); const a = R(40, s - 30); return { text: `${a} + ${s - a}`, answer: s }; },
  },
  mul20: {
    label: 'Multiplications up to 20', sym: '×20', t: 9,
    gen() { const [a, b] = swap(R(11, 20), R(2, 20)); return { text: `${a} × ${b}`, answer: a * b }; },
  },
  div100: {
    label: 'Divisions up to 100', sym: '÷100', t: 7,
    gen() { const b = R(2, 12); const q = R(2, Math.min(20, Math.floor(100 / b))); return { text: `${b * q} ÷ ${b}`, answer: q }; },
  },
  gcd: {
    label: 'Greatest common divisor up to 100', sym: 'GCD', t: 12,
    gen() {
      for (;;) {
        const g = R(2, 25);
        const m = Math.floor(100 / g);
        if (m < 2) continue;
        const x = R(1, m), y = R(1, m);
        if (x === y || gcd(x, y) !== 1) continue;
        if ((x === 1 || y === 1) && Math.random() < 0.7) continue; // keep the trivial "divides" case rare
        return { text: `GCD(${g * x}, ${g * y})`, answer: g };
      }
    },
  },
  lcm: {
    label: 'Least common multiple up to 100', sym: 'LCM', t: 12,
    gen() {
      for (;;) {
        const a = R(2, 30), b = R(2, 30);
        if (a === b) continue;
        const l = lcm(a, b);
        if (l > 100) continue;
        if (l === Math.max(a, b) && Math.random() < 0.75) continue; // mostly non-trivial
        if (l === a * b && a * b > 60 && Math.random() < 0.5) continue;
        return { text: `LCM(${a}, ${b})`, answer: l };
      }
    },
  },
};

// weights: how often each of the mission's own types comes up (default 1 each).
// slack: countdown seconds per expected answer time, for the five boosters.
// thrust: multiplier on altitude gained per correct answer during flight (default 1).
// flightSlack: during flight, answering slower than flightSlack × t on average makes the rocket fall
//   (default TUNING.flightDecaySlack in js/game.js).
// music: soundtrack style; uses tracks like 'flight-calm' from js/music.js where they exist.
export const LEVELS = [
  {
    id: 'laika', name: 'Laika', diff: 'Very easy', icon: 'dog', music: 'calm',
    types: ['add10', 'bond10', 'double', 'cross10', 'sub10', 'steps'],
    weights: { add10: 3, bond10: 2, double: 1, cross10: 2, sub10: 2, steps: 2 },
    // Average t is 5 s, so a 50 s countdown. Flight only climbs for a child who knows the facts
    // to 10 by heart: counting on fingers (about 6 s a fact, 9 s otherwise) stalls.
    slack: 2.0, flightSlack: 1.5,
  },
  {
    id: 'gagarin', name: 'Yuri Gagarin', diff: 'Easy', icon: 'helmet',
    types: ['sub20', 'miss20', 'halves', 'tens', 'next10', 'add100', 'repeat'],
    weights: { sub20: 3, miss20: 2, halves: 1, tens: 2, next10: 2, add100: 3, repeat: 1 },
    // Average t is 5.4 s with Laika's questions mixed in, so a 45 s countdown. Laika's easier
    // questions make a third of the mix, so the flight is stricter than Laika's to stall a child
    // who still counts facts to 20 on fingers.
    slack: 1.7, flightSlack: 1.3,
  },
  { id: 'armstrong', name: 'Neil Armstrong', diff: 'Hard', types: ['mul10', 'sub100'], icon: 'moon', slack: 1.5 },
  { id: 'musk', name: 'James Kirk', diff: 'Very hard', types: ['add1000', 'mul20'], icon: 'mars', slack: 1.3 }, // id kept from its old name: saved scores and the world board use it
  { id: 'quill', name: 'Peter Quill', diff: 'Nightmare', types: ['div100', 'gcd', 'lcm'], icon: 'tape', slack: 1.15 },
];

export const levelIndex = (id) => Math.max(0, LEVELS.findIndex((l) => l.id === id));

/**
 * All types for a mission (its own plus every easier one), with weights favouring the chosen mission.
 * Each mission gets a share (4 for the chosen one, 2 for the one below, 1 for the others), split between
 * its types by its own weights, so a mission with many types doesn't crowd out the others.
 */
export function typeWeights(levelId) {
  const L = levelIndex(levelId);
  const out = [];
  LEVELS.forEach((lv, i) => {
    if (i > L) return;
    const share = i === L ? 4 : i === L - 1 ? 2 : 1;
    const own = lv.types.map((t) => lv.weights?.[t] ?? 1);
    const sum = own.reduce((s, w) => s + w, 0);
    lv.types.forEach((t, k) => out.push({ type: t, w: (share * own[k]) / sum }));
  });
  return out;
}

/** Average expected answer time for the mission's weighted mix. */
export function expectedTime(levelId) {
  const ws = typeWeights(levelId);
  const tot = ws.reduce((s, x) => s + x.w, 0);
  return ws.reduce((s, x) => s + x.w * TYPES[x.type].t, 0) / tot;
}

/**
 * Countdown length. Harder missions get less slack per question, so the countdown is relatively
 * quicker, even though their questions take longer to solve.
 */
export function countdownSeconds(levelId) {
  const lv = LEVELS[levelIndex(levelId)];
  return Math.round((5 * expectedTime(levelId) * lv.slack) / 5) * 5;
}

export class QuestionPicker {
  constructor(levelId) {
    this.weights = typeWeights(levelId);
    this.total = this.weights.reduce((s, x) => s + x.w, 0);
    this.recent = [];
  }
  next() {
    for (let tries = 0; tries < 20; tries++) {
      let r = Math.random() * this.total;
      let type = this.weights[0].type;
      for (const x of this.weights) { if ((r -= x.w) < 0) { type = x.type; break; } }
      const q = TYPES[type].gen();
      if (this.recent.includes(q.text)) continue;
      this.recent.push(q.text);
      if (this.recent.length > 8) this.recent.shift();
      return { ...q, type, t: q.t ?? TYPES[type].t };
    }
    const type = this.weights[0].type;
    const q = TYPES[type].gen();
    return { ...q, type, t: q.t ?? TYPES[type].t };
  }
}
