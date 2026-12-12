// Keep the tiles, board, map tags and search results on one definition of traffic.
import { status } from './fidelity.js';

// Age refers to the source snapshot. Individual fixes can be older.
// Keep the spoken status separate so a ticking clock does not interrupt users.
export function feedHealth(live, connecting, now) {
  if (!live.on) return connecting
    ? {tone:'warn', label:'Sim · Connecting', announcement:'Connecting to ADS-B. Showing simulated traffic.'}
    : {tone:'sim', label:'Simulated ADS-B', announcement:'Showing simulated traffic.'};
  const age=Number.isFinite(live.snapshot) ? Math.max(0,Math.round(now-live.snapshot)) : null;
  const state=live.fails ? 'Feed lost' : live.cached ? 'Cached' : age===null ? 'Time unknown' : age>12 ? 'Delayed' : 'Live ADS-B';
  const time=age===null ? (state==='Time unknown'?'':' · Time unknown') : ' · '+age+' s';
  return {
    tone:state==='Live ADS-B'?'live':'warn',
    label:state+time,
    announcement:state==='Live ADS-B'?'ADS-B feed current.':'ADS-B. '+state+'.'
  };
}

export function category(a) {
  if (a.live && a.grounded) return 'taxi';
  if (a.phase === 'arr') return 'arr';
  if (a.phase === 'climb' || a.phase === 'tkof') return 'dep';
  if (!a.live && ['taxi','taxiout','push','start','roll'].includes(a.phase)) return 'taxi';
  return 'gate'; // fourth tile is "Other air" for live traffic
}

export function matchesText(a, query) {
  if (!query) return true;
  const place = a.live ? a.liveSpot : a.gate?.displayName ?? a.gate?.name;
  // A short stand code like E9 must not return E90 or a random hex address.
  const stand = /^(?:GATE\s*)?([A-F]\d{1,2}[A-Z]?)$/.exec(query);
  if (stand) return String(place || '').toUpperCase().split(/\W+/).includes(stand[1]);
  return [a.type, a.callsign, a.reg, a.op.name, a.op.code, query.length >= 3 && a.hex, place, place && 'Gate '+place]
    .some(value => value && String(value).toUpperCase().includes(query));
}
export function trafficView(fleet,query,filter,sort) {
  const counts={arr:0,dep:0,taxi:0,gate:0};
  const items=[];
  for(const a of fleet){
    if(!matchesText(a,query))continue;
    const group=category(a);
    counts[group]++;
    if(!filter || filter===group)items.push(a);
  }
  const order={arr:0,roll:1,climb:2,tkof:3,lvl:4,taxiout:5,start:6,push:7,taxi:8};
  const rank=a=>sort==='distance'?Math.hypot(a.x,a.n):sort==='callsign'?0:(order[a.phase]??9);
  items.sort((a,b)=>rank(a)-rank(b)||a.callsign.localeCompare(b.callsign)||a.id-b.id);
  return {items,counts};
}

const $=s=>document.querySelector(s);
const assign=(node,value)=>{if(node.textContent!==String(value))node.textContent=value;};
export function trafficBoard({fleet,selected,phaseOf,altitude,choose,refreshTags}){
  let filter='',query='';
  let invoker=null;
  const panel=$('#traffic'), list=$('#tlist'), search=$('#aircraft-search'), sort=$('#order');
  const btn=$('#tbtn'), reset=$('#clear-search'), tiles=[...panel.querySelectorAll('[data-group]')];
  const rows=new Map();
  const matches=a=>matchesText(a,query)&&(!filter || category(a)===filter);
  function update(){
    const aircraft=fleet();
    assign($('#chip-count'),aircraft.length+' aircraft');
    if(panel.classList.contains('closed'))return;
    const {items,counts}=trafficView(aircraft,query,filter,sort.value);
    for(const t of tiles){
      const id=t.dataset.group;
      assign($('#n-'+id),counts[id]);
      t.setAttribute('aria-pressed',String(id===filter));
    }
    assign($('#result-count'),items.length+' of '+aircraft.length+' aircraft');
    $('#no-flights').hidden=!!items.length;
    if(!items.length)assign($('#no-flights'),aircraft.length?'No flights match these filters. Clear the filters to see all aircraft.':'No aircraft in the current feed.');
    reset.hidden=!filter&&!query;
    const keep=new Set(items.map(a=>a.id));
    for(const [id,row] of rows)if(!keep.has(id)){
      if(row.contains(document.activeElement))search.focus({preventScroll:true});
      row.remove(); rows.delete(id);
    }
    const now=performance.now()/1000;
    const active=list.contains(document.activeElement)?document.activeElement:null;
    for(const [i,a] of items.entries()){
      let row=rows.get(a.id);
      if(!row){
        row=document.createElement('li');
        row.innerHTML='<button type="button"><span class="cs"></span><span class="ty"></span><span class="pill"></span><small class="operator"></small><small class="position"></small></button>';
        row.firstChild.onclick=()=>choose(a);
        rows.set(a.id,row);
      }
      const b=row.firstChild, [phase,cls]=phaseOf(a);
      // One Tab stop even for a full afternoon board. Arrow keys traverse flights.
      const index=(active?active===b:i===0)?0:-1;
      if(b.getAttribute('tabindex')!==String(index))b.tabIndex=index;
      const state=!a.live?'Simulated':!a.rep.hasAge?'Unknown':status(now-a.rep.t,a.rep.ground);
      const place=a.live?a.liveSpot:a.gate&&a.phase!=='taxiout'?'Gate '+(a.gate.displayName ?? a.gate.name):a.rwyEnd?'RWY '+a.rwyEnd.id.replace(/^0/,''):'';
      const position=a.grounded?(place||'On ground'):altitude(a);
      b.classList.toggle('sel',a===selected());
      const pressed=String(a===selected());
      if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed);
      if(b.dataset.state!==state)b.dataset.state=state;
      const title=[a.callsign,a.op.name,a.type,a.reg,state,position].filter(Boolean).join(' · ');
      if(b.title!==title)b.title=title;
      const [call,type,pill,operator,pos]=b.children;
      assign(call,a.callsign);
      assign(type,a.type);
      assign(pill,phase);
      if(pill.className!=='pill '+cls)pill.className='pill '+cls;
      assign(operator,(a.live?state+' · ':'')+(a.op.name||a.reg||'Unknown'));
      assign(pos,position);
      if(list.children[i]!==row){
        const focused=b===document.activeElement;
        list.insertBefore(row,list.children[i]||null);
        if(focused)b.focus();
      }
    }
  }
  function change(){
    query=search.value.trim().toUpperCase();
    list.scrollTop=0;
    btn.classList.toggle('filtered',!!(filter||query));
    btn.title=filter||query?'Traffic filters active':'Find an aircraft (/)';
    update(); refreshTags();
  }
  function clear(){
    search.value='';filter='';change();
  }
  function open(on,focus=false){
    const active=document.activeElement;
    if(on&&!panel.contains(active))invoker=active;
    panel.classList.toggle('closed',!on);
    btn.setAttribute('aria-expanded',String(on));
    if(on){
      $('#studio').open=false;
      update();
      if(focus){search.focus({preventScroll:true});search.select();}
    }else{
      if(panel.contains(active)){
        const restore=invoker!==document.body&&invoker?.getClientRects().length&&!invoker.disabled;
        (restore?invoker:btn).focus();
      }
      invoker=null;
      list.replaceChildren();rows.clear();
    }
  }
  for(const t of tiles)t.onclick=()=>{
    filter=filter===t.dataset.group?'':t.dataset.group;
    change();
  };
  search.oninput=change;
  search.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='ArrowDown'&&list.firstChild){e.preventDefault();list.firstChild.firstChild.focus();}
    if(e.key==='Enter'&&list.firstChild){e.preventDefault();list.firstChild.firstChild.click();}
  };
  list.onfocusin=e=>{
    if(!e.target.matches('button'))return;
    const previous=list.querySelector('button[tabindex="0"]');
    if(previous)previous.tabIndex=-1;
    e.target.tabIndex=0;
  };
  list.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||!e.target.matches('button'))return;
    const row=e.target.parentElement;
    const next={ArrowUp:row.previousElementSibling,ArrowDown:row.nextElementSibling,
      Home:list.firstElementChild,End:list.lastElementChild};
    if(!Object.hasOwn(next,e.key))return;
    e.preventDefault();
    if(next[e.key])next[e.key].firstElementChild.focus();
    else if(e.key==='ArrowUp')search.focus();
  };
  sort.onchange=change;
  reset.onclick=()=>{clear();search.focus();};
  $('#close-traffic').onclick=()=>open(false);
  return {update,open,matches,clear,isOpen:()=>!panel.classList.contains('closed')};
}
