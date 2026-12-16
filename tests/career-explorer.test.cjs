const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const explorer=require('../career-explorer.js');
const read=name=>fs.readFileSync(require.resolve('../'+name),'utf8');
const record=JSON.parse(read('career-data.json'));
const sourcePublications=JSON.parse(read('publications.json'));
const sourceOutputs=JSON.parse(read('scholarly-outputs.json'));
const source=read('career.js');
const context={};
vm.createContext(context);
vm.runInContext(source.slice(0,source.indexOf('function renderDynamic'))+'\nObject.assign(globalThis,{careerMonths,prepareCareerArchive,validDate,timelineDates});})();',context);
const {publications,outputs}=context.prepareCareerArchive(sourcePublications,sourceOutputs);
const groups=context.careerMonths(record,publications,outputs,null);
const all=explorer.flatten(groups);
const categories=new Set(explorer.CATEGORIES.map(c=>c.id));
const state=(mode='overview',cats=categories,topicId=null)=>({mode,categories:cats,topicId});
test('overview and full record preserve all current entries, dates and archive items',()=>{
 const overview=explorer.flatten(explorer.filterGroups(groups,state()));
 const full=explorer.flatten(explorer.filterGroups(groups,state('full')));
 assert.equal(overview.length,all.length);assert.equal(full.length,all.length);
 assert.equal(overview.filter(e=>e.type==='paper').length,publications.length);
 assert.equal(overview.filter(e=>e.type==='abstract').length,outputs.abstracts.length);
 assert(overview.every(e=>e.year===e.item.year&&e.month===e.item.month));
 assert(overview.find(e=>e.item.title==='ISSLS Best Poster Award'&&e.year===2026&&e.month===5));
 assert.equal(explorer.flatten(groups).length,all.length);
});
test('category filtering combines independent types and removes empty years/months',()=>{
 const result=explorer.filterGroups(groups,state('overview',new Set(['awards','grants'])));
 const visible=explorer.flatten(result);
 assert.equal(visible.length,record.awards.length+record.grants.length);
 assert(visible.every(e=>['award','grant'].includes(e.type)));
 for(const months of result.values())for(const bucket of months.values())assert(bucket.left.length+bucket.right.length>0);
 assert.equal(explorer.filterGroups(groups,state('overview',new Set())).size,0);
 const p=explorer.flatten(explorer.filterGroups(groups,state('overview',new Set(['publications']))));
 assert.equal(p.length,publications.length+outputs.chapters.length+outputs.inPress.length);
});
test('highlights are deliberately selective and retain landmark paper, award and academic progress',()=>{
 const highlight=explorer.flatten(explorer.filterGroups(groups,state('highlights')));
 assert(highlight.length<all.length);
 assert(highlight.some(e=>e.type==='award'&&e.item.title==='ISSLS Best Poster Award'));
 assert(highlight.some(e=>e.type==='paper'&&e.item.doi.toLowerCase()==='10.1007/s00586-024-08163-3'));
 assert(highlight.some(e=>e.item.title==='Research Fellow'));
 assert(!highlight.some(e=>e.item.place==='Albert Heijn'||e.item.place==='Starbucks'));
 for(const y of new Set(all.filter(e=>e.type==='paper').map(e=>e.year)))assert(highlight.some(e=>e.type==='paper'&&e.year===y));
});
test('cumulative statistics use all archive records and count neither future years nor in-press work as published',()=>{
 const now=explorer.cumulative(all,Math.max(...all.map(e=>e.year)));
 assert.deepEqual(now,{papers:publications.length,abstracts:outputs.abstracts.length,awards:record.awards.length,grants:record.grants.length});
 assert.deepEqual(explorer.cumulative(all,1989),{papers:0,abstracts:0,awards:0,grants:0});
 const earlier=explorer.cumulative(all,2024);
 assert(earlier.papers<now.papers&&earlier.abstracts<now.abstracts);
 assert.equal(earlier.papers,all.filter(e=>e.type==='paper'&&e.year<=2024).length);
});
test('research theme filtering preserves career records and matches titles/tags without inflated counts',()=>{
 const evs=explorer.TOPICS.find(x=>x.id==='evs');
 const visible=explorer.flatten(explorer.filterGroups(groups,state('overview',categories,'evs')));
 assert(visible.some(e=>e.type==='paper'&&/extracellular vesicle/i.test(e.item.title)));
 assert.equal(visible.filter(e=>e.type==='award').length,record.awards.length);
 assert(visible.filter(e=>['paper','abstract','chapter','inpress','patent'].includes(e.type)).every(e=>explorer.topicMatch(e,evs)));
 const hist=explorer.topicHistories(all);
 const researchYears=all.filter(e=>['paper','abstract','chapter','inpress','patent'].includes(e.type)).map(e=>e.year);
 assert.equal(hist.years[0],Math.min(...researchYears));assert.equal(hist.years.at(-1),Math.max(...researchYears));
 const series=hist.series.find(x=>x.id==='evs');
 assert.equal(series.total,all.filter(e=>explorer.topicMatch(e,evs)).length);
 assert.equal(series.total,Object.values(series.counts).reduce((a,b)=>a+b,0));
 assert(hist.series.length>=5);
});
test('year navigation resolves to an available year when a filter removes a year',()=>{
 assert.equal(explorer.nearestYear(2025,[2026,2024,2017]),2026);
 assert.equal(explorer.nearestYear(2016,[2026,2024,2017]),2017);
 assert.equal(explorer.nearestYear(2025,[]),null);
});
test('gallery draws unique verified local award photos in chronological order',()=>{
 const photos=explorer.photosFor(all);
 const originals=['assets/awards/2026-biospine-japan.jpg','assets/awards/2026-issls-cape-town.jpg','assets/awards/2024-issls-milan.jpg'];
 assert.deepEqual(photos.map(p=>p.src).filter(p=>originals.includes(p)),originals);
 assert.equal(explorer.photosFor([{item:{photo:{src:'https://other.example/image.jpg'}}},...all,...all]).length,photos.length);
});
test('career page includes responsive controls and accessible dialog; full mode expands conference details',()=>{
 const page=read('career.html'),css=read('career.css');
 for(const id of ['cv-explorer-toolbar','cv-explorer-mode-select','cv-explorer-filter-button','cv-explorer-year-select','cv-explorer-stats','cv-explorer-year-list','cv-explorer-topic-rows','cv-explorer-gallery','cv-gallery-close','cv-gallery-original'])assert(page.includes('id="'+id+'"'),id);
 assert(page.includes('career-explorer.js?v='));
 assert(page.indexOf('career-explorer.js?v=')<page.indexOf('career.js?v='));
 assert(page.includes('<dialog class="cv-explorer-gallery"'));
 assert(css.includes('@media(max-width:580px)'));assert(css.includes('prefers-reduced-motion:reduce'));
 assert(css.includes('.cv-explorer-mode-select{display:block'));assert(css.includes('position:sticky'));
 assert(source.includes("conferenceGroupItem(x.members,mode==='full')"));
 assert(source.includes("mode==='full'?Infinity:5"));
});

test('all three documented academic service appointments are included in the timeline and career filters',()=>{
 const roles=[
  ['Spine Section Membership Committee','Orthopaedic Research Society',2024,4],
  ['Social Media Committee','International Society for the Study of the Lumbar Spine',2023,9],
  ['Scientific Advisory Board','JOR Spine',2021,6]
 ];
 for(const mode of ['overview','highlights','full']){
  const visible=explorer.flatten(explorer.filterGroups(groups,state(mode,new Set(['career']))));
  for(const [title,place,year,month] of roles){
   const matches=visible.filter(e=>e.type==='service'&&e.item.title===title&&e.item.place===place);
   assert.equal(matches.length,1,title);
   assert.equal(matches[0].year,year);assert.equal(matches[0].month,month);
  }
 }
 assert(source.includes("E('span','cv-ongoing','Ongoing')"));
});

test('future archive additions automatically reach year navigation, filters, themes and cumulative metrics',()=>{
 const year=Math.max(...all.map(e=>e.year))+1;
 const p={year,title:'Synthetic extracellular vesicle study',doi:'10.0000/timeline-regression',publicationDate:year+'-03-12',tags:['Extracellular Vesicles']};
 const a={year,title:'Synthetic conference abstract',conference:'Example meeting',conferenceStart:year+'-04-10'};
 const chapter={year,title:'Synthetic book chapter',publicationDate:year+'-06'};
 const patent={year,title:'Synthetic patent',date:year+'-07-01'};
 const inPress={year,title:'Synthetic manuscript',acceptedDate:year+'-08-23'};
 const nextData={...record,
  awards:[...record.awards,{year,title:'Synthetic award',date:year+'-05-18'}],
  grants:[...record.grants,{year,title:'Synthetic grant',month:9}],
  service:[...record.service,{year,start:year,startDate:year+'-10-01',end:null,title:'Synthetic appointment'}]};
 const nextOutputs={...outputs,abstracts:[...outputs.abstracts,a],chapters:[...outputs.chapters,chapter],patents:[...outputs.patents,patent],inPress:[...outputs.inPress,inPress]};
 const prepared=context.prepareCareerArchive([...publications,p],nextOutputs);
 const future=context.careerMonths(nextData,prepared.publications,prepared.outputs,null);
 const futureEntries=explorer.flatten(future);
 const expected=[[p.title,'paper',3],[a.title,'abstract',4],[chapter.title,'chapter',6],[patent.title,'patent',7],[inPress.title,'inpress',8],['Synthetic award','award',5],['Synthetic grant','grant',9],['Synthetic appointment','service',10]];
 for(const [title,type,month] of expected){
  const e=futureEntries.find(e=>e.type===type&&e.item.title===title);
  assert(e,title);assert.equal(e.year,year);assert.equal(e.month,month);
  const filtered=explorer.flatten(explorer.filterGroups(future,state('overview',new Set([explorer.CATEGORIES.find(c=>c.types.includes(type)).id]))));
  assert(filtered.some(e=>e.item.title===title));
 }
 assert.equal(explorer.topicHistories(futureEntries).years.at(-1),year);
 assert(explorer.topicHistories(futureEntries).series.find(t=>t.id==='evs').counts[year]>0);
 assert(explorer.flatten(explorer.filterGroups(future,state('highlights'))).some(e=>e.item.title===p.title));
 const previous=explorer.cumulative(all,year);
 assert.deepEqual(explorer.cumulative(futureEntries,year),Object.fromEntries(Object.entries(previous).map(([k,v])=>[k,v+1])));
 assert.deepEqual(explorer.cumulative(futureEntries,year-1),previous);
});

test('a published in-press manuscript is not duplicated even if DOI is newly assigned',()=>{
 const paper={title:'Synthetic accepted paper',doi:'10.0000/example'};
 const duplicate={...paper,doi:'https://doi.org/10.0000/EXAMPLE'};
 const accepted={title:' Synthetic accepted paper. ',doi:null};
 const distinct={title:paper.title,doi:'10.0000/another'};
 const unrelated={title:'Another accepted paper',doi:null};
 const result=context.prepareCareerArchive([paper,duplicate],{inPress:[accepted,duplicate,distinct,unrelated],abstracts:[accepted]});
 assert.equal(result.publications.length,1);
 assert.equal(result.outputs.inPress.length,2);
 assert(result.outputs.inPress.includes(distinct)&&result.outputs.inPress.includes(unrelated));
 assert.equal(result.outputs.abstracts.length,1);
});

test('verified archive dates take priority, indexed dates are fallback and year-only dates are not invented',()=>{
 const p={year:2027,title:'Date test',doi:'https://doi.org/10.0000/Test'};
 const meta={timelinePublicationDates:{'10.0000/test':{date:'2027-03-01'}}};
 const index=new Map([['10.0000/test',{publication_date:'2027-02-01',publication_date_precision:'month'}]]);
 assert.equal(context.timelineDates({...p,publicationDate:'2027-04'},'paper',meta,index).month,4);
 assert.equal(context.timelineDates(p,'paper',meta,index).month,3);
 assert.equal(context.timelineDates(p,'paper',{},index).month,2);
 const yearOnly=new Map([['10.0000/test',{publication_date:'2027-01-01',publication_date_precision:'year'}]]);
 assert.equal(context.timelineDates(p,'paper',{},yearOnly).month,undefined);
 for(const invalid of ['2027','2027-02-30','2027-12-00','2027-01-32','2027-13'])assert.equal(context.validDate(invalid),null);
 assert.equal(context.validDate('2028-02-29'),'2028-02-29');
});

test('portrait network expands beyond the photo while remaining inside its responsive canvas',()=>{
 const css=read('career.css');
 assert(css.includes('inset:-10%;width:120%;height:120%'));
 assert(css.includes('@media(max-width:800px){.cv-neural-field{inset:-6%;width:112%;height:112%}}'));
 const script=source.slice(source.indexOf('function initLivingPortrait()'),source.indexOf('function initMosaic()'));
 const body=script.slice(0,script.indexOf(" if(document.readyState==='loading')"));
 for(const [size,factor] of [[440,1.2],[250,1.12],[220,1.12]]){
  const points=[],frames=[],events={};const width=Math.round(size*factor);
  const ctx={setTransform(){},clearRect(){points.length=0;},beginPath(){},moveTo(){},lineTo(){},stroke(){},fill(){},arc(x,y,r){points.push({x,y,r});}};
  const canvas={clientWidth:width,clientHeight:width,getContext:()=>ctx,getBoundingClientRect:()=>({left:20,top:20,width,height:width})};
  const host={clientWidth:size,clientHeight:size,querySelector:s=>s==='.cv-neural-field'?canvas:{classList:{contains:()=>false}},addEventListener:(type,fn)=>{events[type]=fn;}};
  const reduced={matches:false,addEventListener(){}};
  const environment={document:{querySelector:()=>host,hidden:false,addEventListener(){}},matchMedia:()=>reduced,devicePixelRatio:2,requestAnimationFrame:fn=>(frames.push(fn),frames.length),ResizeObserver:class{observe(){}},IntersectionObserver:class{observe(){}}};
  vm.runInNewContext(body+'\ninitLivingPortrait();',environment);
  assert.equal(canvas.width,width*2);
  frames.shift()(1000);
  const radius=p=>Math.hypot(p.x-width/2,p.y-width/2);
  assert(Math.max(...points.map(radius))>size*.50,'Expanded outer network');
  assert(points.every(p=>p.x-p.r>=0&&p.y-p.r>=0&&p.x+p.r<=width&&p.y+p.r<=width),'No clipped particles');
  assert(points.slice(-96).every(p=>radius(p)>size*.36&&radius(p)<size*.41),'Membrane follows unchanged portrait edge');
  events.pointermove({pointerType:'mouse',clientX:20+width*.83,clientY:20+width*.5});
  frames.shift()(1040);
  assert(points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
  reduced.matches=true;frames.shift()(1080);assert.equal(frames.length,0);
 }
});

function syntheticField({size=200,step=5,cx=150,cy=150}={}){
 const points=[],n=Math.round(size/step),originX=cx-size/2,originY=cy-size/2;
 for(let gy=0;gy<n;gy++)for(let gx=0;gx<n;gx++){
  const x=originX+(gx+.5)*step,y=originY+(gy+.5)*step;
  if(Math.hypot(x-cx,y-cy)>size/2)continue;
  points.push({gx,gy,x,y,r:step*.59,rgb:[200,180,160],phase:gx*2.39+gy*3.73,mobility:.65+(gx%5)*.08,scatterScale:1.2});
 }
 return {step,size,originX,originY,points};
}

test('portrait introduction and hover reuse the same sampled, image-coloured circular particle field',()=>{
 const code=source.slice(source.indexOf('const portraitParticleCache'),source.indexOf('function initMosaic()'));
 let reads=0;
 const ctx={drawImage(){},getImageData(x,y,w,h){reads++;const data=new Uint8ClampedArray(w*h*4);for(let i=0;i<data.length;i+=4){data[i]=201;data[i+1]=105;data[i+2]=80;data[i+3]=255;}return {data};}};
 const env={document:{createElement:()=>({getContext:()=>ctx})}};
 vm.runInNewContext(code+'\nthis.field=portraitParticleField;this.box=portraitPhotoBox;',env);
 const img={offsetLeft:50,offsetTop:50,clientLeft:1,clientTop:1,clientWidth:200,clientHeight:200,naturalWidth:400,naturalHeight:400};
 const box=env.box(img),a=env.field(img,box),b=env.field(img,box);
 assert.equal(a,b);assert.equal(reads,1);assert(a.points.length>2000);
 assert(a.points.every(p=>Math.hypot(p.x-box.cx,p.y-box.cy)<=box.radius));
 assert.deepEqual(Array.from(a.points[0].rgb),[201,105,80]);
 assert(source.includes('portraitParticleField(img,portraitPhotoBox(img))'));
 assert(source.includes('const field=portraitParticleField(img,photo)'));
});

test('the actual portrait particles independently scatter, leave a continuous trail and return to their homes',()=>{
 const trailCode=source.slice(source.indexOf('function createPortraitTrail('),source.indexOf('function initPortraitTrail()'));
 const env={};vm.runInNewContext(trailCode+'\nthis.createTrail=createPortraitTrail;',env);
 const field=syntheticField(),model=env.createTrail({field,radius:35,life:1050});
 model.move(null,{x:90,y:150},0);
 assert(model.active(0).every(p=>p.strength===0));
 const mature=model.active(110);
 assert(mature.some(p=>Math.hypot(p.x-p.homeX,p.y-p.homeY)>20),'Real particle displacement, not a dot overlay');
 assert(mature.every(p=>field.points.some(q=>q.gx===p.gx&&q.gy===p.gy&&q.x===p.homeX&&q.y===p.homeY)));
 model.move({x:90,y:150},{x:210,y:150},120);
 const cells=model.active(230);
 for(const x of [95,120,150,180,205])assert(cells.some(p=>Math.hypot(p.homeX-x,p.homeY-150)<8&&p.strength>.45),'Continuous trail at '+x);
 model.stamp(240,150,240);
 const nearEdge=model.active(350);
 assert(nearEdge.some(p=>Math.hypot(p.x-150,p.y-150)>100),'Particles can escape the original circle');
 assert(nearEdge.every(p=>Math.hypot(p.homeX-150,p.homeY-150)<=100));
 const center=(list,x)=>list.find(p=>Math.abs(p.homeX-x)<4&&Math.abs(p.homeY-150)<4);
 const before=center(model.active(350),150),after=center(model.active(850),150);
 assert(before&&after&&after.strength<before.strength&&after.strength>0);
 assert(Math.hypot(after.x-after.homeX,after.y-after.homeY)<Math.hypot(before.x-before.homeX,before.y-before.homeY));
 assert.equal(model.active(1291).length,0);
 model.stamp(150,150,1400);model.stamp(150,150,2100);
 assert(center(model.active(2200),150).strength>.65,'Stationary pointer keeps the local particles loose');
 model.clear();assert.equal(model.active(2201).length,0);
});

test('portrait trail erases only circular footprints, is mouse-only and cancels for click animation and reduced motion',()=>{
 const code=source.slice(source.indexOf('function createPortraitTrail('),source.lastIndexOf("if(document.readyState==='loading')"));
 const classes=new Set(),listeners={},frames=new Map(),media={matches:false,addEventListener(type,fn){listeners['media:'+type]=fn;}};
 let sequence=0,now=1000,drawn=0,erased=0,scattered=0,depth=0;
 const style={removeProperty(k){delete this[k];}};
 const stack=[];
 const ctx={globalCompositeOperation:'source-over',setTransform(){},clearRect(){},save(){stack.push(this.globalCompositeOperation);depth++;},restore(){this.globalCompositeOperation=stack.pop();depth--;},beginPath(){},arc(){},clip(){},fill(){if(this.globalCompositeOperation==='destination-out')erased++;else scattered++;},drawImage(){drawn++;},fillRect(){assert.fail('No square pixel removal');},moveTo(){},lineTo(){},stroke(){}};
 const img={clientWidth:200,clientHeight:200,clientLeft:1,clientTop:1,offsetWidth:202,offsetLeft:49,offsetTop:49,naturalWidth:400,naturalHeight:400,style,getBoundingClientRect:()=>({left:50,top:50,width:200,height:200}),addEventListener:(name,fn)=>{listeners[name]=fn;}};
 const canvas={getContext:()=>ctx};
 const stage={clientWidth:300,clientHeight:300,querySelector:s=>s==='img'?img:canvas,classList:{contains:c=>classes.has(c),add:c=>classes.add(c),remove:c=>classes.delete(c)}};
 const env={portraitPhotoBox:()=>({x:50,y:50,width:200,height:200,cx:150,cy:150,radius:100}),portraitParticleField:()=>syntheticField(),document:{querySelector:()=>stage,hidden:false,addEventListener(){}},matchMedia:()=>media,performance:{now:()=>now},devicePixelRatio:1,requestAnimationFrame(fn){frames.set(++sequence,fn);return sequence;},cancelAnimationFrame(id){frames.delete(id);},ResizeObserver:class{observe(){}}};
 vm.runInNewContext(code+'\ninitPortraitTrail();',env);
 const move=(pointerType)=>listeners.pointermove({pointerType,clientX:150,clientY:150});
 function tick(t){now=t;const [id,fn]=frames.entries().next().value;frames.delete(id);fn(t);}
 move('touch');assert.equal(frames.size,0);
 move('mouse');tick(1000);tick(1110);assert(classes.has('is-trailing'));assert(drawn>0&&erased>0&&scattered>0);assert.equal(depth,0);
 listeners.pointerleave();tick(2161);assert(!classes.has('is-trailing'));assert.equal(frames.size,0);
 move('mouse');tick(2200);listeners.click();assert(!classes.has('is-trailing'));assert.equal(frames.size,0);
 classes.add('is-mosaic-playing');move('mouse');assert.equal(frames.size,0);
 classes.delete('is-mosaic-playing');media.matches=true;listeners['media:change']();move('mouse');assert.equal(frames.size,0);
 assert(!read('career.html').includes('title="Move the mouse'));
});
