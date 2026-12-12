// Pure helpers for the adsb-relay Edge Function, kept separate so node tests can import them.

// The relay serves one fixed area. It is not a general proxy: no caller-supplied host, path or coordinates.
export const AREA = Object.freeze({ name: "KPHX", lat: 33.4343, lon: -112.0116, radiusNm: 40 });

export const UPSTREAMS = Object.freeze({
  "adsb.lol": ({ lat, lon, radiusNm }) => `https://api.adsb.lol/v2/point/${lat}/${lon}/${radiusNm}`,
  "airplanes.live": ({ lat, lon, radiusNm }) => `https://api.airplanes.live/v2/point/${lat}/${lon}/${radiusNm}`,
  "adsb.fi": ({ lat, lon, radiusNm }) => `https://opendata.adsb.fi/api/v2/lat/${lat}/lon/${lon}/dist/${radiusNm}`,
});

// Order tried when ADSB_RELAY_UPSTREAMS is unset. Measured from a GitHub-hosted runner on 2026-11-11: adsb.lol did not
// answer, airplanes.live returned 403 (access by arrangement only), adsb.fi returned data. adsb.fi's terms: personal,
// non-commercial use, at most 1 request per second, credit with a link to adsb.fi.
export const DEFAULT_UPSTREAMS = Object.freeze(["adsb.lol", "adsb.fi"]);
export const UPSTREAM_HOME = Object.freeze({ "adsb.lol": "https://adsb.lol", "airplanes.live": "https://airplanes.live", "adsb.fi": "https://adsb.fi" });

// Put the upstream that last answered first for a while, so a dead one is not retried on every refresh.
export function withSticky(order, sticky) {
  return sticky && order.includes(sticky) ? [sticky, ...order.filter((name) => name !== sticky)] : [...order];
}
export const DEFAULT_ALLOWED_ORIGINS = Object.freeze(["https://azjester.github.io"]);

// Fields the twin uses. Everything else from upstream is dropped to keep responses small.
export const KEEP = Object.freeze([
  "hex", "type", "flight", "r", "t", "category", "lat", "lon", "alt_baro", "alt_geom", "gs", "track", "true_heading",
  "baro_rate", "geom_rate", "squawk", "emergency", "seen", "seen_pos", "dbFlags",
  "ground", "nic", "nac_p", "nac_v", "rc", "sil", "sil_type", "gva", "mlat", "tisb",
]);

export function parseList(value, fallback) {
  const items = String(value || "").split(",").map((s) => s.trim()).filter(Boolean);
  return items.length ? items : [...fallback];
}

export function upstreamOrder(value) {
  return parseList(value, DEFAULT_UPSTREAMS).filter((name) => Object.hasOwn(UPSTREAMS, name));
}

export function upstreamUrl(name) {
  if (!Object.hasOwn(UPSTREAMS, name)) throw new Error(`unknown upstream ${name}`);
  return UPSTREAMS[name](AREA);
}

export function normalizeOrigins(list) {
  return [...new Set(list.flatMap((entry) => {
    try { return [new URL(entry).origin]; } catch { return []; }
  }))];
}

// No Origin header (curl, server-side) is allowed; a browser Origin must be on the list.
export function originAllowed(origin, allowed) {
  if (!origin) return true;
  try { return allowed.includes(new URL(origin).origin); } catch { return false; }
}

export function corsHeaders(origin, allowed) {
  const headers = { "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Max-Age": "86400", "Vary": "Origin" };
  if (origin && originAllowed(origin, allowed)) headers["Access-Control-Allow-Origin"] = new URL(origin).origin;
  return headers;
}

export function pickFields(aircraft) {
  const out = {};
  for (const key of KEEP) if (aircraft[key] !== undefined && aircraft[key] !== null) out[key] = aircraft[key];
  return out;
}

// Accepts the v2 API shape ({ac: [...]}) and a receiver's aircraft.json ({aircraft: [...]}).
export function shapePayload(upstream, name, nowMs) {
  const list = Array.isArray(upstream?.ac) ? upstream.ac : Array.isArray(upstream?.aircraft) ? upstream.aircraft : null;
  if (!list) throw new Error("upstream response has no aircraft list");
  // seen_pos is relative to the provider snapshot. Retain its original age
  // across upstream and relay caches. The wire format stays in milliseconds.
  const raw = upstream.now;
  const stamp = typeof raw === "string" && /^\d+(?:\.\d+)?$/.test(raw.trim()) ? Number(raw) : raw;
  // Only accept contemporary Unix seconds or milliseconds. Keep receipt
  // separate so a missing timestamp cannot become a fresh position.
  const sourceMs = !Number.isFinite(stamp) ? null
    : stamp >= 1e9 && stamp < 1e10 ? Math.round(stamp * 1000)
    : stamp >= 1e12 && stamp < 1e13 ? Math.round(stamp) : null;
  const timeStatus = raw == null ? "missing" : sourceMs == null ? "invalid"
    : sourceMs > nowMs ? "future" : "valid";
  const ac = list.filter(a => a && Number.isFinite(a.lat) && Math.abs(a.lat) <= 90
    && Number.isFinite(a.lon) && Math.abs(a.lon) <= 180).map(pickFields);
  return { now: sourceMs, relayMs: nowMs, timeStatus, src: name, area: AREA.name, ac };
}
