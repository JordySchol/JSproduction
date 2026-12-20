"""Small, offline regression fixtures for provenance and collection failures."""

import contextlib
import copy
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import collect_impact as collector
import impact_analytics as analytics

DATE = "2026-12-15"
STAMP = DATE + "T12:00:00+00:00"
PROFILE = {"id": "https://openalex.org/A1", "orcid": "https://orcid.org/0000-0001-5489-2591"}
PAPER = {"doi": "10.1234/example", "title": "Fixture article", "year": 2024, "tags": ["Cells"]}


def authorship(aid="A1", name="Jordy Schol", countries=None, position="first", orcid=None):
    return {"author": {"id": "https://openalex.org/" + aid if aid else None, "display_name": name, "orcid": orcid},
            "author_position": position, "countries": countries or [], "institutions": []}


def raw_work(**extra):
    return {"id": "https://openalex.org/W1", "doi": "https://doi.org/10.1234/example",
            "publication_year": 2024, "publication_date": "2024-06-01", "publication_date_precision": "month",
            "cited_by_count": 12, "fwci": 1.2, "counts_by_year": [{"year": 2024, "cited_by_count": 4}, {"year": 2025, "cited_by_count": 8}],
            "type": "article", "authorships": [authorship()], "study_designs": [], "open_access": {"is_oa": True}, **extra}


def work(**extra):
    return analytics.normalize_work(PAPER, raw_work(**extra), analytics.normalize_altmetric(None, PAPER["doi"]), PROFILE, DATE)


def citing(index, references=None, **extra):
    return {"id": "https://openalex.org/W" + str(1000 + index), "display_name": "Citing work " + str(index),
            "publication_date": "2026-01-01", "publication_year": 2026,
            "referenced_works": references or ["https://openalex.org/W1"],
            "authorships": [authorship("A2", "Researcher", ["JP", "IT"])], **extra}


def url_builder(identifier, params=None):
    return collector.openalex_url(identifier, params)


def dataset(stamp=STAMP, citing_response=None):
    response = citing_response or {"meta": {"count": 1}, "results": [citing(1)]}
    crawl = analytics.collect_citing_works([work()], PROFILE, lambda url: response, url_builder)
    return analytics.build_analytics([work()], [PAPER], {}, PROFILE, crawl, stamp)


class NormalizationTests(unittest.TestCase):
    def test_missing_and_invalid_numbers_never_become_zero(self):
        for value in (None, "0", False, True, -1, float("nan"), float("inf")):
            self.assertIsNone(analytics.number(value))
        self.assertEqual(analytics.number(0), 0)
        self.assertIsNone(analytics.count(1.5))

    def test_doi_match_is_required_for_all_work_metrics(self):
        result = work(doi="https://doi.org/10.9999/someone-else")
        self.assertIsNone(result["citations"])
        self.assertIsNone(result["fwci"])
        self.assertEqual(result["authors"], [])
        self.assertEqual(result["author_role"], "unknown")
        self.assertEqual(result["openalex_status"], "identity_mismatch")

    def test_zero_metrics_and_false_rank_flags_are_observed_values(self):
        result = work(cited_by_count=0, fwci=0, counts_by_year=[], citation_normalized_percentile={
            "value": 0, "is_in_top_1_percent": False, "is_in_top_10_percent": False})
        self.assertEqual(result["citations"], 0)
        self.assertEqual(result["fwci"], 0)
        self.assertEqual(result["percentile"], 0)
        self.assertIs(result["top_10_percent"], False)
        self.assertTrue(result["annual_counts_available"])

    def test_missing_annual_field_is_distinct_from_empty_interval(self):
        raw = raw_work()
        raw.pop("counts_by_year")
        result = analytics.normalize_work(PAPER, raw, {}, PROFILE, DATE)
        self.assertFalse(result["annual_counts_available"])
        empty = work(cited_by_count=3, counts_by_year=[])
        self.assertTrue(empty["annual_counts_available"])
        self.assertEqual(empty["annual_counts_unallocated"], 3)
        self.assertEqual(empty["counts_by_year"], [])
        self.assertFalse(work(counts_by_year=[{"year": 2025, "cited_by_count": None}])["annual_counts_available"])

    def test_year_bins_do_not_invent_precoverage_or_future_counts(self):
        result = work(counts_by_year=[{"year": 2011, "cited_by_count": 10}, {"year": 2027, "cited_by_count": 5},
                                      {"year": 2025, "cited_by_count": 3}, {"year": 2025, "cited_by_count": 3}])
        self.assertEqual(result["counts_by_year"], [{"year": 2025, "cited_by_count": 3}])
        self.assertEqual(result["annual_counts_start"], 2012)

    def test_identity_not_display_name_determines_author_role(self):
        result = work(authorships=[authorship("A99", "Jordy Schol")])
        self.assertEqual(result["author_role"], "unknown")
        self.assertEqual(work(authorships=[authorship("A1", "Different name", position="last")])["author_role"], "coauthor")
        paper = {**PAPER, "contribution": "Co-first author (equal contribution)"}
        result = analytics.normalize_work(paper, raw_work(authorships=[authorship(position="middle")]), {}, PROFILE, DATE)
        self.assertEqual(result["author_role"], "co_first")
        self.assertEqual(result["author_role_source"], "curated")
        self.assertEqual(analytics.author_role({"contribution": "equal contribution"}, [], PROFILE), ("unknown", "unknown"))

    def test_year_precision_and_study_designs_are_retained(self):
        result = work(publication_year=2023, publication_date_precision="year",
                      study_designs=[{"id": "https://openalex.org/study-designs/systematic-review", "display_name": "Systematic Review"}])
        self.assertEqual(result["year"], 2024)
        self.assertEqual(result["openalex_year"], 2023)
        self.assertEqual(result["publication_date_precision"], "year")
        self.assertEqual(result["study_designs"][0]["name"], "Systematic Review")
        self.assertTrue(result["open_access"])

    def test_author_profile_requires_matching_orcid(self):
        result = analytics.normalize_author_profile({"id": "https://openalex.org/A99", "orcid": "https://orcid.org/0000-0002-0000-0000",
                                                      "summary_stats": {"h_index": 100}, "cited_by_count": 20000})
        self.assertIsNone(result["id"])
        self.assertIsNone(result["h_index"])
        self.assertIsNone(result["citations"])

    def test_altmetric_no_key_missing_fields_and_mismatched_doi(self):
        empty = analytics.normalize_altmetric(None, PAPER["doi"])
        self.assertEqual(empty["status"], "not_configured")
        self.assertIsNone(empty["score"])
        measured = analytics.normalize_altmetric({"doi": PAPER["doi"], "score": 0, "cited_by_posts_count": 8,
                                                  "cited_by_msm_count": 2, "readers": {"mendeley": 4}, "history": {"1w": 99}}, PAPER["doi"], True)
        self.assertEqual(measured["score"], 0)
        self.assertEqual(measured["posts"], 8)
        self.assertIsNone(measured["accounts"])
        self.assertEqual(measured["source_counts"], {"cited_by_msm_count": 2})
        self.assertNotIn("history", measured)
        mismatch = analytics.normalize_altmetric({"doi": "10.1234/wrong", "score": 8}, PAPER["doi"], True)
        self.assertEqual(mismatch["status"], "identity_mismatch")
        self.assertIsNone(mismatch["score"])

    def test_country_and_self_citation_coverage(self):
        raw = citing(1, authorships=[authorship("A1", countries=["JP", "JP"]), authorship("A2", countries=["IT", "JP"])])
        result = analytics.normalize_citing_work(raw, {"W1": PAPER["doi"]}, PROFILE)
        self.assertEqual(result["countries"], ["IT", "JP"])
        self.assertIs(result["is_self_citation"], True)
        unknown = citing(2, authorships=[authorship(None, "Unknown author")])
        self.assertIsNone(analytics.normalize_citing_work(unknown, {"W1": PAPER["doi"]}, PROFILE)["is_self_citation"])

    def test_collection_counts_patent_families_not_filings(self):
        summary = analytics.collection_summary([PAPER], {"chapters": [{"year": 2024}], "patents": [{"year": 2024, "filings": ["x", "y"]}], "abstracts": [{"year": 2023}]})
        self.assertEqual(summary["patents"], 1)
        self.assertEqual(summary["by_year"][1], {"year": 2024, "articles": 1, "chapters": 1, "patents": 1, "abstracts": 0})


class CrawlTests(unittest.TestCase):
    def test_all_pages_are_fetched_not_just_first_hundred(self):
        calls = []
        def fetch(url):
            page = int(parse_qs(urlsplit(url).query)["page"][0])
            calls.append(page)
            return {"meta": {"count": 101}, "results": [citing(i) for i in (range(100) if page == 1 else [100])]}
        result = analytics.collect_citing_works([work()], PROFILE, fetch, url_builder)
        self.assertEqual(calls, [1, 2])
        self.assertEqual(len(result["works"]), 101)
        self.assertEqual(result["coverage"]["citing_status"], "complete")

    def test_overlapping_batches_are_globally_deduplicated(self):
        works = [{"openalex_id": "https://openalex.org/W" + str(i), "doi": "10.1234/" + str(i)} for i in range(1, 22)]
        references = [w["openalex_id"] for w in works]
        result = analytics.collect_citing_works(works, PROFILE, lambda url: {"meta": {"count": 1}, "results": [citing(1, references)]}, url_builder)
        self.assertEqual(len(result["works"]), 1)
        self.assertEqual(len(result["works"][0]["cites"]), 21)
        self.assertEqual(result["coverage"]["citing_expected_matches"], 2)
        self.assertEqual(result["coverage"]["citing_fetched_matches"], 2)

    def test_partial_pagination_is_explicit(self):
        def fetch(url):
            page = int(parse_qs(urlsplit(url).query)["page"][0])
            return {"meta": {"count": 101}, "results": [citing(i) for i in range(100)]} if page == 1 else None
        result = analytics.collect_citing_works([work()], PROFILE, fetch, url_builder)
        self.assertEqual(len(result["works"]), 100)
        self.assertEqual(result["coverage"]["citing_status"], "partial")
        self.assertEqual(result["coverage"]["citing_expected_matches"], 101)

    def test_zero_results_and_failed_requests_differ(self):
        zero = analytics.collect_citing_works([work()], PROFILE, lambda url: {"meta": {"count": 0}, "results": []}, url_builder)
        failed = analytics.collect_citing_works([work()], PROFILE, lambda url: None, url_builder)
        self.assertEqual(zero["coverage"]["citing_status"], "complete")
        self.assertEqual(zero["coverage"]["citing_expected_matches"], 0)
        self.assertEqual(failed["coverage"]["citing_status"], "unavailable")
        self.assertIsNone(failed["coverage"]["citing_expected_matches"])

    def test_request_budget_discloses_partial_collection(self):
        result = analytics.collect_citing_works([work()], PROFILE, lambda url: {"meta": {"count": 200}, "results": [citing(i) for i in range(100)]}, url_builder, max_requests=1)
        self.assertEqual(result["coverage"]["citing_status"], "partial")
        self.assertIn("Request budget reached", result["coverage"]["warnings"])

    def test_repeated_page_cannot_claim_completeness(self):
        result = analytics.collect_citing_works([work()], PROFILE, lambda url: {"meta": {"count": 200}, "results": [citing(i) for i in range(100)]}, url_builder)
        self.assertEqual(result["coverage"]["citing_status"], "partial")
        self.assertEqual(result["coverage"]["citing_requests"], 2)

    def test_truncated_authorships_expand_or_stay_explicit(self):
        first = citing(1, is_authors_truncated=True)
        full = citing(1, authorships=[authorship("A2"), authorship("A3")], is_authors_truncated=False)
        def fetch(url):
            return {"meta": {"count": 1}, "results": [first]} if urlsplit(url).query else full
        result = analytics.collect_citing_works([work()], PROFILE, fetch, url_builder)
        self.assertEqual(len(result["works"][0]["authors"]), 2)
        self.assertFalse(result["works"][0]["authors_truncated"])
        limited = analytics.collect_citing_works([work()], PROFILE, lambda url: {"meta": {"count": 1}, "results": [first]}, url_builder, full_author_limit=0)
        self.assertEqual(limited["coverage"]["truncated_citing_authorship_works"], 1)


class PersistenceTests(unittest.TestCase):
    def test_recent_citations_allow_declared_partial_bibliography_but_preserve_regressions(self):
        crawl = analytics.collect_citing_works([work()], PROFILE, lambda url: {"meta": {"count": 0}, "results": []}, url_builder)
        absent = analytics.normalize_work({**PAPER, "doi": "10.1234/unindexed"}, None, {}, PROFILE, DATE)
        with tempfile.TemporaryDirectory(prefix="research-impact-recent-") as directory:
            path = Path(directory) / "recent.json"
            with patch.object(collector, "RECENT_CITATIONS", path), contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                self.assertTrue(collector.save_recent_citations(crawl, [work(), absent], STAMP))
                saved = json.loads(path.read_text())
                self.assertEqual(saved["collection_works"], 2)
                self.assertEqual(saved["tracked_works"], 1)
                self.assertEqual(saved["coverage"]["bibliography_status"], "partial")
                previous = {**saved, "tracked_dois": [PAPER["doi"], "10.1234/unindexed"], "tracked_works": 2}
                path.write_text(json.dumps(previous))
                self.assertFalse(collector.save_recent_citations(crawl, [work(), absent], STAMP))
                self.assertEqual(json.loads(path.read_text()), previous)

    def test_same_day_rerun_does_not_erase_earlier_observation(self):
        old = {"date": DATE, "collected_at": DATE + "T01:00:00+00:00", "papers": {PAPER["doi"]: {"openalex_citations": 11}}}
        new = {"date": DATE, "collected_at": STAMP, "papers": {PAPER["doi"]: {"openalex_citations": 12}}}
        original = {"schema_version": 1, "snapshots": [old]}
        result = analytics.append_snapshot(original, new)
        self.assertEqual(result["snapshots"], [old, new])
        self.assertEqual(original["snapshots"], [old])
        self.assertEqual(len(analytics.append_snapshot(result, new)["snapshots"]), 2)

    def test_total_outage_preserves_data_and_original_timestamp(self):
        previous = dataset("2026-12-01T12:00:00+00:00")
        new = copy.deepcopy(previous)
        new.update({"updated_at": STAMP, "last_attempt_at": STAMP})
        new["coverage"]["openalex_works"] = 0
        new["coverage"]["warnings"] = ["Unavailable"]
        result = analytics.preserve_on_outage(new, previous)
        self.assertEqual(result["updated_at"], previous["updated_at"])
        self.assertEqual(result["last_attempt_at"], STAMP)
        self.assertEqual(result["status"], "stale")
        self.assertEqual(result["works"], previous["works"])

    def test_failed_first_upgrade_does_not_erase_legacy_metadata(self):
        previous = {"schema_version": 1, "collected_at": "2026-12-01T12:00:00+00:00", "publication_metadata": {PAPER["doi"]: {"openalex_citations": 12}}}
        new = {"schema_version": 2, "last_attempt_at": STAMP, "coverage": {"openalex_works": 0, "warnings": ["Unavailable"]}}
        result = analytics.preserve_on_outage(new, previous)
        self.assertEqual(result["publication_metadata"], previous["publication_metadata"])
        self.assertEqual(result["updated_at"], previous["collected_at"])
        self.assertEqual(result["status"], "stale")

    def test_citing_only_outage_preserves_network_at_original_date(self):
        previous = dataset("2026-12-01T12:00:00+00:00")
        failure = analytics.collect_citing_works([work()], PROFILE, lambda url: None, url_builder)
        new = analytics.build_analytics([work(cited_by_count=15)], [PAPER], {}, PROFILE, failure, STAMP)
        result = analytics.preserve_on_outage(new, previous)
        self.assertEqual(result["updated_at"], STAMP)
        self.assertEqual(result["works"][0]["citations"], 15)
        self.assertEqual(result["citing_works"], previous["citing_works"])
        self.assertEqual(result["coverage"]["citing_status"], "stale")
        self.assertEqual(result["coverage"]["citing_updated_at"], previous["updated_at"])

    def run_collector_fixture(self, unavailable=False):
        with tempfile.TemporaryDirectory(prefix="research-impact-test-") as directory, contextlib.ExitStack() as stack:
            root = Path(directory)
            for constant, name in {"WORKS": "publications.json", "OUTPUTS": "outputs.json", "HISTORY": "history.json",
                                   "ANALYTICS": "analytics.json", "RECENT_CITATIONS": "recent.json", "MANUAL": "manual.csv"}.items():
                stack.enter_context(patch.object(collector, constant, root / name))
            previous = {"schema_version": 1, "snapshots": [{"date": "2026-12-01", "collected_at": "2026-12-01T12:00:00+00:00", "papers": {PAPER["doi"]: {"openalex_citations": 10}}}]}
            collector.WORKS.write_text(json.dumps([PAPER]))
            collector.OUTPUTS.write_text("{}")
            collector.HISTORY.write_text(json.dumps(previous))
            collector.ANALYTICS.write_text(json.dumps(dataset("2026-12-01T12:00:00+00:00")))
            collector.RECENT_CITATIONS.write_text('{"previous": true}')
            collector.MANUAL.write_text("date,google_scholar,researchgate,scopus,notes\n2026-12-01,100,90,80,old readings\n")
            def fetch(url, headers=None):
                if unavailable:
                    return None
                if "authors/" in url:
                    return {**PROFILE, "cited_by_count": 15, "summary_stats": {"h_index": 2, "i10_index": 1}}
                if "metrics-api.dimensions.ai" in url:
                    return {"times_cited": 11}
                if "works/" in url:
                    return raw_work()
                if "/works?" in url:
                    return {"meta": {"count": 0}, "results": []}
                self.fail("Unexpected fixture request")
            stack.enter_context(patch.object(collector, "fetch_json", fetch))
            stack.enter_context(patch.object(collector, "utc_now", lambda: STAMP))
            stack.enter_context(patch.object(collector.time, "sleep", lambda seconds: None))
            stack.enter_context(patch.dict(os.environ, {}, clear=True))
            stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
            stack.enter_context(contextlib.redirect_stderr(io.StringIO()))
            collector.main()
            return {"history": json.loads(collector.HISTORY.read_text()), "analytics": json.loads(collector.ANALYTICS.read_text()),
                    "recent": json.loads(collector.RECENT_CITATIONS.read_text()), "previous": previous}

    def test_reporting_day_rolls_over_at_0900_japan_time(self):
        self.assertEqual(collector.reporting_date("2026-12-20T23:59:59+00:00"), "2026-12-20")
        self.assertEqual(collector.reporting_date("2026-12-21T00:00:00+00:00"), "2026-12-21")
        self.assertEqual(collector.reporting_date("2026-12-21T00:15:00+00:00"), "2026-12-21")
        self.assertEqual(collector.reporting_date("2026-12-21T08:59:59+09:00"), "2026-12-20")
        self.assertEqual(collector.reporting_date("2026-12-21T09:00:00+09:00"), "2026-12-21")
        self.assertEqual(collector.reporting_date("2027-01-01T00:00:00+00:00"), "2027-01-01")

    def test_collection_integration_keeps_old_manual_values_at_old_dates(self):
        result = self.run_collector_fixture()
        snapshots = result["history"]["snapshots"]
        self.assertEqual(len(snapshots), 2)
        self.assertEqual(snapshots[0], result["previous"]["snapshots"][0])
        self.assertIsNone(snapshots[-1]["profile_totals"]["google_scholar"])
        self.assertEqual(snapshots[-1]["profile_manual_recorded_on"], "2026-12-01")
        self.assertEqual(snapshots[-1]["papers"][PAPER["doi"]]["openalex_citations"], 12)
        self.assertIsNone(snapshots[-1]["papers"][PAPER["doi"]].get("altmetric_posts"))
        self.assertEqual(result["analytics"]["schema_version"], 2)

    def test_provider_outage_does_not_add_zero_snapshot_or_erase_recent(self):
        result = self.run_collector_fixture(unavailable=True)
        self.assertEqual(result["history"], result["previous"])
        self.assertEqual(result["recent"], {"previous": True})
        self.assertEqual(result["analytics"]["status"], "stale")


if __name__ == "__main__":
    unittest.main()



class PublicationArchiveSyncTests(unittest.TestCase):
    def test_new_publication_automatically_enters_statistics(self):
        html = ('<article class="pub archive-record" data-kind="journal" '
                'data-doi="10.1234/new" data-year="2026" data-tags="Tie2|Cells">'
                '<a class="pub-title">A newly published study</a>'
                '<span class="pub-journal">Journal of Research</span></article>')
        works, added = collector.sync_archive_to_bibliography(html, [PAPER])
        self.assertEqual(added, ["10.1234/new"])
        self.assertEqual(len(works), 2)
        self.assertEqual(works[-1]["title"], "A newly published study")
        self.assertEqual(works[-1]["tags"], ["Tie2", "Cells"])

    def test_existing_doi_retains_curated_metadata(self):
        html = ('<article data-kind="journal" data-doi="10.1234/example" data-year="2026">'
                '<a class="pub-title">Altered label</a></article>')
        works, added = collector.sync_archive_to_bibliography(html, [PAPER])
        self.assertEqual(added, [])
        self.assertEqual(len(works), 1)
        self.assertEqual(works[0]["title"], "Fixture article")

    def test_conference_abstract_not_imported_as_journal_article(self):
        html = ('<article data-kind="abstract" data-doi="10.1234/abstract" data-year="2026">'
                '<a class="pub-title">Abstract</a></article>')
        works, added = collector.sync_archive_to_bibliography(html, [PAPER])
        self.assertEqual(added, [])
        self.assertEqual(len(works), 1)
