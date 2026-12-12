// The bake splits at intersections, merges nearby vertices and overlays painted
// lines. Bind each split back to the retained source graph before making arcs.
// An index on the final segments also works with older cached airport.json.
const CELL = 128;
function sourceIndex(ap) {
  const nodes = new Map(ap.nodes.map(node => [node.id, node.p]));
  const bins = new Map();
  for (const edge of ap.edges) {
    const a = nodes.get(edge.a), b = nodes.get(edge.b);
    if (!a || !b) throw Error('Missing source taxi node for ' + edge.n);
    const dx = b[0] - a[0], dn = b[1] - a[1], length = Math.hypot(dx, dn);
    if (!length) continue;
    // The bundled S/T parallel stripes extend to about 24 m from their
    // respective axes. Constrain those too, without blocking crossing lines.
    const radius = edge.dir === 'oneway' ? 29 : 1.5;
    const axis = { edge, a, length, ux: dx / length, un: dn / length, radius };
    const low = i => Math.floor((Math.min(a[i], b[i]) - radius) / CELL);
    const high = i => Math.floor((Math.max(a[i], b[i]) + radius) / CELL);
    for (let x = low(0); x <= high(0); x++)
      for (let n = low(1); n <= high(1); n++) {
        const id = x + ',' + n;
        if (!bins.has(id)) bins.set(id, []);
        bins.get(id).push(axis);
      }
  }
  return (p, q) => {
    const x = (p[0]+q[0])/2, n = (p[1]+q[1])/2;
    const dx = q[0]-p[0], dn = q[1]-p[1], length = Math.hypot(dx,dn);
    const sources = [];
    let forward = true, reverse = true;
    for (const {edge,a,ux,un,radius,length:extent} of bins.get(Math.floor(x/CELL)+','+Math.floor(n/CELL)) || []) {
      const along = (x-a[0])*ux + (n-a[1])*un;
      if (along < 0 || along > extent || Math.abs((n-a[1])*ux-(x-a[0])*un) > radius) continue;
      const dot = dx*ux + dn*un;
      const directed = edge.dir === 'oneway';
      if (Math.abs(dot) < length * (directed ? .65 : .94)) continue;
      sources.push(edge); // keep original endpoints, category, label and zone tags
      if (directed) {
        if (dot < 0) forward = false;
        if (dot > 0) reverse = false;
      }
    }
    return { sources, forward, reverse };
  };
}

export function taxiRouter(ap) {
  const vertices = ap.graph.v;
  const classify = sourceIndex(ap);
  const adjacent = vertices.map(() => []);
  const links = ap.graph.e.map(([a,b,length,parallel,runway]) => {
    const link = classify(vertices[a], vertices[b]);
    // Rounded bake lengths can be shorter than the direct distance.
    const distance = Math.hypot(vertices[a][0]-vertices[b][0],vertices[a][1]-vertices[b][1]);
    const cost = Math.max(length, distance) * (parallel >= 0 ? 30 : runway >= 0 ? 2 : 1);
    if (link.forward) adjacent[a].push([b,cost]);
    if (link.reverse) adjacent[b].push([a,cost]);
    return link;
  });
  // The source graph is immutable for this session. Temporary work zones
  // must always compute their own routes, even at familiar endpoints.
  const cache=new Map();
  function astar(start,end,excluded=null){
    if (excluded) return solve(vertices,adjacent,start,end,excluded);
    if (!Number.isInteger(start) || !Number.isInteger(end) || !vertices[start] || !vertices[end]) return null;
    const key=start*vertices.length+end;
    if(!cache.has(key)){
      if(cache.size>=512)cache.delete(cache.keys().next().value);
      cache.set(key,solve(vertices,adjacent,start,end,null));
    }
    return cache.get(key)?.slice() ?? null;
  }
  return {links,astar};
}

function solve(GV, ADJ, s, t, excluded) {
  if (!Number.isInteger(s) || !Number.isInteger(t) || !GV[s] || !GV[t]) return null;
  if (s === t) return [s];
  const g = new Float64Array(GV.length).fill(Infinity), prev = new Int32Array(GV.length).fill(-1), closed = new Uint8Array(GV.length);
  const heap = [];
  function push(f, v) {
    heap.push([f,v]);
    let i = heap.length-1;
    while (i > 0) {
      const parent = (i-1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent],heap[i]] = [heap[i],heap[parent]];
      i = parent;
    }
  }
  function pop() {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      while (true) {
        const left = 2*i+1, right = left+1;
        let next = i;
        if (left < heap.length && heap[left][0] < heap[next][0]) next = left;
        if (right < heap.length && heap[right][0] < heap[next][0]) next = right;
        if (next === i) break;
        [heap[i],heap[next]] = [heap[next],heap[i]];
        i = next;
      }
    }
    return top;
  }
  const hx = GV[t][0], hn = GV[t][1], h = (v) => Math.hypot(GV[v][0] - hx, GV[v][1] - hn);
  g[s] = 0; push(h(s), s);
  while (heap.length) {
    const [, u] = pop();
    if (closed[u]) continue;
    closed[u] = 1;
    if (u === t) break;
    for (const [v, w] of ADJ[u]) {
      if (excluded && excluded(u,v)) continue;
      const nd = g[u] + w;
      if (nd < g[v]) { g[v] = nd; prev[v] = u; push(nd + h(v), v); }
    }
  }
  if (prev[t] < 0) return null;
  const out = [];
  for (let v = t; v >= 0; v = prev[v]) out.push(v);
  return out.reverse();
}
