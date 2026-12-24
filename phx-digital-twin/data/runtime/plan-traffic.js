// Live aircraft for the 2D plan. The plan is also what opens when 3D cannot,
// so nothing here may need three.js.
import { FIELD, FT } from '../../adsb.js';
import { mst } from './clock.js';
import { feedAddress, fetchFeed, hostOf, newestReports } from './feed.js';
import { reportAge } from './fidelity.js';
import { fixDecision, livePosition, reconcile } from './live-motion.js';
import { clockText, deviceSettings, usesUSUnits } from './settings.js';
import { feedOutage } from './traffic.js';

// Metres from nose to tail for each size category an aircraft can report.
const LENGTH = {A1:9, A2:17, A3:38, A4:47, A5:65, A6:20, A7:14};
const here = a => Math.abs(a.x) < 2800 && Math.abs(a.n) < 1600;

export function planTraffic(host = 'feed') {
  const fleet = new Map(), live = {on:true, fails:0, cached:false, snapshot:null, lastOk:null};
  function aircraft(now) {
    const list = [];
    for (const [hex,{rep,correction,heading}] of fleet) {
      if (now-rep.t >= 60) { fleet.delete(hex); continue; }
      const p = livePosition(rep,correction,now);
      const feet = Math.round((p.alt+FIELD.elevM)/FT/100)*100;
      const name = rep.flight || rep.reg || hex;
      list.push({name, tag:rep.ground ? name : name+' '+feet.toLocaleString('en-US'), x:p.x, n:p.n,
        heading, ground:rep.ground, moving:!rep.ground || rep.gs > 1.2, length:LENGTH[rep.category] ?? LENGTH.A3});
    }
    return list;
  }
  return {
    aircraft,
    // Both return how long to wait before asking again, in milliseconds.
    take(payload, now, receivedMs) {
      const provider = payload.src || host, age = reportAge(payload,0,receivedMs);
      Object.assign(live,{fails:0, cached:!!payload.relayStale, snapshot:age == null ? null : now-age, lastOk:now*1000});
      for (const r of newestReports(payload,provider,receivedMs,now)) {
        const was = fleet.get(r.hex), decision = fixDecision(was?.rep,was?.suspect,r);
        if (decision === 'ignore') continue;
        if (decision === 'hold') { was.suspect = r; continue; }
        r.segment = (was?.rep.segment ?? 0)+(decision === 'break' ? 1 : 0);
        fleet.set(r.hex,{rep:r, correction:was ? reconcile(was.rep,was.correction,r,now) : null, heading:r.hdg ?? was?.heading ?? null});
      }
      return 2000;
    },
    missed: () => Math.min(15000,3000*++live.fails),
    words(now, wallMs, hour12) {
      if (live.lastOk == null) return live.fails ? 'No live aircraft right now. Trying again' : 'Looking for live aircraft';
      const outage = feedOutage(live,now);
      if (outage) return 'Live positions stopped at '+clockText(mst(wallMs-outage.seconds*1000),hour12,false)+'. Trying again';
      return 'Live, '+(aircraft(now).filter(here).length || 'no')+' aircraft here sending a position';
    }
  };
}

// An airliner from above in a 64 unit square, nose to the north, 49.5 units long.
const SHAPE = 'M32 7c2.5 0 4.2 3.2 4.2 8.2v9.3L56 36.4v5.4l-19.8-5.9v11.6l6.3 4.6v4.4L32 53.6l-10.5 2.9v-4.4l6.3-4.6V35.9L8 41.8v-5.4l19.8-11.9v-9.3C27.8 10.2 29.5 7 32 7z';
let shape = null;

// Draws the shapes and returns a function that writes the tags, so that the
// names on the map can go in between and no shape covers one.
export function drawAircraft({ctx,w,h,scale,screen,label}, list) {
  shape ??= new Path2D(SHAPE);
  const seen = [];
  for (const a of list) {
    const [u,v] = screen(a.x,a.n), size = Math.max(15,a.length*scale);
    if (u < -size || v < -size || u > w+size || v > h+size) continue;
    ctx.save();
    ctx.translate(u,v);
    ctx.fillStyle = a.ground ? '#fff' : '#ffc259';
    ctx.strokeStyle = '#07151f';
    if (a.heading == null) {
      ctx.beginPath();ctx.arc(0,0,4.5,0,2*Math.PI);
      ctx.lineWidth = 3;ctx.stroke();ctx.fill();
    } else {
      const unit = size/49.5;
      ctx.rotate(a.heading*Math.PI/180);ctx.scale(unit,unit);ctx.translate(-32,-31.75);
      ctx.lineWidth = 2.5/unit;ctx.stroke(shape);ctx.fill(shape);
    }
    ctx.restore();
    seen.push({a,u,v:v+size/2+10});
  }
  seen.sort((p,q) => q.a.moving-p.a.moving);
  return () => { for (const {a,u,v} of seen) label(a.tag,u,v,a.ground ? '#fff' : '#ffdf9e',11); };
}

// Asks the feed, keeps the words current and repaints while anything moves.
export function installPlanTraffic({say, describe, credit, repaint, still}) {
  const address = feedAddress(location.search,window.PHX_TWIN_FEED), traffic = planTraffic(hostOf(address));
  const hour12 = deviceSettings(() => localStorage).get('hour12',usesUSUnits(navigator.language));
  const seconds = () => performance.now()/1000;
  let timer = 0, asked = 0, drawn = 0;
  async function poll() {
    clearTimeout(timer);
    const mine = ++asked;
    let wait;
    try {
      const payload = await fetchFeed(address);
      if (mine !== asked) return;
      wait = traffic.take(payload,seconds(),Date.now());
      credit(payload.src || hostOf(address));
    } catch {
      if (mine !== asked) return;
      wait = traffic.missed();
    }
    describe(traffic.aircraft(seconds()).filter(here).map(a => a.name+(a.ground ? ' on the ground' : ' in the air')).join(', '));
    timer = setTimeout(poll,document.hidden ? 15000 : wait);
    repaint();
  }
  document.addEventListener('visibilitychange',() => { if (!document.hidden) poll(); });
  // Ten steps a second look smooth at this scale and leave a slow machine idle.
  setInterval(() => {
    if (document.hidden) return;
    say(traffic.words(seconds(),Date.now(),hour12));
    const list = traffic.aircraft(seconds());
    if (list.length !== drawn || !still() && list.some(a => a.moving)) repaint();
  },100);
  poll();
  return map => {
    const list = traffic.aircraft(seconds());
    drawn = list.length;
    return drawAircraft(map,list);
  };
}
