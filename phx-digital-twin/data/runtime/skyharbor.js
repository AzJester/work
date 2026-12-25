// Which aircraft in the feed belong to Sky Harbor, and when arrivals land.
// The feed carries neither. Both are worked out from position, height and
// direction, so the page words them as estimates. The limits and the approach
// path were fitted to live traffic on 24 December 2026: 45 minutes with
// landings to the east and 75 to the west. Replayed as if the page had been
// opened at each moment, no arrival was listed as a departure or the reverse.
// Half of the landing times were within 17 seconds to the east and 16 to the
// west, and 95% within 75 and 101.
import { onAirport } from '../../adsb.js';
import { scheduled } from './airlines.js';

const DEG = Math.PI/180;
const apart = (a,b) => Math.abs((a-b+540)%360-180);

export function runwayEnds(airport) {
  return airport.runways.flatMap(({ends}) => ends.map((e,i) => {
    const [x,n] = e.p, [u,v] = ends[1-i].p, length = Math.hypot(u-x,v-n);
    const ux = (u-x)/length, un = (v-n)/length;
    const shift = e.disp || 0;
    return {id:e.id, thr:[x+ux*shift,n+un*shift], ux, un, hdg:(Math.atan2(ux,un)/DEG+360)%360};
  }));
}

// The three runways run east and west within a few degrees of each other.
const linedUp = (r,d) => r.hasTrack && Math.abs(r.n) < 900+d*.06 && r.x*Math.sin(r.track*DEG) < 0 &&
  Math.min(apart(r.track,90),apart(r.track,270)) < 18 && r.alt > d*.022-60 && r.alt < d*.095+300;

// 'arr', 'dep', 'ground' or null. `was` is the answer for the previous report
// of the same aircraft, so a role survives a level segment or a turn away.
export function harborRole(r, op, was = null) {
  const d = Math.hypot(r.x,r.n), h = r.alt, overField = onAirport(r.x,r.n);
  if (r.ground) return overField ? 'ground' : null;
  // Arrivals climb and departures sink at up to 400 ft/min for a moment, so a
  // first label needs a clear climb or descent of 500.
  const climbing = r.hasRate && r.vs > 2.5, sinking = r.hasRate && r.vs < -2.5;
  if (was === 'ground' || was === 'dep') return 'dep';
  // The feed calls a jet airborne late in its takeoff run and in its landing
  // roll. First heard there it can be either, and the next reports tell.
  if (!was && overField && h < 300 && !sinking) return climbing ? 'dep' : null;
  // A helicopter (A7) needs no runway, so being in line with one says nothing.
  if (d < 26000 && !climbing && r.category !== 'A7' && linedUp(r,d)) return 'arr';
  if (was === 'arr') return h < d*.03-150 || h > 2600+d*.1 || (climbing && h > 1500) ? null : 'arr';
  // Private and training flights use half a dozen airports around here. Only
  // a runway or the field itself ties one of them to Sky Harbor.
  if (!scheduled(op.code)) return null;
  const outbound = r.hasTrack && r.x*Math.sin(r.track*DEG)+r.n*Math.cos(r.track*DEG) > 0;
  if (climbing) return h > d*.06-300 && h < 1800+d*.115 && (d < 13000 || outbound) ? 'dep' : null;
  // Level flight away from the field is mostly a pause in a climb.
  return (sinking || (h < 2600 && d < 42000 && !outbound)) && h > d*.045-250 && h < 1800+d*.09 ? 'arr' : null;
}

export function harborGroup(a) {
  if (!a.live) return a.phase === 'arr' ? 'arr' : a.phase === 'climb' || a.phase === 'tkof' ? 'dep' :
    ['taxi','taxiout','push','start','roll'].includes(a.phase) ? 'taxi' : 'gate';
  if (a.role !== 'ground') return a.role ?? null;
  return a.phase === 'stop' && /^Near /.test(a.liveSpot || '') ? 'gate' : 'taxi';
}

// What a camera without orders should show: anything that moves near the field,
// else the closest flight that uses Sky Harbor. `current` was the last subject.
export function worthWatching(fleet, current) {
  const away = a => Math.hypot(a.x,a.n), others = fleet.filter(a => a !== current && a.moving);
  const near = others.filter(a => a.alt < 1100 && away(a) < 8000);
  return near.length ? near : others.filter(harborGroup).sort((a,b) => away(a)-away(b)).slice(0,1);
}

// Over the center line of a runway end, pointing at it, on a normal slope.
const FINAL = 15000;
function onFinal(r, e) {
  const dx = r.x-e.thr[0], dn = r.n-e.thr[1], along = -(dx*e.ux+dn*e.un);
  return r.hasTrack && apart(r.track,e.hdg) < 15 && Math.abs(dx*e.un-dn*e.ux) < 120 &&
    along > -3500 && along < FINAL && r.alt < Math.max(0,along)*.095+300;
}
// Distance and time left to fly to the nearest runway end in use, or to the one
// in front of an aircraft on final: that may be its first landing of the visit.
// An aircraft beside or past the field has a downwind leg, a turn and a final
// still to go.
export function landing(r, inUse, all = []) {
  const ahead = all.filter(e => onFinal(r,e));
  let metres = Infinity;
  for (const e of ahead.length ? ahead : inUse) {
    const dx = r.x-e.thr[0], dn = r.n-e.thr[1];
    const along = -(dx*e.ux+dn*e.un), cross = Math.abs(dx*e.un-dn*e.ux);
    metres = Math.min(metres, cross < 900 && along > -3500 ? Math.max(0,along) :
      along >= FINAL ? Math.hypot(along-FINAL,cross)+FINAL :
      Math.max(0,FINAL-along)*.9+cross*.8+FINAL);
  }
  if (!Number.isFinite(metres)) return null;
  let seconds = 0;
  for (let left = metres; left > 0; left -= 500)
    seconds += Math.min(500,left)/Math.min(Math.max(60,r.gs),62+left*.0018,150);
  return {metres,seconds};
}

export function landsIn(seconds) {
  if (!Number.isFinite(seconds)) return '';
  return seconds < 40 ? 'Landing now' : 'Lands in about '+Math.max(1,Math.round(seconds/60))+' min';
}
