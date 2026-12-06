// Players, game records and settings, kept in this browser's localStorage.

const KEY = 'calcunaut.v1';
const MAX_RECORDS = 300;
// Saved milestone numbers index MILESTONES in js/game.js. Set 2 put the Asteroid Belt in at 4, so a save
// from set 1 moves everything from Jupiter on up one.
const MILESTONE_SET = 2;

function blank() {
  return { milestoneSet: MILESTONE_SET, players: [], records: {}, boardForget: [], feedbackOut: [], feedbackForget: [], settings: { muted: false, music: true, lastPlayer: 'guest', lastLevel: 'laika', theme: 'auto', feedback: false, feedbackKey: null } };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    const s = JSON.parse(raw);
    if (!s.milestoneSet) {
      const up = (i) => (i >= 4 ? i + 1 : i);
      for (const p of s.players || []) if (p.maxMilestone != null) p.maxMilestone = up(p.maxMilestone);
      for (const list of Object.values(s.records || {})) for (const r of list) if (r.milestoneIdx != null) r.milestoneIdx = up(r.milestoneIdx);
      s.milestoneSet = MILESTONE_SET;
    }
    return { ...blank(), ...s, settings: { ...blank().settings, ...(s.settings || {}) } };
  } catch {
    return blank();
  }
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked (private mode): keep playing, just without saving.
  }
}

export const AVATAR_COLORS = ['#ff6a6a', '#ffb03a', '#ffe04a', '#6ad86a', '#4ac8f0', '#6a7aff', '#c86aff', '#ff7ac8'];

export function players() {
  return state.players.slice();
}

export function getPlayer(id) {
  return state.players.find((p) => p.id === id) || null;
}

/** look = the helmet parts picked in the editor: { helmet, face, ears, shell }. */
export function addPlayer(name, color, look) {
  const p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name.trim().slice(0, 14), color, look, created: Date.now() };
  state.players.push(p);
  state.records[p.id] = [];
  persist();
  return p;
}

/** Merge fields into a saved player (e.g. { rocket, maxMilestone }). */
export function updatePlayer(id, patch) {
  const p = getPlayer(id);
  if (!p) return;
  Object.assign(p, patch);
  persist();
}

/** The player's Spotter's log: { sightingId: first-seen timestamp }. */
export function sightings(id) {
  return { ...(getPlayer(id)?.seen || {}) };
}

/** Log a sighting for a saved player. Returns true the first time they spot it. */
export function addSighting(id, sightingId) {
  const p = getPlayer(id);
  if (!p) return false;
  p.seen ||= {};
  if (p.seen[sightingId]) return false;
  p.seen[sightingId] = Date.now();
  persist();
  return true;
}

/** The player's logbook: { stopId: when its stamp was earned }. */
export function stamps(id) {
  return { ...(getPlayer(id)?.stamps || {}) };
}

/** Stamp a saved player's logbook for a stop. Returns true the first time. */
export function addStamp(id, stopId) {
  const p = getPlayer(id);
  if (!p) return false;
  p.stamps ||= {};
  if (p.stamps[stopId]) return false;
  p.stamps[stopId] = Date.now();
  persist();
  return true;
}

export function removePlayer(id) {
  state.players = state.players.filter((p) => p.id !== id);
  delete state.records[id];
  if (state.settings.lastPlayer === id) state.settings.lastPlayer = 'guest';
  persist();
}

export function addRecord(playerId, rec) {
  if (!getPlayer(playerId)) return;
  const list = (state.records[playerId] ||= []);
  list.push(rec);
  if (list.length > MAX_RECORDS) list.splice(0, list.length - MAX_RECORDS);
  persist();
}

export function records(playerId) {
  return (state.records[playerId] || []).slice();
}

export function bestScore(playerId, levelId) {
  return records(playerId).filter((r) => r.level === levelId).reduce((m, r) => Math.max(m, r.score), 0);
}

// World leaderboard keys whose scores should be taken off the board on the next sync.
export function toForget() {
  return (state.boardForget || []).slice();
}

export function forgetLater(key) {
  state.boardForget ||= [];
  if (!state.boardForget.includes(key)) state.boardForget.push(key);
  persist();
}

export function unforget(key) {
  state.boardForget = (state.boardForget || []).filter((k) => k !== key);
  persist();
}

// Feedback messages written on this device and not sent yet: [{ id, message, mood }].
const MAX_QUEUED = 10;

export function feedbackOut() {
  return (state.feedbackOut || []).slice();
}

export function queueFeedback(msg) {
  state.feedbackOut ||= [];
  state.feedbackOut.push(msg);
  if (state.feedbackOut.length > MAX_QUEUED) state.feedbackOut.splice(0, state.feedbackOut.length - MAX_QUEUED);
  persist();
}

export function dropFeedback(id) {
  state.feedbackOut = (state.feedbackOut || []).filter((m) => m.id !== id);
  persist();
}

export function clearFeedback() {
  state.feedbackOut = [];
  persist();
}

// Feedback keys whose messages should be deleted from the server on the next sync.
export function feedbackToForget() {
  return (state.feedbackForget || []).slice();
}

export function forgetFeedbackLater(key) {
  state.feedbackForget ||= [];
  if (!state.feedbackForget.includes(key)) state.feedbackForget.push(key);
  persist();
}

export function unforgetFeedback(key) {
  state.feedbackForget = (state.feedbackForget || []).filter((k) => k !== key);
  persist();
}

export function setting(key) {
  return state.settings[key];
}

export function setSetting(key, value) {
  state.settings[key] = value;
  persist();
}
