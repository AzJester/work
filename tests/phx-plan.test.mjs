import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { viewport,mapPlaces,movePlan,planFrame } from '../phx-digital-twin/data/runtime/overview.js';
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
  // The airport file predates the southwest concourse, so its eight gates are added.
  assert.equal(places.filter(p=>p.gate).length,ap.gates.filter(g=>/^[A-F]\d+$/.test(g.name)).length+8);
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

test('pointer zoom stays anchored through intermediate frames and accumulated wheel events',()=>{
  for(const [w,h] of [[1280,540],[340,660]]){
    const a={x:-90,n:50,zoom:3},u=w*.70,v=h*.53;
    const landmark=viewport(w,h,a).world(u,v);
    const b=movePlan(a,w,h,0,0,1.6,u,v);
    const c=movePlan(b,w,h,0,0,1.6,u,v);
    const mid=planFrame(a,b,30,210,true);
    for(const goal of [c,a]){
      for(const elapsed of [0,16,72,120,185,212]){
        const view=planFrame(mid,goal,elapsed,210,true);
        const [x,y]=viewport(w,h,view).screen(...landmark);
        assert.ok(Math.hypot(x-u,y-v)<1e-8);
      }
    }
    const pinch=movePlan(b,w,h,12,-8,1.2,u,v);
    const [x,y]=viewport(w,h,pinch).screen(...landmark);
    assert.ok(Math.hypot(x-u-12,y-v+8)<1e-8);
  }
});

test('timed plan navigation eases between views, preserves gate identity at arrival and resets exactly',()=>{
  const places=mapPlaces(ap),start=places[0],gate=places.find(p=>p.name==='Gate E9');
  const frame=t=>planFrame(start,gate,t,900);
  assert.equal(frame(0),start);
  assert.equal(frame(901),gate);
  assert.equal(planFrame(gate,start,0,0),start);
  assert.ok(frame(100).zoom>1 && frame(100).zoom<frame(450).zoom);
  assert.ok(frame(10).zoom-1<frame(450).zoom-frame(440).zoom);
  assert.ok(gate.zoom-frame(890).zoom<frame(450).zoom-frame(440).zoom);
  const far=places.filter(p=>p.gate).sort((a,b)=>b.x-a.x)[0];
  const between=planFrame(gate,far,450,900);
  assert.ok(between.zoom<gate.zoom&&between.zoom>=1);
  assert.ok(Math.abs(between.x-(gate.x+far.x)/2)<1e-6);
  assert.equal(planFrame(between,start,1600,900),start);
  assert.equal(movePlan(gate,1200,650,0,0,2).zoom,24);
  assert.deepEqual(movePlan(gate,1200,650,0,0,.01),{zoom:1,x:0,n:0});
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
