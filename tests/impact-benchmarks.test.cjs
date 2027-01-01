const test=require('node:test'),assert=require('node:assert/strict');
const b=require('../assets/js/impact-benchmarks.js');
test('rank accepts ties, rejects inconsistent peer counts and invalid percentiles',()=>{
 const valid={percentile:50,n:4,below:1,equal:2,above:1};
 assert.ok(b.valid(valid));assert.ok(!b.valid({...valid,n:0}));assert.ok(!b.valid({...valid,percentile:105}));assert.ok(!b.valid({...valid,above:9}));assert.ok(!b.valid({...valid,percentile:75}));
});
test('history keeps missing observations and tracks method and calendar year',()=>{
 const snapshot={month:'2026-12',annual_year:2025,cohorts:{global:{metrics:{citations:{percentile:50,n:4,below:1,equal:2,above:1,method:'sample'}}}}};
 assert.deepEqual(b.history({snapshots:[snapshot,{month:'2026-11'}]},'global','citations').map(r=>r.value),[null,50]);
});
test('unobserved months remain gaps',()=>{
 assert.equal(b.history({snapshots:[{month:'2026-10'},{month:'2026-12'}]},'global','citations').length,3);
 assert.equal(b.history({snapshots:[{month:'2026-10'},{month:'2026-12'}]},'global','citations')[1].value,null);
});

test('all persisted benchmark rank buckets and target ratios reconcile',()=>{
 const data=require('../impact-data/benchmarks.json');
 for(const snapshot of data.snapshots){
  const t=snapshot.target;
  assert.ok(Math.abs(t.citations/t.works-t.citations_per_work)<1e-10);
  for(const [cohort,g] of Object.entries(snapshot.cohorts)) for(const [metric,r] of Object.entries(g.metrics)){
   if(!r)continue;
   assert.ok(b.valid(r),cohort+' '+metric);
   assert.ok(r.summary_n<=r.n);
   if(cohort.endsWith('2017'))assert.ok(r.n>=200);
  }
 }
});
