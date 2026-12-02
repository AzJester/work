import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runInThisContext } from "node:vm";

// The SPG-EPGR weekly review demo (spg-epgr.html). Its model is the script block with the id "weekly-review-model":
// it touches no page element, so these tests run it here. The browser spec drives the screens.
//
// The template follows the weekly review deck: one slide per unit, each a table of topic rows with a stoplight,
// progress and metrics, and actions, plus a help needed box. Only the template's headings and the unit names come
// from the deck. Every lead, pursuit, figure and status is made up, and these tests keep it that way.

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const html = readFileSync(resolve(root, "spg-epgr.html"), "utf8");

function loadModel() {
  const source = html.match(/<script id="weekly-review-model">([\s\S]*?)<\/script>/);
  assert.ok(source, "the model script block is in the page");
  // Run in this realm, so arrays and objects it returns compare with strict deep equality.
  runInThisContext(source[1], { filename: "spg-epgr.html#weekly-review-model" });
  return globalThis.WeeklyReviewModel;
}
const M = loadModel();
const C = M.CONFIG;
const TODAY = "2026-12-02";
const WEEK = "2026-11-30";
const LAST = "2026-11-23";
const demo = () => M.generateDemo(TODAY);
const unit = id => C.units.find(u => u.id === id);

/** An entry for a weekly short form unit, for hand-made states. */
function weeklyEntry(stamp, { action = "On Plan", risks = "On Plan", text = ["Customer visit completed."], help = [] } = {}) {
  return {
    submittedAt: stamp,
    rows: {
      action: { stoplight: action, progress: text, prompts: {} },
      risks: { stoplight: risks, progress: ["Lab access is delayed."], prompts: {} },
      priorities: { stoplight: "", progress: ["Deliver the white paper"], prompts: {} },
    },
    figures: {}, pursuits: [], help, sbars: [],
  };
}
function smallState(entries) {
  return { version: M.STATE_VERSION, anchorWeek: WEEK, entries, actions: [], nextActionId: 1, remarks: {} };
}

test("the template is the deck's: three sets of topic rows, a three-level stoplight, and twenty units in three sections", () => {
  assert.deepEqual(M.STOPLIGHTS, ["On Plan", "Mitigate", "Critical Action Needed"]);
  const labels = key => C.templates[key].rows.map(r => r.label);
  assert.deepEqual(labels("functions"), ["Action status", "Operating cadence & governance", "Pipeline data quality & forecast discipline", "Tools, reporting & processes", "Top priorities"]);
  assert.deepEqual(labels("mission"), ["Action status", "Growth scorecard", "Pipeline & pursuits", "Customer, market & partners", "Risks & issues", "Top priorities"]);
  assert.deepEqual(labels("weekly"), ["Weekly action status", "Weekly risks & issues", "Weekly top priorities"]);
  const prompts = key => C.templates.mission.rows.find(r => r.key === key).prompts.map(p => p.label);
  assert.deepEqual(prompts("pipeline"), ["Major pWin improvements", "Major pWin reductions", "Significant RFP date changes", "Significant award date changes"]);
  assert.deepEqual(prompts("customer"), ["Customer engagements", "Competitive intel", "Teaming movements"]);
  assert.deepEqual(prompts("risks"), ["Recompete risks", "Staffing, contracts or pricing blockers"]);
  // Top priorities has no stoplight and no actions; every other template row has both.
  for (const key of Object.keys(C.templates)) {
    for (const row of C.templates[key].rows) assert.equal(row.stoplight && row.actions, row.key !== "priorities", `${key} ${row.label}`);
  }

  assert.equal(C.units.length, 20);
  assert.deepEqual(C.groups.map(g => [g.name, C.units.filter(u => u.group === g.id).length]), [["SPG&AP Operations", 1], ["Strategy, Platform and Growth", 13], ["Astrion Park", 6]]);
  const using = key => C.units.filter(u => u.template === key).map(u => u.name);
  assert.deepEqual(using("functions"), ["Operations", "Growth", "Business Acquisition", "Government Relations"]);
  assert.deepEqual(using("mission"), ["IAMD", "CIR", "SW", "E&LP", "Air Force", "Army", "Navy"]);
  assert.equal(using("weekly").length, 9);
  // One unit keeps three rows of its own, placed where its slide has them.
  assert.deepEqual(M.rowsOf(unit("seg")).map(r => r.label), ["Weekly action status", "Weekly risks & issues", "Upcoming meetings", "Team topics and highlights", "Weekly top priorities", "Watch items"]);
  // The scorecard: two figures for a unit with a scorecard row, the fuller set where a unit keeps it, none elsewhere.
  assert.deepEqual(M.figuresOf(unit("cir")).map(f => f.label), ["Qualified pipeline", "YTD bookings"]);
  assert.deepEqual(M.figuresOf(unit("lmcw")).map(f => f.key), ["pipeline", "weighted", "opps", "capture", "submitted", "bookings"]);
  assert.deepEqual(M.figuresOf(unit("ldawif")), []);
});

test("every lead in the demo is made up", () => {
  // The deck names real people. None of them belongs on a public page, so the leads are this fixed made-up list.
  assert.deepEqual(C.units.map(u => u.lead), [
    "Jordan Avery", "Casey Morgan", "Riley Brooks", "Taylor Quinn", "Morgan Ellis", "Sam Okafor", "Dana Whitfield", "Reese Calloway", "Priya Nair", "Marcus Bell",
    "Elena Vasquez", "Nora Lindqvist", "Devon Hart", "Imani Cole", "Victor Salas", "Hannah Ortiz", "Gabriel Stone", "Lena Brandt", "Omar Haddad", "Bianca Russo",
  ]);
  assert.equal(new Set(C.units.map(u => u.lead)).size, 20, "no lead is paired with a second unit");
  assert.match(html, /<strong>Demo data\.<\/strong> Unit names are real\. Every lead, pursuit, figure and status on this page is made up\./);
  assert.match(html, /Enter made-up content only, never real program, customer or company data\./);
});

test("the demo is twelve weeks ending with the week that holds today, the same on every load", () => {
  const a = demo();
  assert.deepEqual(a, demo());
  assert.equal(a.version, 3);
  assert.equal(a.anchorWeek, WEEK);
  assert.ok(M.isValidState(a));
  const weeks = M.historyWeeks(a);
  assert.equal(weeks.length, C.historyWeeks);
  assert.deepEqual(Object.keys(a.entries).sort(), weeks);
  assert.equal(Object.keys(a.entries[weeks[0]]).length, 20, "every unit reports in the first week, so there is always a figure to carry");
  for (const action of a.actions) {
    assert.ok(action.opened <= TODAY && (!action.closed || action.closed <= TODAY), `${action.id} happens no later than today`);
    assert.equal(action.status === "Done", Boolean(action.closed), `${action.id} status and close date agree`);
    assert.ok(M.rowOf(unit(action.unit), action.row).actions, `${action.id} sits under a topic that takes actions`);
  }
  // Every reported row with a stoplight at Mitigate or worse says why.
  for (const week of weeks) {
    for (const [id, entry] of Object.entries(a.entries[week])) {
      assert.deepEqual(M.validateEntry(entry, unit(id)), [], `${id} in ${week} is a valid entry`);
    }
  }
  assert.equal(M.generateDemo("2027-01-13").anchorWeek, "2027-01-11");
  // A save from an earlier version of the page is replaced.
  assert.equal(M.isValidState({ ...a, version: 2 }), false);
});

test("the demo's current week tells the scripted story", () => {
  const s = M.summarize(demo(), WEEK, TODAY);
  assert.equal(s.units.length, 20);
  assert.deepEqual(s.missing.map(m => m.unit.name), ["Army", "International", "Business Acquisition", "Strategy, Growth and Marketing", "Chief Engineer"]);
  const row = (id, key) => s.units.find(u => u.unit.id === id).rows.find(r => r.row.key === key);
  const risks = row("product-development", "risks");
  assert.equal(risks.stoplight, "Critical Action Needed");
  assert.equal(risks.prevStoplight, "Mitigate");
  assert.ok(risks.changed && risks.worse);
  const pipeline = row("elp", "pipeline");
  assert.deepEqual([pipeline.prevStoplight, pipeline.stoplight, pipeline.changed, pipeline.worse], ["Mitigate", "On Plan", true, false]);
  assert.ok(s.critical.some(c => c.report.unit.id === "product-development" && c.row.key === "risks"));
  assert.equal(s.decisions.length, 1);
  assert.equal(s.decisions[0].title, "Expedite the Granite Relay vendor delivery");
  assert.equal(s.decisions[0].neededBy, "2026-12-04");
  assert.match(s.decisions[0].assessment, /^I assess /);
  assert.deepEqual(s.help.map(h => h.report.unit.id).sort(), ["air-force", "product-development", "sw"]);
  assert.match(s.alert, /^5 units not reported · \d+ topics? at Critical Action Needed · 1 decision requested · \d+ actions? past due$/);
  assert.deepEqual(s.remarks, ["Planning calendar for next quarter", "Thanks to the teams that supported the customer visit"]);
  assert.ok(s.keyDates.length > 0 && s.keyDates.every(k => k.report.unit.id === "lmcw" && k.date >= TODAY && k.date <= M.addDays(TODAY, 30)));
});

test("a unit that has not reported shows no stoplights, only its last report marked as such", () => {
  const state = demo();
  const army = M.unitReport(state, WEEK, unit("army"), TODAY);
  assert.equal(army.reported, false);
  assert.equal(army.showing, LAST);
  assert.ok(army.rows.every(r => r.stoplight === "" && !r.changed), "no color carries over from an earlier week");
  assert.ok(army.rows.some(r => r.progress.length), "last week's text is there to show, labeled with its week");
  assert.ok(army.figures.every(f => f.carried && f.value !== null), "its figures are carried over and say so");
  // The same unit last week, when it reported.
  const before = M.unitReport(state, LAST, unit("army"), TODAY);
  assert.ok(before.reported && before.rows.filter(r => r.row.stoplight).every(r => M.STOPLIGHTS.includes(r.stoplight)));
  assert.ok(before.figures.every(f => !f.carried));
});

test("text carried forward word for word is marked with the week it dates from", () => {
  const state = smallState({
    "2026-11-09": { ldawif: weeklyEntry("2026-11-09T09:00", { text: ["Old line."] }) },
    "2026-11-16": { ldawif: weeklyEntry("2026-11-16T09:00") },
    [LAST]: { ldawif: weeklyEntry(`${LAST}T09:00`) },
    [WEEK]: { ldawif: weeklyEntry(`${WEEK}T09:00`, { help: ["Lab time."] }) },
  });
  const report = M.unitReport(state, WEEK, unit("ldawif"), TODAY);
  const since = key => report.rows.find(r => r.row.key === key).since;
  assert.equal(since("action"), "2026-11-16", "the same text since Nov 16, after it changed from Nov 9");
  assert.equal(since("risks"), "2026-11-09");
  assert.equal(report.helpSince, null, "help needed is new this week");
  assert.equal(M.unitReport(state, "2026-11-09", unit("ldawif"), TODAY).rows[0].since, null, "a first report is never stale");
  // The demo keeps one unit unchanged for weeks to show the marker.
  const stale = M.unitReport(demo(), WEEK, unit("government-relations"), TODAY);
  assert.ok(stale.rows.every(r => r.since && r.since <= "2026-11-02"));
});

test("stoplights are compared with last week only when both weeks were reported", () => {
  const state = smallState({
    "2026-11-16": { ldawif: weeklyEntry("2026-11-16T09:00", { risks: "Critical Action Needed" }) },
    [WEEK]: { ldawif: weeklyEntry(`${WEEK}T09:00`, { risks: "Mitigate" }) },
  });
  const report = M.unitReport(state, WEEK, unit("ldawif"), TODAY);
  assert.ok(report.rows.every(r => !r.changed), "the week before was missed, so there is nothing to compare with");
  state.entries[LAST] = { ldawif: weeklyEntry(`${LAST}T09:00`, { risks: "On Plan" }) };
  const risks = M.unitReport(state, WEEK, unit("ldawif"), TODAY).rows.find(r => r.row.key === "risks");
  assert.deepEqual([risks.prevStoplight, risks.stoplight, risks.changed, risks.worse], ["On Plan", "Mitigate", true, true]);
  const s = M.summarize(state, WEEK, TODAY);
  assert.deepEqual(s.mitigate.map(m => [m.report.unit.id, m.row.key]), [["ldawif", "risks"]]);
  assert.equal(s.reported.length, 1);
  assert.equal(s.missing.length, 19);
});

test("the scorecard totals mission areas and accounts apart and never adds them together", () => {
  const s = M.summarize(demo(), WEEK, TODAY);
  assert.deepEqual(s.scorecard.map(k => [k.kind, k.rows.map(r => r.unit.name)]), [
    ["Mission area", ["IAMD", "LMCW", "CIR", "SW", "E&LP"]], ["Account", ["Air Force", "Army", "Navy"]],
  ]);
  for (const kind of s.scorecard) {
    for (const key of ["pipeline", "bookings"]) {
      const sum = kind.rows.reduce((a, r) => a + r.figures.find(f => f.fig.key === key).value, 0);
      assert.equal(kind.totals[key].value, Math.round(sum * 10) / 10, `${kind.kind} ${key}`);
    }
  }
  assert.equal(s.scorecard[1].totals.pipeline.carried, 1, "Army did not report, so one account figure is carried over");
  assert.equal(s.scorecard[0].totals.pipeline.carried, 0);
  assert.ok(!("total" in s) && !("grandTotal" in s.scorecard), "there is no total across kinds");
  // CIR booked the scripted award this week.
  const cir = s.scorecard[0].rows.find(r => r.unit.id === "cir").figures.find(f => f.fig.key === "bookings");
  assert.equal(cir.delta, 12.4);
  assert.equal(M.formatFigure(cir.fig, 1234.5), "$1.23B");
  assert.equal(M.formatFigure(cir.fig, 158.3), "$158.3M");
  assert.equal(M.formatDelta(cir.fig, -28.3), "−$28.3M");
  assert.equal(M.formatDelta(cir.fig, 0), "No change");
});

test("the draft narrative uses only the figures the summary shows", () => {
  const s = M.summarize(demo(), WEEK, TODAY);
  const n = s.narrative;
  assert.ok(n.startsWith("15 of 20 units have reported. Not reported: Army; International; Business Acquisition; Strategy, Growth and Marketing; and Chief Engineer."),
    "a unit name with a comma of its own sets the list apart with semicolons");
  assert.ok(n.includes("Product Development (Weekly risks & issues)"));
  assert.ok(n.includes("1 decision is requested, needed by Dec 4."));
  assert.ok(n.includes("3 units ask for help."));
  assert.ok(n.includes(`${s.actions.open.length} actions are open and ${s.actions.pastDue.length} are past due.`));
  const shown = new Set([
    String(s.reported.length), String(s.units.length), String(s.critical.length), String(s.mitigate.length), String(s.changes.length),
    String(s.changes.filter(c => c.worse).length), String(s.decisions.length), "3", String(s.actions.open.length), String(s.actions.pastDue.length),
    ...s.scorecard.flatMap(k => ["pipeline", "bookings"].flatMap(key => [M.formatFigure(k.totals[key].fig, k.totals[key].value), M.formatDelta(k.totals[key].fig, Math.abs(k.totals[key].delta)).slice(1)])),
  ]);
  const withoutDates = n.replace(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}\b/g, "");
  for (const token of withoutDates.match(/\$?\d[\d,.]*[BM]?/g).map(t => t.replace(/[.,]$/, ""))) {
    assert.ok(shown.has(token), `${token} in the narrative is not a figure the page shows`);
  }
  assert.equal(M.joinNames(["Army", "Navy"]), "Army and Navy");
  assert.equal(M.joinNames(["Army", "Navy", "SW"]), "Army, Navy, and SW");
});

test("the email copy carries the summary with headings that have no closing period", () => {
  const state = demo();
  const s = M.summarize(state, WEEK, TODAY);
  const text = M.emailText(s, state);
  assert.ok(text.startsWith("SPG-EPGR: week of Nov 30, 2026\n\n"));
  assert.ok(text.includes(s.narrative));
  assert.ok(text.includes("\nDecisions requested\n\nDecision needed by Dec 4: Expedite the Granite Relay vendor delivery (Product Development, Weekly risks & issues)\nSituation: "));
  for (const part of ["Background: ", "Assessment: I assess", "Recommendation: Approve"]) assert.ok(text.includes(`\n${part}`), part);
  for (const heading of ["Critical Action Needed and Mitigate", "Help needed", "Past due actions", "Not reported"]) assert.ok(text.includes(`\n${heading}\n- `), `${heading} section`);
  assert.ok(text.includes("\n- Army (Marcus Bell)\n"));
  assert.ok(text.indexOf("Decisions requested") < text.indexOf("Help needed"), "decisions come first");
});

test("an entry opens with last week's report for the lead to bring up to date, and decisions are never carried", () => {
  const state = demo();
  const draft = M.draftEntry(state, WEEK, "army");
  const before = state.entries[LAST].army;
  assert.equal(draft.source, "prefill");
  assert.equal(draft.fromWeek, LAST);
  for (const row of M.rowsOf(unit("army"))) {
    assert.equal(draft.entry.rows[row.key].stoplight, before.rows[row.key].stoplight);
    assert.deepEqual(draft.entry.rows[row.key].progress, before.rows[row.key].progress);
    for (const p of row.prompts || []) assert.equal(draft.entry.rows[row.key].prompts[p.key], before.rows[row.key].prompts[p.key]);
  }
  assert.deepEqual({ ...draft.entry.figures }, { ...before.figures });
  assert.equal(draft.entry.submittedAt, null);

  const submitted = M.draftEntry(state, WEEK, "product-development");
  assert.equal(submitted.source, "submitted");
  assert.equal(submitted.entry.sbars.length, 1);
  const next = M.draftEntry(state, "2026-12-07", "product-development");
  assert.equal(next.source, "prefill");
  assert.deepEqual(next.entry.sbars, [], "a decision belongs to the week it was raised in");
  assert.equal(next.entry.rows.risks.stoplight, "Critical Action Needed");
  assert.equal(M.draftEntry(state, WEEK, "lmcw").entry.pursuits.length, 6);

  const blank = M.draftEntry(smallState({}), WEEK, "cir");
  assert.equal(blank.source, "blank");
  assert.deepEqual({ ...blank.entry.rows.pipeline }, { stoplight: "", progress: [], prompts: { pwinUp: "", pwinDown: "", rfpDates: "", awardDates: "" } });
  assert.deepEqual({ ...blank.entry.figures }, { pipeline: null, bookings: null });
});

test("an entry is checked before it is saved", () => {
  const state = demo();
  const cir = unit("cir");
  const good = M.draftEntry(state, WEEK, "cir").entry;
  assert.deepEqual(M.validateEntry(good, cir), []);
  const bad = JSON.parse(JSON.stringify(good));
  bad.rows.action.stoplight = "";
  bad.rows.risks = { stoplight: "Mitigate", progress: [], prompts: { recompete: " ", blockers: "" } };
  bad.rows.customer = { stoplight: "Critical Action Needed", progress: [], prompts: { engagements: "", intel: "A new bidder.", teaming: "" } };
  bad.figures.pipeline = Number.NaN;
  bad.figures.bookings = -1;
  bad.pursuits = [{ name: "", tier: "Must win", stage: "G1", event: "RFP", date: "2026-13-01", cv: -5, pwin: 150, next: "Call" }];
  bad.sbars = [{ title: "Fund the study", situation: "x", background: "", assessment: "y", recommendation: "z", neededBy: "" }];
  assert.deepEqual(M.validateEntry(bad, cir).map(e => e.field), [
    "stop-action", "progress-risks", "figure-pipeline", "figure-bookings",
    "pursuit-0-name", "pursuit-0-date", "pursuit-0-cv", "pursuit-0-pwin", "sbar-0-background", "sbar-0-neededBy",
  ], "a prompt answer counts as saying why, so the customer row passes");
  assert.equal(M.validateEntry(bad, cir)[1].message, "Risks & issues is at Mitigate. Say why under progress and metrics.");
  // Top priorities has no stoplight to set.
  const weekly = weeklyEntry("x");
  weekly.rows.priorities.stoplight = "";
  assert.deepEqual(M.validateEntry(weekly, unit("ldawif")), []);

  const army = M.draftEntry(state, WEEK, "army").entry;
  const saved = M.submitEntry(state, WEEK, "army", army, "2026-12-02T10:05");
  assert.equal(state.entries[WEEK].army, undefined, "the old state is left alone");
  const s = M.summarize(saved, WEEK, TODAY);
  assert.equal(s.missing.length, 4);
  assert.equal(s.units.find(u => u.unit.id === "army").submittedAt, "2026-12-02T10:05");
  assert.equal(M.formatStamp("2026-12-02T10:05"), "Wed Dec 2, 10:05 am");
});

test("actions sit under a topic, stay open until they close, and are past due after their date", () => {
  const state = demo();
  assert.deepEqual(M.validateAction(state, { title: " ", unit: "nowhere", owner: "", due: "2026-11-01" }, TODAY).map(e => e.field), ["title", "unit", "owner", "due"]);
  assert.deepEqual(M.validateAction(state, { title: "Call", unit: "cir", row: "cadence", owner: "Sam", due: TODAY }, TODAY).map(e => e.field), ["row"], "CIR has no cadence topic");
  const { state: added, id } = M.addAction(state, { title: "  Call the program office  ", unit: "cir", row: "customer", owner: " Sam ", due: "2026-12-10" }, TODAY);
  const action = added.actions.at(-1);
  assert.deepEqual(action, { id, title: "Call the program office", owner: "Sam", unit: "cir", row: "customer", opened: TODAY, due: "2026-12-10", status: "Open", closed: null });
  assert.equal(added.nextActionId, state.nextActionId + 1);
  assert.equal(M.addAction(state, { title: "Call", unit: "cir", owner: "Sam", due: TODAY }, TODAY).state.actions.at(-1).row, "action", "an action with no topic goes under the first one");
  const report = M.unitReport(added, WEEK, unit("cir"), TODAY);
  assert.ok(report.rows.find(r => r.row.key === "customer").actions.some(a => a.id === id), "it shows on the unit's slide under its topic");

  const done = M.updateAction(added, id, { status: "Done" }, TODAY);
  assert.equal(done.actions.at(-1).closed, TODAY);
  assert.ok(!M.isOpenAt(done.actions.at(-1), TODAY) && M.isOpenAt(done.actions.at(-1), "2026-12-01") === false);
  const reopened = M.updateAction(done, id, { status: "In progress", due: "2026-12-12" }, TODAY);
  assert.deepEqual([reopened.actions.at(-1).closed, reopened.actions.at(-1).due], [null, "2026-12-12"]);
  const stats = M.actionStats(reopened.actions, WEEK, "2026-12-13");
  assert.ok(stats.pastDue.some(a => a.id === id), "a day after its due date it is past due");
  const csv = M.actionsCsv(reopened).split("\r\n");
  assert.equal(csv[0], "ID,Action,Unit,Topic,Owner,Opened,Due,Status,Closed");
  assert.equal(csv.at(-2), `${id},Call the program office,CIR,"Customer, market & partners",Sam,2026-12-02,2026-12-12,In progress,`);
});

test("a unit is added with a template and reports from its week on, and a lead can change", () => {
  const state = demo();
  assert.deepEqual(M.validateUnit(state, { name: " navy ", lead: "", group: "nowhere", template: "none" }).map(e => e.field), ["name", "lead", "group", "template"]);
  const { state: one, id } = M.addUnit(state, { name: " Space Systems ", lead: " Pat Lee ", group: "spg", template: "mission" }, WEEK);
  assert.equal(id, "space-systems");
  assert.equal(state.units, undefined, "the old state is left alone");
  const added = M.unitById(one, id);
  assert.deepEqual({ ...added }, { id, name: "Space Systems", group: "spg", template: "mission", kind: "Mission area", lead: "Pat Lee", joined: WEEK });
  assert.equal(M.unitsOf(one).map(u => u.id).indexOf(id), 14, "it goes at the end of its section, before the next one");
  assert.equal(M.rowsOf(added).length, 6);
  const s = M.summarize(one, WEEK, TODAY);
  assert.equal(s.units.length, 21);
  assert.ok(s.missing.some(m => m.unit.id === id));
  assert.equal(M.summarize(one, LAST, TODAY).units.length, 20, "it was not expected last week");
  assert.deepEqual(M.reportedSeries(one, M.historyWeeks(one)).map(w => w.total).slice(-2), [20, 21]);
  assert.equal(M.draftEntry(one, WEEK, id).source, "blank");
  assert.ok(M.isValidState(one));

  assert.deepEqual(M.validateLead(one, { unit: "navy", lead: " " }).map(e => e.field), ["lead"]);
  const two = M.setLead(one, "navy", " Robin Vale ");
  assert.equal(M.unitById(two, "navy").lead, "Robin Vale");
  assert.equal(M.unitById(one, "navy").lead, "Elena Vasquez");
  assert.deepEqual(M.setRemarks(two, WEEK, ["One", "Two"]).remarks[WEEK], ["One", "Two"]);
});

test("trends count what the summary counts", () => {
  const state = demo();
  const weeks = M.historyWeeks(state);
  const s = M.summarize(state, WEEK, TODAY);
  assert.deepEqual(M.reportedSeries(state, weeks).at(-1), { week: WEEK, reported: 15, total: 20 });
  const lights = M.stoplightSeries(state, weeks).at(-1);
  assert.equal(lights.mitigate, s.mitigate.length);
  assert.equal(lights.critical, s.critical.length);
  assert.equal(M.figureSeries(state, "pipeline", "kind:Mission area", weeks).at(-1).value, s.scorecard[0].totals.pipeline.value);
  assert.deepEqual(M.figureSeries(state, "pipeline", "kind:Account", weeks).at(-1), { week: WEEK, value: s.scorecard[1].totals.pipeline.value, carried: 1 });
  assert.equal(M.figureSeries(state, "opps", "unit:lmcw", weeks).at(-1).value, state.entries[WEEK].lmcw.figures.opps);
  assert.deepEqual(M.actionSeries(state, weeks, TODAY).at(-1), { week: WEEK, open: s.actions.open.length, pastDue: s.actions.pastDue.length });
  const history = M.stoplightHistory(state, unit("product-development"), weeks);
  assert.deepEqual(history.map(h => h.row.key), ["action", "risks"], "top priorities has no stoplight, so no row");
  assert.deepEqual(history[1].cells.slice(-2), ["Mitigate", "Critical Action Needed"]);
  assert.equal(M.stoplightHistory(state, unit("army"), weeks)[0].cells.at(-1), null, "a week with no report is an empty cell");
});

test("weeks start on Monday and dates never shift with daylight saving", () => {
  assert.equal(M.mondayOf("2026-12-06"), "2026-11-30");
  assert.equal(M.mondayOf("2026-11-30"), "2026-11-30");
  assert.equal(M.addDays("2026-11-01", 1), "2026-11-02");
  assert.equal(M.daysBetween("2026-03-07", "2026-03-09"), 2);
  assert.equal(M.isDateKey("2026-02-30"), false);
  assert.deepEqual(M.weekRange(WEEK, 3), ["2026-11-16", "2026-11-23", WEEK]);
  assert.equal(M.asOfFor(WEEK, TODAY), TODAY);
  assert.equal(M.asOfFor(LAST, TODAY), "2026-11-29");
});

test("titles and subtitles take no closing period, and the copy has no em dashes", () => {
  assert.doesNotMatch(html, /—/, "no em dashes");
  const titles = [
    ...[...html.matchAll(/(?:viewHead|block)\(\s*(?:TITLES\.\w+|`[^`]*`|"([^"]*)")\s*,\s*(?:`([^`]*)`|"([^"]*)")/g)].flatMap(m => [m[1], m[2], m[3]]),
    ...html.match(/const TITLES = (\{[^}]*\})/)[1].match(/"[^"]+"/g),
    ...Object.values(C.templates).flatMap(t => [t.name, ...t.rows.flatMap(r => [r.label, ...(r.prompts || []).map(p => p.label)])]),
    ...C.figures.map(f => f.label), ...C.groups.map(g => g.name),
  ].filter(Boolean);
  assert.ok(titles.length > 60);
  for (const t of titles) assert.doesNotMatch(t.replace(/"/g, ""), /\.\s*$|\.\s+\S/, `title or subtitle "${t}" has a period`);
});

test("the walkthrough is silent, shows the app itself and leaves the visitor's data alone", () => {
  // No sound: no audio or video element, no audio interface, no media file.
  assert.doesNotMatch(html, /<audio|<video|AudioContext|speechSynthesis|new Audio\(|\.(?:mp3|mp4|webm|wav|ogg)\b/i);
  // No picture files either. The stage shows this same page in a frame, so a picture cannot go out of date.
  assert.doesNotMatch(html, /<img\b/);
  assert.match(html, /frame\.src = `\$\{location\.pathname\}\?tour=1#summary`/);
  // In that frame the page starts from fresh demo data and saves nothing.
  assert.match(html, /get\(key\) \{ if \(TOUR && key === STORE_KEY\) return null;/);
  assert.match(html, /set\(key, value\) \{ if \(TOUR\) return true;/);
  const steps = html.slice(html.indexOf("const TOUR_STEPS = ["), html.indexOf("// Inside the frame: plays one step"));
  const found = [...steps.matchAll(/\{ part: (\d), title: "([^"]+)",\s+text: "([^"]+)",\s+run: async t =>/g)];
  assert.equal(found.length, 20, "twenty steps, each with a title, a caption and a part");
  assert.deepEqual([...new Set(found.map(m => Number(m[1])))], [0, 1, 2], "the parts come in order");
  for (const [, , title, text] of found) {
    assert.doesNotMatch(title, /\.$|\.\s+\S|—|!/, `a step title is a title: ${title}`);
    assert.match(text, /\.$/, `a caption is a sentence: ${text}`);
    assert.doesNotMatch(text, /—|!/);
  }
});

test("the page is self-contained, in the Classic style alone", () => {
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet|@import|fetch\(|XMLHttpRequest/);
  assert.doesNotMatch(html, /url\((?!data:)/);
  assert.match(html, /<html lang="en" data-theme="light" data-style="classic">/, "light and Classic are the defaults");
  assert.match(html, /<style id="style-classic">\s*\/\* ---------- Classic ----------\s+The app's only style, chosen by the owner/);
  assert.doesNotMatch(html, /style-select|weekly-review:style|data-style="(?:astrion|comfortable)"|@font-face/, "no Display switch, no other style, no embedded fonts");
  for (const name of new Set([...html.matchAll(/#ast-([a-z0-9-]+)|icon\("([a-z0-9-]+)"|icon: "([a-z0-9-]+)"|"(trend-(?:up|down))"/g)].map(m => m[1] || m[2] || m[3] || m[4]))) {
    assert.ok(html.includes(`<symbol id="ast-${name}"`), `icon ${name} is embedded`);
  }
});
