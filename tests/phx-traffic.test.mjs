import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { category, matchesText, trafficView } from '../phx-digital-twin/data/runtime/traffic.js';

const op = { code:'ASA', name:'Alaska Airlines' };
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
