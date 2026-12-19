"""Build the offline India index from GeoNames dump/IN.zip and zip/IN.zip."""
import gzip
import io
import json
import re
import sys
import zipfile
from collections import defaultdict
from pathlib import Path


def records(filename):
    with zipfile.ZipFile(filename) as archive, archive.open("IN.txt") as src:
        for line in io.TextIOWrapper(src, encoding="utf8"):
            yield line.rstrip("\r\n").split("\t")


def normalize(value):
    return re.sub("[^a-z0-9]", "", value.lower())


def build(places, postal):
    states, districts = {}, {}
    for r in records(places):
        if r[7] == "ADM1":
            states[r[10]] = r[2]
        elif r[7] == "ADM2":
            districts[r[10], r[11]] = r[2]

    buckets = defaultdict(list)

    def add(name, district, state, lat, lng, priority, pin=""):
        key = pin or normalize(name)
        if len(key) < 3 or not lat or not lng:
            return
        if not (6 <= float(lat) <= 38 and 68 <= float(lng) <= 98):
            return
        label = ", ".join(dict.fromkeys(x for x in (name, district, state) if x))
        if pin:
            label += " " + pin + " (approximate)"
        buckets[key[:3]].append((key, -priority, label, lat, lng))

    for r in records(places):
        if r[6] != "P" or r[7] in ("PPLH", "PPLQ", "PPLW"):
            continue
        add(r[2], districts.get((r[10], r[11])), states.get(r[10]), r[4], r[5], int(r[14] or 0))
    for r in records(postal):
        if len(r) >= 11 and re.fullmatch(r"\d{6}", r[1]):
            add(r[2], r[5], r[3], r[9], r[10], 0, r[1])

    root = Path(__file__).resolve().parents[1] / "data"
    offsets = {}
    with (root / "india-places.bin").open("wb") as output:
        for prefix, rows in sorted(buckets.items()):
            block = "".join(f"{key}\t{label}\t{lat}\t{lng}\n"
                            for key, _, label, lat, lng in sorted(set(rows)))
            compressed = gzip.compress(block.encode(), compresslevel=6, mtime=0)
            offsets[prefix] = [output.tell(), len(compressed)]
            output.write(compressed)
    (root / "india-places.json").write_text(json.dumps(offsets, separators=(",", ":")), encoding="utf8")
    print(sum(map(len, buckets.values())), "records,", len(offsets), "prefixes")


if __name__ == "__main__":
    build(*sys.argv[1:])
