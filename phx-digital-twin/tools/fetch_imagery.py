"""Rebuild the PHX textures from a single dated USDA NAIP acquisition.

Run python phx-digital-twin/tools/fetch_imagery.py after installing rasterio,
numpy, pillow and opencv-python-headless. The six RGBIR GeoTIFFs are public
on Microsoft Planetary Computer. Read just the RGB windows and overview
levels needed for the airport. No key, online basemap or runtime API required.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import hashlib
import json
import math
import os
from pathlib import Path
import tempfile

import cv2
import numpy as np
from PIL import Image
import rasterio as rio
from rasterio.warp import reproject, transform_bounds
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.windows import Window

TOOLS = Path(__file__).resolve().parent
DATA = TOOLS.parent / "data"
REPORT = TOOLS / "imagery_report.json"
CONFIG = TOOLS / "imagery.config.json"
CFG = json.loads(CONFIG.read_text())
LOCAL = "+proj=tmerc +lat_0=33.434277778 +lon_0=-112.011583333 +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs"
METRO = (-6144, -6144, 6144, 6144)
FIELD = (-2650, -1862.5, 2650, 1450)  # lower edge includes the last row of square tiles
COLS, ROWS, SIZE = 8, 5, 1152
BASE = "https://naipeuwest.blob.core.windows.net/naip/v002/az"
DATE = date.fromisoformat(CFG["flown"])
CM = round(CFG["gsd_m"] * 100)
SOURCE = "USDA NAIP via Microsoft Planetary Computer"


def asset(tile):
    filename = f"m_{tile}_12_{CM:03}_{DATE:%Y%m%d}"
    return f"{BASE}/{DATE.year}/az_{CM:03}cm_{DATE.year}/{tile[:5]}/{filename}.tif"


def fetch_window(job):
    tile, name, bounds, scale, folder = job
    path = folder / f"{Path(asset(tile)).stem}_{name}.tif"
    if path.exists():
        return path
    with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT="75",
                 GDAL_HTTP_MAX_RETRY="3", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
                 GDAL_HTTP_MULTIPLEX="NO"):
        with rio.open("/vsicurl/" + asset(tile)) as src:
            if (src.crs.to_epsg() != 26912 or src.count != 4 or
                    not np.allclose(src.res, [CFG["gsd_m"]] * 2)):
                raise ValueError(f"Unexpected NAIP grid for {tile}")
            rect = src.window(*transform_bounds(LOCAL, src.crs, *bounds))
            left, top = math.floor(rect.col_off / scale) - 4, math.floor(rect.row_off / scale) - 4
            window = Window(left * scale, top * scale,
                            (math.ceil(rect.width / scale) + 10) * scale,
                            (math.ceil(rect.height / scale) + 10) * scale)
            window = window.intersection(Window(0, 0, src.width, src.height))
            w, h = round(window.width / scale), round(window.height / scale)
            pixels = src.read([1, 2, 3], window=window, out_shape=(3, h, w),
                              resampling=Resampling.bilinear)
            transform = src.window_transform(window) * rio.Affine.scale(window.width / w, window.height / h)
            with rio.open(path, "w", driver="GTiff", width=w, height=h, count=3,
                          dtype="uint8", transform=transform, crs=src.crs) as dst:
                dst.write(pixels)
    print(f"Read {tile} {name} {w} x {h}", flush=True)
    return path


def acquire(folder):
    jobs = [(t, "metro", METRO, 4, folder) for t in CFG["tiles"]]
    # The western pair of quarter quads lies outside the airfield plane.
    jobs += [(t, "field", FIELD, 1, folder) for t in CFG["tiles"] if t not in ("3311240_SW", "3311240_NW")]
    with ThreadPoolExecutor(max_workers=3) as pool:
        return list(pool.map(fetch_window, jobs))


def mosaic(paths, name, bounds, width, height):
    grid = from_bounds(*bounds, width, height)
    rgb = np.zeros((3, height, width), dtype=np.uint8)
    for path in paths:
        if path.stem.endswith("_" + name):
            with rio.open(path) as src:
                reproject(rio.band(src, [1, 2, 3]), rgb, dst_transform=grid, dst_crs=LOCAL,
                          resampling=Resampling.cubic, src_nodata=0, dst_nodata=0,
                          init_dest_nodata=False, num_threads=2)
    rgb = np.ascontiguousarray(rgb.transpose(1, 2, 0))
    # Reject missing tiles or empty strips before publishing any output.
    missing = (rgb.max(axis=2) == 0).mean()
    if missing > .0001 or rgb.std() < 10:
        raise ValueError(f"{name} coverage failed ({100 * missing:.4f}% empty)")
    print(f"{name} {width} x {height}, empty {100 * missing:.4f}%", flush=True)
    return rgb


def inputs_sha():
    return hashlib.sha256(Path(__file__).read_bytes() + CONFIG.read_bytes()).hexdigest()[:16]


def checksum(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def resize(rgb, width, height):
    return cv2.resize(rgb, (width, height), interpolation=cv2.INTER_AREA)


def sentinel_match(metro):
    # Only harmonize the outer, 10 m Sentinel-2 layer. Keep the aerial RGB.
    with Image.open(DATA / "imagery.jpg") as img:
        offset = round(img.width * .3)
        ref = np.asarray(img.convert("RGB"))[offset:-offset, offset:-offset].reshape(-1, 3)
        side = img.width - 2 * offset
    low = resize(metro, side, side).reshape(-1, 3)
    gain = np.clip(low.std(0) / np.maximum(ref.std(0), 1e-3), .5, 1.5)
    return {"gain": gain.round(4).tolist(), "offset": (low.mean(0) - ref.mean(0) * gain).round(2).tolist()}


def save(path, rgb, quality):
    Image.fromarray(rgb).save(path, quality=quality, optimize=True, subsampling=0)


def clip_pct(rgb):
    return round(float((rgb >= 254).mean() * 100), 3)


def bake(paths, dst):
    tiles = dst / "photo_tiles"
    tiles.mkdir()
    metro = mosaic(paths, "metro", METRO, 4096, 4096)
    # Use one exposure for both planes. Never stretch channels separately.
    gain = min(1.1, 244 / max(1, float(np.percentile(metro, 99.8))))
    lut = np.clip(np.rint(np.arange(256) * gain), 0, 255).astype(np.uint8)
    metro = cv2.LUT(metro, lut)
    stats = sentinel_match(metro)
    report = {
        "chosen": SOURCE, "flown": DATE.isoformat(), "native_m_per_px": CFG["gsd_m"],
        "inputs_sha": inputs_sha(), "sources": [
            {"tile": t, "url": asset(t), "stac_item": "az_" + Path(asset(t)).stem}
            for t in CFG["tiles"]
        ],
        "photo_gain": round(gain, 5), "s2_match": stats, "metro_clip_pct": clip_pct(metro)
    }
    save(dst / "photo_metro.jpg", metro, 87)
    del metro
    full = cv2.LUT(mosaic(paths, "field", FIELD, COLS * SIZE, ROWS * SIZE), lut)
    tile_m = (FIELD[2] - FIELD[0]) / COLS
    for r in range(ROWS):
        for c in range(COLS):
            tile = full[r * SIZE:(r+1) * SIZE, c * SIZE:(c+1) * SIZE]
            save(tiles / f"{r}_{c}.jpg", tile, 92)
    info = dict(x0=FIELD[0], n1=FIELD[3], tile_m=tile_m, cols=COLS, rows=ROWS, px=SIZE,
                source=SOURCE, flown=DATE.isoformat(), native_m_per_px=CFG["gsd_m"], s2_match=stats)
    (tiles / "index.json").write_text(json.dumps(info, indent=2) + "\n")
    air = full[:round(3000 / tile_m * SIZE)]
    report["airfield_clip_pct"] = clip_pct(air)
    if max(report["airfield_clip_pct"], report["metro_clip_pct"]) >= 1:
        raise ValueError("Excessive clipping in the orthophotos")
    report["airfield"] = dict(tiles=[COLS, ROWS], tile_ground_m_per_px=round(tile_m / SIZE, 4),
                              base_size=[6144, 3478], base_ground_m_per_px=round(5300 / 6144, 4))
    save(dst / "photo_airfield.jpg", resize(air, 6144, 3478), 89)
    save(dst / "photo_airfield_4k.jpg", resize(air, 4096, 2318), 86)
    report["sha256"] = {p.relative_to(dst).as_posix(): checksum(p)
                        for p in sorted(dst.rglob("*")) if p.is_file()}
    for rel in report["sha256"]:
        (DATA / rel).parent.mkdir(exist_ok=True)
        (dst / rel).replace(DATA / rel)
    REPORT.write_text(json.dumps(report, indent=2) + "\n")
    print(f"Updated {len(report['sha256'])} assets from {SOURCE}, flown {DATE}")


def main():
    if REPORT.exists() and os.environ.get("FORCE_BAKE") != "1":
        prev = json.loads(REPORT.read_text())
        hashes = prev.get("sha256", {})
        if (prev.get("inputs_sha") == inputs_sha() and len(hashes) == ROWS * COLS + 4
                and all((DATA / p).is_file() and checksum(DATA / p) == s for p, s in hashes.items())):
            print("All committed imagery files match this acquisition and pipeline.")
            return
    with tempfile.TemporaryDirectory(dir=DATA.parent) as temp:
        folder = Path(temp)
        cache = folder / "windows"
        cache.mkdir()
        paths = acquire(cache)
        out = folder / "out"
        out.mkdir()
        bake(paths, out)


if __name__ == "__main__":
    main()
