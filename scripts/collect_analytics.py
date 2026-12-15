#!/usr/bin/env python3
"""OpenAlex bibliometric enrichment. Observed current metadata vs retrospective annual series."""
import collections
import datetime as dt
import json
import os
import urllib.parse
from pathlib import Path
from collect_impact import ROOT, WORKS, fetch_json, openalex_url, TODAY

OUTPUT = ROOT / "impact-data" / "analytics.json"
AUTHOR_ORCID = "https://orcid.org/0000-0001-5489-2591"

def alex_work(doi):
    return fetch_json(openalex_url("works/" + urllib.parse.quote("https://doi.org/" + doi, safe=":/")))

def get_citing_sample(ids):
    """Latest 100 per 20 work IDs, not an exhaustive citation network."""
    result = {}
    for start in range(0, len(ids), 20):
        params = urllib.parse.urlencode({"filter": "referenced_works:" + "|".join(ids[start:start+20]),
                                         "sort": "publication_date:desc", "per_page": 100,
                                         "select": "id,doi,display_name,publication_date,publication_year,authorships,referenced_works,primary_location"})
        url = "https://api.openalex.org/works?" + params
        if os.environ.get("OPENALEX_API_KEY"):
            url += "&api_key=" + urllib.parse.quote(os.environ["OPENALEX_API_KEY"])
        obj = fetch_json(url)
        if not isinstance(obj, dict) or not isinstance(obj.get("results"), list):
            return None
        for entry in obj["results"]:
            if entry.get("id"):
                result[entry["id"]] = entry
    return list(result.values())

def build():
    papers = json.loads(WORKS.read_text(encoding="utf-8"))
    items, idmap = {}, {}
    for paper in papers:
        doi = (paper.get("doi") or "").strip().lower()
        if not doi:
            continue
        item = alex_work(doi)
        if not isinstance(item, dict) or (item.get("doi") or "").lower().rstrip("/") != "https://doi.org/" + doi:
            continue
        wid = item.get("id", "").rsplit("/", 1)[-1]
        if wid:
            idmap[wid] = doi
        authors = item.get("authorships") or []
        position = "unknown"
        collaborators = []
        for index, author in enumerate(authors):
            info = author.get("author") or {}
            if (info.get("orcid") or "").lower().rstrip("/") == AUTHOR_ORCID or (info.get("display_name") or "").lower() == "jordy schol":
                position = "first" if index == 0 else "last" if index == len(authors)-1 else "middle"
            else:
                collaborators.append({"id": info.get("id"), "name": info.get("display_name"),
                  "institutions": [{"id": inst.get("id"), "name": inst.get("display_name"), "country": inst.get("country_code")} for inst in author.get("institutions") or []]})
        items[doi] = {"title": paper.get("title"), "year": paper.get("year"), "type": item.get("type"),
          "topics": paper.get("tags") or [], "authorship_position": position,
          "open_access": (item.get("open_access") or {}).get("is_oa"),
          "fwci": item.get("fwci"), "citation_normalized_percentile": item.get("citation_normalized_percentile"),
          "openalex_citations": item.get("cited_by_count"),
          "counts_by_year": item.get("counts_by_year") or [],
          "collaborators": collaborators}
    if not items:
        print("Analytics unavailable: no OpenAlex works resolved, keeping previous analytics")
        return False
    citing = get_citing_sample(list(idmap))
    if citing is None:
        print("Citing-work sample failed; publication enrichment still saved")
        citing = []
    citing_authors = collections.Counter()
    citing_countries = collections.Counter()
    citing_institutions = collections.Counter()
    edges = 0
    individual_citers = []
    for work in citing:
        refs = {r.rsplit("/",1)[-1] for r in work.get("referenced_works") or []}
        matched = [idmap[r] for r in refs if r in idmap]
        if not matched:
            continue
        edges += len(matched)
        countries, institutions = set(), set()
        names = []
        for a in work.get("authorships") or []:
            author = a.get("author") or {}
            aid = author.get("id") or author.get("display_name")
            if aid:
                citing_authors[(aid, author.get("display_name") or "")] += 1
            if author.get("display_name"):
                names.append(author["display_name"])
            for inst in a.get("institutions") or []:
                if inst.get("country_code"):
                    countries.add(inst["country_code"])
                if inst.get("id"):
                    institutions.add((inst["id"], inst.get("display_name") or ""))
        citing_countries.update(countries)
        citing_institutions.update(institutions)
        individual_citers.append({"title":work.get("display_name"),"date":work.get("publication_date"),
                                  "id":work.get("id"),"cites":matched,"authors":names[:8]})
    payload = {"schema_version": 1, "collected_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
      "date": TODAY, "source": "OpenAlex", "publication_metadata": items,
      "coverage": {"curated_doi_papers": len([p for p in papers if p.get("doi")]),
                   "matched_works": len(items),
                   "fwci_available": sum(isinstance(p.get("fwci"), (int, float)) for p in items.values()),
                   "annual_counts_available": sum(bool(p.get("counts_by_year")) for p in items.values()),
                   "sampled_citing_works": len(individual_citers)},
      "citing_sample": {"method": "most recent 100 citing works per batch of up to 20 tracked OpenAlex IDs; deduplicated",
         "complete": False, "unique_works": len(individual_citers), "citation_links": edges,
         "countries": [{"code": c, "works": n} for c,n in citing_countries.most_common()],
         "institutions": [{"id": key[0], "name": key[1], "works": n} for key,n in citing_institutions.most_common(30)],
         "authors": [{"id": key[0], "name": key[1], "works": n} for key,n in citing_authors.most_common(30)]}}
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    print("Analytics updated:",len(items),"works;",len(individual_citers),"sampled citing works")
    return True

if __name__ == "__main__":
    build()
