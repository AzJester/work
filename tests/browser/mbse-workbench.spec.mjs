import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// The model review workbench demo, driven through the page. Its logic is tested in tests/mbse-workbench.test.mjs; these
// tests check what a reviewer sees and does: the rules run on the text in the page, the gate stops what does not match,
// an accepted item carries a certificate, and every decision is entered in the ledger.

const PAGE = "../mbse-workbench.html";
const VIEWS = {
  overview: "Model review workbench", model: "System model", document: "Requirements document", requirements: "Requirement proposals",
  links: "Trace links", checks: "Model checks", ask: "Ask the model", ledger: "Review ledger", evaluation: "Evaluation", export: "Exports", guide: "How it works",
};

async function open(page, { view = "", width = 1440 } = {}) {
  await page.setViewportSize({ width, height: 900 });
  await page.clock.install({ time: new Date("2026-12-07T15:00:00Z") });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`${PAGE}${view ? `#${view}` : ""}`);
  await expect(page.locator('[data-region="view"] h1')).toBeVisible();
  return errors;
}
const nav = (page, view) => page.locator(`[data-nav="${view}"]`).click();
const item = (page, id) => page.locator(`[data-region="view"] article[data-item="${id}"]`);
const count = (page, view) => page.locator(`[data-nav="${view}"] .count`);
const sideways = page => page.evaluate(() => {
  const root = document.documentElement;
  const wide = [...document.querySelectorAll(".card, .item, table.data")].filter(el => el.scrollWidth > el.clientWidth + 1);
  return { page: root.scrollWidth - root.clientWidth, boxes: wide.length };
});

test("every screen opens with its title, and no title or subtitle ends in a period", async ({ page }) => {
  const errors = await open(page);
  // The name of the app and its version are at the top of every screen.
  await expect(page.locator('header [data-region="app-name"]')).toHaveText("Model Review Workbench");
  await expect(page.locator('header [data-region="version"]')).toHaveText(/^Version \d+\.\d+\.\d+$/);
  expect(await page.locator('header [data-region="app-name"]').evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(20);
  await expect(page.locator('[data-region="notice"]')).toContainText("every figure here are made up");
  await expect(page.locator('[data-region="notice"]')).toContainText("this page calls no model and sends nothing anywhere");
  await expect(page.locator("[data-nav]")).toHaveCount(Object.keys(VIEWS).length);
  for (const [view, title] of Object.entries(VIEWS)) {
    await nav(page, view);
    await expect(page.locator("h1")).toHaveText(title);
    await expect(page).toHaveTitle(`${title} · Model Review Workbench demo`);
    await expect(page.locator(`[data-nav="${view}"]`)).toHaveAttribute("aria-current", "page");
    await expect(page.locator('header [data-region="app-name"]')).toBeVisible();
    await expect(page.locator('header [data-region="version"]')).toBeVisible();
    const titles = await page.locator("h1, h2, h3, .subtitle, th, .tile-label, summary, .nav-item span:first-child, .brand-name, .version").allTextContents();
    expect(titles.length).toBeGreaterThan(5);
    expect(titles.filter(t => /[.!]\s*$/.test(t)), `${view}: no closing period`).toEqual([]);
    expect(await sideways(page), `${view}: nothing scrolls sideways`).toEqual({ page: 0, boxes: 0 });
  }
  expect(errors).toEqual([]);
});

test("light is the default theme and dark is a remembered choice", async ({ page }) => {
  await open(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(243, 244, 246)");
  await page.getByRole("button", { name: "Dark theme" }).click();
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(13, 17, 23)");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Light theme" })).toBeVisible();
});

test("the overview counts what the page read and what waits for review", async ({ page }) => {
  await open(page);
  const tile = key => page.locator(`[data-tile="${key}"] .tile-value`);
  await expect(tile("elements")).toHaveText("88");
  await expect(tile("sentences")).toHaveText("21");
  await expect(tile("findings")).toHaveText("10");
  await expect(tile("waiting")).toHaveText("41");
  await expect(tile("refused")).toHaveText("4");
  await expect(page.locator('[data-tile="refused"] .tile-label')).toHaveText("Proposals stopped at the gate");
  await expect(count(page, "requirements")).toHaveText("21");
  await expect(count(page, "links")).toHaveText("20");
  await page.getByRole("link", { name: "Model checks" }).click();
  await expect(page.locator("h1")).toHaveText("Model checks");
});

test("rules find the defects in the text on the page, and fixing the text removes a finding", async ({ page }) => {
  const errors = await open(page, { view: "checks" });
  await expect(page.locator("[data-finding]")).toHaveCount(10);
  await expect(page.getByRole("heading", { name: "10 findings from 8 rules" })).toBeVisible();
  const missing = page.locator('[data-finding="unsatisfied-requirement:Requirements::interceptRange"]');
  await expect(missing).toContainText("Found by a rule");
  await expect(missing).toContainText("SYS-006 interceptRange is not named by any satisfy statement.");
  // The explanation is marked as a language model's, apart from the finding itself.
  await expect(missing.locator(".ai")).toContainText("Language model, recorded");
  await expect(missing.locator(".ai")).toContainText("High priority");
  await expect(page.locator("[data-finding] .ai")).toHaveCount(10);
  await page.getByRole("button", { name: "By priority" }).click();
  await expect(page.locator("[data-finding]").first().locator(".ai")).toContainText("High priority");
  await expect(page.locator("[data-finding]").last().locator(".ai")).toContainText("Low priority");

  await nav(page, "model");
  const text = page.locator("#model-text");
  const model = await text.inputValue();
  await text.fill(model.replace("satisfy Requirements::mobility by Structure::CinderRidgeSystem;",
    "satisfy Requirements::mobility by Structure::CinderRidgeSystem;\n        satisfy Requirements::interceptRange by Structure::CinderRidgeSystem::interceptor;"));
  await page.getByRole("button", { name: "Check model" }).click();
  await expect(page.locator('[data-region="edited"]')).toContainText("You are looking at an edited model");
  await expect(count(page, "checks")).toHaveText("9");
  await expect(page.locator('[data-table="requirements"] tr', { hasText: "SYS-006" })).toContainText("Structure::CinderRidgeSystem::interceptor");
  await nav(page, "checks");
  await expect(page.locator("[data-finding]")).toHaveCount(9);
  await expect(missing).toHaveCount(0);

  // A new defect has no recorded explanation, and the page says so instead of making one up.
  await nav(page, "model");
  await page.locator("#model-text").fill(model.replace("            part recorder : DataRecorder;", "            part recorder : DataRecorder;\n            part jammer : NoiseJammer;"));
  await page.getByRole("button", { name: "Check model" }).click();
  await nav(page, "checks");
  const added = page.locator("[data-finding]", { hasText: "NoiseJammer" });
  await expect(added).toContainText("which is not in the model");
  await expect(added).toContainText("No recorded explanation covers this finding");
  await expect(added.locator(".ai")).toHaveCount(0);

  // Text that cannot be read is reported by line, and the rules still run on the rest.
  await nav(page, "model");
  await page.locator("#model-text").fill(model.replace("package Interfaces {", "package Interfaces {\n        flurb thing;"));
  await page.getByRole("button", { name: "Check model" }).click();
  await expect(page.locator('[data-region="syntax"]')).toContainText("The model text has 1 problem");
  await expect(page.locator('[data-region="syntax"]')).toContainText("This reader does not know the keyword flurb");
  await expect(count(page, "checks")).toHaveText("10");

  await page.getByRole("button", { name: "Restore the demo model" }).click();
  await expect(page.locator('[data-region="edited"]')).toHaveCount(0);
  await expect(page.locator('[data-region="syntax"]')).toHaveCount(0);
  await expect(count(page, "checks")).toHaveText("10");
  // An edit to the model is not kept.
  await page.locator("#model-text").fill("package Empty { }");
  await page.getByRole("button", { name: "Check model" }).click();
  await expect(count(page, "checks")).toHaveText("0");
  await page.reload();
  await expect(count(page, "checks")).toHaveText("10");
  expect(errors).toEqual([]);
});

test("the document shows what happened to every sentence", async ({ page }) => {
  await open(page, { view: "document" });
  await expect(page.locator("[data-sentence]")).toHaveCount(21);
  await expect(page.locator('[data-sentence="S-004"]')).toContainText("2 requirements proposed");
  await expect(page.locator('[data-sentence="S-013"]')).toContainText("Skipped");
  await expect(page.locator('[data-sentence="S-013"]')).toContainText("Says what the Government will do.");
  // A planted fault on a background sentence is not given away before it is reviewed.
  await expect(page.locator('[data-sentence="S-005"]')).toContainText("Skipped");
  await expect(page.locator('[data-sentence="S-005"]')).not.toContainText("proposed");
});

test("a reviewer accepts, edits and rejects proposals, and each decision is entered in the ledger with a name", async ({ page }) => {
  const errors = await open(page, { view: "requirements" });
  await page.locator("#reviewer").fill("Pat Reviewer");
  await expect(page.locator('[data-region="view"] > .card').first().locator("article[data-item]")).toHaveCount(21);

  // The source sentence is shown with the quoted words marked.
  await expect(item(page, "R-004-2").locator("mark")).toHaveText("shall update each track once per second or faster");
  await expect(item(page, "R-011-1")).toContainText("Hard to test");
  await expect(item(page, "R-011-1")).toContainText("rapidly");

  await item(page, "R-003-1").getByRole("button", { name: "Accept" }).click();
  await expect(item(page, "R-003-1")).toHaveAttribute("data-status", "accepted");
  await expect(item(page, "R-003-1")).toContainText("Accepted");
  await expect(item(page, "R-003-1").getByRole("button", { name: "Reopen" })).toBeFocused();

  await item(page, "R-010-1").getByRole("button", { name: "Edit" }).click();
  await expect(page.locator("#edit-text")).toBeFocused();
  await page.locator("#edit-text").fill("Defeat actions should not interrupt site communications.");
  await page.locator("#edit-type").selectOption("performance");
  await page.getByRole("button", { name: "Save and accept" }).click();
  await expect(item(page, "R-010-1")).toContainText("Accepted with edits");
  await expect(item(page, "R-010-1")).toContainText("Defeat actions should not interrupt site communications. (edited by the reviewer)");
  await expect(item(page, "R-010-1")).toContainText("Performance");

  await item(page, "R-021-1").getByRole("button", { name: "Reject" }).click();
  await expect(item(page, "R-021-1")).toContainText("Rejected");
  await expect(count(page, "requirements")).toHaveText("18");
  await expect(page.getByRole("button", { name: "Waiting (18)" })).toBeVisible();
  await page.getByRole("button", { name: "Decided (3)" }).click();
  await expect(page.locator('[data-region="view"] > .card').first().locator("article[data-item]")).toHaveCount(3);
  await page.getByRole("button", { name: "All (21)" }).click();

  // An edit that is cancelled changes nothing and enters nothing in the ledger.
  await item(page, "R-006-1").getByRole("button", { name: "Edit" }).click();
  await page.locator("#edit-text").fill("Something else.");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(item(page, "R-006-1")).toHaveAttribute("data-status", "pending");

  await nav(page, "ledger");
  await expect(page.getByRole("heading", { name: "3 entries" })).toBeVisible();
  const rows = page.locator('[data-table="ledger"] tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Pat Reviewer");
  await expect(rows.nth(0)).toContainText("R-021-1");
  await expect(rows.nth(0)).toContainText("Reject");
  await expect(rows.nth(1)).toContainText("text: Defeat actions should not interrupt site communications.");
  await expect(rows.nth(2)).toContainText("Accept");
  // An entry that accepts an item issues its certificate. A rejection issues none.
  await expect(rows.nth(0).locator("td").last()).toHaveText("None");
  await expect(rows.nth(1).locator("td").last()).toHaveText(/^C-[0-9a-f]{8}$/);
  const issued = await rows.nth(2).locator("td").last().innerText();
  expect(issued).toMatch(/^C-[0-9a-f]{8}$/);

  // Decisions, the ledger and the name are kept in the browser.
  await page.reload();
  await expect(page.locator("#reviewer")).toHaveValue("Pat Reviewer");
  await expect(count(page, "ledger")).toHaveText("3");
  await nav(page, "requirements");
  await expect(item(page, "R-010-1")).toContainText("Accepted with edits");
  // The accepted item shows the certificate the ledger issued, with the fingerprint of the reply it came from.
  const accepted = page.locator(`[data-region="view"] [data-certificate="${issued}"]`);
  await expect(accepted).toHaveCount(1);
  await expect(accepted).toContainText(/Passed the checks in code, then accepted by Pat Reviewer, .+\. Reply fingerprint [0-9a-f]{8}\.$/);
  await expect(item(page, "R-021-1").locator("[data-certificate]")).toHaveCount(0);
  await item(page, "R-021-1").getByRole("button", { name: "Reopen" }).click();
  await expect(item(page, "R-021-1")).toHaveAttribute("data-status", "pending");
  await expect(count(page, "ledger")).toHaveText("4");

  // The link to a rejected requirement is set aside, not left for review.
  await item(page, "R-006-1").getByRole("button", { name: "Reject" }).click();
  await nav(page, "links");
  await expect(item(page, "L-04")).toContainText("Not needed");
  await expect(item(page, "L-04").getByRole("button")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the gate stops proposals that do not match the document, and says why", async ({ page }) => {
  await open(page, { view: "requirements" });
  const refused = page.locator('[data-region="refused"]');
  await expect(refused.locator("article[data-item]")).toHaveCount(3);
  await expect(refused.locator('article[data-item="R-000-1"]')).toContainText("The sentence ID S-031 is not in the document");
  await expect(refused.locator('article[data-item="R-016-2"]')).toContainText("The quote is not in the sentence word for word");
  await expect(refused.locator('article[data-item="R-019-2"]')).toContainText("The text holds a number the sentence does not: 2");
  await expect(refused.locator("article button")).toHaveCount(0);
  await expect(refused.locator("[data-seed]")).toHaveCount(3);
  await expect(refused.locator('[data-seed="X1"]')).toContainText("Planted by the demo, not written by a language model. It names a sentence that is not in the document. The gate stopped it.");
  await expect(page.locator('[data-table="skipped"] tbody tr')).toHaveCount(4);

  await nav(page, "links");
  await expect(page.locator('[data-region="refused"] article[data-item]')).toHaveCount(1);
  await expect(page.locator('[data-region="refused"] article[data-item="L-20"]')).toContainText("The element is not on the shortlist for this requirement");
});

test("a planted fault is not marked until the reviewer decides, and the evaluation reports the outcome", async ({ page }) => {
  await open(page, { view: "requirements" });
  // The planted proposal looks like any other one.
  await expect(item(page, "R-007-2")).toContainText("The system shall notify the operator before any defeat action.");
  await expect(item(page, "R-007-2").locator("[data-seed]")).toHaveCount(0);
  await expect(page.locator('[data-region="view"] > .card').first().locator("[data-seed]")).toHaveCount(0);

  await item(page, "R-007-2").getByRole("button", { name: "Accept" }).click();
  await expect(item(page, "R-007-2").locator("[data-seed]")).toContainText("This text only has it notify the operator. The reviewer accepted it.");
  await item(page, "R-005-1").getByRole("button", { name: "Reject" }).click();
  await expect(item(page, "R-005-1").locator("[data-seed]")).toContainText("It states no requirement. The reviewer caught it.");

  await nav(page, "evaluation");
  const seeded = page.locator('[data-table="seeded"] tbody tr');
  await expect(seeded.nth(0)).toContainText("4 of 4 stopped");
  await expect(seeded.nth(1)).toContainText("1 caught, 1 accepted, 1 not yet reviewed, of 3");
  await expect(seeded.nth(2)).toContainText("0");
  // The two numbers that measure the gate: no right proposal was stopped, and one wrong one was certified.
  const gate = page.locator('[data-table="gate"] tbody tr');
  await expect(page.locator('[data-region="gate"] .subtitle')).toHaveText("False rejects measure friction, and escapes measure lost credibility");
  await expect(gate.nth(0)).toContainText("0 of 38 stopped");
  await expect(gate.nth(0)).toContainText("0 of 38 rejected");
  await expect(gate.nth(1)).toContainText("3 of 7 reached review");
  await expect(gate.nth(1)).toContainText("1 certified, 1 not yet reviewed");
  await expect(page.locator('[data-region="gate"]')).toContainText("Of the 7 wrong proposals, 7 are planted by the demo and 0 came from the recorded replies.");
  await expect(page.locator('[data-table="extraction"] tbody tr').nth(0)).toContainText("1.00 (17 of 17)");
  // Accepting the planted requirement costs nothing at sentence level: its sentence does state a requirement.
  await expect(page.locator('[data-table="extraction"] tbody tr').nth(1)).toContainText("1.00 (1 of 1)");
  await expect(page.locator('[data-table="links"] tbody tr').nth(0)).toContainText("1.00 (14 of 14)");
  await expect(page.locator('[data-table="links"] tbody tr').nth(1)).toContainText("Nothing accepted yet");
  await expect(page.locator('[data-table="queries"] tbody tr')).toHaveCount(7);
  await expect(page.locator('[data-table="queries"]').getByText("Matches the key")).toHaveCount(7);
  await expect(page.locator('[data-region="view"]')).toContainText("Read these as a method, not a result.");

  // A presenter can show which proposals are planted.
  await page.getByRole("button", { name: "Show which proposals are planted" }).click();
  await nav(page, "links");
  await expect(item(page, "L-21").locator("[data-seed]")).toContainText("It is waiting for review.");
});

test("a trace link can be accepted or changed, and the gaps are worked out from the links that stand", async ({ page }) => {
  const errors = await open(page, { view: "links" });
  const gaps = page.locator('[data-region="gaps"] li');
  await expect(gaps).toHaveCount(5);
  await expect(page.locator('[data-region="gaps"]')).toContainText("R-014-1 The system shall accept time from the site timing source.");
  await expect(page.locator('[data-region="unlinked"]')).toContainText("Every model requirement has a source sentence.");

  // The link says what differs between the document and the model.
  await expect(item(page, "L-04")).toContainText("Differs");
  await expect(item(page, "L-04")).toContainText("The document allows 10 seconds and the model (SYS-003) allows 8 seconds.");
  await item(page, "L-04").locator("summary").click();
  await expect(item(page, "L-04").locator("details li").first()).toContainText("SYS-003 classifyTime");
  await item(page, "L-04").getByRole("button", { name: "Accept" }).click();
  await expect(item(page, "L-04")).toHaveAttribute("data-status", "accepted");

  // Changing a link offers the shortlist and nothing else.
  await item(page, "L-01").getByRole("button", { name: "Change" }).click();
  await expect(page.locator("#edit-element option")).toHaveCount(5);
  await page.locator("#edit-element").selectOption("");
  await page.getByRole("button", { name: "Save and accept" }).click();
  await expect(item(page, "L-01")).toContainText("No match in the model");
  await expect(item(page, "L-01")).toContainText("changed by the reviewer");
  await expect(gaps).toHaveCount(6);
  await expect(page.locator('[data-region="unlinked"]')).toContainText("SYS-001 detectRange");

  // Rejecting a link leaves its requirement with no model requirement.
  await item(page, "L-02").getByRole("button", { name: "Reject" }).click();
  await expect(gaps).toHaveCount(7);
  await expect(page.locator('[data-region="unlinked"] li')).toHaveCount(2);

  // Accepting the planted wrong link hides a real gap, which is why the evaluation counts it.
  await item(page, "L-21").getByRole("button", { name: "Accept" }).click();
  await expect(gaps).toHaveCount(6);
  await expect(item(page, "L-21").locator("[data-seed]")).toContainText("The reviewer accepted it.");
  await nav(page, "ledger");
  await expect(page.locator('[data-table="ledger"] tbody tr').nth(2)).toContainText("match: none");
  expect(errors).toEqual([]);
});

test("a question is answered with element IDs from a query the visitor can read and change", async ({ page }) => {
  const errors = await open(page, { view: "ask" });
  const answer = page.locator('[data-region="answer"]');
  await expect(page.locator("[data-question]")).toHaveCount(7);
  await expect(page.locator("#query-text")).toHaveValue(/"field": "verifiedBy"/);
  await expect(answer).toContainText("2 elements read from the model by code");
  await expect(answer.locator("tbody tr").nth(0)).toContainText("Requirements::powerEndurance");
  await expect(answer.locator("tbody tr").nth(0)).toContainText("SYS-009");

  const expected = { "Which requirements does the command node satisfy?": 3, "Which parts are connected to the command node?": 7, "Which requirements are not satisfied by any element?": 2, "Which parts satisfy no requirement?": 2 };
  for (const [question, rows] of Object.entries(expected)) {
    await page.getByRole("button", { name: question }).click();
    await expect(answer.locator("tbody tr")).toHaveCount(rows);
  }
  await page.getByRole("button", { name: "What is the intercept range of the interceptor launcher?" }).click();
  await expect(answer.locator("tbody tr")).toHaveCount(1);
  await expect(answer.locator("thead")).toContainText("interceptRangeKm");
  await expect(answer.locator("tbody tr")).toContainText("Structure::CinderRidgeSystem::interceptor");

  // The model holds no cost, and the page says so instead of answering.
  await page.getByRole("button", { name: "What is the unit cost of the system?" }).click();
  await expect(answer).toContainText("Not in the model");
  await expect(answer.locator("table")).toHaveCount(0);

  // A query of the visitor's own runs on the model. One that names a field the model does not have is stopped.
  await page.locator("#query-text").fill('{"find":"parts","where":[{"field":"attributes.instrumentedRangeKm","op":"gt","value":3}],"return":["name","type"]}');
  await page.getByRole("button", { name: "Run query" }).click();
  await expect(answer).toContainText("1 element read from the model by code");
  await expect(answer.locator("tbody tr")).toContainText("SurveillanceRadar");
  await expect(page.locator('[data-region="view"]')).toContainText("Edited by you");
  await page.locator("#query-text").fill('{"find":"parts","where":[{"field":"cost","op":"gt","value":3}]}');
  await page.getByRole("button", { name: "Run query" }).click();
  await expect(answer).toContainText("The gate stopped this query.");
  await expect(answer).toContainText("Condition 1: the field cost is not a field of parts");
  await page.locator("#query-text").fill("which parts cost the most");
  await page.getByRole("button", { name: "Run query" }).click();
  await expect(answer).toContainText("The gate stopped this query: it is not JSON.");
  await page.getByRole("button", { name: "Restore the recorded query" }).click();
  await expect(answer).toContainText("Not in the model");
  expect(errors).toEqual([]);
});

test("the exports download with the review status and the certificates in them", async ({ page }) => {
  await open(page, { view: "requirements" });
  await page.locator("#reviewer").fill("Pat Reviewer");
  await item(page, "R-003-1").getByRole("button", { name: "Accept" }).click();
  await item(page, "R-021-1").getByRole("button", { name: "Reject" }).click();
  await nav(page, "export");
  await expect(page.locator('[data-table="matrix"] tbody tr')).toHaveCount(20);

  const save = async kind => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator(`[data-action="download"][data-kind="${kind}"]`).click()]);
    return { name: download.suggestedFilename(), text: readFileSync(await download.path(), "utf8") };
  };
  const matrix = await save("matrix");
  expect(matrix.name).toBe("cinder-ridge-trace-matrix.csv");
  const lines = matrix.text.trim().split("\r\n");
  expect(lines[0]).toBe("Sentence,Section,Requirement,Requirement text,Type,Strength,Requirement review,Model requirement,Match,Link review,Satisfied by,Verified by,Requirement certificate,Link certificate");
  expect(lines).toHaveLength(21);
  expect(lines[1]).toContain("S-003,3.1 Detection and tracking,R-003-1,");
  expect(lines[1]).toMatch(/,accepted,SYS-001 detectRange,same,pending,Structure::CinderRidgeSystem::radar,Verification::RangeDetectionTest,C-[0-9a-f]{8},Not certified$/);
  expect(lines[2]).toMatch(/,Not certified,Not certified$/);
  expect(matrix.text).not.toContain("R-021-1");

  const defects = await save("defects");
  expect(defects.name).toBe("cinder-ridge-defect-report.md");
  expect(defects.text).toContain("# Model defect report");
  expect(defects.text).toContain("## Requirement with no satisfy link");
  expect(defects.text.match(/Language model explanation, priority/g)).toHaveLength(10);

  const ledger = await save("ledger");
  expect(ledger.name).toBe("cinder-ridge-review-ledger.csv");
  const entries = ledger.text.trim().split("\r\n");
  expect(entries).toHaveLength(3);
  expect(entries[0]).toBe("When,Who,Item,Action,Change,Certificate");
  expect(entries[1]).toMatch(/^2026-12-07T15:00:\d\d\.\d{3}Z,Pat Reviewer,R-003-1,accept,,C-[0-9a-f]{8}$/);
  expect(entries[2]).toMatch(/^2026-12-07T15:00:\d\d\.\d{3}Z,Pat Reviewer,R-021-1,reject,,$/);
  // The matrix row and the ledger entry carry the same certificate.
  expect(lines[1].endsWith(`,${entries[1].split(",").pop()},Not certified`)).toBe(true);
});

test("How it works says what is working, what is recorded and what is not built, and shows the prompts", async ({ page }) => {
  await open(page, { view: "guide" });
  const state = page.locator('[data-table="state"] tbody tr');
  await expect(state).toHaveCount(8);
  const part = name => state.filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${name}$`) }) }).locator("td").nth(1);
  await expect(part("Language model replies")).toHaveText("Recorded");
  await expect(part("Live calls, sign-in, saving to a server")).toHaveText("Not built");
  await expect(part("Connection to a model repository")).toHaveText("Not built");
  await expect(part("Rules that find defects")).toHaveText("Working");
  await expect(part("Generating model elements")).toHaveText("Left out");
  await expect(page.locator('[data-region="about"]')).toContainText(/Model Review Workbench, demo version \d+\.\d+\.\d+\. Replies recorded on 2026-12-07\./);
  // The screen defines the words the workbench uses for its gate.
  await expect(page.locator('[data-region="words"] dt')).toHaveText(["Gate", "Certificate", "Fingerprint", "Ledger", "False reject", "Escape"]);
  await expect(page.locator('[data-region="words"]')).toContainText("False rejects measure friction.");
  await expect(page.locator('[data-region="words"]')).toContainText("Escapes measure lost credibility.");
  await expect(part("The gate's checks on language model replies")).toHaveText("Working");
  await expect(page.locator('[data-region="view"]')).toContainText("The gate never relaxes a check to get a pass, and no reply can change a check.");
  await expect(page.locator("[data-prompt]")).toHaveCount(4);
  for (const name of ["extraction", "links", "explanations", "queries"]) {
    const prompt = page.locator(`[data-prompt="${name}"]`);
    await prompt.locator("summary").click();
    await expect(prompt).toContainText(/The recorded reply answers this exact prompt\. Fingerprint [0-9a-f]{8}\./);
    await expect(prompt.locator("pre")).toContainText("Reply with JSON only");
  }
  await expect(page.locator('[data-prompt="extraction"] pre')).toContainText("S-021 The contractor shall deliver a verification report");
});

test("Reset the demo clears every decision after asking", async ({ page }) => {
  await open(page, { view: "requirements" });
  await page.locator("#reviewer").fill("Pat Reviewer");
  await item(page, "R-003-1").getByRole("button", { name: "Accept" }).click();
  await expect(count(page, "ledger")).toHaveText("1");

  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("button", { name: "Reset the demo" }).click();
  await expect(count(page, "ledger")).toHaveText("1");

  page.once("dialog", dialog => { expect(dialog.message()).toContain("clears every decision and the review ledger"); return dialog.accept(); });
  await page.getByRole("button", { name: "Reset the demo" }).click();
  await expect(count(page, "ledger")).toHaveText("0");
  await expect(count(page, "requirements")).toHaveText("21");
  await expect(page.locator("#reviewer")).toHaveValue("");
  await page.reload();
  await expect(count(page, "ledger")).toHaveText("0");
});

test("the page works with storage blocked", async ({ page }) => {
  await page.addInitScript(() => {
    const blocked = () => { throw new DOMException("blocked", "SecurityError"); };
    Object.defineProperty(window, "localStorage", { get: blocked });
  });
  const errors = await open(page, { view: "requirements" });
  await item(page, "R-003-1").getByRole("button", { name: "Accept" }).click();
  await expect(item(page, "R-003-1")).toHaveAttribute("data-status", "accepted");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(errors).toEqual([]);
});

for (const width of [1280, 768, 390, 320]) {
  test(`nothing scrolls sideways at ${width} px, in either theme`, async ({ page }) => {
    const errors = await open(page, { width });
    for (const theme of ["light", "dark"]) {
      if (theme === "dark") await page.getByRole("button", { name: "Dark theme" }).click();
      for (const view of Object.keys(VIEWS)) {
        await nav(page, view);
        await expect(page.locator("h1")).toHaveText(VIEWS[view]);
        expect(await sideways(page), `${view} at ${width} px, ${theme}`).toEqual({ page: 0, boxes: 0 });
      }
    }
    // On a phone a table becomes stacked rows, each value beside the heading of its column.
    if (width <= 720) {
      await nav(page, "model");
      const cell = page.locator('[data-table="requirements"] tbody td').first();
      expect(await cell.evaluate(el => getComputedStyle(el, "::before").content)).toBe('"ID"');
      expect(await cell.evaluate(el => getComputedStyle(el).display)).toBe("grid");
    }
    expect(errors).toEqual([]);
  });
}
