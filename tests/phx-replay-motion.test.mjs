import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replaySample, replaySpan } from '../phx-digital-twin/data/runtime/replay.js';

const first=Object.freeze([0,5,358,'TEST','Recent',1]);
const last=Object.freeze([40,25,2,'TEST','Predicted',1]);
const a=Object.freeze({time:10000,recordedAt:100,source:'test',tracks:Object.freeze([first])});
const b=Object.freeze({time:12000,recordedAt:2100,source:'test',tracks:Object.freeze([last])});

test('replay keeps exact recordings and interpolates the shortest heading arc and position',()=>{
  assert.equal(replaySample(a,b,0),a.tracks);
  assert.equal(replaySample(a,b,1),b.tracks);
  assert.equal(replaySample(b,undefined,0),b.tracks);
  assert.deepEqual(replaySample(a,b,.5),[[20,15,0,'TEST','Recent',1]]);
  assert.equal(replaySample(a,b,.75)[0][2],1);
  const reverse={...a,tracks:[[0,5,2,'TEST','Recent',1]]};
  assert.equal(replaySample(reverse,{...b,tracks:[first]},.75)[0][2],359);
});

test('callsign filtering retains only the same session identity, even for duplicate callsigns',()=>{
  const other=[100,5,0,'TEST','Recent',2];
  const from={...a,tracks:[first,other]};
  const to={...b,tracks:[[120,5,0,'TEST','Recent',2],last]};
  assert.deepEqual(replaySample(from,to,.5,'TEST').map(t=>t[0]),[20,110]);
  assert.deepEqual(replaySample(from,to,.5,'MISSING'),[]);
  assert.equal(replaySample(from,b,.5)[1],other);
});

test('replay holds missing, stale, mismatched, discontinuous, or jumped tracks until their next fix',()=>{
  for(const change of [
    {source:'new source'}, {recordedAt:6000}, {time:9000}, {time:95000}, {tracks:[]},
    {tracks:[[10,5,2,'TEST','Stale',1]]}, {tracks:[[10,5,2,'OTHER','Recent',1]]},
    {tracks:[[10,5,2,'TEST','Recent',3]]}, {tracks:[[2000,5,2,'TEST','Recent',1]]}
  ])assert.equal(replaySample(a,{...b,...change},.5)[0],first);
  const expired=[0,5,358,'TEST','Expired',1];
  assert.equal(replaySample({...a,tracks:[expired]},b,.5)[0],expired);
});

test('replay timing uses elapsed capture time, including partial captures and accelerated clocks',()=>{
  assert.equal(replaySpan(a,b),500);
  assert.equal(replaySpan(a,{...b,recordedAt:1100}),250);
  assert.equal(replaySpan(a,{...b,recordedAt:80000}),500);
  assert.equal(replaySample(a,{...b,time:a.time+24000},.25)[0][0],10);
});
