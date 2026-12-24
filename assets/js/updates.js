/* Curated news stays authoritative. Additional news is derived only from approved journal records.
   Frozen DOI baseline prevents the original bibliography from being added as 50 new news stories. */
(()=>{
 'use strict';
 const baseline=new Set(["10.1007/s00586-026-10373-w","10.1038/s41536-026-00491-w","10.1002/jsp2.70187","10.1177/21925682261447888","10.14245/ns.26420332.0166","10.1186/s12929-026-01220-7","10.14245/ns.2551584.792","10.2106/jbjs.24.01205","10.3390/app15126660","10.3389/fsurg.2025.1547829","10.3390/cells13231984","10.3390/ijms25158335","10.3390/jdb12030018","10.4103/isj.isj_17_24","10.1038/s41598-024-62792-8","10.1002/jsp2.1348","10.3928/24748307-20240515-02","10.1007/s00586-024-08163-3","10.1016/j.redox.2024.103091","10.1002/jsp2.1296","10.3390/ijms242316713","10.3390/ijms241512289","10.1016/j.wneu.2023.06.144","10.1177/21925682221147867","10.1002/jsp2.1238","10.1016/j.xnsj.2022.100195","10.1002/jsp2.1228","10.1002/jsp2.1223","10.3390/medicina58091284","10.3390/diagnostics12020551","10.3390/medicina58020267","10.1002/jsp2.1147","10.1002/jsp2.1150","10.3390/ijms22094723","10.3390/app11083673","10.3390/app11083309","10.3171/2020.9.spine201486","10.3171/case20110","10.3171/2020.8.spine201232","10.3171/2021.3.spine21368","10.14245/ns.2040040.020","10.1089/ten.tec.2018.0375","10.22603/ssrr.2019-0019","10.1002/jsp2.1050","10.1007/s00264-018-4223-1","10.1002/jsp2.1018","10.1002/jsp2.1013","10.2217/rme-2016-0168","10.1016/j.jot.2017.02.001","10.1016/j.jot.2017.02.002"]);
 const archive=document.querySelector('.news-archive');
 if(!archive)return;
 const tabs=[...document.querySelectorAll('[data-news-filter]')];
 const yearSelect=document.getElementById('news-year-filter');
 const result=document.getElementById('news-results');
 const search=document.getElementById('news-search-input');
 let category='all';
 const list=()=>[...archive.querySelectorAll('.news-card')];
 function doiNorm(value){
  const doi=String(value||'').trim().toLowerCase().replace(/^https?:\/\/(?:dx\.)?doi\.org\//,'');
  return /^10\.\d{4,9}\/[a-z0-9.()_+;:/-]+$/i.test(doi)?doi:'';
 }
 function refreshYears(){
  const years=[...new Set(list().map(card=>card.dataset.newsYear).filter(Boolean))].sort((a,b)=>Number(b)-Number(a));
  if(yearSelect){
   const previous=yearSelect.value;
   yearSelect.replaceChildren();
   const all=document.createElement('option');all.value='';all.textContent='All years';yearSelect.append(all);
   years.forEach(y=>{const o=document.createElement('option');o.value=y;o.textContent=y;yearSelect.append(o)});
   if(years.includes(previous))yearSelect.value=previous;
  }
 }
 function apply(){
  const cards=list(),selectedYear=yearSelect?yearSelect.value:'';
  const terms=(search?.value||'').toLowerCase().trim().split(/\s+/).filter(Boolean);
  let shown=0;
  cards.forEach(card=>{
   const searchable=[card.querySelector('h3')?.textContent,card.querySelector('.news-content p')?.textContent,card.querySelector('.news-expanded-detail')?.textContent,card.dataset.newsYear,card.dataset.newsCategory].join(' ').toLowerCase();
   const keep=(category==='all'||card.dataset.newsCategory===category)&&(!selectedYear||card.dataset.newsYear===selectedYear)&&terms.every(term=>searchable.includes(term));
   card.hidden=!keep;if(keep)shown++;
  });
  tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.newsFilter===category)));
  if(result)result.textContent=shown+' of '+cards.length+' news stories';
  archive.setAttribute('aria-label','Complete news archive, '+cards.length+' stories');
 }
 tabs.forEach(tab=>tab.addEventListener('click',()=>{category=tab.dataset.newsFilter||'all';apply()}));
 if(yearSelect)yearSelect.addEventListener('change',apply);
 if(search)search.addEventListener('input',apply);
 const reset=document.getElementById('news-show-all');
 if(reset)reset.addEventListener('click',()=>{category='all';if(yearSelect)yearSelect.value='';apply()});
 refreshYears();apply();
 const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!=null)node.textContent=String(text);return node};
 const urlFor=doi=>'https://doi.org/'+doi.split('/').map(encodeURIComponent).join('/');
 function anchor(cls,href,label){
  const a=el('a',cls,label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;
 }
 async function getJson(path){
  try{const r=await fetch(path,{credentials:'same-origin',cache:'no-cache'});return r.ok?await r.json():null}catch(_){return null}
 }
 function announcedDois(){
  const set=new Set(baseline);
  for(const card of list()){
   if(card.dataset.newsCategory!=='Publications')continue;
   for(const a of card.querySelectorAll('a[href]')){
    const doi=doiNorm(a.getAttribute('href'));
    if(doi)set.add(doi);
   }
   const doi=doiNorm(card.dataset.newsDoi);if(doi)set.add(doi);
  }
  return set;
 }
 function chooseNew(data,seen){
  const unique=new Set(seen),news=[];
  if(!Array.isArray(data))return news;
  for(const record of data){
   if(!record||typeof record!=='object')continue;
   const doi=doiNorm(record.doi||record.url),title=typeof record.title==='string'?record.title.trim():'';
   if(!doi||!title||unique.has(doi))continue;
   const year=Number(record.year);
   if(!Number.isInteger(year)||year<1900||year>new Date().getFullYear()+1)continue;
   news.push({...record,doi,title,year});unique.add(doi);
  }
  return news;
 }
 function validPdf(path){return typeof path==='string'&&/^assets\/papers\/[a-z0-9_-]+\.pdf$/i.test(path)?path:null}
 function validPreview(path){return typeof path==='string'&&/^news-images\/papers\/[a-z0-9_-]+\.(?:webp|png|jpe?g)$/i.test(path)?path:null}
 async function availablePapers(){
  const data=await getJson('data/pdf-reader-metadata.json');
  const lookup=new Map();
  for(const [slug,meta] of Object.entries(data?.records||{})){
   const doi=doiNorm(meta?.doi);
   if(doi&&/^[a-z0-9_-]+$/i.test(slug))lookup.set(doi,{...meta,pdf:'assets/papers/'+slug+'.pdf'});
  }
  // Use the same local-PDF mapping as the publication archive, including PDFs added after the reader's metadata snapshot.
  // Parse the existing JSON object as data; do not execute or evaluate the fetched script.
  try{
   const r=await fetch('assets/js/publication-tools.js',{credentials:'same-origin',cache:'no-cache'});
   if(r.ok){
    const code=await r.text(),match=code.match(/const localPdfs\s*=\s*(\{[^;]*\});/);
    if(match){
     const map=JSON.parse(match[1]);
     for(const [key,slug] of Object.entries(map)){
      const doi=doiNorm(key);
      if(doi&&typeof slug==='string'&&/^[a-z0-9_-]+$/i.test(slug))lookup.set(doi,{...(lookup.get(doi)||{}),pdf:'assets/papers/'+slug+'.pdf'});
     }
    }
   }
  }catch(_){}
  return lookup;
 }
 function recordDate(record,metadata){
  const raw=metadata?.published||record.published||record.publicationDate||record.date;
  if(typeof raw==='string'&&/^\d{4}-\d{2}(-\d{2})?$/.test(raw)){
   const precision=metadata?.precision;
   if(precision==='year')return raw.slice(0,4);
   if(precision==='month')return raw.slice(0,7);
   if(raw.length===7||raw.length===10){
    const date=new Date(raw.length===7?raw+'-01T00:00:00Z':raw+'T00:00:00Z');
    if(!Number.isNaN(date.getTime())&&date.toISOString().slice(0,raw.length)===raw)return raw;
   }
  }
  return String(record.year);
 }
 function displayDate(date){
  if(date.length===4)return date;
  const d=new Date(date.length===7?date+'-01T00:00:00Z':date+'T00:00:00Z');
  return new Intl.DateTimeFormat('en-GB',{year:'numeric',month:'long',...(date.length===10?{day:'numeric'}:{}),timeZone:'UTC'}).format(d);
 }
 function buildCard(record,metadata){
  const paper=validPdf(record.pdf||record.pdfPath)||validPdf(metadata?.pdf);
  const preview=validPreview(record.pdfPreview)|| (paper?'news-images/papers/'+paper.split('/').pop().replace(/\.pdf$/i,'.webp'):'news-images/paper.svg');
  const date=recordDate(record,metadata),journal=String(metadata?.journal||record.journal||'').trim();
  const article=el('article','news-card news-auto-publication');article.dataset.newsCategory='Publications';article.dataset.newsYear=date.slice(0,4);article.dataset.newsDoi=record.doi;
  const layout=el('div','news-card-link'),media=anchor('news-media '+(paper?'news-paper':'news-image-link'),paper||preview);
  const img=el('img');img.src=preview;img.alt=paper?'Publication preview: '+record.title:'Publication illustration';img.width=840;img.height=560;img.loading='lazy';img.decoding='async';
  if(paper){media.dataset.pdfPreview='';media.dataset.pdfTitle=record.title;media.setAttribute('aria-label','Preview PDF: '+record.title)}
  else{media.dataset.newsImage='';media.setAttribute('aria-label','Enlarge publication illustration: '+record.title)}
  media.setAttribute('aria-haspopup','dialog');
  img.addEventListener('error',()=>{
   if(img.getAttribute('src')==='news-images/paper.svg')return;
   img.src='news-images/paper.svg';img.alt='Publication illustration';
   if(!paper)media.href='news-images/paper.svg';
  });
  const hint=el('span','news-pdf-image-hint',paper?'Preview PDF ↗':'View image ↗');hint.setAttribute('aria-hidden','true');media.append(img,hint);
  const content=el('div','news-content'),dateInfo=el('div','news-meta'),time=el('time',null,displayDate(date));time.setAttribute('datetime',date);dateInfo.append(el('span','news-type','Publications'),time);
  const heading=el('h3',null,record.title);
  const topics=Array.isArray(record.tags)?record.tags.filter(x=>typeof x==='string'&&!/^(?:first|co-first) author$/i.test(x)).slice(0,3):[];
  const supplied=typeof record.summary==='string'?record.summary.trim():'';
  const firstPerson=/(?:^|\b)(?:I|my|we|our)\b/i.test(supplied)&&!/\bSchol\b/i.test(supplied);
  const safeSummary=supplied&&!/\bSchol\b/i.test(supplied)?supplied:'';
  const summary=firstPerson?supplied:(journal?'Our paper was published in '+journal+'.':'Our paper has been added to my publication archive.')+(safeSummary?' '+safeSummary:topics.length?' Research topics: '+topics.join(', ')+'.':'');
  const links=el('div','news-paper-links');links.append(anchor('news-link',urlFor(record.doi),journal?'Read in '+journal+' ↗':'Read on publisher website ↗'));
  if(paper){
   const read=anchor('news-link news-pdf-direct',paper,'Read PDF ↗');read.dataset.pdfPreview='';read.dataset.pdfTitle=record.title;read.setAttribute('aria-haspopup','dialog');links.append(read);
  }
  content.append(dateInfo,heading,el('p',null,summary),links);layout.append(media,content);article.append(layout);return article;
 }
 function sortKey(card){
  if(card.hasAttribute('data-defence'))return '2026-12-31~';
  const date=card.querySelector('time')?.getAttribute('datetime')||card.dataset.newsYear||'0000';
  return date.length===4?date+'-12-31':date.length===7?date+'-31':date;
 }
 async function addNewPublications(){
  const data=await getJson('publications.json'),newRecords=chooseNew(data,announcedDois());
  if(!newRecords.length)return;
  const lookup=await availablePapers();
  // Recheck against any hand-written announcements inserted since the initial scan.
  const pending=chooseNew(newRecords,announcedDois());
  for(const record of pending)archive.append(buildCard(record,lookup.get(record.doi)));
  if(!pending.length)return;
  // Preserve the relative order of same-date manual entries and keep the existing filters functional.
  archive.append(...list().sort((a,b)=>sortKey(b).localeCompare(sortKey(a))));
  refreshYears();apply();
 }
 async function addYouTubeVideos(){
  const data=await getJson('home-data.json');
  const channel='UCe7QXWe4YW8t9gMdBmSy6xQ';
  const records=[...(Array.isArray(data?.youtube_history)?data.youtube_history:[]),data?.youtube];
  const seen=new Set(list().map(card=>card.dataset.newsVideoId).filter(Boolean));
  for(const card of list())for(const a of card.querySelectorAll('a[href]')){
   try{const u=new URL(a.href);if(u.hostname==='www.youtube.com'||u.hostname==='youtube.com')seen.add(u.searchParams.get('v'));if(u.hostname==='youtu.be')seen.add(u.pathname.slice(1))}catch(_){}
  }
  let changed=false;
  for(const video of records){
   if(!video||video.channel_id!==channel||!/^[A-Za-z0-9_-]{11}$/.test(video.video_id||'')||seen.has(video.video_id)||typeof video.title!=='string'||!video.title.trim())continue;
   const stamp=new Date(video.published);
   if(!Number.isFinite(stamp.getTime())||stamp.getTime()>Date.now())continue;
   const date=stamp.toISOString().slice(0,10),url='https://www.youtube.com/watch?v='+video.video_id;
   const article=el('article','news-card news-auto-video');article.dataset.newsCategory='Videos';article.dataset.newsYear=date.slice(0,4);article.dataset.newsVideoId=video.video_id;article.id='news-video-'+video.video_id;
   const layout=el('div','news-card-link'),media=anchor('news-media news-video-media',url);
   const img=el('img');const expected='assets/home/youtube/'+video.video_id+'.jpg';
   img.src=video.thumbnail===expected?expected:data?.youtube?.video_id===video.video_id&&data.youtube.thumbnail==='assets/home/latest-youtube.jpg'?data.youtube.thumbnail:'news-images/video.svg';
   img.alt='Video preview: '+video.title;img.loading='lazy';img.decoding='async';img.width=880;img.height=520;
   img.addEventListener('error',()=>{if(img.getAttribute('src')!=='news-images/video.svg')img.src='news-images/video.svg'});
   media.setAttribute('aria-label','Play video: '+video.title);media.setAttribute('aria-haspopup','dialog');
   const count=video.view_count??video.views;if(count!==null&&count!==undefined&&/^\d+$/.test(String(count))&&Number.isSafeInteger(Number(count)))article.dataset.newsVideoViews=String(count);
   if(typeof video.views_at==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(video.views_at))article.dataset.newsVideoViewsAt=video.views_at;
   if(typeof video.description==='string')article.dataset.newsVideoDescription=video.description.slice(0,4000);
   media.append(img,el('span','news-video-play','▶'));
   const content=el('div','news-content'),meta=el('div','news-meta'),time=el('time',null,displayDate(date));time.dateTime=date;
   meta.append(el('span','news-type','Videos'),time);
   content.append(meta,el('h3',null,video.title),el('p',null,'I shared this video on The Basic DISC Research YouTube channel.'),anchor('news-link',url,'Watch on YouTube ↗'));
   layout.append(media,content);article.append(layout);archive.append(article);seen.add(video.video_id);changed=true;
  }
  if(changed){archive.append(...list().sort((a,b)=>sortKey(b).localeCompare(sortKey(a))));refreshYears();apply();}
 }
 addYouTubeVideos().catch(()=>{});
 addNewPublications().catch(()=>{}); // A temporary data failure never removes the curated archive.
})();
