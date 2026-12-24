import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localToLL } from '../phx-digital-twin/adsb.js';
import { feedAddress, newestReports } from '../phx-digital-twin/data/runtime/feed.js';
import { planTraffic } from '../phx-digital-twin/data/runtime/plan-traffic.js';

// Made-up flights. x and n are metres east and north of the field.
const start=1790000000000;
function flight(hex,x,n,more={}){
  const [lat,lon]=localToLL(x,n);
  return {hex,flight:'SWA1180',r:'N8500X',t:'B738',category:'A3',type:'adsb_icao',lat,lon,gs:140,track:270,
    seen_pos:0,alt_baro:2100,alt_geom:1900,geom_rate:-700,...more};
}
const answer=(ac,ms=start)=>({src:'adsb.fi',now:ms,ac});
const parked={alt_baro:'ground',alt_geom:undefined,geom_rate:undefined,gs:0,true_heading:90};

test('the 3D page and the plan ask one address for positions, and a link can name another receiver',()=>{
  const relay=feedAddress('');
  assert.match(relay,/^https:\/\/.+\/functions\/v1\/adsb-relay$/);
  assert.equal(feedAddress('?feed=https%3A%2F%2Freceiver.example%2Fa.json'),'https://receiver.example/a.json');
  assert.equal(feedAddress('?feed=javascript%3Aalert(1)'),relay);
  assert.equal(feedAddress('','https://preset.example/a.json'),'https://preset.example/a.json');
  for(const page of ['app.js','data/runtime/plan-traffic.js'])
    assert.match(readFileSync(new URL('../phx-digital-twin/'+page,import.meta.url),'utf8'),/fetchFeed\(/,page);
});

test('one answer gives the newest usable report of each aircraft',()=>{
  const list=newestReports(answer([
    flight('a1b201',5000,700,{seen_pos:4}),flight('a1b201',4900,700,{seen_pos:1}),
    flight('a1b202',100,0,{category:'C2'}),flight('a1b203',9000,0,{seen_pos:46}),
  ]),'adsb.fi',start,100);
  assert.deepEqual(list.map(r=>r.hex),['A1B201']);
  assert.ok(Math.abs(list[0].x-4900)<1);
  assert.ok(Math.abs(list[0].t-99)<.01);
});

test('aircraft on the plan move between reports, ignore a stray position and leave after a minute of silence',()=>{
  const traffic=planTraffic();
  traffic.take(answer([flight('a1b201',5000,700)]),100,start);
  const x=now=>traffic.aircraft(now)[0]?.x;
  assert.ok(Math.abs(x(100)-5000)<1);
  assert.ok(Math.abs(x(102)-(5000-2*140*.514444))<2);
  traffic.take(answer([flight('a1b201',26000,700)],start+2000),102,start+2000);
  assert.ok(x(102)<5000);
  assert.equal(traffic.aircraft(159).length,1);
  assert.equal(traffic.aircraft(161).length,0);
});

test('a tag holds the callsign, and the height of an aircraft in the air',()=>{
  const traffic=planTraffic();
  traffic.take(answer([
    flight('a1b201',5000,700),flight('a1b202',800,0,{...parked,flight:'SWA490'}),
    flight('a1b203',900,0,{...parked,flight:'',true_heading:undefined}),
  ]),100,start);
  const [flying,atGate,unnamed]=traffic.aircraft(100);
  assert.equal(flying.tag,'SWA1180 2,000');
  assert.deepEqual([flying.moving,flying.ground,flying.heading],[true,false,270]);
  assert.equal(atGate.tag,'SWA490');
  assert.deepEqual([atGate.moving,atGate.ground,atGate.heading],[false,true,90]);
  // No callsign: the registration. No direction reported: none invented.
  assert.deepEqual([unnamed.tag,unnamed.heading],['N8500X',null]);
});

test('the plan says whether positions are awaited, live, missing or stopped',()=>{
  const traffic=planTraffic(),words=now=>traffic.words(now,start+(now-100)*1000,true);
  assert.equal(words(100),'Looking for live aircraft');
  traffic.missed();
  assert.equal(words(103),'No live aircraft right now. Trying again');
  const near=[flight('a1b201',2000,700),flight('a1b202',800,0,parked)];
  traffic.take(answer([...near,flight('a1b203',30000,0)],start+10000),110,start+10000);
  assert.equal(words(110),'Live, 2 aircraft here sending a position');
  // One missed answer is no outage.
  traffic.missed();
  assert.equal(words(113),'Live, 2 aircraft here sending a position');
  traffic.missed();
  assert.equal(words(130),'Live positions stopped at 7:13 AM. Trying again');
  // An aircraft stays for a minute after its last report.
  traffic.take(answer([near[1]],start+72000),172,start+72000);
  assert.equal(words(172),'Live, 1 aircraft here sending a position');
  traffic.take(answer([],start+140000),240,start+140000);
  assert.equal(words(240),'Live, no aircraft here sending a position');
});

test('waits grow while the feed is down and return to two seconds with an answer',()=>{
  const traffic=planTraffic();
  assert.deepEqual([1,2,3,4,5,6].map(()=>traffic.missed()),[3000,6000,9000,12000,15000,15000]);
  assert.equal(traffic.take(answer([]),100,start),2000);
  assert.equal(traffic.missed(),3000);
});

test('the plan’s traffic needs no 3D library',()=>{
  const seen=new Set(),queue=['data/runtime/overview.js','data/runtime/plan-traffic.js'];
  while(queue.length){
    const file=queue.pop();
    if(seen.has(file))continue;
    seen.add(file);
    const url=new URL('../phx-digital-twin/'+file,import.meta.url);
    for(const [,from] of readFileSync(url,'utf8').matchAll(/^(?:import|export)[^;]*? from '([^']+)'/gm)){
      assert.ok(from.startsWith('.'),file+' imports '+from);
      queue.push(new URL(from,url).href.split('/phx-digital-twin/').pop());
    }
  }
  assert.ok(seen.has('adsb.js'));
});
