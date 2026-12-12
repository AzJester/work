# PHX aircraft observations

The PHX viewer polls this fixed-area read-only relay. Its public response contains a provider name, area, an aircraft array and three separate time fields.

| Field | Meaning |
|---|---|
| `now` | Provider snapshot in Unix milliseconds. Accept Unix seconds, milliseconds or their decimal string equivalents. Missing or invalid values become null. |
| `relayMs` | Relay receipt time in Unix milliseconds. Reusing a cached response preserves this timestamp. |
| `timeStatus` | One of `valid`, `future`, `invalid` or `missing`. A valid time can still be old. |

The receiver's `seen_pos` is an age in seconds relative to the provider snapshot. A more recent message can carry an older position. Never substitute the HTTP response time or `seen` for a fix time. A cached response served after a provider failure also carries `X-Relay-Stale: 1`. Quality fields and aircraft identifiers may be missing.

## Release checks

Run `node --test tests/phx-digital-twin.test.mjs tests/phx-position-integrity.test.mjs tests/phx-review.test.mjs` from the repository root. After publication, run `node phx-digital-twin/tools/check_deployment.mjs` to compare public assets and verify the relay response. A missing upstream is reported separately. An older 200 response without the time fields fails the check.

When a deployment fails before the relay ships, the next publication compares the PHX relay files with the last successful deployment. Confirm the relay step ran and the public response passed the time check before treating the update as released. Keep individual aircraft histories out of deployment logs.
