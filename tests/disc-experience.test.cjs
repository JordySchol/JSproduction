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
