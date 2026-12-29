const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {GRADES,gradePath,scene,drawMicro,TISSUES,MICRO_GEOMETRY,microPath,paint3D,loadCycle,deform,CHANGES,secretionCloud,cepExchange}=require('../assets/js/disc-tissue.js');
test('five severity stages have unique local rendered assets and descriptions',()=>{
 assert.equal(GRADES.length,5);assert.equal(GRADES[0][0],'Healthy');assert.equal(GRADES[3][0],'Severe');assert.equal(GRADES[4][0],'Advanced');
 for(let i=0;i<GRADES.length;i++){const p=path.join(__dirname,'..',gradePath(i));assert.ok(fs.statSync(p).size>10000);assert.equal(fs.readFileSync(p).subarray(8,12).toString(),'WEBP');assert.ok(GRADES[i][1].length>30)}
});
test('micro scene is deterministic and contains distinct cells, collagen, proteoglycans and secretion particles',()=>{
 const a=scene();assert.deepEqual(a,scene());assert.equal(a.cells.length,4);assert.ok(a.fibers.length>100);assert.ok(a.pgs.length>150);assert.ok(a.particles.length>50);assert.equal(new Set(a.particles.map(p=>p.cell)).size,4);
 const calls=[];const ctx=new Proxy({}, {get(t,k){if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...args)=>calls.push([k,...args])},set(t,k,v){return true}});
 drawMicro(ctx,0);const first=JSON.stringify(calls);calls.length=0;drawMicro(ctx,3);assert.notEqual(JSON.stringify(calls),first);assert.ok(calls.some(c=>c[0]==='bezierCurveTo'));assert.ok(calls.some(c=>c[0]==='arc'));
});
test('homepage has one accessible IDD slider and microenvironment affordances',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 for(const id of ['disc-idd-slider','disc-callouts','disc-micro-canvas','disc-tissue-back','disc-micro-pause'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.match(html,/label for="disc-idd-slider"/);assert.match(html,/class="disc-controls"/);assert.doesNotMatch(html,/class="disc-annotation"/);assert.match(html,/role="tooltip"/);assert.doesNotMatch(html,/id="disc-idd-controls"[^>]*hidden/);assert.doesNotMatch(html,/id="disc-idd-mode"|class="disc-parts"/);assert.equal((html.match(/data-disc-part="/g)||[]).length,3);assert.match(html,/not Pfirrmann MRI grades or a histological score/);assert.match(html,/assets\/js\/disc-tissue\.js/);assert.doesNotMatch(html,/data-disc-view="intact"/);
});
test('interactive severity updates turntable and micro view pauses and exits',async()=>{
 const vm=require('node:vm'),source=fs.readFileSync(path.join(__dirname,'../assets/js/disc-tissue.js'),'utf8'),ids={},frames=new Map();let frame=0;
 function el(dataset={}){return {dataset,hidden:false,textContent:'',value:'0',attrs:{},events:{},classList:{toggle(){}},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,f){this.events[k]=f},click(){this.events.click?.()},focus(){}}}
 for(const k of ['disc-stage','disc-tissue-layer','disc-idd-image','disc-micro-canvas','disc-idd-slider','disc-tissue-back','disc-micro-pause','disc-tissue-status','disc-tissue-title','disc-idd-controls','disc-micro-legend','disc-idd-grade','disc-idd-description','disc-micro-tie2','disc-micro-explode','disc-micro-aggrecan','disc-pg-detail','disc-micro-aggrecan-text','disc-micro-collagen-text'])ids[k]=el();
 const ctx=new Proxy({}, {get(t,k){if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return ()=>{}},set(){return true}});
 Object.assign(ids['disc-micro-canvas'],{clientWidth:600,clientHeight:450,getContext:()=>ctx});
 const views=[el({discView:'cutaway'}),el({discView:'exploded'})],parts=[el({discPart:'np'}),el({discPart:'af'}),el({discPart:'ep'})],panel=el(),grades=[];
 panel.querySelectorAll=s=>s==='[data-disc-part]'?parts:s==='[data-disc-view]'?views:[];panel.querySelector=()=>parts[0];panel.dispatchEvent=e=>{if(e.type==='disc:grade')grades.push(e.detail.grade);panel.events[e.type]?.(e)};
 class Image{set src(v){this.url=v;queueMicrotask(()=>this.onload())}get src(){return this.url}}
 class CustomEvent{constructor(type,opts={}){this.type=type;this.detail=opts.detail}}
 const window={devicePixelRatio:1,matchMedia:()=>({matches:false}),requestAnimationFrame(f){frames.set(++frame,f);return frame},cancelAnimationFrame(i){frames.delete(i)}};
 vm.runInNewContext(source,{document:{getElementById:id=>ids[id],querySelector:()=>panel,createElement:tag=>{assert.equal(tag,'canvas');return {width:0,height:0,getContext:()=>ctx}}},window,Image,CustomEvent,performance:{now:()=>100}});
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 ids['disc-idd-slider'].value='2';ids['disc-idd-slider'].events.input();ids['disc-idd-slider'].value='4';ids['disc-idd-slider'].events.input();await flush();
 assert.deepEqual(grades,[2,4]);assert.equal(ids['disc-idd-grade'].textContent,'Advanced');assert.equal(ids['disc-idd-controls'].hidden,false);
 parts[0].click();await flush();assert.match(ids['disc-tissue-title'].textContent,/Advanced/);assert.equal(ids['disc-micro-tie2'].hidden,true);assert.equal(ids['disc-pg-detail'].hidden,true);assert.equal(ids['disc-micro-aggrecan'].hidden,true);assert.equal(ids['disc-micro-canvas'].hidden,false);assert.equal(ids['disc-idd-controls'].hidden,false);assert.equal(frames.size,1);
 ids['disc-idd-slider'].value='1';ids['disc-idd-slider'].events.input();await flush();assert.match(ids['disc-tissue-title'].textContent,/Mild/);assert.equal(ids['disc-micro-tie2'].hidden,false);assert.equal(ids['disc-pg-detail'].hidden,false);assert.equal(ids['disc-micro-aggrecan-text'].textContent,'Aggrecan aggregates');assert.equal(ids['disc-tissue-layer'].hidden,false);assert.deepEqual(grades,[2,4]);
 ids['disc-pg-detail'].open=true;ids['disc-idd-slider'].value='3';ids['disc-idd-slider'].events.input();await flush();assert.match(ids['disc-tissue-title'].textContent,/Severe/);assert.equal(ids['disc-micro-tie2'].hidden,true);assert.equal(ids['disc-pg-detail'].open,false);assert.equal(ids['disc-pg-detail'].hidden,true);assert.equal(ids['disc-micro-collagen-text'].textContent,'Fibrotic collagen bundles');
 ids['disc-idd-slider'].value='4';ids['disc-idd-slider'].events.input();await flush();assert.match(ids['disc-tissue-title'].textContent,/Advanced/);
 ids['disc-micro-pause'].click();assert.equal(frames.size,0);assert.equal(ids['disc-micro-pause'].attrs['aria-pressed'],'true');
 panel.events.keydown({key:'Escape'});await flush();assert.equal(ids['disc-idd-slider'].value,'4');assert.equal(ids['disc-tissue-layer'].hidden,true);assert.equal(ids['disc-micro-legend'].hidden,true);
 parts[1].click();await flush();assert.match(ids['disc-tissue-title'].textContent,/Annulus fibrosus/);assert.match(ids['disc-micro-canvas'].attrs['aria-label'],/angle-ply/);
 ids['disc-micro-explode'].click();await flush();assert.match(ids['disc-tissue-title'].textContent,/Exploded/);assert.equal(ids['disc-micro-pause'].hidden,true);
 ids['disc-idd-slider'].value='3';ids['disc-idd-slider'].events.input();await flush();assert.match(ids['disc-tissue-title'].textContent,/Severe.*Exploded/);
 ids['disc-idd-slider'].value='4';ids['disc-idd-slider'].events.input();await flush();ids['disc-micro-explode'].click();await flush();assert.doesNotMatch(ids['disc-tissue-title'].textContent,/Exploded/);
 panel.events['disc:micro']({detail:{part:'ep'}});await flush();assert.match(ids['disc-tissue-title'].textContent,/Cartilaginous endplate/);assert.equal(ids['disc-idd-slider'].value,'4');ids['disc-tissue-back'].click();assert.equal(ids['disc-tissue-layer'].hidden,true);
 ids['disc-idd-slider'].value='0';ids['disc-idd-slider'].events.input();assert.equal(ids['disc-tissue-layer'].hidden,true);assert.equal(ids['disc-idd-grade'].textContent,'Healthy');assert.equal(ids['disc-idd-controls'].hidden,false);assert.deepEqual(grades,[2,4,4,4,0]);
});

test('all 16 degeneration turntable atlases are present and are WebP images',()=>{
 for(let g=1;g<=4;g++)for(let a=0;a<4;a++){const file=path.join(__dirname,'..','assets/home/disc-model-idd/turntable-'+g+'-'+a+'.webp'),b=fs.readFileSync(file);assert.ok(b.length>50000);assert.equal(b.subarray(8,12).toString(),'WEBP')}
});

test('15 distinct 3D anatomy renders have projected callouts and flows',()=>{
 const hashes=new Set();
 for(const part of ['np','af','ep'])for(let grade=0;grade<5;grade++){
  const b=fs.readFileSync(path.join(__dirname,'..',microPath(part,grade)));assert.ok(b.length>20000);assert.equal(b.subarray(8,12).toString(),'WEBP');hashes.add(require('node:crypto').createHash('sha256').update(b).digest('hex'));
  const edu=microPath(part,grade).includes('disc-micro-edu');
  const expected=Object.keys(TISSUES[part].labels).filter(k=>{
   if(part==='np'){if(k==='tie2')return grade<2;if(k==='aggrecan')return grade<=2;if(['cluster','cleft'].includes(k))return edu&&grade>=2;}
   if(part==='af'){if(k==='fissure')return edu&&grade>=2;if(['cluster','ingrowth'].includes(k))return edu&&grade>=3;}
   if(part==='ep'){if(['ingrowth','immune'].includes(k))return grade>=3;if(k==='mineral')return edu&&grade>=1;if(k==='defect')return edu&&grade>=3;}
   return true;
  });
  assert.deepEqual(Object.keys(MICRO_GEOMETRY[part][grade].labels).sort(),expected.sort());
  const calls=[];const ctx=new Proxy({}, {get(t,k){if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...args)=>calls.push([k,...args])},set(){return true}});
  paint3D(ctx,0,part,{},grade);assert.ok(calls.some(c=>c[0]==='drawImage'));const before=JSON.stringify(calls);calls.length=0;paint3D(ctx,5,part,{},grade);assert.notEqual(JSON.stringify(calls),before);
 }
 assert.equal(hashes.size,15);assert.match(TISSUES.np.labels.tie2[0],/Tie2/);
 assert.equal(TISSUES.np.labels.cell[0],'NP cell');
 assert.deepEqual(MICRO_GEOMETRY.np.map(g=>g.secretors.filter(s=>s.tie).length),[1,1,0,0,0]);
 assert.deepEqual(MICRO_GEOMETRY.np.map(g=>g.flows.water.length),[48,37,25,14,6]);
 for(const [grade,g] of MICRO_GEOMETRY.ep.entries()){
  assert.deepEqual(Object.keys(g.flows),['bloodIn','bloodOut','nutrient','waste','water',...(grade>=3?['immune']:[])]);
  const blood=[...g.flows.bloodIn,...g.flows.bloodOut].flat();
  if(grade<3)assert.ok(blood.every(p=>p[1]>295));else assert.ok(blood.some(p=>p[1]<260));
 }
 assert.deepEqual(MICRO_GEOMETRY.ep.map(g=>g.cepStats.chondrocytes),[16,13,9,6,3]);
 assert.deepEqual(MICRO_GEOMETRY.ep.map(g=>g.cepStats.normalCapillaries),[5,4,3,2,1]);
 assert.deepEqual(MICRO_GEOMETRY.ep.map(g=>g.cepStats.ingrownVessels),[0,0,0,1,2]);
 assert.deepEqual(MICRO_GEOMETRY.ep.map(g=>g.flows.nutrient.length),[20,12,6,2,1]);
 assert.equal(CHANGES.af.length,5);
});
test('mechanical loading deforms NP and AF, leaves bone stationary, and reverses during recovery',()=>{
 assert.equal(loadCycle(0).strain,0);assert.ok(loadCycle(5).strain>.99);assert.ok(loadCycle(9).strain<1e-10);assert.equal(loadCycle(3).loading,true);assert.equal(loadCycle(7).loading,false);
 const n=deform('np',0,5,650,100),a=deform('af',0,5,650,100);
 assert.ok(n[0]>650&&n[1]>100);assert.ok(a[0]>n[0]);assert.deepEqual(deform('ep',0,5,505,400),[505,400]);assert.ok(deform('ep',0,5,505,120)[1]>120);assert.deepEqual(deform('np',4,0,650,100),[650,100]);
});

test('NP secretions form independently moving rounded clouds rather than streams',()=>{
 const [tie,np]=MICRO_GEOMETRY.np[0].secretors;
 const cloud=secretionCloud(tie,0,0,1),other=secretionCloud(np,1,0,1);
 assert.ok(cloud.length>other.length);assert.notDeepEqual(cloud,secretionCloud(tie,0,0,2));
 assert.ok(cloud.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.r>0&&p.a>=0));
 assert.ok(cloud.some(p=>p.x<tie.center[0]&&p.y<tie.center[1]));assert.ok(cloud.some(p=>p.x>tie.center[0]&&p.y>tie.center[1]));
 assert.equal(MICRO_GEOMETRY.np[2].labels.tie2,undefined);
});

test('CEP exchange is synchronized with loading and recovery, and reduced at later IDD grades',()=>{
 assert.ok(cepExchange('nutrient',0,7).intensity>cepExchange('nutrient',0,3).intensity);
 assert.ok(cepExchange('waste',0,3).intensity>cepExchange('waste',0,7).intensity);
 assert.equal(cepExchange('water',0,3).reverse,false);assert.equal(cepExchange('water',0,7).reverse,true);
 assert.ok(cepExchange('nutrient',0,3).intensity>0);assert.ok(cepExchange('waste',0,7).intensity>0);
 for(const k of ['nutrient','waste','water'])for(let g=0;g<4;g++)assert.ok(cepExchange(k,g,3).intensity>cepExchange(k,g+1,3).intensity);
 const stats=MICRO_GEOMETRY.ep.map(g=>g.cepStats);
 assert.ok(stats.every((g,i)=>!i||g.radius<stats[i-1].radius));assert.equal(stats[2].immuneCells,0);assert.ok(stats[3].immuneCells>0&&stats[4].immuneCells>stats[3].immuneCells);
});

test('silver secretion markers increase in healthy tissue and retain Tie2-specific accents',()=>{
 const [tie,np]=MICRO_GEOMETRY.np[0].secretors;
 const healthy=secretionCloud(np,1,0,1),advanced=secretionCloud(np,1,4,1),progen=secretionCloud(tie,0,0,1);
 assert.ok(healthy.length>advanced.length*3);
 assert.ok(progen.length>healthy.length);
 assert.ok(healthy.every(p=>['#b9ccdf','#dce5ef'].includes(p.color)));
 assert.ok(progen.some(p=>p.color==='#80ffad'));
 assert.ok(progen.some(p=>p.color==='#dce5ef'));
 assert.equal(TISSUES.np.labels.aggrecan[3],'#ff79b5');
 assert.match(TISSUES.af.labels.cells[0],/Fibroblast-like/);
 const point=healthy[0];assert.notDeepEqual(deform('np',0,5,point.x,point.y),deform('np',0,0,point.x,point.y));
});

test('every tissue grade projects all intracellular nuclei from its actual 3D scene',()=>{
 for(const [part,counts] of Object.entries({np:[6,6,5,4,3],af:[15,15,15,10,10],ep:[21,18,13,12,12]})){
  const additions={np:[0,0,2,3,3],af:[0,0,0,2,2],ep:[0,0,0,0,0]};
  assert.deepEqual(MICRO_GEOMETRY[part].map(g=>g.nuclei.length),counts.map((n,i)=>n+(microPath(part,i).includes('disc-micro-edu')?additions[part][i]:0)));
  for(const g of MICRO_GEOMETRY[part])assert.ok(g.nuclei.every(([x,y,rx,ry,a])=>x>0&&x<800&&y>0&&y<600&&rx>0&&ry>0&&Number.isFinite(a)));
 }
});

test('fifteen separated close-up scenes have projected components and no transport',()=>{
 const {EXPLODED_GEOMETRY,microPath,paint3D}=require('../assets/js/disc-tissue.js'),hashes=new Set();
 for(const part of ['np','af','ep'])for(let g=0;g<5;g++){
  const bytes=fs.readFileSync(path.join(__dirname,'..',microPath(part,g,true)));
  hashes.add(require('node:crypto').createHash('sha256').update(bytes).digest('hex'));assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  const m=EXPLODED_GEOMETRY[part][g];assert.equal(m.nuclei.length,MICRO_GEOMETRY[part][g].nuclei.length);assert.deepEqual(m.flows,{});
  assert.deepEqual(Object.keys(m.labels).sort(),Object.keys(MICRO_GEOMETRY[part][g].labels).sort());
  const calls=[];const ctx=new Proxy({}, {get(t,k){if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...args)=>calls.push([k,...args])},set(){return true}});
  paint3D(ctx,5,part,{},g,true);assert.ok(calls.some(c=>c[0]==='drawImage'));assert.ok(!calls.some(c=>c[0]==='fillText'&&String(c[1]).includes('compression')));
 }
 assert.equal(hashes.size,15);
});
test('force arrows identify axial compression and hoop tension',()=>{
 const {forceArrows}=require('../assets/js/disc-tissue.js');
 for(const [part,msg] of [['np','Axial compression'],['af','Circumferential (hoop) tension'],['ep','Supporting bone reaction']]){
  const calls=[];const ctx=new Proxy({}, {get(t,k){return (...args)=>calls.push([k,...args])},set(){return true}});
  forceArrows(ctx,part,4);assert.ok(calls.some(c=>c[0]==='fillText'&&c[1]===msg));assert.ok(calls.filter(c=>c[0]==='lineTo').length>=6);
 }
});

test('teaching controls cover each scale and allow a clean unlabelled plate',()=>{
 const html=require('fs').readFileSync(require('path').join(__dirname,'../index.html'),'utf8');
 for(const id of ['atlas-labels','atlas-full','atlas-time','atlas-rate'])assert.equal(html.split('id="'+id+'"').length,2);
 for(const part of ['disc','np','af','ep'])assert.ok(html.includes('data-atlas="'+part+'"'));
 for(const part of ['np','af','ep']){
  const text=[];
  const ctx=new Proxy({}, {get(t,k){if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});if(k==='fillText')return value=>text.push(value);return ()=>{}},set(){return true}});
  paint3D(ctx,3,part,{},0,false,false);assert.equal(text.length,0);
  paint3D(ctx,3,part,{},0,false,true);assert.ok(text.length>0);
 }
});

test('education references and stress markers are tissue-specific and bounded',()=>{
 const {evidenceFor,npStressMarkers}=require('../assets/js/disc-tissue.js');
 for(const part of ['np','af','ep','disc']){
  const refs=evidenceFor(part);assert.ok(refs.length>=2);assert.ok(refs.every(r=>r[1].startsWith('10.')));
 }
 const source=MICRO_GEOMETRY.np[0].secretors[0];
 assert.equal(npStressMarkers(source,0,0,1).length,0);
 assert.ok(npStressMarkers(source,0,4,1).length>npStressMarkers(source,0,1,1).length);
 assert.ok(npStressMarkers(source,0,4,1).every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.alpha)));
});
test('all thirty teaching plates are activated with the matching render projections',()=>{
 for(const part of ['np','af','ep'])for(let g=0;g<5;g++)for(const exploded of [false,true])assert.match(microPath(part,g,exploded),/disc-micro-edu/);
});

test('AF refinement labels the regional cell phenotype and actual interlamellar architecture',()=>{
 for(let grade=0;grade<5;grade++){
  const m=MICRO_GEOMETRY.af[grade];
  for(const k of ['lamella','innercell','cells','fibers','bridges','matrix']){
   const [x,y]=m.labels[k];assert.ok(x>0&&x<800&&y>0&&y<600);
  }
  assert.equal(Boolean(m.labels.ingrowth),grade>=3);
  assert.ok(m.labels.innercell[0]<m.labels.cells[0]);
 }
 assert.ok(CHANGES.af[0].includes('fibrocartilage'));assert.ok(CHANGES.af[4].includes('not as an inevitable feature'));
});

test('AF motion uses bounded atlas draws and follows recruited collagen tracks',()=>{
 const {afFrameAt,afPhase,afLoadPath,afTensionPaths,drawAFLoadPlate}=require('../assets/js/disc-tissue.js');
 assert.deepEqual(afFrameAt(0),{first:0,second:1,mix:0});
 assert.deepEqual(afFrameAt(1),{first:4,second:4,mix:0});
 assert.deepEqual(afFrameAt(.375),{first:1,second:2,mix:.5});
 assert.match(afPhase(0),/Relaxed/);assert.match(afPhase(2),/Recruiting/);
 assert.match(afPhase(5),/Hoop tension/);assert.match(afPhase(8),/recoil/);
 for(let grade=0;grade<5;grade++){
  const bytes=fs.readFileSync(path.join(__dirname,'..',afLoadPath(grade).split('?')[0]));
  assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  const rest=afTensionPaths(grade,0),loaded=afTensionPaths(grade,5);
  assert.ok(rest.length>=3);assert.equal(rest.length,loaded.length);
  assert.ok(rest.every((row,i)=>row.length>=3&&row.length===loaded[i].length&&row.flat().every(Number.isFinite)));
  assert.notDeepEqual(rest,loaded);
  for(let t=0;t<=10;t+=.1){
   const calls=[];const ctx=new Proxy({}, {get(target,k){return (...args)=>calls.push([k,...args])},set(){return true}});
   drawAFLoadPlate(ctx,{},grade,t);
   const draws=calls.filter(c=>c[0]==='drawImage');
   assert.ok(draws.length>=1&&draws.length<=2);
   for(const [,image,x,y,w,h] of draws)assert.ok(x>=0&&y>=0&&x+w<=2880&&y+h<=1440&&w===960&&h===720);
  }
 }
});

test('NP fissures are focal progressive separations with tapered openings and retained tissue bridges',()=>{
 for(let grade=0;grade<5;grade++){
  const m=MICRO_GEOMETRY.np[grade],e=require('../assets/js/disc-tissue.js').EXPLODED_GEOMETRY.np[grade];
  if(grade<2){assert.ok(!m.labels.cleft);continue}
  assert.ok(m.labels.cleft&&e.labels.cleft);assert.deepEqual(m.npFissure,e.npFissure);
  assert.ok(m.npFissure.maxOpening>0&&m.npFissure.maxOpening<.15);
  assert.equal(m.npFissure.bridges,grade-2);
  assert.equal(m.npFissure.branches,Number(grade>=3));
  if(grade>2)assert.ok(m.npFissure.maxOpening>MICRO_GEOMETRY.np[grade-1].npFissure.maxOpening);
 }
});
test('CEP supply and drainage are joined at fine capillary tips, with decreasing healthy bed coverage',()=>{
 const {EXPLODED_GEOMETRY}=require('../assets/js/disc-tissue.js');
 for(let grade=0;grade<5;grade++){
  const {cepStats,flows}=MICRO_GEOMETRY.ep[grade];
  assert.equal(cepStats.marrowTrunks,2);
  assert.equal(cepStats.terminalBuds,cepStats.normalCapillaries*(grade<3?2:1));
  assert.deepEqual(cepStats,EXPLODED_GEOMETRY.ep[grade].cepStats);
  assert.equal(flows.bloodIn.length,cepStats.normalCapillaries+cepStats.ingrownVessels);
  assert.equal(flows.bloodIn.length,flows.bloodOut.length);
  for(let i=0;i<flows.bloodIn.length;i++){
   assert.deepEqual(flows.bloodIn[i].at(-1),flows.bloodOut[i][0]);
   assert.ok(flows.bloodIn[i].length>=20&&flows.bloodOut[i].length>=20);
  }
  // Adult native vessels stop before the cartilaginous layer.
  for(const path of [...flows.bloodIn.slice(0,cepStats.normalCapillaries),...flows.bloodOut.slice(0,cepStats.normalCapillaries)])assert.ok(path.every(p=>p[1]>295));
  if(grade>0)assert.ok(cepStats.terminalBuds<MICRO_GEOMETRY.ep[grade-1].cepStats.terminalBuds);
 }
});

test('NP annotations and leaders use only structures resolved in the current assembled or exploded plate',()=>{
 const {EXPLODED_GEOMETRY}=require('../assets/js/disc-tissue.js');
 for(const exploded of [false,true])for(let g=0;g<5;g++){
  const data=(exploded?EXPLODED_GEOMETRY:MICRO_GEOMETRY).np[g],calls=[];
  const ctx=new Proxy({}, {get(t,k){if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...args)=>calls.push([k,...args])},set(){return true}});
  paint3D(ctx,0,'np',{},g,exploded);
  const labels=calls.filter(c=>c[0]==='fillText').map(c=>c[1]);
  assert.equal(Boolean(data.labels.aggrecan),g<=2);
  assert.equal(labels.includes('Aggrecan aggregates'),g<2);
  assert.equal(labels.includes('Reduced aggrecan'),g===2);
  assert.equal(labels.includes('Tie2+ progenitor'),g<2);
  assert.equal(labels.includes('Fibrotic collagen'),g>=2);
  assert.equal(labels.includes('Fine collagen network'),g<2);
  assert.equal(labels.includes('Matrix fissure'),g>=2);
  assert.equal(labels.includes('Cell cluster'),g>=2);
  if(data.labels.aggrecan){
   const anchor=exploded?data.labels.aggrecan:deform('np',g,0,...data.labels.aggrecan);
   assert.ok(calls.some(c=>c[0]==='moveTo'&&Math.abs(c[1]-anchor[0])<1e-6&&Math.abs(c[2]-anchor[1])<1e-6));
  }
 }
});

test('NP water has diffuse curved tracer wakes, reverses with strain, and declines with IDD',()=>{
 const {npWaterTracers}=require('../assets/js/disc-tissue.js');
 for(let g=0;g<5;g++){
  const paths=MICRO_GEOMETRY.np[g].flows.water;
  assert.deepEqual(npWaterTracers(paths,g,0),[]);
  assert.deepEqual(npWaterTracers(paths,g,5),[]);
  const out=npWaterTracers(paths,g,3),back=npWaterTracers(paths,g,7);
  assert.ok(out.length>0);assert.equal(out.length,back.length);
  assert.ok(out.every(p=>p.alpha>=0&&p.alpha<=1&&p.width>0&&[p.tail,p.mid,p.head].flat().every(Number.isFinite)));
  assert.ok(out.some((p,i)=>Math.hypot(p.head[0]-back[i].head[0],p.head[1]-back[i].head[1])<4));
  assert.ok(out.some((p,i)=>Math.hypot(p.tail[0]-back[i].tail[0],p.tail[1]-back[i].tail[1])>1));
  if(g)assert.ok(out.length<npWaterTracers(MICRO_GEOMETRY.np[g-1].flows.water,g-1,3).length);
 }
 const path=[[[100,100],[150,100],[200,100]]];
 assert.ok(npWaterTracers(path,0,3).some(p=>Math.abs(p.head[1]-deform('np',0,3,150,100)[1])>1));
});

test('NP aggregate geometry distinguishes HA, aggrecan cores, link proteins and two GAG types across grades',()=>{
 const {EXPLODED_GEOMETRY}=require('../assets/js/disc-tissue.js');
 let previous=Infinity;
 for(let g=0;g<5;g++){
  const m=MICRO_GEOMETRY.np[g],e=EXPLODED_GEOMETRY.np[g],s=m.npPGStats;
  assert.deepEqual(s,e.npPGStats);
  assert.ok(s.haSegments>0&&s.aggrecanCores>s.haSegments);
  assert.ok(s.aggrecanCores<previous);previous=s.aggrecanCores;
  assert.equal(s.linkProteins,s.aggrecanCores);
  assert.ok(s.globularDomains>=2*s.aggrecanCores&&s.globularDomains<=3*s.aggrecanCores);
  assert.equal(s.ksChains,2*s.aggrecanCores);
  assert.ok(s.csChains>3*s.ksChains);
  assert.equal(s.focalAnchor,g<=2);
  assert.equal(Boolean(m.labels.aggrecan),s.focalAnchor);
 }
});
test('more visible NP water retains curved wakes and fades at rest',()=>{
 const {npWaterTracers}=require('../assets/js/disc-tissue.js');
 const t=npWaterTracers(MICRO_GEOMETRY.np[0].flows.water,0,3);
 assert.ok(t.length>=150);
 assert.ok(t.some(p=>p.alpha>.8));
 assert.ok(t.some(p=>p.width>2.5));
 assert.ok(t.some(p=>Math.hypot(p.head[0]-p.tail[0],p.head[1]-p.tail[1])>8));
 assert.deepEqual(npWaterTracers(MICRO_GEOMETRY.np[0].flows.water,0,9.5),[]);
});

test('NP molecular detail has a locally rendered image and identifies the two GAG types',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),src='assets/home/disc-micro-edu/np-aggrecan-detail.webp';
 assert.ok(html.includes(src));assert.match(html,/id="disc-pg-detail"/);assert.match(html,/Short KS chains \(blue\).*CS brushes \(pink\)/);
 const b=fs.readFileSync(path.join(__dirname,'..',src));assert.equal(b.subarray(8,12).toString(),'WEBP');assert.ok(b.length>20000);
});
