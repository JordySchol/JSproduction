(() => {
'use strict';
const $=id=>document.getElementById(id);
const E=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
const safeUrl=url=>/^https:\/\//.test(url||'')?url:null;
function link(label,url,cls){
 const a=E('a',cls,label);a.href=safeUrl(url)||'#';a.target='_blank';a.rel='noopener noreferrer';return a;
}
function detailList(items,limit,render,label){
 const wrap=E('div','cv-item-list');
 items.slice(0,limit).forEach(item=>wrap.append(render(item)));
 if(items.length>limit){const details=E('details','cv-more');details.append(E('summary','', 'Show '+(items.length-limit)+' more '+label));
 const content=E('div','cv-item-list cv-expanded');items.slice(limit).forEach(item=>content.append(render(item)));details.append(content);wrap.append(details);}
 return wrap;
}
const describeDate=item=>item.start?item.start+(item.end===null?' – present':item.end===item.start?'':' – '+item.end):String(item.year||'');
function infoItem(item,kind){
 const card=E('article','cv-event-card cv-'+kind);
 const top=E('div','cv-card-meta');
 const typeLabel=E('span','cv-type',kind.replace(/-/g,' '));
 if(kind==='award'){
  const trophy=E('span','cv-award-symbol','🏆');
  trophy.setAttribute('aria-hidden','true');
  typeLabel.prepend(trophy);
 }else if(kind==='grant'){
  const grantIcon=E('span','cv-grant-symbol','✦');
  grantIcon.setAttribute('aria-hidden','true');
  typeLabel.prepend(grantIcon);
 }
 top.append(typeLabel,E('span','cv-date',describeDate(item)));
 card.append(top);
 const heading=E('h3','',item.title);
 if(item.url)card.append(link(item.title,item.url,'cv-title-link'));else card.append(heading);
 if(item.place)card.append(E('p','cv-organization',item.place+(item.location?' · '+item.location:'')));
 if(item.role)card.append(E('p','cv-sub',item.role));
 if(item.description)card.append(E('p','cv-description',item.description));
 if(item.status==='pending')card.append(E('span','cv-pending','Degree pending'));
 return card;
}
function scholarlyItem(item,type){
 const row=E('article','cv-scholarly-entry');
 const badge=E('span','cv-paper-type',type==='paper'?'PUBLICATION':type==='abstract'?'CONFERENCE':type==='chapter'?'CHAPTER':'PATENT');
 row.append(badge);
 const url=safeUrl(item.url)||safeUrl(item.sourceUrl);
 row.append(url?link(item.title,url,'cv-scholarly-title'):E('span','cv-scholarly-title',item.title));
 row.append(E('span','cv-scholarly-meta',[item.journal||item.conference||item.publisher||item.family,item.country].filter(Boolean).join(' · ')));
 return row;
}
function renderProfiles(profile){
 const host=$('cv-profiles');if(!host)return;
 host.replaceChildren();
 profile.profiles.forEach(item=>{
  const a=link(item.name,item.url,'cv-profile-link');
  const img=E('img','cv-profile-logo');img.src='https://www.google.com/s2/favicons?domain='+encodeURIComponent(item.domain)+'&sz=64';
  img.alt='';img.loading='lazy';img.width=21;img.height=21;
  a.prepend(img);host.append(a);
 });
}
function renderDynamic(data,pubs,outputs){
 const host=$('cv-dynamic-track');if(!host)return;
 const groups=new Map();
 function group(year){if(!groups.has(year))groups.set(year,{left:[],right:[]});return groups.get(year);}
 [['experience','Position'],['education','Education'],['service','Service'],['awards','Award'],['grants','Grant']].forEach(([key,kind])=>
  (data[key]||[]).forEach(item=>group(item.year||item.start).left.push({item,kind})));
 (outputs.patents||[]).forEach(item=>group(item.year).left.push({item:{title:item.title,year:item.year,place:item.family,url:item.url},kind:'Patent'}));
 pubs.forEach(p=>{if(p.year)group(p.year).right.push({item:p,type:'paper'});});
 (outputs.abstracts||[]).forEach(p=>{if(p.year)group(p.year).right.push({item:p,type:'abstract'});});
 (outputs.chapters||[]).forEach(p=>{if(p.year)group(p.year).right.push({item:p,type:'chapter'});});
 const years=[...groups.keys()].filter(Number.isInteger).sort((a,b)=>b-a);
 host.replaceChildren();
 years.forEach(year=>{
  const g=groups.get(year),section=E('section','cv-year');
  section.id='cv-year-'+year;
  const mark=E('div','cv-year-marker',year===years[0]?'NOW · '+year:String(year));section.append(mark);
  const left=E('div','cv-side cv-life'),right=E('div','cv-side cv-science');
  left.append(E('h2','cv-side-title','Career & milestones'));
  if(g.right.length)right.append(E('h2','cv-side-title','Research & conferences'));
  if(g.left.length)left.append(detailList(g.left,5,x=>infoItem(x.item,x.kind.toLowerCase()),'milestones'));
  else left.append(E('p','cv-year-empty','Research in progress'));
  g.right.sort((a,b)=>({'paper':0,'chapter':1,'abstract':2}[a.type]-{'paper':0,'chapter':1,'abstract':2}[b.type]));
  if(g.right.length)right.append(detailList(g.right,4,x=>scholarlyItem(x.item,x.type),'research outputs'));
  section.append(left,right);host.append(section);
 });
 // Early education and personal origin close the reverse-chronological story.
 // Do not assign an invented year to secondary school attendance.
 (data.earlyLife||[]).forEach(item=>{
   const section=E('section','cv-year cv-early-year');
   const yearLabel=item.dateLabel||String(item.year||'Early years');
   section.id=item.year?'cv-year-'+item.year:'cv-year-early';
   section.append(E('div','cv-year-marker',item.year?String(item.year):'EARLY YEARS'));
   const left=E('div','cv-side cv-life');
   left.append(E('h2','cv-side-title',item.year?'Origins':'Education'));
   const entry=infoItem({...item,year:item.year||null},item.kind||'milestone');
   const dateEl=entry.querySelector('.cv-date');if(dateEl)dateEl.textContent=yearLabel;
   left.append(entry);
   section.append(left,E('div','cv-side cv-science'));
   host.append(section);
 });
 const observer=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(entry.isIntersecting){entry.target.classList.add('cv-visible');observer.unobserve(entry.target);}
 }),{threshold:.06}):null;
 host.querySelectorAll('.cv-year').forEach(el=>observer?observer.observe(el):el.classList.add('cv-visible'));
 const now=$('cv-timeline-meta');if(now)now.textContent=years.length+' years with recorded milestones · '+pubs.length+' journal papers · '+(outputs.abstracts||[]).length+' conference abstracts';
}
function renderTraditional(data,pubs,outputs){
 const host=$('cv-traditional-sections');if(!host)return;
 host.replaceChildren();
 const sections=[
  ['Professional appointments','experience','position'],['Education & training','education','education'],
  ['Scientific appointments & service','service','service'],['Awards & recognition','awards','award'],
  ['Research grants & fellowships','grants','grant'],['Scientific society memberships','memberships','membership']
 ];
 sections.forEach(([title,key,kind])=>{
  const block=E('section','cv-trad-card');block.append(E('h2','',title));
  block.append(E('div','cv-trad-list'));
  const list=block.lastElementChild;
  (data[key]||[]).forEach(item=>list.append(infoItem(item,kind)));
  host.append(block);
 });
 const skill=E('section','cv-trad-card');skill.append(E('h2','','Research skills & languages'));
 const sgrid=E('div','cv-skill-grid');(data.skills||[]).forEach(item=>{
  const div=E('div','');div.append(E('h3','',item.title));
  const ul=E('ul','');item.items.forEach(text=>ul.append(E('li','',text)));div.append(ul);sgrid.append(div);
 });skill.append(sgrid);host.append(skill);
 const peer=E('section','cv-trad-card');peer.append(E('h2','','Peer review & editorial contribution'));
 peer.append(E('p','cv-trad-note','Journal peer review for JOR Spine, Journal of Orthopaedic Surgery, Scientific Reports and other biomedical journals, alongside advisory-board and society service. Detailed journal reviewing history is available in the full résumé.'));host.append(peer);
 const patent=E('section','cv-trad-card');patent.append(E('h2','','Patents'));
 (outputs.patents||[]).forEach(item=>patent.append(scholarlyItem(item,'patent')));host.append(patent);
 const bibliography=E('section','cv-trad-card');bibliography.append(E('h2','','Scholarly output'));
 const desc=E('p','cv-trad-note',pubs.length+' journal articles · '+(outputs.chapters||[]).length+' book chapters · '+(outputs.abstracts||[]).length+' conference abstracts. The full, continuously curated record is also available on the Publications page.');bibliography.append(desc);
 const full=E('details','cv-bibliography-details');full.append(E('summary','','Browse complete publication and presentation lists'));
 const grouped=E('div','cv-full-bibliography');
 [['Journal publications',pubs,'paper'],['Book chapters',outputs.chapters||[],'chapter'],['Conference presentations',outputs.abstracts||[],'abstract']].forEach(([name,items,type])=>{
  const section=E('div','');section.append(E('h3','',name));
  items.forEach(item=>section.append(scholarlyItem(item,type)));grouped.append(section);
 });full.append(grouped);bibliography.append(full);
 bibliography.append(link('Explore Publications ↗','https://jordyschol.github.io/JSproduction/publications.html','cv-inline-link'));
 host.append(bibliography);
}
function switchView(view){
 const mode=view==='traditional'?'traditional':'dynamic';
 ['dynamic','traditional'].forEach(key=>{
  const pane=$('cv-'+key),btn=$('cv-tab-'+key);
  if(pane)pane.hidden=key!==mode;
  if(btn){btn.setAttribute('aria-selected',String(key===mode));btn.classList.toggle('cv-selected',key===mode);}
 });
 const url=new URL(location.href);url.searchParams.set('view',mode);history.replaceState(null,'',url);
}
async function init(){
 let data,publications,outputs;
 try{
  const urls=['career-data.json','publications.json','scholarly-outputs.json'];
  const responses=await Promise.all(urls.map(path=>fetch(path,{cache:'no-store'})));
  if(responses.some(r=>!r.ok))throw Error('Unable to load career data');
  [data,publications,outputs]=await Promise.all(responses.map(r=>r.json()));
 }catch(e){const el=$('cv-data-status');if(el)el.textContent='Career details unavailable. Please refresh the page.';return;}
 if($('cv-profiles'))renderProfiles(data.profile);
 renderTraditional(data,publications,outputs);
 if($('cv-dynamic-track'))renderDynamic(data,publications,outputs);
 const meta=$('cv-data-status');if(meta)meta.textContent='Career record updated '+data.updated+'. Publication and presentation listings are drawn from the research archive.';
 ['dynamic','traditional'].forEach(key=>{const b=$('cv-tab-'+key);if(b)b.addEventListener('click',()=>switchView(key));});
 if($('cv-dynamic')&&$('cv-traditional'))switchView(new URLSearchParams(location.search).get('view'));
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
