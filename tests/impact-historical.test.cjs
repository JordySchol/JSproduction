const test=require('node:test');
const assert=require('node:assert/strict');
const {prepare}=require('../assets/js/impact-historical.js');
const data=require('../impact-data/imported-monthly-history.json');
const bibliography=require('../publications.json');
const expected=[["2023-08",29,373,0],["2023-09",29,383,0],["2023-10",29,389,0],["2023-11",31,392,0],["2023-12",31,406,0],["2024-01",32,417,0],["2024-02",33,430,0],["2024-03",33,448,0],["2024-04",33,458,0],["2024-05",35,470,0],["2024-06",37,492,0],["2024-07",39,513,0],["2024-08",39,557,0],["2024-09",39,559,0],["2024-10",39,569,0],["2024-11",39,577,0],["2024-12",40,598,0],["2025-01",40,619,0],["2025-02",40,646,0],["2025-03",40,657,0],["2025-04",40,679.75,40],["2025-05",40,702.5,40],["2025-06",40,725.25,40],["2025-07",43,748,0],["2025-08",43,764,0],["2025-09",43,779,0],["2025-10",43,803,0],["2025-11",43,828,0],["2025-12",43,865,0],["2026-01",44,890,0],["2026-02",44,915,0],["2026-03",45,956,0],["2026-04",45,974,0],["2026-05",47,997,0],["2026-06",47,1002,0],["2026-07",49,1058,0],["2026-08",49,1072,0],["2026-09",49,1088,0],["2026-10",50,1122,0],["2026-11",50,1166,0],["2026-12",50,1174,0]];
test('all 41 monthly Dimensions totals match the workbook',()=>{
 const view=prepare(data,bibliography.map(p=>p.doi));
 assert.equal(view.matchedPapers,50);
 const cites=view.series('dimensions_citations');
 assert.equal(cites.length,41);
 for(let i=0;i<expected.length;i++){
  const [month,coverage,value,estimated]=expected[i];
  assert.deepEqual([cites[i].month,cites[i].coverage,cites[i].value,cites[i].estimatedCount],[month,coverage,value,estimated]);
  assert.equal(cites[i].datePrecision,'month');
 }
 assert.equal(view.rows().length,1654);
 assert.equal(view.series('openalex_citations').length,0);
 assert.equal(view.series('recorded_reads').length,0);
 assert.equal(view.rows().some(r=>'recorded_reads' in r),false);
});
test('per-paper month lookup distinguishes missing, recorded zero and estimated zero',()=>{
 const view=prepare({schema_version:1,papers:[
  {doi:'10.1234/example',observations:[['2025-01',0,false],['2025-03',0,true]]},
  {doi:'10.1234/other',observations:[['2025-02',4,false]]},
  {doi:'10.1234/outside',observations:[['2025-01',999,false]]}
 ]},['10.1234/example','10.1234/other']);
 assert.deepEqual(view.series('dimensions_citations','10.1234/example').map(p=>[p.value,p.coverage,p.estimatedCount]),[[0,1,0],[null,0,0],[0,1,1]]);
 assert.deepEqual(view.observation('10.1234/example','2025-01'),{month:'2025-01',value:0,estimated:false});
 assert.equal(view.observation('10.1234/example','2025-02'),null);
 assert.deepEqual(view.observation('10.1234/example','2025-03'),{month:'2025-03',value:0,estimated:true});
});
