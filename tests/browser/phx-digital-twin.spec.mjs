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
  await page.route(/\/photo_metro\.webp/,async route=>{
    if (++requests>1) return route.continue();
    await pending;
    await route.abort('failed').catch(()=>{});
  });
  try {
    await launchTwin(page,baseURL,seed);
    // Its turn comes after the airfield and the base picture.
    await expect.poll(()=>requests,{timeout:20000}).toBe(1);
    await expect(page.locator('#imagery-state')).toContainText(/Loading photography|Unavailable .*metro photo/);
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  } finally { release(); }
  await expect(page.locator('#imagery-state')).toContainText('photography ready',{timeout:30000});
  expect(requests).toBe(2);
});

test('PHX opens on small first pictures and takes the full ones afterwards, the airfield first', async({page,baseURL})=>{
  await pauseGpuAfterFirstFrame({page});
  const asked=[];
  let release;
  const line=new Promise(resolve=>{release=resolve;});
  await page.route(/\/data\/(?:photo_(?:airfield(?:_4k)?|metro)|imagery(?:_wide)?)\.webp/,async route=>{
    asked.push(/([a-z0-9_]+)\.webp/.exec(route.request().url())[1]);
    await line;
    await route.continue().catch(()=>{});
  });
  // Without eco, which settles for the first airfield picture.
  await launchTwin(page,baseURL,'traffic=sim&seed=12345');
  // The picture behind the loading bar is the one the page asked for first, once.
  expect(await page.evaluate(()=>[getComputedStyle(document.querySelector('#loading')).backgroundImage.includes('data/preview.jpg'),performance.getEntriesByType('resource').filter(entry=>entry.name.endsWith('data/preview.jpg')).length])).toEqual([true,1]);
  // Nothing larger has arrived, and the airfield is a photograph already.
  expect(await page.evaluate(()=>[__twin.D.photoAir.naturalWidth,__twin.D.img.naturalWidth])).toEqual([2048,1024]);
  expect(asked[0]).toBe('photo_airfield_4k');
  await expect(page.locator('#imagery-state')).toHaveText('Loading photography');
  release();
  await expect(page.locator('#imagery-state')).toContainText('photography ready',{timeout:40000});
  expect(asked).toEqual(['photo_airfield_4k','imagery','photo_metro','imagery_wide']);
  expect(await page.evaluate(()=>[__twin.D.photoAir.naturalWidth,__twin.D.img.naturalWidth])).toEqual([4096,3072]);
});

// Reading a whole photo at once stops the page for seconds on a slow computer,
// just when a visitor starts to use it.
for(const [light,name] of [['day','by day the city lights are not made'],['night','after dark the city lights are made in strips']])
test('PHX '+name, async({page,baseURL})=>{
  await pauseGpuAfterFirstFrame({page});
  await page.addInitScript(()=>{
    window.__reads=[];
    const read=CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData=function(x,y,w,h,...rest){
      if(document.querySelector('#gl[data-rendered="true"]'))window.__reads.push(w*h);
      return read.call(this,x,y,w,h,...rest);
    };
  });
  await launchTwin(page,baseURL,'traffic=sim&seed=12345&vector=1&light='+light);
  // Both full satellite pictures are in.
  await expect.poll(()=>page.evaluate(()=>[__twin.D.img.naturalWidth,__twin.D.region?.naturalWidth]),{timeout:40_000}).toEqual([3072,2048]);
  // Does the ground under each of them glow somewhere?
  const glow=()=>page.evaluate(()=>{
    const {SIM,D}=window.__twin, ground=new Set();
    let scene=SIM.ac[0].obj;
    while(scene.parent)scene=scene.parent;
    scene.traverse(({material})=>{if(material?.map)ground.add(material);});
    const c=new OffscreenCanvas(64,64).getContext('2d');
    return [D.img,D.region].map(photo=>{
      const lamps=[...ground].find(material=>material.map.image===photo)?.emissiveMap?.image;
      if(!(lamps instanceof HTMLCanvasElement))return false;
      c.drawImage(lamps,0,0,64,64);
      return c.getImageData(0,0,64,64).data.some((v,i)=>i%4===0 && v>0);
    });
  });
  await expect.poll(glow,{timeout:40_000}).toEqual(light==='day' ? [false,false] : [true,true]);
  const reads=await page.evaluate(()=>window.__reads);
  if(light==='day')expect(reads).toEqual([]);
  else expect(Math.max(...reads)).toBeLessThanOrEqual(2048*64);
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
