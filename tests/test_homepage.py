import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location("homepage", pathlib.Path(__file__).resolve().parents[1]/"scripts/update_homepage.py")
home = importlib.util.module_from_spec(spec)
spec.loader.exec_module(home)
CHANNEL = "UC" + "a"*22
OTHER = "UC" + "b"*22

def feed(*videos):
    entries = []
    for video, day, title, channel in videos:
        entries.append(f"<entry><yt:videoId>{video}</yt:videoId><yt:channelId>{channel}</yt:channelId><title>{title}</title><published>{day}T00:00:00Z</published></entry>")
    return (f'<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015"><yt:channelId>{CHANNEL}</yt:channelId>'+"".join(entries)+"</feed>").encode()

class HomepageTests(unittest.TestCase):
    def test_channel_metadata(self):
        self.assertEqual(home.channel_from_page('{"externalId":"'+CHANNEL+'"}'), CHANNEL)
        with self.assertRaises(ValueError):
            home.channel_from_page("Unrelated video link")
    def test_latest_public_upload(self):
        xml = feed(("AAAAAAAAAAA","2026-01-02","New",CHANNEL),("BBBBBBBBBBB","2026-01-01","Old",CHANNEL),("CCCCCCCCCCC","2026-01-03","Different channel",OTHER))
        self.assertEqual(home.latest_video(xml,CHANNEL)["video_id"],"AAAAAAAAAAA")
        with self.assertRaises(ValueError):
            home.latest_video(xml,OTHER)
    def test_feed_identifier_without_prefix(self):
        xml = feed(("AAAAAAAAAAA","2026-01-02","New",CHANNEL))
        # Real feeds may carry the 22-character identifier in atom:id.
        xml = xml.replace(f"<yt:channelId>{CHANNEL}</yt:channelId>".encode(), f"<id>yt:channel:{CHANNEL[2:]}</id>".encode(), 1)
        self.assertEqual(home.latest_video(xml,CHANNEL)["video_id"],"AAAAAAAAAAA")
        with self.assertRaises(ValueError):
            home.latest_video(xml,OTHER)
        xml = xml.replace(f"<id>yt:channel:{CHANNEL[2:]}</id>".encode(),b"")
        self.assertEqual(home.latest_video(xml,CHANNEL)["video_id"],"AAAAAAAAAAA")
        self.assertIsNone(home.latest_video(xml,OTHER))
    def test_partial_collection(self):
        pubs = [{"doi":"10.1/a"},{"doi":"10.1/b"},{"doi":"10.1/c"}]
        old = {"date":"2026-01-01","collected_at":"2026-01-01T00:00:00Z","papers":{"10.1/a":{"dimensions_citations":999}}}
        latest = {"date":"2026-01-08","collected_at":"2026-01-08T00:00:00Z","papers":{"10.1/a":{"dimensions_citations":5},"10.1/b":{"dimensions_citations":0},"10.1/c":{"dimensions_citations":None},"10.1/d":{"dimensions_citations":50}}}
        stats = home.get_stats(pubs,{"abstracts":[1,2]},{"grants":[1]}, {"snapshots":[latest,old]}, {})
        self.assertEqual(stats, {"papers":3,"abstracts":2,"grants":1,"dimensions_citations":5,"dimensions_measured":2,"dimensions_tracked":3,"citations_date":"2026-01-08"})
    def test_feed_failure_preserves_previous(self):
        cache={"youtube_channel_id":CHANNEL,"youtube":{"video_id":"AAAAAAAAAAA"}}
        def fail(url): raise OSError("unavailable")
        with self.assertRaises(OSError):
            home.refresh_youtube(cache,fail)
        self.assertEqual(cache["youtube"]["video_id"],"AAAAAAAAAAA")

if __name__ == "__main__":
    unittest.main()
