import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { routeBook, routeFits, routeNow, routeWords, usualRoute } from '../phx-digital-twin/data/runtime/routes.js';
import { phoenixLeg } from '../phx-digital-twin/tools/build_routes.mjs';

const book = routeBook({
  airports:[['LAS','Las Vegas',36.08,-115.15],['BNA','Nashville',36.12,-86.68],['BOI','Boise',43.56,-116.22]],
  routes:{AAL1023:[-1,0],SWA762:[2,-1],SWA490:[1,0]}
});
const at = (bearing,km) => ({x:Math.sin(bearing*Math.PI/180)*km*1000,n:Math.cos(bearing*Math.PI/180)*km*1000});

test('a flight number gives the city before Phoenix, the city after it, or both',()=>{
  assert.equal(book.find('SWA762').from.city,'Boise');
  assert.equal(book.find('SWA762').to,null);
  assert.equal(book.find('AAL1023').to.code,'LAS');
  assert.equal(book.find('SWA490').from.city,'Nashville');
  assert.equal(book.find('SWA490').to.city,'Las Vegas');
  // Some transmitters pad the number with zeros.
  assert.equal(book.find('SWA0762').from.city,'Boise');
  for(const none of ['SWA9999','N172SP','',null])assert.equal(book.find(none),null);
});

test('the listed city has to lie where the aircraft comes from or goes to',()=>{
  const boise=book.find('SWA762').from, vegas=book.find('AAL1023').to;
  assert.equal(routeFits(boise,at(350,60)),true);
  // Seen on 24 December 2026: listed from Boise, arriving from the southeast.
  assert.equal(routeFits(boise,at(141,69)),false);
  assert.equal(routeFits(vegas,at(337,68)),true);
  // Near the field flights turn for the runway. Their direction says nothing.
  assert.equal(routeFits(boise,at(141,35)),null);
});

test('the answer from farther out stands near the field, and a new flight number starts over',()=>{
  const follow=(flight,role,...places)=>places.reduce((last,p)=>routeNow(book,last,{flight,role,...p}),null);
  assert.equal(follow('SWA762','arr',at(350,60),at(141,20)).shown.from.city,'Boise');
  assert.equal(follow('SWA762','arr',at(141,69),at(350,20)).shown,null);
  // Still wrong once it has parked.
  const wrong=follow('SWA762','arr',at(141,69));
  assert.equal(routeNow(book,wrong,{flight:'SWA762',role:'ground',...at(90,1)}).shown,null);
  assert.equal(routeNow(book,wrong,{flight:'AAL1023',role:'dep',...at(90,1)}).shown.to.city,'Las Vegas');
  assert.equal(follow('N172SP','arr',at(350,60)).shown,null);
});

test('only the leg that the flight is on is shown',()=>{
  const both=book.find('SWA490');
  assert.deepEqual(usualRoute(both,'arr'),{from:both.from,to:null});
  assert.deepEqual(usualRoute(both,'dep'),{from:null,to:both.to});
  // At the gate either could be next.
  assert.deepEqual(usualRoute(both,'ground'),both);
  assert.equal(usualRoute(book.find('SWA762'),'dep'),null);
  assert.equal(usualRoute(both,null),null);
  assert.equal(usualRoute(null,'arr'),null);
});

test('a route reads as a few words',()=>{
  const both=book.find('SWA490');
  assert.equal(routeWords(book.find('SWA762')),'from Boise');
  assert.equal(routeWords(book.find('AAL1023')),'to Las Vegas');
  assert.equal(routeWords(both),'Nashville to Las Vegas');
  // Out and back under one number, with Phoenix in the middle.
  assert.equal(routeWords({from:both.to,to:both.to}),'to and from Las Vegas');
  assert.equal(routeWords(null),'');
});

test('a route in the source counts when Phoenix is on it',()=>{
  assert.deepEqual(phoenixLeg('KLAS-KPHX'),['KLAS','']);
  assert.deepEqual(phoenixLeg('KPHX-KLAS'),['','KLAS']);
  assert.deepEqual(phoenixLeg('KBNA-KPHX-KLAS'),['KBNA','KLAS']);
  assert.equal(phoenixLeg('KSNA-KOAK'),null);
  // Out and back under one number does not say which way it is going.
  assert.equal(phoenixLeg('KPHX-KTUS-KPHX'),null);
});

test('the shipped list is whole, dated, credited and small',()=>{
  const url=new URL('../phx-digital-twin/data/routes.json',import.meta.url), data=JSON.parse(readFileSync(url));
  assert.match(data.source,/Virtual Radar Server.*CC0/);
  assert.match(data.built,/^20\d\d-\d\d-\d\d$/);
  const flights=Object.entries(data.routes);
  assert.ok(flights.length>1500,flights.length+' flights');
  assert.ok(statSync(url).size<120_000);
  for(const [callsign,[from,to]] of flights){
    assert.match(callsign,/^[A-Z]{3}[0-9][0-9A-Z]*$/);
    assert.ok(from>=0||to>=0,callsign);
    for(const i of [from,to])assert.ok(i===-1||data.airports[i],callsign);
  }
  for(const [code,city,lat,lon] of data.airports){
    assert.match(code,/^[A-Z0-9]{3,4}$/);
    assert.ok(city.length>1,code);
    assert.ok(Math.abs(lat)<=90&&Math.abs(lon)<=180,code);
  }
  const cities=new Set(data.airports.map(a=>a[1]));
  for(const city of ['Las Vegas','Chicago','Denver','London'])assert.ok(cities.has(city),city);
});
