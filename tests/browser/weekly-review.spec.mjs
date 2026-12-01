import { expect, test } from "@playwright/test";

// The SPG-EPGR weekly review demo, driven through the page at a fixed date. Its model is tested in tests/weekly-review.test.mjs;
// these tests check what a person sees and does, and the brand rules read from computed styles.

const PAGE = "../weekly-review.html";
const ION = "rgb(35, 206, 240)";

async function open(page, { view = "", theme = null, width = 1440 } = {}) {
  await page.setViewportSize({ width, height: 900 });
  await page.clock.install({ time: new Date("2026-12-01T15:00:00Z") });
  if (theme) await page.addInitScript(t => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("weekly-review:theme", t); sessionStorage.setItem("seeded", "1"); } }, theme);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`${PAGE}${view ? `#${view}` : ""}`);
  await expect(page.locator('[data-region="view"] h1')).toBeVisible();
  return errors;
}

test("light is the default theme, dark is a remembered choice", async ({ page }) => {
  await open(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(255, 255, 255)");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(11, 13, 16)");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Light theme" })).toBeVisible();
});

test("the summary shows who is missing, the week's figures and a narrative built from them", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("h1")).toHaveText("Weekly summary");
  await expect(page.locator(".nav-app")).toHaveText("SPG-EPGR");
  await expect(page).toHaveTitle("Weekly summary · SPG-EPGR demo");
  await expect(page.locator('[data-region="alert"]')).toContainText(/2 entries missing · \d+ action items? past due/);
  await expect(page.locator('[data-tile="entries"] .tile-value')).toHaveText("6 of 8");
  await expect(page.locator('tr[data-person="p3"]')).toContainText("Missing");
  await expect(page.locator('tr[data-person="p1"]')).toContainText("Submitted");
  await expect(page.locator('tr[data-program="granite-relay"]')).toContainText(/Watch.*At risk/);
  const pipeline = await page.locator('[data-tile="pipeline"] .tile-value').textContent();
  await expect(page.locator("#narrative")).toContainText(`Qualified pipeline is ${pipeline}`);
  await expect(page.locator("#narrative")).toContainText("Riley Brooks and Sam Okafor have not submitted.");
  expect(errors).toEqual([]);
});

test("a past week can be opened from the summary and the entry screen", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page.locator(".view-head .label")).toContainText("Week of Nov 23, 2026");
  await expect(page.locator('[data-tile="entries"] .tile-value')).toHaveText("8 of 8");
  await page.locator('[data-nav="entry"]').click();
  await expect(page.getByRole("button", { name: "Submit entry" }).or(page.getByRole("button", { name: "Update entry" }))).toBeDisabled();
  await expect(page.getByText("Past weeks are read only.")).toBeVisible();
  await page.getByRole("button", { name: "This week" }).click();
  await expect(page.locator(".view-head .label")).toContainText("Week of Nov 30, 2026");
});

test("a missing person submits their week and the summary updates", async ({ page }) => {
  await open(page, { view: "entry" });
  await expect(page.locator("#entry-person")).toHaveValue("p3");
  await expect(page.locator('[data-entry-state="prefill"]')).toContainText("Pre-filled from the week of Nov 23");
  await expect(page.locator("#metric-submitted")).toHaveValue("0");

  await page.locator("#metric-pipeline").fill("50");
  await expect(page.locator('[data-change-for="pipeline"]')).not.toBeEmpty();
  await page.locator("#status-tidewater").selectOption("At risk");
  await page.locator("#note-tidewater").fill("");
  await page.locator("#entry-asks").fill("Approve the Tidewater staffing plan.");
  await page.getByRole("button", { name: "Submit entry" }).click();
  await expect(page.locator("#entry-errors")).toContainText("Tidewater is At risk. Add a note that says why.");
  await expect(page.locator("#note-tidewater")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#note-tidewater")).toBeFocused();

  await page.locator("#note-tidewater").fill("Two engineers moved to another program.");
  await page.getByRole("button", { name: "Submit entry" }).click();
  await expect(page.locator('[data-entry-state="submitted"]')).toContainText("Tue Dec 1");
  await expect(page.locator("#toast")).toContainText("Entry submitted for Riley Brooks");

  await page.locator('[data-nav="summary"]').click();
  await expect(page.locator('[data-tile="entries"] .tile-value')).toHaveText("7 of 8");
  await expect(page.locator('tr[data-person="p3"]')).toContainText("Submitted");
  await expect(page.locator('tr[data-program="tidewater"]')).toContainText("At risk");
  await expect(page.getByText("Approve the Tidewater staffing plan.")).toBeVisible();
  await expect(page.locator('[data-region="alert"]')).toContainText("1 entry missing");

  // The entry is kept in this browser.
  await page.reload();
  await expect(page.locator('[data-tile="entries"] .tile-value')).toHaveText("7 of 8");
});

test("action items are added, closed and filtered, and carry forward", async ({ page }) => {
  await open(page, { view: "actions" });
  const open0 = Number(await page.locator('[data-tile="open"] .tile-value').textContent());
  const late = Number(await page.locator('[data-tile="late"] .tile-value').textContent());
  expect(late).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Add action item" }).click();
  await expect(page.locator("#actions-add-errors")).toContainText("Describe the action item.");
  await page.locator("#new-title").fill("Confirm the range safety officer");
  await page.locator("#new-owner").selectOption("p6");
  await page.locator("#new-program").selectOption("redline-range");
  await page.getByRole("button", { name: "Add action item" }).click();
  await expect(page.locator("#toast")).toContainText("added for Sam Okafor");
  await expect(page.locator('[data-tile="open"] .tile-value')).toHaveText(String(open0 + 1));
  const row = page.locator("#action-table tr", { hasText: "Confirm the range safety officer" });
  await expect(row).toContainText("Redline Range");

  await row.locator("select").selectOption("Done");
  await expect(page.locator('[data-tile="open"] .tile-value')).toHaveText(String(open0));
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator("#action-table")).toContainText("Confirm the range safety officer");

  await page.getByRole("button", { name: "Past due", exact: true }).click();
  await expect(page.locator("#action-count")).toHaveText(`${late} ${late === 1 ? "item" : "items"}`);
  await page.locator("#filter-search").fill("zzz");
  await expect(page.getByText("No action items match")).toBeVisible();
  await page.locator("#filter-search").fill("");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  expect((await download).suggestedFilename()).toBe("action-items-2026-12-01.csv");

  // The entry screen lists the person's own open items, and changes there save at once.
  await page.locator('[data-nav="entry"]').click();
  await page.locator("#entry-person").selectOption("p2");
  const mine = page.locator("#entry-actions tr", { hasText: "Get a firm delivery date from the Granite Relay vendor" });
  await expect(mine).toContainText("Past due");
  await mine.locator("select").selectOption("Done");
  await expect(page.locator("#toast")).toContainText("marked Done");
});

test("trends draw every chart, read out on hover and keys, and offer a table", async ({ page }) => {
  const errors = await open(page, { view: "trends" });
  for (const id of ["chart-main", "chart-entries", "chart-actions", "chart-risk"]) {
    await expect(page.locator(`#${id} svg`)).toHaveAttribute("role", "img");
  }
  await expect(page.locator("#chart-main .dot")).toHaveCount(12);
  await expect(page.locator("#chart-entries .bar")).toHaveCount(12);
  const box = await page.locator("#chart-main svg").boundingBox();
  await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2);
  await expect(page.locator("#chart-main .tip")).toContainText("Week of Nov 30");
  await page.locator("#chart-main").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#chart-main .tip")).toBeVisible();

  await page.locator('[data-action="trend-metric"][data-key="openReqs"]').click();
  await expect(page.locator('[data-action="trend-metric"][data-key="openReqs"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-chart-block="main"] h2')).toHaveText("Open requisitions · Whole team");
  await page.locator("#trend-person").selectOption("p5");
  await expect(page.locator(".view-head .label")).toContainText("Morgan Ellis");
  await page.getByRole("button", { name: "Show as table" }).click();
  await expect(page.locator("#trend-table tbody tr")).toHaveCount(12);
  expect(errors).toEqual([]);
});

test("reset puts the demo back", async ({ page }) => {
  await open(page, { view: "actions" });
  await page.locator("#new-title").fill("Temporary item");
  await page.getByRole("button", { name: "Add action item" }).click();
  await expect(page.locator("#action-table")).toContainText("Temporary item");
  page.once("dialog", d => d.accept());
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.locator("#toast")).toContainText("Demo data reset");
  await page.locator('[data-nav="actions"]').click();
  await expect(page.locator("#action-table")).not.toContainText("Temporary item");
});

for (const theme of ["light", "dark"]) {
  test(`brand rules hold on every screen in the ${theme} theme`, async ({ page }) => {
    await open(page, { theme });
    for (const view of ["summary", "entry", "trends", "actions"]) {
      await page.locator(`[data-nav="${view}"]`).click();
      await expect(page.locator(`[data-region="view"][data-view="${view}"]`)).toBeVisible();
      const report = await page.evaluate(ion => {
        const problems = [];
        const all = [...document.querySelectorAll("body *")].filter(el => el.getClientRects().length);
        for (const el of all) {
          const cs = getComputedStyle(el);
          if (parseFloat(cs.borderTopLeftRadius) > 0) problems.push(`rounded corner on ${el.tagName}.${el.className}`);
          if (cs.boxShadow !== "none") problems.push(`shadow on ${el.tagName}.${el.className}`);
        }
        // Table text: 8 to 10 pt (10.66 to 13.34 px), every element with text inside a table.
        for (const el of document.querySelectorAll("table.data *")) {
          if (!el.getClientRects().length || el.closest(".sr-only")) continue;
          const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || ["INPUT", "SELECT"].includes(el.tagName);
          if (!own) continue;
          const px = parseFloat(getComputedStyle(el).fontSize);
          if (px < 10.6 || px > 13.4) problems.push(`table text at ${px}px: ${el.textContent.trim().slice(0, 30)}`);
        }
        // No title, subtitle or table header ends in a period.
        for (const el of document.querySelectorAll("h1, h2, h3, th, .view-head .label, .block-sub, .label")) {
          const text = el.textContent.trim();
          if (/\.$|\.\s+\S/.test(text)) problems.push(`title or subtitle has a period: ${text}`);
        }
        // One Ion element in the view region: an Ion fill or an Ion line.
        const view = document.querySelector('[data-region="view"]');
        const ionFills = [...view.querySelectorAll("*")].filter(el => getComputedStyle(el).backgroundColor === ion && el.getClientRects().length);
        const ionLines = [...view.querySelectorAll("svg *")].filter(el => getComputedStyle(el).stroke === ion);
        if (ionFills.length + (ionLines.length ? 1 : 0) > 1) problems.push(`${ionFills.length} Ion fills and ${ionLines.length} Ion lines in one region`);
        // Ion is never text, and in the light theme never a line.
        for (const el of view.querySelectorAll("*")) {
          const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
          if (own && getComputedStyle(el).color === ion) problems.push(`Ion text: ${el.textContent.trim().slice(0, 30)}`);
        }
        if (document.documentElement.dataset.theme === "light" && ionLines.length) problems.push("Ion line on a light ground");
        const text = document.body.innerText;
        if (/—/.test(text)) problems.push("em dash in the copy");
        if (/!/.test(text)) problems.push("exclamation point in the copy");
        return problems;
      }, ION);
      expect(report, `${view} in ${theme}`).toEqual([]);
    }
  });
}

test("a phone shows every screen without sideways page scrolling", async ({ page }) => {
  await open(page, { width: 390 });
  for (const view of ["summary", "entry", "trends", "actions"]) {
    await page.locator(`[data-nav="${view}"]`).click();
    await expect(page.locator(`[data-region="view"][data-view="${view}"]`)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, view).toBeLessThanOrEqual(0);
  }
});
