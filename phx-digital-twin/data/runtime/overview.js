import { standCatalog, everyGate } from './stands.js';
import { coreURL, photoURL, surveyLabel } from './imagery.js';
import { feedCredit } from './feed.js';

// Shared north-up projection. Work in CSS pixels so pointer gestures and labels
// stay consistent across display densities. The plan never depends on WebGL.
export function viewport(w,h,{x=0,n=0,zoom=1}={}) {
  const scale=Math.min(w/5600,h/3200)*zoom;
  return {
    scale,
    screen:(east,north)=>[w/2+(east-x)*scale,h/2-(north-n)*scale],
    world:(u,v)=>[x+(u-w/2)/scale,n-(v-h/2)/scale]
  };
}

function viewSpan(a,b){
  return Math.hypot((b.x-a.x)/5600,(b.n-a.n)/3200)*Math.min(a.zoom,b.zoom);
}

// Geometric zoom keeps the apparent rate stable. Moving the center in
// reciprocal zoom keeps the position under the pointer fixed throughout.
export function planFrame(from,to,elapsed,duration,direct=false) {
  if(elapsed>=duration)return to;
  if(elapsed<=0)return from;
  const t=elapsed/duration;
  const u=direct ? 1-(1-t)**3 : t*t*(3-2*t);
  const ratio=from.zoom/to.zoom,dist=ratio**u;
  const f=Math.abs(ratio-1)<1e-8 ? u : (dist-1)/(ratio-1);
  const x=from.x+(to.x-from.x)*f,n=from.n+(to.n-from.n)*f;
  // Pull back on longer jumps between close-up gate views.
  const pullback=direct ? 1 : 1+4*u*(1-u)*Math.max(0,viewSpan(from,to)-1);
  return {x,n,zoom:Math.max(1,from.zoom/dist/pullback)};
}

export function movePlan(view,w,h,dx,dy,factor=1,u=w/2,v=h/2) {
  const zoom=Math.min(24,Math.max(1,view.zoom*factor));
  if(zoom===1)return {x:0,n:0,zoom};
  const [x,n]=viewport(w,h,view).world(u,v);
  const [east,north]=viewport(w,h,{zoom}).world(u+dx,v+dy);
  return {zoom,x:Math.min(2650,Math.max(-2650,x-east)),n:Math.min(1450,Math.max(-1550,n-north))};
}

// Compile the pavement rings once, outside the gesture/animation hot path.
const pavementPaths=new WeakMap();
function pavementPath(p){
  if(pavementPaths.has(p))return pavementPaths.get(p);
  const path=new Path2D();
  for(const r of p.rings){
    path.moveTo(r[0],r[1]);
    for(let i=2;i<r.length;i+=2)path.lineTo(r[i],r[i+1]);
    path.closePath();
  }
  pavementPaths.set(p,path);
  return path;
}

export function mapPlaces(ap) {
  const gates=standCatalog(everyGate(ap.gates)).filter(g=>/^[A-F]\d+$/.test(g.name)).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
  const places=[{name:'Whole airport',x:0,n:0,zoom:1}];
  for(const [name,letters] of [['Terminal 3','EF'],['Terminal 4','ABCD']]){
    const group=gates.filter(g=>letters.includes(g.name[0]));
    if(!group.length)continue;
    const bounds=[0,1].map(k=>group.map(g=>g.p[k])).map(a=>[Math.min(...a),Math.max(...a)]);
    const [[x0,x1],[n0,n1]]=bounds;
    places.push({name,x:(x0+x1)/2,n:(n0+n1)/2,zoom:Math.min(5600/(x1-x0+240),3200/(n1-n0+240))});
  }
  for(const {ends} of ap.runways){
    const [a,b]=ends;
    places.push({name:'Runway '+a.id+' / '+b.id,x:(a.p[0]+b.p[0])/2,n:(a.p[1]+b.p[1])/2,
      zoom:5600/(Math.abs(a.p[0]-b.p[0])+740)});
  }
  for(const g of gates){
    places.push({name:'Gate '+g.displayName,x:g.p[0],n:g.p[1],zoom:18,gate:g});
  }
  return places;
}

export function mapCanvas(canvas,ap,view={},photo=null) {
  const ctx=canvas.getContext('2d'),w=canvas.clientWidth,h=canvas.clientHeight;
  const dpr=Math.min(devicePixelRatio,2);
  const cw=Math.round(w*dpr),ch=Math.round(h*dpr);
  if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
  const {screen,scale}=viewport(w,h,view);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#0a1b25';ctx.fillRect(0,0,w,h);
  const [left,right,south,north]=ap.meta.plane;
  if(photo){
    ctx.globalAlpha=.73;
    ctx.drawImage(photo,...screen(left,north),(right-left)*scale,(north-south)*scale);
    ctx.globalAlpha=1;
  }
  ctx.save();
  ctx.translate(...screen(0,0));ctx.scale(scale,-scale);
  ctx.globalAlpha=photo ? .34 : 1;
  for(const p of ap.pavements){
    ctx.fillStyle=p.surf===2?'#395462':'#223e4b';
    ctx.fill(pavementPath(p),'evenodd');
  }
  ctx.restore();
  const boxes=[];
  function label(text,x,y,color,size=12,priority=false){
    if(x<0||y<0||x>w||y>h)return;
    ctx.font='600 '+size+'px monospace';
    ctx.textAlign='center';ctx.textBaseline='middle';
    const width=ctx.measureText(text).width+10, height=size+6;
    const box=[x-width/2,y-height/2,x+width/2,y+height/2];
    if(box[0]<0||box[1]<0||box[2]>w||box[3]>h)return;
    if(!priority && boxes.some(([l,t,r,b])=>box[0]<r+2 && box[2]>l-2 && box[1]<b+2 && box[3]>t-2))return;
    boxes.push(box);
    ctx.fillStyle='#04131ee8';ctx.fillRect(box[0],box[1],width,height);
    ctx.fillStyle=color;ctx.fillText(text,x,y);
  }
  for(const {ends,w:width} of ap.runways){
    const [a,b]=ends.map(e=>screen(...e.p));
    ctx.strokeStyle='#c7d7da';ctx.lineWidth=Math.max(3,width*scale);
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
    ctx.strokeStyle='#3b4d54';ctx.lineWidth=1;ctx.setLineDash([7,6]);ctx.stroke();ctx.setLineDash([]);
    // Names stand off the ends. Beside them, departures queue. The parallel pair
    // is 243 m apart, which leaves too little room between names on a small map.
    const aside=Math.max(0,10-122*scale)*(ends[0].id==='07R'?1:-1);
    for(const [i,[u,v]] of [a,b].entries()){
      const [p,q]=i?a:b,length=Math.hypot(u-p,v-q);
      label(ends[i].id,Math.min(w-20,Math.max(20,u+(u-p)/length*28)),v+(v-q)/length*28+aside,'#ffcb6d',12,true);
    }
  }
  for(const g of everyGate(ap.gates)){
    if(!/^[A-F]\d+$/.test(g.name))continue;
    const [u,v]=screen(...g.p);
    ctx.fillStyle='#7af1eb';ctx.beginPath();ctx.arc(u,v,Math.min(4,scale*5+1),0,Math.PI*2);ctx.fill();
  }
  const baseLabelCount=boxes.length;
  return {ctx,w,h,scale,screen,label,resetLabels(){boxes.length=baseLabelCount;}};
}

// Paint the ground once for each view. Later frames of the same view copy it
// back, so moving aircraft cost little on a machine without a graphics card.
export function mapPainter(canvas,ap) {
  const ground=document.createElement('canvas');
  let held=null,last='';
  const paint=(view={},photo=null)=>{
    const key=[view.x,view.n,view.zoom,canvas.clientWidth,canvas.clientHeight,Math.min(devicePixelRatio,2),!!photo].join();
    if(held?.key===key){
      const {ctx}=held;
      ctx.save();ctx.resetTransform();ctx.drawImage(ground,0,0);ctx.restore();
      held.resetLabels();
      return held;
    }
    const map={...mapCanvas(canvas,ap,view,photo),key};
    if(last===key){
      ground.width=canvas.width;ground.height=canvas.height;
      ground.getContext('2d').drawImage(canvas,0,0);
      held=map;
    }
    last=key;
    return map;
  };
  // Gives the memory back while the map is closed.
  paint.release=()=>{held=null;last='';ground.width=ground.height=0;};
  return paint;
}

export async function overview(reason=''){
  const root=document.getElementById('app');
  root.innerHTML=`
    <main id="plan">
      <style>
        #plan{display:grid;height:100%;grid-template-rows:auto minmax(0,1fr) auto}
        #plan header,#plan footer,#plan .map-tools{display:flex;align-items:center;flex-wrap:wrap;gap:8px;justify-content:center}
        #plan header,#plan footer{padding:10px 16px}
        #plan header>div:first-child{margin-right:auto}
        #plan footer{justify-content:space-between}
        #plan button,#plan select{font:600 14px var(--f-body);background:#20363e;border:1px solid #43616c;border-radius:7px;color:var(--fg);min-height:40px;padding:6px 12px;cursor:pointer}
        #plan canvas{width:100%;height:100%;min-width:0;cursor:grab;touch-action:none}
        #plan canvas:active{cursor:grabbing}
        #plan canvas:focus-visible{outline-offset:-3px}
        #plan #map-3d{color:#131719;background:var(--accent)}
        #plan footer{font-size:13px;color:#ccd8df}
        #plan output{font-family:var(--f-mono);font-size:12px}
        #plan #plan-traffic{font-size:13px;color:#ccd8df;margin-top:3px;min-height:17px}
        #plan footer a{color:inherit}
        #plan .map-tools{gap:5px}
        #plan select{width:min(175px,42vw)}
        #plan button:disabled{opacity:.52}
        @media(max-width:770px){
          #plan header,#plan footer{justify-content:center;padding:7px;gap:6px;font-size:12px}
          #plan button,#plan select{padding:4px 9px}
          #plan .map-tools{order:1;width:100%}
          #plan button{min-width:40px}
          #plan select{flex:1;min-width:0}
        }
      </style>
      <header><div><div id="plan-title"><strong>KPHX</strong> · Sky Harbor · 2D plan</div><div id="plan-traffic"></div></div>
        <div class="map-tools">
          <select aria-label="Focus on terminal, runway or gate" disabled></select>
          <button id="map-out" aria-label="Zoom out">−</button><button id="map-in" aria-label="Zoom in">+</button>
          <button id="map-fit">Reset</button>
        </div>
        <button id="map-3d">Open 3D</button>
      </header>
      <canvas tabindex="0" aria-label="North-up airport plan" aria-describedby="plan-hint"></canvas>
      <footer>
        <output>Loading airport geometry…</output>
        <span id="plan-hint">Drag or use arrow keys · Scroll, pinch or use + / − · Home resets</span>
        <span><span id="plan-credit"></span><span id="plan-photo"></span>Not for navigation</span>
      </footer>
    </main>`;
  const $=s=>root.querySelector(s),canvas=$('canvas'),select=$('select');
  if(reason) $('#plan-title').append(' · '+reason);
  $('#map-3d').onclick=()=>{
    const url=new URL(location.href);url.searchParams.delete('plan');location.assign(url);
  };
  const controls=['#map-out','#map-in','#map-fit'].map($);
  for(const b of controls)b.disabled=true;
  let ap;
  try{
    const response=await fetch(coreURL('data/airport.json'),{signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error();
    ap=await response.json();
    if(!ap.meta?.plane||!ap.pavements||!ap.gates||!ap.runways)throw Error();
  } catch {
    $('output').textContent='Airport geometry unavailable.';
    $('#plan-hint').textContent='Check your connection and retry.';
    $('#map-fit').textContent='Retry';$('#map-fit').disabled=false;$('#map-fit').onclick=()=>overview(reason);
    return;
  }
  const places=mapPlaces(ap);
  places.forEach((p,i)=>select.add(new Option(p.name,String(i))));
  const free=new Option('Free view','free');free.disabled=true;select.add(free);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const terminals=places.filter(p=>p.name.startsWith('Terminal'));
  const paint=mapPainter(canvas,ap);
  let view=places[0],photo=null,queued=false,motion=null,flights=null;
  function draw(now){
    queued=false;
    if(!canvas.clientWidth || !canvas.clientHeight)return;
    if(motion){
      const {from,to,start,duration,direct}=motion;
      view=reduced.matches ? to : planFrame(from,to,now-start,duration,direct);
      if(view===to)motion=null;
      else {motion.last=now;repaint();}
    }
    const map=paint(view,photo),{ctx,w,h,scale,screen,label}=map;
    const writeTags=flights?.(map);
    if(view.zoom<3){
      ctx.globalAlpha=Math.min(1,(3-view.zoom)*2);
      for(const p of terminals){
        const name=scale<.115?p.name.replace('Terminal ','T'):p.name;
        label(name,...screen(p.x,p.n),'#b4fffa');
      }
      ctx.globalAlpha=1;
    }
    if(view.gate){
      const [u,v]=screen(...view.gate.p);
      ctx.lineWidth=2;ctx.strokeStyle='#ffcb6d';ctx.beginPath();ctx.arc(u,v,10,0,2*Math.PI);ctx.stroke();
      label(view.name,u,v-22,'#ffcb6d',14,true);
    }
    writeTags?.();
    if(view.zoom>1.4){
      ctx.globalAlpha=Math.min(1,(view.zoom-1.4)*4);
      for(const p of places){
        if(!p.gate||p.gate===view.gate)continue;
        const [u,v]=screen(p.x,p.n);label(p.gate.displayName,u,v-14,'#d5ffff',11);
      }
      ctx.globalAlpha=1;
    }
    label('↑ N',w-33,23,'#fff',14,true);
    const meters=[2000,1000,500,250,100,50,25,10].find(m=>m*scale<=110)||5;
    const length=meters*scale;
    ctx.fillStyle='#05121ee0';ctx.fillRect(12,h-43,length+16,35);
    ctx.fillStyle='#effaff';ctx.fillRect(20,h-17,length,2);
    ctx.fillText(meters+' m',20+length/2,h-28);
    const target=motion?.to||view;
    controls[0].disabled=target.zoom<=1;controls[1].disabled=target.zoom>=24;
    const status=(select.selectedOptions[0]?.textContent||'Free view')+' · '+Number(target.zoom.toFixed(1))+'×';
    if($('output').textContent!==status)$('output').textContent=status;
  }
  function repaint(){
    if(!queued){queued=true;requestAnimationFrame(draw);}
  }
  function navigate(to,direct=false,immediate=false){
    if(immediate||reduced.matches||(to.zoom===view.zoom&&to.x===view.x&&to.n===view.n)){
      motion=null;view=to;
    }else{
      const duration=direct ? 210 : Math.min(1200,360+170*Math.abs(Math.log(to.zoom/view.zoom))+140*viewSpan(view,to));
      // Fast wheel events can arrive more often than paints. Restart easing
      // from the last painted view without repeatedly resetting the clock.
      const start=direct&&motion?.direct ? motion.last : performance.now();
      motion={from:view,to,direct,start,last:start,duration};
    }
    repaint();
  }
  function choose(i){
    select.value=String(i);navigate(places[i]);
  }
  function moveBy(dx,dy,factor,u,v,immediate=false){
    const base=!immediate&&motion?.direct ? motion.to : view;
    const to=movePlan(base,canvas.clientWidth,canvas.clientHeight,dx,dy,factor,u,v);
    select.value=to.zoom===1?'0':'free';
    navigate(to,true,immediate);
  }
  select.onchange=()=>choose(Number(select.value));select.disabled=false;
  controls[2].disabled=false;controls[2].onclick=()=>choose(0);
  controls[0].onclick=()=>moveBy(0,0,1/1.6);controls[1].onclick=()=>moveBy(0,0,1.6);
  const position=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
  canvas.onwheel=e=>{e.preventDefault();moveBy(0,0,Math.exp(-e.deltaY*(e.deltaMode ? .035 : .0015)),...position(e));};
  const pointers=new Map();
  function gesture(){
    const [a,b=a]=pointers.values();
    return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(1,Math.hypot(b[0]-a[0],b[1]-a[1]))];
  }
  canvas.onpointerdown=e=>{
    if(motion){motion=null;select.value=view.zoom===1?'0':'free';repaint();}
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,position(e));
  };
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>pointers.delete(e.pointerId);
  canvas.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const [x,y,d]=gesture();pointers.set(e.pointerId,position(e));
    const [u,v,s]=gesture();moveBy(u-x,v-y,s/d,x,y,true);
  };
  canvas.ondblclick=()=>choose(0);
  canvas.onkeydown=e=>{
    const moves={ArrowUp:[0,48],ArrowDown:[0,-48],ArrowLeft:[48,0],ArrowRight:[-48,0],'+':[0,0,1.6],'=':[0,0,1.6],'-':[0,0,1/1.6]};
    if(e.key==='Home')choose(0);
    else if(Object.hasOwn(moves,e.key))moveBy(...moves[e.key]);
    else return;
    e.preventDefault();
  };
  addEventListener('resize',repaint);
  new ResizeObserver(repaint).observe(canvas);
  const image=new Image();
  image.onload=()=>{
    photo=image;
    $('#plan-photo').textContent='USDA NAIP · '+surveyLabel+' · ';
    repaint();
  };
  const params=new URLSearchParams(location.search);
  if(!params.has('vector'))image.src=photoURL('photo_airfield_4k.webp');
  draw();
  // The plan is of use without its aircraft, so they load after it.
  const say=text=>{const line=$('#plan-traffic');if(line.textContent!==text)line.textContent=text;};
  if(params.get('traffic')==='sim')say('Simulated aircraft are in the 3D view');
  else import('./plan-traffic.js').then(({installPlanTraffic})=>{
    flights=installPlanTraffic({say,repaint,still:()=>reduced.matches,
      describe:list=>canvas.setAttribute('aria-label','North-up airport plan. '+(list||'No aircraft')),
      credit:source=>$('#plan-credit').replaceChildren(feedCredit(source),' · ')});
  }).catch(()=>say('Live aircraft could not load'));
}
