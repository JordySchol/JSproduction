#!/usr/bin/env python3
"""Daily provider observations with 15-minute research-impact refreshes."""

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
from html.parser import HTMLParser

from impact_analytics import (
    ORCID, append_snapshot, build_analytics, collect_citing_works, count,
    normalize_altmetric, normalize_author_profile, normalize_doi, normalize_work,
    number, preserve_on_outage,
)

ROOT = Path(__file__).resolve().parents[1]
HISTORY = ROOT / "impact-data" / "history.json"
MANUAL = ROOT / "impact-data" / "manual-profile-totals.csv"
WORKS = ROOT / "publications.json"
OUTPUTS = ROOT / "scholarly-outputs.json"
ANALYTICS = ROOT / "impact-data" / "analytics.json"
RECENT_CITATIONS = ROOT / "impact-data" / "recent-citations.json"
USER_AGENT = "JordySchol-ResearchImpact/2.0 (noncommercial; https://github.com/JordySchol/JSproduction)"
KEYS = ("dimensions_citations", "openalex_citations")
# Reporting days roll over at 09:00 JST, corresponding to midnight UTC.
# Actual observation timestamps remain in UTC.
def reporting_date(stamp):
    instant = dt.datetime.fromisoformat(stamp).astimezone(dt.timezone.utc)
    return instant.date().isoformat()


TODAY = reporting_date(dt.datetime.now(dt.timezone.utc).isoformat())

# A finite budget and host-specific circuit breakers keep scheduled jobs bounded.
# Authentication, outage and quota errors are logged without URLs or API secrets.
FETCH_DEADLINE = None
HOST_FAILURES = {}
BLOCKED_HOSTS = set()
FETCH_WARNINGS = set()


def utc_now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def fetch_json(url, headers=None):
    host = urllib.parse.urlsplit(url).hostname or "provider"
    if host in BLOCKED_HOSTS:
        return None
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT,
                                                   "Accept": "application/json", **(headers or {})})
    for attempt in range(2):
        remaining = FETCH_DEADLINE - time.monotonic() if FETCH_DEADLINE is not None else 12
        if remaining <= 1:
            FETCH_WARNINGS.add("Collection time budget reached; uncollected fields remain unavailable")
            return None
        transient = False
        try:
            with urllib.request.urlopen(request, timeout=min(12, remaining)) as response:
                result = json.load(response)
            HOST_FAILURES[host] = 0
            return result
        except urllib.error.HTTPError as error:
            code = error.code
            # A DOI absent from an index is a missing value, not a host outage.
            if code == 404:
                return None
            if code in (401, 403):
                BLOCKED_HOSTS.add(host)
                FETCH_WARNINGS.add(f"{host}: authorized access was unavailable")
            transient = code == 429 or 500 <= code < 600
            reason = "HTTP " + str(code)
        except (urllib.error.URLError, ValueError, TimeoutError, OSError) as error:
            reason = type(error).__name__
            transient = not isinstance(error, ValueError)
        if transient and attempt == 0:
            time.sleep(1)
            continue
        HOST_FAILURES[host] = HOST_FAILURES.get(host, 0) + 1
        if HOST_FAILURES[host] >= 3:
            BLOCKED_HOSTS.add(host)
            FETCH_WARNINGS.add(f"{host}: repeated failures stopped further requests in this run")
        print(f"Unavailable: {host}: {reason}", file=sys.stderr)
        return None
    return None


def openalex_url(identifier, params=None):
    params = dict(params or {})
    key = os.environ.get("OPENALEX_API_KEY", "")
    if key:
        params["api_key"] = key
    query = urllib.parse.urlencode(params)
    return "https://api.openalex.org/" + identifier + ("?" + query if query else "")


def scopus_author_total():
    key = os.environ.get("ELSEVIER_API_KEY")
    if not key:
        return None
    response = fetch_json(f"https://api.elsevier.com/content/author/orcid/{ORCID}?view=STANDARD",
                          {"X-ELS-APIKey": key})
    try:
        value = response["author-retrieval-response"][0].get("coredata", {}).get("citation-count")
        return count(int(value)) if value is not None else None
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


def curated_papers(data):
    """A DOI occurs once in collection-level measures, regardless of letter case."""
    output, seen = [], set()
    for paper in data if isinstance(data, list) else []:
        if not isinstance(paper, dict):
            continue
        doi = normalize_doi(paper.get("doi"))
        if not doi or doi in seen:
            continue
        seen.add(doi)
        output.append({**paper, "doi": doi})
    return output



class ArchiveJournalParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.records = []
        self.paper = None
        self.capture = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get("class", "").split()
        if tag == "article" and attrs.get("data-kind") == "journal" and attrs.get("data-doi"):
            self.paper = {
                "doi": normalize_doi(attrs["data-doi"]),
                "year": int(attrs["data-year"]) if attrs.get("data-year", "").isdigit() else None,
                "title": "", "journal": "",
                "tags": [tag for tag in attrs.get("data-tags", "").split("|") if tag],
            }
        if self.paper and tag in ("span", "a"):
            if "pub-title" in classes:
                self.capture = "title"
            elif "pub-journal" in classes:
                self.capture = "journal"

    def handle_data(self, value):
        if self.paper and self.capture:
            self.paper[self.capture] += value

    def handle_endtag(self, tag):
        if self.paper and self.capture and tag in ("a", "span"):
            self.capture = None
        if self.paper and tag == "article":
            p = self.paper
            p["title"] = p["title"].strip()
            p["journal"] = p["journal"].strip()
            if p["doi"] and p["title"] and p["year"]:
                p["url"] = "https://doi.org/" + p["doi"]
                self.records.append(p)
            self.paper = None
            self.capture = None


def sync_archive_to_bibliography(html, bibliography):
    parser = ArchiveJournalParser()
    parser.feed(html)
    papers = curated_papers(bibliography)
    existing = {p["doi"] for p in papers}
    added = []
    for paper in parser.records:
        if paper["doi"] not in existing:
            papers.append(paper)
            added.append(paper["doi"])
            existing.add(paper["doi"])
    return papers, added


def collect(papers, profile, date=TODAY):
    records, works = {}, []
    for index, paper in enumerate(papers, 1):
        doi = paper["doi"]
        dimensions = fetch_json("https://metrics-api.dimensions.ai/doi/" + urllib.parse.quote(doi, safe="/"))
        # Resolve metadata and counts together. The citing crawl reuses this ID.
        alex = fetch_json(openalex_url("works/" + urllib.parse.quote("https://doi.org/" + doi, safe=":/")))
        # Altmetric collection disabled; preserve any existing archived observations.
        attention = normalize_altmetric(None, doi, configured=False)
        work = normalize_work(paper, alex, attention, profile, date)
        record = {
            "title": paper.get("title", ""), "year": paper.get("year"),
            "dimensions_citations": count(dimensions.get("times_cited")) if isinstance(dimensions, dict) else None,
            "openalex_citations": work["citations"],
        }
        records[doi] = record
        works.append(work)
        print(f"[{index}/{len(papers)}] {doi}: D={record['dimensions_citations']} "
              f"OA={record['openalex_citations']}")
        time.sleep(0.12)
    return records, works


def write_json(path, value):
    """Replace a complete JSON document atomically; never expose half a snapshot."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    temporary.replace(path)


def save_recent_citations(citing, works, collected_at):
    """Keep the 50-citation feature on the same fully paginated data."""
    coverage = {**citing["coverage"], "tracked_works": len(works),
                "openalex_works": citing["coverage"]["citing_tracked_works"],
                "bibliography_status": "complete" if citing["coverage"]["citing_tracked_works"] == len(works) else "partial"}
    if coverage["citing_status"] != "complete":
        print("Citing-work crawl incomplete: preserving the previous recent-citations file", file=sys.stderr)
        return False
    resolved_dois = {w["doi"] for w in works if w.get("openalex_id")}
    previous = read_optional(RECENT_CITATIONS, {})
    prior_dois = set(previous.get("tracked_dois", []))
    current_dois = {w["doi"] for w in works}
    lost_dois = (prior_dois & current_dois) - resolved_dois
    prior_count = count(previous.get("tracked_works"))
    if lost_dois or (not prior_dois and prior_count is not None and len(resolved_dois) < min(prior_count, len(works))):
        print("Resolved DOI coverage regressed: preserving the previous recent-citations file", file=sys.stderr)
        return False
    by_doi = {work["doi"]: work for work in works}
    entries = []
    for item in citing["works"][:50]:
        entries.append({
            "openalex_id": item["id"], "title": item["title"], "date": item["date"], "year": item["year"],
            "authors": [a["name"] for a in item["authors"] if a.get("name")],
            "journal": item["journal"] or "", "doi": "https://doi.org/" + item["doi"] if item["doi"] else "",
            "url": item["url"], "cites": [{"doi": doi, "title": by_doi[doi]["title"]} for doi in item["cites"]],
        })
    write_json(RECENT_CITATIONS, {"source": "OpenAlex", "updated_at": collected_at,
                                "date_basis": "publication_date", "tracked_works": coverage["citing_tracked_works"],
                                "tracked_dois": sorted(resolved_dois), "collection_works": len(works),
                                "coverage": coverage, "citations": entries})
    print(f"Recent citations: {len(entries)} citing papers; {coverage['citing_tracked_works']} tracked works resolved")
    return True


def read_optional(path, default):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def citation_changes(current, previous, history, day):
    """Compare complete OpenAlex crawls, retaining evidence of the compared DOI scope."""
    prior = max((s for s in history.get("snapshots", []) if s["date"] < day),
                key=lambda s: s["date"], default=None)
    unavailable = {"status": "unavailable", "source": "OpenAlex"}
    if not prior or not previous or current["coverage"].get("citing_status") != "complete":
        return {}, unavailable
    baseline = previous.get("citation_baseline", {})
    def resolved(data):
        return {w["doi"] for w in data.get("works", []) if w.get("openalex_id")}
    def edges(data):
        for work in data.get("citing_works", []):
            for doi in work["cites"]:
                yield work["id"].split("/")[-1] + "|" + doi, doi, work
    if previous.get("updated_at") == prior["collected_at"] and previous["coverage"].get("citing_status") == "complete":
        baseline = {"at": prior["collected_at"], "edges": sorted(k for k, _, _ in edges(previous)),
                    "dois": sorted(resolved(previous))}
    if baseline.get("at") != prior["collected_at"] or not baseline.get("dois"):
        return {}, unavailable
    current["citation_baseline"] = baseline
    known = set(baseline["edges"])
    scope = resolved(current)
    compared = scope.intersection(baseline["dois"])
    if not compared:
        return {}, unavailable
    result = {}
    for key, doi, work in edges(current):
        if doi in compared and key not in known:
            result.setdefault(doi, []).append({"id": work["id"], "title": work["title"],
                                               "url": work.get("url") or work["id"]})
    return result, {"status": "complete" if compared == scope == set(baseline["dois"]) and
                    len(compared) == current["coverage"].get("tracked_works") else "partial",
                    "source": "OpenAlex", "from_date": prior["date"],
                    "compared_dois": sorted(compared)}

def main():
    global FETCH_DEADLINE
    FETCH_DEADLINE = time.monotonic() + 13 * 60
    HOST_FAILURES.clear()
    BLOCKED_HOSTS.clear()
    FETCH_WARNINGS.clear()
    started_at = utc_now()
    day = reporting_date(started_at)
    bibliography = json.loads(WORKS.read_text(encoding="utf-8"))
    archive = ROOT / "publications.html"
    if archive.exists():
        papers, added = sync_archive_to_bibliography(archive.read_text(encoding="utf-8"), bibliography)
        if added:
            write_json(WORKS, papers)
            print("Added journal DOIs from Publications page: " + ", ".join(added))
    else:
        papers = curated_papers(bibliography)
    if not papers:
        raise SystemExit("No valid curated DOI records: preserving all existing impact data.")
    history = read_optional(HISTORY, {"schema_version": 1, "snapshots": []})
    previous_analytics = read_optional(ANALYTICS, None)
    outputs = read_optional(OUTPUTS, {})
    profile = normalize_author_profile(fetch_json(openalex_url("authors/https://orcid.org/" + ORCID)))
    latest, works = collect(papers, profile, date=day)
    coverage = {key: sum(number(paper.get(key)) is not None for paper in latest.values()) for key in KEYS}
    citing = collect_citing_works(works, profile, fetch_json, openalex_url)
    collected_at = utc_now()
    analytics = build_analytics(works, papers, outputs, profile, citing, collected_at)
    analytics["coverage"]["warnings"].extend(sorted(FETCH_WARNINGS))
    analytics["collection_started_at"] = started_at
    analytics["date"] = day
    new_refs, reference_comparison = citation_changes(analytics, previous_analytics, history, day)
    write_json(ANALYTICS, preserve_on_outage(analytics, previous_analytics))
    if coverage["dimensions_citations"] == 0 and coverage["openalex_citations"] == 0:
        # Publish the outage status without manufacturing a new zero-valued sample.
        print("::warning::Neither citation provider returned data; history and recent citations were preserved.")
        return
    save_recent_citations(citing, works, collected_at)
    profiles = {"google_scholar": None, "researchgate": None, "scopus": None,
                "openalex_author": profile["citations"]}
    manual = manual_totals(day)
    profile_provenance = {}
    # Older imports already appear in the CSV graph at their real observation date.
    # Do not copy the last imported total into every daily observation.
    if manual.get("recorded_on") == day:
        for key, value in manual.get("totals", {}).items():
            profiles[key] = value
            profile_provenance[key] = {"source": "manual CSV", "recorded_on": day}
    scopus = scopus_author_total()
    if scopus is not None:
        profiles["scopus"] = scopus
        profile_provenance["scopus"] = {"source": "Elsevier author API", "recorded_on": day}
    if profile["citations"] is not None:
        profile_provenance["openalex_author"] = {"source": "OpenAlex author API", "recorded_on": day}
    snapshot = {
        "date": day, "collected_at": collected_at, "collection_started_at": started_at,
        "new_references": new_refs, "reference_comparison": reference_comparison, "papers": latest, "profile_totals": profiles,
        "profile_manual_recorded_on": manual.get("recorded_on"), "profile_provenance": profile_provenance,
        "coverage": coverage,
    }
    # Keep one observation per reporting day starting at 09:00 JST; 15-minute refreshes replace that day only.
    # Preserve an earlier observation if the new collection loses provider coverage.
    same_day = [item for item in history.get("snapshots", []) if item.get("date") == day]
    if any(any(item.get("coverage", {}).get(key, 0) > coverage.get(key, 0) for key in ("dimensions_citations", "openalex_citations")) for item in same_day):
        print("Preserving earlier daily snapshot with better provider coverage.")
    else:
        history["snapshots"] = [item for item in history.get("snapshots", []) if item.get("date") != day]
        history = append_snapshot(history, snapshot)
    write_json(HISTORY, history)
    print(f"Snapshot saved {day}; coverage: {coverage}; historical observations: {len(history['snapshots'])}")
    print(f"Analytics: {analytics['coverage']['openalex_works']}/{len(papers)} works; "
          f"{citing['coverage']['citing_works']} unique citing works; {citing['coverage']['citing_status']} crawl")


if __name__ == "__main__":
    main()
