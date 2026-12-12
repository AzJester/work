import { runwaySurvey } from './runway-survey.js';
export { runwaySurvey };

// Nominal geometry, not surveyed fixtures. Sources and assumptions are in
// tools/AIRFIELD.md. Never infer an installation from a blank NASR field.
export function approachStations(id) {
  const type = runwaySurvey.ends[id].approach;
  if (type !== 'MALSR' && type !== 'MALSF') return [];
  const count = type === 'MALSR' ? 12 : 7;
  return Array.from({length:count},(_,i) => {
    const station = i+1;
    return {
      distance: station*200*.3048,
      bars: station > 7 ? [] : station === 5 ? [-8,0,8] : [0],
      flash: station >= (type === 'MALSR' ? 8 : 5),
      phase: (count-station) / (type === 'MALSR' ? 5 : 3)
    };
  });
}

function smooth(a,b,value) {
  const t = Math.max(0, Math.min(1, (value-a)/(b-a)));
  return t*t*(3-2*t);
}

// Field-relative metres. The three profiles are linear between published
// points. The transitions between runways and the apron are illustrative.
export function airfieldProfile(ap, datumFt) {
  const profiles = {};
  for (const {ends:[a,b]} of ap.runways) {
    const start = runwaySurvey.ends[a.id], end = runwaySurvey.ends[b.id];
    const dx = b.p[0]-a.p[0], dn = b.p[1]-a.p[1], length = Math.hypot(dx,dn);
    const ux = dx/length, un = dn/length;
    profiles[a.id] = (x,n) => {
      const d = Math.max(0,Math.min(length,(x-a.p[0])*ux + (n-a.p[1])*un));
      const threshold = start.displacedMsl ?? start.msl;
      const ft = d < a.disp
        ? start.msl + (threshold-start.msl)*d/a.disp
        : threshold + (end.msl-threshold)*(d-a.disp)/(length-a.disp);
      return (ft-datumFt)*.3048;
    };
  }
  return (x,n) => {
    // Preserve the original flat terminal apron and taper to the unmodified
    // DEM before the edge of the airport texture.
    if ((n >= -120 && n <= 475) || n >= 1210 || n <= -1210) return 0;
    const fade = 1-smooth(1900,2550,Math.abs(x));
    if (n > 475) return profiles['08'](x,n)*fade*smooth(475,645,n)*(1-smooth(820,1210,n));
    const blend = smooth(425,535,-n);
    return (profiles['07L'](x,n)*(1-blend)+profiles['07R'](x,n)*blend) *
      fade*smooth(120,285,-n)*(1-smooth(680,1210,-n));
  };
}

// Both meshes sample exactly the same lattice. The 662.5 m photo tiles
// each span 25 by 53 cells, with the final row cropped at the field edge.
export function pavementGeometry(THREE,height,left,north,width,depth) {
  const g = new THREE.PlaneGeometry(width,depth,Math.ceil(width/26.5),Math.ceil(depth/12.5));
  g.rotateX(-Math.PI/2);
  const p = g.attributes.position;
  for(let i=0;i<p.count;i++) p.setY(i,height(left+width/2+p.getX(i),north-depth/2-p.getZ(i)));
  g.computeVertexNormals();
  return g;
}

// The simulator uses zero at contact. Live airborne altitude is measured
// relative to the field datum, so only ground reports follow the surface.
export function aircraftElevation(ac,height) {
  if (ac.grounded) return height(ac.x,ac.n);
  if (ac.live || ac.alt >= 180) return ac.alt;
  let anchor = height(ac.x,ac.n);
  const end = ac.rwyEnd;
  if (end && ac.phase === 'arr' && (ac.x-end.thr[0])*end.ux + (ac.n-end.thr[1])*end.un < 0)
    anchor = height(...end.thr);
  if (end && ac.phase === 'climb' && end.other && (ac.x-end.other.p[0])*end.ux + (ac.n-end.other.p[1])*end.un > 0)
    anchor = height(...end.other.p);
  return ac.alt + anchor * (1-smooth(20,180,ac.alt));
}

// Tangents in aircraft-local coordinates, with heading clockwise from north.
export function groundAttitude(height,x,n,heading) {
  const east = Math.sin(heading)*5, north = Math.cos(heading)*5;
  const pitch = Math.atan2(height(x+east,n+north)-height(x-east,n-north),10);
  const roll = Math.atan2(height(x+north,n-east)-height(x-north,n+east),10);
  return {pitch,roll};
}
