import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {installTerrain} from '../phx-digital-twin/data/runtime/terrain.js';

function inspectPatch(geometry, size, row, col, rows, cols) {
  const {start,count}=geometry.drawRange;
  const indices=geometry.index.array.subarray(start,start+count);
  const edges=new Set(), vertices=new Set(indices);
  // Paired interior edges must cancel exactly. T junctions and omissions
  // leave extra unpaired segments, even if the total area is correct.
  function edge(i,j) {
    if (!edges.delete(j+','+i)) {
      assert(!edges.has(i+','+j));
      edges.add(i+','+j);
    }
  }
  let twiceArea=0;
  for (let i=0;i<count;i+=3) {
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    const ax=a%size, ay=Math.floor(a/size);
    const area=(Math.floor(b/size)-ay)*(c%size-ax)-(Math.floor(c/size)-ay)*(b%size-ax);
    assert(area>0,'triangles face up and have nonzero area');
    twiceArea+=area;
    edge(a,b);edge(b,c);edge(c,a);
  }
  assert.equal(twiceArea,rows*cols*2);
  const first=row*size+col, last=first+rows*size+cols;
  for (let x=0;x<cols;x++) {
    edge(first+x,first+x+1);
    edge(last-x,last-x-1);
  }
  for (let y=0;y<rows;y++) {
    edge(first+(y+1)*size,first+y*size);
    edge(last-(y+1)*size,last-y*size);
  }
  assert.equal(edges.size,0,'each original perimeter segment is present');
  return vertices;
}

test('terrain patches retain original edges, winding and nested samples at every level',()=>{
  const size=64,patch=50;
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera();
  const grid=new THREE.PlaneGeometry(630,630,size-1,size-1).rotateX(-Math.PI/2);
  const height=grid.attributes.position;
  for(let i=0;i<height.count;i++)height.setY(i,Math.sin(i)*20);
  grid.computeVertexNormals();
  const update=installTerrain(scene,grid,new THREE.MeshLambertMaterial(),size,patch,-.5);
  const buffers=scene.children.map(m=>m.geometry.index);
  const previous=[];
  for (const distance of [0,4000,16000,0]) {
    camera.position.set(0,distance,0);
    update(camera);
    for (const [i,mesh] of scene.children.entries()) {
      const r=Math.floor(i/2)*patch,c=(i%2)*patch;
      const g=mesh.geometry;
      assert.equal(g.index,buffers[i]);
      for (const [name,attr] of Object.entries(grid.attributes))assert.equal(g.attributes[name],attr);
      const vertices=inspectPatch(g,size,r,c,Math.min(patch,size-r-1),Math.min(patch,size-c-1));
      if (distance===0) assert.equal(g.drawRange.start,0);
      else {
        assert(vertices.size<previous[i].size);
        for (const index of vertices) assert(previous[i].has(index));
      }
      previous[i]=vertices;
    }
  }
});

test('terrain selection resists threshold oscillation and preserves pavement detail',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const grid=new THREE.PlaneGeometry(30720,30720,512,512).rotateX(-Math.PI/2);
  const update=installTerrain(scene,grid,new THREE.MeshLambertMaterial(),513,64,0);
  const central=scene.children[4*8+4].geometry;
  const target=scene.children[4*8+6].geometry;
  const detail=(distance,low=false)=>{
    camera.position.set(target.boundingBox.min.x-distance,0,1);
    update(camera,low);
    return target.drawRange.count;
  };
  const full=detail(0);
  assert.equal(detail(2500),full);
  const medium=detail(2700);
  assert(medium<full);
  assert.equal(detail(2500),medium);
  assert.equal(detail(2300),full);
  assert.equal(detail(2300,true),medium);
  assert.equal(detail(1500,true),full);
  camera.fov=5;
  assert.equal(detail(9000,true),full,'zooming the Tower lens restores distant detail');
  camera.fov=48;
  assert(detail(20000,true)<medium);
  assert.equal(central.drawRange.count,full);
  assert(central.index.array instanceof Uint32Array);
});

test('the opening flyover submits less than half the original visible terrain triangles',()=>{
  const raw=Buffer.from(readFileSync(new URL('../phx-digital-twin/data/terrain.b64.txt',import.meta.url),'utf8'),'base64');
  const camera=new THREE.PerspectiveCamera(31,760/540,2,180000);
  camera.position.set(1462,43,210);
  camera.lookAt(1217,16,3);
  camera.updateMatrixWorld();
  const frustum=new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
  let offset=16,full=0,normal=0,low=0;
  for (const [index,patch,y] of [[0,64,0],[8,50,-.5]]) {
    const size=raw.readInt32LE(index), span=raw.readInt32LE(index+4)*2;
    const grid=new THREE.PlaneGeometry(span,span,size-1,size-1).rotateX(-Math.PI/2);
    for (let i=0;i<size*size;i++,offset+=2)grid.attributes.position.setY(i,raw.readInt16LE(offset)/10);
    const scene=new THREE.Scene();
    const update=installTerrain(scene,grid,new THREE.MeshLambertMaterial(),size,patch,y);
    scene.updateMatrixWorld();
    const visible=()=>scene.children.filter(m=>frustum.intersectsObject(m)).reduce((n,m)=>n+m.geometry.drawRange.count/3,0);
    full+=visible();
    update(camera); normal+=visible();
    update(camera,true); low+=visible();
  }
  assert(normal<full/2,normal+' full quality triangles vs '+full+' original');
  assert(low<=normal && low>0);
});
