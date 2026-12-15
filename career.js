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
 const card=E('article','cv-event-card cv-'+kind+(item.milestonePhase?' cv-phase-'+item.milestonePhase:''));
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
 top.append(typeLabel,E('span','cv-date',item.dateLabel||describeDate(item)));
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
 const row=E('article','cv-scholarly-entry'+(type==='abstract'?' cv-conference-entry':''));
 const badge=E('span','cv-paper-type',type==='paper'?'PUBLICATION':type==='abstract'?'CONFERENCE':type==='chapter'?'CHAPTER':'PATENT');
 row.append(badge);
 const url=safeUrl(item.url)||safeUrl(item.sourceUrl);
 row.append(url?link(item.title,url,'cv-scholarly-title'):E('span','cv-scholarly-title',item.title));
 const meetingDate=type==='abstract'&&Number(item.month)>=1&&Number(item.month)<=12?MONTH_NAMES[Number(item.month)-1]+' '+item.year:null;
 row.append(E('span','cv-scholarly-meta',[item.journal||item.conference||item.publisher||item.family,item.country,meetingDate].filter(Boolean).join(' · ')));
 return row;
}
function conferenceGroupItem(entries){
 const first=entries[0].item;
 const details=E('details','cv-scholarly-entry cv-conference-entry cv-conference-group');
 const summary=E('summary','cv-conference-summary');
 const identity=E('span','cv-conference-identity');
 identity.append(E('span','cv-paper-type','CONFERENCE'));
 identity.append(E('span','cv-conference-name',first.conference||'Conference'));
 const where=String(first.country||first.location||'Location not specified').replace('South-Africa','South Africa');
 const when=Number(first.month)>=1&&Number(first.month)<=12?MONTH_NAMES[Number(first.month)-1]+' '+first.year:String(first.year||'');
 identity.append(E('span','cv-conference-location',[where,when].filter(Boolean).join(' · ')));
 const right=E('span','cv-conference-summary-end');
 right.append(E('span','cv-conference-count',entries.length+' '+(entries.length===1?'abstract':'abstracts')));
 const chevron=E('span','cv-conference-chevron','⌄');chevron.setAttribute('aria-hidden','true');right.append(chevron);
 summary.append(identity,right);
 details.append(summary);
 const body=E('div','cv-conference-body');
 entries.forEach(({item})=>{
  const article=E('div','cv-conference-abstract');
  const title=safeUrl(item.url)||safeUrl(item.sourceUrl);
  article.append(title?link(item.title,title,'cv-conference-abstract-title'):E('span','cv-conference-abstract-title',item.title));
  const annotations=[item.presentationType,item.abstractNumber,...(item.awards||[])].filter(Boolean);
  if(annotations.length)article.append(E('span','cv-conference-abstract-meta',annotations.join(' · ')));
  body.append(article);
 });
 details.append(body);
 return details;
}
function groupConferenceEntries(entries){
 const result=[],meetings=new Map();
 entries.forEach(entry=>{
  if(entry.type!=='abstract'){result.push(entry);return;}
  const p=entry.item;
  const country=String(p.country||p.location||'').trim().toLowerCase().replace(/[-_]/g,' ').replace(/\\s+/g,' ');
  const key=[p.year,p.conference||'',country,p.conferenceStart||''].join('|').toLowerCase();
  let group=meetings.get(key);
  if(!group){group={type:'conference-group',members:[]};meetings.set(key,group);result.push(group);}
  group.members.push(entry);
 });
 return result;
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

const MONTH_NAMES=['January','February','March','April','May','June','July','August','September','October','November','December'];
function verifiedMonth(item,year,type,dateLookup){
 const month=Number(item.month);
 if(Number.isInteger(month)&&month>=1&&month<=12)return month;
 if(type==='paper'){
  const doi=String(item.doi||'').toLowerCase().replace('https://doi.org/','');
  const work=dateLookup.get(doi);
  const date=work?.publication_date||'';
  if(work&&work.publication_date_precision!=='year'&&date.length>=7&&Number(date.slice(0,4))===year){
   const m=Number(date.slice(5,7));if(m>=1&&m<=12)return m;
  }
 }
 if(type==='abstract'&&year===2026&&String(item.conference||'').toLowerCase().includes('biospine japan'))return 11;
 return null;
}
function careerMonths(data,pubs,outputs,analytics){
 const dates=new Map((analytics?.works||[]).filter(w=>w.doi).map(w=>[w.doi.toLowerCase(),w]));
 const years=new Map();
 function add(item,year,side,type){
  year=Number(year);if(!Number.isInteger(year))return;
  const month=verifiedMonth(item,year,type,dates)||0;
  if(!years.has(year))years.set(year,new Map());
  const months=years.get(year);
  if(!months.has(month))months.set(month,{left:[],right:[]});
  months.get(month)[side].push({item,type});
 }
 // A multi-year appointment or degree is represented by two separate milestones.
 // Explicitly distinguish its entrance from its completion; never infer unknown months.
 const kyotoExchange=(data.education||[]).find(item=>item.title==='KUINEP Exchange Program');
 const kyotoInternship=(data.experience||[]).find(item=>item.place==='Kyoto University'&&item.title==='Research intern');
 const mergedKyoto=kyotoExchange&&kyotoInternship&&kyotoExchange.start===kyotoInternship.start&&kyotoExchange.end===kyotoInternship.end
  ?{...kyotoExchange,title:'KUINEP Exchange & Research Internship',place:'Kyoto University',
    location:'Kyoto, Japan',description:'International exchange program with research in planarian neuronal determination and bHLH-related developmental biology.'}
  :null;
 function addMilestones(item,type){
  const start=Number(item.start),end=Number(item.end),hasStart=Number.isInteger(start)&&start>0;
  const hasEnd=item.end!==null&&item.end!==undefined&&Number.isInteger(end)&&end>=start;
  const startMonth=item.startMonth??(hasStart&&!hasEnd?item.month:null);
  const endMonth=item.endMonth??null;
  if(hasStart&&(hasEnd&&(end>start||startMonth&&endMonth&&startMonth!==endMonth))){
   const starting={...item,year:start,month:startMonth,
     title:'Started: '+item.title,dateLabel:'Start · '+start,
     milestonePhase:'start',originalTitle:item.title};
   const finishing={...item,year:end,month:endMonth,
     title:(type==='education'?'Completed: ':'Finished: ')+item.title,
     dateLabel:'Finish · '+end,milestonePhase:'finish',originalTitle:item.title};
   // Full project description is shown at the start; the exit event stays concise.
   finishing.description='';
   add(starting,start,'left',type);
   add(finishing,end,'left',type);
  }else add(item,item.year||item.start,'left',type);
 }
 [['experience','position'],['education','education'],['service','service'],['awards','award'],['grants','grant']].forEach(([key,type])=>
  (data[key]||[]).forEach(item=>{
   if(mergedKyoto&&(item===kyotoExchange||item===kyotoInternship))return;
   addMilestones(item,type);
  }));
 if(mergedKyoto)addMilestones(mergedKyoto,'education');
 (outputs.patents||[]).forEach(item=>add({title:item.title,year:item.year,place:item.family,url:item.url,month:item.month},item.year,'left','patent'));
 pubs.forEach(item=>add(item,item.year,'right','paper'));
 (outputs.abstracts||[]).forEach(item=>add(item,item.year,'right','abstract'));
 (outputs.chapters||[]).forEach(item=>add(item,item.year,'right','chapter'));
 return years;
}
function renderDynamic(data,pubs,outputs,analytics){
 const host=$('cv-dynamic-track');if(!host)return;
 const groups=careerMonths(data,pubs,outputs,analytics);
 const years=[...groups.keys()].sort((a,b)=>b-a);
 host.replaceChildren();
 years.forEach(year=>{
  const section=E('section','cv-year cv-year-monthly');section.id='cv-year-'+year;
  section.append(E('div','cv-year-marker',year===years[0]?'NOW · '+year:String(year)));
  const months=groups.get(year);
  [...months.keys()].sort((a,b)=>b-a).forEach(month=>{
   const bucket=months.get(month),row=E('div','cv-month-row');
   if(!month)row.classList.add('cv-undated-month');
   const label=month?MONTH_NAMES[month-1]:'Other milestones';
   const pill=E('div','cv-month-marker',label);
   pill.setAttribute('aria-label',month?label+' '+year:'Year-only or unverified date for '+year);
   row.append(pill);
   const left=E('div','cv-side cv-life'),right=E('div','cv-side cv-science');
   if(bucket.left.length){
    left.append(E('h3','cv-side-title','Career & milestones'));
    left.append(detailList(bucket.left,5,x=>infoItem(x.item,x.type),'milestones'));
   }
   if(bucket.right.length){
    right.append(E('h3','cv-side-title','Research & conferences'));
    const rank={paper:0,chapter:1,abstract:2};
    bucket.right.sort((x,y)=>rank[x.type]-rank[y.type]);
    const grouped=groupConferenceEntries(bucket.right);
    right.append(detailList(grouped,5,x=>x.type==='conference-group'?conferenceGroupItem(x.members):scholarlyItem(x.item,x.type),'research outputs'));
   }
   row.append(left,right);section.append(row);
  });
  host.append(section);
 });
 (data.earlyLife||[]).forEach(item=>{
   const section=E('section','cv-year cv-early-year');
   const label=item.dateLabel||String(item.year||'Early years');
   section.id=item.year?'cv-year-'+item.year:'cv-year-early';
   section.append(E('div','cv-year-marker',item.year?String(item.year):'EARLY YEARS'));
   const left=E('div','cv-side cv-life');left.append(E('h2','cv-side-title',item.year?'Origins':'Education'));
   const entry=infoItem({...item,year:item.year||null},item.kind||'milestone');
   const dateEl=entry.querySelector('.cv-date');if(dateEl)dateEl.textContent=label;
   left.append(entry);section.append(left,E('div','cv-side cv-science'));host.append(section);
 });
 // Reversible reveal on both scroll directions. Observe individual entries rather
 // than entire years, since some years extend well beyond one viewport.
 host.querySelectorAll('.cv-year').forEach(el=>el.classList.add('cv-visible'));
 const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 if(!reducedMotion&&typeof IntersectionObserver!=='undefined'){
  const entries=[...host.querySelectorAll('.cv-month-row .cv-event-card, .cv-month-row .cv-scholarly-entry, .cv-month-marker, .cv-year-marker, .cv-early-year .cv-event-card')];
  const revealObserver=new IntersectionObserver(changes=>{
   const height=window.innerHeight||document.documentElement.clientHeight;
   changes.forEach(({target,isIntersecting,boundingClientRect})=>{
    const visible=isIntersecting&&boundingClientRect.bottom>0&&boundingClientRect.top<height;
    target.classList.toggle('cv-in-view',visible);
    target.classList.toggle('cv-past',!visible&&boundingClientRect.bottom<=0);
    target.classList.toggle('cv-future',!visible&&boundingClientRect.top>=height);
   });
  },{rootMargin:'0px 0px 0px 0px',threshold:[0,.02,.2]});
  // Start in a known state, and keep observing so scrolling up restores entries.
  entries.forEach(el=>{
   const rect=el.getBoundingClientRect(),height=window.innerHeight||document.documentElement.clientHeight;
   const visible=rect.bottom>0&&rect.top<height;
   el.classList.add('cv-motion-item');
   el.classList.toggle('cv-in-view',visible);
   el.classList.toggle('cv-past',!visible&&rect.bottom<=0);
   el.classList.toggle('cv-future',!visible&&rect.top>=height);
   revealObserver.observe(el);
  });
 }
 const meta=$('cv-timeline-meta');
 if(meta)meta.textContent=years.length+' years with recorded milestones · '+pubs.length+' journal papers · '+(outputs.abstracts||[]).length+' conference abstracts';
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
 let data,publications,outputs,analytics;
 try{
  const urls=['career-data.json','publications.json','scholarly-outputs.json'];
  const responses=await Promise.all(urls.map(path=>fetch(path,{cache:'no-store'})));
  if(responses.some(r=>!r.ok))throw Error('Unable to load career data');
  [data,publications,outputs]=await Promise.all(responses.map(r=>r.json()));
  const extra=await fetch('impact-data/analytics.json',{cache:'no-store'}).catch(()=>null);
  analytics=extra?.ok?await extra.json():null;
 }catch(e){const el=$('cv-data-status');if(el)el.textContent='Career details unavailable. Please refresh the page.';return;}
 if($('cv-profiles'))renderProfiles(data.profile);
 renderTraditional(data,publications,outputs);
 if($('cv-dynamic-track'))renderDynamic(data,publications,outputs,analytics);
 const meta=$('cv-data-status');if(meta)meta.textContent='Career record updated '+data.updated+'. Publication and presentation listings are drawn from the research archive.';
 ['dynamic','traditional'].forEach(key=>{const b=$('cv-tab-'+key);if(b)b.addEventListener('click',()=>switchView(key));});
 if($('cv-dynamic')&&$('cv-traditional'))switchView(new URLSearchParams(location.search).get('view'));
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
