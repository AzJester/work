// Times on the wire are Unix milliseconds (relay) or seconds (readsb).
export function reportAge(payload, seen, now = Date.now()) {
  const stamp = Number(payload.now);
  const transport = stamp > 1e9 ? (now - (stamp < 1e11 ? stamp * 1000 : stamp)) / 1000 : 0;
  return Math.max(0, transport) + Math.max(0, seen);
}
export function status(age, ground) {
  if (age >= 60) return 'Expired';
  if (age > (ground ? 6 : 15)) return 'Stale';
  return age > 2 ? 'Predicted' : 'Recent';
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
  if (!r.hasTrack || r.ground || r.seenPos>6 || r.alt<8 || r.alt>600 || Math.abs(r.vs)<.65) return null;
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
