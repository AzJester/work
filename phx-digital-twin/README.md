# PHX Sky Harbor digital twin

Browser-based 3D twin of Phoenix Sky Harbor International (KPHX), modeled on the Unreal-style airport flyover with floating ADS-B tags. Real aerial photography, real airfield geometry, live aircraft.

- **Public page:** `https://azjester.github.io/work/phx-digital-twin/` (live ADS-B capable).
- **claude.ai artifact preview:** same scene with simulated traffic only. The artifact sandbox blocks all outside data calls.
- **Local:** serve the repo root with any static server and open `/phx-digital-twin/`.

Unofficial visualization. Not for navigation or operational use.

## Start here

The flyover opens south of Terminal 4. Pause it to inspect the scene or drag to orbit. **Go to** moves the camera to the whole airport, a terminal, a mapped passenger gate or a runway threshold. Inspect the [Southwest concourse](https://azjester.github.io/work/phx-digital-twin/?view=southwest) or the [control tower exterior](https://azjester.github.io/work/phx-digital-twin/?view=tower). The Tower camera looks out from the cab. The **Scene** drawer contains weather, tag density, replay, the 2D plan, simulation controls, rendering options and source credits.

**Match Clock** is the default. The sun follows the displayed Phoenix date and time, including darkness overnight. Midday, Afternoon, Twilight and Night affect lighting only. Explicit links can use `?light=noon`, `?light=gold`, `?light=dusk` or `?light=night`. Omit the parameter or use `?light=local` for Match Clock. Moving the simulation time slider restores Match Clock. **Now** resets to Phoenix time and 1× speed. Switching back to 1× alone retains the selected time.

The page tries live ADS-B first. Use [Gate E9 in simulation](https://azjester.github.io/work/phx-digital-twin/?traffic=sim&view=gates) to explore without the aircraft feed. Simulated flights and live reports never share a fleet. Open **Traffic** or press `/` to search by flight, operator, gate, registration, type or ICAO address. Select a category to filter, change sorting or choose Clear to reset. Select a row to locate an aircraft. Use Follow to move with it, Center for a one-time move or Chase for a view from behind. On small screens, More reveals the full readout.

**Scene → Replay** keeps up to 300 snapshots sampled every two seconds in tab memory. Step through a frozen selection, play at 4× the recording speed or isolate a callsign. Playback interpolates between matching, usable tracks. Use Back and Next for the exact recorded samples. Latest refreshes the timeline. The 3D scene continues running. Browser throttling and simulation speed affect the time covered. Every snapshot retains the displayed source, Phoenix date, local time and UTC time.

## Camera and aircraft motion

Drag or scroll to take over during a move. Direct links open at the requested view. With reduced motion enabled in your system settings, the flyover starts paused and navigation moves directly to its destination. The tower cab opens immediately to avoid passing through the building.

The flyover balances distance traveled with the amount the camera turns. Chase eases around heading changes, including turns through north. Simulated aircraft ease into taxi turns, flare on final approach and settle onto the nose gear. Live corrections blend the displayed position and velocity without changing the source report. Large position jumps, lost tracks and surface contacts can still produce abrupt changes.

The viewer limits terrain drawing to visible sections. When sustained rendering load slows the browser, it can lower the 3D drawing resolution and cap desktop shadows at 2048 pixels. Text and controls stay at screen resolution. The 3D resolution recovers gradually when performance improves. Frame rate depends on the device.

## June 2025 photography and architecture

The airport, streaming tiles, 2D plan and metro area use one June 7, 2025 USDA NAIP survey. The six [Planetary Computer NAIP](https://planetarycomputer.microsoft.com/dataset/naip) quarter quads have 60 cm ground sampling. This is newer but coarser than the previous 30 cm photography. The [acquisition report](tools/imagery_report.json) records the exact source URLs, acquisition date, pixel spacing and checksums for all 44 generated assets.

- Terminal 3 and Terminal 4 retain the Overture footprints. The viewer adds recessed window bays, shade fins, service doors, skylights and rooftop equipment. The designs reference [DWL’s Terminal 3 modernization](https://www.dwlarchitects.com/portfolio/phxt3-mod/) and [SmithGroup’s Southwest concourse](https://smithgroup.com/projects/phoenix-sky-harbor-international-airport-terminal-4-southwest-concourse).
- Eight fixed boarding bridges along the Southwest concourse follow the photography. They have no simulated assignments. The existing moving bridges extend for parked simulated aircraft. Service vehicles, lead-ins and light pools are illustrative.
- The [tower structure](https://www.schuff.com/project/phoenix-sky-harbor-air-traffic-control-tower/) has a 300 ft cab floor and a 326 ft roof. The camera sits at eye level above the floor. The facade, rooftop fixtures, podium and garage details are modeled estimates.
- The normal 3D view reconstructs pavement at stands and under selected aircraft photographed in transit. It can leave artifacts or cover small details. Use `?archive=1` for the unpatched airfield surface or `?plan=1` to inspect the photograph from above. Use `?vector=1` for painted pavement. These switches do not change the stored images.

## Sources and limits

- The default weather mode reads [KPHX station observations](https://api.weather.gov/stations/KPHX/observations/latest) every five minutes, accepting observations up to 90 minutes old. It approximates visibility, sky coverage from the most extensive reported cloud layer, and wet surfaces. The rendered clouds are procedural. Presets are visual scenarios. In live mode the socks use station wind when available. Simulated socks follow synthetic flow.
- Use `?eco=1` to limit resolution, tile count and geometry details or `?plan=1` for the [interactive 2D airport plan](https://azjester.github.io/work/phx-digital-twin/?plan=1) with pan, zoom, location search by menu and no moving traffic. The 2D plan also starts if the 3D module cannot initialize. Imagery and quality switches reload the page and reset replay.
- The displayed airport reference is 1,135 ft MSL per the [FAA KPHX chart](https://aeronav.faa.gov/d-tpp/2612/00322RY25R.PDF). The source files retain the original reference. When loading terrain, the renderer corrects its datum away from the flattened apron and blends the correction across the original 500 m transition. AGL uses modeled terrain relief. Pavement remains planar and the absolute vertical alignment has not been surveyed.
- Recent means a report up to two seconds old. Predicted positions use a four-second bounded turn model followed by straight-line motion. Stale begins after six seconds on the surface or 15 seconds airborne. Tracks expire at 60 seconds including during feed outages. Ages include relay cache delay when timestamped, but depend on clock agreement and upstream timestamps. The colors describe age, not measured accuracy.
- Gate proximity uses distance, heading and competing stands. Flow estimates expire after three minutes without new approach evidence. Runway labels require two fresh reports near a unique threshold axis, classify arrival and departure independently, and expire after three minutes. They do not represent clearances or runway availability.

See the [application review and verification steps](REVIEW.md). Run `node --test tests/phx-*.test.mjs` from the repository root for the PHX checks.

## What is real and what is simulated

| Layer | Source | Fidelity |
|---|---|---|
| Airfield photography | USDA NAIP, June 7, 2025, via Microsoft Planetary Computer | 60 cm source. Tiles sampled at 0.575 m, desktop overview at 0.86 m, mobile at 1.29 m per pixel |
| Metro photography | Same NAIP flight | 3 m per pixel over a 12.3 km square |
| Regional imagery | Copernicus Sentinel-2 L2A, June 2025, 10 m | 30 x 30 km, toned to match the aerial photos |
| Terrain | AWS Terrain Tiles (SRTM/USGS 3DEP) | 60 m inner grid, 120 km outer ring |
| Buildings | Overture Maps 2026-10 (OSM footprints, USGS lidar heights) | 3,900 extrusions with aerial roof textures, modeled terminal facades, tower, garage decks and rooftop features |
| Runway and taxiway lights, PAPIs, gates, taxi routing graph | X-Plane Scenery Gateway data for KPHX (via FlightGear, GPL) | Scenery positions, not independently surveyed |
| PHX Sky Train | Overture transportation segments | Real alignment, estimated heights |
| Aircraft, **Live ADS-B** mode | Community receivers through the relay | Reported positions and identities, dead-reckoned between requests with a 2 s polling delay. See limits |
| Aircraft, **Simulated** mode | Rules-based simulator in `app.js` | Plausible, not observed |
| Aircraft 3D models | Procedural, operator-inspired colors, text and tail patterns | Dimensions by model class, with illustrative markings and no tail-specific artwork |

The Scene menu filters the list and tags by flight, airline, registration or type. The Taxiway U link opens the official project page. The model contains no verified current construction geometry.

When the photo files are missing the page falls back to a painted airfield built from the X-Plane pavement polygons and markings.

## Live ADS-B

The page checks live ADS-B as the imagery loads. After three additional seconds it can show clearly labeled simulation while waiting for a response. Relay requests time out after 12 seconds. An explicit simulation selection cancels the switch to live. A late response replaces the simulated fleet completely before displaying the live tracks. In live mode the traffic simulator is off, speed and the time slider are locked to now, and runway flow is inferred from landing traffic.

**Data path.** Public ADS-B APIs send no CORS headers, so a browser cannot call them. `supabase/functions/adsb-relay` fetches one fixed area (40 NM around KPHX) server-side, trims the payload and returns it to the Pages origin. No secrets, no request parameters, 2 s cache. It tries `adsb.lol` then `adsb.fi` and keeps using whichever answered.

**What the feeds actually did** (probe from a GitHub-hosted runner, 2026-11-11):

| Feed | Result | Terms |
|---|---|---|
| adsb.lol | No answer (connection failed) | Open data (ODbL); has said an API key from feeders may become required |
| airplanes.live | 403, access by arrangement | Non-commercial |
| adsb.fi | 221 aircraft, 219 accepted by the parser, 65 on the ground, 43 within 6 km of the field | Personal, non-commercial use; 1 request per second; credit with a link (the page does this) |

So today the live traffic most likely comes from adsb.fi. That is fine for a personal demo and not for company or commercial use. For that, use a contracted feed, your own receiver, or FAA SWIM (STDDS/SMES carries ASDE-X surface tracks, which is what a real surface twin needs). Restrict the relay with the Supabase secret `ADSB_RELAY_UPSTREAMS` (for example `adsb.lol`); other settings are `ADSB_RELAY_ALLOWED_ORIGINS`, `ADSB_RELAY_CACHE_MS`, `ADSB_RELAY_TIMEOUT_MS`.

**Other feeds.** Append `?feed=<url>` to use any endpoint that returns readsb/tar1090 JSON (`{"ac":[...]}` or a receiver's `aircraft.json`) and allows the page's origin.

**How reports become aircraft** (`adsb.js`, covered by tests):
- Position: WGS84 to the twin's grid with the same transverse Mercator as the airfield data (checked against runway ends to 6 cm).
- Altitude: geometric altitude when present, corrected by the local geoid; otherwise pressure altitude plus a correction estimated each poll from aircraft reporting both. `alt_baro: "ground"` pins the aircraft to the surface.
- Heading: track in the air; reported true heading on the ground.
- Model: ICAO type designator mapped to one of 37 procedural models, falling back to emitter category.
- Dropped: TIS-B tracks without an ICAO address and surface vehicles.

**Limits.**
- Aircraft with transponders off (most aircraft parked at gates) do not appear. Aircraft in the photography were recorded on June 7, 2025.
- Surface coverage depends on which volunteer receivers can see the airfield.
- ADS-B carries no origin, destination or gate. The nearest stand shown for a stopped aircraft is an inference.
- Free community feeds have no SLA.

## Graphics limits

Most ground detail comes from photography, so it looks right from above and flat from low angles: there is no 3D photogrammetry. Buildings are extruded footprints. More precise geometry requires additional data such as surveyed elevations or registered architectural meshes.

## Controls

Use the compass to face north. Drag to orbit, right-drag to pan, and scroll or pinch to zoom. Zoom buttons and the + and − keys also work. In the tower cab the zoom controls narrow or widen the field of view. The frame button or H resets the view to the entire airport. Press C for Cinema and Escape to exit or dismiss a panel. Press / to find a flight and Enter to inspect the first match. Shortcuts stay out of text fields and menus.

## Files

- `data/runtime/motion.js` handles camera motion, train stops and the frame budget. `aircraft-motion.js` handles flight attitude and simulated turns. `live-motion.js` reconciles successive live observations.
- `data/runtime/clock.js` computes solar angles, Phoenix time and presets. `traffic.js` manages aircraft filters and the traffic list. `overview.js` and `replay.js` share the same north-up projection.

- `phx-twin.html`: the page as published to claude.ai artifacts. Edit this.
- `index.html`: standalone build for static hosting. Generated by `node phx-digital-twin/tools/build_index.mjs`; a test fails if it is stale.
- `app.js`: renderer, simulator, live-feed client. `adsb.js`: pure ADS-B helpers shared with the tests.
- `data/`: `photo_tiles/` (40 tiles, approximately 18 MB), `photo_airfield.jpg`, `photo_metro.jpg`, Sentinel-2 base, terrain, buildings, airfield JSON.
- `tools/fetch_imagery.py` reads RGB windows from the six georeferenced files and projects them onto the airport grid. The PHX twin data workflow rebuilds and commits imagery on its branch when the script or config changes. To refresh the acquisition, update the tile list, flight date and ground sampling in `tools/imagery.config.json`, update the date in `data/runtime/imagery.js`, and recheck the reconstruction masks in `data/runtime/apron.js`. Run `python phx-digital-twin/tools/fetch_imagery.py` with the dependencies in the workflow.
- `tools/probe_feeds.mjs`, `tools/check_deployment.mjs`: report what the ADS-B feeds return and whether the deployed page and relay work. Run from Actions: PHX twin data, Run workflow.
- Other `tools/*.py`: preprocessing for airfield, terrain, buildings and taxi graph (Python 3 with numpy, rasterio, shapely, pyproj, pyarrow, fsspec).

## Simulated traffic model

West flow (default): arrivals 25L and 26, departures 25R and 26; east flow mirrors it. Arrivals fly a 3-degree glidepath, exit and taxi to airline-appropriate gates along the painted centerlines; departures push back, hold short, are released first-come-first-served, and crossings get priority between departures. One simulated hour: 58 departures, 45 arrivals, longest hold 7 minutes, no deadlocks.

## Attribution

The USDA National Agriculture Imagery Program supplied the public-domain aerial photography via Microsoft Planetary Computer. Regional imagery: contains modified Copernicus Sentinel data 2025. Terrain: Mapzen/AWS Terrain Tiles. Buildings and rail: Overture Maps Foundation (ODbL for OpenStreetMap-derived features, USGS lidar heights). Airfield data: X-Plane Scenery Gateway contributors (GPL v2+, via FlightGear). Live traffic: adsb.fi and adsb.lol community receivers. Liveries are generic color schemes, not airline artwork.
