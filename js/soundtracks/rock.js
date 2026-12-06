// Rock: crunchy power chords, a thumping bass and a real drum kit.
// Every track plays a long form: the riff, a variation of it, a bridge, and then a key change (up(section, n)).
import { bars, arp, hits, hold, eighths, l16, rep, power, chord, up } from './helpers.js';

const guitar = (o, ...b) => ({ wave: 'sawtooth', vol: 0.06, drive: 4, lp: 3200, decay: 0.12, sustain: 0.6, ...o, seq: bars(...b) });
const lead = (o, ...b) => ({ wave: 'sawtooth', vol: 0.05, drive: 2, lp: 3600, vibrato: 0.006, decay: 0.2, sustain: 0.7, ...o, seq: bars(...b) });
const bass = (...b) => ({ wave: 'triangle', vol: 0.22, gate: 0.7, seq: bars(...b) });

const [E5, G5, C5, D5, A5, F5, B5] = ['E', 'G', 'C', 'D', 'A', 'F', 'B'].map(power);

// Strumming on every beat, and chugging on every 8th.
const strum = (c) => hits(c, [[0, 4], [4, 4], [8, 4], [12, 4]]);
const chug = (c) => eighths(c);
/** n short chugs of a chord, one every 8th, from step `from`: for building a riff with l16(...chugs(E5, 6), [12, G5, 2]). */
const chugs = (tok, n, from = 0) => Array.from({ length: n }, (_, i) => [from + i * 2, tok, 1]);

const BEAT = 'k . . . s . . . k . k . s . . .';
const BEAT2 = 'k . . k s . . . . . k . s . k .';
const HATS = 'h . h . h . h . h . h . h . h .';
/** A crash on the first beat of a four-bar loop. */
const CRASH = bars('x . . . . . . . . . . . . . . .', rep('. . . . . . . . . . . . . . . .', 3));
/** Four bars of beat, the last one ending in a tom fill. */
const withFill = (beat, fill) => bars(rep(beat, 3), fill);
const kit = (beat, vol = 1) => [
  { drums: true, vol: 0.17 * vol, seq: beat },
  { drums: true, vol: 0.1 * vol, seq: HATS },
  { drums: true, vol: 0.12 * vol, seq: CRASH },
];

// ------------------------------------------------------------------ home: Em C G D, then C D Em B
const soft = { vol: 0.045, drive: 1.5, lp: 2600, gate: 0.95 };
const homeBed = (roots) => [
  guitar(soft, ...roots.map((r) => strum(power(r)))),
  bass(...roots.map((r) => chug(power(r).split('+')[0]))),
];
const HOME_A = homeBed(['E', 'C', 'G', 'D']);
const HOME_B = homeBed(['C', 'D', 'E', 'B']);
const home = {
  A: [...HOME_A, lead({},
    l16([0, 'B4', 6], [6, 'E5', 2], [8, 'G5', 4], [12, 'F#5', 4]),
    l16([0, 'E5', 6], [6, 'G5', 2], [8, 'C6', 4], [12, 'B5', 4]),
    l16([0, 'D5', 6], [6, 'G5', 2], [8, 'B5', 4], [12, 'A5', 4]),
    l16([0, 'A5', 4], [4, 'F#5', 4], [8, 'D5', 8]),
  ), ...kit(BEAT)],
  V: [...HOME_A, lead({},
    l16([0, 'E5', 4], [4, 'G5', 4], [8, 'B5', 4], [12, 'A5', 2], [14, 'G5', 2]),
    l16([0, 'G5', 6], [6, 'E5', 2], [8, 'C6', 8]),
    l16([0, 'B5', 4], [4, 'D6', 4], [8, 'B5', 4], [12, 'G5', 4]),
    l16([0, 'F#5', 6], [6, 'A5', 2], [8, 'D6', 8]),
  ), ...kit(BEAT2)],
  B: [...HOME_B, lead({},
    l16([0, 'G5', 4], [4, 'E5', 4], [8, 'C5', 4], [12, 'E5', 4]),
    l16([0, 'A5', 4], [4, 'F#5', 4], [8, 'D5', 4], [12, 'F#5', 4]),
    l16([0, 'G5', 4], [4, 'B5', 4], [8, 'E6', 8]),
    l16([0, 'F#5', 4], [4, 'D#5', 4], [8, 'B4', 8]),
  ), ...kit(BEAT)],
};

// ------------------------------------------------------------------ countdown: palm-muted chugging, getting tenser
const cdGuitar = (...b) => guitar({ gate: 0.45, vol: 0.065 }, ...b);
const cdDrums = [
  { drums: true, vol: 0.18, seq: 'k . . . k . . . k . . . k . . k' },
  { drums: true, vol: 0.1, seq: 'h . h . h . h . h . h . h . h .' },
  { drums: true, vol: 0.14, seq: withFill('. . . . s . . . . . . . s . . .', 's . s . s . s . t t t t T T T T') },
];
const riffA = l16(...chugs(E5, 6), [12, G5, 2], [14, A5, 2]);
const countdown = {
  // Em, then C D E and a held B.
  A: [
    cdGuitar(riffA, riffA, l16(...chugs(C5, 4), ...chugs(D5, 2, 8), [12, E5, 4]), l16(...chugs(B5, 4), [8, B5, 8])),
    bass(eighths('E2'), eighths('E2'), l16(...chugs('C3', 4), ...chugs('D3', 2, 8), [12, 'E2', 4]), l16(...chugs('B2', 4), [8, 'B2', 8])),
    ...cdDrums,
  ],
  // A broken-up version of the same riff.
  V: [
    cdGuitar(
      l16([0, E5, 1], [2, E5, 1], [4, G5, 2], [8, E5, 1], [10, E5, 1], [12, A5, 2], [14, G5, 2]),
      l16([0, E5, 1], [2, E5, 1], [4, G5, 2], [8, E5, 1], [10, E5, 1], [12, A5, 2], [14, G5, 2]),
      l16([0, C5, 1], [2, C5, 1], [4, D5, 2], [8, E5, 1], [10, E5, 1], [12, G5, 4]),
      l16(...chugs(B5, 6), [12, B5, 4]),
    ),
    bass(eighths('E2'), eighths('E2'), eighths('C3'), eighths('B2')),
    ...cdDrums,
  ],
  // The riff moves to A, F and B.
  B: [
    cdGuitar(
      l16(...chugs(A5, 6), [12, G5, 2], [14, E5, 2]),
      l16(...chugs(A5, 6), [12, G5, 2], [14, E5, 2]),
      l16(...chugs(F5, 4), ...chugs(G5, 2, 8), [12, A5, 4]),
      l16(...chugs(B5, 4), [8, B5, 8]),
    ),
    bass(eighths('A2'), eighths('A2'), l16(...chugs('F2', 4), ...chugs('G2', 2, 8), [12, 'A2', 4]), l16(...chugs('B2', 4), [8, 'B2', 8])),
    ...cdDrums,
  ],
};

// ------------------------------------------------------------------ flight: Em C G D
const flBed = (roots) => [guitar({ gate: 0.7 }, ...roots.map((r) => chug(power(r)))), bass(...roots.map((r) => eighths(power(r).split('+')[0])))];
const flKit = [
  { drums: true, vol: 0.18, seq: withFill('k . . . s . . . k . k . s . . .', 'k . . . s . . . k . . . t t T T') },
  { drums: true, vol: 0.1, seq: 'h . h . h . h . h . h . h . h h' },
  { drums: true, vol: 0.13, seq: CRASH },
];
const flLead = (...b) => lead({ vol: 0.055 }, ...b);
const FL_A = flBed(['E', 'C', 'G', 'D']);
const flight = {
  A: [...FL_A, flLead(
    l16([0, 'B5', 4], [4, 'E6', 4], [8, 'D6', 4], [12, 'B5', 4]),
    l16([0, 'G5', 4], [4, 'C6', 4], [8, 'B5', 4], [12, 'G5', 4]),
    l16([0, 'D6', 4], [4, 'B5', 4], [8, 'G5', 4], [12, 'B5', 4]),
    l16([0, 'A5', 6], [6, 'F#5', 2], [8, 'A5', 4], [12, 'D6', 4]),
  ), ...flKit],
  V: [...FL_A, flLead(
    l16([0, 'E6', 2], [2, 'D6', 2], [4, 'B5', 4], [8, 'G5', 4], [12, 'B5', 4]),
    l16([0, 'C6', 4], [4, 'E6', 4], [8, 'D6', 2], [10, 'C6', 2], [12, 'G5', 4]),
    l16([0, 'G5', 4], [4, 'B5', 4], [8, 'D6', 4], [12, 'G6', 4]),
    l16([0, 'F#6', 4], [4, 'D6', 4], [8, 'A5', 4], [12, 'F#5', 4]),
  ), ...flKit],
  // Am C D B: the bridge, ending on B to lead back to Em.
  B: [...flBed(['A', 'C', 'D', 'B']), flLead(
    l16([0, 'A5', 4], [4, 'E6', 4], [8, 'D6', 4], [12, 'C6', 4]),
    l16([0, 'E6', 4], [4, 'C6', 4], [8, 'G5', 8]),
    l16([0, 'F#6', 4], [4, 'D6', 4], [8, 'A5', 4], [12, 'D6', 4]),
    l16([0, 'D#6', 6], [6, 'B5', 2], [8, 'F#5', 8]),
  ), ...flKit],
};

// ------------------------------------------------------------------ space: Am Fmaj7 Dm E
const spBed = (roots) => {
  const cs = roots.map((r) => chord(r));
  const pc = (r) => power(r.replace('m', ''));
  return [
    guitar({ vol: 0.03, drive: 2, lp: 1800, attack: 0.1, release: 0.3, gate: 1, sustain: 0.8 }, ...roots.map((r) => hold(pc(r)))),
    { wave: 'pulse25', vol: 0.03, lp: 3000, gate: 0.6, seq: bars(...cs.map((c) => arp(c.arp5))) },
    bass(...roots.map((r) => hold(pc(r).split('+')[0]))),
    { drums: true, vol: 0.14, seq: 'k . . . . . . . s . . . . . . .' },
    { drums: true, vol: 0.08, seq: 'h . . . h . . . h . . . h . . .' },
  ];
};
const spLead = (...b) => lead({ vol: 0.045, drive: 1.5, attack: 0.05, release: 0.2, gate: 0.98 }, ...b);
const SP_A = spBed(['Am', 'F', 'Dm', 'E']);
const space = {
  A: [...SP_A, spLead(
    l16([0, 'A5', 6], [8, 'E5', 8]),
    l16([0, 'C6', 8], [8, 'A5', 8]),
    l16([0, 'D6', 6], [8, 'A5', 4], [12, 'F5', 4]),
    l16([0, 'G#5', 8], [8, 'B5', 8]),
  )],
  V: [...SP_A, spLead(
    l16([0, 'C6', 6], [8, 'E6', 8]),
    l16([0, 'A5', 8], [8, 'F5', 8]),
    l16([0, 'F5', 4], [4, 'A5', 4], [8, 'D6', 8]),
    l16([0, 'E5', 8], [8, 'B5', 8]),
  )],
  // Dm Am F E
  B: [...spBed(['Dm', 'Am', 'F', 'E']), spLead(
    l16([0, 'D6', 6], [8, 'A5', 8]),
    l16([0, 'C6', 8], [8, 'E6', 8]),
    l16([0, 'A5', 6], [8, 'F5', 4], [12, 'C6', 4]),
    l16([0, 'B5', 8], [8, 'G#5', 8]),
  )],
};

export const ROCK = {
  home: {
    bpm: 100,
    // The second half is a tone higher (F# minor).
    sections: { ...home, A2: up(home.A, 2), V2: up(home.V, 2), B2: up(home.B, 2) },
    form: ['A', 'V', 'B', ['A', 'V'], 'A2', 'V2', 'B2'],
  },
  countdown: {
    bpm: 120,
    sections: { ...countdown, A2: up(countdown.A, 2), V2: up(countdown.V, 2) },
    form: ['A', 'V', 'A2', 'V2', 'B'],
  },
  flight: {
    bpm: 140,
    sections: { ...flight, A2: up(flight.A, 2), V2: up(flight.V, 2) },
    form: ['A', 'V', 'B', 'A2', 'V2', 'B'],
  },
  space: {
    bpm: 92, echo: { steps: 3, feedback: 0.4, mix: 0.4 },
    sections: { ...space, A2: up(space.A, 2), V2: up(space.V, 2) },
    form: ['A', 'V', 'B', 'A2', 'V2', 'B'],
  },
};
