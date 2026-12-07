// The model review workbench demo (mbse-workbench.html). Its logic sits in one script block that touches no page, so it
// runs here as it runs in the browser. The texts, the recorded replies, the planted faults and the answer key are read
// from the page too, so these tests hold the page that ships, not a copy.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runInThisContext } from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(resolve(root, "mbse-workbench.html"), "utf8");

function block(id) {
  const found = html.match(new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`));
  assert.ok(found, `the ${id} block is in the page`);
  return found[1];
}
runInThisContext(block("mbse-workbench-core"), { filename: "mbse-workbench.html#mbse-workbench-core" });
const W = globalThis.MbseWorkbench;

const MODEL = block("demo-model").replace(/^\r?\n/, "");
const DOCUMENT = block("demo-document").trim();
const REPLIES = JSON.parse(block("recorded-replies"));
const SEEDED = JSON.parse(block("seeded-faults"));
const GOLDEN = JSON.parse(block("answer-key"));
const build = (over = {}) => W.build({ modelText: MODEL, documentText: DOCUMENT, replies: REPLIES, seeded: SEEDED, ...over });
const last = id => String(id).split("::").pop();

test("the page says it is a demo with made-up content, and it calls nothing", () => {
  assert.match(html, /<title>Model Review Workbench · Demo<\/title>/);
  assert.match(html, /<meta name="robots" content="noindex">/);
  // The name and the version at the top of the page come from one place in the logic.
  assert.equal(W.NAME, "Model Review Workbench");
  assert.match(W.VERSION, /^\d+\.\d+\.\d+$/);
  assert.match(html, /<span class="brand-name" data-region="app-name">Model Review Workbench<\/span>/);
  assert.match(html, /<span class="version" data-region="version"><\/span>/);
  assert.match(html, /every figure here are made up/);
  assert.match(html, /this page calls no model and sends nothing anywhere/);
  assert.match(html, /do not paste a program model or controlled data/);
  // One file with nothing loaded from elsewhere, and no code that could send what a visitor types.
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+rel="stylesheet"|<img|<iframe/);
  assert.doesNotMatch(html, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/);
  assert.doesNotMatch(html, /—/, "no em dash");
  assert.doesNotMatch(html, /claude-[a-z]+-\d/, "no model identifier");
});

test("the reader turns the demo model into elements and relationships with no problems", () => {
  const model = W.readModel(MODEL), v = W.modelViews(model);
  assert.deepEqual(model.errors, []);
  assert.equal(v.requirements.length, 14);
  assert.equal(v.parts.length, 9);
  assert.equal(v.verifications.length, 10);
  assert.equal(v.connections.length, 9);
  assert.equal(v.definitions.filter(d => d.kind === "port def").length, 8);

  const detect = v.requirements.find(r => r.name === "detectRange");
  assert.equal(detect.id, "CinderRidgeCUAS::Requirements::detectRange");
  assert.equal(detect.shortId, "SYS-001");
  assert.equal(detect.text, "The system shall detect a Group 1 unmanned aircraft at a slant range of 3 km or more.");
  assert.deepEqual(detect.satisfiedBy, ["CinderRidgeCUAS::Structure::CinderRidgeSystem::radar"]);
  assert.deepEqual(detect.verifiedBy, ["CinderRidgeCUAS::Verification::RangeDetectionTest"]);

  // A part usage takes its attributes and ports from its definition.
  const radar = v.parts.find(p => p.name === "radar");
  assert.equal(radar.typeId, "CinderRidgeCUAS::Structure::SurveillanceRadar");
  assert.deepEqual(radar.attributes, { instrumentedRangeKm: 5, trackCapacity: 30 });
  assert.deepEqual(radar.ports, ["trackOut"]);
  assert.deepEqual(radar.connectedTo.map(last), ["c2"]);

  // A feature chain such as radar.trackOut is followed through the type of the part.
  const link = v.connections.find(c => c.fromRaw === "radar.trackOut");
  assert.equal(link.from, "CinderRidgeCUAS::Structure::CinderRidgeSystem::radar.trackOut");
  assert.equal(link.toPart, "CinderRidgeCUAS::Structure::CinderRidgeSystem::c2");
  assert.equal(W.shortName(link.toPart), "Structure::CinderRidgeSystem::c2");
});

test("the reader names the line of each problem and keeps reading", () => {
  const unclosed = W.readModel("package A {\n  part def B {\n    attribute x : Real = 1.5;\n}\n");
  assert.equal(unclosed.errors.length, 1);
  assert.match(unclosed.errors[0].message, /opened on line 1 is never closed/);
  assert.equal(unclosed.elements.find(e => e.name === "x").value, 1.5);

  const unknown = W.readModel("package A {\n  flurb thing;\n  part def B;\n}\n}");
  assert.deepEqual(unknown.errors.map(e => [e.line, e.message]), [[2, "This reader does not know the keyword flurb"], [5, "This } closes nothing"]]);
  assert.ok(unknown.byId["A::B"], "the statement after the problem is still read");

  const noEnd = W.readModel("package A {\n  part def B\n  part def C;\n}");
  assert.equal(noEnd.errors[0].line, 3);
  assert.match(W.readModel("package A { doc /* never closed").errors[0].message, /comment that starts here is never closed/);
  assert.match(W.readModel("package A { part def B; part def B; }").errors[0].message, /Two elements are named A::B/);
  assert.deepEqual(W.readModel("").elements, []);
});

test("the rules find the ten planted defects and nothing else", () => {
  const state = build();
  assert.deepEqual(state.findings.map(f => f.id), [
    "unsatisfied-requirement:Requirements::interceptRange",
    "unverified-requirement:Requirements::powerEndurance",
    "unverified-requirement:Requirements::operatingTemperature",
    "broken-reference:connect c2.siteReport to gateway.reportIn",
    "broken-reference:satisfy Requirements::safeState by Structure::CinderRidgeSystem::safetyController",
    "unused-definition:Structure::AcousticArray",
    "unconnected-port:Structure::CinderRidgeSystem::c2.weatherIn",
    "duplicate-requirement-id:SYS-010",
    "open-placeholder:Requirements::operatingTemperature",
    "no-shall-statement:Requirements::mobility",
  ]);
  assert.equal(new Set(state.findings.map(f => f.rule)).size, W.RULES.length, "every rule has a defect to find");
  for (const f of state.findings) assert.ok(f.line > 0 && f.detail && f.title);
  // A broken satisfy statement is reported once, as a broken reference, and not again as a missing link.
  assert.ok(!state.findings.some(f => f.id === "unsatisfied-requirement:Requirements::safeState"));
});

test("fixing the model text removes the finding, and a finding keeps its ID when lines move", () => {
  const fixed = MODEL.replace("        satisfy Requirements::mobility by Structure::CinderRidgeSystem;",
    "        satisfy Requirements::mobility by Structure::CinderRidgeSystem;\n        satisfy Requirements::interceptRange by Structure::CinderRidgeSystem::interceptor;");
  assert.notEqual(fixed, MODEL);
  const before = build().findings.map(f => f.id), after = build({ modelText: fixed }).findings.map(f => f.id);
  assert.deepEqual(after, before.filter(id => id !== "unsatisfied-requirement:Requirements::interceptRange"));

  const moved = build({ modelText: "// a new first line\n" + MODEL });
  assert.deepEqual(moved.findings.map(f => f.id), before);
  assert.deepEqual(moved.findings.map(f => f.line), build().findings.map(f => f.line + 1));
  assert.equal(Object.keys(moved.explanations.byFinding).length, 10, "so the recorded explanations still find their findings");

  const clean = W.readModel("package P {\n requirement <'R-1'> r { doc /* The unit shall work. */ }\n part def S { part u : U; }\n part def U;\n satisfy r by S::u;\n verification def T { objective { verify r; } }\n}");
  assert.deepEqual(clean.errors, []);
  assert.deepEqual(W.runRules(clean), []);
});

test("code numbers the sentences of the document", () => {
  const doc = W.splitDocument(DOCUMENT);
  assert.equal(doc.title, "Cinder Ridge Counter-UAS System Performance Specification (made-up draft)");
  assert.equal(doc.sentences.length, 21);
  assert.deepEqual(doc.sentences.map(s => s.id), Array.from({ length: 21 }, (_, i) => `S-${String(i + 1).padStart(3, "0")}`));
  assert.deepEqual([...new Set(doc.sentences.map(s => s.section))], ["1 Scope", "3.1 Detection and tracking", "3.2 Defeat", "3.3 Interfaces", "3.4 Operations and support", "4 Verification"]);
  // A decimal point does not end a sentence.
  assert.equal(doc.sentences[8].text, "The system shall intercept a Group 2 unmanned aircraft at a range of 1.5 km or more.");
  assert.deepEqual(Object.keys(GOLDEN.sentences), doc.sentences.map(s => s.id), "the answer key covers every sentence");
});

test("each recorded reply answers the prompt the page builds today", () => {
  const state = build({ seeded: {} });
  const prompts = {
    extraction: W.PROMPTS.extraction(state.document.sentences),
    links: W.PROMPTS.links(state.extraction.records, state.shortlists),
    explanations: W.PROMPTS.explanations(state.findings, state.views),
    queries: W.PROMPTS.queries(W.QUESTIONS, state.views),
  };
  for (const [name, prompt] of Object.entries(prompts)) {
    assert.equal(REPLIES[name].prompt_digest, W.digest(prompt), `${name}: change a prompt, the model or the document only with a new recording`);
    assert.equal(typeof REPLIES[name].reply, "string", `${name}: the reply is kept as it was written`);
    assert.match(prompt, /Reply with JSON only/);
  }
  assert.match(REPLIES.recorded, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(state.replyProblems, []);
  assert.notEqual(W.digest("a"), W.digest("b"));
});

test("code refuses a requirement record that does not match the document", () => {
  const state = build(), records = state.extraction.records;
  const fromReply = records.filter(r => !r.seed);
  assert.equal(fromReply.length, 19);
  assert.ok(fromReply.every(r => r.valid), "nothing in the recorded reply was refused");
  assert.deepEqual(state.extraction.unaddressed, []);
  assert.deepEqual(state.extraction.skipped.map(s => s.source_id), ["S-001", "S-002", "S-005", "S-013"]);
  // IDs come from code: the sentence number, then the position among that sentence's records.
  assert.deepEqual(fromReply.filter(r => r.source_id === "S-017").map(r => r.id), ["R-017-1", "R-017-2"]);

  const seed = id => records.find(r => r.seed && r.seed.id === id);
  assert.deepEqual(seed("X1").problems, ["The sentence ID S-031 is not in the document"]);
  assert.deepEqual(seed("X2").problems, ["The quote is not in the sentence word for word", "The text holds a number the sentence does not: 72"]);
  assert.deepEqual(seed("X3").problems, ["The text holds a number the sentence does not: 2"]);
  for (const id of ["X1", "X2", "X3"]) assert.equal(seed(id).status, "refused");
  // Two planted faults pass every check. Only a reviewer can catch a restatement that changes the meaning.
  for (const id of ["X4", "X5"]) { assert.equal(seed(id).valid, true); assert.equal(seed(id).status, "pending"); }

  const sentences = state.document.sentences;
  const check = record => W.checkExtraction({ records: [record], skipped: [] }, sentences).records[0].problems;
  const good = { source_id: "S-015", quote: "A crew of four shall be able to place the system in operation", type: "performance", strength: "shall", text: "A crew of 4 shall be able to place the system in operation within 60 minutes of arrival.", ambiguity: null };
  assert.deepEqual(check(good), [], "four and 4 are the same number");
  assert.deepEqual(check({ ...good, type: "wish" }), ["The type wish is not one of the allowed types"]);
  assert.deepEqual(check({ ...good, strength: "may" }), ["The strength may is not shall or should"]);
  assert.deepEqual(check({ ...good, text: " " }), ["The record has no requirement text"]);
  assert.deepEqual(check({ ...good, quote: "" }), ["The record has no quote"]);
  assert.deepEqual(check({ ...good, text: "A crew of four shall set up within 45 minutes." }), ["The text holds a number the sentence does not: 45"]);

  const broken = W.checkExtraction("Here are the requirements you asked for.", sentences);
  assert.deepEqual(broken.problems, ["The reply is not JSON"]);
  assert.equal(broken.unaddressed.length, 21, "a reply that cannot be read leaves every sentence not addressed");
  assert.equal(W.checkExtraction("```json\n{\"records\":[],\"skipped\":[{\"source_id\":\"S-001\",\"reason\":\"x\"}]}\n```", sentences).unaddressed.length, 20);
});

test("a link may only name a requirement from the shortlist that code built", () => {
  const state = build(), links = state.links;
  const fromReply = links.filter(l => !l.seed);
  assert.equal(fromReply.length, 19);
  assert.ok(fromReply.every(l => l.valid));
  for (const l of fromReply.filter(x => x.element_id)) assert.ok(state.shortlists[l.record_id].some(c => c.element_id === l.element_id));

  const list = state.shortlists["R-006-1"];
  assert.equal(list[0].name, "classifyTime", "the closest model requirement comes first");
  assert.ok(list.length <= 4 && list.every(c => c.score > 0 && c.score <= 1));
  assert.deepEqual(W.shortlist("Paint the mast green.", state.views.requirements), []);

  const seed = id => links.find(l => l.seed && l.seed.id === id);
  assert.deepEqual(seed("Y1").problems, ["The element is not on the shortlist for this requirement"]);
  assert.equal(seed("Y2").valid, true, "a wrong link between two requirements that share words passes the checks");

  const check = link => W.checkLinks([link], state.extraction.records, state.shortlists).links[0].problems;
  const element = "CinderRidgeCUAS::Requirements::classifyTime";
  assert.deepEqual(check({ record_id: "R-006-1", element_id: element, match: "differs", note: "" }), []);
  assert.deepEqual(check({ record_id: "R-006-1", element_id: null, match: "none", note: "" }), []);
  assert.deepEqual(check({ record_id: "R-006-1", element_id: null, match: "same", note: "" }), ["A link with no element has to say none"]);
  assert.deepEqual(check({ record_id: "R-006-1", element_id: element, match: "none", note: "" }), ["A link that says none cannot name an element"]);
  assert.deepEqual(check({ record_id: "R-006-1", element_id: element, match: "close", note: "" }), ["The match close is not same, differs or none"]);
  assert.deepEqual(check({ record_id: "R-999-1", element_id: null, match: "none", note: "" }), ["The record R-999-1 is not a requirement that passed the checks"]);
  assert.deepEqual(check({ record_id: "R-016-2", element_id: null, match: "none", note: "" }), ["The record R-016-2 is not a requirement that passed the checks"], "a refused record cannot be linked");
});

test("an explanation is kept only for a real finding and only when every element it names is in the model", () => {
  const state = build();
  assert.deepEqual(Object.keys(state.explanations.byFinding), state.findings.map(f => f.id));
  assert.deepEqual(state.explanations.rejected, []);
  for (const x of Object.values(state.explanations.byFinding)) assert.ok(["high", "medium", "low"].includes(x.priority) && x.explanation && x.suggested_fix);

  const id = state.findings[0].id;
  const check = entry => W.checkExplanations([entry], state.findings, state.model);
  const good = { finding_id: id, explanation: "SYS-006 has no owner.", suggested_fix: "Name Structure::CinderRidgeSystem::interceptor in a satisfy statement.", priority: "high" };
  assert.equal(check(good).byFinding[id].valid, true);
  assert.deepEqual(check({ ...good, suggested_fix: "Point it at Structure::CinderRidgeSystem::laser." }).rejected[0].problems, ["It mentions Structure::CinderRidgeSystem::laser, which is not in the model"]);
  assert.deepEqual(check({ ...good, explanation: "SYS-099 has no owner." }).rejected[0].problems, ["It mentions SYS-099, which is not in the model"]);
  assert.deepEqual(check({ ...good, finding_id: "unsatisfied-requirement:Requirements::made-up" }).rejected[0].problems, ["The finding unsatisfied-requirement:Requirements::made-up is not one that the rules produced"]);
  assert.deepEqual(check({ ...good, priority: "urgent" }).rejected[0].problems, ["The priority is not high, medium or low"]);
  assert.deepEqual(check({ ...good, explanation: "" }).rejected[0].problems, ["The explanation is empty"]);
});

test("a question is answered by a query that code checks and runs on the model", () => {
  const state = build(), v = state.views;
  assert.deepEqual(state.queries.map(q => q.id), W.QUESTIONS.map(q => q.id));
  for (const q of state.queries) {
    assert.deepEqual(q.problems, [], q.id);
    const result = W.runQuery(q.query, v), key = GOLDEN.queries[q.id];
    assert.ok(result.ok);
    if (key.not_in_model) assert.ok(result.notInModel, `${q.id} is answered as not in the model`);
    else assert.deepEqual(result.rows.map(r => last(r.id)).sort(), [...key.answer].sort(), q.id);
    for (const row of result.rows) assert.ok(state.model.byId[row.id], "every row of an answer is an element of the model");
  }
  const range = W.runQuery(state.queries.find(q => q.id === "Q4").query, v);
  assert.equal(range.rows[0]["attributes.interceptRangeKm"], 2);

  const names = query => W.runQuery(query, v).rows.map(r => last(r.id));
  assert.deepEqual(names({ find: "parts", where: [{ field: "attributes.instrumentedRangeKm", op: "gt", value: 3 }] }), ["radar"]);
  assert.deepEqual(names({ find: "parts", where: [{ field: "attributes.maxTracks", op: "lte", value: "40" }] }), ["c2"]);
  assert.deepEqual(names({ find: "requirements", where: [{ field: "text", op: "contains", value: "GROUP 2" }] }), ["interceptRange"]);
  assert.deepEqual(names({ find: "requirements", where: [{ field: "shortId", op: "eq", value: "sys-010" }] }), ["engagementLog", "dataRetention"]);
  assert.deepEqual(names({ find: "requirements", where: [{ field: "satisfiedBy", op: "contains", value: "Structure::CinderRidgeSystem::power" }] }), ["powerEndurance"]);
  assert.deepEqual(names({ find: "verifications", where: [{ field: "verifies", op: "contains", value: "safeState" }] }), ["DefeatAuthorizationDemo"]);
  assert.deepEqual(names({ find: "definitions", where: [{ field: "kind", op: "eq", value: "part def" }, { field: "usedBy", op: "empty" }] }), ["CinderRidgeSystem", "AcousticArray"]);
  assert.equal(names({ find: "connections", where: [{ field: "fromPart", op: "contains", value: "c2" }] }).length, 6);
  assert.deepEqual(W.runQuery({ find: "parts" }, v).columns, ["id", "name"]);

  const refused = query => W.runQuery(query, v);
  assert.deepEqual(W.checkQuery(null), ["The query is not an object"]);
  assert.deepEqual(W.checkQuery({ find: "costs" }), ["find has to be one of: requirements, parts, definitions, connections, verifications"]);
  assert.deepEqual(W.checkQuery({ find: "parts", where: [{ field: "cost", op: "gt", value: 1 }] }), ["Condition 1: the field cost is not a field of parts"]);
  assert.deepEqual(W.checkQuery({ find: "requirements", where: [{ field: "attributes.x", op: "eq", value: 1 }] }), ["Condition 1: the field attributes.x is not a field of requirements"]);
  assert.deepEqual(W.checkQuery({ find: "parts", where: [{ field: "name", op: "like", value: "c" }] }), ["Condition 1: the test like is not one of: eq, ne, contains, empty, not_empty, gt, gte, lt, lte"]);
  assert.deepEqual(W.checkQuery({ find: "parts", where: [{ field: "name", op: "eq" }] }), ["Condition 1: the test eq needs a value"]);
  assert.deepEqual(W.checkQuery({ find: "parts", return: ["price"] }), ["The field price is not a field of parts"]);
  assert.deepEqual(W.checkQuery({ not_in_model: " " }), ["not_in_model needs a reason"]);
  assert.equal(refused({ find: "parts", where: "all" }).ok, false);
  assert.deepEqual(refused({ find: "costs" }).rows, [], "a refused query returns nothing");
});

test("a decision is entered in the ledger with who made it and when, and nothing is changed in place", () => {
  const start = W.emptyReview();
  const one = W.decide(start, "R-003-1", "accept", "  Pat  Reviewer ", "2026-12-07T15:00:00.000Z");
  const two = W.decide(one, "R-004-1", "edit", "", "2026-12-07T15:01:00.000Z", { text: "The system shall track 20 objects.", type: "performance" });
  const three = W.decide(two, "R-006-1", "reject", "Pat Reviewer", "2026-12-07T15:02:00.000Z");
  const four = W.decide(three, "R-003-1", "reopen", "Pat Reviewer", "2026-12-07T15:03:00.000Z");
  assert.deepEqual(start, { reviewer: "", decisions: {}, log: [] });
  assert.equal(one.log.length, 1);
  assert.deepEqual(four.log.map(e => [e.who, e.item, e.action]), [
    ["Pat Reviewer", "R-003-1", "accept"], ["Reviewer not named", "R-004-1", "edit"], ["Pat Reviewer", "R-006-1", "reject"], ["Pat Reviewer", "R-003-1", "reopen"],
  ]);
  assert.equal(W.statusOf(three, "R-003-1"), "accepted");
  assert.equal(W.statusOf(four, "R-003-1"), "pending", "a reopened item waits for review again, and the ledger keeps both entries");
  assert.throws(() => W.decide(start, "R-003-1", "approve", "x", "now"), /Unknown action/);

  const state = build({ review: four });
  const record = id => state.extraction.records.find(r => r.id === id);
  assert.equal(record("R-004-1").status, "edited");
  assert.equal(record("R-004-1").final.text, "The system shall track 20 objects.");
  assert.equal(record("R-004-1").text, "The system shall maintain tracks on 20 or more air objects at the same time.", "the proposal as written is kept beside the edit");
  assert.equal(record("R-006-1").status, "rejected");
  assert.equal(state.links.find(l => l.record_id === "R-006-1").status, "dropped", "a link to a rejected requirement is not needed");
  const ledger = W.ledgerTable(four);
  assert.deepEqual(ledger.header, ["When", "Who", "Item", "Action", "Change", "Certificate"]);
  assert.deepEqual(ledger.rows[1].slice(0, 5), ["2026-12-07T15:01:00.000Z", "Reviewer not named", "R-004-1", "edit", "text: The system shall track 20 objects.; type: performance"]);
  assert.deepEqual(ledger.rows.map(r => /^C-[0-9a-f]{8}$/.test(r[5])), [true, true, false, false], "only an entry that accepts an item issues a certificate");
});

test("an accepted item carries a certificate, and reopening or rejecting it withdraws the certificate", () => {
  const fresh = build();
  assert.ok([...fresh.extraction.records, ...fresh.links].every(x => x.certificate === null), "nothing is certified before review");

  const one = W.decide(W.emptyReview(), "R-003-1", "accept", "Pat Reviewer", "2026-12-07T15:00:00.000Z");
  const two = W.decide(one, "L-01", "edit", "Pat Reviewer", "2026-12-07T15:01:00.000Z", { element_id: null, match: "none" });
  const state = build({ review: two });
  const record = state.extraction.records.find(r => r.id === "R-003-1"), link = state.links.find(l => l.id === "L-01");
  // The certificate names who accepted the item and when, and the fingerprint of the prompt the recorded reply answered.
  assert.deepEqual(record.certificate, { id: W.certificateId(one.log[0]), item: "R-003-1", who: "Pat Reviewer", at: "2026-12-07T15:00:00.000Z", fingerprint: REPLIES.extraction.prompt_digest });
  assert.match(record.certificate.id, /^C-[0-9a-f]{8}$/);
  assert.equal(link.certificate.fingerprint, REPLIES.links.prompt_digest);
  assert.notEqual(link.certificate.id, record.certificate.id);
  assert.equal(W.ledgerTable(two).rows[0][5], record.certificate.id, "the ledger entry and the item show the same certificate");
  assert.equal(W.certificateId(one.log[0]), W.certificateId({ ...one.log[0] }), "the same entry always gives the same ID");

  // The matrix carries both certificates, and says so when there is none.
  const row = W.traceMatrix(state).rows.find(r => r[2] === "R-003-1");
  assert.deepEqual(row.slice(-2), [record.certificate.id, link.certificate.id]);
  assert.deepEqual(W.traceMatrix(fresh).rows.find(r => r[2] === "R-003-1").slice(-2), ["Not certified", "Not certified"]);

  for (const action of ["reopen", "reject"]) {
    const after = build({ review: W.decide(two, "R-003-1", action, "Pat Reviewer", "2026-12-07T15:02:00.000Z") });
    assert.equal(after.extraction.records.find(r => r.id === "R-003-1").certificate, null, `a ${action} withdraws the certificate`);
  }
  // A link to a rejected requirement is not needed, so its certificate goes too.
  const dropped = build({ review: W.decide(W.decide(one, "L-01", "accept", "Pat Reviewer", "2026-12-07T15:01:00.000Z"), "R-003-1", "reject", "Pat Reviewer", "2026-12-07T15:02:00.000Z") });
  assert.equal(dropped.links.find(l => l.id === "L-01").certificate, null);

  // A planted fault that a reviewer accepts is certified like anything else, with no reply behind it. That is an escape.
  const planted = fresh.extraction.records.find(r => r.valid && r.seed);
  const escaped = build({ review: W.decide(W.emptyReview(), planted.id, "accept", "Trusting", "2026-12-07T16:00:00.000Z") });
  assert.equal(escaped.extraction.records.find(r => r.id === planted.id).certificate.fingerprint, null);
});

test("the scores come from the answer key, before review and after it", () => {
  assert.match(GOLDEN.note, /written before any reply was recorded/);
  const fresh = W.evaluate(build(), GOLDEN);
  assert.equal(fresh.sentences, 21);
  assert.deepEqual(fresh.extraction.before, { tp: 17, fp: 0, fn: 0, precision: 1, recall: 1 });
  assert.deepEqual(fresh.links.before, { tp: 14, fp: 0, fn: 0, precision: 1, recall: 1 });
  assert.equal(fresh.extraction.after.precision, null, "nothing is accepted before review");
  assert.deepEqual([fresh.queries.right, fresh.queries.total], [7, 7]);
  assert.deepEqual(fresh.seeded, { forCode: 4, caughtByCode: 4, forReviewer: 3, caughtByReviewer: 0, missedByReviewer: 0, open: 3 });
  assert.deepEqual(fresh.refused, { records: 3, links: 1, explanations: 0, fromReply: 0 });
  assert.equal(fresh.review.pending, 41);
  // The two numbers that measure the gate. Before review, the three faults only a person can catch have reached review.
  assert.deepEqual(fresh.gate, { right: 38, wrong: 7, planted: 7, falseRejects: { code: 0, review: 0 }, escapes: { pastCode: 3, certified: 0, open: 3 } });

  // A reviewer who accepts everything lets the three planted faults through, and the scores show it.
  const state = build();
  const acceptAll = [...state.extraction.records, ...state.links].filter(x => x.valid)
    .reduce((review, x) => W.decide(review, x.id, "accept", "Trusting", "2026-12-07T16:00:00.000Z"), W.emptyReview());
  const trusting = W.evaluate(build({ review: acceptAll }), GOLDEN);
  assert.deepEqual([trusting.seeded.caughtByReviewer, trusting.seeded.missedByReviewer, trusting.seeded.open], [0, 3, 0]);
  assert.deepEqual(trusting.extraction.after, { tp: 17, fp: 1, fn: 0, precision: 17 / 18, recall: 1 });
  assert.deepEqual(trusting.links.after, { tp: 14, fp: 1, fn: 0, precision: 14 / 15, recall: 1 });
  assert.deepEqual(trusting.gate.escapes, { pastCode: 3, certified: 3, open: 0 }, "each planted fault that was accepted is an escape");
  assert.deepEqual(trusting.gate.falseRejects, { code: 0, review: 0 });

  // A careful reviewer rejects the two wrong requirements and changes the wrong link to no match.
  const seeded = [...state.extraction.records, ...state.links].filter(x => x.valid && x.seed);
  let careful = acceptAll;
  for (const x of seeded) careful = x.id.startsWith("L-") ? W.decide(careful, x.id, "edit", "Careful", "2026-12-07T16:05:00.000Z", { element_id: null, match: "none" }) : W.decide(careful, x.id, "reject", "Careful", "2026-12-07T16:05:00.000Z");
  const checked = W.evaluate(build({ review: careful }), GOLDEN);
  assert.deepEqual([checked.seeded.caughtByReviewer, checked.seeded.missedByReviewer], [3, 0]);
  assert.equal(checked.extraction.after.precision, 1);
  assert.equal(checked.links.after.precision, 1);
  assert.deepEqual(checked.gate.escapes, { pastCode: 3, certified: 0, open: 0 });
  // A reviewer who rejects a right proposal adds friction, and the count of false rejects shows it.
  const strict = W.evaluate(build({ review: W.decide(W.emptyReview(), "R-003-1", "reject", "Strict", "2026-12-07T16:10:00.000Z") }), GOLDEN);
  assert.deepEqual(strict.gate.falseRejects, { code: 0, review: 1 });
  // A right proposal that the checks in code stop is a false reject of the code. The reply's own proposals show none.
  assert.equal([...state.extraction.records, ...state.links].filter(x => !x.seed && !x.valid).length, 0);
  assert.deepEqual(W.score(["a", "b", "c"], ["b", "c", "d", "e"]), { tp: 2, fp: 1, fn: 2, precision: 2 / 3, recall: 0.5 });
  assert.deepEqual(W.score([], []), { tp: 0, fp: 0, fn: 0, precision: null, recall: null });
});

test("the exports carry the review status and the certificate of every row", () => {
  const state = build(), matrix = W.traceMatrix(state);
  assert.deepEqual(matrix.header, ["Sentence", "Section", "Requirement", "Requirement text", "Type", "Strength", "Requirement review", "Model requirement", "Match", "Link review", "Satisfied by", "Verified by", "Requirement certificate", "Link certificate"]);
  const row = id => matrix.rows.find(r => r[2] === id);
  assert.deepEqual(row("R-003-1"), ["S-003", "3.1 Detection and tracking", "R-003-1", "The system shall detect a Group 1 unmanned aircraft at a slant range of 3 km or more.", "performance", "shall", "pending",
    "SYS-001 detectRange", "same", "pending", "Structure::CinderRidgeSystem::radar", "Verification::RangeDetectionTest", "Not certified", "Not certified"]);
  assert.equal(row("R-009-1")[10], "Nothing", "the matrix shows that nothing satisfies the intercept requirement");
  assert.equal(row("R-016-1")[11], "Nothing");
  assert.equal(row("R-010-1")[7], "None in the model");
  assert.ok(!matrix.rows.some(r => r[2] === "R-016-2"), "a refused record is not in the matrix");

  const rejected = build({ review: W.decide(W.emptyReview(), "R-003-1", "reject", "x", "2026-12-07T15:00:00.000Z") });
  assert.ok(!W.traceMatrix(rejected).rows.some(r => r[2] === "R-003-1"), "a rejected requirement leaves the matrix");

  const csv = W.toCsv({ header: ["A", "B"], rows: [["x, y", "say \"hi\""], ["=SUM(A1)", "-1"], [null, 3]] });
  assert.equal(csv, "A,B\r\n\"x, y\",\"say \"\"hi\"\"\"\r\n'=SUM(A1),'-1\r\n,3\r\n");
  assert.equal(W.toCsv(matrix).split("\r\n").length, matrix.rows.length + 2);

  const report = W.defectReport(state, "A made-up model");
  for (const rule of W.RULES) assert.ok(report.includes(`## ${rule.title}`));
  assert.equal((report.match(/Language model explanation, priority/g) || []).length, 10);
  assert.match(report, /Findings come from rules run by code/);
  assert.match(W.defectReport(build({ modelText: "package P { }" }), "Empty"), /The rules found nothing/);
});

test("the planted faults say what they are, and none of them is a reply from a language model", () => {
  assert.match(SEEDED.note, /Faults planted by the demo\. None of them came from a language model/);
  const all = [...SEEDED.extraction, ...SEEDED.links];
  assert.deepEqual(all.map(s => s.seed), ["X1", "X2", "X3", "X4", "X5", "Y1", "Y2"]);
  for (const s of all) assert.ok(["code", "reviewer"].includes(s.caught_by) && s.why.endsWith("."));
  for (const s of all) assert.ok(!REPLIES.extraction.reply.includes(JSON.stringify(s.record || s.link)), "a planted fault is not mixed into a recording");
});
