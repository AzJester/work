import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceSettings, usesUSUnits, clockText, temperature, distance } from '../phx-digital-twin/data/runtime/settings.js';

function memory(start){const map=new Map(Object.entries(start||{}));return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v))};}

test('a choice is remembered on the device and read back on the next visit',()=>{
  const storage=memory();
  const first=deviceSettings(()=>storage);
  assert.equal(first.get('tags','compact'),'compact');
  first.set('tags','off');first.set('hour12',false);
  const next=deviceSettings(()=>storage);
  assert.equal(next.get('tags','compact'),'off');
  assert.equal(next.get('hour12',true),false);
});

test('blocked, full or damaged storage never stops the page',()=>{
  const blocked=deviceSettings(()=>{throw new Error('denied');});
  blocked.set('tags','off');
  assert.equal(blocked.get('tags','compact'),'off','kept for this visit');
  const full=deviceSettings(()=>({getItem:()=>null,setItem(){throw new Error('quota');}}));
  full.set('scope','all');
  assert.equal(full.get('scope'),'all');
  for(const text of ['{','null','7','[1]'])assert.equal(deviceSettings(()=>memory({'phx-twin':text})).get('tags','compact'),'compact',text);
});

test('units follow the visitor until they choose',()=>{
  assert.ok(usesUSUnits('en-US'));
  for(const language of ['en-GB','de-DE','es-MX','fr',undefined])assert.ok(!usesUSUnits(language),String(language));
  const at=(h,m,s)=>new Date(Date.UTC(2026,11,24,h,m,s));
  assert.equal(clockText(at(0,5,9),true),'12:05:09 AM');
  assert.equal(clockText(at(12,0,0),true),'12:00:00 PM');
  assert.equal(clockText(at(22,42,7),true),'10:42:07 PM');
  assert.equal(clockText(at(22,42,7),false),'22:42:07');
  assert.equal(clockText(at(9,4,0),true,false),'9:04 AM');
  assert.equal(clockText(at(9,4,0),false,false),'09:04');
  assert.equal(temperature(13.3,true),'56°F');
  assert.equal(temperature(13.3,false),'13°C');
  assert.equal(temperature(-.2,false),'0°C');
  assert.equal(distance(16093,true),'10 mi');
  assert.equal(distance(2400,true),'1.5 mi');
  assert.equal(distance(16093,false),'16 km');
  assert.equal(distance(2440,false),'2.4 km');
});
