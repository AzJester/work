// Names shown on the 3D model. Everything stands where the airport data has it:
// a gate name in the middle of its pier, a runway name at its threshold.
import { everyGate } from './stands.js';

const middle = values => (Math.min(...values)+Math.max(...values))/2;
const centre = gates => [middle(gates.map(g=>g.p[0])),middle(gates.map(g=>g.p[1]))];

// Gates of one letter stand on one or two piers, more than 110 m apart.
function piers(gates) {
  const groups = [];
  for (const g of gates) {
    const touching = groups.filter(group => group.some(o => Math.hypot(o.p[0]-g.p[0],o.p[1]-g.p[1]) < 110));
    const joined = [g,...touching.flat()];
    groups.splice(0,groups.length,...groups.filter(group => !touching.includes(group)),joined);
  }
  return groups;
}

export function placeNames(airport, tower) {
  const gates = everyGate(airport.gates).filter(g => /^[A-F]\d+$/.test(g.name));
  const names = [];
  for (const [name,letters] of [['Terminal 3','EF'],['Terminal 4','ABCD']]) {
    const [x,n] = centre(gates.filter(g => letters.includes(g.name[0])));
    names.push({name, kind:'terminal', x, n, up:46, near:260, far:9000});
  }
  names.push({name:'Control tower', kind:'tower', x:tower.x, n:tower.n, up:tower.top+8, near:120, far:4200});
  for (const {ends} of airport.runways) for (const e of ends)
    names.push({name:'Runway '+e.id.replace(/^0/,''), kind:'runway', x:e.p[0], n:e.p[1], up:10, near:140, far:7000});
  for (const letter of 'ABCDEF') {
    // B14 appears on both B piers in the airport file. Keep it with B1 to B13.
    let last = 0;
    const numbered = piers(gates.filter(g => g.name[0] === letter))
      .map(pier => ({pier,numbers:pier.map(g => Number(g.name.slice(1))).sort((p,q) => p-q)}))
      .sort((p,q) => p.numbers.at(-1)-q.numbers.at(-1));
    for (const {pier,numbers} of numbered) {
      const [x,n] = centre(pier), first = Math.max(numbers[0],last+1);
      last = numbers.at(-1);
      names.push({name:'Gates '+letter+first+'–'+letter+last, kind:'gates', x, n, up:24, near:70, far:2300});
    }
  }
  return names;
}
