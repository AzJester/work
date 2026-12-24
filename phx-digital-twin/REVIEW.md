# Phoenix Sky Harbor application review

December 12, 2026

This review covers the public PHX viewer, its aircraft relay, the local simulation, the 2D fallback and the static deployment. The main usability problem was determining which parts of a scene represented the current airport. A daytime preset could appear beside a night clock. Simulated activity and inferred runway use needed clearer boundaries. The first priority was to make time, source and uncertainty visible while keeping the aircraft in view.

## Findings and changes

| Area | What could go wrong | What changed |
| --- | --- | --- |
| Time and light | An afternoon sun could appear during the Phoenix night. Changing simulation speed could jump back to wall time. | Match Clock opens by default. Solar angles use the Phoenix date and the actual instant. Presets affect lighting only. Now restores local time, Match Clock and 1×. |
| Traffic discovery | Totals included parked aircraft omitted from the list. Finding a flight required opening another panel. | Traffic uses one fleet for the total, categories, search and sorted results. Parked and stopped aircraft appear. A gate query such as E9 matches the stand code. |
| Report quality | Absent speeds could appear as zero. Upstream and relay delays could understate report age. | The client distinguishes missing measurements, measured zero, uncertain age, delayed data and feed loss. The relay preserves valid provider timestamps. Detail coordinates use the inverse airport projection. |
| Runway activity | A simulated direction could look like observed runway use. | Live runway fields remain blank until qualifying observations arrive. The display identifies inferences and expires old evidence. Simulation controls appear only in simulation. |
| Camera and orientation | An automatic flyover made it hard to stop at a gate or recover orientation. | Pause the flyover, jump to terminals, gates or runway ends, face north or return to the whole airport. The flyover starts paused when the browser requests reduced motion. |
| Phone use | Panels and zoom controls could cover each other or the selected aircraft. | Narrow windows use a compact flight readout, a More control and a camera offset around the sheet. Short landscape layouts rearrange the controls. |
| Replay | It was difficult to isolate an aircraft or distinguish a past frame from the current scene. | A frozen timeline shows source, Phoenix and UTC times, frame number, status colors, callsign filtering and step controls. Latest refreshes the timeline. |
| Fallback and accessibility | A static overview had limited value when 3D failed. Mouse-only workflows slowed inspection. | The 2D plan supports pan, zoom, keyboard navigation, named locations and, since December 24, live aircraft. Traffic supports keyboard search, native buttons and visible focus. The help drawer lists shortcuts. |
| Performance and delivery | Rebuilding every row repeatedly disturbed focus and did unnecessary work. Runtime modules could be omitted at publication. | The board skips closed-list work and reuses rows by aircraft ID. Deployment checks include the clock and traffic modules. An economy view remains available. |

## Verification

Run `npm test` at the repository root. After editing `phx-twin.html`, regenerate the published entry point with `node phx-digital-twin/tools/build_index.mjs`. Serve the repository over HTTP for the following browser checks.

1. Load the normal page without parameters. Check the Phoenix date, local time, UTC and Match Clock. Select Night during daylight. The time and aircraft source should stay the same.
2. Open `?traffic=sim&view=gates`. Choose 4×, move the time slider, return to 1× and then select Now. Only Now should restore wall time. Check sunrise, afternoon and night.
3. Search for E9, pick At gates and inspect the result. Clear the search, choose All traffic and compare the list length with the number of aircraft in the top strip. Follow, center and chase a moving aircraft. Check the compass and whole-airport reset.
4. Delay the feed response. Verify an explicit simulation choice survives a late reply, then reconnect. Confirm the fleet switches entirely, unknown measurements stay unknown and expired tracks disappear.
5. Open Replay, step backward, select a callsign, refresh with Latest and close. Open `?plan=1`, visit a gate, pan, zoom and reset. Verify that the plan draws live aircraft and says when positions stop. Add `&traffic=sim` and check that it points to the 3D view for simulated aircraft.
6. Repeat selection in a phone viewport and a short landscape viewport. Check the toolbar, More, Escape and keyboard focus. On production, confirm the served modules match the release and verify both traffic modes.

## Remaining limits and priorities

- The June 7, 2025 flight replaces the earlier airfield, plan and metro photography. Its native 60 cm sampling is less detailed than the prior 30 cm flight. The 3D reconstruction also adds building features that the photographs alone cannot show from a low angle. See [sources and model limits](README.md#june-2025-photography-and-architecture).
- The terminal and garage structures are fitted to mapped footprints. The tower uses published cab and roof heights. Smaller facade details, equipment and reconstructed pavement still need surveyed data for dimensional verification.
- The feed depends on community coverage. Some parked aircraft stop transmitting. Stand proximity, local terrain height and runway activity are estimates. The weather display uses a station observation, and the sky is rendered procedurally.
- Session replay samples only the airport area in the current tab. Reloading clears it. Simulation speed and browser throttling affect the interval between simulated events.
- Browser checks used Chromium with software rendering at desktop and phone viewport sizes. Physical-device touch behavior, GPU performance and full assistive-technology conformance still need independent validation.

The viewer is for visualization. Do not use it for navigation or operational decisions.
