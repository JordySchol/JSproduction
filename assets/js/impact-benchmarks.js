(function(root){
'use strict';
const COHORTS=[
 ['global','All indexed authors'],['debut2017','2017 debut cohort'],
 ['field',"Research topic cohort"],['field2017',"2017 debut + research topics"],
 ['coauthors',"Co-author network"],['citers',"Citing-author network"]
];
const METRICS=[['citations','Total citations'],['annual_citations','Citations in last complete year'],
 ['h_index','H-index'],['i10_index','i10-index'],['works','Indexed works'],['citations_per_work','Citations per indexed work']];
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const fmt=v=>finite(v)?v.toLocaleString('en-US',{maximumFractionDigits:2}):'N/A';
const pct=v=>finite(v)?v.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})+'%':'N/A';
const method=r=>r?.method==='population'?'Index population':r?.method==='network'?'Retrieved network':'Sample estimate';
function valid(r){return r&&finite(r.percentile)&&r.percentile<=100&&Number.isInteger(r.n)&&r.n>0&&[r.below,r.equal,r.above].every(v=>Number.isInteger(v)&&v>=0)&&r.below+r.equal+r.above===r.n&&Math.abs(r.percentile-100*(r.below+r.equal/2)/r.n)<=.00051}
function rankLabel(r){return r?pct(r.percentile):'N/A'}
function getMeasurement(snapshot,cohort,metric){if(['debut2017','field2017'].includes(cohort)&&(snapshot?.methodology_version||0)<2)return null;const r=snapshot?.cohorts?.[cohort]?.metrics?.[metric];return valid(r)?r:null}
function history(data,cohort,metric){
 const ordered=(data?.snapshots||[]).filter(s=>/^\d{4}-(0[1-9]|1[0-2])$/.test(s.month)).sort((a,b)=>a.month.localeCompare(b.month));
 if(!ordered.length)return [];
 const indexed=new Map(ordered.map(s=>[s.month,s])), result=[];
 const first=ordered[0].month.split('-').map(Number), last=ordered.at(-1).month.split('-').map(Number);
 const monthIndex=(y,m)=>y*12+m-1;
 for(let i=monthIndex(...first);i<=monthIndex(...last)&&result.length<600;i++){
  const month=Math.floor(i/12)+'-'+String(i%12+1).padStart(2,'0'),s=indexed.get(month),r=getMeasurement(s,cohort,metric);
  result.push({month,value:r?.percentile??null,method:r?(r.method+':v'+(s?.methodology_version||1)):null,annualYear:s?.annual_year,n:r?.n??null});
 }
 return result;
}
function monthLabel(s){const [y,m]=s.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('en-US',{month:'short',year:'numeric'});}
const svgNS='http://www.w3.org/2000/svg';
function svgEl(doc,tag,attrs,text){const el=doc.createElementNS(svgNS,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,String(v)));if(text!==undefined)el.textContent=text;return el}
function chart(doc,svg,rows,metric){
 globalThis.ImpactReveal?.cancel('bench-line');
 svg.replaceChildren();const W=620,H=260,L=76,R=18,T=16,B=38;
 svg.append(svgEl(doc,'text',{x:14,y:119,transform:'rotate(-90 14 119)','text-anchor':'middle',fill:'#9bb6c2','font-size':12},'Percentile (%)'));
 const x=i=>L+(W-L-R)*(rows.length===1?.5:i/Math.max(1,rows.length-1));
 const y=v=>T+(H-T-B)*(1-v/100);
 for(const v of [0,25,50,75,100]){
  svg.append(svgEl(doc,'line',{x1:L,x2:W-R,y1:y(v),y2:y(v),stroke:'#294854','stroke-width':1}),
   svgEl(doc,'text',{x:L-7,y:y(v)+4,'text-anchor':'end',fill:'#9bb6c2','font-size':12},pct(v)));
 }
 let previous=null;
 rows.forEach((r,i)=>{
  if(r.value!==null){
   if(previous&&previous.method===r.method&&(metric!=='annual_citations'||previous.annualYear===r.annualYear)){
    svg.append(svgEl(doc,'line',{x1:x(previous.i),y1:y(previous.value),x2:x(i),y2:y(r.value),stroke:'#70ded5','stroke-width':3,'stroke-linecap':'round','data-impact-segment':''}))
   }
   const circle=svgEl(doc,'circle',{cx:x(i),cy:y(r.value),r:5,fill:'#bba6f6',stroke:'#102b3b','stroke-width':1.5});
   circle.append(svgEl(doc,'title',{},monthLabel(r.month)+': '+pct(r.value)+' · '+fmt(r.n)+' peers · '+r.method));svg.append(circle);
   previous={...r,i};
  }else previous=null;
  if(i===0||i===rows.length-1||i===Math.floor((rows.length-1)/2)){
   svg.append(svgEl(doc,'text',{x:x(i),y:H-8,'text-anchor':i===0&&rows.length>1?'start':i===rows.length-1&&rows.length>1?'end':'middle',fill:'#9bb6c2','font-size':12},monthLabel(r.month)))
  }
 })
 globalThis.ImpactReveal?.register(svg,'bench-line','line');
}
function mount(doc,data){
 const by=id=>doc.getElementById(id);const snapshots=(data.snapshots||[]).filter(s=>s&&/^\d{4}-\d{2}$/.test(s.month)).sort((a,b)=>a.month.localeCompare(b.month));
 if(!snapshots.length){by('bench-status').textContent='Awaiting OpenAlex benchmarks.';return}
 const latest=snapshots.at(-1),metricPicker=by('bench-metric'),cohortPicker=by('bench-cohort');
 const topics=(latest.topics||[]).map(t=>t.name).join(' · ');
 by('bench-topics').textContent=topics?'Research topics: '+topics:'Research topic classification unavailable.';
 by('bench-status').textContent='Updated: '+monthLabel(latest.month)+' · OpenAlex · Weekly updates';
 for(const picker of [metricPicker,cohortPicker])picker.disabled=false;
 const update=()=>{
  const m=metricPicker.value,c=cohortPicker.value,group=latest.cohorts?.[c],r=getMeasurement(latest,c,m);
  const rows=history(data,c,m);
  by('bench-target').textContent=fmt(latest.target?.[m]);
  by('bench-metric-label').textContent=METRICS.find(v=>v[0]===m)?.[1]+(m==='annual_citations'?' ('+latest.annual_year+')':'');
  by('bench-rank').textContent=rankLabel(r);
  by('bench-method').textContent=r?method(r)+' · '+fmt(r.n)+' peers':'Insufficient comparable records';
  by('bench-peer-note').textContent=[group?.source_status==='verified year bins; conditional sample'?'Verified publication-year records; conditional sample, not a census':group?.source_status&&group.source_status!=='complete'?group.source_status:'',r?.method==='sample'&&r.n<1000?'Extreme percentiles are sensitive to a few peers.':'',r?.method==='sample'&&r.percentile===100?'No sampled peer ranked higher; this is not a population maximum.':''].filter(Boolean).join(' · ');
  const ring=by('bench-ring');globalThis.ImpactReveal?.cancel('bench-ring');if(r){
   const a=100*r.below/r.n,b=a+100*r.equal/r.n;
   ring.style.background='conic-gradient(#65d9cf 0 '+a+'%, #bba6f6 '+a+'% '+b+'%, #345367 '+b+'% 100%)';
   ring.setAttribute('aria-label',pct(a)+' below, '+pct(100*r.equal/r.n)+' tied, '+pct(100*r.above/r.n)+' above');
   globalThis.ImpactReveal?.register(ring,'bench-ring','donut');
  }else{ring.style.background='#345367';ring.setAttribute('aria-label','Rank unavailable')}
  by('bench-below').textContent=r?pct(100*r.below/r.n):'N/A';
  by('bench-equal').textContent=r?pct(100*r.equal/r.n):'N/A';
  by('bench-above').textContent=r?pct(100*r.above/r.n):'N/A';
  const count=rows.filter(v=>v.value!==null).length;
  by('bench-chart-note').textContent=count===0?'No comparable observations yet.':count===1?'First observation.':'Gaps indicate missing or incomparable data.';
  chart(doc,by('bench-line'),rows,m);
  const tbody=by('bench-rows');tbody.replaceChildren();
  for(const [id,label] of COHORTS){
   const x=getMeasurement(latest,id,m),g=latest.cohorts?.[id];const tr=doc.createElement('tr');
   if(id===c)tr.className='bench-selected';
   const cells=[label,rankLabel(x),fmt(x?.median),fmt(x?.mean),fmt(x?.n),x?method(x):'Unavailable'];
   cells.forEach((v,i)=>{const td=doc.createElement('td');td.textContent=v;if(i===0)td.scope='row';if(i>=1&&i<=4)td.className='ia-numeric';tr.append(td)});
   if(x?.summary_n&&x?.summary_n!==x.n)tr.lastElementChild.textContent+=' · mean/median sample n='+fmt(x.summary_n);
   if(g?.source_status&&g.source_status!=='complete')tr.lastElementChild.textContent+=' · '+g.source_status+' source';
   tbody.append(tr);
  }
 };
 cohortPicker.addEventListener('change',update);metricPicker.addEventListener('change',update);update();
}
async function init(doc){
 if(!doc.getElementById('bench-status'))return;
 try{const response=await root.fetch('impact-data/benchmarks.json',{cache:'no-cache'});if(!response.ok)throw Error();const data=await response.json();if(data.schema_version!==1)throw Error();mount(doc,data)}
 catch{doc.getElementById('bench-status').textContent='Awaiting an available monthly benchmark snapshot. Existing publication metrics are unaffected.'}
}
if(typeof module==='object'&&module.exports)module.exports={valid,getMeasurement,history,monthLabel,rankLabel};
if(root.document)init(root.document);
})(typeof window!=='undefined'?window:globalThis);
