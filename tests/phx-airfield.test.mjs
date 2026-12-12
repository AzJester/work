import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { taxiRouter } from '../phx-digital-twin/data/runtime/taxi-routing.js';
import { airfieldProfile, pavementGeometry, aircraftElevation, groundAttitude, runwaySurvey, approachStations } from '../phx-digital-twin/data/runtime/airfield.js';
import { standCatalog, unmappedStands } from '../phx-digital-twin/data/runtime/stands.js';
import { matchesText } from '../phx-digital-twin/data/runtime/traffic.js';
import { mapPlaces } from '../phx-digital-twin/data/runtime/overview.js';
import { inferStand } from '../phx-digital-twin/data/runtime/fidelity.js';

const ap=JSON.parse(readFileSync(new URL('../phx-digital-twin/data/airport.json',import.meta.url)));
const vertices=ap.graph.v;
const {astar,links}=taxiRouter(ap);
const stands=standCatalog(ap.gates);
const gates=stands.filter(g=>g.type==='gate');
const height=airfieldProfile(ap,1135);
const ends=ap.runways.flatMap(r=>r.ends);

test('split links retain original directional, category and zone provenance',()=>{
  const originals=new Set(links.flatMap(link=>link.sources));
  assert.equal(originals.size,330);
  assert.ok(ap.edges.every(edge=>originals.has(edge)));
  assert.equal([...originals].filter(e=>e.dir==='oneway').length,4);
  assert.equal([...originals].filter(e=>e.z.length).length,90);
  assert.equal(astar(null,1),null);
  assert.equal(astar(0,vertices.length),null);
  assert.equal(astar(11843,11643,()=>true),null);
  assert.deepEqual(astar(8042,8042),[8042]);
  assert.ok(!astar(11843,11643).some((v,i,path)=>v===8042 && path[i+1]===1047));
});

test('all 97 passenger stands route both ways to six ends without reversing S or T',()=>{
  // Check crossings independent of the solver, including duplicate painted lines.
  assert.equal(gates.length,97);
  const directed=vertices.map(()=>new Set());
  ap.graph.e.forEach(([a,b],i)=>{
    if(links[i].forward)directed[a].add(b);
    if(links[i].reverse)directed[b].add(a);
  });
  const crossings=new Set();
  let routes=0;
  for(const g of gates) for(const end of ends){
    for(const [source,dest] of [[g.q,end.entry],[end.entry,g.q]]){
      const path=astar(source,dest);
      assert.ok(path,g.displayName+' / '+end.id);
      assert.equal(path[0],source);
      assert.equal(path.at(-1),dest);
      routes++;
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i];
        assert.ok(directed[a].has(b));
        const [x,n]=vertices[a],[east,north]=vertices[b];
        for(const y of [0,200,400]){
          if((n>y)===(north>y))continue;
          const at=x+(y-n)*(east-x)/(north-n);
          if(Math.abs(at-640)<35){ assert.ok(north<n,'T must go south'); crossings.add('T'); }
          if(Math.abs(at-723)<35){ assert.ok(north>n,'S must go north'); crossings.add('S'); }
        }
      }
    }
  }
  assert.equal(routes,1164);
  assert.equal(crossings.size,2);
});

test('the runway mesh, simulated contact and displaced 08 use one vertical reference',()=>{
  const expected={'08':1111.1,'26':1134.7,'07L':1110.2,'25R':1134,'07R':1111,'25L':1126.3};
  const mesh=new THREE.Mesh(pavementGeometry(THREE,height,-2650,1450,5300,3000));
  mesh.position.z=50;
  mesh.updateMatrixWorld();
  const check=(x,n,msl)=>{
    const y=height(x,n);
    assert.ok(Math.abs(y/.3048+1135-msl)<1e-6);
    const ray=new THREE.Raycaster(new THREE.Vector3(x,10,-n),new THREE.Vector3(0,-1,0));
    const [hit]=ray.intersectObject(mesh);
    // Regression threshold for tessellation error only, not surveyed accuracy.
    assert.ok(Math.abs(hit.point.y-y)<.02);
    for(const live of [true,false])assert.equal(aircraftElevation({grounded:true,x,n,live,alt:0},height),y);
    assert.equal(aircraftElevation({grounded:false,x,n,live:true,alt:70},height),70);
    assert.equal(aircraftElevation({grounded:false,x,n,live:false,alt:15},height),y+15);
  };
  for(const end of ends)check(...end.p,expected[end.id]);
  const a=ends.find(e=>e.id==='08'),b=ends.find(e=>e.id==='26');
  const length=Math.hypot(b.p[0]-a.p[0],b.p[1]-a.p[1]);
  check(...a.p.map((p,i)=>p+(b.p[i]-p)*a.disp/length),1112.5);
  assert.ok(groundAttitude(height,0,-359,Math.PI/2).pitch>0);
  assert.ok(groundAttitude(height,0,-359,-Math.PI/2).pitch<0);
  assert.ok(gates.every(g=>height(...g.p)===0));
  mesh.geometry.dispose();mesh.material.dispose();
});

test('full-resolution imagery shares all vertices with the base surface including cropped tiles',()=>{
  const base=pavementGeometry(THREE,height,-2650,1450,5300,3000);
  const attributes=base.attributes.position;
  for(let r=0;r<5;r++)for(let c=0;c<8;c++){
    const tile=pavementGeometry(THREE,height,-2650+c*662.5,1450-r*662.5,662.5,r===4?350:662.5);
    const p=tile.attributes.position;
    for(let i=0;i<p.count;i++){
      const j=(r*53+Math.floor(i/26))*201+c*25+i%26;
      assert.equal(p.getY(i),attributes.getY(j));
    }
    tile.dispose();
  }
  base.dispose();
});

test('six nominal night equipment inventories preserve absent and unreported A46 separately',()=>{
  assert.equal(runwaySurvey.effective,'2026-11-26');
  for(const [id,centerline,approach,flashers,reil] of [
    ['08',false,'MALSF',3,false],['26',false,null,0,true],
    ['07L',false,'MALSR',5,false],['25R',false,null,0,false],
    ['07R',null,'MALSR',5,null],['25L',null,'MALSR',5,null]
  ]) {
    const e=runwaySurvey.ends[id];
    assert.deepEqual([e.centerline,e.approach,e.reil,e.visual,e.angle],[centerline,approach,reil,'P4L',3]);
    const stations=approachStations(id);
    assert.equal(stations.filter(s=>s.flash).length,flashers);
    assert.equal(stations.flatMap(s=>s.bars).length,approach?9:0);
    if(approach)assert.equal(stations.at(-1).distance,(approach==='MALSR'?2400:1400)*.3048);
  }
});

test('B14 identity agrees across inference, traffic and plan, with no invented D11–18 assignments',()=>{
  assert.equal(new Set(stands.map(g=>g.standId)).size,stands.length);
  const plan=mapPlaces(ap);
  const names=gates.filter(g=>g.name==='B14').map(g=>g.displayName).sort();
  assert.deepEqual(names,['B14 east','B14 west']);
  for(const g of gates){
    assert.ok(vertices[g.q]?.every(Number.isFinite));
    assert.ok(Math.hypot(...vertices[g.q].map((v,i)=>v-g.p[i]))<46);
    assert.ok(Math.abs(Math.hypot(...g.m)-1)<.002);
    assert.equal(inferStand(stands,...g.p,g.h)?.standId,g.standId);
    assert.ok(plan.some(p=>p.gate?.standId===g.standId && p.name==='Gate '+g.displayName));
    if(g.name==='B14'){
      const aircraft={gate:g,op:{}};
      assert.ok(matchesText(aircraft,'B14'));
      assert.ok(matchesText(aircraft,g.displayName.toUpperCase()));
      assert.ok(!matchesText(aircraft,names.find(name=>name!==g.displayName).toUpperCase()));
    }
  }
  assert.deepEqual(unmappedStands(stands),['D11','D12','D13','D14','D15','D16','D17','D18']);
});

test('reusing a route keeps work zones and callers independent',()=>{
  const path=astar(11843,11643);
  const copy=path.slice();
  path.splice(0,2);
  assert.deepEqual(astar(11843,11643),copy);
  assert.equal(astar(11843,11643,()=>true),null);
  assert.deepEqual(astar(11843,11643),copy);
  assert.equal(astar('11843',11643),null);
});
