// Orchestra: strings, brass, harp, flute and timpani. The home screen is a waltz.
// Every track plays a long form: the tune, a variation of it, a bridge, and then a key change (up(section, n)).
import { bars, hits, hold, eighths, run, spread, line, l16, l12, rep, chord, up } from './helpers.js';

const strings = (o, ...b) => ({ wave: 'sawtooth', vol: 0.03, lp: 1800, unison: 9, attack: 0.15, release: 0.3, gate: 0.98, decay: 0.3, sustain: 0.85, ...o, seq: bars(...b) });
const brass = (...b) => ({ wave: 'sawtooth', vol: 0.05, lp: 2600, unison: 5, attack: 0.03, release: 0.12, vibrato: 0.006, decay: 0.2, sustain: 0.75, seq: bars(...b) });
const cello = (...b) => ({ wave: 'triangle', vol: 0.2, lp: 900, gate: 0.85, seq: bars(...b) });
const harp = (o, ...b) => ({ wave: 'triangle', vol: 0.06, decay: 0.25, sustain: 0.1, gate: 0.8, ...o, seq: bars(...b) });
const flute = (...b) => ({ wave: 'sine', vol: 0.09, attack: 0.04, release: 0.08, vibrato: 0.008, decay: 0.3, sustain: 0.7, seq: bars(...b) });

/** Four bars of timpani on the first and third beats, then a roll to finish. */
const TIMPANI = bars(rep('T . . . . . . . T . . . . . . .', 3), 'T . . . T . . . T . T . T T T T');
const CRASH = bars('x . . . . . . . . . . . . . . .', rep('. . . . . . . . . . . . . . . .', 3));

// ------------------------------------------------------------------ home: a waltz, three beats to a bar
// Each bar: a cello note on the first beat, plucked chords on the second and third, a harp running up and down.
const waltzBed = (bars12) => [
  strings({ vol: 0.025 }, ...bars12.map((b) => hold(b.pad, 12))),
  cello(...bars12.map((b) => line(12, [0, b.root, 3]))),
  harp({ vol: 0.05, gate: 0.4, decay: 0.08 }, ...bars12.map((b) => hits(b.pad, [[4, 1], [8, 1]], 12))),
  harp({ vol: 0.04 }, ...bars12.map((b) => spread(12, b.arp))),
  { drums: true, vol: 0.07, seq: 'T . . . . . . . . . . .' },
];
const G = { pad: 'B3+D4+G4', root: 'G2', arp: ['G4', 'B4', 'D5', 'G5', 'D5', 'B4'] };
const Em = { pad: 'B3+E4+G4', root: 'E2', arp: ['E4', 'G4', 'B4', 'E5', 'B4', 'G4'] };
const Am = { pad: 'C4+E4+A4', root: 'A2', arp: ['A4', 'C5', 'E5', 'A5', 'E5', 'C5'] };
const D = { pad: 'A3+D4+F#4', root: 'D3', arp: ['D4', 'F#4', 'A4', 'D5', 'A4', 'F#4'] };
const C = { pad: 'C4+E4+G4', root: 'C3', arp: ['C4', 'E4', 'G4', 'C5', 'G4', 'E4'] };
const WA = waltzBed([G, Em, Am, D]);
const WB = waltzBed([C, Am, D, G]);
const home = {
  A: [...WA, flute(
    l12([0, 'B4', 6], [6, 'D5', 2], [8, 'G5', 4]),
    l12([0, 'E5', 4], [4, 'D5', 4], [8, 'B4', 4]),
    l12([0, 'C5', 6], [6, 'E5', 2], [8, 'A5', 4]),
    l12([0, 'F#5', 4], [4, 'E5', 4], [8, 'D5', 4]),
  )],
  V: [...WA, flute(
    l12([0, 'D5', 4], [4, 'G5', 4], [8, 'B5', 4]),
    l12([0, 'B5', 6], [6, 'A5', 2], [8, 'G5', 4]),
    l12([0, 'E5', 4], [4, 'A5', 4], [8, 'C6', 4]),
    l12([0, 'A5', 6], [6, 'F#5', 2], [8, 'D5', 4]),
  )],
  B: [...WB, flute(
    l12([0, 'E5', 6], [6, 'G5', 2], [8, 'C6', 4]),
    l12([0, 'A5', 4], [4, 'G5', 4], [8, 'E5', 4]),
    l12([0, 'D5', 4], [4, 'F#5', 4], [8, 'A5', 4]),
    l12([0, 'B5', 8], [8, 'G5', 4]),
  )],
  W: [...WB, flute(
    l12([0, 'G5', 4], [4, 'E5', 4], [8, 'C5', 4]),
    l12([0, 'C6', 6], [6, 'B5', 2], [8, 'A5', 4]),
    l12([0, 'A5', 4], [4, 'F#5', 4], [8, 'D5', 4]),
    l12([0, 'G5', 6], [6, 'B5', 2], [8, 'D6', 4]),
  )],
};

// ------------------------------------------------------------------ countdown: staccato strings and timpani, a drum roll to finish
const ostinato = (...b) => strings({ vol: 0.055, lp: 2200, unison: 0, attack: 0.01, release: 0.05, gate: 0.45, decay: 0.08, sustain: 0.5 }, ...b);
const lowStrings = (...b) => strings({ vol: 0.07, lp: 500, unison: 8, attack: 0.1 }, ...b);
const cdPerc = [
  { drums: true, vol: 0.24, seq: TIMPANI },
  { drums: true, vol: 0.12, seq: bars(rep('. . . . . . . . . . . . . . . .', 3), 's . s . s . s . s s s s s s s s') },
  { drums: true, vol: 0.12, seq: CRASH },
];
const cdBed = (notes, lows, pattern) => [ostinato(...notes.map(pattern)), lowStrings(...lows.map((n) => hold(n)))];
const around = ([a, b, c]) => run([a, b, c, b]);
const rising = ([a, b, c]) => run([a, c, b, c]);
const CM = [['C4', 'Eb4', 'G4'], ['Ab3', 'C4', 'Eb4'], ['F3', 'Ab3', 'C4'], ['G3', 'B3', 'D4']]; // Cm Ab Fm G
const countdown = {
  A: [...cdBed(CM, ['C3', 'Ab2', 'F2', 'G2'], around), ...cdPerc],
  // The horns come in with a tune over the same chords.
  V: [...cdBed(CM, ['C3', 'Ab2', 'F2', 'G2'], rising), brass(
    l16([0, 'G4', 6], [6, 'Eb4', 2], [8, 'G4', 8]),
    l16([0, 'Eb5', 6], [6, 'C5', 2], [8, 'Eb5', 8]),
    l16([0, 'C5', 6], [6, 'Ab4', 2], [8, 'C5', 8]),
    l16([0, 'D5', 6], [6, 'B4', 2], [8, 'D5', 8]),
  ), ...cdPerc],
  // Fm Bb Ab G: the bridge.
  B: [...cdBed([['F3', 'Ab3', 'C4'], ['Bb3', 'D4', 'F4'], ['Ab3', 'C4', 'Eb4'], ['G3', 'B3', 'D4']], ['F2', 'Bb2', 'Ab2', 'G2'], rising), brass(
    l16([0, 'Ab4', 8], [8, 'C5', 8]),
    l16([0, 'Bb4', 6], [6, 'D5', 2], [8, 'F5', 8]),
    l16([0, 'C5', 8], [8, 'Eb5', 8]),
    l16([0, 'D5', 4], [4, 'F5', 4], [8, 'G5', 8]),
  ), ...cdPerc],
};

// ------------------------------------------------------------------ flight: heroes ride out
const raceBed = (prog, roots) => {
  const cs = prog.map((s) => chord(s, { arp: 60, pad: 48 }));
  const race = (c) => spread(16, [c.arp4[0], c.arp4[1], c.arp4[2], c.arp4[1], c.arp4[0], c.arp4[1], c.arp4[2], c.arp4[1]]);
  return [
    strings({ vol: 0.03, lp: 2200, unison: 0, attack: 0.01, release: 0.05, gate: 0.5, decay: 0.08, sustain: 0.5 }, ...cs.map(race)),
    strings({ vol: 0.025 }, ...cs.map((c) => hits(c.pad, [[0, 8], [8, 8]]))),
    cello(...roots.map((r) => eighths(r))),
    { drums: true, vol: 0.2, seq: 'T . . . . . . . T . . . . . . .' },
    { drums: true, vol: 0.08, seq: '. . . . s . . . . . . . s . . .' },
    { drums: true, vol: 0.12, seq: CRASH },
  ];
};
const FL_A = [
  strings({ vol: 0.03, lp: 2200, unison: 0, attack: 0.01, release: 0.05, gate: 0.5, decay: 0.08, sustain: 0.5 },
    spread(16, ['D4', 'F#4', 'A4', 'F#4', 'D4', 'F#4', 'A4', 'F#4']), spread(16, ['D4', 'F#4', 'B4', 'F#4', 'D4', 'F#4', 'B4', 'F#4']),
    spread(16, ['D4', 'G4', 'B4', 'G4', 'D4', 'G4', 'B4', 'G4']), spread(16, ['E4', 'A4', 'C#5', 'A4', 'E4', 'A4', 'C#5', 'A4'])),
  strings({ vol: 0.025 }, hits('D3+A3+F#4', [[0, 8], [8, 8]]), hits('B2+F#3+D4', [[0, 8], [8, 8]]), hits('G2+D3+B3', [[0, 8], [8, 8]]), hits('A2+E3+C#4', [[0, 8], [8, 8]])),
  cello(eighths('D3'), eighths('B2'), eighths('G2'), eighths('A2')),
  { drums: true, vol: 0.2, seq: 'T . . . . . . . T . . . . . . .' },
  { drums: true, vol: 0.08, seq: '. . . . s . . . . . . . s . . .' },
  { drums: true, vol: 0.12, seq: CRASH },
];
const flight = {
  A: [...FL_A, brass(
    l16([0, 'A4', 4], [4, 'D5', 4], [8, 'F#5', 4], [12, 'A5', 4]),
    l16([0, 'B5', 6], [6, 'A5', 2], [8, 'F#5', 4], [12, 'D5', 4]),
    l16([0, 'G5', 4], [4, 'B5', 4], [8, 'D6', 4], [12, 'B5', 4]),
    l16([0, 'C#6', 6], [6, 'B5', 2], [8, 'A5', 8]),
  )],
  V: [...FL_A, brass(
    l16([0, 'F#5', 4], [4, 'A5', 4], [8, 'D6', 6], [14, 'C#6', 2]),
    l16([0, 'B5', 4], [4, 'D6', 4], [8, 'F#6', 8]),
    l16([0, 'G5', 2], [2, 'A5', 2], [4, 'B5', 4], [8, 'D6', 4], [12, 'B5', 4]),
    l16([0, 'E6', 6], [6, 'C#6', 2], [8, 'A5', 8]),
  )],
  // Em Bm G A
  B: [...raceBed(['Em', 'Bm', 'G', 'A'], ['E3', 'B2', 'G2', 'A2']), brass(
    l16([0, 'B4', 4], [4, 'E5', 4], [8, 'G5', 4], [12, 'B5', 4]),
    l16([0, 'D6', 6], [6, 'C#6', 2], [8, 'B5', 4], [12, 'F#5', 4]),
    l16([0, 'B5', 4], [4, 'G5', 4], [8, 'D5', 4], [12, 'G5', 4]),
    l16([0, 'A5', 4], [4, 'C#6', 4], [8, 'E6', 8]),
  )],
};

// ------------------------------------------------------------------ space: wonder, with a long echo
const harp8 = (c) => spread(16, [0, 1, 2, 3, 4, 3, 2, 1].map((i) => c.arp5[i]));
const spBed = (pads, prog, drone) => {
  const cs = prog.map((s) => chord(s, { arp: 60 }));
  return [
    strings({ vol: 0.03, attack: 0.3, release: 0.6 }, ...pads.map((p) => hold(p))),
    strings({ vol: 0.05, lp: 450, unison: 8, attack: 0.3, release: 0.5 }, hold(drone, 64)),
    harp({ vol: 0.05 }, ...cs.map(harp8)),
    { drums: true, vol: 0.07, seq: bars('T . . . . . . . . . . . . . . .', rep('. . . . . . . . . . . . . . . .', 3)) },
  ];
};
const spFlute = (...b) => ({ ...flute(...b), attack: 0.12, vol: 0.075 });
const SP_A = spBed(['A3+C#4+D4+F#4', 'A3+B3+D4+F#4', 'B3+D4+F#4+G4', 'A3+C#4+E4+A4'], ['D', 'Bm', 'G', 'A'], 'D3');
const space = {
  A: [...SP_A, spFlute(
    l16([0, 'F#5', 8], [8, 'A5', 8]),
    l16([0, 'B5', 6], [8, 'A5', 4], [12, 'F#5', 4]),
    l16([0, 'G5', 8], [8, 'B5', 8]),
    l16([0, 'C#6', 8], [8, 'A5', 8]),
  )],
  V: [...SP_A, spFlute(
    l16([0, 'A5', 8], [8, 'D6', 8]),
    l16([0, 'D6', 6], [6, 'C#6', 2], [8, 'B5', 8]),
    l16([0, 'B5', 4], [4, 'D6', 4], [8, 'F#6', 8]),
    l16([0, 'E6', 8], [8, 'A5', 8]),
  )],
  // Gmaj7 F#m7 Em7 A: the bridge, over a drone on A.
  B: [...spBed(['B3+D4+F#4+G4', 'A3+C#4+E4+F#4', 'G3+B3+D4+E4', 'A3+C#4+E4+A4'], ['G', 'F#m', 'Em', 'A'], 'A2'), spFlute(
    l16([0, 'B5', 6], [8, 'D6', 8]),
    l16([0, 'C#6', 8], [8, 'A5', 8]),
    l16([0, 'G5', 6], [6, 'B5', 2], [8, 'E6', 8]),
    l16([0, 'E6', 8], [8, 'C#6', 8]),
  )],
};

export const ORCHESTRA = {
  home: {
    bpm: 112,
    // The second half is a tone higher (A major).
    sections: { ...home, A2: up(home.A, 2), V2: up(home.V, 2), B2: up(home.B, 2), W2: up(home.W, 2) },
    form: ['A', 'V', ['B', 'W'], ['A', 'V'], ['B', 'W'], 'A2', 'V2', ['B2', 'W2'], ['A2', 'V2']],
  },
  countdown: {
    bpm: 108,
    sections: { ...countdown, A2: up(countdown.A, 2), V2: up(countdown.V, 2) },
    form: ['A', 'V', 'A2', 'V2', 'B'],
  },
  flight: {
    bpm: 128,
    sections: { ...flight, A2: up(flight.A, 2), V2: up(flight.V, 2) },
    form: ['A', 'V', 'B', 'A2', 'V2', 'B'],
  },
  space: {
    bpm: 72, echo: { steps: 6, feedback: 0.45, mix: 0.45 },
    sections: { ...space, A2: up(space.A, 2), V2: up(space.V, 2) },
    form: ['A', 'V', 'B', 'A2', 'V2', 'B'],
  },
};
