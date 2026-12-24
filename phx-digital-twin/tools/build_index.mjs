// Builds the standalone index.html (for GitHub Pages or any static host) from phx-twin.html.
// phx-twin.html is the page body as published to claude.ai artifacts, which wrap it in their own document skeleton.
// Run: node phx-digital-twin/tools/build_index.mjs
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FIRST } from "../data/runtime/assets.js";

const here = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const MARK = '\n<div id="app">';
const SITE = 'https://azjester.github.io/work/phx-digital-twin/';
const ABOUT = '3D digital twin of Phoenix Sky Harbor International Airport (KPHX) with live ADS-B traffic. Unofficial visualization, not for navigation or operational use.';

// The generated document is the release manifest. Resolve every local
// module (including lazy plan/replay imports) to one content fingerprint.
export function releaseMap(fragment) {
  const modules = ['app.js', 'adsb.js', ...readdirSync(here('data/runtime')).filter(f=>f.endsWith('.js')).sort().map(f=>'data/runtime/'+f)];
  const inputs = [...modules, ...FIRST, 'data/imagery.webp', 'data/imagery_wide.webp', 'data/routes.json', 'data/photo_tiles/index.json'];
  const hash = createHash('sha256').update(fragment);
  for (const file of inputs)hash.update(file).update(createHash('sha256').update(readFileSync(here(file))).digest());
  const version = hash.digest('hex').slice(0,16);
  const imports=Object.fromEntries(modules.map(file=>['./'+file,'./'+file+'?build='+version]));
  return {version,imports};
}

export function buildIndex(fragment) {
  const {version,imports} = releaseMap(fragment);
  fragment=fragment.replace(/<script type="importmap">(.+?)<\/script>/,(_,data)=>{
    const map=JSON.parse(data);
    Object.assign(map.imports,imports);
    return '<script type="importmap">'+JSON.stringify(map)+'</script>';
  });
  const cut = fragment.indexOf(MARK);
  if (cut < 0) throw new Error('phx-twin.html must contain <div id="app">');
  const head = fragment.slice(0, cut).trim(), body = fragment.slice(cut + 1).trim();
  return `<!doctype html>
<!-- Generated from phx-twin.html by tools/build_index.mjs. Edit that file, then rebuild. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="description" content="${ABOUT}">
<meta property="og:type" content="website">
<meta property="og:title" content="PHX Sky Harbor Twin">
<meta property="og:description" content="${ABOUT}">
<meta property="og:url" content="${SITE}">
<meta property="og:image" content="${SITE}data/preview.jpg">
<meta property="og:image:width" content="1600">
<meta property="og:image:height" content="840">
<meta property="og:image:alt" content="The 3D model of Phoenix Sky Harbor at dusk: the control tower, lit gates and Camelback Mountain">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="180x180" href="data/icon.png">
<link rel="icon" type="image/svg+xml" href="data/icon.svg">
<link rel="apple-touch-icon" href="data/icon.png">
<link rel="preload" as="image" href="data/preview.jpg" fetchpriority="high">
<meta name="phx-build" content="${version}">
<meta name="phx-first-bytes" content="${FIRST.reduce((sum,file)=>sum+statSync(here(file)).size,0)}">
<meta name="theme-color" content="#081014">
<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font-size:14px}img{max-width:100%}[hidden]{display:none!important}</style>
${head}
</head>
<body>
${body}
</body>
</html>
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(here("index.html"), buildIndex(readFileSync(here("phx-twin.html"), "utf8")));
  console.log("wrote phx-digital-twin/index.html");
}
