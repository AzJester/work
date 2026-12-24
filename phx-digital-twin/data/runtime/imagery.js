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

// tools/web_images.py gives the satellite pictures the tone of the aerial
// photos: value*gain+offset per channel, as in photo_tiles/index.json.
export const baseTone = {gain:[.7421,.6511,.5432], offset:[-9.24,18.25,50.25]};

// City lights: grey, built-up ground glows after dark, one point in five as a
// lamp. Built-up ground is grey in the satellite picture's own colors, so the
// tone is undone first. Changes the pixels in place.
const plain = baseTone.gain.map((gain,ch) => Float32Array.from({length:256},
  (_,v) => Math.max(0,Math.min(1,(v-baseTone.offset[ch])/gain/255))));
export function cityGlow(pixels, random=Math.random) {
  const [red,green,blue] = plain;
  for (let i=0; i<pixels.length; i+=4) {
    const r=red[pixels[i]], g=green[pixels[i+1]], b=blue[pixels[i+2]];
    const most=Math.max(r,g,b), color=most>0 ? (most-Math.min(r,g,b))/most : 0;
    const glow=Math.max(0,Math.min(1,(.3-color)/.16))*Math.max(0,Math.min(1,(most-.3)/.35))*(random()>.81 ? 1.32 : .08);
    pixels[i]=255*glow; pixels[i+1]=165*glow; pixels[i+2]=80*glow; pixels[i+3]=255;
  }
}
