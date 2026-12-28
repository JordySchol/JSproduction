const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../impact-history.html'), 'utf8');
const source = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('window.ImpactTimeAxis='));
const sandbox = {window: {}, innerWidth: 1280};
vm.runInNewContext(source, sandbox);
const axis = sandbox.window.ImpactTimeAxis;
const point = (date, value, datePrecision = 'day') => ({date, value, datePrecision});
const date = s => Date.parse(s + 'T00:00:00Z');
const day = 86400000;
const dates = points => Array.from(points, p => p.date);

test('weekly citation sampling selects the last measured Monday-Sunday observation per source', () => {
  const points = [point('2026-12-27', 2), point('2026-12-28', 3), point('2027-01-01', 4),
    point('2027-01-03', null), point('2027-01-04', 6), point('2027-01-10', 7)];
  assert.deepEqual(dates(axis.sample(points, 'weekly')), ['2026-12-27', '2027-01-01', '2027-01-10']);
  assert.deepEqual(dates(axis.sample(points, 'monthly')), ['2026-12-28', '2027-01-10']);
  assert.equal(axis.sample(points, 'daily').length, 6);
});
test('weekly sampling keeps month-precision historical observations separate', () => {
  const historical = point('2027-01-01', 9, 'month');
  const measured = point('2027-01-03', 10);
  assert.deepEqual(dates(axis.sample([historical, measured], 'weekly')), ['2027-01-01', '2027-01-03']);
  assert.equal(axis.sample([historical], 'weekly')[0], historical);
});
test('weekly bounds and ticks align with Monday through Sunday across years', () => {
  const [min, max] = axis.bounds(date('2026-12-31'), date('2027-01-05'), 'weekly');
  assert.equal(min, date('2026-12-28'));
  assert.equal(max, date('2027-01-10'));
  assert.deepEqual(Array.from(axis.ticks(min, max, t => (t-min)/day*20, 'weekly'), t => t.time),
    [date('2026-12-28'), date('2027-01-04')]);
  assert.equal(axis.layout(min, max, 90, 24, 'weekly').frequency, 'weekly');
  assert.match(html, /<option value="weekly">Weekly<\/option>/);
});
