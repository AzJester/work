// Temporary: prints how long the page takes to answer on this machine. Removed before the merge.
import { test } from '@playwright/test';
import { launchTwin, liveFeed, useTwinGraphics, pauseGpuAfterFirstFrame } from './phx-support.mjs';

useTwinGraphics();
test.use({hasTouch:false,viewport:{width:1366,height:768},actionTimeout:100_000,video:'off',trace:'off'});
for(const [name,query,stubbed] of [['full detail, drawing stopped','vector=1&',true],['full detail, drawing',  '',false],['economy, drawing','eco=1&',false]])
test('diagnose '+name,async({page,baseURL})=>{
  test.setTimeout(170_000);
  const out=[], start=Date.now();
  let at=start;
  const lap=what=>{out.push(what+' '+(Date.now()-at));at=Date.now();};
  if(stubbed)await pauseGpuAfterFirstFrame({page});
  await page.addInitScript(()=>{
    const log=window.__diag={tasks:[],frames:[],first:0};
    new PerformanceObserver(list=>{for(const e of list.getEntries())if(e.duration>400)log.tasks.push([Math.round(e.startTime),Math.round(e.duration)]);}).observe({type:'longtask',buffered:true});
    let last=0;
    const beat=now=>{if(last && now-last>700)log.frames.push([Math.round(last),Math.round(now-last)]);last=now;next(beat);}, next=requestAnimationFrame.bind(window);
    next(beat);
    new MutationObserver((_,o)=>{if(document.querySelector('#gl[data-rendered="true"]')){log.first=Math.round(performance.now());o.disconnect();}}).observe(document,{subtree:true,attributes:true,attributeFilter:['data-rendered']});
  });
  const feed=await liveFeed(page,baseURL,[{flight:'AAL2053',type:'A321',x:31000,n:4000,msl:7600,track:262,gs:240,rate:-900}]);
  try{
    await launchTwin(page,baseURL,feed.query.replace('eco=1&vector=1&',query)+'&flight=AAL2053');lap('open');
    out.push(await page.evaluate(()=>{const gl=document.querySelector('#gl').getContext('webgl2'),x=gl.getExtension('WEBGL_debug_renderer_info');return navigator.hardwareConcurrency+' cores, '+gl.getParameter(x.UNMASKED_RENDERER_WEBGL);}));lap('ask');
    await page.locator('#studio>summary').click();lap('Scene');
    await page.locator('#advanced>summary').click();lap('Advanced');
    await page.locator('[data-units=metric]').click();lap('Metric');
    await page.waitForTimeout(6000);at=Date.now();
    await page.locator('[data-units=us]').click();lap('US, 6 s later');
    out.push(JSON.stringify(await page.evaluate(()=>window.__diag)));lap('ask');
    const loaded=page.waitForEvent('load',{timeout:100_000});
    await page.locator('#quality').click();lap('Economy');
    await loaded;lap('loaded');
  }catch(error){out.push('STOPPED after '+(Date.now()-at)+' '+error.message.split('\n')[0]);}
  console.log('DIAG '+name+' | '+out.join(' | '));
});
