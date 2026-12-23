const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const u=require('../assets/js/research-universe.js');
const root=path.join(__dirname,'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p)));
function paper(doi,title,year,tags){return {doi,title,year,tags,journal:'Example Journal'}}
const a=paper('10.1000/a','Progenitor study',2017,['Tie2+ Progenitors','Nucleus Pulposus']);
const b=paper('10.1000/b','Stem cell transplant',2022,['Tie2+ Progenitors','Cell Therapy','Nucleus Pulposus']);
const c=paper('10.1000/c','Tissue mechanics',2025,['Nucleus Pulposus','Biomaterials']);
const hist={snapshots:[{date:'2026-01-01',papers:{'10.1000/a':{dimensions_citations:42,openalex_citations:46},'10.1000/b':{dimensions_citations:0,openalex_citations:1}}}]};
test('new publications appear even before citation indexing; zero and missing stay distinct',()=>{
 const m=u.buildModel([a,b],{inPress:[]},hist);
 assert.equal(m.papers.length,2);
 assert.equal(m.papers.find(p=>p.id===b.doi).citations.dimensions,0);
 const next=u.buildModel([a,b,c],{inPress:[{title:'Accepted paper',year:2026,tags:['Tissue Culture'],manuscript:'test123'}]},hist);
 assert.equal(next.papers.length,4);assert.equal(next.inPress,1);
 assert.equal(next.papers.find(p=>p.id===c.doi).citations.dimensions,null);
 assert.deepEqual(u.coverage(next,'dimensions'),{count:2,total:42,tracked:3});
 assert.deepEqual(u.coverage(next,'openalex'),{count:2,total:47,tracked:3});
});
test('latest citation snapshot and DOI normalization; duplicate accepted and published titles are merged',()=>{
 const distinct=u.buildModel([a,{...a,doi:'https://doi.org/10.1000/A'}],{inPress:[{title:a.title,year:2026,manuscript:'x'}]}, {snapshots:[...hist.snapshots,{date:'2025-01-01',papers:{'10.1000/a':{dimensions_citations:11}}}]});
 assert.equal(distinct.papers.length,1);assert.equal(distinct.papers[0].citations.dimensions,42);
 assert.equal(u.normDOI('https://doi.org/10.1000/A'),'10.1000/a');
});
test('classification favors specific methods and therapeutic topics',()=>{
 assert.equal(u.classify(['Nucleus Pulposus','Reporting Standards']),'methods');
 assert.equal(u.classify(['Tie2+ Progenitors','Extracellular Vesicles']),'therapies');
 assert.equal(u.classify(['Oxidative Stress','Cryopreservation']),'engineering');
 assert.equal(u.classify([]),'other');
});
test('shared-tag edges exclude purely generic similarities',()=>{
 const m=u.buildModel([a,b,c],{},hist);const r=u.makeRelations(m.papers);
 assert.equal(r.edges.length,1);assert.ok(r.edges[0].tags.includes('Tie2+ Progenitors'));
 assert.equal(r.relation.get(c.doi).length,0);
 assert.equal(u.filterPapers(m,{query:'progenitor',year:2026}).length,2);
 assert.equal(u.filterPapers(m,{year:2017}).length,1);
});
test('real publication archive, current coverage, and both layouts are valid',()=>{
 const m=u.buildModel(read('publications.json'),read('scholarly-outputs.json'),read('impact-data/history.json'));
 assert.ok(m.papers.length>=m.published);assert.equal(m.papers.length,new Set(m.papers.map(p=>p.id)).size);
 for(const provider of ['dimensions','openalex','equal'])for(const compact of [false,true]){
  const l=u.layout(m,provider,compact);
  assert.equal(l.positions.size,m.papers.length);
  const points=[...l.positions.values()];
  for(const p of points){assert.ok(p.r>0&&p.x-p.r>=0&&p.x+p.r<=l.width&&p.y-p.r>=0&&p.y+p.r<=l.height)}
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)assert.ok(Math.hypot(points[i].x-points[j].x,points[i].y-points[j].y)>=points[i].r+points[j].r-1e-6,'Overlapping stars');
 }
 const dim=u.coverage(m,'dimensions');assert.ok(dim.count<=dim.tracked);
 assert.ok(u.makeRelations(m.papers).edges.length>0);
});
test('archive anchors and equal size',()=>{
 assert.equal(u.archiveURL(a),'publications.html#pub-10-1000-a');
 assert.equal(u.archiveURL({doi:'',manuscript:'ecm0547'}),'publications.html#pub-ecm0547');
 const model=u.buildModel([a,b,c],{},hist),l=u.layout(model,'equal');
 assert.equal(new Set([...l.positions.values()].map(x=>x.r)).size,1);
});
