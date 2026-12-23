# Portfolio maintenance

The public site is served directly from the repository root. There is no compilation step.
Keep page names, standalone project pages, robots.txt, sitemap.xml, CNAME and shared PDF URLs stable.

## Layout

| Path | Purpose |
| --- | --- |
| assets/css | Shared and page styles, including projects.css |
| assets/js | Browser scripts, interactive disc, consent gate and forecast workers |
| assets/images | Profile images |
| assets/home | Homepage images, cached video thumbnails and disc model atlases |
| assets/NewsImages, news-images, assets/awards | Published artwork and photographs with established links |
| assets/papers | Shared papers, with existing filenames retained |
| data | Publication and reader metadata |
| impact-data | Historical observations, forecasts, benchmarks, portraits and analytics |
| scripts/disc | Offline rendering and packing tools |
| scripts | Automated collectors, forecast and validation tools |
| tests | JavaScript and Python regression tests |
| docs | Maintenance notes, research methods and workflow documentation |

## Editing

Edit research.html for project stories, diagrams and theme buttons. Match each data-project value to its project panel and network button. Keep the standalone page link. Use an existing paper image only when it represents that project. The compact mobile switcher and wider sidebar share one list.

Page-relative fetch URLs resolve from the HTML document. Node imports resolve from the calling script. Keep the public JSON entry points at the root for existing clients and scheduled jobs. Edit curated news in updates.json and news.html together. Keep publication search metadata in publications.html synchronised with scholarly-outputs.json. Preserve the DOI order and existing article links. The printable CV uses career-data.json and links to the separate one-page PDF.

## Scheduled jobs

| Workflow | Writes or checks |
| --- | --- |
| homepage-refresh | home-data.json and cached thumbnails under assets/home |
| impact-history | publications.json and collection snapshots under impact-data |
| impact-benchmarks | impact-data/benchmarks.json |
| researcher-portraits | impact-data/author-portraits.json and portraits |
| publication-watch | Candidate report and issue for review |
| website-health | website-health.json |
| website-quality | website-quality.json |
| career-timeline | Checks timeline changes on push and pull request |

The forecast task runs scripts/save-outlook.cjs and loads assets/js/publication-model-v2.js. Keep scheduled collectors on main. Never overwrite newer snapshots when integrating a branch.

## Validation and rollback

From a clean checkout run python scripts/check_layout.py, node --test tests/*.test.cjs, python -m unittest discover -s tests and python scripts/check_publications.py --self-test. The portfolio-checks workflow runs these read-only checks. Serve the repository root with python -m http.server and exercise mobile and desktop navigation, the disc slider, research selection, CV and archive search. Confirm Pages deployment and scheduled runs after integration. To roll back, revert the specific refactor commit or merge and preserve newer data commits.
