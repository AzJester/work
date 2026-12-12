import { test, expect } from "@playwright/test";

test("offline GeoPresence navigation never falls back to the tracker shell", async ({ page, context, baseURL }) => {
  const appUrl = new URL(baseURL);
  const repositoryRoot = new URL("../", appUrl);
  const trackerUrl = new URL("tracker.html", repositoryRoot);
  const serviceWorkerUrl = new URL("sw.js", repositoryRoot);
  const scopeUrl = new URL("./", repositoryRoot);

  await page.goto(trackerUrl.href, { waitUntil: "domcontentloaded" });
  await page.evaluate(
    async ({ scriptURL, scope }) => {
      const registration = await navigator.serviceWorker.register(scriptURL, { scope });
      await registration.update();
      await navigator.serviceWorker.ready;
    },
    { scriptURL: serviceWorkerUrl.href, scope: scopeUrl.pathname },
  );

  // Reload once so the root-scoped worker controls the page. GeoPresence has
  // not been visited yet, so this verifies the complete precached app shell.
  await page.reload({ waitUntil: "domcontentloaded" });
  expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBeTruthy();

  await context.setOffline(true);
  try {
    const uncachedRoute = new URL(`?offline-route=${Date.now()}`, appUrl);
    await page.goto(uncachedRoute.href, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#mapSvg")).toBeVisible();
    await expect.poll(() => page.locator("#mapSvg .state-shape").count()).toBeGreaterThanOrEqual(51);
    await expect(page).toHaveTitle(/^Map Builder$/i);
    await expect(page.locator("body")).not.toContainText("Weekly Task Tracker");

    const noTrailingSlash = new URL(`geopresence?offline-route=${Date.now()}`, repositoryRoot);
    await page.goto(noTrailingSlash.href, { waitUntil: "domcontentloaded" });
    await expect.poll(() => page.locator("#mapSvg .state-shape").count()).toBeGreaterThanOrEqual(51);
    await expect(page.locator("body")).not.toContainText("Weekly Task Tracker");
  } finally {
    await context.setOffline(false);
  }
});

test("offline PHX navigation never substitutes the tracker or cached live data", async ({ page, context, baseURL }) => {
  const site = new URL("../",baseURL);
  const plan = new URL("phx-digital-twin/?plan=1",site);
  await page.goto(plan.href,{waitUntil:"domcontentloaded"});
  await expect(page.locator("#map-fit")).toBeEnabled();
  await page.evaluate(async scriptURL => {
    await navigator.serviceWorker.register(scriptURL);
    await navigator.serviceWorker.ready;
  },new URL("sw.js",site).href);
  await page.reload({waitUntil:"domcontentloaded"});
  expect(await page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
  // Also interrupt the worker's own request. Chromium can otherwise keep
  // its process online while the controlled page is offline.
  const airportRequests = /\/phx-digital-twin\/\?/;
  const interrupt = route => route.request().serviceWorker() ? route.abort('internetdisconnected') : route.continue();
  await context.route(airportRequests,interrupt);
  await context.setOffline(true);
  try {
    for (const target of [new URL("phx-digital-twin/?traffic=sim&seed=4",site),plan]) {
      const response = await page.goto(target.href);
      expect(response.fromServiceWorker()).toBe(true);
      expect(response.status()).toBe(503);
      await expect(page.getByRole("heading")).toHaveText("PHX Sky Harbor");
      await expect(page.locator("body")).toContainText("Offline");
      await expect(page.locator("body")).not.toContainText("Weekly Tracker");
    }
  } finally {
    await context.setOffline(false);
    await context.unroute(airportRequests,interrupt);
  }
  await page.getByRole("button",{name:"Retry"}).click();
  await expect(page.locator("#map-fit")).toBeEnabled();
  await expect(page.locator("#plan")).toHaveCount(1);
});
