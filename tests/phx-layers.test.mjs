import { hazeShare } from '../phx-digital-twin/data/runtime/atmosphere.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guideways, railProfile, stationStops } from '../phx-digital-twin/data/runtime/skytrain.js';
import { stepTrain } from '../phx-digital-twin/data/runtime/motion.js';
import { sceneWeather, stationLine, comparePaths, intersectsDisk } from '../phx-digital-twin/data/runtime/layers.js';
import { taxiRouter } from '../phx-digital-twin/data/runtime/taxi-routing.js';

const ap = JSON.parse(readFileSync(new URL('../phx-digital-twin/data/airport.json',import.meta.url)));

test('station and scene wind remain distinct, including missing, calm and expired observations',()=>{
  const now = Date.UTC(2026,11,12,12);
  const observed = {time:now-600000,knots:12,direction:40};
  const options={observed,live:false,mode:'dust',flow:{windHdg:250},now};
  const sim=sceneWeather(options);
  assert.equal(sim.bearing,250);
  assert.match(sim.station,/11:50Z.*10 min ago.*40°/);
  assert.match(sim.summary,/Dust preset.*Simulated wind 250°/);
  const matched=sceneWeather({...options,mode:'auto',matchWind:true});
  assert.equal(matched.bearing,40);
  assert.match(matched.summary,/Station sky.*Station wind 40°/);
  const expired=sceneWeather({...options,live:true,now:now+81*60000});
  assert.equal(expired.bearing,null);
  assert.match(expired.station,/unavailable/);
  for(const variation of [{knots:0},{direction:null},{direction:440},{knots:null}]){
    const scene=sceneWeather({...options,live:true,observed:{...observed,...variation}});
    assert.equal(scene.bearing,null);
  }
});

test('Sky Train joins only connected through routes, braking at six platforms in both directions',()=>{
  const tracks = guideways(ap.skytrain).filter(line=>line.service);
  assert.equal(tracks.length,2);
  for(const track of tracks){
    const path=railProfile(track.points,(x,n)=>n>750 && n<860?30:11);
    let len=0;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],d=Math.hypot(b.x-a.x,b.n-a.n);
      assert.ok(d<=18.001 && Math.abs(a.y-b.y)<=.06*d+1e-6);
      len+=Math.hypot(d,b.y-a.y);
    }
    assert.ok(len>7800 && len<8000);
    const stops=stationStops(path);
    assert.equal(stops.length,6);
    const tr={s:stops[0],len,stops,dir:1,speed:0,wait:0};
    const visited=[];
    for(let i=0;i<60000 && visited.length<10;i++){
      const {s,wait}=tr;
      stepTrain(tr,1/30);
      if(wait>0)assert.equal(tr.s,s);
      else if(tr.wait){
        assert.equal(tr.speed,0);
        visited.push(stops.indexOf(tr.s));
      }
    }
    assert.deepEqual(visited,[1,2,3,4,5,4,3,2,1,0]);
  }
  assert.deepEqual(stationStops([{x:10,n:0,y:10},{x:300,n:0,y:10}]),[]);
  assert.equal(guideways(ap.skytrain.filter((_,i)=>i!==5)).filter(line=>line.service).length,1);
});

test('a temporary work zone excludes intersecting links without mutating the directional baseline',()=>{
  const {astar} = taxiRouter(ap);
  const start = ap.gates.find(g=>g.name==='C10').q;
  const dest = ap.runways.flatMap(r=>r.ends).find(e=>e.id==='26').entry;
  const original=astar(start,dest);
  const {baseline,disk,scenario}=comparePaths(ap.graph.v,astar,start,dest,.5);
  assert.ok(scenario && scenario.len>baseline.len);
  const intersects=route=>route.points.some((p,i,a)=>i>0 && intersectsDisk(a[i-1],p,disk));
  assert.equal(intersects(baseline),true);
  assert.equal(intersects(scenario),false);
  assert.deepEqual(astar(start,dest),original);
  assert.deepEqual(comparePaths(ap.graph.v,astar,start,dest,0),{baseline});
  assert.deepEqual(comparePaths([],()=>null,0,1,.5),{baseline:null});
  assert.equal(comparePaths([[0,0],[300,0]],(s,t,exclude)=>exclude?.(s,t)?null:[s,t],0,1,.5).scenario,null);
});

test('the top strip gives the weather in the visitor’s units, and nothing when it is unknown or old',()=>{
  const now=Date.parse('2026-12-24T17:20:00Z');
  const wx={time:now-20*60000,temp:13.3,sky:'Mostly Cloudy',direction:90,knots:8,gust:null};
  assert.equal(stationLine(wx,true,now),'56°F, mostly cloudy, wind 090° at 8 kt');
  assert.equal(stationLine(wx,false,now),'13°C, mostly cloudy, wind 090° at 8 kt');
  assert.equal(stationLine({...wx,gust:19},true,now),'56°F, mostly cloudy, wind 090° at 8 kt, gusts 19');
  assert.equal(stationLine({...wx,knots:0},true,now),'56°F, mostly cloudy, calm');
  assert.equal(stationLine({...wx,direction:null},true,now),'56°F, mostly cloudy, variable wind at 8 kt');
  assert.equal(stationLine({...wx,temp:null,knots:null},true,now),'Mostly cloudy');
  assert.equal(stationLine({...wx,time:now-91*60000},true,now),'');
  assert.equal(stationLine(null,true,now),'');
});

test('haze thins as the camera climbs, and is unchanged at the ground',()=>{
  assert.equal(hazeShare(0),1);
  assert.equal(hazeShare(-20),1);
  assert.ok(hazeShare(30)>.98);
  let last=1;
  for(const height of [100,400,1500,3000,5500,12000,40000]){
    const share=hazeShare(height);
    assert.ok(share<last&&share>0,height+' m');
    last=share;
  }
  // At 18,000 feet the ground straight below used to be hidden.
  const seen=metres=>Math.exp(-((.000101*hazeShare(5500)*metres)**2));
  assert.ok(seen(6000)>.95&&seen(20000)>.6&&seen(60000)<.2);
});
