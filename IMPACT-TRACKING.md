# Research impact tracking

Dashboard: <https://jordyschol.github.io/JSproduction/impact-history.html>

The dashboard retains the site's navy and turquoise glass design, existing noindex directive, and link from the publication archive. The page and its data are public on GitHub Pages.

## 15-minute collection and daily snapshots

The impact-history workflow is scheduled every 15 minutes at **:00, :15, :30 and :45**. A new citation reporting day begins at **09:00 Japan time (00:00 UTC)**; subsequent collections refresh that reporting day's snapshot. Prior archived observations retain their original dates. The scheduler, collection and deployment can introduce delays. [Manual runs](https://github.com/JordySchol/JSproduction/actions/workflows/impact-history.yml) remain available. Relevant collector and bibliography changes also trigger collection. Tests run before collection. Safe rebase/retry preserves concurrent site edits.

The DOI bibliography in publications.json remains the scope of citation totals, indices and networks. Separate chapter, patent-family and conference-abstract counts come from scholarly-outputs.json. Adding those categories to publication-volume charts does not silently change the citation population.

One OpenAlex lookup per tracked DOI supplies counts and enrichment. The citing-work crawl follows numbered pages, deduplicates works across batches, and records its completeness. A complete crawl means all results for the configured query were retrieved, not that the index contains every citation worldwide.

| File | Contents |
| --- | --- |
| impact-data/history.json | Dated provider observations, coverage and profile-source metadata. Earlier observations remain intact. |
| impact-data/analytics.json | Current publication enrichment, citing works, provenance, availability and collection status. |
| impact-data/recent-citations.json | The 20 latest citing publications by publication date from the same crawl. |
| impact-data/manual-profile-totals.csv | Verified historical Scholar, ResearchGate and Scopus profile observations. |
| impact-data/world-map.json | Self-contained public-domain Natural Earth geography. |

## Evidence labels

| Label | Meaning |
| --- | --- |
| Measured | A value retrieved on a recorded date, or a count of records in the curated bibliography. Coverage can still be incomplete. |
| Calculated | Arithmetic from stated measured records, such as h-index, citations per paper, or change between comparable observations. |
| Estimated / model classification | A result depending on approximate dates, extrapolation or provider classification and normalization models. |
| Historical backfill | A reconstruction from the current index, not an archived measurement of what the database reported then. |
| Unavailable | Required fields, authorization, observations or coverage are missing. Missing values remain null, not zero. |

Provenance and history are separate. Annual counts can be calculated exactly from the current index while still being historical backfills. A collection h-index is exact for available papers but a lower bound when some paper counts are unavailable.

## Metric definitions

| Metric | Definition and limits |
| --- | --- |
| Citation velocity | Net change for DOIs measured at both observations, divided by actual elapsed days and expressed per day. New publications and failed readings are excluded. Negative index corrections remain negative. Two distinct observation dates are required. |
| Annual growth | Percentage change between the two latest complete calendar years in current OpenAlex annual bins. A zero prior denominator has no defined percentage. Current-year values are separately marked year to date. All these annual bins are backfills. |
| Publication volume and research types | Curated year/output counts, provider document types, and available study-design classifications. Document format is not study design. Missing study-design labels remain unknown; categories may overlap and do not cover all laboratory or animal work. |
| H-index and i10-index | Calculated from the stated provider's tracked-paper citation vector. H is the largest number with that many papers cited at least that many times; i10 counts papers with at least ten citations. These are not Google Scholar or whole-author indices. |
| Citation milestones | First archived observation meeting a threshold. Thresholds already satisfied at baseline are labelled accordingly. Later observations bound a crossing interval rather than inventing an exact achievement date. |
| FWCI and top-cited rankings | Available provider FWCI and percentile fields. Mean publication FWCI is an unweighted mean with its denominator. Local citation rank is distinct from field-normalized percentile. Missing values are not zero. |
| Performance by publication age | Current citation performance by age and available age-adjusted comparisons. Calendar-year or imprecise-date ages are estimates. Cross-sectional differences are not longitudinal trajectories. |
| Global citation map | Unique citing works by countries of publication affiliations. Multinational works count once per represented country. Unknown affiliations remain visible. Country markers do not indicate reader locations, nationality or researcher addresses. |
| Co-author/institutional networks | Stable OpenAlex identities, with shared-publication weights deduplicated within each paper. The displayed frequent-node graph can be a subset of the full network. |
| Frequent citing researchers | Unique citing works per resolved author ID. A paper citing several tracked publications still counts once per researcher. Self-citation policy and unresolved identities are displayed; names are not guessed into identities. |
| First-author/co-author trends | Exact ORCID or resolved ID matching, overridden by curated contribution evidence, including shared first authorship. Unknown roles remain separate. Last position alone does not establish senior authorship. |
| Research topic comparisons | Curated thematic tags or available provider model topics, with the basis shown. Overlapping tag portfolios cannot be summed. Publication counts and citation/FWCI coverage accompany performance. |
| Publication impact heatmap | Per-publication annual citation bins from the current index. Before-publication, out-of-range and missing-series cells are unavailable. Omitted bins become zero only inside a known valid interval. |
| Altmetric growth/public reach | Authorized score, post, account/source, news-source, policy-organization and Mendeley-reader counts where supplied. Growth uses comparable observations. Summed per-paper accounts/readers are not unique people across the portfolio, impressions or verified audience size. |

## Provider details

OpenAlex annual citation bins currently cover 2012 onward, omit zero years, and use citing-publication years rather than first-detection dates. A missing counts_by_year field differs from an empty successfully returned series. Bins can change after index corrections. Work totals, annual bins, author summaries and citing-work query results can differ because their coverage and date rules differ.

OpenAlex FWCI compares citations in the publication year and following three years with works of the same year, document type and subfield. It is available only for eligible types and metadata. One represents the expected level, and two represents twice that level. OpenAlex and Scopus/SciVal inputs differ, so their normalized values are not interchangeable. The percentile value is on a 0 to 1 scale, displayed as a percentage. Top-1% and top-10% flags are provider classifications. These fields are refreshed every 15 minutes.

Altmetric needs an authorized API key. Its history fields are score changes over windows, not archived absolute scores. The dashboard does not invent historical attention scores or audience size. Without access, the panel explains the dependency and stays unavailable.

Dimensions citations remain independent of OpenAlex. Scopus author totals need authorized Elsevier access. Google Scholar and ResearchGate observations are manually imported without scraping. Source totals can cover different output populations.

## Credentials and outages

Configure optional credentials as GitHub Actions secrets:

- OPENALEX_API_KEY: improves quota; numbered pages support this small bibliography without cursor access.
- ALTMETRIC_API_KEY: authorized Altmetric Counts API access.
- ELSEVIER_API_KEY: authorized Scopus author retrieval access.

Keys are supplied only to the workflow environment and are never written to public data. Requests have bounded timeouts and collection budgets. Missing readings remain null. On complete provider outage, successful prior data keep their original timestamps and the analytics status records the failed attempt. A partial citing crawl is labelled explicitly. Old weekly observations are never rewritten from a current annual backfill.

The old collect_analytics.py command is a compatibility entry point to the unified collector. The workflow invokes collect_impact.py once.

## Import verified profile history

Add real dated observations to impact-data/manual-profile-totals.csv using this header:

    date,google_scholar,researchgate,scopus,notes

Dates use YYYY-MM-DD, counts are nonnegative integers, and unknowns stay blank. The template contains no invented values. Historical profile totals are plotted at their recorded dates; repeating a cached total does not create a new observation. Monthly charts choose the latest observation in each month.

## Verification

Run the focused checks locally or inspect the collector workflow results:

    python -m unittest discover -s tests -p 'test_impact_analytics.py' -v
    node --test tests/impact-analytics.test.cjs

Checks target missing data, DOI matching, duplicate citing works/affiliations, incomplete pagination, observation preservation, comparable-paper growth and annual-data boundaries. UI checks include baseline-only and unavailable-provider states.

## Primary methodology references

- [OpenAlex work attributes](https://help.openalex.org/data/works/attributes/)
- [OpenAlex citations and FWCI](https://help.openalex.org/data/works/citations/)
- [OpenAlex pagination](https://help.openalex.org/api/paging/)
- [OpenAlex authorships](https://help.openalex.org/data/authorships/)
- [OpenAlex study designs](https://help.openalex.org/data/study-designs/)
- [Altmetric Counts API](https://docs.altmetric.com/details-page-api/endpoints/counts/)
- [Natural Earth public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/)

## December 2026 dashboard presentation changes

The statistics dashboard displays citation metrics only. Altmetric score cards, table columns, attention panels, and scheduled Altmetric API retrieval have been removed. Previously archived historical data is retained without generating new Altmetric values. Public Altmetric badges on the separate Publications page are unaffected.

Publication impact heatmap cells show **0** for published years with no indexed citations when OpenAlex annual data are available, and remain blank before publication. Explicit early online-first citation bins remain visible. Publication tables and heatmap columns have clickable descending/ascending sorting, while non-integer derived metrics are displayed with two decimal places and counts without decimals.

Authorship-trend and collaboration-network cards were removed at the owner's request. Citing-geography and frequent-citing-researcher sections remain available.


## Readership and download observations (December 2026)

The dashboard has a separate **Readership & downloads** section that deliberately does not show Altmetric Attention Scores. It distinguishes HTML/article views, PDF downloads, and research-library readers. A download or save does not verify that a unique person read the article.

Verified observations can be added to `impact-data/readership.csv`, using:

```csv
date,doi,source,views,downloads,readers,source_url
2026-12-16,10.0000/replace-with-real-doi,Publisher name,120,25,,https://publisher.example/article
```

The example above is **illustrative only** and must not be copied into the live CSV without verified usage data. Dates refer to the actual provider measurement date; cumulative counts from the same paper and provider must retain a consistent definition. Blank cells mean unavailable, while literal 0 means the provider reported zero. Supply only fields that the source reports. Publisher downloads, page views, and Mendeley library saves are not interchangeable and must not be described as unique readers.

The browser automatically reads the CSV when the page is loaded. The latest row per DOI and reporting source is used for the headline summary; repeat observations retain their dates for longitudinal plots. Paper rankings are limited to ten by default. Since sources can overlap and coverage is incomplete, aggregated values are **source-specific recorded events**, not portfolio-wide unique individuals. No external publisher or Mendeley endpoint is currently polled automatically. The 15-minute citation collector, public citation statistics and their histories are unchanged.

Future authorized source integrations can write verified dated rows in this format. The CSV currently contains only a header, so the dashboard truthfully displays N/A until the first confirmed readings are entered.

## Historical Dimensions citation records

`impact-data/imported-monthly-history.json` contains 41 user-provided monthly cumulative Dimensions citation records from August 2023 to December 2026, matched to 50 DOI-linked journal records. It includes only DOIs, month, citation count and an individual estimate flag. Exact dates within workbook months are unknown: the chart positions those points at the beginning of each month and labels them by month. Missing values are not zero; April–June 2025 contain formula-derived estimates flagged at paper level. All monthly sums reconcile to the workbook's citation totals.

The optional import appears as an independently toggleable lilac series in the unified citation history chart, alongside automated Dimensions and OpenAlex, an expandable table of observations, a selectable historical month column in the bibliography, and CSV export rows with source and date precision. No observed value is replaced, and overlapping months do not sum duplicate observations. Current totals and automated provider metrics still use daily API snapshots refreshed every 15 minutes; Momentum includes the historical calculations described below. The collector never reads or writes the imported file, and a missing import does not prevent automated plots or tables from loading. Readership data are not part of this import. Validate with `node --test tests/impact-historical.test.cjs`.

### Historical Dimensions momentum and collection indices

The Momentum section also displays historical Dimensions citation velocity, cumulative growth and h-/i10-index calculations from the monthly workbook records. Workbook intervals are compared only on the intersection of DOI-linked papers with available counts at both endpoints. Daily velocity for workbook intervals is approximate, calculated over the number of days between consecutive calendar-month start anchors (exact observation days are unknown). Automated daily velocity continues to use actual collection timestamps, and the two velocity series are not joined across sources. No missing count is imputed.

The Dimensions growth chart compares cumulative citation totals for matched papers, either month-on-month or against the same month twelve months earlier. In overlapping months it selects the latest available automated Dimensions observation in preference to the workbook; counts are never added together. The source of each interval (workbook, automated, or mixed) is identified. A zero baseline has no percentage. Dimensions cumulative growth is not equivalent to OpenAlex citation-year growth, which remains unchanged and is shown separately. Historical collection h-index and i10-index are calculated from each available monthly citation vector; partial paper coverage can result in lower bounds. Current index cards and milestone dates remain based on automated observations. Formula-derived inputs use the same lilac markers as other workbook records, with estimate details in tooltips and estimate coverage in the velocity and growth tables. No historical stored snapshot is modified.
