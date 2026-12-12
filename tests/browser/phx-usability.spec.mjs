import { test, expect } from '@playwright/test';
import { launchTwin, useTwinGraphics, pauseGpuAfterFirstFrame } from './phx-support.mjs';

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
  await expect(status).toContainText('Feed lost',{timeout:20_000});
  await expect(page.locator('#source')).not.toContainText('Live');
  await expect(page.locator('#feed-status')).toContainText('Feed lost');
  state='current';
  await expect(status).toContainText('Live ADS-B',{timeout:20_000});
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
