import { expect, test } from "@playwright/test";

// The SPG-EPGR weekly review demo, driven through the page at a fixed date. Its model is tested in tests/spg-epgr.test.mjs;
// these tests check what a person sees and does, and the brand rules read from computed styles.

const PAGE = "../spg-epgr.html";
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
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(243, 244, 246)");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(13, 17, 23)");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Light theme" })).toBeVisible();
});

test("the summary shows who is missing, the week's figures and a narrative built from them", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("h1")).toHaveText("Weekly summary");
  await expect(page.locator(".nav-app")).toHaveText("SPG-EPGR");
  await expect(page).toHaveTitle("Weekly summary · SPG-EPGR demo");
  await expect(page.locator('[data-region="alert"]')).toContainText(/2 entries missing · 1 decision requested · \d+ action items? past due/);
  const decision = page.locator("[data-decision]");
  await expect(decision).toHaveCount(1);
  await expect(decision.locator("h3")).toHaveText("Expedite the Granite Relay vendor delivery");
  await expect(decision).toContainText("Casey Morgan · Granite Relay · Decision needed by Dec 4");
  for (const part of ["Situation", "Background", "Assessment", "Recommendation"]) await expect(decision.locator("dt", { hasText: part })).toBeVisible();
  await expect(page.locator('tr[data-milestone="granite-relay"]')).toContainText("Moved 28 days later");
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
  // Riley owns projects only: no pursuit figures, and a milestone for each project.
  await expect(page.locator("#metric-pipeline")).toHaveCount(0);
  await expect(page.locator("#milestone-tidewater")).not.toHaveValue("");

  await page.locator("#metric-openReqs").fill("7");
  await expect(page.locator('[data-change-for="openReqs"]')).toContainText(/[+\u2212]\d|No change/);
  await page.locator("#milestone-date-tidewater").fill("2027-01-15");
  await page.locator("#status-tidewater").selectOption("At risk");
  await page.locator("#note-tidewater").fill("");
  await page.locator("#entry-asks").fill("Approve the Tidewater staffing plan.");
  await page.getByRole("button", { name: "Submit entry" }).click();
  await expect(page.locator("#entry-errors")).toContainText("Tidewater is At risk. Add a note that says why.");
  await expect(page.locator("#note-tidewater")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#note-tidewater")).toBeFocused();

  await page.locator("#note-tidewater").fill("Two engineers moved to another program.");
  // A decision item with a part left out is held back until it is complete.
  await page.locator("#sbar-0-title").fill("Backfill two Tidewater engineers.");
  await page.locator("#sbar-0-situation").fill("Two engineers moved to another program this week.");
  await page.getByRole("button", { name: "Submit entry" }).click();
  await expect(page.locator("#entry-errors")).toContainText("Decision item 1 needs a background.");
  await page.locator("#sbar-0-background").fill("The customer review is in five weeks.");
  await page.locator("#sbar-0-assessment").fill("I assess the review date at risk without two engineers.");
  await page.locator("#sbar-0-recommendation").fill("Approve two contract engineers this week.");
  await page.locator("#sbar-0-neededBy").fill("2026-12-03");
  await page.getByRole("button", { name: "Submit entry" }).click();
  await expect(page.locator('[data-entry-state="submitted"]')).toContainText("Tue Dec 1");
  await expect(page.locator("#toast")).toContainText("Entry submitted for Riley Brooks");

  await page.locator('[data-nav="summary"]').click();
  await expect(page.locator('[data-tile="entries"] .tile-value')).toHaveText("7 of 8");
  await expect(page.locator('tr[data-person="p3"]')).toContainText("Submitted");
  await expect(page.locator('tr[data-program="tidewater"]')).toContainText("At risk");
  await expect(page.getByText("Approve the Tidewater staffing plan.")).toBeVisible();
  await expect(page.locator('[data-region="alert"]')).toContainText("1 entry missing · 2 decisions requested");
  // Decisions are ordered by date: Riley's, needed by Dec 3, comes first, and its title lost the closing period.
  await expect(page.locator("[data-decision] h3").first()).toHaveText("Backfill two Tidewater engineers");

  // The entry is kept in this browser.
  await page.reload();
  await expect(page.locator('[data-tile="entries"] .tile-value')).toHaveText("7 of 8");
});

test("each figure on the summary drills down by person and links to its trend", async ({ page }) => {
  await open(page);
  const tile = page.locator('[data-tile="pipeline"]');
  await expect(tile).toHaveAttribute("aria-expanded", "false");
  await tile.click();
  await expect(tile).toHaveAttribute("aria-expanded", "true");
  const drill = page.locator("#drill");
  await expect(drill.locator("h2")).toHaveText("Qualified pipeline · by person");
  await expect(drill.locator("tr[data-drill-row]")).toHaveCount(3);
  const total = await tile.locator(".tile-value").textContent();
  await expect(drill.locator("tr.total-row")).toContainText(total);

  // A running figure shows whose number was repeated from last week.
  await page.locator('[data-tile="openReqs"]').click();
  await expect(drill.locator("h2")).toHaveText("Open requisitions · by person");
  await expect(drill.locator("tr[data-drill-row]")).toHaveCount(8);
  await expect(drill.locator('tr[data-drill-row="p3"]')).toContainText("Last week's figure repeated");

  await page.locator('[data-tile="entries"]').click();
  await expect(drill.locator('tr[data-drill-row="p6"]')).toContainText("Missing");

  // The drill-down follows the week.
  await page.locator('[data-tile="openReqs"]').click();
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(drill.locator(".block-sub")).toContainText("week of Nov 23");

  await drill.getByRole("button", { name: "Twelve-week trend" }).click();
  await expect(page.locator("h1")).toHaveText("Trends");
  await expect(page.locator('[data-action="trend-metric"][data-key="openReqs"]')).toHaveAttribute("aria-pressed", "true");

  await page.locator('[data-nav="summary"]').click();
  await page.locator("#drill").getByRole("button", { name: "Close" }).click();
  await expect(page.locator("#drill")).toBeHidden();
  await expect(page.locator('[data-tile="openReqs"]')).toBeFocused();
});

test("a new person and a new project are added on the Team screen and appear everywhere", async ({ page }) => {
  await open(page, { view: "team" });
  await expect(page.locator(".view-head .label")).toHaveText("8 people · 4 pursuits · 8 projects · 2 activities · 1 closed");
  await page.getByRole("button", { name: "Add person" }).click();
  await expect(page.locator("#team-person-errors")).toContainText("Enter the person's name.");
  await page.locator("#team-name").fill("Jordan Avery");
  await page.locator("#team-role").fill("Engineer");
  await page.getByRole("button", { name: "Add person" }).click();
  await expect(page.locator("#team-person-errors")).toContainText("Jordan Avery is already on the team.");

  await page.locator("#team-name").fill("Pat Lee");
  await page.locator("#team-role").fill("Systems engineer");
  await page.locator("#team-projects").fill("Delta Bridge\nIndia Works");
  await page.locator("#team-activities").fill("Mentoring program");
  await page.getByRole("button", { name: "Add person" }).click();
  await expect(page.locator("#toast")).toContainText("Pat Lee added to the team");
  const row = page.locator('tr[data-person="p9"]');
  for (const item of ["Delta Bridge (Project)", "India Works (Project)", "Mentoring program (Activity)"]) await expect(row).toContainText(item);
  await expect(row).toContainText("Missing");

  await page.locator("#program-names").fill("Echo Ridge\nFoxtrot Line");
  await page.locator("#program-kind").selectOption("Pursuit");
  await page.locator("#program-owner").selectOption("p9");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator("#toast")).toContainText("2 items added for Pat Lee");
  for (const item of ["Echo Ridge (Pursuit)", "Foxtrot Line (Pursuit)"]) await expect(row).toContainText(item);

  await page.locator('[data-nav="summary"]').click();
  await expect(page.locator('[data-tile="entries"] .tile-value')).toHaveText("6 of 9");
  await page.locator('[data-nav="entry"]').click();
  await page.locator("#entry-person").selectOption("p9");
  await expect(page.locator('[data-entry-state="blank"]')).toBeVisible();
  await expect(page.locator("#status-delta-bridge")).toBeVisible();
  await expect(page.locator("#milestone-delta-bridge")).toBeVisible();
  await expect(page.locator("#status-echo-ridge")).toBeVisible();
  await expect(page.locator("#status-foxtrot-line")).toBeVisible();
  await expect(page.locator("#milestone-mentoring-program")).toHaveAttribute("placeholder", "Next step");
  await expect(page.locator("#metric-pipeline")).toBeVisible();
  await page.locator('[data-nav="trends"]').click();
  await expect(page.locator("#chart-entries .bar")).toHaveCount(12);

  await page.reload();
  await page.locator('[data-nav="team"]').click();
  await expect(page.locator('tr[data-person="p9"]')).toBeVisible();
  page.once("dialog", d => d.accept());
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await page.locator('[data-nav="team"]').click();
  await expect(page.locator('tr[data-person="p9"]')).toHaveCount(0);
});

test("a person adds several pursuits, projects and activities from their entry without losing what they typed", async ({ page }) => {
  await open(page, { view: "entry" });
  await expect(page.locator("#entry-person")).toHaveValue("p3");
  await page.locator("#metric-openReqs").fill("9");
  await page.locator("#note-tidewater").fill("Typed before adding anything.");

  await page.locator("#entry-new-name").fill("Tidewater");
  await page.locator("#entry-new-name").press("Enter");
  await expect(page.locator("#entry-program-errors")).toContainText("Tidewater is already on the team.");

  await page.locator("#entry-new-kind").selectOption("Pursuit");
  await page.locator("#entry-new-name").fill("Juliet Harbor");
  await page.locator("#entry-new-name").press("Enter");
  await expect(page.locator("#toast")).toContainText("Juliet Harbor added as a pursuit");
  await page.locator("#entry-new-name").fill("Kilo Point");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.locator("#entry-new-kind").selectOption("Activity");
  await page.locator("#entry-new-name").fill("Recruiting events");
  await page.locator("#entry-new-name").press("Enter");

  // Two new pursuits and an activity beside the two projects, and the typed figure and note are still there.
  await expect(page.locator("#status-juliet-harbor")).toBeVisible();
  await expect(page.locator("#status-kilo-point")).toBeVisible();
  await expect(page.locator("#milestone-recruiting-events")).toBeVisible();
  await expect(page.locator("h2", { hasText: "Pursuits" })).toBeVisible();
  await expect(page.locator("h2", { hasText: "Activities" })).toBeVisible();
  await expect(page.locator("#metric-openReqs")).toHaveValue("9");
  await expect(page.locator("#note-tidewater")).toHaveValue("Typed before adding anything.");
  await expect(page.locator("#metric-pipeline")).toBeVisible();
  await expect(page.locator('[data-entry-state="prefill"]')).toBeVisible();

  // Owning a pursuit now asks for pursuit figures; the entry submits with all of them.
  await page.locator("#metric-pipeline").fill("12.5");
  await page.locator("#metric-inWork").fill("1");
  await page.getByRole("button", { name: "Submit entry" }).click();
  await expect(page.locator("#toast")).toContainText("Entry submitted for Riley Brooks");
  await page.locator('[data-nav="summary"]').click();
  await page.locator('[data-tile="pipeline"]').click();
  await expect(page.locator('#drill tr[data-drill-row="p3"]')).toContainText("$12.5M");
});

test("a finished project closes from the entry form, shows on the summary and the Team screen, and reopens", async ({ page }) => {
  await open(page, { view: "summary" });
  await expect(page.locator('tr[data-closed="kestrel-link"]')).toContainText("Won");
  await page.locator('[data-nav="entry"]').click();
  await page.locator("#entry-person").selectOption("p2");
  await page.locator("#note-granite-relay").fill("Typed before closing anything.");
  await page.locator("#entry-person").selectOption("p1");
  await page.locator("#entry-person").selectOption("p2");
  await expect(page.locator('[data-entry-state="submitted"]')).toContainText("Sat Nov 28");
  await expect(page.locator("#note-granite-relay")).toHaveValue("Typed before closing anything.");
  await page.getByRole("button", { name: "Close Iron Meridian" }).click();
  await expect(page.locator("#close-outcome")).toBeFocused();
  await expect(page.locator("#close-outcome option")).toHaveText(["Complete", "Cancelled"]);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator('tr[data-closing="iron-meridian"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Close Iron Meridian" }).click();
  await page.locator("#close-outcome").selectOption("Complete");
  await page.getByRole("button", { name: "Close it" }).click();
  await expect(page.locator("#toast")).toContainText("Iron Meridian closed: complete");
  await expect(page.locator("#status-iron-meridian")).toHaveCount(0);
  await expect(page.locator("#note-granite-relay")).toHaveValue("Typed before closing anything.");

  await page.locator('[data-nav="summary"]').click();
  await expect(page.locator('tr[data-closed="iron-meridian"]')).toContainText("Complete");
  await expect(page.locator("#narrative")).toContainText("Iron Meridian closed: complete.");
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page.locator('tr[data-closed="iron-meridian"]')).toHaveCount(0);

  await page.locator('[data-nav="team"]').click();
  await expect(page.locator(".view-head .label")).toContainText("2 closed");
  await page.locator('tr[data-closed="iron-meridian"]').getByRole("button", { name: "Reopen" }).click();
  await expect(page.locator("#toast")).toContainText("Iron Meridian reopened");
  await expect(page.locator('tr[data-closed="iron-meridian"]')).toHaveCount(0);
  await page.locator('[data-nav="entry"]').click();
  await page.locator("#entry-person").selectOption("p2");
  await expect(page.locator("#status-iron-meridian")).toBeVisible();
});

test("Classic is the only style, and an older saved demo is replaced", async ({ page }) => {
  // A browser that chose another style, and holds a save from the first version, gets Classic and fresh data.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("weekly-review:style", "astrion");
    localStorage.setItem("weekly-review:demo:v1", JSON.stringify({ version: 1, anchorWeek: "2026-11-30", entries: {}, actions: [], nextActionId: 1 }));
  });
  const errors = await open(page);
  await expect(page.locator("html")).toHaveAttribute("data-style", "classic");
  await expect(page.locator("#style-select")).toHaveCount(0);
  await expect(page.locator("[data-decision]")).toHaveCount(1);
  await expect(page.locator('tr[data-closed="kestrel-link"]')).toBeVisible();
  const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(font).not.toContain("Archivo");
  const pill = word => page.locator("tr[data-person] .status", { hasText: word }).first().evaluate(el => getComputedStyle(el).backgroundColor);
  expect(await pill("Submitted")).not.toBe(await pill("Missing"));
  expect(errors).toEqual([]);
});

test("the summary tiles line up: one row of seven when wide, full rows of four or two when narrower", async ({ page }) => {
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
      // Every row is full: it starts at the left edge and ends at the right one.
      expect(Math.abs(row[0].left - gridLeft), `row starts at the edge at ${width}px`).toBeLessThanOrEqual(1);
      expect(Math.abs(row[row.length - 1].right - gridRight), `row ends at the edge at ${width}px`).toBeLessThanOrEqual(1);
      expect(row.some(t => t.overflow), `nothing spills out of a tile at ${width}px`).toBe(false);
    }
  }
});

test("the How to screen walks through entering a week, an SBAR and adding people", async ({ page }) => {
  await open(page, { view: "entry" });
  await page.getByRole("link", { name: "How to fill this in" }).click();
  await expect(page.locator("h1")).toHaveText("How to use SPG-EPGR");
  for (const title of ["Enter your week", "Raise a decision with an SBAR", "Keep your action items current", "Read the summary", "Add people, pursuits, projects and activities"]) {
    await expect(page.locator("h2", { hasText: title })).toBeVisible();
  }
  await expect(page.locator(".steps li", { hasText: "Recommendation" })).toContainText("what happens if no one decides by then");
  await page.getByRole("link", { name: "Open team" }).click();
  await expect(page.locator("h1")).toHaveText("Team");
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
  test(`house rules hold on every screen in the ${theme} theme`, async ({ page }) => {
    await open(page, { theme });
    for (const view of ["summary", "entry", "trends", "actions", "team", "guide"]) {
      await page.locator(`[data-nav="${view}"]`).click();
      await expect(page.locator(`[data-region="view"][data-view="${view}"]`)).toBeVisible();
      if (view === "summary") await page.locator('[data-tile="openReqs"]').click();
      const report = await page.evaluate(() => {
        const problems = [];
        // Table text is easy to read: 13 px or larger, inputs included.
        for (const el of document.querySelectorAll("table.data *")) {
          if (!el.getClientRects().length || el.closest(".sr-only")) continue;
          const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || ["INPUT", "SELECT"].includes(el.tagName);
          if (!own) continue;
          const px = parseFloat(getComputedStyle(el).fontSize);
          if (px < 12.9) problems.push(`table text at ${px}px: ${el.textContent.trim().slice(0, 30)}`);
        }
        // No title, subtitle or table header ends in a period or joins two sentences with one.
        for (const el of document.querySelectorAll("h1, h2, h3, th, .view-head .label, .block-sub, .label")) {
          const text = el.textContent.trim();
          if (/\.$|\.\s+\S/.test(text)) problems.push(`title or subtitle has a period: ${text}`);
        }
        const text = document.body.innerText;
        if (/\u2014/.test(text)) problems.push("em dash in the copy");
        if (/!/.test(text)) problems.push("exclamation point in the copy");
        return problems;
      });
      expect(report, `${view} in ${theme}`).toEqual([]);
    }
  });
}

test("a phone shows every screen without sideways page scrolling", async ({ page }) => {
  await open(page, { width: 390 });
  for (const view of ["summary", "entry", "trends", "actions", "team", "guide"]) {
    await page.locator(`[data-nav="${view}"]`).click();
    await expect(page.locator(`[data-region="view"][data-view="${view}"]`)).toBeVisible();
    if (view === "summary") await page.locator('[data-tile="pipeline"]').click();
    if (view === "entry") await page.getByRole("button", { name: "Close Tidewater" }).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, view).toBeLessThanOrEqual(0);
  }
});
