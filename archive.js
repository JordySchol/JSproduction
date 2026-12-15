/* Publication archive: static records remain accessible and searchable without network calls. */
(()=>{
 'use strict';
 const input=document.getElementById('archive-search');
 const select=document.getElementById('archive-year');
 const clear=document.getElementById('archive-clear');
 const count=document.getElementById('archive-count');
 const tabs=[...document.querySelectorAll('.archive-filter-tabs [data-category]')];
 const sections=[...document.querySelectorAll('.archive-section')];
 const rows=[...document.querySelectorAll('.archive-record')];
 if(!input||!select||!count||!rows.length)return;
 const years=[...new Set(rows.map(row=>row.dataset.year))].sort((a,b)=>Number(b)-Number(a));
 years.forEach(year=>{const option=document.createElement('option');option.value=year;option.textContent=year;select.append(option)});
 let category='all';
 function render(){
   const q=input.value.toLocaleLowerCase().trim();
   const yr=select.value;let visible=0;
   rows.forEach(row=>{
     const section=row.closest('.archive-section');
     const show=(category==='all'||section.id===category)&&(!yr||row.dataset.year===yr)&&(!q||row.dataset.search.includes(q));
     row.hidden=!show;if(show)visible++;
   });
   sections.forEach(section=>{
     const matchCategory=category==='all'||section.id===category;
     section.hidden=!matchCategory;
     const note=section.querySelector('.empty-section');
     if(note)note.hidden=!matchCategory||!!section.querySelector('.archive-record:not([hidden])');
   });
   tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.category===category)));
   count.textContent=visible+' of '+rows.length+' research outputs';
 }
 tabs.forEach(tab=>tab.addEventListener('click',()=>{category=tab.dataset.category;render()}));
 input.addEventListener('input',render);
 select.addEventListener('change',render);
 clear.addEventListener('click',()=>{input.value='';select.value='';category='all';render();input.focus()});
 document.querySelectorAll('.archive-stat[href^="#"]').forEach(link=>{
   link.addEventListener('click',()=>{category=link.getAttribute('href').slice(1);render()})
 });
 render();
})();
