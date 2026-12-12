import test from 'node:test';
import assert from 'node:assert/strict';
import {
  runwayState, connectedZones, scheduleArrival, runwayAvailable, takeRunway, timeToThreshold,
  groundPlan, passesStand, yieldTo, stopAt, closePlan,
} from '../phx-digital-twin/data/runtime/simulation.js';

const plane = { L:40, S:34 };
function line(x,n,dx,dn) {
  const len = Math.hypot(dx,dn);
  return {len, cum:[0,len], at(s){return {i:0, x:x+dx*s/len, n:n+dn*s/len};}};
}
function plan(path, push) { return groundPlan(plane,path,0,path.len,push); }
function queue(later,...earlier) {
  for (const peer of earlier) yieldTo(later, peer);
  later.waits.sort((a,b)=>b.at-a.at);
  return later;
}

test('one runway timeline for arrivals, departure releases and crossings, even after late exit', () => {
  const runway=runwayState(), a={}, b={}, crossing={}, departure={};
  assert.ok(scheduleArrival(runway,a,300,75));
  assert.equal(scheduleArrival(runway,b,330,65),false);
  assert.ok(scheduleArrival(runway,b,500,65));
  assert.equal(runwayAvailable(runway,240,48),false);
  assert.ok(runwayAvailable(runway,100,85));
  assert.ok(takeRunway(runway,a,'land'));
  // Exceed the predicted end by two minutes. Actual occupancy wins.
  assert.equal(runwayAvailable(runway,495,20),false);
  assert.equal(takeRunway(runway,b,'land'),false);
  assert.equal(takeRunway(runway,crossing,'cross'),false);
  assert.equal(takeRunway(runway,departure,'depart'),false);
  assert.deepEqual([...runway.occ],[a]);
  runway.occ.delete(a);
  assert.ok(takeRunway(runway,b,'land'));
  runway.occ.delete(b);
  assert.ok(takeRunway(runway,crossing,'cross'));
  assert.equal(takeRunway(runway,departure,'depart'),false);
  runway.cross.delete(crossing);
  assert.ok(takeRunway(runway,departure,'depart'));
});

test('approach prediction starts at current path distance and excludes the ground legs', () => {
  const path={p:[{},{},{},{}],cum:[0,1000,1800,2400],vb:[110,90,70,20],sThr:1800,seg:s=>s<1000?0:1};
  assert.equal(timeToThreshold(path,0),20);
  assert.equal(timeToThreshold(path,500),15);
  assert.equal(timeToThreshold(path,1400),5);
});

test('new simulation clocks cannot inherit the previous takeoff or claims', () => {
  const prior=runwayState();
  prior.lastTk=1920;
  for(const bucket of [prior.occ, prior.req, prior.cross])bucket.add({});
  scheduleArrival(prior,{},2100,70);
  const next=runwayState();
  assert.ok(180-next.lastTk>50);
  assert.ok(runwayAvailable(next,180,85));
  assert.deepEqual([next.arrivals.size,next.req.size,next.occ.size,next.cross.size],[0,0,0,0]);
});

test('opposing traffic waits outside a shared chain with no bypass on timeout', () => {
  const earlier=plan(line(-100,0,300,0));
  const later=queue(plan(line(400,0,-400,0)),earlier);
  const blocked=stopAt(later);
  assert.ok(blocked>0 && blocked<160);
  for(let seconds=0;seconds<400;seconds++)assert.equal(stopAt(later),blocked);
  earlier.cursor=250;
  assert.equal(stopAt(later),blocked);
  closePlan({plan:earlier});
  assert.equal(stopAt(later),Infinity);
});

test('crossings release locally and a following aircraft advances without overtaking', () => {
  const first=plan(line(-100,0,300,0));
  const crossing=queue(plan(line(0,150,0,-300)),first);
  assert.ok(stopAt(crossing)<110);
  first.cursor=180;
  assert.equal(stopAt(crossing),Infinity);
  const following=queue(plan(line(-100,0,300,0)),first);
  const limit=stopAt(following);
  assert.ok(limit>0 && limit<=140);
  first.cursor=250;
  assert.ok(stopAt(following)>limit && stopAt(following)<=210);
});

test('reverse pushback, crossing and merging routes yield to earlier reservations only', () => {
  const leader=plan(line(-200,0,400,0));
  const gate=queue(plan(line(0,0,250,0),line(0,100,0,-100)),leader);
  assert.ok(stopAt(gate)<-40 && stopAt(gate)>-100);
  leader.cursor=315;
  assert.ok(stopAt(gate)>0 && stopAt(gate)<75);
  closePlan({plan:leader});
  assert.equal(stopAt(gate),Infinity);
});

test('stand clearance retains sharp bends and checks between samples', () => {
  const bend={cum:[0,10,20],len:20,at(s){return {i:s<10?0:1,x:Math.min(s,10),n:Math.max(0,s-10)};}};
  const route=plan(bend);
  assert.ok(passesStand(route,10+28, -28,plane));
  assert.ok(passesStand(route,2.5, -39.99,plane));
  assert.equal(passesStand(route,52,6,plane),false);
});

test('departures arriving at opposite sides of an entry use the runway queue once inside the hold lines', () => {
  const runway=runwayState();
  const earlyRoute=Object.assign(plan(line(0,-300,0,300)), {runway,hold:220});
  const firstAtEntry=Object.assign(plan(line(0,200,0,-200)), {runway,hold:120});
  queue(firstAtEntry,earlyRoute);
  assert.equal(stopAt(firstAtEntry),Infinity);
  runway.departures.add(firstAtEntry);
  runway.departures.add(earlyRoute);
  assert.ok(takeRunway(runway,firstAtEntry,'depart'));
  assert.equal(takeRunway(runway,earlyRoute,'depart'),false);
  assert.deepEqual([...runway.departures],[earlyRoute]);
  runway.occ.delete(firstAtEntry);
  assert.ok(takeRunway(runway,earlyRoute,'depart'));
  const sameSide=Object.assign(plan(line(0,-600,0,600)), {runway,hold:520});
  queue(sameSide,earlyRoute);
  assert.ok(stopAt(sameSide)<sameSide.hold);
});

test('a curved runway exit never queues behind its own lock across short boundary gaps', () => {
  const zones=[
    {r:2,sIn:100,sOut:750}, {r:2,sIn:758,sOut:810}, {r:2,sIn:815,sOut:930},
    {r:1,sIn:970,sOut:1130}, {r:1,sIn:1600,sOut:1740},
  ];
  assert.deepEqual(connectedZones(zones),[
    {r:2,sIn:100,sOut:930}, {r:1,sIn:970,sOut:1130}, {r:1,sIn:1600,sOut:1740},
  ]);
  assert.equal(zones[0].sOut,750);
});
