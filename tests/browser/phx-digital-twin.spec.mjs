import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { launchTwin, pauseGpuAfterFirstFrame, twinURL, useTwinGraphics } from './phx-support.mjs';

useTwinGraphics();
const seed = 'traffic=sim&eco=1&seed=12345';
const localBuild = readFileSync(new URL('../../phx-digital-twin/index.html',import.meta.url));
const buildID = createHash('sha256').update(localBuild).digest('hex');

async function verifyScene(page, baseURL, testInfo) {
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  await launchTwin(page, baseURL, seed);
  await expect(page.locator('#imagery-state')).toContainText('photography ready',{timeout:30000});
  await expect(page.locator('#review')).toBeEnabled({timeout:30000});
  expect(await page.evaluate(() => [window.__twin.seed,window.__twin.LIVE.on,window.__twin.SIM.ac.length>0])).toEqual([12345,false,true]);
  await testInfo.attach('phx-release', {body: JSON.stringify({buildID, commit:process.env.GITHUB_SHA}), contentType:'application/json'});
  await testInfo.attach('phx-scene', {body: await page.screenshot(), contentType:'image/png'});
  expect(errors).toEqual([]);
}

test('@staged PHX displays a seeded 3D scene and no longer draws behind replay', async ({page, baseURL},testInfo) => {
  test.setTimeout(180000);
  await page.addInitScript(() => {
    const draw = WebGL2RenderingContext.prototype.drawElements;
    window.draws = 0;
    WebGL2RenderingContext.prototype.drawElements = function(...args) {
      window.draws++;
      return draw.apply(this,args);
    };
  });
  await verifyScene(page, baseURL, testInfo);
  await page.locator('#studio > summary').press('Enter');
  await page.locator('#review').press('Enter');
  await expect(page.locator('#replay')).toBeVisible();
  const before = await page.evaluate(()=>[window.draws,window.__twin.SIM.t]);
  expect(before[0]).toBeGreaterThan(0);
  await page.waitForFunction(t=>window.__twin.SIM.t>t,before[1]);
  expect(await page.evaluate(()=>window.draws)).toBe(before[0]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#replay')).toBeHidden();
  await expect.poll(()=>page.evaluate(()=>window.draws),{timeout:20000}).toBeGreaterThan(before[0]);
});

test('@production PHX serves this release and displays an interactive 3D scene', async ({page,baseURL,request},testInfo) => {
  test.skip(!process.env.PRODUCTION_SMOKE,'Runs after Pages deployment');
  test.setTimeout(200000);
  await expect.poll(async()=>{
    const response=await request.get(twinURL(baseURL,'deployment-smoke='+Date.now()));
    return response.ok() && createHash('sha256').update(await response.body()).digest('hex');
  },{timeout:90000,intervals:[2000,5000]}).toBe(buildID);
  await verifyScene(page,baseURL,testInfo);
});

test('PHX missing replay dependency leaves vector 3D interactive without optional photos', async({page,baseURL})=>{
  const photos=[];
  page.on('request',r=>{if(r.url().includes('/data/photo_'))photos.push(r.url());});
  await page.route(/\/overview\.js(?:\?|$)/,r=>r.abort());
  await launchTwin(page,baseURL,seed+'&vector=1');
  await expect(page.locator('#review')).toHaveText('Replay unavailable',{timeout:20000});
  expect(photos).toEqual([]);
});

test('PHX slow metro image does not block the first frame or prevent later refinement', async({page,baseURL})=>{
  // Keep one real frame. Subsequent GPU work must not obscure network timing.
  await pauseGpuAfterFirstFrame({page});
  await page.setViewportSize({width:390,height:580});
  let release, requests=0;
  const pending = new Promise(resolve=>{release=resolve;});
  await page.route(/\/photo_metro\.jpg/,async route=>{
    if (++requests>1) return route.continue();
    await pending;
    await route.abort('failed').catch(()=>{});
  });
  try {
    await launchTwin(page,baseURL,seed);
    expect(requests).toBe(1);
    await expect(page.locator('#imagery-state')).toContainText(/Loading photography|Unavailable .*metro photo/);
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  } finally { release(); }
  await expect(page.locator('#imagery-state')).toContainText('photography ready',{timeout:30000});
  expect(requests).toBe(2);
});

test('PHX graphics loss suspends display, restores on the same page and retains a plan exit', async({page,baseURL})=>{
  await launchTwin(page,baseURL,seed+'&vector=1');
  await page.evaluate(()=>{
    window.loseGraphics=document.querySelector('#gl').getContext('webgl2').getExtension('WEBGL_lose_context');
    window.originalSession=window.__twin;
    window.loseGraphics.loseContext();
  });
  await expect(page.locator('#graphics-recovery')).toBeVisible({timeout:20000});
  await expect(page.locator('#graphics-state')).toContainText('still unavailable',{timeout:15000});
  await page.evaluate(()=>window.loseGraphics.restoreContext());
  await expect(page.locator('#graphics-recovery')).toBeHidden({timeout:30000});
  expect(await page.evaluate(()=>window.originalSession===window.__twin)).toBe(true);
  await expect(page.locator('#gl')).toHaveAttribute('data-rendered','true');
});

test('PHX loses terrain, geometry or both module entry points without stranding startup', async({page,baseURL})=>{
  await page.route('https://**/*',r=>r.abort());
  await page.route(/\/terrain\.b64\.txt/,r=>r.abort());
  await page.goto(twinURL(baseURL,seed));
  await expect(page.locator('#plan header')).toContainText('3D unavailable');
  await expect(page.locator('#map-fit')).toBeEnabled();
  expect(await page.evaluate(()=>!!window.__twin)).toBe(false);
  await page.route(/\/airport\.json/,r=>r.abort());
  await page.reload();
  await expect(page.locator('#plan output')).toContainText('geometry unavailable');
  await expect(page.locator('#map-fit')).toHaveText('Retry');
  await page.route(/\/(?:three\.module\.min|overview)\.js/,r=>r.abort());
  await page.reload();
  await expect(page.locator('#load-msg')).toContainText('could not load');
  await expect(page.locator('#loading button').first()).toHaveText('Retry');
});
