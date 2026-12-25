import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELD, FT, estimateQnhOffset, llToLocal, localToLL, normalize, flowVote } from '../phx-digital-twin/adsb.js';
import { reportAge, status } from '../phx-digital-twin/data/runtime/fidelity.js';
import { shapePayload } from '../supabase/functions/adsb-relay/relay.mjs';

const sample = {hex:'a1b2c3',lat:FIELD.lat0,lon:FIELD.lon0,alt_baro:2100};

test('detail coordinates reverse the airfield projection at runway and feed distances', () => {
  assert.deepEqual(localToLL(0,0), [FIELD.lat0,FIELD.lon0]);
  for (const [lat,lon] of [[33.4408612,-112.02979379],[33.7,-112.55],[33.1,-111.53],[33.4,-112.67]]) {
    const [a,b] = localToLL(...llToLocal(lat,lon));
    assert.ok(Math.hypot(a-lat,b-lon)<1e-8);
  }
});

test('empty movement fields remain unknown while measured zero is valid', () => {
  for (const fields of [{},{gs:null,track:null,baro_rate:null},{gs:-1,track:361,geom_rate:Infinity}]) {
    const r = normalize({...sample,...fields});
    assert.equal(r.hasSpeed,false);
    assert.equal(r.hasTrack,false);
    assert.equal(r.hasRate,false);
    assert.equal(r.hdg,null);
    assert.equal(r.hasAge,false);
    assert.ok([r.gs,r.vs,r.track,r.seenPos].every(Number.isFinite));
  }
  const r = normalize({...sample,gs:0,track:0,geom_rate:0,seen_pos:0});
  assert.ok(r.hasSpeed && r.hasTrack && r.hasRate && r.hasAge);
  assert.deepEqual([r.gs,r.vs,r.hdg,r.seenPos],[0,0,0,0]);
});

test('a reported heading can orient the model but cannot substitute for a measured track in runway evidence', () => {
  const r = normalize({...sample,true_heading:258,geom_rate:NaN,baro_rate:-700,gs:160,seen_pos:-1,seen:3});
  assert.equal(r.hdg,258);
  assert.equal(r.hasTrack,false);
  assert.equal(flowVote(r),null);
  assert.equal(r.hasAge,false,'message age is unrelated to the last position');
  assert.equal(r.seenPos,0,'internal fallback is not a known age');
  assert.equal(r.hasRate,true);
  assert.equal(r.vs,-700*FT/60);
  const ground = normalize({...sample,alt_baro:'ground',true_heading:360,track:125,geom_rate:-700});
  assert.equal(ground.hdg,0);
  assert.equal(ground.hasRate,false);
  assert.equal(ground.vs,0);
});

test('bad raw samples cannot poison the position, model lookup or pressure offset', () => {
  for(const invalid of [{lat:NaN},{lat:100},{lon:Infinity},{lon:-185},{hex:'~000123'},{hex:'xyz'},{alt_baro:NaN},{category:'c1'}])
    assert.equal(normalize({...sample,...invalid}),null);
  assert.equal(estimateQnhOffset([null,{alt_baro:1000,alt_geom:NaN},{alt_baro:-Infinity,alt_geom:4000}]),null);
  const r = normalize({...sample,alt_geom:Infinity,flight:12,t:{},r:[],type:{},dbFlags:{}}, NaN);
  assert.equal(r.altSrc,'baro');
  assert.ok(Number.isFinite(r.alt));
  assert.deepEqual([r.flight,r.type,r.reg,r.src],['','','','']);
});

test('both feed formats keep upstream and relay delay in the age of the position', () => {
  const snapshot=1800000000125, receive=snapshot+3500, display=receive+3000;
  for(const upstream of [{ac:[sample],now:snapshot},{aircraft:[sample],now:snapshot/1000}]){
    const packet=shapePayload(upstream,'adsb.fi',receive);
    assert.equal(packet.now,snapshot);
    const age=reportAge(packet,1,display);
    assert.equal(age,7.5);
    assert.equal(status(age,true),'Stale');
    assert.equal(status(age,false),'Predicted');
  }
  for(const now of [undefined,NaN,0,Infinity,receive+100000]){
    const packet=shapePayload({ac:[null,sample,{...sample,lat:122},{...sample,lon:Infinity}],now},'adsb.fi',receive);
    assert.equal(packet.relayMs,receive);
    assert.equal(packet.now,now===receive+100000 ? now : null);
    assert.equal(reportAge(packet,1,display),null);
    assert.deepEqual(packet.ac,[sample]);
  }
});

test('a parked aircraft that the feed calls airborne stays on the ground',()=>{
  const [lat,lon]=localToLL(-450,-1140), field=FIELD.elevM/FT;
  const parked={hex:'a1b2c3',lat,lon,alt_baro:Math.round(field)-120,gs:1,track:0,baro_rate:0,category:'A5'};
  const r=normalize(parked);
  assert.equal(r.ground,true);
  assert.equal(r.alt,0);
  assert.equal(r.hasRate,false);
  for(const [what,over] of [
    ['a landing or takeoff',{gs:90}],
    ['no speed in the report',{gs:null}],
    ['a helicopter that hovers',{category:'A7'}],
    ['a hover high above the field',{alt_baro:Math.round(field)+900}],
  ])assert.equal(normalize({...parked,...over}).ground,false,what);
  const [farLat,farLon]=localToLL(-450,-9000);
  assert.equal(normalize({...parked,lat:farLat,lon:farLon}).ground,false,'away from the airport');
});
