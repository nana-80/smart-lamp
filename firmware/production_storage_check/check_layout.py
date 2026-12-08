"""Validate candidate partition safety properties without touching a device."""
import csv
from pathlib import Path

path = Path(__file__).with_name("partitions-secure.csv")
with path.open(newline="", encoding="utf-8") as stream:
    rows = [row for row in csv.reader(line for line in stream if not line.lstrip().startswith("#")) if row]

parts = {}
for row in rows:
    if len(row) != 6:
        raise ValueError("Malformed partition row")
    name, kind, subtype, offset, size, flags = (value.strip() for value in row)
    start, length = int(offset, 0), int(size, 0)
    if name in parts or start % 4096 or length <= 0 or length % 4096:
        raise ValueError("Duplicate or unaligned partition")
    if kind == "app" and start % 65536:
        raise ValueError("Application partition must be 64 KiB aligned")
    parts[name] = (kind, subtype, start, length, flags)

ordered = sorted(parts.items(), key=lambda item: item[1][2])
for (left_name, left), (right_name, right) in zip(ordered, ordered[1:]):
    if left[2] + left[3] > right[2]:
        raise ValueError(f"Overlapping partitions: {left_name}, {right_name}")
if not ordered or ordered[-1][1][2] + ordered[-1][1][3] > 0x400000:
    raise ValueError("Partition exceeds 4 MiB flash")
if parts.get("nvs", ())[:2] != ("data", "nvs") or parts.get("otadata", ())[:2] != ("data", "ota"):
    raise ValueError("Missing default NVS or OTA metadata")
if parts.get("nvs_keys", ())[:2] != ("data", "nvs_keys") or parts["nvs_keys"][3:] != (4096, "encrypted"):
    raise ValueError("NVS keys must have a dedicated encrypted 4 KiB partition")
if parts.get("app0", ())[:2] != ("app", "ota_0") or parts.get("app1", ())[:2] != ("app", "ota_1") or parts["app0"][3] != parts["app1"][3]:
    raise ValueError("Two equally sized OTA application slots are required")
if any(part[1] == "coredump" for part in parts.values()):
    raise ValueError("Unexpected persistent core dump partition")
print(f"PASS: encrypted NVS key partition; two {parts['app0'][3]}-byte OTA slots; no overlapping partitions")
