import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { viewport,mapPlaces } from '../phx-digital-twin/data/runtime/overview.js';
import { replayTime,replayTracks } from '../phx-digital-twin/data/runtime/replay.js';

const ap=JSON.parse(readFileSync(new URL('../phx-digital-twin/data/airport.json',import.meta.url),'utf8'));

test('plan and replay map east to the right and north up on desktop and phone',()=>{
  for(const [w,h] of [[1280,540],[340,660]]){
    const {screen,world}=viewport(w,h,{x:120,n:-20,zoom:2});
    assert.deepEqual(screen(120,-20),[w/2,h/2]);
    const [u,v]=screen(180,50);
    assert.ok(u>w/2 && v<h/2);
    const [x,n]=world(u,v);
    assert.ok(Math.abs(x-180)<1e-6 && Math.abs(n-50)<1e-6);
    const airport=viewport(w,h);
    for(const {ends} of ap.runways)for(const {p} of ends){
      const [u,v]=airport.screen(...p);
      assert.ok(u>0 && u<w && v>0 && v<h);
    }
  }
});

test('plan destinations match mapped gates including repeated source identifiers',()=>{
  const places=mapPlaces(ap);
  assert.equal(new Set(places.map(p=>p.name)).size,places.length);
  assert.equal(places.filter(p=>p.gate).length,ap.gates.filter(g=>/^[A-F]\d+$/.test(g.name)).length);
  const target=places.find(p=>p.name==='Gate E9');
  assert.deepEqual([target.x,target.n],ap.gates.find(g=>g.name==='E9').p);
  assert.equal(places.filter(p=>p.name.startsWith('Runway ')).length,ap.runways.length);
  for(const [name,pattern] of [['Terminal 3',/^[EF]/],['Terminal 4',/^[ABCD]/]]){
    const {screen}=viewport(350,680,places.find(p=>p.name===name));
    for(const {gate} of places.filter(p=>p.gate && pattern.test(p.gate.name))){
      const [u,v]=screen(...gate.p);
      assert.ok(u>0 && u<350 && v>0 && v<680);
    }
  }
});

test('replay reports Phoenix calendar date and UTC across local midnight year-round',()=>{
  assert.equal(replayTime(Date.parse('2026-07-15T05:09:12Z')),'2026-07-14 · 22:09:12 MST · 05:09:12Z');
  assert.equal(replayTime(Date.parse('2026-01-01T07:00:00Z')),'2026-01-01 · 00:00:00 MST · 07:00:00Z');
});

test('filtering replay does not mutate snapshot tracks or reuse a missing callsign',()=>{
  const tracks=Object.freeze([[0,1,0,'PHX1','Recent'],[2,3,0,'PHX2','Stale']]);
  assert.deepEqual(replayTracks({tracks},'PHX2'),[tracks[1]]);
  assert.deepEqual(replayTracks({tracks},'PHX3'),[]);
  assert.deepEqual(replayTracks({tracks},''),tracks);
});
