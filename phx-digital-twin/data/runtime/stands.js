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

// PHX lists these, but our gate geometry has neither verified locations nor
// pushback links. Do not turn the eight illustrative bridges into assignments.
export function unmappedStands(gates) {
  const known = new Set(gates.map(g=>g.name));
  return Array.from({length:8},(_,i)=>'D'+(11+i)).filter(code=>!known.has(code));
}

export function appendUnavailable(group,codes) {
  for (const code of codes) {
    const option=new Option('Gate '+code+' · location unavailable',code);
    option.disabled=true;
    group.append(option);
  }
}
