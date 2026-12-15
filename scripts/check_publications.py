#!/usr/bin/env python3
"""Identify *candidate* new papers by a researcher's ORCID-linked authorship.

Read-only sources: Crossref DOI metadata and OpenAlex work records.
DO NOT change the public bibliography: a human must approve any additions.

Usage:
  python scripts/check_publications.py
  python scripts/check_publications.py --self-test
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import pathlib
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
ORCID = "0000-0001-5489-2591"
ORCID_URL = "https://orcid.org/" + ORCID
AGENT = "JordyScholResearchPortfolio/1.0 (mailto:jordy.schol@gmail.com)"


def normalized_doi(value: object) -> str:
    raw = str(value or "").strip().lower()
    for prefix in ("https://doi.org/", "http://doi.org/", "https://dx.doi.org/"):
        if raw.startswith(prefix):
            return raw[len(prefix):]
    return raw


def fetch_json(url: str) -> dict:
    request = urllib.request.Request(url, headers={
        "User-Agent": AGENT, "Accept": "application/json"
    })
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                return json.load(response)
        except (TimeoutError, OSError, ValueError, urllib.error.HTTPError) as exc:
            if attempt == 2:
                raise RuntimeError("Research metadata source unavailable: " + str(exc)) from exc
            time.sleep(2 * (attempt + 1))
    raise RuntimeError("Unexpected metadata retrieval failure")


def existing_dois() -> set[str]:
    papers = json.loads((ROOT / "publications.json").read_text(encoding="utf-8"))
    outputs = json.loads((ROOT / "scholarly-outputs.json").read_text(encoding="utf-8"))
    records = papers + outputs.get("chapters", []) + outputs.get("patents", [])
    return {normalized_doi(x.get("doi")) for x in records if x.get("doi")}


def author_matches(name: str) -> bool:
    parts = name.casefold().replace(",", " ").split()
    return "schol" in parts and ("jordy" in parts or "j" in parts)


def add_candidate(results: dict, doi: str, title: str, year: int | None,
                  source: str, journal: str = "", verified: bool = False) -> None:
    doi = normalized_doi(doi)
    if not doi.startswith("10.") or not title.strip():
        return
    current = results.setdefault(doi, {
        "doi": doi, "title": title.strip(), "year": year,
        "journal": journal.strip(), "sources": [], "orcid_author_match": False
    })
    if source not in current["sources"]:
        current["sources"].append(source)
    current["orcid_author_match"] = current["orcid_author_match"] or verified
    if not current["year"] and year:
        current["year"] = year
    if not current["journal"] and journal:
        current["journal"] = journal.strip()


def crossref_candidates(results: dict) -> int:
    query = urllib.parse.urlencode({
        "filter": "orcid:" + ORCID,
        "rows": 200,
        "select": "DOI,title,author,published,issued,container-title,type"
    })
    data = fetch_json("https://api.crossref.org/works?" + query)
    items = data.get("message", {}).get("items", [])
    for item in items:
        authors = item.get("author") or []
        matched = any(
            ORCID in str(person.get("ORCID", ""))
            or author_matches((person.get("given", "") + " " + person.get("family", "")))
            for person in authors
        )
        if not matched:
            continue
        date_parts = (item.get("published") or item.get("issued") or {}).get("date-parts") or []
        year = date_parts[0][0] if date_parts and date_parts[0] else None
        add_candidate(results, item.get("DOI"), (item.get("title") or [""])[0],
                      year, "Crossref", (item.get("container-title") or [""])[0],
                      verified=matched)
    return len(items)


def openalex_candidates(results: dict) -> int:
    params = {
        "filter": "authorships.author.orcid:" + ORCID,
        "per_page": 200,
        "select": "doi,display_name,publication_year,authorships,primary_location,type"
    }
    token = os.environ.get("OPENALEX_API_KEY", "")
    if token:
        params["api_key"] = token
    data = fetch_json("https://api.openalex.org/works?" + urllib.parse.urlencode(params))
    items = data.get("results", [])
    for item in items:
        authors = item.get("authorships") or []
        matched = any(
            ORCID in str((entry.get("author") or {}).get("orcid") or "")
            or (ORCID in str(entry.get("raw_orcid") or ""))
            or author_matches(entry.get("raw_author_name") or "")
            for entry in authors
        )
        if not matched:
            continue
        journal = (((item.get("primary_location") or {}).get("source") or {})
                   .get("display_name") or "")
        add_candidate(results, item.get("doi"), item.get("display_name") or "",
                      item.get("publication_year"), "OpenAlex", journal,
                      verified=matched)
    return len(items)


def create_reports(candidates: list[dict], scanned: dict,
                   errors: list[str], output_md: pathlib.Path,
                   output_json: pathlib.Path) -> None:
    generated = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    report = {
        "generated_at": generated, "orcid": ORCID,
        "source_records_checked": scanned, "errors": errors,
        "candidates": candidates
    }
    output_json.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n",
                           encoding="utf-8")
    lines = [
        "# Publication candidates, review required", "",
        "**This is a review queue, not a publication announcement.**",
        "The site bibliography has not been changed. ",
        "Candidate DOI records are matched to the researcher's ORCID in "
        "Crossref and/or OpenAlex, and must be reviewed for authorship, "
        "publication type, date, title, and duplication before inclusion.", "",
        "- ORCID: " + ORCID_URL,
        "- Checked: " + generated,
        "- Existing DOI records compared: " + str(len(existing_dois())),
        "- Candidate DOI records: " + str(len(candidates)), "",
        "## Potential additions", ""
    ]
    if candidates:
        for entry in candidates:
            title = entry["title"].replace("\n", " ").replace("\r", " ")
            lines.extend([
                "### " + title,
                "- DOI: https://doi.org/" + entry["doi"],
                "- Year: " + str(entry["year"] or "unverified"),
                "- Venue: " + (entry["journal"] or "unverified"),
                "- Sources: " + ", ".join(entry["sources"]),
                "- ORCID/name evidence: "
                + ("record contains Schol or this ORCID" if entry["orcid_author_match"]
                   else "needs manual verification"), ""
            ])
    else:
        lines.append("No new DOI records were found in the responding sources.")
        lines.append("")
    if errors:
        lines.extend(["## Source warnings", ""])
        lines.extend("- " + e for e in errors)
        lines.append("")
    lines.extend([
        "## Required review before publishing", "",
        "1. Confirm the full author list and Jordy Schol's authorship.",
        "2. Check the official publisher version and resolve duplicate / early-view entries.",
        "3. Verify the DOI, publication year, journal, access status, and topic tags.",
        "4. Update publications.json and the static HTML together after approval.",
        "5. Preserve the existing abstract expanders, award markers, and metric badges.",
        ""
    ])
    output_md.write_text("\n".join(lines), encoding="utf-8")


def self_test() -> None:
    assert normalized_doi("https://doi.org/10.1000/ABC") == "10.1000/abc"
    assert author_matches("Jordy Schol")
    assert author_matches("Schol, J")
    assert not author_matches("Kieran Joyce")
    assert len(existing_dois()) >= 50
    print("Self-test passed")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--markdown", default="publication-candidates.md")
    parser.add_argument("--json", default="publication-candidates.json")
    args = parser.parse_args()
    if args.self_test:
        self_test()
        return 0
    known = existing_dois()
    results: dict = {}
    scanned: dict = {}
    errors: list[str] = []
    for name, callback in (("Crossref", crossref_candidates),
                           ("OpenAlex", openalex_candidates)):
        try:
            scanned[name] = callback(results)
        except Exception as exc:
            errors.append(name + ": " + str(exc))
    if not scanned:
        print("Both scholarly metadata providers failed; not filing an empty report",
              file=sys.stderr)
        return 1
    candidates = [record for doi, record in results.items() if doi not in known]
    candidates.sort(key=lambda x: (-(x["year"] or 0), x["title"].lower()))
    create_reports(candidates, scanned, errors,
                   pathlib.Path(args.markdown), pathlib.Path(args.json))
    print(f"Checked {scanned}; identified {len(candidates)} candidate DOI(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
