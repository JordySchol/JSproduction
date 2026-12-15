'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const metrics = require('../impact-analytics.js');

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
