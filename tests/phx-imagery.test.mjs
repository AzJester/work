import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { baseTone, cityGlow, photoURL, surveyDate, surveyLabel } from '../phx-digital-twin/data/runtime/imagery.js';

const read = path => readFileSync(new URL('../phx-digital-twin/'+path,import.meta.url));
const json = name => JSON.parse(read(name));
const source = json('tools/imagery.config.json');
const report = json('tools/imagery_report.json');
const grid = json('data/photo_tiles/index.json');

test('PHX uses one dated acquisition across the airfield, metro and plan',()=>{
  assert.equal(surveyDate,source.flown);
  assert.ok(surveyDate > '2023-09-17');
  assert.equal(grid.flown,surveyDate);
  assert.equal(report.flown,surveyDate);
  assert.equal(grid.native_m_per_px,source.gsd_m);
  assert.equal(report.native_m_per_px,source.gsd_m);
  assert.equal(source.tiles.length,6);
  assert.deepEqual(report.sources.map(s=>s.tile),source.tiles);
  const stamp=surveyDate.replaceAll('-','');
  for(const {url,stac_item,tile} of report.sources){
    const id='m_'+tile+'_12_'+String(Math.round(source.gsd_m*100)).padStart(3,'0')+'_'+stamp;
    assert.equal(stac_item,'az_'+id);
    assert.ok(url.endsWith('/'+id+'.tif'));
  }
  assert.ok(surveyLabel.endsWith(surveyDate.slice(0,4)));
  for(const path of ['photo_metro.webp','photo_airfield_4k.webp','photo_tiles/index.json','photo_tiles/2_4.jpg']){
    assert.equal(photoURL(path),'data/'+path+'?survey='+surveyDate);
  }
});

test('all 43 published images and the grid match the recorded mosaic checksums',()=>{
  const files=['photo_airfield.jpg','photo_airfield_4k.jpg','photo_metro.jpg','photo_tiles/index.json'];
  for(let y=0;y<grid.rows;y++)for(let x=0;x<grid.cols;x++)files.push('photo_tiles/'+y+'_'+x+'.jpg');
  assert.deepEqual(Object.keys(report.sha256).sort(),files.sort());
  for(const name of files){
    const data=read('data/'+name);
    if(name.endsWith('.jpg')){
      assert.equal(data.readUInt16BE(0),0xffd8,name);
      assert.equal(data.readUInt16BE(data.length-2),0xffd9,name);
    }
    assert.equal(createHash('sha256').update(data).digest('hex'),report.sha256[name],name);
  }
  const [w,e,s,n]=json('data/airport.json').meta.plane;
  assert.equal(grid.x0,w);
  assert.equal(grid.n1,n);
  assert.equal(grid.cols*grid.tile_m,e-w);
  assert.ok(grid.rows*grid.tile_m >= n-s);
  assert.ok(Math.abs(grid.tile_m/grid.px-report.airfield.tile_ground_m_per_px)<.0001);
});

test('every picture the page downloads was made from the master beside it',()=>{
  const digest=name=>createHash('sha256').update(read('data/'+name)).digest('hex'), made=json('tools/web_images.json');
  assert.deepEqual(Object.keys(made).sort(),['imagery.webp','imagery_first.webp','imagery_wide.webp','photo_airfield.webp',
    'photo_airfield_4k.webp','photo_airfield_first.webp','photo_metro.webp']);
  for(const [name,{made_from,sha256}] of Object.entries(made)){
    const data=read('data/'+name);
    assert.equal(data.toString('latin1',0,4)+data.toString('latin1',8,12),'RIFFWEBP',name);
    assert.equal(digest(name),sha256,name);
    for(const [master,sha] of Object.entries(made_from))assert.equal(digest(master),sha,name+' is older than '+master+'. Run tools/web_images.py.');
  }
  // The satellite pictures carry the tone of the photos already. The page undoes it to find the city lights.
  assert.deepEqual(baseTone,grid.s2_match);
});

test('after dark, grey built-up ground glows and desert, fields and dark ground do not',()=>{
  // Colors as they are on the ground, then in the tone of the photos.
  const toned=rgb=>[...rgb.map((v,ch)=>Math.round(v*baseTone.gain[ch]+baseTone.offset[ch])),255];
  const lit=(rgb,random)=>{
    const pixels=Uint8ClampedArray.from(toned(rgb));
    cityGlow(pixels,()=>random);
    return [...pixels];
  };
  const street=[200,200,200];
  // One point in five is a lamp. The rest carries a faint shine.
  assert.deepEqual(lit(street,.9),[255,218,106,255]);
  assert.deepEqual(lit(street,.5),[20,13,6,255]);
  for(const dark of [[200,150,100],[90,140,60],[50,50,50],[0,0,0]])assert.deepEqual(lit(dark,.9),[0,0,0,255],dark.join());
});
