# work
My Work Repository

## Application Library

A searchable launch point for the work applications built across the
[`AzJester`](https://github.com/AzJester) repositories. The catalog includes live
products, account-gated tools, and source-only applications that have not been
published yet.

The library is work-only and fully curated. Every card is written into the page, so
it loads nothing at run time and a new repository appears only when someone adds a
card for it. Visitors can search, filter by category, pin the applications they use,
switch between card and list layouts, and choose a light or dark theme. Those choices
are stored in the visitor's own browser and nowhere else.

Every card shows when its application was last updated. The dates are not maintained by
hand: on each deploy, [`scripts/app-updated.mjs`](scripts/app-updated.mjs) stamps the
published page with the date of the last commit that touched what each application
publishes (for applications in this repository) or the last commit on the default
branch (for applications in other repositories). The dates committed in `apps.html`
are the fallback when a lookup fails; `npm run build:app-dates` refreshes them.

### [Open the Application Library](https://azjester.github.io/work/apps.html)

## Solution Architect Workbench

A browser-local workbench for practicing defense solution architects. It keeps the
mission problem, customer hot buttons, requirements, source evidence, technology assessments, architecture,
technical decisions, proposal inputs, and transition obligations in one validated
solution workspace instead of turning the work into a calendar or task schedule.

### [Open Solution Architect Workbench](https://azjester.github.io/work/solutions-architect/)

- move among the iterative **Discover → Shape → Assess → Architect → Prove → Propose
  → Transition** work lenses while the command view surfaces unscheduled obligations
- manage multiple isolated solutions with automatic local saves, bounded recovery
  points, duplication, and validated full-workspace JSON import/export
- classify each solution against one or more of the six company mission segments and
  carry that alignment into decision-package and reviewed AI outputs
- capture approved facts quickly, then classify them through a separate per-solution
  Review inbox before they can become authoritative workspace records
- paste permitted meeting transcripts or summaries, tag them to the applicable
  mission segments, and preserve only deliberately selected evidence excerpts
- open bounded TXT, Markdown, CSV, JSON, PDF, DOCX, PPTX, XLS, XLSX, ODS, PNG, JPEG,
  and WebP files locally; only reviewed excerpts/metadata persist, images use manual
  captions rather than OCR, and original binary bytes are never stored or uploaded
- ingest customer hot buttons from a bounded pasted list, preserve source and
  confidence, validate them separately, and trace them into requirements
- build win themes that connect a customer priority to value, a differentiator, and
  evidence-backed proof instead of storing disconnected proposal slogans
- compare hardware, software, tools, vendors, platforms, and integrated options using
  weighted 0–5 criteria, explicit unknown values, rationale, evidence confidence, and
  optional TRL 1–9, MRL 1–10, and IRL 0–9 candidate summaries; rankings remain
  provisional until coverage and evidence are comparable
- create fit-for-purpose mission, mission-thread, system-interface, data-flow, and
  deployment/transition views with accessible tables and SVG/PNG export
- generate a decision package as Markdown, standalone HTML, or a print-ready browser
  view for PDF output
- start in the Light theme, use a compact theme toggle, or opt into the device theme
  without changing workspace content
- optionally send an exact, user-reviewed subset of approved workspace facts to the
  authenticated `solution-assist` Edge Function; AI responses remain drafts and cannot
  overwrite authored records

Workspace content stays in the current browser unless the user downloads an export or
explicitly approves an AI payload. The public site and browser storage are not an
authorization boundary: the published release is approved-unclassified/non-CUI only.
Do not enter classified, CUI, export-controlled, proprietary, or customer-restricted
content.

Start locally from the repository root with `python -m http.server 8000`, then open
`http://localhost:8000/solutions-architect/`. See the app's
[README](solutions-architect/README.md), [rendered user guide](solutions-architect/guide.html),
[guide source](solutions-architect/docs/USER_GUIDE.md),
[architecture](solutions-architect/docs/ARCHITECTURE.md),
[deployment guide](solutions-architect/docs/DEPLOYMENT.md), and
[security guide](solutions-architect/docs/SECURITY.md).

## Proposal War Room

One place to run a proposal from RFP release to submission, on the Astrion 2026 brand:

### [Open Proposal War Room](https://azjester.github.io/work/proposal-war-room/)

- enter the due date and the review schedule is planned back from it in business days, skipping weekends, United
  States federal holidays with their observed dates, and company blackout days
- ten milestones from kickoff through storyboards, Pink, Red and Gold team to internal submit and the due date, in a
  proportional mode or at fixed offsets, on a timeline with a today marker, as a list, and as `.ics` and CSV
- a window too short for the minimum review, recovery and production times raises a warning and offers compressed
  plans that list exactly what they drop, shorten or move; nothing is squeezed silently
- changing a date locks that milestone; a new due date is an amendment with a before-and-after view of every date,
  confirmed and recorded in a change log
- outline by volume, section and subsection with Section L and M references, owner, reviewer, page allocation,
  status and due date; a roster; a view of each person's assignments
- page budget against each Section L limit, by hand or from a word count, with exclusions and the format rules as a
  checklist; a volume over its limit raises the alert at the top of every screen
- compliance matrix with unmapped and untraced items flagged, coverage by volume, an L-to-M crosswalk, a Gold team
  readiness gate, and `.xlsx` and CSV export
- a Section L/M parser: Claude returns volumes, page limits, format rules, requirements, evaluation factors, dates,
  conflicts and questions for the contracting officer as JSON, each with its paragraph reference and a quote, and
  every item is reviewed before anything is written
- a dashboard with countdowns, a computed list of what needs attention today, and a drafted status email

Signed-in pursuits save to this repository's Supabase project, one row per pursuit, readable only by the account
that owns it. Without an account the app works on the device alone and the two Claude features are off. Claude is
called from the `proposal-assist` Edge Function, which holds the Anthropic key; the key never reaches the browser.
The site is on a public address: keep to released solicitation text and planning data, and enter nothing classified,
controlled unclassified, export controlled or proprietary.

It is a React, Vite and TypeScript application. The deploy copies its committed build from `proposal-war-room/dist/`
and runs no build of its own. Rules, storage, development and tests are in
[`proposal-war-room/README.md`](proposal-war-room/README.md).

## SPG-EPGR (demo)

A demo of the weekly SPG-EPGR review as an app. It reports on the topics of the weekly slide deck and nothing else:
one slide per unit, each a table of topic rows with a stoplight, progress and metrics, and actions with an owner and
a due date, plus a help needed box. Unit leads fill in a form with the same rows, and leadership gets a summary, the
deck, trends and a running list of actions. Unit names are real. Every lead, pursuit, figure and status is made up.

### [Open SPG-EPGR](https://azjester.github.io/work/spg-epgr.html)

- **Three templates, twenty units:** the deck's three sets of topic rows. Functions: action status, operating
  cadence and governance, pipeline data quality and forecast discipline, tools, reporting and processes, top
  priorities. Mission areas and accounts: action status, growth scorecard, pipeline and pursuits, customer, market
  and partners, risks and issues, top priorities. Weekly short form: weekly action status, weekly risks and issues,
  weekly top priorities. A unit can keep rows of its own, the fuller scorecard, or a must wins and lily pads table.
- **Weekly entry:** a lead picks the unit and gets its slide's rows in order, filled in from last week. Each row
  takes a stoplight (On Plan, Mitigate, Critical Action Needed), progress and metrics with the template's own
  prompts as labeled boxes, and actions. Mitigate and Critical Action Needed need a line that says why. The
  scorecard takes this week's qualified pipeline and YTD bookings; last week and the change fill themselves in.
- **Help needed and decisions (SBAR):** help needed is one line per ask. A decision is raised as situation,
  background, assessment and recommendation with the date it is needed by, and leads the summary and the copied
  email, earliest date first.
- **Summary:** which units have not reported, a grid of every unit's stoplights by topic with changes since last
  week marked, decisions, help needed, the scorecard by unit, key dates from the must wins tables and past due
  actions. Seven tiles each open what is behind their number. A draft narrative is written from those figures.
- **Deck:** each unit's slide laid out like the slide it replaces, one unit at a time or all of them, and printed
  one slide to a page. A unit that has not reported shows its last report, labeled with its week, and no stoplights.
- **Trends:** twelve weeks of the scorecard for a unit or a kind of unit, units reported, topics at Mitigate and at
  Critical Action Needed, open and past due actions, and one unit's stoplights week by week.
- **Action items:** every unit's actions with topic, owner, due date, age and status, filtered and searched, with a
  CSV download. An action stays on its unit's slide until it is marked done.
- **Units and How to:** add a unit with one of the three templates, change a lead, and step-by-step instructions
  for leads and for leadership. The How to screen covers every screen in the menu and is updated with any change
  to what a screen shows or asks for.
- **Walkthrough:** at the top of the How to screen, a silent presentation plays twenty steps in about three
  minutes, from a lead's weekly entry to the meeting. A camera moves over each screen, a ring marks what the step is
  about and a pointer shows where to select, beside a caption for each step. The pictures are the app itself, shown
  live in a frame with fresh demo data, so they cannot go out of date and nothing in them changes a visitor's
  entries. Play, Pause, Previous, Next and the list of steps control it. There is no audio or video element.

What the app does that the deck cannot: a unit that has not reported shows no colors, where a blank slide and
"nothing to report" look the same; text carried forward word for word is marked "unchanged since" its week; an
action keeps its status and is flagged once it is past due; and the scorecard computes the change from last week.
Mission areas and accounts can count the same opportunity, so the scorecard totals them apart and never adds them
together.

The deck is company proprietary and this page is on a public address. Only the template's headings, the unit and
section names and the review's name are taken from it. Leads, pursuits, figures, statuses and every line of progress are invented, and nothing
from a real deck is committed to this repository. A production version needs sign-in and shared storage on a system
approved for the data, the scorecard read from the CRM, and Claude drafting the narrative from a server-side route;
none of that is in the demo.

It is one self-contained file with its icons embedded, in a light theme by default with a dark theme a visitor can
choose. The owner set the Astrion brand aside for this app on 2026-12-02 and chose the Classic style, its only style:
system font, white cards on a light gray page, a blue accent, and green, amber and red status labels that keep their
words and icons. Entries are saved in the visitor's own browser and nothing is sent anywhere, so every visitor sees
their own copy of the demo. **Reset demo data** puts it back. A browser holding demo data saved by an earlier
version starts fresh. The demo always shows the twelve weeks up to the visitor's current week.

No table needs sideways scrolling. On a desktop every table fits its card and stays a table. On a narrower screen a
table too wide for its card becomes stacked rows, each value beside the heading of its column. The summary and the Units
screen put their side column beside the main one only when both have room for their tables.

To change the template, edit `TEMPLATES` and `CONFIG` at the top of the model script in `spg-epgr.html`: the topic
rows and their prompts, the scorecard figures, and the units with their section, template and lead. The screens
read everything from them.

Tests: `tests/spg-epgr.test.mjs` (the model) and `tests/browser/spg-epgr.spec.mjs` (the screens in both themes and at
phone width).

## Model Review Workbench (demo)

A demo of how a language model can help with model-based systems engineering without being trusted with the model. It
reads a SysML v2 model and a requirements document, and splits the work three ways: rules written in code find the
defects, a language model proposes requirements, trace links, explanations and queries, and a person accepts or
rejects each proposal. The counter-UAS system, its requirements and every figure are made up.

### [Open Model Review Workbench](https://azjester.github.io/work/mbse-workbench.html)

- **System model:** the model text is on the page and can be changed. A reader written for the page turns a subset of
  the SysML v2 textual notation into elements and relationships each time the text is checked: packages, part, port,
  attribute, requirement and verification definitions and usages, doc, connect, satisfy and verify.
- **Model checks:** eight rules find the ten defects planted in the model, such as a requirement nothing satisfies, a
  statement that names an element that is not there, and a requirement ID used twice. Fix the text and the finding
  goes away. Each finding carries a recorded explanation, marked as a language model's.
- **Requirement proposals:** requirements taken from the document, each with its source sentence and the quoted words
  marked. The gate stops a record whose sentence is not in the document, whose quote is not in the sentence word for
  word, or whose text holds a number the sentence does not. An accepted proposal carries a certificate.
- **Trace links:** each document requirement against a model requirement, chosen from a shortlist that code built, with
  a note where the two differ. The screen lists what the document asks for that the model lacks.
- **Ask the model:** a question becomes a query that the visitor can read and change. Code checks it and runs it, so an
  answer is a list of element IDs, or a statement that the model does not hold the answer.
- **Review ledger, evaluation and exports:** every decision is entered in the ledger with a name and a time, and an
  entry that accepts an item issues its certificate. The evaluation scores the replies against an answer key, before
  and after review, and reports the two numbers that measure the gate: false rejects and escapes. The traceability
  matrix, the defect report and the ledger download as files, and the matrix carries the certificates.

The page calls no language model. The four replies were recorded once from Claude, given the prompts the page builds,
and are stored in the page as they were written with a fingerprint of each prompt. Live calls, sign-in, a connection
to a model repository and writing back to a model are not built, and the How it works screen says so.

The scores on the Evaluation screen describe one made-up document of 21 sentences that was written from the same
wording as the model. They show the method and say nothing about a real specification.

The workbench uses the words of the Twin page in `mission-engineering/`, so the two read as one method:

| Word | In the workbench |
|---|---|
| Gate | The only path from a proposal to an accepted item: checks in code first, and a person as the last check. |
| Certificate | What an accepted item carries: an ID, who accepted it, when, and the fingerprint of the reply. |
| Fingerprint | A short code worked out from the exact prompt a recorded reply answered. |
| Ledger | The list of every decision, in order. |
| False reject | A right proposal that the gate stopped. False rejects measure friction. |
| Escape | A wrong proposal that the gate passed. Escapes measure lost credibility. |

The page does not name Twin, because everything on it is made up. Right and wrong are judged against the answer key.
The workbench has no physical or doctrinal check, and its last check is always a person.

The name of the app and its version are at the top of every screen. Both come from `NAME` and `VERSION` in the script
block `mbse-workbench-core`. Raise the version with any change to what the demo does or shows.

Everything is in `mbse-workbench.html`: the two texts, the recorded replies, the planted faults, the answer key, the
logic in the script block `mbse-workbench-core`, and the screens. To change a prompt, the model or the document, record
the four replies again, because `tests/mbse-workbench.test.mjs` compares each recording with the prompt of the day.

Tests: `tests/mbse-workbench.test.mjs` (the reader, the rules, the gate's checks on replies, the queries, the
certificates, the scores and the exports) and `tests/browser/mbse-workbench.spec.mjs` (every screen, the review flow, both themes and four widths).

## Map Builder

A browser application for building a branded geographic U.S. location map and exporting it as PNG or SVG. Version **4.0.0**, created by **Dr. Shane Turner**:

### [Open Map Builder](https://azjester.github.io/work/geopresence/)

- search 32,058 official 2025 Census places by stable GEOID/LSAD identity without collapsing duplicate names
- search 887 selectable public-reference military-installation anchors covering all 51 state/DC codes
- use compact progressive-disclosure Map settings: Quick setup opens immediately, while Map details, Advanced, and Project stay collapsed with concise live summaries
- use familiar generic teardrop pins with distinct interiors for eleven built-in types: Headquarters, Regional headquarters, Site, Contract site, Future site, Program office, Operations center, Customer site, Partner site, Test or range site, and Manufacturing facility
- draw every pin with its tip on the place it marks; places too close to tell apart share one numbered pin, and a key under the map lists what each number stands for
- adapt pin outlines for light, dark, and transparent exports; the legend uses identical pins, shows only types used on the map, and wraps automatically
- protect state initials, small-state callouts, counts, connectors, nearby pin groups, and place labels from overlap
- edit locations, confirm destructive changes, Undo recent actions, and recover the latest destructive snapshot
- upload as many as 1,000 locations from a UTF-8 CSV file, download a ready-to-fill template, validate the complete file before changing the map, and choose whether to append or replace locations
- save validated browser state and import or export portable JSON project files
- preview transparent output on checkerboard, light, dark, or custom destinations and select automatic, dark, or light text
- export guarded high-resolution PNG, metadata-clean SVG, or clipboard PNG
- inspect responsive maps with Fit, zoom, and full-screen controls using accessible forms and searchable comboboxes

Versioned same-origin catalogs reduce initial page parsing and are cached with the app shell for offline reopening after a successful hosted load. GitHub Pages deployment is gated by Node and Playwright tests and followed by a production smoke test.

The teardrop is generic application-rendered cartographic geometry, not Google Maps artwork or branding. The eleven built-in types use star, building, circle, briefcase, clock, document, network/gear, person, link, target, and factory interiors respectively. The metadata-driven pin renderer can support additional categories later.

The app requires no mapping service, charting library, account, API key, backend, runtime government connection, or government approval. City and installation catalogs are public reference data, not legal boundaries, exact building locations, or a complete military inventory. Optional samples are identified in the editor; the Huntsville Regional Headquarters and contract entries reflect user-provided information, while the other locations are demonstration examples.

## Topo Map Builder

A browser application for building printable topographic maps of anywhere in the world, to scale, with an MGRS grid, and for exporting the same map to Garmin handhelds and ATAK. Version **1.0.0**:

### [Open Topo Map Builder](https://azjester.github.io/work/topo/)

- draw a topographic map with hillshade, contours, land cover, water, roads, trails, railways, buildings, parks, boundaries, peaks and place names
- overlay the MGRS grid from grid zone boundaries down to 100 m lines, and read grid convergence, magnetic declination and the MGRS reference under the pointer
- go to a town or ZIP code, an MGRS reference, or a latitude and longitude
- pick print pages at 1:25,000, 1:50,000, 1:24,000, 1:48,000 or 1:15,000 on US Letter; pages sit on the UTM grid, move in 1 km steps and butt together exactly
- export a PDF at true scale with a vector grid, grid numbers, scale bars, a north diagram, the grid-magnetic angle, the contour interval, data credits and an optional legend page
- build a Garmin Custom Map (KMZ) within a 100 or 500 image device limit, or an ATAK tile set (MBTiles) across a range of zoom levels
- choose colour or black-and-white ink, hillshade and contour density, metric or imperial units, and twenty layer switches; preview terrain in 3D; share a link to the same pages

It is a static site with no server, account or API key. The page and its libraries (MapLibre GL JS, maplibre-contour, jsPDF, sql.js) are served from the repository. The visitor's browser reads map data straight from public hosts: OpenStreetMap vector tiles from OpenFreeMap, Mapzen terrain tiles on AWS Open Data, and Nominatim for place search. Magnetic declination comes from the World Magnetic Model 2025. GitHub Pages deployment is gated by Node and Playwright tests and followed by a production smoke test.

It is an original application built on open data and open-source libraries. It carries no flood zones, power lines, pipelines, aeronautical obstacles or marine chart data, because no free worldwide tile source offers them, and it is not a substitute for an official map. Details, accuracy figures and limits are in [`topo/README.md`](topo/README.md).

## United States in Relief

An interactive 3D relief map of the contiguous United States, presented as a tabletop model in an exhibition hall. It is one self-contained HTML file of about 3.5 MB that makes no network requests, so it also runs from a double-click on a saved copy.

### [Open United States in Relief](https://azjester.github.io/work/relief-map.html)

- real terrain: elevation and sea floor from open terrain tiles, land cover from NLCD 2021, and coast, lakes, rivers and state lines from Natural Earth, all on one Albers Equal Area grid
- snow above a latitude-dependent snowline, banded red rock and carved canyons on the Colorado Plateau, a farmland patchwork with pivot circles on the High Plains, autumn colour in the Northeast, and a sea coloured by real depth
- about 120,000 trees placed from the land-cover data, saguaros in the Sonoran Desert, and skylines for 44 metropolitan areas sized by population
- the map is a cut slab: rock strata where the land meets a border, a block of clear water where the sea does
- sun shadows, sky lighting, ambient occlusion, bloom, filmic tone mapping and a depth-of-field blur that makes it read as a miniature
- orbit, pan and zoom with mouse, touch or keys, or with on-screen buttons: rotate, a compass that resets north, zoom, top-down or angled, and whole map
- search for any state, city, peak or region; click or tap anywhere for elevation or sea depth, state and coordinates
- a guided tour of nine places with a fact for each; time of day from sunrise into night with city lights; a vertical exaggeration slider; switches for place names, state lines, trees, cities, the hall and the blur
- copy a link that reopens the exact view, save an image, switch between feet and metres, and pause all motion
- four quality levels, an automatic choice, and resolution that adapts to hold the frame rate

Heights are exaggerated and the 2.5 km elevation grid rounds summits off, so it is a model to look at, not a map to navigate by. How it is built, how to rebuild the data, and its limits are in [`relief-map/README.md`](relief-map/README.md). The interface review behind the current layout is in [`relief-map/ux-review.md`](relief-map/ux-review.md).

## Weekly Status Tracker

A standalone, self-contained page for tracking your **weekly task status** and producing a
clean report to submit to leadership at the close of each week. Open it, fill in your tasks,
and export — nothing to install, no account, no server:

### → https://azjester.github.io/work/status.html

- **Editable task table** — per task: name, **Status** (On Track · At Risk · Blocked · Done,
  color-chipped), **Priority** (High · Med · Low), **Progress** (0–100%), and a free-text
  "Update this week". Add, delete, and reorder rows.
- **Report header** — your name/title and a **Week ending** date (defaults to the coming Friday).
- **Three ways to submit** — **Copy as text** (paste into email/Slack/Teams), **Download
  Markdown** (`weekly-status-YYYY-MM-DD.md`, a GitHub-style table for docs/wikis), or
  **Print / PDF** (a clean print stylesheet → *Save as PDF* for a tidy one-pager).
- **Saved in your browser** — everything persists to `localStorage` (this browser only).
  **Clear &amp; start new week** rolls the date forward and clears updates for the next report.

One file, **zero external dependencies** (no CDNs, web fonts, or network calls); light,
print-friendly executive styling with the system font stack.

### Distributable standalone — **Weekly Task Tracker**

`weekly-task-tracker.html` is a **single self-contained file** you can hand to anyone — no
account, server, or setup. It has **all the cloud app's features except AI** (and except the
features that fundamentally need a server: cross-device sign-in sync and the shared dashboard).
Everything runs locally, with the whole data layer backed by the browser's `localStorage`:

### → https://azjester.github.io/work/weekly-task-tracker.html

- **Full feature set, offline:** daily entry (carry-forward, collapse, **✎ Log today**, Alt+↑/↓
  jump), action items with reorder, rich-text comments & links, projects/due dates/sorting,
  **History**, **Completed archive + ↩ Recall**, **Kudos**, and an **interactive KPIs tab**
  (hover tooltips + click-to-open-week) — all computed in-browser from your saved weeks.
- **Exports:** Copy as text · Download Markdown · Print → PDF · CSV (history, completed, kudos).
- **To distribute:** send the **`weekly-task-tracker.html`** file directly (email, Teams, shared
  drive) or share the link above. Each person opens it in any modern browser — even straight
  from their Desktop (`file://`), fully offline. Their data lives only in *their* browser
  (`localStorage` key `weekly_task_tracker_v1`); nothing is shared or sent anywhere.
- **Not included** (need a backend): AI summaries / note import, cross-device cloud sync, and
  the shareable read-only dashboard. For those, use the cloud `tracker.html` below.

### Cloud version (saves to a database + KPIs)

`status.html` is browser-only. When you need your reports **stored so you can refer back to
them and run KPIs**, use the cloud-backed version:

### → https://azjester.github.io/work/tracker.html

- **Sign in** (email + password) and every week is saved to a **Supabase (Postgres)**
  database — not just this browser. Edits auto-save.
- **Daily workflow** — built for entering work daily and updating it through the week:
  - **Week navigation** — ◀ / ▶ / **This week** to jump between weeks.
  - **Carry forward** — a new week pre-fills with last week's unfinished tasks (Done items
    drop off); keep them or **Start blank**.
  - **Today panel** — a triage strip above the task list: **N need updates · N due today ·
    N overdue · N blocked**. Click a chip to filter the list to just those tasks (click it
    again — or **✕ Show all** — to clear). Counts update live as you edit, so the morning
    routine is: open the page, glance at the strip, knock the chips down to zero.
  - **✔ Close out my day** (under **⋯ More ▾**) — a rapid-fire wizard that walks through only
    the tasks with no update yet today, one at a time: type a one-liner (saved as a dated
    update), adjust status/progress, tick action items, **Save & next**. Daily logging in
    about two minutes.
  - **Quick add — press N** — type `Send deck to Conn @AI Weekly !fri #high` and the task is
    filed with its **@project**, **!due date** (`!today !tomorrow !fri !+3 !7/15`) and
    **#priority** parsed straight from the text, with a live preview of what was understood.
  - **Command palette — Ctrl/Cmd+K** — jump to any task, tab, or action (add task, log today,
    plan my day, draft summary, toggle theme…) by typing a few letters.
  - **Drag to reorder** — in **Manual order** sort, drag a task's **⠿** handle to rearrange
    (the ▲/▼ buttons still work).
  - **Install it on your phone** — the tracker is a **PWA**: open it on your phone and choose
    **Add to Home Screen** (Safari) / **Install app** (Chrome). It opens full-screen under your
    signature icon, with touch-sized controls and a floating **＋** button for quick entry.
  - **Collapsible task list** — each task collapses to a one-line summary (project · ☑
    checklist count · due · latest note), so a week of tasks reads as a tidy scannable list;
    click a task (the ▸ caret) to expand and edit, or **⊟ Collapse all / ⊞ Expand all**.
    Which tasks you leave open is **remembered per week** (in this browser).
  - **Jump between tasks** — **Alt + ↑ / ↓** moves to the previous/next task, expands it, and
    drops your cursor straight into its comment box — so you can rip through a daily update
    without reaching for the mouse.
  - **Daily updates / comments** — a per-task notes box with **＋ today** to stamp a dated
    line, so the week's progress builds up without overwriting earlier notes. An **✎ Log
    today** button stamps today's line into every task that hasn't been updated yet, and an
    amber dot flags tasks **needing today's update** (green when done).
  - **Action items** — a checkable sub-list under each task; tick them off as you go
    (a ☑ counter shows progress), reorder them with **▲ / ▼**, and press **Enter** to add the
    next one. Date fields have **Today / +1 week** quick-buttons, and new rows auto-focus.
  - **Projects, due dates & sorting** — tag each task with a project/area and a due date
    (overdue ones flag red); sort the list **By status**, **By due date**, **By project /
    area**, or **Manual**. The chosen sort also drives the **Print / PDF**, **Copy as text**,
    and **Download Markdown** outputs, so you can hand leadership a report grouped by area.
  - **Start & completion dates** — auto-stamped (start when you first name a task, complete
    when you mark it Done) and editable.
- **History** tab — every past week, with at-a-glance counts; click **Open** to reload or
  re-export any week.
  - **Done moves to Completed** — marking a task Done removes it from the active editor and files
    it on the **Completed** tab, while it's still saved and reported as done in the week it was
    finished. A **Show done** toggle reveals/reopens them in the editor.
- **Completed** tab — a searchable archive of every finished task across all weeks, with the
  week, project, and start → completion dates (and how long it took). **⬇ CSV** to export it.
  **↩ Recall** any archived task to bring it back into the current week as an active task
  (with its notes and action items) — handy when something done needs revisiting (one-click
  **Undo** if you mis-tap).
- **KPIs** tab — computed across all your weeks:
  - **Completion & throughput** — tasks done per week and % completion rate
  - **Blocked & at-risk trend** — stacked counts over time
  - **Average progress / velocity** — mean progress % per week
  - **Carryover / aging** — open tasks repeating from earlier weeks, oldest first
  - **Cycle time** — avg/median days from Start to Done
  - **By project** — tasks and completion grouped by project/area
  - **Kudos & recognition** — count and recent praise from the Kudos tab
  - **Interactive** — hover (or tap) any trend chart for a crosshair, highlighted point, and a
    tooltip of that week's exact figures; **click a week to open it in the editor**.
- Same **Copy / Markdown / Print-PDF** exports for the week, plus **⬇ Download all as CSV**
  (full history) on the History tab.
- **Kudos** tab — log praise & recognition (date, source, what it was for, and the quote);
  it's tracked here and shown on your shared dashboard for leadership. **⬇ CSV** exports all
  kudos (date, source, for, details) for your records.
- **Undo deletes** — deleting a task, action item, week, or kudos shows an **Undo** toast so a
  wrong delete is one click to restore.
- **Rich text & links** — the **Comments & updates** and **Kudos details** fields are
  formatted editors: select text for **Bold / Italic / bullet list / Link** (Ctrl/Cmd+K),
  and pasted URLs auto-link. Stored HTML is sanitized (allowlist) so the public shared
  dashboard stays safe.
- **✨ AI weekly summary** — a **Draft summary** button turns the week's tasks, blockers, and
  kudos into a polished executive narrative (Accomplishments · Risks & blockers · Next week).
  The draft renders **formatted** (headings, bold, bullets) so it reads like the finished
  report; toggle **Edit** to tweak the wording, and **Copy** puts rich text on the clipboard
  for a clean paste into email. **📌 Send to dashboard** publishes the (edited) summary to your
  shared leadership dashboard — it shows as a featured **Executive summary** panel for the latest
  week and as a per-week summary inside each weekly report; **Remove** un-publishes it. The
  Anthropic call runs server-side in a Supabase **Edge Function** (`weekly-summary`) so the API
  key never reaches the browser.
  - **One-time setup:** add an `ANTHROPIC_API_KEY` secret to the Supabase project
    (Edge Functions → Secrets). It uses your Anthropic API credits.
  - **Models:** the weekly summary defaults to **Sonnet 4.6** (`claude-sonnet-4-6`) —
    override with an `ANTHROPIC_WEEKLY_MODEL` secret. The
    high-volume note extractors (`extract-tasks`, `task-actions`) run on **Sonnet 4.6**
    (`claude-sonnet-4-6`) for speed/cost — override with `ANTHROPIC_MODEL`.
- **✨ Plan my day** (under **⋯ More ▾**) — turns the week's open tasks (status, priority, due
  dates, remaining action items, latest note) into a prioritized plan for **today**: 2–4 **P1
  must-move** items each with the concrete next action, **P2 if time allows**, an explicit
  **Defer** list, and morning / midday / afternoon **focus blocks**. Renders formatted with a
  rich-text **Copy** button. Runs in a Supabase Edge Function
  ([`plan-day`](supabase/functions/plan-day/)) on the same `ANTHROPIC_API_KEY`; defaults to
  **Sonnet 4.6** (override with `ANTHROPIC_PLAN_MODEL`).
- **📝 Import notes (AI note taker → tasks)** — paste the summary or transcript from any AI
  note taker (Plaud, Soundcore, Otter, Fireflies, Zoom/Teams/Meet AI, …) and Claude extracts the action
  items as draft tasks — with project, priority, due date, a context note, and checkable
  sub-items. Review the list, uncheck any you don't want, and **add them to the week** in one
  click; the raw notes are also **saved to that week** for reference. The extraction runs in a
  Supabase **Edge Function** (`extract-tasks`, Claude tool-use) using the same
  `ANTHROPIC_API_KEY` — the key never reaches the browser.
  - **Per-task ✨ From notes** — on any existing task, the **✨ From notes** button (next to
    *Action items*) lets you paste *that meeting's* notes and have Claude pull the **action
    items for just that task** (added to its checklist) plus a **concise summary** (appended to
    its Comments & updates). Review and uncheck before adding. Runs in the `task-actions` edge
    function with the same key.
- **Dark mode** — a 🌙 toggle in the header (also on the shared dashboard).
- **Per-recipient share links** — create multiple labelled read-only links (one per person)
  from **Share dashboard ▾**; copy or **revoke any one** without affecting the others.
  Links are the **full, direct dashboard URL** — recipients land straight on the dashboard,
  with no third-party URL-shortener bounce page in between. (If you previously sent someone a
  shortened link that now shows an interstitial page, just re-copy the link here and re-send —
  the underlying token is unchanged, so their access carries over.)
- **Exec hero** — the shared dashboard opens with a polished headline panel: large KPI tiles
  (completion · avg progress · at-risk · blocked · total tasks · weeks tracked), each with a
  **week-over-week trend** arrow (green = better, red = worse) — designed to read cleanly for
  leadership.
- **Privacy** — your data is isolated to your account by Postgres **Row Level Security**;
  the page only carries a public *publishable* key (safe to expose). The signed-in email is
  **not shown anywhere** in the header, so nothing leaks in screen-shares or screenshots.

**Account setup:** keep email confirmation enabled and disable public sign-ups in Supabase.
Provision or invite each approved user from the Supabase dashboard. The tracker intentionally
shows sign-in and password-reset flows only; it does not offer unrestricted browser sign-up.

The cloud page serves an exact-version `@supabase/supabase-js` bundle from this repository,
so authentication does not depend on a third-party CDN. Before publishing a tracker change,
follow [TRACKER_DEPLOYMENT.md](TRACKER_DEPLOYMENT.md); database migrations and Edge Functions
must be deployed before the GitHub Pages frontend.

### Consolidated multi-project tracking — **Projects · Portfolio · recurring checklists**

The tracker isn't just a weekly status list — it's your **one place for everything you do across
projects** (AI Weekly, Road Maps, and anything else). Two new tabs turn the free-text "project"
tag into a first-class thing, without changing how the weekly workflow feels:

- **Projects tab** — a registry of everything you run. Give each project a **colour**, **type**,
  **status**, a **cadence** (Weekly / Biweekly / Monthly), an **owner**, and **links** (to a
  roadmap, a Drive folder, a repo). Each task's *Project* field is now a **combobox** that
  autocompletes from this registry (with a colour dot), so names stay consistent instead of
  fragmenting into `Roadmap` / `Road Maps` / `roadmaps`. Typing a brand-new name registers it
  automatically.
  - **Recurring checklists (templates).** Give a project a reusable set of steps (e.g. *collect →
    draft → review → publish*), each with its own action items and a due-date offset. Click
    **▶ Start this week** (on the Projects tab or a Portfolio card) and those steps drop into the
    current week as tasks, pre-filled with their action items and due dates. It de-dupes, so
    starting twice won't double-add. Two projects come **seeded** — *AI Weekly* (empty checklist,
    add your own steps) and *Road Maps* (a three-step starter). Checklists are only ever added
    when **you click the button** — nothing is inserted into a week automatically.
- **Portfolio tab** — every project rolled up **across all your weeks** as a card grid: **%
  complete** (all-time), a status bar and **open / at-risk / blocked / overdue / done** counts for
  the latest week it appears in, **next due date**, **last active** week, and its links. Filter by
  **Active / All / Archived**. Below the grid, a **Road Maps** section reads your **Roadmap
  Builder** portfolio from the same Supabase project and shows each roadmap's **% complete** and
  **next milestone** — so your roadmaps and your weekly work finally live in one view.

**Storage & setup.** The registry saves to a new `projects` table (and mirrors to `localStorage`
so it keeps working if the table isn't there yet — it just won't sync across devices). Provision it
once (RLS on, scoped to each account, same pattern as the other tables):

```sql
create table if not exists public.projects (
  id text primary key,
  user_id uuid not null references auth.users(id) default auth.uid(),
  name text not null,
  doc jsonb not null default '{}'::jsonb,   -- { color, type, status, cadence, owner, links[], template:{items[]}, archived }
  created_at timestamptz default now(),
  updated_at timestamptz default now());
alter table public.projects enable row level security;
create policy "own projects" on public.projects for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create index if not exists projects_user_idx on public.projects(user_id);
```

A task still stores its project as the plain `project` **name** (unchanged column), so existing
weeks, the offline file, the KPI *By project* view, and the shared dashboard all keep working — the
registry just adds the colour, cadence, links and checklist on top. The Road Maps section reuses the
`roadmaps` table the Roadmap Builder already writes to; no extra setup.

### Shareable read-only dashboard (for your bosses)

From the cloud tracker, **Share dashboard ▾** gives you a secret link your leadership can open
with **no login** — a read-only view at `dashboard.html`:

- **KPIs** — the same completion, blocked/at-risk, velocity, and carryover charts.
  **Interactive** — hover (or tap, on touch) any chart for a crosshair guide, a highlighted
  data point, and a tooltip with that week's exact figures (colour-keyed to each series).
  **Click a week to drill down** — it opens and scrolls to that week's full report. Stat
  numbers and the exec-summary tiles show plain-English explanations on hover. Keyboard users
  can tab through each week, and every chart has an expandable semantic data table.
- **Weekly reports** — each week's status table, expandable, newest first.
- **Print / PDF** — matches the tracker's clean report: borderless tables, status shown as
  colored text (not filled pills), each task kept whole, and a section per page. A **“KPIs in
  PDF”** toggle prints the charts or, switched off, gives a **reports-only** PDF (remembered
  per browser).
- **Anyone with a valid link can view** (read-only). Each recipient link has its own expiry,
  week range, kudos/summary scope, last-used timestamp, and revoke control.

How it stays safe: the page only ever calls one **token-gated, read-only** database function
(<code>secure_shared_dashboard</code>) that enforces expiry/revocation and returns an allow-listed,
scope-filtered object. No table write access is exposed, and every base table remains protected
by Row Level Security — the capability link is the single, revocable door.

## Roadmap Builder

A standalone page for building **project roadmaps** — pick a starter template, fill out a form,
or describe the project in plain language and let Claude draft it. The application shell keeps
Portfolio navigation distinct, while each selected roadmap gets its own document header and focused
**Executive**, **Timeline**, and **Details** views. Works offline out of the box; sign-in adds
cloud sync and shareable links.

### → https://azjester.github.io/work/roadmap.html

- **Two ways to build:**
  - **Templates / form** — five starter roadmaps (**Software Dev (Agile/SDLC)**, **Product
    Development**, **Business Dev / GTM Campaign**, **Data &amp; Analytics program**, **Hiring /
    team build**) pre-fill phases and milestones dated relative to today. Add/edit/reorder
    lanes, phases (bars), and milestones (diamonds) inline. No account, no server.
  - **Build with AI** — type what you're planning (phases, rough dates) and Claude
    returns a structured roadmap you can edit or discard. Runs server-side in a Supabase Edge
    Function (`build-roadmap`) so the API key never reaches the browser.
- **Portfolio application shell** — Portfolio navigation is separate from the selected-roadmap
  header, so app-level navigation and document actions no longer compete with the roadmap title.
  **Active**, **Archived**, and **Trash** filters use the same normalized card layout, with a
  fixed preview area, completion, health, next milestone, sharing state, and last-updated time.
- **Three focused roadmap views** — **Executive** combines completion, schedule, next gate,
  health, upcoming decisions, and authored analysis in one decision-ready view; **Timeline** makes
  the Gantt the visual centerpiece; **Details** contains the editable roadmap notes, lanes, and items.
- **Simplified actions** — the roadmap header keeps the roadmap picker and five clear tasks in
  reach: **New roadmap**, **Share**, **Present**, **Export**, and **More**. The **More** menu retains
  AI building, templates, import, cloud sync, duplicate, archive, collaborator, public, and Trash
  controls without crowding the main toolbar.
- **Progressive Details editor** — lane headers show useful at-a-glance facts and expand on demand;
  the first lane opens by default, while the rest stay compact until needed. Item labels, dates,
  status, gate, notes, and ordering remain directly editable with keyboard-accessible controls.
- **Archive completed roadmaps** — archive from the roadmap menu or its Portfolio card, then use
  the **Archived** filter to open or restore it. Soft-deleted roadmaps remain separately recoverable
  under **Trash**, and archived roadmaps stay grouped in the roadmap picker.
- **Timeline** — inline-SVG Gantt: month gridlines, a dashed **Today** marker, color-coded status
  (Planned · In progress · Complete · At risk · Blocked · On hold) and outlined milestone diamonds,
  with a legend. **Fit** shows the complete project on a desktop; **− / 100% / +** switch to a
  detailed 50–300% scale when closer inspection is useful. **Present** removes editing chrome for
  a clean meeting display. Sliding light/dark toggle. New phases and milestones are added after
  the lane's last item so they don't overlap.
- **Responsive by design** — long titles wrap instead of disappearing, the mobile shell collapses
  to one compact action menu, and controls stay inside the page from small phones through large
  monitors. Timeline **Fit** uses the available width to show the whole project when possible;
  the accessible timeline list remains available on narrow screens.
- **Polished visual system** — stronger type hierarchy, restrained surfaces, consistent controls,
  and softer status treatments keep attention on the schedule in both light and dark modes.
- **Statuses &amp; kinds** — each item is a **phase** (start→end bar) or a **milestone** (single
  date), each with one of six status chips. Lanes get cycling group colors.
- **Saved and recoverable in your browser** — the original `roadmap_builder_v1` value is retained
  untouched as a recovery source. Each signed-in account works from its own verified
  `roadmap_builder_v2:<user-id>` copy, with persistent pending-sync operations, Trash, and Undo
  snapshots. The app stops destructive changes if the recovery snapshot cannot be verified.
- **Exports** — **JSON** (one roadmap), **Full portfolio backup** (every active, archived, and
  trashed roadmap plus sync metadata), **HTML** (a self-contained, offline, magazine-style page
  with the full Gantt, stat chips, summary and analysis cards; its own **Fit / − / 100% / +**
  controls; responsive labels; and print fitting), **PNG** (the timeline as an image), and
  **Print / PDF**.
- **JSON import template** — **More → Download JSON template** downloads an immediately
  importable `roadmap.v1` starter file. Replace its clearly marked `[REPLACE]` text and ISO
  dates (`YYYY-MM-DD`), then choose **More → Import Roadmap JSON…**. Template generation and
  import both work locally in the browser.
- **Import from Jira (CSV)** — **More → Import Jira CSV…** takes Jira's built-in issue export
  (any Jira: **Export → CSV**, current or all fields) and builds a roadmap deterministically —
  no credentials, works offline, nothing leaves the browser:
  - **Epics → lanes.** Other issues land in their epic's lane (via *Epic Link* or *Parent*),
    else in a per-project lane.
  - **Dates:** *Start date* + *Due date* → a phase bar; a single date (or a "Milestone" issue
    type) → a milestone diamond. Undated issues are skipped and counted. Jira's `22/Jul/26`,
    ISO, and US-locale dates are all understood.
  - **Statuses** map onto the six chips (Done/Closed → Complete; In Progress/In Review →
    In progress; Blocked; On Hold/Waiting; anything with "risk" → At risk; else Planned).
  - A **`gate` label** in Jira marks the item as a gate (dashed line + GATE flag); each item's
    note keeps its issue key (e.g. `SH-11`).
  - Prefer AI shaping instead? Paste the raw issue list into **Build with AI**.
- **Optional cloud (sign in)** — revision-aware Supabase RPCs synchronize the complete portfolio.
  Every mutation has a durable UUID and expected revision, so a network retry is idempotent and
  a stale device cannot overwrite a newer one. Divergent copies are retained as clearly labeled
  recovered roadmaps. Soft-deleted roadmaps appear in cross-device **Trash** and remain restorable.
- **Per-roadmap collaborators** — an owner can use **More → Manage collaborators…** to
  grant one sign-in email either **Editor** or **Viewer** access. Editors can change roadmap content;
  Viewers are read-only. Only the owner can publish, archive, move to Trash, create bearer-share
  links, change roles, or revoke access. The database enforces the role on every save; hiding a
  button in the browser is not the security boundary.
- **Managed read-only share links** — **More → Create viewer link…** creates a URL-fragment
  link that expires after 30 days. Links can be listed or revoked in the app, which also continues
  accepting legacy `?s=<token>` URLs. The primary **Share** action manages named collaborators;
  the server validates bearer-link ownership and returns a strict presentation-only document.
- **Sign-in-gated editing + public portfolio** — visitors who aren't signed in get a **read-only**
  view: they can browse the roadmaps you've marked **public** (**More → Make public**) but
  can't edit anything. Signed-in access is decided separately for every roadmap. Sessions
  **persist across refreshes** until you sign out. Public and bearer-share RPCs remove private
  notes, AI prompts/hints, identities, tokens, secrets, and unknown fields before returning any
  document.
- **Multi-user portfolios** — each account has an isolated browser cache and receives only the
  owned or explicitly shared roadmaps returned by the access-aware server RPC. Provisioned
  temporary-password accounts must choose a compliant password (≥12 chars · upper · lower ·
  number · special) before the application unlocks.

**One-time setup (only for the AI and cloud features — the template/form path needs none):**

- **AI (`build-roadmap`)** — the function source **is** in this repo at
  [`supabase/functions/build-roadmap/`](supabase/functions/build-roadmap/) (with its own
  step-by-step README). Deploy it and set an `ANTHROPIC_API_KEY` secret:
  ```bash
  supabase link --project-ref <your-project-ref>
  supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
  supabase functions deploy build-roadmap
  ```
  It runs on **Opus 4.8** (`claude-opus-4-8`) by default; override with an `ANTHROPIC_MODEL`
  secret (the same env name the tracker's `extract-tasks` uses).
  - **Access control:** the function only serves **signed-in, allow-listed** accounts, so a
    random visitor to the public page can't spend your Anthropic credits. Set
    `ALLOWED_EMAILS=you@example.com` (comma-separated for more) and turn off public sign-ups
    in Supabase Auth — see the function's
    [README](supabase/functions/build-roadmap/README.md).

  Contract:
  - **Request** `{ prompt, today: "YYYY-MM-DD", templateHint }`
  - **Response** `{ roadmap: { title, subtitle?, lanes: [ { name, items: [
    {kind:"bar", label, start:"YYYY-MM-DD", end:"YYYY-MM-DD", status},
    {kind:"milestone", label, date:"YYYY-MM-DD", status} ] } ] } }`
  - `status` ∈ `planned | in_progress | complete | at_risk | blocked | on_hold`. Uses Claude
    tool-use so the model returns exactly this shape (the client normalizes/repairs it too).
  - If the function isn't deployed the page degrades gracefully — the button shows a clear note
    and the offline paths keep working.
- **AI narrative (`roadmap-summary`)** — powers the **Write narrative** button in the
  **Executive** band: it turns the computed progress facts into a short prose exec summary.
  Deploy `supabase functions deploy roadmap-summary`; it reuses the **same** `ANTHROPIC_API_KEY`
  and `ALLOWED_EMAILS` secrets as `build-roadmap` (set once, covers both). See its
  [README](supabase/functions/roadmap-summary/README.md). The computed Executive facts show
  without it.
- **Cloud sync + share** — do not paste ad-hoc table policies or grants into the SQL editor.
  The tracked migrations are the source of truth:
  - `20260711180000_roadmap_data_safety.sql` provisions or upgrades the tables without replacing
    existing IDs/documents/tokens, records every existing row as revision 0, adds append-only
    history, atomic save/delete/restore RPCs, soft-delete Trash, and sanitized public/share APIs.
  - The post-cutover RPC-only migration revokes browser table access after the v2 frontend is live.
  - `20260821010000_roadmap_collaboration.sql` adds private email-based Editor/Viewer grants,
    owner-only access-management RPCs, and server-enforced collaborative saves. Revoked grants
    remain in the owner's audit history and no longer authorize fetching or saving through
    Supabase.
  GitHub Pages runs `supabase db push --dry-run` and then `supabase db push` before publishing the
  matching frontend, so the browser never gets ahead of its database contract.

### Multiple users, each with their own portfolio

Keep public sign-ups disabled and provision approved accounts in Supabase Authentication. Then:

1. Sign in as the roadmap owner and open the roadmap.
2. Choose **More → Manage collaborators…**, enter the teammate's exact Supabase sign-in
   email, and choose **Editor** or **Viewer**.
3. Send the teammate the normal Roadmap Builder URL. The access grant does not send an email; it
   becomes active automatically when that email signs in.
4. Change the role or choose **Remove** from the same dialog at any time. Supabase stops authorizing
   server reads and writes immediately; because a browser may be offline, its shared cache is
   removed after the next successful access sync. Revocation cannot erase a file the collaborator
   already exported.

Every account query derives identity from `auth.uid()` inside a narrowly granted
`SECURITY DEFINER` RPC. Direct browser access to the collaboration and roadmap tables remains
revoked. Public and bearer-share callers receive only the bounded presentation schema. AI access
remains separately fail-closed through `AI_ALLOWED_EMAILS` and `AI_ALLOWED_ORIGINS` Edge Function
secrets.

### Keeping the shared Supabase project active

All users share the same Supabase project; adding collaborators does not create another database.
Normal use generates database activity. During quiet periods,
`.github/workflows/supabase-ping.yml` also makes successful PostgREST database requests every day
and fails visibly if Supabase returns a paused or unsuccessful response. GitHub Actions must remain
enabled for the repository.

Supabase may still pause a low-activity **Free Plan** project after a seven-day window; the scheduled
database requests are a practical fallback, not an availability guarantee. Upgrade the Supabase
organization to **Pro or higher** when uninterrupted production availability is required. See
[Supabase project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).

### Temporary passwords & forced reset on first login

Supabase has no native "temp password / must-change-on-first-login" flag, so the app implements
it. To hand a new user a starter password that they must replace on first sign-in:

1. **Enforce complexity server-side (authoritative):** **Authentication → Policies → Password
   settings →** set **Minimum length = 12** and **Required characters = “Lowercase, uppercase
   letters, digits and symbols.”** This is checked on every password set (including the reset),
   so the temporary password must itself comply (e.g. `Welcome2Roadmap!`).
2. **Create the account with the temp password + an authoritative flag.** A few users:
   **Authentication → Users → Add user** — set email + temp password and tick **Auto Confirm
   User**. Set **App Metadata** `{ "must_change_password": true }` through an admin-only path.
   Many users: use the Admin API (service-role key,
   from a script/edge function — never the browser):
   ```js
   await supabaseAdmin.auth.admin.createUser({
     email: "alice@example.com",
     password: "Welcome2Roadmap!",
     email_confirm: true,
     app_metadata: { must_change_password: true }
   });
   ```
3. **First login.** When the user signs in, `roadmap.html` detects the flag and shows a
   mandatory **Create your password** screen (a live checklist: ≥12 chars · lowercase ·
   uppercase · number · special) before anything is editable. On submit it calls
   `updateUser({ password, data: { must_change_password: false } })` and reloads — the flag is
   now acknowledged and never prompts again. The database clears the app-metadata flag only in
   the same transaction that actually changes `auth.users.encrypted_password`, then the client
   refreshes its session. (Keep the client `PW_RULES` aligned with the Supabase password policy.)

The page loads the pinned, repository-owned `assets/vendor/supabase-js-2.110.2.umd.js` bundle.
The template, form, import, backup, and export paths remain usable from the cached offline shell;
cloud sync, public browsing, and AI features naturally require the network.

## Roadmap &amp; Budget Planner

A single-file, browser-only planner that puts **labor hours and materials on a day-level
timeline** and rolls them up by year and by engine. Schedule work blocks in lanes (one per
"engine"), keep undated work in a backlog, log hours worked and materials spent as you go, and
read **worked, forecast and total** for hours and for materials, priced out at an hourly rate
against an annual budget. One application for people who track effort and for people who hold
the budget. Unbranded, with a neutral look you can tune under Settings.

### → https://azjester.github.io/work/budget-planner.html

- **Every block carries four figures** · a labor estimate in hours, hours logged to date, planned
  materials in dollars and materials spent to date. Logged figures are optional: without one, the
  elapsed share of the estimate counts as worked or spent; with one, that figure counts and the
  rest of the estimate is carried as forecast, so an overrun shows above the estimate instead of
  disappearing.
- **Timeline** · month gridlines, one lane per engine, blocks stacked into sub-rows when they
  overlap, a cyan **As of** marker, and a thin progress bar on blocks with a logged figure. Blocks
  read like "640 h / 1,200 h · $12,000 / $18,500".
- **Backlog** · undated items with an engine, an hours estimate and planned materials. They sit
  outside the yearly totals until you schedule them (one click on **Schedule**).
- **Labor hours** · Hours by year (editable **annual hours**, Worked, Forecast, Total, Remaining
  tagged **Over** when the plan exceeds capacity) and Hours by engine (Worked, Forecast, Total,
  Backlog).
- **Materials** · Materials by year (Spent, Forecast, Total) and Materials by engine (Spent,
  Forecast, Total, Backlog), in dollars.
- **Cost** · labor is the hours above at the **rate** (default **$102.00** per hour, editable in
  the Cost header or under Settings, saved with the plan) plus materials. Cost by year shows the
  editable **annual budget**, Labor worked and forecast, Materials spent and forecast, Committed
  and Remaining; Cost by engine shows Labor, Materials, Committed and Backlog. Leave an annual
  figure blank and its Remaining line reads **Not set** instead of Over.
- **Exact by construction** · every figure is a whole number rounded once per cell, committed
  hours and materials are allocated across years so the columns always add up, and labor cost is
  the whole hours times the rate, so any dollar on the page can be checked by hand.
- **Editing** · **+ Add block**, **+ Backlog item**, click any block, card or Blocks row to edit
  it, press **Delete** while a block has focus, filter the Blocks list by name or engine.
  **+ Year** extends the plan by one year per click (up to ten years); **Settings** sets the rate,
  the year range and the engines; **Clear all** empties the plan with a one-click **Undo**
  (Ctrl/Cmd+Z also undoes the last change).
- **Moving blocks** · drag a block along the timeline to move it, or drag either edge to change
  its start or end date; the dates preview on the block while you drag and the change lands as
  one undoable step. With a block focused, the arrow keys move it by a day (Shift for a week)
  and **+** / **-** lengthen or shorten its end. The board keeps its horizontal scroll position
  through every edit, centers the as-of marker when the as-of date changes, and returns keyboard
  focus to the block you were working on.
- **Finding your way** · a sticky section bar jumps to Timeline, Backlog, Blocks, Hours,
  Materials and Cost, marks the section in view and shows the time of the last save. **Help**
  (or **?**) lists every mouse and keyboard interaction; **N** adds a block and **B** a backlog
  item from anywhere on the page.
- **Export / Import** · JSON (`budget-planner-YYYY-MM-DD.json`, document version 2). Imports
  are fully validated before anything changes, and Undo restores the previous plan. Files from
  the earlier dollar and hours editions (version 1) import too: an hours plan carries straight
  across, and a dollar plan's labor cost becomes hours at the rate.
- **Saved in this browser** · `localStorage` key `budget_planner_v2`. On first open the app
  carries over a plan saved by the earlier hours edition (`hours_planner_v1`) or, failing that,
  the dollar edition (`budget_planner_v1`), and otherwise loads a sample plan. **Clear all**
  then offers **Load sample plan** again from the empty state. `hours-planner.html` redirects
  here.
- **Look and feel** · the "Evergreen" design: Public Sans (the US Web Design System face,
  self-hosted from `assets/fonts/public-sans/` under the SIL Open Font License), cool gray-green
  neutrals with a teal accent, rounded corners, a light theme by default with dark and
  match-the-system options under Settings. Status colors are fixed (red for over, amber for
  close) and always paired with a word. No logo, no CDN, no third-party requests.
- **Tests** · `tests/budget-planner.test.mjs` exercises the engine (pro-ration of hours and
  materials, year split, reconciliation, logged figures, cost at the rate, validation, version 1
  migration, lane stacking, the sample plan's reference totals) and
  `tests/browser/budget-planner.spec.mjs` drives the app in Chromium, including drag and
  keyboard moves, the carry-over of saved plans and the two brand hard rules. The development
  plan is in [ROADMAP_BUDGET_PLANNER_PLAN.md](ROADMAP_BUDGET_PLANNER_PLAN.md).

## Astrion Agentic AI page (team review build)

`mission-intelligence/` is a one-page company site about agentic AI at Astrion. Its structure
follows the Webby "Corporate Communications" winners: monumental type fitted to the column,
one immersive visual, numbered chapters and scroll-driven storytelling. Its look is Astrion
Brand Kit 1.0 only: the seven website colours, Archivo, JetBrains Mono, the Space Grotesk
wordmark line and the outlined wordmarks.

One hero and seven chapters:

- **Hero and 01 What we build** share a pinned stage. The headline parts, a canvas data globe
  zooms from the whole sphere to its horizon, and the statement lights up word by word.
- **02 How every agent works**: three giant words (retrieve, reason, review) fill as they pass.
- **03 The agents**: four rows that invert on hover, with a photo that follows the pointer.
- **04 Domains**: a pinned sideways gallery of the six domain artworks, never cropped or
  drawn larger than supplied.
- **05 The rule**: a Bone band. Agents recommend. People decide.
- **06 Proof**: the brand film full bleed, with four numbers that count up.
- **07 Contact**: one line over the globe's horizon, then a full-width wordmark footer.

Copy stays short and there are no demos. Three files plus the brand fonts, wordmarks and media;
no external requests; noindexed. Every effect is an enhancement: with reduced motion, with the
pause switch, on touch screens or without JavaScript the page reads straight down and the
fitted headlines still fit. Tests: `tests/mission-intelligence.test.mjs` and
`tests/browser/mission-intelligence.spec.mjs`.

### → https://azjester.github.io/work/mission-intelligence/

## Astrion Twin mission engineering page (team review build)

`mission-engineering/` is a one-page site for Twin, Astrion's AI-assisted mission engineering.
It began as the Twin white paper, "From tool mastery to domain judgment", and now also says how
certified runs become mission data. It is the same kind of site as `mission-intelligence/`: the
same data globe, the same pinned and scroll-driven chapters, the same Astrion Brand Kit 1.0
palette and fonts.

One hero and nine chapters:

- **Hero and 01 The idea** share a pinned stage. The headline parts, the globe zooms to its
  horizon, and the statement lights up word by word.
- **02 How a study runs**: three giant words (describe, certify, replay) fill as they pass.
- **03 Provenance**: the four things a run ledger makes possible.
- **04 The gate**: a pinned sideways gallery of the five checks, cheapest first.
- **05 The rule**: a Bone band. The AI proposes. Physics disposes.
- **06 Mission data**: six points on how certified runs become training data.
- **07 The real world**: four looping reference scenes of land, sea, seafloor and space.
- **08 Where Twin stands**: what is built today and what comes next.
- **09 Contact**: one thin slice, end to end.

The words come from three places: the white paper, the public astrion.us site, and the owner's
direction on mission data of 2026-11-20. The page names no company other than Astrion. The
paper was prepared for company leadership and this site is public, so the details meant for
that audience stay out: cost, staffing, hardware, schedule, named programs, named competitors
and the author. Source tests hold each of those lines.

The reference scenes are eight-second loops cut from footage that two United States government
agencies release for reuse. Each film waits on its poster until its band is near, and
`credits.html` names every source with the credit line it asks for.

`app.js` is the same file as `mission-intelligence/app.js`, and `styles.css` differs only in
the block marked `page:fit`, which holds the fallback sizes for this page's fitted headlines.
`tests/astrion-scroll-engine.test.mjs` fails if the two copies drift apart. Other tests:
`tests/mission-engineering.test.mjs` and `tests/browser/mission-engineering.spec.mjs`.

### → https://azjester.github.io/work/mission-engineering/

## Astrion Company Site (team review build)

`astrion-site/` is a second, independent company page built to match the reference
company site design: a fixed transparent header that solidifies on scroll, a full-screen
menu, a full-viewport photographic hero ("Missions are won at the seams."), then
alternating near-black and carbon bands for the problem, the six mission segments, field
intelligence, orchestration, Astrion EDGE, proof points and company facts, the AI Weekly
Intelligence Brief, careers, and a request-a-brief footer. Type is Archivo (variable,
width and weight axes) with JetBrains Mono labels; the palette is the reference's oklch
tokens with hex fallbacks. One page plus local `astrion-site/assets/`, zero external
dependencies, reduced-motion aware. It does not replace `astrion/`; both publish.

### → https://azjester.github.io/work/astrion-site/

## Astrion Company Landing Page (team review build)

The company page, laid out after the Astrion site direction (the astrion3 reference) and built
to the Astrion Brand Guide 2026 (Volume 01): a full-height typographic hero with no
photograph, six mission cards with photography, the 21 solution areas of the Mission
Solutions Portfolio (16 Sep 2026) with a segment filter and deep links, a split approach band,
a light Bone lifecycle band, a call to action, and a ruled footer with the headquarters
address. Carbon through Bone carry the page, Ion Cyan marks one moment per region, Archivo for
display and text, JetBrains Mono for labels, square corners, 1px hairlines, no shadows or
gradients. The Bone wordmark SVG is placed, not redrawn. The one-pagers' internal objectives
are left off this public page.

The segment names match the canonical list in `solutions-architect/engine.js`, and
`tests/astrion-landing.test.mjs` fails if the two drift apart, if any color outside the ten
palette values appears, if a shadow, gradient, or rounded corner creeps back in, or if a
photograph returns to the hero. One page plus local `astrion/assets/`, zero external
dependencies, reduced-motion aware.

### → https://azjester.github.io/work/astrion/

Marked `noindex` while under review.

## Astrion Division Landing Page (team review build)

A rebuilt, publish-ready version of `LDAWIF/astrion-division-landing.html` in the current
Astrion web brand: the seven website color tokens, Archivo and JetBrains Mono, the outlined
wordmark, and brand photography. The ambient C-UAS radar engagement plays behind the hero,
official leadership headshots are served as optimized files from
`astrion-division/ldawif/assets/`, and the prototype's accessibility/cross-browser/content
issues are fixed:

### → https://azjester.github.io/work/astrion-division/ldawif/

Marked `noindex` while under review.

## Astrion Capabilities Film

A fully coded film of Astrion mission areas, from orbit to seabed. Picture and score are
computed live in the browser from one self-contained HTML file with no runtime requests.

### [Open the Astrion Capabilities Film](https://azjester.github.io/work/astrion-film/)

The Pages build serves `astrion-film/astrion-capabilities-film.html` as the index of
`/astrion-film/`. After changing anything under `astrion-film/src/`, rebuild that file
with `node astrion-film/build.mjs`.

## LDAWIF — All-Domain Kill Web

A standalone, self-contained web app for the LDAWIF concept (Layered Defense ·
Autonomous Warfare · Integrated Fires), **deployed straight from this repo via GitHub
Pages**. It's a destination page — open or share the link, nothing to embed:

### → https://azjester.github.io/work/

## What it shows

A tactical **layered-defense scope** drawn as a warfighter would picture it: concentric
engagement rings (surveillance 120 km → area defense 80 km → point 40 km) around a
defended asset, all-domain sensor/shooter nodes (space, air, maritime, ground, cyber)
meshed by an **AI / CJADC2 core** — *any sensor, best shooter*.

Run the engagement and a **multi-axis raid** (AIR, UAS, ASCM, AIR) comes inbound. Each
track is carried through **F2T2EA** (Find · Fix · Track · Target · Engage · Assess) at
machine speed:

- AI fuses all-domain sensors into one track picture and runs combat ID
- AI pairs the **best shooter per threat** across domains (Air SAM, Ground SAM, Maritime
  SM) and checks ROE/CDE; a **human grants release authority**
- effectors engage in depth; a **leaker** (the ASCM) is re-engaged by point-defense HEL
- battle-damage assessment confirms the raid defeated and feeds the learning loop

A live **track table**, a command & authority panel, and the six-step F2T2EA rail update
as the engagement runs. A friendly CAP track is held but never engaged — combat-ID
discrimination in action.

## Drive it

- **Scenario picker** — *Single*, *Raid*, *Swarm*, or *Mixed* (TBM, sea-skimming cruise,
  UAS, and air, each routed to a class-appropriate layer). Pause/replay any run.
- **Break the kill web** — click any sensor or shooter on the scope to take it
  **offline**; the AI re-routes to the best *remaining* shooter and keeps fighting.
- **Jam comms** — contest the datalink; edge nodes keep engaging **autonomously**
  (mission command). A jamming track also degrades a radar mid-fight while fusion holds
  custody from the other domains.
- **Narration** — a running plain-English caption explains each phase and event, so it
  briefs itself to non-experts.
- **Deep-link a scenario** — `…/work/?scenario=swarm` (or `single` / `raid` / `mixed`)
  opens straight into that run.
- **MIL-STD-2525 symbology** — hostile tracks use the air-affiliation caret frame, friendly
  the dome, with a class amplifier (A air · U uas · M cruise/ASCM · B ballistic).
- **Sound cues** (off by default) — subtle synth pings for detect / launch / kill / alert.
- **Download AAR** — after an engagement, export a one-page after-action report (PNG):
  outcome, tracks by class, interceptors expended, time-to-defeat, datalink and node
  status, with a scope snapshot and a NOTIONAL banner.
- **Guided tour** (Tour ▸) — auto-walks a first-time viewer through every capability
  (F2T2EA, human-on-the-loop HOLD, contested comms, node-offline re-routing, swarm
  saturation), with Next / Skip controls.
- **Doctrine &amp; methodology footer** — cites F2T2EA, CJADC2, DoDD 3000.09, and
  MIL-STD-2525, with a methodology note and an explicit notional/illustrative disclaimer
  for stakeholders.

## How it's deployed

- `.github/workflows/pages.yml` publishes the repo to GitHub Pages on every push to
  `main`. The repo is public and Pages is enabled, so the live URLs above stay current.
- **To update a page:** edit it, commit, and push to `main`. The workflow tests the
  change, publishes the site, then checks the published site. Check
  **Actions → Deploy to GitHub Pages** for the green run.
- One deploy runs at a time. When two pushes are waiting, GitHub cancels the older run
  and the newer one publishes both changes.

### Which browser tests a push runs

Every run starts with the source tests (`npm test`, a few seconds, always all of them)
and then runs Playwright specs from `tests/browser/`. All of the specs together take 7
to 11 minutes, so the run picks the specs the push can affect. The map is at the top of
[`scripts/select-browser-tests.mjs`](scripts/select-browser-tests.mjs).

| The push changes | The run includes |
|------------------|------------------|
| One page or application that has specs, with or without its own tests. For example `mission-intelligence/`, `tests/browser/mission-intelligence.spec.mjs` and `tests/mission-intelligence.test.mjs`. | That page's specs and the two that always run |
| Several such pages | The specs of each page and the two that always run |
| `black-hat-agent/` | Its own spec, the Solution Architect Workbench specs (the Workbench loads the SheetJS library from that folder) and the two that always run |
| A page no spec opens (`index.html`, `status.html`, `tracker.html`, `LDAWIF/` and others), a Markdown file at the root, or a source test (`tests/*.test.mjs`) | The two that always run |
| A shared file: `assets/`, `scripts/`, `package.json` and the lockfiles, `playwright.config.mjs`, `.github/`, `apps.html`, `sw.js`, `manifest.webmanifest`, `supabase/`, or a helper in `tests/browser/` | Every spec |
| A path the map has no rule for | Every spec |

The two specs that always run are `app-hub-responsive.spec.mjs`, because the Application
Library lists every application, and `offline-routing.spec.mjs`, because the root service
worker precaches the tracker, the roadmap, the dashboard and the Map Builder together.

The run also includes every spec whenever there is doubt:

- It was started by hand (**Run workflow**), not by a push.
- GitHub or git did not answer, or the script failed.
- The nightly run described below failed, or has not run for three days.

A push is compared with the last deploy that passed, not with the previous push. A change
from a failed or cancelled run is therefore tested again with the next push.

The summary page of each run says which specs ran and why. To get the same answer for
the work on a branch before pushing:

```bash
npm run test:browser:select
```

It compares the branch with `origin/main`, lists the specs and prints the command that
runs them. `node scripts/select-browser-tests.mjs --files <path>...` answers for any
list of paths.

**When you add a page or a spec,** add it to the map. A folder or file goes in `AREAS`
with its specs, in `NO_SPECS` or in `SHARED`. A spec goes in the `AREAS` entry of the page
it opens. `tests/browser-test-selection.test.mjs` fails until every tracked file has a
rule and every spec has an owner, and it fails when a spec opens a page that does not
run it.

### The nightly full run

`.github/workflows/browser-suite.yml` runs every spec against `main` each night at 09:17
UTC, so that a dependency the map does not know about is found within a day. It publishes
nothing. The deploy reads its result. After a failed nightly run the next deploy runs
every spec, and once a deploy has passed that way the shorter runs return.

- **To run every spec now:** Actions → Full browser suite → Run workflow. Pick a branch
  to test it before merging.
- **To deploy with every spec:** Actions → Deploy to GitHub Pages → Run workflow.
- GitHub turns scheduled workflows off after 60 days without activity in a repository.
  Three days after the last nightly run, deploys go back to running every spec and the
  run summary says why. Turn the workflow back on under Actions → Full browser suite.

### Running a failed deploy again

A run has five jobs. `quality` tests the change. `backend` and `build` follow it side by
side: `build` puts the site together and uploads it, and publishes nothing. `deploy`
waits for both and publishes that upload. `production-smoke` then checks the published
site.

`build` uploads the site under a name that carries the attempt number, such as
`github-pages-1`, and tells `deploy` which name to publish. A failed run can therefore be
started again from its own page under **Actions → Deploy to GitHub Pages**:

- **Re-run failed jobs** runs the jobs that failed and the jobs that wait for them. When
  `deploy` failed, it publishes the site the earlier attempt built, with no new build.
  GitHub keeps that upload for one day. After a day, use **Re-run all jobs**.
- **Re-run all jobs** tests, builds and publishes again, under the next name. It repeats
  `backend` with the answer of the first attempt, so a run that redeployed the Supabase
  backend redeploys it.
- Start only the newest run again. An older run publishes its older site over the newer
  one.

## Build notes

One file, **zero external dependencies** (no CDNs, no web fonts, no network calls).
System fonts only; the scope is canvas-rendered. Responsive — the side panels and
F2T2EA rail stack below the scope on narrow screens, and sensor labels are placed so
nothing clips at any width. Respects `prefers-reduced-motion` (resolves to a static
"raid defeated" picture instead of animating).

The track IDs, classes, Pk values, and timings are illustrative for the demo — not real
system performance. By doctrine, AI assists and accelerates the kill chain; a human
retains release authority over the use of force.

## How a Radar Measures Distance — guided radar signal-chain explainer

A standalone, self-contained page that **teaches the pulsed-radar signal chain by
following one pulse end to end** — and actually runs the math, not just an animation.
The DSP underneath is real: an LFM chirp, digital up-conversion, a delay-and-noise
channel, digital down-conversion, and a working matched filter, all recomputed live
from the sliders:

### → https://azjester.github.io/work/radar-signal-chain.html

**Guided story (the default)** — 9 stages, each with plain-English narration, large
live plots, a live-computed key formula, and only the 1–2 sliders that matter there:

1. **Design the pulse** — why a chirp (energy *and* bandwidth), what I/Q is, ΔR = c/2B
   computed live from your B.
2. **Up-convert digitally** — the DUC, a just-in-time Nyquist explainer, and why an
   intermediate frequency exists at all.
3. **Make it physical** — DAC staircase → reconstruction filter → mixer/LO → PA, with
   the staircase coarsening live as you drop f<sub>s</sub>.
4. **Transmit** — T/R switch, PRF, and the listening window that sets unambiguous range.
5. **The echo** — the delay *is* the measurement (6.7 µs/km); the echo is drawn buried
   in real noise inside a highlighted "it's in here" band.
6. **Down-convert & digitize** — the receive mirror, plus an invited failure: drag
   f<sub>s</sub> low and a red **alias ghost** appears in the live FFT.
7. **Back to baseband** — DDC, with sent-vs-received spectra overlaid and the
   still-invisible echo in the time domain.
8. **Pulse compression** — the payoff: an **animated correlation scrubber** slides the
   known chirp along the noisy signal while the match strength traces out the spike
   (auto-plays, scrubbable, replayable).
9. **Read the range** — A-scope with true vs estimated markers, and the loop closed
   back to stage 1's bandwidth choice.

Stages are deep-linkable (`?step=8`), navigable by arrow keys or the clickable stage
rail, and remember your slider settings across stages (with a "your settings" chip row
and one-tap reset). On phones the active plot stays pinned above its slider so cause
and effect share the screen.

**Explore mode** (toggle, or `?mode=explore`) — the full dashboard for after the tour:
animated block diagram matching the classic signal-chain reference figure, 8 spectrum
checkpoints (real FFTs at baseband/digital-IF — receive side shows the true noisy
samples; to-scale schematic bumps at analog-IF/RF), the chirp scope and dB A-scope,
and every derived readout (f<sub>LO</sub>, PRF, K/M, ΔR, ADC Nyquist check) with
explanatory tooltips.

One file, **zero external dependencies**, dark HUD styling consistent with the LDAWIF
page above. Frequencies, sample rates, and the range estimate are illustrative/educational
— not a specification for any real radar system.

## Files

| File | Purpose |
|------|---------|
| `proposal-war-room/` | The **Proposal War Room**: backward schedule in business days, outline and owners, page budget, compliance matrix, Section L/M parser and dashboard, on the Astrion 2026 brand. React, Vite and TypeScript sources with the committed build in `dist/`, which is what the deploy publishes. |
| `supabase/functions/proposal-assist/` | The server-side route the Proposal War Room calls for Claude. It holds the prompts and the Anthropic key. |
| `solutions-architect/` | Browser-local **Solution Architect Workbench** with company mission-segment alignment, Quick Capture and a reviewed inbox, bounded local document/image intake, traceable requirements, Technology Assessment, architecture views, win themes, transition planning, decision-package export, a compact theme toggle, and optional reviewed AI assistance. |
| `mission-engineering/` | The **Astrion Twin mission engineering** site (team review build): Twin, Astrion's AI-assisted mission engineering, as one hero and nine numbered chapters with a footage credits page, on the same scroll engine, data globe and brand as `mission-intelligence/`. |
| `mission-intelligence/` | The **Astrion Agentic AI** site (team review build): one hero and seven numbered chapters with a scroll-driven data globe, a pinned domain gallery and short copy about agentic AI at Astrion, on the Brand Kit 1.0 palette and fonts. |
| `astrion-site/` | The **Astrion company site** (team review build): full-screen hero, mission segments, orchestration to edge, proof, and contact on the reference near-black Archivo and JetBrains Mono design. |
| `astrion/` | The **Astrion company landing page** (team review build): the six company mission segments in the division HUD design on the 2026 brand, with self-hosted Archivo fonts and local assets. |
| `black-hat-agent/` | Forwards the old Black Hat Agent address to the current build, which lives in the [`Black_Hat_Agent`](https://github.com/AzJester/Black_Hat_Agent) repository. Also holds the vendored SheetJS library that the Solution Architect Workbench loads. |
| `relief-map.html` / `relief-map/` | **United States in Relief**: an interactive 3D tabletop relief map of the contiguous United States. The HTML file is the whole application, generated from the sources, baked data and build script in the folder. |
| `topo/` | **Topo Map Builder**: printable topographic maps with an MGRS grid at true scale, PDF export, and Garmin (KMZ) and ATAK (MBTiles) export, drawn in the browser from open map data. |
| `status.html` | The standalone **Weekly Status Tracker** (browser-only; editable task table + Markdown/text/PDF export). |
| `weekly-task-tracker.html` | The **distributable standalone** — `status.html` rebranded as **Weekly Task Tracker** for handing to other users (single self-contained file, no account/server). |
| `tracker.html` | The **cloud** Weekly Status Tracker — sign-in, saves each week to Supabase/Postgres, History view, and a KPI dashboard. |
| `dashboard.html` | A **read-only shared dashboard** — opens a secret share link (no login) to KPIs + weekly reports for leadership. |
| `roadmap.html` | The **Roadmap Builder** — build project roadmaps from templates, a form, or a plain-language description; edit lanes/milestones/statuses on a timeline; export JSON/PNG/PDF; optional cloud sync + read-only share links. |
| `budget-planner.html` | The **Roadmap &amp; Budget Planner** · day-level work blocks per engine with labor hours and materials (estimate, dated log entries, worked or spent, forecast), a monthly load row, an unscheduled backlog, and Hours, Materials and Cost by year and by engine at plan or per-engine rates, pro-rated by calendar day or weekday against an as-of date, with calendar or fiscal years. Neutral design, system fonts, no brand. |
| `spg-epgr.html` | **SPG-EPGR (demo)**: the weekly review deck as an app. Each unit reports its slide's topic rows with a stoplight, progress and metrics, actions, help needed and SBAR decisions; leadership gets the summary, the deck, trends and a running list of actions. Made-up leads and content, saved in the visitor's browser. One self-contained file in the Classic style, light by default. |
| `mbse-workbench.html` | **Model Review Workbench (demo)**: rules check a SysML v2 model, a language model proposes requirements, trace links, explanations and queries, and a person accepts or rejects each one. A made-up counter-UAS model and requirements document, recorded replies, and no call to any model. One self-contained file, light by default. |
| `hours-planner.html` | Redirects to `budget-planner.html`. The separate hours edition is merged into the planner, which now tracks labor hours and materials together and carries a saved hours plan over on first open. |
| `index.html` | The standalone LDAWIF site (the whole app). |
| `radar-signal-chain.html` | **How a Radar Measures Distance** — a guided, 9-stage interactive explainer that follows one pulse through a real (toy-scale) radar DSP chain (chirp → up/down conversion → matched filter → range), with an animated correlation scrubber and a full Explore dashboard mode. |
| `poster.png` / `poster.html` | A static 1200×630 banner image and its source. Used for link previews / social cards (those don't animate). |
| `poster.gif` / `poster-anim.html` | An **animated** 1000×525 banner (looping radar sweep, an intercept, and the F2T2EA chain lighting) and its source scene. Live at `https://azjester.github.io/work/poster.gif`. |
| `.github/workflows/pages.yml` | Tests, publishes and smoke-tests the site on push to `main`. |
| `.github/workflows/browser-suite.yml` | Nightly run of every browser spec against `main`. The deploy reads its result. |
| `scripts/select-browser-tests.mjs` | Chooses the browser specs a push needs. Holds the map from pages to specs. |
| `.github/workflows/supabase-ping.yml` | Daily scheduled job that pings the Supabase REST API (public publishable key) so the free project doesn't pause from inactivity. |
| `embed-snippet.html` | Optional `<a><img></a>` if you ever want to link to the site from elsewhere. |

> **Animated banner:** use `poster.gif` as a regular `<img>` wherever you want motion
> (it loops on its own). Note that social/link-preview cards (Open Graph / Twitter) show a
> *static* image, so those still point at `poster.png`. To re-render the GIF after editing
> `poster-anim.html`, capture its frames and encode with a GIF encoder (e.g. `gifenc`).
