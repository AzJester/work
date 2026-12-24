// The live feed: where it is, how to ask it and which reports count. The 3D
// page and the 2D plan share this, so nothing here may need three.js.
import { normalize } from '../../adsb.js';
import { stampFix } from './fidelity.js';

const RELAY = 'https://hqqwlkmggwgaoiyzgrhy.supabase.co/functions/v1/adsb-relay';

// A link can name another receiver with ?feed=, and a host page can preset one.
export function feedAddress(search, preset) {
  const asked = new URLSearchParams(search).get('feed') ?? '';
  return /^https?:\/\//.test(asked) ? asked : preset || RELAY;
}
export function hostOf(address) {
  try { return new URL(address).hostname; } catch { return 'feed'; }
}

export async function fetchFeed(address, timeoutMs = 12000) {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(address, { cache: 'no-store', signal: ctl.signal });
    if (!r.ok) throw new Error(`the feed answered ${r.status}`);
    const j = await r.json();
    j.relayStale=r.headers.get('X-Relay-Stale')==='1';
    if (!Array.isArray(j.ac) && !Array.isArray(j.aircraft)) throw new Error('the feed returned no aircraft list');
    return j;
  } finally { clearTimeout(to); }
}

// The newest usable report of each aircraft in one answer.
export function newestReports(payload, provider, receivedMs, now) {
  const newest = new Map();
  for (const raw of payload.ac || payload.aircraft || []) {
    const r = normalize(raw);
    if (!r) continue;
    stampFix(r,payload,provider,receivedMs,now);
    if (r.seenPos > 45 || Math.hypot(r.x, r.n) > 62000) continue;
    const other = newest.get(r.hex);
    if (!other || (r.fixMs ?? 0) > (other.fixMs ?? 0)) newest.set(r.hex,r);
  }
  return [...newest.values()];
}

// The feeds ask for a credit with a link.
const HOMES = { 'adsb.fi': 'https://adsb.fi', 'adsb.lol': 'https://adsb.lol', 'airplanes.live': 'https://airplanes.live' };
export function feedCredit(source) {
  const home = Object.hasOwn(HOMES,source) ? HOMES[source] : '';
  const el = document.createElement(home ? 'a' : 'span');
  el.textContent = source;
  if (home) { el.href = home; el.target = '_blank'; el.rel = 'noopener'; }
  return el;
}
