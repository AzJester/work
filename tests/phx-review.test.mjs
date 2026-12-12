import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scenarioRandom,validSeed,simulationClock} from '../phx-digital-twin/data/runtime/scenario.js';
import {scenarioLink} from '../phx-digital-twin/data/runtime/review.js';
import {trackKey,transitions,exportReview} from '../phx-digital-twin/data/runtime/record.js';
import {replaySample,replayTracks} from '../phx-digital-twin/data/runtime/replay.js';
import {releaseMap} from '../phx-digital-twin/tools/build_index.mjs';

test('ten wall seconds advance requested simulated time at each target cadence',()=>{
  for(const hz of [5,10,24,30,59,60,120,144])for(const speed of [1,4,12]){
    const clock=simulationClock();
    let steps=0;
    for(let i=0;i<10*hz;i++)steps+=clock.advance(1/hz,speed).steps;
    assert.equal(steps,300*speed, hz+' Hz at '+speed+'x');
    assert.equal(clock.lostSeconds,0);
    assert.equal(clock.lagging,false);
  }
});
test('catch-up is bounded and reports slow playback, pause and step exclude idle time',()=>{
  const clock=simulationClock();
  assert.equal(clock.advance(6).steps,90);
  assert.equal(clock.lostSeconds,2.5);
  assert.equal(clock.lagging,true);
  clock.setPaused(true);
  assert.equal(clock.advance(60).steps,0);
  clock.step();assert.equal(clock.advance(30,12).steps,1);
  clock.setPaused(false);
  assert.equal(clock.advance(1/30).steps,1);
  clock.reset();assert.equal(clock.lostSeconds,0);
});
test('scenario link captures a reusable seed without forwarding custom receivers',()=>{
  assert.equal(validSeed('0'),0);
  for(const s of [null,'','-1','4.3','012344334450','4294967296'])assert.equal(validSeed(s),null);
  const a=scenarioRandom(11573),b=scenarioRandom(11573);
  for(let i=0;i<500;i++)assert.equal(a(),b());
  const href=scenarioLink('https://example.org/airport/?feed=private&token=test#private',{seed:11573,flow:'west',start:1800000000000,speed:4,gateView:true});
  assert.equal(href,'https://example.org/airport/?traffic=sim&seed=11573&flow=west&start=1800000000000&rate=4&paused=1&view=gates');
});
test('review isolates reused callsigns across sessions and reports all discontinuities',()=>{
  const a={time:5000,recordedAt:5000,source:'A',epoch:7,tracks:[[0,0,0,'ONE','Recent',11],[1,2,0,'ONE','Recent',12]]};
  const b={...a,epoch:8,time:7000,recordedAt:7000,tracks:[[2,0,0,'ONE','Recent',11]]};
  const key=trackKey(a,a.tracks[0]);
  assert.deepEqual(replayTracks(a,key),[a.tracks[0]]);
  assert.deepEqual(replayTracks(b,key),[]);
  assert.equal(replaySample(a,b,.5)[0][0],0);
  assert.deepEqual(transitions(a,b),['New session']);
  assert.deepEqual(transitions(a,{...b,source:'B',time:4000,recordedAt:10000}),['Capture gap 5.0 s','New session','Provider changed','Clock changed']);
});
test('review export keeps raw and display evidence separate without aircraft identifiers',()=>{
  const observed={fixMs:1000,relayMs:1080,receivedMs:1100,lat:33.43,lon:-112.1,provider:'privateReceiver',baroFt:950,hex:'ABCDE0'};
  const a={time:1200,recordedAt:5000,source:'privateReceiver',epoch:7,tracks:[[10,20,0,'SAMPLE1','Recent',8,{observed,altM:0,ground:true,segment:1}]]};
  const data=exportReview([a]);
  assert.doesNotMatch(JSON.stringify(data),/SAMPLE1|ABCDE0|privateReceiver/);
  const t=data.frames[0].tracks[0];
  assert.equal(t.observed.baroFt,950);
  assert.equal(t.observed.fixMs,1000);
  assert.equal(t.displayed.altM,0);
  assert.equal(t.segment,1);
  assert.equal(data.checks.nonFiniteDisplay,0);
});
test('the manifest resolves every application module to the same release',()=>{
  const fragment=readFileSync(new URL('../phx-digital-twin/phx-twin.html',import.meta.url),'utf8');
  const {version,imports}=releaseMap(fragment);
  assert.notEqual(releaseMap(fragment+' ').version,version);
  for(const [path,resolved] of Object.entries(imports)){
    assert.equal(resolved,path+'?build='+version);
    assert.doesNotMatch(readFileSync(new URL('../phx-digital-twin/'+path,import.meta.url),'utf8'),/\.js\?v=/);
  }
});

test('replay reports concurrent gaps and corrections only for the affected track',()=>{
  const sample=(id,segment,altM=-7.285)=>[0,0,10,'SAME','Recent',id,{segment,altM}];
  const a={epoch:1,source:'A',time:0,recordedAt:0,tracks:[sample(10,1),sample(11,1)]};
  const b={...a,time:5000,recordedAt:5000,tracks:[sample(10,2,NaN),sample(11,1)]};
  const all=['Capture gap 5.0 s','Track reacquired'];
  assert.deepEqual(transitions(a,b),all);
  const selected=exportReview([a,b],trackKey(a,a.tracks[0]));
  assert.deepEqual(selected.frames[1].events,all);
  assert.equal(selected.checks.nonFiniteDisplay,1);
  const other=exportReview([a,b],trackKey(a,a.tracks[1]));
  assert.deepEqual(other.frames[1].events,['Capture gap 5.0 s']);
  assert.equal(other.checks.nonFiniteDisplay,0);
  assert.equal(other.frames[1].tracks[0].displayed.altM,-7.285);
  assert.deepEqual(transitions(a,{...b,epoch:2}),['Capture gap 5.0 s','New session']);
});
