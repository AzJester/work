import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { category, matchesText, trafficView, feedHealth, feedOutage, emergency } from '../phx-digital-twin/data/runtime/traffic.js';

const op = { code:'ASA', name:'Alaska Airlines' };
test('one traffic status distinguishes simulation, connection, stale snapshots, loss and recovery',()=>{
  const live={on:false,snapshot:20};
  assert.match(feedHealth(live,false,20).label,/Simulated/);
  assert.match(feedHealth(live,true,20).label,/Sim.*Connecting/);
  live.on=true;
  const healthy=feedHealth(live,false,20);
  assert.equal(healthy.label,'Live ADS-B · 0 s');
  assert.equal(healthy.announcement,feedHealth(live,false,32).announcement);
  assert.equal(feedHealth(live,false,33).label,'Delayed · 13 s');
  live.cached=true;
  assert.equal(feedHealth(live,false,22).label,'Cached · 2 s');
  live.fails=1;
  assert.equal(feedHealth(live,false,42).label,'Feed lost · 22 s');
  live.snapshot=null;
  assert.equal(feedHealth(live,false,42).label,'Feed lost · Time unknown');
  live.fails=0;live.cached=false;
  assert.equal(feedHealth(live,false,50).label,'Time unknown');
  live.snapshot=50;
  assert.deepEqual(feedHealth(live,false,50),healthy);
});

const plane = { id:1, callsign:'ASA841', op, x:9, n:0, type:'B739', hex:'AE9AB1', reg:'N369AS', phase:'gate', gate:{name:'E9'} };
const fleet = [plane, { ...plane, callsign:'ASA200', id:2, x:5, phase:'arr', gate:{name:'E10'} },
  { ...plane, callsign:'ASA100', id:3, x:-7, phase:'push', gate:{name:'E1'} }];

test('the page and bootstrap choose Match Clock unless a valid override is present',()=>{
  const html=readFileSync(new URL('../phx-digital-twin/index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('../phx-digital-twin/app.js',import.meta.url),'utf8');
  assert.match(html,/<option value="local" selected>Match Clock<\/option>/);
  assert.match(app,/some\(o=>o.value===lightChoice\)\?lightChoice:'local'/);
});

test('all simulated phases and live surface reports have one category',()=>{
  const sim = {arr:'arr',roll:'taxi',taxi:'taxi',gate:'gate',parked:'gate',push:'taxi',start:'taxi',taxiout:'taxi',tkof:'dep',climb:'dep'};
  for(const [phase,group] of Object.entries(sim))assert.equal(category({phase}),group);
  const live = ['arr','climb','lvl','unknown','roll','parked','taxi'].map((phase,i)=>({
    ...plane,id:i,phase,live:true,grounded:i>=4
  }));
  const {items,counts}=trafficView(live,'','','activity');
  assert.deepEqual(counts,{arr:1,dep:1,taxi:3,gate:2});
  assert.equal(items.length,live.length);
});

test('short gate names match whole stand codes including inferred locations',()=>{
  assert.equal(trafficView(fleet,'E1','','activity').items[0].id,3);
  assert.deepEqual(trafficView(fleet,'E9','','activity').items,[plane]);
  assert.ok(matchesText({...plane,live:true,liveSpot:'Near E9 (inferred)'},'GATE E9'));
  assert.ok(!matchesText({...plane,live:true,liveSpot:''},'E9'));
  for(const query of ['ASA841','ALASKA','ASA','B739','N369AS','AE9AB1'])assert.ok(matchesText(plane,query));
});

test('phase filters preserve search counts and sorting never mutates the simulator',()=>{
  const view=trafficView(fleet,'ASA','gate','activity');
  assert.deepEqual(view.counts,{arr:1,dep:0,taxi:1,gate:1});
  assert.deepEqual(view.items,[plane]);
  const ids=sort=>trafficView(fleet,'','',sort).items.map(a=>a.id);
  assert.deepEqual(ids('distance'),[2,3,1]);
  assert.deepEqual(ids('callsign'),[3,2,1]);
  assert.deepEqual(fleet.map(a=>a.id),[1,2,3]);
  assert.deepEqual(trafficView(fleet,'NONEXISTENT','','activity').items,[]);
});

const flight=(id,over)=>({...plane,id,callsign:'SWA'+id,live:true,grounded:false,gate:undefined,liveSpot:'',phase:'lvl',role:null,x:id*1000,n:0,...over});
test('Traffic opens on Sky Harbor flights with the next landing first',()=>{
  const live=[
    flight(1,{role:null,phase:'arr'}), flight(2,{role:'dep',phase:'climb',x:9000}), flight(3,{role:'arr',phase:'lvl',landing:{seconds:600}}),
    flight(4,{role:'arr',phase:'arr',landing:{seconds:90}}), flight(5,{role:'dep',phase:'climb',x:3000}),
    flight(6,{role:'ground',phase:'stop',grounded:true,liveSpot:'Near B12 (inferred)'}), flight(7,{role:'ground',phase:'taxi',grounded:true}),
  ];
  const view=trafficView(live,'','','activity','phx');
  assert.deepEqual(view.items.map(a=>a.id),[4,3,5,2,7,6]);
  assert.deepEqual(view.counts,{arr:2,dep:2,taxi:1,gate:1});
  assert.equal(view.total,6);
  assert.deepEqual(trafficView(live,'','arr','activity','phx').items.map(a=>a.id),[4,3]);
  // Everything else stays one switch away, after the Sky Harbor flights.
  const all=trafficView(live,'','','activity','all');
  assert.equal(all.items.length,7);
  assert.equal(all.items.at(-1).id,1);
});

test('a search looks through all traffic, whichever list is open',()=>{
  const live=[flight(1,{role:null}),flight(2,{role:'arr',landing:{seconds:300}})];
  assert.deepEqual(trafficView(live,'SWA1','','activity','phx').items.map(a=>a.id),[1]);
  assert.deepEqual(trafficView(live,'ALASKA','','activity','phx').items.map(a=>a.id),[2,1]);
});

test('an aircraft squawking an emergency code leads the list',()=>{
  const live=[flight(1,{role:'arr',landing:{seconds:60}}),flight(2,{role:null,sq:'7700'})];
  assert.deepEqual(trafficView(live,'','','activity','phx').items.map(a=>a.id),[2,1],'also when it is not a Sky Harbor flight');
  assert.equal(emergency('7700'),'Emergency');
  assert.equal(emergency('7600'),'Radio failure');
  assert.equal(emergency('7500'),'Unlawful interference');
  assert.equal(emergency('1200'),'');
});

test('an outage is explained once positions really have stopped, not for one missed answer or a slow feed',()=>{
  const live={on:true,fails:0,cached:false,snapshot:100,lastOk:100_000};
  assert.equal(feedOutage(live,103),null);
  // One missed answer, or a feed that is late but still sending.
  assert.equal(feedOutage({...live,fails:1},118),null);
  assert.equal(feedOutage(live,121),null);
  // No answers, or the relay repeating an old copy.
  assert.deepEqual(feedOutage({...live,fails:3},121),{seconds:21,cleared:false});
  assert.deepEqual(feedOutage({...live,cached:true},121),{seconds:21,cleared:false});
  // Aircraft leave the map after a minute without a report.
  assert.deepEqual(feedOutage({...live,fails:6},165),{seconds:65,cleared:true});
  assert.deepEqual(feedOutage(live,165),{seconds:65,cleared:true});
  // A feed that gives no time of its own counts from the last answer.
  assert.deepEqual(feedOutage({...live,snapshot:null,fails:4},130),{seconds:30,cleared:false});
  assert.equal(feedOutage({...live,on:false,fails:9},400),null);
});
