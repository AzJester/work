import { test } from '@playwright/test';
import { expect, holdPictures, launchTwin, liveFeed, useTwinGraphics, pauseGpuAfterFirstFrame, twinURL } from './phx-support.mjs';

useTwinGraphics();
test.use({hasTouch:true,viewport:{width:390,height:650}});

test.beforeEach(pauseGpuAfterFirstFrame);

test('Traffic preserves Follow, restores focus and keeps one result in the Tab order',async({page,baseURL})=>{
  await launchTwin(page,baseURL,'traffic=sim&eco=1&vector=1');
  expect(page.url()).toContain(new URL('../phx-digital-twin/',baseURL).href);
  const traffic=page.locator('#tbtn'), search=page.locator('#aircraft-search');
  const follow=page.locator('#d-follow'), name=page.locator('#d-cs');
  await traffic.tap();
  await expect(search).not.toBeFocused();
  await traffic.tap();
  for(const [width,height] of [[320,568],[840,520]]){
    await page.setViewportSize({width,height});
    await traffic.press('Enter');
    await expect(search).toBeFocused();
    await search.press('ArrowDown');
    const stop=page.locator('#tlist button[tabindex="0"]');
    await expect(stop).toHaveCount(1);
    await expect(stop).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#tlist button').nth(1)).toBeFocused();
    await page.keyboard.press('Enter');
    const selected=await name.textContent();
    // Picking a moving aircraft follows it. The button shows that and turns it off.
    await expect(follow).toHaveAttribute('aria-pressed','true');
    await follow.press('Enter');
    await expect(follow).toHaveAttribute('aria-pressed','false');
    await follow.press('Enter');
    await expect(follow).toHaveAttribute('aria-pressed','true');
    await page.keyboard.press('/');
    await expect(search).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(traffic).toHaveAttribute('aria-expanded','false');
    await expect(follow).toBeFocused();
    await expect(follow).toHaveAttribute('aria-pressed','true');
    await expect(name).toHaveText(selected);
    if(width===320){
      await page.locator('#d-scene').press('Enter');
      await expect(page.locator('#studio>summary')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(page.locator('#d-scene')).toBeFocused();
      await expect(follow).toHaveAttribute('aria-pressed','true');
    }
    await page.locator('#d-close').press('Enter');
  }
});

test('Scene leaves controls visible, camera keys respect focus and dialogs, and zoom has one step',async({page,baseURL})=>{
  await launchTwin(page,baseURL,'traffic=sim&eco=1&vector=1');
  const scene=page.locator('#studio>summary'), canvas=page.locator('#gl');
  for(const [width,height] of [[320,568],[375,667],[390,844],[1024,650]]){
    await page.setViewportSize({width,height});
    await scene.press('Enter');
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('#cinema')).toBeFocused();
    await expect(page.locator('#studio')).not.toHaveAttribute('open','');
    expect(await page.evaluate(()=>{
      const el=document.activeElement,r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    })).toBe(true);
  }
  await page.setViewportSize({width:390,height:680});
  await page.locator('#mode-sim').press('c');
  await expect(page.locator('#film')).toBeHidden();
  await canvas.press('/');
  await page.keyboard.type('ch/');
  await expect(page.locator('#aircraft-search')).toHaveValue('ch/');
  await page.keyboard.press('Escape');
  await canvas.press('c');
  await page.keyboard.press('Escape');
  await expect(canvas).toBeFocused();
  await scene.press('Enter');
  await page.locator('#advanced>summary').press('Enter');
  await page.locator('#move-camera').press('Enter');
  await expect(page.locator('#camera-pad')).toBeVisible();
  await page.keyboard.press('/');
  await expect(page.locator('#traffic')).toBeHidden();
  await page.locator('#pad-pan').press('Enter');
  const aim=()=>page.evaluate(()=>window.__twin.controls.target.toArray());
  const before=await aim();
  await page.locator('[data-direction="left"]').tap();
  await expect.poll(aim).not.toEqual(before);
  await page.keyboard.press('Escape');
  await expect(scene).toBeFocused();
  const beforePan=await aim();
  await canvas.press('Shift+ArrowRight');
  await expect.poll(aim).not.toEqual(beforePan);
  const distance=()=>page.evaluate(()=>window.__twin.controls.getDistance());
  const zoom=page.locator('#zin');
  for(const activate of [()=>zoom.evaluate(b=>b.click()),()=>zoom.press('Enter'),()=>zoom.tap()]){
    const start=await distance();
    await activate();
    // A double activation would move to 49% of the starting distance.
    await expect.poll(async()=>(await distance())/start).toBeCloseTo(.7,2);
  }
});

test('Cinema and main view agree through delayed traffic, an outage and recovery',async({page,baseURL})=>{
  const feed=new URL('/phx-fixture',baseURL).href;
  let state='delayed';
  await page.route(feed,route=>state==='lost'?route.fulfill({status:503}):
    route.fulfill({json:{ac:[],src:'adsb.fi',now:Date.now()-(state==='delayed'?20_000:0)}}));
  await launchTwin(page,baseURL,'eco=1&vector=1&feed='+encodeURIComponent(feed));
  await page.locator('#cinema').press('Enter');
  const status=page.locator('#film-health');
  await expect(status).toBeVisible();
  await expect(status).toContainText('Delayed');
  state='lost';
  await expect(status).toContainText('Feed lost');
  await expect(page.locator('#source')).not.toContainText('Live');
  await expect(page.locator('#feed-status')).toContainText('Feed lost');
  state='current';
  await expect(status).toContainText('Live ADS-B');
  await page.keyboard.press('Escape');
  await expect(page.locator('#chip-mode')).toContainText('Live ADS-B');
  await expect(page.locator('#cinema')).toBeFocused();
});

test('Flyover survives a tap and Orbit circles, pauses, zooms and hands off on drag',async({page,baseURL})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.emulateMedia({reducedMotion:'reduce'});
  await launchTwin(page,baseURL,'traffic=sim&eco=1&paused=1&vector=1&seed=11573');
  const play=page.locator('#pause-tour'),tour=page.locator('[data-cam=tour]');
  const orbit=page.locator('[data-cam=orbit]');
  const eye=()=>page.evaluate(()=>__twin.camera.position.toArray());
  const angle=()=>page.evaluate(()=>__twin.controls.getAzimuthalAngle());
  const aim=()=>page.evaluate(()=>__twin.controls.target.toArray());
  const frames=()=>page.evaluate(async()=>{
    for(let i=0;i<5;i++)await new Promise(done=>requestAnimationFrame(done));
  });
  // Reduced motion pauses the initial tour. An explicit camera command works
  // even while the simulation clock is paused.
  await expect(play).toHaveAccessibleName('Resume flyover');
  await play.press('Enter');
  await page.touchscreen.tap(173,244);
  await expect(tour).toHaveAttribute('aria-pressed','true');
  await expect(play).toHaveAccessibleName('Pause flyover');
  const start=await eye();
  await expect.poll(eye).not.toEqual(start);
  await orbit.press('Enter');
  await expect(play).toHaveAccessibleName('Pause orbit');
  const center=await aim();
  const first=await angle();
  await expect.poll(async()=>Math.abs(await angle()-first)).toBeGreaterThan(.003);
  expect(await aim()).toEqual(center);
  await play.tap();
  await expect(play).toHaveAccessibleName('Resume orbit');
  const paused=await eye();
  await frames();
  expect(Math.hypot(...(await eye()).map((v,i)=>v-paused[i]))).toBeLessThan(.00001);
  await play.tap();
  await page.mouse.click(170,244);
  await page.locator('#zin').press('Enter');
  await expect(play).toHaveAccessibleName('Pause orbit');
  const before=await angle();
  await expect.poll(async()=>Math.abs(await angle()-before)).toBeGreaterThan(.002);
  await page.mouse.move(155,240);
  await page.mouse.down();
  await page.mouse.move(227,240,{steps:4});
  await page.mouse.up();
  await expect(play).toHaveAccessibleName('Resume orbit');
  expect(Math.abs(await angle()-before)).toBeGreaterThan(.1);
  await page.locator('#places').selectOption('t4');
  const target=await aim();
  await orbit.tap();
  await expect(play).toHaveAccessibleName('Pause orbit');
  expect(await aim()).toEqual(target);
  expect(await page.evaluate(()=>__twin.reviewState().elapsed)).toBe(0);
  expect(errors).toEqual([]);
});

// Arrivals to runway 26 and 25L, one departure, one aircraft at a gate, and three that have nothing to do with Sky Harbor.
const FLIGHTS=[
  {flight:'SWA1180',type:'B38M',x:7400,n:726,msl:2280,track:270,gs:140,rate:-740},
  {flight:'AAL2053',type:'A321',x:31000,n:4000,msl:7600,track:262,gs:240,rate:-900},
  {flight:'DAL88',type:'B739',x:-9000,n:2500,msl:5200,track:285,gs:250,rate:2100},
  {flight:'AFR68',type:'B772',x:1571,n:19,track:90,gs:0,ground:true},
  {flight:'UAL1416',type:'B39M',x:24000,n:-20000,msl:35000,track:97,gs:460,rate:0},
  {flight:'N172SP',type:'C172',category:'A1',x:-20000,n:18000,msl:4200,track:200,gs:95,rate:0},
  {flight:'EJA410',type:'C68A',category:'A2',x:9000,n:21000,msl:5200,track:170,gs:210,rate:1500},
];
// Does the camera look at the place that the address names?
const atAddress=page=>page.evaluate(()=>{
  const [x,n,height]=new URL(location.href).searchParams.get('at').split('_').slice(3).map(Number), aim=window.__twin.controls.target;
  return Math.max(Math.abs(aim.x-x),Math.abs(aim.y-height),Math.abs(aim.z+n))<2;
});
test.describe('on a desktop',()=>{
  test.use({hasTouch:false,viewport:{width:1366,height:768}});

  test('Traffic opens on Sky Harbor flights and a picked flight stays in view',async({page,baseURL})=>{
    const feed=await liveFeed(page,baseURL,FLIGHTS);
    await launchTwin(page,baseURL,feed.query);
    await page.locator('#tbtn').click();
    const rows=page.locator('#tlist button'), names=page.locator('#tlist .cs');
    await expect(names).toHaveText(['SWA1180','AAL2053','DAL88','AFR68']);
    await expect(rows.first()).toContainText('Lands in');
    // Ordinary reports carry no warning. The old wording marked four rows in five.
    await expect(page.locator('#tlist')).not.toContainText(/Recent|Predicted|Stale/);
    await page.locator('[data-scope=all]').click();
    await expect(rows).toHaveCount(7);
    await page.locator('[data-scope=phx]').click();
    await expect(rows).toHaveCount(4);

    // Typed the way a ticket prints it.
    const search=page.locator('#aircraft-search');
    await search.fill('aa 2053');
    await expect(names).toHaveText(['AAL2053']);
    await search.press('Enter');
    await expect(page.locator('#d-cs')).toHaveText('AAL2053');
    await expect(page.locator('#d-follow')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('#d-lead')).toHaveText(/Lands in about \d+ min/);
    await expect(page.locator('#d-op')).toHaveText('American Airlines');
    const inView=()=>page.evaluate(()=>{
      const {SIM,camera}=window.__twin, ac=SIM.ac.find(a=>a.callsign==='AAL2053'), p=ac.obj.position.clone().project(camera);
      return Math.abs(p.x)<.5 && Math.abs(p.y)<.5 && p.z<1;
    });
    await expect.poll(inView).toBe(true);
    // At 240 knots an aircraft that is not followed leaves the frame in seconds.
    await page.waitForTimeout(5000);
    expect(await inView()).toBe(true);

    // A flight outside the Sky Harbor list is still found by typing it.
    await search.fill('n172');
    await expect(names).toHaveText(['N172SP']);
    // A parked aircraft is centered. There is nothing to follow.
    await search.fill('af68');
    await search.press('Enter');
    await expect(page.locator('#d-op')).toHaveText('Air France');
    await expect(page.locator('#d-lead')).toHaveText(/^Parked near C11/);
    await expect(page.locator('#d-age')).toHaveText(/^\d+\.\d s$/);
    // Heard last 35 seconds ago.
    feed.flights=feed.flights.filter(f=>f.flight!=='AFR68');
    await page.evaluate(()=>{window.__twin.SIM.ac.find(a=>a.callsign==='AFR68').rep.t-=35;});
    await expect(page.locator('#d-age')).toHaveText(/^\d+ s, may have moved$/);
    await expect(rows.first()).toContainText('Old position');
  });

  test('the last seconds of a landing read as normal, and a height under the ground is named',async({page,baseURL})=>{
    // On final first. Heard only on the runway, it could just as well take off.
    const feed=await liveFeed(page,baseURL,[
      FLIGHTS[0],
      {flight:'DAL791',type:'A21N',x:6000,n:-603,msl:1874,track:270,gs:125,rate:-700},
      {flight:'N172SP',type:'C172',category:'A1',x:2500,n:-1500,msl:800,track:200,gs:95,rate:0},
    ]);
    await launchTwin(page,baseURL,feed.query);
    await page.locator('#tbtn').click();
    const search=page.locator('#aircraft-search'), age=page.locator('#d-age');
    await search.fill('dl 791');
    await search.press('Enter');
    await expect(page.locator('#d-far')).toHaveText(/ mi to go$/);
    // The west runway ends lie 24 ft under the official elevation of the airport.
    Object.assign(feed.flights[1],{x:930,msl:1131,rate:-60,since:Date.now()});
    await expect(page.locator('#d-far')).toHaveText('');
    await expect(page.locator('#d-lead')).toHaveText('Landing now');
    await expect(age).toHaveText(/^\d+\.\d s$/);
    await search.fill('n172');
    await search.press('Enter');
    await expect(age).toHaveText(/^\d+\.\d s · Reported below ground level$/);
  });

  test('a flight that takes off as the page opens is a departure, never an arrival',async({page,baseURL})=>{
    // In its takeoff run the feed calls it airborne, and it does not climb yet.
    const feed=await liveFeed(page,baseURL,[FLIGHTS[0],{flight:'AAL610',type:'A321',x:900,n:-603,msl:1135,track:270,gs:140,rate:0}]);
    await launchTwin(page,baseURL,feed.query);
    await page.locator('#tbtn').click();
    const row=page.locator('#tlist button').filter({hasText:'AAL610'}), arriving=page.locator('#n-arr');
    await expect(page.locator('#chip-count')).toHaveText('2 aircraft');
    await expect(arriving).toHaveText('1');
    await expect(row).toHaveCount(0);
    Object.assign(feed.flights[1],{x:200,msl:1300,rate:1900,since:Date.now()});
    await expect(row).toContainText('Departing');
    await expect(arriving).toHaveText('1');
  });

  // As if this many more seconds had passed since the last report.
  const age=(page,seconds)=>page.evaluate(s=>{
    const {LIVE,SIM}=window.__twin;
    LIVE.snapshot-=s;
    for(const a of SIM.ac)a.rep.t-=s;
  },seconds);
  // The outage banner covers nothing below it, also in a window half a screen
  // wide. The cards beside it are measured again with the next picture.
  const clearOf=async(page,...panels)=>{
    for(const width of [930,960,1024,1366]){
      await page.setViewportSize({width,height:768});
      await expect.poll(async()=>{
        const {y,height}=await page.locator('#outage').boundingBox(), tops=[];
        for(const id of panels)tops.push((await page.locator(id).boundingBox()).y);
        return Math.min(...tops)-y-height;
      },{message:width+' px wide'}).toBeGreaterThan(5);
    }
  };

  test('a lost feed is explained, offers simulated traffic and lets go of a followed flight',async({page,baseURL})=>{
    const feed=await liveFeed(page,baseURL,FLIGHTS), banner=page.locator('#outage');
    await launchTwin(page,baseURL,feed.query);
    await page.locator('#tbtn').click();
    await page.locator('#aircraft-search').fill('aa2053');
    await page.locator('#aircraft-search').press('Enter');
    await expect(page.locator('#d-follow')).toHaveAttribute('aria-pressed','true');
    await expect(banner).toBeHidden();

    feed.lost=true;
    await expect(page.locator('#chip-mode')).toContainText('Feed lost');
    await age(page,25);
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Live positions have stopped');
    await expect(banner).toContainText(/last arrived at \d+:\d\d/);
    await clearOf(page,'#traffic','#detail');
    feed.lost=false;
    await expect(banner).toBeHidden();

    feed.lost=true;
    await expect(page.locator('#chip-mode')).toContainText('Feed lost');
    await age(page,70);
    await expect(page.locator('#detail')).toBeHidden();
    await expect(page.locator('#notice')).toContainText('AAL2053');
    // The view was 31 km out, over nothing in particular.
    await expect.poll(()=>page.evaluate(()=>{
      const {x,z}=window.__twin.controls.target;
      return Math.hypot(x,z);
    })).toBeLessThan(500);
    // It comes back two seconds after positions stop again.
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('leave the map after a minute');
    await clearOf(page,'#traffic');
    await banner.getByRole('button',{name:'Show simulated traffic'}).click();
    await expect(banner).toBeHidden();
    await expect(page.locator('#mode-sim')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('#feed-note')).toContainText('Select Live ADS-B');
    expect(await page.evaluate(()=>window.__twin.SIM.ac.length)).toBeGreaterThan(20);
  });

  test('the outage banner covers nothing when neither the weather nor a runway is known either',async({page,baseURL})=>{
    // The card beside the banner is lower without that line, and Traffic starts below the card.
    const feed=await liveFeed(page,baseURL,[]), banner=page.locator('#outage');
    await launchTwin(page,baseURL,feed.query);
    await page.locator('#tbtn').click();
    feed.lost=true;
    await expect(page.locator('#chip-mode')).toContainText('Feed lost');
    await age(page,70);
    await expect(banner).toContainText('leave the map after a minute');
    await expect(banner).toBeVisible();
    await clearOf(page,'#traffic');
  });

  test('what a visitor reads does not wait for the picture',async({page,baseURL})=>{
    // The next picture never comes.
    await holdPictures(page);
    await page.route(/\/data\/routes\.json/,route=>route.fulfill({json:{built:'2026-12-01',
      airports:[['SAT','San Antonio',29.53,-98.47]],routes:{AAL2053:[0,-1]}}}));
    const feed=await liveFeed(page,baseURL,FLIGHTS), clock=page.locator('#clk');
    await launchTwin(page,baseURL,feed.query+'&flight=AAL2053');
    const time=await clock.textContent();
    await expect(page.locator('#d-lead')).toHaveText(/^Lands in about \d+ min$/);
    await expect(page.locator('#d-far')).toHaveText(/ mi to go$/);
    await expect(page.locator('#d-route')).toContainText('San Antonio');
    await expect(clock).not.toHaveText(time);
    await expect.poll(()=>new URL(page.url()).searchParams.get('cam')).toBe('follow');
    feed.lost=true;
    await expect(page.locator('#chip-mode')).toContainText('Feed lost');
  });

  test('on a slow computer a camera move ends after a few pictures, and one stall does not make it jump',async({page,baseURL})=>{
    await holdPictures(page);
    await launchTwin(page,baseURL,'traffic=sim&eco=1&vector=1');
    const picture=async()=>{
      await page.waitForTimeout(1400);
      await page.evaluate(()=>window.__picture());
      return page.evaluate(()=>window.__twin.camera.position.toArray());
    };
    const [x,y,z]=await page.evaluate(()=>window.__twin.camera.position.toArray());
    await page.locator('#places').selectOption('t4');
    await expect.poll(()=>new URL(page.url()).searchParams.get('at')).toBeTruthy();
    // The first late picture only starts the move.
    const [east,north,up]=await page.evaluate(()=>new URL(location.href).searchParams.get('at').split('_').map(Number));
    const [x1,y1,z1]=await picture();
    expect(Math.hypot(x1-x,y1-y,z1-z)).toBeLessThan(.3*Math.hypot(east-x,up-y,-north-z));
    expect(await atAddress(page)).toBe(false);
    await picture();
    await picture();
    expect(await atAddress(page)).toBe(true);
  });

  test('the bottom bar covers neither Scene nor the zoom buttons, also in a wider font',async({page,baseURL})=>{
    // Where a network blocks the web fonts, the machine's own font can be 30%
    // wider. A font from this site, spaced out to that width, is the same everywhere.
    await page.route(/^https:\/\/fonts\./,route=>route.abort());
    await launchTwin(page,baseURL,'traffic=sim&eco=1&vector=1');
    await page.addStyleTag({content:`@font-face{font-family:Wide;src:url(${new URL('../assets/fonts/public-sans/public-sans-600.woff2',baseURL)})}
      :root{--f-body:Wide} #bar *,#studio>summary{letter-spacing:.127em}`});
    expect(await page.evaluate(async()=>(await document.fonts.load('600 13px Wide')).length)).toBe(1);
    await expect(page.locator('#pause-tour')).toBeVisible();
    for(const width of [880,920,921,960,1000,1001,1060,1061,1100,1160,1161,1280,1366]){
      await page.setViewportSize({width,height:700});
      await expect.poll(()=>page.evaluate(()=>{
        const [scene,bar,zoom]=['#studio','#bar','#zoom'].map(id=>document.querySelector(id).getBoundingClientRect());
        return Math.min(bar.left-scene.right,zoom.left-bar.right);
      }),{message:width+' px wide'}).toBeGreaterThan(0);
    }
  });

  test('places and moving aircraft carry their names, and the hint is shown once',async({page,baseURL})=>{
    const taxiing={flight:'SWA2416',type:'B738',x:-400,n:-230,track:90,gs:12,ground:true};
    const feed=await liveFeed(page,baseURL,[...FLIGHTS,taxiing]), hint=page.locator('#hint');
    await launchTwin(page,baseURL,feed.query);
    await expect(hint).toContainText('Click an aircraft to follow it');
    await expect(hint).toContainText('Parked aircraft often stop transmitting');
    await page.locator('#zhome').click();
    const place=name=>page.locator('.place',{hasText:name});
    for(const name of ['Terminal 3','Terminal 4','Runway 26','Runway 7L'])await expect(place(name)).toBeVisible();
    // Clicking the name on an aircraft works like picking the flight in the list.
    // It moves with the aircraft, so press where it is, as a person would.
    const tag=page.locator('.lbl .cs',{hasText:'SWA2416'});
    await expect(tag).toBeVisible();
    const box=await tag.boundingBox();
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    await expect(page.locator('#d-cs')).toHaveText('SWA2416');
    await expect(page.locator('#d-follow')).toHaveAttribute('aria-pressed','true');
    await page.locator('#d-close').click();

    await hint.getByRole('button').click();
    await expect(hint).toBeHidden();
    await page.locator('#studio>summary').click();
    await page.locator('[data-lbl=off]').click();
    await page.locator('[data-places=off]').click();
    await expect(page.locator('.place:visible, .lbl:visible')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('#gl')).toHaveAttribute('data-rendered','true',{timeout:60_000});
    await expect(page.locator('#loading')).toBeHidden({timeout:60_000});
    await expect(hint).toBeHidden();
    await expect(page.locator('[data-lbl=off]')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('[data-places=off]')).toHaveAttribute('aria-pressed','true');
  });

  test('Chase and the auto camera say which flight they show',async({page,baseURL})=>{
    const feed=await liveFeed(page,baseURL,FLIGHTS), card=page.locator('#detail');
    await launchTwin(page,baseURL,feed.query);
    await expect(card).toBeHidden();
    await page.locator('#bar [data-cam=chase]').click();
    await expect(card).toBeVisible();
    await expect(page.locator('#d-lead')).toHaveText(/Landing now|Lands in about/);
    // Closed stays closed until the next pick or camera change.
    await page.locator('#d-close').click();
    await page.waitForTimeout(1500);
    await expect(card).toBeHidden();
    await page.locator('#studio>summary').click();
    await page.locator('[data-cam=director]').click();
    await expect(card).toBeVisible();
  });

  test('an aircraft that goes quiet at its gate stays there, faded, with the time it was last heard',async({page,baseURL})=>{
    const feed=await liveFeed(page,baseURL,FLIGHTS), tag=page.locator('.lbl.quiet');
    const quiet=name=>page.evaluate(n=>{
      window.__twin.SIM.ac.find(a=>a.callsign===n).rep.t-=70;
    },name);
    await launchTwin(page,baseURL,feed.query);
    await page.locator('#places').selectOption('C11');
    await expect(page.locator('#chip-count')).toHaveText('7 aircraft');
    await expect(tag).toHaveCount(0);
    feed.flights=feed.flights.filter(f=>f.flight!=='AFR68');
    await expect(page.locator('#chip-mode')).toContainText('Live');
    await page.waitForTimeout(2500);
    await quiet('AFR68');
    await expect(tag).toContainText('AFR68');
    await expect(tag).toContainText(/last heard \d+:\d\d/);
    // It is a memory, not a flight: out of the count and the list.
    await expect(page.locator('#chip-count')).toHaveText('6 aircraft');
    await page.locator('#tbtn').click();
    await expect(page.locator('#tlist')).not.toContainText('AFR68');
    await expect(page.locator('#traffic footer')).toContainText('Parked aircraft often stop transmitting');
    // Heard again: one aircraft, not two.
    feed.flights.push({hex:'a1b213',flight:'AFR68',type:'B772',x:1571,n:19,track:90,gs:0,ground:true});
    await expect(page.locator('#chip-count')).toHaveText('7 aircraft');
    await expect(tag).toHaveCount(0);
  });

  const reopen=async(page,url)=>{
    await (url ? page.goto(url,{waitUntil:'domcontentloaded'}) : page.reload({waitUntil:'domcontentloaded'}));
    await expect(page.locator('#gl')).toHaveAttribute('data-rendered','true',{timeout:60_000});
    await expect(page.locator('#loading')).toBeHidden({timeout:60_000});
  };

  test('the address holds the view and the flight, and Copy link leaves this visitor’s settings out',async({page,baseURL,context})=>{
    await context.grantPermissions(['clipboard-read','clipboard-write']);
    const feed=await liveFeed(page,baseURL,FLIGHTS);
    const address=()=>new URL(page.url()).searchParams;
    const copied=async()=>{
      await page.locator('#copy-link').click();
      await expect(page.locator('#notice')).toContainText('Link copied');
      return new URL(await page.evaluate(()=>navigator.clipboard.readText())).searchParams;
    };
    await launchTwin(page,baseURL,feed.query);
    await page.locator('#places').selectOption('t4');
    await expect.poll(()=>address().get('at')).toMatch(/^(-?\d+_){5}-?\d+$/);
    const link=await copied(), at=address().get('at');
    expect(link.get('at')).toBe(at);
    for(const key of ['feed','eco'])expect(link.has(key)).toBe(false);
    await expect.poll(()=>atAddress(page)).toBe(true);
    expect(address().get('at')).toBe(at);
    await reopen(page);
    expect(await atAddress(page)).toBe(true);

    await page.locator('#tbtn').click();
    await page.locator('#aircraft-search').fill('aa2053');
    await page.locator('#aircraft-search').press('Enter');
    await expect.poll(()=>address().get('flight')).toBe('AAL2053');
    expect((await copied()).get('cam')).toBe('follow');
    await reopen(page);
    await expect(page.locator('#d-cs')).toHaveText('AAL2053');
    await expect(page.locator('#d-follow')).toHaveAttribute('aria-pressed','true');

    // A flight that has gone gets a sentence, not a silent airport view.
    const old=new URL(page.url());
    old.searchParams.set('flight','SWA9999');
    await reopen(page,old.href);
    await expect(page.locator('#notice')).toContainText('SWA9999 is not in the live feed');
    await expect(page.locator('#detail')).toBeHidden();
  });

  test('time, units and economy rendering are remembered on this device',async({page,baseURL})=>{
    const feed=await liveFeed(page,baseURL,FLIGHTS), clock=page.locator('#clk'), far=page.locator('#d-far');
    await launchTwin(page,baseURL,feed.query.replace('eco=1&','')+'&flight=AAL2053');
    // The browser is set to English (United States).
    await expect(clock).toHaveText(/^\d{1,2}:\d\d:\d\d [AP]M$/);
    await expect(far).toHaveText(/ mi to go$/);
    await page.locator('#studio>summary').click();
    await page.locator('[data-hours="24"]').click();
    await page.locator('[data-units=metric]').click();
    await expect(clock).toHaveText(/^\d\d:\d\d:\d\d$/);
    await expect(far).toHaveText(/ km to go$/);
    await reopen(page);
    await expect(clock).toHaveText(/^\d\d:\d\d:\d\d$/);
    await expect(far).toHaveText(/ km to go$/);

    await page.locator('#studio>summary').click();
    await page.locator('#advanced>summary').click();
    // This one opens the page again.
    const reloaded=page.waitForEvent('load',{timeout:60_000});
    await page.locator('#quality').click();
    await reloaded;
    await expect(page.locator('#gl')).toHaveAttribute('data-rendered','true',{timeout:60_000});
    await expect(page.locator('#quality')).toHaveText('Full detail');
    await page.goto(new URL('/phx-digital-twin/?vector=1&traffic=sim',baseURL).href,{waitUntil:'domcontentloaded'});
    await expect(page.locator('#gl')).toHaveAttribute('data-rendered','true',{timeout:60_000});
    await expect(page.locator('#quality')).toHaveText('Full detail');
  });

  test('Scene keeps the everyday controls in view and the rest under Advanced',async({page,baseURL})=>{
    await launchTwin(page,baseURL,'traffic=sim&eco=1&vector=1');
    await page.locator('#studio>summary').click();
    const scene=page.locator('#studio'), main=scene.locator('button:visible,select:visible,a:visible,input:visible');
    await expect(scene.getByRole('button',{name:'Auto camera'})).toBeVisible();
    for(const id of ['review','map-link','layers-open','atmosphere'])await expect(page.locator('#'+id)).toBeVisible();
    for(const id of ['tod','flow-west','sim-pause','run-open','move-camera','quality','vector-link'])await expect(page.locator('#'+id)).toBeHidden();
    // It was 28 controls. Four of these switches are one choice each.
    expect(await main.count()).toBeLessThanOrEqual(16);
    await page.locator('#advanced>summary').click();
    for(const id of ['tod','flow-west','sim-pause','run-open','move-camera','quality','vector-link'])await expect(page.locator('#'+id)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Hide panels'}).click();
    await expect(page.locator('#bar')).toBeHidden();
    await page.getByRole('button',{name:'Show panels'}).click();
    await expect(page.locator('#bar')).toBeVisible();
  });

  test('the 2D plan draws live aircraft, names them and says when positions are missing',async({page,baseURL})=>{
    const feed=await liveFeed(page,baseURL,[
      {flight:'SWA490',type:'B738',x:841,n:-3,track:90,gs:0,ground:true},
      {flight:'SWA1180',type:'B38M',x:1900,n:726,msl:1290,track:270,gs:140,rate:-740},
      // Departures queue here, beside the end of runway 07L.
      {flight:'SWA4200',type:'B738',x:-1443,n:-270,track:270,gs:0,ground:true},
      {flight:'AAL2053',type:'A321',x:31000,n:4000,msl:7600,track:262,gs:240,rate:-900},
    ]);
    const words=page.locator('#plan-traffic'),canvas=page.locator('#plan canvas');
    // Pixels of one color around a point of the airport.
    const pixels=(x,n,color,width=16)=>canvas.evaluate((c,[x,n,color,width])=>{
      const scale=Math.min(c.clientWidth/5600,c.clientHeight/3200),dpr=c.width/c.clientWidth;
      const at=[c.clientWidth/2+x*scale-width/2,c.clientHeight/2-n*scale-8].map(v=>v*dpr);
      const {data}=c.getContext('2d').getImageData(...at,width*dpr,16*dpr);
      return data.reduce((sum,_,i)=>sum+(i%4===0&&color.every((v,k)=>Math.abs(data[i+k]-v)<20)),0);
    },[x,n,color,width]);
    const WHITE=[255,255,255],atGate=()=>pixels(841,-3,WHITE),runwayName=()=>pixels(-1443,-357,[255,203,109],100);
    feed.lost=true;
    await page.goto(twinURL(baseURL,feed.query+'&plan=1'));
    await expect(words).toHaveText('No live aircraft right now. Trying again');
    expect(await atGate()).toBe(0);
    const name=await runwayName();
    expect(name).toBeGreaterThan(25);
    feed.lost=false;
    await expect(words).toHaveText('Live, 3 aircraft here sending a position');
    await expect(canvas).toHaveAttribute('aria-label','North-up airport plan. SWA490 on the ground, SWA1180 in the air, SWA4200 on the ground');
    await expect.poll(atGate).toBeGreaterThan(25);
    // Neither covers the other.
    expect(await pixels(-1443,-270,WHITE)).toBeGreaterThan(25);
    expect(await runwayName()).toBe(name);
    await expect(page.locator('#plan-credit a')).toHaveAttribute('href','https://adsb.fi');
    await page.goto(twinURL(baseURL,'traffic=sim&vector=1&plan=1'));
    await expect(words).toHaveText('Simulated aircraft are in the 3D view');
  });

  test('a flight shows its usual route, and none when the aircraft disagrees with the list',async({page,baseURL})=>{
    const feed=await liveFeed(page,baseURL,[
      {flight:'SWA1180',type:'B38M',x:9000,n:726,msl:2600,track:270,gs:140,rate:-740},
      {flight:'DAL88',type:'B739',x:-9000,n:2500,msl:5200,track:285,gs:250,rate:2100},
      // Listed from Boise, which is north. This one comes in from the east.
      {flight:'AAL2053',type:'A321',x:45000,n:4000,msl:9800,track:264,gs:240,rate:-900},
    ]);
    await page.route(/\/data\/routes\.json/,route=>route.fulfill({json:{built:'2026-12-01',
      airports:[['LAS','Las Vegas',36.08,-115.15],['BNA','Nashville',36.12,-86.68],['BOI','Boise',43.56,-116.22]],
      routes:{SWA1180:[1,-1],DAL88:[-1,0],AAL2053:[2,-1]}}}));
    await launchTwin(page,baseURL,feed.query);
    await page.locator('#tbtn').click();
    const search=page.locator('#aircraft-search'), names=page.locator('#tlist .cs'), route=page.locator('#d-route');
    await expect(names).toHaveText(['SWA1180','AAL2053','DAL88']);
    await expect(page.locator('#tlist button').first()).toContainText('from Nashville');
    await expect(page.locator('#tlist')).not.toContainText('Boise');
    await search.fill('nashville');
    await expect(names).toHaveText(['SWA1180']);
    await search.press('Enter');
    await expect(route).toHaveText(/Nashville \(BNA\)\s*PHX/);
    await expect(page.locator('#d-usual')).toHaveText('Usual route for this flight number');
    await search.fill('dal88');
    await search.press('Enter');
    await expect(route).toHaveText(/PHX\s*Las Vegas \(LAS\)/);
    await search.fill('aa2053');
    await search.press('Enter');
    await expect(page.locator('#d-cs')).toHaveText('AAL2053');
    await expect(route).toBeHidden();
    await expect(page.locator('#d-usual')).toBeHidden();
  });
});
