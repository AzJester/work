"""Makes the pictures the page downloads from the masters in data/.

The masters stay as they were baked: imagery.jpg (tools/build_data.py) and
photo_*.jpg (tools/fetch_imagery.py). This tool writes WebP copies beside them,
two small first versions for the opening frame, and imagery_wide.webp, which
covers the ground out to 60 km. Run it after either bake:

    python phx-digital-twin/tools/web_images.py [s2_wide.npy]

s2_wide.npy is only needed to make imagery_wide.webp again:

    python tools/s2.py s2_wide 58.59375 60000 "S2B_{t}_20250620_0_L2A,S2B_{t}_20250627_0_L2A"

The satellite pictures get the tone of the aerial photos here (s2_match in
data/photo_tiles/index.json), so the page does not have to recolor them.
tools/web_images.json records what each copy was made from, and
tests/phx-imagery.test.mjs fails when a master changes without a new copy.
"""
import hashlib, json, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageEnhance

Image.MAX_IMAGE_PIXELS = None
HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "data"
REPORT = HERE / "web_images.json"
TILES = "photo_tiles/index.json"
# output: (master, width or 0 for full size, quality, satellite picture)
COPIES = {
    "imagery.webp": ("imagery.jpg", 0, 80, True),
    "imagery_first.webp": ("imagery.jpg", 1024, 74, True),
    "photo_airfield.webp": ("photo_airfield.jpg", 0, 80, False),
    "photo_airfield_4k.webp": ("photo_airfield_4k.jpg", 0, 80, False),
    "photo_airfield_first.webp": ("photo_airfield.jpg", 2048, 74, False),
    "photo_metro.webp": ("photo_metro.jpg", 0, 80, False),
}
WIDE, INNER = 60000.0, 15360.0  # half widths in metres of imagery_wide.webp and imagery.jpg


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def tone(image):
    match = json.loads((DATA / TILES).read_text())["s2_match"]
    a = np.asarray(image.convert("RGB")).astype(np.float32) * np.float32(match["gain"]) + np.float32(match["offset"])
    return Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8))


def copy(name):
    master, width, quality, satellite = COPIES[name]
    image = Image.open(DATA / master).convert("RGB")
    if width:
        image = image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
    if satellite:
        image = tone(image)
    image.save(DATA / name, "WEBP", quality=quality, method=6)
    inputs = [master] + ([TILES] if satellite else [])
    return name, {"made_from": {i: sha(DATA / i) for i in inputs}, "size": list(image.size), "sha256": sha(DATA / name)}


def wide(raw):
    """Give the raw satellite mosaic the look of imagery.jpg, fitted where the two overlap."""
    n = raw.shape[1]
    metres = 2 * WIDE / n
    first, last = int(np.ceil((WIDE - INNER) / metres)) + 2, int(np.floor((WIDE + INNER) / metres)) - 2
    base = Image.open(DATA / "imagery.jpg").convert("RGB")
    edge = [(-WIDE + i * metres + INNER) * base.width / (2 * INNER) for i in (first, last)]
    small = np.asarray(base.resize((last - first,) * 2, Image.BOX, box=(edge[0], edge[0], edge[1], edge[1]))).astype(np.float32)
    # Undo the last two steps of build_data.py there, saturation and then gamma.
    grey = (small @ np.float32([.299, .587, .114]))[..., None]
    plain = np.clip(grey + (small - grey) / .88, 0, 255) / 255
    out = np.empty_like(raw, np.float32)
    for band in range(3):
        x, y = plain[..., band].ravel() ** (1 / .92), raw[band, first:last, first:last].ravel().astype(np.float32)
        keep = (x > .03) & (x < .97)
        for _ in range(4):  # leave out what changed between the dates
            slope, start = np.polyfit(x[keep], y[keep], 1)
            error = y - (slope * x + start)
            keep &= np.abs(error) < 2.5 * error[keep].std()
        print(f"band {band}: agrees with imagery.jpg, r {np.corrcoef(x[keep], y[keep])[0, 1]:.3f}")
        out[band] = np.clip((raw[band] - start) / slope, 0, 1) ** .92
    image = ImageEnhance.Color(Image.fromarray((out.transpose(1, 2, 0) * 255).astype(np.uint8))).enhance(.88)
    tone(image).save(DATA / "imagery_wide.webp", "WEBP", quality=80, method=6)
    return {"made_from": {i: sha(DATA / i) for i in ("imagery.jpg", TILES)}, "size": list(image.size), "sha256": sha(DATA / "imagery_wide.webp"),
            "source": "Copernicus Sentinel-2 L2A true color, 20 and 27 June 2025"}


if __name__ == "__main__":
    report = json.loads(REPORT.read_text()) if REPORT.exists() else {}
    with ProcessPoolExecutor() as pool:
        report.update(pool.map(copy, COPIES))
    if len(sys.argv) > 1:
        report["imagery_wide.webp"] = wide(np.load(sys.argv[1]))
    REPORT.write_text(json.dumps(dict(sorted(report.items())), indent=1) + "\n")
    for name in sorted(report):
        print(f"{name:28} {(DATA / name).stat().st_size / 1e6:5.2f} MB {report[name]['size']}")
