#!/usr/bin/env python3
"""Weekly DOI-based impact snapshots. Only verified provider values are stored."""
import csv
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HISTORY = ROOT / "impact-data" / "history.json"
MANUAL = ROOT / "impact-data" / "manual-profile-totals.csv"
WORKS = ROOT / "publications.json"
ORCID = "0000-0001-5489-2591"
USER_AGENT = "JordySchol-ResearchImpact/1.0 (noncommercial; https://github.com/JordySchol/JSproduction)"
KEYS = ("dimensions_citations", "openalex_citations", "altmetric_score")
TODAY = dt.datetime.now(dt.timezone.utc).date().isoformat()

def number(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, (float, int)) and value >= 0:
        return value
    return None

def fetch_json(url, headers=None):
    request = urllib.request.Request(
        url, headers={"User-Agent": USER_AGENT, "Accept": "application/json", **(headers or {})}
    )
    try:
        with urllib.request.urlopen(request, timeout=16) as response:
            return json.load(response)
    except (urllib.error.URLError, ValueError, TimeoutError) as error:
        print(f"Unavailable: {urllib.parse.urlsplit(url).netloc}: {type(error).__name__}", file=sys.stderr)
        return None

def openalex_url(identifier):
    key = os.environ.get("OPENALEX_API_KEY", "")
    query = urllib.parse.urlencode({"api_key": key}) if key else ""
    return "https://api.openalex.org/" + identifier + ("?" + query if query else "")

def scopus_author_total():
    key = os.environ.get("ELSEVIER_API_KEY")
    if not key:
        return None
    url = f"https://api.elsevier.com/content/author/orcid/{ORCID}?view=STANDARD"
    obj = fetch_json(url, {"X-ELS-APIKey": key})
    try:
        item = obj["author-retrieval-response"][0]
        value = item.get("coredata", {}).get("citation-count")
        return int(value) if value is not None else None
    except (TypeError, KeyError, IndexError, ValueError):
        return None

def manual_totals(day):
    if not MANUAL.exists():
        return {}
    valid = []
    with MANUAL.open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file):
            if not row.get("date") or row["date"] > day:
                continue
            try:
                dt.date.fromisoformat(row["date"])
            except ValueError:
                continue
            valid.append(row)
    if not valid:
        return {}
    row = max(valid, key=lambda item: item["date"])
    output = {}
    for key in ("google_scholar", "researchgate", "scopus"):
        raw = (row.get(key) or "").strip().replace(",", "")
        if raw:
            try:
                value = int(raw)
                if value >= 0:
                    output[key] = value
            except ValueError:
                pass
    return {"totals": output, "recorded_on": row["date"]}

def collect(papers):
    records = {}
    alt_key = os.environ.get("ALTMETRIC_API_KEY")
    for index, work in enumerate(papers, 1):
        doi = work.get("doi", "").strip().lower()
        if not doi:
            continue
        record = {"title": work.get("title", ""), "year": work.get("year"),
                  "dimensions_citations": None, "openalex_citations": None,
                  "altmetric_score": None}
        dimensions = fetch_json("https://metrics-api.dimensions.ai/doi/" + urllib.parse.quote(doi, safe="/"))
        if isinstance(dimensions, dict) and number(dimensions.get("times_cited")) is not None:
            record["dimensions_citations"] = dimensions["times_cited"]
        alex = fetch_json(openalex_url("works/" + urllib.parse.quote("https://doi.org/" + doi, safe=":/")))
        if isinstance(alex, dict) and number(alex.get("cited_by_count")) is not None:
            if (alex.get("doi") or "").lower().rstrip("/") == "https://doi.org/" + doi:
                record["openalex_citations"] = alex["cited_by_count"]
        if alt_key:
            url = ("https://api.altmetric.com/v1/doi/" +
                   urllib.parse.quote(doi, safe="/") + "?" +
                   urllib.parse.urlencode({"key": alt_key}))
            alt = fetch_json(url)
            if isinstance(alt, dict) and number(alt.get("score")) is not None:
                record["altmetric_score"] = alt["score"]
        records[doi] = record
        print(f"[{index}/{len(papers)}] {doi}: "
              f"D={record['dimensions_citations']} OA={record['openalex_citations']}"
              f" AAS={record['altmetric_score']}")
        time.sleep(0.18)
    return records

def main():
    papers = json.loads(WORKS.read_text(encoding="utf-8"))
    history = json.loads(HISTORY.read_text(encoding="utf-8"))
    latest = collect(papers)
    coverage = {key: sum(number(paper.get(key)) is not None for paper in latest.values()) for key in KEYS}
    if coverage["dimensions_citations"] == 0 and coverage["openalex_citations"] == 0:
        raise SystemExit("Neither citation provider returned data: leaving history untouched.")
    profiles = {"google_scholar": None, "researchgate": None, "scopus": None,
                "openalex_author": None}
    manual = manual_totals(TODAY)
    for key, value in manual.get("totals", {}).items():
        profiles[key] = value
    scopus = scopus_author_total()
    if scopus is not None:
        profiles["scopus"] = scopus
    alex_author = fetch_json(openalex_url("authors/https://orcid.org/" + ORCID))
    if isinstance(alex_author, dict):
        profiles["openalex_author"] = number(alex_author.get("cited_by_count"))
    snapshot = {
        "date": TODAY, "collected_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "papers": latest, "profile_totals": profiles,
        "profile_manual_recorded_on": manual.get("recorded_on"),
        "coverage": coverage
    }
    snapshots = [entry for entry in history.get("snapshots", []) if entry.get("date") != TODAY]
    snapshots.append(snapshot)
    snapshots.sort(key=lambda item: item["date"])
    history.update({"schema_version": 1, "updated_at": snapshot["collected_at"], "snapshots": snapshots})
    HISTORY.write_text(json.dumps(history, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Snapshot saved {TODAY}; coverage: {coverage}; total historical samples: {len(snapshots)}")

if __name__ == "__main__":
    main()
