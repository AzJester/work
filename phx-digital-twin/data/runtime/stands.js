// Preserve raw identifiers used by the gate-size and bridge code. Stable
// site keys and human-facing labels must agree in 2D, 3D and traffic search.
export function standCatalog(gates) {
  const groups = new Map();
  for(const g of gates) {
    if(!groups.has(g.name)) groups.set(g.name,[]);
    groups.get(g.name).push(g);
  }
  for(const group of groups.values()) group.sort((a,b)=>a.p[0]-b.p[0] || a.p[1]-b.p[1]);
  return gates.map(g => {
    const group=groups.get(g.name), index=group.indexOf(g);
    const suffix=group.length===1 ? '' : group.length===2 ? ['west','east'][index] : 'site '+(index+1);
    const displayName=suffix ? g.name+' '+suffix : g.name;
    return {...g,displayName,standId:displayName.replaceAll(' ',''),ambiguous:group.length>1};
  });
}

// The southwest concourse of Terminal 4 is newer than the airport file. Stand
// centers, headings and bridges (east and north of the wall end, then of the
// cab) were read from the June 2025 photograph. The number is that of the
// OpenStreetMap gate door where the bridge starts, within 5 m for all eight
// (Overture Maps release 2026-12-16.0). There are no pushback links, so the
// simulator does not park here. Live aircraft are matched to these gates.
export const southwestGates = [
  ['D11',841,-3,90,   [874,15.5,855.8,6.2]],
  ['D13',840,-46,90,  [874,-18,856,-37.5]],
  ['D15',839,-82,64,  [874,-51,852,-70.5]],
  ['D17',866,-100,13, [875,-61,868,-83]],
  ['D18',908,-100,342,[887,-61,897,-86]],
  ['D16',947,-93,312, [908,-61,932,-84]],
  ['D14',945,-51,280, [913.6,-58,932,-50]],
  ['D12',947,-11,270, [913.8,-27,930,-17]]
].map(([name,x,n,h,bridge])=>({name,p:[x,n],h,size:'C',visualOnly:true,bridge}));

export function everyGate(gates) {
  const known = new Set(gates.map(g=>g.name));
  return [...gates,...southwestGates.filter(g=>!known.has(g.name))];
}
