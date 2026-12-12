import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Matrix4, PerspectiveCamera, Scene } from 'three';
import { installTerminalArchitecture } from '../phx-digital-twin/data/runtime/terminal.js';

// Use the shipped polygons. A generic square would not catch a displaced
// roof feature or the previously omitted eleven-vertex southwest concourse.
const read=file=>readFileSync(new URL('../phx-digital-twin/data/'+file,import.meta.url),'utf8');
const data=Buffer.from(read('buildings.b64.txt'),'base64');
const {gates}=JSON.parse(read('airport.json'));
const terminals=[];
for(let i=0,p=4;i<data.readUInt32LE(0);i++){
  const count=data.readUInt16LE(p),h=data.readUInt16LE(p+2)/10,kind=data[p+6];
  p+=8;
  const pts=[];
  for(let j=0;j<count;j++,p+=4)pts.push([data.readInt16LE(p)*.5,data.readInt16LE(p+2)*.5]);
  if(kind===3&&count>=10&&pts.every(([x,n])=>x>-500&&x<1800&&Math.abs(n)<600)){
    const area=pts.reduce((a,[x,n],j)=>a+x*pts[(j+1)%count][1]-n*pts[(j+1)%count][0],0);
    if(area<0)pts.reverse();
    terminals.push({pts,y0:-.6,y1:h-.6});
  }
}
const build=(low=false)=>{
  const scene=new Scene(),camera=new PerspectiveCamera();
  const update=installTerminalArchitecture(scene,terminals,gates,low);
  const group=scene.getObjectByName('PHX terminal architecture');
  return {group,camera,update};
};

test('terminal details align to PHX footprints and preserve source stands',()=>{
  const before=JSON.stringify(gates);
  const {group}=build();
  assert.equal(JSON.stringify(gates),before);
  const skylights=group.getObjectByName('T4 Southwest faceted skylights');
  skylights.geometry.computeBoundingBox();
  const {min,max}=skylights.geometry.boundingBox;
  assert.ok(min.x>874&&max.x<914&&min.z>0&&max.z<62);
  assert.ok(min.y>12.8&&max.y<18);
  const m=new Matrix4();
  for(const batch of group.children.filter(b=>b.isInstancedMesh)){
    for(let i=0;i<batch.count;i++){
      batch.getMatrixAt(i,m);
      assert.ok(m.elements.every(Number.isFinite)&&m.determinant()>0);
    }
  }
});

test('camera range, economy mode and clock control terminal detail',()=>{
  const {group,camera,update}=build();
  const trim=group.children.filter(m=>m.name==='Sunshades and trim');
  const lamps=group.getObjectByName('Apron soffit lights');
  camera.position.set(320,44,-416);
  update(camera,1);
  assert.ok(trim.some(m=>m.visible)&&trim.some(m=>!m.visible));
  assert.ok(lamps.material.emissiveIntensity>0);
  camera.position.set(320,2200,-416);
  update(camera,0);
  assert.ok(!group.visible);
  assert.equal(lamps.material.emissiveIntensity,0);
  const lite=build(true).group;
  assert.equal(lite.getObjectByName('Sunshades and trim'),undefined);
  assert.ok(lite.getObjectByName('T4 Southwest faceted skylights'));
  assert.ok(lite.getObjectByName('Curtain walls'));
});
