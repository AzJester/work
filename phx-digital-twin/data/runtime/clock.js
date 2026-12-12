// The scene uses Unix milliseconds. Phoenix stays on MST (UTC−7) year round.
const HOUR = 3600000, DAY = 24 * HOUR, OFFSET = 7 * HOUR;
const DEG = Math.PI / 180;
const LAT = 33.434277778 * DEG, LON = -112.011583333;

// Use UTC getters on the shifted date to read Phoenix calendar fields. A
// shifted date is for display only and must never enter the solar calculation.
export function mst(ms) {
  return new Date(ms - OFFSET);
}

export function atPhoenixHour(ms, hour) {
  const midnight = Math.floor((ms - OFFSET) / DAY) * DAY + OFFSET;
  return midnight + hour * HOUR;
}

export function sliderHour(ms) {
  // A rounded 24:00 would silently advance the selected day while dragging.
  const hours = (ms - atPhoenixHour(ms, 0)) / HOUR;
  return Math.min(23.75, Math.round(hours * 4) / 4);
}

// Approximate geometric solar altitude and azimuth at KPHX, in radians.
// Azimuth is clockwise from true north. The horizon excludes refraction.
export function sunPosition(ms) {
  const days = (ms - Date.UTC(2000, 0, 1, 12)) / DAY;
  const anomaly = (357.529 + 0.98560028 * days) * DEG;
  const mean = 280.459 + 0.98564736 * days;
  const longitude = (mean + 1.915 * Math.sin(anomaly) + 0.020 * Math.sin(2 * anomaly)) * DEG;
  const tilt = (23.439 - 0.00000036 * days) * DEG;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
  const dec = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const sidereal = (18.697374558 + 24.06570982441908 * days) % 24;
  const angle = (sidereal * 15 + LON) * DEG - ra;
  const height = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(angle);
  const alt = Math.asin(Math.max(-1, Math.min(1, height)));
  const az = Math.atan2(-Math.sin(angle), Math.tan(dec) * Math.cos(LAT) - Math.sin(LAT) * Math.cos(angle));
  return { alt, az: az < 0 ? az + 2 * Math.PI : az };
}

// Only lighting uses this instant. Traffic, displayed time and replay retain ms.
export function solarTime(ms, mode = 'local') {
  if (mode === 'night') return atPhoenixHour(ms, 21);
  if (mode === 'noon') return atPhoenixHour(ms, 12.5);
  if (mode !== 'gold' && mode !== 'dusk') return ms;

  // Find the descending crossing on this Phoenix date, including after UTC
  // midnight. Both preset elevations occur between 13:00 and 21:00 MST.
  const target = mode === 'dusk' ? -0.038 : 0.29;
  let lo = atPhoenixHour(ms, 13), hi = atPhoenixHour(ms, 21);
  while (hi - lo > 1000) {
    const mid = (lo + hi) / 2;
    if (sunPosition(mid).alt > target) lo = mid;
    else hi = mid;
  }
  return Math.round((lo + hi) / 2);
}
