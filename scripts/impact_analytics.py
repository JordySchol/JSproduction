"""Normalize provider observations without inventing dates, identities or zeroes.

The browser derives charts from these small records. Provider observations,
retrospective year bins and model-assigned classifications remain distinguishable.
This module has no filesystem or network side effects when imported.
"""

import copy
import datetime as dt
import math
import re

ANNUAL_START = 2012
ORCID = "0000-0001-5489-2591"
OPENALEX_WORK = re.compile(r"^https://openalex\.org/W\d+$")
OPENALEX_AUTHOR = re.compile(r"^https://openalex\.org/A\d+$")


def number(value):
    """Keep genuine zeroes, but reject booleans, strings, NaN and infinity."""
    return value if (isinstance(value, (float, int)) and not isinstance(value, bool)
                     and math.isfinite(value) and value >= 0) else None


def count(value):
    value = number(value)
    return int(value) if value is not None and value == int(value) else None


def obj(value):
    return value if isinstance(value, dict) else {}


def rows(value):
    return value if isinstance(value, list) else []


def text(value):
    return value.strip() if isinstance(value, str) and value.strip() else None


def normalize_doi(value):
    value = (text(value) or "").lower()
    value = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", value).rstrip("/")
    return value if re.fullmatch(r"10\.\d{4,9}/\S+", value) else None


def normalize_orcid(value):
    value = (text(value) or "").rstrip("/").rsplit("/", 1)[-1].upper()
    return value if re.fullmatch(r"\d{4}-\d{4}-\d{4}-\d{3}[\dX]", value) else None


def iso_date(value):
    try:
        return dt.date.fromisoformat(value).isoformat() if isinstance(value, str) else None
    except ValueError:
        return None


def canonical_id(value, kind):
    value = text(value)
    return value if value and re.fullmatch(r"https://openalex\.org/" + kind + r"\d+", value) else None


def normalize_author_profile(raw, target_orcid=ORCID):
    raw = obj(raw)
    # The ORCID lookup must resolve the intended identity, never a name match.
    valid = normalize_orcid(raw.get("orcid")) == normalize_orcid(target_orcid)
    stats = obj(raw.get("summary_stats")) if valid else {}
    return {
        "id": canonical_id(raw.get("id"), "A") if valid else None,
        "orcid": "https://orcid.org/" + target_orcid,
        "name": text(raw.get("display_name")) if valid else "Jordy Schol",
        "h_index": count(stats.get("h_index")),
        "i10_index": count(stats.get("i10_index")),
        "citations": count(raw.get("cited_by_count")) if valid else None,
        "status": "measured" if valid else "identity_mismatch" if raw else "unavailable",
        "scope": "OpenAlex author profile, which can differ from the curated DOI collection",
    }


def normalize_authors(raw_authorships):
    output = []
    for raw in rows(raw_authorships):
        raw = obj(raw)
        author = obj(raw.get("author"))
        institutions = []
        seen = set()
        for institution in rows(raw.get("institutions")):
            institution = obj(institution)
            iid = canonical_id(institution.get("id"), "I")
            name = text(institution.get("display_name"))
            country = text(institution.get("country_code"))
            country = country.upper() if country and re.fullmatch(r"[A-Za-z]{2}", country) else None
            identity = iid or (name, country)
            if identity in seen or not (iid or name):
                continue
            seen.add(identity)
            institutions.append({"id": iid, "name": name, "country_code": country})
        countries = {i["country_code"] for i in institutions if i["country_code"]}
        countries.update(c.upper() for c in rows(raw.get("countries"))
                         if isinstance(c, str) and re.fullmatch(r"[A-Za-z]{2}", c))
        output.append({
            "id": canonical_id(author.get("id"), "A"),
            "name": text(author.get("display_name")),
            "orcid": ("https://orcid.org/" + normalize_orcid(author.get("orcid")))
                     if normalize_orcid(author.get("orcid")) else None,
            "position": raw.get("author_position") if raw.get("author_position") in
                        ("first", "middle", "last") else None,
            "is_corresponding": raw.get("is_corresponding") if isinstance(raw.get("is_corresponding"), bool) else None,
            "institutions": institutions,
            "countries": sorted(countries),
        })
    return output


def is_target_author(author, profile):
    return bool((profile.get("id") and author.get("id") == profile["id"])
                or (normalize_orcid(author.get("orcid")) and
                    normalize_orcid(author.get("orcid")) == normalize_orcid(profile.get("orcid"))))


def author_role(paper, authors, profile):
    contribution = (text(paper.get("contribution")) or "").lower()
    if "co-first" in contribution or "co first" in contribution:
        return "co_first", "curated"
    if "first author" in contribution:
        return "first", "curated"
    if "coauthor" in contribution or "co-author" in contribution:
        return "coauthor", "curated"
    for author in authors:
        if is_target_author(author, profile):
            if author.get("position") == "first":
                return "first", "openalex_identity"
            if author.get("position") in ("middle", "last"):
                return "coauthor", "openalex_identity"
    return "unknown", "unknown"


def normalize_altmetric(raw, doi, configured=False):
    output = {key: None for key in ("score", "posts", "accounts", "news", "policy", "mendeley", "details_url")}
    output.update({"source_counts": {}, "status": "unavailable" if configured else "not_configured"})
    raw = obj(raw)
    if not raw:
        return output
    if raw.get("doi") and normalize_doi(raw.get("doi")) != doi:
        output["status"] = "identity_mismatch"
        return output
    fields = {"score": "score", "posts": "cited_by_posts_count", "accounts": "cited_by_accounts_count",
              "news": "cited_by_msm_count", "policy": "cited_by_policies_count"}
    for name, field in fields.items():
        output[name] = number(raw.get(field)) if name == "score" else count(raw.get(field))
    output["mendeley"] = count(obj(raw.get("readers")).get("mendeley"))
    output["source_counts"] = {key: count(value) for key, value in raw.items()
                               if re.fullmatch(r"cited_by_[a-z_]+_count", key)
                               and key not in ("cited_by_posts_count", "cited_by_accounts_count")
                               and count(value) is not None}
    details = text(raw.get("details_url"))
    if details and re.match(r"^https://(?:[A-Za-z0-9-]+\.)?altmetric\.com/", details):
        output["details_url"] = details
    if any(output[key] is not None for key in fields) or output["mendeley"] is not None or output["source_counts"]:
        output["status"] = "measured"
    # Altmetric history.1w etc. are rolling score changes, not archived scores.
    return output


def normalize_work(paper, raw, altmetric, profile, date):
    doi = normalize_doi(paper.get("doi"))
    raw = obj(raw)
    matched = bool(raw and doi and normalize_doi(raw.get("doi")) == doi and canonical_id(raw.get("id"), "W"))
    status = "measured" if matched else "identity_mismatch" if raw else "unavailable"
    raw = raw if matched else {}
    authors = normalize_authors(raw.get("authorships"))
    role, role_source = author_role(paper, authors, profile)
    citations = count(raw.get("cited_by_count"))
    end_year = dt.date.fromisoformat(date).year
    by_year = {}
    for row in rows(raw.get("counts_by_year")):
        row = obj(row)
        year, value = count(row.get("year")), count(row.get("cited_by_count"))
        if year is not None and ANNUAL_START <= year <= end_year and value is not None:
            # A duplicated API bin must not double its count.
            by_year[year] = max(value, by_year.get(year, 0))
    annual_available = isinstance(raw.get("counts_by_year"), list) and all(
        isinstance(row, dict) and count(row.get("year")) is not None
        and count(row.get("cited_by_count")) is not None for row in raw["counts_by_year"])
    percentile = obj(raw.get("citation_normalized_percentile"))
    percentile_value = number(percentile.get("value"))
    if percentile_value is not None and percentile_value > 1:
        percentile_value = None
    publication_date = iso_date(raw.get("publication_date"))
    precision = raw.get("publication_date_precision")
    precision = precision if precision in ("day", "month", "year") else None
    work = {
        "doi": doi, "title": text(paper.get("title")) or text(raw.get("display_name")),
        "year": count(paper.get("year")) or count(raw.get("publication_year")),
        "openalex_year": count(raw.get("publication_year")),
        "publication_date": publication_date,
        "publication_date_precision": precision,
        "publication_date_basis": "OpenAlex" if publication_date else "year_only" if paper.get("year") else "unavailable",
        "openalex_id": canonical_id(raw.get("id"), "W"), "openalex_status": status,
        "type": text(raw.get("type")), "tags": [t for t in rows(paper.get("tags")) if isinstance(t, str)],
        "contribution": text(paper.get("contribution")), "author_role": role, "author_role_source": role_source,
        "citations": citations, "fwci": number(raw.get("fwci")), "percentile": percentile_value,
        "top_1_percent": percentile.get("is_in_top_1_percent") if isinstance(percentile.get("is_in_top_1_percent"), bool) else None,
        "top_10_percent": percentile.get("is_in_top_10_percent") if isinstance(percentile.get("is_in_top_10_percent"), bool) else None,
        "counts_by_year": [{"year": y, "cited_by_count": n} for y, n in sorted(by_year.items())],
        "annual_counts_start": ANNUAL_START, "annual_counts_end": end_year,
        "annual_counts_available": annual_available,
        "annual_counts_unallocated": max(0, citations - sum(by_year.values())) if citations is not None and annual_available else None,
        "authors": authors, "authors_truncated": bool(raw.get("is_authors_truncated")),
        "authorships_available": bool(authors),
        "open_access": obj(raw.get("open_access")).get("is_oa") if isinstance(obj(raw.get("open_access")).get("is_oa"), bool) else None,
        "topics": [{"id": text(t.get("id")), "name": text(t.get("display_name")), "score": number(t.get("score"))}
                   for t in rows(raw.get("topics")) if isinstance(t, dict) and t.get("display_name")],
        "study_designs": [{"id": text(t.get("id")), "name": text(t.get("display_name"))}
                          for t in rows(raw.get("study_designs")) if isinstance(t, dict) and t.get("display_name")],
        "study_designs_available": isinstance(raw.get("study_designs"), list),
        "altmetric": altmetric,
    }
    return work


def normalize_citing_work(raw, tracked, profile):
    references = {ref.rsplit("/", 1)[-1] for ref in rows(raw.get("referenced_works")) if isinstance(ref, str)}
    cited = sorted({tracked[ref] for ref in references if ref in tracked})
    wid = canonical_id(raw.get("id"), "W")
    if not wid or not cited:
        return None
    authors = normalize_authors(raw.get("authorships"))
    countries = sorted({country for a in authors for country in a["countries"]})
    truncated = bool(raw.get("is_authors_truncated"))
    self_citation = True if any(is_target_author(a, profile) for a in authors) else None
    if self_citation is None and authors and not truncated:
        ids_known = bool(profile.get("id")) and all(a.get("id") for a in authors)
        orcids_known = bool(profile.get("orcid")) and all(a.get("orcid") for a in authors)
        if ids_known or orcids_known:
            self_citation = False
    doi = normalize_doi(raw.get("doi"))
    return {
        "id": wid, "doi": doi, "title": text(raw.get("display_name")) or "Untitled indexed work",
        "date": iso_date(raw.get("publication_date")), "year": count(raw.get("publication_year")),
        "journal": text(obj(obj(raw.get("primary_location")).get("source")).get("display_name")),
        "url": "https://doi.org/" + doi if doi else wid,
        "authors": authors, "countries": countries, "cites": cited,
        "is_self_citation": self_citation, "authors_truncated": truncated,
    }


def collect_citing_works(works, profile, fetch, url_builder, max_requests=160, full_author_limit=10):
    """Page through results, separately counting query matches and unique works.

    Numbered pages avoid cursor authentication requirements for small collections.
    The cap is disclosed as partial coverage, never mistaken for an empty network.
    """
    tracked = {w["openalex_id"].rsplit("/", 1)[-1]: w["doi"] for w in works if w.get("openalex_id")}
    ids = sorted(tracked)
    candidates, warnings, batch_stats = {}, [], []
    requests = successes = 0
    all_complete = bool(ids)
    select = "id,doi,display_name,publication_date,publication_year,authorships,primary_location,referenced_works,is_authors_truncated"
    for start in range(0, len(ids), 20):
        batch, seen, expected = ids[start:start + 20], set(), None
        complete, issue = False, None
        for page in range(1, 101):
            if requests >= max_requests:
                issue = "Request budget reached"
                break
            requests += 1
            response = fetch(url_builder("works", {"filter": "referenced_works:" + "|".join(batch),
                                                    "sort": "publication_date:desc", "per_page": 100,
                                                    "page": page, "select": select}))
            if not isinstance(response, dict) or not isinstance(response.get("results"), list):
                issue = "A citing-work page was unavailable"
                break
            successes += 1
            current_expected = count(obj(response.get("meta")).get("count"))
            if expected is None:
                expected = current_expected
            elif current_expected is not None and current_expected != expected:
                issue = "The source result count changed during pagination"
            records, added = response["results"], 0
            for item in records:
                item = obj(item)
                normalized = normalize_citing_work(item, tracked, profile)
                batch_refs = {r.rsplit("/", 1)[-1] for r in rows(item.get("referenced_works")) if isinstance(r, str)}
                if not normalized or not batch_refs.intersection(batch):
                    issue = "Some query results lacked a verifiable citation link"
                    continue
                wid = normalized["id"]
                if wid not in seen:
                    seen.add(wid)
                    added += 1
                existing = candidates.get(wid)
                if existing:
                    normalized["cites"] = sorted(set(normalized["cites"] + existing["cites"]))
                    if len(existing["authors"]) > len(normalized["authors"]):
                        for key in ("authors", "countries", "authors_truncated", "is_self_citation"):
                            normalized[key] = existing[key]
                candidates[wid] = normalized
            if expected is not None and len(seen) >= expected:
                complete = issue is None and len(seen) == expected
                break
            if len(records) < 100 or not added:
                if expected is None:
                    issue = "The source did not supply a result count"
                else:
                    issue = issue or "Pagination stopped before all query matches were retrieved"
                break
        if not complete:
            all_complete = False
            warnings.append(issue or "The 10,000-result numbered-pagination cap was reached")
        batch_stats.append({"tracked_works": len(batch), "expected_matches": expected,
                            "retrieved_matches": len(seen), "complete": complete})
    # Single-work responses expose full authorships. Bound extra requests so very
    # large collaborations cannot consume the scheduled job's entire runtime.
    expanded = 0
    for wid, previous in list(candidates.items()):
        if not previous["authors_truncated"] or expanded >= full_author_limit or requests >= max_requests:
            continue
        expanded += 1
        requests += 1
        raw = fetch(url_builder("works/" + wid.rsplit("/", 1)[-1]))
        full = normalize_citing_work(raw, tracked, profile) if isinstance(raw, dict) else None
        if full and full["id"] == wid and len(full["authors"]) >= len(previous["authors"]):
            full["cites"] = sorted(set(full["cites"] + previous["cites"]))
            candidates[wid] = full
    output = sorted(candidates.values(), key=lambda w: (w.get("date") or "", w["id"]), reverse=True)
    truncated_count = sum(w["authors_truncated"] for w in output)
    if truncated_count:
        warnings.append(f"{truncated_count} citing publications have truncated author lists")
    if not ids:
        warnings.append("No tracked DOI resolved to an OpenAlex work")
    expected_known = all(b["expected_matches"] is not None for b in batch_stats) and bool(batch_stats)
    return {
        "works": output,
        "coverage": {
            "citing_works": len(output), "citing_status": "complete" if all_complete else "partial" if successes else "unavailable",
            "citing_expected_matches": sum(b["expected_matches"] for b in batch_stats) if expected_known else None,
            "citing_fetched_matches": sum(b["retrieved_matches"] for b in batch_stats),
            "citing_tracked_works": len(ids), "missing_country_works": sum(not w["countries"] for w in output),
            "truncated_citing_authorship_works": truncated_count, "citing_requests": requests,
            "citing_batches": batch_stats, "warnings": sorted(set(warnings)),
            "citing_scope": "All retrieved pages in the default OpenAlex citing-work corpus; not identical to the cited_by_count corpus",
            "citing_match_basis": "Sum of per-query work matches, including overlaps between DOI batches; citing_works is globally deduplicated",
        },
    }


def collection_summary(papers, outputs):
    groups = {"articles": papers, **{key: rows(obj(outputs).get(key)) for key in ("chapters", "patents", "abstracts")}}
    by_year = {}
    for category, items in groups.items():
        for item in items:
            year = count(obj(item).get("year"))
            if year is None:
                continue
            if year not in by_year:
                by_year[year] = {"year": year, **{key: 0 for key in groups}}
            by_year[year][category] += 1
    return {**{key: len(items) for key, items in groups.items()},
            "by_year": [by_year[y] for y in sorted(by_year)],
            "basis": "Curated website records by publication year; patent families, not national filings"}


PROVENANCE = {
    "measured": "Dated provider responses. Citation counts remain source-specific. Missing values are null, not zero.",
    "derived": "Indices, shares and rankings calculated from measured records describe this curated DOI collection unless marked author profile.",
    "backfill": "counts_by_year is a current-index reconstruction by citing publication year from 2012, not observations saved in those years. Current year is incomplete. Undated citations may be absent from year bins.",
    "estimates": "Annualized rates and publication-age rates are estimates, not forecasts. Month/year-only publication dates do not support exact day-based ages. No missing weekly observations are interpolated.",
    "fwci": "OpenAlex's field-weighted citation impact is supplied by OpenAlex. It is not Elsevier/SciVal FWCI. Null denotes unavailable, zero is a valid observed value.",
    "percentile": "OpenAlex normalized percentile (0 to 1) and top-1/top-10-percent flags use OpenAlex's reference population; a ranking within this bibliography is a separate comparison.",
    "research_types": "Document type is provider metadata. OpenAlex study_designs and topics are automated classifications; an empty design list means untagged or none of the supported designs, not absence of research.",
    "authorship": "Curated first/co-first contributions take precedence. Otherwise authors match by ORCID or the ORCID-resolved OpenAlex author ID. Names alone never establish identity. Last authors count under coauthor here.",
    "network": "Publication affiliations, not current employers. Institutions and identified researchers are counted once per work. Missing identifiers and truncated authorship lists limit coverage.",
    "geography": "Countries of citing authors' affiliations, not readers or nationality. A citing work can contribute to several countries; country totals need not sum to unique citing works.",
    "self_citations": "is_self_citation identifies the tracked researcher among citing authors by ORCID/OpenAlex ID. It does not detect every shared-coauthor self-citation. Null means identity coverage is insufficient.",
    "altmetric": "Licensed Altmetric counts measure attention, not citations. Summed scores, posts or source/account counts can overlap across publications and are not unique people, impressions or audience reached. No verified audience-reached number is inferred.",
    "source_urls": ["https://help.openalex.org/data/works/attributes/", "https://help.openalex.org/data/works/citations/",
                    "https://help.openalex.org/api/paging/", "https://help.openalex.org/data/study-designs/",
                    "https://docs.altmetric.com/details-page-api/endpoints/counts/"],
}


def build_analytics(works, papers, outputs, profile, citing, collected_at):
    coverage = {
        "tracked_works": len(works), "openalex_works": sum(bool(w.get("openalex_id")) for w in works),
        "fwci_works": sum(w.get("fwci") is not None for w in works),
        "percentile_works": sum(w.get("percentile") is not None for w in works),
        "authorship_works": sum(w.get("author_role") != "unknown" for w in works),
        "annual_counts_works": sum(bool(w.get("annual_counts_available")) for w in works),
        "open_access_works": sum(w.get("open_access") is not None for w in works),
        "altmetric_works": sum(w["altmetric"].get("status") == "measured" for w in works),
        **citing["coverage"],
    }
    coverage["citing_updated_at"] = collected_at if coverage["citing_status"] != "unavailable" else None
    coverage["citing_last_attempt_at"] = collected_at
    if coverage["openalex_works"] < len(works):
        coverage["warnings"].append(f"OpenAlex metadata resolved for {coverage['openalex_works']}/{len(works)} tracked DOI records")
    status = "unavailable" if not coverage["openalex_works"] else "current" if (
        coverage["openalex_works"] == len(works) and coverage["citing_status"] == "complete") else "partial"
    return {
        "schema_version": 2, "updated_at": collected_at, "last_attempt_at": collected_at,
        "date": collected_at[:10], "status": status, "source": "OpenAlex + curated bibliography",
        "coverage": coverage, "works": works, "citing_works": citing["works"], "author": profile,
        "collection": collection_summary(papers, outputs), "provenance": copy.deepcopy(PROVENANCE),
    }


def preserve_on_outage(new, previous):
    """An older good dataset retains its observation timestamp during an outage."""
    if (new.get("coverage", {}).get("openalex_works", 0) == 0 and isinstance(previous, dict)
            and previous.get("schema_version") == 1 and previous.get("publication_metadata")):
        # A failed first upgrade must not erase previously published v1 metadata.
        # Keep the old schema intact rather than fabricate identifiers or networks.
        retained = copy.deepcopy(previous)
        retained.update({"status": "stale", "updated_at": previous.get("collected_at"),
                         "last_attempt_at": new["last_attempt_at"],
                         "last_attempt": {"status": "unavailable", "warnings": new["coverage"]["warnings"],
                                          "observed_openalex_works": 0}})
        return retained
    if (new.get("coverage", {}).get("openalex_works", 0) == 0 and isinstance(previous, dict)
            and previous.get("schema_version") == 2 and previous.get("coverage", {}).get("openalex_works", 0) > 0):
        retained = copy.deepcopy(previous)
        retained.update({"status": "stale", "last_attempt_at": new["last_attempt_at"],
                         "last_attempt": {"status": "unavailable", "warnings": new["coverage"]["warnings"],
                                          "observed_openalex_works": 0}})
        return retained
    if (new.get("coverage", {}).get("citing_status") == "unavailable" and isinstance(previous, dict)
            and previous.get("schema_version") == 2 and isinstance(previous.get("citing_works"), list)
            and previous.get("coverage", {}).get("citing_status") in ("complete", "partial", "stale")):
        retained = copy.deepcopy(new)
        current_coverage, previous_coverage = retained["coverage"], previous["coverage"]
        attempt = {"status": "unavailable", "attempted_at": new["last_attempt_at"],
                   "tracked_works": current_coverage.get("citing_tracked_works"),
                   "warnings": list(current_coverage["warnings"])}
        retained["citing_works"] = copy.deepcopy(previous["citing_works"])
        for key, value in previous_coverage.items():
            if key.startswith("citing_") or key in ("missing_country_works", "truncated_citing_authorship_works"):
                current_coverage[key] = copy.deepcopy(value)
        current_coverage.update({"citing_status": "stale", "citing_last_attempt_at": new["last_attempt_at"],
                                 "citing_updated_at": previous_coverage.get("citing_updated_at") or previous.get("updated_at"),
                                 "citing_latest_attempt": attempt})
        current_coverage["warnings"].append("Citing-work refresh failed; previous citing records retain their original observation date")
        retained["status"] = "partial"
        return retained
    return new


def append_snapshot(history, snapshot):
    """Keep prior observations, including a successful earlier run on the same day."""
    history = copy.deepcopy(history)
    snapshots = history.setdefault("snapshots", [])
    if snapshot not in snapshots:
        snapshots.append(snapshot)
    snapshots.sort(key=lambda s: (s.get("date", ""), s.get("collected_at", "")))
    history.update({"schema_version": max(1, history.get("schema_version", 1)), "updated_at": snapshot["collected_at"]})
    return history
