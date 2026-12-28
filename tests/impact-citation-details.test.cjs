const test=require('node:test'),assert=require('node:assert/strict'),{summarize}=require('../assets/js/impact-citation-details.js');
const paper=(title,id)=>({title,id:'https://openalex.org/'+id,url:'https://openalex.org/'+id});
const a=paper('Paper A','W1'), b=paper('Paper B','W2');
const s=(date,from,refs,status='complete',scope=['a','b'])=>({date,new_references:refs,reference_comparison:{status,from_date:from,compared_dois:scope}});
test('daily details distinguish citing papers from cited reference pairs',()=>{
 const x=summarize([s('2026-12-28','2026-12-27',{a:[a,b],b:[a]})],'2026-12-28','daily');
 assert.equal(x.complete,true);assert.equal(x.papers.length,2);assert.equal(x.referenceCount,3);
 assert.deepEqual(x.papers[0].cited,['a','b']);
});
test('weekly details start Monday, include only dates up to the point, and deduplicate papers',()=>{
 const x=summarize([s('2026-12-27','2026-12-26',{a:[b]}),s('2026-12-28','2026-12-27',{a:[a]}),s('2026-12-29','2026-12-28',{b:[a]}),s('2026-12-31','2026-12-30',{a:[b]})],'2026-12-29','weekly');
 assert.equal(x.start,'2026-12-28');assert.equal(x.weekEnd,'2027-01-03');assert.equal(x.complete,true);
 assert.equal(x.papers.length,1);assert.equal(x.referenceCount,2);
});
test('unavailable, partial and verified zero are not conflated',()=>{
 assert.equal(summarize([{date:'2026-12-28',new_references:{}}],'2026-12-28','daily').available,false);
 assert.equal(summarize([s('2026-12-28','2026-12-27',{})],'2026-12-28','daily').complete,true);
 const partial=summarize([s('2026-12-28','2026-12-27',{a:[a]},'partial',['a'])],'2026-12-28','daily');
 assert.equal(partial.complete,false);assert.equal(partial.papers.length,1);
 assert.equal(summarize([s('2026-12-28','2026-12-27',{a:[a]},'partial',['a'])],'2026-12-28','daily','b').available,false);
 assert.equal(summarize([s('2026-12-28','2026-12-27',{a:[a]},'partial',['a'])],'2026-12-28','daily','a').complete,true);
});
test('cross-period comparisons are not misattributed to a day or week',()=>{
 assert.equal(summarize([s('2026-12-28','2026-12-25',{a:[a]})],'2026-12-28','daily').available,false);
 assert.equal(summarize([s('2026-12-29','2026-12-25',{a:[a]})],'2026-12-29','weekly').available,false);
 const legacy=summarize([{date:'2026-12-28',new_references:{a:[a]}}],'2026-12-28','daily');
 assert.equal(legacy.complete,false);assert.equal(legacy.legacyDays,1);assert.equal(legacy.papers.length,1);
});
