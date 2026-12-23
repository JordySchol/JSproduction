const test = require('node:test');
const assert = require('node:assert/strict');
const {parseCSV,metrics} = require('../assets/js/impact-readership.js');
const papers=[{doi:'10.1234/one',title:'Paper One'},{doi:'10.1234/two',title:'Paper Two'}];

test('empty header does not fabricate usage',()=>{
 const rows=parseCSV('date,doi,source,views,downloads,readers,source_url\n');
 const data=metrics(rows,papers);
 assert.equal(data.current.length,0);
 assert.equal(data.totals.views,null);
 assert.equal(data.totals.downloads,null);
 assert.equal(data.totals.readers,null);
});

test('verified zero is distinct from unavailable',()=>{
 const rows=parseCSV('date,doi,source,views,downloads,readers\n2026-12-16,10.1234/one,Publisher,0,,8');
 const data=metrics(rows,papers);
 assert.equal(data.totals.views,0);
 assert.equal(data.totals.downloads,null);
 assert.equal(data.totals.readers,8);
});

test('newest dated provider observation replaces earlier record',()=>{
 const rows=parseCSV('date,doi,source,views,downloads,readers\n2026-12-01,10.1234/one,Publisher,12,3,\n2026-12-16,10.1234/one,Publisher,15,4,');
 const data=metrics(rows,papers);
 assert.equal(data.current.length,1);
 assert.equal(data.totals.views,15);
 assert.equal(data.totals.downloads,4);
 assert.equal(data.history.length,2);
});

test('sources are separate and unknown DOIs are excluded',()=>{
 const rows=parseCSV('date,doi,source,views,downloads,readers\n2026-12-16,10.1234/one,Publisher,15,4,\n2026-12-16,10.1234/one,Mendeley,,,9\n2026-12-16,10.1234/unknown,Publisher,999,,');
 const data=metrics(rows,papers);
 assert.equal(data.current.length,2);
 assert.equal(data.totals.views,15);
 assert.equal(data.totals.readers,9);
});
