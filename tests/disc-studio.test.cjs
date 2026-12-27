const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {comparisonPath,phase,phaseLabel,dimensions,drawSection,mapOverlay,notes,legends}=require("../assets/js/disc-studio.js");
const mock=()=>{const calls=[];return {calls,ctx:new Proxy({}, {get(t,k){if(k==="createRadialGradient"||k==="createLinearGradient")return (...a)=>{calls.push([k,...a]);return {addColorStop(...v){calls.push(["stop",...v])}}};return (...a)=>calls.push([k,...a])},set(t,k,v){calls.push(["set",k,v]);return true}})}};
test("matched anatomical plates exist for each tissue and severity",()=>{
 const files=new Set();for(const p of ["disc","np","af","ep"])for(let g=0;g<5;g++){const f=comparisonPath(p,g);files.add(f);const bytes=fs.readFileSync(path.join(__dirname,"..",f));assert.equal(bytes.subarray(8,12).toString(),"WEBP")}
 assert.equal(files.size,20);assert.equal(phase(0),0);assert.equal(phase(5),1);assert.ok(phase(9)<1e-8);assert.equal(phaseLabel(4),"Loading");assert.equal(phaseLabel(6),"Recovery");
});
test("section geometry narrows laterally, retains a central NP, and exposes the endplate interface",()=>{
 const mid=dimensions(0,0,"sagittal"),side=dimensions(0,1,"sagittal");assert.ok(mid.core>side.core);assert.equal(side.core,0);assert.ok(mid.outer>side.outer);
 assert.ok(dimensions(4,0,"sagittal").height<mid.height);assert.equal(dimensions(2,1,"axial").cartilage,true);assert.equal(dimensions(2,0,"axial").cartilage,false);
 for(let g=0;g<5;g++)for(let d=-1;d<=1;d+=.05)for(const plane of ["axial","sagittal"])assert.ok(Object.values(dimensions(g,d,plane)).filter(x=>typeof x==="number").every(Number.isFinite));
});
test("section, MRI and stain lenses have grade-specific deterministic visualizations",()=>{
 for(const mode of ["slice","mri","histology"])for(const plane of ["axial","sagittal"]){
  const a=mock(),b=mock(),c=mock();drawSection(a.ctx,0,0,plane,mode);drawSection(b.ctx,4,0,plane,mode);drawSection(c.ctx,0,0,plane,mode);
  assert.equal(JSON.stringify(a.calls),JSON.stringify(c.calls));assert.notDeepEqual(a.calls,b.calls);assert.ok(a.calls.length<1800);
 }
 for(const p of ["np","af","ep"]){const a=mock(),b=mock();drawSection(a.ctx,0,0,"axial","histology",p);drawSection(b.ctx,4,0,"axial","histology",p);assert.notDeepEqual(a.calls,b.calls);assert.ok(a.calls.some(v=>v[0]==="fillText"&&v[1].includes("not a micrograph")))}
});
test("mechanical highlights stay clipped to existing tissue and are qualitative",()=>{
 const {ctx,calls}=mock();mapOverlay(ctx,[["np",200,200,90],["af",300,200,60],["ep",400,200,50]],.8,"mechanics",2);
 assert.ok(calls.some(v=>v[0]==="set"&&v[1]==="globalCompositeOperation"&&v[2]==="source-atop"));assert.equal(calls.filter(v=>v[0]==="createRadialGradient").length,3);
 assert.match(notes.mechanics[1],/not calibrated/);assert.match(notes.mri[1],/not an MRI/);assert.match(notes.histology[1],/not a real stained section/);assert.equal(legends.mechanics.length,3);
});
test("simplified live atlas retains only anatomy navigation and no optional lenses",()=>{
 const html=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
 for(const lens of ["atlas-lenses","atlas-studio-layer","atlas-lens-panel","data-atlas-lens","disc-studio.js"])assert.ok(!html.includes(lens),lens);
 for(const id of ["atlas-labels","atlas-full","disc-idd-slider","atlas-time","disc-micro-explode","disc-canvas","disc-micro-canvas"])assert.equal(html.split('id="'+id+'"').length,2);
 for(const part of ["disc","np","af","ep"])assert.equal(html.split('data-atlas="'+part+'"').length,2);
});
