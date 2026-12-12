import { test, expect } from '@playwright/test';

export function useTwinGraphics() {
  test.use({
    viewport: { width: 760, height: 540 },
    launchOptions: {
      ...(process.env.PHX_CHROMIUM ? { executablePath: process.env.PHX_CHROMIUM } : {}),
      args: ['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage'],
    },
    reducedMotion: 'reduce',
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
  await expect.poll(() => page.evaluate(() => !!window.__twin && !!document.querySelector('#gl')?.width)).toBe(true);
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
