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
  // Tereshkova: end of Grade 2 (end of French CE1). Times tables are expected by heart both ways.
  mul10: {
    label: 'Times tables', sym: '×10', t: 5,
    gen() { const [a, b] = swap(R(2, 10), R(2, 10)); return { text: `${a} × ${b}`, answer: a * b }; },
  },
  mulback: {
    label: 'Times tables backwards', sym: '?×', t: 6,
    gen() {
      const a = R(2, 10), b = R(2, 10), p = a * b;
      return pick([
        { text: `${p} = ${a} × ?`, answer: b },
        { text: `${a} × ? = ${p}`, answer: b },
        { text: `? × ${b} = ${p}`, answer: a },
      ]);
    },
  },
  pm9: {
    label: 'Adding 9, 19, 29 and taking 9, 19', sym: '±9', t: 6,
    gen() {
      if (Math.random() < 0.65) { const k = pick([9, 9, 19, 29]); const n = R(11, 99 - k); return { text: `${n} + ${k}`, answer: n + k }; }
      const k = pick([9, 9, 19]); const n = R(k + 11, 99);
      return { text: `${n} − ${k}`, answer: n - k };
    },
  },
  hundreds: {
    label: 'Adding and taking away tens and hundreds', sym: '±100s', t: 6,
    gen() {
      const r = Math.random();
      if (r < 0.25) { const n = R(101, 899), H = 100 * R(1, Math.floor((999 - n) / 100)); return { text: `${n} + ${H}`, answer: n + H }; }
      if (r < 0.5) { const n = R(200, 999), H = 100 * R(1, Math.floor(n / 100) - 1); return { text: `${n} − ${H}`, answer: n - H }; }
      if (r < 0.75) { const n = R(101, 980), T = 10 * R(1, Math.min(9, Math.floor((999 - n) / 10))); return { text: `${n} + ${T}`, answer: n + T }; }
      const n = R(120, 999), T = 10 * R(1, Math.min(9, Math.floor((n - 100) / 10)));
      return { text: `${n} − ${T}`, answer: n - T };
    },
  },
  sub100: {
    label: 'Subtractions up to 100', sym: '−100', t: 7,
    gen() {
      if (Math.random() < 0.6) { // two digits − one digit, breaking a ten: 52 − 8
        const u = R(0, 7), a = 10 * R(2, 9) + u, b = R(u + 1, 9);
        return { text: `${a} − ${b}`, answer: a - b };
      }
      const ta = R(2, 9), ua = R(1, 9), tb = R(1, ta - 1), ub = R(0, ua); // no borrowing: 68 − 23
      return { text: `${10 * ta + ua} − ${10 * tb + ub}`, answer: 10 * (ta - tb) + ua - ub };
    },
  },
  half200: {
    label: 'Halves up to 200', sym: '/2', t: 6,
    gen() { const n = 2 * (Math.random() < 0.7 ? R(11, 60) : R(61, 100)); return { text: `HALF OF ${n}`, answer: n / 2 }; },
  },
  times10: {
    label: 'Times 10', sym: '×10', t: 4,
    gen() { const [a, b] = swap(R(2, 99), 10); return { text: `${a} × ${b}`, answer: a * b }; },
  },
  teenx: {
    label: 'Teens times a digit', sym: '1n×', t: 9,
    gen() { const [a, b] = swap(R(11, 19), R(2, 9)); return { text: `${a} × ${b}`, answer: a * b }; },
  },
  next100: {
    label: 'Up to the next hundred', sym: '>100', t: 7,
    gen() {
      const r = Math.random();
      let n;
      if (r < 0.5) do { n = 10 * R(11, 99); } while (n % 100 === 0); // 640
      else if (r < 0.8) n = 10 * R(10, 99) + 5; // 375
      else do { n = R(101, 999); } while (n % 10 === 0); // 683, 999
      const up = 100 * Math.ceil(n / 100);
      return { text: `${n} + ? = ${up}`, answer: up - n };
    },
  },

  // Armstrong: a good Grade 5 student (French CM2).
  div100: {
    label: 'Divisions in the times tables', sym: '÷', t: 5,
    gen() { const b = R(2, 10), q = R(2, 10); return { text: `${b * q} ÷ ${b}`, answer: q }; },
  },
  mul2d1: {
    label: 'Two digits × one digit', sym: 'nn×n', t: 10,
    gen() {
      let a;
      do { a = R(12, 99); } while (a % 10 === 0);
      const [x, y] = swap(a, R(3, 9));
      return { text: `${x} × ${y}`, answer: a * (x === a ? y : x) };
    },
  },
  pow10: {
    label: '× and ÷ by 10, 100, 1000', sym: '×10ⁿ', t: 5,
    gen() {
      const k = pick([10, 100, 1000]), n = k === 10 ? R(12, 999) : R(2, 99);
      if (Math.random() < 0.5) { const [a, b] = swap(n, k); return { text: `${a} × ${b}`, answer: n * k }; }
      return { text: `${n * k} ÷ ${k}`, answer: n };
    },
  },
  pm1000: {
    label: 'Adding and subtracting up to 1000', sym: '±1000', t: 8,
    gen() {
      const r = Math.random();
      if (r < 0.25) { // 68 + 57
        const a = 10 * R(1, 9) + R(1, 9), ua = a % 10, b = 10 * R(1, 9) + R(10 - ua, 9);
        return { text: `${a} + ${b}`, answer: a + b };
      }
      if (r < 0.5) { // 83 − 47
        for (;;) { const a = R(31, 99), b = R(12, a - 10); if (a % 10 < b % 10) return { text: `${a} − ${b}`, answer: a - b }; }
      }
      if (r < 0.75) { const a = R(101, 899), b = R(12, 99); return { text: `${a} + ${b}`, answer: a + b }; } // 345 + 78
      const a = R(150, 999), b = R(12, 99); // 512 − 36
      return { text: `${a} − ${b}`, answer: a - b };
    },
  },
  fracof: {
    label: 'Fractions of a number', sym: 'a/b', t: 7,
    gen() {
      const den = pick([2, 3, 4, 5, 10]), num = R(1, den - 1), m = R(2, Math.floor(100 / den));
      return { text: `${num}/${den} OF ${den * m}`, answer: num * m };
    },
  },
  percent: {
    label: 'Simple percentages', sym: '%', t: 7,
    gen() {
      const p = pick([10, 25, 50, 75]);
      const n = p === 10 ? 10 * R(2, 50) : p === 50 ? 2 * R(10, 100) : 4 * R(5, 50);
      return { text: `${p}% OF ${n}`, answer: (p * n) / 100 };
    },
  },
  halfdbl: {
    label: 'Halves and doubles of big numbers', sym: '×2÷2', t: 6,
    gen() {
      if (Math.random() < 0.5) { const n = 2 * R(51, 499); return { text: `HALF OF ${n}`, answer: n / 2 }; }
      const n = R(120, 499);
      return { text: `DOUBLE ${n}`, answer: 2 * n };
    },
  },
  x5x25: {
    label: 'Times 5, 25 and 50', sym: '×25', t: 8,
    gen() {
      const k = pick([5, 25, 50]);
      const n = k === 5 ? R(12, 99) : k === 25 ? (Math.random() < 0.7 ? 4 * R(2, 10) : R(5, 40)) : R(4, 60);
      const [a, b] = swap(n, k);
      return { text: `${a} × ${b}`, answer: n * k };
    },
  },
  dec: {
    label: 'Decimals with whole answers', sym: '0.5', t: 7,
    gen() {
      const r = Math.random();
      if (r < 0.4) { // 3.5 + 4.5, 1.25 + 0.75
        const [f, g] = pick([['5', '5'], ['25', '75'], ['75', '25'], ['2', '8'], ['4', '6'], ['1', '9']]);
        const a = R(0, 9), b = R(0, 9);
        return { text: `${a}.${f} + ${b}.${g}`, answer: a + b + 1 };
      }
      if (r < 0.8) {
        if (Math.random() < 0.7) { const a = R(0, 9), k = 2 * R(1, 5); return { text: `${a}.5 × ${k}`, answer: ((2 * a + 1) * k) / 2 }; } // 2.5 × 4
        const k = 4 * R(1, 6);
        return { text: `0.25 × ${k}`, answer: k / 4 };
      }
      const f = pick(['5', '25', '75', '2']), a = R(2, 9), b = R(0, a - 1); // 7.5 − 2.5
      return { text: `${a}.${f} − ${b}.${f}`, answer: a - b };
    },
  },

  // Kirk: a very good Grade 9 student (French 3e). Answers are never negative: the keypad has no minus.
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
  mul2d2e: {
    label: 'Two digits × two digits, friendly', sym: 'nn×nn', t: 14,
    gen() {
      const a = Math.random() < 0.6 ? R(12, 19) : pick([21, 29, 31, 39, 41, 49, 51]);
      let b;
      do { b = R(12, 49); } while (b % 10 === 0);
      const [x, y] = swap(a, b);
      return { text: `${x} × ${y}`, answer: a * b };
    },
  },
  squares: {
    label: 'Squares up to 25²', sym: 'n²', t: 7,
    gen() { const n = Math.random() < 0.7 ? R(11, 25) : R(4, 10); return { text: `${n}²`, answer: n * n }; },
  },
  roots: {
    label: 'Square roots up to 625', sym: '√', t: 7,
    gen() { const n = Math.random() < 0.7 ? R(11, 25) : R(4, 10); return { text: `ROOT OF ${n * n}`, answer: n }; },
  },
  powers: {
    label: 'Powers', sym: 'n^k', t: 6,
    gen() {
      const [b, e] = pick([[2, R(3, 10)], [2, R(3, 10)], [3, R(2, 5)], [4, R(2, 4)], [5, R(2, 4)], [10, R(2, 4)]]);
      return { text: `${b}^${e}`, answer: b ** e };
    },
  },
  neg: {
    label: 'Negative numbers', sym: '−n', t: 6,
    gen() {
      const r = Math.random();
      if (r < 0.25) { const a = R(2, 20), b = R(a + 1, a + 20); return { text: `−${a} + ${b}`, answer: b - a }; }
      if (r < 0.45) { const a = R(2, 15), b = R(a + 1, 25), c = R(b - a, 30); return { text: `${a} − ${b} + ${c}`, answer: a - b + c }; }
      if (r < 0.65) { const a = R(2, 12), b = R(2, 12); return { text: `(−${a}) × (−${b})`, answer: a * b }; }
      if (r < 0.8) { const a = R(2, 9), q = R(2, 12); return { text: `(−${a * q}) ÷ (−${a})`, answer: q }; }
      const a = R(2, 20), b = R(a + 1, 30);
      return { text: `−${a} − (−${b})`, answer: b - a };
    },
  },
  eq: {
    label: 'Equations', sym: 'x=', t: 10,
    gen() {
      const x = R(2, 12), a = R(2, 9), r = Math.random();
      if (r < 0.4) { const b = R(1, 30); return { text: `${a} × ? + ${b} = ${a * x + b}`, answer: x }; }
      if (r < 0.7) { const b = R(1, a * x - 1); return { text: `${a} × ? − ${b} = ${a * x - b}`, answer: x }; }
      const c = a * x + R(1, 30);
      return { text: `${c} − ${a} × ? = ${c - a * x}`, answer: x };
    },
  },
  order: {
    label: 'Order of operations', sym: '()', t: 9,
    gen() {
      const r = Math.random();
      if (r < 0.25) { const a = R(2, 30), b = R(2, 9), c = R(2, 9); return { text: `${a} + ${b} × ${c}`, answer: a + b * c }; }
      if (r < 0.45) { const b = R(2, 9), c = R(2, 9), a = R(b * c, b * c + 40); return { text: `${a} − ${b} × ${c}`, answer: a - b * c }; }
      if (r < 0.7) { const a = R(2, 9), b = R(3, 20), c = R(1, b - 1); return { text: `${a} × (${b} − ${c})`, answer: a * (b - c) }; }
      const c = R(2, 9), q = R(2, 12), tot = c * q, a = R(1, tot - 1);
      return { text: `(${a} + ${tot - a}) ÷ ${c}`, answer: q };
    },
  },
  pct2: {
    label: 'Percentages', sym: '%%', t: 9,
    gen() {
      const p = pick([5, 15, 20, 30, 40, 60, 80]);
      const step = 100 / gcd(p, 100);
      const n = step * R(Math.ceil(40 / step), Math.floor(500 / step));
      return { text: `${p}% OF ${n}`, answer: (p * n) / 100 };
    },
  },

  // Ripley: an adult who is very good at mental calculation.
  mul2d2: {
    label: 'Two digits × two digits', sym: 'nn×nn', t: 20,
    gen() {
      const g = () => { let n; do { n = R(13, 99); } while (n % 10 === 0 || n % 11 === 0); return n; };
      const a = g(), b = g();
      return { text: `${a} × ${b}`, answer: a * b };
    },
  },
  mul3d1: {
    label: 'Three digits × one digit', sym: 'nnn×n', t: 15,
    gen() {
      let a;
      do { a = R(102, 999); } while (a % 10 === 0);
      const b = R(3, 9);
      const [x, y] = swap(a, b);
      return { text: `${x} × ${y}`, answer: a * b };
    },
  },
  sq2d: {
    label: 'Squares of two-digit numbers', sym: 'nn²', t: 12,
    gen() { let n; do { n = R(26, 99); } while (n % 10 === 0); return { text: `${n}²`, answer: n * n }; },
  },
  root4: {
    label: 'Square roots up to 10000', sym: '√nnnn', t: 12,
    gen() { let n; do { n = R(26, 99); } while (n % 10 === 0); return { text: `ROOT OF ${n * n}`, answer: n }; },
  },
  div4d1: {
    label: 'Four digits ÷ one digit', sym: 'nnnn÷n', t: 15,
    gen() { const b = R(3, 9), q = R(Math.ceil(1000 / b), Math.floor(9999 / b)); return { text: `${b * q} ÷ ${b}`, answer: q }; },
  },
  pm3d: {
    label: 'Three digits + and − three digits', sym: '±nnn', t: 10,
    gen() {
      if (Math.random() < 0.5) { const a = R(123, 989), b = R(123, 989); return { text: `${a} + ${b}`, answer: a + b }; }
      const a = R(400, 1500), b = R(123, a - 100);
      return { text: `${a} − ${b}`, answer: a - b };
    },
  },
  pct3: {
    label: 'Tricky percentages', sym: '%%%', t: 12,
    gen() {
      const p = pick(['12.5', '37.5', '15', '35', '45', '65', '85']);
      const step = p.includes('.') ? 8 : 20;
      const n = step * R(Math.ceil(80 / step), Math.floor(1000 / step));
      return { text: `${p}% OF ${n}`, answer: (Number(p) * n) / 100 };
    },
  },
  chain: {
    label: 'Chained operations', sym: 'a×b−c', t: 15,
    gen() {
      const r = Math.random();
      if (r < 0.35) { const a = R(11, 29), b = R(3, 9), c = R(11, a * b - 1); return { text: `${a} × ${b} − ${c}`, answer: a * b - c }; }
      if (r < 0.6) {
        for (;;) { const a = R(11, 99), b = R(2, 9), c = R(3, 9); if ((a * b) % c === 0 && c !== b) return { text: `${a} × ${b} ÷ ${c}`, answer: (a * b) / c }; }
      }
      if (r < 0.8) { const a = R(11, 49), b = R(11, 49), c = R(3, 9); return { text: `(${a} + ${b}) × ${c}`, answer: (a + b) * c }; }
      const a = R(3, 9), b = R(11, 29), c = R(3, 9), d = R(11, 29);
      return { text: `${a} × ${b} + ${c} × ${d}`, answer: a * b + c * d };
    },
  },
  cubes: {
    label: 'Cubes up to 12³', sym: 'n³', t: 8,
    gen() { const n = R(3, 12); return { text: `${n}³`, answer: n ** 3 }; },
  },

  // No longer asked; kept so older flights still show in the progress screen.
  add20: {
    label: 'Additions up to 20', sym: '+20', t: 5,
    gen() { const s = R(11, 20); const a = R(Math.max(2, s - 12), Math.min(12, s - 2)); return { text: `${a} + ${s - a}`, answer: s }; },
  },
  add1000: {
    label: 'Additions up to 1000', sym: '+1000', t: 10,
    gen() { const s = R(150, 1000); const a = R(40, s - 30); return { text: `${a} + ${s - a}`, answer: s }; },
  },
  mul20: {
    label: 'Multiplications up to 20', sym: '×20', t: 9,
    gen() { const [a, b] = swap(R(11, 20), R(2, 20)); return { text: `${a} × ${b}`, answer: a * b }; },
  },
};

// weights: how often each of the mission's own types comes up (default 1 each).
// slack: countdown seconds per expected answer time, for the five boosters.
// thrust: multiplier on altitude gained per correct answer during flight (default 1).
// flightSlack: during flight, answering slower than flightSlack × t on average makes the rocket fall
//   (default TUNING.flightDecaySlack in js/game.js).
// short: name for the in-game header when the full name doesn't fit.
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
  {
    id: 'tereshkova', name: 'Valentina Tereshkova', short: 'Tereshkova', diff: 'Medium', icon: 'gull',
    types: ['mul10', 'mulback', 'pm9', 'hundreds', 'sub100', 'half200', 'times10', 'teenx', 'next100'],
    weights: { mul10: 4, mulback: 2, pm9: 2, hundreds: 2, sub100: 2, half200: 1, times10: 1, teenx: 1, next100: 1 },
    // End of Grade 2: times tables by heart both ways, mental work up to 1000. Average t is 5.7 s,
    // so a 45 s countdown. Simulated: a solid player reaches space in about 70 s, an average one half the time.
    slack: 1.6, flightSlack: 1.2,
  },
  {
    id: 'armstrong', name: 'Neil Armstrong', diff: 'Hard', icon: 'moon',
    types: ['div100', 'mul2d1', 'pow10', 'pm1000', 'fracof', 'percent', 'halfdbl', 'x5x25', 'dec'],
    weights: { div100: 3, mul2d1: 2, pow10: 2, pm1000: 2, fracof: 2, percent: 1, halfdbl: 1, x5x25: 1, dec: 1 },
    // A good Grade 5 student. Average t is 6.4 s, so a 50 s countdown; a solid player reaches space in about 75 s.
    slack: 1.5, flightSlack: 1.25,
  },
  {
    id: 'musk', name: 'James Kirk', diff: 'Very hard', icon: 'mars', // id kept from its old name: saved scores and the world board use it
    types: ['gcd', 'lcm', 'mul2d2e', 'squares', 'roots', 'powers', 'neg', 'eq', 'order', 'pct2'],
    weights: { gcd: 1, lcm: 1, mul2d2e: 2, squares: 2, roots: 1, powers: 1, neg: 2, eq: 2, order: 2, pct2: 1 },
    // A very good Grade 9 student. Average t is 8.1 s, so a 50 s countdown. Answers are slower, so the
    // flight is a little kinder: a solid player reaches space in about 85 s.
    slack: 1.3, flightSlack: 1.4,
  },
  {
    id: 'quill', name: 'Ellen Ripley', diff: 'Nightmare', icon: 'cat', // id kept from Peter Quill: saved scores and the world board use it
    types: ['mul2d2', 'mul3d1', 'sq2d', 'root4', 'div4d1', 'pm3d', 'pct3', 'chain', 'cubes'],
    weights: { mul2d2: 3, mul3d1: 2, sq2d: 2, root4: 1, div4d1: 2, pm3d: 2, pct3: 1, chain: 1, cubes: 1 },
    // An adult who is very good at mental calculation. Average t is 11.6 s, so a 65 s countdown;
    // a solid player needs about two minutes of flight.
    slack: 1.15, flightSlack: 1.4,
  },
];

export const levelIndex = (id) => Math.max(0, LEVELS.findIndex((l) => l.id === id));

/**
 * All types for a mission: its own plus the two missions below it, with weights favouring the chosen one.
 * Each mission gets a share (4 for the chosen one, 2 for the one below, 1 for the one below that), split
 * between its types by its own weights, so a mission with many types doesn't crowd out the others.
 * Missions further down are left out: their facts are too quick to matter at the top of the ladder.
 */
export function typeWeights(levelId) {
  const L = levelIndex(levelId);
  const out = [];
  LEVELS.forEach((lv, i) => {
    if (i > L || i < L - 2) return;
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
