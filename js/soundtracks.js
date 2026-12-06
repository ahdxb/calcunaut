// The soundtracks a player can pick in the hangar. The first is the chiptune music in js/music.js; the
// others are whole sets of tracks in js/soundtracks/, one for each moment of the game (home, countdown,
// flight, space). Each unlocks once the player has collected enough mission patches.
import { TRACKS } from './music.js';
import { LOFI } from './soundtracks/lofi.js';
import { SYNTH } from './soundtracks/synth.js';
import { ROCK } from './soundtracks/rock.js';
import { ORCHESTRA } from './soundtracks/orchestra.js';

/**
 * patches = mission patches needed to unlock it (null = always there). Order is the order the hangar shows them.
 * There are 18 patches in all: three tiers on each of the six missions.
 */
export const SOUNDTRACKS = [
  { id: 'chip', name: 'Chiptune', patches: null },
  { id: 'lofi', name: 'Lo-Fi', patches: 2 },
  { id: 'synth', name: 'Synthwave', patches: 5 },
  { id: 'rock', name: 'Rock', patches: 9 },
  { id: 'orch', name: 'Orchestra', patches: 14 },
];

export const soundtrackById = (id) => SOUNDTRACKS.find((s) => s.id === id) || SOUNDTRACKS[0];

const SETS = { lofi: LOFI, synth: SYNTH, rock: ROCK, orch: ORCHESTRA };

/** Every track of the other soundtracks, named like 'rock/flight'. */
export const GENRE_TRACKS = {};
for (const [id, set] of Object.entries(SETS)) {
  for (const [phase, def] of Object.entries(set)) GENRE_TRACKS[`${id}/${phase}`] = def;
}

/** A track by name: a chiptune one ('flight', 'flight-calm') or one of a soundtrack ('rock/flight'). */
export const trackDef = (name) => TRACKS[name] || GENRE_TRACKS[name];

/**
 * The track to play for a moment of the game (e.g. 'flight', or 'flight-calm' on the easiest mission) in
 * the chosen soundtrack. The other soundtracks have no easy versions: they use their one track for both.
 */
export function resolveTrack(name, soundtrack) {
  if (!soundtrack || soundtrack === 'chip') return name;
  const own = `${soundtrack}/${name.split('-')[0]}`;
  return GENRE_TRACKS[own] ? own : name;
}
