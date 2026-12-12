import { CatmullRomCurve3, Spherical, Vector3 } from 'three';

export const shortestArc = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const response = (dt, rate) => -Math.expm1(-dt * rate);

// Accelerate smoothly from rest. Integrate the angular velocity over each
// frame so the camera covers the same arc at 30, 60 and 144 Hz.
export function orbitTurn(seconds, dt) {
  const rate = Math.PI / 60;
  return rate * (dt - Math.exp(-4 * seconds) * response(dt,4) / 4);
}

// Retain the paired camera/target route. Equal time per original waypoint made
// short legs crawl and long legs race. Account for how quickly the view turns,
// too, then fit a periodic spline with continuous tangents through the samples.
export function tourPath(keys) {
  const point = (row, i) => new Vector3(row[i], row[i+2], -row[i+1]);
  const eye = new CatmullRomCurve3(keys.map(k => point(k, 0)), true);
  const aim = new CatmullRomCurve3(keys.map(k => point(k, 3)), true);
  const count = keys.length * 96, distance = [0];
  let prev = eye.getPoint(0), dir = aim.getPoint(0).sub(prev);
  for (let i = 1; i <= count; i++) {
    const p = eye.getPoint(i/count), d = aim.getPoint(i/count).sub(p);
    distance.push(distance[i-1] + Math.hypot(prev.distanceTo(p), 410 * dir.angleTo(d)));
    prev = p; dir = d;
  }
  const positions = [], targets = [], samples = keys.length * 12;
  for (let i=0, j=1; i<samples; i++) {
    const s = i * distance[count] / samples;
    while (distance[j] < s) j++;
    const t = (j-1 + (s-distance[j-1]) / (distance[j]-distance[j-1])) / count;
    positions.push(eye.getPoint(t));
    targets.push(aim.getPoint(t));
  }
  return {
    eye: new CatmullRomCurve3(positions, true, 'catmullrom'),
    aim: new CatmullRomCurve3(targets, true, 'catmullrom')
  };
}

export function startGlide(camera, target, end) {
  const origin = new Spherical().setFromVector3(camera.position.clone().sub(target));
  const destination = new Spherical().setFromVector3(end.eye.clone().sub(end.aim));
  const distance = target.distanceTo(end.aim);
  const angle = Math.abs(shortestArc(origin.theta, destination.theta));
  return {
    target: target.clone(), origin, destination, fov: camera.fov, time: 0,
    azimuth: origin.theta + shortestArc(origin.theta, destination.theta),
    duration: Math.min(2.5, .68 + .28 * Math.log1p(distance / 180) + .24 * angle),
    lift: Math.min(3600, distance * .34)
  };
}

// Blend in orbit space. A straight line between opposing views could cross
// the target. Resample the destination while acquiring a moving aircraft.
export function glide(g, dt, end, eye, aim) {
  g.time = Math.min(g.duration, g.time + dt);
  const t = g.time / g.duration, u = t*t*t * (10 + t * (6*t - 15));
  const a = g.origin, b = g.destination.setFromVector3(eye.subVectors(end.eye, end.aim));
  g.azimuth += shortestArc(g.azimuth, b.theta);
  aim.lerpVectors(g.target, end.aim, u);
  eye.setFromSphericalCoords(a.radius + u * (b.radius - a.radius),
    a.phi + u * (b.phi - a.phi), a.theta + u * (g.azimuth - a.theta)).add(aim);
  eye.y += 4 * u * (1-u) * g.lift;
  return g.fov + u * (end.fov - g.fov);
}

// The middle car is the reference in both directions. Reverse the velocity,
// never the order of the cars. Approach each stop with a braking envelope.
export function stepTrain(tr, dt) {
  const lo = Math.min(20, tr.len/2), hi = tr.len - lo;
  if (tr.wait > 0) { tr.wait = Math.max(0, tr.wait-dt); return; }
  const stops = tr.stops?.length ? tr.stops : [lo, hi];
  const next = tr.dir === 1 ? stops.find(s => s>tr.s)
    : stops.findLast(s => s<tr.s);
  const target = next ?? (tr.dir===1 ? stops.at(-1) : stops[0]);
  const left = (target-tr.s)*tr.dir;
  const speed = Math.min(14, tr.speed + 1.4 * dt, Math.sqrt(2.4 * Math.max(0, left)));
  const travel = (tr.speed + speed) * .5 * dt;
  if (left <= Math.max(.001, travel)) {
    tr.s = target;
    tr.speed = 0;
    const terminal = tr.s===stops.at(-1) || tr.s===stops[0];
    if (terminal) tr.dir *= -1;
    tr.wait = terminal ? 25 : 18; // modeled dwell, independent of any real timetable
  } else {
    tr.s += tr.dir * travel;
    tr.speed = speed;
  }
}

// Use a rolling frame budget with hysteresis. A single tile upload or a
// background tab must not downgrade the scene. Keep CSS/DOM resolution intact.
export function resolutionBudget(maxRatio) {
  const floor = Math.min(maxRatio, Math.max(.75, maxRatio * .55));
  let ratio = maxRatio, seconds = 0, frames = 0, quiet = 0;
  return elapsed => {
    if (!(elapsed > 0)) return null;
    seconds += Math.min(.5, elapsed);
    frames++;
    if (seconds < 2) return null;
    const fps = frames / seconds;
    seconds = frames = 0;
    quiet = fps > 55 ? quiet+1 : 0;
    const next = fps < 36 ? Math.max(floor, ratio * .82)
      : quiet >= 4 ? Math.min(maxRatio, ratio / .82) : ratio;
    if (Math.abs(next-ratio) < .005) return null;
    ratio = next; quiet = 0;
    return ratio;
  };
}
