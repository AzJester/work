import { mapCanvas } from './overview.js?v=plan2';
import { mst } from './clock.js';

// A frozen review reads from the local buffer only. The active simulation and
// ADS-B feed continue to advance, independently of the review controls.
export function replayTime(ms){
  const local=mst(ms).toISOString(),utc=new Date(ms).toISOString();
  return local.slice(0,10)+' · '+local.slice(11,19)+' MST · '+utc.slice(11,19)+'Z';
}

export function replayTracks(frame,selected){
  return selected ? frame.tracks.filter(t=>t[3]===selected) : frame.tracks;
}

export function installReplay(ap,snapshot){
  const frames=[],dialog=document.querySelector('#replay'),$=s=>dialog.querySelector(s);
  const canvas=$('canvas'),slider=$('input'),play=$('#playback'),exit=$('#return'),out=$('output');
  const colors={Recent:'#49e4ac',Predicted:'#ffbb49',Stale:'#ff7777',Expired:'#eab0a3',Unknown:'#cbdce2',Simulated:'#b196ef'};
  const controls=document.createElement('div');
  controls.className='replay-controls';
  controls.innerHTML=`
    <style>
      #replay{box-sizing:border-box;max-height:94dvh;overflow:auto;margin:auto}
      #replay canvas{height:clamp(135px,43vh,440px);margin:8px 0}
      #replay .replay-controls,#replay .replay-summary,#replay .replay-key{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:10px}
      #replay .replay-summary,#replay .replay-key{justify-content:space-between;color:#cbdce2;font-size:13px}
      #replay button,#replay select{font:600 14px var(--f-body);background:#20363e;border:1px solid #43616c;border-radius:7px;color:#e7f4ff;padding:8px;min-height:40px;margin:0}
      #replay #playback{background:#ffbe58;color:#0d1720;min-width:64px}
      #replay #return{margin-left:auto}
      #replay button:disabled,#replay input:disabled{opacity:.52;cursor:default}
      #replay input{accent-color:#ffbe58;margin:3px 0;min-height:34px}
      #replay output{font:12px var(--f-mono);color:#fff1cb}
      #replay .replay-key span{white-space:nowrap}
      #replay .replay-kicker{font-size:12px;color:#baced7;margin-top:8px}
      @media(max-width:520px){
        #replay{padding:12px}
        #replay select{width:100%}
        #replay .replay-controls{justify-content:center}
        #replay button{flex:auto}
        #replay canvas{height:clamp(150px,29vh,220px)}
      }
    </style>
    <button type="button" data-step="-1" aria-label="Previous frame" title="Previous frame">‹ Back</button>
    <button type="button" data-step="1" aria-label="Next frame" title="Next frame">Next ›</button>
    <button type="button" data-latest title="Load the latest recorded frame">Latest</button>
    <select aria-label="Filter replay by callsign"></select>`;
  slider.after(controls);
  const prev=$('[data-step="-1"]'),next=$('[data-step="1"]'),filter=$('select');
  prev.after(play);controls.append(exit);
  exit.textContent='Close replay';canvas.setAttribute('role','img');
  const summary=document.createElement('div'),count=document.createElement('span');
  summary.className='replay-summary';summary.append(out,count);canvas.before(summary);
  const keys=new Map(),legend=document.createElement('div');legend.className='replay-key';
  for(const [state,color] of Object.entries(colors)){
    const key=document.createElement('span');
    key.textContent='● '+state;key.style.color=color;legend.append(key);keys.set(state,key);
  }
  legend.append('↑ North');canvas.after(legend);
  const hint=document.createElement('div');hint.className='replay-kicker';dialog.append(hint);
  // Do not read every frame out loud when playing.
  out.setAttribute('aria-live','off');slider.setAttribute('aria-label','Recorded frame, use arrow keys to step');
  let review=[],timer;
  setInterval(()=>{frames.push(snapshot());if(frames.length>300)frames.shift();},2000);
  function draw(){
    const index=Number(slider.value),f=review[index];
    if(!dialog.open || !f || !canvas.clientWidth || !canvas.clientHeight)return;
    const {ctx,label,screen,w}=mapCanvas(canvas,ap);
    const tracks=replayTracks(f,filter.value);
    for(const [state,key] of keys)key.hidden=!tracks.some(t=>t[4]===state);
    const descriptions=[];
    for(const [x,n,heading,id,state] of tracks){
      const [u,v]=screen(x,n),color=colors[state]||'#8998a2';
      ctx.save();ctx.translate(u,v);ctx.rotate(heading*Math.PI/180);
      ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(5,5);ctx.lineTo(0,2);ctx.lineTo(-5,5);ctx.closePath();
      ctx.strokeStyle='#07151f';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle=color;ctx.fill();ctx.restore();
      descriptions.push(id+' '+state);
    }
    for(const [x,n,,id,state] of tracks){
      const [u,v]=screen(x,n);
      label(id,Math.max(42,Math.min(w-42,u)),v<28?v+17:v-17,colors[state]||'#dcebff',11);
    }
    const title=f.source+' · '+replayTime(f.time);
    out.textContent=title;
    count.textContent='Frame '+(index+1)+' / '+review.length+' · '+(
      filter.value ? (tracks.length===0?'Outside frame':tracks.map(t=>t[4]).join(', ')) : tracks.length+' aircraft');
    canvas.setAttribute('aria-label','North-up replay. '+(descriptions.join(', ')||'No matching aircraft'));
    slider.setAttribute('aria-valuetext',count.textContent+' · '+title);
    prev.disabled=index===0;next.disabled=index===review.length-1;
    play.disabled=slider.disabled=review.length<2;
    hint.textContent=review.length<2?'Recording has just started. Choose Latest in a few seconds.':
      'Playback advances two snapshots per second. Latest refreshes the timeline. The 3D scene continues running.';
  }
  function stop(){clearInterval(timer);timer=null;play.textContent='Play';}
  function refresh(){
    stop();
    review=frames.concat(snapshot());
    const ids=new Set();
    for(const frame of review)for(const track of frame.tracks)if(track[3])ids.add(track[3]);
    const selected=filter.value;
    filter.replaceChildren(new Option('All aircraft',''));
    for(const id of [...ids].sort())filter.add(new Option(id,id));
    if(ids.has(selected))filter.value=selected;
    slider.max=String(review.length-1);slider.value=slider.max;draw();
  }
  play.onclick=()=>{
    if(timer)return stop();
    if(slider.value===slider.max)slider.value='0';
    draw();play.textContent='Pause';
    timer=setInterval(()=>{
      slider.stepUp();draw();
      if(slider.value===slider.max)stop();
    },500);
  };
  prev.onclick=()=>{stop();slider.stepDown();draw();};
  next.onclick=()=>{stop();slider.stepUp();draw();};
  $('[data-latest]').onclick=refresh;
  slider.oninput=()=>{stop();draw();};
  filter.onchange=draw;
  dialog.onclose=()=>{stop();review=[];filter.replaceChildren();};
  exit.onclick=()=>dialog.close();
  document.querySelector('#review').onclick=()=>{dialog.showModal();refresh();slider.focus();};
  new ResizeObserver(draw).observe(canvas);
}
