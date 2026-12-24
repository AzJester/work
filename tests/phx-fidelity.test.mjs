import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { releaseFiles } from '../phx-digital-twin/tools/release_files.mjs';
import { buildIndex } from '../phx-digital-twin/tools/build_index.mjs';
import { FIELD, FT, normalize, predict } from '../phx-digital-twin/adsb.js';
import { agl, inferStand, oldPosition, positionAge, reportAge, status, weather, turnRate } from '../phx-digital-twin/data/runtime/fidelity.js';

test('field reference, local relief and touchdown',()=>{
  assert.equal(FIELD.elevM,1135*FT);
  const a=normalize({hex:'a12345',lat:FIELD.lat0,lon:FIELD.lon0,alt_baro:'ground'});
  assert.equal(a.alt,0);
  assert.equal(agl(500,175,false),325);
  assert.equal(agl(32,120,false),0);
  assert.equal(agl(0,-20,true),0);
});
test('cache delay in milliseconds and seconds',()=>{
  const ms=1800000000000;
  for(const now of [ms,ms/1000]) assert.equal(reportAge({now},1.5,ms+4000),5.5);
  assert.equal(reportAge({},3,ms),null);
  assert.equal(reportAge({now:ms},-2,ms-5000),null);
});
test('age has separate airborne and surface limits',()=>{
  assert.equal(status(2,true),'Recent');
  assert.equal(status(7,true),'Stale');
  assert.equal(status(7,false),'Predicted');
  assert.equal(status(16,false),'Stale');
  assert.equal(status(60,false),'Expired');
});
test('do not choose the wrong adjacent stand on weak evidence',()=>{
  const gates=[{p:[0,0],h:-90},{p:[20,0],h:270}];
  assert.equal(inferStand(gates,10,0,270),null);
  assert.equal(inferStand(gates,0,0,90),null);
  assert.equal(inferStand(gates,1,0,271),gates[0]);
  assert.equal(inferStand(gates,39,0,null),null);
});
test('rate wraps at north and rejects long gaps and implausible turns',()=>{
  const a={t:0,track:358,hasTrack:true,ground:false,gs:88};
  const b={...a,t:2,track:2};
  assert.ok(Math.abs(turnRate(a,b)-Math.PI/90)<1e-8);
  assert.equal(turnRate(a,{...b,t:15}),0);
  assert.equal(turnRate(a,{...b,track:80}),0);
  assert.equal(turnRate(a,{...b,ground:true}),0);
});
test('prediction follows the tangent then stops',()=>{
  const a={x:0,n:0,t:0,vx:0,vn:50,vs:0,alt:10,ground:false,turn:.05};
  const p=predict(a,4);
  assert.ok(p.x>0 && p.n<200);
  assert.deepEqual(predict(a,15),predict(a,200));
  assert.equal(predict({...a,turn:0},1).n,50);
});
test('station units, missing data and stale observations',()=>{
  const t=Date.now();
  const p={timestamp:new Date(t).toISOString(),windSpeed:{value:18.52,unitCode:'wmoUnit:km_h'},textDescription:'Light Rain'};
  assert.equal(weather(p,t).knots,10);
  assert.equal(weather(p,t).wet,true);
  assert.equal(weather(p,t).direction,null);
  assert.equal(weather(p,t+91*60000),null);
  assert.equal(weather({}),null);
});
test('published index exactly matches source',()=>{
  const read=file=>readFileSync(new URL('../phx-digital-twin/'+file,import.meta.url),'utf8');
  assert.equal(buildIndex(read('phx-twin.html')),read('index.html'));
});

import { runwayEvidence } from '../phx-digital-twin/data/runtime/fidelity.js';
import { parkingPoint, standAvailable, wallDistance } from '../phx-digital-twin/data/runtime/terminal.js';

test('arrival and departure evidence must match one specific runway axis',()=>{
  const end={id:'08',ux:1,un:0,hdg:90,thr:[0,0],rw:{len:3000}};
  const r={hasTrack:true,ground:false,x:-1500,n:2,track:91,alt:100,vs:-3,seenPos:1};
  assert.deepEqual(runwayEvidence(r,[end]),{id:'08',kind:'arrival'});
  assert.deepEqual(runwayEvidence({...r,x:2500,vs:3},[end]),{id:'08',kind:'departure'});
  for(const overrides of [{n:200},{track:270},{seenPos:8},{vs:3},{ground:true},{hasTrack:false}])
    assert.equal(runwayEvidence({...r,...overrides},[end]),null);
  assert.equal(runwayEvidence(r,[end,{...end,id:'09'}]),null);
});

test('simulated parking respects wall clearance without changing source coordinates',()=>{
  const g={name:'E9',h:0,p:[0,0]}, walls=[[-30,20,60,0]];
  assert.equal(wallDistance(g,walls),20);
  assert.deepEqual(parkingPoint(g,{L:40,R:2},walls),[0,-7]);
  assert.deepEqual(parkingPoint(g,{L:20,R:1},walls),g.p);
  assert.deepEqual(g.p,[0,0]);
});

test('release checks cover the runtime, geometry, imagery and local Three.js',()=>{
  const files=releaseFiles();
  for(const path of ['index.html','app.js','adsb.js','data/airport.json','data/terrain.b64.txt','data/buildings.b64.txt',
    'data/photo_airfield_4k.jpg','data/photo_metro.jpg','data/photo_tiles/2_4.jpg',
    'vendor/three-0.160.0/build/three.module.min.js']){
    assert.ok(files.has(path),path);
    assert.ok(readFileSync(new URL('../phx-digital-twin/'+path,import.meta.url)).length);
  }
  for(const name of ['motion','live-motion','aircraft-motion','clock','traffic','fidelity','overview','replay','terminal','imagery','tower','garage','airframe','apron','atmosphere','assets','graphics']){
    assert.ok(files.has('data/runtime/'+name+'.js'),name);
  }
});

test('KPHX WMO compound wind units, calm wind and gusts',()=>{
  const sample=(value,unitCode='wmoUnit:km_h-1')=>({value,unitCode});
  const p={timestamp:new Date().toISOString(),windSpeed:sample(18.52),windGust:sample(37.04)};
  assert.equal(weather(p).knots,10);
  assert.equal(weather(p).gust,20);
  assert.equal(weather({...p,windSpeed:sample(0)}).knots,0);
  assert.equal(weather({...p,windSpeed:sample(5,'wmoUnit:m_s-1')}).knots,10);
  assert.equal(weather({...p,windSpeed:sample(10,'unknown')}).knots,null);
});

import { panelSurface } from '../phx-digital-twin/data/runtime/airframe.js';
import { Color } from 'three';

test('parked wings and inbound reservations share stand clearance checks',()=>{
  const T={L:40,S:36,R:2},g={name:'E5',h:0,p:[0,0]};
  const near={name:'E7',h:0,p:[33,0],occ:{T,phase:'arr'}};
  const far={...near,p:[45,0]};
  assert.equal(standAvailable(g,T,[g,near],[]),false);
  assert.equal(standAvailable(g,T,[g,far],[]),true);
  assert.equal(standAvailable(g,T,[g,{...near,occ:null}],[]),true);
  assert.equal(standAvailable({...g,occ:{T}},T,[],[]),false);
});

test('weather uses the largest known reported sky fraction and handles missing layers',()=>{
  const read=(...amounts)=>weather({timestamp:new Date().toISOString(),cloudLayers:amounts.map(amount=>({amount}))}).cover;
  assert.equal(read('CLR'),0);
  assert.equal(read('FEW','OVC','BKN'),1);
  assert.equal(read('BKN','FEW'),.75);
  assert.equal(read('UNKNOWN'),null);
  assert.equal(read(),null);
});

test('wing and fin panels retain their span and have finite render attributes',()=>{
  for(const [tip,normal,carrier] of [[[18,2,5],[0,1,0],undefined],[[0,12,6],[1,0,0],'SWA']]){
    const geo=panelSurface([0,0,0],6,tip,1,.3,.1,normal,new Color(0xd3d3d3),carrier);
    geo.computeBoundingBox();
    const {color,position}=geo.attributes;
    assert.equal(position.count%3,0);
    assert.equal(color.count,position.count);
    assert.ok(Object.values(geo.attributes).every(attr=>attr.array.every(Number.isFinite)));
    assert.equal(carrier?geo.boundingBox.max.y:geo.boundingBox.max.x,carrier?12:18);
    assert.ok(new Set(color.array).size>=4);
    geo.dispose();
  }
});

test('only a really old position is marked, and the flight card always gives the exact age',()=>{
  // The feed sends each aircraft every few seconds and coasts between reports.
  // On 24 December 2026, 80% of the rows read Predicted or Stale for perfectly ordinary reports.
  for(const age of [0,2.4,14.9,29.9])assert.equal(oldPosition(age),'');
  assert.equal(oldPosition(30),'Old position');
  assert.equal(oldPosition(null),'Position age unknown');
  assert.equal(positionAge(3.24),'3.2 s');
  assert.equal(positionAge(41.7),'42 s, may have moved');
  assert.equal(positionAge(null),'Not reported');
});
