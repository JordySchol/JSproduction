# Researcher benchmarks and citing-researcher portraits

The separate monthly benchmark workflow compares the ORCID-verified OpenAlex author profile, not the curated DOI collection. The existing citation history workflow, Dimensions workbook and scheduled publication discovery are unchanged. Data are recorded on the second day of each month (UTC); the first push of relevant files also requests collection. A repeated run replaces that month's point; old observations remain intact.

- Global: nonempty OpenAlex author profiles. Direct count filters provide population ranks for citations, works, h-index and i10-index when accepted by the API. Aggregate means and medians and other metrics use a seeded sample of 5,000.
- 2017 debut: the subset of that seeded author sample whose earliest indexed year with a positive works count is 2017. This is not an absolute census or a claimed exact career start.
- Research topics: union of the target profile's top three OpenAlex topics at initial collection, held constant in later observations. Population ranks are used where valid; a seeded sample of 3,000 supplies descriptive statistics and ratios.
- Matched career/topic: members of the topic sample whose first indexed publication year is 2017.
- Coauthors and citing authors: unique IDs in the existing bibliography and citing-work crawl, excluding the target. Up to 1,500 per cohort are retrieved with a deterministic sample if required; partial or stale graph coverage is explicitly identified. Names and individual ranks are not written to the benchmark output.
- Annual citations: citations received in the last completed calendar year, using OpenAlex year bins. A change of reference year breaks the plotted series; it is not falsely shown as a change in the same period.
- Percentile is the share with strictly lower values plus half of equal values. Donut segments show lower, equal and higher shares separately. Missing values are unavailable. Sample results may vary as the catalog changes and are not claims about every actual researcher; author disambiguation and coverage may change. Population and sample ranking methods are shown separately; incompatible trend points are not connected.

The portrait workflow searches Wikidata by exact OpenAlex ID or verified ORCID, requires an unambiguous human identity, then checks the Wikimedia Commons file metadata. It locally stores a small thumbnail only when the license permits reuse and the file type is safe. The portrait link opens original source and attribution. All other tiles show initials. Browser-side image requests are same-origin only, even when third-party services are denied. No portrait is inferred from a name or generated placeholder person. The portrait search is best effort and coverage may be sparse; the dashboard works without any images. The local manifest contains license and creator data.

Both workflows are independent and never write over citation, publication or visitor analytics datasets.
