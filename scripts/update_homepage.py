"""Refresh public homepage data, retaining the last verified upload on failure."""
import argparse
import datetime as dt
import json
import os
import pathlib
import re
import sys
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parents[1]
CACHE = ROOT / "home-data.json"
THUMB = ROOT / "assets/home/latest-youtube.jpg"
HANDLE = "https://www.youtube.com/@TheBasicDISCResearch"
CHANNEL_ID = re.compile(r"UC[A-Za-z0-9_-]{22}\Z")
VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}\Z")
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def retrieve(url, max_bytes=4_000_000):
    req = urllib.request.Request(url, headers={"User-Agent": "HomepageUpdate/1.0 (public research channel feed)", "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=20) as res:
        body = res.read(max_bytes + 1)
        if len(body) > max_bytes:
            raise ValueError("Response too large")
        return body


def channel_from_page(page):
    # Only read public channel metadata, not post contents.
    for pattern in (
        r'<link[^>]+rel=["\']canonical["\'][^>]+href=["\']https://www\.youtube\.com/channel/(UC[A-Za-z0-9_-]{22})',
        r'["\']externalId["\']\s*:\s*["\'](UC[A-Za-z0-9_-]{22})',
        r'<meta[^>]+itemprop=["\']channelId["\'][^>]+content=["\'](UC[A-Za-z0-9_-]{22})',
        r'<link[^>]+href=["\'][^"\']*feeds/videos\.xml\?channel_id=(UC[A-Za-z0-9_-]{22})',
    ):
        match = re.search(pattern, page, re.I)
        if match and CHANNEL_ID.fullmatch(match.group(1)):
            return match.group(1)
    raise ValueError("No verified channel ID in the public channel metadata; set YOUTUBE_CHANNEL_ID.")


def normalize_channel(value):
    value = (value or "").strip().removeprefix("yt:channel:")
    # YouTube feeds sometimes omit the UC prefix on the feed-level identifier.
    if re.fullmatch(r"[A-Za-z0-9_-]{22}", value):
        value = "UC" + value
    return value if CHANNEL_ID.fullmatch(value) else None


def videos_from_feed(xml, channel):
    root = ET.fromstring(xml)
    declared = normalize_channel(root.findtext("yt:channelId", namespaces=NS)) or normalize_channel(root.findtext("a:id", namespaces=NS))
    if declared and declared != channel:
        raise ValueError("Unexpected channel in YouTube feed")
    videos = []
    for item in root.findall("a:entry", NS):
        video = item.findtext("yt:videoId", namespaces=NS) or ""
        title = (item.findtext("a:title", namespaces=NS) or "").strip()
        published = item.findtext("a:published", namespaces=NS) or ""
        if not VIDEO_ID.fullmatch(video) or not title or normalize_channel(item.findtext("yt:channelId", namespaces=NS)) != channel:
            continue
        try:
            stamp = dt.datetime.fromisoformat(published.replace("Z", "+00:00"))
            if stamp.tzinfo is None:
                continue
        except ValueError:
            continue
        videos.append((stamp, {"channel_id": channel, "video_id": video, "title": title, "published": published}))
    return [item for _, item in sorted(videos, key=lambda x: x[0], reverse=True)]


def latest_video(xml, channel):
    videos = videos_from_feed(xml, channel)
    return videos[0] if videos else None


def get_stats(publications, outputs, career, history, prior):
    result = dict(prior)
    result.update(papers=len(publications), abstracts=len(outputs["abstracts"]), grants=len(career["grants"]))
    dois = {x["doi"].strip().lower() for x in publications if x.get("doi")}
    snapshots = sorted(history.get("snapshots", []), key=lambda x: x.get("collected_at", ""), reverse=True)
    if snapshots:
        snapshot = snapshots[0]
        papers = snapshot.get("papers", {})
        counts = [paper.get("dimensions_citations") for doi, paper in papers.items() if doi.lower() in dois]
        valid = [n for n in counts if type(n) is int and n >= 0]
        if valid:
            result.update(dimensions_citations=sum(valid), dimensions_measured=len(valid), dimensions_tracked=len(dois), citations_date=snapshot["date"])
    return result


def refresh_youtube(cache, fetch=retrieve):
    channel = os.environ.get("YOUTUBE_CHANNEL_ID") or cache.get("youtube_channel_id") or (cache.get("youtube") or {}).get("channel_id")
    if not channel:
        channel = channel_from_page(fetch(HANDLE).decode("utf-8", "replace"))
    if not CHANNEL_ID.fullmatch(channel):
        raise ValueError("Invalid YouTube channel ID")
    videos = videos_from_feed(fetch("https://www.youtube.com/feeds/videos.xml?channel_id="+channel), channel)
    if not videos:
        raise ValueError("No valid videos returned")
    video = videos[0].copy()
    prior = cache.get("youtube") or {}
    if prior.get("video_id") == video["video_id"] and THUMB.exists() and prior.get("thumbnail"):
        video["thumbnail"] = prior["thumbnail"]
    else:
        try:
            body = fetch("https://i.ytimg.com/vi/"+video["video_id"]+"/hqdefault.jpg", 1_000_000)
            if not body.startswith(b"\xff\xd8") or not body.endswith(b"\xff\xd9"):
                raise ValueError("Invalid thumbnail JPEG")
            THUMB.parent.mkdir(parents=True, exist_ok=True)
            THUMB.write_bytes(body)
            video["thumbnail"] = "assets/home/latest-youtube.jpg"
        except Exception as exc:
            print("Thumbnail unavailable:", exc, file=sys.stderr)
    cache["youtube_channel_id"] = channel
    cache["youtube"] = video
    # Keep a durable, deduplicated upload history across the limited RSS window.
    history = {}
    for record in [*(cache.get("youtube_history") or []), prior, *videos]:
        if record.get("channel_id") != channel or not VIDEO_ID.fullmatch(record.get("video_id", "")):
            continue
        try:
            stamp = dt.datetime.fromisoformat(record.get("published", "").replace("Z", "+00:00"))
            if stamp.tzinfo is None or stamp > dt.datetime.now(dt.timezone.utc):
                continue
        except (ValueError, TypeError):
            continue
        if not record.get("title"):
            continue
        history[record["video_id"]] = {key: record[key] for key in ("channel_id", "video_id", "title", "published")}
    cache["youtube_history"] = sorted(history.values(), key=lambda record: dt.datetime.fromisoformat(record["published"].replace("Z", "+00:00")), reverse=True)
    # Serve thumbnails locally to avoid contacting YouTube until a visitor follows a link.
    for record in cache["youtube_history"]:
        thumb = ROOT / "assets/home/youtube" / (record["video_id"] + ".jpg")
        if not thumb.exists():
            try:
                body = fetch("https://i.ytimg.com/vi/" + record["video_id"] + "/hqdefault.jpg", 1_000_000)
                if not body.startswith(b"\xff\xd8") or not body.endswith(b"\xff\xd9"):
                    raise ValueError("Invalid thumbnail JPEG")
                thumb.parent.mkdir(parents=True, exist_ok=True)
                thumb.write_bytes(body)
            except Exception as exc:
                print("Video thumbnail unavailable:", type(exc).__name__, file=sys.stderr)
        if thumb.exists():
            record["thumbnail"] = "assets/home/youtube/" + record["video_id"] + ".jpg"


def compact_text(value, limit):
    text = " ".join(str(value or "").split())
    if len(text) <= limit:
        return text
    truncated = text[:limit-1]
    return (truncated.rsplit(" ", 1)[0] if " " in truncated else truncated) + "…"


def latest_linkedin_post(payload, author):
    """Only accept this member's public, published authored posts from the official API."""
    posts = []
    for post in payload.get("elements", []):
        if post.get("author") != author or post.get("visibility") != "PUBLIC" or post.get("lifecycleState") != "PUBLISHED":
            continue
        urn = post.get("id", "")
        if not re.fullmatch(r"urn:li:(?:share|ugcPost):\d+", urn):
            continue
        commentary = post.get("commentary", "")
        if not isinstance(commentary, str) or not commentary.strip():
            continue
        published = post.get("publishedAt") or post.get("createdAt")
        if not isinstance(published, (int, float)) or isinstance(published, bool):
            continue
        try:
            stamp = dt.datetime.fromtimestamp(published/1000, tz=dt.timezone.utc)
        except (ValueError, OverflowError, OSError):
            continue
        parts = [part.strip() for part in commentary.splitlines() if part.strip()]
        posts.append((stamp, {
            "title": compact_text(parts[0], 115),
            "description": compact_text(" ".join(parts[1:]), 200),
            "date": stamp.date().isoformat(),
            "url": "https://www.linkedin.com/feed/update/" + urn + "/",
            "source": "linkedin_api"
        }))
    return max(posts, key=lambda entry: entry[0])[1] if posts else None


def refresh_linkedin(cache):
    """Optional approved personal-post read access. Never scrape or log tokens."""
    token = os.environ.get("LINKEDIN_ACCESS_TOKEN", "")
    author = os.environ.get("LINKEDIN_AUTHOR_URN", "")
    version = os.environ.get("LINKEDIN_API_VERSION") or "202609"
    if not token or not re.fullmatch(r"urn:li:person:[A-Za-z0-9_-]+", author) or not re.fullmatch(r"\d{6}", version):
        return
    query = urllib.parse.urlencode({"q":"author", "author":author, "count":50, "sortBy":"LAST_MODIFIED"})
    req = urllib.request.Request("https://api.linkedin.com/rest/posts?" + query, headers={
        "Authorization": "Bearer " + token,
        "Linkedin-Version": version,
        "X-Restli-Protocol-Version": "2.0.0",
        "Accept": "application/json"
    })
    with urllib.request.urlopen(req, timeout=25) as res:
        body = res.read(2_000_001)
    if len(body) > 2_000_000:
        raise ValueError("LinkedIn response too large")
    post = latest_linkedin_post(json.loads(body), author)
    if post:
        cache["linkedin"] = post


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--stats-only", action="store_true")
    args = parser.parse_args()
    cache = read(CACHE) if CACHE.exists() else {"schema_version": 1, "linkedin": None, "youtube": None}
    prior = cache.get("stats", {})
    try:
        cache["stats"] = get_stats(read(ROOT/"publications.json"), read(ROOT/"scholarly-outputs.json"), read(ROOT/"career-data.json"), read(ROOT/"impact-data/history.json"), prior)
    except (OSError, ValueError, KeyError) as exc:
        print("Keeping existing metrics:", exc, file=sys.stderr)
    if not args.stats_only:
        try:
            refresh_youtube(cache)
        except Exception as exc:
            print("Keeping existing YouTube information:", exc, file=sys.stderr)
        try:
            refresh_linkedin(cache)
        except Exception as exc:
            print("Keeping existing LinkedIn information:", type(exc).__name__, file=sys.stderr)
    output = json.dumps(cache, ensure_ascii=False, indent=2)+"\n"
    if not CACHE.exists() or CACHE.read_text(encoding="utf-8") != output:
        CACHE.write_text(output, encoding="utf-8")


if __name__ == "__main__":
    main()
