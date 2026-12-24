// The current view as an address someone else can open. The address is built
// from an allow list: a private receiver URL, a debug option or a setting of
// this device never travels with it.
const MODES = ['orbit','follow','chase','director','tower','tour'];
const KEEP = ['vector','archive'];
const rounded = point => point.map(v => Math.round(v));

export function viewLink(href, {mode = 'tour', flight = '', eye = null, aim = null, light = '', simulated = false} = {}) {
  const from = new URL(href), url = new URL(href);
  url.search = url.hash = '';
  for (const key of KEEP) if (from.searchParams.has(key)) url.searchParams.set(key,from.searchParams.get(key));
  if (simulated) url.searchParams.set('traffic','sim');
  light ||= from.searchParams.get('light');
  if (light && light !== 'local') url.searchParams.set('light',light);
  if (flight) url.searchParams.set('flight',flight);
  if (mode !== 'tour') url.searchParams.set('cam',mode);
  // The other cameras place themselves.
  if (mode === 'orbit' && eye && aim) url.searchParams.set('at',[...rounded(eye),...rounded(aim)].join('_'));
  return url.href;
}

export function readView(search) {
  const params = new URLSearchParams(search);
  const flight = (params.get('flight') ?? '').trim().toUpperCase();
  const mode = params.get('cam') ?? '';
  const at = (params.get('at') ?? '').split('_').map(v => /^-?\d{1,6}$/.test(v) ? Number(v) : NaN);
  const place = at.length === 6 && at.every(Number.isFinite);
  return {
    flight: /^[A-Z0-9-]{2,10}$/.test(flight) ? flight : '',
    mode: MODES.includes(mode) ? mode : '',
    eye: place ? at.slice(0,3) : null, aim: place ? at.slice(3) : null
  };
}
