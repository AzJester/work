const RAD = Math.PI / 180;
const clamp = (x, limit) => Math.max(-limit, Math.min(limit, x));
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

// Cubic Hermite segment from the simulated 15 m threshold crossing. Match the
// incoming 3° glide slope there and reach zero sink at the existing touchdown.
export function flareHeight(distance, length) {
  const t = Math.max(0, Math.min(1, distance / length));
  return (1 - t) ** 2 * (15 + t * (30 - length * Math.tan(3 * RAD)));
}

// The simulator steers toward a point ahead of the wheels. Ease into the
// heading instead of snapping to every change in the polyline's tangent.
export function steer(ac, heading, dt) {
  if (dt <= 0) return;
  const error = (heading - ac.hdg + 540) % 360 - 180;
  const rate = ac.grounded ? 22 : 4.5;
  const delta = clamp(error * -Math.expm1(-dt / .25), rate * dt);
  ac.hdg = (ac.hdg + delta + 360) % 360;
  ac.yawRate += (delta / dt - ac.yawRate) * -Math.expm1(-dt / .4);
}

// Pitch and roll are visual estimates only. Never change reported altitude,
// heading, vertical rate or the position used by the traffic simulator here.
export function updateAttitude(ac, dt) {
  if (ac.grounded && ac.phase !== 'tkof' && ac.phase !== 'arr' && !ac.pitch && !ac.pitchRate && !ac.bank) return;
  const { T, v, vs, alt, phase } = ac;
  let pitch = 0;
  const slope = Math.atan2(vs, Math.max(v, 30)) / RAD;
  if (!ac.live && phase === 'arr') {
    const approach = slope + 4.75 - 4 * ease((v - T.vref) / 40);
    pitch = approach + (4 - approach) * ease(1 - alt / 15);
  } else if (!ac.live && (phase === 'tkof' || phase === 'climb')) {
    const rotation = 7 * ease(1 + (v - T.vr) / 5);
    pitch = rotation + (slope + 3 - rotation) * ease(alt / 12);
  } else if (!ac.grounded) {
    pitch = slope + (phase === 'arr' ? 2.5 - 2 * ease((v - T.vref) / 40) : 3);
  }
  const bank = ac.grounded ? 0 : ease(alt / 20) * clamp(Math.atan(v * ac.yawRate * RAD / 9.81) / RAD, 27);
  // Analytic critically damped response keeps angular velocity continuous even
  // when the target changes abruptly from flare to nose-wheel settling.
  const omega = phase === 'roll' ? 2.7 : 6;
  const decay = Math.exp(-omega * dt), target = clamp(pitch, 18);
  const error = ac.pitch - target, rate = ac.pitchRate ?? 0;
  const change = (rate + omega * error) * dt;
  ac.pitch = target + (error + change) * decay;
  ac.pitchRate = (rate - omega * change) * decay;
  ac.bank += (bank - ac.bank) * -Math.expm1(-dt / .5);
  if (!pitch && Math.abs(ac.pitch) < .001 && Math.abs(ac.pitchRate) < .001) ac.pitch = ac.pitchRate = 0;
  if (Math.abs(ac.bank) < .001 && !bank) ac.bank = 0;
}
