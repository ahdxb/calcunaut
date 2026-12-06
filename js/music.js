// The soundtrack, written as chiptune step patterns and played by js/audio.js.
//
// Each track has a tempo (bpm) and parts. A part's `seq` is a loop of 16th-note
// steps (16 per bar): a note name like "E5" starts a note, "-" holds it, "."
// is a rest. Drum parts use k (kick), s (snare), h (closed hat), o (open hat).
// Parts may have different lengths; each loops on its own.
//
// Instead of `parts`, a track can have `sections` (name -> parts) and a `form`
// listing the order they play in. A form entry that is a list picks one of its
// sections at random each time round, so long loops don't repeat exactly.
//
// Part options: wave (pulse12, pulse25, square, triangle, sine, sawtooth), vol,
// gate (fraction of the note length that sounds), sustain, decay, vibrato (depth),
// attack and release (seconds, for slow strings and pads), unison (cents: doubles
// each note a little sharp and flat), lp (low-pass cutoff in Hz) and drive
// (distortion), and pump (0 to 1: the part dips on every beat and swells back, like a
// pad ducked by the kick; needs no other option). Notes joined with + sound
// together as a chord ("C4+E4+G4").
// Track options: bpm, echo, swing (how late the off-beat 16ths come, 0 to 0.5).
// More drums: c (clap), g (gated-reverb snare), t (tom), T (low tom), x (crash).
//
// These are the chiptune tracks. The other soundtracks (js/soundtracks.js) keep
// theirs in js/soundtracks/ and replace them by name: 'flight' becomes 'rock/flight'.

export const bars = (...b) => b.join('  ');

/** One bar of 16ths running up and down a five-note chord shape. */
export const arp = (n) => [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1].map((i) => n[i]).join(' ');

/** One bar of 8th notes going up and back down a four-note chord shape. */
export const arp8 = (n) => [0, 1, 2, 3, 2, 1, 0, 1].map((i) => `${n[i]} .`).join(' ');

/** One bar of bouncing 8th-note octaves on a root, e.g. bounce('E', 2). */
export const bounce = (root, oct) => Array.from({ length: 8 }, (_, i) => `${root}${oct + (i % 2)} .`).join(' ');

export const TRACKS = {
  // Home screen: calm, a little dreamy. A is the main tune over Am F C G, A2 a
  // livelier answer to it, B a bridge over new chords, C a quiet interlude.
  home: {
    bpm: 96,
    form: ['A', 'A2', 'B', 'C', ['A2', 'A'], ['B', 'C']],
    sections: {
      A: [
        {
          wave: 'pulse25', vol: 0.065, vibrato: 0.008, decay: 0.15, sustain: 0.6,
          seq: bars(
            'E5 - - - D5 - C5 - D5 - - - E5 - - -',
            'C5 - - - . . A4 - C5 - - - - - - -',
            'G4 - - - C5 - E5 - G5 - - - E5 - D5 -',
            'D5 - - - - - - - . . . . . . . .',
            'E5 - - - D5 - C5 - A5 - - - G5 - E5 -',
            'F5 - - - E5 - C5 - A4 - - - - - - -',
            'G4 - - - C5 - D5 - E5 - - - G5 - - -',
            'D5 - - - - - B4 - D5 - - - - - - -',
          ),
        },
        {
          wave: 'pulse12', vol: 0.03, gate: 0.6,
          seq: bars(
            arp(['A3', 'C4', 'E4', 'A4', 'C5']),
            arp(['F3', 'A3', 'C4', 'F4', 'A4']),
            arp(['C4', 'E4', 'G4', 'C5', 'E5']),
            arp(['G3', 'B3', 'D4', 'G4', 'B4']),
          ),
        },
        {
          wave: 'triangle', vol: 0.2, gate: 0.8,
          seq: bars(
            'A2 - - - . . A2 - E2 - - - . . A2 -',
            'F2 - - - . . F2 - C3 - - - . . F2 -',
            'C3 - - - . . C3 - G2 - - - . . C3 -',
            'G2 - - - . . G2 - D3 - - - . . G2 -',
          ),
        },
        { drums: true, vol: 0.16, seq: 'k . . . h . . . . . k . h . . .' },
      ],

      // Same chords, a higher answering tune, walking bass, a soft backbeat.
      A2: [
        {
          wave: 'pulse25', vol: 0.06, vibrato: 0.008, decay: 0.15, sustain: 0.6,
          seq: bars(
            'C6 - - - B5 - A5 - E5 - - - A5 - - -',
            'A5 - - - G5 - F5 - C5 - - - - - - -',
            'E5 - - - G5 - C6 - - - - - B5 - G5 -',
            'D5 - - - - - - - G5 - - - - - - -',
            'C6 - - - B5 - A5 - E5 - - - C6 - - -',
            'A5 - - - C6 - F6 - - - - - E6 - C6 -',
            'G5 - - - E5 - C5 - G5 - - - E5 - D5 -',
            'D5 - - - - - - - - - - - . . . .',
          ),
        },
        {
          wave: 'pulse12', vol: 0.03, gate: 0.7,
          seq: bars(
            arp8(['A3', 'C4', 'E4', 'A4']),
            arp8(['F3', 'A3', 'C4', 'F4']),
            arp8(['C4', 'E4', 'G4', 'C5']),
            arp8(['G3', 'B3', 'D4', 'G4']),
          ),
        },
        {
          wave: 'triangle', vol: 0.2, gate: 0.85,
          seq: bars(
            'A2 - - - E3 - - - A2 - - - C3 - - -',
            'F2 - - - C3 - - - F2 - - - A2 - - -',
            'C3 - - - G2 - - - C3 - - - E3 - - -',
            'G2 - - - D3 - - - G2 - - - B2 - - -',
          ),
        },
        { drums: true, vol: 0.15, seq: 'k . h . s . h . . . k . s . h .' },
      ],

      // Bridge: new chords (F G Em Am, Dm G C E), long singing notes. The E
      // major at the end leads back home to A minor.
      B: [
        {
          wave: 'pulse25', vol: 0.06, vibrato: 0.01, decay: 0.2, sustain: 0.6,
          seq: bars(
            'C5 - - - - - - - A4 - - - C5 - - -',
            'D5 - - - - - - - B4 - - - D5 - - -',
            'E5 - - - - - G5 - - - - - B5 - - -',
            'A5 - - - - - - - - - - - - - - -',
            'F5 - - - - - E5 - D5 - - - - - - -',
            'D5 - - - - - C5 - B4 - - - - - - -',
            'C5 - - - E5 - - - G5 - - - C6 - - -',
            'B5 - - - - - - - G#5 - - - - - - -',
          ),
        },
        {
          wave: 'pulse12', vol: 0.028, gate: 0.6,
          seq: bars(
            arp(['F3', 'A3', 'C4', 'F4', 'A4']),
            arp(['G3', 'B3', 'D4', 'G4', 'B4']),
            arp(['E3', 'G3', 'B3', 'E4', 'G4']),
            arp(['A3', 'C4', 'E4', 'A4', 'C5']),
            arp(['D4', 'F4', 'A4', 'D5', 'F5']),
            arp(['G3', 'B3', 'D4', 'G4', 'B4']),
            arp(['C4', 'E4', 'G4', 'C5', 'E5']),
            arp(['E3', 'G#3', 'B3', 'E4', 'G#4']),
          ),
        },
        {
          wave: 'triangle', vol: 0.2, gate: 0.9,
          seq: bars(
            'F2 - - - - - - - - - - - C3 - - -',
            'G2 - - - - - - - - - - - D3 - - -',
            'E2 - - - - - - - - - - - B2 - - -',
            'A2 - - - - - - - - - - - E2 - - -',
            'D2 - - - - - - - - - - - A2 - - -',
            'G2 - - - - - - - - - - - D3 - - -',
            'C3 - - - - - - - - - - - G2 - - -',
            'E2 - - - - - - - - - - - B2 - - -',
          ),
        },
        { drums: true, vol: 0.14, seq: 'k . . . h . . . k . . . h . . .' },
      ],

      // Interlude: no tune and no drums, just the chords and a soft bell.
      C: [
        {
          wave: 'triangle', vol: 0.06, decay: 0.4, sustain: 0.3,
          seq: bars(
            'A5 - - - - - - - . . . . E5 - - -',
            'C6 - - - - - - - . . . . A5 - - -',
            'G5 - - - - - - - . . . . E5 - - -',
            'B5 - - - - - - - . . . . D5 - - -',
          ),
        },
        {
          wave: 'pulse12', vol: 0.03, gate: 0.7,
          seq: bars(
            arp8(['A3', 'C4', 'E4', 'A4']),
            arp8(['F3', 'A3', 'C4', 'F4']),
            arp8(['C4', 'E4', 'G4', 'C5']),
            arp8(['G3', 'B3', 'D4', 'G4']),
          ),
        },
        {
          wave: 'triangle', vol: 0.18, gate: 1,
          seq: bars(
            'A2 - - - - - - - - - - - - - - -',
            'F2 - - - - - - - - - - - - - - -',
            'C3 - - - - - - - - - - - - - - -',
            'G2 - - - - - - - - - - - - - - -',
          ),
        },
      ],
    },
  },

  // On the launch pad: a tense pulse while the countdown runs. D minor.
  countdown: {
    bpm: 120,
    parts: [
      {
        wave: 'pulse25', vol: 0.055, gate: 0.5,
        seq: bars(
          'A4 . . . . . . . A4 . . . Bb4 . A4 .',
          'F4 . . . . . . . F4 . . . G4 . F4 .',
          'G4 . . . . . . . G4 . . . A4 . G4 .',
          'E4 . . . . . . . C#5 . . . . . . .',
        ),
      },
      {
        wave: 'triangle', vol: 0.2, gate: 0.6,
        seq: bars(bounce('D', 2), bounce('Bb', 1), bounce('C', 2), bounce('A', 1)),
      },
      { drums: true, vol: 0.18, seq: 'k . h . k . h . k . h . k . h h' },
    ],
  },

  // Climbing through the sky: driving and heroic. Em C G D.
  flight: {
    bpm: 140,
    parts: [
      {
        wave: 'pulse25', vol: 0.07, vibrato: 0.008, decay: 0.12, sustain: 0.65,
        seq: bars(
          'B4 - - - E5 - - - G5 - - - F#5 - E5 -',
          'G5 - - - - - E5 - C5 - - - - - - -',
          'D5 - - - G5 - - - B5 - - - A5 - G5 -',
          'A5 - - - - - - - F#5 - - - - - - -',
          'B4 - - - E5 - - - G5 - - - B5 - - -',
          'C6 - - - B5 - G5 - E5 - - - G5 - - -',
          'B5 - - - A5 - G5 - D5 - - - G5 - A5 -',
          'F#5 - - - - - - - D5 - E5 - F#5 - A5 -',
        ),
      },
      {
        wave: 'pulse12', vol: 0.028, gate: 0.5,
        seq: bars(
          arp(['E4', 'G4', 'B4', 'E5', 'G5']),
          arp(['C4', 'E4', 'G4', 'C5', 'E5']),
          arp(['D4', 'G4', 'B4', 'D5', 'G5']),
          arp(['D4', 'F#4', 'A4', 'D5', 'F#5']),
        ),
      },
      {
        wave: 'triangle', vol: 0.22, gate: 0.7,
        seq: bars(bounce('E', 2), bounce('C', 2), bounce('G', 2), bounce('D', 2)),
      },
      { drums: true, vol: 0.2, seq: 'k . h . s . h . k k h . s . h h' },
    ],
  },

  // Out in space: floaty, with echo, but still a light pulse. Fmaj7 Em7 Dm7 Cmaj7.
  space: {
    bpm: 100,
    echo: { steps: 3, feedback: 0.35, mix: 0.4 },
    parts: [
      {
        wave: 'triangle', vol: 0.11, vibrato: 0.006, decay: 0.3, sustain: 0.5,
        seq: bars(
          'E5 - - - - - - - - - - - G5 - - -',
          'B5 - - - - - - - A5 - - - G5 - - -',
          'A5 - - - - - - - - - - - - - - -',
          '. . . . . . . . G5 - - - E5 - - -',
          'C6 - - - - - - - B5 - - - A5 - - -',
          'G5 - - - - - - - - - - - E5 - - -',
          'F5 - - - - - - - A5 - - - C6 - - -',
          'B5 - - - - - - - - - - - - - - -',
        ),
      },
      {
        wave: 'pulse12', vol: 0.022, gate: 0.4,
        seq: bars(
          arp(['F4', 'A4', 'C5', 'E5', 'A5']),
          arp(['E4', 'G4', 'B4', 'D5', 'G5']),
          arp(['D4', 'F4', 'A4', 'C5', 'F5']),
          arp(['C4', 'E4', 'G4', 'B4', 'E5']),
        ),
      },
      {
        wave: 'triangle', vol: 0.2, gate: 0.9, sustain: 0.8,
        seq: bars(
          'F2 - - - - - - - - - - - C3 - - -',
          'E2 - - - - - - - - - - - B2 - - -',
          'D2 - - - - - - - - - - - A2 - - -',
          'C2 - - - - - - - - - - - G2 - - -',
        ),
      },
      { drums: true, vol: 0.13, seq: 'k . . . . . h . . . k . . . h .' },
    ],
  },

  // Easy mission (Laika) versions: same moments, less pressure.

  // Launch pad, calm: hopeful and unhurried; the countdown ticks bring the tension. C Am F G.
  'countdown-calm': {
    bpm: 88,
    parts: [
      {
        wave: 'pulse25', vol: 0.05, vibrato: 0.006, decay: 0.2, sustain: 0.55,
        seq: bars(
          'E5 - - - - - G5 - - - - - E5 - - -',
          'C5 - - - - - - - . . . . . . . .',
          'A4 - - - - - C5 - - - - - F5 - - -',
          'D5 - - - - - - - . . . . . . . .',
        ),
      },
      {
        wave: 'pulse12', vol: 0.025, gate: 0.6,
        seq: bars(
          arp8(['C4', 'E4', 'G4', 'C5']),
          arp8(['A3', 'C4', 'E4', 'A4']),
          arp8(['F3', 'A3', 'C4', 'F4']),
          arp8(['G3', 'B3', 'D4', 'G4']),
        ),
      },
      {
        wave: 'triangle', vol: 0.16, gate: 0.9, sustain: 0.8,
        seq: bars(
          'C3 - - - - - - - G2 - - - - - - -',
          'A2 - - - - - - - E2 - - - - - - -',
          'F2 - - - - - - - C3 - - - - - - -',
          'G2 - - - - - - - D3 - - - - - - -',
        ),
      },
      { drums: true, vol: 0.1, seq: 'k . . . . . . . . . . . h . . .' },
    ],
  },

  // Flight, calm: cheerful and bouncy rather than driving. G Em C D.
  'flight-calm': {
    bpm: 112,
    parts: [
      {
        wave: 'pulse25', vol: 0.06, vibrato: 0.007, decay: 0.15, sustain: 0.6,
        seq: bars(
          'B4 - - - D5 - G5 - - - - - D5 - - -',
          'E5 - - - - - D5 - B4 - - - - - - -',
          'C5 - - - E5 - G5 - - - - - E5 - C5 -',
          'D5 - - - - - - - A4 - - - - - - -',
          'B4 - - - D5 - G5 - - - - - B5 - - -',
          'G5 - - - F#5 - E5 - - - - - B4 - - -',
          'C5 - - - E5 - G5 - - - - - A5 - G5 -',
          'F#5 - - - - - - - A5 - - - - - - -',
        ),
      },
      {
        wave: 'pulse12', vol: 0.024, gate: 0.5,
        seq: bars(
          arp8(['G4', 'B4', 'D5', 'G5']),
          arp8(['E4', 'G4', 'B4', 'E5']),
          arp8(['C4', 'E4', 'G4', 'C5']),
          arp8(['D4', 'F#4', 'A4', 'D5']),
        ),
      },
      {
        wave: 'triangle', vol: 0.18, gate: 0.7,
        seq: bars(
          'G2 . . . G3 . . . G2 . . . D3 . . .',
          'E2 . . . E3 . . . E2 . . . B2 . . .',
          'C3 . . . C3 . . . G2 . . . C3 . . .',
          'D3 . . . D3 . . . A2 . . . D3 . . .',
        ),
      },
      { drums: true, vol: 0.13, seq: 'k . . . h . . . s . . . h . . .' },
    ],
  },
};
