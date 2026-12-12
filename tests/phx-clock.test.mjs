import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atPhoenixHour, mst, sliderHour, solarTime, sunPosition } from '../phx-digital-twin/data/runtime/clock.js';

const date = ms => mst(ms).toISOString().slice(0, 10);

test('Match Clock preserves the exact traffic instant by default and for unknown presets', () => {
  const ms = Date.parse('2026-12-12T13:11:41.125Z');
  for (const mode of [undefined, 'local', '', 'invalid']) assert.equal(solarTime(ms, mode), ms);
  assert.equal(mst(ms).getUTCHours(), 6);
  assert.ok(sunPosition(solarTime(ms)).alt < 0);
});

test('the time slider keeps the Phoenix date through UTC midnight and rolls over at 07:00Z', () => {
  const end = Date.parse('2027-01-01T06:59:59.999Z');
  assert.equal(date(end), '2026-12-31');
  assert.equal(sliderHour(end), 23.75);
  assert.equal(date(end + 1), '2027-01-01');
  assert.equal(sliderHour(end + 1), 0);
  assert.equal(atPhoenixHour(end, 0), Date.parse('2026-12-31T07:00:00Z'));
  assert.equal(atPhoenixHour(end, 20.25), Date.parse('2027-01-01T03:15:00Z'));
  for (let i = 0; i < 96; i++) {
    const chosen = atPhoenixHour(end, i / 4);
    assert.equal(date(chosen), date(end));
    assert.equal(sliderHour(chosen), i / 4);
  }
});

test('solar geometry puts sunrise east, sunset west and seasonal midday heights at the Phoenix latitude', () => {
  const degrees = 180 / Math.PI;
  for (const [month, transit] of [[5, 80], [11, 33]]) {
    const ms = Date.UTC(2026, month, 21, 19, 30);
    const noon = sunPosition(ms);
    assert.ok(Math.abs(noon.alt * degrees - transit) < 0.5);
    assert.ok(Math.abs(noon.az * degrees - 180) < 6);
    assert.ok(sunPosition(atPhoenixHour(ms, 8)).az < Math.PI);
    assert.ok(sunPosition(atPhoenixHour(ms, 16)).az > Math.PI);
  }
});

test('preset lighting follows the Phoenix date in every season and never alters the local clock', () => {
  for (let month = 0; month < 12; month++) {
    const ms = Date.UTC(2026, month, 15, 3);
    assert.equal(solarTime(ms, 'noon'), Date.UTC(2026, month, 14, 19, 30));
    assert.equal(solarTime(ms, 'night'), Date.UTC(2026, month, 15, 4));
    for (const [mode, target] of [['gold', 0.29], ['dusk', -0.038]]) {
      const when = solarTime(ms, mode);
      const { alt, az } = sunPosition(when);
      assert.equal(date(when), date(ms));
      assert.ok(az > Math.PI);
      assert.ok(Math.abs(alt - target) < 0.0001);
    }
    assert.equal(solarTime(ms, 'local'), ms);
  }
});
