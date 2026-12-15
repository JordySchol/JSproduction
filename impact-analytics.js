(() => {
'use strict';
const el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=String(text);return x};
const fmt=n=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:2}):'Not available';
const add=(p,...c)=>{p.append(...c);return p};
const section=(name,sub)=>{const s=el('section','impact-card impact-analytics-card');add(s,el('span','impact-overline',name),el('h2','',sub));return s};
const note=(text)=>el('p','impact-hint',text);
const link=(name,url)=>{const a=el('a','',name);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a};
const barList=(parent,rows,total=1)=>{const root=el('div','impact-bars');rows.forEach(([name,n,detail])=>{const entry=el('div','impact-bar-row');add(entry,el('span','',name),el('strong','',fmt(n)));const track=el('div','impact-bar-track'),bar=el('div','impact-bar-fill');bar.style.width=Math.min(100,100*n/Math.max(1,total))+'%';track.append(bar);entry.append(track);if(detail)entry.append(note(detail));root.append(entry)});parent.append(root)};
const cards=(parent,rows)=>{const wrap=el('div','impact-mini-grid');rows.forEach(([label,value,foot])=>{const c=el('div','impact-mini');add(c,el('span','',label),el('strong','',value),el('small','',foot||''));wrap.append(c)});parent.append(wrap)};
const table=(parent,heads,rows)=>{const box=el('div','impact-table-scroll'),t=el('table','impact-table'),thead=el('thead'),tr=el('tr');heads.forEach(h=>tr.append(el('th','',h)));thead.append(tr);const body=el('tbody');rows.forEach(row=>{const r=el('tr');row.forEach(v=>{const cell=el('td');cell.textContent=String(v??'');r.append(cell)});body.append(r)});t.append(thead,body);box.append(t);parent.append(box)};
const centroids={US:[-99,39],CA:[-106,56],GB:[-2,54],NL:[5,52],DE:[10,51],FR:[2,47],IT:[12,42],ES:[-4,40],PT:[-8,39],BE:[4,51],CH:[8,47],SE:[15,62],NO:[9,61],DK:[10,56],FI:[26,64],PL:[19,52],AT:[14,47],IE:[-8,53],GR:[23,39],TR:[35,39],IL:[35,31],SA:[45,24],AE:[54,24],IN:[79,22],CN:[104,35],JP:[138,37],KR:[128,36],TW:[121,24],SG:[104,1],AU:[134,-25],NZ:[172,-41],BR:[-52,-12],MX:[-102,24],AR:[-64,-35],CL:[-71,-33],ZA:[25,-29],EG:[30,27],NG:[8,9],KE:[38,0],RU:[95,60],TH:[101,15],MY:[102,4],ID:[118,-2],PK:[69,30],BD:[90,24],CZ:[15,50],HU:[19,47],RO:[25,46],HR:[16,45]};
const mapPreview=(parent,countries)=>{const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 780 390');svg.setAttribute('role','img');svg.setAttribute('aria-label','Geographic distribution of sampled citing-paper affiliations');svg.classList.add('impact-world-map');const ns='http://www.w3.org/2000/svg';const node=(tag,attrs)=>{const x=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>x.setAttribute(k,String(v)));return x};for(let i=0;i<=12;i++)svg.append(node('line',{x1:i*65,y1:0,x2:i*65,y2:390,stroke:'#31566a','stroke-opacity':'.45'}));for(let i=0;i<=6;i++)svg.append(node('line',{x1:0,y1:i*65,x2:780,y2:i*65,stroke:'#31566a','stroke-opacity':'.45'}));const max=Math.max(1,...countries.map(x=>x.works));for(const c of countries){const loc=centroids[c.code];if(!loc)continue;const x=(loc[0]+180)/360*780,y=(90-loc[1])/180*390;const circle=node('circle',{cx:x,cy:y,r:5+18*Math.sqrt(c.works/max),fill:'#5de0d1','fill-opacity':'.25',stroke:'#7ee9df','stroke-width':'1.5'});const title=node('title',{});title.textContent=c.code+': '+c.works+' sampled citing works';circle.append(title);svg.append(circle);const label=node('text',{x:x+9,y:y-8,fill:'#d6f8f2','font-size':'11'});label.textContent=c.code;svg.append(label)}parent.append(svg);};
const networkPreview=(parent,collaborators)=>{const people=[...collaborators.values()].sort((a,b)=>b.works-a.works).slice(0,14);if(!people.length)return;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 780 340');svg.setAttribute('role','img');svg.setAttribute('aria-label','Star network of most frequent co-authors sharing publications with Jordy Schol');svg.classList.add('impact-world-map');const ns='http://www.w3.org/2000/svg';const point=(t,attrs,text)=>{const n=document.createElementNS(ns,t);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));if(text!==undefined)n.textContent=text;svg.append(n)};people.forEach((p,i)=>{const angle=2*Math.PI*i/people.length-Math.PI/2,x=390+255*Math.cos(angle),y=168+125*Math.sin(angle);point('line',{x1:390,y1:168,x2:x,y2:y,stroke:'#62bdb8','stroke-opacity':'.35','stroke-width':Math.max(1,p.works/2)});point('circle',{cx:x,cy:y,r:Math.min(17,6+p.works),fill:'#72dcd1'});point('text',{x,y:y+(y>170?29:-15),'text-anchor':'middle',fill:'#def5f4','font-size':'10'},p.name||'Unknown')});point('circle',{cx:390,cy:168,r:30,fill:'#2b8f96',stroke:'#91f3e2','stroke-width':2});point('text',{x:390,y:172,'text-anchor':'middle',fill:'#fff','font-size':12},'Jordy');parent.append(svg)};
const sum=arr=>arr.reduce((a,b)=>a+b,0);
const nums=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const d=new Date(),nowYear=d.getUTCFullYear();
async function load(){
const root=document.getElementById('impact-extended');if(!root)return;
try{
 const [a,h,publicationList]=await Promise.all(['impact-data/analytics.json','impact-data/history.json','publications.json'].map(async file=>{const r=await fetch(file+'?v='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error(file+' is not available');return r.json()}));
 root.replaceChildren();
 const items=Object.entries(a.publication_metadata||{}).map(([doi,p])=>({...p,doi})),shots=(h.snapshots||[]).slice().sort((x,y)=>x.date.localeCompare(y.date));
 const latest=shots.at(-1)||{},old=shots.at(-2);
 const citations=x=>Object.values(x?.papers||{}).map(p=>p.openalex_citations).filter(nums);
 const current=sum(citations(latest)),prior=old?sum(citations(old)):null;
 const complete=items.length,curated=publicationList.filter(p=>p.doi).length;
 const yearMap=new Map(),kinds=new Map(),tagMap=new Map(),authorMap=new Map(),colab=new Map(),institutions=new Map(),age=new Map();
 for(const p of items){yearMap.set(p.year,(yearMap.get(p.year)||0)+1);kinds.set(p.type||'Unknown',(kinds.get(p.type||'Unknown')||0)+1);authorMap.set(p.authorship_position,(authorMap.get(p.authorship_position)||0)+1);
 const cv=nums(p.openalex_citations)?p.openalex_citations:0;const ageKey=Math.max(0,nowYear-Number(p.year));if(!age.has(ageKey))age.set(ageKey,[]);age.get(ageKey).push(cv);
 for(const tag of p.topics||[]){if(!tagMap.has(tag))tagMap.set(tag,{papers:0,citations:0});const t=tagMap.get(tag);t.papers++;t.citations+=cv}
 for(const person of p.collaborators||[]){const key=person.id||person.name;if(!key)continue;const v=colab.get(key)||{name:person.name,works:0};v.works++;colab.set(key,v);for(const ins of person.institutions||[]){if(!ins.id)continue;const z=institutions.get(ins.id)||{name:ins.name,country:ins.country,works:0};z.works++;institutions.set(ins.id,z)}}}
 const badge=el('div','impact-analytics-provenance','Observed: current provider readings and dated weekly snapshots  ·  Retrospective: OpenAlex annual citation counts reconstructed from its present index  ·  Sample: incomplete citing-publication network');
 root.append(badge);
 let s=section('06 / CITATION VELOCITY','Citation growth and velocity');
 const delta=prior===null?null:current-prior;
 cards(s,[['Latest OpenAlex total',fmt(current),'Current DOI collection'],['Change since previous snapshot',fmt(delta),old?old.date+' to '+latest.date:'Second snapshot required'],['Annualized recent change',old&&latest.date!==old.date?fmt(delta*365/Math.max(1,(Date.parse(latest.date)-Date.parse(old.date))/86400000)):'Not available','Extrapolation of observed change, not a forecast']]);
 s.append(note('Citation growth is calculated from collection snapshots. Annualized velocity requires two dates and is an extrapolation, not a direct annual measurement.'));root.append(s);
 s=section('07 / PUBLICATION OUTPUT','Publication volume and research types');
 cards(s,[['Indexed DOI papers',fmt(complete),complete+'/'+curated+' OpenAlex records matched'],['Open access',fmt(items.filter(p=>p.open_access===true).length),'Currently marked OA by OpenAlex'],['Publication types',fmt(kinds.size),'Provider classifications']]);
 barList(s,[...yearMap].sort((a,b)=>b[0]-a[0]).map(([year,n])=>[String(year),n]),Math.max(...yearMap.values(),1));
 table(s,['OpenAlex type','Papers'],[...kinds].sort((a,b)=>b[1]-a[1]));root.append(s);
 s=section('08 / BIBLIOMETRIC INDICES','H-index, i10-index and milestones');
 const values=items.map(p=>p.openalex_citations).filter(nums).sort((a,b)=>b-a);
 const hi=values.filter((n,i)=>n>=i+1).length,i10=values.filter(n=>n>=10).length;
 cards(s,[['Collection h-index',fmt(hi),'Calculated from matched curated papers'],['Collection i10-index',fmt(i10),'Papers with at least 10 OpenAlex citations'],['100+ citation papers',fmt(values.filter(v=>v>=100).length),'Current measurement']]);
 const milestoneRows=[];
 const milestones=[500,1000,1500,2000,2500,3000];
 for(const m of milestones){const first=shots.find(x=>sum(citations(x))>=m);if(first)milestoneRows.push(['Collection '+m+' citations',first.date,'First observed, not necessarily first reached'])}
 for(const m of [10,15,20,25,30]){const first=shots.find(x=>{const v=Object.values(x.papers||{}).map(p=>p.openalex_citations).filter(nums).sort((a,b)=>b-a);return v.filter((n,i)=>n>=i+1).length>=m});if(first)milestoneRows.push(['Collection h-index '+m,first.date,'First observed'])}
 if(milestoneRows.length)table(s,['Milestone','First observed','Evidence'],milestoneRows);else s.append(note('Milestone dates will populate when observed thresholds can be supported by dated snapshots. Historical achievement dates are not invented.'));
 root.append(s);
 s=section('09 / NORMALIZED IMPACT','Field-weighted impact and top-cited rankings');
 const fw=items.filter(p=>nums(p.fwci));cards(s,[['Mean available FWCI',fw.length?fmt(sum(fw.map(p=>p.fwci))/fw.length):'Unavailable',fw.length+' papers with field-normalized data'],['Top 10% by field/year',fmt(items.filter(p=>p.citation_normalized_percentile?.is_in_top_10_percent===true).length),'OpenAlex percentile flag; coverage depends on provider']]);
 s.append(note('FWCI and percentile flags are OpenAlex field/year-normalized estimates. The separate ranking below uses absolute citations, not a normalized percentile.'));
 table(s,['Publication','Year','Citations','FWCI'],items.slice().sort((x,y)=>(y.openalex_citations||0)-(x.openalex_citations||0)).slice(0,10).map(p=>[p.title,p.year,fmt(p.openalex_citations),fmt(p.fwci)]));root.append(s);
 s=section('10 / PAPER AGING','Citation impact by publication age');
 barList(s,[...age].sort((a,b)=>a[0]-b[0]).map(([years,counts])=>[years+' years old',Math.round(sum(counts)/counts.length*100)/100,counts.length+' papers · mean citations per paper']),Math.max(1,...[...age.values()].map(c=>sum(c)/c.length)));
 s.append(note('This cross-sectional age comparison reflects current cumulative citations for papers of different ages, not longitudinal trajectories.'));root.append(s);
 s=section('11 / INTERNATIONAL REACH','Countries and institutions citing this research');
 const sample=a.citing_sample||{},country=sample.countries||[],inst=sample.institutions||[];
 cards(s,[['Sampled citing publications',fmt(sample.unique_works),'Deduplicated works'],['Sampled citation links',fmt(sample.citation_links),'One citing work may cite multiple papers'],['Countries represented',fmt(country.length),'Country based on citing author affiliations']]);
 if(country.length){mapPreview(s,country);barList(s,country.slice(0,15).map(x=>[x.code,x.works]),country[0].works)}else s.append(note('Citing-country data are unavailable until a successful enrichment run.'));
 table(s,['Citing institution','Sampled works'],inst.slice(0,12).map(x=>[x.name,x.works]));
 s.append(note('These geographic and institutional counts use a limited recent-citing-work sample. Multi-country papers can count in multiple countries. They are not a global census.'));root.append(s);
 s=section('12 / COLLABORATION NETWORK','Co-authors and institutions');
 networkPreview(s,colab);
 cards(s,[['Distinct co-authors',fmt(colab.size),'Within matched DOI collection'],['Distinct institutions',fmt(institutions.size),'Co-author affiliation metadata'],['Indexed papers',fmt(complete),'Network scope']]);
 table(s,['Frequent co-author','Shared papers'],[...colab.values()].sort((a,b)=>b.works-a.works).slice(0,15).map(p=>[p.name,p.works]));
 s.append(note('Institution counts refer to indexed author affiliations and may be incomplete or historically updated.'));root.append(s);
 s=section('13 / CITING RESEARCHERS','Researchers most frequently citing this work');
 table(s,['Author of citing work','Sampled citing papers'],(sample.authors||[]).slice(0,20).map(x=>[x.name,x.works]));
 s.append(note('Distinct citing publications are counted once per author. This is a recent-work sample, not an exhaustive author ranking or independent-citation analysis.'));root.append(s);
 s=section('14 / AUTHORSHIP','First-author and co-author trends');
 const positionCounts=[...authorMap].map(([k,v])=>[k==='middle'?'Co-author (middle)':k==='first'?'First author':k==='last'?'Last author':'Not resolved',v]);
 barList(s,positionCounts,Math.max(...authorMap.values(),1));
 const byYear=new Map();items.forEach(p=>{if(!byYear.has(p.year))byYear.set(p.year,{first:0,other:0});const v=byYear.get(p.year);v[p.authorship_position==='first'?'first':'other']++});
 table(s,['Publication year','First author','Other / unresolved'],[...byYear].sort((a,b)=>b[0]-a[0]).map(([y,v])=>[y,v.first,v.other]));
 s.append(note('Authorship positions are matched by ORCID or exact author name. Unresolved matches are not classified as co-author impact.'));root.append(s);
 s=section('15 / TOPIC PORTFOLIOS','Research topic impact comparison');
 const tags=[...tagMap].map(([k,v])=>({name:k,...v})).sort((a,b)=>b.citations-a.citations);
 table(s,['Curated topic tag','Papers','OpenAlex citations','Mean citations'],tags.map(t=>[t.name,t.papers,t.citations,fmt(t.citations/t.papers)]));
 s.append(note('Topic tags overlap: the same paper may contribute to several research portfolios. Values should not be summed across topics.'));root.append(s);
 s=section('16 / CITATION HEATMAP','Publication impact across calendar years');
 const annual=items.map(p=>({title:p.title,doi:p.doi,years:Object.fromEntries((p.counts_by_year||[]).map(y=>[y.year,y.cited_by_count]))}));
 const years=[...new Set(annual.flatMap(p=>Object.keys(p.years).map(Number)))].sort((a,b)=>a-b);
 if(years.length){const wrap=el('div','impact-heatmap-scroll'),t=el('table','impact-heatmap');const tr=el('tr');add(tr,el('th','','Publication'));years.forEach(y=>tr.append(el('th','',y)));t.append(tr);const max=Math.max(1,...annual.flatMap(p=>Object.values(p.years)));annual.sort((a,b)=>sum(Object.values(b.years))-sum(Object.values(a.years))).forEach(p=>{const row=el('tr');const title=el('td','',p.title);row.append(title);years.forEach(y=>{const val=p.years[y];const cell=el('td','',val===undefined?'':val);if(nums(val))cell.style.background='rgba(94,222,201,'+(0.08+0.82*val/max)+')';cell.title=p.title+' · '+y+': '+(val===undefined?'not supplied':val);row.append(cell)});t.append(row)});wrap.append(t);s.append(wrap)}else s.append(note('OpenAlex yearly citation counts are not currently available.'));
 s.append(note('Retrospective annual counts are attributed to citing-publication years using the current OpenAlex index. They are not historical snapshots of what was known in each year. Blank means unavailable, not zero.'));root.append(s);
 s=section('17 / PUBLIC ATTENTION','Altmetric growth and public reach');
 const alts=shots.map(snapshot=>({date:snapshot.date,values:Object.values(snapshot.papers||{}).map(p=>p.altmetric_score).filter(nums)}));
 const lastAlt=alts.at(-1),prevAlt=alts.at(-2);
 cards(s,[['Latest total Altmetric score',lastAlt?.values.length?fmt(sum(lastAlt.values)):'Unavailable',(lastAlt?.values.length||0)+' papers reported'],['Change since prior collection',lastAlt?.values.length&&prevAlt?.values.length?fmt(sum(lastAlt.values)-sum(prevAlt.values)):'Unavailable','Scores can change both upward and downward'],['Public mention breakdown','Not available','Requires provider-authorized mention-level metadata']]);
 s.append(note('Altmetric scores are attention measures, not citation counts. Missing API values remain unavailable, never zero.'));root.append(s);
 root.append(note('Coverage: '+complete+'/'+curated+' DOI publications matched to OpenAlex. Updated '+(a.collected_at||'unknown date')+'. Observed historical snapshot counts are stored separately from present-day retrospective OpenAlex annual statistics.'));
}catch(e){root.replaceChildren(note('Extended bibliometrics will appear after the first successful weekly analytics collection. Existing verified citation graphs remain available.'));console.warn(e)}
}
load();
})();