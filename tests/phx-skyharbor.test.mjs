import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { operatorOf } from '../phx-digital-twin/adsb.js';
import { harborRole, harborGroup, landing, landsIn, runwayEnds, worthWatching } from '../phx-digital-twin/data/runtime/skyharbor.js';

const FT=.3048, KT=.514444;
const ends=runwayEnds(JSON.parse(readFileSync(new URL('../phx-digital-twin/data/airport.json',import.meta.url))));
const airline=operatorOf('AAL2053','',false), regional=operatorOf('SKW6310','',false), allegiant=operatorOf('AAY1520','',false);
const jet=operatorOf('EJA410','',false), light=operatorOf('N172SP','N172SP',false), school=operatorOf('ASI230','',false);
// Position in km east and north of the field, height in feet above sea level, vertical speed in ft/min.
const report=(east,north,msl,rate,track,over={})=>({x:east*1000,n:north*1000,alt:(msl-1135)*FT,vs:rate*FT/60,hasRate:true,
  track,hasTrack:true,gs:250*KT,hasSpeed:true,ground:false,...over});
const onField={...report(.2,.1,1135,0,90),alt:0,ground:true,gs:10*KT};

test('airliners coming down toward the field are arrivals from 60 km out',()=>{
  assert.equal(harborRole(report(44,-35,13500,-1150,308),airline),'arr');
  assert.equal(harborRole(report(51,32,14400,-1900,238),airline),'arr');
  // Abeam the field on the way to a turn back, and level at 5,000 ft before the final descent.
  assert.equal(harborRole(report(-3,12,6900,-900,260),airline),'arr');
  assert.equal(harborRole(report(-3,12,6900,-400,260),airline,'arr'),'arr');
  assert.equal(harborRole(report(-19,9,4950,0,190),airline,'arr'),'arr');
  assert.equal(harborRole(report(-19,9,4950,0,190),airline),'arr','also when it is first heard level');
});

test('airliners climbing away are departures, and an aircraft seen on the field stays one',()=>{
  assert.equal(harborRole(report(6,.5,4070,2800,87),airline),'dep');
  assert.equal(harborRole(report(52,8,14650,1850,80),regional),'dep');
  assert.equal(harborRole(report(41,15,23000,2600,70),airline),'dep','a light aircraft climbs fast');
  assert.equal(harborRole(report(1.5,0,1250,900,90),light,'ground'),'dep');
  assert.equal(harborRole(report(20,20,7000,0,45),jet,'dep'),'dep','a private jet that left from here');
});

test('traffic that only passes over, or uses another airport, is not Sky Harbor traffic',()=>{
  assert.equal(harborRole(report(40,-30,35900,0,96),airline),null,'cruising');
  assert.equal(harborRole(report(12,5,21600,-60,286),airline),null,'too high to have left from here');
  assert.equal(harborRole(report(31,-17,3850,1100,119),allegiant),null,'climbing out of Mesa Gateway');
  assert.equal(harborRole(report(27,-11,3000,-800,107),allegiant),null,'landing at Mesa Gateway');
  assert.equal(harborRole(report(38,-34,8600,2250,22),allegiant),null,'still too low to have left from here');
  assert.equal(harborRole(report(-10,36,5270,-1020,89),regional),null,'too low already for an arrival at this distance');
  assert.equal(harborRole(report(54,18,7370,-650,292),regional),null,'too low already for an arrival at this distance');
  assert.equal(harborRole(report(9,21,5000,1500,180),jet),null,'climbing out of Scottsdale');
  assert.equal(harborRole(report(28,5,4450,0,250),light),null,'training flight');
  assert.equal(harborRole(report(24,10,4450,-100,250),school),null,'flight school');
  assert.equal(harborRole({...onField,x:22000,n:21000},jet),null,'parked at another airport');
});

test('an arrival that drops well below a path to Sky Harbor is landing somewhere else',()=>{
  assert.equal(harborRole(report(30,10,5250,-1000,250),regional,'arr'),'arr');
  assert.equal(harborRole(report(28,8,3000,-800,107),regional,'arr'),null);
});

test('any aircraft lined up with a runway and coming down is an arrival, and landing puts it on the field',()=>{
  const e=ends.find(e=>e.id==='08'), back=km=>[(e.thr[0]-e.ux*km*1000)/1000,(e.thr[1]-e.un*km*1000)/1000];
  const heading=Math.atan2(e.ux,e.un)*180/Math.PI;
  assert.equal(harborRole(report(...back(9),2700,-700,heading),jet),'arr');
  assert.equal(harborRole(report(...back(6),2200,-600,heading),light),'arr');
  assert.equal(harborRole(onField,airline,'arr'),'ground');
  // A missed approach climbs over the field and comes round again.
  assert.equal(harborRole(report(2,0,2400,1500,heading),airline,'arr'),'arr');
});

// The page can be opened at any moment, so any report can be the first one.
test('a takeoff first heard before it climbs is never called an arrival',()=>{
  // The feed calls a jet airborne late in its takeoff run, and in a landing roll.
  const onRunway=(east,over={})=>report(east,-.3,1150,60,270,{gs:130*KT,...over});
  for(const east of [1.6,.4,-1])assert.equal(harborRole(onRunway(east),airline),null,'either one, '+east+' km from the middle');
  assert.equal(harborRole(onRunway(.4,{hasRate:false}),airline),null);
  const lifted=report(-.4,-.3,1290,1600,270,{gs:150*KT});
  assert.equal(harborRole(lifted,airline),'dep');
  assert.equal(harborRole(lifted,jet),'dep','the runway ties a private jet to Sky Harbor');
  assert.equal(harborRole(report(1.6,-.3,1230,-700,270,{gs:135*KT}),airline),'arr','over the threshold and coming down');
  assert.equal(harborRole(onRunway(.4),airline,'arr'),'arr','the landing roll of a known arrival');
});

test('a departure first heard while it pauses its climb is never called an arrival',()=>{
  assert.equal(harborRole(report(16,17,9000,0,0),airline),null);
  assert.equal(harborRole(report(-14,-13,8000,100,160),airline),null,'in the middle of a turn');
  // A departure that levels off can sink for a moment as gently as some arrivals do.
  for(const rate of [-256,-384])assert.equal(harborRole(report(-24,-3.5,8000,rate,280),airline),null,rate+' ft/min');
  assert.equal(harborRole(report(4,-.3,2100,0,88,{hasRate:false}),airline),null,'no vertical speed in the report');
  assert.equal(harborRole(report(16,20,9400,1500,0),airline),'dep','once it climbs again');
  assert.equal(harborRole(report(12,9,6000,0,270),airline),'arr','level toward the field');
});

test('an arrival first heard in a bump upward is still an arrival',()=>{
  // No arrival climbed at more than 320 ft/min for a moment. Departures climb faster.
  assert.equal(harborRole(report(12.4,-.7,3000,256,272),airline),'arr','on final');
  assert.equal(harborRole(report(9,11,7050,320,143),airline),'arr','level on the way round');
  assert.equal(harborRole(report(12.4,-.7,3000,-700,272),airline,'arr'),'arr');
  assert.equal(harborRole(report(-6,-.3,2600,900,268),airline),'dep');
});

test('a helicopter is never called an arrival for being in line with a runway',()=>{
  // It needs no runway and can hover. The feed then still reports a descent at field height.
  const helicopter=(east,north,msl,rate,track,knots)=>report(east,north,msl,rate,track,{category:'A7',gs:knots*KT});
  assert.equal(harborRole(helicopter(-1.3,-.8,1135,-640,95,5),light),null,'hovering before it leaves');
  assert.equal(harborRole(helicopter(-1.2,-1,1300,640,180,40),light),'dep','climbing away');
  assert.equal(harborRole(helicopter(8,.3,2000,0,270,100),light),null,'flying past along the runways');
});

test('the ramps south of the runways belong to the field',()=>{
  // Cargo flights and private jets park there.
  assert.equal(harborRole({...onField,x:-450,n:-1140,gs:0},airline),'ground');
  assert.equal(harborRole({...onField,x:-820,n:-1190},jet),'ground');
  assert.equal(harborRole({...onField,x:-820,n:-1700},jet),null);
});

test('groups in the list follow the role, not the vertical speed of the moment',()=>{
  const live={live:true,phase:'lvl',role:'arr'};
  assert.equal(harborGroup(live),'arr');
  assert.equal(harborGroup({...live,role:'dep'}),'dep');
  assert.equal(harborGroup({...live,role:'ground',phase:'taxi'}),'taxi');
  assert.equal(harborGroup({...live,role:'ground',phase:'stop',liveSpot:'Near B12 (inferred)'}),'gate');
  assert.equal(harborGroup({...live,role:'ground',phase:'stop',liveSpot:''}),'taxi','stopped on a taxiway');
  assert.equal(harborGroup({...live,role:null}),null);
  assert.equal(harborGroup({phase:'climb'}),'dep','every simulated aircraft uses Sky Harbor');
});

test('time to landing follows the approach to the runway in use',()=>{
  const east=ends.filter(e=>['07R','08'].includes(e.id)), west=ends.filter(e=>['25L','26'].includes(e.id));
  const e=ends.find(e=>e.id==='08'), heading=Math.atan2(e.ux,e.un)*180/Math.PI;
  const final=landing({...report((e.thr[0]-e.ux*10000)/1000,(e.thr[1]-e.un*10000)/1000,2900,-700,heading),gs:75},east);
  assert.ok(Math.abs(final.metres-10000)<30,String(final.metres));
  assert.ok(final.seconds>125&&final.seconds<160,String(final.seconds));
  // From the east with aircraft landing eastward, the way round is far longer than the straight line.
  const downwind=report(14,9,7000,-900,262), round=landing(downwind,east), straight=landing(downwind,west);
  assert.ok(round.metres>45000&&round.metres<75000,String(round.metres));
  assert.ok(straight.metres<round.metres/2,String(straight.metres));
  assert.ok(round.seconds/60>7&&round.seconds/60<11,String(round.seconds/60));
  assert.equal(landing(downwind,[]),null,'no time without a runway in use');
});

test('an aircraft on final is timed to the runway in front of it, whatever is known to be in use',()=>{
  const end=id=>ends.find(e=>e.id===id);
  const before=(id,metres,more)=>{
    const e=end(id);
    return {...report((e.thr[0]-e.ux*metres)/1000,(e.thr[1]-e.un*metres)/1000,1150+metres*.17,-650,e.hdg),gs:72,...more};
  };
  const left=(r,inUse)=>Math.round(landing(r,inUse,ends).metres/100)/10;
  // The first landing on 25L since the page opened. Only 26 has been seen in use.
  assert.equal(left(before('25L',4000),[end('26')]),4);
  assert.equal(left(before('25L',0),[end('26')]),0);
  assert.equal(left(before('25R',4000),[end('25L'),end('26')]),4,'25R is 243 m from 25L');
  // The wind has turned, and the first one lands the other way.
  assert.equal(left(before('08',6000),[end('25L'),end('26')]),6);
  assert.equal(left(before('07R',6000),[]),6,'nothing seen in use yet');
  // Not on final: high above the center line, or flying across it.
  const plain=r=>landing(r,[end('26')]).metres;
  for(const other of [before('25L',4000,{alt:2500}),before('25L',4000,{track:360}),before('25L',4000,{hasTrack:false})])
    assert.equal(landing(other,[end('26')],ends).metres,plain(other));
});

test('the time to landing is worded as an estimate',()=>{
  assert.equal(landsIn(20),'Landing now');
  assert.equal(landsIn(70),'Lands in about 1 min');
  assert.equal(landsIn(250),'Lands in about 4 min');
  assert.equal(landsIn(null),'');
});

test('an unattended camera looks at what moves near the field, then at the closest Sky Harbor flight',()=>{
  const plane=(name,x,more)=>({name,x,n:0,alt:300,live:true,moving:true,role:'arr',phase:'arr',...more});
  const parked=plane('parked',900,{moving:false,role:'ground',phase:'stop',liveSpot:'Near C11 (inferred)'});
  const cruise=plane('cruise',4000,{alt:10000,role:null}),far=plane('far',40000,{alt:3000}),closer=plane('closer',21000,{alt:1500});
  const near=plane('near',5000),taxi=plane('taxi',700,{role:'ground',alt:0});
  const names=(fleet,current)=>worthWatching(fleet,current).map(a=>a.name);
  assert.deepEqual(names([parked,cruise,far,near,taxi]),['near','taxi']);
  assert.deepEqual(names([parked,cruise,far,closer]),['closer']);
  // The next shot is another aircraft.
  assert.deepEqual(names([parked,cruise,far,closer],closer),['far']);
  assert.deepEqual(names([parked,cruise]),[]);
});
