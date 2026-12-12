// Version all photographic layers together, including streamed tiles.
// Change this date with the acquisition in tools/imagery.config.json.
export const surveyDate = '2025-06-07';
export const photoURL = path => 'data/' + path + '?survey=' + surveyDate;
export const surveyLabel = new Intl.DateTimeFormat('en-US', {
  month:'short', day:'numeric', year:'numeric', timeZone:'UTC'
}).format(new Date(surveyDate));

// Version geometry independently of the dated photographic survey.
export function coreURL(path) {
  const stamp=globalThis.document?.querySelector('meta[name="phx-build"]')?.content;
  return stamp ? path+'?build='+stamp : path;
}
