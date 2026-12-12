// Traffic has a private generator. Creating a mesh, changing detail or taking a
// screenshot must never change which flight spawns next.
export function validSeed(value) {
  if (!/^\d{1,10}$/.test(String(value))) return null;
  const seed = Number(value);
  return seed <= 0xffffffff ? seed : null;
}
export function scenarioRandom(seed) {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Physics advances at 30 Hz even on slow displays. Only the camera has a
// response-time cap. A bounded backlog prevents a stalled tab from locking
// the main thread. Report a slower rate whenever time has to be discarded.
export const tick = 1 / 30;
export function simulationClock() {
  let remainder=0, paused=false, queued=0, dropped=0, slowUntil=0, elapsedTotal=0;
  let sample=0,advanced=0,rate=null;
  function reset(){
    remainder=queued=dropped=slowUntil=elapsedTotal=sample=advanced=0;
    rate=null;
  }
  function advance(elapsed, speed=1) {
    const wall=Number.isFinite(elapsed) ? Math.max(0,elapsed) : 0;
    elapsedTotal+=wall;
    if(paused){
      const steps=queued;
      queued=0;
      return {steps, dt:steps*tick, alpha:1};
    }
    const wanted=remainder+wall*speed;
    // At 12x, allow a quarter second of catch-up work per frame.
    const budget=Math.min(wanted,3.5);
    dropped+=wanted-budget;
    const steps=Math.min(90,Math.floor(budget/tick+1e-8));
    const dt=steps*tick;
    remainder=Math.max(0,budget-dt);
    if(remainder>=tick || budget<wanted)slowUntil=elapsedTotal+2;
    sample+=wall;
    advanced+=dt;
    if(sample>=1){rate=advanced/sample;sample=advanced=0;}
    return {steps,dt,alpha:Math.min(1,remainder/tick)};
  }
  return {
    advance, reset,
    setPaused(value){paused=!!value;queued=0;remainder=sample=advanced=0;rate=null;},
    step(){if(paused) queued=Math.min(30,queued+1);},
    get paused(){return paused;},
    get effective(){return paused?0:rate;},
    get lagging(){return !paused && slowUntil>elapsedTotal;},
    get lostSeconds(){return dropped;}
  };
}
