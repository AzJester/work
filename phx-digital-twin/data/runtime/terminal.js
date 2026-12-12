// Conceptual passenger boarding bridges. Match each stand to an existing
// concourse wall. Skip stands with no compatible wall instead of guessing.
import * as THREE from 'three';

// One draw per material even when a batch spans both terminals. Partition
// stationary, world-space instances once. Only upload a new visible prefix
// when a sector enters or leaves the view. Moving bridges use separate batches.
export function sectorVisibility(mesh, range=Infinity) {
  if(!mesh)return ()=>{};
  const cells=new Map(),matrix=new THREE.Matrix4(),box=new THREE.Box3();
  const bounds=new THREE.Box3(), frustum=new THREE.Frustum();
  const attributes=[mesh.instanceMatrix,mesh.instanceColor].filter(Boolean);
  for(const attr of attributes)attr.setUsage(THREE.DynamicDrawUsage);
  mesh.geometry.computeBoundingBox();
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);
    const key=Math.floor(matrix.elements[12]/80)+':'+Math.floor(matrix.elements[14]/80);
    if(!cells.has(key))cells.set(key,{ids:[],bounds:new THREE.Box3()});
    const cell=cells.get(key);
    cell.ids.push(i);
    cell.bounds.union(box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix));
  }
  const sectors=[];
  for(const cell of cells.values()){
    bounds.union(cell.bounds);
    const sphere=cell.bounds.getBoundingSphere(new THREE.Sphere());
    // Include nearby offscreen casters and avoid clipping long roof sections.
    sphere.radius+=mesh.castShadow?60:8;
    const data=attributes.map(({array,itemSize})=>{
      const copy=new Float32Array(cell.ids.length*itemSize);
      for(const [i,id] of cell.ids.entries()){
        for(let j=0;j<itemSize;j++)copy[i*itemSize+j]=array[id*itemSize+j];
      }
      return copy;
    });
    sectors.push({sphere,data,count:cell.ids.length,visible:true});
  }
  // The first view may include just one sector. Keep the full extent for
  // Three.js culling when the viewer moves to another part of the airport.
  mesh.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
  return camera=>{
    if(!camera)return;
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const distance=range*camera.projectionMatrix.elements[5]/2.25;
    let changed=false;
    for(const cell of sectors){
      const limit=distance+cell.sphere.radius+(cell.visible?25:0);
      const show=cell.sphere.center.distanceToSquared(camera.position)<limit*limit && frustum.intersectsSphere(cell.sphere);
      if(cell.visible!==show){cell.visible=show; changed=true;}
    }
    if(!changed)return;
    let count=0;
    for(const cell of sectors)if(cell.visible){
      for(let i=0;i<attributes.length;i++){
        const attr=attributes[i];
        attr.array.set(cell.data[i],count*attr.itemSize);
      }
      count+=cell.count;
    }
    mesh.count=count;
    mesh.visible=count>0;
    if(count)for(const attr of attributes){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,count*attr.itemSize);
      attr.needsUpdate=true;
    }
  };
}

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

// Airside architecture. The building mesh remains the source of footprint and
// elevation. Coordinates below are east/north metres, traced from the registered
// aerial mosaic. Roof profiles, materials and facade dimensions are estimates.
// Design references: DWL's PHX Terminal 3 Modernization and SmithGroup's
// Phoenix Sky Harbor Terminal 4 Southwest Concourse project galleries.
const up=new THREE.Vector3(0,1,0);
const east=new THREE.Vector3(1,0,0);
const xyz=(x,n,y)=>new THREE.Vector3(x,y,-n);

function inside(pts,x,n){
  let hit=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
    const [a,b]=pts[i],[c,d]=pts[j];
    if((b>n)!==(d>n)&&x<a+(c-a)*(n-b)/(d-b))hit=!hit;
  }
  return hit;
}

// Reflect the scene's existing sky environment. Metro-scale window patterns
// fade into a single band at distance, while the linear interior lights shift
// behind the glass with the view angle.
function curtainWall(night){
  const material=new THREE.MeshStandardMaterial({
    color:0xffffff,metalness:.36,roughness:.23,envMapIntensity:1.06
  });
  material.onBeforeCompile=shader=>{
    shader.uniforms.uTerminalNight=night;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBay; varying vec2 vAspect;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vBay = uv * vec2(max(1.,floor(length(instanceMatrix[0].xyz)/1.58+.5)),3.);
      vec3 point = (instanceMatrix * vec4(position,1.)).xyz;
      vec3 eye = normalize(cameraPosition - point);
      vAspect = vec2(dot(eye,normalize(instanceMatrix[0].xyz)),eye.y);`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBay; varying vec2 vAspect; uniform float uTerminalNight; float room=0.;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 cell=fract(vBay);
      vec2 edge=min(cell,1.-cell);
      vec2 fw=max(fwidth(vBay),vec2(.001));
      float aa=1.-smoothstep(.17,.6,max(fw.x,fw.y));
      vec2 line=1.-smoothstep(vec2(.008),vec2(.026)+fw*.57,edge);
      float grid=max(line.x,line.y)*aa;
      float tone=fract(sin(floor(vBay.x)*97.81+15.3)*1188.53);
      float bay=fract(sin(floor(vBay.x/5.)*38.4+8.1)*4227.9);
      float horizon=smoothstep(-.18,.15,-vAspect.y+tone*.025);
      vec3 tint=mix(vec3(.062,.146,.19),vec3(.15,.305,.37),horizon);
      tint*=.92+(.23*tone+.07*cell.y-.11)*aa;
      float shade=smoothstep(0.,.45,min(vBay.y,3.-vBay.y));
      diffuseColor.rgb*=mix(tint*(.63+.37*shade),vec3(.32,.35,.36),grid);
      float fixture=1.-smoothstep(.018,.046+fw.y,abs(vBay.y+vAspect.y*.7-2.64));
      float spacing=smoothstep(.12,.21,fract((vBay.x+vAspect.x*1.4)*.5));
      float interior=.055+bay*.22+smoothstep(.75,1.,tone)*.17;
      room=(mix(.19,interior,aa)+fixture*spacing*aa)*shade*(1.-grid);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += room*vec3(1.,.755,.495)*mix(.065,1.,uTerminalNight);
      totalEmissiveRadiance += vec3(.012,.025,.037)*(.75+horizon)*(1.-grid)*(1.-uTerminalNight);`);
  };
  return material;
}

export function installTerminalArchitecture(scene,terminals,gates,low=false){
  const group=new THREE.Group();
  group.name='PHX terminal architecture';
  scene.add(group);
  const night={value:0};
  const stone=0xd1bda1, silver=0xc9cdcb, white=0xe0e0d8, bronze=0x997154;
  const charcoal=0x434b51, shadow=0x262e34, zinc=0x849297;
  const sections=[],panes=[],bands=[],lit=[],roofs=[],fans=[];
  const detail=new Map();
  const slab=new THREE.BoxGeometry();
  const identity=new THREE.Quaternion();
  const solid=new THREE.MeshStandardMaterial({roughness:.63,metalness:.14});
  const glazing=curtainWall(night);
  const lamp=new THREE.MeshStandardMaterial({color:0xd8d5c6,emissive:0xffdb9b,emissiveIntensity:0});
  const lantern=new THREE.MeshStandardMaterial({color:0x466274,roughness:.24,metalness:.44,emissive:0xffd39d,emissiveIntensity:0});

  function put(list,col,pos,rot,w,h,d){
    list.push([new THREE.Matrix4().compose(pos,rot,new THREE.Vector3(w,h,d)),col]);
  }
  function box(list,col,x,n,y,w,h,d){
    put(list,col,xyz(x,n,y),identity,w,h,d);
  }
  function beam(list,col,a,b,h,d=h){
    const dir=b.clone().sub(a);
    const len=dir.length();
    if(len<.01)return;
    const q=new THREE.Quaternion().setFromUnitVectors(east,dir.normalize());
    put(list,col,a.clone().lerp(b,.5),q,len,h,d);
  }
  // Fine trim is culled by apron sector, with no per-frame geometry rebuild.
  function near(x,n){
    const key=Math.floor((x+70)/230)+':'+Math.floor((n+80)/245);
    if(!detail.has(key))detail.set(key,[]);
    return detail.get(key);
  }
  const walls=terminals.flatMap(({pts})=>pts.map(([x,n],i)=>{
    const [bx,bn]=pts[(i+1)%pts.length];
    return [x,n,bx-x,bn-n];
  }));
  // Reserve the actual stand attachment points when spacing the lower piers.
  const entries=[];
  for(const g of gates){
    if(!/^[A-F]\d+$/.test(g.name)) continue;
    const d=wallDistance(g,walls);
    if(d<=8||d>=68)continue;
    const a=g.h*Math.PI/180;
    const x=g.p[0]+d*Math.sin(a)-7*Math.cos(a);
    const n=g.p[1]+d*Math.cos(a)+7*Math.sin(a);
    collar(x,n,-a);
  }
  function collar(x,n,angle){
    entries.push([x,n]);
    const q=new THREE.Quaternion().setFromAxisAngle(up,angle);
    const anchor=(dx,y,dz)=>new THREE.Vector3(dx,y,dz).applyQuaternion(q).add(xyz(x,n,0));
    // A flanged, weatherproof collar where the moving bridge meets the wall.
    for(const side of [-1,1]){
      put(bands,zinc,anchor(side*1.8,5.65,1),q,.29,3.76,2.8);
      put(bands,charcoal,anchor(side*1.71,5.65,2.44),q,.27,3.53,.14);
    }
    put(bands,silver,anchor(0,7.58,1.18),q,4.1,.35,3.3);
    put(bands,charcoal,anchor(0,3.91,1),q,3.9,.22,2.69);
    put(lit,null,anchor(0,7.36,2.58),q,2,.064,.1);
  }

  // Fixed S1 boarding bridges traced from the June 2025 photograph. These are
  // visual models only. The routing graph does not contain the new stands.
  const southwest=terminals.find(t=>inside(t.pts,894,0));
  if(southwest){
    const fixed=[
      [874,15.5,855.8,6.2], [874,-18,856,-37.5], [874,-51,852,-70.5],
      [875,-61,868,-83], [887,-61,897,-86], [908,-61,932,-84],
      [913.6,-58,932,-50], [913.8,-27,930,-17]
    ];
    for(const [x,n,ex,en] of fixed){
      if(entries.some(([ax,an])=>Math.hypot(x-ax,n-an)<4))continue;
      const dx=ex-x,dz=n-en, len=Math.hypot(dx,dz);
      const heading=Math.atan2(dx,dz);
      const flat=new THREE.Quaternion().setFromAxisAngle(up,heading);
      const angled=flat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(east,Math.atan2(1.38,len)));
      const origin=xyz(x,n,5.8);
      const piece=(f,y,w,h,d,color)=>{
        const pos=new THREE.Vector3(0,y,Math.hypot(len,1.38)*f).applyQuaternion(angled).add(origin);
        put(bands,color,pos,angled,w,h,d);
      };
      collar(x,n,heading);
      piece(.5,0,2.85,2.9,len,silver);
      piece(.5,.05,2.91,.88,len-.36,0x435967);
      piece(.5,1.49,3.08,.18,len+.21,white);
      piece(.5,-1.38,3.04,.25,len,shadow);
      for(const t of [.22,.51,.75])piece(t,0,3.04,3.11,.23,zinc);
      put(bands,zinc,xyz(ex,en,4.46),flat,3.3,3.24,3.53);
      put(bands,shadow,xyz(ex+dx*1.72/len,en-dz*1.72/len,4.46),flat,3.16,3.2,.52);
      const base=xyz(x+dx*.82,n-dz*.82,1.72);
      put(bands,zinc,base,flat,1.07,3.42,1.35);
      put(bands,shadow,base.clone().setY(.39),flat,2.1,.78,1.67);
      if(low)continue;
      const list=near(x,n);
      // Telescoping glazing, seals and guardrails on the cab service platform.
      const cab=(color,x,y,z,w,h,d)=>{
        const pos=new THREE.Vector3(x,y,z).applyQuaternion(flat).add(xyz(ex,en,0));
        put(list,color,pos,flat,w,h,d);
      };
      for(let i=2;i<len-2;i+=1.46)piece(i/len,.05,2.97,.92,.083,silver);
      cab(white,0,6.14,0,3.63,.19,3.67);
      cab(charcoal,0,4.91,-.58,3.34,1.02,1.87);
      cab(zinc,0,6.35,0,1.36,.3,1.05);
      cab(charcoal,0,6.52,0,1,.06,.75);
      cab(zinc,0,3.02,2.04,3.18,.19,.4);
      cab(charcoal,0,4.57,2,2.63,2.6,.09);
      for(const side of [-1,1]){
        cab(0xd29931,side*1.35,4.59,2.06,.12,2.73,.13);
        cab(zinc,side*1.75,2.91,-.3,.58,.16,3.14);
        cab(silver,side*1.96,3.95,-.3,.075,.09,3.14);
        for(const off of [-1.84,-.3,1.24])cab(zinc,side*1.96,3.42,off,.084,1.07,.084);
        cab(0xd29931,side*.58,1.72,-len*.18,.19,2.34,.45);
      }
    }
  }

  function facade(x,n,dx,dn,y0,top,annex,t3){
    const L=Math.hypot(dx,dn);
    if(L<.9||top-y0<8)return;
    const q=new THREE.Quaternion().setFromAxisAngle(up,Math.atan2(dn,dx));
    const point=(u,y,out)=>xyz(x+(u*dx+out*dn)/L,n+(u*dn-out*dx)/L,y);
    const add=(list,col,u,y,out,w,h,d)=>put(list,col,point(u,y,out),q,w,h,d);
    const strip=(col,y,out,h,d,extra=0)=>add(bands,col,L*.5,y,out,L+extra,h,d);
    const modern=t3||annex;
    const skin=t3?silver:annex?white:stone;
    const trim=modern?zinc:bronze;
    const canopy=Math.min(L*.38,t3?3.2:annex?2:1.43);
    // Parapet, projecting soffit and shadow gap kept distinct in silhouette.
    strip(skin,top+.34,canopy*.45,.62,canopy*1.1,canopy);
    strip(charcoal,top-.16,canopy*.42,.35,canopy,canopy*.87);
    strip(white,top+.67,canopy*.5,.10,canopy+.18,canopy+.26);
    strip(trim,top-.76,.15,.23,.43,.28);
    strip(skin,6.16,.74,.49,1.87,.7);
    strip(charcoal,5.81,.72,.21,1.83,.7);
    strip(zinc,.25,.08,.5,.29,.04);
    if(L<3)return;
    const head=annex?top-.57:12.17;
    function windowBand(lowY,highY){
      if(highY-lowY<.1)return;
      add(panes,null,L*.5,(highY+lowY)/2,.085,L-.06,highY-lowY,1);
      strip(charcoal,lowY,.18,.16,.5);
      strip(skin,highY+.09,.46,.21,1.1,.55);
    }
    windowBand(6.51,head);
    if(t3){
      windowBand(13.17,19.99);
      strip(charcoal,20.84,.31,.23,.8);
      strip(silver,21.19,.35,.5,.93);
      strip(zinc,23.56,.14,.13,.42);
    }else if(!annex){
      strip(trim,12.75,.36,.38,.84);
      strip(skin,13.32,.24,.72,.61);
      strip(white,15.28,.22,.15,.6);
    }
    const count=Math.max(1,Math.round(L/(modern?7.9:8.1)));
    const span=L/count;
    for(let i=0;i<count;i++){
      const u=i*span;
      const pier=point(u,0,0);
      const open=entries.some(([ex,en])=>(pier.x-ex)**2+(pier.z+en)**2<3.4**2);
      if(!open)add(bands,skin,u,2.83,.66,.51,5.82,.73);
      add(bands,skin,u,(top+6.31)/2,.17,.23,top-6.31,.56);
      if(low || span<4)continue;
      const trimList=near(pier.x,-pier.z);
      if(!open){
        add(trimList,zinc,u,.39,.66,.64,.77,.87);
        add(trimList,charcoal,u,5.41,.66,.67,.42,.88);
      }
      add(trimList,charcoal,u,top-1.04,.18,.36,1.34,.49);
      if(modern)beam(trimList,zinc,point(u,top-1.9,.36),point(u,top-.26,canopy*.88),.14);
      // Short vertical shading fins and paired outriggers bracket the glass.
      for(const v of [u+.19,u+span-.19]){
        add(trimList,trim,v,(head+6.5)*.5,.34,.075,head-6.5,.71);
        if(t3)add(trimList,zinc,v,16.58,.35,.096,6.8,.8);
      }
      if(!annex){
        for(let j=0;j<3;j++)add(trimList,skin,u+span*.5,11.64-j*.34,.47,span-.38,.095,.84);
      }
      if(i%2===0)add(lit,null,u+span*.5,5.682,1.15,span*.36,.068,.14);
    }
  }
  for(const {pts,y0,y1} of terminals){
    // The re-entrant southwest connector is a separate polygon in Overture.
    const t3=inside(pts,259,315), annex=inside(pts,894,0);
    for(let i=0;i<pts.length;i++){
      const [x,n]=pts[i],[bx,bn]=pts[(i+1)%pts.length];
      facade(x,n,bx-x,bn-n,y0,y1,annex,t3);
    }
    roofFeatures(pts,y1);
  }

  function roofFeatures(pts,top){
    // Anchor each landmark to its own footprint so missing polygons cannot
    // leave equipment floating above the ramp.
    const fits=(x,n,w,d)=>[-1,1].every(i=>[-1,1].every(j=>inside(pts,x+i*w*.5,n+j*d*.5)));
    const part=(col,x,n,y,w,h,d)=>box(bands,col,x,n,top+y,w,h,d);
    const light=(x,n,y,w,h,d)=>box(roofs,null,x,n,top+y,w,h,d);
    const curb=(x,n,w,d,h=.32)=>{
      part(charcoal,x,n,h/2,w+.35,h,d+.35);
      part(silver,x,n,h+.045,w+.65,.09,d+.65);
    };
    function skylight(x,n,w,d,h){
      if(!fits(x,n,w+1,d+1))return;
      curb(x,n,w,d);
      light(x,n,.36+h*.5,w,h,d);
      part(white,x,n,.4+h,w+.16,.13,d+.16);
      if(low)return;
      const list=near(x,n);
      for(let i=-2;i<=2;i++)box(list,silver,x+w*i/4,n,top+.47+h,.12,.09,d+.34);
    }
    function plant(x,n,pairs){
      const d=pairs*4.3;
      if(!fits(x,n,7.8,d+.8))return;
      curb(x,n,7.2,d);
      for(let i=0;i<pairs;i++){
        const v=n+(i-(pairs-1)/2)*4.3;
        part(zinc,x,v,1.12,6.91,1.51,4);
        part(silver,x,v,1.92,7,.17,4.1);
        for(const side of [-1,1]){
          box(fans,charcoal,x+1.62*side,v,top+2.04,2.68,.12,2.68);
          if(low)continue;
          const list=near(x,n);
          box(list,shadow,x+side*3.49,v,top+1.21,.12,1,3.61);
          box(list,zinc,x+side*1.62,v,top+2.15,.47,.13,.47);
          box(list,zinc,x+side*1.62,v,top+2.13,2.67,.06,.072);
          box(list,zinc,x+side*1.62,v,top+2.13,.072,.06,2.67);
        }
      }
    }
    // T3 E gates. A line of six inset skylights crosses the wider central bay.
    for(let k=0;k<6;k++)skylight(259,300.6+k*9.1,8.9,3.8,.46);
    for(const n of [384,392])for(const x of [251,258.5,266])skylight(x,n,1.7,1.75,.24);
    plant(242.8,325,2);
    plant(251,275,1);
    plant(104,-7,1);
    // T3 headhouse and Great Hall.
    for(let i=0;i<9;i++)skylight(172+i*18.6,135.6,8.7,3,.63);
    for(const x of [172,249,268,324])skylight(x,147.7,8.5,3,.55);
    if(fits(153,130,8,55)){
      curb(153,130,6.5,50);
      light(153,130,.83,6.32,.91,50);
      for(let k=-5;k<=5;k++)part(silver,153,130+k*5,1.35,6.64,.16,.18);
    }
    if(fits(224,3,150,22)){
      // The long linear F concourse has a raised seam above the central span.
      part(charcoal,138,8,.26,330,.52,.52);
      part(silver,138,8,.69,330,.38,1.41);
      for(let i=0;i<9;i++)part(zinc,4+i*36,3,.23,.19,.46,26);
    }
    // Four asymmetric roof lanterns on T4 Southwest. Triangular roof facets
    // meet at offset ridges, alternating the direction of the glazed face.
    const faces=[],cladding=[];
    const facet=(points,material,name)=>{
      if(!points.length)return;
      const geometry=new THREE.BufferGeometry().setFromPoints(points);
      geometry.computeVertexNormals();
      const mesh=new THREE.Mesh(geometry,material);
      mesh.name=name;
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    };
    for(let i=0;i<4;i++){
      const x=893.3,n=-7.3-12.08*i;
      if(!fits(x,n,10,7))continue;
      curb(x,n,9,6);
      const t=top+.4, high=xyz(x+(i%2?2:-2),n+1,t+3.85);
      const ring=[xyz(x-4.5,n-3,t),xyz(x+4.5,n-3,t),xyz(x+4.5,n+3,t),xyz(x-4.5,n+3,t)];
      for(let j=0;j<4;j++){
        const a=ring[j],b=ring[(j+1)%4];
        (j===i%2*2?cladding:faces).push(a,b,high);
        beam(bands,white,a,high,.19);
        if(j%2===1)beam(bands,silver,a.clone().lerp(b,.5),high,.14);
      }
    }
    facet(faces,lantern,'T4 Southwest faceted skylights');
    if(inside(pts,894,0)){
      // Two canted clerestories sit over the concourse link beside the guideway.
      for(const outline of [
        [[890,14],[928,20],[939,35],[894,26]],
        [[959,25],[984,25],[1009,52],[981,52]]
      ]){
        const ring=outline.map(([x,n])=>xyz(x,n,top+2.32));
        cladding.push(ring[0],ring[1],ring[2],ring[0],ring[2],ring[3]);
        for(let j=0;j<ring.length;j++){
          const a=ring[j],b=ring[(j+1)%ring.length];
          beam(roofs,null,a.clone().setY(top+1.17),b.clone().setY(top+1.17),2.3,.78);
          beam(bands,silver,a,b,.39,1.05);
        }
      }
      plant(881,42,3);
      for(const x of [888,894,900])part(silver,x,48,.88,5.7,1.76,5.2);
      for(const x of [888.1,898.1])part(zinc,x,-30,.13,.17,.26,60);
    }
    if(cladding.length)facet(cladding,new THREE.MeshStandardMaterial({color:white,roughness:.62}),'T4 Southwest roof caps');
    // T4 D. Ribbed shallow barrel roof over the original rectangular pier.
    if(fits(1141,-14,22,92)){
      const x=1141,n=-14;
      const height=u=>.37+2.26*(1-u*u);
      const count=low?8:18;
      for(let i=0;i<count;i++){
        const u=2*i/count-1,v=2*(i+1)/count-1;
        const a=xyz(x+11*u,n,top+height(u)),b=xyz(x+11*v,n,top+height(v));
        beam(bands,white,a,b,.32,92);
        if(!low)box(near(x,n),silver,a.x,n,a.y+.18,.08,.12,92.14);
        for(const end of [-1,1]){
          const h=height((u+v)/2);
          part(zinc,x+(u+v)*5.5,n+45.86*end,h*.5,22/count,h,.2);
        }
      }
    }
    // T4 A/B rooftop cooling banks, raised square mechanical enclosures and
    // sawtooth monitors are deliberately grouped rather than scattered.
    for(const x of [1132.5,1149.7])plant(x,272,10);
    plant(907,341,2);
    for(const [x,n,w,d] of [[907,276,15,18],[907,377,15,18],[1605,389,13,16],[1605,-8,14,18]]){
      if(!fits(x,n,w+1,d+1))continue;
      curb(x,n,w,d);
      part(zinc,x,n,1.88,w,3,d);
      part(white,x,n,3.48,w+.4,.22,d+.4);
      for(const side of [-1,1])part(charcoal,x+side*w/2,n,2,.12,1.42,d*.68);
    }
    for(const [x,n,size] of [[1141,316,18],[1374,276,24]]){
      for(let i=0;i<size;i++){
        const z=n+i*2.84;
        if(!fits(x,z,11,3))continue;
        light(x,z+1.22,.72,9.65,1.44,.19);
        const angle=new THREE.Quaternion().setFromAxisAngle(east,.43);
        put(bands,white,xyz(x,z,top+.86),angle,10,.19,2.97);
      }
    }
  }

  function batch(name,geometry,material,items,cast=false){
    if(!items.length)return null;
    const mesh=new THREE.InstancedMesh(geometry,material,items.length);
    mesh.name=name;
    const color=new THREE.Color();
    for(const [i,[matrix,tint]] of items.entries()){
      mesh.setMatrixAt(i,matrix);
      if(tint!=null)mesh.setColorAt(i,color.set(tint));
    }
    mesh.castShadow=cast; mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  }
  const updateBands=sectorVisibility(batch('Parapets, piers and canopies',slab,solid,bands,!low));
  batch('Curtain walls',new THREE.PlaneGeometry(),glazing,panes);
  batch('Apron soffit lights',slab,lamp,lit);
  batch('Skylights and clerestories',slab,lantern,roofs,!low);
  batch('Roof ventilation',new THREE.CylinderGeometry(.5,.5,1,low?8:16),solid,fans);
  for(const list of detail.values()){
    const mesh=batch('Sunshades and trim',slab,solid,list);
    mesh.computeBoundingBox();
    sections.push(mesh);
  }
  return (camera,level)=>{
    night.value=level;
    lamp.emissiveIntensity=2.1*level;
    lantern.emissiveIntensity=.26*level;
    const pos=camera.position;
    group.visible=pos.y<1800&&Math.abs(pos.x-800)<4500&&Math.abs(pos.z)<3800;
    if(!group.visible)return;
    updateBands(camera);
    for(const mesh of sections)mesh.visible=mesh.boundingBox.distanceToPoint(pos)<450;
  };
}
