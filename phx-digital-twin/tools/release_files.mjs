import { readdirSync, statSync } from "node:fs";

export function releaseFiles(root = new URL("../",import.meta.url)) {
  const files = new Set(["index.html", "app.js", "adsb.js", "data/airport.json",
    "data/terrain.b64.txt", "data/buildings.b64.txt", "data/imagery.jpg",
    "data/photo_airfield.jpg", "data/photo_airfield_4k.jpg", "data/photo_metro.jpg",
    "data/photo_tiles/index.json"]);
  for (const dir of ["data","vendor"]) {
    for (const file of readdirSync(new URL(dir+"/",root),{ recursive:true })) {
      const path = dir+"/"+file.replaceAll("\\","/");
      if (statSync(new URL(path,root)).isFile()) files.add(path);
    }
  }
  return files;
}
