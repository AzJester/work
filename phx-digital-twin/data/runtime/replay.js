// Keep ten minutes of local, two-second display snapshots. Never re-inject into live state.
export function installReplay(ap,snapshot){
  const frames=[], dialog=document.querySelector('#replay'), slider=dialog.querySelector('input');
  const ctx=dialog.querySelector('canvas').getContext('2d'), play=dialog.querySelector('#playback');
  const colors={Recent:'#49e4ac',Predicted:'#ffbb49',Stale:'#ff7777',Simulated:'#b196ef'};
  let review=[],timer;
  function record(){ frames.push(snapshot()); if(frames.length>300) frames.shift(); }
  setInterval(record,2000);
  function draw(){
    const f=review[Number(slider.value)];
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle='#0d222c'; ctx.fillRect(0,0,1240,700);
    ctx.setTransform(.22,0,0,-.22,620,350);
    for(const p of ap.pavements){
      ctx.beginPath();
      for(const r of p.rings){
        ctx.moveTo(r[0],r[1]);
        for(let i=2;i<r.length;i+=2) ctx.lineTo(r[i],r[i+1]);
        ctx.closePath();
      }
      ctx.fillStyle='#233d48';ctx.fill('evenodd');
    }
    for(const r of ap.runways){
      ctx.strokeStyle='#83969d';ctx.lineWidth=r.w;ctx.beginPath();ctx.moveTo(...r.ends[0].p);ctx.lineTo(...r.ends[1].p);ctx.stroke();
    }
    for(const [x,n,h,id,state] of f.tracks){
      ctx.save();ctx.translate(x,n);ctx.scale(1/.22,-1/.22);
      ctx.fillStyle=colors[state]||'#8998a2';ctx.save();ctx.rotate(h*Math.PI/180);
      ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(6,7);ctx.lineTo(0,4);ctx.lineTo(-6,7);ctx.fill();ctx.restore();
      ctx.font='13px monospace';ctx.fillText(id,9,-8);ctx.restore();
    }
    dialog.querySelector('output').textContent=f.source+' · '+new Date(f.time).toISOString().slice(11,19)+'Z · '+f.tracks.length+' aircraft';
  }
  function stop(){clearInterval(timer);timer=null;play.textContent='Play';}
  play.onclick=()=>{
    if(timer) return stop();
    if(slider.value===slider.max) slider.value='0';
    draw(); play.textContent='Pause';
    timer=setInterval(()=>{if(slider.value===slider.max)return stop();slider.stepUp();draw();},500);
  };
  slider.oninput=()=>{stop();draw();};
  dialog.onclose=stop;
  document.querySelector('#return').onclick=()=>dialog.close();
  document.querySelector('#review').onclick=()=>{
    review=frames.concat(snapshot());slider.max=String(review.length-1);slider.value=slider.max;
    dialog.showModal();draw();
  };
}
