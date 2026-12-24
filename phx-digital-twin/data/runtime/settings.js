// Choices kept on this device, and the units they change. Storage can be
// blocked, full or damaged. Then a choice lasts for the visit.
const KEY = 'phx-twin';
export function deviceSettings(storage) {
  let saved = {};
  try {
    const value = JSON.parse(storage().getItem(KEY));
    if (value && typeof value === 'object' && !Array.isArray(value)) saved = value;
  } catch {}
  return {
    get: (name, fallback) => Object.hasOwn(saved,name) ? saved[name] : fallback,
    set(name, value) {
      saved[name] = value;
      try { storage().setItem(KEY,JSON.stringify(saved)); } catch {}
    }
  };
}

export const usesUSUnits = language => /^en-US\b/i.test(language ?? '');

// `time` holds Phoenix time in its UTC fields, as mst() returns it.
export function clockText(time, hour12, seconds = true) {
  const h = time.getUTCHours(), two = v => String(v).padStart(2,'0');
  const rest = ':'+two(time.getUTCMinutes())+(seconds ? ':'+two(time.getUTCSeconds()) : '');
  return hour12 ? (h%12 || 12)+rest+(h < 12 ? ' AM' : ' PM') : two(h)+rest;
}
export const temperature = (celsius, us) => (Math.round(us ? celsius*9/5+32 : celsius) || 0)+(us ? '°F' : '°C');
export function distance(metres, us) {
  const value = metres/(us ? 1609.344 : 1000);
  return (value < 9.95 ? Number(value.toFixed(1)) : Math.round(value))+(us ? ' mi' : ' km');
}
