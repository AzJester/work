// Illustrative traffic sequencing. Units are metres and simulation seconds.
// These margins are animation parameters, not operational separation rules.
export function runwayState() {
  return { occ: new Set(), cross: new Set(), req: new Set(), departures: new Set(), arrivals: new Map(), lastTk: -999 };
}

export function scheduleArrival(runway, aircraft, eta, duration) {
  const start = eta - 32, end = eta + duration;
  for (const slot of runway.arrivals.values()) {
    if (slot.start < end && slot.end > start) return false;
  }
  runway.arrivals.set(aircraft, {start, end});
  return true;
}

export function runwayAvailable(runway, now, duration) {
  if (runway.occ.size || runway.cross.size) return false;
  for (const slot of runway.arrivals.values()) if (slot.start <= now + duration) return false;
  return true;
}

// A curved exit can briefly leave the buffered runway and immediately
// re-enter it. Treat both pieces as one lock when there is no room to
// stop between them. Otherwise the aircraft can queue behind itself.
export function connectedZones(zones) {
  const result = [];
  for (const zone of zones) {
    const last = result.at(-1);
    if (last && last.r === zone.r && zone.sIn - last.sOut < 100) last.sOut = zone.sOut;
    else result.push({...zone});
  }
  return result;
}

// Approximate threshold arrival from the actual curved approach and its speed
// profile. The physical runway lock below still applies if predictions drift.
export function timeToThreshold(path, from) {
  let elapsed = 0;
  for (let i = path.seg(from); i < path.p.length - 1 && path.cum[i] < path.sThr; i++) {
    const distance = path.cum[i + 1] - Math.max(from, path.cum[i]);
    elapsed += 2 * distance / Math.max(1, path.vb[i] + path.vb[i + 1]);
  }
  return elapsed;
}

export function takeRunway(runway, aircraft, kind) {
  if (runway.occ.size || runway.cross.size) return false;
  runway.arrivals.delete(aircraft);
  runway.req.delete(aircraft);
  runway.departures.delete(aircraft);
  (kind === 'cross' ? runway.cross : runway.occ).add(aircraft);
  return true;
}

// Use a disk encompassing the nose, tail and wings during turns. A route is
// sampled every <= 8 m. Two moving samples need 4 m of padding each to cover
// the full path between samples. The extra metre covers braking roundoff.
export const aircraftRadius = type => Math.max(type.L, type.S) / 2;
const cell = 96;
const key = (x, n) => x * 65536 + n;
export function groundPlan(type, path, from, to, push = null) {
  const plan = { radius: aircraftRadius(type), points: [], grid: new Map(),
    cursor: push ? -push.len : from, waits: [], closed: false };
  function add(x, n, s) {
    const p = {x,n,s};
    plan.points.push(p);
    const k = key(Math.floor(x/cell),Math.floor(n/cell));
    if (!plan.grid.has(k)) plan.grid.set(k, []);
    plan.grid.get(k).push(p);
  }
  function trace(route, start, end, offset) {
    // Keep original bends. Connecting samples across a sharp corner could
    // otherwise understate how close the centerline comes to a parked plane.
    const first = route.at(start);
    add(first.x, first.n, start + offset);
    let previous = start;
    for (let i = first.i + 1; i < route.cum.length && previous < end; i++) {
      const next = Math.min(end, route.cum[i]);
      const count = Math.ceil((next - previous)/8);
      for (let j = 1; j <= count; j++) {
        const s = previous + (next-previous)*j/count, p = route.at(s);
        add(p.x, p.n, s + offset);
      }
      previous = next;
    }
  }
  if (push) trace(push,0,push.len,-push.len);
  trace(path,from,to,0);
  return plan;
}

// Each movement yields only to earlier reservations. For every point on its
// path, find the last conflicting point the earlier aircraft must pass.
// Opposing traffic waits outside the shared section. Following traffic can
// move as the leader progresses. No timeout drops a reservation.
export function yieldTo(plan, earlier) {
  const distance = plan.radius + earlier.radius + 9;
  const margin = Math.ceil(distance/cell);
  let last = -Infinity;
  for (const p of plan.points) {
    const x = Math.floor(p.x/cell), n = Math.floor(p.n/cell);
    let until = last;
    for (let a = x-margin; a <= x+margin; a++) {
      for (let b = n-margin; b <= n+margin; b++) {
        const rows = earlier.grid.get(key(a,b));
        if (!rows) continue;
        for (const q of rows) {
          // The runway lock serializes lineups inside the same hold lines.
          // A flight still kilometres away must not block one already at the
          // opposite side of the entry. Preserve all conflicts outside it.
          if (plan.runway && plan.runway === earlier.runway &&
              p.s > plan.hold && q.s > earlier.hold) continue;
          if (q.s + 4 > until && (p.x-q.x)**2 + (p.n-q.n)**2 < distance**2) until = q.s + 4;
        }
      }
    }
    if (until > last && until >= earlier.cursor) {
      plan.waits.push({at:p.s-5, earlier, until});
      last = until;
    }
  }
}

// Keep parked aircraft and assigned destination stands clear.
// Use the finite segments themselves for the tighter spacing at gates.
export function passesStand(plan, x, n, type) {
  const limit = plan.radius + aircraftRadius(type);
  const points = plan.points;
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i];
    if (Math.abs(a.x-x)>limit+8 || Math.abs(a.n-n)>limit+8) continue;
    const dx=b.x-a.x, dn=b.n-a.n;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx + (n-a.n)*dn)/(dx*dx+dn*dn || 1)));
    if ((x-a.x-t*dx)**2 + (n-a.n-t*dn)**2 < limit**2) return true;
  }
  return false;
}

export function stopAt(plan) {
  const waits = plan.waits;
  while (waits.length) {
    const {at, earlier, until} = waits[waits.length-1];
    if (!earlier.closed && earlier.cursor <= until) return at;
    waits.pop();
  }
  return Infinity;
}

export function closePlan(aircraft) {
  if (!aircraft.plan) return;
  const plan = aircraft.plan;
  plan.closed = true;
  plan.grid.clear();
  plan.points.length = plan.waits.length = 0;
  aircraft.plan = null;
}
