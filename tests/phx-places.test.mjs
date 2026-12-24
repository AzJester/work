import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { placeNames } from '../phx-digital-twin/data/runtime/places.js';
import { everyGate } from '../phx-digital-twin/data/runtime/stands.js';

const ap=JSON.parse(readFileSync(new URL('../phx-digital-twin/data/airport.json',import.meta.url)));
const places=placeNames(ap,{x:560,n:20,top:99});

test('the names a passenger looks for stand on the model',()=>{
  const names=places.map(p=>p.name);
  for(const name of ['Terminal 3','Terminal 4','Control tower','Gates A1–A14','Gates A15–A30','Gates B1–B14','Gates B15–B28',
    'Gates C1–C10','Gates C11–C20','Gates D1–D8','Gates D11–D18','Gates E1–E10','Gates F1–F10',
    'Runway 8','Runway 26','Runway 7L','Runway 25R','Runway 7R','Runway 25L'])assert.ok(names.includes(name),name);
  assert.equal(new Set(names).size,names.length);
});

test('each gate name sits among its own gates and every gate belongs to one of them',()=>{
  const piers=places.filter(p=>p.kind==='gates');
  let covered=0;
  for(const pier of piers){
    const [,letter,from,to]=/^Gates ([A-F])(\d+)–[A-F](\d+)$/.exec(pier.name);
    const own=everyGate(ap.gates).filter(g=>new RegExp('^'+letter+'\\d+$').test(g.name)&&+g.name.slice(1)>=+from&&+g.name.slice(1)<=+to);
    covered+=own.length;
    assert.ok(own.every(g=>Math.hypot(g.p[0]-pier.x,g.p[1]-pier.n)<260),pier.name);
  }
  assert.equal(covered,everyGate(ap.gates).filter(g=>/^[A-F]\d+$/.test(g.name)).length);
});

test('names thin out with distance: gates close up, terminals and runways from further away',()=>{
  const far=kind=>Math.max(...places.filter(p=>p.kind===kind).map(p=>p.far));
  assert.ok(far('gates')<far('terminal'));
  assert.ok(far('gates')<far('runway'));
  for(const p of places)assert.ok(p.near<p.far&&[p.x,p.n,p.up].every(Number.isFinite),p.name);
});
