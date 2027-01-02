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
function monthYearLabel(item){
 const m=Number(item.month);
 const base=m>=1&&m<=12?MONTH_NAMES[m-1]+' '+item.year:String(item.year||'')+' · month unverified';
 const prefix=item.milestonePhase==='start'?'Start · ':item.milestonePhase==='finish'?'Finish · ':'';
 const suffix=item.datePrecision==='estimated'?' (estimated)':item.datePrecision==='documented'?' (documented)':item.datePrecision==='scheduled'?' (scheduled)':'';
 return prefix+base+suffix;
}
function timelineDateElement(tag,cls,item,text){
 const el=E(tag,cls,text||monthYearLabel(item));
 if(item.dateNote)el.title=item.dateNote;
 return el;
}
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
 top.append(typeLabel,timelineDateElement('span','cv-date',item,null));
 card.append(top);
 const heading=E('h3','',item.title);
 if(item.url)card.append(link(item.title,item.url,'cv-title-link'));else card.append(heading);
 if(item.place)card.append(E('p','cv-organization',item.place+(item.location?' · '+item.location:'')));
 if(item.role)card.append(E('p','cv-sub',item.role));
 if(item.description)card.append(E('p','cv-description',item.description));
 appendEvidenceLinks(card,item);
 if(item.end===null&&item.start&&['position','service'].includes(kind))card.append(E('span','cv-ongoing','Ongoing'));
 if(item.defenceEnd)card.append(defenceStatus(item));
 // Keep portraits only for award milestones and the birth milestone.
 const showPhoto=kind==='award'||(kind==='milestone'&&/^Born\b/i.test(item.title||''));
 const photo=showPhoto?item.photo:null;
 if(photo&&/^assets\/(?:awards|NewsImages)\/(?:[a-z0-9_-]|%20)+\.(?:jpe?g|png|webp)$/i.test(photo.src||'')){
  const figure=E('figure','cv-award-photo');
  const preview=E('a','cv-award-photo-preview');
  preview.href=photo.src;preview.target='_blank';preview.rel='noopener noreferrer';
  preview.dataset.cvPhoto=photo.src;
  preview.setAttribute('aria-label','View photograph: '+(photo.caption||item.title));
  const img=E('img','');img.src=photo.src;img.alt=photo.alt||item.title;
  img.loading='lazy';img.decoding='async';
  if(Number(photo.width)>0&&Number(photo.height)>0){img.width=Number(photo.width);img.height=Number(photo.height);}
  preview.append(img);figure.append(preview);
  const caption=E('figcaption','',photo.caption||'');
  const full=E('a','cv-award-photo-link','View photo ↗');
  full.href=photo.src;full.target='_blank';full.rel='noopener noreferrer';full.dataset.cvPhoto=photo.src;
  caption.append(document.createTextNode(' '),full);
  figure.append(caption);
  const pair=E('div','cv-award-pair');
  pair.append(figure,card);
  return pair;
 }
 return card;
}
function scholarlyItem(item,type){
 const row=E('article','cv-scholarly-entry'+(type==='abstract'?' cv-conference-entry':''));
 const badge=E('span','cv-paper-type',type==='paper'?'PUBLICATION':type==='abstract'?'CONFERENCE':type==='chapter'?'CHAPTER':'PATENT');
 row.append(badge);
 const url=safeUrl(item.url)||safeUrl(item.sourceUrl);
 row.append(url?link(item.title,url,'cv-scholarly-title'):E('span','cv-scholarly-title',item.title));
 row.append(timelineDateElement('span','cv-scholarly-meta',item,[item.journal||item.conference||item.publisher||item.family,item.country,monthYearLabel(item)].filter(Boolean).join(' · ')));
 return row;
}
function inPressItem(item){
 const row=E('article','cv-scholarly-entry cv-inpress-entry');
 row.append(E('span','cv-paper-type','IN PRESS · '+(item.abbreviation||item.journal)));
 row.append(E('span','cv-scholarly-title',item.title));
 row.append(E('span','cv-scholarly-meta','Accepted '+monthYearLabel(item)+' · '+item.journal+' · '+(item.manuscript||'Manuscript awaiting publication')));
 return row;
}
function conferenceGroupItem(entries,expanded=false){
 const first=entries[0].item;
 const details=E('details','cv-scholarly-entry cv-conference-entry cv-conference-group');
 details.open=expanded;
 const summary=E('summary','cv-conference-summary');
 const identity=E('span','cv-conference-identity');
 identity.append(E('span','cv-paper-type','CONFERENCE'));
 identity.append(E('span','cv-conference-name',first.conference||'Conference'));
 const where=String(first.country||first.location||'Location not specified').replace('South-Africa','South Africa');
 const when=monthYearLabel(first);
 identity.append(timelineDateElement('span','cv-conference-location',first,[where,when].filter(Boolean).join(' · ')));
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
  const awards=item.awards||[];
  const recorded=awards.map(a=>a.match(/presented by ([^) ;]+(?: [^) ;]+)*)/i)?.[1]).find(Boolean);
  const override=item.year===2026&&item.conference==='JSIS'&&/Forgotten Spine Score/i.test(item.title)?'Daisuke Sakai':
   item.year===2024&&item.conference==='APSS'&&/Enzymatic Chemonucleolysis/i.test(item.title)?'Luca Ambrosio':null;
  const confirmed=override||item.presenter||item.presentingAuthor||recorded;
  const firstAuthor=item.authorsKnown?.[0];
  const isSelf=name=>/^(?:Jordy Schol|J\.? Schol|Schol Jordy)$/i.test(String(name||'').trim());
  const credit=confirmed?(isSelf(confirmed)?'':'(presented by '+confirmed+')'):
   (item.tags||[]).includes('First author')||isSelf(firstAuthor)?'':
   firstAuthor?'(presented by '+firstAuthor+')':'(presenter not recorded)';
  const annotations=[item.presentationType,item.abstractNumber,credit,...awards.map(a=>a.replace(/; presented by [^)]+/i,''))].filter(Boolean);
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
  const key=[p.year,p.month,p.conference||'',country,p.conferenceStart||'',p.datePrecision||''].join('|').toLowerCase();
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
  a.title=item.name;
  a.setAttribute('aria-label',item.name);
  const slug={'LinkedIn':'linkedin','ResearchGate':'researchgate','Google Scholar':'scholar','ORCID':'orcid','Scopus':'scopus'}[item.name];
  if(slug){
   const img=E('img','cv-profile-logo');
   img.alt='';img.width=29;img.height=29;
   img.onerror=()=>a.replaceChildren(item.name);
   img.src='assets/images/profiles/'+slug+'.svg';
   a.replaceChildren(img);
  }
  host.append(a);
 });
}

const MONTH_NAMES=['January','February','March','April','May','June','July','August','September','October','November','December'];
function validDate(value){
 const date=String(value||'').trim();
 if(!/^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/.test(date))return null;
 if(date.length===10&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)return null;
 return date;
}
const normalizeDoi=value=>String(value||'').trim().toLowerCase().replace(/^https?:\/\/(?:dx\.)?doi\.org\//,'');
const archiveTitle=value=>String(value||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ').replace(/[.]+$/,'');
function prepareCareerArchive(pubs,outputs){
 const seen=new Set();
 const publications=pubs.filter(p=>{
  const doi=normalizeDoi(p.doi);
  const key=doi?'doi:'+doi:'title:'+archiveTitle(p.title);
  if(seen.has(key))return false;
  seen.add(key);return true;
 });
 // Once an accepted manuscript enters the published archive it is counted only once.
 // A matching DOI is definitive; otherwise require an exact normalized title.
 const inPress=(outputs.inPress||[]).filter(p=>!publications.some(work=>{
  const a=normalizeDoi(p.doi),b=normalizeDoi(work.doi);
  return a&&b?a===b:!!archiveTitle(p.title)&&archiveTitle(p.title)===archiveTitle(work.title);
 }));
 return {publications,outputs:{...outputs,inPress}};
}
function publicationArchiveDate(item){
 return validDate(item.publicationDate)||validDate(item.publication_date_precision!=='year'?item.publication_date:null);
}
function timelineDates(item,type,data,dates){
 const override=data.timelineOutputDates?.[item.title];
 const result={...item,...override};
 let date=null;
 if(type==='paper'){
  const doi=normalizeDoi(item.doi);
  const saved=data.timelinePublicationDates?.[doi];
  const work=dates.get(doi);
  const archive=publicationArchiveDate(item),verified=validDate(saved?.date);
  const indexed=validDate(work?.publication_date_precision!=='year'?work?.publication_date:null);
  date=archive||verified||indexed;
  if(date){
   result.dateSource=archive?'Publication archive':verified?(saved?.source||'Verified publication date'):'Indexed publication metadata';
   if(Number(date.slice(0,4))!==Number(item.year))result.dateNote='Publication date; bibliographic year '+item.year+'.';
  }
 }else if(type==='inpress'){
  date=validDate(result.acceptedDate);
 }else if(type==='abstract'&&!result.month){
  date=validDate(result.conferenceStart)||validDate(result.conferenceEnd);
 }else if(type==='chapter'||type==='patent'){
  date=publicationArchiveDate(result)||validDate(result.date);
 }
 if(date){result.year=Number(date.slice(0,4));result.month=Number(date.slice(5,7));result.timelineDate=date;}
 return result;
}
function completionYear(item){
 if(item.end===null&&Number.isInteger(Number(item.start))&&Number(item.start)>0)return 9999;
 if(item.end!==undefined&&item.end!==null&&Number.isInteger(Number(item.end))&&Number(item.end)>0)return Number(item.end);
 return Number(item.year||item.start)||0;
}
function chronologyKey(entry){
 const item=entry.item;
 return item.timelineDate||validDate(item.acceptedDate)||validDate(item.conferenceEnd)||validDate(item.date)||String(item.year||'0000').padStart(4,'0')+'-'+String(item.month||0).padStart(2,'0')+'-'+String(item.day||0).padStart(2,'0');
}
function careerMonths(data,pubs,outputs,analytics){
 const dates=new Map((analytics?.works||[]).filter(w=>w.doi).map(w=>[normalizeDoi(w.doi),w]));
 const years=new Map();
 function add(item,year,side,type){
  year=Number(year);if(!Number.isInteger(year)||year<=0)return;
  const m=Number(item.month);
  const month=Number.isInteger(m)&&m>=1&&m<=12?m:0;
  item={...item,year,month};
  if(!years.has(year))years.set(year,new Map());
  const months=years.get(year);
  if(!months.has(month))months.set(month,{left:[],right:[]});
  months.get(month)[side].push({item,type});
 }
 // A multi-year appointment or degree is represented by two separate milestones.
 // Explicitly distinguish its entrance from its completion; never infer unknown months.
 function addMilestones(item,type){
  const startDate=validDate(item.startDate),endDate=validDate(item.endDate),eventDate=validDate(item.date);
  const start=Number(item.start||startDate?.slice(0,4)),end=Number(item.end||endDate?.slice(0,4)),hasStart=Number.isInteger(start)&&start>0;
  const hasEnd=item.end!==null&&item.end!==undefined&&Number.isInteger(end)&&end>=start;
  const startMonth=item.startMonth??(startDate?Number(startDate.slice(5,7)):hasStart&&!hasEnd?item.month:null);
  const endMonth=item.endMonth??(endDate?Number(endDate.slice(5,7)):null);
  if(hasStart&&(hasEnd&&(end>start||startMonth&&endMonth&&startMonth!==endMonth))){
   const starting={...item,year:start,month:startMonth,
     title:'Started: '+item.title,dateLabel:null,datePrecision:item.startPrecision||item.datePrecision,dateNote:item.startNote||item.dateNote,
     milestonePhase:'start',originalTitle:item.title};
   const finishing={...item,year:end,month:endMonth,
     title:(type==='education'?'Completed: ':'Finished: ')+item.title,
     dateLabel:null,datePrecision:item.endPrecision||item.datePrecision,dateNote:item.endNote||item.dateNote,milestonePhase:'finish',originalTitle:item.title};
   // Full project description is shown at the start; the exit event stays concise.
   finishing.description='';
   finishing.photo=item.finishPhoto||undefined;
   add(starting,start,'left',type);
   add(finishing,end,'left',type);
  }else add({...item,month:item.month??startMonth??endMonth??(eventDate?Number(eventDate.slice(5,7)):null)},item.year||(hasStart?start:null)||eventDate?.slice(0,4),'left',type);
 }
 [['experience','position'],['education','education'],['service','service'],['awards','award'],['grants','grant']].forEach(([key,type])=>
  (data[key]||[]).forEach(item=>{
   addMilestones(item,type);
  }));
 (data.earlyLife||[]).forEach(item=>add(item,item.year,'left',item.kind||'milestone'));
 (outputs.patents||[]).forEach(item=>{const dated=timelineDates(item,'patent',data,dates);add({...dated,place:dated.family},dated.year,'left','patent');});
 [['paper',pubs],['abstract',outputs.abstracts||[]],['chapter',outputs.chapters||[]],['inpress',outputs.inPress||[]]].forEach(([type,items])=>
  items.forEach(item=>{const dated=timelineDates(item,type,data,dates);add(dated,dated.year,'right',type);}));
 return years;
}
function renderDynamic(data,pubs,outputs,analytics){
 const host=$('cv-dynamic-track');if(!host)return;
 const groups=careerMonths(data,pubs,outputs,analytics);
 const draw=(visibleGroups,mode='overview')=>{
 const years=[...visibleGroups.keys()].sort((a,b)=>b-a);
 host.replaceChildren();
 years.forEach(year=>{
  const section=E('section','cv-year cv-year-monthly');section.id='cv-year-'+year;section.dataset.cvYear=String(year);
  section.append(E('div','cv-year-marker',year===new Date().getFullYear()?'NOW · '+year:String(year)));
  const months=visibleGroups.get(year);
  [...months.keys()].sort((a,b)=>b-a).forEach(month=>{
   const bucket=months.get(month),row=E('div','cv-month-row');
   if(!month)row.classList.add('cv-undated-month');
   const label=month?MONTH_NAMES[month-1]+' '+year:'Month unverified';
   const pill=E('div','cv-month-marker',label);
   pill.setAttribute('aria-label',month?label:'Month unverified for '+year);
   row.append(pill);
   const left=E('div','cv-side cv-life'),right=E('div','cv-side cv-science');
   if(bucket.left.length){
    left.append(E('h3','cv-side-title','Career & milestones'));
    bucket.left.sort((a,b)=>Number(Boolean(b.item.defenceEnd))-Number(Boolean(a.item.defenceEnd))||chronologyKey(b).localeCompare(chronologyKey(a)));
    left.append(detailList(bucket.left,mode==='full'?Infinity:5,x=>infoItem(x.item,x.type),'milestones'));
   }
   if(bucket.right.length){
    right.append(E('h3','cv-side-title','Research & conferences'));
    const rank={inpress:0,paper:1,chapter:2,abstract:3};
    bucket.right.sort((x,y)=>chronologyKey(y).localeCompare(chronologyKey(x))||(rank[x.type]-rank[y.type]));
    const grouped=groupConferenceEntries(bucket.right);
    right.append(detailList(grouped,mode==='full'?Infinity:5,x=>x.type==='conference-group'?conferenceGroupItem(x.members,mode==='full'):x.type==='inpress'?inPressItem(x.item):scholarlyItem(x.item,x.type),'research outputs'));
   }
   row.append(left,right);section.append(row);
  });
  host.append(section);
 });
 // Reversible reveal on both scroll directions. Observe individual entries rather
 // than entire years, since some years extend well beyond one viewport.
 host.querySelectorAll('.cv-year').forEach(el=>el.classList.add('cv-visible'));
 let revealObserver=null;
 const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 if(!reducedMotion&&typeof IntersectionObserver!=='undefined'){
  // An illustrated award reveals as one unit so the photo and details stay aligned.
  const entries=[...host.querySelectorAll('.cv-month-row .cv-award-pair, .cv-month-row .cv-event-card, .cv-month-row .cv-scholarly-entry, .cv-month-marker, .cv-year-marker, .cv-early-year .cv-event-card')]
   .filter(el=>!el.matches('.cv-award-pair .cv-event-card'));
  revealObserver=new IntersectionObserver(changes=>{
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
 return ()=>revealObserver?.disconnect();
 };
 if(window.CareerExplorer?.mount({host,groups,draw}))return;
 draw(groups);
 const meta=$('cv-timeline-meta');
 if(meta)meta.textContent=groups.size+' years with recorded milestones · '+pubs.length+' journal papers · '+(outputs.abstracts||[]).length+' conference abstracts';
}
function cvSection(host,title){
 const section=E('section','cv-resume-section');
 section.append(E('h2','cv-resume-heading',title));
 host.append(section);
 return section;
}
function appendEvidenceLinks(parent,item){
 const entries=(item.links||[]).filter(entry=>entry.label&&/^https:\/\//i.test(entry.url||''));
 if(!entries.length)return;
 const line=E('p','cv-sub');
 entries.forEach((entry,index)=>{if(index)line.append(document.createTextNode(' · '));line.append(link(entry.label+' ↗',entry.url));});
 parent.append(line);
}
function defenceStatus(item){
 const node=E('p','cv-resume-status');
 const remaining=Date.parse(item.defenceEnd)-Date.now();
 const finish=()=>node.textContent='Thesis defended in December 2026.';
 if(remaining<=0)finish();
 else{
  node.textContent='Scheduled for December 2026.';
  if(remaining<2147483647)setTimeout(finish,remaining);
 }
 return node;
}
function cvResumeRow(item,options={}){
 const row=E('div','cv-resume-row'+(options.compact?' cv-resume-row-compact':''));
 const dates=E('div','cv-resume-dates',
  item.start?item.start+(item.end===null?' – Present':item.end===item.start?'':' – '+item.end):String(item.year||''));
 const main=E('div','cv-resume-entry');
 main.append(E('h3','',item.title));
 const place=[item.place,item.location].filter(Boolean).join(' · ');
 if(place)main.append(E('p','cv-resume-place',place));
 if(options.description&&item.description)main.append(E('p','cv-resume-detail',item.description));
 appendEvidenceLinks(main,item);
 if(item.defenceEnd)main.append(defenceStatus(item));
 row.append(dates,main);return row;
}
function renderRecruiter(data,pubs,outputs,host){
 host.replaceChildren();
 const section=t=>cvSection(host,t);
 const header=E('div','cv-recruiter-header'),identity=E('div','cv-recruiter-identity');identity.append(E('h2','cv-resume-name',data.profile.name),E('p','cv-resume-subtitle','Biomedical researcher | Translational R&D & regenerative therapeutics'));header.append(identity);host.append(header);
 const contact=E('p','cv-resume-contact');contact.append(document.createTextNode('Japan · '));const mail=E('a','',data.profile.email);mail.href='mailto:'+data.profile.email;contact.append(mail,document.createTextNode(' · '),link('LinkedIn','https://www.linkedin.com/in/jordyschol/'));identity.append(contact);
 const summary=section('Professional summary');summary.append(E('p','cv-resume-summary','Translational R&D researcher with academic and biotechnology experience in Japan and Europe. Leads independently funded research and international collaborations, connecting therapeutic discovery, preclinical validation and clinical translation. Combines hands-on experimental expertise with research strategy, scientific communication and academic–industry collaboration.'));
 const metrics=E('div','cv-recruiter-metrics');[[pubs.filter(p=>p.journal).length,'Journal publications'],[(outputs.patents||[]).length,'Patent families'],[(data.grants||[]).length,'Grants & fellowships'],[null,'h-index'],[null,'Total citations'],[(outputs.abstracts||[]).length,'Conference abstracts']].forEach(([n,label])=>{const b=E('div','');const value=E('strong','',n===null?'…':Number(n).toLocaleString('en-US'));if(n===null)value.dataset.openalexMetric=label==='h-index'?'h_index':'citations';b.append(value,E('span','',label));metrics.append(b)});summary.append(metrics);const updateMetrics=a=>{metrics.querySelectorAll('[data-openalex-metric]').forEach(el=>{const v=a?.author?.[el.dataset.openalexMetric];el.textContent=Number.isFinite(v)?v.toLocaleString('en-US'):'N/A';el.parentElement.title='OpenAlex author profile'+(a?.date?' · Updated '+a.date:'');});};fetch('impact-data/analytics.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(updateMetrics).catch(()=>updateMetrics(null));
 const work=section('Professional experience');
 const current=(data.experience||[]).find(x=>x.title==='Research Fellow');if(current){work.append(cvResumeRow({...current,title:'Research Fellow (PhD candidate by publication)'},{description:false}));const list=E('ul','cv-recruiter-bullets');['Developed and evaluated nucleus pulposus cell and extracellular vesicle therapies, including first-author evidence of disc repair in a canine model (npj Regenerative Medicine, 2026).','Designed and conducted controlled canine efficacy studies, integrating quantitative MRI, histology and functional outcomes to evaluate therapeutic performance.','Principal investigator of a JSPS KAKENHI project developing CRISPR/AAVS1-based nucleus pulposus cell induction technology; coordinates research across academic and industry teams.','Co-developed the Forgotten Spine Score, evaluated in 501 patients across Japan and Italy, and contributed to international ISSLS VERTEBRA reporting standards for regenerative medicine trials.'].forEach(t=>list.append(E('li','',t)));work.append(list)}
 (data.experience||[]).filter(x=>/Novumcella|Regience/.test(x.place+' '+x.title)).sort((a,b)=>b.year-a.year).forEach(x=>work.append(cvResumeRow(x,{description:true,compact:true})));
 const internships=section('Selected research internships');(data.experience||[]).filter(x=>x.title==='Research intern'&&/Utrecht|Kyoto/.test(x.place)).sort((a,b)=>b.start-a.start).forEach(x=>internships.append(cvResumeRow(x,{description:true,compact:true})));const skills=section('Core expertise');[['Therapeutic R&D','Cell therapies · extracellular vesicles · biomaterials · progenitor biology'],['Preclinical & analytical','In vivo study design · cell culture · flow cytometry · histology · MRI · statistical interpretation'],['Research leadership','Principal investigator experience · grant development · multidisciplinary collaboration · scientific communication'],['Clinical translation','Patient-reported outcome measures · reporting standards · preclinical efficacy · academic–industry collaboration']].forEach(([a,b])=>{const p=E('div','cv-resume-row cv-resume-row-compact');const main=E('div','cv-resume-entry');main.append(E('h3','',a),E('p','cv-resume-detail',b));p.append(E('div','cv-resume-dates',''),main);skills.append(p)});
 const education=section('Education');const doctoral=(data.education||[]).find(x=>x.defenceEnd);if(doctoral)education.append(cvResumeRow({start:2018,end:2027,title:'Doctoral research (PhD, publication-based track)',place:doctoral.place,description:doctoral.description+' Thesis defended in December 2026. Degree expected in March 2027.'},{description:true,compact:true}));(data.education||[]).filter(x=>/MSc|BSc|KUINEP/.test(x.title)).sort((a,b)=>b.start-a.start).forEach(x=>education.append(cvResumeRow(x,{description:false,compact:true})));
 const recognition=section('Research funding & fellowships');(data.grants||[]).forEach(x=>{const row=E('div','cv-resume-row cv-resume-row-compact'),main=E('div','cv-resume-entry'),heading=E('h3','');const url=x.links?.[0]?.url;heading.append(url?link(x.place,url,'cv-funder'):E('span','cv-funder',x.place),document.createTextNode(' · '+x.title));main.append(heading,E('p','cv-resume-detail',x.role+' · '+x.description));row.append(E('div','cv-resume-dates',String(x.year)),main);recognition.append(row)});
 const awards=section('Selected honors');(data.awards||[]).filter(x=>/ISSLS Prize|Best Poster|Outstanding Mini-Oral|Best Oral Presentation|most-cited|Top Reviewer|Gold Prize/.test(x.title)).sort((a,b)=>b.year-a.year).forEach(x=>awards.append(cvResumeRow(x,{description:false,compact:true})));
 const selected=section('Selected research publications');['10.1038/s41536-026-00491-w','10.1007/s00586-024-08163-3','10.1007/s00586-026-10373-w','10.1186/s12929-026-01220-7','10.1016/j.redox.2024.103091','10.2106/JBJS.24.01205','10.1002/jsp2.1348','10.1038/s41598-024-62792-8','10.1002/jsp2.1228','10.1002/jsp2.1238'].forEach(doi=>{const p=pubs.find(x=>x.doi===doi);if(!p)return;const row=E('div','cv-resume-row cv-resume-row-compact');const main=E('div','cv-resume-entry');main.append(link(p.title,p.url||'https://doi.org/'+doi,'cv-recruiter-paper'),(()=>{const metrics={'NPJ Regen Med':['npj Regenerative Medicine','7.0','https://www.nature.com/npjregenmed/journal-impact'],'ESJ':['European Spine Journal','3.2','https://link.springer.com/journal/586'],'JBS':['Journal of Biomedical Science','14.5','https://link.springer.com/journal/12929'],'Redox Biology':['Redox Biology','16.2','https://www.sciencedirect.com/journal/redox-biology'],'JBJS':['The Journal of Bone & Joint Surgery','4.7','https://www.jbjs.org/about-jbjs.php'],'JOR Spine':['JOR Spine','3.9','https://www.wolterskluwer.com/en/solutions/ovid/jor-spine-14507'],'Sci Rep':['Scientific Reports','4.9','https://www.nature.com/srep/about/aims']};const m=metrics[p.journal],line=E('p','cv-resume-place');const journal=E('span','cv-journal-name',m?m[0]:p.journal);if(!line.closest('.cv-print-page')&&!document.querySelector('.cv-print-page'))journal.style.color='#b8e4e8';line.append(journal);if(m){line.append(document.createTextNode(' · '));const metric=link('JIF '+m[1]+' (2025)',m[2],'cv-journal-metric');metric.style.color='inherit';line.append(metric)}if(p.contribution){const a=E('span','cv-author-credit',' · '+p.contribution);a.style.color='#79e4d6';line.append(a)}if(doi==='10.1007/s00586-024-08163-3'){const a=E('span','cv-paper-award',' · ISSLS Basic Science Prize');a.style.color='#e8c58a';line.append(a)}return line})());row.append(E('div','cv-resume-dates',String(p.year)),main);selected.append(row)});
 const patents=section('Patents & intellectual property');(outputs.patents||[]).forEach(x=>{const row=E('div','cv-resume-row cv-resume-row-compact'),main=E('div','cv-resume-entry');main.append(link(x.title,x.url,'cv-recruiter-paper'),E('p','cv-resume-place',x.family+' · Patent family · Co-inventor'));row.append(E('div','cv-resume-dates',String(x.year)),main);patents.append(row)});
 const chapters=section('Selected book chapters');[...(outputs.chapters||[])].sort((a,b)=>b.year-a.year).slice(0,5).forEach(x=>{const row=E('div','cv-resume-row cv-resume-row-compact'),main=E('div','cv-resume-entry');main.append(link(x.title,x.url,'cv-recruiter-paper'),E('p','cv-resume-place',x.publisher+' · Chapter '+x.chapter));row.append(E('div','cv-resume-dates',String(x.year)),main);chapters.append(row)});
 const leadership=section('Scientific leadership & service');(data.service||[]).filter(x=>x.title!=='Peer reviewer').forEach(x=>leadership.append(cvResumeRow(x,{description:false,compact:true})));
 const reviews=section('Peer review & editorial contributions');reviews.append(E('p','cv-resume-summary','287 peer reviews across 53 journals, recorded in ORCID (January 2027). Selected journals: Nature Reviews Rheumatology, Nature Reviews Disease Primers, Annals of the Rheumatic Diseases, Advanced Science, Journal of Extracellular Vesicles, Acta Biomaterialia, npj Regenerative Medicine, JOR Spine, Journal of Orthopaedic Surgery and Scientific Reports.'));reviews.append(link('Full verified peer-review record on ORCID','https://orcid.org/0000-0001-5489-2591','cv-funder'));
 const languages=section('Languages');const lang=(data.skills||[]).find(x=>x.title==='Languages');if(lang)languages.append(E('p','cv-resume-languages',lang.items.join(' · ')));
 const more=section('Full academic record');const p=E('p','cv-resume-research-links');p.append(link('Publications & patents','https://jordyschol.github.io/JSproduction/publications.html'),document.createTextNode(' · '),link('Complete career timeline','career.html?view=dynamic'),document.createTextNode(' · '),link('Research impact','impact-history.html'));more.append(p);
}
function renderTraditional(data,pubs,outputs){
 const host=$('cv-traditional-sections');if(!host)return;
 if(new URLSearchParams(location.search).get('format')!=='academic'||!host.closest('.cv-print-page')){renderRecruiter(data,pubs,outputs,host);if(host.closest('.cv-print-page')){host.querySelectorAll('.cv-resume-name,.cv-resume-subtitle,.cv-resume-contact').forEach(el=>el.remove());}return;}
 host.replaceChildren();
 host.append(E('h2','cv-resume-name',data.profile.name));
 host.append(E('p','cv-resume-subtitle','Biomedical researcher | Translational regenerative medicine'));
 const contact=E('p','cv-resume-contact');
 contact.append(document.createTextNode(data.profile.location+' · '));
 const mail=E('a','',''+data.profile.email);mail.href='mailto:'+data.profile.email;contact.append(mail);
 const orcid=data.profile.profiles.find(p=>p.name==='ORCID');
 if(orcid){contact.append(document.createTextNode(' · '));contact.append(link('ORCID',orcid.url));}
 if(!host.closest('.cv-print-page')){
  host.append(contact);
 }else{
  // The printable page provides its own name and contact header.
  host.querySelector('.cv-resume-name')?.remove();
  host.querySelector('.cv-resume-subtitle')?.remove();
 }
 const profile=cvSection(host,'Professional profile');
 profile.append(E('p','cv-resume-summary',data.profile.summary));
 const work=cvSection(host,'Professional experience');
 // Lead with the substantive research appointment, then contemporary teaching
 // and earlier biotechnology, internship and leadership positions.
 const experience=[...(data.experience||[])].sort((x,y)=>completionYear(y)-completionYear(x)||(Number(y.start||y.year)-Number(x.start||x.year)));
 experience.forEach((item,i)=>work.append(cvResumeRow(item,{description:i<2||/Novumcella|Regience/.test(item.place),compact:i>=5})));
 const education=cvSection(host,'Education & training');
 [...(data.education||[])].sort((x,y)=>completionYear(y)-completionYear(x)||(Number(y.start||y.year)-Number(x.start||x.year))).forEach(item=>{
  education.append(cvResumeRow(item,{description:false}));
 });
 const grants=cvSection(host,'Research grants, collaborative funding & fellowships');
 [...(data.grants||[])].sort((x,y)=>completionYear(y)-completionYear(x)).forEach(item=>{
  const title={...item,title:item.title+(item.role?' · '+item.role:'')};
  grants.append(cvResumeRow(title,{compact:true,description:true}));
 });
 const awards=cvSection(host,'Selected awards & recognition');
 [...(data.awards||[])].filter(item=>item.year>=2019).sort((x,y)=>completionYear(y)-completionYear(x)).forEach(item=>awards.append(cvResumeRow(item,{compact:true})));
 const service=cvSection(host,'Academic service & editorial roles');
 [...(data.service||[])].sort((x,y)=>completionYear(y)-completionYear(x)).forEach(item=>service.append(cvResumeRow(item,{compact:true})));
 const patents=cvSection(host,'Intellectual property');
 const patentList=E('div','cv-resume-inline-list');
 (outputs.patents||[]).forEach(item=>{
  const line=E('p','');line.append(E('strong','',item.family+' · '));
  line.append(link(item.title,item.url));patentList.append(line);
 });patents.append(patentList);
 const skills=cvSection(host,'Research expertise & languages');
 const first=E('p','cv-resume-competencies',[
 'Cell and extracellular vesicle therapies','Nucleus pulposus progenitor biology',
 'Preclinical in vivo models','Flow cytometry and cell culture',
 'Histology and MRI outcomes','Scientific writing and international collaboration'
 ].join(' · '));
 skills.append(first);
 const languages=(data.skills||[]).find(x=>x.title==='Languages');
 if(languages)skills.append(E('p','cv-resume-languages',languages.items.join(' · ')));
 const output=cvSection(host,'Research output');
 output.append(E('p','cv-resume-summary',
  pubs.length+' published journal articles · '+(outputs.inPress||[]).length+' in press · '+(outputs.chapters||[]).length+' book chapters · '+(outputs.abstracts||[]).length+' conference abstracts · '+(outputs.patents||[]).length+' patent families.'));
 (outputs.inPress||[]).forEach(item=>{
  const accepted=E('p','cv-resume-inpress');
  accepted.append(E('strong','','In press: '),E('span','',item.title+' ('+(item.abbreviation||item.journal)+', accepted '+item.year+').'));
  output.append(accepted);
 });
 const connections=E('p','cv-resume-research-links');
 connections.append(link('Complete publication list ↗','https://jordyschol.github.io/JSproduction/publications.html'));
 const scholar=data.profile.profiles.find(p=>p.name==='Google Scholar');
 if(scholar){connections.append(document.createTextNode('   ·   '));connections.append(link('Google Scholar ↗',scholar.url));}
 output.append(connections);
}
function switchView(view){
 const mode=view==='traditional'?'traditional':'dynamic';document.body.classList.toggle('cv-recruiter-view',mode==='traditional');
 ['dynamic','traditional'].forEach(key=>{
  const pane=$('cv-'+key),btn=$('cv-tab-'+key);
  if(pane)pane.hidden=key!==mode;
  if(btn){btn.setAttribute('aria-selected',String(key===mode));btn.classList.toggle('cv-selected',key===mode);}
 });
 const portrait=document.querySelector('.cv-portrait');const destination=mode==='traditional'?document.querySelector('.cv-recruiter-header'):document.querySelector('.cv-bio');if(portrait&&destination&&portrait.parentElement!==destination){destination.append(portrait);window.dispatchEvent(new Event('resize'));}const url=new URL(location.href);url.searchParams.set('view',mode);history.replaceState(null,'',url);
}
async function init(){
 let data,publications,outputs,analytics;
 try{
  const urls=['career-data.json','publications.json','scholarly-outputs.json'];
  const responses=await Promise.all(urls.map(path=>fetch(path,{cache:'no-store'})));
  if(responses.some(r=>!r.ok))throw Error('Unable to load career data');
  [data,publications,outputs]=await Promise.all(responses.map(r=>r.json()));
  ({publications,outputs}=prepareCareerArchive(publications,outputs));
  // Existing publication dates are stored locally; the large citation snapshot is only
  // needed if a newly added publication has no month in the career metadata.
  const needsDates=!!$('cv-dynamic-track')&&publications.some(p=>!validDate(data.timelinePublicationDates?.[normalizeDoi(p.doi)]?.date)&&!publicationArchiveDate(p)&&!p.month);
  const extra=needsDates?await fetch('impact-data/analytics.json',{cache:'no-store'}).catch(()=>null):null;
  analytics=extra?.ok?await extra.json().catch(()=>null):null;
 }catch(e){const el=$('cv-data-status');if(el)el.textContent='Career details unavailable. Please refresh the page.';return;}
 if($('cv-profiles'))renderProfiles(data.profile);
 renderTraditional(data,publications,outputs);
 if($('cv-dynamic-track'))renderDynamic(data,publications,outputs,analytics);
 const meta=$('cv-data-status');if(meta)meta.textContent='Career milestones updated '+data.updated+'. Research outputs are synchronized with the publication archive.';
 ['dynamic','traditional'].forEach(key=>{const b=$('cv-tab-'+key);if(b)b.addEventListener('click',()=>switchView(key));});
 if($('cv-dynamic')&&$('cv-traditional'))switchView(new URLSearchParams(location.search).get('view'));
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();

;(() => {
 const initPortrait=()=>{
  const el=document.querySelector('.cv-portrait');if(!el)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const active=()=>!reduced.matches;
  const reset=()=>{for(const [k,v] of Object.entries({'--rx':'0deg','--ry':'0deg','--px':'50%','--py':'50%'}))el.style.setProperty(k,v)};
  el.addEventListener('pointermove',e=>{if(!active()||e.pointerType==='touch')return;const r=el.getBoundingClientRect(),x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));el.style.setProperty('--rx',((.5-y)*8)+'deg');el.style.setProperty('--ry',((x-.5)*10)+'deg');el.style.setProperty('--px',x*100+'%');el.style.setProperty('--py',y*100+'%')});
  el.addEventListener('pointerleave',reset);
  let pending=false;const update=()=>{pending=false;const r=el.getBoundingClientRect();const offset=active()?Math.max(-7,Math.min(7,(innerHeight/2-r.top-r.height/2)*.025)):0;el.style.setProperty('--lift',offset+'px')};
  addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(update)}},{passive:true});update();
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initPortrait);else initPortrait();
})();

;(()=>{
 function initLivingPortrait(){
 const host=document.querySelector('.cv-portrait'),canvas=host?.querySelector('.cv-neural-field');if(!canvas)return;
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let w=0,h=0,portraitSize=0,visible=true,raf=0,last=0,mouse=null;
 const points=Array.from({length:58},(_,i)=>({a:i*2.39996323,r:(i*17%57)/57,speed:(i%2?1:-1)*(.035+(i%7)*.008),phase:i*1.7,inner:false})).concat(Array.from({length:46},(_,i)=>({a:(i+58)*2.39996323,r:Math.sqrt((i+.5)/46),speed:(i%2?1:-1)*(.035+(i%7)*.008),phase:(i+58)*1.7,inner:true})));
 function resize(){const d=Math.min(devicePixelRatio||1,2);w=canvas.clientWidth;h=canvas.clientHeight;portraitSize=Math.min(host.clientWidth,host.clientHeight);canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0)}
 function active(){return visible&&!document.hidden&&!reduced.matches}
 function frame(t){raf=0;if(!active())return;if(!portraitSize||!w||!h){raf=requestAnimationFrame(frame);return}if(t-last<30){raf=requestAnimationFrame(frame);return}last=t;ctx.clearRect(0,0,w,h);const s=portraitSize,cx=w/2,cy=h/2;
 // Keep the outer network and continue the same moving nodes behind the transparent portrait.
 const outer=Math.min(.55,Math.min(w,h)/(2*s)-.023),inner=.40,reach=s*.17;
 const p=points.map(n=>{const a=n.a+t*.001*n.speed,r=s*((n.inner?.035+.38*n.r:inner+(outer-inner)*n.r)+.013*Math.sin(t*.001+n.phase));let x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r;if(mouse){const dx=mouse.x-x,dy=mouse.y-y,d=Math.hypot(dx,dy);if(d<100){x+=dx*(1-d/100)*.20;y+=dy*(1-d/100)*.20}}return{x,y}});
 for(let i=0;i<p.length;i++){for(let k=i+1;k<p.length;k++){const a=p[i],b=p[k],d=Math.hypot(a.x-b.x,a.y-b.y);if(d>reach)continue;ctx.strokeStyle='rgba(100,220,210,'+(.24*(1-d/reach))+')';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();if((i+k)%9===0){const f=(t*.00025+(i+k)*.13)%1;ctx.fillStyle='#a2f5e6';ctx.beginPath();ctx.arc(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f,1.4,0,Math.PI*2);ctx.fill()}}const a=p[i];ctx.fillStyle=i%7===0?'#c4fff0':'#62b9b8';ctx.beginPath();ctx.arc(a.x,a.y,i%7===0?2.5:1.25,0,Math.PI*2);ctx.fill()}
 const ring=Array.from({length:96},(_,i)=>{const a=i*Math.PI*2/96+t*.000045;const r=s*(.386+.008*Math.sin(a*7+t*.0012)+.006*Math.sin(a*13-t*.0017)+.004*Math.cos(i*2.4+t*.002));return{x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r,a}});
 const membrane=host.querySelector('.cv-portrait-stage');const loose=membrane?.classList.contains('is-dissolved')||membrane?.classList.contains('is-awaiting-intro');ctx.lineWidth=.65;
 for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],pulse=.5+.5*Math.sin(i*.49-t*.0018);ctx.strokeStyle='rgba(111,222,209,'+((loose?.13:.27)*pulse)+')';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();if(i%3===0){const c=ring[(i+3)%ring.length];ctx.strokeStyle='rgba(111,222,209,'+(.12*pulse)+')';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(c.x,c.y);ctx.stroke()}ctx.fillStyle='rgba(156,245,230,'+((loose?.35:.72)*(.35+.65*pulse))+')';ctx.beginPath();ctx.arc(a.x,a.y,.65+1.25*(.5+.5*Math.sin(i*2.4+t*.001)),0,Math.PI*2);ctx.fill()}
 raf=requestAnimationFrame(frame)}
 function start(){if(active()&&!raf)raf=requestAnimationFrame(frame)}
 host.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;const b=canvas.getBoundingClientRect();mouse={x:(e.clientX-b.left)*w/b.width,y:(e.clientY-b.top)*h/b.height}});host.addEventListener('pointerleave',()=>mouse=null);
 const sizing=new ResizeObserver(()=>{resize();start()});sizing.observe(host);sizing.observe(canvas);new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;start()}).observe(host);document.addEventListener('visibilitychange',start);reduced.addEventListener('change',start);resize();start();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initLivingPortrait);else initLivingPortrait();
})();

;(()=>{
function initMosaic(){
 const stage=document.querySelector('.cv-portrait-stage'),img=stage?.querySelector('img'),canvas=stage?.querySelector('.cv-portrait-mosaic');if(!img||!canvas)return;
 const ctx=canvas.getContext('2d'),sample=document.createElement('canvas'),sc=sample.getContext('2d',{willReadFrequently:true});if(!ctx||!sc)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let points=[],w=0,h=0,raf=0,start=0,mode='',played=false,visible=false;
 const allowed=()=>!reduced.matches;
 function stop(){cancelAnimationFrame(raf);raf=0;mode='';stage.classList.remove('is-dissolved');if(played||reduced.matches)stage.classList.remove('is-awaiting-intro');ctx.clearRect(0,0,w,h)}
 function build(){stop();w=stage.clientWidth;h=stage.clientHeight;if(!w||!h||!img.naturalWidth)return false;const d=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);
 const size=Math.min(w,h)*.76,n=Math.max(40,Math.min(105,Math.round(size/3))),step=size/n;sample.width=sample.height=n;
 const scale=Math.max(n/img.naturalWidth,n/img.naturalHeight),iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;sc.drawImage(img,(n-iw)/2,(n-ih)*.35,iw,ih);
 let data;try{data=sc.getImageData(0,0,n,n).data}catch{return false}points=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){if(Math.hypot(x+.5-n/2,y+.5-n/2)>n/2)continue;const i=(y*n+x)*4,alpha=data[i+3]/255;if(alpha<.20)continue;const a=Math.random()*Math.PI*2,r=Math.min(w,h)*.47*Math.sqrt(Math.random()),tx=w/2+(x+.5-n/2)*step,ty=h/2+(y+.5-n/2)*step;points.push({x:tx,y:ty,dx:w/2+Math.cos(a)*r-tx,dy:h/2+Math.sin(a)*r-ty,phase:Math.random()*Math.PI*2,bend:(Math.random()-.5)*size*.16,delay:Math.random()*.22,rgb:[data[i],data[i+1],data[i+2]],alpha,r:step*.59,scatterScale:.45+Math.random()*1.25})}return true}
 const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>x*x*x*(x*(x*6-15)+10);
 function frame(t){if(!allowed()||!visible){stop();return}const elapsed=t-start,initial=mode==='intro',duration=initial?3600:5200;if(elapsed>=duration){stop();return}ctx.clearRect(0,0,w,h);
 const nodes=[];let index=0;for(const p of points){let f;if(initial)f=1-ease(clamp((elapsed/2600-p.delay)/(1-p.delay)));else if(elapsed<1200)f=ease(clamp((elapsed/1200-p.delay)/(1-p.delay)));else if(elapsed<1800)f=1;else f=1-ease(clamp(((elapsed-1800)/2400-p.delay)/(1-p.delay)));const fade=ease(clamp((elapsed-(duration-1000))/1000));const wave=Math.sin(Math.PI*f),x=p.x+p.dx*f+Math.cos(p.phase+elapsed*.0008)*p.bend*wave,y=p.y+p.dy*f+Math.sin(p.phase+elapsed*.0008)*p.bend*wave;const dx=x-w/2,dy=y-h/2,limit=Math.min(w,h)*.48,k=Math.min(1,limit/(Math.hypot(dx,dy)||1));const mix=ease(clamp((1-f)*1.35));ctx.fillStyle='rgb('+p.rgb.map((v,i)=>Math.round([101,190,182][i]+(v-[101,190,182][i])*mix)).join(',')+')';const appear=initial?ease(clamp(elapsed/650)):ease(clamp(elapsed/450));ctx.globalAlpha=(1-.48*f)*(1-fade)*appear*(p.alpha+(1-p.alpha)*f);ctx.beginPath();ctx.arc(w/2+dx*k,h/2+dy*k,p.r*(1-f+f*p.scatterScale*.75),0,Math.PI*2);ctx.fill();if(index++%Math.max(1,Math.floor(points.length/85))===0&&f>.08)nodes.push({x:w/2+dx*k,y:h/2+dy*k,f,alpha:appear*(1-fade),r:p.r*p.scatterScale})}ctx.globalAlpha=1;const reach=Math.min(w,h)*.145;ctx.lineWidth=.7;for(let i=0;i<nodes.length;i++){const a=nodes[i];for(let j=i+1;j<nodes.length;j++){const b=nodes[j],d=Math.hypot(a.x-b.x,a.y-b.y);if(d>=reach)continue;const alpha=.32*(1-d/reach)*Math.min(a.f,b.f)*a.alpha;ctx.strokeStyle='rgba(100,220,210,'+alpha+')';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();if((i+j)%11===0){const q=(elapsed*.00028+(i+j)*.13)%1;ctx.fillStyle='rgba(162,245,230,'+Math.min(1,alpha*2.5)+')';ctx.beginPath();ctx.arc(a.x+(b.x-a.x)*q,a.y+(b.y-a.y)*q,1.1,0,Math.PI*2);ctx.fill()}}ctx.fillStyle='rgba(162,245,230,'+(.65*a.f*a.alpha)+')';ctx.beginPath();ctx.arc(a.x,a.y,Math.max(1.3,a.r*1.35)*a.f,0,Math.PI*2);ctx.fill()}if(elapsed>=duration-1000)stage.classList.remove('is-dissolved');raf=requestAnimationFrame(frame)}
 function play(kind){if(!allowed()||!visible||!build()){stage.classList.remove('is-awaiting-intro');return}mode=kind;stage.classList.add('is-dissolved');stage.classList.remove('is-awaiting-intro');start=performance.now();raf=requestAnimationFrame(frame)}
 function intro(){if(!played&&visible&&img.complete&&img.naturalWidth&&allowed()){play('intro');played=true}}
 img.addEventListener('click',()=>{if(!mode)play('burst')});img.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!mode)play('burst')}});
 img.addEventListener('load',intro);img.addEventListener('error',()=>stage.classList.remove('is-awaiting-intro'));if(reduced.matches)stage.classList.remove('is-awaiting-intro');new IntersectionObserver(e=>{visible=e[0].isIntersecting;if(visible)intro();else stop()},{threshold:.15}).observe(stage);
 reduced.addEventListener('change',stop);addEventListener('resize',stop,{passive:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initMosaic);else initMosaic();
})();



