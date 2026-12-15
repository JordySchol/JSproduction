#!/usr/bin/env python3
"""Archive dated readership data availability without fabricating usage counts."""
import csv
import datetime as dt
import json
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
CSV = ROOT / "impact-data" / "readership.csv"
OUTPUT = ROOT / "impact-data" / "readership-history.json"
PAPERS = ROOT / "publications.json"
KEYS = ("views", "downloads", "readers")


def nonnegative_int(value):
    raw = str(value or "").strip()
    return int(raw) if raw.isdecimal() else None


def summarize(rows, known_dois):
    current = {}
    for row in sorted(rows, key=lambda r: r.get("date") or ""):
        doi = str(row.get("doi") or "").strip().lower()
        doi = doi.removeprefix("https://doi.org/")
        source = str(row.get("source") or "").strip()
        day = str(row.get("date") or "")
        try:
            dt.date.fromisoformat(day)
        except ValueError:
            continue
        if not source or doi not in known_dois:
            continue
        values = {key: nonnegative_int(row.get(key)) for key in KEYS}
        if not any(value is not None for value in values.values()):
            continue
        current[(doi, source.lower())] = values

    coverage = {key: sum(row[key] is not None for row in current.values()) for key in KEYS}
    totals = {key: sum(row[key] for row in current.values() if row[key] is not None)
              if coverage[key] else None for key in KEYS}
    return {"verified_records": len(current), "coverage": coverage, "totals": totals}


def main():
    now = dt.datetime.now(ZoneInfo("Asia/Tokyo"))
    day = now.date().isoformat()
    stamp = now.isoformat(timespec="seconds")
    papers = json.loads(PAPERS.read_text(encoding="utf-8"))
    known = {str(p.get("doi") or "").lower() for p in papers if p.get("doi")}
    with CSV.open(encoding="utf-8", newline="") as handle:
        readings = list(csv.DictReader(handle))
    measurement = summarize(readings, known)
    record = {"date": day, "collected_at": stamp,
              "status": "measured" if measurement["verified_records"] else "no_verified_source_data",
              "tracked_publications": len(known), **measurement}
    if not measurement["verified_records"]:
        record["note"] = "No verified readership source data available. Null is not zero."
    history = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {
        "schema_version": 1, "snapshots": []}
    snapshots = [item for item in history.get("snapshots", []) if item.get("date") != day]
    snapshots.append(record)
    snapshots.sort(key=lambda item: item.get("date") or "")
    history.update({"schema_version": 1, "updated_at": stamp, "snapshots": snapshots})
    OUTPUT.write_text(json.dumps(history, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Readership {day}: {record['status']}; {measurement['verified_records']} verified DOI/source records")


if __name__ == "__main__":
    main()
