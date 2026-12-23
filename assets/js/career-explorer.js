/* Career explorer: data-derived views, chronological metrics and accessible media. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CareerExplorer=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const CATEGORIES=[
  {id:'publications',label:'Publications',types:['paper','chapter','inpress']},
  {id:'conferences',label:'Conferences',types:['abstract']},
  {id:'awards',label:'Awards',types:['award']},
  {id:'grants',label:'Grants',types:['grant']},
  {id:'education',label:'Education',types:['education']},
  {id:'career',label:'Career & service',types:['position','service','milestone']},
  {id:'patents',label:'Patents',types:['patent']}
 ];
 const MODES=[
  {id:'highlights',label:'Highlights',description:'Selected academic milestones, awards, grants and landmark or recent research.'},
  {id:'overview',label:'Overview',description:'Every milestone and publication; conference abstracts are grouped by meeting.'},
  {id:'full',label:'Full record',description:'Every milestone and scholarly output, with all conference abstracts expanded.'}
 ];
 const TOPICS=[
  {id:'cells',label:'Cell therapy & progenitors',color:'#70dfcc',pattern:/cell therap|cell transplant|cell[- ]based|progenitor|tie2|stem cells?|mesenchymal stromal|\bmscs?\b/i},
  {id:'evs',label:'Extracellular vesicles',color:'#a0bdfd',pattern:/extracellular vesicle|exosome|\bevs?\b/i},
  {id:'genes',label:'Gene regulation & reprogramming',color:'#b9a4f2',pattern:/transcription factor|reprogram|gene (?:expression|regulation)|foxq1|pitx1|sox6|aavs1|\bips(?:c|cs)?\b|induced pluripotent|wnt|cell differentiation|cell signal/i},
  {id:'materials',label:'Biomaterials & tissue engineering',color:'#e8c58e',pattern:/biomaterial|hydrogel|scaffold|laminin|extracellular matrix|tissue engineer|alginate|hyaluronic acid|cell carrier|cryopreservation/i},
  {id:'clinical',label:'Clinical outcomes & translation',color:'#9ed9b0',pattern:/clinical (?:trial|outcome|translation|development|perspective)|patient.reported|forgotten spine|fusion|surg(?:ery|ical)|reporting standard|osteobiologic|biomarker|clinical practice/i},
  {id:'degeneration',label:'Degeneration & inflammation',color:'#e4a7a3',pattern:/oxidative stress|inflammation|inflammatory|senescence|obesity|adipose|microbiome|redox|cytokine|aging|ageing/i}
 ];
 const LANDMARKS=new Set([
  '10.1016/j.jot.2017.02.002','10.1002/jsp2.1018','10.1002/jsp2.1013',
  '10.1089/ten.tec.2018.0375','10.14245/ns.2040040.020','10.1002/jsp2.1228',
  '10.1002/jsp2.1238','10.3390/ijms242316713','10.1007/s00586-024-08163-3',
  '10.3390/ijms25158335','10.3389/fsurg.2025.1547829',
  '10.1186/s12929-026-01220-7','10.1038/s41536-026-00491-w','10.1007/s00586-026-10373-w'
 ]);
 const researchTypes=new Set(['paper','abstract','chapter','inpress','patent']);
 const normalizeDoi=value=>String(value||'').toLowerCase().replace(/^https?:\/\/doi\.org\//,'');
 const categoryFor=type=>CATEGORIES.find(c=>c.types.includes(type))?.id;
 function flatten(groups){
  const all=[];
  [...groups.keys()].sort((a,b)=>b-a).forEach(year=>{
   const months=groups.get(year);
   [...months.keys()].sort((a,b)=>b-a).forEach(month=>{
    const bucket=months.get(month);
    for(const side of ['left','right'])for(const entry of bucket[side])all.push({...entry,year,month,side});
   });
  });
  return all;
 }
 function topicMatch(entry,topic){
  if(!topic||!researchTypes.has(entry.type))return false;
  const item=entry.item;
  return topic.pattern.test([item.title,...(Array.isArray(item.tags)?item.tags:[])].join(' '));
 }
 function highlight(entry){
  const {type,item}=entry;
  const title=item.originalTitle||item.title||'';
  if(type==='paper')return LANDMARKS.has(normalizeDoi(item.doi))||(item.tags||[]).includes('Award-winning')||item.highlight===true;
  if(type==='abstract')return (item.awards||[]).some(a=>!/presented by (?!Jordy Schol)/i.test(a))||item.highlight===true;
  if(type==='award')return item.place!=='Starbucks';
  if(['grant','patent','service','inpress'].includes(type))return true;
  if(type==='education')return /^(?:MSc|BSc|KUINEP|Doctoral thesis)/i.test(title)&&item.milestonePhase!=='start';
  if(type==='position')return /Research Fellow|Medical English Teaching Assistant/.test(title)||(/Novumcella|Regience/.test(item.place||'')&&item.milestonePhase!=='finish');
  return false;
 }
 function filterGroups(groups,{mode='overview',categories=new Set(CATEGORIES.map(c=>c.id)),topicId=null}={}){
  const topic=TOPICS.find(t=>t.id===topicId);
  const result=new Map();
  for(const [year,months] of groups){
   const visibleMonths=new Map();
   const latestPaper=mode==='highlights'?[...months.entries()].sort((a,b)=>b[0]-a[0]).flatMap(([,b])=>b.right.filter(e=>e.type==='paper').sort((a,b)=>String(b.item.timelineDate||'').localeCompare(String(a.item.timelineDate||''))))[0]:null;
   for(const [month,b] of months){
    const include=entry=>categories.has(categoryFor(entry.type))&&(mode!=='highlights'||highlight(entry)||entry===latestPaper)&&(!topic||!researchTypes.has(entry.type)||topicMatch(entry,topic));
    const bucket={left:b.left.filter(include),right:b.right.filter(include)};
    if(bucket.left.length||bucket.right.length)visibleMonths.set(month,bucket);
   }
   if(visibleMonths.size)result.set(year,visibleMonths);
  }
  return result;
 }
 function cumulative(entries,year){
  const result={papers:0,abstracts:0,awards:0,grants:0};
  const keys={paper:'papers',abstract:'abstracts',award:'awards',grant:'grants'};
  for(const entry of entries)if(entry.year<=year&&keys[entry.type])result[keys[entry.type]]++;
  return result;
 }
 function topicHistories(entries){
  const research=entries.filter(e=>researchTypes.has(e.type));
  const years=research.map(e=>e.year);
  if(!years.length)return {years:[],series:[]};
  const start=Math.min(...years),end=Math.max(...years),axis=Array.from({length:end-start+1},(_,i)=>start+i);
  return {years:axis,series:TOPICS.map(topic=>{
   const counts=Object.fromEntries(axis.map(y=>[y,0]));
   for(const e of research)if(topicMatch(e,topic))counts[e.year]++;
   const observed=axis.filter(y=>counts[y]>0);
   return {...topic,counts,total:observed.reduce((acc,y)=>acc+counts[y],0),first:observed[0]||null,last:observed.at(-1)||null};
  }).filter(t=>t.total>0)};
 }
 function nearestYear(year,years){
  if(!years.length)return null;
  return years.reduce((a,b)=>Math.abs(b-year)<Math.abs(a-year)||(Math.abs(b-year)===Math.abs(a-year)&&b>a)?b:a,years[0]);
 }
 function safePhoto(photo){return photo&&/^assets\/(?:awards|NewsImages)\/[a-z0-9-]+\.(?:jpe?g|png|webp)$/i.test(photo.src||'');}
 function photosFor(entries){
  const seen=new Set(),result=[];
  for(const {item} of entries)if(safePhoto(item.photo)&&!seen.has(item.photo.src)){
   seen.add(item.photo.src);result.push({...item.photo,title:item.title});
  }
  return result;
 }
 function mount({host,groups,draw}){
  const stage=host.closest('#cv-dynamic'),toolbar=stage?.querySelector('#cv-explorer-toolbar');
  if(!toolbar)return false;
  const q=id=>stage.querySelector('#'+id);
  const make=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;};
  const btn=(label,cls)=>{const el=make('button',cls,label);el.type='button';return el;};
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const entries=flatten(groups),allCategories=CATEGORIES.map(c=>c.id);
  const state={mode:'overview',categories:new Set(allCategories),topicId:null,year:null};
  const photoRecords=photosFor(entries);
  const modeHost=q('cv-explorer-modes'),modeSelect=q('cv-explorer-mode-select'),filterHost=q('cv-explorer-filter-options'),filters=q('cv-explorer-filters'),filterButton=q('cv-explorer-filter-button');
  const rail=q('cv-explorer-year-list'),yearSelect=q('cv-explorer-year-select'),prevYear=q('cv-explorer-newer'),nextYear=q('cv-explorer-older');
  const statsYear=q('cv-explorer-stats-year'),stats=q('cv-explorer-stats'),meta=q('cv-timeline-meta');
  const topicHost=q('cv-explorer-topic-rows'),topicClear=q('cv-explorer-topic-clear'),topicStatus=q('cv-explorer-topic-status');
  const modeButtons=new Map(),categoryInputs=new Map(),topicButtons=new Map(),yearButtons=new Map(),statValues=new Map();
  let sections=[],years=[],cleanup=null,raf=0,observedYear=null,scrollToFrame=0;
  for(const mode of MODES){
   const el=btn(mode.label,'cv-explorer-mode');el.title=mode.description;el.setAttribute('aria-pressed','false');
   el.addEventListener('click',()=>{if(state.mode!==mode.id){state.mode=mode.id;update(true);}});
   modeHost.append(el);modeButtons.set(mode.id,el);
   const option=make('option','',mode.label);option.value=mode.id;modeSelect.append(option);
  }
  modeSelect.addEventListener('change',()=>{state.mode=modeSelect.value;update(true);});
  for(const cat of CATEGORIES){
   const label=make('label','cv-explorer-filter-option');
   const input=make('input');input.type='checkbox';input.value=cat.id;input.checked=true;
   const count=entries.filter(e=>categoryFor(e.type)===cat.id).length;
   label.append(input,make('span','',cat.label),make('small','',String(count)));
   input.addEventListener('change',()=>{if(input.checked)state.categories.add(cat.id);else state.categories.delete(cat.id);update(true);});
   filterHost.append(label);categoryInputs.set(cat.id,input);
  }
  q('cv-explorer-select-all').addEventListener('click',()=>{state.categories=new Set(allCategories);update(true);});
  q('cv-explorer-clear-all').addEventListener('click',()=>{state.categories.clear();update(true);});
  q('cv-explorer-filter-done').addEventListener('click',()=>{closeFilters(true);});
  function closeFilters(focus=false){filters.hidden=true;filterButton.setAttribute('aria-expanded','false');if(focus)filterButton.focus({preventScroll:true});}
  filterButton.addEventListener('click',()=>{if(filters.hidden){filters.hidden=false;filterButton.setAttribute('aria-expanded','true');}else closeFilters();});
  document.addEventListener('click',e=>{if(!filters.hidden&&!filters.contains(e.target)&&!filterButton.contains(e.target))closeFilters();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!filters.hidden){e.stopPropagation();closeFilters(true);}});
  for(const [key,label] of [['papers','Papers'],['abstracts','Abstracts'],['awards','Awards'],['grants','Grants']]){
   const cell=make('div','cv-explorer-stat'),value=make('strong','','0'),name=make('span','',label);
   if(key==='grants')cell.title='Includes research fellowships';cell.append(value,name);stats.append(cell);statValues.set(key,value);
  }
  const history=topicHistories(entries);
  const axis=q('cv-explorer-topic-axis');
  if(history.years.length){
   axis.append(make('span',''),make('span','',String(history.years[0])),make('span','',String(history.years.at(-1))));
   for(const topic of history.series){
    const button=btn('','cv-explorer-topic-row');button.style.setProperty('--topic-color',topic.color);
    button.setAttribute('aria-pressed','false');
    const name=make('span','cv-explorer-topic-name',topic.label),range=make('small','',topic.first===topic.last?String(topic.first):topic.first+'–'+topic.last);
    name.append(range);
    const chart=make('span','cv-explorer-topic-bars');chart.setAttribute('aria-hidden','true');
    const max=Math.max(...Object.values(topic.counts));
    chart.style.gridTemplateColumns='repeat('+history.years.length+',minmax(0,1fr))';
    for(const year of history.years){
     const cell=make('span','cv-explorer-topic-bar');const n=topic.counts[year];
     cell.style.setProperty('--bar-height',n?Math.max(12,n/max*100)+'%':'3px');
     if(n)cell.classList.add('has-outputs');
     cell.title=year+': '+n+' matching '+(n===1?'output':'outputs');chart.append(cell);
    }
    button.append(name,chart,make('span','cv-explorer-topic-total',String(topic.total)));
    button.setAttribute('aria-label',topic.label+', '+topic.total+' matching outputs, '+topic.first+' to '+topic.last+'. Filter timeline.');
    button.addEventListener('click',()=>chooseTopic(state.topicId===topic.id?null:topic.id));
    topicHost.append(button);topicButtons.set(topic.id,button);
   }
  }
  function chooseTopic(id){
   state.topicId=id;
   if(id){if(state.mode==='highlights')state.mode='overview';for(const c of ['publications','conferences','patents'])state.categories.add(c);}
   update(true);
  }
  topicClear.addEventListener('click',()=>chooseTopic(null));
  q('cv-explorer-reset').addEventListener('click',()=>{state.mode='overview';state.categories=new Set(allCategories);state.topicId=null;closeFilters();update(true);});
  function headerHeight(){return document.querySelector('.site-header')?.getBoundingClientRect().height||0;}
  function stickyOffset(){return headerHeight()+toolbar.getBoundingClientRect().height+14;}
  function setYear(year){
   if(!year)return;
   const changed=observedYear!==year;
   state.year=year;observedYear=year;
   if(yearSelect.value!==String(year))yearSelect.value=String(year);
   const index=years.indexOf(year);prevYear.disabled=index<=0;nextYear.disabled=index<0||index>=years.length-1;
   for(const [y,b] of yearButtons){b.classList.toggle('is-current',y===year);if(y===year)b.setAttribute('aria-current','date');else b.removeAttribute('aria-current');}
   for(const section of sections)section.classList.toggle('cv-current-year',Number(section.dataset.cvYear)===year);
   if(changed||statsYear.textContent!==String(year)){
    statsYear.textContent=String(year);
    const totals=cumulative(entries,year);
    for(const [key,v] of statValues){v.textContent=String(totals[key]);}
    toolbar.classList.remove('cv-stat-change');void toolbar.offsetWidth;toolbar.classList.add('cv-stat-change');
   }
   const active=yearButtons.get(year);
   if(active&&rail.clientHeight&&rail.scrollHeight>rail.clientHeight){
    if(active.offsetTop<rail.scrollTop)rail.scrollTop=active.offsetTop;
    else if(active.offsetTop+active.offsetHeight>rail.scrollTop+rail.clientHeight)rail.scrollTop=active.offsetTop+active.offsetHeight-rail.clientHeight;
   }
  }
  function jump(year){
   const section=sections.find(el=>Number(el.dataset.cvYear)===Number(year));if(!section)return;
   window.scrollTo({top:Math.max(0,window.scrollY+section.getBoundingClientRect().top-stickyOffset()),behavior:motion.matches?'instant':'smooth'});
   setYear(Number(year));
  }
  yearSelect.addEventListener('change',()=>jump(Number(yearSelect.value)));
  prevYear.addEventListener('click',()=>jump(years[Math.max(0,years.indexOf(state.year)-1)]));
  nextYear.addEventListener('click',()=>jump(years[Math.min(years.length-1,years.indexOf(state.year)+1)]));
  function renderNavigation(){
   yearButtons.clear();rail.replaceChildren();yearSelect.replaceChildren();
   for(const y of years){
    const option=make('option','',String(y));option.value=String(y);yearSelect.append(option);
    const b=btn(String(y),'cv-explorer-year-button');b.setAttribute('aria-label','Jump to '+y);b.addEventListener('click',()=>jump(y));
    rail.append(b);yearButtons.set(y,b);
   }
   yearSelect.disabled=!years.length;
   if(!years.length){const option=make('option','','No years');option.value='';yearSelect.append(option);prevYear.disabled=nextYear.disabled=true;}
  }
  function syncScroll(){
   raf=0;if(stage.hidden||!sections.length)return;
   const offset=stickyOffset(),rect=host.getBoundingClientRect(),height=host.offsetHeight;
   // Keep the rail fixed to the current year, not to arbitrary scroll percentages.
   const probe=Math.max(offset,Math.min(innerHeight*.34,innerHeight-32));
   const progress=Math.max(0,Math.min(height,probe-rect.top));
   host.style.setProperty('--cv-progress',progress+'px');
   let year=years[0];
   for(const el of sections){if(el.getBoundingClientRect().top<=probe+1)year=Number(el.dataset.cvYear);else break;}
   if(year!==state.year||observedYear===null)setYear(year);
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(syncScroll);}
  addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule,{passive:true});
  if(typeof ResizeObserver!=='undefined'){const observer=new ResizeObserver(()=>{stage.style.setProperty('--cv-toolbar-height',toolbar.offsetHeight+'px');stage.style.setProperty('--cv-header-height',headerHeight()+'px');schedule();});observer.observe(toolbar);observer.observe(host);const header=document.querySelector('.site-header');if(header)observer.observe(header);}
  // Traditional view may initially hide the explorer; recompute after the switch.
  const dynamicTab=document.getElementById('cv-tab-dynamic');dynamicTab?.addEventListener('click',()=>requestAnimationFrame(schedule));
  function update(preservePosition=false){
   const previousYear=state.year,previousSection=sections.find(e=>Number(e.dataset.cvYear)===previousYear);
   const oldTop=previousSection?.getBoundingClientRect().top;
   const pinned=preservePosition&&previousSection&&host.getBoundingClientRect().top<stickyOffset();
   const visible=filterGroups(groups,state);
   cleanup?.();cleanup=draw(visible,state.mode);
   sections=[...host.querySelectorAll('.cv-year-monthly')];years=sections.map(el=>Number(el.dataset.cvYear));
   if(!years.length){
    const empty=make('div','cv-explorer-empty');empty.append(make('h3','','No matching milestones'),make('p','','Change the filters or reset the explorer.'));
    const reset=btn('Reset explorer','cv-explorer-reset-inline');reset.addEventListener('click',()=>{state.mode='overview';state.categories=new Set(allCategories);state.topicId=null;update(true);});empty.append(reset);host.append(empty);
    host.style.setProperty('--cv-progress','0px');
   }
   renderNavigation();
   for(const [id,el] of modeButtons)el.setAttribute('aria-pressed',String(state.mode===id));
   modeSelect.value=state.mode;
   for(const [id,el] of categoryInputs)el.checked=state.categories.has(id);
   filterButton.classList.toggle('is-filtered',state.categories.size!==allCategories.length||!!state.topicId);
   q('cv-explorer-filter-count').textContent=(state.categories.size===allCategories.length?'':String(state.categories.size)+'/'+allCategories.length)+(state.topicId?' · Theme':'');
   for(const [id,el] of topicButtons)el.setAttribute('aria-pressed',String(state.topicId===id));
   const activeTopic=TOPICS.find(t=>t.id===state.topicId);
   topicClear.hidden=!activeTopic;topicStatus.textContent=activeTopic?'Research theme: '+activeTopic.label:'';
   const n=flatten(visible).length;
   meta.textContent=n+' of '+entries.length+' timeline entries · '+MODES.find(m=>m.id===state.mode).description;
   const target=nearestYear(previousYear??years[0],years);
   observedYear=null;
   if(target!==null){
    setYear(target);
    if(pinned){
     const el=sections.find(e=>Number(e.dataset.cvYear)===target);
     const desired=target===previousYear?oldTop:stickyOffset();
     cancelAnimationFrame(scrollToFrame);
     scrollToFrame=requestAnimationFrame(()=>{window.scrollTo({top:Math.max(0,window.scrollY+el.getBoundingClientRect().top-desired),behavior:'instant'});schedule();});
    }
   }else{
    state.year=null;statsYear.textContent='N/A';for(const v of statValues.values())v.textContent='–';
    if(pinned){cancelAnimationFrame(scrollToFrame);scrollToFrame=requestAnimationFrame(()=>window.scrollTo({top:Math.max(0,window.scrollY+host.getBoundingClientRect().top-stickyOffset()),behavior:'instant'}));}
   }
   schedule();
  }
  setupGallery(stage,photoRecords,make,btn);
  toolbar.hidden=false;stage.classList.add('cv-explorer-ready');
  update();return true;
 }
 function setupGallery(stage,photos,make,btn){
  if(!photos.length)return;
  const dialog=stage.querySelector('#cv-explorer-gallery');
  if(!dialog||typeof dialog.showModal!=='function')return;
  const image=dialog.querySelector('img'),caption=dialog.querySelector('#cv-gallery-caption'),count=dialog.querySelector('#cv-gallery-count'),original=dialog.querySelector('#cv-gallery-original'),previous=dialog.querySelector('#cv-gallery-prev'),next=dialog.querySelector('#cv-gallery-next'),close=dialog.querySelector('#cv-gallery-close');
  let index=0,returnFocus=null;
  const show=i=>{
   index=(i+photos.length)%photos.length;
   const photo=photos[index];image.src=photo.src;image.alt=photo.alt||photo.title||'Award photograph';
   caption.textContent=photo.caption||photo.title;count.textContent=(index+1)+' / '+photos.length;original.href=photo.src;
   previous.disabled=next.disabled=photos.length<2;
  };
  stage.addEventListener('click',e=>{
   const link=e.target.closest('a[data-cv-photo]');
   if(!link||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button!==0)return;
   const i=photos.findIndex(p=>p.src===link.dataset.cvPhoto);if(i<0)return;
   e.preventDefault();returnFocus=link;show(i);dialog.showModal();document.documentElement.classList.add('cv-gallery-open');close.focus();
  });
  close.addEventListener('click',()=>dialog.close());previous.addEventListener('click',()=>show(index-1));next.addEventListener('click',()=>show(index+1));
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  dialog.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();show(index-1);}if(e.key==='ArrowRight'){e.preventDefault();show(index+1);}});
  dialog.addEventListener('close',()=>{document.documentElement.classList.remove('cv-gallery-open');returnFocus?.focus({preventScroll:true});returnFocus=null;});
 }
 return {CATEGORIES,MODES,TOPICS,flatten,highlight,filterGroups,cumulative,topicHistories,topicMatch,nearestYear,photosFor,mount};
});
