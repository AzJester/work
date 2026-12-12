// Post-deploy check, run from a machine with open internet (workflow "PHX twin data", task check-deployment).
// Confirms the public page and its data are being served and that the relay returns live aircraft the twin can parse.
// Fail on an incorrect release. An unavailable live provider still permits simulation.
import { normalize } from "../adsb.js";
import { readFileSync } from "node:fs";
import { releaseFiles } from "./release_files.mjs";
import { createHash } from "node:crypto";

const SITE = process.env.TWIN_URL || "https://azjester.github.io/work/phx-digital-twin/";
const RELAY = process.env.TWIN_RELAY || "https://hqqwlkmggwgaoiyzgrhy.supabase.co/functions/v1/adsb-relay";
const ORIGIN = new URL(SITE).origin;
let bad = false;

console.log(`== page ${SITE}`);
// Compare the actual artifact, including mandatory geometry, compact imagery,
// runtime modules and local Three.js dependencies. HTML 200 fallbacks are errors.
const root = new URL("../",import.meta.url);
const digest = data => createHash("sha256").update(data).digest("hex");
const queue = [...releaseFiles(root)];
async function checkFiles() {
  while (queue.length) {
    const local = queue.shift();
    try {
      const expected = digest(readFileSync(new URL(local,root)));
      const url = new URL(local === "index.html" ? "" : local,SITE);
      url.searchParams.set("build",expected.slice(0,12));
      const res = await fetch(url, {signal:AbortSignal.timeout(20000)});
      if (!res.ok) throw Error("HTTP "+res.status);
      const bytes = Buffer.from(await res.arrayBuffer());
      if (digest(bytes)!==expected) throw Error("deployed content differs from checked-out release");
      console.log("  verified",local,bytes.length,expected.slice(0,12));
    } catch (err) {
      bad=true;
      console.error("  FAILED",local,err.message);
    }
  }
}
await Promise.all(Array.from({length:4},checkFiles));

console.log(`\n== relay ${RELAY}`);
for (const [label, origin] of [["from the Pages origin", ORIGIN], ["from another origin (must be refused)", "https://example.com"]]) {
  try {
    const t0 = Date.now();
    const res = await fetch(RELAY, { headers: { Origin: origin }, signal: AbortSignal.timeout(20000) });
    const text = await res.text();
    console.log(`  ${label}: ${res.status} in ${Date.now() - t0} ms, allow-origin: ${res.headers.get("access-control-allow-origin") || "none"}`);
    if (origin !== ORIGIN) continue;
    if (!res.ok) { console.warn("::warning::PHX live provider unavailable. Simulation remains available."); continue; }
    let j;
    try { j = JSON.parse(text); } catch { /* A 200 HTML fallback is a broken relay. */ }
    if (!Array.isArray(j?.ac)) {
      bad = true;
      console.error("  FAILED expected a PHX relay aircraft list");
      continue;
    }
    const list = j.ac;
    if (!Number.isFinite(j.relayMs) || !["valid","future","invalid","missing"].includes(j.timeStatus)) {
      bad = true;
      console.error("  FAILED deployed PHX relay lacks separate receipt time and provider time status");
    } else {
      console.log("    relay timestamp verified, provider time status",j.timeStatus);
    }
    const norm = list.map((a) => normalize(a)).filter(Boolean);
    const near = norm.filter((a) => Math.hypot(a.x, a.n) < 6000);
    console.log(`    source ${j.src}; ${list.length} aircraft, ${norm.length} accepted, ${norm.filter((a) => a.ground).length} on the ground, ${near.length} within 6 km of the field`);
  } catch (err) { console.log(`  ${label}: FAILED ${err?.message || err}`); }
}
process.exit(bad ? 1 : 0);
