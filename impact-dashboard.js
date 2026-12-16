(() => {
'use strict';
const $=id=>document.getElementById(id);
const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
const fmt=x=>x===null||x===undefined?'N/A':Number(x).toLocaleString('en-US',{minimumFractionDigits:Number.isInteger(x)?0:2,maximumFractionDigits:2});
const palette={dimensions:'#65ded4',openalex:'#79a9f5',google_scholar:'#efc179',researchgate:'#cf9bea',scopus:'#e99aa2'};
const metrics={dimensions_citations:'Dimensions citations',openalex_citations:'OpenAlex citations'};
const historyColor='#bba6f6', estimateColor='#efc179';
let snaps=[],archived=[],papers=[],manual=[],historical=null,ready=false;
const dateNum=s=>Date.parse(s+'T00:00:00Z');
const dateLabel=s=>new Date(dateNum(s)).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const dateSort=(a,b)=>a.date.localeCompare(b.date);
const observationLabel=p=>p.datePrecision==='month'?new Date(dateNum(p.date)).toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'}):dateLabel(p.date);
const workbookPoints=(metric,doi='all')=>historical?.series(metric,doi)||[];
function monthPoints(points) {
 const map=new Map();
 points.slice().sort(dateSort).forEach(p=>map.set(p.date.slice(0,7),p));
 return [...map.values()].sort(dateSort);
}
function aggregate(metric,doi) {
 return snaps.map(s=>{
  const vals=doi==='all'?Object.values(s.papers||{}).map(p=>valid(p[metric])).filter(x=>x!==null):
   [valid(s.papers?.[doi]?.[metric])].filter(x=>x!==null);
  return {date:s.date,value:vals.length?vals.reduce((a,b)=>a+b,0):null,coverage:vals.length};
 }).sort(dateSort);
}
function profile(key) {
 if(key==='dimensions')return aggregate('dimensions_citations','all');
 if(key==='openalex')return aggregate('openalex_citations','all');
 const map=new Map();
 manual.forEach(row=>{if(valid(row[key])!==null)map.set(row.date,{date:row.date,value:row[key]})});
 snaps.forEach(s=>{
  const value=valid(s.profile_totals?.[key]);if(value===null)return;
  const provenance=s.profile_provenance?.[key];
  // Imported readings retain their recorded date instead of becoming weekly observations.
  const importedDate=s.profile_manual_recorded_on;
  const legacyManual=importedDate&&(key!=='scopus'||manual.some(row=>row.date===importedDate&&row[key]===value));
  const observed=provenance?.recorded_on||(!provenance&&legacyManual?importedDate:s.date);
  if(Number.isFinite(dateNum(observed)))map.set(observed,{date:observed,value});
 });
 return [...map.values()].sort(dateSort);
}
function svgNode(tag,attrs={},text) {
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));
 if(text!==undefined)node.textContent=String(text);
 return node;
}
function chart(svg,empty,series) {
 svg.replaceChildren();
 const active=series.map(s=>({...s,points:s.points.filter(p=>Number.isFinite(dateNum(p.date)))})).filter(s=>s.points.some(p=>valid(p.value)!==null));
 empty.hidden=active.length>0;
 if(!active.length)return;
 const all=active.flatMap(s=>s.points).filter(p=>valid(p.value)!==null),width=960,height=350,left=65,right=24,top=26,bottom=46;
 let min=Math.min(...all.map(p=>dateNum(p.date))),max=Math.max(...all.map(p=>dateNum(p.date)));
 if(min===max){min-=86400000*5;max+=86400000*5}
 const ymax=Math.max(1,...all.map(p=>p.value))*1.1, pw=width-left-right,ph=height-top-bottom;
 const x=p=>left+(dateNum(p.date)-min)/(max-min)*pw,y=v=>top+ph-v/ymax*ph;
 for(let i=0;i<=4;i++){
  const value=ymax*i/4,yy=y(value);
  svg.append(svgNode('line',{x1:left,x2:width-right,y1:yy,y2:yy,class:'impact-gridline'}));
  svg.append(svgNode('text',{x:left-10,y:yy+4,class:'impact-axis','text-anchor':'end'},fmt(Number(value.toFixed(value<10?1:0)))));
 }
 for(let i=0;i<3;i++){
  const timestamp=min+(max-min)*i/2;
  svg.append(svgNode('text',{x:left+pw*i/2,y:height-12,class:'impact-axis','text-anchor':i===0?'start':i===2?'end':'middle'},new Date(timestamp).toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'})));
 }
 active.forEach(s=>{
  const points=s.points.slice().sort(dateSort);let previous=null,path='';
  points.forEach(p=>{
   if(valid(p.value)===null){previous=null;return;}
   const join=previous&&(s.historical||previous.coverage===undefined||previous.coverage===p.coverage);
   path+=(join?' L':' M')+x(p).toFixed(2)+' '+y(p.value).toFixed(2);previous=p;
  });
  if(path&&points.length>1)svg.append(svgNode('path',{d:path,class:'impact-line',stroke:s.color,...(s.historical?{'stroke-dasharray':'6 4'}:{})}));
  points.filter(p=>valid(p.value)!==null).forEach(p=>{
   const circle=svgNode('circle',{cx:x(p),cy:y(p.value),r:p.estimatedCount?5:points.length>20?3.7:5,fill:p.estimatedCount?estimateColor:s.color,class:'impact-mark',tabindex:'0',...(p.estimatedCount?{stroke:'#fff','stroke-width':1.2}:{})});
   circle.append(svgNode('title',{},s.name+' · '+observationLabel(p)+': '+fmt(p.value)+(p.coverage?' · '+p.coverage+' papers':'')+(p.estimatedCount?' · '+p.estimatedCount+' formula-estimated paper values':'')));
   svg.append(circle);
  });
 });
}
function current(){return snaps.at(-1)||null}
function kpi(id,key,note) {
 const values=Object.values(current()?.papers||{}).map(p=>valid(p[key])).filter(v=>v!==null);
 $(id).textContent=values.length?fmt(values.reduce((a,b)=>a+b,0)):'N/A';
 $(note).textContent=!current()?'Awaiting first observation':values.length?
   values.length+'/'+papers.length+' papers measured'+(values.length<papers.length?' (partial)':''):'Provider data unavailable';
}
function renderKpis() {
 kpi('kpi-dim','dimensions_citations','kpi-dim-note');
 kpi('kpi-openalex','openalex_citations','kpi-openalex-note');
 $('kpi-papers').textContent=fmt(papers.length);
 $('kpi-papers-note').textContent=archived.length+' saved observations · '+snaps.length+' distinct dates';
 $('impact-status').textContent=current()?'Historical observations are available':'Awaiting first automated snapshot';
 $('impact-last-update').textContent=current()?'Updated '+dateLabel(current().date):'';
}
function renderPapersChart() {
 const key=$('impact-metric').value,doi=$('impact-paper').value,period=$('impact-frequency').value;
 const list=aggregate(key,doi),points=period==='monthly'?monthPoints(list):list;
 const imported=workbookPoints(key,doi);
 const color=key==='openalex_citations'?palette.openalex:palette.dimensions;
 const series=[{name:metrics[key]+' · automated',color,points},{name:metrics[key]+' · workbook',color:historyColor,historical:true,points:imported}];
 chart($('impact-plot'),$('impact-plot-empty'),series);
 const last=points.filter(p=>valid(p.value)!==null).at(-1),lastImported=imported.filter(p=>valid(p.value)!==null).at(-1),denom=doi==='all'?papers.length:1;
 const notes=[];
 if(last)notes.push('Latest automated '+dateLabel(last.date)+': '+last.coverage+'/'+denom+' papers'+(last.coverage<denom?' (partial)':''));
 if(lastImported)notes.push('Latest workbook '+observationLabel(lastImported)+': '+lastImported.coverage+'/'+denom+' papers'+(lastImported.coverage<denom?' (partial)':'')+(lastImported.estimatedCount?' (includes estimates)':''));
 $('impact-collection-notice').textContent=notes.length?notes.join(' · '):'No available readings for this selection.';
 $('impact-trend-legend').textContent=metrics[key]+' · '+(doi==='all'?'collection total':'selected publication');
 $('impact-trend-period').textContent=points.filter(p=>valid(p.value)!==null).length+' automated observations · '+imported.filter(p=>valid(p.value)!==null).length+' workbook months';
 $('impact-history-key').hidden=!imported.some(p=>valid(p.value)!==null);
 renderObservationTable(points,imported,denom);
}
function renderObservationTable(automated,imported,denom){
 const body=$('impact-observation-rows'),details=$('impact-observation-details');
 if(!body||!details)return;
 const entries=[...automated.map(p=>({...p,source:'Automated'})),...imported.map(p=>({...p,source:'Workbook'}))]
  .filter(p=>valid(p.value)!==null).sort((a,b)=>dateSort(b,a));
 body.replaceChildren();
 for(const p of entries){
  const tr=document.createElement('tr');
  [observationLabel(p),p.source,fmt(p.value),p.coverage+'/'+denom,p.estimatedCount?p.estimatedCount+' estimated':'Recorded'].forEach(value=>{
   const td=document.createElement('td');td.textContent=value;tr.append(td);
  });
  body.append(tr);
 }
 details.hidden=entries.length===0;
}
function renderProfiles() {
 const monthly=$('profile-frequency').value==='monthly';
 const checked=[...document.querySelectorAll('#impact-provider-switches input:checked')].map(el=>el.value);
 const series=checked.map(key=>({name:key.replace('_',' '),color:palette[key],points:monthly?monthPoints(profile(key)):profile(key)}));
 if(checked.includes('dimensions'))series.push({name:'Dimensions · workbook',color:historyColor,historical:true,points:workbookPoints('dimensions_citations')});
 chart($('impact-profile-plot'),$('impact-profile-empty'),series);
}
let paperSortColumn='dimensions_citations',paperSortDescending=true,paperExpanded=false;
function renderTable() {
 const body=$('impact-paper-rows');body.replaceChildren();
 const snap=current();
 const month=$('impact-history-month')?.value||'';
 const hist=p=>historical?.observation(p.doi,month)||null;
 const value=(p,k)=>k==='title'?(p.title||''):k==='year'?p.year:k==='historical_dimensions'?hist(p)?.value??null:valid(snap?.papers?.[p.doi.toLowerCase()]?.[k]);
 const sorted=papers.slice().sort((a,b)=>{
  const x=value(a,paperSortColumn),y=value(b,paperSortColumn);
  if(x===null||x===undefined)return y===null||y===undefined?0:1;
  if(y===null||y===undefined)return -1;
  const comparison=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),undefined,{numeric:true});
  return (paperSortDescending?-1:1)*comparison||b.year-a.year;
 });
 $('impact-paper-visible-count').textContent=(paperExpanded?sorted.length:Math.min(15,sorted.length))+' of '+sorted.length+' publications';
 $('impact-expand-papers').textContent=paperExpanded?'Show fewer papers':'Show all '+sorted.length+' papers';
 $('impact-expand-papers').setAttribute('aria-expanded',String(paperExpanded));
 (paperExpanded?sorted:sorted.slice(0,15)).forEach(p=>{
  const tr=document.createElement('tr'),data=snap?.papers?.[p.doi.toLowerCase()]||{};
  function td(val){const c=document.createElement('td');c.textContent=String(val);tr.append(c);return c}
  const first=document.createElement('td'),link=document.createElement('a');
  link.href=p.url||'https://doi.org/'+p.doi;link.target='_blank';link.rel='noopener noreferrer';link.textContent=p.title;
  const meta=document.createElement('span');meta.className='impact-doi';meta.textContent=p.journal+' · '+p.doi;
  first.append(link,meta);tr.append(first);
  td(p.year);['dimensions_citations','openalex_citations'].forEach(k=>td(fmt(valid(data[k]))));
  const historic=hist(p);const historicTd=td(historic?fmt(historic.value)+(historic.estimated?' (est.)':''):'N/A');
  if(historic?.estimated)historicTd.setAttribute('title','Formula-derived workbook estimate');
  body.append(tr);
 });
}
function makePaperTableSortable(){
 $('impact-expand-papers').addEventListener('click',()=>{paperExpanded=!paperExpanded;renderTable();});
 const heads=document.querySelectorAll('.impact-table:has(#impact-paper-rows) thead th');
 const keys=['title','year','dimensions_citations','openalex_citations','historical_dimensions'];
 heads.forEach((th,index)=>{
  const label=th.textContent.trim(),btn=document.createElement('button');btn.type='button';btn.className='ia-sort-header';btn.textContent=label+' ↕';th.replaceChildren(btn);
  btn.addEventListener('click',()=>{
   paperSortDescending=paperSortColumn===keys[index]?!paperSortDescending:true;
   paperSortColumn=keys[index];
   heads.forEach(head=>{head.removeAttribute('aria-sort');const b=head.querySelector('button');if(b)b.textContent=b.textContent.replace(/[ ↕↑↓]+$/,'')+' ↕';});
   th.setAttribute('aria-sort',paperSortDescending?'descending':'ascending');
   btn.textContent=label+(paperSortDescending?' ↓':' ↑');renderTable();
  });
 });
}
function exportCSV(name,columns,lines) {
 const enc=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const csv=[columns,...lines].map(row=>row.map(enc).join(',')).join('\r\n')+'\r\n';
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),anchor=document.createElement('a');
 anchor.href=url;anchor.download=name;document.body.append(anchor);anchor.click();anchor.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function downloadPapers() {
 const automatic=archived.flatMap(s=>papers.map(p=>{
  const rec=s.papers?.[p.doi.toLowerCase()]||{};
  return [s.date,s.collected_at,p.doi,p.title,p.year,...['dimensions_citations','openalex_citations'].map(key=>valid(rec[key])),'automated','day',null];
 }));
 const catalog=new Map(papers.map(p=>[p.doi.toLowerCase(),p]));
 const imported=(historical?.rows()||[]).map(r=>{
  const p=catalog.get(r.doi);return [r.month,null,r.doi,p?.title,p?.year,r.dimensions_citations,null,'workbook','month',r.estimated_dimensions];
 });
 exportCSV('research-impact-per-paper.csv',['date','collected_at','doi','title','year','dimensions_citations','openalex_citations','source','date_precision','estimated_dimensions'],[...imported,...automatic]);
}
function downloadProfiles() {
 const keys=['dimensions','openalex','google_scholar','researchgate','scopus'];
 const maps=Object.fromEntries(keys.map(key=>[key,new Map(profile(key).map(p=>[p.date,p.value]))]));
 const dates=[...new Set([...snaps.map(s=>s.date),...manual.map(m=>m.date),...keys.flatMap(key=>[...maps[key].keys()])])].sort();
 const automatic=dates.map(date=>[date,...keys.map(key=>maps[key].get(date)??null),'day','automatic or profile record',null,null]);
 const imported=workbookPoints('dimensions_citations').filter(p=>valid(p.value)!==null).map(p=>[p.month,p.value,null,null,null,null,'month','workbook',p.coverage,p.estimatedCount]);
 exportCSV('research-impact-platform-comparison.csv',['date',...keys,'date_precision','source','dimensions_coverage','dimensions_estimated_papers'],[...imported,...automatic]);
}
function parseCSV(data) {
 const lines=data.split(/\r?\n/).filter(Boolean),headers=(lines.shift()||'').split(',').map(x=>x.trim());
 return lines.map(line=>{
  const cells=line.split(','),r=Object.fromEntries(headers.map((h,i)=>[h,(cells[i]||'').trim()]));
  if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date||'')||!Number.isFinite(dateNum(r.date)))return null;
  const result={date:r.date};
  ['google_scholar','researchgate','scopus'].forEach(key=>{
    const value=Number(r[key]);
    result[key]=r[key]!==''&&Number.isFinite(value)&&value>=0?value:null;
  });
  return result;
 }).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
}
async function json(path) {
 const response=await fetch(path+'?v='+Date.now(),{cache:'no-store'});
 if(!response.ok)throw Error(path+' returned '+response.status);
 return response.json();
}

function renderRecentCitations(data) {
 const root=$('impact-recent-list');root.replaceChildren();
 const resolved=data.coverage?.openalex_works??data.tracked_works;
 const total=data.collection_works??data.coverage?.tracked_works;
 $('impact-recent-date').textContent=(data.updated_at?'OpenAlex · collected '+new Date(data.updated_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})+' UTC':'OpenAlex')+
  (resolved!==undefined?' · '+resolved+(total!==undefined?'/'+total:'')+' DOIs resolved':'');
 const entries=Array.isArray(data.citations)?data.citations:[];
 if(!entries.length){root.textContent='No indexed citing publications found yet.';return}
 entries.slice(0,20).forEach((entry,index)=>{
  const article=document.createElement('article');article.className='impact-recent-item';
  const number=document.createElement('span');number.className='impact-recent-number';number.textContent=String(index+1).padStart(2,'0');
  const content=document.createElement('div');content.className='impact-recent-content';
  const a=document.createElement('a');a.className='impact-recent-title';a.textContent=entry.title||'Untitled publication';
  a.href=/^https:\/\/(doi\.org|openalex\.org)\//.test(entry.url||'')?entry.url:'#';
  a.target='_blank';a.rel='noopener noreferrer';
  const meta=document.createElement('p');meta.className='impact-recent-meta';
  const authorText=(entry.authors||[]).slice(0,5).join(', ')+((entry.authors||[]).length>5?' et al.':'');
  meta.textContent=[authorText,entry.journal,entry.date].filter(Boolean).join(' · ');
  const refs=document.createElement('div');refs.className='impact-recent-cites';
  const heading=document.createElement('span');heading.textContent='Cites your work: ';refs.append(heading);
  (entry.cites||[]).forEach((p,i)=>{
   if(i)refs.append(document.createTextNode(' · '));
   const link=document.createElement('a');link.href='https://doi.org/'+encodeURI(p.doi);link.target='_blank';link.rel='noopener noreferrer';link.textContent=p.title||p.doi;refs.append(link);
  });
  content.append(a,meta,refs);article.append(number,content);root.append(article);
 });
}
async function loadRecentCitations(){
 try {renderRecentCitations(await json('impact-data/recent-citations.json'))}
 catch(error){$('impact-recent-list').textContent='Recent citations have not been collected yet. They will appear after the next successful workflow run.';console.warn(error)}
}
async function init() {
 try{
  const monthlyPromise=json('impact-data/imported-monthly-history.json').catch(error=>{console.warn('Optional workbook history unavailable',error);return null});
  const [history,list,manualResult]=await Promise.all([
    json('impact-data/history.json'),json('publications.json'),
    fetch('impact-data/manual-profile-totals.csv?v='+Date.now(),{cache:'no-store'}).catch(()=>null)
  ]);
  archived=(history.snapshots||[]).filter(x=>x.date&&x.papers).sort((a,b)=>(a.collected_at||a.date).localeCompare(b.collected_at||b.date));
  const byDate=new Map();archived.forEach(snapshot=>byDate.set(snapshot.date,snapshot));
  snaps=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
  papers=Array.isArray(list)?list.filter(p=>p.doi):[];
  manual=manualResult?.ok?parseCSV(await manualResult.text()):[];
  papers.forEach(p=>{const opt=document.createElement('option');opt.value=p.doi.toLowerCase();opt.textContent=p.year+' · '+p.title;$('impact-paper').append(opt)});
  ready=true;renderKpis();renderPapersChart();renderProfiles();renderTable();makePaperTableSortable();
  monthlyPromise.then(monthlyResult=>{
   try{if(monthlyResult&&globalThis.ImpactHistorical){historical=globalThis.ImpactHistorical.prepare(monthlyResult,papers.map(p=>p.doi));
    const month=$('impact-history-month');if(month){month.replaceChildren();for(const value of historical.months.slice().reverse()){const option=document.createElement('option');option.value=value;option.textContent=observationLabel({date:value+'-01',datePrecision:'month'});month.append(option);}month.value=historical.months.at(-1)||'';month.disabled=!historical.months.length;}
    renderPapersChart();renderProfiles();renderTable();}else{const month=$('impact-history-month');if(month?.options?.length)month.options[0].textContent='Historical data unavailable';}}
   catch(error){const month=$('impact-history-month');if(month?.options?.length)month.options[0].textContent='Historical data unavailable';console.warn('Optional workbook history could not be read',error)}
  });
 }catch(error){
  $('impact-status').textContent='Unable to read history files. Check GitHub Pages deployment.';
  $('impact-plot-empty').textContent='History unavailable.';
  $('impact-profile-empty').textContent='History unavailable.';
  console.error(error);
 }
}
['impact-metric','impact-frequency','impact-paper'].forEach(id=>$(id).addEventListener('change',renderPapersChart));
$('profile-frequency').addEventListener('change',renderProfiles);
$('impact-history-month')?.addEventListener('change',renderTable);
document.querySelectorAll('#impact-provider-switches input').forEach(el=>el.addEventListener('change',renderProfiles));
$('impact-download-papers').addEventListener('click',()=>{if(ready)downloadPapers()});
$('impact-download-profile').addEventListener('click',()=>{if(ready)downloadProfiles()});
loadRecentCitations();
init();
})();
