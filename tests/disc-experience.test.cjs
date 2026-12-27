const {test}=require('node:test'),assert=require('node:assert/strict');
const {MODES,PARTS,atlasFrame,projection,wrap,assemblyFrame,ASSEMBLY_COUNT}=require('../assets/js/disc-experience.js');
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


const {calloutProjection,leaderGeometry}=require('../assets/js/disc-experience.js');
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
 const {tissueAt,detailFrame,atlasAssetFrame,atlasPath}=require('../assets/js/disc-experience.js');
 for(let grade=1;grade<=4;grade++){
  const v='idd'+grade;assert.equal(MODES[v].count,24);assert.equal(detailFrame(v,0),null);assert.equal(atlasAssetFrame(v,0).w,1200);assert.equal(atlasPath(v,0),'assets/home/disc-model-idd-hd/turntable-'+grade+'-0.webp');
  for(const part of Object.keys(PARTS)){
   const p=calloutProjection(v,0,part);assert.equal(tissueAt(v,0,p.x,p.y),part);
   assert.notEqual(calloutProjection(v,Math.PI/2,part).x,p.x);
  }
  assert.equal(tissueAt(v,0,.01,.01),null);
 }
});

test('whole-disc loading expands the annulus, compresses axial distance and preserves hit coordinates',()=>{
 const {anatomyStrain,anatomyDeform,anatomyUndeform}=require('../assets/js/disc-experience.js');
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
 const {gradeView,isExploded,anatomyBands,calloutProjection}=require('../assets/js/disc-experience.js'),fs=require('node:fs'),path=require('node:path');
 for(let g=0;g<=4;g++){
  const view=gradeView(g,true);assert.ok(isExploded(view));assert.equal(MODES[view].grade||0,g);
  if(g)for(let i=0;i<4;i++){const b=fs.readFileSync(path.join(__dirname,'..','assets/home/disc-model-idd-hd/exploded-'+g+'-'+i+'.webp'));assert.ok(b.length>50000);assert.equal(b.subarray(8,12).toString(),'WEBP')}
  for(let i=0;i<24;i++)for(const part of ['np','af','ep']){const p=calloutProjection(view,i*Math.PI/12,part);assert.ok(p.x>0&&p.x<1&&p.y>0&&p.y<1)}
 }
 for(const h of [233.25,450,875.8,1200])for(const strain of [.1,.6,1]){
  const bands=anatomyBands('cutaway',strain,{x:17.3,y:-6.72,w:h*4/3,h},1200,900);
  for(let i=0;i<bands.length;i++){const b=bands[i];assert.ok([b.x,b.y,b.w,b.h].every(Number.isInteger));if(i)assert.ok(bands[i-1].y+bands[i-1].h===b.y)}
 }
});

test('NP populations decline monotonically and both cell types share a consistent illustrative scale',()=>{
 const {NP_STAGES,npCellsAt,npCamera,npProject,gradeView}=require('../assets/js/disc-experience.js');
 assert.deepEqual(NP_STAGES.map(s=>[s.cells,s.tie2]),[[28,6],[19,2],[11,0],[5,0],[0,0]]);
 for(let g=0;g<5;g++){
  const cells=npCellsAt(g);
  assert.equal(cells.length,NP_STAGES[g].cells+NP_STAGES[g].tie2);
  assert.equal(cells.filter(c=>c.type==='tie2').length,NP_STAGES[g].tie2);
  if(g){assert.ok(NP_STAGES[g].haze>NP_STAGES[g-1].haze);assert.ok(NP_STAGES[g].fibrosis>NP_STAGES[g-1].fibrosis);assert.ok(cells.every(c=>npCellsAt(g-1).includes(c)))}
  for(const c of cells){
   assert.ok(c.radius>=.030&&c.radius<=.042);assert.ok(c.aspect>=.74&&c.aspect<=.98);
   for(const exploded of [true,false])for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
    const cam=npCamera(gradeView(g,exploded),angle),p=npProject(c,g,cam,600,450),hd=npProject(c,g,cam,1200,900);
    assert.ok([p.x,p.y,p.radius,p.depth].every(Number.isFinite));
    assert.ok(Math.abs(hd.x-2*p.x)<1e-8&&Math.abs(hd.y-2*p.y)<1e-8&&Math.abs(hd.radius-2*p.radius)<1e-8);
   }
  }
 }
});
test('NP optical composite preserves alpha, excludes outer anatomy and has no cells in advanced endpoint',()=>{
 const {npCamera,npProject,npCellsAt,refineNpFrame,gradeView}=require('../assets/js/disc-experience.js'),w=600,h=450;
 function synthetic(rgb){
  const p=new Uint8ClampedArray(w*h*4);
  for(let i=0;i<p.length;i+=4)p.set([...rgb,255],i);
  return p;
 }
 const p=synthetic([90,140,131]),base=p.slice();
 refineNpFrame(p,w,h,'cutaway',0);
 assert.ok(p.some((x,i)=>x!==base[i]));
 for(let i=3;i<p.length;i+=4)assert.equal(p[i],255);
 for(const [x,y] of [[0,0],[100,225],[500,225],[300,50],[300,400]]){
  const idx=4*(y*w+x);assert.deepEqual(p.slice(idx,idx+4),base.slice(idx,idx+4));
 }
 // Check the rendered body and enclosed dark nucleus in both cell types.
 const sample=(x,y)=>{const i=4*(Math.round(y)*w+Math.round(x));return [...p.slice(i,i+3)]};
 const brightness=rgb=>rgb[0]+rgb[1]+rgb[2];
 for(const type of ['npc','tie2']){
  const cell=npCellsAt(0).find(c=>c.type===type),pr=npProject(cell,0,npCamera('cutaway',0),w,h);
  const nucleus=sample(pr.x,pr.y),cytoplasm=sample(pr.x-pr.radius*.65*Math.cos(pr.rotation),pr.y-pr.radius*.65*Math.sin(pr.rotation));
  assert.ok(brightness(nucleus)<brightness(cytoplasm),'cell nucleus is enclosed in lighter cytoplasm');
  if(type==='tie2')assert.ok(cytoplasm[1]>cytoplasm[0]&&cytoplasm[1]>cytoplasm[2]);
 }
 const advanced=synthetic([165,105,55]);refineNpFrame(advanced,w,h,gradeView(4),0);
 assert.equal(npCellsAt(4).length,0);
 assert.ok(advanced[4*(225*w+300)]-advanced[4*(225*w+300)+2]<110,'fibrotic matrix is softened from bright orange');
 const intact=base.slice();refineNpFrame(intact,w,h,'intact',0);assert.deepEqual(intact,base);
});

test('every pathological rotation slot is a finished full-resolution render with transparent alpha',()=>{
 const fs=require('node:fs'),path=require('node:path'),{detailFrame,gradeView,atlasAssetFrame,atlasPath}=require('../assets/js/disc-experience.js');
 for(let g=1;g<=4;g++)for(const exploded of [false,true]){
  const v=gradeView(g,exploded);
  for(let i=0;i<24;i++){
   const f=atlasAssetFrame(v,i*Math.PI/12);
   assert.equal(f.index,i);assert.equal(f.group,Math.floor(i/6));
   assert.equal(f.w,1200);assert.equal(f.h,900);assert.equal(f.finished,true);
   assert.equal(f.x,i%3*1200);assert.equal(f.y,Math.floor(i%6/3)*900);
   assert.equal(detailFrame(v,i),null);
  }
  for(let group=0;group<4;group++){
   const b=fs.readFileSync(path.join(__dirname,'..',atlasPath(v,group)));
   assert.equal(b.subarray(8,12).toString(),'WEBP');assert.equal(b.subarray(12,16).toString(),'VP8X');
   assert.ok(b[20]&0x10,'WebP must carry transparent alpha');
   assert.equal(b.readUIntLE(24,3)+1,3600);assert.equal(b.readUIntLE(27,3)+1,1800);
   assert.ok(b.length>50000);
  }
 }
 assert.equal(atlasAssetFrame('cutaway',0).finished,true);
 assert.match(atlasPath('cutaway',0),/disc-model-healthy-finished/);
});

test('whole anatomy finishing preserves transparent silhouette and previously refined NP core',()=>{
 const {refineNpFrame,finishAnatomyFrame,renderAnatomyFrame}=require('../assets/js/disc-experience.js'),w=180,h=135,src=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x);src[i]=142+x%10;src[i+1]=126+y%8;src[i+2]=111;src[i+3]=(x>23&&x<158&&y>15&&y<120)?255:0;
 }
 const p=src.slice(),state={};refineNpFrame(p,w,h,'cutaway',0,null,state);const np=p.slice();
 finishAnatomyFrame(p,w,h,'cutaway',0,null,state.npMask);
 for(let i=3;i<src.length;i+=4)assert.equal(p[i],src[i]);
 assert.notDeepEqual(p,src);
 const m=state.npMask;
 if(m)for(let y=0;y<m.rh;y++)for(let x=0;x<m.rw;x++)if(m.coverage[y*m.rw+x]>.97){
  const i=4*((y+m.y0)*w+x+m.x0);assert.deepEqual(p.slice(i,i+4),np.slice(i,i+4))
 }
 const together=src.slice();renderAnatomyFrame(together,w,h,'cutaway',0);assert.deepEqual(together,p);
 const clean=src.slice();renderAnatomyFrame(clean,w,h,'cutaway',0,null,true);for(let i=3;i<src.length;i+=4)assert.equal(clean[i],src[i]);
});


test('compression stays within the interactive strip budget without seams',()=>{
 const {anatomyBands}=require('../assets/js/disc-experience.js');
 for(const h of [300,450,900,1800]){
  const bands=anatomyBands('cutaway',.83,{x:0,y:0,w:h*4/3,h},1200,900);
  assert.ok(bands.length<=76);
  for(let i=1;i<bands.length;i++)assert.ok(bands[i-1].y+bands[i-1].h===bands[i].y);
 }
});

test('all healthy motion atlases and detail frames are finished transparent WebP assets',()=>{
 const {atlasPath,atlasAssetFrame,detailFrame,DETAIL_FRAMES}=require('../assets/js/disc-experience.js'),fs=require('node:fs'),path=require('node:path');
 const inspect=(file,w,h)=>{
  const b=fs.readFileSync(path.join(__dirname,'..',file));
  assert.equal(b.subarray(8,12).toString(),'WEBP');assert.equal(b.subarray(12,16).toString(),'VP8X');
  assert.ok(b[20]&0x10);assert.equal(b.readUIntLE(24,3)+1,w);assert.equal(b.readUIntLE(27,3)+1,h);
 };
 for(const view of ['cutaway','intact','exploded']){
  for(let g=0;g<MODES[view].count/6;g++)inspect(atlasPath(view,g),1800,900);
  assert.equal(atlasAssetFrame(view,0).finished,true);
  for(const index of DETAIL_FRAMES[view]||[]){const f=detailFrame(view,index);assert.equal(f.finished,true);inspect(f.path,1200,900)}
 }
 for(let g=0;g<3;g++)inspect(atlasPath('assemble',g),1800,900);
});

test('motion atlases contain three evenly spaced samples per rendered angle, including wraparound',()=>{
 const {motionFrame,motionBracket,snapMotionAngle,motionPath,MOTION_FACTOR}=require('../assets/js/disc-experience.js'),fs=require('node:fs'),path=require('node:path');
 assert.equal(MOTION_FACTOR,3);
 for(const [view,m] of Object.entries(MODES)){
  const n=m.count*MOTION_FACTOR,step=2*Math.PI/n;
  for(let i=0;i<n;i++){
   const f=motionFrame(view,i*step);assert.equal(f.index,i);assert.equal(f.group,Math.floor(i/18));assert.equal(f.x,i%6*600);assert.equal(f.y,Math.floor(i%18/6)*450);
   const b=motionBracket(view,(i+.5)*step);assert.equal(b.a.index,i);assert.equal(b.b.index,(i+1)%n);assert.ok(Math.abs(b.mix-.5)<1e-8);
   assert.ok(Math.abs(snapMotionAngle(view,(i+.2)*step)-i*step)<1e-8);
  }
  for(let g=0;g<m.count/6;g++){
   const b=fs.readFileSync(path.join(__dirname,'..',motionPath(view,g)));
   assert.equal(b.subarray(8,12).toString(),'WEBP');assert.ok(b.length>50000);
  }
 }
});
test('grade deformation is smooth and tiles without gaps during loading',()=>{
 const {gradeWarpY,gradeWarpBands}=require('../assets/js/disc-experience.js');
 for(const view of Object.keys(MODES))for(const d of [-4,-1,0,1,4])for(const strain of [0,.6]){
  assert.ok(gradeWarpY(view,d,.1)<gradeWarpY(view,d,.9));
  const bands=gradeWarpBands(view,d,{x:20,y:-15,w:800,h:600},600,450,40,strain);
  assert.equal(bands.length,40);
  for(let i=1;i<bands.length;i++)assert.ok(bands[i-1].y+bands[i-1].h===bands[i].y);
 }
 assert.ok(gradeWarpY('cutaway',4,.2)>.2);
 assert.ok(gradeWarpY('idd4',-4,.8)>.8);
});
