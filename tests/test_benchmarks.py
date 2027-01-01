import datetime as dt
import pathlib
import sys
import unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"scripts"))
import collect_benchmarks as b


def profile(n,c,aid="A10",first=2017):
    return {"id":"https://openalex.org/"+aid,"works_count":n,"cited_by_count":c,
            "summary_stats":{"h_index":3,"i10_index":2},
            "counts_by_year":[{"year":first,"works_count":n,"cited_by_count":1},
                              {"year":2025,"works_count":0,"cited_by_count":7}]}

class Benchmarks(unittest.TestCase):
    def test_first_year(self):
        p=profile(4,20)
        p["counts_by_year"].insert(0,{"year":2016,"works_count":0,"cited_by_count":2})
        self.assertEqual(b.initial_year(p),2017)
        self.assertIsNone(b.initial_year({}))

    def test_ties(self):
        r=b.estimate(5,[0,5,5,10,None],"network",1)
        self.assertEqual(r["percentile"],50)
        self.assertEqual((r["below"],r["equal"],r["above"],r["n"]),(1,2,1,4))
        self.assertIsNone(b.estimate(5,[0,1],"sample",30))

    def test_metrics_distinguish_zero_missing(self):
        p=profile(4,20)
        self.assertEqual(b.metric(p,"annual_citations",2025),7)
        self.assertEqual(b.metric(p,"annual_citations",2024),0)
        self.assertEqual(b.metric(p,"citations_per_work",2025),5)
        self.assertIsNone(b.metric({},"annual_citations",2025))
        self.assertIsNone(b.metric({"works_count":0,"cited_by_count":4},"citations_per_work",2025))

    def test_network_unique_and_self_exclusion(self):
        self.assertEqual(b.network_ids([{"authors":[{"id":"https://openalex.org/A10"},
                                       {"id":"https://openalex.org/A20"},{"id":"A20"},{"id":None}]}],"A10"),{"A20"})
        r=b.build_group(profile(4,20),[profile(4,20),profile(2,10,"A20")],2025,"network")
        self.assertEqual(r["peer_count"],1)
        self.assertEqual(r["metrics"]["citations"]["percentile"],100)

    def test_month_merge(self):
        a={"month":"2026-12","topics":[]}
        h=b.merge({"snapshots":[{"month":"2026-11"},{"month":"2026-12","old":True}]},a)
        self.assertEqual([x["month"] for x in h["snapshots"]],["2026-11","2026-12"])
        self.assertNotIn("old",h["snapshots"][-1])

    def test_exact_population_excludes_target_and_midrank(self):
        class Client:
            def total(self,f):
                field=f.split(",")[-1]
                if f=="works_count:>0": return 10
                if field=="works_count:0": return 0
                if ":<" in field: return 2
                if ":>" in field: return 5
                return 3
        group=b.build_group(profile(5,20),[profile(1,2,"A20")],2025,"sample")
        b.exact_ranks(Client(),group,profile(5,20),2025)
        res=group["metrics"]["citations"]
        self.assertEqual((res["below"],res["equal"],res["above"],res["n"]),(2,2,5,9))
        self.assertEqual(res["method"],"population")
        self.assertAlmostEqual(res["percentile"],33.333,places=3)

    def test_inconsistent_population_buckets_do_not_replace_sample(self):
        class Client:
            def total(self, f):
                if f=="works_count:>0": return 100
                return 2
        subject=profile(5,20)
        group=b.build_group(subject,[profile(1,2,"A"+str(i+20)) for i in range(40)],2025,"sample")
        b.exact_ranks(Client(),group,subject,2025)
        self.assertEqual(group["metrics"]["citations"]["method"],"sample")

if __name__=="__main__":unittest.main()
