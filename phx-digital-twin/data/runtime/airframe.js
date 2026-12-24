// Procedural paint and airframe details. No aircraft-specific artwork or fleet assignments.
import * as THREE from 'three';
import { titleOf } from './airlines.js';

const titles={
  DAL:['D E L T A','#152854'], AAL:['American','#344459'], SWA:['Southwest','#fff'],
  UAL:['U N I T E D','#113983'], FFT:['FRONTIER','#116344'], JBU:['jetBlue','#183572'],
  ACA:['AIR CANADA','#1d2128'], ASA:['Alaska','#043457'], WJA:['WESTJET','#00657b'],
  BAW:['BRITISH AIRWAYS','#243965'], AMX:['AEROMEXICO','#1c3059'], VOI:['volaris','#23212a'],
  FDX:['FedEx','#553572'], UPS:['UPS','#f3bd62'], SCX:['SUN COUNTRY','#cf4b21'], NKS:['spirit','#1b1b1b']
};
// Paint schemes carry their brand. A plain aircraft carries the name of the
// airline that operates the flight, or nothing when the operator is unknown.
export const fuselageTitle=(paint,code)=>titles[paint] ?? [paint==='GEN'?titleOf(code):'','#314253'];
const paintCache=new Map();

export function markings(id,code=id){
  const [text,color]=fuselageTitle(id,code);
  const key=id+'|'+text;
  if(paintCache.has(key)) return paintCache.get(key);
  const c=document.createElement('canvas');c.width=1024;c.height=256;
  const g=c.getContext('2d');
  g.fillStyle=color;g.font='bold 121px Arial, sans-serif';g.textBaseline='middle';
  g.fillText(text,6,72,996);
  g.strokeStyle=id==='SWA'?'#fff':'#4b5052';g.lineWidth=3;
  g.beginPath();g.roundRect(6,139,58,112,10);g.stroke();
  g.fillStyle='#1a2736';g.fillRect(30,161,11,16);
  g.fillStyle='#d25836';g.fillRect(39,198,16,4);
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const mat=new THREE.MeshStandardMaterial({map,alphaTest:.27,side:THREE.DoubleSide,roughness:.4,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  mat.name=text;
  paintCache.set(key,mat);return mat;
}

// Conform the door outlines and typesetting to the cylindrical cabin.
export function fuselagePrint(T,id){
  if(!['nb','wb','rj','tri','tp'].includes(T.fam)||id==='MIL')return;
  const pos=[],uv=[],{R,L,belly}=T;
  for(const side of [-1,1]){
    function patch(center,width,lo,hi,x,y,w,h){
      function point(i,j){
        const t=THREE.MathUtils.lerp(lo,hi,j);
        pos.push(side*(R+.012)*Math.sqrt(1-(t/1.03)**2),belly+R+R*t,center+side*(.5-i)*width);
        uv.push((x+w*i)/1024,1-(y+h*(1-j))/256);
      }
      for(let k=0;k<10;k++){
        const a=k*.1,b=a+.1;
        point(0,a);point(1,a);point(0,b);point(0,b);point(1,a);point(1,b);
      }
    }
    const width=Math.min(L*.228,R*5.2);
    patch(-.315*L+width*.5,width,.37,.87,0,0,1024,133);
    for(const z of [-.36,.224])patch(z*L,Math.min(1.25,R*.64),-.48,.62,0,134,70,122);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  return {geo,id};
}

// Cut each vertical fin into sloping colored panels. Subdivide the wing skins
// along the leading edge, spoiler line and trailing flaps, with a closed tip.
export function panelSurface(root,cr,tip,ct,tr,tt,normal,base,operator){
  const pos=[],colors=[];
  const fin=operator!==undefined;
  const palette={
    DAL:['#17264d','#a1072d','#ee2740','#192c56'],
    AAL:['#d9dde1','#417eb2','#21487b','#dce5eb','#b91d35','#e72e40','#d4dce0','#295f95','#163668','#c51f32'],
    SWA:['#1d4399','#ffbd33','#ec3138','#ffbe28','#2346a6'],
    UAL:['#09285a','#1b5297','#428ad2','#152b6a','#2d75ba'],
    BAW:['#1f3164','#f1f0ef','#b82137']
  };
  const paint=palette[operator]||[base,base,new THREE.Color(base).multiplyScalar(.63),base];
  const stations=fin ? Array.from({length:paint.length+1},(_,i)=>i/paint.length) : [0,.25,.42,.58,.72,.86,1];
  const chords=fin?[0,.32,.78,1]:[0,.094,.115,.32,.675,.69,.86,.87,1];
  const vertex=(s,u,side)=>{
    const height=fin ? s+Math.sin(s*Math.PI)*(.46*(.54-u)) : s;
    const thickness=(tr+(tt-tr)*height)*(u<=.32?u/.32:(1-u)/.68);
    return root.map((a,k)=>a+(tip[k]-a)*height+normal[k]*side*thickness+(k===2?(cr+(ct-cr)*height)*u:0));
  };
  const quad=(a,b,c,d,col)=>{
    pos.push(...a,...b,...c,...a,...c,...d);
    for(let i=0;i<6;i++)colors.push(col.r,col.g,col.b);
  };
  for(let j=1;j<chords.length;j++){
    const u=chords[j-1],v=chords[j];
    for(let i=1;i<stations.length;i++){
      const a=stations[i-1],b=stations[i];
      const tint=fin?new THREE.Color(paint[i-1]).multiplyScalar(j===3?.79:1):
        base.clone().multiplyScalar([0,.72,.35,1,.92,.26,.82,.44,1][j]*(i%2?.96:1));
      for(const side of [-1,1])quad(vertex(a,u,side),vertex(a,v,side),vertex(b,v,side),vertex(b,u,side),tint);
    }
    quad(vertex(1,u,-1),vertex(1,v,-1),vertex(1,v,1),vertex(1,u,1),base);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();return geo;
}
