// Airport stop order from https://www.skyharbor.com/ground-transportation/phx-sky-train/
// Approximate platform centers in the local grid from June 2025 NAIP roofs
// and building footprints. Validate against a new survey before reusing them.
export const platforms = [
  ['44th Street', 1977, 1407], ['East Economy', 2472, 37],
  ['Terminal 4', 1258, 52], ['Terminal 3', 137, 51],
  ['24th Street', -1938, 105], ['Rental Car Center', -3060, -384]
];

// Identify the two through tracks by exact Overture vertices in travel order.
// Ignore the switches and yard branches for animation. If the dataset changes,
// leave the geometry visible but do not invent a connection across a gap.
const through = [
  [[1908.4,1398.6],[2144.9,1351],[-3011.9,-335],[-3080.3,-401.6]],
  [[-3072.4,-410.5],[-2976.7,-316],[239.2,44.6],[2060.9,1414.3],[1908.1,1413.6]]
];
export function guideways(lines) {
  const unused = new Set(lines.filter(p => p.length >= 4));
  const result = [];
  for (const chain of through) {
    const sections = chain.slice(1).map(([x,n], i) => {
      const [sx,sn] = chain[i];
      return [...unused].find(p => p[0] === sx && p[1] === sn && p.at(-2) === x && p.at(-1) === n);
    });
    if (!sections.every(Boolean)) continue;
    sections.forEach(section => unused.delete(section));
    const points = sections.flatMap((section, i) => i ? section.slice(2) : section);
    result.push({points, service:true});
  }
  return result.concat([...unused].map(points => ({points, service:false})));
}

// Give the cars and beams one grade-limited longitudinal profile. Resampling
// keeps long straight edges from skipping an elevated crossing altogether.
export function railProfile(line, elevation) {
  const path = [];
  for (let i=0; i<line.length; i+=2) {
    const x = line[i], n = line[i+1], p = path.at(-1);
    const count = p ? Math.ceil(Math.hypot(x-p.x,n-p.n)/18) : 1;
    for (let k=1; k<=count; k++) {
      const a = k===count ? x : p.x+(x-p.x)*k/count;
      const b = k===count ? n : p.n+(n-p.n)*k/count;
      path.push({x:a,n:b,y:elevation(a,b)});
    }
  }
  for (const dir of [1,-1]) {
    for (let i=dir===1?1:path.length-2; i>=0 && i<path.length; i+=dir) {
      const a=path[i-dir], b=path[i];
      b.y=Math.max(b.y,a.y-.06*Math.hypot(a.x-b.x,a.n-b.n));
    }
  }
  return path;
}

// Project each estimated platform onto the actual sampled 3D path. Distances
// are measured along the train's arc, not along an unrelated beam polyline.
export function stationStops(path) {
  const stops = platforms.map(([name,x,n]) => ({name,x,n,error:Infinity}));
  let len=0;
  for (let i=1; i<path.length; i++) {
    const a=path[i-1], b=path[i], dx=b.x-a.x, dn=b.n-a.n;
    const span=Math.hypot(dx,dn,b.y-a.y);
    if (!span || (!dx && !dn)) continue;
    for (const stop of stops) {
      const u=Math.max(0,Math.min(1,((stop.x-a.x)*dx+(stop.n-a.n)*dn)/(dx*dx+dn*dn)));
      const error=Math.hypot(a.x+dx*u-stop.x,a.n+dn*u-stop.n);
      if (error<stop.error) Object.assign(stop,{s:len+span*u,error});
    }
    len+=span;
  }
  if (stops.some(stop=>stop.error>25)) return [];
  if (stops[0].s>stops.at(-1).s) stops.reverse();
  if (stops.some(({s},i)=>i && s<=stops[i-1].s+40)) return [];
  // Allow for the two outboard cars at the terminal platforms.
  return stops.map(({s})=>Math.min(len-20,Math.max(20,s)));
}
