import {validSeed} from './scenario.js';

// Deliberately build an allow-listed scenario URL. A private receiver URL,
// authorization parameter or location fragment never travels with a scenario.
export function scenarioLink(location, {seed,flow,start,speed,gateView}) {
  const url = new URL(location);
  url.hash=''; url.search='';
  const p=url.searchParams;
  p.set('traffic','sim');
  p.set('seed',seed);
  p.set('flow',flow);
  p.set('start',Math.round(start));
  p.set('rate',speed);
  p.set('paused','1');
  if(gateView)p.set('view','gates');
  return url.href;
}
export function installReview({state,restart,pause,step}) {
  const byId=id=>document.getElementById(id);
  const dialog=byId('run-panel'), form=byId('run-form'), field=byId('run-seed');
  const message=byId('run-message'), url=byId('run-url');
  const show=(id,value)=>{const el=byId(id); if(el.textContent!==value)el.textContent=value;};
  function update(){
    const s=state();
    show('sim-pause',s.paused?'Resume traffic':'Pause traffic');
    byId('sim-step').disabled=!s.paused;
    if(!dialog.open)return;
    form.hidden=s.live;
    byId('run-live').hidden=!s.live;
    byId('run-freeze').disabled=byId('review').disabled;
    show('run-build',s.build);
    show('run-timing',s.fps ? s.fps.toFixed(1)+' fps' : 'Measuring');
    show('run-feed',s.live?s.status+(s.age==null?' · Unknown snapshot time':s.status.includes(' s')?'':' · '+s.age+' s since snapshot'):'Simulation');
    show('run-health',s.assets);
    show('run-effective',s.live?'Real time':s.paused?'Paused':(s.effective??s.speed).toFixed(2)+'×'+(s.lagging?' · under load':''));
    show('run-drift',s.live?'N/A':s.dropped.toFixed(2)+' s');
    if(!s.live){
      show('run-id','Seed '+s.seed+' · '+s.flow+' · '+s.elapsed.toFixed(2)+' s elapsed');
      url.value=scenarioLink(location.href,s);
    }
  }
  byId('run-open').onclick=()=>{
    field.value=state().seed;
    message.textContent='';
    dialog.showModal(); update();
  };
  byId('run-close').onclick=()=>dialog.close();
  byId('run-freeze').onclick=()=>{dialog.close();byId('review').click();};
  byId('sim-pause').onclick=()=>{pause(!state().paused);update();};
  byId('sim-step').onclick=step;
  form.onsubmit=e=>{
    e.preventDefault();
    const seed=validSeed(field.value);
    if(seed===null){message.textContent='Enter a whole number between 0 and 4294967295.';field.focus();return;}
    restart(seed);
    message.textContent='Reset complete. Traffic is paused. Close to step or resume.';
    update();
  };
  byId('run-copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(url.value);message.textContent='Scenario link copied.';}
    catch{url.select();message.textContent='Copy the selected link with your device’s copy command.';}
  };
  return update;
}
