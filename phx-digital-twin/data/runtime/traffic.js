// Keep the tiles, board, map tags and search results on one definition of traffic.
import { oldPosition } from './fidelity.js';
import { harborGroup, landsIn } from './skyharbor.js';
import { soldAs, terminalOf, ticketCodes } from './airlines.js';
import { typeName } from './aircraft-types.js';
import { routeWords } from './routes.js';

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

// True once positions have stopped, which is more than one missed answer or a
// feed that runs late. The page drops an aircraft after a minute of silence.
export function feedOutage(live, now) {
  if (!live.on) return null;
  const seconds=Math.max(0,Math.round(now-(Number.isFinite(live.snapshot) ? live.snapshot : live.lastOk/1000)));
  const stopped=seconds>60 || seconds>15 && (live.fails>1 || live.cached);
  return stopped ? {seconds,cleared:seconds>=60} : null;
}

export function category(a) {
  if (a.live && a.grounded) return 'taxi';
  if (a.phase === 'arr') return 'arr';
  if (a.phase === 'climb' || a.phase === 'tkof') return 'dep';
  if (!a.live && ['taxi','taxiout','push','start','roll'].includes(a.phase)) return 'taxi';
  return 'gate'; // in the live list of all traffic the fourth tile is "Other"
}

// Terminal 3 holds the E and F gates. An aircraft at a stand is where the stand
// is. Otherwise use the terminal the airport lists for the airline.
export function terminalFor(a) {
  const gate = /\b([A-F])\d/.exec(a.live ? a.liveSpot || '' : a.gate?.name || '');
  return gate ? ('EF'.includes(gate[1]) ? 3 : 4) : terminalOf(a.op.code);
}

export function matchesText(a, query) {
  if (!query) return true;
  const place = a.live ? a.liveSpot : a.gate?.displayName ?? a.gate?.name;
  // A short stand code like E9 must not return E90 or a random hex address.
  const stand = /^(?:GATE\s*)?([A-F]\d{1,2}[A-Z]?)$/.exec(query);
  const atStand = stand && String(place || '').toUpperCase().split(/\W+/).includes(stand[1]);
  // Tickets print AA 2053 where the radio callsign is AAL2053, and print it for
  // flights of the regional carriers too. F9 and B6 are both airlines and gates.
  const ticket = /^([A-Z][A-Z0-9]|\d[A-Z])\s*0*(\d{0,4})$/.exec(query);
  if (ticket && ticketCodes.has(ticket[1])) {
    if (atStand) return true;
    if (soldAs(a.op.code).includes(ticket[1]) && a.callsign.replace(/^[A-Z]+0*/, '').startsWith(ticket[2])) return true;
    if (!ticket[2]) return [a.callsign, ...a.op.name.toUpperCase().split(/\W+/)].some(word => word.startsWith(query));
  } else if (stand) {
    // A21N and B38M are aircraft types. No concourse has a gate above 30.
    const above = Number(/\d+/.exec(stand[1])[0]) > 30;
    return !!atStand || a.type === query || (above && String(a.type).startsWith(query));
  }
  const terminal = /^T(?:ERM(?:INAL)?)?\s*([34])$/.exec(query);
  if (terminal) return terminalFor(a) === Number(terminal[1]);
  const ends = [a.route?.from, a.route?.to].filter(Boolean).flatMap(end => [end.city, end.code]);
  const fields = [a.type, typeName(a.type), a.callsign, a.reg, a.op.name, a.op.code, place, place && 'Gate '+place, a.other, ...ends]
    .filter(Boolean).map(value => String(value).toUpperCase());
  const known = word => fields.some(value => value.includes(word)) || (word.length >= 3 && String(a.hex || '').startsWith(word));
  return known(query) || query.split(/\s+/).every(known);
}
const EMERGENCY = {7500:'Unlawful interference', 7600:'Radio failure', 7700:'Emergency'};
export const emergency = code => Object.hasOwn(EMERGENCY,code) ? EMERGENCY[code] : '';

// scope 'phx' holds the flights that use Sky Harbor. A search ignores it, so a
// flight someone types in is found wherever it is.
const ORDER = {arr:0, dep:1, taxi:2, gate:3};
export function trafficView(fleet,query,filter,sort,scope='all') {
  const harbor=scope==='phx' && !query;
  const counts={arr:0,dep:0,taxi:0,gate:0};
  const items=[];
  let total=0;
  for(const a of fleet){
    if(!matchesText(a,query))continue;
    const group=harbor ? harborGroup(a) : category(a);
    if(!group && !emergency(a.sq))continue;
    total++;
    if(group)counts[group]++;
    if(!filter || filter===group)items.push(a);
  }
  // Next landing first, then the latest departure, then the field.
  const away=a=>Math.hypot(a.x,a.n);
  const rank=a=>{
    if(sort==='distance')return [away(a)];
    if(sort==='callsign')return [];
    const group=harborGroup(a);
    return [emergency(a.sq)?0:1, ORDER[group]??4,
      group==='arr' ? a.landing?.seconds ?? 3600+away(a)/100 : group==='dep' || !group ? away(a) : 0];
  };
  const ranks=new Map(items.map(a=>[a,rank(a)]));
  items.sort((a,b)=>{
    const p=ranks.get(a), q=ranks.get(b), i=p.findIndex((v,k)=>v!==q[k]);
    return (i<0 ? 0 : p[i]-q[i])||a.callsign.localeCompare(b.callsign)||a.id-b.id;
  });
  return {items,counts,total};
}

const $=s=>document.querySelector(s);
const assign=(node,value)=>{if(node.textContent!==String(value))node.textContent=value;};
const GROUP_NAMES = {phx:['Arriving','Departing','Taxiing','At gates'], all:['Descending','Climbing','On the ground','Other']};
export function trafficBoard({fleet,isLive,scope,saveScope,selected,phaseOf,altitude,choose,refreshTags}){
  let filter='',query='';
  let invoker=null;
  const panel=$('#traffic'), list=$('#tlist'), search=$('#aircraft-search'), sort=$('#order');
  const btn=$('#tbtn'), reset=$('#clear-search'), tiles=[...panel.querySelectorAll('[data-group]')];
  const switches=[...panel.querySelectorAll('[data-scope]')];
  const rows=new Map();
  // Every simulated aircraft uses Sky Harbor, so the switch is for live traffic.
  const range=()=>isLive()?scope():'phx';
  const groupIn=(a,where)=>where==='phx'&&!query?harborGroup(a):category(a);
  const matches=a=>matchesText(a,query)&&(!filter || groupIn(a,range())===filter);
  function update(){
    const aircraft=fleet(), where=range();
    assign($('#chip-count'),aircraft.length+' aircraft');
    if(panel.classList.contains('closed'))return;
    const {items,counts,total}=trafficView(aircraft,query,filter,sort.value,where);
    $('#scope').hidden=!isLive();
    for(const b of switches)b.setAttribute('aria-pressed',String(b.dataset.scope===where));
    const names=GROUP_NAMES[query&&isLive()?'all':where];
    for(const [i,t] of tiles.entries()){
      const id=t.dataset.group;
      assign($('#n-'+id),counts[id]);
      assign($('#l-'+id),names[i]);
      t.setAttribute('aria-pressed',String(id===filter));
    }
    assign($('#result-count'),query ? items.length+' of '+aircraft.length+' aircraft' :
      items.length+(where==='phx'&&isLive() ? ' Sky Harbor flight' : ' aircraft')+(where==='phx'&&isLive()&&items.length!==1 ? 's' : ''));
    $('#no-flights').hidden=!!items.length;
    if(!items.length)assign($('#no-flights'),!aircraft.length ? 'No aircraft in the current feed.' :
      query||filter&&total ? 'No flights match. Clear the search and filters to see the whole list.' :
      'No Sky Harbor flights in range right now. All traffic shows everything the feed has.');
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
      const alarm=emergency(a.sq);
      const b=row.firstChild, [phase,cls]=alarm ? [alarm+' '+a.sq,'ph-alert'] : phaseOf(a);
      // One Tab stop even for a full afternoon board. Arrow keys traverse flights.
      const index=(active?active===b:i===0)?0:-1;
      if(b.getAttribute('tabindex')!==String(index))b.tabIndex=index;
      const age=a.live ? oldPosition(a.rep.hasAge ? now-a.rep.t : null) : '';
      const place=a.live?a.liveSpot:a.gate&&a.phase!=='taxiout'?'Gate '+(a.gate.displayName ?? a.gate.name):a.rwyEnd?'RWY '+a.rwyEnd.id.replace(/^0/,''):'';
      const position=a.grounded ? (place||'On the ground') : landsIn(a.landing?.seconds).replace('about ','') || altitude(a);
      b.classList.toggle('sel',a===selected());
      const pressed=String(a===selected());
      if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed);
      if(b.classList.contains('old')!==!!age)b.classList.toggle('old',!!age);
      const route=routeWords(a.route);
      const title=[a.callsign,route,a.op.name,typeName(a.type)||a.type,a.reg,age,position].filter(Boolean).join(' · ');
      if(b.title!==title)b.title=title;
      const [call,type,pill,operator,pos]=b.children;
      assign(call,a.callsign);
      assign(type,a.type);
      assign(pill,phase);
      if(pill.className!=='pill '+cls)pill.className='pill '+cls;
      assign(operator,[age,route,a.op.name||a.reg||'Unknown'].filter(Boolean).join(' · '));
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
  for(const b of switches)b.onclick=()=>{saveScope(b.dataset.scope);change();};
  reset.onclick=()=>{clear();search.focus();};
  $('#close-traffic').onclick=()=>open(false);
  return {update,open,matches,clear,isOpen:()=>!panel.classList.contains('closed')};
}
