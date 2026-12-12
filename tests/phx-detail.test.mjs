import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { sectorVisibility } from '../phx-digital-twin/data/runtime/terminal.js';

function fixture(range){
  const camera=new PerspectiveCamera(48,1,.2,12000);
  const mesh=new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial(),3);
  // Alternate sectors in source order to exercise color and transform pairing.
  for(const [i,x] of [0,1000,1].entries()){
    mesh.setMatrixAt(i,new Matrix4().makeTranslation(x,0,0));
    mesh.setColorAt(i,new Color([0xff0000,0x00ff00,0x0000ff][i]));
  }
  const update=sectorVisibility(mesh,range);
  const view=(x,z)=>{
    camera.position.set(x,0,z);
    camera.lookAt(x,0,0);
    camera.updateMatrixWorld();
    update(camera);
    const items=[];
    for(let i=0;i<mesh.count;i++){
      const transform=new Matrix4(),color=new Color();
      mesh.getMatrixAt(i,transform);mesh.getColorAt(i,color);
      items.push([transform.elements[12],color.getHex()]);
    }
    return items;
  };
  return {mesh,camera,view};
}

test('stationary details follow the camera across the airport without stale clipping or extra uploads',()=>{
  const {mesh,view}=fixture(300);
  const west=[[0,0xff0000],[1,0x0000ff]];
  assert.deepEqual(view(0,80),west);
  const version=mesh.instanceMatrix.version;
  assert.deepEqual(view(1,81),west);
  assert.equal(mesh.instanceMatrix.version,version);
  assert.deepEqual(view(1000,80),[[1000,0x00ff00]]);
  assert.equal(mesh.visible,true);
  assert.ok(mesh.boundingSphere.containsPoint(new Vector3(1000,0,0)));
  assert.deepEqual(view(1000,700),[]);
  assert.equal(mesh.visible,false);
  assert.deepEqual(view(0,80),west);
  assert.equal(mesh.visible,true);
  assert.equal(mesh.instanceMatrix.updateRanges.length,1);
  assert.equal(mesh.instanceMatrix.updateRanges[0].count,32);
});

test('range culling responds to optical zoom but keeps major architecture at long distances',()=>{
  const {camera,view}=fixture(300);
  assert.deepEqual(view(0,700),[]);
  camera.fov=12;
  camera.updateProjectionMatrix();
  assert.equal(view(0,700).length,2);
  assert.equal(fixture().view(500,3000).length,3);
});

test('a long roof crossing the view stays visible even when its centre is offscreen',()=>{
  const mesh=new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial(),1);
  mesh.setMatrixAt(0,new Matrix4().makeScale(330,.5,1).setPosition(150,0,0));
  const camera=new PerspectiveCamera(31,1,.2,12000);
  const update=sectorVisibility(mesh);
  camera.position.set(0,0,200);
  for(const direction of [1,-1]){
    camera.lookAt(0,0,200+direction);
    camera.updateMatrixWorld();
    update(camera);
    assert.equal(mesh.count,direction===-1?1:0);
  }
});
