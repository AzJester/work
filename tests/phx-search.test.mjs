import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesText, trafficView } from '../phx-digital-twin/data/runtime/traffic.js';
import { typeName } from '../phx-digital-twin/data/runtime/aircraft-types.js';
import { operatorOf } from '../phx-digital-twin/adsb.js';

let id=0;
const flight=(callsign,over={})=>({id:++id,callsign,op:operatorOf(callsign,'',false),type:'B738',reg:'N900XX',hex:'A00001',x:0,n:0,phase:'arr',live:true,liveSpot:'',...over});
const found=(query,...fleet)=>fleet.filter(a=>matchesText(a,query)).map(a=>a.callsign);

test('a flight number is found the way the ticket prints it',()=>{
  const fleet=[flight('AAL2053'),flight('AAL53'),flight('SWA2053'),flight('UAL2053')];
  for(const query of ['AA2053','AA 2053','AA02053'])assert.deepEqual(found(query,...fleet),['AAL2053'],query);
  assert.deepEqual(found('WN2053',...fleet),['SWA2053']);
  assert.deepEqual(found('AAL2053',...fleet),['AAL2053'],'the radio callsign still works');
  assert.deepEqual(found('AA20',...fleet),['AAL2053'],'while typing');
  assert.deepEqual(found('AA',...fleet),['AAL2053','AAL53']);
});

test('a ticket sold by a large airline finds the regional carrier that flies it',()=>{
  const fleet=[flight('ENY3920'),flight('SKW3920'),flight('EDV3920')];
  assert.deepEqual(found('AA3920',...fleet),['ENY3920','SKW3920']);
  assert.deepEqual(found('DL3920',...fleet),['SKW3920','EDV3920']);
  assert.deepEqual(found('WN3920',...fleet),[]);
});

test('a code that is also a gate finds both, and typing on never empties the list',()=>{
  const frontier=flight('FFT2053'), parked=flight('DAL88',{liveSpot:'Near F9 (inferred)',grounded:true});
  assert.deepEqual(found('F9',frontier,parked),['FFT2053','DAL88']);
  assert.deepEqual(found('F92053',frontier,parked),['FFT2053']);
  // DE is Condor on a ticket and the start of Delta for someone still typing.
  assert.deepEqual(found('DE',flight('DAL88'),flight('CFG2044')),['DAL88','CFG2044']);
});

test('makers and models are found by name as well as by type code',()=>{
  assert.equal(typeName('B38M'),'Boeing 737 MAX 8');
  assert.equal(typeName('E75L'),'Embraer 175');
  assert.equal(typeName('ZZZZ'),'');
  const fleet=[flight('SWA1',{type:'B38M'}),flight('AAL2',{type:'A21N'}),flight('ENY3',{type:'E75L'})];
  assert.deepEqual(found('BOEING',...fleet),['SWA1']);
  assert.deepEqual(found('AIRBUS',...fleet),['AAL2']);
  assert.deepEqual(found('EMBRAER',...fleet),['ENY3']);
  assert.deepEqual(found('737 MAX',...fleet),['SWA1']);
  // Type codes look like gate numbers. No concourse has a gate above 30.
  assert.deepEqual(found('A21N',...fleet),['AAL2']);
  assert.deepEqual(found('B38',...fleet),['SWA1'],'while typing');
  const cessna=flight('N172SP',{type:'C172'}), atC17=flight('AAL9',{liveSpot:'Near C17 (inferred)',grounded:true});
  assert.deepEqual(found('C17',cessna,atC17),['AAL9'],'a gate search is not flooded with a type that starts the same way');
});

test('a terminal finds aircraft at its gates and flights of the airlines that use it',()=>{
  const at3=flight('SKW10',{liveSpot:'Near E9 (inferred)',grounded:true}), at4=flight('SKW11',{liveSpot:'Near D4 (inferred)',grounded:true});
  const delta=flight('DAL12'), southwest=flight('SWA13'), unknown=flight('SKW14');
  for(const query of ['TERMINAL 4','TERMINAL4','T4'])assert.deepEqual(found(query,at3,at4,delta,southwest,unknown),['SKW11','SWA13'],query);
  assert.deepEqual(found('TERMINAL 3',at3,at4,delta,southwest,unknown),['SKW10','DAL12']);
  const simulated=flight('AAL15',{live:false,gate:{name:'F3',displayName:'F3'}});
  assert.deepEqual(found('T3',simulated),['AAL15'],'the gate wins over the usual terminal');
});

test('several words all have to match',()=>{
  const fleet=[flight('AAL2053',{type:'A321'}),flight('AAL7',{type:'B738'}),flight('SWA2053')];
  assert.deepEqual(found('AMERICAN 2053',...fleet),['AAL2053']);
  assert.deepEqual(found('AMERICAN AIRBUS',...fleet),['AAL2053']);
  assert.equal(trafficView(fleet,'SOUTHWEST 737','','activity').items.length,1);
});

test('a city finds the flights that usually come from it or go to it',()=>{
  const place=(city,code)=>({city,code});
  const fleet=[flight('SWA1180',{route:{from:place('Nashville','BNA'),to:null}}),flight('DAL88',{route:{from:null,to:place('Las Vegas','LAS')}}),
    flight('AAL2053',{route:null}),flight('UAL9',{live:false,other:'BNA'})];
  assert.deepEqual(found('NASHVILLE',...fleet),['SWA1180']);
  assert.deepEqual(found('BNA',...fleet),['SWA1180','UAL9']);
  assert.deepEqual(found('LAS VEG',...fleet),['DAL88']);
  assert.deepEqual(found('BOISE',...fleet),[]);
});
