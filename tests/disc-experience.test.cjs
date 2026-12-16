const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createGeometry,outline,ring,core,PARTS}=require('../disc-experience.js');
test('three anatomical components and nine concentric lamellae',()=>{
 const model=createGeometry('cutaway');
 assert.equal(model.filter(p=>p.part==='af').length,9);
 assert.equal(model.filter(p=>p.part==='np').length,1);
 assert.equal(model.filter(p=>p.part==='ep').length,2);
 assert.deepEqual(model.filter(p=>p.part==='ep').map(p=>p.offset),[-1,1]);
 assert.equal(Object.keys(PARTS).length,3);
});
test('every mesh has finite normalized vertices and valid 16-bit triangle indices',()=>{
 for(const view of ['cutaway','intact','exploded'])for(const {mesh:m} of createGeometry(view)){
  assert.equal(m.vertices.length%8,0);assert.equal(m.indices.length%3,0);
  assert.ok(m.vertices.every(Number.isFinite));assert.ok(m.vertices.length/8<65536);
  assert.ok(m.indices.every(i=>i>=0&&i<m.vertices.length/8));
  for(let i=0;i<m.vertices.length;i+=8){assert.ok(Math.abs(Math.hypot(...m.vertices.slice(i+3,i+6))-1)<1e-6)}
 }
});
test('cutaway removes the anterior portion of the annulus and the superior endplate',()=>{
 const cut=createGeometry('cutaway'),intact=createGeometry('intact');
 const outerCut=cut.filter(p=>p.part==='af').at(-1).mesh,outerIntact=intact.filter(p=>p.part==='af').at(-1).mesh;
 const front=m=>Math.max(...m.vertices.filter((x,i)=>i%8===2));
 assert.ok(front(outerCut)<front(outerIntact)*.75);
 assert.ok(front(cut.at(-1).mesh)<front(intact.at(-1).mesh)*.75);
 assert.equal(front(cut.at(-2).mesh),front(intact.at(-2).mesh));
});
test('top and bottom plate surfaces have correct outward normals',()=>{
 const m=ring(0,Math.PI*2,0,1,.09,0,false);
 // surface layout: outer side (93*13), top next (93*6), bottom next
 const index=(93*13+93*3+45)*8;
 assert.ok(m.vertices[index+4]>.8);
 assert.ok(m.vertices[index+93*6*8+4]<-.8);
});
test('ellipse geometry has a distinct sagittal and transverse diameter',()=>{
 assert.ok(Math.abs(outline(Math.PI/2,1,0)[0])>Math.abs(outline(0,1,0)[2]));
 const m=core();let max=0;for(let i=0;i<m.vertices.length;i+=8)max=Math.max(max,Math.abs(m.vertices[i+1]));assert.ok(max>.24&&max<.25);
});
