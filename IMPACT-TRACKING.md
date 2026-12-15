# Research impact tracking

Unlisted dashboard: https://jordyschol.github.io/JSproduction/impact-history.html

Important: unlisted is **not private**. This page and its data files remain publicly accessible through GitHub Pages. The page has a noindex directive and is absent from the main navigation.

## Automatic monitoring

The workflow at .github/workflows/impact-history.yml is scheduled every Monday at 03:17 UTC (12:17 Japan time). Manual runs are also supported through the GitHub Actions tab.

It reads all 50 DOI-linked publications from publications.json and appends dated, per-paper counts to impact-data/history.json.

Sources:
- Dimensions citations: official noncommercial Dimensions Metrics API, automatically by DOI.
- OpenAlex citations: official OpenAlex works API, automatically by DOI. Separate metric and matching rules from Dimensions.
- Altmetric Attention Score: optional. Requires an approved ALTMETRIC_API_KEY GitHub Actions secret.
- Scopus author total: optional. Requires ELSEVIER_API_KEY and access to the author retrieval endpoint.
- Google Scholar and ResearchGate author citation totals: manually recorded, not scraped.
- OpenAlex author total: automated, separate from the collection-only citation total.

The charts use actual historical observations. Weekly plots every snapshot; monthly selects the last snapshot from each month. Missing provider readings are null, not zero, and the dashboard identifies partial coverage.

## Import past Excel history

Add dated historical profile totals to impact-data/manual-profile-totals.csv in GitHub.

The CSV header is:

date,google_scholar,researchgate,scopus,notes

Example row FORMAT ONLY, not genuine data:
2026-11-01,1234,1100,950,Replace every value with verified historical readings

The committed CSV intentionally has only the header and no invented values. Dates must use YYYY-MM-DD, counts nonnegative integers, and unknowns blank. You can add as many verified historical rows as you have from the older spreadsheet. The graph reads the historical profile CSV directly, so previous observations appear even before more weekly snapshots are collected.

## GitHub Actions configuration

Repository Settings > Secrets and variables > Actions:
- OPENALEX_API_KEY: optional, increases API quota.
- ALTMETRIC_API_KEY: optional, requires Altmetric authorization.
- ELSEVIER_API_KEY: optional, requires Elsevier Scopus API authorization.

Never commit these keys into the public repository.

To run the snapshot collector manually, open:
https://github.com/JordySchol/JSproduction/actions/workflows/impact-history.yml

Choose Run workflow, inspect logs, and confirm impact-data/history.json was updated. The workflow retries safe Git pushes when other website edits are committed concurrently. Never force-push over other edits.

## Interpreting the comparisons

Dimensions and OpenAlex chart totals represent only the curated DOI bibliography. Scholar, ResearchGate and Scopus author-profile totals can contain additional works and differ in deduplication, citation indexing, and coverage. Altmetric Attention Score is not a citation count, and sum of per-paper scores is presented separately.

There are no reconstructed weekly points for earlier periods. An older monthly spreadsheet can be imported as dated manual observations.

## Data-access note

A noindex meta tag and an unlinked URL are not an access-control mechanism. For genuinely confidential monitoring, move the history into a private authenticated system.
