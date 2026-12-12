// Required assets have a deadline. The higher resolution layers can arrive
// independently, including after the first frame.
import { coreURL, photoURL } from './imagery.js';

async function read(path, type, signal) {
  const response = await fetch(path, { signal });
  if (!response.ok) throw Error(path + ' returned ' + response.status);
  return response[type]();
}

// Unlike fetch, the browser's bitmap decoder has no cancellation option.
// Free the caller on abort. The decode task still closes any late bitmap.
export function decodeImage(path, signal, economy=false) {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort',abort,{once:true});
    decodeTask(path,signal,economy).then(resolve,reject)
      .finally(()=>signal.removeEventListener('abort',abort));
  });
}

async function decodeTask(path, signal, economy) {
  const blob = await read(path, 'blob', signal);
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

export function optionalPhotos(compact,economy) {
  const get = path => decodeImage(photoURL(path), AbortSignal.timeout(12000), economy);
  const small = () => get('photo_airfield_4k.jpg');
  return {
    photoAir: () => compact ? small() : get('photo_airfield.jpg').catch(small),
    photoMetro: () => get('photo_metro.jpg'),
    photoInfo: async () => {
      const grid = await read(photoURL('photo_tiles/index.json'), 'json', AbortSignal.timeout(8000));
      if (!validPhotoGrid(grid)) throw Error('Invalid photo grid');
      return grid;
    },
  };
}

export async function loadAirport({vectorOnly, compact, economy}) {
  const signal = AbortSignal.timeout(18000);
  const core = Promise.all([
    read(coreURL('data/airport.json'),'json',signal),
    read(coreURL('data/terrain.b64.txt'),'text',signal),
    read(coreURL('data/buildings.b64.txt'),'text',signal),
    decodeImage(coreURL('data/imagery.jpg'), signal, economy),
  ]);
  const loaders = vectorOnly ? {} : optionalPhotos(compact,economy);
  const initial = {}, photos = {};
  for (const [key,load] of Object.entries(loaders)) {
    photos[key] = load().catch(() => null).then(value => (initial[key] = value));
  }
  const [airport,terrain,buildings,img] = await core;
  // Avoid baking a temporary vector surface when photography is already warm.
  // A slow metro layer or tile index never keeps the airfield waiting.
  if (photos.photoAir && !('photoAir' in initial)) {
    await Promise.race([photos.photoAir, new Promise(resolve => setTimeout(resolve,250))]);
  }
  return { airport, terr:decodeBuffer(terrain), bld:decodeBuffer(buildings), img,
    ...initial, photos, loaders };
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
