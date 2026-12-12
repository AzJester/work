"""Verify KPHX against a pinned FAA APT.zip, or regenerate with --write.

Usage from phx-digital-twin
    python tools/verify_airfield.py path/to/APT.zip
Source and 1-based fixed-width fields
    https://nfdc.faa.gov/webContent/28DaySub/2026-11-26/APT.zip
    https://nfdc.faa.gov/webContent/28DaySub/2026-11-26/Layout_Data/apt_rf.txt

Review runway IDs, coordinates and fixture classes before updating the cycle.
"""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

CYCLE = "2026-11-26"
SHA256 = "f72b23f5204ea69da236be0dfb38dec17bb3516bd8c5170f0ac46ff163888b6c"
OUT = Path(__file__).resolve().parents[1] / "data/runtime/runway-survey.js"


def extract(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Unexpected FAA subscription archive. Check the cycle and hash.")
    ends = {}
    with ZipFile(path) as z, z.open("APT.txt") as records:
        for raw in records:
            if not raw.startswith(b"RWY00754.*A"):
                continue
            row = raw.decode("latin1")
            for offset in (0, 222):
                def field(start, size):
                    return row[offset+start-1:offset+start-1+size].strip()

                boolean = {"Y": True, "N": False, "": None}
                end = field(71, 3)
                item = {
                    "msl": float(field(148, 7)),              # E70
                    "centerline": boolean[field(252, 1)],    # A46
                    "approach": field(243, 8) or None,       # A49
                    "reil": boolean[field(251, 1)],          # A48
                    "visual": field(234, 5) or None,         # A43
                    "angle": float(field(158, 4)),           # A45
                }
                if field(216, 7):
                    item["displacedMsl"] = float(field(216, 7))  # E160
                ends[end] = item
    if set(ends) != {"07L", "25R", "07R", "25L", "08", "26"}:
        raise ValueError("Runway inventory changed. Review geometry before use.")
    return {"effective": CYCLE, "ends": ends}


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("archive", type=Path)
    args.add_argument("--write", action="store_true")
    opts = args.parse_args()
    body = ("// Generated from FAA APT site 00754.*A by tools/verify_airfield.py.\n"
            "// Null equipment fields are unreported, not confirmed absent.\n"
            "export const runwaySurvey = " + json.dumps(extract(opts.archive), indent=2) + ";\n")
    if opts.write:
        OUT.write_text(body)
    elif OUT.read_text() != body:
        raise SystemExit("Runway snapshot differs from FAA APT archive.")
    print(f"Verified runway data for KPHX, cycle {CYCLE}")
