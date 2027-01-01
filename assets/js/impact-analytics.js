/* Research impact analyses. Provider readings, calculations and backfills stay separate. */
(function (scope, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (scope && scope.document) { scope.ImpactAnalytics = api; api.init(scope.document); }
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const DAY = 86400000;
  const COLORS = ['#69ded1', '#79a9f5', '#d2a6ec', '#edc38a', '#e99aa2', '#8caebb'];
  const METRICS = {openalex_citations: 'OpenAlex', dimensions_citations: 'Dimensions'};
  const number = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
  const valid = value => number(value) !== null && value >= 0 ? value : null;
  const sum = values => values.reduce((total, value) => total + value, 0);
  const mean = values => values.length ? sum(values) / values.length : null;
  const shortId = value => String(value || '').replace(/\/$/, '').split('/').pop();
  const doiKey = value => String(value || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim().toLowerCase();
  const dateTime = value => Date.parse(String(value || '').length === 10 ? value + 'T00:00:00Z' : value);
  const fmt = (value, digits = 2) => number(value) === null ? 'N/A' : value.toLocaleString('en-US', {minimumFractionDigits: Number.isInteger(value) ? 0 : digits, maximumFractionDigits: digits});
  const formatPercent = (value, showSign = false) => number(value) === null ? 'N/A' : (showSign && value > 0 ? '+' : '') + value.toLocaleString('en-US', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + '%';
  const signed = value => number(value) === null ? 'N/A' : (value > 0 ? '+' : '') + fmt(value);
  const plural = (value, noun) => fmt(value) + ' ' + noun + (value === 1 ? '' : 's');
  const dateLabel = value => Number.isFinite(dateTime(value)) ? new Date(dateTime(value)).toLocaleDateString('en-US', {year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC'}) : 'Date unavailable';

  // A same-day rerun enriches that day's observation, never a very short rate interval.
  function dailySnapshots(snapshots) {
    const days = new Map();
    (snapshots || []).filter(s => s && s.date && s.papers && Number.isFinite(dateTime(s.date)))
      .slice().sort((a, b) => dateTime(a.collected_at || a.date) - dateTime(b.collected_at || b.date))
      .forEach(snapshot => days.set(snapshot.date, snapshot));
    return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  function compareSnapshots(previous, current, metric) {
    if (!previous || !current || previous.date === current.date) return null;
    const elapsed = (dateTime(current.collected_at || current.date) - dateTime(previous.collected_at || previous.date)) / DAY;
    if (!Number.isFinite(elapsed) || elapsed <= 0) return null;
    const before = previous.papers || {}, after = current.papers || {};
    const beforeKeys = Object.keys(before).filter(doi => valid(before[doi][metric]) !== null);
    const afterKeys = Object.keys(after).filter(doi => valid(after[doi][metric]) !== null);
    const matched = afterKeys.filter(doi => valid(before[doi]?.[metric]) !== null);
    if (!matched.length) return null;
    const oldTotal = sum(matched.map(doi => before[doi][metric]));
    const newTotal = sum(matched.map(doi => after[doi][metric]));
    return {
      date: current.date, from: previous.date, days: elapsed, count: matched.length,
      oldTotal, newTotal, change: newTotal - oldTotal, perDay: (newTotal - oldTotal) / elapsed,
      percent: oldTotal > 0 ? 100 * (newTotal - oldTotal) / oldTotal : null,
      added: afterKeys.filter(doi => !matched.includes(doi)).length,
      dropped: beforeKeys.filter(doi => !matched.includes(doi)).length,
      previousMeasured: beforeKeys.length, currentMeasured: afterKeys.length
    };
  }

  function velocityRows(snapshots, metric) {
    const days = dailySnapshots(snapshots);
    return days.slice(1).map((snapshot, index) => compareSnapshots(days[index], snapshot, metric)).filter(Boolean);
  }

  // Workbook dates have month precision. Month starts are plotting/interval anchors only.
  const MONTH = /^\d{4}-(?:0[1-9]|1[0-2])$/;
  const monthNumber = month => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
  const monthLabel = value => new Date(dateTime(value)).toLocaleDateString('en-US', {year: 'numeric', month: 'short', timeZone: 'UTC'});
  function workbookSnapshots(rows) {
    const months = new Map();
    for (const row of rows || []) {
      if (!MONTH.test(row.month || '') || !row.doi || valid(row.dimensions_citations) === null) continue;
      const month = row.month, doi = doiKey(row.doi);
      const snapshot = months.get(month) || {date: month + '-01', month, datePrecision: 'month', source: 'Workbook', papers: {}};
      if (!Object.hasOwn(snapshot.papers, doi)) snapshot.papers[doi] = {
        dimensions_citations: row.dimensions_citations, estimated: row.estimated_dimensions === true
      };
      months.set(month, snapshot);
    }
    return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
  }

  function compareMonthly(previous, current) {
    if (!previous || !current) return null;
    const result = compareSnapshots(previous, current, 'dimensions_citations');
    if (!result) return null;
    const matched = Object.keys(current.papers || {}).filter(doi =>
      valid(current.papers[doi]?.dimensions_citations) !== null && valid(previous.papers?.[doi]?.dimensions_citations) !== null);
    return {...result, month: current.month, datePrecision: 'month',
      source: previous.source === current.source ? current.source : 'Mixed workbook / automated',
      estimatedCount: matched.filter(doi => previous.papers[doi].estimated || current.papers[doi].estimated).length,
      approximateDays: true};
  }

  // Headline changes are net counts, never rates extrapolated to a week or month.
  // Select a nearby measured baseline around the desired date at weekly cadence.
  // A month-precision workbook baseline is allowed only for the monthly card
  // and remains explicitly labelled as a month-to-month record comparison.
  function overviewCitationChange(snapshots, metric, period, workbook = []) {
    if (period !== 7 && period !== 30) return null;
    const daily = dailySnapshots(snapshots), current = daily.at(-1);
    if (!current) return null;
    const tolerance = period === 7 ? 1 : 5;
    const candidates = daily.slice(0, -1).map(previous => ({
      previous, intervalDays: (dateTime(current.date) - dateTime(previous.date)) / DAY
    })).filter(row => Math.abs(row.intervalDays - period) <= tolerance)
      .sort((a, b) => Math.abs(a.intervalDays - period) - Math.abs(b.intervalDays - period) || b.intervalDays - a.intervalDays);
    for (const candidate of candidates) {
      const compared = compareSnapshots(candidate.previous, current, metric);
      if (compared) return {...compared, kind: 'automated', intervalDays: candidate.intervalDays, estimatedCount: 0};
    }
    if (period !== 30 || metric !== 'dimensions_citations') return null;
    const month = current.date.slice(0, 7);
    if (!MONTH.test(month)) return null;
    const previous = workbook.find(row => MONTH.test(row.month || '') && monthNumber(month) - monthNumber(row.month) === 1);
    if (!previous) return null;
    const compared = compareMonthly(previous, {...current, month, source: 'Automated'});
    return compared ? {...compared, kind: 'monthly-record', fromMonth: previous.month, toMonth: month} : null;
  }

  // Historical daily averages use calendar-month anchor distances, not known observation days.
  function workbookVelocityRows(workbook) {
    return workbook.slice(1).map((current, i) => {
      const previous = workbook[i];
      return monthNumber(current.month) - monthNumber(previous.month) === 1 ? compareMonthly(previous, current) : null;
    }).filter(Boolean);
  }

  // For monthly growth, select one observation per month; the last available automated
  // observation takes priority over the workbook for an overlapping month. Never add them.
  function monthlyGrowthRows(workbook, automatic, lag = 1) {
    const byMonth = new Map(workbook.map(snapshot => [snapshot.month, snapshot]));
    dailySnapshots(automatic).forEach(snapshot => {
      if (!Object.values(snapshot.papers || {}).some(p => valid(p?.dimensions_citations) !== null)) return;
      const month = snapshot.date.slice(0, 7);
      if (!MONTH.test(month)) return;
      byMonth.set(month, {month, date: month + '-01', datePrecision: 'month', source: 'Automated', papers: snapshot.papers});
    });
    const sorted = [...byMonth.values()].sort((a,b) => a.month.localeCompare(b.month));
    const byNumber = new Map(sorted.map(snapshot => [monthNumber(snapshot.month), snapshot]));
    return sorted.map(snapshot => compareMonthly(byNumber.get(monthNumber(snapshot.month) - lag), snapshot)).filter(Boolean);
  }

  function workbookIndexRows(workbook) {
    return workbook.map(snapshot => ({date: snapshot.date, month: snapshot.month, datePrecision: 'month',
      source: 'Workbook', ...snapshotIndices(snapshot, 'dimensions_citations'),
      estimatedCount: Object.values(snapshot.papers || {}).filter(p => p.estimated && valid(p.dimensions_citations) !== null).length}));
  }

  function indices(values) {
    const ordered = values.map(valid).filter(value => value !== null).sort((a, b) => b - a);
    return {h: ordered.filter((value, index) => value >= index + 1).length,
      i10: ordered.filter(value => value >= 10).length,
      hundred: ordered.filter(value => value >= 100).length,
      total: ordered.length ? sum(ordered) : null, measured: ordered.length};
  }

  function snapshotIndices(snapshot, metric) {
    const papers = Object.values(snapshot?.papers || {});
    return {...indices(papers.map(paper => paper[metric])), expected: papers.length};
  }

  // Minimum measured-collection path: raise the closest below-target papers until
  // target distinct papers each have at least target citations. Missing readings never
  // become zero, and ties at the selection boundary remain interchangeable.
  function hIndexGoals(snapshot, metric, steps = 3) {
    const entries = Object.entries(snapshot?.papers || {});
    const papers = entries.map(([doi, paper]) => ({
      doi, title: paper?.title || doi, year: paper?.year, citations: valid(paper?.[metric])
    })).filter(paper => paper.citations !== null)
      .sort((a, b) => b.citations - a.citations || a.doi.localeCompare(b.doi));
    const current = indices(papers.map(paper => paper.citations)).h;
    const goals = [];
    if (papers.length) {
      for (let delta = 1; delta <= steps && current + delta <= papers.length; delta++) {
        const target = current + delta;
        const qualified = papers.filter(paper => paper.citations >= target).length;
        const needed = target - qualified;
        const below = papers.filter(paper => paper.citations < target);
        const selected = below.slice(0, needed);
        if (!selected.length || selected.length < needed) continue;
        const cutoff = selected.at(-1).citations;
        const required = below.filter(paper => paper.citations > cutoff);
        const tied = below.filter(paper => paper.citations === cutoff);
        const slots = needed - required.length;
        const interchangeable = tied.length > slots;
        const candidates = [...required, ...tied].map(paper => ({
          ...paper, additional: Math.ceil(target - paper.citations),
          interchangeable: interchangeable && paper.citations === cutoff
        }));
        goals.push({
          target, delta, qualified, needed, minimum: sum(selected.map(paper => Math.ceil(target - paper.citations))),
          candidates, interchangeable, tiedCount: tied.length, tiedSlots: slots, cutoff
        });
      }
    }
    return {current, measured: papers.length, expected: entries.length, goals};
  }

  function milestoneRows(snapshots, metric) {
    const days = dailySnapshots(snapshots);
    const observations = days.map(snapshot => ({date: snapshot.date, ...snapshotIndices(snapshot, metric)}));
    const rows = [];
    [['total', 'Collection citations', [100, 250, 500, 1000, 1500, 2000, 2500, 5000, 10000]],
      ['h', 'Collection h-index', [5, 10, 15, 20, 25, 30, 40, 50]]].forEach(([key, label, thresholds]) => {
      thresholds.forEach(threshold => {
        const first = observations.find(row => row.measured > 0 && row[key] >= threshold);
        if (first) rows.push({label: label + ' ' + fmt(threshold), date: first.date,
          baseline: first === observations.find(row => row.measured > 0), coverage: first.measured + '/' + first.expected});
      });
    });
    return rows;
  }

  // Omitted annual bins mean zero only inside a provider-declared available interval.
  function annualValue(work, year, asOfYear) {
    if (work.annual_counts_available !== true || year > asOfYear ||
      (number(work.annual_counts_end) !== null && year > work.annual_counts_end)) return null;
    const entry = (work.counts_by_year || []).find(row => Number(row.year) === year);
    // A documented nonzero prepublication citation (online-first indexing) is retained.
    if (entry && valid(entry.cited_by_count) !== null && valid(entry.cited_by_count) > 0) return valid(entry.cited_by_count);
    const start = number(work.annual_counts_start);
    const published = number(work.openalex_year) ?? number(work.year);
    if (start === null || year < start || published === null || year < published) return null;
    // Omitted years are zero only after publication and inside known source coverage.
    return entry ? valid(entry.cited_by_count) : 0;
  }

  function annualRows(works, asOfYear) {
    const starts = works.filter(work => work.annual_counts_available === true)
      .map(work => number(work.annual_counts_start)).filter(year => year !== null);
    if (!starts.length) return [];
    const years = [];
    const first = Math.max(2012, Math.min(...starts));
    for (let year = first; year <= asOfYear; year++) {
      const eligible = works.filter(work => ((number(work.openalex_year) ?? number(work.year)) !== null && (number(work.openalex_year) ?? number(work.year)) <= year) ||
        (work.counts_by_year || []).some(row => Number(row.year) === year));
      const readings = eligible.map(work => annualValue(work, year, asOfYear)).filter(value => value !== null);
      const total = readings.length ? sum(readings) : null;
      const complete = readings.length === eligible.length && eligible.length > 0;
      const paired = eligible.map(work => {
        const published = number(work.openalex_year) ?? number(work.year);
        const current = annualValue(work, year, asOfYear);
        let previous = annualValue(work, year - 1, asOfYear);
        // A work first published this year has a structural zero in the previous year.
        // An explicit earlier citation bin takes priority over that assumption.
        if (previous === null && current !== null && published === year &&
          !(work.counts_by_year || []).some(row => Number(row.year) === year - 1)) previous = 0;
        return {current, previous};
      }).filter(pair => pair.current !== null && pair.previous !== null);
      const growthPrevious = sum(paired.map(pair => pair.previous)), growthCurrent = sum(paired.map(pair => pair.current));
      const growth = year < asOfYear && paired.length && growthPrevious > 0 ?
        100 * (growthCurrent - growthPrevious) / growthPrevious : null;
      years.push({year, total, measured: readings.length, expected: eligible.length, complete, growth,
        growthMeasured: paired.length, growthExpected: eligible.length, growthPrevious, growthCurrent, partialYear: year === asOfYear});
    }
    return years.filter(row => row.expected > 0);
  }

  function publicationAge(work, date) {
    const now = dateTime(date);
    const published = dateTime(work.publication_date);
    const exact = Number.isFinite(published) && work.publication_date_precision === 'day';
    if (exact) {
      const days = (now - published) / DAY;
      if (!Number.isFinite(days) || days < 0) return null;
      return {years: days / 365.25, approximate: false};
    }
    // A supplied date with unknown precision remains explicitly approximate.
    if (Number.isFinite(published) && !['year', 'year_only'].includes(work.publication_date_precision)) {
      const days = (now - published) / DAY;
      if (Number.isFinite(days) && days >= 0) return {years: days / 365.25, approximate: true};
    }
    const year = number(work.openalex_year) ?? number(work.year), nowYear = new Date(now).getUTCFullYear();
    if (year === null || year > nowYear || !Number.isFinite(now)) return null;
    // January 1 is a labelled calendar-year approximation, never an invented exact date.
    return {years: Math.max(0, (now - Date.UTC(year, 0, 1)) / DAY / 365.25), approximate: true};
  }

  function topicRows(works, field = 'tags') {
    const topics = new Map();
    works.forEach(work => {
      const values = field === 'tags' ? work.tags || [] : (work.topics || []).map(topic => topic.name).filter(Boolean);
      new Set(values).forEach(name => {
        if (!topics.has(name)) topics.set(name, {name, papers: 0, citations: [], fwci: []});
        const row = topics.get(name); row.papers++;
        if (valid(work.citations) !== null) row.citations.push(work.citations);
        if (valid(work.fwci) !== null) row.fwci.push(work.fwci);
      });
    });
    return [...topics.values()].map(row => ({...row, measured: row.citations.length,
      total: row.citations.length ? sum(row.citations) : null, mean: mean(row.citations),
      fwciCount: row.fwci.length, meanFwci: mean(row.fwci)}));
  }


  function concentration(works,n) {
    const counts=works.map(w=>valid(w.citations)).filter(v=>v!==null).sort((a,b)=>b-a),total=sum(counts);
    return {share:total?sum(counts.slice(0,n))/total*100:null,total,measured:counts.length};
  }
  function citationIndependence(works,citing,focus) {
    const authorsByDoi=new Map(),knownInstitutions=new Set();
    works.forEach(w=>{
      authorsByDoi.set(doiKey(w.doi),new Set((w.authors||[]).map(p=>shortId(p.id)).filter(Boolean)));
      (w.authors||[]).forEach(p=>(p.institutions||[]).forEach(inst=>{if(inst.id)knownInstitutions.add(shortId(inst.id));}));
    });
    const res={total:0,personal:0,coauthor:0,independent:0,unknown:0,outside:0,inside:0,unknownInstitution:0};
    uniqueCitingWorks(citing).forEach(w=>{
      res.total++;
      const ids=new Set((w.authors||[]).map(p=>shortId(p.id)).filter(Boolean));
      const cites=(w.cites||[]).map(doiKey).filter(d=>authorsByDoi.has(d));
      const personal=w.is_self_citation===true||(focus?.id&&ids.has(shortId(focus.id)))||(focus?.orcid&&(w.authors||[]).some(p=>shortId(p.orcid)===shortId(focus.orcid)));
      const overlap=cites.some(doi=>[...ids].some(id=>authorsByDoi.get(doi).has(id)));
      if(personal)res.personal++;
      else if(overlap)res.coauthor++;
      else if(!ids.size||!cites.length||w.authors_truncated)res.unknown++;
      else res.independent++;
      const affiliations=new Set((w.authors||[]).flatMap(p=>(p.institutions||[]).map(inst=>shortId(inst.id)).filter(Boolean)));
      if(!affiliations.size)res.unknownInstitution++;
      else if([...affiliations].some(id=>knownInstitutions.has(id)))res.inside++;
      else res.outside++;
    });
    return res;
  }
  function topicTrajectory(works,year,field='tags') {
    const groups=new Map(),years=annualRows(works,year).map(r=>r.year);
    works.forEach(w=>new Set(field==='tags'?(w.tags||[]):(w.topics||[]).map(t=>t.name).filter(Boolean)).forEach(tag=>{
      if(!groups.has(tag))groups.set(tag,[]);
      groups.get(tag).push(w);
    }));
    return [...groups].map(([name,members])=>{
      let cumulative=0;
      const points=years.map(y=>{
        const eligible=members.filter(w=>(number(w.openalex_year)??number(w.year)??9999)<=y);
        const values=eligible.map(w=>annualValue(w,y,year));
        const complete=eligible.length>0&&values.every(v=>v!==null);
        if(complete)cumulative+=sum(values);
        return {date:y+'-12-31',value:complete?cumulative:null,count:values.filter(v=>v!==null).length};
      });
      return {name,papers:members.length,total:cumulative,points};
    }).sort((x,y)=>y.total-x.total);
  }
  function impactCohorts(works,year) {
    const eligible=works.filter(w=>valid(w.citations)!==null);
    const sustained=eligible.filter(w=>year-(number(w.openalex_year)??number(w.year)??year)>=5).map(work=>{
      const bins=(work.counts_by_year||[]).filter(r=>r.year<=year&&valid(r.cited_by_count)!==null);
      const peak=Math.max(0,...bins.map(r=>r.cited_by_count));
      const recent=[year-1,year-2].map(y=>annualValue(work,y,year)).filter(v=>v!==null);
      return {work,recent:recent.length?mean(recent):null,ratio:peak&&recent.length?mean(recent)/peak*100:null};
    }).filter(r=>r.ratio!==null).sort((x,y)=>y.ratio-x.ratio||y.recent-x.recent);
    const emerging=eligible.filter(w=>year-(number(w.openalex_year)??number(w.year)??0)<=3)
      .map(work=>({work,age:publicationAge(work,year+'-12-16')})).filter(r=>r.age&&r.age.years>=.25)
      .map(r=>({...r,rate:r.work.citations/Math.max(1,r.age.years)})).sort((x,y)=>y.rate-x.rate);
    return {sustained,emerging};
  }

  function uniqueCitingWorks(works, excludeSelf = false) {
    const seen = new Map();
    (works || []).forEach(work => {
      if (!work?.id || (excludeSelf && work.is_self_citation === true)) return;
      if (!seen.has(work.id)) seen.set(work.id, work);
    });
    return [...seen.values()];
  }

  function countryRows(works) {
    const countries = new Map();
    let unknown = 0;
    uniqueCitingWorks(works).forEach(work => {
      const codes = new Set((work.countries || []).filter(code => typeof code === 'string' && /^[A-Z]{2}$/.test(code)));
      if (!codes.size) unknown++;
      codes.forEach(code => countries.set(code, (countries.get(code) || 0) + 1));
    });
    return {rows: [...countries].map(([code, count]) => ({code, count})).sort((a, b) => b.count - a.count || a.code.localeCompare(b.code)), unknown};
  }

  const EU27 = ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE'];
  function populationGeography(works, populations = {}) {
    const unique = uniqueCitingWorks(works), countries = countryRows(unique);
    const members = new Set(EU27);
    const population = code => valid(populations[code]) > 0 ? populations[code] : null;
    const rate = (count, residents) => residents > 0 ? count * 1e6 / residents : null;
    const rows = countries.rows.map(row => {
      const residents = population(row.code);
      return {...row, residents, perMillion: rate(row.count, residents)};
    });
    const euCount = unique.filter(work => (work.countries || []).some(code => members.has(code))).length;
    const euPopulation = EU27.every(code => population(code) !== null) ? sum(EU27.map(population)) : null;
    return {...countries, rows, eu: {code:'EU',count:euCount,residents:euPopulation,perMillion:rate(euCount,euPopulation)}};
  }

  function frequentResearchers(works) {
    const researchers = new Map();
    uniqueCitingWorks(works).forEach(work => {
      const people = new Map();
      (work.authors || []).forEach(author => {if (author.id) people.set(author.id, author);});
      people.forEach((author, id) => {
        const row = researchers.get(id) || {id, name: author.name || shortId(id), count: 0, links: 0};
        row.count++; row.links += new Set(work.cites || []).size;
        researchers.set(id, row);
      });
    });
    return [...researchers.values()].sort((a, b) => b.count - a.count || b.links - a.links || a.name.localeCompare(b.name));
  }

  function isFocus(author, focus) {
    return Boolean((focus?.id && shortId(author.id) === shortId(focus.id)) ||
      (focus?.orcid && shortId(author.orcid) === shortId(focus.orcid)));
  }

  function networkData(works, kind, focus) {
    const nodes = new Map(), edges = new Map();
    let eligible = 0, unresolved = 0;
    const used = new Set();
    works.forEach(work => {
      const workId = doiKey(work.doi) || work.openalex_id;
      if (!workId || used.has(workId)) return;
      used.add(workId);
      const authors = work.authors || [];
      if (kind === 'authors' && !authors.some(author => isFocus(author, focus))) {unresolved++; return;}
      const members = new Map();
      if (kind === 'authors') authors.forEach(author => {
        if (author.id) members.set(author.id, {id: author.id, name: author.name || shortId(author.id), focus: isFocus(author, focus)});
      });
      else authors.forEach(author => (author.institutions || []).forEach(institution => {
        if (institution.id) members.set(institution.id, {id: institution.id, name: institution.name || shortId(institution.id), country: institution.country_code});
      }));
      if (!members.size) {unresolved++; return;}
      eligible++;
      members.forEach((member, id) => {
        const node = nodes.get(id) || {...member, count: 0}; node.count++; nodes.set(id, node);
      });
      const ids = [...members.keys()].sort();
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        const key = ids[i] + '|' + ids[j], edge = edges.get(key) || {source: ids[i], target: ids[j], weight: 0};
        edge.weight++; edges.set(key, edge);
      }
    });
    return {nodes: [...nodes.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      edges: [...edges.values()].sort((a, b) => b.weight - a.weight), eligible, unresolved};
  }

  function authorshipRows(works) {
    const years = new Map();
    works.forEach(work => {
      if (number(work.year) === null) return;
      const row = years.get(work.year) || {year: work.year, first: 0, co_first: 0, coauthor: 0, unknown: 0};
      row[['first', 'co_first', 'coauthor'].includes(work.author_role) ? work.author_role : 'unknown']++;
      years.set(work.year, row);
    });
    return [...years.values()].sort((a, b) => a.year - b.year);
  }

  function observedSeries(snapshots, metric) {
    return dailySnapshots(snapshots).map(snapshot => {
      const readings = Object.values(snapshot.papers || {}).map(paper => valid(paper[metric])).filter(value => value !== null);
      return {date: snapshot.date, value: readings.length ? sum(readings) : null,
        count: readings.length, expected: Object.keys(snapshot.papers || {}).length};
    });
  }

  // Sort displayed numbers as numbers and keep missing values last in both directions.
  function sortValue(value) {
    const raw = String(value?.nodeType ? value.dataset?.sortKey ?? value.textContent ?? '' : value ?? '').trim();
    if (!raw || /^(?:n\/a|unavailable|unknown|unranked|not available|[·–])$/i.test(raw)) return {type: 'missing', value: null};
    const cleaned = raw.replace(/,/g, '').replace(/[%+]/g, '');
    if (/^-?\d+(?:\.\d+)?$/.test(cleaned)) return {type: 'number', value: Number(cleaned)};
    if (/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(raw) ||
      /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},?\s+\d{4}$/i.test(raw)) {
      const timestamp = Date.parse(raw);
      if (Number.isFinite(timestamp)) return {type: 'number', value: timestamp};
    }
    return {type: 'string', value: raw.toLocaleLowerCase()};
  }

  function sortRows(rows, column, direction) {
    return rows.slice().sort((a, b) => {
      const left = sortValue(a[column]), right = sortValue(b[column]);
      if (left.type === 'missing' || right.type === 'missing') {
        return left.type === 'missing' ? (right.type === 'missing' ? 0 : 1) : -1;
      }
      if (left.type === 'number' && right.type === 'number') return direction * (left.value - right.value);
      if (left.type === 'number' || right.type === 'number') return left.type === 'number' ? -1 : 1;
      return direction * String(left.value).localeCompare(String(right.value), undefined, {numeric: true});
    });
  }

  async function init(document) {
    const root = document.getElementById('impact-extended');
    if (!root) return;
    const el = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = String(text);
      return node;
    };
    const svgNode = (tag, attrs = {}, text) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
      Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
      if (text !== undefined) node.textContent = String(text);
      return node;
    };
    const note = text => el('p', 'impact-hint', text);
    const empty = (parent, text) => parent.append(el('div', 'ia-empty', text));
    const link = (title, href) => {
      const node = el('a', '', title);
      node.href = /^https:\/\//i.test(href || '') ? href : '#';
      node.target = '_blank'; node.rel = 'noopener noreferrer'; return node;
    };
    const paperLink = work => {
      const cell = el('div', 'ia-paper-title');
      cell.append(link(work.title || work.doi, 'https://doi.org/' + encodeURI(work.doi)));
      cell.append(el('span', 'impact-doi', [work.year, work.doi].filter(Boolean).join(' · ')));
      return cell;
    };
    const badgeNames = {measured: 'Measured', calculated: 'Calculated', estimated: 'Estimated', backfill: 'Historical backfill', unavailable: 'Unavailable'};
    const badge = (kind, title) => {
      const item = el('span', 'ia-badge ia-badge-' + kind, title || badgeNames[kind] || kind);
      return item;
    };
    const stats = (parent, rows) => {
      const grid = el('div', 'impact-mini-grid');
      rows.forEach(([label, value, foot]) => {
        const item = el('div', 'impact-mini');
        item.append(el('span', '', label), el('strong', '', value), el('small', '', foot || ''));
        grid.append(item);
      });
      parent.append(grid);
    };
    const table = (parent, headings, rows, options = {}) => {
      if (!rows.length) {empty(parent, options.empty || 'No data available for this selection.'); return;}
      const wrapper = el('div', 'impact-table-scroll ia-table-scroll');
      if (options.label) {wrapper.setAttribute('role', 'region'); wrapper.setAttribute('aria-label', options.label); wrapper.tabIndex = 0;}
      const result = el('table', 'impact-table ia-table' + (options.className ? ' '+options.className : '')), head = el('thead'), tr = el('tr'), body = el('tbody');
      const centered = headings.map((heading,index) => options.centered?.includes(index) ||
        /^(?:citation year|publication age|age in years|collection rank|interval ending|month ending|observed date)$/i.test(heading) ||
        rows.some(row => sortValue(row[index]).type==='number') &&
        rows.every(row => sortValue(row[index]).type!=='string') ||
        /^(?:citations|growth|net change|change \/ day|matched papers|annual \/ growth coverage|citation \/ fwci coverage|field percentile|measured papers|approximate ages)/i.test(heading));
      const pinned = options.pinnedRows || [], aggregates = options.aggregateRows || [];
      let orderColumn=-1, orderDirection=-1;
      const draw = data => {body.replaceChildren();[...pinned,...data].forEach(row => {
        const line = el('tr', (pinned.includes(row) || aggregates.includes(row)) ? 'ia-aggregate-row' : '');row.forEach((value,index) => {const cell=el('td',centered[index]?'ia-numeric':'');if(value?.nodeType)cell.append(value);else cell.textContent=String(value??'N/A');line.append(cell);});body.append(line);
      });};
      headings.forEach((heading,index) => {
        const th=el('th',centered[index]?'ia-numeric':'');th.scope='col';const button=el('button','ia-sort-header',heading+' ↕');button.type='button';button.title='Sort by '+heading;
        button.addEventListener('click',()=>{
          orderDirection=orderColumn===index?-orderDirection:-1;orderColumn=index;
          tr.querySelectorAll('th').forEach(cell=>cell.removeAttribute('aria-sort'));
          th.setAttribute('aria-sort',orderDirection===-1?'descending':'ascending');
          tr.querySelectorAll('button').forEach((btn,i)=>btn.textContent=headings[i]+' ↕');
          button.textContent=heading+(orderDirection===-1?' ↓':' ↑');
          draw(sortRows(rows,index,orderDirection));
        });
        th.append(button);tr.append(th);
      });
      head.append(tr);
      let allVisible=rows.length<=15;
      const show=el('button','impact-action impact-action-secondary ia-table-more','Show all '+rows.length+' rows');
      function page(data){draw(allVisible?data:data.slice(0,15));show.hidden=allVisible;}
      headings.forEach((heading,i)=>tr.children[i].querySelector('button').addEventListener('click',()=>page(sortRows(rows,orderColumn,orderDirection))));
      show.addEventListener('click',()=>{allVisible=!allVisible;show.textContent=allVisible?'Show fewer rows':'Show all '+rows.length+' rows';page(orderColumn<0?rows:sortRows(rows,orderColumn,orderDirection));});
      page(rows);result.append(head,body);wrapper.append(result);parent.append(wrapper);if(rows.length>15)parent.append(show);
    };

    const control = (parent, title, id, choices, initial, onChange) => {
      const label = el('label', 'ia-control', title), select = el('select'); select.id = id;
      choices.forEach(([value, labelText]) => {const option = el('option', '', labelText); option.value = value; select.append(option);});
      select.value = initial; label.append(select); parent.append(label);
      if (onChange) select.addEventListener('change', () => onChange(select.value));
      return select;
    };
    const historyToggle = (parent,id,onChange) => {
      const label=el('label','ia-history-toggle'), input=el('input');
      input.id=id;input.type='checkbox';input.checked=false;input.disabled=!workbook.length;
      label.append(input,el('span','','Dimensions (historical)'));
      parent.append(label);input.addEventListener('change',()=>onChange(input.checked));return input;
    };
    const section = (parent, id, numberLabel, title, description, badges) => {
      const card = el('section', 'impact-card impact-analytics-card'); card.id = id;
      const header = el('div', 'impact-card-header'), titles = el('div'), h2 = el('h2', '', title);
      h2.id = id + '-title'; card.setAttribute('aria-labelledby', h2.id);
      titles.append(el('span', 'impact-overline', numberLabel), h2, el('p', '', description));
      const evidence = el('div', 'ia-badges'); badges.forEach(kind => evidence.append(badge(kind)));
      header.append(titles, evidence); card.append(header); parent.append(card); return card;
    };
    const legend = (parent, rows) => {
      const wrap = el('div', 'ia-legend');
      rows.forEach(([label, color]) => {
        const item = el('span'), dot = el('i'); dot.style.background = color; dot.setAttribute('aria-hidden', 'true'); item.append(dot, document.createTextNode(label)); wrap.append(item);
      }); parent.append(wrap);
    };
    const bars = (parent, rows, keys, labels, title) => {
      if (!rows.length || !rows.some(row => keys.some(key => valid(row[key]) !== null))) {empty(parent, 'No observations available to plot.'); return;}
      const chart = svgNode('svg', {viewBox: '0 0 960 290', role: 'img', 'aria-label': title, class: 'ia-chart'});
      chart.append(svgNode('title', {}, title));
      chart.append(svgNode('text',{x:15,y:128,transform:'rotate(-90 15 128)',class:'impact-axis','text-anchor':'middle'}, /citation/i.test(title)?'Citations (n)':'Publications (n)'));
      const max = Math.max(1, ...rows.map(row => sum(keys.map(key => valid(row[key]) ?? 0))));
      const left = 84, top = 16, bottom = 240, width = 846, step = width / rows.length;
      for (let tick = 0; tick <= 4; tick++) {
        const value = max * tick / 4, y = bottom - (bottom - top) * value / max;
        chart.append(svgNode('line', {x1: left, x2: 938, y1: y, y2: y, class: 'impact-gridline'}));
        chart.append(svgNode('text', {x: left - 10, y: y + 4, 'text-anchor': 'end', class: 'impact-axis'}, fmt(value, value < 8 ? 1 : 0)));
      }
      rows.forEach((row, index) => {
        let base = bottom;
        const x = left + index * step + step * .17, barWidth = step * .66;
        keys.forEach((key, keyIndex) => {
          const value = valid(row[key]); if (value === null) return;
          const height = value / max * (bottom - top), rect = svgNode('rect', {x, y: base - height, width: barWidth,
            height: Math.max(height, value === 0 ? 1 : 0), fill: COLORS[keyIndex % COLORS.length], rx: 2, tabindex: 0,
            'aria-label': String(row.year ?? row.label) + ', ' + labels[keyIndex] + ': ' + fmt(value)});
          rect.append(svgNode('title', {}, String(row.year ?? row.label) + ' · ' + labels[keyIndex] + ': ' + fmt(value)));
          chart.append(rect); base -= height;
        });
        chart.append(svgNode('text', {x: x + barWidth / 2, y: 262, 'text-anchor': 'middle', class: 'impact-axis'}, row.year ?? row.label));
      });
      const scroll = el('div', 'ia-chart-scroll'); scroll.tabIndex = 0; scroll.setAttribute('role', 'region'); scroll.setAttribute('aria-label', title); scroll.append(chart); parent.append(scroll);
      globalThis.ImpactReveal?.register(chart, title, 'bars');
      legend(parent, labels.map((label, index) => [label, COLORS[index % COLORS.length]]));
    };
    const chosenFrequencies = new Map();
    const lineChart = (parent, series, title, bindPoint) => {
      const timeAxis=globalThis.ImpactTimeAxis;
      if(!timeAxis?.sample||/by topic/i.test(title)){drawLineChart(parent,series,title,bindPoint);return;}
      const monthlyOnly=/growth percentage/i.test(title);
      const options=monthlyOnly?[['monthly','Monthly'],['yearly','Yearly']]:[['daily','Daily'],['weekly','Weekly'],['monthly','Monthly'],['yearly','Yearly']];
      const initial=chosenFrequencies.get(title)||(monthlyOnly?'monthly':'daily');
      const controls=el('div'),body=el('div'),hint=el('span','impact-time-sr-only');
      const frequencyId='ia-frequency-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-');
      function draw(frequency){
        chosenFrequencies.set(title,frequency);body.replaceChildren();
        const shown=series.map(item=>({...item,points:timeAxis.sample(item.points,frequency)}));
        hint.textContent=frequency==='daily'?'Daily uses recorded observations; historical monthly values keep their original precision.':'Latest available observation per '+(frequency==='yearly'?'calendar year':frequency==='weekly'?'week (Monday–Sunday)':'calendar month')+' and series. Dates and source precision are preserved.'+(/daily change/i.test(title)?' Rates still describe their original measurement intervals, not whole-period averages.':'');
        select.title=hint.textContent;
        drawLineChart(body,shown,title,bindPoint,frequency,label);
        if(!label.isConnected)body.prepend(label);
      }
      const select=control(controls,'Frequency',frequencyId,options,initial,draw),label=select.closest('label');
      hint.id=frequencyId+'-note';select.setAttribute('aria-describedby',hint.id);
      parent.append(hint,body);draw(initial);
    };
    const drawLineChart = (parent, series, title, bindPoint, selectedFrequency, frequencyControl) => {
      const points = series.flatMap(item => item.points).filter(point => number(point.value) !== null && Number.isFinite(dateTime(point.date)));
      if (!points.length) {empty(parent, 'No dated observations available for this chart.'); return;}
      const timeAxis = /by topic/i.test(title) ? null : globalThis.ImpactTimeAxis;
      const chart = svgNode('svg', {viewBox: '0 0 960 290', role: bindPoint ? 'group' : 'img', 'aria-label': title, class: 'ia-chart'});
      chart.append(svgNode('title', {}, title));
      const unit = /percentage|growth/i.test(title)?'Growth (%)':/daily change/i.test(title)?'Citations/day':/index/i.test(title)?'Index (n)':'Citations (n)';
      chart.append(svgNode('text',{x:15,y:128,transform:'rotate(-90 15 128)',class:'impact-axis','text-anchor':'middle','data-time-y-axis':''},unit));
      let loDate = Math.min(...points.map(point => dateTime(point.date))), hiDate = Math.max(...points.map(point => dateTime(point.date)));
      const frequency = selectedFrequency || (/growth percentage/i.test(title)?'monthly':'daily');
      if(timeAxis?.bounds)[loDate,hiDate]=timeAxis.bounds(loDate,hiDate,frequency);
      if (loDate === hiDate) {loDate -= DAY * 3; hiDate += DAY * 3;}
      const low = Math.min(0, ...points.map(point => point.value)), high = Math.max(1, ...points.map(point => point.value));
      const range = (high - low) || 1, left = 84, top = 16, bottom = 242;
      const layout = timeAxis?.layout(loDate, hiDate, left, 24, frequency);
      const right = (layout?.width || 960) - 24;
      const x = point => left + (dateTime(point.date) - loDate) / (hiDate - loDate) * (right - left);
      const y = value => bottom - (value - low) / range * (bottom - top);
      for (let i = 0; i <= 4; i++) {
        const value = low + range * i / 4;
        chart.append(svgNode('line', {x1: left, x2: right, y1: y(value), y2: y(value), class: 'impact-gridline'}));
        chart.append(svgNode('text', {x: left - 10, y: y(value) + 4, 'text-anchor': 'end', class: 'impact-axis','data-time-y-axis':''}, unit === 'Growth (%)' ? formatPercent(value) : fmt(value, Math.abs(value) < 10 ? 1 : 0)));
      }
      if(timeAxis){
        const at = t => left + (t-loDate)/(hiDate-loDate)*(right-left);
        for(const tick of timeAxis.ticks(loDate,hiDate,at,frequency)){
          const tx=at(tick.time);
          chart.append(svgNode('line',{x1:tx,x2:tx,y1:top,y2:bottom,class:'impact-gridline',opacity:.5}));
          chart.append(svgNode('text',{x:tx,y:274,'text-anchor':tx-left<40?'start':right-tx<40?'end':'middle',class:'impact-axis'},tick.label));
        }
      }else{
        const monthAxis = points.some(point => point.datePrecision === 'month');
        const axisLabel = monthAxis ? monthLabel : dateLabel;
        for (let i = 0; i < 3; i++) chart.append(svgNode('text', {x: left + (right - left) * i / 2, y: 274,
          'text-anchor': i === 0 ? 'start' : i === 2 ? 'end' : 'middle', class: 'impact-axis'}, axisLabel(new Date(loDate + (hiDate - loDate) * i / 2).toISOString())));
      }
      series.forEach((item, index) => {
        const color = item.color || COLORS[index % COLORS.length];
        let path = '', continues = false;
        item.points.forEach(point => {
          if (number(point.value) === null) {continues = false; return;}
          path += (continues ? ' L' : ' M') + x(point) + ' ' + y(point.value); continues = true;
          const circle = svgNode('circle', {cx: x(point), cy: y(point.value), r: point.datePrecision === 'month' ? 2.2 : 1.6,
            fill: color, class: 'impact-mark', tabindex: 0, style: 'stroke-width:0.6px;stroke-opacity:0.9'});
          circle.append(svgNode('title', {}, item.name + ' · ' + (point.datePrecision === 'month' ? monthLabel(point.date) : dateLabel(point.date)) + ': ' + (unit === 'Growth (%)' ? formatPercent(point.value) : fmt(point.value)) +
            (point.count !== undefined ? ' · ' + point.count + ' papers' : '') + (point.source ? ' · ' + point.source : '') +
            (point.estimatedCount ? ' · ' + point.estimatedCount + ' papers with estimated values' : '') +
            (point.approximateDays ? ' · calendar-month interval (approximate dates)' : '')));
          if (bindPoint) {
            circle.replaceChildren();
            circle.setAttribute('role','button');
            circle.style.cssText='cursor:pointer;pointer-events:all;stroke:transparent;stroke-width:10;paint-order:stroke fill';
            bindPoint(circle,point);
          }
          chart.append(circle);
        });
        if (path) chart.prepend(svgNode('path', {d: path, stroke: color, class: 'impact-line', ...(item.historical ? {'stroke-dasharray': '6 4'} : {})}));
      });
      if(timeAxis)timeAxis.mount(chart,parent,{width:layout.width,height:290,left,title,frequencyControl});
      else{
        const scroll = el('div', 'ia-chart-scroll'); scroll.tabIndex = 0; scroll.setAttribute('role', 'region'); scroll.setAttribute('aria-label', title); scroll.append(chart); parent.append(scroll);
        globalThis.ImpactReveal?.register(chart, title, 'line');
      }
      legend(parent, series.map((item, index) => [item.name, item.color || COLORS[index % COLORS.length]]));
    };

    async function json(path) {
      const response = await fetch(path + '?v=' + Date.now(), {cache: 'no-store'});
      if (!response.ok) throw new Error('Data unavailable');
      return response.json();
    }

    const responses = await Promise.allSettled([
      json('impact-data/analytics.json'), json('impact-data/history.json'), json('publications.json'), json('impact-data/world-map.json'), json('scholarly-outputs.json'), json('impact-data/imported-monthly-history.json'), json('impact-data/author-portraits.json'), json('impact-data/country-population.json')
    ]);
    const read = (index, fallback) => responses[index].status === 'fulfilled' ? responses[index].value : fallback;
    const history = read(1, {snapshots: []}), bibliography = read(2, []), world = read(3, null), otherOutputs = read(4, {});
    let data = read(0, null);
    const snapshots = dailySnapshots(history.snapshots || []), latest = snapshots.at(-1);
    let workbook = [];
    try {
      const imported = read(5, null);
      if (imported && globalThis.ImpactHistorical && Array.isArray(bibliography)) {
        workbook = workbookSnapshots(globalThis.ImpactHistorical.prepare(imported, bibliography.filter(p => p.doi).map(p => p.doi)).rows());
      }
    } catch (error) {console.warn('Optional monthly Dimensions metrics unavailable', error);}
    if (!data || !Array.isArray(data.works)) {
      // The original citation history remains useful while the richer collector first runs.
      data = {schema_version: 2, status: 'unavailable', updated_at: latest?.collected_at, date: latest?.date,
        works: (Array.isArray(bibliography) ? bibliography : []).filter(work => work.doi).map(work => ({...work,
          citations: valid(latest?.papers?.[doiKey(work.doi)]?.openalex_citations),
          fwci: null, percentile: null, counts_by_year: [], annual_counts_available: false,
          authors: [], author_role: /co[ -]?first|equal[ -]?first/i.test(work.contribution || '') ? 'co_first' : /^first/i.test(work.contribution || '') ? 'first' : 'unknown'})),
        citing_works: [], coverage: {warnings: ['Expanded source metadata is awaiting a successful collection. Available citation history remains usable.'], citing_status: 'unavailable'},
        author: {orcid: '0000-0001-5489-2591'}};
    }
    const works = data.works || [], coverage = data.coverage || {}, asOf = data.date || latest?.date || new Date().toISOString().slice(0, 10);
    const asOfYear = new Date(dateTime(asOf)).getUTCFullYear();
    // Archived comparisons before the collector began saving reference changes.
    const archivedGains = {
  "2026-12-16": {
    "10.3390/app15126660": [
      {
        "title": "Serum Vitamin D, BMI, and DunedinPACE in Relation to Pain-Related Outcomes: An Exploratory Cross-Sectional Analysis",
        "url": "https://doi.org/10.3390/nu18244212"
      }
    ]
  },
  "2026-12-19": {
    "10.14245/ns.2551584.792": [
      {
        "title": "THE GUT–SPINE–DISC AXIS IN INTERVERTEBRAL DISC DEGENERATION: INTEGRATING MICROBIOME, IMMUNE-METABOLIC MECHANISMS, CLINICAL EVIDENCE, AND THERAPEUTIC PERSPECTIVES — A NARRATIVE REVIEW",
        "url": "https://doi.org/10.5281/zenodo.23805616"
      }
    ],
    "10.1038/s41598-024-62792-8": [
      {
        "title": "Chemonucleolysis versus Discectomy for Lumbar Disc Herniation: A Systematic Review and Meta Analysis",
        "url": "https://doi.org/10.5281/zenodo.21265038"
      }
    ],
    "10.1002/jsp2.1296": [
      {
        "title": "ChatGPT Supported Academic Writing in Sudanese Higher Education During War: Intercultural Pedagogy, Integrity by Design, and Low Bandwidth Workflows.",
        "url": "https://doi.org/10.5281/zenodo.19512068"
      }
    ],
    "10.3390/app15126660": [
      {
        "title": "РЕАБИЛИТАЦИОННЫЙ ПОТЕНЦИАЛ У БОЛЬНЫХ С ХРОНИЧЕСКИМИ ВЕРТЕБРОГЕННЫМИ ДОРСАЛГИЯМИ НА ФОНЕ МЕТАБОЛИЧЕСКОГО СИНДРОМА: СОВРЕМЕННОЕ СОСТОЯНИЕ ПРОБЛЕМЫ",
        "url": "https://doi.org/10.5281/zenodo.18208350"
      }
    ]
  }
};
    let closeDetails;
    function gainCell(row, metric, days, dot) {
      if (!dot && !(row.change > 0)) return signed(row.change);
      const before = days.find(s => s.date === row.from);
      const after = days.find(s => s.date === row.date);
      if (!before || !after) return signed(row.change);
      const button = dot || el('button', '', signed(row.change));
      if (!dot) {
      button.type = 'button';
      button.style.cssText = 'background:none;color:#67dfd2;border:0;padding:5px;cursor:pointer;font:inherit;text-decoration:underline dotted;text-underline-offset:4px';
      }
      button.setAttribute('aria-label', signed(row.change)+(row.change===1?' citation':' citations')+', view details for '+(row.month || row.date));
      button.setAttribute('aria-expanded','false');
      let panel, timer, pinned = false;
      function close() {
        clearTimeout(timer);
        if (closeDetails === close) closeDetails=null;
        panel?.remove();
        panel = null;
        pinned = false;
        button.setAttribute('aria-expanded','false');
        document.removeEventListener('pointerdown',outside,true);
        document.removeEventListener('focusin',outside,true);
        document.removeEventListener('keydown',escape);
        window.removeEventListener('scroll',scroll,true);
        window.removeEventListener('resize',close);
      }
      function outside(e) { if (!button.contains(e.target) && !panel?.contains(e.target)) close(); }
      function escape(e) { if (e.key === 'Escape') {button.focus({preventScroll:true}); close();} }
      function scroll(e) { if (e.target !== panel) close(); }
      function leave() {if (!pinned && !panel?.contains(document.activeElement)) timer=setTimeout(close,350);}
      function open() {
        clearTimeout(timer);
        if (panel) return;
        closeDetails?.(); closeDetails=close;
        panel = el('section');
        panel.setAttribute('aria-label','Citation details');
        panel.style.cssText='position:fixed;z-index:99999;box-sizing:border-box;width:min(450px,94vw);overflow:auto;overscroll-behavior:contain;white-space:normal;overflow-wrap:anywhere;text-align:left;background:#102a3a;color:#e9f6fa;border:1px solid #396271;border-radius:14px;padding:16px;box-shadow:0 12px 38px #0007;font:14px/1.45 system-ui';
        const dismiss=el('button','','×');
        dismiss.type='button';
        dismiss.setAttribute('aria-label','Close citation details');
        dismiss.style.cssText='float:right;background:none;border:none;font-size:22px;color:inherit;cursor:pointer';
        dismiss.onclick=close;
        panel.append(dismiss,el('strong','',signed(row.change)+' net citations · '+(row.month ? monthLabel(row.date) : dateLabel(row.date))));
        const oa=metric==='openalex_citations';
        if (dot) {
          const summary = [METRICS[metric], row.source, signed(row.perDay)+' citations/day', row.count+' matched papers',
            row.estimatedCount ? row.estimatedCount+' estimated papers' : row.approximateDays ? 'Month precision' : 'Recorded'];
          panel.append(el('div','',summary.join(' · ')));
        }
        const refs=after.new_references || archivedGains[row.date] || {};
        const hint=el('div','',oa?'Newly indexed references may differ from count changes.':'Dimensions supplies counts only. OpenAlex matches are shown for context and may differ from the Dimensions gains.');
        hint.style.cssText='font-size:12px;color:#b3cbd5;margin:5px 0';
        panel.append(hint);
        for (const [doi,p] of Object.entries(after.papers)) {
          const old=before.papers[doi]?.[metric], next=p[metric];
          if (!Number.isFinite(old)||!Number.isFinite(next)||old===next) continue;
          const title=p.title || bibliography.find(x=>doiKey(x.doi)===doi)?.title || doi;
          const item=el('div','',signed(next-old)+' · '+title+' ('+old+' → '+next+')');
          item.style.cssText='border-top:1px solid #315161;padding-top:9px;margin-top:10px;font-weight:600';
          panel.append(item);
          if (!oa) {
            const details=el('a','','View citations in Dimensions ↗');
            details.href='https://badge.dimensions.ai/details/doi/'+doi.split('/').map(encodeURIComponent).join('/');
            details.target='_blank';
            details.rel='noopener noreferrer';
            details.style.cssText='display:block;color:#73e1d6;margin-top:5px;text-decoration:underline';
            panel.append(details);
          }
          const links=next<old ? [] : row.month ?
            (data?.citing_works || []).filter(w=>w.date?.startsWith(row.month+'-') && w.cites?.includes(doi)) :
            (refs[doi] || []);
          if (!oa && links.length) {
            panel.append(el('small','',row.month ? 'OpenAlex · published in '+monthLabel(row.date) : 'OpenAlex · newly indexed in this interval'));
          }
          for (const ref of links) {
            const link=el('a','',(oa?'Cited by ':'')+ref.title);
            if (/^https:\/\//i.test(ref.url)) link.href=ref.url;
            link.target='_blank';link.rel='noopener noreferrer';
            link.style.cssText='display:block;color:#73e1d6;margin-top:5px;text-decoration:underline';
            panel.append(link);
          }
          const missing=next-old-links.length;
          if (oa && missing>0) panel.append(el('small','',missing+' citation'+(missing===1?'':'s')+' without an identified source'));
        }
        panel.onpointerenter=()=>clearTimeout(timer);
        panel.onpointerleave=leave;
        panel.onfocusin=()=>clearTimeout(timer);
        if (dot) document.body.append(panel);
        else button.after(panel);
        const box=button.getBoundingClientRect(), below=innerHeight-box.bottom, up=box.top>below;
        panel.style.maxHeight=Math.max(120,Math.min(480,(up?box.top:below)-16))+'px';
        panel.style.left=Math.max(6,Math.min(innerWidth-panel.offsetWidth-6,box.left-20))+'px';
        panel.style.top=(up?box.top-panel.offsetHeight-4:box.bottom+4)+'px';
        button.setAttribute('aria-expanded','true');
        document.addEventListener('pointerdown',outside,true);
        document.addEventListener('focusin',outside,true);
        document.addEventListener('keydown',escape);
        window.addEventListener('scroll',scroll,true);
        window.addEventListener('resize',close);
      }
      button.onpointerenter=e=>{if(e.pointerType==='mouse')open();};
      button.onpointerleave=leave;
      button.onfocus=open;
      button.onclick=()=>{if(pinned)close();else{open();pinned=true;}};
      if (dot) button.onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();open();pinned=true;panel.querySelector('button').focus({preventScroll:true});}
      };
      button.dataset.sortKey=String(row.change);
      return button;
    }
    let velocityMetric = 'openalex_citations', indexMetric = workbook.length ? 'dimensions_citations' : 'openalex_citations', rankMetric = 'citations', rankLimit = 10;
    let excludeSelf = true, topicField = 'tags', heatmapLimit = 20, geographyMode='rate';
    let velocityHistorical=false, indexHistorical=false, growthHistorical=false;
    const focus = data.author || {orcid: '0000-0001-5489-2591'};
    root.replaceChildren();
    root.classList.add('ia-root');
    const intro = el('div', 'ia-intro');
    const introHeading = el('h2', '', 'Explore research impact.');
    intro.append(el('span', 'impact-overline', '05 / EXTENDED RESEARCH INTELLIGENCE'), introHeading,
      note('Explore research momentum, publication performance and global reach.'));
    const provenance = el('div', 'impact-analytics-provenance');
    const definitions = [
      ['measured', 'Provider readings or curated records.'], ['calculated', 'Arithmetic on measured data.'],
      ['estimated', 'Normalized models or stated approximations.'], ['backfill', 'Past years reconstructed from today\'s index.']
    ];
    definitions.forEach(([kind, text]) => {const item = el('span', 'ia-provenance-item'); item.append(badge(kind), document.createTextNode(text)); provenance.append(item);});
    intro.append(provenance);
    const status = el('p', 'impact-hint ia-data-status'); status.id = 'impact-analytics-status'; status.setAttribute('role', 'status');
    const measuredWorks = works.filter(work => valid(work.citations) !== null).length;
    status.textContent = 'Metadata collected ' + dateLabel(data.updated_at || asOf) + ' · OpenAlex citations: ' + measuredWorks + '/' + works.length + ' papers · citing coverage: ' + (coverage.citing_status || 'unavailable') + '.';
    intro.append(status);
    if (data.status === 'stale' || data.status === 'unavailable' || (coverage.warnings || []).length) {
      const warning = el('p', 'impact-hint impact-warning');
      warning.textContent = (data.status === 'stale' ? 'Showing the last successful metadata collection. ' : '') + (coverage.warnings || []).slice(0, 4).join(' ');
      if (warning.textContent) intro.append(warning);
    }
    root.append(intro);

    const nav = el('div', 'ia-tabs'); nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', 'Research impact analyses');
    const tabs = [
      ['momentum', 'Momentum', 'Growth, indices and output'],
      ['publications', 'Publication impact', 'Rankings, age, topics and heatmap'],
      ['networks', 'People & places', 'Citing countries and researchers']
    ];
    const panels = {}, buttons = [];
    tabs.forEach(([id, name, caption], index) => {
      const button = el('button', 'ia-tab'); button.type = 'button'; button.id = 'ia-tab-' + id;
      button.setAttribute('role', 'tab'); button.setAttribute('aria-controls', 'ia-panel-' + id);
      button.setAttribute('aria-selected', String(index === 0)); button.tabIndex = index === 0 ? 0 : -1;
      button.append(el('strong', '', name), el('span', '', caption)); nav.append(button); buttons.push(button);
      const panel = el('div', 'ia-panel'); panel.id = 'ia-panel-' + id; panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', button.id); panel.hidden = index !== 0; panels[id] = panel;
      button.addEventListener('click', () => {
        buttons.forEach(item => {const selected = item === button; item.setAttribute('aria-selected', String(selected)); item.tabIndex = selected ? 0 : -1;});
        Object.entries(panels).forEach(([key, item]) => {item.hidden = key !== id;});
      });
      button.addEventListener('keydown', event => {
        const index = buttons.indexOf(button);
        const next = event.key === 'ArrowRight' ? (index + 1) % buttons.length : event.key === 'ArrowLeft' ? (index + buttons.length - 1) % buttons.length : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : null;
        if (next !== null) {event.preventDefault(); buttons[next].click(); buttons[next].focus();}
      });
    });
    root.append(nav); Object.values(panels).forEach(panel => root.append(panel));
    document.querySelectorAll('[data-impact-tab]').forEach(anchor => {
      anchor.addEventListener('click', event => {
        const tab = document.getElementById('ia-tab-' + anchor.getAttribute('data-impact-tab'));
        if (!tab) return;
        tab.click();
        const target = document.querySelector(anchor.getAttribute('href'));
        if (target) {event.preventDefault();target.scrollIntoView({behavior:'smooth',block:'start'});}
      });
    });
    if (location.hash && document.querySelector(location.hash)?.closest('.ia-panel')) {
      const panel=document.querySelector(location.hash).closest('.ia-panel');
      document.getElementById('ia-tab-'+panel.id.replace('ia-panel-',''))?.click();
    }


    const concentrationCard=section(panels.publications,'ia-concentration','QUALITY / CITATION CONCENTRATION','Citation concentration',
      'Share of current indexed citations by publication age, citation rank, article type and authorship.', ['calculated']);
    const c10=concentration(works,10), measured=works.filter(w=>valid(w.citations)!==null);
    const share=predicate=>c10.total?formatPercent(sum(measured.filter(predicate).map(w=>valid(w.citations)))/c10.total*100):'N/A';
    const recent=w=>{const y=number(w.year)??number(w.openalex_year);return y!==null&&y>=asOfYear-4&&y<=asOfYear;};
    const review=w=>w.type==='review',first=w=>['first','co_first'].includes(w.author_role);
    stats(concentrationCard,[
      ['Papers in last 5 years',share(recent),(asOfYear-4)+'–'+asOfYear+' · '+measured.filter(recent).length+' papers'],
      ['Top 10 papers',c10.share===null?'N/A':formatPercent(c10.share),c10.measured+'/'+works.length+' papers measured'],
      ['Review papers',share(review),measured.filter(review).length+' OpenAlex-classified reviews'],
      ['First / shared-first author',share(first),measured.filter(first).length+' papers with recorded first authorship']
    ]);
    concentrationCard.querySelector('.impact-mini-grid').style.gridTemplateColumns='repeat(auto-fit,minmax(min(100%,200px),1fr))';
    concentrationCard.append(note('All shares use '+fmt(c10.total)+' current OpenAlex citations as denominator. Recent papers cover five calendar years including the current year. Review type follows OpenAlex; unknown authorship or type is not counted in the corresponding numerator. Categories can overlap.'));

    const longevity=section(panels.publications,'ia-impact-cohorts','QUALITY / LONGEVITY AND MOMENTUM','Paper longevity',
      'Distinguishes continued influence from early citation uptake.', ['calculated','estimated','backfill']);
    const cohorts=impactCohorts(works,asOfYear),pair=el('div','ia-two'),older=el('div'),newer=el('div');
    older.append(el('h3','','Sustained influence (5+ years)'));
    table(older,['Publication','Recent annual mean','% of annual peak'],cohorts.sustained.slice(0,10).map(r=>[paperLink(r.work),fmt(r.recent),formatPercent(r.ratio)]),{empty:'No comparable annual records yet.'});
    newer.append(el('h3','','Emerging influence (last 3 years)'));
    table(newer,['Publication','Citations per age-year','Total citations'],cohorts.emerging.slice(0,10).map(r=>[paperLink(r.work),fmt(r.rate),fmt(r.work.citations)]),{empty:'No comparable recent papers.'});
    pair.append(older,newer);longevity.append(pair);
    longevity.append(note('Sustained impact compares the last two completed years with a paper\'s annual peak. Emerging impact adjusts citations for publication age. Annual values are retrospective reconstructions.'));

    const trajectories=section(panels.publications,'ia-topic-trajectory','QUALITY / TOPIC TRAJECTORIES','Topic trajectories',
      'Cumulative citation-year histories reconstructed by tagged research portfolio.', ['backfill','calculated']);
    const trajectoryControls=el('div','ia-controls');trajectories.append(trajectoryControls);
    const trajectoryBody=el('div');trajectories.append(trajectoryBody);
    const renderTrajectories=field=>{
      trajectoryBody.replaceChildren();
      const series=topicTrajectory(works,asOfYear,field).filter(r=>r.points.some(p=>p.value!==null)).slice(0,5).map((r,i)=>({name:r.name+' ('+r.papers+' papers)',color:COLORS[i],points:r.points}));
      lineChart(trajectoryBody,series,'Cumulative OpenAlex citations by topic');
      trajectoryBody.append(note('Top five topics by citations. Topics may overlap; curves are not additive. Annual counts are retrospective, and '+asOfYear+' is incomplete.'));
    };
    control(trajectoryControls,'Topics','ia-trajectory-source',[['tags','Curated tags'],['topics','OpenAlex model topics']],'tags',renderTrajectories);
    renderTrajectories('tags');

    const momentum = panels.momentum;
    const velocity = section(momentum, 'ia-velocity', '06 / CITATION VELOCITY', 'Citation velocity',
      'Net indexed citation change between saved observations, using only papers measured at both dates.', ['measured', 'calculated']);
    const velocityControls = el('div', 'ia-controls'); velocity.append(velocityControls);
    control(velocityControls, 'Citation source', 'ia-velocity-provider', Object.entries(METRICS), velocityMetric, value => {velocityMetric = value; renderVelocity();});
    const velocityHistoryToggle=historyToggle(velocityControls,'ia-velocity-history',checked=>{velocityHistorical=checked;renderVelocity();});
    const velocityBody = el('div'); velocity.append(velocityBody);
    function renderVelocity() {
      closeDetails?.();
      velocityBody.replaceChildren();
      const rows = velocityRows(history.snapshots, velocityMetric), last = rows.at(-1);
      velocityHistoryToggle.disabled=velocityMetric!=='dimensions_citations'||!workbook.length;
      const imported = velocityMetric === 'dimensions_citations' && velocityHistorical ? workbookVelocityRows(workbook) : [];
      const latestRow = last || imported.at(-1);
      if (!latestRow) {
        empty(velocityBody, 'Two observations with matched papers are needed to measure citation velocity.');
      } else {
        const approximate = latestRow.approximateDays;
        const labelDate = approximate ? monthLabel : dateLabel;
        stats(velocityBody, [['Net count change', signed(latestRow.change), latestRow.count + ' papers measured at both dates'],
          ['Average daily change', signed(latestRow.perDay), 'Calculated over ' + (approximate ? 'approximately ' : '') + fmt(latestRow.days, 1) + ' days'],
          ['Change from baseline', latestRow.percent === null ? 'N/A' : formatPercent(latestRow.percent, true), labelDate(latestRow.from) + ' to ' + labelDate(latestRow.date)]]);
        const series = [];
        if (rows.length) series.push({name: METRICS[velocityMetric] + ' daily change', points: rows.map(row => ({...row, value: row.perDay, source: 'Automated'}))});
        if (imported.length) series.push({name: 'Dimensions (historical) daily average (approx.)', color: '#bba6f6', historical: true,
          points: imported.map(row => ({...row, value: row.perDay}))});
        lineChart(velocityBody, series, 'Average daily change in cumulative indexed citations',
          (dot,row) => gainCell(row,velocityMetric,row.approximateDays ? workbook : snapshots,dot));
        const intervals = [...rows.map(row => ({...row, source: 'Automated'})), ...imported].sort((a,b) => b.date.localeCompare(a.date));
        table(velocityBody, ['Interval ending', 'Net change', 'Change / day', 'Matched papers'], intervals.map(row => [
          row.approximateDays ? monthLabel(row.date) : dateLabel(row.date), gainCell(row, velocityMetric, row.approximateDays ? workbook : snapshots),
          signed(row.perDay), row.count
        ]), {label: 'Citation velocity intervals', centered:[0,1,2,3],className:'ia-compact-numbers'});
        velocityBody.append(note('Latest interval: '+latestRow.added+' newly measured and '+latestRow.dropped+' unmatched papers excluded. Each rate compares only papers with counts at both endpoints.'));
        if (imported.length) velocityBody.append(note('Dashed purple: earlier monthly averages use calendar-month start anchors because exact observation days are unknown. Formula-derived counts are identified in observation tooltips. Daily observations retain their actual elapsed days.'));
      }
      velocityBody.append(note('Changes reflect source-index updates and may include corrections.'));
    }

    const annual = section(momentum, 'ia-annual', '07 / ANNUAL CITATION GROWTH', 'Citation growth',
      'Recorded cumulative Dimensions growth and citation-year counts from the current OpenAlex index are different measures.', ['backfill', 'calculated']);
    if (workbook.length || snapshots.some(s => Object.values(s.papers || {}).some(p => valid(p.dimensions_citations) !== null))) {
      annual.append(el('h3', '', 'Dimensions cumulative citation growth'));
      const growthControls = el('div', 'ia-controls'), growthBody = el('div');
      annual.append(growthControls, growthBody);
      function renderDimensionsGrowth(lag) {
        growthBody.replaceChildren();
        const rows = monthlyGrowthRows(growthHistorical ? workbook : [], snapshots, Number(lag)), last = rows.at(-1);
        if (last) {
          stats(growthBody, [['Cumulative citation growth', last.percent === null ? 'N/A' : formatPercent(last.percent, true), monthLabel(last.from) + ' to ' + monthLabel(last.date)],
            ['Net citation change', signed(last.change), last.count + ' matched papers']]);
          lineChart(growthBody, [{name: Number(lag) === 12 ? 'Same-month year-on-year growth (%)' : 'Month-on-month growth (%)',
            color: '#bba6f6', points: rows.map(row => ({...row, value: row.percent, approximateDays: false}))}], 'Dimensions cumulative citation growth percentage');
          table(growthBody, ['Month ending', 'Growth', 'Net change', 'Matched papers'], rows.slice().reverse().map(row => [
            monthLabel(row.date), row.percent === null ? 'N/A' : formatPercent(row.percent, true), signed(row.change), row.count
          ]), {label: 'Dimensions cumulative citation growth',centered:[0,1,2,3],className:'ia-compact-numbers'});
        } else empty(growthBody, 'No matching monthly observations for this comparison period. Enable historical Dimensions to include earlier records.');
        growthBody.append(note('Growth compares cumulative counts for the same papers in both months, not citations attributed to a citing-publication year. The latest recorded observation within a month takes priority over earlier monthly records; monthly dates are approximate and a zero baseline has no percentage. Historical values may include approximate counts.'));
      }
      const growthPeriod=control(growthControls, 'Growth period', 'ia-dimensions-growth-lag', [['12', 'Year-on-year (same month)'], ['1', 'Month-on-month']], '1', renderDimensionsGrowth);
      historyToggle(growthControls,'ia-growth-history',checked=>{growthHistorical=checked;renderDimensionsGrowth(growthPeriod.value);});
      renderDimensionsGrowth('1');
    }
    annual.append(el('h3', '', 'OpenAlex citation-year growth'));
    const yearRows = annualRows(works, asOfYear), completed = yearRows.filter(row => !row.partialYear), lastFullYear = completed.at(-1), currentYear = yearRows.find(row => row.year === asOfYear);
    if (yearRows.length) {
      stats(annual, [['Latest complete year', fmt(lastFullYear?.total), lastFullYear ? lastFullYear.year + ' · ' + lastFullYear.measured + '/' + lastFullYear.expected + ' eligible papers' : 'No complete calendar year available'],
        ['Year-on-year growth', lastFullYear?.growth === null || lastFullYear?.growth === undefined ? 'N/A' : formatPercent(lastFullYear.growth, true), lastFullYear ? 'Matched annual-data cohort: ' + lastFullYear.growthMeasured + '/' + lastFullYear.growthExpected + ' papers' : 'Complete calendar years only'],
        [asOfYear + ' year to date', fmt(currentYear?.total), 'Partial year, collected ' + dateLabel(asOf)]]);
      bars(annual, yearRows, ['total'], ['Citations by citing-publication year'], 'Retrospective annual OpenAlex citation counts');
      table(annual, ['Citation year', 'Citations', 'Year-on-year growth', 'Annual / growth coverage'], yearRows.slice().reverse().map(row => [row.year + (row.partialYear ? ' (YTD)' : ''), fmt(row.total), row.partialYear ? 'Partial year' : row.growth === null ? 'N/A' : formatPercent(row.growth, true) + (row.growthMeasured < row.growthExpected ? ' (subset)' : ''), row.measured + '/' + row.expected + ' · ' + (row.partialYear ? 'N/A' : row.growthMeasured + '/' + row.growthExpected)]), {label: 'Annual citation backfill'});
    } else empty(annual, 'Annual citation metadata has not been collected. Historical weekly totals will not be invented to fill this view.');
    annual.append(note('Historical backfill: these bins reflect what OpenAlex indexes now, attributed to citing-publication years. They are not the citation totals that were known at each past date. Growth compares papers with annual data in both years, treating a newly published paper as zero before publication. Missing metadata is excluded from both years and partial cohorts are labelled. No percentage is shown for a zero baseline or an incomplete calendar year.'));

    const indexCard = section(momentum, 'ia-indices', '08 / INDICES & MILESTONES', 'Citation indices',
      'Collection indices calculated independently for each citation provider.', ['measured', 'calculated']);
    const indexControls = el('div', 'ia-controls'); indexCard.append(indexControls);
    control(indexControls, 'Citation source', 'ia-index-provider', Object.entries(METRICS), indexMetric, value => {indexMetric = value; renderIndices();});
    const indexHistoryToggle=historyToggle(indexControls,'ia-index-history',checked=>{indexHistorical=checked;renderIndices();});
    const indexBody = el('div'); indexCard.append(indexBody);
    function renderIndices() {
      indexBody.replaceChildren();
      const current = snapshotIndices(latest, indexMetric), scope = current.measured + '/' + current.expected + ' papers measured';
      stats(indexBody, [['Collection h-index', current.measured ? fmt(current.h) : 'N/A', scope],
        ['Collection i10-index', current.measured ? fmt(current.i10) : 'N/A', 'Papers with at least 10 citations'],
        ['Papers with 100+ citations', current.measured ? fmt(current.hundred) : 'N/A', METRICS[indexMetric] + ' current collection']]);
      const days = snapshots.map(snapshot => ({date: snapshot.date, ...snapshotIndices(snapshot, indexMetric)}));
      indexHistoryToggle.disabled=indexMetric!=='dimensions_citations'||!workbook.length;
      const historical = indexMetric === 'dimensions_citations' && indexHistorical ? workbookIndexRows(workbook) : [];
      const series = [];
      if (days.some(row => row.measured)) series.push(
        {name: 'H-index', color: '#69ded1', points: days.map(row => ({date: row.date, value: row.measured ? row.h : null, count: row.measured}))},
        {name: 'i10-index', color: '#79a9f5', points: days.map(row => ({date: row.date, value: row.measured ? row.i10 : null, count: row.measured}))}
      );
      if (historical.length) series.push(
        {name: 'Historical h-index', color: '#bba6f6', historical: true, points: historical.map(row => ({...row, value: row.measured ? row.h : null, count: row.measured}))},
        {name: 'Historical i10-index', color: '#d7bdfb', historical: true, points: historical.map(row => ({...row, value: row.measured ? row.i10 : null, count: row.measured}))}
      );
      if (series.length) lineChart(indexBody, series, 'Observed collection h-index and i10-index history');
      if (historical.length) indexBody.append(note('Dashed lines represent earlier monthly collection indices; solid lines represent daily observations. Formula-derived counts are identified in the observation tooltips. Each point uses the papers with counts at that date, so earlier coverage can be smaller and missing papers may make the index a lower bound. Current indices above remain automated.'));
      if (current.measured && current.measured < current.expected) indexBody.append(note('Incomplete coverage: these indices are lower bounds for the curated collection, calculated from available papers.'));
      const milestones = milestoneRows(history.snapshots, indexMetric);
      const next = [100, 250, 500, 1000, 1500, 2000, 2500, 5000, 10000, 25000, 50000].find(value => current.total !== null && value > current.total);
      if (next) {
        const progress = el('div', 'ia-milestone');
        progress.append(el('strong', '', fmt(current.total) + ' / ' + fmt(next) + ' collection citations'));
        const meter = el('progress'); meter.max = next; meter.value = current.total; meter.setAttribute('aria-label', 'Progress toward next observed citation milestone');
        progress.append(meter, note(fmt(next - current.total) + ' citations below the next displayed milestone.')); indexBody.append(progress);
      }
      table(indexBody, ['Milestone', 'Observed date', 'Evidence'], milestones.slice().reverse().map(row => [row.label, dateLabel(row.date), row.baseline ? 'Already reached at the first observation; crossing date unknown' : 'First observed at or above threshold; actual crossing date unknown']), {empty: 'Milestone dates will appear only when supported by a saved observation.', label: 'Observed citation milestones'});
      indexBody.append(note('Indices cover the tracked publications, not all works in an author profile. Milestone dates use automated saved observations; historical graphs use month-precision workbook records.'));
    }

    const hGoalCard = section(momentum, 'ia-h-goals', 'H-INDEX PROGRESSION', 'H-index advancement',
      'Minimum additional citations required to reach the next three collection H-index levels.', ['calculated']);
    const hGoalControls = el('div', 'ia-controls'), hGoalBody = el('div');
    hGoalCard.append(hGoalControls, hGoalBody);
    let hGoalMetric = indexMetric;
    control(hGoalControls, 'Citation source', 'ia-h-goal-provider', Object.entries(METRICS), hGoalMetric, value => {
      hGoalMetric = value; renderHGoals();
    });
    function renderHGoals() {
      hGoalBody.replaceChildren();
      const plan = hIndexGoals(latest, hGoalMetric);
      if (!plan.measured) {
        empty(hGoalBody, 'No current measured citation counts are available for this source.');
        return;
      }
      const scope = plan.measured + '/' + plan.expected + ' papers measured';
      const currentLine = el('div', 'ia-h-current');
      currentLine.append(el('span', '', 'Current collection H-index'), el('strong', '', fmt(plan.current)),
        el('small', '', METRICS[hGoalMetric] + ' · ' + dateLabel(latest.date) + ' · ' + scope));
      hGoalBody.append(currentLine);
      if (!plan.goals.length) {
        empty(hGoalBody, 'No higher H-index target can be calculated within the measured publication collection.');
        return;
      }
      const selector = el('div', 'ia-h-goal-grid');
      selector.setAttribute('role', 'group');
      selector.setAttribute('aria-label', 'Select an H-index target');
      const details = el('div', 'ia-h-goal-details');
      const buttons = [];
      function showGoal(goal) {
        buttons.forEach(({button, target}) => button.setAttribute('aria-pressed', String(target === goal.target)));
        details.replaceChildren();
        details.append(el('h3', '', 'H-index ' + goal.target + ' target'));
        details.append(note(fmt(goal.qualified) + ' papers already have at least ' + fmt(goal.target) + ' citations. ' +
          plural(goal.needed, 'additional paper') + ' must reach ' + fmt(goal.target) + ' citations each.'));
        if (goal.interchangeable) {
          details.append(note('The closest papers form an interchangeable group: any ' + fmt(goal.tiedSlots) + ' of the ' +
            fmt(goal.tiedCount) + ' papers marked as alternatives can fill the remaining slots. The total above is the minimum, not the sum of every alternative below.'));
        }
        const headings = ['Publication', 'Current citations', 'Additional citations needed'];
        if (goal.interchangeable) headings.push('Contribution to target');
        const rows = goal.candidates.map(paper => {
          const gap = el('strong', 'ia-h-gap', '+' + fmt(paper.additional));
          gap.dataset.sortKey = String(paper.additional);
          const cells = [paperLink(paper), fmt(paper.citations), gap];
          if (goal.interchangeable) cells.push(paper.interchangeable ? 'Interchangeable' : 'Required in minimum route');
          return cells;
        });
        table(details, headings, rows, {label: 'Publications closest to H-index ' + goal.target});
      }
      plan.goals.forEach(goal => {
        const button = el('button', 'ia-h-goal-button');
        button.type = 'button';
        button.setAttribute('aria-pressed', 'false');
        button.append(el('span', 'ia-h-goal-label', 'H-index ' + goal.target),
          el('strong', '', '+' + fmt(goal.minimum)),
          el('span', 'ia-h-goal-unit', 'minimum additional citations'),
          el('small', '', plural(goal.needed, 'paper') + ' to reach threshold'));
        buttons.push({button, target: goal.target});
        button.addEventListener('click', () => showGoal(goal));
        selector.append(button);
      });
      hGoalBody.append(selector, details);
      showGoal(plan.goals[0]);
      if (plan.measured < plan.expected) hGoalBody.append(note('Incomplete coverage: these goals are based only on measured papers. Unavailable citation counts are excluded and may change the minimum required.'));
      hGoalBody.append(note('Calculated from the latest automated citation snapshot for the selected source. Each target is measured from the current baseline, not added to the previous target. The closest below-threshold papers minimize the total additional citations; alternative citation patterns may also achieve the target. This is a mathematical illustration, not a forecast of future citations or an author-profile H-index.'));
    }
    renderHGoals();

    const output = section(momentum, 'ia-output', '09 / PUBLICATION OUTPUT', 'Publication output',
      'The full curated output record, with provider document types and model-based study classifications shown separately.', ['measured', 'calculated']);
    let collection = data.collection;
    if (!collection || !Array.isArray(collection.by_year)) {
      const years = new Map(), categories = {articles: bibliography || [], chapters: otherOutputs.chapters || [], patents: otherOutputs.patents || [], abstracts: otherOutputs.abstracts || []};
      collection = {by_year: []};
      Object.entries(categories).forEach(([kind, items]) => {
        collection[kind] = items.length;
        items.forEach(work => {if (number(work.year) === null) return; const row = years.get(work.year) || {year: work.year, articles: 0, chapters: 0, patents: 0, abstracts: 0}; row[kind]++; years.set(work.year, row);});
      });
      collection.by_year = [...years.values()].sort((a, b) => a.year - b.year);
    }
    const oaValues = works.map(work => work.open_access).filter(value => typeof value === 'boolean');
    stats(output, [['Curated journal papers', fmt(collection.articles), 'Current publication list'],
      ['Other scholarly outputs', fmt((collection.chapters || 0) + (collection.patents || 0) + (collection.abstracts || 0)), fmt(collection.chapters) + ' chapters · ' + fmt(collection.patents) + ' patent families · ' + fmt(collection.abstracts) + ' abstracts'],
      ['Open-access papers', oaValues.length ? fmt(oaValues.filter(Boolean).length) : 'N/A', oaValues.length + '/' + works.length + ' OpenAlex access statuses available']]);
    bars(output, collection.by_year, ['articles', 'chapters', 'patents', 'abstracts'], ['Journal papers', 'Chapters', 'Patent families', 'Conference abstracts'], 'Curated publication and scholarly output volume by year');
    const kinds = new Map(), designs = new Map(); let unknownDesign = 0;
    works.forEach(work => {
      const type = work.type || 'Not indexed / type unavailable'; kinds.set(type, (kinds.get(type) || 0) + 1);
      const labels = new Set((work.study_designs || []).map(design => design.name).filter(Boolean));
      if (!labels.size) unknownDesign++;
      labels.forEach(label => designs.set(label, (designs.get(label) || 0) + 1));
    });
    const outputSplit = el('div', 'ia-two');
    const typeBox = el('div'), designBox = el('div');
    typeBox.append(el('h3', '', 'Indexed document types'));
    table(typeBox, ['OpenAlex type', 'Papers'], [...kinds].sort((a, b) => b[1] - a[1]));
    const designHeading = el('h3', '', 'Research study designs');
    designHeading.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px';
    const classificationBadge = badge('estimated', 'Model classification');
    classificationBadge.style.cssText = 'margin:0;font-size:.72rem;line-height:1.2;padding:2px 7px';
    designHeading.append(classificationBadge);
    designBox.append(designHeading);
    table(designBox, ['Study design', 'Papers'], [...designs].sort((a, b) => b[1] - a[1]).concat([['Unclassified / unavailable', unknownDesign]]));
    designBox.append(note('OpenAlex study designs are model classifications. A paper can have several labels. Unclassified does not mean non-research.'));
    outputSplit.append(typeBox, designBox); output.append(outputSplit);
    output.append(note('Output counts use the existing curated records. Conference abstracts are counted separately from articles, and patent entries represent families. The current calendar year is incomplete.'));

    const publications = panels.publications;
    const ranking = section(publications, 'ia-ranking', '10 / NORMALIZED & ABSOLUTE IMPACT', 'Publication impact',
      'Absolute citation rankings within the collection alongside OpenAlex field-normalized indicators.', ['measured', 'calculated', 'estimated']);
    const fwc = works.map(work => valid(work.fwci)).filter(value => value !== null);
    const pct = works.filter(work => valid(work.percentile) !== null), top10Known = works.filter(work => typeof work.top_10_percent === 'boolean'), top1Known = works.filter(work => typeof work.top_1_percent === 'boolean');
    stats(ranking, [['Mean available FWCI', fmt(mean(fwc)), fwc.length + '/' + works.length + ' papers; unweighted mean'],
      ['Top 10% by field / year', top10Known.length ? fmt(top10Known.filter(work => work.top_10_percent).length) : 'N/A', top10Known.length + ' papers with a provider flag'],
      ['Top 1% by field / year', top1Known.length ? fmt(top1Known.filter(work => work.top_1_percent).length) : 'N/A', top1Known.length + ' papers with a provider flag']]);
    const rankingControls = el('div', 'ia-controls'); ranking.append(rankingControls);
    control(rankingControls, 'Rank by', 'ia-rank-metric', [['citations', 'Total OpenAlex citations'], ['fwci', 'OpenAlex FWCI'], ['percentile', 'Field-normalized percentile']], rankMetric, value => {rankMetric = value; renderRanking();});
    control(rankingControls, 'Show', 'ia-rank-limit', [['10', 'Top 10 papers'], ['20', 'Top 20 papers'], ['0', 'All papers']], '10', value => {rankLimit = Number(value); renderRanking();});
    const rankingBody = el('div'); ranking.append(rankingBody);
    function renderRanking() {
      rankingBody.replaceChildren();
      const sorted = works.slice().sort((a, b) => (valid(b[rankMetric]) ?? -1) - (valid(a[rankMetric]) ?? -1) || (b.year || 0) - (a.year || 0));
      const selected = rankLimit ? sorted.slice(0, rankLimit) : sorted;
      table(rankingBody, ['Collection rank', 'Publication', 'Citations', 'FWCI', 'Field percentile'], selected.map((work, index) => [
        valid(work[rankMetric]) === null ? 'Unranked' : index + 1, paperLink(work), fmt(work.citations), fmt(work.fwci),
        valid(work.percentile) === null ? 'N/A' : formatPercent(work.percentile * 100)
      ]), {label: 'Publication impact rankings'});
    }
    ranking.append(note('FWCI and normalized percentiles are provider estimates relative to comparable type, year and field. A mean FWCI of 1 corresponds to that reference level. The collection rank is a local ordering, distinct from the field percentile. Missing values are not zero; coverage: ' + fwc.length + ' FWCI and ' + pct.length + ' percentile values.'));

    const ageCard = section(publications, 'ia-age', '11 / CITATION PERFORMANCE BY AGE', 'Impact by paper age',
      'Current cumulative citations grouped by the time since publication.', ['measured', 'calculated', 'estimated']);
    const aged = works.map(work => ({work, age: publicationAge(work, asOf)})).filter(item => item.age && valid(item.work.citations) !== null);
    const ageBins = [{label: '<1 yr', low: 0, high: 1}, {label: '1–<3 yr', low: 1, high: 3}, {label: '3–<5 yr', low: 3, high: 5}, {label: '5–<10 yr', low: 5, high: 10}, {label: '10+ yr', low: 10, high: Infinity}]
      .map(bin => {const members = aged.filter(item => item.age.years >= bin.low && item.age.years < bin.high); return {...bin,
        papers: members.length, citations: mean(members.map(item => item.work.citations)), total: members.length ? sum(members.map(item => item.work.citations)) : null,
        estimates: members.filter(item => item.age.approximate).length};});
    bars(ageCard, ageBins, ['citations'], ['Mean cumulative citations / measured paper'], 'Citation performance by current publication age');
    table(ageCard, ['Publication age', 'Measured papers', 'Total citations', 'Mean citations', 'Approximate ages'], ageBins.map(bin => [bin.label, bin.papers, fmt(bin.total), fmt(bin.citations), bin.estimates]));
    const ageDetails = el('details', 'ia-details'); ageDetails.append(el('summary', '', 'Inspect age and citation rate for each paper'));
    table(ageDetails, ['Publication', 'Age in years', 'Citations', 'Citations / year of age'], aged.slice().sort((a, b) => b.work.citations - a.work.citations).map(item => {
      const ageValue = el('span', '', fmt(item.age.years, 1));
      if (item.age.approximate) ageValue.title = 'Approximate publication age';
      return [paperLink(item.work), ageValue, fmt(item.work.citations), item.age.years >= 1 ? fmt(item.work.citations / item.age.years) : 'Under 1 year: not annualized'];
    }));
    ageCard.append(ageDetails, note('Publication ages may be approximate. Citations per age-year are lifetime averages, not recent citation velocity.'));

    const topicCard = section(publications, 'ia-topics', '12 / RESEARCH TOPICS', 'Research topics',
      'Publication counts, citations per paper and available normalized impact within each topic.', ['measured', 'calculated']);
    const topicControls = el('div', 'ia-controls'); topicCard.append(topicControls);
    control(topicControls, 'Topic source', 'ia-topic-source', [['tags', 'Curated research tags'], ['topics', 'OpenAlex model topics']], topicField, value => {topicField = value; renderTopics();});
    const topicBody = el('div'); topicCard.append(topicBody);
    function renderTopics() {
      topicBody.replaceChildren();
      const rows = topicRows(works, topicField).sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
      if (topicField === 'topics') topicBody.append(badge('estimated', 'Model topic assignments'));
      table(topicBody, ['Research topic', 'Papers', 'Citations', 'Citations / paper', 'Mean FWCI', 'Citation / FWCI coverage'], rows.map(row => [row.name, row.papers, fmt(row.total), fmt(row.mean), fmt(row.meanFwci), row.measured + '/' + row.papers + ' · ' + row.fwciCount + '/' + row.papers]), {label: 'Research topic impact comparisons'});
      topicBody.append(note('Papers may belong to multiple topics. Topic totals should not be added together.'));
    }

    const heatmap = section(publications, 'ia-heatmap', '13 / PUBLICATION IMPACT HEATMAP', 'Citation heatmap',
      'Each cell contains an annual OpenAlex citation count for one publication.', ['backfill']);
    const heatmapControls = el('div', 'ia-controls'); heatmap.append(heatmapControls);
    control(heatmapControls, 'Rows', 'ia-heatmap-limit', [['20', 'Top 20 cited papers'], ['0', 'All papers']], '20', value => {heatmapLimit = Number(value); renderHeatmap();});
    const heatmapBody = el('div'); heatmap.append(heatmapBody);
    function renderHeatmap() {
      heatmapBody.replaceChildren();
      const years = annualRows(works, asOfYear).map(row => row.year);
      if (!years.length) {empty(heatmapBody, 'Annual publication counts are awaiting a successful metadata collection.'); return;}
      const ordered = works.slice().sort((a, b) => (valid(b.citations) ?? -1) - (valid(a.citations) ?? -1));
      const selected = (heatmapLimit ? ordered.slice(0, heatmapLimit) : ordered).sort((a,b) => (Number(b.openalex_year ?? b.year) || 0) - (Number(a.openalex_year ?? a.year) || 0) || (a.title || '').localeCompare(b.title || ''));
      const max = Math.max(1, ...selected.flatMap(work => years.map(year => annualValue(work, year, asOfYear)).filter(value => value !== null)));
      const scroll = el('div', 'impact-heatmap-scroll'); scroll.tabIndex = 0; scroll.setAttribute('role', 'region'); scroll.setAttribute('aria-label', 'Publication citation heatmap, horizontally scrollable');
      const grid = el('table', 'impact-heatmap'), head = el('thead'), top = el('tr'), body = el('tbody');
      grid.style.setProperty('--heatmap-years',String(years.length));
      let sortYear=null, sortDescending=true;
      const renderHeatRows = publications => {
        body.replaceChildren();
        publications.forEach(work => {
          const row=el('tr'),label=el('th');label.scope='row';const title=link(work.title||work.doi,'https://doi.org/'+encodeURI(work.doi));title.className='ia-heatmap-title';title.title=work.title||work.doi;label.append(title);row.append(label);
          years.forEach(year=>{
            const value=annualValue(work,year,asOfYear),unpublished=(number(work.openalex_year)??number(work.year))>year;
            const cell=el('td',value===null?'ia-heatmap-missing':'',value===null?(unpublished?'':'N/A'):fmt(value));
            if(value!==null){const intensity=Math.sqrt(value/max);cell.style.background='rgba(94,222,201,'+(0.07+.82*intensity)+')';if(intensity>.55)cell.style.color='#062329';}
            cell.title=(work.title||work.doi)+' · '+year+': '+(value===null?(unpublished?'Not yet published':'Annual data unavailable'):value+' citations');
            cell.setAttribute('aria-label',cell.title);row.append(cell);
          });body.append(row);
        });
        if (grid.isConnected) globalThis.ImpactReveal?.register(scroll, 'citation-heatmap', 'heatmap');
      };
      const title=el('th');title.scope='col';
      const titleButton=el('button','ia-sort-header','Publication year ↓');titleButton.type='button';title.append(titleButton);top.append(title);
      titleButton.addEventListener('click',()=>{
        sortDescending=sortYear==='title'?!sortDescending:true;sortYear='title';
        top.querySelectorAll('th').forEach(th=>th.removeAttribute('aria-sort'));
        title.setAttribute('aria-sort',sortDescending?'descending':'ascending');
        renderHeatRows(selected.slice().sort((a,b)=>(sortDescending?-1:1)*((Number(a.openalex_year??a.year)||0)-(Number(b.openalex_year??b.year)||0)) || (a.title||'').localeCompare(b.title||'')));
      });
      years.forEach(year=>{
        const th=el('th');th.scope='col';const button=el('button','ia-sort-header',year+(year===asOfYear?'*':'')+' ↕');button.type='button';th.append(button);top.append(th);
        button.addEventListener('click',()=>{
          sortDescending=sortYear===year?!sortDescending:true;sortYear=year;
          top.querySelectorAll('th').forEach(cell=>cell.removeAttribute('aria-sort'));
          th.setAttribute('aria-sort',sortDescending?'descending':'ascending');
          top.querySelectorAll('button').forEach((btn,i)=>btn.textContent=(i===0?'Publication year':years[i-1]+(years[i-1]===asOfYear?'*':''))+' ↕');
          button.textContent=year+(year===asOfYear?'*':'')+(sortDescending?' ↓':' ↑');
          renderHeatRows(selected.slice().sort((a,b)=>{
            const av=annualValue(a,year,asOfYear),bv=annualValue(b,year,asOfYear);
            if(av===null||bv===null)return av===null?(bv===null?0:1):-1;
            return sortDescending?bv-av:av-bv;
          }));
        });
      });
      head.append(top);renderHeatRows(selected);
      grid.append(head, body); scroll.append(grid); heatmapBody.append(scroll);
      globalThis.ImpactReveal?.register(scroll, 'citation-heatmap', 'heatmap');
      const scale = el('div', 'ia-heatmap-key'); scale.append(el('span', '', '0'), el('i'), el('span', '', fmt(max) + ' citations'), el('span', '', '· = unavailable / outside coverage')); heatmapBody.append(scale);
    }
    heatmap.append(note('Annual OpenAlex citation counts reconstructed retrospectively. Zero means no indexed citations; blank means pre-publication or unavailable. *Current year is incomplete.'));

    const networks = panels.networks;
    const networkScope = el('div', 'impact-analytics-provenance');
    const filterLabel = el('label', 'ia-check'), filterInput = el('input'); filterInput.type = 'checkbox'; filterInput.id = 'ia-exclude-self'; filterInput.checked = true;
    filterLabel.append(filterInput, document.createTextNode('Exclude citing papers that list me as an author'));
    const citationScope = el('p', 'impact-hint'); networkScope.append(filterLabel, citationScope); networks.append(networkScope);
    filterInput.addEventListener('change', () => {excludeSelf = filterInput.checked; renderGeography(); renderCitingResearchers();});
    function citingSelection() {
      const all = uniqueCitingWorks(data.citing_works || []), selected = uniqueCitingWorks(data.citing_works || [], excludeSelf);
      const unknown = selected.filter(work => work.is_self_citation !== true && work.is_self_citation !== false).length;
      citationScope.textContent = selected.length + ' unique citing publications in view · ' + (coverage.citing_status || 'unavailable') + ' retrieval of the resolved bibliography' +
        (coverage.citing_updated_at ? ' · citing data collected ' + dateLabel(coverage.citing_updated_at) : '') +
        (excludeSelf ? ' · ' + (all.length - selected.length) + ' known self-citing papers excluded' : ' · self-citing papers included') +
        (unknown ? ' · ' + unknown + ' papers with unresolved self-citation status retained' : '') + '.';
      return selected;
    }

    const independenceCard=section(networks,'ia-independence','QUALITY / INDEPENDENT CITATIONS','Independent citations',
      'Resolved authorship and affiliations across unique OpenAlex citing publications.', ['calculated']);
    const independenceBody=el('div');independenceCard.append(independenceBody);
    const independenceResult=citationIndependence(works,data.citing_works||[],focus);
    const known=independenceResult.personal+independenceResult.coauthor+independenceResult.independent;
    const knownInst=independenceResult.outside+independenceResult.inside;
    stats(independenceBody,[
      ['No personal self-citation',known?formatPercent(100*(known-independenceResult.personal)/known):'N/A',independenceResult.personal+' personally self-citing works'],
      ['No cited-paper co-author overlap',known?formatPercent(100*independenceResult.independent/known):'N/A',independenceResult.coauthor+' author-overlap works'],
      ['Outside known institutions',knownInst?formatPercent(100*independenceResult.outside/knownInst):'N/A',independenceResult.outside+'/'+knownInst+' with resolved affiliations']
    ]);
    independenceBody.append(note(independenceResult.total+' unique indexed citing publications; '+independenceResult.unknown+' unresolved author cases, '+independenceResult.unknownInstitution+' missing affiliation cases. Institutional reach compares citing affiliations against institutions in the indexed bibliography; this is an institutional overlap proxy, not verified prior collaboration history. Author overlap is assessed for each cited paper. Indexed citing-work coverage: '+(coverage.citing_status||'unknown')+'.'));

    const mapCard = section(networks, 'ia-geography', '14 / GLOBAL CITATION MAP', 'Citation geography',
      'Countries attached to the institutional affiliations of authors of citing publications.', ['measured', 'calculated']);
    const geoControls=el('div','ia-controls');mapCard.append(geoControls);
    const populationData=read(7,{}), populations=populationData.population || {};
    control(geoControls,'Map metric','ia-geography-metric',[['rate','Citing publications per million residents'],['count','Citing publications (total)']],geographyMode,value=>{geographyMode=value;renderGeography();});
    const mapBody = el('div'); mapCard.append(mapBody);
    let displayNames;
    try {displayNames = new Intl.DisplayNames(['en'], {type: 'region'});} catch (_) {displayNames = null;}
    const countryName = code => {try {return displayNames?.of(code) || code;} catch (_) {return code;}};
    const rateLabel = value => value===null ? 'N/A' : value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
    function worldMap(parent, countries) {
      if (!Array.isArray(world?.features)) {empty(parent, 'Geographic basemap unavailable. All measured countries remain in the table below.'); return;}
      const isRate=geographyMode==='rate', metric=row=>isRate?row.perMillion:row.count;
      const metricLabel=isRate?'Citing publications per million residents':'Citing publications';
      const map = svgNode('svg', {viewBox: '0 0 960 480', role: 'img', 'aria-label': 'World map: '+metricLabel, class: 'impact-world-map'});
      map.append(svgNode('title', {}, metricLabel+'. Each citing work counts at most once per country.'));
      const project = point => [(point[0] + 180) / 360 * 960, (90 - point[1]) / 180 * 480];
      const pathFor = coordinates => coordinates.map(ring => ring.map((point, index) => (index ? 'L' : 'M') + project(point).join(',')).join(' ') + 'Z').join(' ');
      const records=new Map(countries.map(row=>[row.code,row]));
      const max=Math.max(0,...countries.map(row=>metric(row)??0)), scale=max||1;
      const description=(code,name)=>{
        const row=records.get(code), count=row?.count||0, rate=row?.perMillion??(populations[code]>0?0:null);
        return name+': '+plural(count,'citing paper')+' · '+rateLabel(rate)+' per million residents';
      };
      for (let lon = -150; lon < 180; lon += 30) {const x = project([lon, 0])[0]; map.append(svgNode('line', {x1: x, y1: 0, x2: x, y2: 480, class: 'ia-map-grid'}));}
      for (let lat = -60; lat <= 60; lat += 30) {const y = project([0, lat])[1]; map.append(svgNode('line', {x1: 0, y1: y, x2: 960, y2: y, class: 'ia-map-grid'}));}
      const points = [];
      world.features.forEach(feature => {
        const geometry = feature.geometry; if (!geometry) return;
        const polys = geometry.type === 'MultiPolygon' ? geometry.coordinates : geometry.type === 'Polygon' ? [geometry.coordinates] : [];
        const code = feature.properties?.code, row=records.get(code), value=row?metric(row):0, name=feature.properties?.name||code||'Country';
        const path = svgNode('path', {d: polys.map(pathFor).join(' '), class: 'ia-country',
          fill: value>0 ? 'rgba(91,211,198,' + (.17 + .5 * Math.sqrt(value / scale)) + ')' : '#163244'});
        path.append(svgNode('title', {}, description(code,name)));
        map.append(path);
        if (value>0 && Array.isArray(feature.properties?.centroid)) points.push({code, value, name, point: project(feature.properties.centroid)});
      });
      points.sort((a, b) => b.value - a.value).forEach(item => {
        const circle = svgNode('circle', {cx: item.point[0], cy: item.point[1], r: Math.max(2,22*Math.sqrt(item.value/scale)), class: 'ia-map-bubble', tabindex: 0,'aria-label':description(item.code,item.name)});
        circle.append(svgNode('title', {}, description(item.code,item.name))); map.append(circle);
      });
      parent.append(map);
      const key=el('div','ia-heatmap-key ia-map-key');
      key.setAttribute('role','group');
      key.setAttribute('aria-label','Map legend: '+metricLabel);
      key.style.gap='8px 18px';
      const legendTitle=el('strong','',metricLabel);
      legendTitle.style.color='#d7edf0';
      const scaleKey=el('span');
      scaleKey.style.cssText='display:inline-flex;align-items:center;gap:8px;white-space:nowrap';
      const ramp=el('i');
      ramp.style.cssText='display:inline-block;background:linear-gradient(90deg,rgba(91,211,198,.17),rgba(91,211,198,.67))';
      ramp.setAttribute('aria-hidden','true');
      scaleKey.append(el('span','','0'),ramp,el('span','',isRate?rateLabel(max):fmt(max)));
      const missingKey=el('span');
      missingKey.style.cssText='display:inline-flex;align-items:center;gap:7px';
      const swatch=el('span');
      swatch.style.cssText='display:inline-block;flex:none;width:12px;height:12px;border-radius:3px;background:#163244;border:1px solid #476576';
      swatch.setAttribute('aria-hidden','true');
      missingKey.append(swatch,el('span','',isRate?'No citing papers or population data unavailable':'No citing papers'));
      key.append(legendTitle,scaleKey,missingKey);parent.append(key);
      globalThis.ImpactReveal?.register(map, 'citation-geography-map', 'map');
    }
    function renderGeography() {
      mapBody.replaceChildren(); const selected = citingSelection(), countries = populationGeography(selected,populations);
      stats(mapBody, [['Citing publications', selected.length ? fmt(selected.length) : coverage.citing_status === 'complete' ? '0' : 'N/A', 'Unique indexed works in the current selection'],
        ['Affiliation countries', selected.length ? fmt(countries.rows.length) : 'N/A', 'Distinct reported country codes'],
        ['Country unavailable', selected.length ? fmt(countries.unknown) : 'N/A', 'Citing works without a usable affiliation country']]);
      if (selected.length) {
        worldMap(mapBody, countries.rows);
        const geoRow=(row,label)=>[label,row.count,formatPercent(row.count/selected.length*100),rateLabel(row.perMillion)];
        const euRow = geoRow(countries.eu,'European Union (EU-27)');
        table(mapBody, ['Affiliation country / region', 'Citing publications', 'Share of citing works', 'Per million residents'],
          [euRow, ...countries.rows.map(row=>geoRow(row,countryName(row.code)+' ('+row.code+')'))],
          {label:'Citation affiliation countries',centered:[1,2,3],className:'ia-geography-table',aggregateRows:[euRow]});
        const attribution=note('Population normalization: citing publications ÷ total resident population × 1,000,000. Denominators are 2025 estimates, not citizenship or researcher counts. Sources: ');
        attribution.append(link('World Bank WDI','https://data.worldbank.org/indicator/SP.POP.TOTL'),document.createTextNode(' · '),link('Taiwan MOI (June 2025)','https://www.ris.gov.tw/documents/data/5/2/DemographicQuarterly_Winter2025.pdf#page=52'),document.createTextNode('. The EU-27 row uses the combined population and unique papers with any member-state affiliation; it overlaps the country rows and is not mapped.'));
        mapBody.append(attribution);
        const institutions = new Map();
        selected.forEach(work => {
          const ids = new Map(); (work.authors || []).forEach(author => (author.institutions || []).forEach(item => {if (item.id) ids.set(item.id, item);}));
          ids.forEach((item, id) => {const row = institutions.get(id) || {name: item.name, count: 0}; row.count++; institutions.set(id, row);});
        });
        const institutionRows = [...institutions.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 20);
        const institutionSection = el('section', 'ia-institution-ranking');
        const institutionHeading = el('h3', '', 'Most frequent citing institutions');
        institutionHeading.id = 'ia-institution-ranking-title';
        institutionSection.setAttribute('aria-labelledby', institutionHeading.id);
        institutionSection.append(institutionHeading);
        institutionSection.append(note('Top ' + institutionRows.length + ' institutions by unique citing publications in the current selection.'));
        if (institutionRows.length) {
          const chart = el('div', 'impact-bars');
          chart.setAttribute('role', 'list');
          chart.setAttribute('aria-label', 'Citing institutions ranked by unique citing publications');
          const maxCount = institutionRows[0].count;
          institutionRows.forEach(item => {
            const row = el('div', 'impact-bar-row');
            row.setAttribute('role', 'listitem');
            const track = el('div', 'impact-bar-track'), fill = el('div', 'impact-bar-fill');
            track.setAttribute('aria-hidden', 'true');
            fill.style.width = (item.count / maxCount * 100) + '%';
            track.append(fill);
            row.append(el('span', '', item.name || 'Unnamed institution'), el('strong', '', fmt(item.count)), track);
            chart.append(row);
          });
          institutionSection.append(chart);
        } else empty(institutionSection, 'Citing institution metadata is unavailable for this selection.');
        mapBody.append(institutionSection);
      } else empty(mapBody, 'Citing-publication metadata is unavailable for this selection. Counts will appear after a successful collection.');
      mapBody.append(note('This is affiliation geography, not readership, nationality or audience location. A multinational paper counts once in each represented country, so percentages can sum above 100%. Small territories absent from the basemap remain in the table. Retrieval status: ' + (coverage.citing_status || 'unavailable') + '; unindexed or unresolved works remain outside coverage.'));
    }

    const portraits = read(6, {portraits:{}})?.portraits || {};
    function researcherCell(person) {
      const row=el('div','ia-researcher-cell'), avatar=el('span','ia-researcher-avatar');
      avatar.setAttribute('aria-hidden','true');
      const name=person.name||'Researcher';row.dataset.sortKey=name;
      const words=name.trim().split(/\s+/).filter(Boolean);
      avatar.textContent=(Array.from(words[0]||'?')[0]||'?')+(words.length>1?(Array.from(words[words.length-1])[0]||''):'');
      const aid=shortId(person.id), photo=portraits[aid];
      if(photo && /^impact-data\/portraits\/A\d+\.(jpg|png|webp)$/.test(photo.path||'') && photo.path.split('/').pop().split('.')[0]===aid && /^https:\/\/commons\.wikimedia\.org\//.test(photo.source||'')) {
        const img=el('img');img.src=photo.path;img.alt='';img.loading='lazy';img.decoding='async';
        img.addEventListener('error',()=>img.remove(),{once:true});
        const credit=link('',photo.source);
        credit.className='ia-researcher-avatar';
        credit.title=[name,photo.creator,photo.license,'Photo source and license'].filter(Boolean).join(' · ');
        credit.setAttribute('aria-label',name+' photograph attribution');
        credit.append(avatar.textContent,img);
        row.append(credit);
      } else row.append(avatar);
      row.append(link(name,person.id));return row;
    }
    const citingCard = section(networks, 'ia-citing-authors', '15 / CITING RESEARCHERS', 'Top citing researchers',
      'Ranked by distinct citing publications, deduplicated per OpenAlex author identity.', ['measured', 'calculated']);
    const citingBody = el('div'); citingCard.append(citingBody);
    function renderCitingResearchers() {
      citingBody.replaceChildren(); const selected = citingSelection(), researchers = frequentResearchers(selected);
      table(citingBody, ['Researcher', 'Citing publications', 'References to tracked papers'], researchers.slice(0, 30).map(person => [researcherCell(person), person.count, person.links]), {empty: 'Identified citing researchers will appear after citing-publication metadata is collected.', label: 'Most frequent citing researchers'});
      const trunc = selected.filter(work => work.authors_truncated).length;
      citingBody.append(note('Top 30 of ' + researchers.length + ' identified researchers in ' + selected.length + ' selected citing works. One paper can reference several tracked papers; the last column counts those links. This is a ranking of observed indexed works, not a global census. ' + (trunc ? trunc + ' works have truncated author lists.' : 'Authors without a usable ID are excluded.')));
      citingBody.append(note('Portraits are displayed only when a verified, locally stored image is available. Otherwise initials are shown. Select a portrait to see its source and license.'));
    }

    renderVelocity(); renderIndices(); renderRanking(); renderTopics(); renderHeatmap(); renderGeography(); renderCitingResearchers();
    const end = el('div', 'ia-endnote');
    end.append(note('Counts reflect available source coverage. Missing data are shown as unavailable, not zero.'),
      link('Methodology and source definitions ↗', 'https://github.com/JordySchol/JSproduction/blob/main/docs/impact-tracking.md'));
    root.append(end);
  }

  return {valid, dailySnapshots, compareSnapshots, velocityRows, overviewCitationChange, workbookSnapshots, compareMonthly, workbookVelocityRows, monthlyGrowthRows, workbookIndexRows, indices, snapshotIndices, hIndexGoals, milestoneRows,
    annualValue, annualRows, publicationAge, topicRows, uniqueCitingWorks, countryRows, populationGeography, frequentResearchers,
    networkData, authorshipRows, observedSeries, sortRows, concentration, citationIndependence, topicTrajectory, impactCohorts, init};
});

