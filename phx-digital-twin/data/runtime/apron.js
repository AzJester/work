// T3 / T4 ramp dressing. Gate positions and linework come from airport.json.
// Vehicles, lead-ins, lighting fixtures and service stains are illustrative.
import * as THREE from 'three';
import { sectorVisibility, wallDistance } from './terminal.js';

const terminal = g => /^[A-F]\d+$/.test(g.name);
const radians = Math.PI/180;

// S1 lead-in directions and approximate apron positions from the orthophoto.
// These affect only pavement, wear and light pools, never stand assignments.
export const southwestApron = [
  [841,-3,90], [840,-46,90], [839,-82,64], [866,-100,13],
  [908,-100,342], [947,-93,312], [945,-51,280], [947,-11,270]
].map(([x,n,h])=>({p:[x,n],h,visualOnly:true}));

// Feather from opaque, aircraft-free concrete to the original photography.
// Use the same world coordinates for the base map and every streaming tile.
// Stand adjustments for the June 7, 2025 acquisition. The static Southwest
// bridges are separate from the simulation's older operational gate graph.
export function cleanApron(photo,left,north,width,height,gates,overview,plane) {
  const patches=gates.map(g=>[...g.p, terminal(g) ? 66 : 40]);
  patches.push([942,-50,41],[889,-84,39],[846,-57,37],[853,-19,34],[853,10,30],[935,-18,31],
    [798,302,34],[1278,463,35],[1238,396,39],[1238,291,33],[1501,395,35],
    [1680,377,51],[-79,42,31],[-321,77,33],[-233,-68,34]);
  // A runway aircraft and its cast shadow, plus taxiing aircraft away from
  // the stands. Only the reconstructed layer samples nearby clear pavement.
  // Each record is east, north, radius and the east/north donor offset (m).
  const transient=[
    [-581,-357,27,-130,0],[-528,-357,27,-174,0],
    [-121,-151,33,-94,0],[1459,-149,28,-65,0],[1024,521,34,-116,0],
    [1799,500,50,-2,-89],[726,-201,30,0,-50],[1691,-312,25,12,47],
    [-757,2,44,125,0]
  ];
  const nearby=([x,n,r])=>x+r>left && x-r<left+width && n-r<north && n+r>north-height;
  if(!patches.some(nearby)&&!transient.some(nearby))return photo;
  const c=document.createElement('canvas');
  c.width=photo.width; c.height=photo.height;
  const g=c.getContext('2d');
  g.drawImage(photo,0,0);
  const sx=c.width/width, sy=c.height/height;
  g.setTransform(sx,0,0,sy,-left*sx,north*sy);
  if(overview && plane){
    const [west,east,south,top]=plane;
    const u=overview.width/(east-west),v=overview.height/(top-south);
    for(const [x,n,r,dx,dn] of transient.filter(nearby)){
      // Refer to the same unaltered frame even across streamed tile edges.
      const sample=document.createElement('canvas');
      sample.width=sample.height=Math.ceil(2*r*Math.max(sx,sy));
      const ctx=sample.getContext('2d'),s=sample.width;
      ctx.drawImage(overview,(x+dx-r-west)*u,(top-n-dn-r)*v,2*r*u,2*r*v,0,0,s,s);
      const mask=ctx.createRadialGradient(s/2,s/2,s*.365,s/2,s/2,s/2);
      mask.addColorStop(0,'#fff');mask.addColorStop(1,'rgba(255,255,255,0)');
      ctx.globalCompositeOperation='destination-in';
      ctx.fillStyle=mask;ctx.fillRect(0,0,s,s);
      g.drawImage(sample,x-r,-n-r,2*r,2*r);
    }
  }
  for(const [x,n,r] of patches.filter(nearby)){
    const f=g.createRadialGradient(x,-n,0,x,-n,r);
    f.addColorStop(0,'#afa99e'); f.addColorStop(.66,'#b9b5a9');
    f.addColorStop(1,'rgba(182,180,170,0)');
    g.fillStyle=f;g.fillRect(x-r,-n-r,2*r,2*r);
  }
  for(const {p:[x,n],h} of [...gates,...southwestApron].filter(g=>(g.visualOnly||terminal(g))&&nearby([...g.p,80]))){
    g.save();g.translate(x,-n);g.rotate(h*radians);
    for(const [side,z,w,l,a] of [[0,-11,5,9,.44],[0,3,11,16,.26],[-7,-13,6,7,.22],[9,-8,4,8,.29],[-4,3,3,18,.25],[4,3,3,18,.25]]){
      g.save();g.translate(side,z);g.scale(w,l);
      const f=g.createRadialGradient(0,0,0,0,0,1);
      f.addColorStop(0,'rgba(43,38,32,'+a+')'); f.addColorStop(1,'rgba(47,42,36,0)');
      g.fillStyle=f;g.fillRect(-1,-1,2,2);g.restore();
    }
    g.strokeStyle='rgba(42,35,32,.055)';g.lineWidth=.48;
    for(let i=0;i<15;i++){
      const u=Math.sin(i*114.5+x),v=Math.cos(i*27.2+n);
      const a=(i%2?1:-1)*(3.4+u*1.8);
      g.beginPath();g.moveTo(a,-1+v*5);g.quadraticCurveTo(a,18,a+v*3,26+u*8);g.stroke();
      g.beginPath();g.moveTo(u,-14+v*3);g.lineTo(u,7+v*12);g.stroke();
    }
    g.restore();
  }
  return c;
}

// Preserve the mapped line widths at close range, independent of photo resolution.
export function installRamp(scene,airport,walls,styles,low) {
  const gates=[...airport.gates.filter(terminal),...southwestApron];
  const paint=[], enamel=[], wheels=[], cones=[], contacts=[], lamps=[];
  const up=new THREE.Vector3(0,1,0);
  const color=new THREE.Color();
  const unit=new THREE.BoxGeometry();
  function batch(list,geometry,material,shadow=true){
    if(!list.length)return;
    const m=new THREE.InstancedMesh(geometry,material,list.length);
    for(const [i,[pose,tint]] of list.entries()){
      m.setMatrixAt(i,pose); if(tint!=null)m.setColorAt(i,color.set(tint));
    }
    m.castShadow=shadow;m.receiveShadow=true;scene.add(m);
    return m;
  }
  function instance(batch,pos,q,w,h,l,col){
    batch.push([new THREE.Matrix4().compose(pos,q,new THREE.Vector3(w,h,l)),col]);
  }
  const horizontal=new THREE.PlaneGeometry().rotateX(-Math.PI/2);
  function stripe(a,b,w,col,y=.062) {
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(length<.01)return;
    const q=new THREE.Quaternion().setFromAxisAngle(up,-Math.atan2(dz,dx));
    instance(paint,new THREE.Vector3((a[0]+b[0])/2,y,(a[1]+b[1])/2),q,length+.035,1,w,col);
  }
  for(const {pts,t} of airport.lines){
    const st=styles[t];
    if(!st) continue;
    const [col,w,dash,border]=st;
    let offset=0;
    for(let i=2;i<pts.length;i+=2){
      const x=pts[i-2], z=-pts[i-1], dx=pts[i]-x, dz=-pts[i+1]-z;
      const length=Math.hypot(dx,dz);
      if(length<.01 || Math.min(x,x+dx)>1890 || Math.max(x,x+dx)<-190 ||
         Math.min(z,z+dz)>185 || Math.max(z,z+dz)<-555)continue;
      const point=t=>[x+t*dx/length,z+t*dz/length];
      if(border)stripe(point(0),point(length),w+.22,0x36332e,.052);
      if(!dash)stripe(point(0),point(length),Math.max(.21,w),col);
      else {
        const period=dash[0]+dash[1];
        for(let k=-offset;k<length;k+=period)
          if(k+dash[0]>0)stripe(point(Math.max(0,k)),point(Math.min(k+dash[0],length)),w,col);
        offset=(offset+length)%period;
      }
    }
  }
  // One instanced texture atlas for gate plates and pavement identifiers.
  const atlas=document.createElement('canvas');
  atlas.width=2048; atlas.height=1024;
  const ctx=atlas.getContext('2d');
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 82px Arial, sans-serif';
  const signs=[],labels=[], signUV=[],labelUV=[];
  for(const [i,g] of gates.entries()){
    const {p:[x,n],h,name}=g,d=g.visualOnly ? 26 : wallDistance(g,walls);
    const axis=new THREE.Quaternion().setFromAxisAngle(up,-h*radians);
    const origin=new THREE.Vector3(x,0,-n);
    const point=(a,y,b)=>new THREE.Vector3(a,y,b).applyQuaternion(axis).add(origin);
    const part=(list,a,y,b,w,height,l,col)=>instance(list,point(a,y,b),axis,w,height,l,col);
    const box=(...args)=>part(enamel,...args);
    const line=(a,b,c,e,w,col,y)=>{
      const p=point(a,0,b),q=point(c,0,e);
      stripe([p.x,p.z],[q.x,q.z],w,col,y);
    };
    const black=0x282724,yellow=0xfac32c,white=0xe1dfd5,steel=0x55616a;
    const dist=Math.min(15,d-4);
    if(dist<3) continue;
    line(0,-dist,0,31,.52,black,.068);line(0,-dist,0,31,.23,yellow,.078);
    for(let k=0;k<4;k++){
      const z=-dist+k*1.6;
      line(-1.65,z,1.65,z,.38,black,.069);line(-1.54,z,1.54,z,.18,yellow,.079);
    }
    if(g.visualOnly){
      // Short apron safety lines, with no guessed gate numbers.
      for(const s of [-1,1]){
        line(s*9,-8,s*16,3,.17,0xba513b,.074);
        line(s*16,3,s*16,17,.17,0xba513b,.074);
      }
      part(contacts,-7,.11,-12,5,1,8);
      for(let j=0;j<3;j++){
        box(8,.05,-13+j*1.4,.48,.09,.48,black);
        part(cones,8,.39,-13+j*1.4,.2,.68,.2,0xf47726);
      }
      continue;
    }
    const col=i%8,row=Math.floor(i/8);
    ctx.fillStyle='#171a1c';ctx.fillRect(col*256,row*64,256,64);
    ctx.fillStyle='#ffcc36';ctx.save();ctx.translate(col*256+128,row*64+35);ctx.scale(1,.72);
    ctx.fillText(name,0,0);ctx.restore();
    const uv=[col/8,1-(row+1)/16];
    part(labels,0,.09,23,5.5,1,2.4);labelUV.push(...uv);
    if(d<9||d>68)continue;
    // Unit is aligned with the stand heading. Keep service traffic along the wall.
    const side=d>20 ? 11.8 : 10.6,edge=6-d;
    box(-7,7.45,2-d,.17,5,.17,steel);
    box(-7,9.5,2-d,3.9,1.62,.38,black);
    part(signs,-7,9.5,2.2-d,3.83,1.54,1);signUV.push(...uv);
    if(i%2===0){
      box(-11,9,3.3-d,.24,18,.24,steel);
      box(-11,17.6,3.3-d,3.5,.2,.5,steel);
      for(let j=-1;j<=1;j++){
        box(-11+j*1.22,18,3.3-d,.95,.7,.4,steel);
        part(lamps,-11+j*1.22,17.97,3.53-d,.83,.56,.06);
      }
    }
    for(const [a,b] of [[-9,edge+4],[-5,edge+4],[side-2,edge+4],[side+2,edge+4]]){
      box(a,.05,b,.47,.1,.47,black);part(cones,a,.4,b,.19,.7,.19,0xff5821);
      box(a,.49,b,.17,.12,.17,white);
    }
    function vehicle(a,b,len,width,kind){
      const cart=kind==='cart', van=kind==='van', radius=cart ? .21 : .35;
      const tint=[0x255487,0xaab4b6,0xffbd3b,0xad3741,0xe7dfd0][(i+Math.floor(Math.abs(b)))%5];
      part(contacts,a,.115,b,width*2.1,1,len*1.57);
      box(a,radius+.2,b,width,.37,len,cart?steel:white);
      for(let s of [-1,1])for(let t of [-1,1]){
        const p=point(a+s*width*.45,radius,b+t*len*.34);
        const r=axis.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI/2));
        instance(wheels,p,r,radius,.29,radius,0x202123);
        if(!low)instance(wheels,p,r,radius*.54,.32,radius*.54,0x959595);
      }
      if(cart){
        box(a,1.06,b,width*.94,.92,len*.95,tint);box(a,1.56,b,width,.14,len,white);
        for(let k of [-1,1])box(a,.98,b+k*len*.4,width+.02,1.1,.08,steel);
        box(a,.4,b+len*.6,.12,.15,len*.45,steel);
      } else {
        box(a,.95,b,width,.54,len,white);
        box(a,1.1,b,width+.02,.17,len+.01,van?0x285f8b:0xe6a419);
        const rear=van?len*.64:len*.29;
        if(van)box(a,1.85,b-len*.17,width,1.46,rear,white);
        box(a,1.6,b+len*.18,width*.91,.87,1.49,0x19303c);
        box(a,2.08,b+len*.18,width,.16,1.61,white);
        for(const s of [-1,1]){
          box(a+s*width*.44,1.63,b+len*.18,.095,.82,.1,white);
          box(a+s*width*.35,.86,b+len*.501,.31,.22,.09,0xffde9d);
        }
        box(a,2.28,b+len*.18,.22,.24,.22,0xff9715);
        box(a,.57,b+len*.49,width,.22,.23,black);
      }
    }
    vehicle(side,edge+3,3.55,1.97,'tug');
    if(i%4!==2) for(let k=0;k<(i%3===0?2:3);k++)vehicle(side,edge-.35-k*2.98,2.32,1.64,'cart');
    if(i%3!==1) vehicle(-14.2,edge+2,5.35,2.18,'van');
  }
  function plate(geometry,uvs,items){
    const geo=geometry.clone(),coords=geo.getAttribute('uv');
    for(let k=0;k<coords.count;k++)coords.setXY(k,coords.getX(k)*.125,coords.getY(k)*.0625);
    geo.setAttribute('offsetUV',new THREE.InstancedBufferAttribute(new Float32Array(uvs),2));
    const mat=new THREE.MeshBasicMaterial({map:tex,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-8,polygonOffsetUnits:-18});
    mat.onBeforeCompile=s=>s.vertexShader='attribute vec2 offsetUV;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n vMapUv+=offsetUV;');
    batch(items,geo,mat,false);
  }
  const tex=new THREE.CanvasTexture(atlas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  plate(new THREE.PlaneGeometry(),signUV,signs);plate(horizontal,labelUV,labels);
  const metal=new THREE.MeshStandardMaterial({roughness:.66,metalness:.17});
  const updateVehicles=sectorVisibility(batch(enamel,unit,metal));
  const updateCones=sectorVisibility(batch(cones,new THREE.CylinderGeometry(.1,1,1,6),metal),low?180:310);
  const updateWheels=sectorVisibility(batch(wheels,new THREE.CylinderGeometry(1,1,1,8),metal,false),low?200:350);
  batch(paint,horizontal,new THREE.MeshStandardMaterial({roughness:.81,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-12}),false);
  const shadow=document.createElement('canvas');shadow.width=shadow.height=64;
  const g=shadow.getContext('2d'),f=g.createRadialGradient(32,32,0,32,32,32);
  f.addColorStop(0,'rgba(0,0,0,.74)');f.addColorStop(.58,'rgba(0,0,0,.42)');f.addColorStop(1,'transparent');
  g.fillStyle=f;g.fillRect(0,0,64,64);
  batch(contacts,horizontal,new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadow),transparent:true,depthWrite:false}),false);
  const bulbs=new THREE.MeshStandardMaterial({emissive:0xffedd7,emissiveIntensity:0});
  batch(lamps,unit,bulbs,false);
  return (night,camera)=>{
    bulbs.emissiveIntensity=night*6;
    updateVehicles(camera);
    updateWheels(camera);
    updateCones(camera);
  };
}
