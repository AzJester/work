import { temperature } from './settings.js';

// Differentiate current station observations from simulator wind and sky
// overrides even if Phoenix time in the scenario is shifted.
export function sceneWeather({observed, live, mode, flow, matchWind, fahrenheit=false, now=Date.now()}) {
  const age = now-observed?.time;
  const wx = age>=-300000 && age<=5400000 ? observed : null;
  const simulated = !live && !matchWind;
  const direction = Number.isFinite(wx?.direction) && wx.direction>=0 && wx.direction<=360 ? wx.direction : null;
  const bearing = simulated ? flow.windHdg : wx?.knots>0 ? direction : null;
  const sky = mode!=='auto' ? ({clear:'Clear preset',dust:'Dust preset',rain:'Wet preset'})[mode]
    : wx ? 'Station sky' : 'Default sky';
  const wind = simulated ? 'Simulated wind '+flow.windHdg+'°' :
    bearing!=null ? 'Station wind '+Math.round(bearing)+'°' :
    wx?.knots===0 ? 'Station calm' : 'Wind unavailable';
  const station = wx ? [
    'KPHX observed', new Date(wx.time).toISOString().slice(11,16)+'Z',
    Math.floor(Math.max(0,age)/60000)+' min ago', wx.sky,
    wx.temp==null ? '' : temperature(wx.temp,fahrenheit),
    wx.knots==null ? '' : wx.knots===0 ? 'Calm' :
      (direction==null ? 'VRB' : Math.round(direction)+'°')+' '+wx.knots+(wx.gust>0?' G'+wx.gust:'')+' kt',
    wx.visibility==null ? '' : (wx.visibility/1000).toFixed(1)+' km'
  ].filter(Boolean).join(' · ') : 'KPHX observation unavailable';
  return {station, summary:sky+' · '+wind, bearing, simulated};
}

// The same observation in one line for the top strip.
export function stationLine(wx, fahrenheit, now=Date.now()) {
  if (!wx || now-wx.time > 5400000 || now-wx.time < -300000) return '';
  const from = Number.isFinite(wx.direction) ? 'wind '+String(Math.round(wx.direction)).padStart(3,'0')+'°' : 'variable wind';
  const line = [
    wx.temp==null ? '' : temperature(wx.temp,fahrenheit), wx.sky.toLowerCase(),
    wx.knots==null ? '' : wx.knots===0 ? 'calm' : from+' at '+wx.knots+' kt', wx.gust>0 ? 'gusts '+wx.gust : ''
  ].filter(Boolean).join(', ');
  return line.charAt(0).toUpperCase()+line.slice(1);
}

// What-if calculations use the simulator's read-only directional graph. The
// closure belongs to this query only, never to airport data or active aircraft.
const distance = (a,b) => Math.hypot(b[0]-a[0],b[1]-a[1]);
export function intersectsDisk(a,b,{center,radius}) {
  const dx=b[0]-a[0], dn=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((center[0]-a[0])*dx+(center[1]-a[1])*dn)/(dx*dx+dn*dn||1)));
  return Math.hypot(center[0]-a[0]-t*dx,center[1]-a[1]-t*dn)<=radius;
}
export function comparePaths(vertices,astar,origin,destination,fraction) {
  const path=excluded=>{
    const ids=astar(origin,destination,excluded);
    if(!ids?.length)return null;
    const points=ids.map(id=>vertices[id]);
    const len=points.reduce((d,p,i)=>i?d+distance(p,points[i-1]):0,0);
    return {points,len};
  };
  const baseline=path(null);
  if (!baseline || !(fraction>0 && fraction<1)) return {baseline};
  const {points,len}=baseline;
  let left=len*fraction;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],span=distance(a,b);
    if(span && span>=left){
      const center=a.map((v,j)=>v+(b[j]-v)*left/span);
      const disk={center,radius:60};
      return {baseline,disk,scenario:path((u,v)=>intersectsDisk(vertices[u],vertices[v],disk))};
    }
    left-=span;
  }
  return {baseline};
}

function comparisonCanvas(canvas,ap,origin,destination,result) {
  const {baseline,disk,scenario}=result;
  const ctx=canvas.getContext('2d');
  const width=canvas.clientWidth, height=canvas.clientHeight;
  if (!ctx || width<=32 || height<=32) return;
  const ratio=Math.min(devicePixelRatio,2);
  canvas.width=Math.round(width*ratio);
  canvas.height=Math.round(height*ratio);
  ctx.scale(ratio,ratio);
  const world=[origin,destination,...(baseline?.points||[]),...(scenario?.points||[])];
  const bounds=axis=> {
    const coords=world.map(p=>p[axis]);
    return [Math.min(...coords),Math.max(...coords)];
  };
  const [x,X]=bounds(0),[n,N]=bounds(1),s=Math.min((width-32)/(X-x+140),(height-32)/(N-n+140));
  const screen=([a,b])=>[width/2+(a-(x+X)/2)*s,height/2-(b-(n+N)/2)*s];
  ctx.fillStyle='#203b4e';
  for(const pavement of ap.pavements){
    ctx.beginPath();
    for(const ring of pavement.rings){
      ctx.moveTo(...screen(ring));
      for(let i=2;i<ring.length;i+=2)ctx.lineTo(...screen([ring[i],ring[i+1]]));
      ctx.closePath();
    }
    ctx.fill('evenodd');
  }
  ctx.strokeStyle='#87b4cd70';
  ctx.lineWidth=.8;
  ctx.beginPath();
  for (const {t,pts} of ap.lines) {
    if(t!==1 && t!==51)continue;
    ctx.moveTo(...screen(pts));
    for(let j=2;j<pts.length;j+=2)ctx.lineTo(...screen([pts[j],pts[j+1]]));
  }
  ctx.stroke();
  const metres=[500,250,100,50,20,10].find(v=>v*s<width*.22) || 10;
  ctx.fillStyle='#06131eee';ctx.fillRect(4,4,Math.max(48,metres*s+12),31);
  ctx.fillStyle='#d7eaf4';ctx.font='12px system-ui';
  ctx.fillText(metres+' m',10,19);
  ctx.fillRect(10,26,metres*s,1.5);
  const path=(route,color,style,weight)=>{
    if(!route)return;
    ctx.beginPath();
    ctx.strokeStyle=color; ctx.lineWidth=weight; ctx.setLineDash(style);
    for(const p of route.points)ctx.lineTo(...screen(p));
    ctx.stroke();ctx.setLineDash([]);
  };
  path(baseline,'#f7c35d',[7,4],4);
  path(scenario,'#71e7cf',[],2);
  if(disk){
    ctx.beginPath();ctx.arc(...screen(disk.center),disk.radius*s,0,Math.PI*2);
    ctx.strokeStyle='#ff958a';ctx.fillStyle='#f35e4c66';ctx.lineWidth=2;
    ctx.fill();ctx.stroke();
  }
  for(const [p,tag] of [[origin,'A'],[destination,'B']]){
    const [u,v]=screen(p);
    ctx.beginPath();ctx.arc(u,v,10,0,Math.PI*2);ctx.fillStyle='#e8f3ff';ctx.fill();
    ctx.font='bold 13px system-ui';ctx.textAlign='center';ctx.fillStyle='#092033';ctx.fillText(tag,u,v+4);
  }
}

export function installLayers(ap,gates,astar,imagery) {
  const $=id=>document.getElementById(id);
  const dialog=$('layers-dialog'),origin=$('route-origin'),destination=$('route-end'),work=$('route-zone');
  const stands=gates.filter(g=>g.type==='gate' && Number.isInteger(g.q))
    .sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
  const ends=ap.runways.flatMap(r=>r.ends).filter(e=>['08','26','07L','25R'].includes(e.id));
  for(const g of stands)origin.add(new Option(g.displayName || g.name,String(g.q)));
  for(const e of ends)destination.add(new Option(e.id,String(e.entry)));
  origin.selectedIndex=Math.max(0,stands.findIndex(g=>g.name==='C10'));
  destination.selectedIndex=Math.max(0,ends.findIndex(e=>e.id==='26'));
  const vertices=ap.graph.v, canvas=$('route-map');
  let result;
  const draw=()=>{
    if(dialog.open && result)comparisonCanvas(canvas,ap,vertices[+origin.value],vertices[+destination.value],result);
  };
  const refresh=()=>{
    result=comparePaths(vertices,astar,+origin.value,+destination.value,+work.value);
    const describe = path=>path ? Math.round(path.len).toLocaleString('en-US')+' m' : 'No modeled path';
    const {baseline,disk,scenario}=result;
    $('route-before').textContent=describe(baseline);
    $('route-after').textContent=disk ? describe(scenario) : 'Off';
    const delta=scenario ? Math.round(scenario.len-baseline.len) : null;
    $('route-delta').textContent=!baseline ? 'Baseline unavailable' : !disk ? 'Baseline only' :
      !scenario ? 'No alternative' : (delta>0?'+':'')+delta.toLocaleString('en-US')+' m';
    canvas.setAttribute('aria-label','North up, simulated path from '+origin.selectedOptions[0].text+
      ' to entry '+destination.selectedOptions[0].text+'. '+describe(baseline)+
      (disk?' baseline. After the hypothetical closure, '+describe(scenario):' baseline only.'));
    draw();
  };
  for(const field of [origin,destination,work])field.onchange=refresh;
  $('route-clear').onclick=()=>{work.value='0';refresh();};
  $('layers-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{work.value='0';result=null;});
  $('layers-open').onclick=()=>{
    $('active-imagery').textContent=imagery();
    dialog.showModal();
    dialog.scrollTop=0;
    work.value='0.5';
    refresh();
  };
  new ResizeObserver(draw).observe(canvas);
}
