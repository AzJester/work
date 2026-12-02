import { expect, test } from "@playwright/test";

// The SPG-EPGR weekly review demo, driven through the page at a fixed date. Its model is tested in
// tests/spg-epgr.test.mjs; these tests check what a unit lead and a leader see and do.

const PAGE = "../spg-epgr.html";
const VIEWS = ["summary", "entry", "deck", "trends", "actions", "units", "guide"];

async function open(page, { view = "", theme = null, width = 1440 } = {}) {
  await page.setViewportSize({ width, height: 900 });
  await page.clock.install({ time: new Date("2026-12-02T15:00:00Z") });
  if (theme) await page.addInitScript(t => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("weekly-review:theme", t); sessionStorage.setItem("seeded", "1"); } }, theme);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`${PAGE}${view ? `#${view}` : ""}`);
  await expect(page.locator('[data-region="view"] h1')).toBeVisible();
  return errors;
}
const nav = (page, view) => page.locator(`[data-nav="${view}"]`).click();
const tileValue = (page, key) => page.locator(`[data-tile="${key}"] .tile-value`);

test("light is the default theme, dark is a remembered choice, and Classic is the only style", async ({ page }) => {
  await open(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-style", "classic");
  await expect(page.locator("#style-select")).toHaveCount(0);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(243, 244, 246)");
  await page.getByRole("button", { name: "Dark theme" }).click();
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(13, 17, 23)");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Light theme" })).toBeVisible();
});

test("the summary shows who has not reported, every unit's stoplights and the decision requested", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("h1")).toHaveText("Weekly summary");
  await expect(page.locator(".nav-app")).toHaveText("SPG-EPGR");
  await expect(page).toHaveTitle("Weekly summary · SPG-EPGR demo");
  await expect(page.locator('[data-region="alert"]')).toContainText(/5 units not reported · \d+ topics? at Critical Action Needed · 1 decision requested · \d+ actions? past due/);
  await expect(tileValue(page, "reported")).toHaveText("15 of 20");

  const decision = page.locator("[data-decision]");
  await expect(decision).toHaveCount(1);
  await expect(decision.locator("h3")).toHaveText("Expedite the Granite Relay vendor delivery");
  await expect(decision).toContainText("Product Development · Weekly risks & issues · Decision needed by Dec 4");
  for (const part of ["Situation", "Background", "Assessment", "Recommendation"]) await expect(decision.locator("dt", { hasText: part })).toBeVisible();

  // One row for each unit, in the deck's three sections. A changed stoplight is marked; a unit that has not reported shows no colors.
  await expect(page.locator("#unit-grid tr[data-unit]")).toHaveCount(20);
  await expect(page.locator("#unit-grid tr.group-row th")).toHaveText(["SPG&AP Operations", "Strategy, Platform and Growth", "Astrion Park"]);
  const risks = page.locator('#unit-grid tr[data-unit="product-development"] [data-chip="risks"]');
  await expect(risks).toHaveClass(/tone-bad/);
  await expect(risks).toHaveClass(/is-changed/);
  await expect(risks.locator(".sr-only")).toHaveText("Weekly risks & issues: Critical Action Needed, was Mitigate last week");
  const army = page.locator('#unit-grid tr[data-unit="army"]');
  await expect(army).toContainText("Not reported");
  await expect(army).toContainText("Last reported the week of Nov 23");
  await expect(army.locator(".chip")).toHaveCount(0);
  await expect(page.locator('#unit-grid tr[data-unit="cir"] .chip')).toHaveCount(5);
  await expect(page.locator('tr[data-missing]')).toHaveCount(5);

  // The scorecard totals each kind of unit on its own.
  await expect(page.locator("#scorecard-table tr.total-row")).toHaveCount(2);
  await expect(page.locator('#scorecard-table tr[data-card="army"]')).toContainText("Carried over");
  await expect(page.locator(".table-note")).toContainText("never added together");
  const total = await page.locator('tr[data-card-total="Mission area"] td').nth(1).textContent();
  await expect(page.locator("#narrative")).toContainText(`Mission areas report ${total} in qualified pipeline`);
  await expect(page.locator("#narrative")).toContainText("15 of 20 units have reported.");
  expect(errors).toEqual([]);
});

test("the seven summary tiles line up in one row when wide and in full rows when narrower", async ({ page }) => {
  await open(page);
  const layout = () => page.evaluate(() => {
    const grid = document.querySelector(".tiles").getBoundingClientRect();
    const tiles = [...document.querySelectorAll(".tiles .tile")].map(el => {
      const r = el.getBoundingClientRect();
      const part = sel => el.querySelector(sel).getBoundingClientRect();
      return { top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), height: Math.round(r.height),
        value: Math.round(part(".tile-value").top), more: Math.round(part(".tile-more").top), overflow: el.scrollWidth > el.clientWidth + 1 };
    });
    const rows = [...new Set(tiles.map(t => t.top))].map(top => tiles.filter(t => t.top === top));
    return { gridLeft: Math.round(grid.left), gridRight: Math.round(grid.right), rows };
  });
  for (const [width, perRow] of [[1600, [7]], [1440, [7]], [1100, [3, 4]], [700, [1, 2, 2, 2]]]) {
    await page.setViewportSize({ width, height: 900 });
    const { gridLeft, gridRight, rows } = await layout();
    expect(rows.map(r => r.length), `tiles per row at ${width}px`).toEqual(perRow);
    for (const row of rows) {
      expect(new Set(row.map(t => t.height)).size, `one height per row at ${width}px`).toBe(1);
      expect(new Set(row.map(t => t.value)).size, `figures line up at ${width}px`).toBe(1);
      expect(new Set(row.map(t => t.more)).size, `links line up at ${width}px`).toBe(1);
      expect(Math.abs(row[0].left - gridLeft), `row starts at the edge at ${width}px`).toBeLessThanOrEqual(1);
      expect(Math.abs(row[row.length - 1].right - gridRight), `row ends at the edge at ${width}px`).toBeLessThanOrEqual(1);
      expect(row.some(t => t.overflow), `nothing spills out of a tile at ${width}px`).toBe(false);
    }
  }
});

test("each summary tile opens what is behind its number", async ({ page }) => {
  await open(page);
  const drill = page.locator("#drill");
  await expect(drill).toBeHidden();
  const critical = page.locator('[data-tile="critical"]');
  await critical.click();
  await expect(critical).toHaveAttribute("aria-expanded", "true");
  await expect(drill.locator("h2")).toHaveText("Topics at Critical Action Needed");
  const row = drill.locator('tr[data-drill-row="product-development:risks"]');
  await expect(row).toContainText("Granite Relay vendor moved delivery");
  await expect(row.locator(".status")).toHaveText(["Mitigate", "Critical Action Needed"]);

  await page.locator('[data-tile="reported"]').click();
  await expect(drill.locator("tr[data-drill-row]")).toHaveCount(20);
  await expect(drill.locator('tr[data-drill-row="army"]')).toContainText("Not reported");
  await page.locator('[data-tile="changes"]').click();
  await expect(drill.locator('tr[data-drill-row="elp:pipeline"] .status')).toHaveText(["Mitigate", "On Plan"]);
  await page.locator('[data-tile="help"]').click();
  await expect(drill.locator("tbody tr")).toHaveCount(3);
  await page.locator('[data-tile="pastDue"]').click();
  await expect(drill.locator("h2")).toHaveText("Actions past due");
  const late = Number(await tileValue(page, "pastDue").textContent());
  await expect(drill.locator("tbody tr")).toHaveCount(late);

  // The drill-down follows the week, and closing it returns to its tile.
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(drill.locator(".block-sub")).toContainText("Nov 29");
  await drill.getByRole("button", { name: "Close" }).click();
  await expect(drill).toBeHidden();
  await expect(page.locator('[data-tile="pastDue"]')).toBeFocused();
});

test("a lead reports a unit: stoplights, progress, scorecard and an action, and the summary updates", async ({ page }) => {
  await open(page, { view: "entry" });
  await expect(page.locator("#entry-unit")).toHaveValue("army");
  await expect(page.locator('[data-entry-state="prefill"]')).toContainText("Pre-filled from the week of Nov 23");
  // The form has the slide's six topics in order, carried over from last week.
  await expect(page.locator(".topic-title")).toHaveText(["Action status", "Growth scorecard", "Pipeline & pursuits", "Customer, market & partners", "Risks & issues", "Top priorities"]);
  await expect(page.locator("#progress-action")).not.toHaveValue("");
  await expect(page.locator("#stop-priorities")).toHaveCount(0);

  await page.locator("#figure-pipeline").fill("5000");
  await expect(page.locator('[data-change-for="pipeline"]')).toHaveText(/^[+−]\$\d/);

  // Mitigate and Critical Action Needed need a line that says why.
  await page.locator("#stop-risks").selectOption("Critical Action Needed");
  for (const id of ["#progress-risks", "#prompt-risks-recompete", "#prompt-risks-blockers"]) await page.locator(id).fill("");
  await page.getByRole("button", { name: "Submit entry" }).click();
  await expect(page.locator("#entry-errors")).toContainText("Risks & issues is at Critical Action Needed. Say why under progress and metrics.");
  await expect(page.locator("#progress-risks")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#progress-risks")).toBeFocused();
  await page.locator("#progress-risks").fill("Classified lab space is not available until January.");

  // An action is added under its topic with Enter. It saves at once and nothing typed is lost.
  await page.locator("#new-action-risks-title").fill("Ask facilities for interim lab space");
  await page.locator("#new-action-risks-title").press("Enter");
  await expect(page.locator("#toast")).toContainText("added for Marcus");
  await expect(page.locator('.topic[data-row="risks"] .act-title')).toHaveText("Ask facilities for interim lab space");
  await expect(page.locator("#progress-risks")).toHaveValue("Classified lab space is not available until January.");
  await expect(page.locator("#figure-pipeline")).toHaveValue("5000");
  await expect(page.locator('[data-entry-state="prefill"]')).toBeVisible();

  await page.getByRole("button", { name: "Submit entry" }).click();
  await expect(page.locator("#toast")).toContainText("Entry submitted for Army");
  await expect(page.locator('[data-entry-state="submitted"]')).toContainText("Wed Dec 2");
  await expect(page.getByRole("button", { name: "Update entry" })).toBeVisible();

  await nav(page, "summary");
  await expect(tileValue(page, "reported")).toHaveText("16 of 20");
  const army = page.locator('#unit-grid tr[data-unit="army"]');
  await expect(army).toContainText("Reported");
  await expect(army.locator('[data-chip="risks"]')).toHaveClass(/tone-bad/);
  await expect(page.locator('#scorecard-table tr[data-card="army"]')).toContainText("$5.00B");
  await expect(page.locator('#scorecard-table tr[data-card="army"]')).not.toContainText("Carried over");
  await page.reload();
  await expect(tileValue(page, "reported")).toHaveText("16 of 20");
});

test("a decision is raised as an SBAR and leads the summary by date", async ({ page }) => {
  await open(page, { view: "entry/navy" });
  await expect(page.locator("#entry-unit")).toHaveValue("navy");
  await expect(page.locator('[data-entry-state="submitted"]')).toBeVisible();
  await page.locator("#entry-help").fill("An introduction to the program executive office.");
  await page.locator("#sbar-0-title").fill("Fund the range study.");
  await page.locator("#sbar-0-situation").fill("The range study has no funding after this month.");
  await page.getByRole("button", { name: "Update entry" }).click();
  await expect(page.locator("#entry-errors")).toContainText("Decision 1 needs a background.");
  await page.locator("#sbar-0-topic").selectOption("risks");
  await page.locator("#sbar-0-background").fill("The customer expects the results in January.");
  await page.locator("#sbar-0-assessment").fill("I assess the study at risk without bridge funding.");
  await page.locator("#sbar-0-recommendation").fill("Approve $40K of bridge funding this week.");
  await page.locator("#sbar-0-neededBy").fill("2026-12-03");
  await page.getByRole("button", { name: "Update entry" }).click();
  await expect(page.locator("#toast")).toContainText("Entry submitted for Navy");

  await nav(page, "summary");
  await expect(page.locator('[data-region="alert"]')).toContainText("2 decisions requested");
  // Earliest date first, and the title lost its closing period.
  await expect(page.locator("[data-decision] h3")).toHaveText(["Fund the range study", "Expedite the Granite Relay vendor delivery"]);
  await expect(page.locator("[data-decision]").first()).toContainText("Navy · Risks & issues · Decision needed by Dec 3");
  await expect(tileValue(page, "help")).toHaveText("4");
});

test("a unit keeps its fuller scorecard and its must wins table, and any unit can add one", async ({ page }) => {
  await open(page, { view: "entry/lmcw" });
  await expect(page.locator(".topic-title")).toHaveText(["Weekly action status", "Weekly risks & issues", "Weekly top priorities", "Growth scorecard"]);
  await expect(page.locator("[data-figure]")).toHaveCount(6);
  await expect(page.locator("[data-pursuit]")).toHaveCount(6);
  await page.locator("#progress-action").fill("Typed before adding a pursuit.");
  await page.getByRole("button", { name: "Add a pursuit" }).click();
  await expect(page.locator("[data-pursuit]")).toHaveCount(7);
  await expect(page.locator("#pursuit-6-name")).toBeFocused();
  await page.locator("#pursuit-6-name").fill("Silver Anchor, prime");
  await page.locator("#pursuit-6-stage").selectOption("G2");
  await page.locator("#pursuit-6-date").fill("2026-12-18");
  await page.locator("#pursuit-6-cv").fill("75");
  await page.locator("#pursuit-6-pwin").fill("150");
  await page.getByRole("button", { name: "Update entry" }).click();
  await expect(page.locator("#entry-errors")).toContainText("Pursuit 7 needs a pWin from 0 to 100.");
  await page.locator("#pursuit-6-pwin").fill("45");
  await page.getByRole("button", { name: "Update entry" }).click();
  await expect(page.locator("#toast")).toContainText("Entry submitted for LMCW");

  await nav(page, "summary");
  await expect(page.locator("tr", { hasText: "Silver Anchor, prime" })).toContainText("RFP Dec 18");
  await page.goto(`${PAGE}#deck/lmcw`);
  const slide = page.locator("#slide-lmcw");
  await expect(slide.locator("tr", { hasText: "Silver Anchor, prime" })).toContainText(/G2.*\$75\.0M.*45%/);
  await expect(slide).toContainText("Typed before adding a pursuit.");
  await expect(slide.locator("table.mini tbody tr")).toHaveCount(6);

  await page.goto(`${PAGE}#entry/lmcw`);
  await page.getByRole("button", { name: "Remove pursuit 7" }).click();
  await expect(page.locator("[data-pursuit]")).toHaveCount(6);
  // A unit without the table can start one.
  await page.locator("#entry-unit").selectOption("cir");
  await expect(page.locator("#pursuit-list")).toHaveCount(0);
  await page.getByRole("button", { name: "Add a must wins and lily pads table" }).click();
  await expect(page.locator("[data-pursuit]")).toHaveCount(1);
});

test("the deck shows each unit's slide like the slide it replaces", async ({ page }) => {
  const errors = await open(page, { view: "deck" });
  await expect(page.locator("h1")).toHaveText("Deck");
  await expect(page.locator(".slide")).toHaveCount(20);
  await expect(page.locator(".deck-section")).toHaveText(["SPG&AP Operations", "Strategy, Platform and Growth", "Astrion Park"]);
  await expect(page.locator("#slide-cir th[scope=col]")).toHaveText(["Topic", "Stoplight", "Progress and metrics", "Actions (owner and due date)"]);
  // The scorecard row gives each figure with its change from last week.
  await expect(page.locator("#slide-cir [data-slide-figures] li")).toHaveText([/^Qualified pipeline: \$[\d.]+B \(.+ vs last week\)$/, /^YTD bookings: \$158\.3M \(\+\$12\.4M vs last week\)$/]);
  await expect(page.locator("#slide-seg tr[data-slide-row] th")).toHaveText(["Weekly action status", "Weekly risks & issues", "Upcoming meetings", "Team topics and highlights", "Weekly top priorities", "Watch items"]);

  // A unit that has not reported shows last week's report, labeled, with no stoplights.
  const army = page.locator("#slide-army");
  await expect(army.locator(".slide-state")).toContainText("Not reported");
  await expect(army.locator(".slide-state")).toContainText("Showing the report for the week of Nov 23");
  await expect(army.locator('tr[data-slide-row="action"] td').first()).toHaveText("Not reported");
  await expect(army.locator("tr[data-slide-row] .status")).toHaveCount(0);

  await page.locator("#deck-unit").selectOption("product-development");
  await expect(page.locator(".slide")).toHaveCount(1);
  const slide = page.locator("#slide-product-development");
  await expect(slide.locator(".slide-title")).toContainText("Product Development");
  await expect(slide.locator(".slide-title .slide-lead")).toHaveText("Hannah Ortiz");
  const risks = slide.locator('tr[data-slide-row="risks"]');
  await expect(risks).toContainText("Critical Action Needed");
  await expect(risks).toContainText("Was Mitigate");
  await expect(risks).toContainText("Get a firm delivery date from the Granite Relay vendor");
  await expect(risks.locator("[data-slide-action] .status")).toHaveText("Past due");
  await expect(slide.locator(".slide-help")).toContainText("Approval to expedite the Granite Relay vendor order.");
  await expect(slide).toContainText("Expedite the Granite Relay vendor delivery (needed by Dec 4)");
  // Text carried forward word for word says since when.
  await page.locator("#deck-unit").selectOption("government-relations");
  await expect(page.locator("#slide-government-relations .since").first()).toContainText("Unchanged since the week of");

  await page.getByRole("button", { name: "Next unit" }).click();
  await expect(page.locator(".slide")).toHaveAttribute("data-slide", "strategy-growth-marketing");
  await page.getByRole("button", { name: "Previous unit" }).click();
  await expect(page.locator(".slide")).toHaveAttribute("data-slide", "government-relations");
  await page.locator("#slide-government-relations").getByRole("link", { name: "Update" }).click();
  await expect(page.locator("h1")).toHaveText("Weekly entry");
  await expect(page.locator("#entry-unit")).toHaveValue("government-relations");
  expect(errors).toEqual([]);
});

test("trends draw the scorecard, reporting, stoplights and actions over twelve weeks", async ({ page }) => {
  const errors = await open(page, { view: "trends" });
  for (const id of ["chart-main", "chart-reported", "chart-stoplights", "chart-actions"]) await expect(page.locator(`#${id} svg`)).toHaveAttribute("role", "img");
  await expect(page.locator("#chart-main .dot")).toHaveCount(12);
  await expect(page.locator("#chart-reported .bar")).toHaveCount(12);
  await expect(page.locator("#chart-main-title")).toHaveText("Qualified pipeline · Mission areas, total");
  const box = await page.locator("#chart-main svg").boundingBox();
  await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2);
  await expect(page.locator("#chart-main .tip")).toContainText("Week of Nov 30");
  await page.locator("#chart-reported").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#chart-reported .tip")).toContainText("15 of 20");

  await page.locator("#trend-scope").selectOption("unit:lmcw");
  await expect(page.locator("#trend-figure option")).toHaveCount(6);
  await page.locator("#trend-figure").selectOption("opps");
  await expect(page.locator("#chart-main-title")).toHaveText("Qualified opportunities · LMCW");
  await page.getByRole("button", { name: "Show as table" }).click();
  await expect(page.locator("#trend-table tbody tr")).toHaveCount(12);
  await page.locator("#trend-scope").selectOption("kind:Account");
  await expect(page.locator("#trend-figure option")).toHaveCount(2);

  // One unit's stoplights week by week. A week with no report is an empty cell.
  await expect(page.locator("#history-unit")).toHaveValue("product-development");
  await expect(page.locator("#history-table tbody tr")).toHaveCount(2);
  const last = page.locator("#history-table tbody tr").nth(1).locator("td").last();
  await expect(last).toHaveClass(/tone-bad/);
  await expect(last.locator(".sr-only")).toHaveText("Nov 30: Critical Action Needed");
  await expect(page.locator(".hist-range")).toHaveText("Weeks run left to right, from Sep 14 to Nov 30");
  await page.locator("#history-unit").selectOption("army");
  await expect(page.locator("#history-table tbody tr").first().locator("td").last()).toHaveClass(/none/);
  expect(errors).toEqual([]);
});

test("actions are added, closed, filtered and downloaded", async ({ page }) => {
  await open(page, { view: "actions" });
  await expect(page.locator(".tiles .tile")).toHaveCount(5);
  const open0 = Number(await tileValue(page, "open").textContent());
  const late = Number(await tileValue(page, "late").textContent());
  expect(late).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Add action" }).click();
  await expect(page.locator("#actions-add-errors")).toContainText("Describe the action.");
  await expect(page.locator("#actions-add-errors")).toContainText("Name the owner.");
  await page.locator("#new-title").fill("Confirm the range safety officer");
  await page.locator("#new-unit").selectOption("sw");
  await page.locator("#new-owner").fill("Dana");
  await page.getByRole("button", { name: "Add action" }).click();
  await expect(page.locator("#toast")).toContainText("added for Dana");
  await expect(tileValue(page, "open")).toHaveText(String(open0 + 1));
  await page.locator("#filter-unit").selectOption("sw");
  const row = page.locator("#action-table tr", { hasText: "Confirm the range safety officer" });
  await expect(row).toContainText("Action status");

  await row.locator("select").selectOption("Done");
  await expect(tileValue(page, "open")).toHaveText(String(open0));
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator("#action-table")).toContainText("Confirm the range safety officer");
  await page.locator("#filter-unit").selectOption("");
  await page.getByRole("button", { name: "Past due", exact: true }).click();
  await expect(page.locator("#action-count")).toHaveText(`${late} ${late === 1 ? "action" : "actions"}`);
  await page.locator("#filter-search").fill("zzz");
  await expect(page.getByText("No actions match")).toBeVisible();
  await page.locator("#filter-search").fill("");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  expect((await download).suggestedFilename()).toBe("actions-2026-12-02.csv");
});

test("a unit is added and a lead is changed on the Units screen", async ({ page }) => {
  await open(page, { view: "units" });
  await expect(page.locator(".view-head .label")).toHaveText("20 units in 3 sections · 15 reported this week");
  await expect(page.locator("tr[data-template]")).toHaveCount(3);
  await page.locator("#unit-name").fill("navy");
  await page.getByRole("button", { name: "Add unit" }).click();
  await expect(page.locator("#units-add-errors")).toContainText("navy is already a unit.");
  await expect(page.locator("#units-add-errors")).toContainText("Name the lead.");

  await page.locator("#unit-name").fill("Space Systems");
  await page.locator("#unit-lead").fill("Pat Lee");
  await page.locator("#unit-group").selectOption("spg");
  await page.locator("#unit-template").selectOption("mission");
  await page.getByRole("button", { name: "Add unit" }).click();
  await expect(page.locator("#toast")).toContainText("Space Systems added");
  const row = page.locator('#unit-table tr[data-unit="space-systems"]');
  await expect(row).toContainText("Pat Lee");
  await expect(row).toContainText("6 topics, scorecard");
  await expect(row).toContainText("Not reported");

  await page.locator("#lead-unit").selectOption("navy");
  await page.locator("#lead-name").fill("Robin Vale");
  await page.getByRole("button", { name: "Change lead" }).click();
  await expect(page.locator('#unit-table tr[data-unit="navy"]')).toContainText("Robin Vale");

  await row.getByRole("link", { name: "Report" }).click();
  await expect(page.locator("#entry-unit")).toHaveValue("space-systems");
  await expect(page.locator('[data-entry-state="blank"]')).toBeVisible();
  await expect(page.locator(".topic-title")).toHaveCount(6);
  await nav(page, "summary");
  await expect(tileValue(page, "reported")).toHaveText("15 of 21");
  // It was not expected last week.
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(tileValue(page, "reported")).toContainText("of 20");

  await page.reload();
  await nav(page, "units");
  await expect(page.locator('#unit-table tr[data-unit="space-systems"]')).toBeVisible();
  page.once("dialog", d => d.accept());
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.locator("#toast")).toContainText("Demo data reset");
  await nav(page, "units");
  await expect(page.locator('#unit-table tr[data-unit="space-systems"]')).toHaveCount(0);
  await expect(page.locator('#unit-table tr[data-unit="navy"]')).toContainText("Elena Vasquez");
});

test("opening remarks are edited on the summary, and past weeks are read only", async ({ page }) => {
  await open(page);
  await expect(page.locator("#remarks-list li")).toHaveCount(2);
  await page.getByRole("button", { name: "Edit" }).click();
  await page.locator("#remarks-text").fill("Budget review on Thursday\nNew proposal tool pilot\n");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("#remarks-list li")).toHaveText(["Budget review on Thursday", "New proposal tool pilot"]);

  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page.locator(".view-head .label")).toContainText("Week of Nov 23, 2026");
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await nav(page, "entry");
  await expect(page.getByText("Past weeks are read only.")).toBeVisible();
  await expect(page.locator('#entry-form button[type="submit"]')).toBeDisabled();
  await expect(page.locator("#stop-action")).toBeDisabled();
  await expect(page.locator("[data-action='row-add-action']")).toHaveCount(0);
  await page.getByRole("button", { name: "This week" }).click();
  await expect(page.locator("#stop-action")).toBeEnabled();
});

test("the How to screen walks a lead and a leader through the app", async ({ page }) => {
  await open(page, { view: "entry" });
  await page.getByRole("link", { name: "How to fill this in" }).click();
  await expect(page.locator("h1")).toHaveText("How to use SPG-EPGR");
  for (const title of ["Report your unit's week", "Keep your actions current", "Ask for help, or raise a decision with an SBAR", "Add a unit or change a lead", "Read the summary", "Run the meeting from the deck", "Follow the trends", "On a laptop, tablet or phone"]) {
    await expect(page.locator("h2", { hasText: title })).toBeVisible();
  }
  // The guide covers every screen in the menu, so a new screen needs its own instructions.
  const guide = (await page.locator('[data-region="view"]').innerText()).toLowerCase();
  const screens = (await page.locator(".nav-item[data-nav]").allInnerTexts()).map(name => name.trim()).filter(name => name !== "How to");
  expect(screens).toEqual(["Summary", "Weekly entry", "Deck", "Trends", "Action items", "Units"]);
  for (const name of screens) expect(guide, `the How to screen covers ${name}`).toContain(name.toLowerCase());
  // It names the buttons as the screens label them.
  for (const [view, label] of [["entry/lmcw", "Add a pursuit"], ["entry/cir", "Add a must wins and lily pads table"], ["trends", "Show as table"], ["deck", "Next unit"]]) {
    expect(guide).toContain(label.toLowerCase());
    await page.goto(`${PAGE}#${view}`);
    await expect(page.getByRole("button", { name: label }).first()).toBeVisible();
  }
  await page.goto(`${PAGE}#guide`);
  await expect(page.locator(".steps li", { hasText: "must wins and lily pads" }).first()).toContainText("Add a pursuit");
  await page.getByRole("link", { name: "Open trends" }).click();
  await expect(page.locator("h1")).toHaveText("Trends");
  await page.goto(`${PAGE}#guide`);
  await expect(page.locator(".steps li", { hasText: "Recommendation" })).toContainText("what happens if no one decides by then");
  await page.getByRole("link", { name: "Open the deck" }).click();
  await expect(page.locator("h1")).toHaveText("Deck");
});

test("a save from an earlier version of the page is replaced with fresh demo data", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("weekly-review:demo:v1", JSON.stringify({ version: 2, anchorWeek: "2026-11-30", entries: {}, actions: [], nextActionId: 1, people: [], programs: [] }));
  });
  const errors = await open(page);
  await expect(tileValue(page, "reported")).toHaveText("15 of 20");
  await expect(page.locator("[data-decision]")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("the walkthrough on the How to screen plays every step on the app itself, with no sound", async ({ page }) => {
  // With motion turned off each step is a cut, so every step can be checked at once.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors = await open(page, { view: "guide" });
  const stage = page.locator("#tour-stage");
  const frame = page.frameLocator("#tour-frame");
  await expect(page.locator("h2", { hasText: "Watch how it works" })).toBeVisible();
  await expect(page.locator(".block-sub", { hasText: "walkthrough" })).toHaveText("A walkthrough of every screen in 20 steps, about three minutes, with no sound");
  await expect(stage).toHaveAttribute("data-state", "idle");
  await expect(page.getByRole("button", { name: "Play the walkthrough" })).toBeVisible();
  await expect(page.locator("#tour-count")).toHaveText("20 steps in 3 parts");

  // The picture is this same page in a frame, drawn live from fresh demo data. Nobody can tab into it or select in it.
  const holder = page.locator("#tour-frame");
  await expect(holder).toHaveAttribute("src", /spg-epgr\.html\?tour=1#summary$/);
  await expect(holder).toHaveAttribute("inert", "");
  await expect(holder).toHaveAttribute("aria-hidden", "true");
  await expect(holder).toHaveCSS("pointer-events", "none");
  await expect(frame.locator("h1")).toHaveText("Weekly summary");
  await expect(frame.locator('[data-region="alert"]')).toContainText("5 units not reported");
  await expect(frame.locator("html")).toHaveClass(/is-tour/);

  // Nothing here can make a sound: no audio or video element on the page or in the frame.
  await expect(page.locator("audio, video")).toHaveCount(0);
  await expect(frame.locator("audio, video")).toHaveCount(0);

  const jumps = page.locator(".tour-jump");
  await expect(jumps).toHaveCount(20);
  await expect(page.locator(".tour-parts h3")).toHaveText(["Report your unit's week", "Read the summary", "Run the meeting and follow through"]);
  const titles = await jumps.locator("span:last-child").allTextContents();
  for (let i = 0; i < 20; i++) {
    await (i === 0 ? jumps.first() : page.locator('[data-action="tour-next"]')).click();
    await expect(stage).toHaveAttribute("data-step", String(i));
    await expect(stage, `step ${i + 1} plays to its end`).toHaveAttribute("data-done", "true");
    await expect(page.locator("#tour-count")).toHaveText(new RegExp(`^Step ${i + 1} of 20 · `));
    await expect(page.locator("#tour-step-title")).toHaveText(titles[i]);
    await expect(jumps.nth(i)).toHaveAttribute("aria-current", "step");
    // The ring marks what the step is about, and the camera has it in the picture.
    const ring = frame.locator(".tour-ring");
    await expect(ring).toBeVisible();
    expect(await ring.evaluate(el => { const r = el.getBoundingClientRect(); return r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; }), `step ${i + 1} shows its subject`).toBe(true);
    // The steps build on one another: the entry written in the first part is the one the summary and the deck show.
    if (i === 6) await expect(frame.locator('.topic[data-row="risks"] .act-title').last()).toHaveText("Get a quote for a second test stand");
    if (i === 9) await expect(frame.locator("[data-entry-state]")).toContainText("Reported");
    if (i === 10) await expect(frame.locator('[data-region="alert"]')).toContainText("4 units not reported");
    if (i === 12) await expect(frame.locator(".block", { hasText: "Decisions requested" }).first()).toContainText("Lease a second test stand");
    if (i === 13) await expect(frame.locator('#unit-grid tr[data-unit="army"]')).toContainText("Reported");
    if (i === 16) await expect(frame.locator(".slide").first()).toContainText("Navy");
  }
  await expect(page.locator('[data-action="tour-next"]')).toBeDisabled();
  await expect(page.locator("#tour-progress")).toHaveAttribute("aria-valuenow", "20");

  // A step chosen out of order starts from fresh demo data and applies the steps before it.
  await jumps.nth(2).click();
  await expect(stage).toHaveAttribute("data-step", "2");
  await expect(stage).toHaveAttribute("data-done", "true");
  await expect(frame.locator("h1")).toHaveText("Weekly entry");
  await expect(frame.locator("#stop-risks")).toHaveValue("Mitigate");
  await expect(frame.locator("[data-entry-state]")).toContainText("Not reported");
  await page.locator('[data-action="tour-prev"]').click();
  await expect(stage).toHaveAttribute("data-step", "1");
  await expect(stage).toHaveAttribute("data-done", "true");

  // The frame follows the theme.
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(frame.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Light theme" }).click();
  await expect(frame.locator("html")).toHaveAttribute("data-theme", "light");

  // What the walkthrough did stayed in the frame: the visitor's own demo data is as it was.
  await nav(page, "summary");
  await expect(page.locator('[data-region="alert"]')).toContainText("5 units not reported");
  await expect(page.locator('#unit-grid tr[data-unit="army"]')).toContainText("Not reported");
  expect(errors).toEqual([]);
});

test("the walkthrough plays by itself with motion, pauses, and starts over", async ({ page }) => {
  const errors = await open(page, { view: "guide" });
  const stage = page.locator("#tour-stage");
  const frame = page.frameLocator("#tour-frame");
  const toggle = page.locator("#tour-toggle");
  // The player and the page in the frame hand over to each other as a step plays, so the test's clock moves in
  // half seconds, as real time does, and not in one jump.
  const tick = async seconds => { for (let k = 0; k < seconds * 2; k++) await page.clock.runFor(500); };
  await expect(frame.locator("h1")).toHaveText("Weekly summary");
  await page.getByRole("button", { name: "Play the walkthrough" }).click();
  await expect(toggle).toHaveText("Pause");
  await expect(stage).toHaveAttribute("data-state", "on");
  await expect(stage).toHaveAttribute("data-step", "0");
  // The pointer and the camera move: the page in the frame is zoomed and shifted, and the pointer is shown.
  await tick(4);
  await expect(frame.locator(".tour-pointer")).toBeVisible();
  expect(await frame.locator(".shell").evaluate(el => el.style.transform)).toMatch(/^translate\(-?\d+px, -?\d+px\) scale\(1\.\d+\)$/);
  // It moves on by itself.
  await tick(26);
  const reached = Number(await stage.getAttribute("data-step"));
  expect(reached).toBeGreaterThanOrEqual(2);
  expect(reached).toBeLessThanOrEqual(4);
  // Pause holds the step it is on.
  await toggle.click();
  await expect(toggle).toHaveText("Play");
  const held = await stage.getAttribute("data-step");
  await tick(20);
  await expect(stage).toHaveAttribute("data-step", held);
  // Play goes on from there.
  await toggle.click();
  await expect(toggle).toHaveText("Pause");
  await tick(30);
  expect(Number(await stage.getAttribute("data-step"))).toBeGreaterThan(Number(held));
  // Start over returns to the opening picture and its caption.
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(stage).toHaveAttribute("data-state", "idle");
  await expect(toggle).toHaveText("Play");
  await expect(page.locator("#tour-count")).toHaveText("20 steps in 3 parts");
  await expect(page.locator("#tour-step-title")).toHaveText("From the weekly entry to the meeting");
  await expect(frame.locator("h1")).toHaveText("Weekly summary");
  await expect(frame.locator('[data-region="alert"]')).toContainText("5 units not reported");
  await expect(frame.locator(".tour-ring")).toBeHidden();
  await tick(8);
  await expect(stage).toHaveAttribute("data-state", "idle");

  // On a phone the stage shows the phone layout, and the page still has no sideways scroll.
  await page.setViewportSize({ width: 390, height: 800 });
  await tick(1);
  await expect(page.locator("#tour-frame")).toHaveCSS("width", "400px");
  await page.locator(".tour-jump").nth(11).click();
  await tick(20);
  await expect(stage).toHaveAttribute("data-done", "true");
  await expect(frame.locator("#drill")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

// Fonts differ from one machine to the next, and a table that only just fits in a narrow font overflows or stacks in
// a wide one. So everything is measured twice: in the machine's own font, and with its text spaced out to the width
// of a font 5% wider than the widest common system font. WIDE is the sample's width at 100px in such a font.
const SAMPLE = "Stoplights by unit Reported Mon Nov 30, 9:41 am Qualified pipeline $1.46B";
const WIDE = 3960;
for (const text of ["the machine's own font", "a wider font"]) {
  test(`no table needs sideways scrolling in ${text}: tables fit on a desktop and become stacked rows on a narrow screen`, async ({ page }) => {
    const errors = await open(page);
    if (text === "a wider font") {
      const spacing = await page.evaluate(([sample, wide]) => {
        const c = document.createElement("canvas").getContext("2d");
        c.font = `100px ${getComputedStyle(document.body).fontFamily}`;
        return Math.max(0, (wide - c.measureText(sample).width) / 100 / sample.length);
      }, [SAMPLE, WIDE]);
      await page.addStyleTag({ content: `* { letter-spacing: ${spacing.toFixed(4)}em !important; }` });
    }
    const showTrendTable = async () => {
      const toggle = page.locator('[data-action="toggle-table"]');
      if (await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
    };
    const states = [
      ["summary", () => page.locator('[data-tile="critical"]').click()], ["summary", () => page.locator('[data-tile="pastDue"]').click()],
      ["entry/army", null], ["entry/lmcw", null], ["deck", null], ["trends", showTrendTable], ["actions", null], ["units", null],
    ];
    const measure = () => page.evaluate(() => {
      const wraps = [...document.querySelectorAll(".table-wrap")].filter(el => el.getClientRects().length);
      const name = el => (el.querySelector("caption") || {}).textContent || "table";
      return {
        tables: wraps.length,
        overflowing: wraps.filter(el => el.scrollWidth - el.clientWidth > 1).map(name),
        stacked: wraps.filter(el => el.querySelector("table.is-stacked")).map(name),
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        cards: [...document.querySelectorAll(".pursuit, .topic, .slide, .card")].filter(el => el.scrollWidth > el.clientWidth + 1).length,
        // A next action is read in full: its field wraps and grows instead of scrolling.
        clipped: [...document.querySelectorAll(".pursuit textarea")].filter(el => el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 1).map(el => el.id),
      };
    });
    for (const width of [1920, 1536, 1440, 1280, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${PAGE}#guide`);
      for (const [view, act] of states) {
        await page.goto(`${PAGE}#${view}`);
        await expect(page.locator(`[data-region="view"][data-view="${view.split("/")[0]}"]`)).toBeVisible();
        if (act) await act();
        const m = await measure();
        if (!view.startsWith("entry")) expect(m.tables, `tables to measure on ${view} at ${width}px`).toBeGreaterThan(0);
        expect(m.overflowing, `tables wider than their card on ${view} at ${width}px`).toEqual([]);
        expect(m.page, `sideways page scroll on ${view} at ${width}px`).toBeLessThanOrEqual(0);
        expect(m.cards, `cards with content wider than they are on ${view} at ${width}px`).toBe(0);
        expect(m.clipped, `next actions cut off on ${view} at ${width}px`).toEqual([]);
        if (view === "entry/lmcw") await expect(page.locator(".pursuit textarea")).toHaveCount(6);
        // On a desktop every table stays a table.
        if (width >= 1280) expect(m.stacked, `stacked tables on ${view} at ${width}px`).toEqual([]);
      }
    }

    // On a phone the unit grid is stacked: each value sits with the heading of its column, and it is still a table to a screen reader.
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`${PAGE}#summary`);
    const grid = page.locator("#unit-grid");
    await expect(grid).toHaveClass(/is-stacked/);
    await expect(grid).toHaveAttribute("role", "table");
    const cell = grid.locator('tr[data-unit="cir"] td').first();
    const label = await cell.getAttribute("data-label");
    expect(await grid.locator("thead th").allTextContents()).toContain(label);
    await expect(cell).toHaveAttribute("role", "cell");
    expect(await cell.evaluate(el => getComputedStyle(el, "::before").content)).toBe(JSON.stringify(label));
    // The whole of a cell's content sits in one box next to that heading.
    await expect(cell.locator("> .cell-box")).toHaveCount(1);
    expect(await cell.evaluate(el => el.childNodes.length)).toBe(1);
    // Widening the window turns it back into a table, and narrowing it stacks it again.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.clock.runFor(300);
    await expect(grid).not.toHaveClass(/is-stacked/);
    await page.setViewportSize({ width: 390, height: 900 });
    await page.clock.runFor(300);
    await expect(grid).toHaveClass(/is-stacked/);
    expect(errors).toEqual([]);
  });
}

for (const theme of ["light", "dark"]) {
  test(`house rules hold on every screen in the ${theme} theme`, async ({ page }) => {
    await open(page, { theme });
    for (const view of VIEWS) {
      await nav(page, view);
      await expect(page.locator(`[data-region="view"][data-view="${view}"]`)).toBeVisible();
      if (view === "summary") await page.locator('[data-tile="critical"]').click();
      const report = await page.evaluate(() => {
        const problems = [];
        // Table text is easy to read: 12 px at the least, inputs included.
        for (const el of document.querySelectorAll("table.data *")) {
          if (!el.getClientRects().length || el.closest(".sr-only")) continue;
          const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || ["INPUT", "SELECT"].includes(el.tagName);
          if (!own) continue;
          const px = parseFloat(getComputedStyle(el).fontSize);
          if (px < 11.9) problems.push(`table text at ${px}px: ${el.textContent.trim().slice(0, 30)}`);
        }
        // No title, subtitle or table header ends in a period or joins two sentences with one.
        for (const el of document.querySelectorAll("h1, h2, h3, h4, th, .view-head .label, .block-sub, .label")) {
          const text = el.textContent.trim();
          if (/\.$|\.\s+\S/.test(text)) problems.push(`title or subtitle has a period: ${text}`);
        }
        // A stoplight is never color alone: each chip and each history cell carries its words.
        for (const el of document.querySelectorAll(".chip, td.hist")) {
          if (!el.querySelector(".sr-only")) problems.push("a stoplight with no words");
        }
        const text = document.body.innerText;
        if (/—/.test(text)) problems.push("em dash in the copy");
        if (/!/.test(text)) problems.push("exclamation point in the copy");
        return problems;
      });
      expect(report, `${view} in ${theme}`).toEqual([]);
    }
  });
}

test("a phone shows every screen without sideways page scrolling", async ({ page }) => {
  await open(page, { width: 390 });
  for (const view of VIEWS) {
    await nav(page, view);
    await expect(page.locator(`[data-region="view"][data-view="${view}"]`)).toBeVisible();
    if (view === "summary") await page.locator('[data-tile="reported"]').click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, view).toBeLessThanOrEqual(0);
  }
  await page.goto(`${PAGE}#entry/lmcw`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
