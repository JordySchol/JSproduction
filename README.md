# Jordy Schol · Research portfolio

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

Every journal article in `publications.html` has a native `<details>` panel labeled **Read abstract**. On opening a panel, `publication-abstracts.js` requests the DOI-matched published abstract from Europe PMC, Crossref, or OpenAlex. Abstract content is rendered as text only, with a link to its metadata source. If none of the services provides an abstract, a clear fallback message links to the publisher's paper. The repository does not create or paraphrase abstracts. No requests are made until a reader expands a paper. When adding journal records, add a matching abstract expander and preserve the existing impact badges.

## Award-winning publications and presentations

Awards are attached **only to the publication or conference abstract that received the award**, not to related outputs. The source JSON entry carries an `awards` array and the `Award-winning` topic tag. The public archive shows a small gold trophy beside the title and a clickable gold award tag. The tag also supports searching and filtering. Double-awarded abstracts may list more than one award in the same array.

Currently marked on **8 records**: the ISSLS Basic Science Prize (2024) journal paper; BioSpine Japan outstanding mini-oral (2026); ISSLS Best Poster (2026); ORS Spine Section Best Poster (2026, FSS abstract presented by coauthor Luca Ambrosio); BioSpine Japan outstanding mini-oral (2025, adipose-secretome abstract presented by coauthor Clara Ruiz-Fernández); ORS Spine and Preclinical Models Section poster awards (2024, same abstract); ORS Best Poster (2020); and PSRS Best Poster (2019). An award can legitimately mark a coauthored abstract even if the recipient/presenter is a collaborator; make the recipient explicit in the tooltip. The separate BioSpine Japan 2025 mini-oral award certificate issued to Jordy Schol does not identify the awarded presentation title; his two 2025 presentations have not been disambiguated, so it is not yet attached to a specific abstract. Kieran Joyce's 2019 PSRS podium award concerns a distinct glycomics abstract; Jordy's coauthorship has not been verified, so it is also not marked.

## Research topic taxonomy

Every record in the publications archive has a curated `tags` array. Journal paper tags live in `publications.json`; book chapter, patent and conference tags live in `scholarly-outputs.json`. `publications.html` contains corresponding visible, clickable topic chips and `data-tags` attributes for all **138** records. The tags were curated using individual titles and established research themes rather than generated from impact metrics.

`archive.js` populates the full topic dropdown from existing record tags and combines topic selection with title/tag keyword search, and year filters. The page also features popular-topic shortcuts; clicking a publication's topic chip resets other filters to display all related research. When adding a publication, update its tags in the source JSON and its corresponding HTML entry. Use the existing topic vocabulary where possible to keep filters useful. Do not drop the 50 journal abstract expanders or the 51 Dimensions/Altmetric pairs when regenerating the list.

## Publication data

**Do not delete the existing research archive when updating the layout.** The current `publications.html` intentionally preserves 50 journal papers, 3 book chapters, 2 patent families, and 83 conference abstracts (138 records), together with 51 pairs of circular Dimensions and Altmetric badge embeds on DOI-linked works.

The source records are also retained in `publications.json` (journal papers) and `scholarly-outputs.json` (chapters, patents, abstracts). The HTML archive is presently a static snapshot and must be regenerated or deliberately updated when the data files change. `archive.js` provides client-side search and filters. No automated ORCID synchronization is currently enabled.

## Style and behavior

The deep-navy/turquoise palette and scientific editorial layout are in `style.css`. Shared navigation, accessible scroll reveals, and glass motion are in `app.js`. Motion is reduced for visitors preferring reduced motion. No build step or server-side application is required.

GitHub Pages should deploy branch `main` from the repository root. Deployments can be monitored under Actions.

## News and updates

The website includes a curated news archive covering 2019 to 2026. Edit `updates.json` to add or revise entries. Each item must include a date in `YYYY-MM` format, a category (Awards, Publications, Conferences, or Grants), headline, concise summary, relevant supporting URL, call-to-action label, and local illustration path with descriptive alt text. `news.html` has an accessible static snapshot, and `updates.js` replaces it from JSON when available. The homepage shows the three most recent items through the same data feed. When updating an entry, also regenerate static HTML snapshots so the news remains available if JavaScript or fetch is disabled.

The illustration assets are original editorial SVG artwork in `news-images/`, not photographs or original microscope images. If adding real photographs, verify image rights and captions. Do not invent dates, prizes, or publication status.
