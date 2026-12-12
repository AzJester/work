// Relief for the three existing terminal garages. Deck edges follow the
// footprint vertices. Roof cores and inner ramp rims were traced against
// June 2025 NAIP, allowing for roof displacement. Heights are estimates.
import * as THREE from 'three';

const CONCRETE=0xb7a797, CAP=0xe1d9c9, PANEL=0xc8b7a1, SHADOW=0x6b635e;
const STEP=3.18, BAY=8.24; // matches the wall shader in buildBuildings

export function installGarages(scene, garages, low=false) {
  const group=new THREE.Group();
  group.name='PHX garage decks';
  scene.add(group);
  const block=new THREE.BoxGeometry(1,1,1);
  const cement=new THREE.MeshStandardMaterial({roughness:.86,metalness:.03});
  const glass=new THREE.MeshStandardMaterial({
    color:0x476073,roughness:.38,metalness:.36,emissive:0xffd593,emissiveIntensity:0
  });
  const masonry=[],windows=[];
  const up=new THREE.Vector3(0,1,0);
  function box(x,n,y,w,h,d,color,angle=0){
    const pose=new THREE.Matrix4().compose(
      new THREE.Vector3(x,y,-n),new THREE.Quaternion().setFromAxisAngle(up,angle),
      new THREE.Vector3(w,h,d));
    (color==null?windows:masonry).push([pose,color]);
  }

  // Follow the same cumulative wall distance as the shader, even around
  // angled corners. The footprint is counterclockwise in east/north space.
  function edges({pts,y0,y1}){
    let u=0;
    for(let i=0;i<pts.length;i++){
      const [ax,an]=pts[i], [bx,bn]=pts[(i+1)%pts.length];
      const dx=bx-ax,dn=bn-an,len=Math.hypot(dx,dn);
      if(len<.05)continue;
      const angle=Math.atan2(dn,dx), x=(ax+bx)*.5, n=(an+bn)*.5;
      function band(center,height,depth,out,col){
        box(x+dn/len*out,n-dx/len*out,center,len+.06,height,depth,col,angle);
      }
      band(y1+.38,.82,.38,-.12,PANEL);
      band(y1+.83,.1,.54,-.12,CAP);
      for(let y=y0+STEP;y<y1-.9;y+=STEP){
        band(y+.18,.52,.52,.15,CONCRETE);
        if(!low)band(y-.15,.14,.32,.08,SHADOW);
      }
      for(let s=(Math.ceil(u/BAY)*BAY-u||BAY)-.27;s<len;s+=BAY){
        if(s<.18 || len-s<.18)continue;
        box(ax+dx*s/len+dn/len*.12,an+dn*s/len-dx/len*.12,
            (y0+y1)*.5,.55,y1-y0,.43,PANEL,angle);
      }
      u+=len;
    }
  }

  function rim(x,n,y,r){
    const count=low?16:28, step=2*Math.PI/count;
    const length=2*r*Math.tan(step*.5);
    for(let i=0;i<count;i++){
      const a=i*step;
      box(x+r*Math.cos(a),n+r*Math.sin(a),y+.42,length+.08,.9,.38,PANEL,a+Math.PI/2);
    }
  }
  function core(x,n,y,w,d){
    box(x,n,y+1.55,w,3.16,d,PANEL);
    box(x,n,y+3.18,w+.46,.22,d+.46,CAP);
    for(const side of [-1,1]){
      box(x,n+side*d/2,y+1.83,w*.68,1.85,.16,null);
      box(x,n+side*d/2,y+2.84,w*.79,.19,1.31,CONCRETE);
      if(!low){
        for(const t of [-1,0,1])box(x+t*w*.17,n+side*d/2,y+1.84,.12,1.91,.31,CAP);
        box(x-w*.18,n+d*.29*side,y+3.77,w*.32,.98,3.7,CONCRETE);
      }
    }
  }

  for(const g of garages){
    const west=Math.min(...g.pts.map(p=>p[0]));
    edges(g);
    if(west<500){
      core(425,148,g.y1,44,16);
      for(const x of [413,431]){
        box(x,130,g.y1+.045,10,.09,17,0x393e40);
        for(const s of [-1,1]){
          box(x+s*5,130,g.y1+.49,.34,1.04,17.3,CONCRETE);
          box(x,130+s*8.5,g.y1+.49,10,1.04,.34,CONCRETE);
        }
      }
    }else if(west<1000){
      rim(856,145.5,g.y1,7.4);
    }else{
      for(const x of [1169,1352])core(x,134,g.y1,18.4,57);
      for(const [x,n] of [[1090.5,146.5],[1070.5,123.5],[1423,123.5],[1443.5,146.5]])rim(x,n,g.y1,7.1);
    }
  }

  for(const [parts,mat] of [[masonry,cement],[windows,glass]]){
    if(!parts.length)continue;
    const mesh=new THREE.InstancedMesh(block,mat,parts.length);
    const tint=new THREE.Color();
    parts.forEach(([pose,color],i)=>{
      mesh.setMatrixAt(i,pose);
      if(color!=null)mesh.setColorAt(i,tint.set(color));
    });
    mesh.receiveShadow=true;
    mesh.castShadow=!low && mat===cement;
    group.add(mesh);
  }
  return (camera,night)=>{
    const {x,y,z}=camera.position;
    group.visible=y<1250 && Math.abs(x-890)<3700 && Math.abs(z+130)<3100;
    glass.emissiveIntensity=.42*night;
  };
}
