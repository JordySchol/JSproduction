/* Enhances the already complete 16-story static archive. Never removes or reloads stories. */
(()=>{
 'use strict';
 const archive=document.querySelector('.news-archive');
 if(!archive)return;
 const cards=[...archive.querySelectorAll('.news-card')];
 const tabs=[...document.querySelectorAll('[data-news-filter]')];
 const yearSelect=document.getElementById('news-year-filter');
 const result=document.getElementById('news-results');
 if(!cards.length)return;
 const years=[...new Set(cards.map(card=>card.dataset.newsYear).filter(Boolean))].sort((a,b)=>Number(b)-Number(a));
 if(yearSelect){
   const previous=yearSelect.value;
   yearSelect.replaceChildren();
   const all=document.createElement('option');all.value='';all.textContent='All years';yearSelect.append(all);
   years.forEach(y=>{const o=document.createElement('option');o.value=y;o.textContent=y;yearSelect.append(o)});
   if(years.includes(previous))yearSelect.value=previous;
 }
 let category='all';
 function apply(){
   const selectedYear=yearSelect?yearSelect.value:'';
   let shown=0;
   cards.forEach(card=>{
     const keep=(category==='all'||card.dataset.newsCategory===category)&&(!selectedYear||card.dataset.newsYear===selectedYear);
     card.hidden=!keep;
     if(keep)shown++;
   });
   tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.newsFilter===category)));
   if(result)result.textContent=shown+' of '+cards.length+' news stories';
 }
 tabs.forEach(tab=>tab.addEventListener('click',()=>{category=tab.dataset.newsFilter||'all';if(yearSelect)yearSelect.value='';apply()}));
 if(yearSelect)yearSelect.addEventListener('change',()=>{category='all';apply()});
 const reset=document.getElementById('news-show-all');
 if(reset)reset.addEventListener('click',()=>{category='all';if(yearSelect)yearSelect.value='';apply()});
 apply();
})();
