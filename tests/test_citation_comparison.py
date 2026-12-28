import pathlib
import sys
import unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "scripts"))
from collect_impact import citation_changes


def data(dois, edges, at="now", status="complete", tracked=None):
    return {"updated_at": at, "coverage": {"citing_status": status, "tracked_works": tracked or len(dois)},
            "works": [{"doi": d, "openalex_id": "W" + str(i)} for i, d in enumerate(dois)],
            "citing_works": [{"id": "https://openalex.org/" + id, "title": id, "cites": refs} for id, refs in edges]}


class ReferenceComparisonTests(unittest.TestCase):
    def setUp(self):
        self.history = {"snapshots": [{"date": "2026-12-27", "collected_at": "prior"}]}

    def test_new_references_and_same_day_refresh(self):
        before = data(["a", "b"], [("W1", ["a"])], "prior")
        now = data(["a", "b"], [("W1", ["a", "b"]), ("W2", ["a"])])
        refs, status = citation_changes(now, before, self.history, "2026-12-28")
        self.assertEqual(status["status"], "complete")
        self.assertEqual(status["from_date"], "2026-12-27")
        self.assertEqual({d: [w["id"] for w in rows] for d, rows in refs.items()},
                         {"a": ["https://openalex.org/W2"], "b": ["https://openalex.org/W1"]})
        refresh = data(["a", "b"], [("W1", ["a", "b"]), ("W2", ["a"]), ("W3", ["b"])])
        refs, _ = citation_changes(refresh, now, self.history, "2026-12-28")
        self.assertEqual(len(refs["b"]), 2)

    def test_scope_changes_and_outage(self):
        before = data(["a"], [("W1", ["a"])], "prior")
        now = data(["a", "b"], [("W1", ["a", "b"]), ("W2", ["a"])])
        refs, status = citation_changes(now, before, self.history, "2026-12-28")
        self.assertEqual(status["status"], "partial")
        self.assertEqual(status["compared_dois"], ["a"])
        self.assertNotIn("b", refs)
        refs, status = citation_changes(data(["a"], [], status="partial"), before, self.history, "2026-12-28")
        self.assertEqual((refs, status["status"]), ({}, "unavailable"))


if __name__ == "__main__":
    unittest.main()
