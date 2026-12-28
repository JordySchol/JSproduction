(() => {
'use strict';
const $=id=>document.getElementById(id);
const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
const fmt=x=>x===null||x===undefined?'N/A':Number(x).toLocaleString('en-US',{minimumFractionDigits:Number.isInteger(x)?0:2,maximumFractionDigits:2});
const palette={dimensions:'#65ded4',openalex:'#79a9f5'};
const historyColor='#bba6f6';
let snaps=[],archived=[],papers=[],historical=null,ready=false;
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
function svgNode(tag,attrs={},text) {
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));
 if(text!==undefined)node.textContent=String(text);
 return node;
}
let citationPopover=null,citationAnchor=null,citationPinned=false,citationHideTimer=0;
function closeCitationPopover(){
 clearTimeout(citationHideTimer);citationPopover?.remove();citationPopover=null;citationAnchor=null;citationPinned=false;
}
function queueCitationClose(){
 clearTimeout(citationHideTimer);
 if(!citationPinned)citationHideTimer=setTimeout(closeCitationPopover,180);
}
function placeCitationPopover(){
 if(!citationPopover||!citationAnchor)return;
 const r=citationAnchor.getBoundingClientRect(),p=citationPopover.getBoundingClientRect(),margin=12;
 const left=Math.max(margin,Math.min(r.left+r.width/2-p.width/2,innerWidth-p.width-margin));
 const top=r.bottom+10+p.height<=innerHeight-margin?r.bottom+10:Math.max(margin,r.top-p.height-10);
 Object.assign(citationPopover.style,{left:left+'px',top:top+'px'});
}
function showCitationPopover(anchor,point,series,frequency,baseLabel,pin=false){
 clearTimeout(citationHideTimer);
 if(citationAnchor===anchor&&citationPopover){
  if(pin){if(citationPinned){closeCitationPopover();return;}citationPinned=true;}return;
 }
 closeCitationPopover();citationAnchor=anchor;citationPinned=pin;
 const result=globalThis.ImpactCitationDetails?.summarize(snaps,point.date,frequency,$('impact-paper').value);
 const historicalPoint=series.historical||point.datePrecision==='month';
 const panel=document.createElement('div');panel.className='impact-citation-hover';panel.id='impact-citation-hover';panel.setAttribute('role','region');panel.setAttribute('aria-label','Citation details');
 const header=document.createElement('div');header.className='impact-citation-hover-head';
 const title=document.createElement('strong');title.textContent=baseLabel;
 const close=document.createElement('button');close.type='button';close.setAttribute('aria-label','Close citation details');close.textContent='×';close.addEventListener('click',closeCitationPopover);header.append(title,close);panel.append(header);
 const text=(tag,content,cls)=>{const e=document.createElement(tag);e.textContent=content;if(cls)e.className=cls;panel.append(e);return e};
 if(historicalPoint)text('p','Historical monthly readings do not identify individual daily or weekly citing papers.');
 else if(!result?.available)text('p','No comparable OpenAlex reference crawl recorded for this period. Individual citing papers are not available.');
 else{
  const count=result.papers.length;
  const range=frequency==='weekly'?dateLabel(result.start)+' to '+dateLabel(result.weekEnd)+(result.end!==result.weekEnd?' (through '+dateLabel(result.end)+')':''):dateLabel(result.end);
  text('p',range,'impact-citation-hover-period');
  text('strong',count+' '+(result.complete?'':'known ')+(count===1?'newly detected citing paper':'newly detected citing papers')+' · '+result.referenceCount+' '+(result.referenceCount===1?'reference':'references'),'impact-citation-hover-count');
  if(!result.complete)text('p','Partial comparison: some dates or tracked publications lack matching crawl coverage. Zero known papers does not mean zero new citations.');
  if(result.legacyDays)text('p','Older reference records do not have verified comparison coverage.');
  if(count){
   const list=document.createElement('ul');list.className='impact-citation-hover-list';
   const titles=new Map(papers.map(p=>[p.doi.toLowerCase(),p.title]));
   for(const record of result.papers){
    const item=document.createElement('li'),link=/^https:\/\/(doi\.org|openalex\.org)\//i.test(record.url)?document.createElement('a'):document.createElement('span');
    link.textContent=record.title;
    if(link.tagName==='A'){link.href=record.url;link.target='_blank';link.rel='noopener noreferrer';}
    item.append(link);
    const cited=document.createElement('small');cited.textContent='Cites: '+record.cited.map(doi=>titles.get(doi)||doi).join(' · ');item.append(cited);list.append(item);
   }
   panel.append(list);
  }
 }
 text('p','Source: OpenAlex reference detection, not publication dates or Dimensions count changes.','impact-citation-hover-source');
 panel.addEventListener('pointerenter',()=>clearTimeout(citationHideTimer));panel.addEventListener('pointerleave',queueCitationClose);
 panel.addEventListener('focusin',()=>{clearTimeout(citationHideTimer);citationPinned=true;});
 document.body.append(panel);citationPopover=panel;placeCitationPopover();
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&citationPopover)closeCitationPopover()});
document.addEventListener('pointerdown',e=>{if(citationPopover&&!citationPopover.contains(e.target)&&!citationAnchor?.contains(e.target))closeCitationPopover()});
window.addEventListener('resize',closeCitationPopover);
window.addEventListener('scroll',e=>{if(citationPopover&&(!(e.target instanceof Node)||!citationPopover.contains(e.target)))closeCitationPopover();},true);
function chart(svg,empty,series) {
 closeCitationPopover();
 globalThis.ImpactReveal?.cancel('impact-plot');
 svg.replaceChildren();
 const active=series.map(s=>({...s,points:s.points.filter(p=>Number.isFinite(dateNum(p.date)))})).filter(s=>s.points.some(p=>valid(p.value)!==null));
 empty.hidden=active.length>0;
 const timeAxis=globalThis.ImpactTimeAxis;
 if(!active.length){timeAxis?.hide(svg);return;}
 const all=active.flatMap(s=>s.points).filter(p=>valid(p.value)!==null),height=350,left=90,right=24,top=26,bottom=46;
 let min=Math.min(...all.map(p=>dateNum(p.date))),max=Math.max(...all.map(p=>dateNum(p.date)));
 const frequency=$('impact-frequency').value;
 svg.setAttribute('role',['daily','weekly'].includes(frequency)?'group':'img');
 if(timeAxis?.bounds)[min,max]=timeAxis.bounds(min,max,frequency);
 if(min===max){min-=86400000*5;max+=86400000*5}
 const layout=timeAxis?.layout(min,max,left,right,frequency),width=layout?.width||960;
 const ymax=Math.max(1,...all.map(p=>p.value))*1.1, pw=width-left-right,ph=height-top-bottom;
 svg.append(svgNode('text',{x:15,y:height/2,transform:'rotate(-90 15 '+height/2+')',class:'impact-axis','text-anchor':'middle','data-time-y-axis':''},'Citations (n)'));
 const x=p=>left+(dateNum(p.date)-min)/(max-min)*pw,y=v=>top+ph-v/ymax*ph;
 for(let i=0;i<=4;i++){
  const value=ymax*i/4,yy=y(value);
  svg.append(svgNode('line',{x1:left,x2:width-right,y1:yy,y2:yy,class:'impact-gridline'}));
  svg.append(svgNode('text',{x:left-10,y:yy+4,class:'impact-axis','text-anchor':'end','data-time-y-axis':''},fmt(Number(value.toFixed(value<10?1:0)))));
 }
 if(timeAxis){
  const at=t=>left+(t-min)/(max-min)*pw;
  for(const tick of timeAxis.ticks(min,max,at,frequency)){
   const tx=at(tick.time);
   svg.append(svgNode('line',{x1:tx,x2:tx,y1:top,y2:height-bottom,class:'impact-gridline',opacity:.5}));
   svg.append(svgNode('text',{x:tx,y:height-12,class:'impact-axis','text-anchor':tx-left<40?'start':width-right-tx<40?'end':'middle'},tick.label));
  }
 }else for(let i=0;i<3;i++){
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
   const circle=svgNode('circle',{cx:x(p),cy:y(p.value),r:points.length>20?3.7:5,fill:s.color,class:'impact-mark',tabindex:'0'});
   const baseLabel=s.name+' · '+observationLabel(p)+': '+fmt(p.value)+(p.coverage?' · '+p.coverage+' papers measured':'')+(p.estimatedCount?' · '+p.estimatedCount+' formula-estimated paper values':'');
   if(['daily','weekly'].includes(frequency)){
    circle.setAttribute('role','button');circle.setAttribute('aria-label',baseLabel+'. Show citing papers');
    const show=(pin=false)=>showCitationPopover(circle,p,s,frequency,baseLabel,pin);
    circle.addEventListener('pointerenter',()=>show());circle.addEventListener('pointerleave',queueCitationClose);
    circle.addEventListener('focus',()=>show());circle.addEventListener('blur',queueCitationClose);
    circle.addEventListener('click',()=>show(true));
    circle.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show(true);citationPopover?.querySelector('button')?.focus()}});
   }else circle.append(svgNode('title',{},baseLabel));
   svg.append(circle);
  });
 });
 if(timeAxis)timeAxis.mount(svg,$('impact-graph-area'),{width,height,left,title:'Citation history by publication and source',frequencyControl:$('impact-frequency').closest('label')});
 else globalThis.ImpactReveal?.register(svg,'impact-plot','line');
}
function current(){return snaps.at(-1)||null}
function kpi(id,key,note) {
 const values=Object.values(current()?.papers||{}).map(p=>valid(p[key])).filter(v=>v!==null);
 $(id).textContent=values.length?fmt(values.reduce((a,b)=>a+b,0)):'N/A';
 $(note).textContent=!current()?'Awaiting first observation':values.length?
   values.length+'/'+papers.length+' papers measured'+(values.length<papers.length?' (partial)':''):'Provider data unavailable';
}
function renderCitationChanges() {
 const api=globalThis.ImpactAnalytics;
 const workbook=api&&historical?api.workbookSnapshots(historical.rows()):[];
 const metric='dimensions_citations';
 const shortDate=date=>new Date(dateNum(date)).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
 const shortMonth=month=>new Date(dateNum(month+'-01')).toLocaleDateString('en-US',{month:'short',timeZone:'UTC'});
 for(const [name,period] of [['week',7],['month',30]]){
  const value=$('kpi-'+name),note=$('kpi-'+name+'-note'),source=$('kpi-'+name+'-source');
  const result=api?.overviewCitationChange(snaps,metric,period,workbook);
  value.textContent=result?(result.change>0?'+':'')+fmt(result.change):'N/A';
  value.classList.toggle('impact-change-positive',!!result&&result.change>0);
  value.classList.toggle('impact-change-negative',!!result&&result.change<0);
  if(!result){
   source.textContent='Dimensions';
   note.textContent='Awaiting '+period+'-day baseline';
   note.removeAttribute('title');
  }else if(result.kind==='monthly-record'){
   source.textContent='Dimensions · Monthly records';
   const months=shortMonth(result.fromMonth)+' to '+shortMonth(result.toMonth);
   note.textContent=months+' · '+result.count+' matched'+(result.estimatedCount?' · '+result.estimatedCount+' estimated':'');
   note.title='Compares the prior month’s historical Dimensions record (exact day unknown) with the '+dateLabel(result.date)+' observation. '+result.count+' papers measured at both endpoints.'+(result.estimatedCount?' Includes formula-estimated historical counts.':'');
  }else{
   source.textContent='Dimensions · '+result.intervalDays+' days';
   note.textContent=shortDate(result.from)+' to '+shortDate(result.date)+' · '+result.count+' matched';
   note.title='Net change in Dimensions indexed citations between '+dateLabel(result.from)+' and '+dateLabel(result.date)+', using '+result.count+' papers measured at both dates. Index corrections can decrease totals.';
  }
 }
}
function renderKpis() {
 kpi('kpi-dim','dimensions_citations','kpi-dim-note');
 kpi('kpi-openalex','openalex_citations','kpi-openalex-note');
 renderCitationChanges();
 $('impact-status').textContent=current()?'Historical observations are available':'Awaiting first automated snapshot';
 $('impact-last-update').textContent=current()?'Updated '+dateLabel(current().date):'';
}
function comparisonSeries(){
 const doi=$('impact-paper').value,frequency=$('impact-frequency').value;
 const sample=points=>globalThis.ImpactTimeAxis?.sample?globalThis.ImpactTimeAxis.sample(points,frequency):frequency==='monthly'?monthPoints(points):points;
 const checked=new Set([...document.querySelectorAll('#impact-provider-switches input:checked')].map(el=>el.value));
 const source=(id,key,name,color)=>{
  const points=aggregate(key,doi);
  return {id,name,color,points:sample(points)};
 };
 const series=[];
 if(checked.has('dimensions'))series.push(source('dimensions','dimensions_citations','Dimensions',palette.dimensions));
 if(checked.has('openalex'))series.push(source('openalex','openalex_citations','OpenAlex',palette.openalex));
 if(checked.has('dimensions_history'))series.push({id:'dimensions_history',name:'Dimensions (historical)',color:historyColor,historical:true,points:sample(workbookPoints('dimensions_citations',doi))});
 return series;
}
function renderPapersChart() {
 const doi=$('impact-paper').value,series=comparisonSeries(),denom=doi==='all'?papers.length:1;
 chart($('impact-plot'),$('impact-plot-empty'),series);
 const notes=[];
 for(const item of series){
  const last=item.points.filter(p=>valid(p.value)!==null).at(-1);
  if(last)notes.push(item.name+' · '+observationLabel(last)+': '+last.coverage+'/'+denom+' papers'+(last.coverage<denom?' (partial)':'')+(last.estimatedCount?' (includes estimates)':''));
 }
 $('impact-collection-notice').textContent=notes.length?notes.join(' · '):'No available readings for this selection.';
 $('impact-trend-legend').textContent=doi==='all'?'Collection citation totals':'Selected publication';
 const automaticDates=new Set(series.filter(item=>!item.historical).flatMap(item=>item.points.filter(p=>valid(p.value)!==null).map(p=>p.date)));
 const historicalCount=series.find(item=>item.historical)?.points.filter(p=>valid(p.value)!==null).length||0;
 $('impact-trend-period').textContent=automaticDates.size+' automated observations · '+historicalCount+' historical observations';
 const frequencyNote=$('impact-frequency-note');
 if(frequencyNote){frequencyNote.textContent=$('impact-frequency').value==='daily'?'Daily uses recorded observations; older monthly records retain their original precision.':'Latest available observation per '+($('impact-frequency').value==='yearly'?'calendar year':$('impact-frequency').value==='weekly'?'week (Monday–Sunday)':'calendar month')+' and source. Dates and source precision are preserved.';$('impact-frequency').title=frequencyNote.textContent;}
 $('impact-history-key').hidden=!historicalCount;
 $('impact-citation-hover-hint').hidden=!['daily','weekly'].includes($('impact-frequency').value);
 renderObservationTable(series,denom);
}
function renderObservationTable(series,denom){
 const body=$('impact-observation-rows'),details=$('impact-observation-details');
 if(!body||!details)return;
 const entries=series.flatMap(item=>item.points.map(p=>({...p,source:item.name})))
  .filter(p=>valid(p.value)!==null).sort((a,b)=>dateSort(b,a));
 const rows=new Map();
 for(const p of entries){
  const label=observationLabel(p);
  if(!rows.has(label))rows.set(label,new Map());
  const row=rows.get(label);
  if(!row.has(p.source))row.set(p.source,p);
 }
 const sources=series.map(item=>item.name).filter(name=>entries.some(p=>p.source===name));
 const header=body.closest('table').tHead.rows[0];
 header.replaceChildren();
 for(const title of ['Recorded date',...sources,'Papers measured','Value status']){
  const th=document.createElement('th');th.textContent=title;th.scope='col';header.append(th);
 }
 body.replaceChildren();
 for(const [label,row] of rows){
  const summary=get=>{
   const values=[...row.values()].map(get);
   return new Set(values).size===1?values[0]:[...row].map(([name,p])=>name+' '+get(p)).join(' · ');
  };
  const tr=document.createElement('tr');
  const counts=sources.map(name=>row.has(name)?fmt(row.get(name).value):'–');
  for(const value of [label,...counts,summary(p=>p.coverage+'/'+denom),summary(p=>p.estimatedCount?p.estimatedCount+' estimated':'Recorded')]){
   const td=document.createElement('td');td.textContent=value;td.style.whiteSpace='nowrap';tr.append(td);
  }
  body.append(tr);
 }
 details.hidden=!rows.size;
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
 const doi=$('impact-paper').value,series=comparisonSeries(),keys=['dimensions','openalex'];
 const maps=Object.fromEntries(keys.map(key=>[key,new Map((series.find(s=>s.id===key)?.points||[]).filter(p=>valid(p.value)!==null).map(p=>[p.date,p]))]));
 const dates=[...new Set(keys.flatMap(key=>[...maps[key].keys()]))].sort();
 const automatic=dates.map(date=>[date,...keys.map(key=>maps[key].get(date)?.value??null),'day','automated',maps.dimensions.get(date)?.coverage??null,null,doi]);
 const imported=(series.find(item=>item.historical)?.points||[]).filter(p=>valid(p.value)!==null).map(p=>[p.month,p.value,null,'month','workbook',p.coverage,p.estimatedCount,doi]);
 exportCSV('research-impact-platform-comparison.csv',['date',...keys,'date_precision','source','dimensions_coverage','dimensions_estimated_papers','publication_doi'],[...imported,...automatic]);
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
 const extra=document.createElement('details');extra.className='impact-recent-more';const summary=document.createElement('summary');summary.textContent='Show '+Math.max(0,Math.min(50,entries.length)-10)+' more citing publications';extra.append(summary);extra.addEventListener('toggle',()=>{summary.textContent=extra.open?'Hide additional citing publications':'Show '+Math.max(0,Math.min(50,entries.length)-10)+' more citing publications'});
 entries.slice(0,50).forEach((entry,index)=>{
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
  const heading=document.createElement('span');heading.textContent='Cites: ';refs.append(heading);
  (entry.cites||[]).forEach((p,i)=>{
   if(i)refs.append(document.createTextNode(' · '));
   const link=document.createElement('a');link.href='https://doi.org/'+encodeURI(p.doi);link.target='_blank';link.rel='noopener noreferrer';link.textContent=p.title||p.doi;refs.append(link);
  });
  content.append(a,meta,refs);article.append(number,content);(index<10?root:extra).append(article);
 });
 if(entries.length>10)root.append(extra);
}
async function loadRecentCitations(){
 try {renderRecentCitations(await json('impact-data/recent-citations.json'))}
 catch(error){$('impact-recent-list').textContent='Recent citations have not been collected yet. They will appear after the next successful workflow run.';console.warn(error)}
}
async function init() {
 try{
  const monthlyPromise=json('impact-data/imported-monthly-history.json').catch(error=>{console.warn('Optional workbook history unavailable',error);return null});
  const [history,list]=await Promise.all([
    json('impact-data/history.json'),json('publications.json')
  ]);
  archived=(history.snapshots||[]).filter(x=>x.date&&x.papers).sort((a,b)=>(a.collected_at||a.date).localeCompare(b.collected_at||b.date));
  const byDate=new Map();archived.forEach(snapshot=>byDate.set(snapshot.date,snapshot));
  snaps=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
  papers=Array.isArray(list)?list.filter(p=>p.doi):[];
  papers.forEach(p=>{const opt=document.createElement('option');opt.value=p.doi.toLowerCase();opt.textContent=p.year+' · '+p.title;$('impact-paper').append(opt)});
  ready=true;renderKpis();renderPapersChart();renderTable();makePaperTableSortable();
  monthlyPromise.then(monthlyResult=>{
   try{if(monthlyResult&&globalThis.ImpactHistorical){historical=globalThis.ImpactHistorical.prepare(monthlyResult,papers.map(p=>p.doi));
    const month=$('impact-history-month');if(month){month.replaceChildren();for(const value of historical.months.slice().reverse()){const option=document.createElement('option');option.value=value;option.textContent=observationLabel({date:value+'-01',datePrecision:'month'});month.append(option);}month.value=historical.months.at(-1)||'';month.disabled=!historical.months.length;}
    renderCitationChanges();renderPapersChart();renderTable();}else{const month=$('impact-history-month');if(month?.options?.length)month.options[0].textContent='Historical data unavailable';}}
   catch(error){const month=$('impact-history-month');if(month?.options?.length)month.options[0].textContent='Historical data unavailable';console.warn('Optional workbook history could not be read',error)}
  });
 }catch(error){
  $('impact-status').textContent='Unable to read history files. Check GitHub Pages deployment.';
  $('impact-plot-empty').textContent='History unavailable.';
  console.error(error);
 }
}
['impact-frequency','impact-paper'].forEach(id=>$(id).addEventListener('change',renderPapersChart));
$('impact-history-month')?.addEventListener('change',renderTable);
document.querySelectorAll('#impact-provider-switches input').forEach(el=>el.addEventListener('change',renderPapersChart));
$('impact-download-papers').addEventListener('click',()=>{if(ready)downloadPapers()});
$('impact-download-profile').addEventListener('click',()=>{if(ready)downloadProfiles()});
loadRecentCitations();
init();
})();

