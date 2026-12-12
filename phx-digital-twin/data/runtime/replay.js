import {trackKey, transitions, exportReview, describeTrack} from './record.js';
import { mapCanvas } from './overview.js';
import { mst } from './clock.js';
import { plausibleTravel } from './fidelity.js';

// A frozen review reads from the local buffer only. The active simulation and
// ADS-B feed continue to advance, independently of the review controls.
export function replayTime(ms){
  const local=mst(ms).toISOString(),utc=new Date(ms).toISOString();
  return local.slice(0,10)+' · '+local.slice(11,19)+' MST · '+utc.slice(11,19)+'Z';
}

export function replayTracks(frame,selected){
  if(!selected)return frame.tracks;
  return frame.tracks.filter(t=>selected.startsWith('track/')?trackKey(frame,t)===selected:t[3]===selected);
}

const sampleMs=2000,rate=4;
const usable=new Set(['Recent','Predicted','Simulated']);

// Playback uses elapsed recording time, independent of the simulation speed.
// A backgrounded tab can miss captures. Show that break without animating it.
export function replaySpan(a,b){
  const elapsed=b.recordedAt-a.recordedAt;
  return elapsed>0 && elapsed<=sampleMs*1.5 ? elapsed/rate : sampleMs/rate;
}

export function replaySample(a,b,fraction,selected=''){
  if(fraction>=1 && b)return replayTracks(b,selected);
  const current=replayTracks(a,selected);
  if(!b || !(fraction>0) || a.source!==b.source || a.epoch!==b.epoch)return current;
  const elapsed=b.recordedAt-a.recordedAt,dt=b.time-a.time;
  // The fastest simulation runs at 12×. Reject clock jumps and missing samples.
  if(!(elapsed>0 && elapsed<=sampleMs*1.5 && dt>0 && dt<=elapsed*12+250))return current;
  const next=new Map(b.tracks.map(track=>[track[5],track]));
  return current.map(track=>{
    const [x,n,heading,callsign,state,id]=track;
    const end=next.get(id);
    if(id==null || !end || end[3]!==callsign || !usable.has(state) || !usable.has(end[4]))return track;
    const dx=end[0]-x,dn=end[1]-n;
    // A surface reset or a new remote fix must not draw a flight across the field.
    const before=track[6], after=end[6], distance=Math.hypot(dx,dn);
    if(before || after){
      if(!before || !after || before.segment!==after.segment ||
          !plausibleTravel(before,after,dt/1000,distance))return track;
    }else if(distance>20+dt*.03)return track; // Legacy samples lack speed and surface state.
    const turn=((end[2]-heading+540)%360)-180;
    return [x+dx*fraction,n+dn*fraction,(heading+turn*fraction+360)%360,...track.slice(3)];
  });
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
      #replay .replay-alt{white-space:pre-line;font-size:13px;color:#cde9f4;line-height:1.5;margin:8px 0}
      #replay .replay-break{color:var(--accent);font-size:14px;margin:6px 0}
      #replay details{margin-top:10px;color:#d6e5ed;font-size:14px}
      #replay summary{cursor:pointer;padding:6px 0}
      #replay .replay-share{display:flex;gap:12px;align-items:center;margin:8px 0}
      #replay .replay-share button{flex-shrink:0}
      #replay select{min-width:0;max-width:100%}
      #replay .replay-controls button{white-space:nowrap}
      #replay .replay-alt:empty,#replay .replay-break:empty{display:none}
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
    <select aria-label="Filter replay by callsign and track number"></select>`;
  slider.after(controls);
  const prev=$('[data-step="-1"]'),next=$('[data-step="1"]'),filter=$('select');
  prev.after(play);controls.append(exit);
  exit.textContent='Exit replay';canvas.setAttribute('role','img');
  const summary=document.createElement('div'),count=document.createElement('span');
  summary.className='replay-summary';summary.append(out,count);canvas.before(summary);
  const alert=document.createElement('div'),inspector=document.createElement('div');
  alert.className='replay-break';inspector.className='replay-alt';
  const details=document.createElement('details');
  details.innerHTML=`<summary>Coverage and review export</summary>
    <p>5.6 km east to west by 3.1 km north to south. Up to 300 samples, normally every two seconds while visible. The map shows a recorded snapshot. Recording continues in the background.</p>
    <div class="replay-share">Save the reviewed frames and filter to this device. Callsigns and registration numbers are omitted. Positions and times can still identify flights. Share only as permitted.<button type="button" data-export>Save JSON</button></div>`;
  dialog.append(alert,inspector,details);
  const keys=new Map(),legend=document.createElement('div');legend.className='replay-key';
  for(const [state,color] of Object.entries(colors)){
    const key=document.createElement('span');
    key.textContent='● '+state;key.style.color=color;legend.append(key);keys.set(state,key);
  }
  legend.append('↑ North');canvas.after(legend);
  const hint=document.createElement('div');hint.className='replay-kicker';dialog.append(hint);
  // Do not read every frame out loud when playing.
  out.setAttribute('aria-live','off');slider.setAttribute('aria-label','Recorded frame, use arrow keys to step');
  let review=[],timer=null,last=0,offset=0,base=null;
  const capture=()=>({...snapshot(),recordedAt:performance.now()});
  $('[data-export]').onclick=()=>{
    const blob=new Blob([JSON.stringify(exportReview(review,filter.value))],{type:'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='PHX-review-'+Date.now()+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  setInterval(()=>{if(!document.hidden){frames.push(capture());if(frames.length>300)frames.shift();}},sampleMs);

  // Paint pavement, gates and runways once per size. Only the aircraft move.
  const background=document.createElement('canvas');
  function map(){
    const dpr=Math.min(devicePixelRatio,2);
    if(!base || base.w!==canvas.clientWidth || base.h!==canvas.clientHeight || base.dpr!==dpr){
      base={...mapCanvas(canvas,ap),dpr};
      background.width=canvas.width;background.height=canvas.height;
      background.getContext('2d').drawImage(canvas,0,0);
    }else{
      const {ctx}=base;
      ctx.save();ctx.resetTransform();ctx.drawImage(background,0,0);ctx.restore();
      base.resetLabels();
    }
    return base;
  }
  function draw(){
    const index=Number(slider.value),f=review[index];
    if(!dialog.open || !f || !canvas.clientWidth || !canvas.clientHeight)return;
    const {ctx,label,screen,w}=map();
    const to=review[index+1],fraction=to?offset/replaySpan(f,to):0;
    const tracks=replaySample(f,to,fraction,filter.value);
    for(const [x,n,heading,id,state] of tracks){
      const [u,v]=screen(x,n),color=colors[state]||'#8998a2';
      ctx.save();ctx.translate(u,v);ctx.rotate(heading*Math.PI/180);
      ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(5,5);ctx.lineTo(0,2);ctx.lineTo(-5,5);ctx.closePath();
      ctx.strokeStyle='#07151f';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle=color;ctx.fill();ctx.restore();
    }
    for(const [x,n,,id,state] of tracks){
      const [u,v]=screen(x,n);
      label(id,Math.max(42,Math.min(w-42,u)),v<28?v+17:v-17,colors[state]||'#dcebff',11);
    }
    // Text and accessible descriptions always describe the last recorded fix.
    // Refresh these only at a new recording or when the user changes the filter.
    const key=index+'|'+filter.value+'|'+(offset>0);
    if(out.dataset.key===key)return;
    out.dataset.key=key;
    for(const [state,item] of keys)item.hidden=!tracks.some(t=>t[4]===state);
    const descriptions=tracks.map(t=>t[3]+' '+t[4]);
    const title=f.source+' · '+replayTime(f.time);
    const flags=transitions(review[index-1],f,filter.value);
    if(offset && to)flags.push(...transitions(f,to,filter.value));
    if(!f.simulated && f.status)flags.push(f.status+' at capture');
    alert.textContent=flags.join(' · ');
    inspector.textContent=filter.value?describeTrack(replayTracks(f,filter.value)[0]):'';
    out.textContent=title;
    count.textContent=(offset?'After frame ':'Frame ')+(index+1)+' / '+review.length+' · '+(
      filter.value ? (tracks.length===0?'Outside frame':tracks.map(t=>t[4]).join(', ')) : tracks.length+' aircraft');
    canvas.setAttribute('aria-label','North-up replay. '+(descriptions.join(', ')||'No matching aircraft'));
    slider.setAttribute('aria-valuetext',count.textContent+' · '+title);
    prev.disabled=index===0 && !offset;next.disabled=index===review.length-1;
    play.disabled=slider.disabled=review.length<2;
    hint.textContent=review.length<2?'Recording has just started. Choose Latest in a few seconds.':
      '4× recording time · 5.6 × 3.1 km. Movement between valid frames is interpolated. Select a track for its last sample. Latest refreshes the snapshot.';
  }
  function stop(){
    if(timer!==null)cancelAnimationFrame(timer);
    timer=null;play.textContent='Play';
  }
  function seek(index){
    stop();offset=0;slider.value=String(index);draw();
  }
  function refreshGaps(){
    const gaps=review.flatMap((frame,i)=>transitions(review[i-1],frame,filter.value).map(text=>'Frame '+(i+1)+' · '+text));
    slider.title=gaps.join('\n');
    details.querySelector('.replay-alt')?.remove();
    const list=document.createElement('div');list.className='replay-alt';
    list.textContent=gaps.length ? gaps.join('\n') : 'No session changes or capture gaps detected.';
    details.querySelector('summary').after(list);
  }
  function refresh(){
    stop();offset=0;delete out.dataset.key;
    review=frames.concat(capture());
    const ids=new Map();
    for(const frame of review)for(const track of frame.tracks)
      ids.set(trackKey(frame,track),track[3]+' · #'+track[5]+' · '+frame.source);
    const selected=filter.value;
    filter.replaceChildren(new Option('All aircraft',''));
    for(const [id,label] of [...ids].sort((a,b)=>a[1].localeCompare(b[1])))filter.add(new Option(label,id));
    if(ids.has(selected))filter.value=selected;
    slider.max=String(review.length-1);slider.value=slider.max;
    refreshGaps();
    exit.textContent=review.at(-1).simulated?'Back to simulation':'Back to current view';
    draw();
  }
  function animate(now){
    offset+=Math.max(0,now-last);last=now;
    let index=Number(slider.value);
    while(index<review.length-1){
      const span=replaySpan(review[index],review[index+1]);
      if(offset<span)break;
      offset-=span;slider.value=String(++index);
    }
    if(index===review.length-1){offset=0;stop();}
    else timer=requestAnimationFrame(animate);
    draw();
  }
  play.onclick=()=>{
    if(timer!==null)return stop();
    if(slider.value===slider.max)seek(0);
    play.textContent='Pause';last=performance.now();timer=requestAnimationFrame(animate);
  };
  prev.onclick=()=>seek(Number(slider.value)-(offset?0:1));
  next.onclick=()=>seek(Number(slider.value)+1);
  $('[data-latest]').onclick=refresh;
  slider.oninput=()=>seek(slider.value);
  filter.onchange=()=>{stop();offset=0;refreshGaps();draw();};
  document.addEventListener('visibilitychange',()=>{if(document.hidden && timer!==null)stop();});
  dialog.onclose=()=>{
    stop();review=[];filter.replaceChildren();base=null;details.open=false;inspector.textContent=alert.textContent='';
    background.width=background.height=0;
  };
  exit.onclick=()=>dialog.close();
  document.querySelector('#review').onclick=()=>{dialog.showModal();refresh();slider.focus();};
  new ResizeObserver(draw).observe(canvas);
}
