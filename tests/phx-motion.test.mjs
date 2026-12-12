import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { frameQueue, shadowSchedule } from '../phx-digital-twin/data/runtime/graphics.js';
import { orbitTurn, tourPath, shortestArc, response, startGlide, glide, resolutionBudget, stepTrain } from '../phx-digital-twin/data/runtime/motion.js';

const near = (a, b, epsilon = 1e-6) => assert.ok(Math.abs(a-b) < epsilon, `${a} vs ${b}`);

test('the flight path keeps eye and focus in sync and crosses the loop seam smoothly', () => {
  const path = tourPath([
    [100,0,45,0,0,5], [96,10,45,0,0,6], [5,140,55,0,5,7],
    [-120,-15,65,0,0,6], [10,-130,52,0,0,5]
  ]);
  for (const curve of [path.eye, path.aim]) {
    const origin = curve.getPoint(0);
    near(origin.distanceTo(curve.getPoint(1)),0);
    const enter = origin.clone().sub(curve.getPoint(1-1e-6));
    const leave = curve.getPoint(1e-6).sub(origin);
    near(enter.distanceTo(leave),0,1e-5);
  }
  assert.deepEqual(path.eye.getPoint(0).toArray(),[100,45,0]);
  assert.deepEqual(path.aim.getPoint(0).toArray(),[0,5,0]);
});

test('opposing camera offsets arc around the subject and land on its updated position', () => {
  const camera = { position:new Vector3(0,26,90), fov:48 };
  const end = { eye:new Vector3(200,38,-87), aim:new Vector3(200,3,0), fov:30 };
  const eye = new Vector3(), aim = new Vector3();
  const g = startGlide(camera,new Vector3(),end);
  near(glide(g,0,end,eye,aim),48);
  near(eye.distanceTo(camera.position),0);
  glide(g,g.duration/2,end,eye,aim);
  assert.ok(eye.distanceTo(aim)>70 && eye.y>38);
  end.eye.x+=20; end.aim.x+=20;
  near(glide(g,g.duration/2,end,eye,aim),30);
  near(eye.distanceTo(end.eye),0);
  near(aim.distanceTo(end.aim),0);
});

test('zoom and heading responses use elapsed seconds and short arcs through north', () => {
  near(shortestArc(359*Math.PI/180, Math.PI/180), Math.PI/90);
  for (const hz of [15,30,60,120,144]) {
    let value = 0;
    for (let i=0;i<hz;i++) value+=(1-value)*response(1/hz,3.5);
    near(value,1-Math.exp(-3.5));
  }
});

test('Sky Train brakes before reversing and its reference point stays still through the dwell', () => {
  const train = {s:25, len:315, speed:0, dir:1, wait:0};
  for (let i=0;i<3000 && train.dir===1;i++) {
    const s=train.s;
    stepTrain(train,1/60);
    assert.ok(train.s >= s && train.s-s <= 14/60+1e-6);
  }
  near(train.s,295);
  near(train.speed,0);
  for (let i=0;i<24;i++) stepTrain(train,1);
  near(train.s,295);
  stepTrain(train,1);
  stepTrain(train,1/60);
  assert.ok(train.s<295 && train.s>294.99);
});

test('render budget ignores one isolated stall, scales on sustained load, recovers slowly',()=>{
  const budget=resolutionBudget(1.5);
  const run=(n,dt)=>Array.from({length:n},()=>budget(dt)).filter(v=>v!==null);
  assert.deepEqual(run(1,5),[]);
  assert.deepEqual(run(110,1/60),[]);
  const ratios=run(180,1/20);
  assert.ok(ratios.length>0 && ratios[0]<1.5 && Math.min(...ratios)>=.825);
  assert.deepEqual(run(180,1/60),[]);
  near(run(2600,1/60).at(-1),1.5);
});

test('automatic orbit reaches the same heading at every cadence and turns a full circle in two minutes at speed',()=>{
  assert.equal(orbitTurn(3,0),0);
  assert(orbitTurn(0,.1)<orbitTurn(1,.1));
  for(const hz of [2,5,24,30,60,120,144]){
    let angle=0;
    for(let i=0;i<120*hz;i++)angle+=orbitTurn(i/hz,1/hz);
    near(angle,2*Math.PI-Math.PI/240);
    near(orbitTurn(10,1/hz)*120*hz,2*Math.PI);
  }
});

test('shadow refresh respects the frame budget and invalidates on view changes',()=>{
  const refresh=shadowSchedule();
  assert(refresh(0,false,false));
  assert(!refresh(16,false,false));
  assert(refresh(33,false,false));
  assert(!refresh(50,true,false));
  assert(refresh(51,true,false,true));
  assert(!refresh(90,true,false));
  assert(refresh(132,true,false));
  assert(!refresh(500,true,true));
  assert(!refresh(850,true,true));
  assert(!refresh(1200,true,true));
  assert(refresh(1550,true,true));
  assert(refresh(1600,true,true,true));
});

test('slow graphics defer stale frames without blocking input or hanging on a lost fence',()=>{
  let deleted=0, busy=true;
  const gl={
    TIMEOUT_EXPIRED:1, SYNC_GPU_COMMANDS_COMPLETE:2,
    fenceSync(type,flags){assert.equal(type,2);assert.equal(flags,0);return {};},
    clientWaitSync(fence,flags,timeout){assert.equal(flags,0);assert.equal(timeout,0);return busy?1:0;},
    deleteSync(){deleted++;}
  };
  const queue=frameQueue(gl);
  assert.equal(queue.busy(0),false);
  queue.submitted(1);
  assert(queue.busy(18));
  busy=false;
  assert.equal(queue.busy(34),false);
  assert.equal(deleted,1);
  queue.submitted(45);
  busy=true;
  queue.lost();
  assert.equal(queue.busy(50),false);
  queue.submitted(60);
  assert.equal(queue.busy(1560),false);
  assert.equal(deleted,2);
  const fallback=frameQueue({});
  fallback.submitted(60);
  assert.equal(fallback.busy(100),false);
});
