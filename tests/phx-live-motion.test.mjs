import test from 'node:test';
import assert from 'node:assert/strict';
import { DEG, predict } from '../phx-digital-twin/adsb.js';
import { livePosition, reconcile, steerLive } from '../phx-digital-twin/data/runtime/live-motion.js';

const inbound = Object.freeze({ x: 0, n: 50, alt: 160, vx: 75, vn: 0, vs: -4, t: 0, ground: false, turn: 0 });
const updated = Object.freeze({ ...inbound, x: 156, n: 48, alt: 153, vx: 72, vn: -2, t: 2, turn: .015 });

test('live updates preserve position and velocity through overlapping corrections', () => {
  let report = inbound, pending = null;
  for (const next of [updated, {...updated, t: 2.9, x: 213, n: 43, alt: 148, vs: -5}]) {
    const t = next.t + .3, h = 1e-4;
    const transition = reconcile(report, pending, next, t);
    const old = livePosition(report, pending, t);
    const oldBefore = livePosition(report, pending, t - h);
    const start = livePosition(next, transition, t);
    const after = livePosition(next, transition, t + h);
    for (const axis of ['x', 'n', 'alt']) {
      assert.ok(Math.abs(start[axis] - old[axis]) < 1e-8);
      assert.ok(Math.abs((old[axis] - oldBefore[axis]) / h - (after[axis] - start[axis]) / h) < .03);
    }
    assert.deepEqual(livePosition(next, transition, t + 2), predict(next, t + 2));
    report = next;
    pending = transition;
  }
});

test('an on-course update delivered between frames never loses a frame of travel', () => {
  const next = {...inbound, t: 2, ...predict(inbound, 2)};
  const blend = reconcile(inbound, null, next, 2.33);
  for (const now of [2.33, 2.35, 2.41, 3.9]) {
    assert.ok(Math.abs(livePosition(next, blend, now).x - 75 * now) < 1e-8);
  }
});

test('ground reports pin altitude and corrections expire by the prediction cutoff', () => {
  const landing = {...updated, ground:true, t: 2, alt: 0, vs: 0};
  const correction = reconcile(inbound, null, landing, 7.5);
  assert.equal(livePosition(landing, correction, 7.5).alt, 0);
  assert.deepEqual(livePosition(landing, correction, 8), predict(landing, 80));
  const late = reconcile(inbound, null, updated, 11.5);
  assert.equal(livePosition(updated, late, 12).alt, predict(updated, 80).alt);
  assert.equal(reconcile(inbound, null, landing, 8.5), null);
  assert.equal(reconcile(inbound, null, updated, 20), null);
  assert.equal(reconcile(inbound, null, {...updated, x: 2000}, 2.3), null);
});

test('north crossings take the short arc, with the same yaw response at different frame rates', () => {
  function sample(fps) {
    const ac = { hdg: 359, yawRate: 0, rep: { t: 0, ground: false, hdg: 1, turn: DEG } };
    for (let i = 1; i <= fps; i++) {
      const before = ac.hdg;
      steerLive(ac, i / fps, 1 / fps);
      const delta = (ac.hdg - before + 540) % 360 - 180;
      assert.ok(delta >= 0 && delta <= 8 / fps + 1e-8);
    }
    assert.ok(ac.hdg > 1 && ac.hdg < 2);
    return ac;
  }
  const slow = sample(15), fast = sample(144);
  assert.ok(Math.abs(slow.hdg - fast.hdg) < 1e-8);
  assert.ok(Math.abs(slow.yawRate - fast.yawRate) < 1e-8);
});

test('large course changes are rate-limited and missing heading never turns a model north', () => {
  for (const ground of [false, true]) {
    const ac = { hdg: 55, yawRate: 0, rep: {t: 0, hdg: 205, ground} };
    steerLive(ac, .1, .1);
    assert.ok(ac.hdg > 55 && ac.hdg <= 55 + (ground ? 4 : .8) + 1e-8);
    const {hdg, yawRate} = ac;
    ac.rep.hdg = null;
    steerLive(ac, .2, .1);
    assert.equal(ac.hdg, hdg);
    assert.ok(Math.abs(ac.yawRate) < Math.abs(yawRate));
  }
});
