import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runInThisContext } from "node:vm";

// The SPG-EPGR weekly review demo (spg-epgr.html). Its model is the script block with the id "weekly-review-model": it
// touches no page element, so these tests run it here. The browser spec drives the screens.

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
const TODAY = "2026-12-01";
const WEEK = "2026-11-30";

/** A hand-made state: every other person has no entry, so totals cover only the people named here. */
function smallState() {
  const metrics = (pipeline, submitted, utilization) => ({ pipeline, inWork: 2, submitted, awarded: 0, openReqs: 1, utilization });
  const programs = (status, note = "") => Object.fromEntries(M.programsOf("p2").map(p => [p.id, { status, note }]));
  return {
    version: M.STATE_VERSION, anchorWeek: WEEK, nextActionId: 4,
    entries: {
      "2026-11-23": {
        p1: { submittedAt: "2026-11-23T09:00", metrics: metrics(100, 10, 80), programs: {}, wins: [], issues: [], asks: [] },
        p2: { submittedAt: "2026-11-23T09:30", metrics: metrics(50, 5, 90), programs: programs("Watch", "Vendor quote late."), wins: [], issues: [], asks: [] },
      },
      [WEEK]: {
        p1: { submittedAt: "2026-11-30T08:15", metrics: metrics(110, 0, 84), programs: {}, wins: ["Won the follow-on."], issues: [], asks: ["Approve travel."] },
      },
    },
    actions: [
      { id: "A-001", title: "Past due item", owner: "p1", program: null, opened: "2026-11-02", due: "2026-11-20", status: "Open", closed: null },
      { id: "A-002", title: "Closed today", owner: "p2", program: null, opened: "2026-11-10", due: "2026-12-20", status: "Done", closed: TODAY },
      { id: "A-003", title: "Due soon", owner: "p2", program: null, opened: "2026-11-25", due: "2026-12-04", status: "In progress", closed: null },
    ],
  };
}

test("the demo is made of twelve weeks ending with the week that holds today, the same on every load", () => {
  const a = M.generateDemo(TODAY);
  const b = M.generateDemo(TODAY);
  assert.deepEqual(a, b);
  assert.equal(a.anchorWeek, WEEK);
  assert.ok(M.isValidState(a));
  const weeks = M.historyWeeks(a);
  assert.equal(weeks.length, C.historyWeeks);
  assert.equal(weeks.at(-1), WEEK);
  assert.deepEqual(Object.keys(a.entries).sort(), weeks);
  // The first week has nothing earlier to carry from, so nobody misses it.
  assert.equal(Object.keys(a.entries[weeks[0]]).length, C.people.length);
  // Nothing in the demo happens after today.
  for (const action of a.actions) {
    assert.ok(action.opened <= TODAY, `${action.id} opened after today`);
    assert.ok(!action.closed || action.closed <= TODAY, `${action.id} closed after today`);
    assert.equal(action.status === "Done", Boolean(action.closed), `${action.id} status and close date agree`);
  }
  // A later visit builds the demo around its own week.
  assert.equal(M.generateDemo("2027-01-13").anchorWeek, "2027-01-11");
});

test("the demo's current week has two entries missing and tells the scripted story", () => {
  const state = M.generateDemo(TODAY);
  const s = M.summarize(state, WEEK, TODAY);
  assert.deepEqual(s.people.missing.map(p => p.name), ["Riley Brooks", "Sam Okafor"]);
  assert.equal(s.people.submitted.length, 6);
  const change = name => s.changes.find(c => c.program.name === name);
  assert.equal(change("Granite Relay").prevStatus, "Watch");
  assert.equal(change("Granite Relay").status, "At risk");
  assert.equal(change("Granite Relay").worse, true);
  assert.equal(change("Cobalt Gate").status, "On track");
  assert.equal(change("Cobalt Gate").worse, false);
  assert.equal(s.asks.length, 1);
  assert.ok(s.actions.pastDue.length > 0);
  assert.match(s.alert, /^2 entries missing · 1 decision requested · \d+ action items? past due$/);
  // The SBAR item, with its decision date four days into the week.
  assert.equal(s.decisions.length, 1);
  assert.equal(s.decisions[0].title, "Expedite the Granite Relay vendor delivery");
  assert.equal(s.decisions[0].person.name, "Casey Morgan");
  assert.equal(s.decisions[0].neededBy, "2026-12-04");
  assert.match(s.decisions[0].assessment, /^I assess /);
  // The Granite Relay integration test moved out four weeks, and the milestones table keeps it although it is beyond six weeks.
  const granite = s.milestones.find(p => p.program.id === "granite-relay");
  assert.equal(granite.milestone, "Integration test");
  assert.equal(granite.milestoneMovedDays, 28);
  assert.deepEqual(s.moved.map(p => p.program.id), ["granite-relay"]);
});

test("pursuit figures are asked only of people who own a pursuit, and projects carry milestones", () => {
  const state = M.generateDemo(TODAY);
  M.useRoster(state);
  const keys = id => M.figuresFor(id).map(m => m.key);
  assert.deepEqual(keys("p1"), ["pipeline", "inWork", "submitted", "awarded", "openReqs", "utilization"], "a capture lead with pursuits");
  assert.deepEqual(keys("p2"), ["openReqs", "utilization"], "a program manager with projects only");
  const entry = state.entries[WEEK].p2;
  assert.equal(entry.metrics.pipeline, null);
  for (const p of M.programsOf("p2")) {
    assert.equal(p.kind, "Project");
    assert.ok(M.isDateKey(entry.programs[p.id].milestoneDate), `${p.name} has a milestone date`);
    assert.ok(entry.programs[p.id].milestone, `${p.name} has a milestone`);
  }
  for (const p of M.programsOf("p1")) assert.equal(entry.programs[p.id], undefined);
  // Activities carry a next step and its date, like a project's milestone.
  const activity = state.entries[WEEK].p5.programs["lab-modernization"];
  assert.equal(M.programById("lab-modernization").kind, "Activity");
  assert.ok(activity.milestone && M.isDateKey(activity.milestoneDate));
  assert.deepEqual(M.figuresFor("p5").map(m => m.key), ["openReqs", "utilization"], "an activity adds no pursuit figures");
  assert.equal(state.entries[WEEK].p1.programs["harbor-watch"].milestone, undefined, "pursuits carry no milestone");
  // Pipeline adds up only the pursuit owners.
  const owners = M.CONFIG.people.filter(p => M.figuresFor(p.id).some(m => m.key === "pipeline")).map(p => p.id);
  assert.deepEqual(owners, ["p1", "p4", "p7"]);
});

test("each summary figure breaks down by person and adds up to the tile", () => {
  const state = M.generateDemo(TODAY);
  const s = M.summarize(state, WEEK, TODAY);
  for (const m of s.metrics) {
    const b = M.metricBreakdown(state, WEEK, m.key);
    assert.equal(b.total, m.value, `${m.label} total`);
    const values = b.rows.map(r => r.value).filter(v => v !== null);
    const combined = m.agg === "avg" ? values.reduce((a, v) => a + v, 0) / values.length : values.reduce((a, v) => a + v, 0);
    assert.equal(Math.round(combined * 10 ** m.decimals) / 10 ** m.decimals, m.value, `${m.label} rows add up`);
  }
  const pipeline = M.metricBreakdown(state, WEEK, "pipeline");
  assert.deepEqual(pipeline.rows.map(r => r.person.id).sort(), ["p1", "p4", "p7"]);
  const reqs = M.metricBreakdown(state, WEEK, "openReqs");
  assert.equal(reqs.rows.length, 8);
  assert.deepEqual(reqs.rows.filter(r => r.source === "Repeated").map(r => r.person.name).sort(), ["Riley Brooks", "Sam Okafor"]);
  const flow = M.metricBreakdown(state, WEEK, "submitted");
  assert.ok(flow.rows.every(r => r.source === "Submitted"), "a weekly figure repeats nothing");
});

test("running figures repeat a missing entry's last figure, weekly figures do not", () => {
  const t = M.weekTotals(smallState(), WEEK);
  assert.deepEqual({ ...t.pipeline }, { value: 160, n: 2, carried: 1 }, "p1 this week plus p2 carried from last week");
  assert.deepEqual({ ...t.submitted }, { value: 0, n: 1, carried: 0 }, "only p1 counts toward this week's submissions");
  assert.deepEqual({ ...t.utilization }, { value: 87, n: 2, carried: 1 }, "an average over p1 now and p2 carried");
  const before = M.weekTotals(smallState(), "2026-11-16");
  assert.equal(before.pipeline.value, null, "a week before any entry has no figure");
});

test("the summary compares each figure with last week computed the same way", () => {
  const s = M.summarize(smallState(), WEEK, TODAY);
  const pipeline = s.metrics.find(m => m.key === "pipeline");
  assert.equal(pipeline.value, 160);
  assert.equal(pipeline.prev, 150);
  assert.equal(pipeline.delta, 10);
  const submitted = s.metrics.find(m => m.key === "submitted");
  assert.equal(submitted.delta, -15);
  assert.equal(M.formatDelta(submitted, submitted.delta), "−$15.0M");
  assert.equal(M.formatDelta(pipeline, 0), "No change");
  assert.deepEqual(s.asks.map(a => [a.person.id, a.text]), [["p1", "Approve travel."]]);
  assert.deepEqual(s.wins.map(a => a.text), ["Won the follow-on."]);
  // p2 missed this week: its programs show last week's status, marked as repeated, and do not count as a change.
  const repeated = s.programs.filter(p => p.owner.id === "p2");
  assert.ok(repeated.length > 0 && repeated.every(p => p.carried && !p.changed));
});

test("action items are open until the day they close, and past due after their due date", () => {
  const state = smallState();
  const s = M.summarize(state, WEEK, TODAY);
  assert.deepEqual(s.actions.open.map(a => a.id), ["A-001", "A-003"], "an item closed today no longer counts as open today");
  assert.deepEqual(s.actions.pastDue.map(a => a.id), ["A-001"]);
  assert.deepEqual(s.actions.dueSoon.map(a => a.id), ["A-003"]);
  assert.deepEqual(s.actions.closedThisWeek.map(a => a.id), ["A-002"]);
  assert.equal(s.actions.oldestDays, 29);
  assert.ok(M.isOpenAt(state.actions[1], "2026-11-30"), "the closed item was still open the day before it closed");
  // A past week is judged at its Sunday.
  const last = M.summarize(state, "2026-11-23", TODAY);
  assert.equal(last.asOf, "2026-11-29");
  assert.deepEqual(last.actions.open.map(a => a.id).sort(), ["A-001", "A-002", "A-003"]);
});

test("the draft narrative uses only the figures the summary shows", () => {
  const state = M.generateDemo(TODAY);
  const s = M.summarize(state, WEEK, TODAY);
  const n = s.narrative;
  assert.match(n, /^6 of 8 entries are in\. Riley Brooks and Sam Okafor have not submitted\./);
  for (const m of s.metrics.filter(x => x.phrase)) assert.ok(n.includes(M.formatValue(m, m.value)), `${m.label} figure is in the narrative`);
  assert.ok(n.includes(`${s.actions.open.length} action items are open and ${s.actions.pastDue.length} are past due.`));
  assert.ok(n.includes("Granite Relay moved from Watch to At risk."));
  assert.ok(n.includes("Running totals repeat the last figures"), "the narrative says when figures are repeated");
  assert.ok(n.includes("1 decision is requested, needed by Dec 4."));
  assert.ok(n.includes("Granite Relay moved its integration test later, to "));
  // Every number in the narrative is one the page shows: a figure, a count, or a day count.
  const shown = new Set([
    ...s.metrics.flatMap(m => [M.formatValue(m, m.value), m.delta === null ? "" : M.formatDelta(m, Math.abs(m.delta)).slice(1)]),
    String(s.people.submitted.length), String(s.people.total), String(s.watch.length), String(s.asks.length), String(s.decisions.length),
    String(s.actions.open.length), String(s.actions.pastDue.length), String(s.actions.oldestDays),
  ]);
  // Dates are checked above; every other number must be one the page shows.
  const withoutDates = n.replace(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}\b/g, "");
  for (const token of withoutDates.match(/\$?[\d,.]+[M%]?(?: pts)?/g).map(t => t.replace(/[.,]$/, ""))) {
    assert.ok([...shown].some(v => v === token || v.startsWith(token)), `${token} in the narrative is not a figure the page shows`);
  }
  const quiet = M.summarize(smallState(), WEEK, TODAY);
  assert.ok(quiet.narrative.includes("No program is at risk or blocked."));
});

test("the email copy carries the summary with headings that have no closing period", () => {
  const s = M.summarize(M.generateDemo(TODAY), WEEK, TODAY);
  const text = M.emailText(s);
  assert.ok(text.startsWith("SPG-EPGR: week of Nov 30, 2026\n\n"));
  assert.ok(text.includes(s.narrative));
  for (const heading of ["Asks of leadership", "Program status", "Milestones that moved", "Past due action items", "Missing entries"]) {
    assert.ok(text.includes(`\n${heading}\n- `), `${heading} section`);
  }
  assert.ok(text.includes("\nDecisions requested\n\nDecision needed by Dec 4: Expedite the Granite Relay vendor delivery (Casey Morgan, Granite Relay)\nSituation: The Granite Relay vendor"));
  for (const part of ["Background: ", "Assessment: I assess", "Recommendation: Approve"]) assert.ok(text.includes(`\n${part}`), part);
  assert.ok(text.indexOf("Decisions requested") < text.indexOf("Asks of leadership"), "decisions come first");
});

test("an entry opens with last week's running figures, weekly figures at zero and the same statuses", () => {
  const state = smallState();
  const draft = M.draftEntry(state, WEEK, "p2");
  assert.equal(draft.source, "prefill");
  assert.equal(draft.fromWeek, "2026-11-23");
  assert.equal(draft.entry.metrics.openReqs, 1, "a running figure carries over");
  assert.equal(draft.entry.metrics.pipeline, null, "p2 owns no pursuit, so pursuit figures are not asked");
  assert.equal(draft.entry.metrics.submitted, null);
  assert.deepEqual(draft.entry.sbars, []);
  for (const p of M.programsOf("p2")) {
    assert.equal(draft.entry.programs[p.id].status, "Watch");
    assert.equal(draft.entry.programs[p.id].milestone, "", "no milestone last week, so none to carry");
  }
  const owner = M.draftEntry(state, WEEK, "p4");
  assert.equal(owner.entry.metrics.submitted, 0, "a pursuit owner's weekly figures start at zero");
  assert.equal(M.draftEntry(state, WEEK, "p1").source, "submitted");
  assert.equal(M.draftEntry(state, WEEK, "p5").source, "blank");
});

test("an entry is checked before it is saved", () => {
  const state = smallState();
  const entry = M.draftEntry(state, WEEK, "p2").entry;
  assert.deepEqual(M.validateEntry(entry, "p2"), []);
  const bad = JSON.parse(JSON.stringify(entry));
  bad.metrics.pipeline = -1;
  bad.metrics.openReqs = Number.NaN;
  bad.metrics.utilization = 120;
  const program = M.programsOf("p2")[0];
  bad.programs[program.id] = { status: "At risk", note: " ", milestone: "", milestoneDate: "2026-12-40" };
  bad.sbars = [{ title: "Fund the test", situation: "x", background: "", assessment: "y", recommendation: "z", neededBy: "" }];
  const fields = M.validateEntry(bad, "p2").map(e => e.field);
  assert.deepEqual(fields, [
    "metric-openReqs", "metric-utilization", `note-${program.id}`, `milestone-date-${program.id}`, `milestone-${program.id}`,
    "sbar-0-background", "sbar-0-neededBy",
  ], "pipeline is not asked of p2, so its bad value is not checked");
  const good = JSON.parse(JSON.stringify(entry));
  good.sbars = [{ title: "Fund the test", situation: "a", background: "b", assessment: "I assess c", recommendation: "d", neededBy: "2026-12-04" }];
  assert.deepEqual(M.validateEntry(good, "p2"), []);

  const saved = M.submitEntry(state, WEEK, "p2", entry, "2026-12-01T10:05");
  assert.equal(state.entries[WEEK].p2, undefined, "the old state is left alone");
  const s = M.summarize(saved, WEEK, TODAY);
  assert.equal(s.people.missing.length, C.people.length - 2);
  assert.equal(M.formatStamp("2026-12-01T10:05"), "Tue Dec 1, 10:05 am");
});

test("action items are added and closed with their dates", () => {
  const state = smallState();
  assert.deepEqual(M.validateAction({ title: " ", owner: "nobody", due: "2026-11-01" }, TODAY).map(e => e.field), ["title", "owner", "due"]);
  const { state: added, id } = M.addAction(state, { title: "  Call the vendor  ", owner: "p3", program: "tidewater", due: "2026-12-10" }, TODAY);
  assert.equal(id, "A-004");
  assert.equal(added.nextActionId, 5);
  assert.deepEqual(added.actions.at(-1), { id: "A-004", title: "Call the vendor", owner: "p3", program: "tidewater", opened: TODAY, due: "2026-12-10", status: "Open", closed: null });
  const done = M.updateAction(added, "A-004", { status: "Done" }, TODAY);
  assert.equal(done.actions.at(-1).closed, TODAY);
  const reopened = M.updateAction(done, "A-004", { status: "In progress", due: "2026-12-12" }, TODAY);
  assert.equal(reopened.actions.at(-1).closed, null);
  assert.equal(reopened.actions.at(-1).due, "2026-12-12");
  const csv = M.actionsCsv(reopened).split("\r\n");
  assert.equal(csv[0], "ID,Item,Owner,Program,Opened,Due,Status,Closed");
  assert.equal(csv.at(-2), "A-004,Call the vendor,Riley Brooks,Tidewater,2026-12-01,2026-12-12,In progress,");
});

test("people and programs are added on the Team screen and counted from the week they join", () => {
  const state = M.generateDemo(TODAY);
  assert.deepEqual(M.validatePerson(state, { name: " jordan avery ", role: "" }).map(e => e.field), ["name", "role"], "names are unique, ignoring case");
  assert.deepEqual(M.validatePerson(state, { name: "Pat Lee", role: "Engineer", projects: "Tidewater", activities: "Mentoring\nmentoring" }).map(e => e.field), ["projects", "activities"],
    "a name already on the team, and a name listed twice");
  const { state: one, id, programIds } = M.addPerson(state, { name: " Pat Lee ", role: "Systems engineer", projects: "Delta Bridge\n\nIndia Works", activities: "Mentoring program" }, WEEK);
  assert.equal(id, "p9");
  assert.deepEqual(programIds, ["delta-bridge", "india-works", "mentoring-program"], "every listed project and activity, blank lines skipped");
  assert.equal(state.people, undefined, "the old state is left alone");
  const s = M.summarize(one, WEEK, TODAY);
  assert.equal(s.people.total, 9);
  assert.deepEqual(s.people.missing.map(p => p.name), ["Riley Brooks", "Sam Okafor", "Pat Lee"]);
  const last = M.summarize(one, "2026-11-23", TODAY);
  assert.equal(last.people.total, 8, "a person added this week is not missing from last week");
  assert.deepEqual(M.submissionSeries(one, M.historyWeeks(one)).map(w => w.total).slice(-2), [8, 9]);
  assert.deepEqual(M.figuresFor("p9").map(m => m.key), ["openReqs", "utilization"]);
  const draft = M.draftEntry(one, WEEK, "p9");
  assert.equal(draft.source, "blank");
  assert.deepEqual({ ...draft.entry.programs["delta-bridge"] }, { status: "On track", note: "", milestone: "", milestoneDate: "" });
  assert.deepEqual({ ...draft.entry.programs["mentoring-program"] }, { status: "On track", note: "", milestone: "", milestoneDate: "" }, "an activity carries a next step");

  assert.deepEqual(M.validateProgram(one, { names: "Delta bridge", kind: "Pursuit", owner: "p9" }).map(e => e.field), ["names"]);
  assert.deepEqual(M.validateProgram(one, { names: "  ", kind: "Pursuit", owner: "p9" }).map(e => e.field), ["names"]);
  assert.deepEqual(M.validateProgram(one, { names: "Echo Ridge", kind: "Other", owner: "nobody" }).map(e => e.field), ["kind", "owner"]);
  const { state: two, ids } = M.addProgram(one, { names: "Echo Ridge\nFoxtrot Line", kind: "Pursuit", owner: "p9" });
  assert.deepEqual(ids, ["echo-ridge", "foxtrot-line"]);
  M.useRoster(two);
  assert.deepEqual(M.programsOf("p9").map(p => [p.id, p.kind]), [
    ["delta-bridge", "Project"], ["india-works", "Project"], ["mentoring-program", "Activity"], ["echo-ridge", "Pursuit"], ["foxtrot-line", "Pursuit"],
  ]);
  assert.ok(M.figuresFor("p9").some(m => m.key === "pipeline"), "owning a pursuit adds the pursuit figures");
  assert.ok(M.isValidState(two));
  // A reset goes back to the demo team.
  M.generateDemo(TODAY);
  assert.equal(M.roster().people.length, 8);
});

test("a finished item closes from its week on, keeps its history, and can be reopened", () => {
  const state = M.generateDemo(TODAY);
  // The demo closes Kestrel Link as won this week.
  let s = M.summarize(state, WEEK, TODAY);
  assert.deepEqual(s.closed.map(c => [c.program.id, c.outcome, c.owner.id]), [["kestrel-link", "Won", "p1"]]);
  assert.ok(!s.programs.some(p => p.program.id === "kestrel-link"), "a closed item leaves the status list");
  assert.ok(s.narrative.includes("Kestrel Link closed: won."));
  assert.ok(M.emailText(s).includes("\nClosed this week\n- Kestrel Link (Pursuit, Jordan Avery): Won\n"));
  const last = M.summarize(state, "2026-11-23", TODAY);
  assert.ok(last.programs.some(p => p.program.id === "kestrel-link"), "last week still shows it");
  assert.deepEqual(last.closed, []);
  M.useRoster(state);
  assert.deepEqual(M.programsOf("p1").map(p => p.id), ["harbor-watch"]);
  assert.deepEqual(M.programsOf("p1", "2026-11-23").map(p => p.id), ["harbor-watch", "kestrel-link"]);
  assert.ok(!("kestrel-link" in M.draftEntry(state, "2026-12-07", "p1").entry.programs), "next week's form leaves it out");

  assert.deepEqual(M.validateClose(state, "granite-relay", "Won").map(e => e.message), ["Choose how Granite Relay ended."], "a project cannot be won");
  assert.deepEqual(M.validateClose(state, "kestrel-link", "Won").map(e => e.message), ["Kestrel Link is already closed."]);
  assert.deepEqual(M.validateClose(state, "granite-relay", "Complete"), []);

  // Closing someone's last pursuit stops asking them for pursuit figures.
  const lost = M.closeProgram(state, "harbor-watch", "Lost", WEEK);
  assert.equal(state.programs.find(p => p.id === "harbor-watch").closed, undefined, "the old state is left alone");
  M.useRoster(lost);
  assert.deepEqual(M.figuresFor("p1").map(m => m.key), ["openReqs", "utilization"]);
  s = M.summarize(lost, WEEK, TODAY);
  assert.deepEqual(s.closed.map(c => c.program.id).sort(), ["harbor-watch", "kestrel-link"]);
  assert.deepEqual(M.riskSeries(lost, [WEEK]).map(r => r.value), [M.riskSeries(state, [WEEK])[0].value - (M.programStatusAt(state, WEEK, M.programById("harbor-watch")).status === "At risk" ? 1 : 0)]);

  const back = M.reopenProgram(lost, "harbor-watch");
  M.useRoster(back);
  assert.deepEqual(M.programsOf("p1").map(p => p.id), ["harbor-watch"]);
  assert.ok(M.figuresFor("p1").some(m => m.key === "pipeline"));
  assert.ok(M.isValidState(back));
});

test("weeks start on Monday and dates never shift with daylight saving", () => {
  assert.equal(M.mondayOf("2026-12-06"), "2026-11-30");
  assert.equal(M.mondayOf("2026-11-30"), "2026-11-30");
  assert.equal(M.addDays("2026-11-01", 1), "2026-11-02");
  assert.equal(M.daysBetween("2026-03-07", "2026-03-09"), 2);
  assert.equal(M.isDateKey("2026-02-30"), false);
  assert.deepEqual(M.weekRange(WEEK, 3), ["2026-11-16", "2026-11-23", WEEK]);
});

test("the Astrion styles follow the brand rules they can be checked for in source", () => {
  const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join("\n");
  const kit = new Set(["#050607", "#0B0D10", "#171B22", "#EEEDE7", "#8A8F99", "#23CEF0", "#E2FDFF", "#FFFFFF"]);
  for (const hex of css.match(/#[0-9A-Fa-f]{6}\b/g)) assert.ok(kit.has(hex.toUpperCase()), `${hex} is not an Astrion kit color`);
  assert.doesNotMatch(css, /border-radius:\s*[1-9]|box-shadow:\s*(?!none\b)[^\s;]|linear-gradient|radial-gradient/);
  // Table text is set in pt between 8 and 10.
  for (const m of css.matchAll(/table\.data[^{]*\{[^}]*font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)pt/g)) {
    assert.ok(Number(m[1]) >= 8 && Number(m[1]) <= 10, `table text at ${m[1]}pt`);
  }
  assert.doesNotMatch(html, /—/, "no em dashes");
  // Titles and subtitles take no closing period.
  const titles = [
    ...[...html.matchAll(/(?:viewHead|block)\(\s*(?:TITLES\.\w+|`[^`]*`|"([^"]*)")\s*,\s*(?:`([^`]*)`|"([^"]*)")/g)].flatMap(m => [m[1], m[2], m[3]]),
    ...Object.values(html.match(/const TITLES = (\{[^}]*\})/)[1].match(/"[^"]+"/g)),
  ].filter(Boolean);
  assert.ok(titles.length > 20);
  for (const t of titles) assert.doesNotMatch(t.replace(/"/g, ""), /\.\s*$|\.\s+\S/, `title or subtitle "${t}" has a period`);
  // Subtitles held in variables.
  for (const sub of [...html.matchAll(/const sub = ([\s\S]*?);\n/g)].flatMap(m => m[1].match(/"[^"]+"/g) || [])) {
    assert.doesNotMatch(sub, /\.\s*"$|\.\s+\S/, `subtitle ${sub} has a period`);
  }
});

test("the page is self-contained and says its data is made up", () => {
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet|@import|fetch\(|XMLHttpRequest/);
  assert.doesNotMatch(html, /url\((?!data:)/);
  assert.match(html, /<strong>Demo data\.<\/strong> Every name, program and figure on this page is made up\./);
  assert.match(html, /Enter made-up figures only, never real program, customer or company data\./);
  assert.match(html, /<html lang="en" data-theme="light" data-style="classic">/, "light and the Classic style are the defaults");
  // Classic, the default and the one style outside the brand, sits in its own style block and says so.
  assert.match(html, /<style id="style-classic">\s*\/\* ---------- Display: Classic ----------\s+The default style, chosen by the owner/);
  assert.equal(C.appName, "SPG-EPGR");
  assert.match(html, /<title>SPG-EPGR · Demo<\/title>/);
  assert.match(html, /<span class="nav-app">SPG-EPGR<\/span>/);
  for (const name of new Set([...html.matchAll(/#ast-([a-z0-9-]+)|icon\("([a-z0-9-]+)"|icon: "([a-z0-9-]+)"|"(trend-(?:up|down))"/g)].map(m => m[1] || m[2] || m[3] || m[4]))) {
    assert.ok(html.includes(`<symbol id="ast-${name}"`), `icon ${name} is embedded`);
  }
});
