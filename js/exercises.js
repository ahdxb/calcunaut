// Exercise types, missions (levels) and the question picker.

const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lcm = (a, b) => (a / gcd(a, b)) * b;
const swap = (a, b) => (Math.random() < 0.5 ? [a, b] : [b, a]);

/**
 * Each type: label, sym (short tag), t = expected seconds to answer (drives timers), gen() -> { text, answer }.
 * Text uses the real × and ÷ signs.
 */
export const TYPES = {
  add10: {
    label: 'Additions up to 10', sym: '+10', t: 4,
    gen() { const s = R(3, 10); const a = R(1, s - 1); return { text: `${a} + ${s - a}`, answer: s }; },
  },
  add20: {
    label: 'Additions up to 20', sym: '+20', t: 5,
    gen() { const s = R(11, 20); const a = R(Math.max(2, s - 12), Math.min(12, s - 2)); return { text: `${a} + ${s - a}`, answer: s }; },
  },
  add100: {
    label: 'Additions up to 100', sym: '+100', t: 7,
    gen() { const s = R(25, 100); const a = R(11, s - 6); return { text: `${a} + ${s - a}`, answer: s }; },
  },
  sub20: {
    label: 'Subtractions up to 20', sym: '−20', t: 5,
    gen() { const a = R(6, 20); const b = R(1, a - 1); return { text: `${a} − ${b}`, answer: a - b }; },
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

// thrust: multiplier on altitude gained per correct answer during flight (default 1).
// music: soundtrack style; uses tracks like 'flight-calm' from js/music.js where they exist.
export const LEVELS = [
  { id: 'laika', name: 'Laika', diff: 'Easy', types: ['add10', 'add20'], icon: 'dog', slack: 2.0, thrust: 1.25, music: 'calm' },
  { id: 'gagarin', name: 'Yuri Gagarin', diff: 'Medium', types: ['add100', 'sub20'], icon: 'helmet', slack: 1.7 },
  { id: 'armstrong', name: 'Neil Armstrong', diff: 'Hard', types: ['mul10', 'sub100'], icon: 'moon', slack: 1.5 },
  { id: 'musk', name: 'James Kirk', diff: 'Very hard', types: ['add1000', 'mul20'], icon: 'mars', slack: 1.3 }, // id kept from its old name: saved scores and the world board use it
  { id: 'quill', name: 'Peter Quill', diff: 'Nightmare', types: ['div100', 'gcd', 'lcm'], icon: 'tape', slack: 1.15 },
];

export const levelIndex = (id) => Math.max(0, LEVELS.findIndex((l) => l.id === id));

/** All types for a mission (its own plus every easier one), with weights favouring the chosen mission. */
export function typeWeights(levelId) {
  const L = levelIndex(levelId);
  const out = [];
  LEVELS.forEach((lv, i) => {
    if (i > L) return;
    const w = i === L ? 4 : i === L - 1 ? 2 : 1;
    lv.types.forEach((t) => out.push({ type: t, w }));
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
      return { ...q, type, t: TYPES[type].t };
    }
    const type = this.weights[0].type;
    return { ...TYPES[type].gen(), type, t: TYPES[type].t };
  }
}
