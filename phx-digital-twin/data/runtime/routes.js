// Where a flight number usually comes from or goes to. ADS-B does not say, so
// this comes from a public list (data/routes.json, built by
// tools/build_routes.mjs). A list goes out of date, so an entry is shown as the
// usual route, and only while the aircraft agrees with it. In 45 minutes of
// live traffic on 24 December 2026 the listed city lay in the direction the
// aircraft came from or went to for 55 of 56 flights, and none changed its
// answer on the way.
const DEG = Math.PI/180, PHX = [33.434278,-112.011583];

export function routeBook({airports, routes}) {
  const place = i => i < 0 ? null : {code:airports[i][0], city:airports[i][1], lat:airports[i][2], lon:airports[i][3]};
  return {find(callsign) {
    const leg = routes[(callsign || '').replace(/^([A-Z]{3})0+(?=\d)/,'$1')];
    return Array.isArray(leg) ? {from:place(leg[0]), to:place(leg[1])} : null;
  }};
}

function bearingTo({lat, lon}) {
  const a = PHX[0]*DEG, b = lat*DEG, l = (lon-PHX[1])*DEG;
  return Math.atan2(Math.sin(l)*Math.cos(b),Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(l))/DEG;
}
// Null near the field, where flights turn for the runway.
export function routeFits(place, {x, n}) {
  if (Math.hypot(x,n) < 40000) return null;
  return Math.abs((bearingTo(place)-Math.atan2(x,n)/DEG+900)%360-180) <= 70;
}

// `role` is harborRole's answer: arr, dep, ground or null.
export function usualRoute(leg, role) {
  if (!leg || !role) return null;
  const from = role === 'dep' ? null : leg.from, to = role === 'arr' ? null : leg.to;
  return from || to ? {from, to} : null;
}

// Call with each report and the last result. `shown` is what the page may say.
export function routeNow(book, last, {flight, role, x, n}) {
  const leg = last?.flight === flight ? last.leg : book.find(flight), route = usualRoute(leg,role);
  const fits = route && !(route.from && route.to) ? routeFits(route.from || route.to,{x,n}) : null;
  const wrong = fits === null ? last?.flight === flight && last.wrong : !fits;
  return {flight, leg, wrong, shown:wrong ? null : route};
}

export function routeWords(route) {
  if (!route) return '';
  const {from, to} = route;
  if (from && to) return from.code === to.code ? 'to and from '+to.city : from.city+' to '+to.city;
  return from ? 'from '+from.city : 'to '+to.city;
}
