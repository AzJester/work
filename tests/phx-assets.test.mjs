import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settled } from 'node:timers/promises';
import { TileCache } from '../phx-digital-twin/data/runtime/assets.js';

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
