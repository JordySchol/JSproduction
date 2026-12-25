const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {normalize,searchableText,matchesText}=require('../assets/js/archive.js');
function row(dataset={},fields={}) {
  return {dataset,querySelectorAll(selectors){
    return Object.entries(fields).filter(([selector])=>selectors.split(',').includes(selector)).map(([,textContent])=>({textContent}));
  }};
}
const matches=(record,query)=>matchesText(record,normalize(query).split(/\s+/).filter(Boolean));
test('conference authors and collapsed full author lists are indexed without external lookups',()=>{
  const record=row({search:'Spine degeneration ISSLS 2026'},{'.conference-authors':'Jordy Schol, Luca Ambrosio','.conference-all-authors':'Kieran Joyce, Gianluca Vadalà'});
  assert(matches(record,'luca'));assert(matches(record,'Ambrosio ISSLS'));assert(matches(record,'Kieran Joyce'));assert(matches(record,'Gianluca Vadala'));assert(!matches(record,'unlisted researcher'));
});
test('journal author metadata, in-press names, titles, venues and tags still match',()=>{
  const record=row({search:'2026',doi:'10.1234/test',tags:'Cell Therapy',authorSearch:'Jordy Schol Luca Ambrosio'},{'.pub-title':'Nucleus pulposus regeneration','.pub-journal':'JOR Spine','.pub-authors':'Jordy Schol'});
  ['Luca Ambrosio','Luca 2026','Nucleus Cell Therapy','JOR Spine','10.1234/test','Schol'].forEach(q=>assert(matches(record,q),q));
  assert(!matches(record,'Luca 2025'));
  assert(matches(row({}, {'.pub-authors':'Laura Creemers'}),'Laura'));
});
test('author metadata refresh is read dynamically rather than cached',()=>{
  const record=row({search:'Paper'});
  assert(!matches(record,'Ambrosio'));
  record.dataset.authorSearch='Luca Ambrosio';
  assert(matches(record,'Ambrosio'));
});
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const decode=value=>value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,e)=>e[0]==='#'?String.fromCodePoint(e[1].toLowerCase()==='x'?parseInt(e.slice(2),16):Number(e.slice(1))):({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[e.toLowerCase()]));
const getAttr=(tag,name)=>decode(tag.match(new RegExp('(?:^|\\s)'+name+'="([^"]*)"'))?.[1]||'');
const html=read('publications.html'),data=JSON.parse(read('scholarly-outputs.json'));
const abstractTags=[...html.matchAll(/<article\b[^>]*data-kind="abstract"[^>]*>/g)].map(m=>m[0]);
test('every known conference author is indexed in the current page metadata',()=>{
  assert.equal(abstractTags.length,data.abstracts.length);
  for(let i=0;i<data.abstracts.length;i++){
    const names=data.abstracts[i].authorsKnown||[];
    const indexed=getAttr(abstractTags[i],'data-author-search');
    names.forEach(name=>assert(normalize(indexed).includes(normalize(name)),name+' not indexed: '+data.abstracts[i].title));
  }
});
test('searching Luca or Luca Ambrosio finds all identified Luca Ambrosio conference records, including the corroborated initial',()=>{
  const expected=data.abstracts.map((record,i)=>({record,i})).filter(({record})=>(record.authorsKnown||[]).some(name=>/^(?:Luca|L\.)\s+Ambrosio$/i.test(name)));
  assert(expected.length>1);
  for(const {record,i} of expected){
    const recordRow=row({search:getAttr(abstractTags[i],'data-search'),authorSearch:getAttr(abstractTags[i],'data-author-search')});
    for(const query of ['Luca','Ambrosio','Luca Ambrosio'])assert(matches(recordRow,query),query+' failed for '+record.title);
  }
});

const {numeric,scoreFromLabel,badgeScore,compareMetric}=require('../assets/js/archive.js');
test('Altmetric sorting is numeric, stable for ties, and distinguishes zero from unavailable',()=>{
  const papers=[{id:'missing',score:null},{id:'nine',score:'9'},{id:'hundred',score:'100'},{id:'zero',score:0},{id:'same',score:100},{id:'empty',score:''}];
  const ranks=new Map(papers.map((p,i)=>[p.id,i]));
  const sort=()=>papers.sort((a,b)=>compareMetric(a.score,b.score,ranks.get(a.id),ranks.get(b.id)));
  assert.deepEqual(sort().map(p=>p.id),['hundred','same','nine','zero','missing','empty']);
  papers.find(p=>p.id==='missing').score=200;
  assert.deepEqual(sort().map(p=>p.id),['missing','hundred','same','nine','zero','empty']);
  assert.deepEqual(papers.filter(p=>['nine','zero','missing'].includes(p.id)).map(p=>p.id),['missing','nine','zero']);
  assert.equal(numeric('1,234'),1234);assert.equal(numeric('  '),-1);assert.equal(numeric(-2),-1);
});
test('badge scores use explicit score labels, not arbitrary numbers',()=>{
  assert.equal(scoreFromLabel('Article has an altmetric score of 27'),27);
  assert.equal(scoreFromLabel('Altmetric Attention Score: 0'),0);
  assert.equal(scoreFromLabel('DOI 10.1002/jsp2.1238'),-1);
  const node=(attrs={},textContent='',children=[])=>({getAttribute:key=>attrs[key]??null,textContent,querySelectorAll:selector=>selector==='*'?children:[]});
  const badge=node({},'',[]);
  assert.equal(badgeScore(badge),-1);
  const loaded=node({},'', [node({alt:'Article has an altmetric score of 102'})]);
  assert.equal(badgeScore(loaded),102);
  assert.equal(badgeScore(node({},'', [node({title:'12 news mentions'})])),-1);
});
