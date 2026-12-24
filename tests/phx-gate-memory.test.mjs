import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gateMemory } from '../phx-digital-twin/data/runtime/gate-memory.js';

const quiet = (hex, stand, more = {}) => ({hex, stand, callsign:hex.toUpperCase(), x:100, n:200, radius:20, heard:1000, ...more});
const flying = (hex, more = {}) => ({hex, x:9000, n:9000, radius:20, ground:false, ...more});
const stands = memory => memory.list().map(a=>a.stand).sort();

test('an aircraft that goes quiet at a gate stays, with the time it was last heard',()=>{
  const memory=gateMemory();
  assert.equal(memory.keep(quiet('a1','B19')),true);
  assert.deepEqual(memory.list(),[quiet('a1','B19')]);
  assert.deepEqual(memory.sweep([flying('b2')],1600),[]);
  assert.deepEqual(stands(memory),['B19']);
});

test('it goes when the same aircraft is heard again, wherever that is',()=>{
  const memory=gateMemory();
  memory.keep(quiet('a1','B19'));
  assert.deepEqual(memory.sweep([flying('a1')],1600).map(a=>a.hex),['a1']);
  assert.deepEqual(memory.list(),[]);
});

test('it goes when another aircraft is on the ground in its place, not when one flies over',()=>{
  const memory=gateMemory();
  memory.keep(quiet('a1','B19'));
  assert.deepEqual(memory.sweep([flying('b2',{x:110,n:205})],1600),[]);
  assert.deepEqual(memory.sweep([flying('b2',{x:145,n:200,ground:true})],1600),[]);
  assert.deepEqual(memory.sweep([flying('b2',{x:130,n:200,ground:true})],1600).map(a=>a.hex),['a1']);
});

test('a gate keeps only the latest aircraft, and none for longer than three hours',()=>{
  const memory=gateMemory();
  memory.keep(quiet('a1','B19'));
  memory.keep(quiet('b2','B19',{heard:2000}));
  memory.keep(quiet('c3','C11',{x:500,heard:9000}));
  assert.deepEqual(memory.list().map(a=>a.hex).sort(),['b2','c3']);
  assert.deepEqual(memory.sweep([],2000+3*3600+1).map(a=>a.hex),['b2']);
  assert.deepEqual(stands(memory),['C11']);
  assert.deepEqual(memory.clear().map(a=>a.hex),['c3']);
  assert.deepEqual(memory.list(),[]);
});

test('an aircraft that was not at a gate is not kept',()=>{
  const memory=gateMemory();
  assert.equal(memory.keep(quiet('a1',null)),false);
  assert.deepEqual(memory.list(),[]);
});
