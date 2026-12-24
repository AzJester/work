// Builds data/routes.json: the city before and after Phoenix for each flight
// number of the scheduled airlines in data/runtime/airlines.js.
//
// Source: Virtual Radar Server standing data, CC0 1.0,
// https://github.com/vradarserver/standing-data. Volunteers keep it, so it can
// be late or wrong. data/runtime/routes.js checks each entry against the
// aircraft before the page shows it.
//
// Run: node phx-digital-twin/tools/build_routes.mjs
// Then compare the counts it prints with the last build before committing.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AIRLINES, scheduled } from '../data/runtime/airlines.js';

const BASE = 'https://raw.githubusercontent.com/vradarserver/standing-data/main/';

// Null unless the route passes Phoenix once. A round trip under one number
// does not say which way the aircraft is going.
export function phoenixLeg(route) {
  const stops = route.split('-'), i = stops.indexOf('KPHX');
  return i < 0 || i !== stops.lastIndexOf('KPHX') || stops.length < 2 ? null : [stops[i-1] ?? '',stops[i+1] ?? ''];
}

// The files hold quoted fields with commas, and no line breaks inside a field.
function rows(text) {
  const lines = text.replace(/^\uFEFF/,'').trim().split(/\r?\n/)
    .map(line => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map(m => m[1].replace(/^"|"$/g,'').replaceAll('""','"')));
  const head = lines.shift();
  return lines.map(values => Object.fromEntries(head.map((name,i) => [name,values[i]])));
}
async function read(path) {
  const response = await fetch(BASE+path);
  if (response.status === 404) return null;
  if (!response.ok) throw Error(path+' answered '+response.status);
  return rows(await response.text());
}
// Large airlines are split by the first digit of the flight number.
async function flights(code) {
  const folder = 'routes/schema-01/'+code[0]+'/'+code;
  const whole = await read(folder+'-all.csv');
  if (whole) return whole;
  const parts = await Promise.all('0123456789'.split('').map(digit => read(folder+'-'+digit+'.csv')));
  return parts.filter(Boolean).flat();
}

async function build() {
  const legs = {}, codes = new Set();
  for (const code of Object.keys(AIRLINES).filter(scheduled).sort()) {
    for (const row of await flights(code)) {
      const leg = /^[A-Z]{3}\d/.test(row.Callsign) && phoenixLeg(row.AirportCodes);
      if (!leg) continue;
      legs[row.Callsign] = leg;
      for (const stop of leg) if (stop) codes.add(stop);
    }
  }
  const known = new Map();
  for (const prefix of new Set([...codes].map(code => code.slice(0,2)))) {
    for (const row of await read('airports/schema-01/'+prefix[0]+'/'+prefix+'.csv') ?? []) if (codes.has(row.ICAO)) known.set(row.ICAO,row);
  }
  const order = [...known.keys()].sort(), index = new Map(order.map((code,i) => [code,i]));
  const airports = order.map(code => {
    const a = known.get(code);
    return [a.IATA || code,(a.Location || a.Name).replace(/\W+$/,''),Number(Number(a.Latitude).toFixed(2)),Number(Number(a.Longitude).toFixed(2))];
  });
  const routes = {};
  for (const callsign of Object.keys(legs).sort()) {
    const leg = legs[callsign].map(code => index.get(code) ?? -1);
    if (leg.some(i => i >= 0)) routes[callsign] = leg;
  }
  const list = (items) => items.map(item => JSON.stringify(item)).join(',\n');
  writeFileSync(fileURLToPath(new URL('../data/routes.json',import.meta.url)),
    `{"source":"Virtual Radar Server standing data, CC0 1.0","built":"${new Date().toISOString().slice(0,10)}",\n"airports":[\n${list(airports)}\n],\n"routes":{\n`+
    Object.entries(routes).map(([callsign,leg]) => JSON.stringify(callsign)+':'+JSON.stringify(leg)).join(',\n')+'\n}}\n');
  console.log(Object.keys(routes).length+' flight numbers, '+airports.length+' airports');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
