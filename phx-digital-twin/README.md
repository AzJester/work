# PHX Sky Harbor digital twin

Browser-based 3D visualization of Phoenix Sky Harbor International (KPHX) with aerial photography, an airport surface model, community aircraft observations and reproducible synthetic traffic.

- **Public page:** `https://azjester.github.io/work/phx-digital-twin/` (live ADS-B capable).
- [Review fixes, acceptance tests and remaining limits](AUDIT.md).
- **Local:** serve the repo root with any static server and open `/phx-digital-twin/`.

Unofficial visualization. Not for navigation or operational use.

## Start here

The flyover opens south of Terminal 4. A click or tap keeps the camera moving. Drag to take manual control. **Go to** moves the camera to the whole airport, a terminal, a mapped passenger gate or a runway threshold. Inspect the [Southwest concourse](https://azjester.github.io/work/phx-digital-twin/?view=southwest) or the [control tower exterior](https://azjester.github.io/work/phx-digital-twin/?view=tower). The Tower camera looks out from the cab. The **Scene** drawer holds tags, place names, the clock and units, weather, replay and the 2D plan. **Advanced** in that drawer holds runway activity, simulation controls, review tools and rendering options. Source credits are under **Data sources and limits**.

**Match Clock** is the default. The sun follows the displayed Phoenix date and time, including darkness overnight. Midday, Afternoon, Twilight and Night affect lighting only. Explicit links can use `?light=noon`, `?light=gold`, `?light=dusk` or `?light=night`. Omit the parameter or use `?light=local` for Match Clock. Moving the simulation time slider restores Match Clock. **Now** resets to Phoenix time and 1× speed. Switching back to 1× alone retains the selected time.

The page tries live ADS-B first. Use [Gate E9 in simulation](https://azjester.github.io/work/phx-digital-twin/?traffic=sim&view=gates) to explore without the aircraft feed. Simulated flights and live reports never share a fleet. When positions stop, the page says when the last one came and offers simulated traffic.

Open **Traffic** or press `/`. The list opens on flights that use Sky Harbor, soonest to land first. **All traffic** adds everything else in range. Search by the flight number printed on a ticket (AA 2053), city, airline, terminal, gate, aircraft, registration or ICAO address. Select a category to filter, change sorting or choose Clear to reset. Pick a row, or click an aircraft in the scene, and the camera follows it. Center is a one-time move and Chase a view from behind. On small screens, More reveals the full readout.

**Copy link** copies the current view and the flight you follow. The address bar holds the same link. While the camera is on its way to a place, both hold that place. The clock, units, tags, place names and economy rendering are remembered on the device and never travel in a link.

**Scene → Replay** keeps up to 300 snapshots in tab memory, sampled every two seconds while the page is visible. Isolate a flight by callsign and track number. Back and Next show recorded samples. At 4×, playback interpolates usable positions within the same track segment. Latest captures the current scene. The main simulation and feed keep running while background drawing stops. Coverage and review export shows session changes and capture gaps. **Save JSON** downloads the current filter locally with position history and time metadata. Handle it as location data even though flight identifiers are omitted.

**Simulated → Scene → Advanced → Pause traffic** freezes aircraft and train progression separately from the camera. Step advances 1/30 second. **Review tools** shows the current build, status and timing. Restart a scenario with its seed, then copy the link to reopen the same traffic choices from the start. The link deliberately omits any custom receiver. An [example paused session](https://azjester.github.io/work/phx-digital-twin/?traffic=sim&seed=11573&paused=1&flow=west) uses the audit seed. Repeatability is specific to a release and does not extend to observed traffic, current weather or camera movement.

**Scene → Layers & routes** lists layer dates and known limits. Compare a candidate departure route with a hypothetical work zone. This comparison never changes actual traffic, the simulator graph or the published baseline.

## Camera and aircraft motion

Choose [Orbit](https://azjester.github.io/work/phx-digital-twin/?camera=orbit) for a continuous 360° view, about two minutes per turn at normal speed. From Flyover, the camera rises to circle the terminals. Choose a place in **Go to** first to circle that location. Scroll or use + and − to zoom during rotation. Drag to take over. The pause and play button beside the active camera controls just the camera, independently of aircraft motion.

Direct links can combine a location and Orbit, for example [Terminal 4](https://azjester.github.io/work/phx-digital-twin/?view=t4&camera=orbit). With reduced motion enabled in your system settings, automatic cameras start paused and navigation moves directly to its destination. The tower cab opens immediately to avoid passing through the building.

The flyover balances distance traveled with the amount the camera turns. Chase eases around heading changes, including turns through north. Simulated aircraft ease into taxi turns, flare on final approach and settle onto the nose gear. Live corrections blend the displayed position and velocity without changing the source report. Large position jumps, lost tracks and surface contacts can still produce abrupt changes.

The viewer skips unseen building groups, uses fewer triangles on distant terrain and reuses shadow maps between updates. Sustained rendering load can lower the 3D resolution and reduce shadow detail. Economy and software rendering skip multisample anti-aliasing. Text and controls stay at screen resolution. The list, the flight card, the clock, the feed status and the address keep refreshing when a picture takes longer than a second, and a camera move then ends after a few pictures. The city lights are made after dark only, in strips, so that the page can answer in between. The 3D resolution recovers gradually when performance improves. Frame rate depends on the device.

## June 2025 photography and architecture

The airport, streaming tiles, 2D plan and metro area use one June 7, 2025 USDA NAIP survey. The six [Planetary Computer NAIP](https://planetarycomputer.microsoft.com/dataset/naip) quarter quads have 60 cm ground sampling. This is newer but coarser than the previous 30 cm photography. The [acquisition report](tools/imagery_report.json) records the exact source URLs, acquisition date, pixel spacing and checksums for all 44 generated assets.

- Terminal 3 and Terminal 4 retain the Overture footprints. The viewer adds recessed window bays, shade fins, service doors, skylights and rooftop equipment. The designs reference [DWL’s Terminal 3 modernization](https://www.dwlarchitects.com/portfolio/phxt3-mod/) and [SmithGroup’s Southwest concourse](https://smithgroup.com/projects/phoenix-sky-harbor-international-airport-terminal-4-southwest-concourse).
- Eight fixed boarding bridges along the Southwest concourse follow the photography. They have no simulated assignments. The existing moving bridges extend for parked simulated aircraft. Service vehicles, lead-ins and light pools are illustrative.
- The [tower structure](https://www.schuff.com/project/phoenix-sky-harbor-air-traffic-control-tower/) has a 300 ft cab floor and a 326 ft roof. The camera sits at eye level above the floor. The facade, rooftop fixtures, podium and garage details are modeled estimates.
- The normal 3D view reconstructs pavement at stands and under selected aircraft photographed in transit. It can leave artifacts or cover small details. Use `?archive=1` for the unpatched airfield surface or `?plan=1` to inspect the photograph from above. Use `?vector=1` for painted pavement. These switches do not change the stored images.

## Sources and limits

- The default weather mode reads [KPHX station observations](https://api.weather.gov/stations/KPHX/observations/latest) every five minutes, accepting observations up to 90 minutes old. It approximates visibility, sky coverage from the most extensive reported cloud layer, and wet surfaces. The rendered clouds are procedural. Presets are visual scenarios. In live mode the socks use station wind when available. Simulated socks follow synthetic flow.
- Use `?eco=1` to limit resolution, tile count and geometry details or `?plan=1` for the [interactive 2D airport plan](https://azjester.github.io/work/phx-digital-twin/?plan=1) with pan, zoom, a menu of places and the live aircraft on and near the field. Simulated aircraft appear in 3D only. The 2D plan also starts if the 3D module cannot initialize. Imagery and quality switches reload the page and reset replay.
- The 1,135 ft MSL airport reference remains fixed. Runway pavement follows a profile interpolated between published ends and the displaced 08 threshold. See [airfield data and limitations](tools/AIRFIELD.md) for the November 2026 FAA APT snapshot, routing, lighting and stand identities.
- Between reports an aircraft coasts for up to six seconds on the surface and 15 in the air, with up to four seconds of turning followed by straight-line motion when track and speed are available. A position more than 30 seconds old gets a red dot. Tracks expire after 60 seconds, including during feed outages. An aircraft last heard at a gate stays there, faded, with the time, for up to three hours or until something else is heard there. Replay names the finer states: Recent up to two seconds, Predicted, Stale after six seconds on the surface or 15 in the air, and Unknown when the age cannot be established. The flight card separately lists any quality fields provided.
- Which flights use Sky Harbor, and when they land, is worked out from position, height and direction. A flight first heard in its takeoff run, or level and moving away from the field, has no label until its next reports tell. A helicopter is listed as departing when it climbs off the airport, and never as arriving, because it needs no runway to line up with. The rules were replayed on live traffic from December 24, 2026, 45 minutes with landings to the east and 75 to the west, as if the page had been opened at each moment. No arrival was listed as a departure or the reverse. On opening, 94% of airline arrivals and 84% of departures had their label at once. The rest were mostly departures that paused their climb, turned back over the airport or were already high. Half of the landing times were within 17 seconds to the east and 16 to the west, and 95% within 75 and 101. Times more than five minutes out are the least exact, because a busy airport sends arrivals the long way round. The feed calls some parked aircraft airborne now and then. Anything slower than 30 knots at field height on the airport, other than a helicopter, is shown on the ground.
- The route on a flight card is the usual one for the flight number, from a list that volunteers keep. An aircraft whose direction disagrees with it shows no route. Rebuild the list from time to time with `tools/build_routes.mjs`.
- Stand proximity uses distance, heading and competing stands. Recent runway activity shows the last three minutes of inferred arrivals and departures. It takes two fresh, distinct fixes progressing along one runway axis to identify an approach. A conflicting turn clears the active approach label. Flow requires at least two distinct arriving aircraft with more than twice as many supporting one direction as the other. These inferences convey neither clearances nor runway availability.

See the [application review and verification steps](REVIEW.md). Run `node --test tests/phx-*.test.mjs` from the repository root for the PHX checks.

## What is real and what is simulated

| Layer | Source | Fidelity |
|---|---|---|
| Airfield photography | USDA NAIP, June 7, 2025, via Microsoft Planetary Computer | 60 cm source. Tiles sampled at 0.575 m, desktop overview at 0.86 m, mobile at 1.29 m per pixel |
| Metro photography | Same NAIP flight | 3 m per pixel over a 12.3 km square |
| Regional imagery | Copernicus Sentinel-2 L2A, June 2025 | 10 m over 30 x 30 km and 60 m over 120 x 120 km, toned to match the aerial photos |
| Terrain | AWS Terrain Tiles (SRTM/USGS 3DEP) | 60 m inner grid, 120 km outer ring |
| Buildings | Overture Maps 2026-10 (OSM footprints, USGS lidar heights) | 3,900 extrusions with aerial roof textures, modeled terminal facades, tower, garage decks and rooftop features |
| Runway profile and lights, gates, taxi routing | FAA APT and X-Plane Scenery Gateway via FlightGear | Interpolated elevations and nominal equipment. Gate positions and taxi routes are approximate |
| PHX Sky Train | Overture transportation segments | Two joined guideways with six approximate station stops per route. Timing and vehicle movement are synthetic |
| Aircraft, **Live ADS-B** mode | Community receivers through the relay | Reported positions and identities, dead-reckoned between requests with a 2 s polling delay. See limits |
| Usual route of a flight | [Virtual Radar Server standing data](https://github.com/vradarserver/standing-data), December 24, 2026 | Cities listed for the flight number, not reported by the aircraft |
| Aircraft, **Simulated** mode | Rules-based simulator in `app.js` | Plausible, not observed |
| Aircraft 3D models | Procedural, operator-inspired colors, text and tail patterns | Dimensions by model class, with illustrative markings and no tail-specific artwork |

The Traffic panel filters the list and tags. The Taxiway U link opens the official project page. The model contains no verified current construction geometry.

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

**How reports become aircraft**

- The relay retains provider time, relay receipt time and available position quality and derivation fields. It accepts Unix seconds or milliseconds, including decimal strings. Position age uses [readsb’s `seen_pos`](https://github.com/wiedehopf/readsb/blob/dev/README-json.md) plus time since the provider snapshot. A missing or future snapshot or absent position age disables prediction and runway inference. Clock agreement matters.
- The model projects WGS84 coordinates into the airfield’s transverse Mercator grid. The detail panel distinguishes the received fix from the rendered position. Directional extrapolation requires measured track and speed. Heading alone can orient the model. Implausible jumps are held pending confirmation. A confirmed jump starts a new segment without interpolation across the gap.
- The panel retains raw barometric and ellipsoid altitudes in feet. The model estimates MSL from ellipsoid altitude using an approximate local geoid offset. A pressure-only estimate needs at least three independent, recent altitude pairs within 30 km. The filter rejects large discrepancies and expires the correction after 60 seconds or on a provider change. Without a correction, the model uses pressure altitude as a visual fallback and the panel flags unavailable MSL and AGL estimates. Ground reports pin the model to the surface.
- Aircraft models use ICAO type designators with an emitter category fallback. The display excludes non-ICAO addresses, surface vehicles and fixed obstacles.

**Limits.**
- Aircraft with transponders off (most aircraft parked at gates) do not appear. Aircraft in the photography were recorded on June 7, 2025.
- Surface coverage depends on which volunteer receivers can see the airfield.
- ADS-B carries no origin, destination or gate. The nearest stand shown for a stopped aircraft is an inference, and the cities come from the route list.
- Free community feeds have no SLA.

## Loading

The page shows a picture of the finished scene at once and opens on small versions of the photographs. The full ones follow one at a time, the airfield first. A first visit to the desktop view takes about 13 MB. On a test machine at 25 Mbps the first live frame came after 5.3 seconds. The previous version took 17 MB and 8.2 seconds there. The machine had no graphics card, so expect other times elsewhere.

`data/preview.jpg` is that picture and also the one shown with shared links. It is a screenshot of the simulated airport at twilight with the panels hidden. Take a new one when the look of the scene changes.

## Graphics limits

Most ground detail comes from photography, so it looks right from above and flat from low angles: there is no 3D photogrammetry. Buildings are extruded footprints. More precise geometry requires additional data such as surveyed elevations or registered architectural meshes.

## Controls

Focus the scene to use H for home, C to hide the panels, arrow keys to orbit and Shift with arrows to pan. Use Scene → Advanced → Move camera for tap controls and Scene → Controls and shortcuts to disable letter shortcuts. Traffic supports slash, arrow navigation and Enter. Escape closes the active panel before clearing a followed aircraft. The zoom controls also accept keyboard and switch activation.

## Files

- `data/runtime/motion.js` handles camera motion, train stops and the frame budget. `aircraft-motion.js` handles flight attitude and simulated turns. `live-motion.js` reconciles successive live observations.
- `data/runtime/clock.js` computes solar angles, Phoenix time and presets. `traffic.js` manages aircraft filters and the traffic list. `overview.js` and `replay.js` share the same north-up projection.
- `data/runtime/feed.js` holds the address of the feed, the request and the choice of reports, for the 3D page and the 2D plan. `plan-traffic.js` draws the aircraft on the plan and may not need three.js.
- `data/runtime/skyharbor.js` decides which flights use Sky Harbor and when they land. `airlines.js`, `aircraft-types.js` and `routes.js` turn codes into names. `places.js` names what people look for on the ground.
- `data/runtime/share.js` writes and reads links. `settings.js` keeps choices on the device. `gate-memory.js` keeps the aircraft last heard at a gate. `assets.js` sets the loading order.
- `phx-twin.html` contains the editable document. Rebuild the index whenever application code or core assets change. The runtime uses the included Three.js r160 files under their MIT license.
- `index.html`: standalone build for static hosting. Generated by `node phx-digital-twin/tools/build_index.mjs`; a test fails if it is stale.
- `app.js`: renderer, simulator, live-feed client. `adsb.js`: pure ADS-B helpers shared with the tests.
- `data/`: `photo_tiles/` (40 tiles, approximately 18 MB), JPEG masters of the airfield, metro and regional pictures, the WebP copies the page loads, `imagery_wide.webp`, terrain, buildings, airfield JSON, `routes.json`, the preview picture and the icon.
- `tools/fetch_imagery.py` reads RGB windows from the six georeferenced files and projects them onto the airport grid. The PHX twin data workflow rebuilds and commits imagery on its branch when the script or config changes. To refresh the acquisition, update the tile list, flight date and ground sampling in `tools/imagery.config.json`, update the date in `data/runtime/imagery.js`, and recheck the reconstruction masks in `data/runtime/apron.js`. Run `python phx-digital-twin/tools/fetch_imagery.py` with the dependencies in the workflow.
- `tools/web_images.py` makes the WebP copies from the masters. Run it after every bake. `tools/web_images.json` records what each copy was made from, and a test fails when a master changes without a new copy.
- `tools/build_routes.mjs` rebuilds `data/routes.json` for the airlines listed in `airlines.js`. Compare the counts it prints with the last build before committing.
- `tools/probe_feeds.mjs`, `tools/check_deployment.mjs`: report what the ADS-B feeds return and whether the deployed page and relay work. Run from Actions: PHX twin data, Run workflow.
- Other `tools/*.py`: preprocessing for airfield, terrain, buildings and taxi graph (Python 3 with numpy, rasterio, shapely, pyproj, pyarrow, fsspec).

## Simulated traffic model

West is the default. East reverses the traffic configuration and starts a clean run. Runway reservations reconcile arrivals, departures and crossings. The simulator uses conservative spacing, yields and delayed arrivals. Waits and throughput can differ materially from airport operations. The timing and flight paths are illustrative, including missed approaches.

## Attribution

The USDA National Agriculture Imagery Program supplied the public-domain aerial photography via Microsoft Planetary Computer. Regional imagery: contains modified Copernicus Sentinel data 2025. Terrain: Mapzen/AWS Terrain Tiles. Buildings and rail: Overture Maps Foundation (ODbL for OpenStreetMap-derived features, USGS lidar heights). Airfield data: X-Plane Scenery Gateway contributors (GPL v2+, via FlightGear). Live traffic: adsb.fi and adsb.lol community receivers. Usual routes: Virtual Radar Server standing data (CC0 1.0). Liveries are generic color schemes, not airline artwork.
