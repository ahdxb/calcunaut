// The hangar: astronaut ranks, paint jobs, exhaust trails, mission patches and soundtracks, and the career totals that earn them.
// Rocket designs unlock separately, mid-flight, from milestones (ROCKETS in render/rockets.js).
import { LEVELS } from './exercises.js';
import { MILESTONES } from './game.js';
import { PAINTS } from './render/rockets.js';
import { TRAILS } from './render/trails.js';
import { SOUNDTRACKS } from './soundtracks.js';

/** Ranks, earned by right answers over every mission. Each new rank also unlocks a paint job (PAINTS[].rank). */
export const RANKS = [
  { id: 'cadet', name: 'Cadet', answers: 0 },
  { id: 'pilot', name: 'Pilot', answers: 50 },
  { id: 'navigator', name: 'Navigator', answers: 150 },
  { id: 'commander', name: 'Commander', answers: 300 },
  { id: 'captain', name: 'Captain', answers: 600 },
  { id: 'admiral', name: 'Admiral', answers: 1000 },
];

/** Mission patches: one per mission and tier, for flying that mission as far as the milestone (index into MILESTONES). */
export const PATCH_TIERS = [
  { id: 'bronze', name: 'Bronze', milestone: 1 }, // Space Station
  { id: 'silver', name: 'Silver', milestone: 3 }, // Mars
  { id: 'gold', name: 'Gold', milestone: 5 }, // Saturn
];

/** A new player's (or this visit's guest's) career. */
export const blankCareer = () => ({ answers: 0, bestStreak: 0, farBy: {} });

/**
 * A saved player's career: { answers, bestStreak, farBy: { levelId: farthest milestone index } }.
 * Players from before the hangar have no saved totals yet, so they are worked out from their records.
 */
export function careerOf(p, records) {
  const farBy = { ...(p.farBy || {}) };
  for (const r of records) if ((r.milestoneIdx ?? -1) > (farBy[r.level] ?? -1)) farBy[r.level] = r.milestoneIdx;
  return {
    answers: p.answers ?? records.reduce((s, r) => s + (r.correct || 0), 0),
    bestStreak: Math.max(p.bestStreak || 0, ...records.map((r) => r.bestStreak || 0)),
    farBy,
  };
}

/** The career after one more mission (rec is the game's end-of-mission record). */
export function addMission(c, rec) {
  const farBy = { ...c.farBy };
  if ((rec.milestoneIdx ?? -1) > (farBy[rec.level] ?? -1)) farBy[rec.level] = rec.milestoneIdx;
  return { answers: c.answers + (rec.correct || 0), bestStreak: Math.max(c.bestStreak, rec.bestStreak || 0), farBy };
}

export function rankIndex(c) {
  let i = 0;
  while (i + 1 < RANKS.length && c.answers >= RANKS[i + 1].answers) i++;
  return i;
}

/** Right answers still needed for the next rank, or 0 at the top. */
export function toNextRank(c) {
  const next = RANKS[rankIndex(c) + 1];
  return next ? next.answers - c.answers : 0;
}

export const paintUnlocked = (c, paint) => paint.rank == null || rankIndex(c) >= paint.rank;
export const trailUnlocked = (c, trail) => trail.streak == null || c.bestStreak >= trail.streak;

/** A soundtrack unlocks once enough mission patches are collected (SOUNDTRACKS[].patches). */
export const soundtrackUnlocked = (c, s) => s.patches == null || patchCount(c) >= s.patches;

/** Best patch tier earned on a mission: -1 none, else an index into PATCH_TIERS. */
export function patchTier(c, levelId) {
  const far = c.farBy[levelId] ?? -1;
  let tier = -1;
  PATCH_TIERS.forEach((t, i) => { if (far >= t.milestone) tier = i; });
  return tier;
}

export function patchCount(c) {
  return LEVELS.reduce((n, lv) => n + patchTier(c, lv.id) + 1, 0);
}

export function patchHint(tier) {
  const m = MILESTONES[PATCH_TIERS[tier].milestone].name;
  return `Reach ${m === 'Space Station' ? 'the ' + m : m}`;
}

/**
 * Everything a mission earned, in the order to announce it: [{ kind: 'rank' | 'trail' | 'patch' | 'sound', item, ... }].
 * A new rank carries the paint job it unlocks. Patches only announce the best new tier per mission.
 */
export function newUnlocks(before, after) {
  const out = [];
  const r0 = rankIndex(before), r1 = rankIndex(after);
  for (let i = r0 + 1; i <= r1; i++) out.push({ kind: 'rank', item: RANKS[i], index: i, paint: PAINTS.find((p) => p.rank === i) });
  for (const t of TRAILS) if (!trailUnlocked(before, t) && trailUnlocked(after, t)) out.push({ kind: 'trail', item: t });
  for (const lv of LEVELS) {
    const t0 = patchTier(before, lv.id), t1 = patchTier(after, lv.id);
    if (t1 > t0) out.push({ kind: 'patch', item: PATCH_TIERS[t1], tier: t1, level: lv });
  }
  for (const s of SOUNDTRACKS) if (!soundtrackUnlocked(before, s) && soundtrackUnlocked(after, s)) out.push({ kind: 'sound', item: s });
  return out;
}
