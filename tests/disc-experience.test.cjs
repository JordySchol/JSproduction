const {test}=require('node:test'),assert=require('node:assert/strict');
const {MODES,PARTS,atlasFrame,projection,wrap,assemblyFrame,ASSEMBLY_COUNT}=require('../disc-experience.js');
test('all three modes have consistent six-frame atlases',()=>{for(const [v,m] of Object.entries(MODES)){assert.equal(m.count%6,0);for(let i=0;i<m.count;i++){const f=atlasFrame(v,i*2*Math.PI/m.count);assert.equal(f.index,i);assert.equal(f.group,Math.floor(i/6));assert.equal(f.x,i%3*600);assert.equal(f.y,Math.floor(i%6/3)*450)}}});
test('turntable wraps cleanly in both directions',()=>{assert.equal(atlasFrame('cutaway',2*Math.PI).index,0);assert.equal(atlasFrame('cutaway',-2*Math.PI/36).index,35);assert.equal(wrap(-1,36),35)});
test('anatomical landmarks project to on-screen positions in all front-facing modes',()=>{for(const [v,m] of Object.entries(MODES))for(const p of Object.keys(PARTS)){const a=projection(v,0,p);if(v==='intact'&&p==='np')assert.equal(a,null);else {assert.ok(a.x>.1&&a.x<.9);assert.ok(a.y>.1&&a.y<.9)}}});
test('rear-facing and hidden labels are suppressed',()=>{assert.equal(projection('cutaway',Math.PI,'np'),null);assert.equal(projection('intact',0,'np'),null)});
test('selected tissue descriptions explain their depicted cells',()=>{
 assert.match(PARTS.np.desc,/Rounded nucleus pulposus cells/);
 assert.match(PARTS.af.desc,/Elongated fibroblast-like cells/);
 assert.match(PARTS.ep.desc,/Chondrocytes occupy lacunae/);
});

test('endplate text distinguishes avascular cartilage from adjacent capillary beds',()=>{
 assert.match(PARTS.ep.desc,/avascular cartilaginous endplates/);
 assert.match(PARTS.ep.desc,/vertebral capillary beds/);
 assert.match(PARTS.np.desc,/fills the central disc cavity/);
});

test('assembly sequence starts exploded, advances smoothly and ends at the exact cutaway frame',()=>{
 assert.equal(assemblyFrame(0).a.index,0);
 assert.equal(assemblyFrame(1).b.index,ASSEMBLY_COUNT-1);
 let last=-1;
 for(let i=0;i<=100;i++){
  const f=assemblyFrame(i/100);assert.ok(f.a.index>=last);last=f.a.index;
  assert.ok(f.mix>=0&&f.mix<1);
  assert.equal(f.a.group,Math.floor(f.a.index/6));
 }
});


const {calloutProjection,leaderGeometry}=require('../disc-experience.js');
test('persistent callouts track every rendered angle and remain finite at every zoom',()=>{
 for(const view of ['cutaway','exploded'])for(let i=0;i<MODES[view].count;i++)for(const part of Object.keys(PARTS)){
  const p=calloutProjection(view,i/MODES[view].count*2*Math.PI,part);
  assert.ok(p.x>0&&p.x<1&&p.y>0&&p.y<1);
  for(const w of [280,600,1100])for(const z of [.72,1,1.55]){
   const h=w*.75,r={x:w*(1-z)/2,y:h*(1-z)/2,w:w*z,h:h*z};
   const g=leaderGeometry(p,r,w,h,part);assert.ok(g.x>=8&&g.x<=w-8&&g.y>=8&&g.y<=h-8);assert.ok(Number.isFinite(g.angle)&&Number.isFinite(g.length));
   assert.ok(Math.abs(g.x+Math.cos(g.angle)*g.length-g.lx)<1e-7);
   assert.ok(Math.abs(g.y+Math.sin(g.angle)*g.length-g.ly)<1e-7);
  }
 }
 assert.ok(calloutProjection('cutaway',Math.PI,'np').occluded);
 assert.notEqual(calloutProjection('cutaway',0,'af').x,calloutProjection('cutaway',Math.PI/2,'af').x);
});
test('assembly anchors track separated endplates and degeneration compression',()=>{
 for(const part of Object.keys(PARTS)){
  assert.deepEqual(calloutProjection('exploded',0,part,{assembly:0}),calloutProjection('exploded',0,part));
  assert.ok(Math.abs(calloutProjection('exploded',0,part,{assembly:1}).y-calloutProjection('cutaway',0,part).y)<1e-9);
 }
 assert.ok(calloutProjection('cutaway',0,'ep',{grade:4}).y<calloutProjection('cutaway',0,'ep').y);
});

test('all four degeneration levels use distinct 24-frame models with tissue-aware hover targets',()=>{
 const {tissueAt,detailFrame}=require('../disc-experience.js');
 for(let grade=1;grade<=4;grade++){
  const v='idd'+grade;assert.equal(MODES[v].count,24);assert.equal(detailFrame(v,0).path,'assets/home/disc-model-idd/grade-'+grade+'.webp');
  for(const part of Object.keys(PARTS)){
   const p=calloutProjection(v,0,part);assert.equal(tissueAt(v,0,p.x,p.y),part);
   assert.notEqual(calloutProjection(v,Math.PI/2,part).x,p.x);
  }
  assert.equal(tissueAt(v,0,.01,.01),null);
 }
});

test('whole-disc loading expands the annulus, compresses axial distance and preserves hit coordinates',()=>{
 const {anatomyStrain,anatomyDeform,anatomyUndeform}=require('../disc-experience.js');
 assert.equal(anatomyStrain(0),0);assert.ok(anatomyStrain(6)>.999);assert.ok(anatomyStrain(11)<1e-10);
 for(const view of ['cutaway','idd1','idd2','idd3','idd4']){
  const top=anatomyDeform(view,1,.5,.22),bottom=anatomyDeform(view,1,.5,.80),annulus=anatomyDeform(view,1,.8,.52);
  assert.ok(top.y>.22&&bottom.y<.80);assert.ok(annulus.x>.8);
  for(const [x,y] of [[.23,.41],[.8,.52],[.46,.72]]){const p=anatomyDeform(view,.8,x,y),r=anatomyUndeform(view,.8,p.x,p.y);assert.ok(Math.abs(r.x-x)<1e-6&&Math.abs(r.y-y)<1e-6)}
 }
 assert.deepEqual(anatomyDeform('exploded',1,.8,.52),{x:.8,y:.52});
 assert.ok(anatomyDeform('idd4',1,.8,.52).x<anatomyDeform('cutaway',1,.8,.52).x);
});

test('all five stages support exploded rotations and pixel-perfect compression bands',()=>{
 const {gradeView,isExploded,anatomyBands,calloutProjection}=require('../disc-experience.js'),fs=require('node:fs'),path=require('node:path');
 for(let g=0;g<=4;g++){
  const view=gradeView(g,true);assert.ok(isExploded(view));assert.equal(MODES[view].grade||0,g);
  if(g)for(let i=0;i<4;i++){const b=fs.readFileSync(path.join(__dirname,'..','assets/home/disc-model-idd/exploded-'+g+'-'+i+'.webp'));assert.ok(b.length>50000);assert.equal(b.subarray(8,12).toString(),'WEBP')}
  for(let i=0;i<24;i++)for(const part of ['np','af','ep']){const p=calloutProjection(view,i*Math.PI/12,part);assert.ok(p.x>0&&p.x<1&&p.y>0&&p.y<1)}
 }
 for(const h of [233.25,450,875.8,1200])for(const strain of [.1,.6,1]){
  const bands=anatomyBands('cutaway',strain,{x:17.3,y:-6.72,w:h*4/3,h},1200,900);
  for(let i=0;i<bands.length;i++){const b=bands[i];assert.ok([b.x,b.y,b.w,b.h].every(Number.isInteger));if(i)assert.ok(bands[i-1].y+bands[i-1].h===b.y)}
 }
});
