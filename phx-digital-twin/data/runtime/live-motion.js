import { DEG, predict } from '../../adsb.js';
import { plausibleTravel } from './fidelity.js';

function fits(a, b) {
  return plausibleTravel(a, b, b.t - a.t, Math.hypot(b.x - a.x, b.n - a.n));
}

// Quarantine a lone outlier. A second, newer, consistent fix can reacquire
// the aircraft without inventing a transit or changing the old report.
export function fixDecision(previous, suspect, r) {
  if (!previous) return 'accept';
  if (r.provider !== previous.provider) return 'break';
  if (r.hasAge && previous.hasAge && r.fixMs <= previous.fixMs + 50) return 'ignore';
  // If a moving report is repeated verbatim under a new snapshot time,
  // don't keep advancing the clock and blending back to the same location.
  if (previous.hasAge && r.hasAge && r.hasSpeed && r.gs > 1.2 &&
      r.x === previous.x && r.n === previous.n && r.ground === previous.ground &&
      r.gs === previous.gs && r.track === previous.track && r.hasTrack === previous.hasTrack &&
      r.hdg === previous.hdg && r.vs === previous.vs &&
      r.baroFt === previous.baroFt && r.geomFt === previous.geomFt) return 'ignore';
  if (!r.hasAge && !previous.hasAge && (r.snapshotMs != null && r.snapshotMs === previous.snapshotMs ||
      r.snapshotMs == null && r.x === previous.x && r.n === previous.n)) return 'ignore';
  if (previous.hasAge !== r.hasAge) return 'break';
  if (suspect && (r.t <= suspect.t + .05 || (r.hasAge && r.fixMs <= suspect.fixMs + 50))) return 'ignore';
  if (fits(previous, r)) return r.t - previous.t > (previous.ground ? 6 : 15) ? 'break' : 'accept';
  return suspect && r.t - suspect.t <= 10 && fits(suspect, r) ? 'break' : 'hold';
}

// Leave the measurement and the bounded ADS-B predictor untouched. Between
// polls, a cubic fades the displayed position AND velocity errors to zero.
export function livePosition(report, correction, now) {
  const p = predict(report, now);
  if (!correction) return p;
  const { start, duration, offset, slope } = correction;
  const t = Math.max(0, now - start);
  if (t >= duration) return p;
  const u = t / duration, w = (1 - u) ** 2;
  const a = w * (1 + 2 * u), b = w * t;
  p.x += a * offset.x + b * slope.x;
  p.n += a * offset.n + b * slope.n;
  // Altitude has its own shorter prediction window. Surface reports
  // immediately pin the model to the pavement.
  const vertical = Math.min(duration, 10 - (start - report.t));
  if (!report.ground && t < vertical) {
    const v = t / vertical;
    p.alt = Math.max(0, p.alt + (1 - v) ** 2 * ((1 + 2 * v) * offset.alt + t * slope.alt));
  }
  return p;
}

export function reconcile(previous, pending, report, now) {
  if (previous.segment !== report.segment || !fits(previous, report)) return null;
  // Evaluate both tracks at receipt, not at the time of the last rendered
  // frame. This also works when another report arrives mid-correction.
  const from = livePosition(previous, pending, now);
  const to = predict(report, now);
  const offset = { x: from.x - to.x, n: from.n - to.n, alt: from.alt - to.alt };
  // Never draw an invented transit across the airport on reacquisition.
  const duration = Math.min(2, (report.ground ? 6 : 15) - (now - report.t));
  if (duration < .25) return null;
  // A smoothstep correction peaks at 1.5 * offset / duration. Even two
  // plausible fixes can diverge after coasting, especially on the surface.
  const peak = Math.max(previous.gs ?? 0, report.gs ?? 0);
  const limit = report.ground ? 5 + .75 * peak : 65 + peak;
  const error = Math.hypot(offset.x, offset.n);
  if (error > 600 || 1.5 * error > limit * duration) return null;

  // A short forward difference at poll time captures turns, coasting and the
  // end of an earlier blend without duplicating the predictor's turn model.
  const h = .005;
  const oldNext = livePosition(previous, pending, now + h);
  const newNext = predict(report, now + h);
  const slope = {};
  for (const axis of ['x','n','alt']) {
    slope[axis] = (oldNext[axis] - newNext[axis] - offset[axis]) / h;
  }
  return { start: now, duration, offset, slope };
}

// Exact critically damped response to a heading moving at a constant turn
// rate. Track angles are degrees clockwise from north, turn is radians/s.
export function steerLive(ac, now, dt) {
  const r = ac.rep;
  if (dt <= 0) return;
  if (r.hdg == null) {
    ac.yawRate *= Math.exp(-5 * dt);
    return;
  }
  const age = Math.max(0, now - r.t);
  const t0 = Math.min(4, Math.max(0, age - dt));
  const turn = (r.turn || 0) / DEG;
  const rate = turn * (Math.min(age, 4) - t0) / dt;
  const error = (ac.hdg - (r.hdg + turn * t0) + 540) % 360 - 180;
  const velocity = ac.yawRate - rate;
  const omega = r.ground ? 5 : 4, decay = Math.exp(-omega * dt);
  const c = velocity + omega * error;
  const step = rate * dt + (error + c * dt) * decay - error;
  const limit = r.ground ? 40 : 8;
  const yaw = rate + (velocity - omega * c * dt) * decay;
  ac.yawRate = Math.max(-limit, Math.min(limit, yaw));
  ac.hdg = (ac.hdg + Math.max(-limit * dt, Math.min(limit * dt, step)) + 360) % 360;
}
