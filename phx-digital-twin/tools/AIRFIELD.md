# KPHX model inputs and checks

The scene is for visualization. Airport data are snapshots. The route solver has no current clearances, closure feed or airport approval. Surface profiles, aircraft contact and lights are estimates.

## Vertical reference and fixtures

The [FAA 28-day NASR cycle effective November 26, 2026](https://www.faa.gov/air_traffic/flight_info/aeronav/aero_data/NASR_Subscription/2026-11-26/) provides KPHX site 00754.*A. To verify the checked-in snapshot, download [APT.zip](https://nfdc.faa.gov/webContent/28DaySub/2026-11-26/APT.zip) and run the following from the application directory.

```sh
python tools/verify_airfield.py path/to/APT.zip
```

The verifier pins the archive digest and reads the [fixed-width APT fields](https://nfdc.faa.gov/webContent/28DaySub/2026-11-26/Layout_Data/apt_rf.txt). For a new cycle, review site ID, runway names, lateral coordinates, field datum and equipment first. Update the cycle and digest, run the verifier with `--write`, then review the generated diff and update test expectations. Missing equipment values remain null.

| End | Pavement ft MSL | Displaced threshold ft MSL | Centerline A46 | Approach system | REIL |
| --- | ---: | ---: | --- | --- | --- |
| 08 | 1111.1 | 1112.5 | No | MALSF | No |
| 26 | 1134.7 | — | No | Unreported | Yes |
| 07L | 1110.2 | — | No | MALSR | No |
| 25R | 1134.0 | — | No | Unreported | No |
| 07R | 1111.0 | — | Unreported | MALSR | Unreported |
| 25L | 1126.3 | — | Unreported | MALSR | Unreported |

The 1,135 ft field datum and existing transverse Mercator coordinates are unchanged. Interpolate along each runway between E70 and E160 controls, in feet MSL. Subtract the field datum and convert to metres. All six end controls and displaced 08 have zero analytical residual to displayed precision. Automated ray tests limit mesh interpolation error at these seven points to 2 cm. This limit tests rendering consistency only. Between-runway blends, apron elevations, taxiway grades and wheel attitudes are illustrative. Base pavement and the 40 photo tiles use matching vertices. Live airborne observations retain their field-relative altitude, while ground reports and simulated wheel contact use local surface elevation.

No runway centerline lamp installation is confirmed. The scene suppresses those lights across all three runways. The PAPI inventory is four units on the left at three degrees on each approach. Unit placement, simulated indications, colors and timing remain illustrative. Nominal approach arrays use the [FAA MALSR description](https://www.faa.gov/about/office_org/headquarters_offices/ato/service_units/techops/navservices/lsg/malsr) and [FAA flight inspection reference for MALSF](https://www.faa.gov/documentLibrary/media/Order/8200.1C_w_Chg_9_incorporated.pdf#page=142). These visual cues cannot be used for navigation.

## Routes and gates

The undirected geometric bake retains the original edge and node records. Before routing, the browser reattaches the nearest collinear source records to split links. Each match retains source endpoint IDs, direction, taxiway category and zone tags. The four one-way S/T source segments use a 29 m lateral match to cover adjacent painted lines on the same corridor. This is specific to the shipped geometry. Retest at every data refresh. Zone metadata supports tracing and does not constitute a clearance or a real-time availability check. The solver returns null if no directed path exists.

Stable site IDs distinguish B14 east and west pending airport confirmation. The [airport lists D11 through D18](https://www.skyharbor.com/daysofgratitude/), which the source airport file predates. Their stand centers, headings and bridges were read from the June 2025 photograph. Each number is that of the OpenStreetMap gate door where the bridge starts, within 5 m for all eight (Overture Maps release 2026-12-16.0). They have no pushback links, so the simulator does not park there. Live aircraft used five of the eight on December 24, 2026. Reports at D12, D14 and D17 came 4 to 14 m from the stand center. A picture of the 2D plan showed aircraft 7 to 10 m from D16, D17 and D18, at 4 m a pixel. D11, D13 and D15 were not seen in use.

Run the full data and geometry checks from the repository root.

```sh
node --test tests/phx-airfield.test.mjs tests/phx-plan.test.mjs tests/phx-traffic.test.mjs
```

The routing regression exercises all 97 passenger stands to and from each of the six runway entries and checks direction independently at three cross sections. Counts are candidate paths, not measured operations.
