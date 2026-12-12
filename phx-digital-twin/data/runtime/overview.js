// Independently usable without WebGL or a CDN.
export async function overview() {
  const root = document.getElementById('app');
  root.innerHTML = '<main id="plan"><header><strong>KPHX</strong> Phoenix Sky Harbor · 2D overview</header><canvas aria-label="North-up airfield plan"></canvas><footer>Static airport geometry · Traffic off · Not for navigation <button>Retry 3D</button></footer></main>';
  root.querySelector('button').onclick=()=>{const url=new URL(location.href);url.searchParams.delete('plan');location.replace(url);};
  const canvas=root.querySelector('canvas'), ctx=canvas.getContext('2d');
  let ap;
  try { ap=await (await fetch('data/airport.json')).json(); }
  catch { root.querySelector('header').textContent='Airport geometry unavailable. Check your connection and retry.';return; }
  let zoom=1, x=0, y=0;
  function draw(){
    const w=canvas.width=canvas.clientWidth*devicePixelRatio,h=canvas.height=canvas.clientHeight*devicePixelRatio;
    const s=Math.min(w/5600,h/3300)*zoom;
    ctx.setTransform(s,0,0,-s,w/2+x*devicePixelRatio,h/2+y*devicePixelRatio);
    for(const p of ap.pavements){
      ctx.beginPath();
      for(const r of p.rings){ctx.moveTo(r[0],r[1]);for(let i=2;i<r.length;i+=2)ctx.lineTo(r[i],r[i+1]);ctx.closePath();}
      ctx.fillStyle=p.surf===2?'#355159':'#243e48';ctx.fill('evenodd');
    }
    for(const g of ap.gates){ctx.fillStyle='#77cbd0';ctx.fillRect(g.p[0]-6,g.p[1]-6,12,12);}
    for(const r of ap.runways){
      const [a,b]=r.ends;
      ctx.strokeStyle='#cddad8';ctx.lineWidth=r.w;ctx.beginPath();ctx.moveTo(...a.p);ctx.lineTo(...b.p);ctx.stroke();
      for(const end of r.ends){
        ctx.save();ctx.translate(...end.p);ctx.scale(1/s,-1/s);ctx.fillStyle='#ffbf56';ctx.font='bold '+14*devicePixelRatio+'px monospace';ctx.textAlign='center';ctx.fillText(end.id,0,-(r.w*s/2+6*devicePixelRatio));ctx.restore();
      }
    }
  }
  canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(1,Math.min(10,zoom*Math.exp(-e.deltaY*.001)));draw();};
  canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){x+=e.movementX;y+=e.movementY;draw();}};
  canvas.ondblclick=()=>{zoom=1;x=y=0;draw();};
  addEventListener('resize',draw);draw();
}
