// The first frame waits for the airport's geometry and two small pictures.
// The full pictures follow one at a time, before or after that frame.
import { coreURL, photoURL } from './imagery.js';

// Everything the first frame waits for. tools/build_index.mjs writes the total
// size into the page, so the loading bar can move with the bytes received.
export const FIRST = ['data/airport.json','data/terrain.b64.txt','data/buildings.b64.txt',
  'data/imagery_first.webp','data/photo_airfield_first.webp'];

// `count` is called with the size of each piece as it arrives.
export async function readCounted(path, type, signal, count) {
  const response = await fetch(path, { signal });
  if (!response.ok) throw Error(path + ' returned ' + response.status);
  if (!count || !response.body) return response[type]();
  const counted = new TransformStream({transform(piece,out) { count(piece.length); out.enqueue(piece); }});
  return new Response(response.body.pipeThrough(counted),{headers:response.headers})[type]();
}

// Unlike fetch, the browser's bitmap decoder has no cancellation option.
// Free the caller on abort. The decode task still closes any late bitmap.
export function decodeImage(path, signal, economy=false, count=null) {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort',abort,{once:true});
    decodeTask(path,signal,economy,count).then(resolve,reject)
      .finally(()=>signal.removeEventListener('abort',abort));
  });
}

async function decodeTask(path, signal, economy, count) {
  const blob = await readCounted(path, 'blob', signal, count);
  signal.throwIfAborted();
  // Reduce the memory retained by the overview. Tiles keep native detail.
  // Use a canvas rather than a bare ImageBitmap so WebGL honors flipY.
  if (economy && typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob,{resizeWidth:2048,resizeQuality:'high'}).catch(()=>null);
    if (bitmap) {
      try {
        signal.throwIfAborted();
        const canvas = document.createElement('canvas');
        canvas.width=bitmap.width;
        canvas.height=bitmap.height;
        canvas.getContext('2d').drawImage(bitmap,0,0);
        return canvas;
      } finally { bitmap.close(); }
    }
  }
  signal.throwIfAborted();
  const objectURL = URL.createObjectURL(blob);
  const image = new Image();
  const cancel = () => image.removeAttribute('src');
  signal.addEventListener('abort', cancel, {once:true});
  try {
    signal.throwIfAborted();
    image.src = objectURL;
    await image.decode();
    signal.throwIfAborted();
    return image;
  } finally {
    signal.removeEventListener('abort', cancel);
    URL.revokeObjectURL(objectURL);
  }
}

function decodeBuffer(text) {
  const binary = atob(text.trim()), bytes = new Uint8Array(binary.length);
  for (let i=0; i<bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

// A reconnect may precede the rejection of an old offline request. Coalesce
// those notifications into one retry, only if the old request really fails.
export class PhotoRequests {
  pending = new Set();
  queued = new Set();
  retry(key) {
    if (!this.pending.has(key)) return true;
    this.queued.add(key);
    return false;
  }
  finish(key,loaded) {
    this.pending.delete(key);
    return this.queued.delete(key) && !loaded;
  }
}

export function validPhotoGrid(grid) {
  const rgb = values => Array.isArray(values) && values.length === 3 && values.every(Number.isFinite);
  const match = grid?.s2_match;
  return Number.isInteger(grid?.rows) && Number.isInteger(grid.cols) &&
    grid.rows > 0 && grid.cols > 0 && grid.rows * grid.cols <= 1024 &&
    Number.isFinite(grid.x0) && Number.isFinite(grid.n1) && Number.isFinite(grid.tile_m) && grid.tile_m > 0 &&
    (match == null || (rgb(match.gain) && rgb(match.offset)));
}

// Start each picture when the one before it is done, so the airfield does not
// share a slow line with the rest. One that hangs holds up the next for
// `patience` milliseconds only.
export function inLine(loaders, patience=6000) {
  const started = {};
  let turn = Promise.resolve();
  for (const [key,load] of Object.entries(loaders)) {
    const before = turn, done = started[key] = before.then(load).catch(() => null);
    turn = Promise.race([done, before.then(() => new Promise(next => setTimeout(next,patience)))]);
  }
  return started;
}

// In the order of what a visitor notices first.
function fullPictures({vectorOnly, compact, economy}, airfieldReady) {
  const get = url => decodeImage(url, AbortSignal.timeout(30000), economy);
  const base = {
    img: () => get(coreURL('data/imagery.webp')),
    region: () => get(coreURL('data/imagery_wide.webp')),
  };
  if (vectorOnly) return base;
  const small = () => get(photoURL('photo_airfield_4k.webp'));
  return {
    photoInfo: async () => {
      const grid = await readCounted(photoURL('photo_tiles/index.json'), 'json', AbortSignal.timeout(8000));
      if (!validPhotoGrid(grid)) throw Error('Invalid photo grid');
      return grid;
    },
    // Economy rendering keeps 2,048 pixels, which the first picture has.
    ...(airfieldReady && economy ? {} : {photoAir: () => compact ? small() : get(photoURL('photo_airfield.webp')).catch(small)}),
    img: base.img,
    photoMetro: () => get(photoURL('photo_metro.webp')),
    region: base.region,
  };
}

export async function loadAirport({vectorOnly, compact, economy, count}) {
  const signal = AbortSignal.timeout(18000);
  const [airport,terrain,buildings,img,photoAir] = await Promise.all([
    readCounted(coreURL(FIRST[0]),'json',signal,count),
    readCounted(coreURL(FIRST[1]),'text',signal,count),
    readCounted(coreURL(FIRST[2]),'text',signal,count),
    decodeImage(coreURL(FIRST[3]),signal,false,count),
    vectorOnly ? null : decodeImage(coreURL(FIRST[4]),signal,false,count).catch(() => null),
  ]);
  const loaders = fullPictures({vectorOnly,compact,economy},!!photoAir);
  return { airport, terr:decodeBuffer(terrain), bld:decodeBuffer(buildings), img, photoAir,
    photos:inLine(loaders), loaders };
}

// Reserve space before each request, including during rapid camera changes.
// Late completion of a cancelled request cannot displace a newer tile.
export class TileCache {
  constructor(cap, load, dispose) {
    this.cap = cap;
    this.load = load;
    this.dispose = dispose;
    this.tiles = new Map();
    this.bad = new Map();
    this.visible = new Set();
  }
  get busy() {
    let total = 0;
    for (const entry of this.tiles.values()) if (entry.controller) total++;
    return total;
  }
  drop(key) {
    const entry = this.tiles.get(key);
    if (!entry) return;
    this.tiles.delete(key);
    entry.controller?.abort();
    if (entry.mesh) this.dispose(entry.mesh);
  }
  update(want, now = performance.now()) {
    const next = want.slice(0, this.cap);
    this.visible = new Set(next.map(item => item.key));
    for (const [key,entry] of this.tiles) {
      if (this.visible.has(key)) entry.used = now;
      else if (entry.controller) this.drop(key);
    }
    for (const item of next) {
      if (this.busy >= 2) break;
      if (this.tiles.has(item.key) || this.bad.get(item.key)?.until > now) continue;
      if (this.tiles.size >= this.cap) {
        const old = [...this.tiles].filter(([key]) => !this.visible.has(key)).sort((a,b) => a[1].used-b[1].used);
        if (!old.length) break;
        this.drop(old[0][0]);
      }
      this.request(item, now);
    }
  }
  async request(item, now) {
    const {key} = item, controller = new AbortController();
    const entry = { used:now, controller };
    this.tiles.set(key,entry);
    const timeout = setTimeout(() => controller.abort(),8000);
    try {
      const mesh = await this.load(item, controller.signal);
      if (this.tiles.get(key) !== entry) return this.dispose(mesh);
      entry.mesh = mesh;
      this.bad.delete(key);
    } catch {
      if (this.tiles.get(key) !== entry) return;
      this.tiles.delete(key);
      const delay = Math.min(60000, (this.bad.get(key)?.delay || 500) * 2);
      this.bad.set(key,{ delay, until:performance.now()+delay });
    } finally {
      clearTimeout(timeout);
      entry.controller = null;
    }
  }
}
