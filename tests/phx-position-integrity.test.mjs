import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELD, FT, altitudeBias, estimateQnhOffset, normalize, predict, setBaroEstimate } from '../phx-digital-twin/adsb.js';
import { reportAge, stampFix, status, confirmedRunway } from '../phx-digital-twin/data/runtime/fidelity.js';
import { fixDecision, livePosition, reconcile } from '../phx-digital-twin/data/runtime/live-motion.js';
import { replaySample } from '../phx-digital-twin/data/runtime/replay.js';
import { shapePayload } from '../supabase/functions/adsb-relay/relay.mjs';

const epoch=1800000000125;
const raw={hex:'AB0000',lat:FIELD.lat0,lon:FIELD.lon0,alt_baro:2000,seen_pos:0};
function fix(fields={},seconds=0) {
  const ms=epoch+seconds*1000;
  return stampFix(normalize({...raw,...fields}),{now:ms},'fixture',ms,seconds);
}

test('altitude correction requires independent, fresh, local pairs and expires on timeout or provider change',()=>{
  const single=fix({hex:'AB0001',seen_pos:70,alt_geom:4000});
  const unchanged=fix();
  assert.equal(altitudeBias(null,[unchanged,single],'fixture',0),null);
  assert.equal(unchanged.baroFt,2000);
  assert.equal(unchanged.mslFt,null);
  const pairs=[0,10,20].map((diff,i)=>fix({hex:'AB001'+i,alt_geom:2000+diff}));
  const two=pairs.slice(0,2);
  for (const invalid of [
    single, pairs[0], {...pairs[2],x:31000}, {...pairs[2],seenPos:7}, {...pairs[2],fixMs:null},
    {...pairs[2],ground:true}, {...pairs[2],hasAge:false}, {...pairs[2],geomFt:2700}
  ]) assert.equal(estimateQnhOffset([...two,invalid]),null);
  const bias=altitudeBias(null,[...pairs,single,fix({hex:'AB0004',alt_geom:2700})],'fixture',10);
  assert.equal(bias.offset,10*FT-FIELD.geoidM);
  assert.equal(altitudeBias(bias,[],'fixture',69),bias);
  assert.equal(altitudeBias(bias,[],'fixture',70),null);
  assert.equal(altitudeBias(bias,[],'other',11),null);
  setBaroEstimate(unchanged,bias.offset);
  assert.equal(unchanged.baroFt,2000);
  assert.ok(unchanged.mslFt>2100);
  setBaroEstimate(unchanged,null);
  assert.equal(unchanged.mslFt,null);
});

test('relay and direct feeds agree on numeric timestamps, relay caching and unverifiable ages',()=>{
  const source=epoch-40000;
  for (const now of [source,source/1000,String(source),String(source/1000)]) {
    const payload=shapePayload({ac:[raw],now},'fixture',epoch);
    assert.equal(payload.now,source);
    assert.equal(payload.relayMs,epoch);
    assert.equal(payload.timeStatus,'valid');
    assert.equal(reportAge(payload,.1,epoch),40.1);
    assert.equal(reportAge({now},.1,epoch),40.1);
    const r=stampFix(normalize({...raw,seen_pos:.1}),payload,'fixture',epoch+3000,30);
    assert.equal(r.fixMs,source-100);
    assert.equal(r.receivedMs,epoch+3000);
    assert.equal(r.seenPos,43.1);
    assert.equal(status(r.seenPos,r.ground),'Stale');
  }
  for (const now of [undefined,null,'','1e12','not a timestamp',0,Infinity,epoch+10,epoch*1000]) {
    const payload=shapePayload({ac:[raw],now},'fixture',epoch);
    assert.notEqual(payload.timeStatus,'valid');
    assert.equal(reportAge({now},.1,epoch),null);
    assert.equal(status(reportAge(payload,.1,epoch+3000),false),'Unknown');
    assert.equal(stampFix(normalize(raw),payload,'fixture',epoch+3000,30).hasAge,false);
  }
});

test('relay retains field provenance and quality, including measured zeros',()=>{
  const quality={nic:0,nac_p:7,nac_v:1,rc:90,sil:0,sil_type:'perhour',gva:2,mlat:['lat','lon'],tisb:['gs']};
  const {ac}=shapePayload({now:epoch,ac:[{...raw,...quality,ground:true}]},'fixture',epoch);
  assert.deepEqual(normalize(ac[0]).quality,quality);
  assert.equal(normalize(ac[0]).ground,true);
  assert.deepEqual(fix({nic:NaN,rc:-1,sil:9,mlat:'bad'}).quality,{});
});

test('a message is not a fix, and repeated positions cannot confirm a runway',()=>{
  const axis={id:'26',ux:-1,un:0,hdg:270,thr:[0,0],rw:{len:3000}};
  const inbound={track:270,gs:145,baro_rate:-450};
  const start={...fix(inbound),x:2000};
  const next={...fix(inbound,2),x:1850};
  assert.deepEqual(confirmedRunway(start,next,[axis]),{id:'26',kind:'arrival'});
  const unknown=fix({...inbound,seen:0,seen_pos:undefined},2);
  assert.equal(unknown.hasAge,false);
  assert.equal(unknown.fixMs,null);
  assert.deepEqual(predict(unknown,12),{x:unknown.x,n:unknown.n,alt:unknown.alt});
  for (const diff of [
    {x:2000},{x:1999},{x:2150},{x:800},{n:75},{track:20},
    {provider:'other'},{segment:1},{fixMs:epoch},{hasAge:false},{seenPos:7}
  ]) assert.equal(confirmedRunway(start,{...next,...diff},[axis]),null);
  assert.equal(fixDecision(start,null,{...next,x:2000}),'ignore');
  assert.equal(fixDecision(start,null,{...next,fixMs:epoch}),'ignore');
});

test('stopped surface jump is held until corroborated and never blended, including replay',()=>{
  const stopped={alt_baro:'ground',gs:0,rc:120};
  const a=fix(stopped), b={...fix(stopped,2),x:100}, c={...fix(stopped,4),x:101};
  assert.equal(fixDecision(a,null,b),'hold');
  assert.equal(fixDecision(a,b,b),'ignore');
  assert.equal(fixDecision(a,b,c),'break');
  assert.equal(fixDecision(a,b,{...c,x:1}),'accept');
  assert.equal(reconcile(a,null,b,2),null);
  assert.equal(a.gs,0);
  const frame=(time,x,segment=0,gs=0)=>({recordedAt:time,time,source:'fixture',
    tracks:[[x,0,0,'TEST','Recent',1,{ground:true,gs,segment}]]});
  const from=frame(0,0);
  assert.equal(replaySample(from,frame(2000,100),.5)[0],from.tracks[0]);
  const legacy=f=>({...f,tracks:[f.tracks[0].slice(0,6)]});
  assert.equal(replaySample(legacy(from),legacy(frame(2000,100)),.5)[0][0],0);
  assert.equal(replaySample(from,frame(2000,3,1),.5)[0],from.tracks[0]);
  assert.equal(replaySample(frame(0,0,0,10),frame(2000,20,0,10),.5)[0][0],10);
  const jitter={...b,x:2}, blend=reconcile(a,null,jitter,2);
  assert.ok(blend);
  assert.equal(livePosition(jitter,blend,3).x,1);
  const moving=fix({...stopped,gs:12,track:90});
  const braking={...fix({...stopped,gs:5,track:90},2),x:9};
  const slowing=reconcile(moving,null,braking,2);
  assert.ok(slowing);
  assert.deepEqual(livePosition(braking,slowing,2),predict(moving,2));
  assert.deepEqual(livePosition(braking,slowing,4),predict(braking,4));
});

test('reported low altitude, missing type and heading-only position survive visual normalization',()=>{
  const r=fix({alt_baro:950,gs:100,true_heading:90,seen_pos:10},10);
  assert.equal(r.baroFt,950);
  assert.equal(r.mslFt,null);
  assert.equal(r.alt,0);
  assert.equal(r.src,'');
  assert.equal(r.hasTrack,false);
  assert.equal(r.hdg,90);
  assert.equal(predict(r,10).x,r.x);
  assert.equal(predict(r,10).n,r.n);
  const valid=fix({gs:100,track:90,seen_pos:10},10);
  assert.ok(predict(valid,10).x-valid.x>514);
  assert.equal(valid.lon,raw.lon);
});
