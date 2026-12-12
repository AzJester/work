import { surveyDate } from './imagery.js';
import { runwaySurvey } from './airfield.js';

export function trackKey(frame,track){
  return 'track/'+(frame.epoch??0)+'/'+track[5];
}
export function transitions(previous,frame,selection=''){
  if(!previous)return [];
  const notes=[];
  const delay=frame.recordedAt-previous.recordedAt;
  if(delay>3000)notes.push('Capture gap '+(delay/1000).toFixed(1)+' s');
  if(frame.epoch!==previous.epoch)notes.push('New session');
  if(frame.source!==previous.source)notes.push('Provider changed');
  const delta=frame.time-previous.time;
  if(delta<0||delta>delay*12+250)notes.push('Clock changed');
  if(frame.epoch===previous.epoch && frame.source===previous.source){
    const segments=new Map(previous.tracks.map(t=>[t[5],t[6]?.segment]));
    if(frame.tracks.some(t=>(!selection || trackKey(frame,t)===selection) &&
        segments.has(t[5]) && segments.get(t[5])!==t[6]?.segment))
      notes.push('Track reacquired');
  }
  return notes;
}

const providers = new Set(['adsb.fi','adsb.lol','airplanes.live','Simulation']);
const provider = name=>providers.has(name)?name:'Custom source';
export function exportReview(frames,selection=''){
  const output={
    schema:'phx-visual-review/1', createdUTC:new Date().toISOString(), build:frames[0]?.build,
    scope:'Airport visualization only. Sampling is incomplete. Do not use for navigation or separation.',
    layers:{runwayData:runwaySurvey.effective,airportImagery:surveyDate},
    limits:{nominalIntervalMs:2000,eastMetres:[-2800,2800],northMetres:[-1550,1550]},
    units:'UTC epoch milliseconds, decimal degrees, heading clockwise from north. Display geometry in metres relative to field datum. GS and VS in m/s. Observed altitudes in feet. Null means unavailable.',
    identity:'Session track numbers only. Geographic positions and times may still identify flights.',
    checks:{frames:frames.length,breaks:0,unknownFixTime:0,stale:0,nonFiniteDisplay:0},
    frames:[]
  };
  frames.forEach((f,index)=>{
    const marks=transitions(frames[index-1],f,selection);
    if(marks.length)output.checks.breaks++;
    const frame={source:provider(f.source),build:f.build,session:f.epoch,capturedMs:f.capturedMs,clockMs:f.time,
      relativeMs:Math.round(f.recordedAt-frames[0].recordedAt),status:f.status,events:marks,
      scenario:{seed:f.seed,startMs:f.startMs,flow:f.flow,elapsed:f.elapsed,speed:f.speed,effective:f.effective,
        lostSeconds:f.lostSeconds,gateView:f.gateView,lighting:f.lighting,weather:f.weather,wind:f.wind,observationMs:f.observationMs},
      tracks:[]};
    for(const t of f.tracks){
      const [east,north,heading,,state,,data={}]=t;
      const id=trackKey(f,t);
      if(selection && id!==selection)continue;
      if(![east,north,heading,data.altM].every(Number.isFinite))output.checks.nonFiniteDisplay++;
      const o=data.observed;
      if(o && o.fixMs==null)output.checks.unknownFixTime++;
      if(state==='Stale')output.checks.stale++;
      frame.tracks.push({id,state,segment:data.segment,ground:data.ground,phase:data.phase,
        displayed:{east,north,heading,altM:data.altM},
        gs:data.gs,vs:data.vs,quality:data.quality,
        observed:o?{provider:provider(o.provider),type:o.type,fixMs:o.fixMs,snapshotMs:o.snapshotMs,receivedMs:o.receivedMs,
          relayMs:o.relayMs,lat:o.lat,lon:o.lon,baroFt:o.baroFt,geomFt:o.geomFt,mslFt:o.mslFt,track:o.track,heading:o.heading}:null});
    }
    output.frames.push(frame);
  });
  return output;
}

export function describeTrack(t) {
  if(!t)return 'This track is outside the recorded area or absent from this frame.';
  const info=t[6]??{}, o=info.observed;
  const fmt=(v,unit)=>!Number.isFinite(v)?'unknown':Number(v.toFixed(2))+' '+unit;
  const point='Model position '+fmt(t[0],'m east')+' · '+fmt(t[1],'m north')+' · '+fmt(info.altM,'m relative to field')+' · '+t[4];
  if(!o)return point+' · Simulated speed '+fmt(info.gs,'m/s');
  const stamp=v=>v==null?'unknown':new Date(v).toISOString().replace('T',' ');
  return [point,'Last observation '+stamp(o.fixMs)+' · '+(o.type||'unknown source type'),
    'Lat '+o.lat.toFixed(5)+' · Lon '+o.lon.toFixed(5)+' · Barometric '+fmt(o.baroFt,'ft')+' · Geometric '+fmt(o.geomFt,'ft'),
    'Speed '+fmt(info.gs,'m/s')+' · Vertical rate '+fmt(info.vs,'m/s')+' · Track '+fmt(o.track,'°'),
    'Received '+stamp(o.receivedMs)+' · Segment '+(info.segment??0)].join('\n');
}
