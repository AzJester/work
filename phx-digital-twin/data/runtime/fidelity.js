// Custom readsb endpoints may bypass the relay. Apply the same validation
// here and retain the relay's invalid/future verdict even after a cache hit.
export function snapshotTime(payload, now = Date.now()) {
  if (payload.timeStatus != null && payload.timeStatus !== 'valid') return null;
  const raw = payload.now;
  const stamp = typeof raw === 'string' && /^\d+(?:\.\d+)?$/.test(raw.trim()) ? Number(raw) : raw;
  const ms = !Number.isFinite(stamp) ? null
    : stamp >= 1e9 && stamp < 1e10 ? Math.round(stamp * 1000)
    : stamp >= 1e12 && stamp < 1e13 ? Math.round(stamp) : null;
  return ms == null || ms > now || (Number.isFinite(payload.relayMs) && ms > payload.relayMs) ? null : ms;
}
export function reportAge(payload, seen, now = Date.now()) {
  const stamp = snapshotTime(payload,now);
  return stamp == null || !Number.isFinite(seen) || seen < 0 ? null : (now - stamp) / 1000 + seen;
}

// t is monotonic seconds for animation/expiry. Keep all UTC clocks separate
// for inspection. Receipt time is only a retirement timer for unknown fixes.
export function stampFix(r, payload, provider, receivedMs, tNow) {
  r.provider = provider;
  r.receivedMs = receivedMs;
  r.snapshotMs = snapshotTime(payload,receivedMs);
  r.relayMs = Number.isFinite(payload.relayMs) ? payload.relayMs : null;
  r.fixMs = r.hasAge && r.snapshotMs != null ? r.snapshotMs - Math.round(r.seenPos * 1000) : null;
  r.hasAge = r.fixMs != null;
  r.seenPos = r.hasAge ? (receivedMs - r.fixMs) / 1000 : r.seenPos;
  r.t = tNow - (r.hasAge ? r.seenPos : 0);
  // Heading describes the nose, not the velocity over the ground.
  const speed = r.hasAge && r.hasSpeed && r.hasTrack ? r.gs : 0;
  const angle = r.track * Math.PI / 180;
  r.vx = Math.sin(angle) * speed;
  r.vn = Math.cos(angle) * speed;
  return r;
}
// Track states for Replay, which records and names each of them.
export function status(age, ground) {
  if (!Number.isFinite(age)) return 'Unknown';
  if (age >= 60) return 'Expired';
  if (age > (ground ? 6 : 15)) return 'Stale';
  return age > 2 ? 'Predicted' : 'Recent';
}
// Words for a visitor. Reports arrive every few seconds and the page coasts
// between them, so a position is only worth a warning after half a minute.
export function oldPosition(age) {
  return !Number.isFinite(age) ? 'Position age unknown' : age >= 30 ? 'Old position' : '';
}
export function positionAge(age) {
  return !Number.isFinite(age) ? 'Not reported' : age >= 30 ? Math.round(age)+' s, may have moved' : age.toFixed(1)+' s';
}
export function inferStand(gates, x, n, heading) {
  let first = null, min = Infinity, second = Infinity;
  for (const g of gates) {
    const d = Math.hypot(g.p[0]-x, g.p[1]-n);
    if (d > (heading == null ? 18 : 28)) continue;
    const off = heading == null ? 0 : Math.abs((heading - g.h + 540) % 360 - 180);
    if (off > 45) continue;
    const score = d + off * 0.22;
    if (score < min) { second = min; min = score; first = g; }
    else second = Math.min(second, score);
  }
  return second - min < 5 ? null : first;
}
export function weather(p, now = Date.now()) {
  const time = Date.parse(p?.timestamp);
  if (!Number.isFinite(time) || now-time > 90*60000 || time-now > 300000) return null;
  const read = k => Number.isFinite(p[k]?.value) ? p[k].value : null;
  const unit = p.windSpeed?.unitCode?.split(':').pop();
  const factors = { km_h: 1/1.852, 'km_h-1': 1/1.852, m_s: 1.94384, 'm_s-1': 1.94384, kt: 1 };
  const factor = Object.hasOwn(factors,unit) ? factors[unit] : null;
  const knots = key => read(key) == null || !factor ? null : Math.round(read(key)*factor);
  const visibility = read('visibility');
  // Approximate sky fractions only. Layer bases are not cloud geometry.
  const fractions={CLR:0,SKC:0,FEW:.18,SCT:.43,BKN:.75,OVC:1};
  const amounts=(Array.isArray(p.cloudLayers)?p.cloudLayers:[])
    .map(layer=>fractions[layer?.amount]).filter(Number.isFinite);
  const cover=amounts.length?Math.max(...amounts):null;
  return { time, cover, direction: read('windDirection'), knots: knots('windSpeed'),
    gust: p.windGust?.unitCode===p.windSpeed?.unitCode ? knots('windGust') : null,
    visibility: p.visibility?.unitCode?.endsWith(':m') ? visibility : null,
    temp: p.temperature?.unitCode?.endsWith(':degC') ? read('temperature') : null,
    wet: /rain|drizzle|shower/i.test(p.textDescription || ''), sky: p.textDescription || '' };
}
export function agl(alt, terrain, grounded) {
  return grounded ? 0 : Math.max(0, alt - terrain);
}

// Estimate constant turn only across consecutive, direction-bearing reports.
export function turnRate(previous, current) {
  if (!previous || current.ground !== previous.ground || !previous.hasTrack || !current.hasTrack) return 0;
  const dt = current.t - previous.t;
  if (dt < .5 || dt > 6 || current.gs < 3) return 0;
  const rate = ((current.track - previous.track + 540) % 360 - 180) / dt;
  return Math.abs(rate) <= (current.ground ? 18 : 5) ? rate * Math.PI / 180 : 0;
}

// Classify observations against the actual threshold axes in the local grid.
// A parallel or crossing track alone cannot identify a runway.
export function runwayEvidence(r, ends) {
  if (r.hasAge===false || !r.hasTrack || r.ground || r.seenPos>6 || r.alt<8 || r.alt>600 || Math.abs(r.vs)<.65) return null;
  const kind=r.vs<0?'arrival':'departure';
  const matches=[];
  for (const e of ends) {
    const dx=r.x-e.thr[0], dn=r.n-e.thr[1];
    const along=dx*e.ux+dn*e.un, cross=Math.abs(dx*e.un-dn*e.ux);
    if (cross>95 || Math.abs((r.track-e.hdg+540)%360-180)>10) continue;
    if (kind==='arrival' ? along < -7000 || along > 450 : along < 550 || along > e.rw.len+4000) continue;
    matches.push({kind,id:e.id});
  }
  return matches.length===1 ? matches[0] : null;
}

// Require movement *along* the same uniquely identified runway direction.
// Repeated coordinates, a perpendicular turn and a provider switch cannot
// confirm an approach. This is display evidence, never a runway assignment.
export function confirmedRunway(previous, current, ends) {
  if (!previous?.hasAge || !current.hasAge || previous.provider !== current.provider ||
      previous.segment !== current.segment) return null;
  const dt = (current.fixMs - previous.fixMs) / 1000;
  if (!(dt >= .25 && dt <= 10)) return null;
  const hit = runwayEvidence(current, ends), prior = runwayEvidence(previous, ends);
  if (!hit || prior?.id !== hit.id || prior.kind !== hit.kind) return null;
  const e = ends.find(axis => axis.id === hit.id);
  const dx = current.x - previous.x, dn = current.n - previous.n;
  const advance = dx * e.ux + dn * e.un, drift = Math.abs(dx * e.un - dn * e.ux);
  const expected = current.hasSpeed ? current.gs * dt : null;
  if (advance < Math.max(3, 8 * dt) || advance > 180 * dt + 20 || drift > 15 + .3 * advance ||
      (expected != null && Math.abs(advance - expected) > 20 + .55 * expected)) return null;
  return hit;
}

// A shared display sanity check for live corrections and recorded segments.
// rc is an integrity radius, not a measured error. Cap its contribution so
// uncertain data cannot justify animating a stopped aircraft across stands.
export function plausibleTravel(a, b, seconds, distance) {
  if (!(seconds > 0 && distance >= 0)) return false;
  const surface = a.ground && b.ground;
  const radius = Math.max(a.quality?.rc ?? 0, b.quality?.rc ?? 0);
  const margin = surface ? 5 + Math.min(7, radius) : 25 + Math.min(35, radius);
  const speeds = [a,b].map(r => r.hasSpeed === false ? null : r.gs);
  const known = speeds.every(Number.isFinite);
  const peak = known ? Math.max(...speeds) : (surface ? 45 : 300);
  if (surface && peak < 1.2) return distance <= margin;
  return distance <= margin + seconds * Math.min(surface ? 115 : 420, peak * 1.35 + (surface ? 3 : 10));
}
