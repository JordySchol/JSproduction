/* News feed: keeps homepage teasers and the archive in sync with updates.json. */
(()=>{
 'use strict';
 const feeds=[...document.querySelectorAll('[data-updates-feed]')];
 if(!feeds.length)return;
 const fmt=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 const build=(item)=>{
   const article=document.createElement('article');article.className='news-card';
   const type=document.createElement('span');type.className='news-type';type.textContent=item.type;
   const date=document.createElement('time');date.dateTime=item.date;date.textContent=fmt.format(new Date(item.date+'T12:00:00Z'));
   const meta=document.createElement('div');meta.className='news-meta';meta.append(type,date);
   const h=document.createElement('h3');h.textContent=item.title;
   const desc=document.createElement('p');desc.textContent=item.summary;
   const action=document.createElement('span');action.className='news-link';action.textContent=item.label+' ↗';
   const a=document.createElement('a');a.className='news-card-link';a.href=item.url;
   if(/^https:\/\//.test(item.url)){a.target='_blank';a.rel='noopener noreferrer'}
   a.append(meta,h,desc,action);article.append(a);return article;
 };
 fetch('updates.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('News feed unavailable');return r.json()}).then(items=>{
   if(!Array.isArray(items))return;
   const valid=items.filter(x=>x&&typeof x.title==='string'&&typeof x.summary==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&typeof x.type==='string'&&typeof x.label==='string'&&typeof x.url==='string'&&(/^(https:\/\/|[\w-]+\.html(?:#[-\w]+)?)$/.test(x.url))).sort((a,b)=>b.date.localeCompare(a.date));
   if(!valid.length)return;
   feeds.forEach(feed=>{
     const limit=Number(feed.getAttribute('data-limit'))||valid.length;
     const fragment=document.createDocumentFragment();
     valid.slice(0,limit).forEach(item=>fragment.append(build(item)));
     feed.replaceChildren(fragment);
   });
 }).catch(()=>{/* Keep rendered HTML available when offline. */});
})();
