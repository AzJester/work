import { test, expect as check } from '@playwright/test';

// The machine that runs the deploy has no graphics card. While two of these
// pages draw there, each can go without a new picture for ten seconds, and
// clicks, measured layout and names in the scene wait for the next one. So
// each step here gets this long. It costs nothing when things come sooner.
const PATIENCE = 40_000;
export const expect = check.configure({timeout:PATIENCE});

export function useTwinGraphics() {
  test.use({
    viewport: { width: 760, height: 540 },
    launchOptions: {
      ...(process.env.PHX_CHROMIUM ? { executablePath: process.env.PHX_CHROMIUM } : {}),
      args: ['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage'],
    },
    reducedMotion: 'reduce',
    actionTimeout: PATIENCE,
    ...(process.env.PHX_CHROMIUM ? {video:'off'} : {}),
  });
  test.describe.configure({ timeout: 120_000 });
}

export function twinURL(baseURL, query = 'traffic=sim&eco=1') {
  return new URL('../phx-digital-twin/?' + query, baseURL).href;
}

export async function launchTwin(page, baseURL, query) {
  await page.route(/^https:\/\/(?:fonts\.(?:googleapis|gstatic)\.com|api\.weather\.gov|[^/]*\.supabase\.co)\//, route => route.abort());
  await page.goto(twinURL(baseURL, query), {waitUntil:'domcontentloaded'});
  await expect(page.locator('#gl')).toHaveAttribute('data-rendered','true',{timeout:60_000});
  await expect(page.locator('#loading')).toBeHidden({timeout:60_000});
  // The page can be busy with its first photos for a while.
  await expect.poll(() => page.evaluate(() => !!window.__twin && !!document.querySelector('#gl')?.width),{timeout:60_000}).toBe(true);
}

// Exercise the real startup and first frame. The remaining assertions concern
// DOM focus, feed status and camera coordinates, independent of GPU throughput.
export async function pauseGpuAfterFirstFrame({page}) {
  await page.addInitScript(()=>{
    const rendered=new MutationObserver(()=>{
      const canvas=document.querySelector('#gl[data-rendered="true"]');
      if(!canvas)return;
      rendered.disconnect();
      const gl=canvas.getContext('webgl2');
      if(gl)for(const op of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced'])gl[op]=()=>{};
    });
    rendered.observe(document,{subtree:true,attributes:true,attributeFilter:['data-rendered']});
  });
}

// A computer without a graphics card can take many seconds for each picture.
// After the first one, the page gets another only when the test asks for it.
export async function holdPictures(page) {
  await page.addInitScript(()=>{
    const next=window.requestAnimationFrame.bind(window);
    let waiting=[];
    window.requestAnimationFrame=draw=>document.querySelector('#gl[data-rendered="true"]') ? waiting.push(draw) : next(draw);
    window.__picture=()=>new Promise(done=>next(now=>{
      const due=waiting;
      waiting=[];
      for(const draw of due)draw(now);
      done();
    }));
  });
}

// A live feed for the tests. Each flight is {flight, type, x, n, msl, track, gs, rate}:
// metres east and north of the field, feet above sea level, knots and ft/min.
// Positions advance with the clock, as they do in the real feed, from `since`
// on when a test sets it with a new position.
const GEOID_FT = 98.4;
// Metres per degree at the field. Good to a metre at the gates and about 50 m at 30 km.
const latLon = (x, n) => [33.434277778+n/110912.3, -112.011583333+x/92992.7];
function feedReport(f, seconds) {
  const v = f.ground && !f.gs ? 0 : (f.gs ?? 140)*.514444, a = f.track*Math.PI/180;
  const [lat, lon] = latLon(f.x+Math.sin(a)*v*seconds, f.n+Math.cos(a)*v*seconds);
  return { hex:f.hex, flight:f.flight, r:f.reg ?? '', t:f.type, category:f.category ?? 'A3', type:'adsb_icao', squawk:f.squawk ?? '2231',
    lat, lon, gs:f.gs ?? 140, track:f.track, seen_pos:f.seen ?? .3, seen:f.seen ?? .3,
    ...(f.ground ? {alt_baro:'ground',true_heading:f.track} : {alt_baro:f.msl, alt_geom:f.msl-GEOID_FT+(f.rate ?? 0)*seconds/60, geom_rate:f.rate ?? 0}) };
}
export async function liveFeed(page, baseURL, flights) {
  const url = new URL('/phx-live-fixture',baseURL).href, started = Date.now();
  const feed = { flights:flights.map((f,i) => ({hex:'a1b2'+String(10+i),...f})), lost:false, query:'eco=1&vector=1&feed='+encodeURIComponent(url) };
  await page.route(url, route => feed.lost ? route.fulfill({status:503}) :
    route.fulfill({json:{src:'adsb.fi',now:Date.now(),ac:feed.flights.map(f => feedReport(f,(Date.now()-(f.since ?? started))/1000))}}));
  return feed;
}
