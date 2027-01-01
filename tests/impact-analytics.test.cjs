'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const metrics = require('../assets/js/impact-analytics.js');

const paper = count => ({openalex_citations: count});
const snapshot = (date, values, time = '00:00:00Z') => ({date, collected_at: date + 'T' + time,
  papers: Object.fromEntries(Object.entries(values).map(([doi, count]) => [doi, paper(count)]))});
const annual = (year, counts, extra = {}) => ({year, openalex_year: year,
  annual_counts_available: true, annual_counts_start: 2012, annual_counts_end: 2026,
  counts_by_year: Object.entries(counts).map(([year, cited_by_count]) => ({year: Number(year), cited_by_count})), ...extra});

test('unknown, nonnumeric, negative and nonfinite readings never become zero', () => {
  for (const value of [null, undefined, '', '0', true, false, -1, Infinity, NaN]) assert.equal(metrics.valid(value), null);
  assert.equal(metrics.valid(0), 0);
  assert.equal(metrics.valid(4.2), 4.2);
});

test('collection h-index and i10-index use only available citations', () => {
  assert.deepEqual(metrics.indices([100, 10, 3, 3, 1, 0, null, '20']),
    {h: 3, i10: 2, hundred: 1, total: 117, measured: 6});
  assert.deepEqual(metrics.indices([null, undefined]), {h: 0, i10: 0, hundred: 0, total: null, measured: 0});
});

test('velocity compares the same measured papers, excluding added and missing readings', () => {
  const before = snapshot('2026-01-01', {a: 10, b: 20, c: null});
  const after = snapshot('2026-01-08', {a: 15, b: null, c: 8, new: 80});
  const result = metrics.compareSnapshots(before, after, 'openalex_citations');
  assert.equal(result.count, 1);
  assert.equal(result.change, 5);
  assert.equal(result.perDay, 5 / 7);
  assert.equal(result.percent, 50);
  assert.equal(result.added, 2);
  assert.equal(result.dropped, 1);
  assert.equal(result.oldTotal, 10);
  assert.equal(result.newTotal, 15);
});

test('negative citation corrections remain signed and exact timestamps determine elapsed days', () => {
  const result = metrics.compareSnapshots(snapshot('2026-01-01', {a: 20}, '12:00:00Z'),
    snapshot('2026-01-08', {a: 10}, '06:00:00Z'), 'openalex_citations');
  assert.equal(result.days, 6.75);
  assert.equal(result.change, -10);
  assert.equal(result.percent, -50);
  assert.equal(result.perDay, -10 / 6.75);
});

test('same-day reruns create no velocity and latest daily reading is used', () => {
  const early = snapshot('2026-01-01', {a: 1}, '01:00:00Z');
  const late = snapshot('2026-01-01', {a: 10}, '20:00:00Z');
  const next = snapshot('2026-01-08', {a: 17}, '20:00:00Z');
  assert.equal(metrics.compareSnapshots(early, late, 'openalex_citations'), null);
  assert.deepEqual(metrics.dailySnapshots([next, late, early]), [late, next]);
  const rows = metrics.velocityRows([early, late, next], 'openalex_citations');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].change, 7);
  assert.equal(rows[0].perDay, 1);
});

test('no comparable readings and a zero baseline are handled explicitly', () => {
  assert.equal(metrics.compareSnapshots(snapshot('2026-01-01', {a: 1}), snapshot('2026-01-08', {b: 2}), 'openalex_citations'), null);
  const zero = metrics.compareSnapshots(snapshot('2026-01-01', {a: 0}), snapshot('2026-01-08', {a: 2}), 'openalex_citations');
  assert.equal(zero.percent, null);
  assert.equal(zero.change, 2);
});

test('annual zero filling respects availability, source window, publication year and data end', () => {
  const work = annual(2020, {2021: 5});
  assert.equal(metrics.annualValue(work, 2020, 2026), 0);
  assert.equal(metrics.annualValue(work, 2021, 2026), 5);
  assert.equal(metrics.annualValue(work, 2019, 2026), null);
  assert.equal(metrics.annualValue(work, 2011, 2026), null);
  assert.equal(metrics.annualValue(work, 2027, 2026), null);
  assert.equal(metrics.annualValue({...work, annual_counts_available: false}, 2021, 2026), null);
  assert.equal(metrics.annualValue({...work, annual_counts_end: 2025}, 2026, 2026), null);
  assert.equal(metrics.annualValue({...work, year: 2008, openalex_year: 2008}, 2011, 2026), null);
  assert.equal(metrics.annualValue({...work, annual_counts_start: null}, 2020, 2026), null);
});

test('online publication year has priority and explicit earlier citation bins are retained', () => {
  const work = annual(2025, {2022: 4}, {openalex_year: 2023});
  assert.equal(metrics.annualValue(work, 2024, 2026), 0);
  assert.equal(metrics.annualValue(work, 2022, 2026), 4);
  assert.equal(metrics.annualValue(work, 2021, 2026), null);
});

test('annual growth uses a matched available cohort while identifying missing-source coverage', () => {
  const rows = metrics.annualRows([
    annual(2022, {2022: 10, 2023: 20, 2024: 30}),
    annual(2020, {}, {annual_counts_available: false}),
    annual(2023, {2023: 5, 2024: 10})
  ], 2024);
  const previous = rows.find(row => row.year === 2023), ytd = rows.find(row => row.year === 2024);
  assert.equal(previous.total, 25);
  assert.equal(previous.growth, 150);
  assert.equal(previous.growthMeasured, 2);
  assert.equal(previous.growthExpected, 3);
  assert.equal(previous.growthPrevious, 10);
  assert.equal(previous.growthCurrent, 25);
  assert.equal(previous.complete, false);
  assert.equal(ytd.partialYear, true);
  assert.equal(ytd.growth, null);
});

test('zero historical baseline produces no infinite annual growth', () => {
  const rows = metrics.annualRows([annual(2022, {2023: 10})], 2024);
  assert.equal(rows.find(row => row.year === 2023).growth, null);
});

test('publication ages identify unreported date precision and never grant a full year to a new work', () => {
  const exact = metrics.publicationAge({year: 2026, publication_date: '2026-12-01', publication_date_precision: 'day'}, '2026-12-15');
  assert.equal(exact.approximate, false);
  assert.equal(exact.years, 14 / 365.25);
  const unreported = metrics.publicationAge({year: 2026, publication_date: '2026-12-01'}, '2026-12-15');
  assert.equal(unreported.approximate, true);
  const yearOnly = metrics.publicationAge({year: 2025, openalex_year: 2024, publication_date_precision: 'year'}, '2026-01-01');
  assert.equal(yearOnly.approximate, true);
  assert.ok(yearOnly.years > 1.99 && yearOnly.years < 2.01);
  assert.equal(metrics.publicationAge({year: 2027}, '2026-12-15'), null);
});

test('country counts deduplicate citing works and affiliation countries, preserving unknowns', () => {
  const a = {id: 'W1', countries: ['US', 'US', 'JP'], is_self_citation: false};
  const b = {id: 'W2', countries: [], is_self_citation: true};
  const c = {id: 'W3', countries: ['JP'], is_self_citation: null};
  const counts = metrics.countryRows([a, a, b, c]);
  assert.deepEqual(counts, {rows: [{code: 'JP', count: 2}, {code: 'US', count: 1}], unknown: 1});
  assert.deepEqual(metrics.uniqueCitingWorks([a, a, b, c], true), [a, c]);
});

test('frequent researchers use identities and distinct citing works, not name matching', () => {
  const a = {id: 'A1', name: 'Same Name'}, b = {id: 'A2', name: 'Same Name'};
  const first = {id: 'W1', authors: [a, a, b, {name: 'Unidentified'}], cites: ['d1', 'd1', 'd2']};
  const second = {id: 'W2', authors: [a], cites: ['d1']};
  assert.deepEqual(metrics.frequentResearchers([first, first, second]), [
    {id: 'A1', name: 'Same Name', count: 2, links: 3},
    {id: 'A2', name: 'Same Name', count: 1, links: 2}
  ]);
});

test('collaboration counts each paper once per person, institution and pair', () => {
  const focus = {id: 'https://openalex.org/A1', orcid: '0000-0001-5489-2591'};
  const author1 = {id: focus.id, name: 'Jordy Schol', institutions: [{id: 'I1', name: 'Tokai'}]};
  const author2 = {id: 'https://openalex.org/A2', name: 'Researcher', institutions: [{id: 'I1', name: 'Tokai'}, {id: 'I2', name: 'Other'}]};
  const work = {doi: '10.123/a', authors: [author1, author2, author2]};
  const institutions = metrics.networkData([work, work], 'institutions', focus);
  assert.deepEqual(institutions.nodes.map(node => [node.id, node.count]), [['I2', 1], ['I1', 1]]);
  assert.equal(institutions.edges.length, 1);
  assert.equal(institutions.edges[0].weight, 1);
  const people = metrics.networkData([work, work, {doi: '10.123/b', authors: [{id: 'A3', name: 'Jordy Schol'}]}], 'authors', focus);
  assert.equal(people.nodes.length, 2);
  assert.equal(people.edges[0].weight, 1);
  assert.equal(people.eligible, 1);
  assert.equal(people.unresolved, 1);
});

test('authorship keeps equal-first and unknown contributions separate from co-authors', () => {
  const rows = metrics.authorshipRows([
    {year: 2025, author_role: 'first'}, {year: 2025, author_role: 'co_first'},
    {year: 2025, author_role: 'coauthor'}, {year: 2025, author_role: 'unknown'},
    {year: 2025}, {year: null, author_role: 'first'}
  ]);
  assert.deepEqual(rows, [{year: 2025, first: 1, co_first: 1, coauthor: 1, unknown: 2}]);
});

test('topic means expose measured denominators and preserve zero FWCI', () => {
  const rows = metrics.topicRows([
    {tags: ['Disc', 'Disc', 'EV'], citations: 10, fwci: 0},
    {tags: ['Disc'], citations: null, fwci: null},
    {tags: ['Disc'], citations: 20, fwci: 2}
  ]);
  const disc = rows.find(row => row.name === 'Disc');
  assert.equal(disc.papers, 3);
  assert.equal(disc.measured, 2);
  assert.equal(disc.total, 30);
  assert.equal(disc.mean, 15);
  assert.equal(disc.meanFwci, 1);
  assert.equal(disc.fwciCount, 2);
});

test('milestones distinguish already achieved baseline from later first observations', () => {
  const rows = metrics.milestoneRows([
    snapshot('2026-01-01', {a: 150}), snapshot('2026-01-08', {a: 260})
  ], 'openalex_citations');
  assert.equal(rows.find(row => row.label === 'Collection citations 100').baseline, true);
  const later = rows.find(row => row.label === 'Collection citations 250');
  assert.equal(later.baseline, false);
  assert.equal(later.date, '2026-01-08');
});

test('attention series retains missing days rather than flattening them to zero', () => {
  const rows = metrics.observedSeries([
    {date: '2026-01-01', papers: {a: {altmetric_score: 0}}},
    {date: '2026-01-08', papers: {a: {altmetric_score: null}}}
  ], 'altmetric_score');
  assert.equal(rows[0].value, 0);
  assert.equal(rows[0].count, 1);
  assert.equal(rows[1].value, null);
  assert.equal(rows[1].count, 0);
});

test('sortable metric tables order signed numbers and dates, with unavailable values always last', () => {
  const rows = [['-2.00'], ['-10.00'], ['3.60'], ['3.59'], ['N/A'], ['1,000'], ['+5.50%'], ['']];
  assert.deepEqual(metrics.sortRows(rows, 0, 1).map(row => row[0]),
    ['-10.00', '-2.00', '3.59', '3.60', '+5.50%', '1,000', 'N/A', '']);
  assert.deepEqual(metrics.sortRows(rows, 0, -1).map(row => row[0]),
    ['1,000', '+5.50%', '3.60', '3.59', '-2.00', '-10.00', 'N/A', '']);
  assert.deepEqual(metrics.sortRows([['Jan 2, 2026'], ['Dec 31, 2025'], ['N/A']], 0, 1),
    [['Dec 31, 2025'], ['Jan 2, 2026'], ['N/A']]);
  assert.equal(rows[0][0], '-2.00', 'sorting must not mutate the supplied rows');
});


test('historical workbook velocity uses matched DOIs and month-anchor estimated intervals', () => {
  const workbook=metrics.workbookSnapshots([
    {doi:'a',month:'2025-01',dimensions_citations:10,estimated_dimensions:false},
    {doi:'b',month:'2025-01',dimensions_citations:20},
    {doi:'a',month:'2025-02',dimensions_citations:15,estimated_dimensions:true},
    {doi:'c',month:'2025-02',dimensions_citations:100},
    {doi:'b',month:'2025-02',dimensions_citations:null},
    {doi:'invalid',month:'2025-13',dimensions_citations:5},
    {doi:'a',month:'2025-04',dimensions_citations:25}
  ]);
  assert.equal(workbook.length,3);
  const rows=metrics.workbookVelocityRows(workbook);
  assert.equal(rows.length,1); // no invented March reading or interval
  const r=rows[0];
  assert.deepEqual([r.change,r.days,r.count,r.added,r.dropped,r.perDay,r.percent,r.estimatedCount,r.approximateDays],
    [5,31,1,1,1,5/31,50,1,true]);
  assert.equal(r.source,'Workbook');
  assert.equal(r.datePrecision,'month');
});

test('Dimensions cumulative growth selects one observation per month, matches cohorts and flags mixed estimates', () => {
  const workbook=metrics.workbookSnapshots([
    {doi:'a',month:'2025-02',dimensions_citations:10,estimated_dimensions:true},
    {doi:'b',month:'2025-02',dimensions_citations:100},
    {doi:'a',month:'2026-01',dimensions_citations:19},
    {doi:'a',month:'2026-02',dimensions_citations:20},
    {doi:'b',month:'2026-02',dimensions_citations:110}
  ]);
  const auto=(day,values)=>({date:day,collected_at:day+'T00:00:00Z',papers:Object.fromEntries(Object.entries(values).map(([k,v])=>[k,{dimensions_citations:v}]))});
  const automatic=[auto('2026-02-02',{a:22}),auto('2026-02-20',{a:25,c:90}),auto('2026-03-08',{a:30})];
  const [yoy]=metrics.monthlyGrowthRows(workbook,automatic,12);
  assert.deepEqual([yoy.month,yoy.oldTotal,yoy.newTotal,yoy.change,yoy.percent,yoy.count,yoy.estimatedCount,yoy.source],
    ['2026-02',10,25,15,150,1,1,'Mixed workbook / automated']);
  const mom=metrics.monthlyGrowthRows(workbook,automatic,1);
  assert.deepEqual(mom.map(r=>[r.month,r.change,r.count,r.source]),[['2026-02',6,1,'Mixed workbook / automated'],['2026-03',5,1,'Automated']]);
  const negative=metrics.workbookVelocityRows(metrics.workbookSnapshots([
    {doi:'z',month:'2024-01',dimensions_citations:3},{doi:'z',month:'2024-02',dimensions_citations:0}
  ]))[0];assert.equal(negative.change,-3);
  const zero=metrics.workbookVelocityRows(metrics.workbookSnapshots([
    {doi:'z',month:'2024-01',dimensions_citations:0},{doi:'z',month:'2024-02',dimensions_citations:2}
  ]))[0];assert.equal(zero.percent,null);
});

test('historical collection indices use available citation vectors, zero and interpolation provenance', () => {
  const workbook=metrics.workbookSnapshots([
    {doi:'a',month:'2025-01',dimensions_citations:10},{doi:'b',month:'2025-01',dimensions_citations:2},
    {doi:'c',month:'2025-01',dimensions_citations:0},{doi:'d',month:'2025-01',dimensions_citations:null},
    {doi:'a',month:'2025-02',dimensions_citations:12,estimated_dimensions:true},{doi:'b',month:'2025-02',dimensions_citations:10}
  ]);
  const rows=metrics.workbookIndexRows(workbook);
  assert.deepEqual(rows.map(r=>[r.month,r.h,r.i10,r.measured,r.estimatedCount,r.datePrecision]),
    [['2025-01',2,1,3,0,'month'],['2025-02',2,2,2,1,'month']]);
});

test('all imported Dimensions months feed historical momentum and both collection indices', () => {
  const data=require('../impact-data/imported-monthly-history.json');
  const bibliography=require('../publications.json');
  const prepared=require('../assets/js/impact-historical.js').prepare(data,bibliography.map(p=>p.doi));
  const workbook=metrics.workbookSnapshots(prepared.rows());
  const velocity=metrics.workbookVelocityRows(workbook),indices=metrics.workbookIndexRows(workbook);
  assert.equal(workbook.length,41);
  assert.equal(velocity.length,40);
  assert.equal(metrics.monthlyGrowthRows(workbook,[],12).length,29);
  assert.equal(metrics.monthlyGrowthRows(workbook,[],1).length,40);
  assert.equal(indices.length,41);
  for (const row of indices) {
    const vals=prepared.rows().filter(r=>r.month===row.month).map(r=>r.dimensions_citations);
    assert.equal(row.total,vals.reduce((a,b)=>a+b,0));
    assert.equal(row.h,Math.max(0,...Array.from({length:vals.length},(_,i)=>i+1).filter(n=>vals.filter(v=>v>=n).length>=n)));
  }
  assert.equal(indices.at(-1).total,1174);
  assert.equal(indices.at(-1).measured,50);
  assert.ok(velocity.some(r=>r.estimatedCount>0));
});
test('H-index goals find the minimum citation route and retain all tied alternatives', () => {
  const data = snapshot('2026-12-16', {a:10,b:8,c:4,d:3,e:3,f:2,g:1});
  const plan = metrics.hIndexGoals(data, 'openalex_citations');
  assert.equal(plan.current, 3);
  assert.deepEqual(plan.goals.map(g=>[g.target,g.minimum,g.needed]), [[4,1,1],[5,5,3],[6,12,4]]);
  const first = plan.goals[0];
  assert.equal(first.qualified,3);
  assert.equal(first.tiedSlots,1); assert.equal(first.tiedCount,2); assert.equal(first.interchangeable,true);
  assert.deepEqual(first.candidates.map(p=>[p.doi,p.additional,p.interchangeable]), [['d',1,true],['e',1,true]]);
  assert.equal(plan.goals[1].interchangeable,false);
});

test('H-index advancement uses only the selected provider and measured counts', () => {
  const data = {papers:{
    'one':{title:'One',year:2020,openalex_citations:6,dimensions_citations:2},
    'two':{openalex_citations:2,dimensions_citations:2},
    'three':{openalex_citations:2,dimensions_citations:1},
    'four':{openalex_citations:null,dimensions_citations:0},
    'five':{openalex_citations:'3',dimensions_citations:0}
  }};
  const open = metrics.hIndexGoals(data, 'openalex_citations');
  assert.equal(open.current,2); assert.equal(open.measured,3); assert.equal(open.expected,5);
  assert.deepEqual(open.goals.map(g=>[g.target,g.minimum]),[[3,2]]);
  assert.deepEqual(open.goals[0].candidates.map(p=>p.doi),['three','two']);
  const dim = metrics.hIndexGoals(data, 'dimensions_citations');
  assert.equal(dim.current,2); assert.equal(dim.measured,5); assert.equal(dim.goals[0].minimum,4);
  assert.deepEqual(metrics.hIndexGoals(null,'openalex_citations'),{current:0,measured:0,expected:0,goals:[]});
  assert.equal(metrics.hIndexGoals({papers:{one:{openalex_citations:5}}},'openalex_citations').goals.length,0);
});

test('H-index target gaps agree with exhaustive selection of papers', () => {
  function minimum(values, target) {
    let best = Infinity;
    function visit(i, selected, cost) {
      if(selected === target) {best=Math.min(best,cost);return;}
      if(i===values.length || values.length-i < target-selected)return;
      visit(i+1, selected+1, cost+Math.max(0,target-values[i]));
      visit(i+1, selected, cost);
    }
    visit(0,0,0);return best;
  }
  for(const values of [[7,5,3,2,1,0],[4,4,4,3,2,0],[0,0,0,0],[8,6,4,4,3,3,2,0],[10,7,1,1,1,1]]){
    const sample = snapshot('2026-12-16',Object.fromEntries(values.map((n,i)=>['doi'+i,n])));
    const plan = metrics.hIndexGoals(sample,'openalex_citations');
    for(const goal of plan.goals) assert.equal(goal.minimum,minimum(values,goal.target));
  }
});


test('headline weekly and monthly changes use comparable measured Dimensions counts without extrapolation', () => {
  const dim = (date, values, time = '00:00:00Z') => ({date,collected_at:date+'T'+time,
    papers:Object.fromEntries(Object.entries(values).map(([doi,value])=>[doi,{dimensions_citations:value,openalex_citations:999}]))});
  const source='dimensions_citations';
  const current=dim('2026-12-16',{a:20,b:10,added:400,missing:null});
  const oldWeek=dim('2026-12-09',{a:12,b:11,missing:13});
  const oldMonth=dim('2026-11-18',{a:13,b:3,old:50});
  const lateWeek=dim('2026-12-09',{a:14,b:11,missing:13},'16:00:00Z');
  const history=[current,oldWeek,oldMonth,lateWeek,dim('2026-12-15',{a:19,b:10})];
  const week=metrics.overviewCitationChange(history,source,7);
  assert.equal(week.kind,'automated');assert.equal(week.intervalDays,7);
  assert.equal(week.change,5);assert.equal(week.count,2);assert.equal(week.from,'2026-12-09');
  const month=metrics.overviewCitationChange(history,source,30);
  assert.equal(month.kind,'automated');assert.equal(month.intervalDays,28);assert.equal(month.change,14);
  assert.equal(month.count,2);
  assert.equal(metrics.overviewCitationChange([current,dim('2026-12-15',{a:19})],source,7),null);
  assert.equal(metrics.overviewCitationChange([current,dim('2026-11-01',{a:1})],source,30),null);
  assert.equal(metrics.overviewCitationChange([current,dim('2026-12-09',{a:30,b:9})],source,7).change,-9);
  assert.equal(metrics.overviewCitationChange([current,dim('2026-12-09',{unrelated:20})],source,7),null);
});

test('monthly headline can use a labelled prior-month workbook record, never a fabricated weekly change', () => {
  const source='dimensions_citations';
  const latest={date:'2027-01-06',collected_at:'2027-01-06T00:00:00Z',papers:{a:{dimensions_citations:14},b:{dimensions_citations:7},new:{dimensions_citations:200}}};
  const workbook=metrics.workbookSnapshots([
    {month:'2026-12',doi:'a',dimensions_citations:10,estimated_dimensions:true},
    {month:'2026-12',doi:'b',dimensions_citations:9},
    {month:'2026-12',doi:'not-matched',dimensions_citations:100}
  ]);
  const monthly=metrics.overviewCitationChange([latest],source,30,workbook);
  assert.equal(monthly.kind,'monthly-record');assert.equal(monthly.fromMonth,'2026-12');assert.equal(monthly.toMonth,'2027-01');
  assert.equal(monthly.count,2);assert.equal(monthly.change,2);assert.equal(monthly.estimatedCount,1);
  assert.equal(metrics.overviewCitationChange([latest],source,7,workbook),null);
  assert.equal(metrics.overviewCitationChange([latest],'openalex_citations',30,workbook),null);
  const measured={date:'2026-12-07',papers:{a:{dimensions_citations:8},b:{dimensions_citations:6}}};
  const preferred=metrics.overviewCitationChange([measured,latest],source,30,workbook);
  assert.equal(preferred.kind,'automated');assert.equal(preferred.change,7);assert.equal(preferred.intervalDays,30);
});

test('overview stays compact with four cards and initializes the shared analytics before dashboard rendering',()=>{
  const fs=require('node:fs');
  const html=fs.readFileSync(require.resolve('../impact-history.html'),'utf8');
  const css=fs.readFileSync(require.resolve('../assets/css/impact-dashboard.css'),'utf8');
  const js=fs.readFileSync(require.resolve('../assets/js/impact-dashboard.js'),'utf8');
  assert.equal((html.match(/class="impact-kpi(?: impact-kpi-change)?"/g)||[]).length,4);
  for(const id of ['kpi-dim','kpi-openalex','kpi-week','kpi-month']) assert(html.includes('id="'+id+'"'));
  assert(html.indexOf('assets/js/impact-analytics.js?v=')<html.indexOf('assets/js/impact-dashboard.js?v='));
  assert(css.includes('#impact-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}'));
  assert(css.includes('@media(max-width:950px){.impact-page #impact-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}'));
  assert(!js.includes(" $('kpi-papers')"));
  assert(js.includes("renderCitationChanges();renderPapersChart();"));
});

test('population-normalized geography deduplicates EU citing papers, includes all 27 populations, and never invents missing denominators',()=>{
 const members='AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ');
 const pop=Object.fromEntries(members.map(c=>[c,1e6]));pop.US=2e6;
 const a={id:'W1',countries:['DE','IT','DE','US']},b={id:'W2',countries:['FR','US']},c={id:'W3',countries:['GB','XX']};
 const g=metrics.populationGeography([a,a,b,c],pop);
 assert.equal(g.eu.count,2);assert.equal(g.eu.residents,27e6);
 assert.equal(g.eu.perMillion,2/27);
 assert.equal(g.rows.find(x=>x.code==='DE').perMillion,1);
 assert.equal(g.rows.find(x=>x.code==='US').perMillion,1);
 assert.equal(g.rows.find(x=>x.code==='XX').perMillion,null);
 delete pop.FR;assert.equal(metrics.populationGeography([a,b],pop).eu.perMillion,null);
});
test('population file has every EU denominator and covers all principal cited countries',()=>{
 const {year,population}=require('../impact-data/country-population.json');
 assert.equal(year,2025);assert.equal(Object.keys(population).length,218);
 const eu=metrics.populationGeography([],population).eu;assert.equal(eu.residents,452018246);
 for(const c of ['CN','US','JP','CH','GB','IT','IN','NL','TW'])assert.ok(population[c]>0);
});
