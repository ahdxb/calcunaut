// Small Supabase REST client shared by the world leaderboard and feedback.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const enabled = () => Boolean(SUPABASE_URL && SUPABASE_KEY);

const base = () => SUPABASE_URL.replace(/\/+$/, '') + '/rest/v1';
const headers = () => ({ apikey: SUPABASE_KEY, 'Content-Type': 'application/json' });

export class HttpError extends Error {
  constructor(status, text) { super(`HTTP ${status}: ${text}`); this.status = status; }
}

/**
 * True when the server turned the request down for good, so retrying won't help.
 * Not for 404 (the function isn't set up on the server yet), 408 or 429 (busy): those retry later.
 */
export const refused = (e) => e instanceof HttpError && e.status >= 400 && e.status < 500 && ![404, 408, 429].includes(e.status);

export async function call(path, init = {}) {
  const r = await fetch(base() + path, { ...init, headers: headers() });
  if (!r.ok) throw new HttpError(r.status, await r.text().catch(() => ''));
  return r.status === 204 ? null : r.json();
}

export const rpc = (fn, args) => call('/rpc/' + fn, { method: 'POST', body: JSON.stringify(args) });

export const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** A fresh random 32-character hex key. */
export const randomKey = () => hex(crypto.getRandomValues(new Uint8Array(16)));
