// Synthwave: a driving saw bass, shimmering arpeggios, big pads and a four-on-the-floor beat. Neon night drive.
// Every track plays a long form: the tune, a variation of it, a bridge, and then a key change (up(section, n)).
import { bars, arp, arp8, hits, hold, run, l16, rep, chord, up } from './helpers.js';

const pad = (...b) => ({ wave: 'sawtooth', vol: 0.025, lp: 1600, unison: 12, attack: 0.3, release: 0.4, gate: 1, sustain: 0.85, decay: 0.4, seq: bars(...b) });
const arpeggio = (...b) => ({ wave: 'sawtooth', vol: 0.03, lp: 2800, gate: 0.5, decay: 0.1, sustain: 0.4, seq: bars(...b) });
const bass = (...b) => ({ wave: 'sawtooth', vol: 0.2, lp: 520, gate: 0.55, sustain: 0.8, seq: bars(...b) });
const lead = (...b) => ({ wave: 'sawtooth', vol: 0.04, lp: 3400, unison: 8, vibrato: 0.006, decay: 0.2, sustain: 0.6, seq: bars(...b) });

/** Pad, arpeggio and pulsing bass for a chord progression written as symbols: bed(['Fm', 'Db', 'Ab', 'Eb']). */
function bed(prog, registers) {
  const cs = prog.map((s) => chord(s, registers));
  return [
    pad(...cs.map((c) => hold(c.pad))),
    arpeggio(...cs.map((c) => arp(c.arp5))),
    bass(...cs.map((c) => run([c.bass]))),
  ];
}

const FOUR = 'k . . . k . . . k . . . k . . .';
const CLAP = '. . . . c . . . . . . . c . . .';
const OFFBEAT = '. . o . . . o . . . o . . . o .';

const full = (vol = 1) => [
  { drums: true, vol: 0.18 * vol, seq: FOUR },
  { drums: true, vol: 0.16 * vol, seq: CLAP },
  { drums: true, vol: 0.1 * vol, seq: OFFBEAT },
  { drums: true, vol: 0.05 * vol, seq: 'h h h h h h h h h h h h h h h h' },
];
const easy = (kick = 'k . . . . . . . k . . . . . . .') => [
  { drums: true, vol: 0.15, seq: kick },
  { drums: true, vol: 0.1, seq: CLAP },
  { drums: true, vol: 0.08, seq: OFFBEAT },
];

// ------------------------------------------------------------------ home: Fm Db Ab Eb, then Db Eb Fm C
const HOME_A = bed(['Fm', 'Db', 'Ab', 'Eb']);
const HOME_B = bed(['Db', 'Eb', 'Fm', 'C']);
const home = {
  A: [...HOME_A, lead(
    l16([0, 'C5', 6], [6, 'F5', 2], [8, 'Ab5', 4], [12, 'G5', 2], [14, 'F5', 2]),
    l16([0, 'F5', 6], [6, 'Db5', 2], [8, 'F5', 4], [12, 'Ab5', 4]),
    l16([0, 'Eb5', 6], [6, 'Ab5', 2], [8, 'C6', 4], [12, 'Bb5', 2], [14, 'Ab5', 2]),
    l16([0, 'G5', 6], [6, 'Bb5', 2], [8, 'G5', 4], [12, 'Eb5', 4]),
  ), ...easy()],
  // The answer: same chords, a more syncopated tune.
  V: [...HOME_A, lead(
    l16([0, 'F5', 2], [2, 'Ab5', 2], [4, 'C6', 4], [8, 'Bb5', 4], [12, 'Ab5', 4]),
    l16([0, 'Db6', 6], [6, 'C6', 2], [8, 'Ab5', 4], [12, 'F5', 4]),
    l16([0, 'Eb6', 4], [4, 'C6', 4], [8, 'Ab5', 4], [12, 'C6', 4]),
    l16([0, 'Bb5', 6], [6, 'G5', 2], [8, 'Bb5', 4], [12, 'Eb6', 4]),
  ), ...easy('k . . . . . k . k . . . . . . .')],
  B: [...HOME_B, lead(
    l16([0, 'Ab5', 4], [4, 'F5', 4], [8, 'Db5', 4], [12, 'F5', 2], [14, 'Ab5', 2]),
    l16([0, 'Bb5', 4], [4, 'G5', 4], [8, 'Eb5', 4], [12, 'G5', 2], [14, 'Bb5', 2]),
    l16([0, 'C6', 4], [4, 'Ab5', 4], [8, 'F5', 4], [12, 'Ab5', 2], [14, 'C6', 2]),
    l16([0, 'G5', 4], [4, 'E5', 4], [8, 'C5', 4], [12, 'E5', 2], [14, 'G5', 2]),
  ), ...easy()],
};

// ------------------------------------------------------------------ countdown: Fm Db Bbm C, the last bar rolls the snare
const cdDrums = [
  { drums: true, vol: 0.17, seq: 'k . . . k . . . k . . . k . . .' },
  { drums: true, vol: 0.12, seq: bars(rep('. . . . s . . . . . . . s . . .', 3), 's . s . s . s . s s s s s s s s') },
  { drums: true, vol: 0.06, seq: 'h . h . h . h . h . h . h . h .' },
];
const stab = (o, ...b) => ({ wave: 'sawtooth', vol: 0.045, lp: 3000, gate: 0.6, decay: 0.1, sustain: 0.5, ...o, seq: bars(...b) });
const R1 = [[0, 2], [3, 2], [6, 2], [10, 2], [12, 4]];
const R2 = [[0, 3], [4, 1], [6, 2], [8, 3], [12, 4]];
const cdBed = (prog) => {
  const cs = prog.map((s) => chord(s, { bass: 34, arp: 60 })); // the bass note of Bbm is Bb1
  return [
    pad(...cs.map((c) => hold(c.pad))),
    bass(...cs.map((c) => run([c.bass]))),
    arpeggio(...cs.map((c) => arp8(c.arp4))),
  ];
};
const CD_A = cdBed(['Fm', 'Db', 'Bbm', 'C']);
const countdown = {
  A: [...CD_A, stab({}, hits('C5', R1), hits('Db5', R1), hits('F5', R1), hits('G5', R1)), ...cdDrums],
  V: [...CD_A, stab({}, hits('Ab5', R2), hits('F5', R2), hits('Db6', R2), hits('E5', R2)), ...cdDrums],
  // Bbm Db Fm C: darker, and the stabs climb.
  B: [...cdBed(['Bbm', 'Db', 'Fm', 'C']), stab({},
    hits('F5', R1), hits('Ab5', R1), hits('C6', R1), hits('G5', R2)), ...cdDrums],
};

// ------------------------------------------------------------------ flight: Cm Ab Eb Bb
const FL_A = bed(['Cm', 'Ab', 'Eb', 'Bb'], { arp: 55 });
const flight = {
  A: [...FL_A, lead(
    l16([0, 'G5', 4], [4, 'C6', 4], [8, 'Bb5', 4], [12, 'G5', 2], [14, 'Eb5', 2]),
    l16([0, 'Ab5', 4], [4, 'C6', 4], [8, 'Eb6', 4], [12, 'C6', 2], [14, 'Ab5', 2]),
    l16([0, 'G5', 4], [4, 'Bb5', 4], [8, 'Eb6', 4], [12, 'Bb5', 2], [14, 'G5', 2]),
    l16([0, 'D6', 4], [4, 'C6', 2], [6, 'Bb5', 2], [8, 'F5', 4], [12, 'Bb5', 4]),
  ), ...full()],
  V: [...FL_A, lead(
    l16([0, 'Eb6', 2], [2, 'D6', 2], [4, 'C6', 4], [8, 'G5', 4], [12, 'C6', 4]),
    l16([0, 'C6', 2], [2, 'Eb6', 2], [4, 'Ab5', 4], [8, 'C6', 8]),
    l16([0, 'Bb5', 4], [4, 'G5', 4], [8, 'Bb5', 2], [10, 'Eb6', 6]),
    l16([0, 'F6', 6], [6, 'D6', 2], [8, 'Bb5', 4], [12, 'F5', 4]),
  ), ...full()],
  // Fm Db Ab Bb: the bridge climbs, and leads back to Cm.
  B: [...bed(['Fm', 'Db', 'Ab', 'Bb'], { arp: 55 }), lead(
    l16([0, 'C6', 4], [4, 'F6', 4], [8, 'Eb6', 4], [12, 'C6', 4]),
    l16([0, 'Db6', 4], [4, 'Ab5', 4], [8, 'F5', 8]),
    l16([0, 'Eb6', 4], [4, 'C6', 4], [8, 'Ab5', 4], [12, 'C6', 4]),
    l16([0, 'D6', 4], [4, 'F6', 4], [8, 'D6', 4], [12, 'Bb5', 4]),
  ), ...full()],
};

// ------------------------------------------------------------------ space: Dm Bb F C
const spBed = (prog) => {
  const cs = prog.map((s) => chord(s, { bass: 41 }));
  return [
    pad(...cs.map((c) => hold(c.pad))),
    { wave: 'pulse12', vol: 0.03, lp: 3000, gate: 0.7, seq: bars(...cs.map((c) => arp8(c.arp4))) },
    bass(...cs.map((c) => hold(c.bass))),
    { drums: true, vol: 0.12, seq: 'k . . . . . . . . . . . . . . .' },
    { drums: true, vol: 0.08, seq: '. . . . . . . . . . . . . . o .' },
  ];
};
const sLead = (...b) => ({ wave: 'triangle', vol: 0.08, vibrato: 0.007, decay: 0.3, sustain: 0.5, seq: bars(...b) });
const SP_A = spBed(['Dm', 'Bb', 'F', 'C']);
const space = {
  A: [...SP_A, sLead(
    l16([0, 'A5', 8], [8, 'F5', 4], [12, 'A5', 4]),
    l16([0, 'Bb5', 8], [8, 'D6', 8]),
    l16([0, 'C6', 6], [6, 'A5', 2], [8, 'F5', 8]),
    l16([0, 'E5', 8], [8, 'G5', 8]),
  )],
  V: [...SP_A, sLead(
    l16([0, 'F5', 4], [4, 'A5', 4], [8, 'D6', 8]),
    l16([0, 'D6', 6], [6, 'C6', 2], [8, 'Bb5', 8]),
    l16([0, 'A5', 4], [4, 'C6', 4], [8, 'F6', 8]),
    l16([0, 'G5', 4], [4, 'E5', 4], [8, 'C6', 8]),
  )],
  // Gm Dm Bb A: the A major leads back to Dm.
  B: [...spBed(['Gm', 'Dm', 'Bb', 'A']), sLead(
    l16([0, 'D6', 8], [8, 'Bb5', 8]),
    l16([0, 'A5', 6], [6, 'F5', 2], [8, 'D5', 8]),
    l16([0, 'F5', 4], [4, 'D6', 4], [8, 'C6', 8]),
    l16([0, 'E5', 4], [4, 'A5', 4], [8, 'C#6', 8]),
  )],
};

export const SYNTH = {
  home: {
    bpm: 98,
    // The second half is a tone higher (Gm).
    sections: { ...home, A2: up(home.A, 2), V2: up(home.V, 2), B2: up(home.B, 2) },
    form: ['A', 'V', 'B', ['A', 'V'], 'A2', 'V2', 'B2'],
  },
  countdown: {
    bpm: 112,
    sections: { ...countdown, A2: up(countdown.A, 2), V2: up(countdown.V, 2) },
    form: ['A', 'V', 'A2', 'V2', 'B'],
  },
  flight: {
    bpm: 126,
    // The big lift: everything a tone higher (Dm).
    sections: { ...flight, A2: up(flight.A, 2), V2: up(flight.V, 2) },
    form: ['A', 'V', 'B', 'A2', 'V2', 'B'],
  },
  space: {
    bpm: 84, echo: { steps: 3, feedback: 0.45, mix: 0.45 },
    sections: { ...space, A2: up(space.A, 2), V2: up(space.V, 2) },
    form: ['A', 'V', 'B', 'A2', 'V2', 'B'],
  },
};
