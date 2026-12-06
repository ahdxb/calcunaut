// Small builders for writing a bar of music without counting steps by hand.
// A bar is 16 steps (12 for a waltz); every builder checks that what it makes fits.
import { bars, arp, arp8 } from '../music.js';

export { bars, arp, arp8 };

/** One bar of `steps` steps: line(16, [step, note, length], ...) puts each note at its step, held for `length` steps. */
export function line(steps, ...notes) {
  const t = Array(steps).fill('.');
  for (const [at, tok, len = 1] of notes) {
    if (at < 0 || at + len > steps) throw new Error(`${tok} runs past the bar: ${at} + ${len} > ${steps}`);
    for (let i = 0; i < len; i++) {
      if (t[at + i] !== '.') throw new Error(`${tok} at step ${at} lands on another note`);
      t[at + i] = i ? '-' : tok;
    }
  }
  return t.join(' ');
}

export const l16 = (...notes) => line(16, ...notes);
export const l12 = (...notes) => line(12, ...notes);

/** The same note or chord several times in a bar: hits('E3', [[0, 2], [6, 4]]) = at step 0 for 2 steps, at step 6 for 4. */
export const hits = (tok, rhythm, steps = 16) => line(steps, ...rhythm.map(([at, len]) => [at, tok, len]));

/** One note or chord held for the whole bar (or `steps` steps). */
export const hold = (tok, steps = 16) => line(steps, [0, tok, steps]);

/** A short note on every 8th (every other step). */
export const eighths = (tok, steps = 16) => line(steps, ...Array.from({ length: steps / 2 }, (_, i) => [i * 2, tok, 1]));

/** The notes in turn, one per step, going round until the bar is full. */
export const run = (notes, steps = 16) => Array.from({ length: steps }, (_, i) => notes[i % notes.length]).join(' ');

/** The notes spread evenly over the bar, each held for its share. */
export function spread(steps, notes) {
  const each = steps / notes.length;
  if (!Number.isInteger(each)) throw new Error(`${notes.length} notes do not fit ${steps} steps`);
  return line(steps, ...notes.map((n, i) => [i * each, n, each]));
}

/** A bar written out n times. */
export const rep = (bar, n) => Array(n).fill(bar).join('  ');

// ------------------------------------------------------------------ keys and chords

const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** MIDI number of a note name like 'Eb4'. */
export function midi(note) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(note);
  if (!m) throw new Error(`Bad note: ${note}`);
  return PITCH[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
}

/** Note name for a MIDI number (flats, except F#). */
export const noteName = (n) => NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);

/** A written part with every note moved `semitones` up or down. Drums stay as they are. */
export const transposeSeq = (seq, semitones) => seq.replace(/[A-G][#b]?-?\d/g, (t) => noteName(midi(t) + semitones));

/** Parts (e.g. a whole section) in another key: up(section, 2) is the same music a tone higher. */
export const up = (parts, semitones) => parts.map((p) => (p.drums ? p : { ...p, seq: transposeSeq(p.seq, semitones) }));

/**
 * The notes of a major or minor triad from its symbol ('Fm', 'Db', 'C#', or with a seventh: 'Am7', 'Fmaj7', 'G7').
 * Each register is where the root sits: the root falls in the octave starting at that MIDI number (48 = C3).
 * Returns the chord as { pad, arp4, arp5, bass }: pad = the notes together (the seventh too),
 * arp4 = root, third, fifth and the root above (for arp8), arp5 = those and the third above (for arp), bass = the root.
 */
export function chord(symbol, { pad = 48, arp = 48, bass = 36 } = {}) {
  const m = /^([A-G][#b]?)(m)?(maj7|7)?$/.exec(symbol);
  if (!m) throw new Error(`Bad chord: ${symbol}`);
  const pc = midi(`${m[1]}4`) % 12;
  const third = m[2] ? 3 : 4;
  const seventh = m[3] === 'maj7' ? [11] : m[3] ? [10] : [];
  const root = (base) => base + ((pc - (base % 12) + 12) % 12);
  const r = root(pad), a = root(arp);
  return {
    pad: [r, r + third, r + 7, ...seventh.map((s) => r + s)].map(noteName).join('+'),
    arp4: [a, a + third, a + 7, a + 12].map(noteName),
    arp5: [a, a + third, a + 7, a + 12, a + 12 + third].map(noteName),
    bass: noteName(root(bass)),
  };
}

/** A rock power chord (root, fifth and octave together) from a root name: power('E') = 'E2+B2+E3'. */
export function power(rootName) {
  const r = 40 + ((midi(`${rootName}4`) % 12) - (40 % 12) + 12) % 12;
  return [r, r + 7, r + 12].map(noteName).join('+');
}
