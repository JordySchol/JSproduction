/* Research archive: searchable titles, topic tags, publication types and years.
   All scholarly records stay in the HTML, and remain readable without JavaScript. */
(()=>{
 'use strict';
 const search=document.getElementById('archive-search');
 const year=document.getElementById('archive-year');
 const topicSelect=document.getElementById('archive-topic');
 const clear=document.getElementById('archive-clear');
 const count=document.getElementById('archive-count');
 const categories=[...document.querySelectorAll('.archive-filter-tabs [data-category]')];
 const topicPresets=[...document.querySelectorAll('.topic-preset[data-topic]')];
 const sections=[...document.querySelectorAll('.archive-section')];
 const rows=[...document.querySelectorAll('.archive-record')];
 if(!search||!year||!topicSelect||!count||!rows.length)return;
 const collator=new Intl.Collator('en',{sensitivity:'base'});
 const tagsOf=row=>(row.dataset.tags||'').split('|').filter(Boolean);
 const tallies=new Map();
 rows.forEach(row=>tagsOf(row).forEach(tag=>tallies.set(tag,(tallies.get(tag)||0)+1)));
 const tags=[...tallies.keys()].sort(collator.compare);
 const years=[...new Set(rows.map(row=>row.dataset.year).filter(Boolean))].sort((a,b)=>Number(b)-Number(a));
 years.forEach(value=>{
  const option=document.createElement('option');
  option.value=value;option.textContent=value;year.append(option);
 });
 tags.forEach(value=>{
  const option=document.createElement('option');
  option.value=value;option.textContent=value+' ('+tallies.get(value)+')';topicSelect.append(option);
 });
 let category='all';
 let topic='';
 function render(){
  const q=search.value.toLocaleLowerCase().trim();
  const selectedYear=year.value;
  let visible=0;
  rows.forEach(row=>{
   const belongs=category==='all'||row.closest('.archive-section')?.id===category;
   const yearMatch=!selectedYear||row.dataset.year===selectedYear;
   const textMatch=!q||(row.dataset.search||'').toLocaleLowerCase().includes(q);
   const topicMatch=!topic||tagsOf(row).includes(topic);
   const show=belongs&&yearMatch&&textMatch&&topicMatch;
   row.hidden=!show;
   if(show)visible++;
  });
  sections.forEach(section=>{
   const inCategory=category==='all'||section.id===category;
   section.hidden=!inCategory;
   const note=section.querySelector('.empty-section');
   if(note)note.hidden=!inCategory||!!section.querySelector('.archive-record:not([hidden])');
  });
  categories.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.category===category)));
  topicPresets.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.topic===topic)));
  document.querySelectorAll('.pub-tag').forEach(button=>{
   button.setAttribute('aria-pressed',String(button.dataset.topic===topic));
   button.setAttribute('title',button.dataset.topic===topic?'Clear topic filter':'See all research on '+button.dataset.topic);
  });
  if(topicSelect.value!==topic)topicSelect.value=topic;
  count.textContent=visible+' of '+rows.length+' research outputs'+(topic?' · '+topic:'');
 }
 function chooseTopic(value,{resetOtherFilters=false,scrollToTop=false}={}){
  topic=topic===value?'':value;
  if(resetOtherFilters){
   category='all';search.value='';year.value='';
  }
  render();
  if(scrollToTop){
   const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   document.querySelector('.archive-controls')?.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});
  }
 }
 categories.forEach(button=>button.addEventListener('click',()=>{category=button.dataset.category;render()}));
 topicPresets.forEach(button=>button.addEventListener('click',()=>chooseTopic(button.dataset.topic,{resetOtherFilters:true})));
 topicSelect.addEventListener('change',()=>{topic=topicSelect.value;render()});
 search.addEventListener('input',render);
 year.addEventListener('change',render);
 clear.addEventListener('click',()=>{
  search.value='';year.value='';topic='';category='all';render();search.focus();
 });
 document.querySelector('.archive-section')?.parentElement?.addEventListener('click',event=>{
  const button=event.target.closest?.('.pub-tag[data-topic]');
  if(!button)return;
  chooseTopic(button.dataset.topic,{resetOtherFilters:true,scrollToTop:true});
 });
 document.querySelectorAll('.archive-stat[href^="#"]').forEach(link=>{
  link.addEventListener('click',()=>{
   const id=link.getAttribute('href').slice(1);
   if(!sections.some(section=>section.id===id))return;
   category=id;topic='';search.value='';year.value='';render();
  });
 });
 render();
})();
