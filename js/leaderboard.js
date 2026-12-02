// World leaderboard: reads the top scores per mission and sends opted-in astronauts' best scores.
// Sending is idempotent: each sync compares local bests with what was last sent, so offline
// missions simply go up the next time the app is online. Schema: supabase/leaderboard.sql.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { LEVELS } from './exercises.js';
import * as store from './storage.js';

export const enabled = () => Boolean(SUPABASE_URL && SUPABASE_KEY);

const base = () => SUPABASE_URL.replace(/\/+$/, '') + '/rest/v1';
const headers = () => ({ apikey: SUPABASE_KEY, 'Content-Type': 'application/json' });

class HttpError extends Error {
  constructor(status, text) { super(`HTTP ${status}: ${text}`); this.status = status; }
}

async function call(path, init = {}) {
  const r = await fetch(base() + path, { ...init, headers: headers() });
  if (!r.ok) throw new HttpError(r.status, await r.text().catch(() => ''));
  return r.status === 204 ? null : r.json();
}

const rpc = (fn, args) => call('/rpc/' + fn, { method: 'POST', body: JSON.stringify(args) });

/** Top scores for a mission: [{ pid, name, color, score, updated_at }], best first. */
export function top(levelId, limit = 25) {
  const q = new URLSearchParams({
    select: 'pid,name,color,score,updated_at',
    level: 'eq.' + levelId,
    order: 'score.desc,updated_at.asc',
    limit: String(limit),
  });
  return call('/leaderboard?' + q);
}

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function sha256(text) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

/** Public ids of this device's astronauts on the board, to highlight their rows. */
export function myPids() {
  return new Set(store.players().filter((p) => p.board && p.boardPid).map((p) => p.boardPid));
}

/** Put a saved astronaut on the board and send their best scores. */
export async function join(playerId) {
  const p = store.getPlayer(playerId);
  if (!p) return;
  const key = p.boardKey || hex(crypto.getRandomValues(new Uint8Array(16)));
  store.unforget(key);
  store.updatePlayer(playerId, { board: true, boardKey: key, boardPid: await sha256(key), boardSent: {} });
  return sync();
}

/** Take an astronaut off the board (now, or on the next sync if offline). */
export function leave(playerId) {
  const p = store.getPlayer(playerId);
  if (!p) return;
  store.updatePlayer(playerId, { board: false, boardSent: {} });
  if (p.boardKey) store.forgetLater(p.boardKey);
  return sync();
}

let running = null;

/** Send pending removals and any new personal bests. Never throws. */
export function sync() {
  if (!enabled() || running) return running || Promise.resolve();
  running = doSync()
    .catch((e) => console.warn('Leaderboard sync stopped:', e.message))
    .finally(() => { running = null; });
  return running;
}

async function doSync() {
  for (const key of store.toForget()) {
    await rpc('forget_player', { p_key: key });
    store.unforget(key);
  }
  for (const p of store.players()) {
    if (!p.board || !p.boardKey) continue;
    for (const lv of LEVELS) {
      const best = store.records(p.id).filter((r) => r.level === lv.id).reduce((b, r) => (!b || r.score > b.score ? r : b), null);
      const sent = store.getPlayer(p.id)?.boardSent || {};
      if (!best || best.score <= 0 || best.score <= (sent[lv.id] ?? 0)) continue;
      try {
        await rpc('submit_score', {
          p_key: p.boardKey, p_level: lv.id, p_name: p.name, p_color: p.color,
          p_score: best.score, p_correct: best.correct, p_duration: Math.max(1, best.duration),
        });
      } catch (e) {
        // The server turned this score down (4xx): don't retry it forever. Anything else: try later.
        if (!(e instanceof HttpError) || e.status >= 500) throw e;
        console.warn(`Leaderboard refused ${p.name}'s ${lv.id} score:`, e.message);
      }
      const cur = store.getPlayer(p.id);
      if (cur?.board) store.updatePlayer(p.id, { boardSent: { ...(cur.boardSent || {}), [lv.id]: best.score } });
    }
  }
}
