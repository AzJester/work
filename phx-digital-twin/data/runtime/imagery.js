// Version all photographic layers together, including streamed tiles.
// Change this date with the acquisition in tools/imagery.config.json.
export const surveyDate = '2025-06-07';
export const photoURL = path => 'data/' + path + '?survey=' + surveyDate;
export const surveyLabel = new Intl.DateTimeFormat('en-US', {
  month:'short', day:'numeric', year:'numeric', timeZone:'UTC'
}).format(new Date(surveyDate));
