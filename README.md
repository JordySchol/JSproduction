# Jordy Schol · Research portfolio

See the [site architecture and maintenance guide](docs/architecture.md) for the repository layout, update jobs and validation steps.
A static GitHub Pages website for Jordy Schol, biomedical researcher in regenerative medicine and spine biology.

## Public pages
- Homepage: `index.html`
- Research narrative: `research.html`
- About: `about.html`
- Publications: `publications.html`
- Research news and awards: `news.html`
- Career: `career.html`
- Contact: `contact.html`
- Privacy information: `privacy.html`

## Expandable article abstracts

Every journal article in `publications.html` has a native `<details>` panel labeled **Read abstract**. On opening a panel, `assets/js/publication-abstracts.js` requests the DOI-matched published abstract from Europe PMC, Crossref, or OpenAlex. Abstract content is rendered as text only, with a link to its metadata source. If none of the services provides an abstract, a clear fallback message links to the publisher's paper. The repository does not create or paraphrase abstracts. No requests are made until a reader expands a paper. When adding journal records, add a matching abstract expander and preserve the existing impact badges.

## Award-winning publications and presentations

Awards are attached **only to the publication or conference abstract that received the award**, not to related outputs. The source JSON entry carries an `awards` array and the `Award-winning` topic tag. The public archive shows a small gold trophy beside the title and a clickable gold award tag. The tag also supports searching and filtering. Double-awarded abstracts may list more than one award in the same array.

Currently marked on 10 records, including the JSSR Gold Prize awarded to Luca Ambrosio for the FSS validation presentation: the ISSLS Basic Science Prize (2024) journal paper; BioSpine Japan outstanding mini-oral (2026); ISSLS Best Poster (2026); ORS Spine Section Best Poster (2026, FSS abstract presented by coauthor Luca Ambrosio); BioSpine Japan outstanding mini-oral (2025, adipose-secretome abstract presented by coauthor Clara Ruiz-Fernández); BioSpine Japan outstanding mini-oral (2025, Enhanced Nucleus Pulposus Cells abstract presented by Jordy Schol); ORS Spine and Preclinical Models Section poster awards (2024, same abstract); ORS Best Poster (2020); and PSRS Best Poster (2019). An award can legitimately mark a coauthored abstract even if the recipient/presenter is a collaborator; make the recipient explicit in the tooltip. The BioSpine Japan 2025 award for Jordy Schol is assigned to the Enhanced Nucleus Pulposus Cells abstract (3-MO41-2), based on the previously verified BioSpine award document and the official meeting program. The separate Neu5Ac abstract (3-MO41-4) is not marked. Kieran Joyce's 2019 PSRS podium award concerns a distinct glycomics abstract; Jordy's coauthorship has not been verified, so it is also not marked.

## Research topic taxonomy

Every record in the publications archive has a curated `tags` array. Journal paper tags live in `publications.json`; book chapter, patent and conference tags live in `scholarly-outputs.json`. `publications.html` contains corresponding visible, clickable topic chips and `data-tags` attributes for all archive records. The tags were curated using individual titles and established research themes rather than generated from impact metrics.

`assets/js/archive.js` populates the full topic dropdown from existing record tags and combines topic selection with title/tag keyword search, and year filters. The page also features popular-topic shortcuts; clicking a publication's topic chip resets other filters to display all related research. When adding a publication, update its tags in the source JSON and its corresponding HTML entry. Use the existing topic vocabulary where possible to keep filters useful. Do not drop the 50 journal abstract expanders or the 51 Dimensions/Altmetric pairs when regenerating the list.

## Verified bibliographic enrichment and citations

- The six manually selected featured papers are kept in `data/featured-publications.json`. Each points to an existing DOI-identified journal record, not a duplicated bibliography entry.
- `assets/js/publication-tools.js` loads journal authors and citation metadata from DOI-matched Crossref records, highlights Jordy Schol where the verified author name matches, and offers copy citation, BibTeX and RIS export. The `data/publication-metadata.json` cache contains DOI-matched OpenAlex author and journal records from the site's bibliometric snapshot; Crossref may provide missing metadata when external services are enabled. Do not populate it with unverified names or assume that every paper will have metadata.
- Open-access links are shown **only** when OpenAlex explicitly identifies an OA location, and point to the indexed landing page or PDF. Existing locally hosted PDFs are separately linked where configured; otherwise readers are directed to the publisher or indexed OA location.
- For conference abstracts, `scholarly-outputs.json` may contain `authorsKnown`, `authorListComplete`, `authorSource`, and DOI/proceedings data. ResearchGate sometimes exposes only part of an author list. Such partial lists are clearly labeled "Selected verified authors", with a source link; incomplete lists must not be represented as complete. At present 65 of the previously reviewed 83 conference records have sourced author information, including two EORS abstracts with DOI records; the remaining 18 are left unchanged pending confirmation. ResearchGate author previews from both the primary and older profile pages are usually incomplete, so selected names are labeled accordingly.
- Where documented, conference presentations include their format, abstract identifier, location, and official programme link.

Verified first-author or equal-contribution status is stored in the journal record only when supported by the published author order or contribution note. The site currently displays six such distinctions, including the 2024 ISSLS Basic Science Prize paper's joint first authorship. Corresponding authorship is not inferred.

## Automated ORCID publication discovery (approval required)

The workflow `.github/workflows/publication-watch.yml` checks Crossref and OpenAlex for DOI records associated with ORCID `0000-0001-5489-2591` every Monday (05:34 UTC), or when manually dispatched. It runs `scripts/check_publications.py`, compares the results to existing DOI entries, uploads an auditable review artifact and opens or updates a GitHub issue **only if new candidates are found**. It does not alter the live public bibliography, commit new papers, or assert coauthorship without checking the publisher. Results can include proceedings, datasets, corrigenda and books, so manual curation is mandatory. External APIs may be rate-limited or unavailable. See GitHub Actions for run status and the publication-candidates issue for pending review. An optional GitHub repository secret named `OPENALEX_API_KEY` can be added if OpenAlex requires authentication.

## Publication data

**Do not delete the existing research archive when updating the layout.** The current `publications.html` intentionally preserves 50 journal papers, 3 book chapters, 2 patent families, 86 conference abstracts and one in-press entry, together with 51 pairs of circular Dimensions and Altmetric badge embeds on DOI-linked works.

The source records are also retained in `publications.json` (journal papers) and `scholarly-outputs.json` (chapters, patents, abstracts). The HTML archive is presently a static snapshot and must be regenerated or deliberately updated when the data files change. `assets/js/archive.js` provides client-side search and filters. Automated discovery is enabled, but no unreviewed additions are automatically published.

## Style and behavior

The deep-navy/turquoise palette and scientific editorial layout are in `assets/css/style.css`. Shared navigation, accessible scroll reveals, and glass motion are in `assets/js/app.js`. Motion is reduced for visitors preferring reduced motion. No build step or server-side application is required.

GitHub Pages should deploy branch `main` from the repository root. Deployments can be monitored under Actions.

## News and updates

The website includes a curated news archive covering 2019 to 2026. Edit `updates.json` to add or revise entries. Each item must include a date in `YYYY-MM` format, a category (Awards, Publications, Conferences, or Grants), headline, concise summary, relevant supporting URL, call-to-action label, and local illustration path with descriptive alt text. `news.html` has an accessible static snapshot, and `assets/js/updates.js` replaces it from JSON when available. The homepage shows the three most recent items through the same data feed. When updating an entry, also regenerate static HTML snapshots so the news remains available if JavaScript or fetch is disabled.

The illustration assets are original editorial SVG artwork in `news-images/`, not photographs or original microscope images. If adding real photographs, verify image rights and captions. Do not invent dates, prizes, or publication status.
