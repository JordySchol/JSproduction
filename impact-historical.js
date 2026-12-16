/* Optional historical Dimensions citation observations; display only.
   The automated snapshot collector never reads or writes this dataset. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.ImpactHistorical=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const normalize=v=>String(v||'').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').toLowerCase();
 const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
 const isMonth=v=>/^\d{4}-(?:0[1-9]|1[0-2])$/.test(v||'');
 function prepare(data,knownDoiList){
  if(data?.schema_version!==1||!Array.isArray(data.papers))throw Error('Unsupported monthly Dimensions history');
  const known=new Set(knownDoiList.map(normalize)),byDoi=new Map(),months=new Set();
  for(const item of data.papers){
   const doi=normalize(item.doi);
   if(!known.has(doi)||byDoi.has(doi)||!Array.isArray(item.observations))continue;
   const obs=new Map();
   for(const row of item.observations){
    if(!Array.isArray(row)||!isMonth(row[0])||obs.has(row[0])||valid(row[1])===null)continue;
    obs.set(row[0],[row[0],row[1],row[2]===true]);
    months.add(row[0]);
   }
   byDoi.set(doi,obs);
  }
  const sorted=[...months].sort();
  function series(metric,doi='all'){
   if(metric!=='dimensions_citations')return [];
   const selected=doi==='all'?[...byDoi.values()]:[byDoi.get(normalize(doi))].filter(Boolean);
   return sorted.map(month=>{
    const rows=selected.map(obs=>obs.get(month)).filter(Boolean);
    return {date:month+'-01',month,datePrecision:'month',value:rows.length?rows.reduce((sum,row)=>sum+row[1],0):null,
     coverage:rows.length,estimatedCount:rows.filter(row=>row[2]).length,source:'Workbook monthly history'};
   });
  }
  function observation(doi,month){
   const row=byDoi.get(normalize(doi))?.get(month);
   return row?{month:row[0],value:row[1],estimated:row[2]}:null;
  }
  function rows(){
   return [...byDoi].flatMap(([doi,obs])=>[...obs.values()].map(row=>({doi,month:row[0],dimensions_citations:row[1],estimated_dimensions:row[2]})));
  }
  return {series,rows,observation,months:sorted,matchedPapers:byDoi.size};
 }
 return {prepare};
});
