// Crews switch the transponder off at the gate, so a parked aircraft drops out
// of the feed while it is still there. Remember the last one heard at each gate
// until something shows that it has gone, or that the news is too old to use.
const LONGEST = 3*3600; // seconds

export function gateMemory() {
  let kept = [];
  const drop = gone => {
    const out = kept.filter(gone);
    kept = kept.filter(a => !out.includes(a));
    return out;
  };
  return {
    list: () => kept,
    // {hex, stand, x, n, radius, heard}. `stand` is empty when it was not at a gate.
    keep(aircraft) {
      if (!aircraft.stand) return false;
      drop(a => a.stand === aircraft.stand || a.hex === aircraft.hex);
      kept.push(aircraft);
      return true;
    },
    // Returns the ones to take away: heard again, replaced or too old.
    sweep: (fleet, now) => drop(a => now-a.heard > LONGEST || fleet.some(b => b.hex === a.hex ||
      b.ground && Math.hypot(b.x-a.x,b.n-a.n) < a.radius+b.radius)),
    clear: () => drop(() => true)
  };
}
