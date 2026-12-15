# Jordy Schol · Research portfolio

A static GitHub Pages website for Jordy Schol, biomedical researcher in regenerative medicine and spine biology.

## Public pages
- Homepage: `index.html`
- Research narrative: `research.html`
- About: `about.html`
- Publications: `publications.html`
- Career: `career.html`
- Contact: `contact.html`
- Privacy information: `privacy.html`

## Publication data

**Do not delete the existing research archive when updating the layout.** The current `publications.html` intentionally preserves 50 journal papers, 3 book chapters, 2 patent families, and 83 conference abstracts (138 records), together with 51 pairs of circular Dimensions and Altmetric badge embeds on DOI-linked works.

The source records are also retained in `publications.json` (journal papers) and `scholarly-outputs.json` (chapters, patents, abstracts). The HTML archive is presently a static snapshot and must be regenerated or deliberately updated when the data files change. `archive.js` provides client-side search and filters. No automated ORCID synchronization is currently enabled.

## Style and behavior

The deep-navy/turquoise palette and scientific editorial layout are in `style.css`. Shared navigation, accessible scroll reveals, and glass motion are in `app.js`. Motion is reduced for visitors preferring reduced motion. No build step or server-side application is required.

GitHub Pages should deploy branch `main` from the repository root. Deployments can be monitored under Actions.
