import { DEG, predict } from '../../adsb.js?v=phx-clock-1';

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
  // Evaluate both tracks at receipt, not at the time of the last rendered
  // frame. This also works when another report arrives mid-correction.
  const from = livePosition(previous, pending, now);
  const to = predict(report, now);
  const offset = { x: from.x - to.x, n: from.n - to.n, alt: from.alt - to.alt };
  // Never draw an invented transit across the airport on reacquisition.
  if (Math.hypot(offset.x, offset.n) > 600) return null;
  const duration = Math.min(2, (report.ground ? 6 : 15) - (now - report.t));
  if (duration < .25) return null;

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
