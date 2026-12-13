# Working agreements

## Push, merge and deploy without asking

Standing instruction from the repository owner, given 2026-11-12: always push, merge and deploy without asking first.

What that means here:

- Push finished work, open the pull request, and merge it to `main` in the same turn. Do not leave it waiting for a go-ahead.
- Merging to `main` starts the "Deploy to GitHub Pages" workflow, which is the deploy. Watch that run and report whether it succeeded.
- Verify before merging: run the tests that cover the change and load the page. A failing check is a reason to fix it first.
- Report after the fact what was merged and deployed, including anything worth a second look.

Interpretation, not stated by the owner: this covers work the session was asked to do. It does not extend to deleting data, rewriting history on branches other people use, or merging other people's pull requests.

## Titles and subtitles take no closing period

Standing instruction from the repository owner, given 2026-11-20 while reviewing the Astrion agentic AI page: titles and subtitles do not have a period at the end.

Interpretation, not stated by the owner:

- It covers headings, display lines, and the one-line subtitle under a section title, on pages and in documents built here.
- A title made of two sentences is rewritten as one phrase or set as two lines, so no period is left in the middle.
- Body copy, such as an item description of one or more sentences, keeps its periods.
- On `mission-intelligence/` the rule is enforced by the "titles and subtitles carry no closing period" test in `tests/mission-intelligence.test.mjs`.
- On `astrion-film/` it is held by the test "the film's headlines carry no closing period, and its sentences keep theirs" in `tests/astrion-film.test.mjs`. The film's five headlines that ended with a period were changed on 2026-12-13 by a session, not at the owner's request.

## The Astrion slogan

Standing instruction from the repository owner, given 2026-11-20: the slogan is "Defend this world. Build the next." The older line "Astrion EDGE: Engineering Delivered, Guaranteed Excellence" is not used.

Interpretation, not stated by the owner:

- Set as a title or subtitle, the slogan follows the no-closing-period rule above: two lines, "Defend this world" and "Build the next", with no periods.
- `astrion-film/` sets a trademark sign after "next". `mission-intelligence/` and `LDAWIF/astrion-division-landing.html` do the same.
- `mission-intelligence/` was changed first. `LDAWIF/astrion-division-landing.html` still carried the older line and was changed later the same day, at the owner's request. `tests/astrion-division-landing.test.mjs` keeps it from returning there. No page carries the older line now.

## Astrion pages follow astrion.us

Standing instruction from the repository owner, given 2026-11-20: astrion.us is the company website, and the agentic AI page has to match its slogans. The page stays about agentic AI.

What a review of astrion.us found that day, and what `mission-intelligence/` uses as a result:

- Two trademarked lines: "Defend this world. Build the next." and "Missions are won at the seams".
- Calls to action: "Build The Mission" and "Contact Us".
- The six domains: Orbital, Atmosphere, Terrain, Maritime, Subsea, Cyber.
- Company figures: 6,000+ employees, about 5,500 engineers, operators and professionals embedded with mission teams, about $1.2B in FY26 revenue, and more than 38,000 nautical miles of autonomous operations at sea.
- The company's wording for human control: "operators retain execution authority".

Lines that astrion.us does not carry, and that were removed: "We are the bridge between innovation and operational reality", "Innovation fuels it. Engineering proves it. Astrion makes it mission-ready.", "field-ready", "mission-informed", "Field-proven", "about 150 programs", "36 states plus the Netherlands" and "71% cleared workforce".

Interpretation, not stated by the owner:

- astrion.us ends its headlines with periods. Pages here still follow the no-closing-period rule above, because the owner repeated it the same day.
- Figures and lines on astrion.us change. Read the site again before reusing any of them.
- `tests/mission-intelligence.test.mjs` holds these choices in the test "the brand lines, calls to action and figures are the ones astrion.us carries".

## Deploys run the browser specs a change can affect

Goal set by the repository owner on 2026-11-20: small, single-page changes reach the live site faster, without weakening the safety gate for shared code. For that work the owner also said not to skip, disable or quarantine tests, and to keep the `production-smoke` job as it is.

How the deploy works since that day. A session built this to meet the goal, and the owner did not dictate the details:

- `npm run test:browser:select` lists the browser specs that cover the work on a branch and prints the command that runs them. Those are the specs to run before merging.
- The deploy makes the same choice for each push, and its summary page says which specs ran and why. A change to a shared file (`assets/`, `scripts/`, `package.json`, the workflows, `apps.html` and others) runs every spec.
- A new page, folder or spec needs a rule in the map at the top of `scripts/select-browser-tests.mjs`. `tests/browser-test-selection.test.mjs` fails until it has one.
- The "Full browser suite" workflow runs every spec each night. After it fails, the next deploy runs every spec and names that failure as the reason. Fix or report the failing spec as part of the work in hand.
- README.md, "How it's deployed", has the full rules.

## The Astrion scroll sites share one engine

`mission-intelligence/` and `mission-engineering/` are the same kind of site. The repository owner asked on 2026-11-20 for the second to be "exactly the same type of site" as the first: same globe, same actions, same scrolling, Astrion brand.

How that is kept true. A session built this, and the owner did not dictate the details:

- Both folders ship the same `app.js`. Their `styles.css` files differ only in the block marked `page:fit` at the end, which holds the fallback sizes for that page's fitted headlines.
- `tests/astrion-scroll-engine.test.mjs` fails when the two copies drift apart. Change the engine in one folder, copy it to the other, and keep each page's own `page:fit` block.
- The script finds its sections by class (`.statement`, `.loop`, `.agents`, `.domains`, `.rule`, `.proof`, `.contact`), so each page names its own chapter ids.
- When a fitted headline's words change, measure the new sizes and update that page's `page:fit` block. The browser tests fail without script if the fallback sizes no longer fit.

## The Twin white paper site leaves out leadership-only details

`mission-engineering/` presents the Twin white paper of October 2026. The paper was prepared for Astrion leadership, and the site is on a public address.

Interpretation, not stated by the owner: the site says what the paper says about the idea, the design and the current state, and leaves out what was written for leadership only. That is cost and the day rate, staffing and hardware asks, the schedule, named internal programs, named competitors, the author's name, and the internal wiki pointer. The test "the white paper's leadership-only details are not published" in `tests/mission-engineering.test.mjs` holds that line. Add any of them only when the owner asks for it by name.

## The Mission Engineering page names Astrion alone

Standing instruction from the repository owner, given 2026-11-20 while building out `mission-engineering/`: do not use any other company names, the page is only for Astrion, and do not say "concept".

Interpretation, not stated by the owner:

- No company other than Astrion is named on the page, on its credits page or in its README section. Notes on other companies stay out of the repository, tests and commit messages included.
- The word "concept" is not used on the page or the credits page. The chapter "Where Twin stands" still tells apart what is built today and what comes next, in plain words.
- The reference scenes in "The real world" are cut from footage that two United States government agencies release for reuse, and both ask to be credited. They are named only on `mission-engineering/credits.html`, which the page links to as "Footage credits".
- The page's words now come from three places: the white paper, astrion.us, and the owner's direction on mission data given the same day. The leadership-only details above stay out, data rights among them.
- The test "the page names Astrion alone and never calls the work a concept" in `tests/mission-engineering.test.mjs` holds these lines.

## When the deploy job fails after its tests pass

Seen on 2026-11-20 in deploy run 44766481574: the publish step asked for the site upload 0.3 seconds after its own job made it, was told there was none, and the re-run then failed on two uploads with one name. The task that fixed it the same day set the outline, and a session chose the layout: `build` uploads the site as `github-pages-<attempt>`, and `deploy` only publishes the upload `build` names. When `deploy` fails now, use "Re-run failed jobs" on the newest run. It publishes the earlier attempt's upload, which GitHub keeps for one day, and after that "Re-run all jobs" builds again. A manual run and any edit to `.github/workflows/pages.yml` redeploy the Supabase backend, and so does "Re-run all jobs" on a run that redeployed it: ask the owner before a manual run, and weigh the redeploy before editing the workflow. `tests/pages-deploy.test.mjs` holds the layout, and README.md, "Running a failed deploy again", has the rules.

## The weekly Defense AI Brief also ships an HTML edition

Standing instruction from the repository owner, given 2026-11-24 after the first brief was delivered: also create an HTML document of the brief in the same Google Drive folder every week, with the `shane-turner-branding` skill. The owner asked the same day for the instruction to be recorded here.

How it fits: a scheduled routine runs in this repository's environment each week and saves the brief to the owner's Drive folder "Defense AI Brief". The routine's stored prompt sets the window, the sources, the sections and the inclusion rules. This section adds one deliverable and changes nothing else. Where the two differ, the stored prompt wins.

Interpretation, not stated by the owner:

- The file is "Defense AI Brief YYYY-MM-DD.html", named like that week's Google Doc with the window's Monday date. It is uploaded as HTML and is not converted to a Google Doc.
- It carries the same five sections, wording and links as the Google Doc. Both are built from one content file, so they cannot drift apart.
- The skill is loaded on every run and its rules win over this note. The first run used the skill's default palette, its web typefaces and its white badge file, unchanged, on the dark masthead.
- The Drive folder holds the routine's own notes and tools. "Ledger: standing instructions" says how the first run built the page and what it learned. "Routine tools" holds the builders for the page and the Google Doc. Read the first before each run.
- Nothing from a brief is committed here. This repository is public, and the brief, its sources and the names in it stay in Drive.

## The Proposal War Room follows the Astrion 2026 brand skills

Standing instruction from the repository owner, given 2026-11-26 with the build specification for `proposal-war-room/`: two skills govern every screen, export and line of copy. `astrion-brand-2026` is the only brand authority. `astrion-icons` is the only icon source, for glyph geometry and icon choice only. No other brand, theme or style skill is loaded or applied, and no component library theme or second icon set is used.

What the owner set out that day:

- Where the two skills disagree, `astrion-brand-2026` wins. The ink table in `astrion-icons` lists values the 2026 kit retired, and that skill's pointer to `astrion-brand-official-2026` is ignored. Icons draw in `currentColor` and take the 2026 tokens.
- Astrion has no status colors, so the app uses none: no red, amber or green, and nothing tinted pink, red or gold for the color teams. Every status is a word plus an icon.
- One Ion element in each screen region: the top alert, the Gantt today marker, the next-milestone countdown, or that region's primary button. A volume over its page limit raises the alert, and on the dashboard that alert is the only Ion element.
- Table text is 8 to 10 pt, set in pt. No title or header ends in a period. No em dashes, exclamation points or hype words in the copy.
- Icons stay inside the app, with none in exports or the status email, and Settings says "Icons: provisional Astrion set".
- The Anthropic key never appears in browser code. Claude is called from a server-side route.

Interpretation, not stated by the owner:

- The owner left both platform options in the specification. The session built the Claude Code option here: React, Vite and TypeScript, this repository's Supabase project for storage and sign-in, and the Edge Function `proposal-assist` as the server-side route.
- The build is committed in `proposal-war-room/dist/` because the deploy copies folders and runs no build. After any change under `proposal-war-room/`, run `npm run build` there and commit `dist/`. The test "the build in dist/ was made from the sources beside it" fails otherwise.
- The app also works with no account, on the device alone, with the two Claude features off. Sign-in follows the tracker: accounts are issued by the owner, and there is no public sign-up.
- The kit's tokens are OKLCH values. The build must not add hex fallbacks for them, because the tool's rounding is not the kit's. `cssTarget` in `vite.config.ts` holds that.
- The parser prompt was tried against Claude on the specification's sample excerpt, and the reply is recorded in `proposal-war-room/fixtures/`. Tests use that recording. Change the prompt in `supabase/functions/proposal-assist/contract.mjs` only with a new trial and a new recording.
- `tests/proposal-war-room-brand.test.mjs` holds the brand rules in the sources, and `tests/browser/proposal-war-room.spec.mjs` reads them from computed styles on every screen in both themes.
- The site is on a public address. The app says so where text is entered: released solicitation text and planning data only.

## SPG-EPGR uses the Classic style, not the Astrion brand

Standing instruction from the repository owner, given 2026-12-02 while reviewing `spg-epgr.html`: use the Classic colors and do not worry about the Astrion brand for this app.

Interpretation, not stated by the owner:

- Classic is the app's only style: system font, white cards on a light gray page, a blue accent, rounded fields, and green, amber and red status labels that keep their words and icons. The owner had the Display switch and the two Astrion styles removed the same day.
- The repository-wide rule that titles and subtitles take no closing period still applies here.
- Every name, program and figure in the demo is made up, and the page says so. It is on a public address.

## SPG-EPGR reports on the topics of the slide deck, and keeps SBAR

Standing instruction from the repository owner, given 2026-12-02 after sending the weekly deck: revamp the app to just report on the topics in the slide deck template, and keep the SBAR for anything a user wants to put in for a decision. The owner approved the rebuild the same day with real unit names and made-up leads and content.

Interpretation, not stated by the owner:

- The app holds the deck's three sets of topic rows and its three-level stoplight (On Plan, Mitigate, Critical Action Needed). Each row takes progress and metrics and actions with an owner and a due date, and each unit has a help needed box. Topics the deck does not have stay out.
- The deck is marked company proprietary and this repository is public. Only the template's headings, the unit names, the three section names and the review's name come from the deck. No lead, pursuit, customer, partner, tool, figure or line of progress from a real deck goes into the page, the tests, the README or a commit message. Made-up content must not mirror a real line with the names changed.
- Units keep their real names but carry made-up leads, and no unit is shown with an acting lead or a lead shared with another unit, because the real ones say who is acting where.
- Mission areas and accounts can count the same opportunity, so the scorecard totals each kind apart and never adds them together.
- `tests/spg-epgr.test.mjs` holds the template in "the template is the deck's" and the leads in "every lead in the demo is made up".

## SPG-EPGR tables never need sideways scrolling

Standing instruction from the repository owner, given 2026-12-02 with a screenshot of a table cut off at the edge of its card: people should not have to scroll to view this.

Interpretation, not stated by the owner:

- It covers every table and form on `spg-epgr.html` at every screen width, not only the table in the screenshot.
- On a desktop (1280 px and wider) every table fits its card and stays a table. Headings wrap, and a layout too wide to fit is rebuilt, as the must wins editor was into rows of labeled fields.
- On a narrower screen `fitTables()` turns a table too wide for its card into stacked rows, each value beside the heading of its column. Call it after anything that draws a table.
- The browser spec holds this in the two "no table needs sideways scrolling" tests, which measure every table at eight widths from 1920 to 320 px. A new table or a new column has to pass them.
- Fonts differ by machine. The first deploy of this change failed (run 46914882341) because two summary tables fit their column by 4 px in the session's font and stacked in the deploy runner's wider one. So the summary's side column drops below the main one unless both have room, and the second of the two tests spaces the text out to the width of a font wider than any common system font. A pass on one machine then predicts a pass on another. Before merging a layout change here, run the spec once more with `--font-sans` set to the widest font the machine has.
- In a stacked table each cell's content sits in one `.cell-box` beside its heading, and nothing in it can be wider than the cell: status labels wrap, long words break and fields shrink.

## SPG-EPGR's How to screen is kept current

The repository owner asked on 2026-12-02, after two layout changes that left the How to screen as it was: "Did you update the how to?" It had not been updated.

Interpretation, not stated by the owner:

- A change to what a screen of `spg-epgr.html` shows or asks for updates the How to screen in the same change, and the report on that change says whether the How to needed one.
- The How to covers every screen in the menu and names buttons as the screens label them. The browser test "the How to screen walks a lead and a leader through the app" holds both.

## SPG-EPGR's walkthrough is drawn from the app itself and has no sound

Standing instruction from the repository owner, given 2026-12-02: in the How to section, make a detailed step-by-step motion presentation with screenshots on how to use the application, and do not include sound.

Interpretation, not stated by the owner:

- The pictures are not image files. The stage shows `spg-epgr.html?tour=1` in a frame and plays each step on it, so a picture cannot fall behind the screen it shows. The owner had asked the same day whether the How to was up to date, and image files would need retaking after every change. If the owner asks for image files or a video file by name, make them as well.
- In that frame the page starts from fresh demo data, saves nothing and reads none of the visitor's entries. `TOUR` guards the two storage calls.
- The steps are `TOUR_STEPS`, in the order a week runs, and they build on one another: the entry written in the first part is the one the summary and the deck show. A step shown out of order starts from fresh data and applies the steps before it without motion. Everything a step types is made up, under the same rule as the rest of the demo.
- A step whose target is no longer on the screen stops the walkthrough with an error, and the browser test "the walkthrough on the How to screen plays every step on the app itself, with no sound" fails. A change to a screen updates its steps in the same change.
- No audio or video element, no audio interface and no media file. `tests/spg-epgr.test.mjs` holds that.
- With motion turned off in the visitor's system settings each step is a cut. Nothing plays until the visitor selects Play or a step.

## The Model Review Workbench is a demo with made-up content and recorded replies

Request from the repository owner, given 2026-12-07: build the demo here with a made-up counter-UAS model. It followed
a conversation about how a language model can be used on model-based systems engineering, where the owner had asked for
a plan with no pilot program and no roadmap.

Interpretation, not stated by the owner:

- `mbse-workbench.html` is one self-contained file, like SPG-EPGR, so the deploy copies it with no workflow change. It
  is not listed in the Application Library.
- The site is public. The system, the site, the requirements and every figure are made up, and the page says so. No
  real program, product or performance value goes into the page, the tests, the README or a commit message.
- The page calls no language model. The four replies were recorded once from Claude in a session, given the prompts the
  page builds, and are stored as written. Do not edit a recorded reply. Change a prompt, the model or the document only
  with a new recording: the test "each recorded reply answers the prompt the page builds today" fails otherwise.
- Wrong proposals that test the checks and the reviewer are kept apart in the `seeded-faults` block and are marked on
  the page as planted by the demo. They are never mixed into a recording.
- The answer key was written before the replies were recorded. Do not change it to fit a reply.
- The page describes each part as working, recorded, not built or left out. Keep that table true when a part changes.
- No owner instruction covers its look. The session chose a plain style close to SPG-EPGR's Classic, not the Astrion
  brand. The rule that titles and subtitles take no closing period applies, and the browser spec holds it on every
  screen.

## The Model Review Workbench shows its name and a version number at the top

Standing instruction from the repository owner, given 2026-12-07 after the demo was deployed: add the name of the app
to the top of the demo, and a version number.

Interpretation, not stated by the owner:

- The name was already in the top bar in small type. It is now the largest text in the bar, and "Version" with the
  number sits beside it on every screen. The How it works screen repeats both.
- The owner gave no number. The first deployed build is 0.1.0, as a demo that is not a release. `NAME` and `VERSION` in
  the script block `mbse-workbench-core` are the one place both are set.
- Raise the version in the same change as anything that alters what the demo does or shows: the last number for a
  fix or wording, the middle one for a new screen, rule, check or recording.

## The Model Review Workbench uses Twin's vocabulary

Standing instruction from the repository owner, given 2026-12-07 after the workbench was mapped to the Twin white
paper: use Twin's vocabulary in the workbench.

Interpretation, not stated by the owner:

- The words are the ones the public Twin page in `mission-engineering/` uses: gate, certificate, fingerprint, ledger,
  false rejects and escapes. Nothing from the leadership version of the paper is used.
- The gate is the checks in code followed by a person. "Stopped at the gate" replaces "Refused by code". An accepted
  item carries a certificate, and reopening or rejecting it withdraws the certificate. The review log is the review
  ledger. The Evaluation screen reports false rejects and escapes, judged against the answer key.
- The page does not name Twin. Everything on it is made up, and naming a real Astrion product there would break the
  rule above. The README and this file say where the words come from.
- The workbench has no physical or doctrinal check and does not claim one. Twin's rule ends with physics. The
  workbench's ends with a person.
- Only the screens, the logic and the tests changed. The prompts and the recorded replies are as they were, so no new
  recording was needed. The version went to 0.2.0 because certificates and the gate's two numbers are new.
- The How it works screen defines the six words, and the browser spec holds that list.
