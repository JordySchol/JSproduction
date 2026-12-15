/* On-demand published abstracts for the journal-paper archive.
   Journal records and native <details> controls work even if this file is blocked.
   Only the source abstract is displayed, never a generated summary. */
(() => {
  'use strict';
  const panels = [...document.querySelectorAll('.pub.archive-record[data-kind="journal"] .pub-abstract[data-doi]')];
  if (!panels.length) return;

  const cache = new Map();
  const norm = doi => String(doi || '').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').toLowerCase();
  const message = (text, sourceName, sourceUrl) => ({text, sourceName, sourceUrl});

  async function retrieve(url) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8500);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {Accept: 'application/json'},
        mode: 'cors'
      });
      if (!response.ok) throw new Error('Service unavailable: ' + response.status);
      return await response.json();
    } finally {
      window.clearTimeout(timer);
    }
  }

  /* Strip publisher XML/HTML while retaining readable paragraph breaks.
     Render via textContent only, never insert third-party markup into the page. */
  function plainText(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    let input = value.replace(/<\/(?:p|h[1-6]|section|abstract|jats:p|jats:title)>/gi, '\n\n');
    const doc = new DOMParser().parseFromString(input, 'text/html');
    return (doc.body.textContent || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ')
      .replace(/\s*\n\s*/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  async function fromEuropePMC(doi) {
    const url = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query='
      + encodeURIComponent('DOI:' + doi) + '&format=json&resultType=core&pageSize=5';
    const result = await retrieve(url);
    const matches = result?.resultList?.result || [];
    const item = matches.find(record => norm(record.doi) === norm(doi) && record.abstractText);
    const abstract = plainText(item?.abstractText);
    if (abstract.length < 45) throw new Error('No abstract available in Europe PMC');
    const recordUrl = item?.source && item?.id
      ? 'https://europepmc.org/article/' + encodeURIComponent(item.source) + '/' + encodeURIComponent(item.id)
      : 'https://europepmc.org/search?query=' + encodeURIComponent('DOI:' + doi);
    return message(abstract, 'Europe PMC', recordUrl);
  }

  async function fromCrossref(doi) {
    const url = 'https://api.crossref.org/works/' + encodeURIComponent(doi);
    const item = (await retrieve(url))?.message;
    if (norm(item?.DOI) !== norm(doi)) throw new Error('DOI mismatch from Crossref');
    const abstract = plainText(item?.abstract);
    if (abstract.length < 45) throw new Error('No abstract available in Crossref');
    return message(abstract, 'Crossref', 'https://doi.org/' + doi);
  }

  async function fromOpenAlex(doi) {
    const url = 'https://api.openalex.org/works/' + encodeURIComponent('https://doi.org/' + doi);
    const item = await retrieve(url);
    if (norm(item?.doi) !== norm(doi)) throw new Error('DOI mismatch from OpenAlex');
    const inverted = item?.abstract_inverted_index;
    if (!inverted || typeof inverted !== 'object') throw new Error('No abstract available in OpenAlex');
    const tokens = Object.entries(inverted).flatMap(([word, positions]) =>
      Array.isArray(positions) ? positions.map(position => [position, word]) : []
    ).sort((a, b) => a[0] - b[0]);
    const abstract = tokens.map(([, word]) => word).join(' ').replace(/\s+([,.;:!?])/g, '$1').trim();
    if (abstract.length < 45) throw new Error('No abstract available in OpenAlex');
    return message(abstract, 'OpenAlex', item?.id || 'https://doi.org/' + doi);
  }

  function abstractFor(doi) {
    const key = norm(doi);
    if (!cache.has(key)) {
      const attempts = [fromEuropePMC(key), fromCrossref(key), fromOpenAlex(key)];
      cache.set(key, Promise.any(attempts).catch(() => null));
    }
    return cache.get(key);
  }

  function render(panel, result) {
    const status = panel.querySelector('.abstract-status');
    const source = panel.querySelector('.abstract-source');
    if (!status) return;
    if (!result) {
      status.textContent = 'The original abstract is not available through the connected scholarly databases. Open the publisher page below to read the article and its abstract.';
      panel.dataset.abstractState = 'unavailable';
      return;
    }
    status.textContent = result.text;
    status.classList.add('abstract-text');
    if (source) {
      const link = document.createElement('a');
      link.href = result.sourceUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = result.sourceName + ' record ↗';
      const label = document.createElement('span');
      label.textContent = 'Abstract source: ';
      source.prepend(label, link, document.createTextNode(' · '));
    }
    panel.dataset.abstractState = 'loaded';
  }

  panels.forEach(panel => {
    panel.addEventListener('toggle', async () => {
      if (!panel.open || panel.dataset.abstractState) return;
      panel.dataset.abstractState = 'loading';
      const status = panel.querySelector('.abstract-status');
      if (status) status.textContent = 'Retrieving published abstract…';
      const abstract = await abstractFor(panel.dataset.doi);
      render(panel, abstract);
    });
  });
})();
