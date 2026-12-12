// PHX reports a 326 ft tower and structural steel contractor Schuff places
// the cab at 300 ft. Roof equipment, facade and base are visual estimates.
// https://www.skyharbor.com/about-phx/news-media/phx-check-in/2025/september-2025/90-years-at-phx-2000s/
// https://www.schuff.com/project/phoenix-sky-harbor-air-traffic-control-tower/
import * as THREE from 'three';

const FT = .3048, CAB_FLOOR = 300 * FT, ROOF = 326 * FT;
const TAU = 2 * Math.PI;

// Batch the many small architectural parts by finish. Positions below are
// local to the shaft in metres. +Z faces south, +X faces east.
function batch(group, name, options) {
  const positions = [], colors = [];
  const material = new THREE.MeshStandardMaterial({ vertexColors:true, ...options });
  const tint = new THREE.Color();
  function triangle(a,b,c,color) {
    positions.push(...a,...b,...c);
    tint.set(color);
    for (let i=0; i<3; i++) colors.push(tint.r,tint.g,tint.b);
  }
  function quad(a,b,c,d,color) {
    triangle(a,b,c,color);
    triangle(a,c,d,color);
  }
  function shell(bottom,top,color,cap=true) {
    for (let i=0; i<bottom.length; i++) {
      const j=(i+1)%bottom.length;
      quad(bottom[i],bottom[j],top[j],top[i],color);
      if (cap && j>1) {
        triangle(bottom[0],bottom[j],bottom[i],color);
        triangle(top[0],top[i],top[j],color);
      }
    }
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo,material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { shell, finish, material };
}

function point(a,r,y,u=0) {
  return [r*Math.sin(a)+u*Math.cos(a), y, r*Math.cos(a)-u*Math.sin(a)];
}
function ring(y,r,sides=8,phase=0) {
  return Array.from({length:sides},(_,i)=>point(phase+i*TAU/sides,r,y));
}
// Tapered rectangular extrusion, angled around the centre of the tower.
function rib(layer,color,angle,width,depth,y0,y1,r0,r1=r0,u=0) {
  const section = (y,r)=>[
    point(angle,r+depth/2,y,u-width/2), point(angle,r+depth/2,y,u+width/2),
    point(angle,r-depth/2,y,u+width/2), point(angle,r-depth/2,y,u-width/2),
  ];
  layer.shell(section(y0,r0),section(y1,r1),color);
}

export function installTower(scene, economy=false) {
  const x=553, n=122;
  const exterior=new THREE.Group();
  exterior.name='PHX control tower';
  exterior.position.set(x,0,-n);
  scene.add(exterior);
  const stone=batch(exterior,'Precast and poured concrete',{roughness:.84});
  const metal=batch(exterior,'Sandstone cladding and steel',{roughness:.53,metalness:.28});
  const glass=batch(exterior,'Cab glass',{roughness:.11,metalness:.52,envMapIntensity:1.3,emissive:0x90c3cd});
  const rooms=batch(exterior,'Occupied floors',{roughness:.2,metalness:.44,emissive:0xffce91});
  const cream=0xe1d8c5, sand=0xc4a88b, white=0xe4e7e6, graphite=0x3f4447, copper=0xbd643e;
  const band=(layer,color,y0,y1,r0,r1=r0,sides=8,phase=0)=>
    layer.shell(ring(y0,r0,sides,phase),ring(y1,r1,sides,phase),color);

  // The low three-storey building is missing from the extruded city data.
  // Locate its main block and round ends over the roofs in the airfield tile.
  const block=(layer,color,w,d,y0,y1,east,south)=>
    rib(layer,color,0,w,d,y0,y1,south,south,east);
  block(stone,sand,36,27,0,13.9,16,5);
  block(stone,cream,20,14,0,11.8,-12,12);
  block(metal,white,20.3,14.28,11.8,12.04,-12,12);
  for(const y of [3.65,7.45]) {
    block(stone,sand,20,14.25,y,y+.28,-12,12);
    block(glass,0x425056,17,.11,y+1.05,y+2.67,-11,19.04);
  }
  block(metal,graphite,6,.15,.05,3.45,-9,19.08);
  block(stone,cream,9,4,3.83,4.16,-9,20.92);
  for(const east of [-12.6,-5.4])block(stone,sand,.29,.32,0,3.83,east,22.14);
  for(const [dx,dz,h] of [[23,-5,14.5],[-21,12,12.4]]) {
    const drum=(y,r)=>ring(y,r,16).map(([u,v,w])=>[u+dx,v,w+dz]);
    stone.shell(drum(0,7.4),drum(h,7.4),cream);
    for(const y of [3.75,7.55,11.35]) {
      metal.shell(drum(y-.21,7.48),drum(y,7.48),0x9c765c,false);
      glass.shell(drum(y-1.62,7.44),drum(y-.21,7.44),0x374950,false);
    }
    metal.shell(drum(h,7.7),drum(h+.28,7.7),white);
  }
  for(let level=0;level<3;level++) {
    const y=level*4.36;
    block(metal,graphite,36.15,27.15,y+1.1,y+3.27,16,5);
    block(stone,cream,36.6,27.6,y+3.27,y+3.64,16,5);
    if(!economy)for(let bay=0;bay<6;bay++) {
      block(stone,sand,.46,.41,y,y+4.36,34.1,-8.5+bay*4.5);
      block(glass,0x37454c,.11,4.06,y+1.25,y+3.18,34.1,-6.25+bay*4.5);
    }
    for(let bay=0;bay<8;bay++) {
      const east=.25+bay*4.5;
      block((bay+level)%4===0?rooms:glass,0x35474d,4.06,.12,y+1.24,y+3.18,east,18.6);
      block(stone,sand,.41,.5,y,y+4.38,east-2.25,18.62);
    }
  }
  block(stone,cream,36.5,27.5,13.9,14.2,16,5);
  block(metal,0xa8a69e,34,25,14.2,14.27,16,5);
  if(!economy)for(const east of [11,16,21]){
    block(metal,graphite,3.2,4.8,14.27,14.45,east,10);
    block(metal,0xc2bfaf,2.95,4.5,14.45,15.4,east,10);
    for(let j=0;j<4;j++)block(metal,graphite,2.45,.34,15.4,15.46,east,8.55+j*.95);
  }

  // Straight, faceted light concrete shaft with recessed corner reveals.
  band(stone,cream,0,72.5,7.84);
  for(let i=0;i<8;i++) {
    const a=i*TAU/8;
    rib(stone,0xa39888,a,.54,.17,12,72.3,7.77);
    for(const u of [-.47,.47])rib(stone,0xd2c4ac,a,.41,.26,11,72.5,7.62,7.62,u);
    if(!economy)for(let y=16;y<71;y+=3.95)
      rib(stone,0xb7a996,a+TAU/16,5.14,.038,y,y+.046,7.25);
  }

  // Sedona red blades frame the sloping eight-sided crown. Each intervening
  // bay contains a grille, tinted ribbons and horizontal sunshades.
  const radius=y=>7.78+(y-70)*.127;
  const edge=y=>radius(y)*Math.cos(TAU/16);
  band(metal,0x91472e,70,90.94,radius(70),radius(90.94));
  for(const [bottom,top,finish,layer] of [
    [75.3,78.6,graphite,metal],[79.1,81.2,0x354951,glass],[81.65,84.15,0x5e5550,metal],
    [84.58,87.34,0x30434a,rooms],[87.6,90.1,0x67554c,metal],
  ]) {
    layer.shell(ring(bottom,radius(bottom)+.07),ring(top,radius(top)+.07),finish,false);
    band(metal,0x505357,top,top+.21,radius(top)+.18,radius(top)+.2);
  }
  for(let i=0;i<8;i++) {
    const a=i*TAU/8, face=a+TAU/16;
    rib(metal,0x7c3826,a,1.98,1.28,69.98,91.18,7.45,10.37);
    rib(metal,copper,a,1.91,.26,70,91.33,8.06,11);
    for(const [lo,hi] of [[79.1,81.2],[84.58,87.34]])
      for(const u of [-1.5,0,1.5])
        rib(metal,graphite,face,.092,.18,lo,hi,edge(lo)+.1,edge(hi)+.1,u);
    for(const [lo,hi,spacing,color] of [[75.46,78.58,.36,0x71716c],[81.93,84.1,.47,0xb59a80],[87.89,90.1,.46,0xc7b9a7]]) {
      for(let y=lo;y<hi;y+=spacing*(economy?2:1))
        rib(metal,color,face,2*radius(y)*Math.sin(TAU/16)-1.42,.32,y,y+.13,edge(y)+.14);
    }
    if(!economy)for(let j=1;j<10;j++){
      const y=70+j*2.12;
      rib(metal,0x783924,a,1.93,.03,y,y+.045,8.2+(y-70)*2.94/21.33);
    }
  }

  // Faceted outward-tilted cab panes, narrow frames and the white roof cap.
  const sill=CAB_FLOOR+.58, eave=ROOF-2.92;
  band(metal,graphite,90.92,CAB_FLOOR,10.55);
  band(stone,white,CAB_FLOOR,sill,6.5,6.32,12);
  glass.shell(ring(sill,6.31,12),ring(eave,7.64,12),0x38555e,false);
  for(let i=0;i<12;i++)rib(metal,graphite,i*TAU/12,.105,.15,sill,eave,6.32,7.66);
  band(metal,graphite,eave,eave+.25,7.88,7.92,12);
  band(metal,white,eave+.25,eave+1.1,7.96,7.61,12);
  band(metal,0x7b8282,eave+1.1,ROOF-.41,6.36,6.36,12);
  band(metal,white,ROOF-.41,ROOF,6.48,6.38,12);
  if(!economy) {
    for(const y of [CAB_FLOOR+.54,CAB_FLOOR+1.06])
      for(let i=0;i<8;i++)
        rib(metal,0xb7b9b9,(i+.5)*TAU/8,7.74,.055,y,y+.055,9.29);
    for(let i=0;i<8;i++)
      for(const u of [-2.9,-1.45,0,1.45,2.9])
        rib(metal,0xb7b9b9,(i+.5)*TAU/8,.055,.055,CAB_FLOOR,CAB_FLOOR+1.11,9.29,9.29,u);
  }
  for(let i=0;i<12;i++) {
    const a=i*TAU/12;
    rib(metal,graphite,a,.2,.2,ROOF,ROOF+.42,5.72);
    rib(metal,0x838887,a,.078,.078,ROOF+.42,ROOF+1.95+i%4*.4,5.72);
  }
  const beacon=ROOF+5.1;
  band(metal,white,ROOF,beacon,.18,.09,6);
  for(const layer of [stone,metal,glass,rooms])layer.finish();
  function light(night) {
    glass.material.emissiveIntensity=night*.18;
    rooms.material.emissiveIntensity=night*.48;
  }
  light(0);
  return { x,n,cab:CAB_FLOOR+1.66,beacon,exterior,light };
}
