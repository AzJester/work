# PHX review follow-up

The application is an unofficial visualization. This log maps the 12 December 2026 independent review to the implementation, repeatable checks and outstanding validation. The numbers below describe synthetic test runs. No airport clearance, legal status or FAA safety determination can be inferred.

## What to try

1. Select **Simulated**, open **Scene**, then **Advanced**, choose **Pause traffic** and **Step 1/30 s**. Pausing the camera is a separate control.
2. In **Review tools**, also under **Advanced**, enter 11573 and restart. The new run starts paused. The scenario link stores flow, seed, start time and speed. Simulator motion uses its own random stream independent of graphics. Sharing a link does not preserve a customized feed, camera trajectory or weather history.
3. Under **Layers & routes**, compare a temporary work zone against the baseline. Change the stand, destination or zone. This is a hypothetical graph comparison and does not modify the simulation or represent a published closure.
4. Open **Replay**. Step by capture, inspect a numbered track or save the filtered JSON file locally. A simulated step takes 1/30 s. A replay sample normally covers two seconds of recording time. A downloaded file has a coverage envelope, frame-level provenance and uncertainty fields when available.
5. Switch to live traffic. Compare each aircraft's timestamp and reported coordinates to its displayed model. With the panels hidden, the status stays visible during a feed outage. Aircraft without trustworthy position ages cannot establish flow.

## Traceability

| Review IDs | Change | Evidence and residual risk |
|---|---|---|
| T01, T04 | Validate and bound altitude consensus, separate raw and displayed data, avoid extrapolation from heading alone | A rejected 70 s row no longer changes the 2,000 ft fixture. The 950 ft raw report stays visible. The offset is a display estimate. |
| T02, T05 | Separate position, provider, relay and receipt time. Carry available quality metadata, deduplicate and require progression before inferring runway activity. | Repeated coordinates without position age do not infer a flow. Positive cases require distinct aircraft. Older unversioned receivers may not provide quality fields. |
| T03, T06 | Limit correction travel by phase and speed. Mark reacquisition, record raw and model data separately, preserve session and track identity and display capture discontinuities. | Stopped 100 m outlier no longer creates high-speed taxi motion. Replay does not bridge segments. Its short local buffer cannot reproduce every report. |
| S01, S02 | Shared runway reservations, conflict checks for taxi and stand movement, missed approaches, hold reasons and queued traffic | See six controlled runs below. The policy is conservative. Queue duration and capacity are not calibrated to observed operations. |
| S03, S04 | Start a new simulation on flow change or return from live. Recreate timers, occupancy and pending arrivals before showing the new flow. | Long-run mode transition produced new departures within 600 simulated seconds. There is no simulated controller-led direction change. |
| S05, N01 | Seeded traffic, pause, step, restart, share link, fixed physics steps and bounded catch-up with visible timing status | Timing tests cover 5–144 Hz at 1×, 4× and 12×. After an extreme stall the model reports skipped time rather than processing an unbounded backlog. |
| A01 | Use directed source constraints in the graph, carry active-zone references and guard against shortcuts | The 97 stands × 6 ends × 2 directions produced zero tested S/T reversals. Verify against approved current routes before treating the graph as authoritative. |
| A02, A03 | Apply the same profile to pavement and wheel contact. Suppress unsupported centerline lights and identify unknown records. | The seven elevation checkpoints match the rendered mesh numerically within 0.02 m. This is an interpolation check, not survey precision. See [source, procedure and limits](tools/AIRFIELD.md). |
| A04, A05 | Separate duplicate B14 anchors, place D11–D18 from the June 2025 photograph and mapped gate doors, and date the imagery, building, geometry and change layers | Authoritative stand centers, heights and jet bridge surveys are outstanding. Neither a duplicate marker nor a decorative bridge proves a current usable gate. |
| A06, A07 | Distinguish observed and modeled weather. Join guideways, provide six estimated station stops per route and label train animation. | Verify station centers and service timing with an operator before making timetable or movement claims. |
| E01, E02 | Local Three.js, optional imagery and replay, bounded startup, explicit Retry and plan fallback | Exercise absent plan, missing geometry, missing or slow photography and missing primary engine. |
| E03 | Add PHX browser coverage, a rendered scene check and public asset checks | The deployment checker compares file contents, including core geometry and overview imagery. An unavailable external aircraft provider is reported separately. |
| E04, E05, E06, E07 | Scope the shared worker, retry tiles, signal graphics interruption, keep the data clock running while replay suppresses background drawing | Browser checks include uncached offline navigation, graphics loss/restore and renderer call counts. Physical devices and sustained memory use still need profiling. |
| U01, U02 | Show feed health with the panels hidden and preserve Follow across search and cancel | Simulated delay, outage, recovery, selection and compact layout checks in Chromium. |
| U03, U04, U05 | Manage focus, provide result navigation, native zoom, a camera pad, shortcut settings and focus return | Test keyboard, synthesized click and compact touch interaction. Physical assistive technology and formal conformance review remain outstanding. |
| N02 | Export selected frames with a version, time basis, status, quality, coverage, gaps and basic data checks | Use the evaluation protocol below before interpreting residuals. Known providers are named, custom endpoints and callsigns are omitted. Location history can still identify flights. |
| N03 | Version module and core data requests together. Display the release ID, frame rate, imagery errors, source and effective speed. | Check version transitions and offline recovery. Health is local to the browser. No new tracking service is enabled. |
| N04 | Dated layer inventory, in-memory comparison and explicit hypothetical work-zone overlay | No current restriction feed or Taxiway U commissioning assertion. Use an approved baseline with owner review for a real project. |

## Evaluation protocol

A reviewer should name the decision and the permitted data use, identify the reference dataset and time basis, and agree on tolerances with the data owner before evaluating. Record the app build, source revision, layer dates, seed, direction, weather mode, speed, device, browser, device load and expected outcomes. Retain the JSON and evidence of the actual test only for the authorized review period. Do not publish track histories without appropriate permission. Sampling cuts off at 2,800 m east or west and 1,550 m north or south of the model datum.

For an accuracy comparison, align individual observed fixes to an authorized reference in the same coordinate and vertical datum. Report counts of missing, stale and estimated values, timestamp offsets, per-axis residuals, percentiles and worst cases. Keep model interpolation errors separate from source measurement errors. The built-in JSON summary is a recording integrity check. It cannot infer ground truth. If the reference or tolerances are missing, record that accuracy is unverified. Evaluate each hazard and open exception with the responsible engineering authority before changing intended use.

## Release and recovery

Run from the repository root.

```sh
node phx-digital-twin/tools/build_index.mjs
npm test
npx playwright test tests/browser/phx-*.spec.mjs tests/browser/offline-routing.spec.mjs --grep-invert @production --workers 1
```

After publishing, run `node phx-digital-twin/tools/check_deployment.mjs` and confirm the build shown under Review tools matches the generated phx-build metadata. Monitor source age, repeated tile errors, startup failure, context restarts and effective rate. If a regression reaches production, revert the release as a unit, rebuild and rerun the deployment checks. Do not mix individual runtime modules with an older core. For provider failures, keep the degraded label or use explicitly simulated traffic. No feed service level is assumed.

## Simulation evidence


The simulator ran in local Chromium with SwiftShader in a 640 × 360 viewport using the working source, generated HTML and local Three.js, vector imagery mode and low quality. Rendering was suppressed while simStep advanced 108,000 steps of 1/30 s per trial after the 180 s population warmup. The original 11573 case now seeds a dedicated traffic generator, so the flights no longer depend on Three.js using randomness. Counts exclude warmup. This is a scenario comparison rather than an attempt to reproduce a former callsign sequence.

| Seed | Flow | Departures | Landings | Missed approaches | Slot retries | Longest observed stop (s) | Disk overlaps | Multiple runway claims | Shared runway center counts |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 11573 | east | 35 | 22 | 5 | 44 | 924 | 0 | 0 | 0 |
| 11573 | west | 46 | 27 | 0 | 59 | 426 | 0 | 0 | 0 |
| 42 | east | 39 | 31 | 2 | 32 | 804 | 0 | 0 | 0 |
| 42 | west | 46 | 30 | 1 | 52 | 533 | 0 | 0 | 0 |
| 70031 | east | 31 | 25 | 2 | 20 | 1252 | 0 | 0 | 0 |
| 70031 | west | 35 | 28 | 2 | 32 | 571 | 0 | 0 | 0 |

Collision proxy was distance between zero-altitude aircraft centers less than the sum of max(length, span)/2, for each pair with at least one in an active phase. This is a conservative horizontal footprint, not 3D mesh or regulatory separation verification. Shared runway counts compare modeled centers to runway rectangles. Stops are observed continuous intervals where an active aircraft stayed below 0.1 m/s. Longer queues are intentionally retained if a conflict would otherwise result. The traffic model does not claim PHX schedule or capacity accuracy.

After switching West to East and advancing 270 s all active assignments still matched East. Repeating each flow matched the original state, disregarding unique IDs. A simulated 1,800 s West session followed by a mock live snapshot, switching the inferred flow and returning to simulated traffic also restored the original state. After another 600 simulated seconds, the scenario recorded 5 takeoffs.

39 selected unit tests passed including nine new simulation-specific tests covering runway locks, approach timing, independent startup state, head-on, crossing and following movements, pushback, stands, opposing lineups and contiguous zones. Separate clock tests cover 1×, 4× and 12×. The full-hour replays ran on the shared physics step rather than measuring actual graphics frame rates at those speeds.
