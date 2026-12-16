"""Find optionally licensed local portraits using exact Wikidata researcher IDs.

No name search or external image requests from a visitor's browser. The source
file, creator and license stay in the manifest. No result means initials.
"""
import collections
import html
import json
import pathlib
import re
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA = ROOT / "impact-data"
OUT = DATA / "author-portraits.json"
USER_AGENT = "JordyScholResearchDashboard/1.0 (https://jordyschol.github.io/JSproduction/)"

def get(url, limit=3_000_000):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=25) as res:
        return res.read(limit + 1)

def api(url, params):
    return json.loads(get(url + "?" + urllib.parse.urlencode(params)))

def researcher_ids(analytics):
    counts = collections.Counter()
    orcids = collections.defaultdict(set)
    for work in analytics.get("citing_works", []):
        seen = set()
        for a in work.get("authors", []):
            aid = str(a.get("id") or "").rsplit("/",1)[-1]
            if not re.fullmatch(r"A\d+", aid):
                continue
            seen.add(aid)
            orcid = str(a.get("orcid") or "").rsplit("/",1)[-1]
            if re.fullmatch(r"\d{4}-\d{4}-\d{4}-\d{3}[\dX]", orcid):
                orcids[aid].add(orcid)
        counts.update(seen)
    return {aid: next(iter(orcids[aid])) if len(orcids[aid]) == 1 else None
            for aid,_ in sorted(counts.items(), key=lambda p:(-p[1],p[0]))[:80]}

def image_matches(ids):
    # A P18 image is considered only when the exact ID maps uniquely to a human.
    # Search both verified author identifiers, never researcher names.
    values = " ".join('("'+a+'" "'+(o or "")+'")' for a,o in ids.items())
    query = """SELECT DISTINCT ?aid ?person ?image WHERE {
       VALUES (?aid ?orcid) { """ + values + """ }
       { ?person wdt:P10283 ?aid . } UNION
       { FILTER(STRLEN(?orcid)>0) ?person wdt:P496 ?orcid . }
       ?person wdt:P31 wd:Q5 .
       OPTIONAL { ?person wdt:P18 ?image . }
    }"""
    raw = api("https://query.wikidata.org/sparql", {"query":query,"format":"json"})
    found = collections.defaultdict(lambda:collections.defaultdict(set))
    for row in raw["results"]["bindings"]:
        aid=row["aid"]["value"];person=row["person"]["value"]
        if aid in ids:
            images=found[aid][person]
            if "image" in row: images.add(row["image"]["value"])
    return {aid:next(iter(images)) for aid,people in found.items()
            if len(people)==1 and len(images:=next(iter(people.values())))==1}

def clean(value):
    return html.unescape(re.sub("<[^>]*>","",str(value or ""))).strip()[:500]

def image_info(url):
    name=urllib.parse.unquote(urllib.parse.urlparse(url).path.split("/Special:FilePath/",1)[-1])
    if not name or len(name)>400:return None
    raw=api("https://commons.wikimedia.org/w/api.php",{"action":"query","format":"json","titles":"File:"+name,
             "prop":"imageinfo","iiprop":"url|mime|extmetadata","iiurlwidth":"160","redirects":"1"})
    for page in raw["query"]["pages"].values():
        info=(page.get("imageinfo") or [{}])[0]
        meta=info.get("extmetadata") or {}
        val=lambda k:clean((meta.get(k) or {}).get("value"))
        license_name=val("LicenseShortName");license_url=val("LicenseUrl")
        creator=val("Artist")
        if not re.fullmatch(r"(?:CC BY(?:-SA)? [1234]\.0|CC0|Public domain)",license_name,re.I):continue
        if ("CC BY" in license_name.upper()) and (not creator or not license_url.startswith("https://creativecommons.org/")):continue
        thumb=info.get("thumburl","");source=info.get("descriptionurl","")
        if not (thumb.startswith("https://upload.wikimedia.org/") and source.startswith("https://commons.wikimedia.org/")):continue
        suffix={"image/jpeg":".jpg","image/png":".png","image/webp":".webp"}.get(info.get("mime"))
        if not suffix:continue
        return {"thumb":thumb,"suffix":suffix,"source":source,"creator":creator,"license":license_name,"license_url":license_url}
    return None

def main():
    analytics=json.loads((DATA/"analytics.json").read_text())
    ids=researcher_ids(analytics)
    if not ids:return
    old=json.loads(OUT.read_text()) if OUT.exists() else {"portraits":{}}
    portraits=old.get("portraits",{})
    try:
        matches=image_matches(ids)
    except Exception:
        print("Wikidata portrait lookup unavailable. Existing local portraits and initials retained.")
        return
    (DATA/"portraits").mkdir(exist_ok=True)
    for aid,url in matches.items():
        if aid in portraits and (ROOT/portraits[aid]["path"]).is_file():continue
        try:
            info=image_info(url)
            if not info:continue
            b=get(info["thumb"], limit=500_000)
            valid = b.startswith(b"\xff\xd8\xff") if info["suffix"]==".jpg" else b.startswith(b"\x89PNG\r\n\x1a\n") if info["suffix"]==".png" else b.startswith(b"RIFF") and b[8:12]==b"WEBP"
            if not valid or len(b)>500_000:continue
            path=DATA/"portraits"/(aid+info["suffix"])
            path.write_bytes(b)
            portraits[aid]={"path":path.relative_to(ROOT).as_posix(),**{k:info[k] for k in ("source","creator","license","license_url")}}
            time.sleep(.25)
        except Exception:
            continue
    OUT.write_text(json.dumps({"schema_version":1,"portraits":portraits},indent=2,ensure_ascii=False)+"\n")
    print("Licensed local portraits:",len(portraits),"; other researchers use initials.")

if __name__=="__main__":main()
