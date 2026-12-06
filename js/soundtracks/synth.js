// Synthwave, in the mood of the Drive soundtrack: a slow, brooding night drive. A distorted saw bass rolls along in 16ths and
// jumps an octave, wide saw pads and plucked arpeggios pump with the kick (sidechain), the snare is a big gated reverb,
// and the lead keeps to a few long, simple notes. Every track plays a long form: the tune, an answer, a bridge, and then
// a key change (up(section, n)).
import { bars, arp, arp8, hits, hold, l16, rep, chord, up, midi, noteName } from './helpers.js';

const SAW = 'sawtooth';
// Pads, arpeggios and the bass all have `pump`: they dip on every beat and swell back, as if the kick were ducking them.
const pad = (...b) => ({ wave: SAW, vol: 0.03, lp: 1500, unison: 14, attack: 0.2, release: 0.4, gate: 1, sustain: 0.9, decay: 0.4, pump: 0.6, seq: bars(...b) });
const arpeggio = (...b) => ({ wave: SAW, vol: 0.026, lp: 3200, gate: 0.5, decay: 0.1, sustain: 0.4, pump: 0.45, seq: bars(...b) });
const bass = (...b) => ({ wave: SAW, vol: 0.1, lp: 700, drive: 2.5, gate: 0.8, sustain: 0.85, pump: 0.4, seq: bars(...b) });
const lead = (...b) => ({ wave: SAW, vol: 0.04, lp: 3000, unison: 10, vibrato: 0.006, attack: 0.015, decay: 0.3, sustain: 0.65, release: 0.12, seq: bars(...b) });
const stab = (...b) => ({ wave: SAW, vol: 0.04, lp: 2600, unison: 8, gate: 0.6, decay: 0.1, sustain: 0.5, pump: 0.3, seq: bars(...b) });

/** A rolling 16th-note bass bar: l plays the root, h the octave above it, . rests. */
const roll = (root, pattern) => {
  const high = noteName(midi(root) + 12);
  return pattern.split('').map((c) => (c === 'l' ? root : c === 'h' ? high : '.')).join(' ');
};
const ROLL = 'lllhlllhlllhllhl'; // the driving one
const TRIPLET = 'llhllhllhllhllhl'; // three-and-three, for the countdown
const CALM = 'l.l.l.h.l.l.l.h.'; // 8ths, for the home screen

/** Pad, arpeggio and bass for a chord progression written as symbols: bed(['Am7', 'Fmaj7', 'C', 'G']). */
function bed(prog, { pattern = ROLL, quiet = false, ...registers } = {}) {
  const cs = prog.map((s) => chord(s, { pad: 48, arp: 55, bass: 31, ...registers }));
  return [
    pad(...cs.map((c) => hold(c.pad))),
    arpeggio(...cs.map((c) => arp(c.arp5))),
    bass(...cs.map((c) => (quiet ? hold(c.bass) : roll(c.bass, pattern)))),
  ];
}

const KICKS = 'k . . . k . . . k . . . k . . .';
const SNARE = '. . . . g . . . . . . . g . . .'; // gated reverb on 2 and 4
const CLAP = '. . . . c . . . . . . . c . . .';
const OFFBEAT = '. . o . . . o . . . o . . . o .';
const HATS = 'h . h . h . h . h . h . h . h .';
const SIXTEENTHS = 'h h h h h h h h h h h h h h h h';

/** The full beat: four on the floor, gated snare, a thin clap on top, open hats between the beats. */
const full = () => [
  { drums: true, vol: 0.18, seq: KICKS },
  { drums: true, vol: 0.15, seq: SNARE },
  { drums: true, vol: 0.05, seq: CLAP },
  { drums: true, vol: 0.08, seq: OFFBEAT },
  { drums: true, vol: 0.04, seq: SIXTEENTHS },
];
/** A slower beat: the kick leaves gaps, the hats are steady 8ths. */
const slow = (kick = 'k . . . . . . . k . . . . . k .') => [
  { drums: true, vol: 0.16, seq: kick },
  { drums: true, vol: 0.13, seq: SNARE },
  { drums: true, vol: 0.05, seq: CLAP },
  { drums: true, vol: 0.05, seq: HATS },
  { drums: true, vol: 0.06, seq: OFFBEAT },
];

// ------------------------------------------------------------------ home: Am Fmaj7 C G, then Dm Am F E
const HOME_A = bed(['Am7', 'Fmaj7', 'C', 'G'], { pattern: CALM });
const HOME_B = bed(['Dm7', 'Am7', 'Fmaj7', 'E'], { pattern: CALM });
const home = {
  A: [...HOME_A, lead(
    l16([0, 'E5', 6], [6, 'A5', 4], [10, 'G5', 6]),
    l16([0, 'F5', 6], [6, 'A5', 4], [10, 'C6', 6]),
    l16([0, 'E5', 6], [6, 'G5', 4], [10, 'E5', 2], [12, 'D5', 4]),
    l16([0, 'D5', 8], [8, 'B4', 4], [12, 'D5', 4]),
  ), ...slow()],
  // The answer: the same chords, higher, with more air in it.
  V: [...HOME_A, lead(
    l16([2, 'C6', 2], [4, 'B5', 4], [8, 'A5', 8]),
    l16([0, 'A5', 4], [4, 'C6', 4], [8, 'F6', 8]),
    l16([0, 'E6', 6], [6, 'D6', 2], [8, 'C6', 8]),
    l16([0, 'B5', 6], [6, 'D6', 2], [8, 'G5', 4], [12, 'A5', 2], [14, 'B5', 2]),
  ), ...slow('k . . . . . k . k . . . . . . .')],
  // The bridge: Dm Am F, and E major to lead back home.
  B: [...HOME_B, lead(
    l16([0, 'D5', 4], [4, 'F5', 4], [8, 'A5', 8]),
    l16([0, 'C6', 6], [6, 'A5', 2], [8, 'E5', 8]),
    l16([0, 'A5', 4], [4, 'F5', 4], [8, 'C5', 8]),
    l16([0, 'G#5', 6], [6, 'B5', 2], [8, 'E6', 8]),
  ), ...slow()],
  // The quiet part: no bass line, no snare to speak of, just the pad and a slow tune.
  D: [...bed(['Fmaj7', 'Em7', 'Dm7', 'E'], { quiet: true }), lead(
    l16([0, 'C6', 8], [8, 'A5', 8]),
    l16([0, 'B5', 8], [8, 'G5', 4], [12, 'E5', 4]),
    l16([0, 'A5', 8], [8, 'F5', 8]),
    l16([0, 'G#5', 12], [12, 'B5', 4]),
  ),
  { drums: true, vol: 0.1, seq: KICKS },
  { drums: true, vol: 0.1, seq: '. . . . . . . . . . . . g . . .' }],
};

// ------------------------------------------------------------------ countdown: Dm Bb Gm A, the last bar rolls the snare
const cdDrums = [
  { drums: true, vol: 0.17, seq: KICKS },
  { drums: true, vol: 0.13, seq: bars(rep(SNARE, 3), 's . s . s . s . s s s s s s s s') },
  { drums: true, vol: 0.05, seq: HATS },
];
const R1 = [[0, 2], [3, 2], [6, 2], [10, 2], [12, 4]];
const R2 = [[0, 3], [4, 1], [6, 2], [8, 3], [12, 4]];
/** Chord stabs on a rhythm, for a chord progression: stabs(['Dm', 'Bb', 'Gm', 'A'], [R1, R1, R1, R2]). */
const stabs = (prog, rhythms) => stab(...prog.map((s, i) => hits(chord(s, { pad: 60 }).pad, rhythms[i])));
const cdBed = (prog) => {
  const cs = prog.map((s) => chord(s, { pad: 48, arp: 60, bass: 31 }));
  return [
    pad(...cs.map((c) => hold(c.pad))),
    bass(...cs.map((c) => roll(c.bass, TRIPLET))),
    arpeggio(...cs.map((c) => arp8(c.arp4))),
  ];
};
const CD_A = ['Dm', 'Bb', 'Gm', 'A'];
const CD_B = ['Gm', 'Dm', 'Bb', 'A'];
const countdown = {
  A: [...cdBed(CD_A), stabs(CD_A, [R1, R1, R1, R1]), ...cdDrums],
  V: [...cdBed(CD_A), stabs(CD_A, [R2, R2, R2, R2]), ...cdDrums],
  // Gm Dm Bb A: darker, and the stabs climb.
  B: [...cdBed(CD_B), stabs(CD_B, [R1, R1, R2, R2]), ...cdDrums],
};

// ------------------------------------------------------------------ flight: Em C G D
const FL_A = bed(['Em', 'C', 'G', 'D']);
const flight = {
  A: [...FL_A, lead(
    l16([0, 'B5', 6], [6, 'E6', 4], [10, 'D6', 6]),
    l16([0, 'C6', 6], [6, 'G5', 4], [10, 'E5', 2], [12, 'G5', 4]),
    l16([0, 'B5', 6], [6, 'D6', 4], [10, 'G6', 6]),
    l16([0, 'A5', 6], [6, 'F#5', 4], [10, 'D5', 6]),
  ), ...full()],
  V: [...FL_A, lead(
    l16([0, 'G6', 4], [4, 'E6', 4], [8, 'B5', 8]),
    l16([0, 'E6', 6], [6, 'D6', 2], [8, 'C6', 4], [12, 'G5', 4]),
    l16([0, 'D6', 4], [4, 'B5', 4], [8, 'G5', 4], [12, 'B5', 4]),
    l16([0, 'F#6', 6], [6, 'E6', 2], [8, 'D6', 8]),
  ), ...full()],
  // C D Em B: the bridge climbs, and the B major leads back to Em.
  B: [...bed(['C', 'D', 'Em', 'B']), lead(
    l16([0, 'E6', 4], [4, 'G6', 4], [8, 'E6', 8]),
    l16([0, 'F#6', 4], [4, 'A6', 4], [8, 'F#6', 8]),
    l16([0, 'G6', 6], [6, 'E6', 2], [8, 'B5', 8]),
    l16([0, 'D#6', 6], [6, 'F#6', 2], [8, 'B5', 4], [12, 'D#6', 4]),
  ), ...full()],
};

// ------------------------------------------------------------------ space: Dm Bb F C
const spBed = (prog) => {
  const cs = prog.map((s) => chord(s, { bass: 41 }));
  return [
    pad(...cs.map((c) => hold(c.pad))),
    arpeggio(...cs.map((c) => arp8(c.arp4))),
    bass(...cs.map((c) => hold(c.bass))),
    { drums: true, vol: 0.12, seq: 'k . . . . . . . k . . . . . . .' },
    { drums: true, vol: 0.09, seq: '. . . . . . . . . . . . g . . .' },
    { drums: true, vol: 0.06, seq: '. . . . . . . . . . . . . . o .' },
  ];
};
const sLead = (...b) => ({ wave: 'triangle', vol: 0.08, vibrato: 0.007, decay: 0.3, sustain: 0.5, seq: bars(...b) });
const SP_A = spBed(['Dm7', 'Bb', 'Fmaj7', 'C']);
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
  B: [...spBed(['Gm7', 'Dm7', 'Bb', 'A']), sLead(
    l16([0, 'D6', 8], [8, 'Bb5', 8]),
    l16([0, 'A5', 6], [6, 'F5', 2], [8, 'D5', 8]),
    l16([0, 'F5', 4], [4, 'D6', 4], [8, 'C6', 8]),
    l16([0, 'E5', 4], [4, 'A5', 4], [8, 'C#6', 8]),
  )],
};

export const SYNTH = {
  home: {
    bpm: 92, echo: { steps: 3, feedback: 0.3, mix: 0.2 },
    // The second half is a tone higher (Bm).
    sections: { ...home, A2: up(home.A, 2), V2: up(home.V, 2), B2: up(home.B, 2) },
    form: ['A', 'V', 'B', 'D', ['A', 'V'], 'A2', 'V2', 'B2'],
  },
  countdown: {
    bpm: 108,
    sections: { ...countdown, A2: up(countdown.A, 2), V2: up(countdown.V, 2) },
    form: ['A', 'V', 'A2', 'V2', 'B'],
  },
  flight: {
    bpm: 112,
    // The big lift: everything a tone higher (F#m).
    sections: { ...flight, A2: up(flight.A, 2), V2: up(flight.V, 2) },
    form: ['A', 'V', 'B', 'A2', 'V2', 'B'],
  },
  space: {
    bpm: 84, echo: { steps: 3, feedback: 0.4, mix: 0.4 },
    sections: { ...space, A2: up(space.A, 2), V2: up(space.V, 2) },
    form: ['A', 'V', 'B', 'A2', 'V2', 'B'],
  },
};
