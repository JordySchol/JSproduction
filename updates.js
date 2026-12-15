/* Research news, read from the curated updates.json file. All static cards remain accessible without JavaScript. */
(()=>{
'use strict';
const feeds=[...document.querySelectorAll('[data-updates-feed]')];
if(!feeds.length)return;
const buttons=[...document.querySelectorAll('[data-news-filter]')];
const select=document.querySelector('#news-year-filter');
const result=document.querySelector('#news-results');
const monthFmt=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
const monthLabel=date=>monthFmt.format(new Date(date+'-01T12:00:00Z'));
let currentCategory='all';
let currentYear='';
let allItems=[];
function element(tag,cls,txt){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(typeof txt==='string')node.textContent=txt;
 return node;
}
function makeCard(item,featured=false){
 const card=element('article','news-card'+(featured?' news-card-featured':''));
 card.dataset.newsCategory=item.category;
 card.dataset.newsYear=item.date.slice(0,4);
 const a=element('a','news-card-link');
 a.href=item.url;
 if(item.url.startsWith('https://')){a.target='_blank';a.rel='noopener noreferrer'}
 const media=element('div','news-media');
 const img=document.createElement('img');
 img.src=item.image;img.alt=item.imageAlt||'Editorial illustration accompanying this news item';
 img.loading='lazy';img.decoding='async';img.width=880;img.height=520;
 media.append(img);
 const content=element('div','news-content');
 const meta=element('div','news-meta');
 meta.append(element('span','news-type',item.category));
 const time=element('time','',monthLabel(item.date));time.dateTime=item.date;
 meta.append(time);
 const h=element('h3','',item.title);
 const desc=element('p','',item.summary);
 const action=element('span','news-link',item.label+' ↗');
 content.append(meta,h,desc,action);
 a.append(media,content);card.append(a);return card;
}
function applyFilters(){
 const active=document.querySelector('.news-archive');
 if(!active)return;
 let count=0;
 active.querySelectorAll('.news-card').forEach(card=>{
  const show=(currentCategory==='all'||card.dataset.newsCategory===currentCategory)&&(!currentYear||card.dataset.newsYear===currentYear);
  card.hidden=!show;if(show)count++;
  card.classList.toggle('news-card-featured',show&&count===1&&currentCategory==='all'&&!currentYear);
 });
 buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.newsFilter===currentCategory)));
 if(result)result.textContent=count+' news stories';
}
buttons.forEach(b=>b.addEventListener('click',()=>{currentCategory=b.dataset.newsFilter;applyFilters()}));
if(select)select.addEventListener('change',()=>{currentYear=select.value;applyFilters()});
function setYears(items){
 if(!select)return;
 const years=[...new Set(items.map(x=>x.date.slice(0,4)))].sort((a,b)=>Number(b)-Number(a));
 select.replaceChildren();
 const all=element('option','', 'All years');all.value='';select.append(all);
 years.forEach(year=>{const option=element('option','',year);option.value=year;select.append(option)});
 select.value=currentYear;
}
const valid=item=>item&&/^20\d\d-(0[1-9]|1[0-2])$/.test(item.date)&&['Awards','Publications','Conferences','Grants'].includes(item.category)&&typeof item.title==='string'&&typeof item.summary==='string'&&typeof item.image==='string'&&/^news-images\/[a-z-]+\.svg$/.test(item.image)&&typeof item.url==='string'&&(/^(https:\/\/|[\w-]+\.html(?:#[-\w]+)?)$/.test(item.url));
fetch('updates.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Cannot load updates');return r.json()}).then(items=>{
 if(!Array.isArray(items))return;
 allItems=items.filter(valid).sort((a,b)=>b.date.localeCompare(a.date));
 if(!allItems.length)return;
 feeds.forEach(feed=>{
  const limit=Number(feed.dataset.limit)||allItems.length;
  const archive=feed.classList.contains('news-archive');
  const frag=document.createDocumentFragment();
  allItems.slice(0,limit).forEach((item,index)=>frag.append(makeCard(item,archive&&index===0)));
  feed.replaceChildren(frag);
 });
 setYears(allItems);applyFilters();
}).catch(()=>{
 const fallback=[...document.querySelectorAll('.news-archive .news-card')];
 if(fallback.length){
  const years=[...new Set(fallback.map(x=>x.dataset.newsYear))].sort((a,b)=>Number(b)-Number(a));
  if(select)years.forEach(y=>{const o=element('option','',y);o.value=y;select.append(o)});
  applyFilters();
 }
});
})();
