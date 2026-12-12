import * as THREE from 'three';

// The indices below are offsets from the top-left sample of a DEM patch.
// Perimeter cells always keep every original edge segment. Fan out from
// their opposite corner, so even adjacent patches two levels apart match.
function patchTemplate(size, rows, cols) {
  const indices = [], ranges = [];
  for (const step of [1, 2, 4]) {
    const start = indices.length;
    // A single coarse cell spanning both patch edges cannot use a corner
    // fan. Small remainder strips keep their preceding level instead.
    if (step > 1 && Math.min(rows,cols) < step*2) break;
    for (let y=0; y<rows; y+=step) {
      const v = Math.min(rows,y+step);
      for (let x=0; x<cols; x+=step) {
        const u = Math.min(cols,x+step);
        const a=y*size+x, b=v*size+x, c=v*size+u, d=y*size+u;
        if (step===1 || (x>0 && u<cols && y>0 && v<rows)) {
          indices.push(a,b,d, b,c,d);
          continue;
        }
        const pivot = (y===0 ? v : y)*size + (x===0 ? u : x);
        if (x===0) for (let k=a; k<b; k+=size) indices.push(pivot,k,k+size);
        else if (u===cols) for (let k=c; k>d; k-=size) indices.push(pivot,k,k-size);
        else indices.push(pivot,c,d);
        if (y===0) for (let k=d; k>a; k--) indices.push(pivot,k,k-1);
        else if (v===rows) for (let k=b; k<c; k++) indices.push(pivot,k,k+1);
        else indices.push(pivot,b,c);
      }
    }
    ranges.push({start,count:indices.length-start});
  }
  return {indices,ranges};
}

// Keep shared survey positions, normals, UVs and vertex colors at all levels.
// One static index buffer per patch lets camera motion change only draw ranges.
export function installTerrain(scene,grid,material,size,patch,y,plane=[-2650,2650,-1550,1450]) {
  const [west,east,south,north]=plane;
  const last=size-1, point=new THREE.Vector3(), templates=new Map(), patches=[];
  for (let r=0; r<last; r+=patch) for (let c=0; c<last; c+=patch) {
    const rows=Math.min(last-r,patch), cols=Math.min(last-c,patch);
    const key=rows*size+cols;
    if (!templates.has(key)) templates.set(key,patchTemplate(size,rows,cols));
    const {indices,ranges}=templates.get(key);
    const g=new THREE.BufferGeometry();
    for (const [name,attr] of Object.entries(grid.attributes)) g.setAttribute(name,attr);
    const buffer=new grid.index.array.constructor(indices.length);
    const base=r*size+c;
    for (let i=0; i<buffer.length; i++) buffer[i]=base+indices[i];
    g.setIndex(new THREE.BufferAttribute(buffer,1));
    g.setDrawRange(0,ranges[0].count);
    const bounds=new THREE.Box3();
    for (let j=0;j<=rows;j++) for (let i=0;i<=cols;i++)
      bounds.expandByPoint(point.fromBufferAttribute(g.attributes.position,base+j*size+i));
    g.boundingBox=bounds;
    g.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
    const mesh=new THREE.Mesh(g,material);
    mesh.position.y=y;
    mesh.receiveShadow=y===0;
    scene.add(mesh);
    // The central inner patches meet the sloped airport pavement. Never
    // coarsen them, even when the camera looks down from a high altitude.
    if (y===0 && bounds.min.x<east && bounds.max.x>west &&
        bounds.min.z< -south && bounds.max.z> -north) continue;
    patches.push({g,ranges,bounds:bounds.clone().translate(mesh.position),level:0});
  }
  return (camera,low=false)=>{
    // A narrow Tower lens magnifies distant terrain. Match the detail of
    // a physically closer camera at the normal 31-degree flyover lens.
    const zoom=camera.fov<31 ? Math.tan(31*Math.PI/360)/Math.tan(camera.fov*Math.PI/360) : 1;
    const near=zoom*(low?1600:2400), far=zoom*(low?5200:8500);
    for (let i=0;i<patches.length;i++) {
      const p=patches[i], d=p.bounds.distanceToPoint(camera.position);
      // Overlap the distance bands to prevent flicker at the boundaries.
      const level = d < near*(p.level===0?1.1:1) ? 0
        : d < far*(p.level<2?1.1:1) ? 1 : 2;
      const next=Math.min(level,p.ranges.length-1);
      if (p.level===next) continue;
      p.level=next;
      const range=p.ranges[next];
      p.g.setDrawRange(range.start,range.count);
    }
  };
}
