/* Research archive: search by text, topic tags and year.
   Output types are already grouped into separate visible sections. */
(()=>{
 'use strict';
 const normalize=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const searchableText=row=>normalize([
  row.dataset.search,row.dataset.doi,row.dataset.tags,row.dataset.authorSearch,
  ...[...row.querySelectorAll('.pub-title,.pub-journal,.pub-authors,.pub-author-full,.pub-all-authors-panel,.conference-authors,.conference-all-authors')].map(el=>el.textContent)
 ].join(' '));
 const matchesText=(row,tokens)=>{const haystack=searchableText(row);return tokens.every(token=>haystack.includes(token));};
 const numeric=v=>{
  if(typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v.trim().replace(/,(?=\d{3}(?:,|\.|$))/g,'')))v=Number(v.trim().replace(/,/g,''));
  return typeof v==='number'&&Number.isFinite(v)&&v>=0?v:-1;
 };
 const scoreFromLabel=value=>{
  const match=String(value||'').match(/\baltmetric\s+(?:attention\s+)?score\s*(?:of\s+|is\s+|[:=]\s*)?(\d[\d,]*(?:\.\d+)?)/i);
  return match?numeric(match[1]):-1;
 };
 function badgeScore(badge){
  if(!badge)return -1;
  const nodes=[badge,...badge.querySelectorAll('*')];
  // Read only the score exposed by Altmetric's own badge, never DOI digits,
  // individual mention counts, image filenames, or unrelated metric badges.
  for(const node of nodes){
   for(const name of ['data-altmetric-score','data-score']){
    const value=numeric(node.getAttribute?.(name));if(value>=0)return value;
   }
   for(const name of ['aria-label','alt','title']){
    const value=scoreFromLabel(node.getAttribute?.(name));if(value>=0)return value;
   }
  }
  for(const node of badge.querySelectorAll('.altmetric-score,.altmetric-embed-score,[class*="attention-score"]')){
   const value=numeric(node.textContent);if(value>=0)return value;
  }
  const svgText=[...badge.querySelectorAll('svg text')].map(node=>numeric(node.textContent)).filter(v=>v>=0);
  if(svgText.length===1)return svgText[0];
  const plain=numeric(badge.textContent);if(plain>=0)return plain;
  // Some versions of the embedded badge use an open shadow root.
  for(const node of nodes){if(node.shadowRoot){const value=badgeScore(node.shadowRoot);if(value>=0)return value;}}
  return -1;
 }
 const compareMetric=(a,b,originalA,originalB)=>numeric(b)-numeric(a)||originalA-originalB;
 if(typeof module==='object'&&module.exports)module.exports={normalize,searchableText,matchesText,numeric,scoreFromLabel,badgeScore,compareMetric};
 if(typeof document==='undefined')return;
 const search=document.getElementById('archive-search');
 const year=document.getElementById('archive-year');
 const topicSelect=document.getElementById('archive-topic');
 const clear=document.getElementById('archive-clear');
 const count=document.getElementById('archive-count');
 const topicPresets=[...document.querySelectorAll('.topic-preset[data-topic]')];

 const awardButtons=[...document.querySelectorAll('.pub-award-indicator')];
 function closeAwardTooltips(){
  awardButtons.forEach(button=>{
   button.setAttribute('aria-expanded','false');
   button.closest('.pub-award-wrapper')?.removeAttribute('data-award-open');
  });
 }
 awardButtons.forEach(button=>button.addEventListener('click',event=>{
  event.stopPropagation();
  const wrapper=button.closest('.pub-award-wrapper');
  const open=wrapper?.getAttribute('data-award-open')!=='true';
  closeAwardTooltips();
  if(open&&wrapper){
   wrapper.setAttribute('data-award-open','true');
   button.setAttribute('aria-expanded','true');
  }
 }));
 document.addEventListener('click',event=>{
  if(!event.target.closest?.('.pub-award-wrapper'))closeAwardTooltips();
 });
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
   closeAwardTooltips();
   if(document.activeElement?.classList?.contains('pub-award-indicator'))document.activeElement.blur();
  }
 });

 const sections=[...document.querySelectorAll('.archive-section')];
 const currentRows=()=>[...document.querySelectorAll('.archive-record')];
 let rows=currentRows();
 const featured=document.querySelector('.featured-publications');
 if(!search||!year||!topicSelect||!count||!rows.length)return;
 const collator=new Intl.Collator('en',{sensitivity:'base'});
 const tagsOf=row=>[...new Set([...(row.dataset.tags||'').split('|').map(t=>t.trim()).filter(Boolean),...(row.querySelector('.pub-award-indicator,.pub-tag-award,[data-award]')?['Award-winning']:[])])];
 const OA_TOPIC='Open-access PDF';
 /* Tag counts are derived from the current archive records, never manually maintained. */
 const getTallies=()=>{
  rows=currentRows();
  const counts=new Map();
  rows.forEach(row=>new Set(tagsOf(row)).forEach(tag=>counts.set(tag,(counts.get(tag)||0)+1)));
  return counts;
 };
 function refreshCategoryCounts(){
  sections.forEach(section=>{
   const entries=[...section.querySelectorAll('.archive-record')];
   const total=entries.length, pending=entries.filter(row=>row.dataset.kind==='in-press').length;
   const value=section.id==='journals'&&pending?(total-pending)+' + '+pending:String(total);
   const counter=document.querySelector('.archive-stat[href="#'+section.id+'"] strong');
   if(counter)counter.textContent=value;
   const eyebrow=section.querySelector('.archive-heading .eyebrow');
   if(eyebrow){const name=eyebrow.textContent.split(' / ')[0];eyebrow.textContent=name+' / '+(section.id==='journals'?((total-pending)+' published'+(pending?' + '+pending+' in press':'')):total+' '+(total===1?'entry':'entries'));}
  });
 }
 const sort=document.createElement('select');
 sort.id='archive-sort';sort.setAttribute('aria-label','Sort research outputs');
 [['default','Default order'],['newest','Newest first'],['oldest','Oldest first'],['title','Title A–Z'],['citations','Most cited (Dimensions)'],['altmetric','Highest Altmetric score']].forEach(([value,label])=>sort.add(new Option(label,value)));
 year.after(sort);
 const sortNote=document.createElement('p');sortNote.className='external-service-note';sortNote.setAttribute('role','status');sortNote.hidden=true;sort.parentElement.after(sortNote);
 const initialOrder=new WeakMap();currentRows().forEach((row,i)=>initialOrder.set(row,i));
 const doiOf=row=>(row.dataset.doi||'').trim().toLowerCase();
 let metrics=new Map(),snapshotDate='',historyPromise;
 const altScores=new Map();
 let historyLoaded=false, badgeRefresh=0, badgePoll=0;
 function loadHistory(){
  return historyPromise||(historyPromise=fetch('impact-data/history.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('history');return r.json()}).then(data=>{
   const latest=(data.snapshots||[]).filter(x=>x.papers&&Object.keys(x.papers).length).sort((a,b)=>String(a.date).localeCompare(String(b.date))).at(-1);
   metrics=new Map(Object.entries(latest?.papers||{}).map(([doi,p])=>[doi.toLowerCase(),p]));snapshotDate=latest?.date||'';historyLoaded=true;
  }).catch(()=>{historyPromise=null;}));
 }
 function score(row,mode){const p=metrics.get(doiOf(row));return mode==='citations'?numeric(p?.dimensions_citations):numeric(altScores.get(doiOf(row))??p?.altmetric_score);}
 function applySort(){
  sections.forEach(section=>{
   const list=section.querySelector('.pub-list');if(!list)return;
   if(['citations','altmetric'].includes(sort.value)&&section.id!=='journals')return;
   const entries=[...list.children].filter(row=>row.matches('.archive-record'));
   entries.sort((a,b)=>sort.value==='title'?collator.compare(a.querySelector('.pub-title')?.textContent||'',b.querySelector('.pub-title')?.textContent||''):sort.value==='oldest'?Number(a.dataset.year)-Number(b.dataset.year):sort.value==='newest'?Number(b.dataset.year)-Number(a.dataset.year):['citations','altmetric'].includes(sort.value)?compareMetric(score(a,sort.value),score(b,sort.value),initialOrder.get(a)??Infinity,initialOrder.get(b)??Infinity):(initialOrder.get(a)??Infinity)-(initialOrder.get(b)??Infinity));
   const before=[...list.children].filter(row=>row.matches('.archive-record'));
   if(entries.some((row,i)=>row!==before[i]))entries.forEach(row=>list.append(row));
  });render();
 }
 function collectBadgeScores(){
  if(!window.SitePrivacy?.allows('external'))return false;
  let changed=false;
  currentRows().filter(row=>row.dataset.kind==='journal').forEach(row=>{
   const doi=doiOf(row), value=badgeScore(row.querySelector('.altmetric-embed'));
   if(doi&&value>=0&&altScores.get(doi)!==value){altScores.set(doi,value);changed=true;}
  });
  return changed;
 }
 function showMetricStatus(){
  const mode=sort.value;
  if(!['citations','altmetric'].includes(mode))return;
  const journalRows=currentRows().filter(row=>row.dataset.kind==='journal');
  const known=journalRows.filter(row=>score(row,mode)>=0).length;
  sortNote.hidden=false;
  if(!known){
   sortNote.textContent=mode==='altmetric'
    ?(!window.SitePrivacy?.allows('external')?'Allow external research services to load Altmetric badges.':'Waiting for Altmetric badges; scores not supplied by Altmetric remain unavailable.')
    :(historyLoaded?'No citation data available for this sort.':'Loading publication metrics…');
   return;
  }
  sortNote.textContent=(mode==='citations'?'Dimensions citation snapshot '+snapshotDate:'Altmetric scores')+' · '+known+' of '+journalRows.length+' journal papers measured; unavailable scores appear last.';
 }
 function refreshBadgeSort(){
  badgeRefresh=0;
  if(sort.value!=='altmetric')return;
  if(collectBadgeScores())applySort();
  showMetricStatus();
 }
 function queueBadgeSort(){
  if(sort.value==='altmetric'&&!badgeRefresh)badgeRefresh=window.setTimeout(refreshBadgeSort,80);
 }
 // Badge loading is asynchronous and may finish in any order. Observe the
 // existing embeds rather than issuing an unauthenticated Altmetric API call.
 const badgeObserver=new MutationObserver(queueBadgeSort);
 currentRows().forEach(row=>{
  const badge=row.querySelector('.altmetric-embed');
  if(badge)badgeObserver.observe(badge,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','alt','title','data-score','data-altmetric-score']});
 });
 let sortRun=0;
 sort.addEventListener('change',async()=>{
  const run=++sortRun,mode=sort.value;
  window.clearInterval(badgePoll);badgePoll=0;
  sortNote.hidden=true;
  if(!['citations','altmetric'].includes(mode)){applySort();return;}
  if(mode==='altmetric'){
   collectBadgeScores();
   // Poll briefly as well for badge implementations with open shadow DOM.
   if(window.SitePrivacy?.allows('external')){
    let ticks=0;
    badgePoll=window.setInterval(()=>{
     refreshBadgeSort();
     if(++ticks>=60){window.clearInterval(badgePoll);badgePoll=0;}
    },1000);
   }
  }
  applySort();showMetricStatus();
  await loadHistory();
  if(run!==sortRun)return;
  if(mode==='altmetric')collectBadgeScores();
  applySort();showMetricStatus();
 });
 const tallies=getTallies();
 const tags=[...new Set([...tallies.keys(),OA_TOPIC])].sort(collator.compare);
 const refreshTagCounts=()=>{
  const counts=getTallies();
  topicPresets.forEach(button=>{
   let counter=button.querySelector('.topic-count');
   if(!counter){
    counter=document.createElement('span');
    counter.className='topic-count';
    button.append(counter);
   }
   counter.textContent=String(counts.get(button.dataset.topic)||0);
  });
  [...topicSelect.options].forEach(option=>{
   if(!option.value)return;
   option.textContent=option.value+' ('+(counts.get(option.value)||0)+')';
  });
 };
 const years=[...new Set(rows.map(row=>row.dataset.year).filter(Boolean))].sort((a,b)=>Number(b)-Number(a));
 years.forEach(value=>{
  const option=document.createElement('option');
  option.value=value;option.textContent=value;year.append(option);
 });
 tags.forEach(value=>{
  const option=document.createElement('option');
  option.value=value;option.textContent=value+' ('+tallies.get(value)+')';topicSelect.append(option);
 });
 let topic='';
 function maybeScanOA(){
  if(topic===OA_TOPIC||/open[\s-]*access|\bpdf\b/i.test(search.value))document.dispatchEvent(new Event('archive:scan-oa'));
 }
 document.addEventListener('archive:oa-updated',()=>{refreshTagCounts();render()});
 function render(){
  rows=currentRows();
  refreshCategoryCounts();
  const q=normalize(search.value);
  const tokens=q.split(/\s+/).filter(Boolean);
  const selectedYear=year.value;
  let visible=0;
  rows.forEach(row=>{
   const yearMatch=!selectedYear||row.dataset.year===selectedYear;
   const textMatch=matchesText(row,tokens);
   const topicMatch=!topic||tagsOf(row).includes(topic);
   const show=yearMatch&&textMatch&&topicMatch;
   row.hidden=!show;
   if(show)visible++;
  });
  sections.forEach(section=>{
   section.hidden=false;
   const note=section.querySelector('.empty-section');
   if(note)note.hidden=!!section.querySelector('.archive-record:not([hidden])');
  });
  topicPresets.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.topic===topic)));
  document.querySelectorAll('.pub-tag').forEach(button=>{
   button.setAttribute('aria-pressed',String(button.dataset.topic===topic));
   const awardName=button.dataset.award;
   button.setAttribute('title',awardName
     ?(button.dataset.topic===topic?'Clear award filter · ':'')+awardName
     :(button.dataset.topic===topic?'Clear topic filter':'See all research on '+button.dataset.topic));
  });
  if(topicSelect.value!==topic)topicSelect.value=topic;
  if(featured)featured.hidden=Boolean(q||selectedYear||topic);
  count.textContent=visible+' of '+rows.length+' research outputs'+(topic?' · '+topic:'');
 }
 function chooseTopic(value,{resetOtherFilters=false,scrollToTop=false}={}){
  topic=topic===value?'':value;
  if(resetOtherFilters){search.value='';year.value='';}
  render();maybeScanOA();
  if(scrollToTop){
   const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   document.querySelector('.archive-controls')?.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});
  }
 }
 topicPresets.forEach(button=>button.addEventListener('click',()=>chooseTopic(button.dataset.topic,{resetOtherFilters:true})));
 topicSelect.addEventListener('change',()=>{topic=topicSelect.value;render();maybeScanOA()});
 search.addEventListener('input',()=>{render();maybeScanOA()});
 year.addEventListener('change',render);
 clear.addEventListener('click',()=>{
  search.value='';year.value='';topic='';render();search.focus();
 });
 document.querySelector('.archive-section')?.parentElement?.addEventListener('click',event=>{
  const button=event.target.closest?.('.pub-tag[data-topic]');
  if(!button)return;
  chooseTopic(button.dataset.topic,{resetOtherFilters:true,scrollToTop:true});
 });
 document.querySelectorAll('.featured-paper[href^="#pub-"]').forEach(link=>{
  link.addEventListener('click',()=>{
   // Featured links always reveal their target, even when an archive filter is active.
   search.value='';year.value='';topic='';render();
  });
 });
 document.querySelectorAll('.archive-stat[href^="#"]').forEach(link=>{
  link.addEventListener('click',()=>{
   const id=link.getAttribute('href').slice(1);
   if(!sections.some(section=>section.id===id))return;
   // These remain section navigation links, not duplicate type filters.
   topic='';search.value='';year.value='';render();
  });
 });
 document.addEventListener('archive:authors-updated',render);
 refreshTagCounts();
 render();
 const observer=new MutationObserver(records=>{
  if(records.some(record=>record.type==='attributes'||[...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1&&(node.matches('.archive-record,.pub-award-indicator,.pub-tag-award')||node.querySelector('.archive-record,.pub-award-indicator,.pub-tag-award'))))){refreshTagCounts();render();}
 });
 sections.forEach(section=>observer.observe(section,{subtree:true,childList:true,attributes:true,attributeFilter:['data-tags','data-award']}));
})();
