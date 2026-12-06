// Lo-Fi: a lazy, swung beat under soft electric-piano chords. Dusty and mellow.
// Every track plays a long form: the tune, a variation of it, a bridge, and then the whole thing again a few
// semitones higher (up(section, n)) before it comes back round.
import { bars, hits, hold, eighths, l16, up } from './helpers.js';

// Chords, rootless the way a jazz pianist would play them; the bass plays the roots.
const Cmaj7 = 'E3+G3+B3+D4';
const Am7 = 'E3+G3+A3+C4';
const Dm7 = 'F3+A3+C4+D4';
const G13 = 'F3+B3+D4+E4';
const Fmaj7 = 'E3+A3+C4+F4';
const Em7 = 'D3+G3+B3+E4';
const E7 = 'D3+G#3+B3+E4';
const G6 = 'G3+B3+D4+E4';
const Gsus = 'F3+G3+C4+D4';

// The comping rhythms: where the chord is struck in the bar.
const comp1 = (c) => hits(c, [[0, 6], [6, 4], [12, 4]]);
const comp2 = (c) => hits(c, [[0, 8], [10, 6]]);
const stabs = (c) => hits(c, [[0, 3], [4, 3], [8, 3], [12, 3]]);
const lazy = (c) => hits(c, [[0, 4], [6, 2], [8, 4], [14, 2]]);

const keys = (...b) => ({ wave: 'triangle', vol: 0.04, lp: 1700, unison: 6, decay: 0.3, sustain: 0.45, seq: bars(...b) });
const bass = (...b) => ({ wave: 'triangle', vol: 0.2, lp: 700, gate: 0.9, seq: bars(...b) });
const lead = (...b) => ({ wave: 'triangle', vol: 0.09, lp: 2600, vibrato: 0.006, decay: 0.2, sustain: 0.5, seq: bars(...b) });
const walk = (root, fifth) => l16([0, root, 6], [10, fifth, 4]);

const BEAT = 'k . . . s . . . . . k . s . . .';
const HATS = 'h . h . h . h h h . h . h . h h';
const BEAT2 = 'k . . . s . . . . k . . s . . k';
const HATS2 = 'h . h h h . h . h . h h h . h .';
const drums = (vol = 1) => [
  { drums: true, vol: 0.15 * vol, seq: BEAT },
  { drums: true, vol: 0.1 * vol, seq: HATS },
];
const drums2 = (vol = 1) => [
  { drums: true, vol: 0.15 * vol, seq: BEAT2 },
  { drums: true, vol: 0.1 * vol, seq: HATS2 },
];

const ECHO = { steps: 3, feedback: 0.3, mix: 0.25 };

// ------------------------------------------------------------------ home: Cmaj7 Am7 Dm7 G13, then Fmaj7 Em7 Am7 Dm7-G13
const HOME_A = [
  keys(comp1(Cmaj7), comp2(Am7), comp1(Dm7), comp2(G13)),
  bass(walk('C3', 'G2'), walk('A2', 'E2'), walk('D3', 'A2'), walk('G2', 'D3')),
];
const HOME_B = [
  keys(comp1(Fmaj7), comp2(Em7), comp1(Am7), l16([0, Dm7, 6], [8, G13, 6])),
  bass(walk('F2', 'C3'), walk('E2', 'B2'), walk('A2', 'E2'), l16([0, 'D3', 6], [8, 'G2', 6])),
];
const home = {
  A: [...HOME_A, lead(
    l16([0, 'E5', 6], [6, 'D5', 2], [10, 'C5', 6]),
    l16([0, 'A4', 4], [4, 'C5', 2], [8, 'E5', 8]),
    l16([0, 'F5', 6], [6, 'E5', 2], [8, 'D5', 4], [12, 'C5', 4]),
    l16([0, 'B4', 6], [8, 'D5', 4]),
  ), ...drums()],
  // The same chords, a new tune and a busier beat.
  V: [...HOME_A, lead(
    l16([0, 'G5', 4], [4, 'E5', 2], [6, 'D5', 2], [8, 'E5', 8]),
    l16([2, 'C5', 4], [6, 'E5', 2], [8, 'G5', 4], [12, 'E5', 4]),
    l16([0, 'D5', 4], [4, 'F5', 4], [8, 'A5', 6], [14, 'G5', 2]),
    l16([0, 'F5', 6], [6, 'E5', 2], [8, 'D5', 4], [12, 'B4', 4]),
  ), ...drums2()],
  B: [...HOME_B, lead(
    l16([0, 'A5', 6], [6, 'G5', 2], [10, 'F5', 6]),
    l16([0, 'G5', 4], [4, 'E5', 4], [10, 'D5', 6]),
    l16([0, 'C5', 4], [4, 'E5', 4], [8, 'A5', 8]),
    l16([0, 'F5', 8], [8, 'D5', 4], [12, 'B4', 4]),
  ), ...drums()],
  W: [...HOME_B, lead(
    l16([0, 'C6', 4], [4, 'A5', 4], [8, 'F5', 8]),
    l16([0, 'B5', 4], [4, 'G5', 4], [8, 'E5', 4], [12, 'D5', 4]),
    l16([0, 'E5', 2], [2, 'A5', 6], [8, 'C6', 8]),
    l16([0, 'D6', 6], [8, 'B5', 4], [12, 'G5', 4]),
  ), ...drums2()],
};

// ------------------------------------------------------------------ countdown: Am7 Fmaj7 Dm7 E7
const CD_BEAT = [
  { drums: true, vol: 0.15, seq: 'k . . . s . . . k . . . s . . .' },
  { drums: true, vol: 0.09, seq: 'h . h . h . h . h . h . h . h .' },
];
const tick = (o, ...b) => ({ wave: 'triangle', vol: 0.09, lp: 3000, decay: 0.1, sustain: 0.25, ...o, seq: bars(...b) });
const cdBed = (chords, roots) => [
  { ...keys(...chords.map(stabs)), gate: 0.5 },
  bass(...roots.map((r) => eighths(r))),
];
const countdown = {
  A: [...cdBed([Am7, Fmaj7, Dm7, E7], ['A2', 'F2', 'D3', 'E2']), tick({},
    l16([0, 'E5', 2], [4, 'E5', 2], [8, 'E5', 2], [12, 'G5', 2]),
    l16([0, 'C5', 2], [4, 'C5', 2], [8, 'C5', 2], [12, 'E5', 2]),
    l16([0, 'D5', 2], [4, 'D5', 2], [8, 'D5', 2], [12, 'F5', 2]),
    l16([0, 'B4', 2], [4, 'B4', 2], [8, 'D5', 2], [12, 'G#5', 2]),
  ), ...CD_BEAT],
  // The ticks climb instead of repeating.
  V: [...cdBed([Am7, Fmaj7, Dm7, E7], ['A2', 'F2', 'D3', 'E2']), tick({},
    l16([0, 'A4', 2], [4, 'C5', 2], [8, 'E5', 2], [12, 'A5', 2]),
    l16([0, 'F4', 2], [4, 'A4', 2], [8, 'C5', 2], [12, 'F5', 2]),
    l16([0, 'D5', 2], [4, 'F5', 2], [8, 'A5', 2], [12, 'D6', 2]),
    l16([0, 'E5', 2], [4, 'G#5', 2], [8, 'B5', 2], [12, 'E6', 2]),
  ), ...CD_BEAT],
  // Dm7 G13 Cmaj7 E7: the bridge, which leads back round to Am7.
  B: [...cdBed([Dm7, G13, Cmaj7, E7], ['D3', 'G2', 'C3', 'E2']), tick({},
    l16([0, 'F5', 2], [4, 'F5', 2], [8, 'A5', 2], [12, 'F5', 2]),
    l16([0, 'B4', 2], [4, 'D5', 2], [8, 'F5', 2], [12, 'E5', 2]),
    l16([0, 'E5', 2], [4, 'G5', 2], [8, 'B5', 2], [12, 'G5', 2]),
    l16([0, 'G#5', 2], [4, 'B5', 2], [8, 'D6', 2], [12, 'B5', 2]),
  ), { drums: true, vol: 0.15, seq: 'k . . . s . . . k . . k s . . .' }, CD_BEAT[1]],
};

// ------------------------------------------------------------------ flight: Fmaj7 G6 Em7 Am7
const flBed = (chords, roots) => [keys(...chords.map(lazy)), bass(...roots.map(([r, f]) => walk(r, f)))];
const FL_A = flBed([Fmaj7, G6, Em7, Am7], [['F2', 'C3'], ['G2', 'D3'], ['E2', 'B2'], ['A2', 'E3']]);
const flight = {
  A: [...FL_A, lead(
    l16([0, 'A4', 2], [2, 'C5', 2], [4, 'E5', 6], [10, 'D5', 2], [12, 'C5', 4]),
    l16([0, 'B4', 2], [2, 'D5', 2], [4, 'G5', 6], [10, 'E5', 2], [12, 'D5', 4]),
    l16([0, 'G5', 4], [4, 'E5', 4], [8, 'D5', 4], [12, 'B4', 4]),
    l16([0, 'C5', 2], [2, 'E5', 2], [4, 'A5', 8], [14, 'G5', 2]),
  ), ...drums(1.1)],
  V: [...FL_A, lead(
    l16([0, 'C5', 2], [2, 'E5', 2], [4, 'A5', 6], [10, 'G5', 2], [12, 'F5', 4]),
    l16([0, 'D5', 2], [2, 'G5', 2], [4, 'B5', 6], [10, 'A5', 2], [12, 'G5', 4]),
    l16([0, 'E5', 4], [4, 'G5', 4], [8, 'B5', 4], [12, 'D6', 4]),
    l16([0, 'C6', 4], [4, 'A5', 4], [8, 'E5', 6], [14, 'G5', 2]),
  ), ...drums2(1.1)],
  // Dm7 Em7 Fmaj7 G6
  B: [...flBed([Dm7, Em7, Fmaj7, G6], [['D3', 'A2'], ['E2', 'B2'], ['F2', 'C3'], ['G2', 'D3']]), lead(
    l16([0, 'F5', 4], [4, 'A5', 4], [8, 'D6', 6], [14, 'C6', 2]),
    l16([0, 'B5', 4], [4, 'G5', 4], [8, 'E5', 8]),
    l16([0, 'A5', 4], [4, 'C6', 4], [8, 'E6', 4], [12, 'C6', 4]),
    l16([0, 'D6', 6], [6, 'B5', 2], [8, 'G5', 8]),
  ), ...drums(1.1)],
};

// ------------------------------------------------------------------ space: Cmaj7 Am7 Fmaj7 Gsus
const spBed = (chords, roots) => [
  {
    wave: 'triangle', vol: 0.035, lp: 1400, unison: 10, attack: 0.25, release: 0.5, gate: 1, sustain: 0.8, decay: 0.4,
    seq: bars(...chords.map((c) => hold(c))),
  },
  bass(...roots.map((r) => hold(r))),
  { drums: true, vol: 0.09, seq: 'k . . . . . . . . . . . . . . .' },
  { drums: true, vol: 0.08, seq: 'h . . . . . . . h . . . . . . .' },
];
const bell = (...b) => ({ wave: 'sine', vol: 0.08, decay: 0.4, sustain: 0.3, vibrato: 0.004, seq: bars(...b) });
const SP_A = spBed([Cmaj7, Am7, Fmaj7, Gsus], ['C3', 'A2', 'F2', 'G2']);
const space = {
  A: [...SP_A, bell(
    l16([0, 'B5', 4], [8, 'G5', 8]),
    l16([0, 'A5', 4], [8, 'E5', 8]),
    l16([0, 'C6', 4], [6, 'A5', 4], [12, 'F5', 4]),
    l16([0, 'D6', 4], [8, 'C6', 8]),
  )],
  V: [...SP_A, bell(
    l16([4, 'E6', 4], [10, 'D6', 6]),
    l16([0, 'C6', 4], [8, 'E6', 8]),
    l16([0, 'A5', 4], [4, 'C6', 4], [10, 'F6', 6]),
    l16([2, 'G5', 6], [8, 'B5', 4], [12, 'D6', 4]),
  )],
  // Fmaj7 Em7 Dm7 Gsus
  B: [...spBed([Fmaj7, Em7, Dm7, Gsus], ['F2', 'E2', 'D3', 'G2']), bell(
    l16([0, 'C6', 4], [8, 'A5', 8]),
    l16([0, 'B5', 4], [6, 'G5', 4], [12, 'E5', 4]),
    l16([0, 'A5', 4], [8, 'F5', 4], [12, 'D5', 4]),
    l16([0, 'D6', 8], [8, 'G5', 8]),
  )],
};

export const LOFI = {
  home: {
    bpm: 76, swing: 0.28, echo: ECHO,
    // Everything again three semitones up (Eb major) in the second half.
    sections: { ...home, A3: up(home.A, 3), V3: up(home.V, 3), B3: up(home.B, 3) }, // W: the bridge with a second tune
    form: ['A', 'V', ['B', 'W'], ['A', 'V'], 'A3', 'V3', 'B3'],
  },
  countdown: {
    bpm: 84, swing: 0.2,
    sections: { ...countdown, A2: up(countdown.A, 2), V2: up(countdown.V, 2) },
    form: ['A', 'V', 'A2', 'V2', 'B'],
  },
  flight: {
    bpm: 96, swing: 0.22, echo: ECHO,
    sections: { ...flight, A2: up(flight.A, 2), V2: up(flight.V, 2) },
    form: ['A', 'V', 'B', 'A2', 'V2', 'B'],
  },
  space: {
    bpm: 70, echo: { steps: 4, feedback: 0.45, mix: 0.5 },
    sections: { ...space, A5: up(space.A, 5), V5: up(space.V, 5) },
    form: ['A', 'V', 'B', 'A5', 'V5', 'B'],
  },
};
