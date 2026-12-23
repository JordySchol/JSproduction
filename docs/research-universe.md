# Research universe

The dedicated page is `research-universe.html`; the homepage contains a compact preview.

## Sources and automatic updates

The browser reads three current, same-origin files on each visit:

- `publications.json`: the curated journal publication archive.
- `scholarly-outputs.json` (`inPress`): accepted articles not yet in the published journal list.
- `impact-data/history.json`: the latest recorded DOI-level Dimensions and OpenAlex citation snapshot maintained by the existing research impact workflow.

There is no second publication database or additional collection workflow to maintain. New journal articles appear automatically when added to the archive, even if their citations have not yet been indexed. The normal publication workflow should move an accepted article from inPress to publications upon publication; DOI and normalized exact-title duplicates are suppressed. A missing citation value is shown as a dashed outline, not as zero.

## Visual model

`assets/js/research-universe.js` assigns each paper a primary topic using ordered rules over its source tags. Unmatched records receive an Other research topic. Related papers use a weighted shared-tag similarity score, downweighting generic tags and excluding purely generic overlap. Each paper's strongest connections are rendered as edges; selected papers expose related records and shared tags. Edges do not mean that one paper cites another.

The map has search, topic and year controls, a citation-source selector, year-by-year growth playback, pan and zoom, an accessible list of matching papers, a selected-paper panel, and DOI/archive links. A direct paper link can use the query parameter `?paper=<encoded paper ID>`. No publication assets, analytics or citation providers are contacted by the visualization directly.

Run `node --test tests/research-universe.test.cjs` from the repository root to test data ingestion, missing values, deduplication, graph relationships and desktop/compact layout collision checks.
