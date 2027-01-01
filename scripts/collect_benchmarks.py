"""Weekly OpenAlex author-level comparison, independent of DOI citation history.

The only saved output is aggregate measurements. Missing or partial data never
become zeroes. All APIs use the existing OPENALEX_API_KEY if configured.
"""
import datetime as dt
import email.utils
import json
import math
import os
import pathlib
import random
import re
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from impact_analytics import ORCID

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "impact-data/benchmarks.json"
FIELDS = "id,orcid,works_count,cited_by_count,summary_stats,counts_by_year,topics"
PEER_FIELDS = "id,works_count,cited_by_count,summary_stats,counts_by_year"
METRICS = {
    "citations": "cited_by_count",
    "h_index": "summary_stats.h_index",
    "i10_index": "summary_stats.i10_index",
    "works": "works_count",
    "citations_per_work": None,
    "annual_citations": None,
}
GLOBAL_SAMPLE = 10000
FIELD_SAMPLE = 10000
NETWORK_LIMIT = 5000
SEED = 2017
MIN_SAMPLE = 30
MIN_DEBUT_SAMPLE = 200
METHODOLOGY_VERSION = 3


def number(v):
    return v if type(v) in (int, float) and math.isfinite(v) and v >= 0 else None


def author_id(v):
    if not isinstance(v, str):
        return None
    return v.rsplit("/", 1)[-1] if re.fullmatch(r"(?:https://openalex\.org/)?A\d+", v) else None


def initial_year(a):
    """First indexed publishing year; a citation-only year is not a publication."""
    if not isinstance(a.get("counts_by_year"), list):
        return None
    y = [r.get("year") for r in a["counts_by_year"] if isinstance(r, dict)
         and number(r.get("works_count")) and isinstance(r.get("year"), int)
         and 1000 <= r["year"] <= dt.date.today().year]
    return min(y) if y else None


def verified_initial_year(a):
    # Year bins may omit older works. Only classify complete histories.
    rows = a.get("counts_by_year")
    total = number(a.get("works_count"))
    if not isinstance(rows, list) or not total:
        return None
    if any(not isinstance(r, dict) or number(r.get("works_count")) is None
           or not isinstance(r.get("year"), int) for r in rows):
        return None
    if len({r["year"] for r in rows}) != len(rows):
        return None
    if sum(r["works_count"] for r in rows) != total:
        return None
    return initial_year(a)


def metric(a, key, annual_year):
    if key == "citations":
        return number(a.get("cited_by_count"))
    if key == "works":
        return number(a.get("works_count"))
    if key in ("h_index", "i10_index"):
        return number((a.get("summary_stats") or {}).get(key))
    if key == "citations_per_work":
        n, c = metric(a, "works", annual_year), metric(a, "citations", annual_year)
        return c / n if c is not None and n else None
    if key == "annual_citations":
        rows = a.get("counts_by_year")
        if not isinstance(rows, list) or initial_year(a) is None:
            return None
        found = [r for r in rows if isinstance(r, dict) and r.get("year") == annual_year]
        if not found:
            return 0
        return number(found[0].get("cited_by_count"))
    return None


def rank(value, less, equal, greater):
    n = less + equal + greater
    if value is None or n <= 0:
        return None
    return {"percentile": round(100 * (less + equal / 2) / n, 3),
            "below": less, "equal": equal, "above": greater, "n": n}


def estimate(value, peers, method, min_n):
    valid = [v for v in peers if v is not None]
    if value is None or len(valid) < min_n:
        return None
    valid.sort()
    below = sum(v < value for v in valid)
    above = sum(v > value for v in valid)
    result = rank(value, below, len(valid) - below - above, above)
    return {**result, "method": method, "mean": round(statistics.mean(valid), 3),
            "cutoffs": {str(p): valid[math.ceil(p * len(valid) / 100) - 1] for p in (75, 90, 95, 99)},
            "median": round(statistics.median(valid), 3), "summary_n": len(valid)}


class Client:
    def __init__(self):
        self.key = os.environ.get("OPENALEX_API_KEY", "").strip()
        if self.key:
            print("OpenAlex requests will use bearer authentication", flush=True)
        self.deadline = time.monotonic() + 18 * 60

    def get(self, path="authors", **params):
        query = urllib.parse.urlencode(params)
        url = "https://api.openalex.org/" + path + ("?" + query if query else "")
        headers = {"Accept": "application/json", "User-Agent": "JordySchol/JSproduction monthly bibliometrics"}
        if self.key:
            headers["Authorization"] = "Bearer " + self.key
        attempts = 6
        for attempt in range(attempts):
            if time.monotonic() > self.deadline:
                raise RuntimeError("OpenAlex collection reached its time limit")
            try:
                time.sleep(0.15)
                with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=20) as response:
                    return json.load(response)
            except urllib.error.HTTPError as err:
                if err.code not in (429, 500, 502, 503, 504) or attempt == attempts - 1:
                    raise RuntimeError(f"OpenAlex HTTP {err.code}") from None
                reason = f"HTTP {err.code}"
                retry = (err.headers or {}).get("Retry-After", "").strip()
            except (OSError, ValueError):
                if attempt == attempts - 1:
                    raise RuntimeError("OpenAlex connection unavailable") from None
                reason, retry = "connection or response error", ""
            delay = 5 * 2**attempt + random.uniform(0, 1)
            if retry.isdigit():
                delay = max(delay, int(retry))
            elif retry:
                try:
                    delay = max(delay, email.utils.parsedate_to_datetime(retry).timestamp() - time.time())
                except (TypeError, ValueError, OverflowError):
                    pass
            if time.monotonic() + delay >= self.deadline:
                raise RuntimeError(f"OpenAlex {reason}: retry exceeds collection time limit")
            print(f"OpenAlex {reason}, retry {attempt + 1} in {delay:.1f}s", flush=True)
            time.sleep(delay)

    def total(self, filters):
        p = {"per_page": 1, "select": "id"}
        if filters:
            p["filter"] = filters
        raw = self.get(**p)
        n = raw.get("meta", {}).get("count")
        if type(n) is not int or n < 0:
            raise RuntimeError("OpenAlex count unavailable")
        return n

    def sample(self, size, filters=""):
        # Same seed and query every month; index changes may change membership.
        collection = {}
        for page in range(1, math.ceil(size / 100) + 1):
            p = {"sample": size, "seed": SEED, "per_page": 100, "page": page, "select": PEER_FIELDS}
            if filters:
                p["filter"] = filters
            rows = self.get(**p).get("results")
            if not isinstance(rows, list):
                raise RuntimeError("OpenAlex sample incomplete")
            for row in rows:
                if author_id(row.get("id")):
                    collection[author_id(row["id"])] = row
            if len(rows) < 100:
                break
        if not collection:
            raise RuntimeError("OpenAlex sample empty")
        return list(collection.values())

    def profiles(self, ids):
        ids = sorted(ids)
        output = {}
        for start in range(0, len(ids), 80):
            batch = ids[start:start+80]
            rows = self.get(filter="openalex:" + "|".join(batch), per_page=100,
                            select=PEER_FIELDS).get("results")
            if not isinstance(rows, list):
                raise RuntimeError("OpenAlex peer lookup incomplete")
            for a in rows:
                aid = author_id(a.get("id"))
                if aid in batch:
                    output[aid] = a
        return output


def topics_of(profile):
    topics = []
    for t in sorted(profile.get("topics") or [], key=lambda t: number(t.get("count")) or 0, reverse=True):
        if not isinstance(t, dict) or not isinstance(t.get("id"), str):
            continue
        tid = t["id"].rsplit("/", 1)[-1]
        if re.fullmatch(r"T\d+", tid) and tid not in [x["id"] for x in topics]:
            topics.append({"id": tid, "name": t.get("display_name") or tid})
        if len(topics) == 3:
            break
    return topics


def network_ids(works, own):
    return {aid for w in works if isinstance(w, dict) for a in w.get("authors", [])
            if isinstance(a, dict) and (aid := author_id(a.get("id"))) and aid != own}


def select_network(ids):
    return set(random.Random(SEED).sample(sorted(ids), min(len(ids), NETWORK_LIMIT)))


def build_group(profile, peers, year, method, population=None, requested=None):
    own = author_id(profile.get("id"))
    peers = [p for p in peers if author_id(p.get("id")) != own and number(p.get("works_count"))]
    measures = {}
    for key in METRICS:
        result = estimate(metric(profile, key, year), [metric(p, key, year) for p in peers],
                          method, 1 if method == "network" else MIN_SAMPLE)
        measures[key] = result
    return {"peer_count": len(peers), "population": population, "requested": requested,
            "method": method, "metrics": measures}


def exact_ranks(client, group, profile, annual_year, filters=""):
    """Population counts for directly filterable author metrics, excluding target."""
    cond = lambda f: ",".join(x for x in (filters, f) if x)
    eligible = cond("works_count:>0")
    n = client.total(eligible)
    # The target has at least one indexed work and matches the requested topics.
    if n < 2:
        return
    group["population"] = n - 1
    for key, field in METRICS.items():
        value = metric(profile, key, annual_year)
        if field is None or value is None or value != int(value):
            continue
        # Query all three buckets independently; missing metric values must not
        # be silently assigned to the higher-than-target group. Avoid repeated
        # works_count filters by excluding zero-work profiles explicitly there.
        if field == "works_count":
            zero = client.total(cond("works_count:0"))
            less = client.total(cond(f"{field}:<{int(value)}")) - zero if value > 1 else 0
            equal = client.total(cond(f"{field}:{int(value)}")) - 1
            greater = client.total(cond(f"{field}:>{int(value)}"))
        else:
            scoped = lambda f: eligible + "," + f
            less = client.total(scoped(f"{field}:<{int(value)}")) if value else 0
            equal = client.total(scoped(f"{field}:{int(value)}")) - 1
            greater = client.total(scoped(f"{field}:>{int(value)}"))
        if min(less, equal, greater) < 0 or less + equal + greater != n - 1:
            # An unsupported filter, missing metrics, or concurrent index
            # updates can produce inconsistent counts. Keep the sampled rank.
            continue
        result = rank(value, less, equal, greater)
        if result:
            sample = group["metrics"].get(key) or {}
            group["metrics"][key] = {**result, "method": "population",
                                     "mean": sample.get("mean"), "median": sample.get("median"),
                                     "cutoffs": sample.get("cutoffs"), "summary_n": sample.get("summary_n")}


def collect(client, analytics, prior, now):
    profile = client.get("authors/https://orcid.org/" + ORCID, select=FIELDS)
    own = author_id(profile.get("id"))
    if not own or (profile.get("orcid") or "").rsplit("/", 1)[-1] != ORCID:
        raise RuntimeError("Target OpenAlex ORCID could not be verified")
    if author_id((analytics.get("author") or {}).get("id")) != own:
        raise RuntimeError("Existing impact index did not match the verified author")
    year = now.year - 1
    topics = prior.get("topics") or topics_of(profile)
    if not topics:
        raise RuntimeError("Research topic classification unavailable")
    # If profile classifications change, do not assume the target remains
    # in the fixed topic population. Keep sampled methods if it is not.
    topic_filter = "topics.id:" + "|".join(t["id"] for t in topics)
    global_sample = client.sample(GLOBAL_SAMPLE, "works_count:>0")
    field_sample = client.sample(FIELD_SAMPLE, topic_filter + ",works_count:>0")
    debut_year = 2017
    global_debut = [p for p in global_sample if verified_initial_year(p) == debut_year]
    field_debut = [p for p in field_sample if verified_initial_year(p) == debut_year]
    groups = {
        "global": build_group(profile, global_sample, year, "sample", requested=GLOBAL_SAMPLE),
        "debut2017": build_group(profile, global_debut, year, "sample", requested=GLOBAL_SAMPLE),
        "field": build_group(profile, field_sample, year, "sample", requested=FIELD_SAMPLE),
        "field2017": build_group(profile, field_debut, year, "sample", requested=FIELD_SAMPLE),
    }
    for name in ("debut2017", "field2017"):
        group = groups[name]
        group["source_status"] = "verified year bins; conditional sample"
        for key, result in group["metrics"].items():
            if result and result["n"] < MIN_DEBUT_SAMPLE:
                group["metrics"][key] = None
    for name, f in (("global", ""), ("field", topic_filter)):
        if name == "field" and not any(t["id"] in [x.get("id", "").rsplit("/",1)[-1] for x in profile.get("topics") or []] for t in topics):
            continue
        try:
            exact_ranks(client, groups[name], profile, year, f)
        except RuntimeError:
            # The sampled metrics remain explicitly labeled if the API rejects
            # a filter or counts cannot be retrieved.
            print(f"Population counts unavailable for {name}; retaining sampled metrics", file=sys.stderr)
    coverage = analytics.get("coverage") or {}
    collaborators = network_ids(analytics.get("works") or [], own)
    citing = network_ids(analytics.get("citing_works") or [], own)
    selections = {"coauthors": select_network(collaborators), "citers": select_network(citing)}
    all_profiles = client.profiles(set.union(*selections.values()))
    for name, ids, population in (("coauthors", selections["coauthors"], collaborators),
                                  ("citers", selections["citers"], citing)):
        measured = [all_profiles[i] for i in sorted(ids) if i in all_profiles]
        method = "network" if len(population) <= NETWORK_LIMIT else "sample"
        # Do not present an incomplete crawl as a full network census.
        status = ("complete" if coverage.get("citing_status") == "complete" else coverage.get("citing_status", "unknown")) if name == "citers" else ("complete" if coverage.get("openalex_works") == coverage.get("tracked_works") else "partial")
        if name == "citers" and coverage.get("citing_tracked_works") != coverage.get("tracked_works"):
            status = "partial" if status == "complete" else status
        group = build_group(profile, measured, year, method, population=len(population), requested=len(ids))
        group["source_status"] = status
        group["source_observed_at"] = coverage.get("citing_updated_at", analytics.get("updated_at")) if name == "citers" else analytics.get("updated_at")
        # A previous, stale citing graph is not a fresh comparison observation.
        if status in ("stale", "unavailable", "unknown") or (ids and len(measured) / len(ids) < .8):
            group["metrics"] = {k: None for k in METRICS}
        groups[name] = group
    return {"methodology_version": METHODOLOGY_VERSION, "month": now.strftime("%Y-%m"), "collected_at": now.isoformat(),
            "annual_year": year, "topics": topics, "target_first_year": verified_initial_year(profile),
            "target": {k: metric(profile, k, year) for k in METRICS}, "cohorts": groups,
            "source": "OpenAlex author profiles", "analytics_source_at": analytics.get("updated_at")}


def merge(history, snapshot):
    snapshots = [s for s in history.get("snapshots", []) if s.get("month") != snapshot["month"]]
    return {"schema_version": 1, "topics": snapshot["topics"], "snapshots": sorted(snapshots + [snapshot], key=lambda s: s["month"])}


def main():
    analytics = json.loads((ROOT / "impact-data/analytics.json").read_text(encoding="utf-8"))
    history = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    now = dt.datetime.now(dt.timezone.utc)
    snapshot = collect(Client(), analytics, history, now)
    result = merge(history, snapshot)
    tmp = OUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    tmp.replace(OUT)
    print("Saved monthly aggregate benchmark", snapshot["month"],
          {name: cohort["peer_count"] for name, cohort in snapshot["cohorts"].items()})


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # Avoid writing a misleading result or logging API keys or raw responses.
        print("Benchmark collection stopped:", type(exc).__name__, str(exc) if isinstance(exc, RuntimeError) else "", file=sys.stderr)
        sys.exit(1)
