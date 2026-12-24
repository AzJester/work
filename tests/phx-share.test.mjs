import test from 'node:test';
import assert from 'node:assert/strict';
import { viewLink, readView } from '../phx-digital-twin/data/runtime/share.js';

const page='https://example.test/phx-digital-twin/';
const camera={mode:'orbit',eye:[1462.4,-210.2,43.6],aim:[1217,-3,16]};

test('a link carries the flight and the view and opens the same one',()=>{
  const link=viewLink(page+'?eco=1',{...camera,flight:'AAL2053'});
  const view=readView(new URL(link).search);
  assert.equal(view.flight,'AAL2053');
  assert.deepEqual(view.eye,[1462,-210,44]);
  assert.deepEqual(view.aim,[1217,-3,16]);
  assert.ok(link.length<150,'short enough to paste: '+link.length);
  const chase=readView(new URL(viewLink(page,{mode:'chase',flight:'SWA12',eye:[1,2,3],aim:[4,5,6]})).search);
  assert.equal(chase.mode,'chase');
  assert.equal(chase.eye,null,'the camera follows the aircraft, so its place is not in the link');
});

test('the opening view is the plain address',()=>{
  assert.equal(viewLink(page,{mode:'tour'}),page);
  assert.deepEqual(readView(''),{flight:'',mode:'',eye:null,aim:null});
});

test('a link never carries a private feed address or a setting of this device',()=>{
  const link=viewLink(page+'?feed=http%3A%2F%2F192.168.1.20%2Faircraft.json&eco=1&vector=1&light=dusk&view=t4&camera=orbit&deployment-smoke=1',{...camera});
  const search=new URL(link).searchParams;
  for(const key of ['feed','eco','view','camera','deployment-smoke'])assert.equal(search.has(key),false,key);
  assert.equal(search.get('vector'),'1');
  assert.equal(search.get('light'),'dusk');
});

test('a damaged link opens the normal page',()=>{
  for(const text of ['?at=','?at=1_2_3','?at=1_2_3_4_5_x','?at=1e9_0_0_0_0_0','?flight=%3Cimg%3E','?cam=nowhere','?flight='+'A'.repeat(40)]){
    const view=readView(text);
    assert.equal(view.eye,null,text);
    assert.equal(view.flight,'',text);
    assert.equal(view.mode,'',text);
  }
});

test('a link carries the lighting that was chosen, and drops one that was put back',()=>{
  const light=link=>new URL(link).searchParams.get('light');
  assert.equal(light(viewLink(page,{light:'night'})),'night');
  assert.equal(light(viewLink(page+'?light=dusk',{light:'local'})),null);
  assert.equal(light(viewLink(page+'?light=dusk',{light:'gold'})),'gold');
});
