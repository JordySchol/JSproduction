/* A reference-driven, same-origin research constellation. Nodes are papers;
   edges are tag similarities, not citation links. No third-party dependencies. */
(function(){
'use strict';
const TOPICS=[
 {id:'biology',name:'Disc biology & progenitors',short:'Disc biology',color:'#74e6d7'},
 {id:'mechanisms',name:'Degeneration mechanisms',short:'Degeneration',color:'#b9a1ff'},
 {id:'engineering',name:'Biomaterials & engineering',short:'Biomaterials',color:'#71baff'},
 {id:'therapies',name:'Regenerative therapeutics',short:'Therapeutics',color:'#f0c171'},
 {id:'methods',name:'Research methods & standards',short:'Methods & standards',color:'#f293b7'},
 {id:'translation',name:'Clinical translation & outcomes',short:'Clinical translation',color:'#a2df94'},
 {id:'care',name:'Spine care & surgery',short:'Spine care',color:'#ff987a'},
 {id:'other',name:'Other research',short:'Other research',color:'#a5bacb'}
];
const TOPIC_MAP=new Map(TOPICS.map(t=>[t.id,t]));
const BROAD=new Set(['disc degeneration','nucleus pulposus','regenerative medicine','clinical outcomes','preclinical models','clinical trials','cell therapy','systematic reviews','low back pain','pain','award-winning']);
const PROVIDERS={dimensions:'Dimensions',openalex:'OpenAlex'};
const clean=v=>typeof v==='string'?v.trim():'';
const lower=v=>clean(v).toLowerCase();
const normTitle=v=>lower(v).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const format=v=>v===null?'Unavailable':new Intl.NumberFormat('en-US').format(v);
const normDOI=v=>{const d=lower(v).replace(/^https?:\/\/(?:dx\.)?doi\.org\//,'').replace(/^doi:\s*/,'');return /^10\.\d{4,9}\/[^\s?#<>]+$/.test(d)?d:''};
function classify(tags){
 const s=new Set((tags||[]).map(lower));
 const has=(...keys)=>keys.some(k=>s.has(k));
 if(has('reporting standards','research methods','histopathology','scientific communication','scientific integrity','artificial intelligence','health literacy'))return 'methods';
 if(has('extracellular vesicles','cell homing','neural regeneration'))return 'therapies';
 if(has('biomaterials','hyaluronic acid','cryopreservation','tissue engineering','tissue culture','extracellular matrix','cell reprogramming'))return 'engineering';
 if(has('microbiome','oxidative stress','obesity & metabolism','inflammation'))return 'mechanisms';
 if(has('forgotten spine score','patient-reported outcomes','clinical translation','regulatory science'))return 'translation';
 if(has('scoliosis','spinal fusion','surgical technology','surgical complications','spinal surgery','surgical techniques','chemonucleolysis','osteobiologics','radiation exposure'))return 'care';
 if(has('clinical trials','clinical outcomes','clinical commentary','case reports','low back pain'))return 'translation';
 if(has('cell therapy','platelet-rich plasma','regenerative medicine','preclinical models'))return 'therapies';
 if(has('tie2+ progenitors','cell biology','notochord development','cell signaling','cell culture','cell differentiation','growth factors','cell sorting','cell isolation','wnt signaling','rock signaling','nucleus pulposus'))return 'biology';
 if(has('disc herniation'))return 'care';
 return 'other';
}
function buildModel(publications,outputs,history){
 if(!Array.isArray(publications))throw Error('Publication archive is not available.');
 const snapshots=Array.isArray(history?.snapshots)?history.snapshots:[];
 const latest=[...snapshots].filter(s=>s?.papers&&typeof s.papers==='object').sort((a,b)=>String(a.collected_at||a.date||'').localeCompare(String(b.collected_at||b.date||''))).at(-1)||null;
 const measured=new Map(Object.entries(latest?.papers||{}).map(([k,v])=>[normDOI(k),v]));
 const papers=[],seen=new Set(),seenTitles=new Set();
 function record(raw,inPress=false){
   if(!raw||!clean(raw.title))return;
   const doi=normDOI(raw.doi)||normDOI(raw.url);
   const title=clean(raw.title),titleKey=normTitle(title);
   const manuscript=clean(raw.manuscript).toLowerCase();
   if(seenTitles.has(titleKey)||(doi&&seen.has(doi)))return;
   const year=Number(raw.year);if(!Number.isInteger(year)||year<1900||year>2200)return;
   const tags=Array.isArray(raw.tags)?[...new Map(raw.tags.filter(t=>typeof t==='string'&&t.trim()).map(t=>[lower(t),t.trim()])).values()]:[];
   const id=doi||'inpress:'+ (manuscript||titleKey);
   const rec=doi?measured.get(doi):null;
   papers.push({id,doi,title,year,tags,topic:classify(tags),journal:clean(raw.journal)||clean(raw.abbreviation)||'Journal article',
     contribution:clean(raw.contribution),inPress,manuscript,notes:clean(raw.note),
     citations:{dimensions:inPress?null:number(rec?.dimensions_citations),openalex:inPress?null:number(rec?.openalex_citations)}});
   if(doi)seen.add(doi);seenTitles.add(titleKey);
 }
 publications.forEach(p=>record(p,false));
 if(Array.isArray(outputs?.inPress))outputs.inPress.forEach(p=>record(p,true));
 papers.sort((a,b)=>b.year-a.year||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
 const years=papers.map(p=>p.year),groups=TOPICS.filter(t=>papers.some(p=>p.topic===t.id));
 return {papers,latest:latest?.date||null,groups,minYear:years.length?Math.min(...years):new Date().getFullYear(),maxYear:years.length?Math.max(...years):new Date().getFullYear(),published:papers.filter(p=>!p.inPress).length,inPress:papers.filter(p=>p.inPress).length};
}
function coverage(model,provider){
 const values=model.papers.filter(p=>!p.inPress&&p.citations[provider]!==null).map(p=>p.citations[provider]);
 return {count:values.length,total:values.reduce((a,b)=>a+b,0),tracked:model.published};
}
function makeRelations(papers){
 const docs=papers.map(p=>new Set(p.tags.map(lower).filter(t=>t!=='award-winning'))),freq=new Map();
 for(const doc of docs)for(const t of doc)freq.set(t,(freq.get(t)||0)+1);
 const weight=t=>BROAD.has(t)?.25:1+Math.log((papers.length+1)/((freq.get(t)||1)+1));
 const norms=docs.map(s=>[...s].reduce((a,t)=>a+weight(t),0));
 const relation=new Map(papers.map(p=>[p.id,[]]));
 for(let i=0;i<papers.length;i++)for(let j=i+1;j<papers.length;j++){
   const shared=[...docs[i]].filter(t=>docs[j].has(t));
   if(!shared.length||!shared.some(t=>!BROAD.has(t)))continue;
   const score=shared.reduce((a,t)=>a+weight(t),0)/Math.sqrt(norms[i]*norms[j]||1);
   if(score<.12)continue;
   const tags=shared.sort((a,b)=>weight(b)-weight(a)).map(t=>papers[i].tags.find(x=>lower(x)===t)||t);
   relation.get(papers[i].id).push({id:papers[j].id,score,tags});
   relation.get(papers[j].id).push({id:papers[i].id,score,tags});
 }
 for(const arr of relation.values())arr.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
 const edges=new Map();
 for(const [id,arr] of relation)for(const link of arr.slice(0,3)){
   const key=[id,link.id].sort().join('|');
   if(!edges.has(key))edges.set(key,{a:id,b:link.id,score:link.score,tags:link.tags});
 }
 return {relation,edges:[...edges.values()]};
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function radius(p,provider,max,compact=false){
 const basis=compact?4.5:6.5,extra=compact?11:16;
 if(provider==='equal')return basis+extra*.39;
 const n=p.citations[provider];
 if(n===null)return basis+1;
 return basis+extra*Math.sqrt(n/Math.max(1,max));
}
function layout(model,provider='dimensions',compact=false){
 const width=compact?480:1120,height=compact?800:760;
 const max=Math.max(1,...model.papers.map(p=>p.citations[provider]||0));
 const groups=model.groups,rows=[];
 if(compact){for(let i=0;i<groups.length;i+=2)rows.push(groups.slice(i,i+2));}
 else if(groups.length<=3)rows.push(groups);
 else if(groups.length<=6){rows.push(groups.slice(0,Math.ceil(groups.length/2)),groups.slice(Math.ceil(groups.length/2)));}
 else{rows.push(groups.slice(0,3),groups.slice(3,5),groups.slice(5));}
 const rowH=(height-52)/Math.max(1,rows.length),positions=new Map(),clusters=[];
 const constellationCenters={biology:[.20,.21],mechanisms:[.52,.16],engineering:[.82,.22],therapies:[.51,.49],methods:[.82,.56],translation:[.63,.80],care:[.22,.69]};
 const radial=!compact&&groups.length===7&&!groups.some(t=>t.id==='other');
 rows.forEach((row,ri)=>{
   const cellW=(width-34)/row.length;
   row.forEach((topic,ci)=>{
     const anchor=radial?constellationCenters[topic.id]:null;
     const cx=anchor?anchor[0]*width:17+cellW*(ci+.5),cy=anchor?anchor[1]*height:34+rowH*(ri+.57);
     const list=model.papers.filter(p=>p.topic===topic.id).sort((a,b)=>(b.citations[provider]??-1)-(a.citations[provider]??-1)||b.year-a.year||a.id.localeCompare(b.id));
     const placed=[];
     const gap=compact?6.8:15;
     for(let i=0;i<list.length;i++){
       const p=list[i],r=radius(p,provider,max,compact);let point=null;
       if(!placed.length)point={x:0,y:0};
       else for(let k=0;k<20000;k++){
         const angle=k*2.3999632297+i*.57,d=(compact?3.25:4.75)*Math.sqrt(k+1);
         const x=Math.cos(angle)*d,y=Math.sin(angle)*d*.91;
         if(placed.every(q=>Math.hypot(q.x-x,q.y-y)>=q.r+r+gap)){point={x,y};break;}
       }
       if(!point)point={x:(i%9)*gap*3,y:Math.floor(i/9)*gap*3};
       placed.push({paper:p,r,...point});
     }
     const maxX=Math.max(1,...placed.map(q=>Math.abs(q.x)+q.r+5)),maxY=Math.max(1,...placed.map(q=>Math.abs(q.y)+q.r+5));
     const factor=Math.min(1,(cellW*.42)/maxX,(rowH*.32)/maxY);
     let top=cy,bottom=cy,extent=12;
     for(const q of placed){
       const r=q.r*factor,x=cx+q.x*factor,y=cy+q.y*factor;
       positions.set(q.paper.id,{x,y,r});
       top=Math.min(top,y-r);bottom=Math.max(bottom,y+r);extent=Math.max(extent,Math.hypot(q.x*factor,q.y*factor)+r);
     }
     clusters.push({topic,cx,cy,extent,top,bottom,labelY:Math.max(radial?30:27+ri*rowH,top-(compact?10:14)),count:placed.length});
   });
 });
 return {width,height,positions,clusters,compact};
}
function filterPapers(model,{query='',topic='all',year=model.maxYear}={}){
 const terms=lower(query).split(/\s+/).filter(Boolean);
 return model.papers.filter(p=>{
  if(p.year>year||(topic!=='all'&&p.topic!==topic))return false;
  const text=[p.title,p.journal,p.doi,p.year,p.inPress?'in press':'published',p.contribution,TOPIC_MAP.get(p.topic)?.name,...p.tags].join(' ').toLowerCase();
  return terms.every(term=>text.includes(term));
 });
}
function publicationURL(p){return p.doi?'https://doi.org/'+p.doi:null}
function archiveURL(p){
 if(p.doi)return 'publications.html#pub-'+p.doi.replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
 if(p.manuscript&&/^[a-z0-9-]+$/.test(p.manuscript))return 'publications.html#pub-'+p.manuscript;
 return 'publications.html#journals';
}
if(typeof module!=='undefined')module.exports={TOPICS,classify,buildModel,coverage,makeRelations,layout,filterPapers,archiveURL,normDOI,radius};
if(typeof document==='undefined')return;
const $=id=>document.getElementById(id);
function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
const fetchJSON=async path=>{const r=await fetch(path,{credentials:'same-origin',cache:'no-cache'});if(!r.ok)throw Error(path);return r.json()};
async function loadModel(){
 const [pub,out,hist]=await Promise.allSettled([fetchJSON('publications.json'),fetchJSON('scholarly-outputs.json'),fetchJSON('impact-data/history.json')]);
 if(pub.status!=='fulfilled')throw Error('Publication archive unavailable');
 return buildModel(pub.value,out.status==='fulfilled'?out.value:null,hist.status==='fulfilled'?hist.value:null);
}
function rng(){let s=87521;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function drawBackdrop(ctx,l,preview=false){
 const {width:w,height:h}=l;
 const base=ctx.createRadialGradient(w*.52,h*.45,0,w*.52,h*.45,Math.max(w,h)*.76);
 base.addColorStop(0,'#102c38');base.addColorStop(.48,'#0b1e2b');base.addColorStop(1,'#07131f');
 ctx.fillStyle=base;ctx.fillRect(0,0,w,h);
 const random=rng();for(let i=0;i<(preview?125:165);i++){
   const x=random()*w,y=random()*h,alpha=.055+random()*.17;
   ctx.beginPath();ctx.fillStyle='rgba(176,211,221,'+alpha+')';ctx.arc(x,y,.35+random()*.65,0,Math.PI*2);ctx.fill();
 }
 for(const c of l.clusters){
   const r=Math.max(c.extent*1.43,preview?45:37);let g=ctx.createRadialGradient(c.cx,c.cy,0,c.cx,c.cy,r);
   g.addColorStop(0,c.topic.color+'21');g.addColorStop(.66,c.topic.color+'0a');g.addColorStop(1,c.topic.color+'00');
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(c.cx,c.cy,r,0,Math.PI*2);ctx.fill();
   ctx.strokeStyle=c.topic.color+'13';ctx.lineWidth=.75;ctx.beginPath();ctx.ellipse(c.cx,c.cy,r*.83,r*.65,-.2,0,Math.PI*2);ctx.stroke();
 }
}
function edgePath(ctx,a,b){
 const dx=b.x-a.x,dy=b.y-a.y;
 const bend=Math.min(19,Math.hypot(dx,dy)*.10),ang=Math.atan2(dy,dx);
 ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo((a.x+b.x)/2-Math.sin(ang)*bend,(a.y+b.y)/2+Math.cos(ang)*bend,b.x,b.y);
}
function drawEdges(ctx,l,relationships,model,visible,selected,preview=false){
 const byId=new Map(model.papers.map(p=>[p.id,p]));
 for(const edge of relationships.edges){
   const a=l.positions.get(edge.a),b=l.positions.get(edge.b);if(!a||!b)continue;
   const active=visible.has(edge.a)&&visible.has(edge.b),direct=selected&&(edge.a===selected||edge.b===selected);
   ctx.globalAlpha=direct&&active?.82:preview?.25:!active?.035:selected?.065:.20+Math.min(.14,edge.score*.12);
   ctx.strokeStyle=direct?'#bafbf2':TOPIC_MAP.get(byId.get(edge.a).topic).color;
   ctx.lineWidth=direct?1.75:preview?1:.72;
   edgePath(ctx,a,b);ctx.stroke();
 }
 ctx.globalAlpha=1;
 // A selected paper also highlights the other strongest shared-tag connections.
 if(selected&&visible.has(selected)){
   const a=l.positions.get(selected);
   for(const r of (relationships.relation.get(selected)||[]).slice(0,5)){
     if(!visible.has(r.id))continue;const b=l.positions.get(r.id);if(!b)continue;
     ctx.strokeStyle='#b5f1ec';ctx.globalAlpha=.55;ctx.lineWidth=1.25;edgePath(ctx,a,b);ctx.stroke();
   }
   ctx.globalAlpha=1;
 }
}
function drawPreview(canvas,model,relations){
 const rect=canvas.getBoundingClientRect();if(rect.width<20||rect.height<20)return;
 const dpr=Math.min(window.devicePixelRatio||1,1.8);canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
 const ctx=canvas.getContext('2d');if(!ctx)return;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#081827';ctx.fillRect(0,0,rect.width,rect.height);
 const l=layout(model,'dimensions',false);
 const scale=Math.min(rect.width/l.width,rect.height/l.height)*1.04;
 ctx.translate((rect.width-l.width*scale)/2,(rect.height-l.height*scale)/2);ctx.scale(scale,scale);
 drawBackdrop(ctx,l,true);drawEdges(ctx,l,relations,model,new Set(model.papers.map(p=>p.id)),null,true);
 for(const p of model.papers){
   const q=l.positions.get(p.id),c=TOPIC_MAP.get(p.topic).color;if(!q)continue;
   const r=q.r*1.12,g=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,r*2.1);
   g.addColorStop(0,c+'db');g.addColorStop(.39,c+'64');g.addColorStop(1,c+'00');ctx.fillStyle=g;ctx.beginPath();ctx.arc(q.x,q.y,r*2.1,0,Math.PI*2);ctx.fill();
   ctx.lineWidth=2;ctx.strokeStyle=c;ctx.fillStyle=c;
   if(p.inPress){ctx.beginPath();ctx.moveTo(q.x,q.y-r);ctx.lineTo(q.x+r,q.y);ctx.lineTo(q.x,q.y+r);ctx.lineTo(q.x-r,q.y);ctx.closePath();ctx.stroke();}
   else{ctx.beginPath();ctx.arc(q.x,q.y,r*.7,0,Math.PI*2);p.citations.dimensions===null?ctx.stroke():ctx.fill();}
 }
 for(const c of l.clusters){
   ctx.fillStyle=c.topic.color;ctx.font='700 15px system-ui';ctx.textAlign='center';ctx.textBaseline='bottom';ctx.fillText(c.topic.short,c.cx,c.labelY-3);
 }
}
function initPreview(model,relations){
 const preview=document.querySelector('.ru-preview');if(!preview)return;
 const cv=preview.querySelector('canvas'),counter=document.querySelector('[data-ru-preview-count]');
 if(counter)counter.textContent=model.papers.length+' journal papers · '+model.groups.length+' constellations'+(model.inPress?' · '+model.inPress+' in press':'');
 preview.classList.remove('loading');
 if(!cv)return;
 const draw=()=>drawPreview(cv,model,relations);
 if('ResizeObserver'in window)new ResizeObserver(draw).observe(preview);else window.addEventListener('resize',draw,{passive:true});
 draw();
}
function initExplorer(model,relationships){
 const map=$('ru-map'),world=$('ru-world'),canvas=$('ru-map-canvas'),nodes=$('ru-nodes'),panel=$('ru-details');
 if(!map||!world||!canvas||!nodes||!panel)return;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
 const search=$('ru-search'),source=$('ru-source'),year=$('ru-year'),play=$('ru-play'),topicBar=$('ru-topics');
 const byId=new Map(model.papers.map(p=>[p.id,p]));
 const ui={query:'',topic:'all',year:model.maxYear,source:'dimensions',metricProvider:'dimensions',selected:null,playing:false};
 let l,visibleIds=new Set(),starById=new Map(),labels=new Map(),timer=0;
 let camera={x:0,y:0,scale:1,fit:1},pointerMap=new Map(),gesture=null,resizeTimer=0,tooltip=$('ru-tooltip');
 const touch=window.matchMedia('(pointer: coarse)').matches;
 let compact=map.clientWidth<555;
 function headerStats(){
  $('ru-paper-total').textContent=format(model.papers.length);$('ru-paper-breakdown').textContent=model.published+' published'+(model.inPress?' · '+model.inPress+' in press':'');
  $('ru-topic-total').textContent=String(model.groups.length);$('ru-year-total').textContent=model.minYear===model.maxYear?String(model.minYear):model.minYear+'–'+model.maxYear;
  const c=coverage(model,ui.metricProvider);
  $('ru-citation-total').textContent=c.count?format(c.total):'N/A';$('ru-citation-label').textContent=PROVIDERS[ui.metricProvider]+' citations';
  $('ru-citation-coverage').textContent=c.count+' / '+c.tracked+' published papers measured';
  $('ru-status').textContent=model.latest?'Citation snapshot: '+model.latest:'Citation snapshot unavailable';
  $('ru-size-legend').textContent=ui.source==='equal'?'Equal star size (citations not encoded)':'Larger = more '+PROVIDERS[ui.source]+' citations';
 }
 function transform(){
  world.style.transform='translate3d('+camera.x+'px,'+camera.y+'px,0) scale('+camera.scale+')';
 }
 function restrict(){
  const w=map.clientWidth,h=map.clientHeight,cw=l.width*camera.scale,ch=l.height*camera.scale;
  const bound=60;
  camera.x=cw<=w?w/2-cw/2:clamp(camera.x,w-cw-bound,bound);
  camera.y=ch<=h?h/2-ch/2:clamp(camera.y,h-ch-bound,bound);
 }
 function fit(){
  camera.fit=Math.min((map.clientWidth-14)/l.width,(map.clientHeight-14)/l.height);
  camera.scale=Math.max(.1,camera.fit);camera.x=(map.clientWidth-l.width*camera.scale)/2;camera.y=(map.clientHeight-l.height*camera.scale)/2;transform();
 }
 function zoom(f,x=map.clientWidth/2,y=map.clientHeight/2){
  const p=clamp(camera.scale*f,camera.fit*.84,camera.fit*4.4),ratio=p/camera.scale;
  camera.x=x-(x-camera.x)*ratio;camera.y=y-(y-camera.y)*ratio;camera.scale=p;restrict();transform();
 }
 function focusTopic(id){
  if(id==='all'){fit();return}
  const c=l.clusters.find(x=>x.topic.id===id);if(!c)return;
  const desired=Math.min(map.clientWidth/(c.extent*2+100),map.clientHeight/(c.extent*2+110),camera.fit*3.5);
  camera.scale=clamp(desired,camera.fit,camera.fit*4.4);camera.x=map.clientWidth/2-c.cx*camera.scale;camera.y=map.clientHeight/2-c.cy*camera.scale;restrict();transform();
 }
 function focusPaper(id){
  const p=l.positions.get(id);if(!p)return;
  const sx=p.x*camera.scale+camera.x,sy=p.y*camera.scale+camera.y;
  if(sx>35&&sx<map.clientWidth-35&&sy>35&&sy<map.clientHeight-35)return;
  camera.x=map.clientWidth/2-p.x*camera.scale;camera.y=map.clientHeight/2-p.y*camera.scale;restrict();transform();
 }
 function tooltipFor(p,event){
  if(touch||!tooltip||!visibleIds.has(p.id))return;
  tooltip.replaceChildren(node('strong',null,p.title),node('small',null,p.year+' · '+p.journal+' · '+(p.inPress?'In press':p.citations[ui.metricProvider]===null?'Citations unavailable':format(p.citations[ui.metricProvider])+' '+PROVIDERS[ui.metricProvider]+' citations')));
  tooltip.hidden=false;
  const r=map.getBoundingClientRect();const w=tooltip.offsetWidth,h=tooltip.offsetHeight;
  tooltip.style.left=clamp(event.clientX-r.left+14,8,map.clientWidth-w-8)+'px';
  tooltip.style.top=clamp(event.clientY-r.top+12,8,map.clientHeight-h-8)+'px';
 }
 function hideTooltip(){if(tooltip)tooltip.hidden=true}
 function renderMap(reset=true){
  l=layout(model,ui.source,compact);world.style.width=l.width+'px';world.style.height=l.height+'px';
  const dpr=Math.min(window.devicePixelRatio||1,1.65);canvas.width=Math.round(l.width*dpr);canvas.height=Math.round(l.height*dpr);
  canvas.style.width=l.width+'px';canvas.style.height=l.height+'px';ctx.setTransform(dpr,0,0,dpr,0,0);
  nodes.replaceChildren();starById=new Map();labels=new Map();
  for(const c of l.clusters){
   const label=node('div','ru-cluster-label',compact?c.topic.short:c.topic.name);label.style.setProperty('--topic',c.topic.color);label.style.left=c.cx+'px';label.style.top=c.labelY+'px';label.append(node('span',null,c.count+' papers'));nodes.append(label);labels.set(c.topic.id,label);
  }
  for(const p of model.papers){
   const pos=l.positions.get(p.id),topic=TOPIC_MAP.get(p.topic);if(!pos)continue;
   const b=node('button','ru-star');b.type='button';b.dataset.unmeasured=String(p.citations[ui.metricProvider]===null);b.dataset.inpress=String(p.inPress);
   b.style.left=pos.x+'px';b.style.top=pos.y+'px';b.style.setProperty('--topic',topic.color);b.style.setProperty('--diameter',Math.max(4,pos.r*2)+'px');b.style.setProperty('--hit',Math.max(compact?16:20,pos.r*2+7)+'px');
   b.setAttribute('aria-label',p.title+', '+p.year+(p.inPress?', in press':'')+', '+(p.citations[ui.metricProvider]===null?'citations unavailable':format(p.citations[ui.metricProvider])+' citations'));b.setAttribute('aria-pressed','false');
   b.append(node('span','ru-star-core'));b.style.setProperty('--rise',Math.min(700,starById.size*12)+'ms');b.addEventListener('click',e=>{selectPaper(p.id,true);if(e.detail===0)panel.focus({preventScroll:true})});b.addEventListener('pointerenter',e=>tooltipFor(p,e));b.addEventListener('pointermove',e=>tooltipFor(p,e));b.addEventListener('pointerleave',hideTooltip);
   b.addEventListener('focus',()=>focusPaper(p.id));nodes.append(b);starById.set(p.id,b);
  }
  if(reset)fit();else restrict();
  refreshMap();
 }
 function refreshMap(){
  const match=filterPapers(model,ui);visibleIds=new Set(match.map(p=>p.id));
  if(ui.selected&&!visibleIds.has(ui.selected)){ui.selected=null;updateURL(null)}
  const related=new Set((relationships.relation.get(ui.selected)||[]).slice(0,5).map(p=>p.id));
  for(const [id,b] of starById){const visible=visibleIds.has(id);b.classList.toggle('ru-dim',!visible);b.classList.toggle('ru-selected',id===ui.selected);b.classList.toggle('ru-related',!!ui.selected&&related.has(id));b.classList.toggle('ru-muted',!!ui.selected&&id!==ui.selected&&!related.has(id)&&visible);b.tabIndex=visible?0:-1;b.disabled=!visible;b.setAttribute('aria-pressed',String(id===ui.selected));}
  for(const [id,label] of labels){const n=match.filter(p=>p.topic===id).length;label.style.opacity=n?1:.24;const small=label.querySelector('span');if(small)small.textContent=n===0?'0 matched':n+' '+(n===1?'paper':'papers');}
  ctx.clearRect(0,0,l.width,l.height);drawBackdrop(ctx,l);drawEdges(ctx,l,relationships,model,visibleIds,ui.selected);
  $('ru-match-count').textContent=match.length+' / '+model.papers.length+' papers'+(ui.year<model.maxYear?' through '+ui.year:'');year.value=ui.year;$('ru-year-value').textContent=ui.year===model.maxYear?'All years ('+model.maxYear+')':String(ui.year);
  for(const btn of topicBar.querySelectorAll('button[data-topic]'))btn.setAttribute('aria-pressed',String(btn.dataset.topic===ui.topic));
  renderDetails(match);
 }
 function createPaperList(records,related=false){
  const list=node('ul','ru-paper-list');
  for(const entry of records){
    const p=related?byId.get(entry.id):entry;if(!p)continue;
    const li=node('li'),b=node('button');b.type='button';b.append(node('strong',null,p.title));
    const n=p.citations[ui.metricProvider];
    b.append(node('small',null,related?'Shared: '+entry.tags.slice(0,3).join(' · '):p.year+' · '+(p.inPress?'In press':n===null?'Citations unavailable':format(n)+' citations')));
    b.addEventListener('click',()=>selectPaper(p.id,false));li.append(b);list.append(li);
  }
  return list;
 }
 function renderDetails(matches){
  if(!ui.selected){
   const heading=node('h2',null,ui.query?'Matching publications':ui.topic!=='all'?TOPIC_MAP.get(ui.topic).name:'Explore the constellation');
   panel.replaceChildren(node('div','ru-side-kicker','Publication map'),heading);
   panel.append(node('p',null,ui.query||ui.topic!=='all'||ui.year<model.maxYear?matches.length+' matching papers. Choose one below or select a highlighted star.':'Select a star to see the paper, publication details and its related research. Use the year control to replay the growth of the archive.'));
   const block=node('div','ru-side-section');block.append(node('h3',null,ui.query||ui.topic!=='all'||ui.year<model.maxYear?'Matching papers':'Most cited papers'));
   const sorted=[...matches].sort((a,b)=>(b.citations[ui.metricProvider]??-1)-(a.citations[ui.metricProvider]??-1)||b.year-a.year);
   const limit=ui.query||ui.topic!=='all'||ui.year<model.maxYear?sorted.length:Math.min(5,sorted.filter(p=>p.citations[ui.metricProvider]!==null).length);
   if(!limit)block.append(node('p',null,matches.length?'No citation measurements yet. Select a star to explore.':'No papers match. Change the filters or clear your search.'));
   else block.append(createPaperList(sorted.slice(0,limit)));
   panel.append(block);return;
  }
  const p=byId.get(ui.selected);if(!p)return;
  const topic=TOPIC_MAP.get(p.topic),close=node('button','ru-side-close','×');close.type='button';close.setAttribute('aria-label','Clear selected publication');close.addEventListener('click',()=>{ui.selected=null;updateURL(null);refreshMap()});
  const kicker=node('div','ru-side-kicker');kicker.style.setProperty('--topic',topic.color);kicker.append(node('i','ru-topic-dot'),node('span',null,topic.name));
  panel.replaceChildren(close,kicker,node('h2',null,p.title));
  const meta=node('div','ru-side-meta',p.year+' · '+p.journal+(p.inPress?' · In press':''));panel.append(meta);
  const metric=node('div','ru-side-metric'),n=p.citations[ui.metricProvider];
  metric.append(node('strong',null,p.inPress?'In press':n===null?'Not measured':format(n)),node('span',null,p.inPress?'Accepted article · citations not yet tracked':PROVIDERS[ui.metricProvider]+' citations'+(model.latest?' · '+model.latest:'')));panel.append(metric);
  if(p.contribution||p.tags.some(t=>lower(t)==='award-winning')){
    const badges=node('div','ru-badges');if(p.contribution)badges.append(node('span','ru-badge',p.contribution));if(p.tags.some(t=>lower(t)==='award-winning'))badges.append(node('span','ru-badge ru-gold','Award-winning paper'));panel.append(badges);
  }
  if(p.tags.length){const tags=node('div','ru-badges');for(const tag of p.tags.filter(t=>lower(t)!=='award-winning'))tags.append(node('span','ru-badge',tag));panel.append(tags)}
  const actions=node('div','ru-actions');if(publicationURL(p)){const link=node('a','ru-paper-link','Read paper ↗');link.href=publicationURL(p);link.target='_blank';link.rel='noopener noreferrer';actions.append(link)}
  const archive=node('a','ru-archive-link','View archive entry ↗');archive.href=archiveURL(p);actions.append(archive);panel.append(actions);
  const related=(relationships.relation.get(p.id)||[]).slice(0,5);
  const section=node('div','ru-side-section');section.append(node('h3',null,'Related papers by shared tags'));
  if(related.length)section.append(createPaperList(related,true));else section.append(node('p',null,'No strong shared-tag connections yet.'));
  panel.append(section);
  panel.scrollTop=0;
 }
 function updateURL(p){
  try{const url=new URL(location.href);if(p)url.searchParams.set('paper',p);else url.searchParams.delete('paper');history.replaceState(null,'',url.pathname+url.search+url.hash)}catch(_){}
 }
 function selectPaper(id,fromMap){
  if(!byId.has(id))return;
  stopPlay();
  if(!visibleIds.has(id)){ui.query='';ui.topic='all';ui.year=model.maxYear;search.value='';fit();refreshMap()}
  ui.selected=id;updateURL(id);hideTooltip();refreshMap();focusPaper(id);
  if(fromMap&&window.innerWidth<=780)panel.scrollIntoView({behavior:reduced.matches?'auto':'smooth',block:'start'});
 }
 function stopPlay(){if(timer)clearTimeout(timer);timer=0;ui.playing=false;play.setAttribute('aria-pressed','false');play.textContent='▶ Play growth'}
 function playGrowth(){
  if(ui.playing){stopPlay();return}
  ui.selected=null;ui.query='';search.value='';ui.topic='all';ui.year=model.minYear;fit();ui.playing=true;play.setAttribute('aria-pressed','true');play.textContent='Ⅱ Pause';
  refreshMap();
  const next=()=>{if(!ui.playing)return;if(ui.year>=model.maxYear){stopPlay();return}ui.year++;refreshMap();timer=setTimeout(next,610)};
  timer=setTimeout(next,610);
 }
 for(const t of [{id:'all',name:'All topics'},...model.groups]){
  const btn=node('button','ru-topic');btn.type='button';btn.dataset.topic=t.id;btn.setAttribute('aria-pressed',String(t.id==='all'));
  if(t.id!=='all'){btn.style.setProperty('--topic',t.color);btn.append(node('i'))}
  btn.append(node('span',null,t.name),node('small',null,String(t.id==='all'?model.papers.length:model.papers.filter(p=>p.topic===t.id).length)));
  btn.addEventListener('click',()=>{stopPlay();ui.topic=ui.topic===t.id?'all':t.id;ui.selected=null;updateURL(null);refreshMap();focusTopic(ui.topic)});
  if(t.id==='all')topicBar.replaceChildren(btn);else topicBar.append(btn);
 }
 year.min=model.minYear;year.max=model.maxYear;year.value=model.maxYear;year.disabled=false;play.disabled=model.minYear===model.maxYear;
 search.addEventListener('input',()=>{stopPlay();ui.query=search.value;ui.selected=null;updateURL(null);refreshMap()});
 source.addEventListener('change',()=>{ui.source=source.value;if(ui.source!=='equal')ui.metricProvider=ui.source;headerStats();renderMap();if(ui.topic!=='all')focusTopic(ui.topic)});
 year.addEventListener('input',()=>{stopPlay();ui.year=Number(year.value);refreshMap()});
 play.addEventListener('click',playGrowth);$('ru-zoom-in').addEventListener('click',()=>zoom(1.27));$('ru-zoom-out').addEventListener('click',()=>zoom(1/1.27));$('ru-reset').addEventListener('click',fit);
 function point(e){const r=map.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
 function gestureStart(){
  const points=[...pointerMap.values()];
  if(points.length>=2){const a=points[0],b=points[1];gesture={mode:'pinch',dist:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,startScale:camera.scale,startX:camera.x,startY:camera.y};}
  else if(points.length===1)gesture={mode:'pan',x:points[0].x,y:points[0].y,startX:camera.x,startY:camera.y};
  else gesture=null;
 }
 map.addEventListener('pointerdown',e=>{if(e.target.closest('button')||e.button>0)return;hideTooltip();pointerMap.set(e.pointerId,point(e));try{map.setPointerCapture(e.pointerId)}catch(_){};gestureStart();map.classList.add('ru-grabbing')});
 map.addEventListener('pointermove',e=>{
  if(!gesture||!pointerMap.has(e.pointerId))return;pointerMap.set(e.pointerId,point(e));const pts=[...pointerMap.values()];
  if(gesture.mode==='pinch'&&pts.length>=2){const a=pts[0],b=pts[1],dist=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));const sc=clamp(gesture.startScale*dist/gesture.dist,camera.fit*.84,camera.fit*4.4);const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;camera.x=mx-(gesture.cx-gesture.startX)*sc/gesture.startScale;camera.y=my-(gesture.cy-gesture.startY)*sc/gesture.startScale;camera.scale=sc}
  else if(gesture.mode==='pan'){camera.x=gesture.startX+pts[0].x-gesture.x;camera.y=gesture.startY+pts[0].y-gesture.y;}
  restrict();transform();
 });
 const end=e=>{if(pointerMap.has(e.pointerId)){pointerMap.delete(e.pointerId);gestureStart();if(!pointerMap.size)map.classList.remove('ru-grabbing')}};
 map.addEventListener('pointerup',end);map.addEventListener('pointercancel',end);map.addEventListener('lostpointercapture',end);
 map.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const p=point(e);zoom(Math.exp(-clamp(e.deltaY,-100,100)*.009),p.x,p.y)},{passive:false});
 function resized(){clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{const next=map.clientWidth<555;if(next!==compact){compact=next;renderMap()}else fit()},95)}
 if('ResizeObserver'in window)new ResizeObserver(resized).observe(map);else window.addEventListener('resize',resized,{passive:true});
 headerStats();renderMap();$('ru-loading').hidden=true;
 const linked=new URLSearchParams(location.search).get('paper');if(linked&&byId.has(linked))selectPaper(linked,false);
 if(model.papers.length===0)$('ru-match-count').textContent='No journal papers found';
}
loadModel().then(model=>{
 const relations=makeRelations(model.papers);
 initPreview(model,relations);
 initExplorer(model,relations);
}).catch(()=>{
 const loading=$('ru-loading');if(loading)loading.textContent='Publication data unavailable. Please try reloading or use the publication archive.';
 const preview=document.querySelector('.ru-preview');if(preview)preview.classList.remove('loading');
 const count=document.querySelector('[data-ru-preview-count]');if(count)count.textContent='Explore the publication archive';
});
})();
