import test from 'node:test';
import assert from 'node:assert/strict';
import { flareHeight, steer, updateAttitude } from '../phx-digital-twin/data/runtime/aircraft-motion.js';

const jet = () => ({
  T:{vr:76,vref:70}, phase:'arr', alt:15, v:70, vs:-3.65,
  hdg:359, pitch:1.75, pitchRate:0, bank:0, yawRate:0, grounded:false, live:false,
});

test('the flare is continuous from final approach to main gear contact at any simulated touchdown distance', () => {
  for (const length of [300, 360, 420]) {
    const h = x => flareHeight(x, length);
    assert.equal(h(0), 15);
    assert.equal(h(length), 0);
    assert.equal(h(length + 5), 0);
    assert.ok(Math.abs((h(.001) - 15) / .001 + Math.tan(Math.PI / 60)) < 1e-6);
    assert.ok(h(length - .001) / .001 < 1e-6);
    for (let x = 1; x <= length; x++) assert.ok(h(x) <= h(x-1) && h(x) >= 0);
  }
});

test('taxi steering takes the short way through north, respects the rate limit and settles at different frame rates', () => {
  for (const fps of [20,60,144]) {
    const ac = {...jet(), grounded:true};
    steer(ac, 25, 1/fps);
    assert.ok(ac.yawRate > 0 && ac.yawRate < 22);
    assert.ok(Math.abs((ac.hdg + 1) % 360 - 22/fps) < 1e-8);
    for (let i=1;i<fps*4;i++) steer(ac,25,1/fps);
    assert.ok(Math.abs(25-ac.hdg) < .001 && Math.abs(ac.yawRate) < .05);
  }
});

test('aircraft rotate progressively on takeoff and lower the nose after landing', () => {
  const ac = {...jet(), phase:'tkof', grounded:true, alt:0, pitch:0, vs:0};
  for (let i=0;i<=150;i++) {
    const prior=ac.pitch;
    ac.v=ac.T.vr-5+i/30;
    updateAttitude(ac,1/60);
    assert.ok(ac.pitch>=prior && ac.pitch-prior<.1);
  }
  assert.ok(ac.pitch > 6);
  const arrival = {...jet(),alt:.1,grounded:true,vs:-.1};
  for(let i=0;i<60;i++) updateAttitude(arrival,1/60);
  assert.ok(arrival.pitch > 3.8);
  arrival.phase='roll';
  const contactPitch=arrival.pitch;
  updateAttitude(arrival,1/60);
  assert.ok(Math.abs(arrival.pitch-contactPitch)<.01);
  for(let i=0;i<180;i++) updateAttitude(arrival,1/60);
  assert.ok(arrival.pitch < .06);
});

test('attitude damping is independent of frame rate and cannot rewrite live track data', () => {
  const track = {...jet(),live:true,alt:200,yawRate:2};
  const result = [20,60,144].map(fps=>{
    const ac = {...track};
    for(let i=0;i<fps;i++) updateAttitude(ac,1/fps);
    assert.deepEqual({...ac,bank:track.bank,pitch:track.pitch,pitchRate:track.pitchRate},track);
    return ac;
  });
  for(const ac of result) {
    assert.ok(ac.bank>0 && Math.abs(ac.bank-result[0].bank)<1e-8);
    assert.ok(Math.abs(ac.pitch-result[0].pitch)<1e-8);
  }
});
