// Conceptual passenger boarding bridges. Match each stand to an existing
// concourse wall. Skip stands with no compatible wall instead of guessing.
import * as THREE from 'three';

export function wallDistance(g, walls, offset=7) {
  const a = g.h*Math.PI/180, u=Math.sin(a), v=Math.cos(a);
  const x = g.p[0]-v*offset, n=g.p[1]+u*offset;
  let best=Infinity;
  for (const [ax,an,dx,dn] of walls) {
    const det=u*dn-v*dx;
    if (Math.abs(det)<1e-6) continue;
    const s=((ax-x)*v-(an-n)*u)/det;
    const t=((ax-x)*dn-(an-n)*dx)/det;
    if (s>=0 && s<=1 && t>0) best=Math.min(best,t);
  }
  return best;
}

// Scenery positions are reference points, not guaranteed fuselage centres.
// Offset simulated stops only. Never snap a live track to a gate.
export function parkingPoint(g,T,walls) {
  if(!/^[A-F][0-9]+$/.test(g.name)) return g.p;
  const gap=Math.min(wallDistance(g,walls,0),wallDistance(g,walls,T.R),wallDistance(g,walls,-T.R));
  const back=Math.max(0,T.L/2+7-gap), a=g.h*Math.PI/180;
  return [g.p[0]-Math.sin(a)*back,g.p[1]-Math.cos(a)*back];
}

// Use a conservative span allowance when reserving adjoining simulated stands.
// Arrival reservations have a type even before the aircraft has reached its gate.
export function standAvailable(g,T,gates,walls) {
  if(g.occ)return false;
  if(!/^[A-F][0-9]+$/.test(g.name))return true;
  const [x,n]=parkingPoint(g,T,walls);
  for(const other of gates){
    if(!other.occ || other===g)continue;
    const peer=other.occ.T;
    const limit=.5*(T.S+peer.S)+2;
    if(Math.hypot(g.p[0]-other.p[0],g.p[1]-other.p[1])>limit+70)continue;
    const [a,b]=parkingPoint(other,peer,walls);
    if(Math.hypot(x-a,n-b)<limit)return false;
  }
  return true;
}

export function installBridges(scene,gates,walls) {
  const gates3d=gates.filter(g=>/^[A-F][0-9]+$/.test(g.name))
    .map(g=>({g,d:wallDistance(g,walls)})).filter(o=>o.d>8 && o.d<68);
  const box=new THREE.BoxGeometry(), batches=[];
  const rail=new THREE.MeshStandardMaterial({color:0x264454,metalness:.32,roughness:.28,emissive:0xffca83});
  function batch(mat) {
    const obj=new THREE.InstancedMesh(box,mat,gates3d.length);
    obj.castShadow=obj.receiveShadow=true; obj.frustumCulled=false;
    batches.push(obj);scene.add(obj);return obj;
  }
  const tube=batch(new THREE.MeshStandardMaterial({color:0xb7b9b5,roughness:.64}));
  const strip=batch(rail);
  const cab=batch(new THREE.MeshStandardMaterial({color:0x69767a}));
  const leg=batch(new THREE.MeshStandardMaterial({color:0x424c52}));
  const zinc=new THREE.MeshStandardMaterial({color:0xd5d6ce,metalness:.34,roughness:.48});
  const rubber=new THREE.MeshStandardMaterial({color:0x202329,roughness:.79});
  const rings=[batch(zinc),batch(zinc),batch(zinc),batch(zinc)];
  const roof=batch(zinc),sill=batch(zinc),boot=batch(rubber),tire=batch(rubber),baseRail=batch(zinc);
  const axis=new THREE.Vector3(0,0,1), q=new THREE.Quaternion(), m=new THREE.Matrix4();
  const dim=new THREE.Vector3(),rot=new THREE.Quaternion();
  let first=true;
  return (night,dt)=>{
    rail.emissiveIntensity=night*.38;
    let dirty=false;
    for(const [i,o] of gates3d.entries()) {
      const {g,d}=o;
      const T=g.occ?.phase==='gate' ? g.occ.T : null;
      const aim=T ? 1 : 0;
      if(aim) {
        o.type=T;
        o.back=Math.hypot(g.occ.x-g.p[0],g.occ.n-g.p[1]);
      }
      if (!first && aim===o.open && o.lastType===o.type) continue;
      o.lastType=o.type;
      o.open=first?aim:THREE.MathUtils.clamp(o.open+Math.sign(aim-o.open)*dt/4,0,1);
      const angle=-g.h*Math.PI/180;
      rot.setFromAxisAngle(new THREE.Vector3(0,1,0),angle);
      const point=(x,y,z)=>new THREE.Vector3(x,y,z).applyQuaternion(rot).add(new THREE.Vector3(g.p[0],0,-g.p[1]));
      const start=point(-7,5.8,-d);
      const end=point(-7,4.6,-d+7);
      if(o.type) end.lerp(point(-o.type.R-1.2,o.type.belly+o.type.R+.28,o.back-.365*o.type.L),o.open);
      const delta=end.clone().sub(start),length=delta.length();
      const mid=start.clone().lerp(end,.5);
      q.setFromUnitVectors(axis,delta.normalize());
      tube.setMatrixAt(i,m.compose(mid,q,dim.set(2.85,2.9,length)));
      strip.setMatrixAt(i,m.compose(mid,q,dim.set(2.89,1.12,length*.97)));
      const offset=(x,y,z)=>new THREE.Vector3(x,y,z).applyQuaternion(q).add(mid);
      roof.setMatrixAt(i,m.compose(offset(0,1.48,0),q,dim.set(3.12,.19,length+.15)));
      sill.setMatrixAt(i,m.compose(offset(0,-.64,0),q,dim.set(3,.16,length)));
      rings.forEach((b,k)=>b.setMatrixAt(i,m.compose(offset(0,0,(k/3-.5)*length*.88),q,dim.set(2.97,3,k===1?.35:.12))));
      cab.setMatrixAt(i,m.compose(end,rot,dim.set(2.6,3.12,3.2)));
      boot.setMatrixAt(i,m.compose(end.clone().add(new THREE.Vector3(1.1,0,0).applyQuaternion(rot)),rot,dim.set(.47,3.16,3.28)));
      const base=start.clone().lerp(end,.78),height=base.y-1.4;
      base.y=height*.5;
      leg.setMatrixAt(i,m.compose(base,rot,dim.set(.74,height,1.25)));
      base.y=.36;
      tire.setMatrixAt(i,m.compose(base,rot,dim.set(1.78,.72,.76)));
      base.y=.82;
      baseRail.setMatrixAt(i,m.compose(base,rot,dim.set(2.12,.34,1)));
      dirty=true;
    }
    if(dirty) for(const b of batches)b.instanceMatrix.needsUpdate=true;
    first=false;
  };
}
