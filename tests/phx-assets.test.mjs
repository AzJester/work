import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settled } from 'node:timers/promises';
import { TileCache, decodeImage, inLine, PhotoRequests, readCounted, validPhotoGrid } from '../phx-digital-twin/data/runtime/assets.js';

test('failed close-up imagery retries with bounded backoff and clears on success',async()=>{
  let attempts=0;
  const cache = new TileCache(4,async()=>{
    if (++attempts<3) throw Error('offline');
    return {};
  },()=>{});
  const visible=[{key:'A'}];
  cache.update(visible);
  await settled();
  assert.equal(cache.busy,0);
  cache.update(visible);
  assert.equal(attempts,1);
  const first=cache.bad.get('A');
  assert.equal(first.delay,1000);
  cache.update(visible,first.until+1);
  await settled();
  const second=cache.bad.get('A');
  assert.equal(second.delay,2000);
  cache.update(visible,second.until+1);
  await settled();
  assert.equal(attempts,3);
  assert.equal(cache.bad.size,0);
  assert.ok(cache.tiles.get('A').mesh);
});

test('fast camera travel cancels old requests, frees slots and caps retained meshes',async()=>{
  const jobs=[],removed=[];
  const cache=new TileCache(4,({key},signal)=>new Promise(resolve=>jobs.push({signal,finish:()=>resolve({key})})),mesh=>removed.push(mesh.key));
  const area=n=>Array.from({length:6},(_,i)=>({key:n+'-'+i}));
  cache.update(area(0));
  assert.equal(cache.busy,2);
  cache.update(area(1));
  assert.ok(jobs[0].signal.aborted&&jobs[1].signal.aborted);
  for(const job of jobs.splice(0))job.finish();
  await settled();
  assert.equal(cache.busy,0);
  assert.deepEqual(removed,['0-0','0-1']);
  for(let n=1;n<=50;n++){
    cache.update(area(n));
    assert.ok(cache.tiles.size<=4 && cache.busy<=2);
    for(const job of jobs.splice(0))job.finish();
    await settled();
  }
  assert.equal(cache.tiles.size,4);
  assert.equal(cache.busy,0);
  assert.equal(removed.length,100);
});

test('reconnection before rejection queues one retry and success clears queued retries',()=>{
  const photos = new PhotoRequests();
  for (const key of ['metro','air']) {
    photos.pending.add(key);
    assert.equal(photos.retry(key),false);
    assert.equal(photos.retry(key),false);
  }
  assert.equal(photos.finish('metro',null),true);
  assert.equal(photos.finish('air',{}),false);
  assert.equal(photos.queued.size,0);
  assert.equal(photos.retry('air'),true);
  photos.pending.add('metro');
  assert.equal(photos.finish('metro',null),false);
  assert.equal(photos.pending.size,0);
});

test('cancellation releases a stalled decoder and disposes the late bitmap',async t=>{
  const ctrl = new AbortController();
  let finish, closed=0, started;
  const decoding = new Promise(resolve=>{started=resolve;});
  const original = globalThis.createImageBitmap;
  t.after(()=>{
    if (original) globalThis.createImageBitmap=original;
    else delete globalThis.createImageBitmap;
  });
  globalThis.createImageBitmap=()=>new Promise(resolve=>{finish=resolve;started();});
  const task=decodeImage('data:image/jpeg;base64,/9j/',ctrl.signal,true);
  await decoding;
  ctrl.abort();
  await assert.rejects(task,{name:'AbortError'});
  finish({close:()=>closed++});
  await settled();
  assert.equal(closed,1);
});

test('invalid photo geometry and color adjustments cannot reach the 3D renderer',()=>{
  const grid={rows:5,cols:8,tile_m:662.5,x0:-2650,n1:1450};
  const gain=[0.7,0.6,0.5],offset=[-9,18,50];
  assert(validPhotoGrid(grid));
  assert(validPhotoGrid({...grid,s2_match:{gain,offset}}));
  for (const s2_match of [{},{gain},{gain,offset:[0]},{gain:[0,1,NaN],offset},{gain,offset:[1,2,'0']}])
    assert.equal(validPhotoGrid({...grid,s2_match}),false);
  for (const tile_m of ['662.5',Infinity,0,-1]) assert.equal(validPhotoGrid({...grid,tile_m}),false);
  assert.equal(validPhotoGrid(null),false);
});

test('the full pictures arrive one at a time, and one that hangs or fails does not stop the rest',async()=>{
  const log=[], finish={};
  const load=key=>()=>{log.push(key);return new Promise((yes,no)=>{finish[key]=value=>value?yes(value):no(Error('offline'));});};
  const line=inLine({air:load('air'),base:load('base'),metro:load('metro'),wide:load('wide')},60);
  await settled();
  assert.deepEqual(log,['air'],'the airfield has the line to itself');
  finish.air('photo');
  assert.equal(await line.air,'photo');
  await settled();
  assert.deepEqual(log,['air','base']);
  finish.base(null);
  assert.equal(await line.base,null);
  await settled();
  assert.deepEqual(log,['air','base','metro']);
  // Nothing more is heard of the metro photo.
  await new Promise(done=>setTimeout(done,120));
  assert.deepEqual(log,['air','base','metro','wide']);
});

test('a counted download reports its bytes as they arrive and keeps its content',async t=>{
  const parts=['{"a":','[1,2,','3]}'].map(text=>new TextEncoder().encode(text)), counted=[];
  let send;
  t.mock.method(globalThis,'fetch',async()=>new Response(new ReadableStream({start(controller){send=controller;}}),{headers:{'content-type':'application/json'}}));
  const reading=readCounted('data/x.json','json',new AbortController().signal,bytes=>counted.push(bytes));
  await settled();
  send.enqueue(parts[0]);
  while(!counted.length)await settled();
  assert.deepEqual(counted,[5],'before the rest has arrived');
  send.enqueue(parts[1]);send.enqueue(parts[2]);send.close();
  assert.deepEqual(await reading,{a:[1,2,3]});
  assert.deepEqual(counted,[5,5,3]);
  t.mock.method(globalThis,'fetch',async()=>new Response('gone',{status:404}));
  await assert.rejects(readCounted('data/x.json','json',new AbortController().signal,()=>{}),/x\.json returned 404/);
});
