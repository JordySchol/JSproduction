import pathlib, sys, unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"scripts"))
import collect_portraits as p
class Portraits(unittest.TestCase):
    def test_researcher_identity_deduplicated_and_conflicts_rejected(self):
        a={"id":"https://openalex.org/A123","orcid":"https://orcid.org/0000-0001-1234-5678"}
        b={**a,"orcid":"0000-0002-1234-5678"}
        rows={"citing_works":[{"authors":[a,a]},{"authors":[b,{"id":"evil","orcid":"no"}]}]}
        self.assertEqual(p.researcher_ids(rows),{"A123":None})
    def test_credits_sanitized(self):
        self.assertEqual(p.clean("<a>Jane &amp; Bob</a>"),"Jane & Bob")
if __name__=="__main__":unittest.main()
