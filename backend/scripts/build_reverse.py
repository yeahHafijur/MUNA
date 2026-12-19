"""Repack the GeoNames populated places into quarter-degree cells for map pins."""
import gzip
import json
from collections import defaultdict
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "data"
cells = defaultdict(list)
with (root / "india-places.bin").open("rb") as src:
    for prefix, (start, size) in json.loads((root / "india-places.json").read_text()).items():
        if prefix.isdigit():  # Postal centroids can be far from the named village.
            continue
        src.seek(start)
        for row in gzip.decompress(src.read(size)).decode().splitlines():
            _, label, lat, lng = row.split("\t")
            key = f"{int(float(lat)*4)},{int(float(lng)*4)}"
            cells[key].append(f"{lat}\t{lng}\t{label}\n")

offsets = {}
with (root / "india-grid.bin").open("wb") as out:
    for key, rows in sorted(cells.items()):
        block = gzip.compress("".join(sorted(rows)).encode(), mtime=0)
        offsets[key] = [out.tell(), len(block)]
        out.write(block)
(root / "india-grid.json").write_text(json.dumps(offsets, separators=(",", ":")))
