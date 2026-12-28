/* Citation details use detected OpenAlex reference edges, not publication-date guesses. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.ImpactCitationDetails=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 const DAY=86400000;
 const parse=date=>Date.parse(date+'T00:00:00Z');
 const iso=t=>new Date(t).toISOString().slice(0,10);
 const monday=t=>t-((new Date(t).getUTCDay()+6)%7)*DAY;
 function summarize(snapshots, date, frequency, doi='all'){
  const finish=parse(date);
  if(!Number.isFinite(finish)||!['daily','weekly'].includes(frequency))return null;
  const start=frequency==='weekly'?monday(finish):finish;
  const selected=new Map(snapshots.filter(s=>s.date>=iso(start)&&s.date<=date).map(s=>[s.date,s]));
  const papers=new Map();let confirmedDays=0,measuredDays=0,legacyDays=0;
  for(let t=start;t<=finish;t+=DAY){
   const snapshot=selected.get(iso(t));if(!snapshot)continue;
   const meta=snapshot.reference_comparison,refs=snapshot.new_references||{};
   if(meta?.status==='unavailable')continue;
   const legacy=!meta;
   const compared=meta?.compared_dois||[];
   if(!legacy&&doi!=='all'&&!compared.includes(doi))continue;
   // A comparison spanning a preceding period cannot identify new references within this period.
   if(meta?.from_date&&meta.from_date<iso(start-DAY))continue;
   const rows=Object.entries(refs).filter(([key])=>doi==='all'||key===doi);
   if(legacy&&!rows.some(([,values])=>Array.isArray(values)&&values.length))continue;
   measuredDays++;
   if(legacy)legacyDays++;
   else if(meta.from_date===iso(t-DAY)&&(meta.status==='complete'||doi!=='all'))confirmedDays++;
   for(const [cited,items] of rows){
    for(const item of (Array.isArray(items)?items:[])){
     const raw=item.url||item.id||item.title;
     if(!raw)continue;
     const key=String(raw).trim().toLowerCase().replace(/^https?:\/\/(?:www\.)?/,'').replace(/\/$/,'');
     if(!papers.has(key))papers.set(key,{title:item.title||'Untitled publication',url:item.url||'',cited:new Set(),dates:new Set()});
     const paper=papers.get(key);paper.cited.add(cited);paper.dates.add(snapshot.date);
    }
   }
  }
  const list=[...papers.values()].map(p=>({...p,cited:[...p.cited],dates:[...p.dates]})).sort((a,b)=>a.title.localeCompare(b.title));
  const expectedDays=Math.round((finish-start)/DAY)+1;
  return {start:iso(start),end:date,weekEnd:iso(start+6*DAY),frequency,expectedDays,confirmedDays,measuredDays,legacyDays,
   complete:confirmedDays===expectedDays,available:measuredDays>0,papers:list,referenceCount:list.reduce((n,p)=>n+p.cited.length,0)};
 }
 return {summarize};
});
