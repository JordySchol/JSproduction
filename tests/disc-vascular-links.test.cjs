const {test}=require("node:test"),assert=require("node:assert/strict");
const {LINKS,projectLinks,drawLinks,projectTubeMeshes,vesselMesh}=require("../assets/js/disc-vascular-links.js");
const group=(rows,side,sign,kind)=>rows.filter(r=>r.side===side&&r.sign===sign&&r.kind===kind);
const key=p=>p.slice(0,3).join(",");
test("each arterial and venular marrow trunk connects the three original root branches",()=>{
 for(const rows of LINKS)for(const side of [-1,1])for(const sign of [-1,1])for(const kind of ["arterial","venous"]){
  const paths=group(rows,side,sign,kind);assert.equal(paths.length,5);
  const nodes=new Map();
  for(const r of paths){const a=key(r.points[0]),b=key(r.points.at(-1));if(!nodes.has(a))nodes.set(a,[]);if(!nodes.has(b))nodes.set(b,[]);nodes.get(a).push(b);nodes.get(b).push(a)}
  const seen=new Set(),stack=[nodes.keys().next().value];while(stack.length){const n=stack.pop();if(seen.has(n))continue;seen.add(n);stack.push(...nodes.get(n))}
  assert.equal(seen.size,nodes.size);assert.equal([...nodes.values()].filter(x=>x.length===1).length,3);
 }
});
test("healthy marrow links stay on bone side; focal feeders occur only in illustrative degeneration",()=>{
 assert.equal(LINKS[0].filter(r=>r.kind==="ingrowth").length,0);assert.equal(LINKS[1].filter(r=>r.kind==="ingrowth").length,0);
 for(let grade=0;grade<5;grade++){
  const rows=LINKS[grade];assert.equal(rows.filter(r=>r.kind==="ingrowth").length,Math.max(0,grade-1)*2);
  for(const row of rows){assert.ok(row.points.every(p=>p.every(Number.isFinite)&&p[3]>0));if(row.kind!=="ingrowth")assert.ok(row.points.every(p=>p[2]*row.sign>.31-.27*(.37*grade/4)))}
 }
 assert.ok(LINKS[4].filter(r=>r.kind==="capillary").length<LINKS[0].filter(r=>r.kind==="capillary").length);
});
test("rotating cutaway culls back-facing repair geometry and separates exploded layers",()=>{
 for(let g=0;g<5;g++){const front=projectLinks(g,0),back=projectLinks(g,Math.PI);assert.ok(front.length>0);assert.equal(back.length,0);assert.ok(front.every(r=>r.points.every(p=>p.every(Number.isFinite))));
  const ex=projectLinks(g,0,{scale:5.10,elevation:2.48,gap:1,exploded:true});assert.ok(ex.every(r=>r.kind!=="ingrowth"));
 }
});
test("rendering uses bounded batches of shaded mesh faces rather than strokes",()=>{
 const calls=[];const ctx=new Proxy({}, {get(t,k){return (...a)=>calls.push([k,...a])},set(t,k,v){calls.push(["set",k,v]);return true}});
 drawLinks(ctx,4,0,{x:0,y:0,w:1200,h:900},{scale:3.90});assert.ok(calls.some(c=>c[0]==="set"&&c[1]==="globalCompositeOperation"&&c[2]==="source-atop"));
 assert.equal(calls.filter(c=>c[0]==="stroke").length,0);assert.ok(calls.filter(c=>c[0]==="fill").length>0);assert.ok(calls.filter(c=>c[0]==="fill").length<=650);assert.ok(calls.filter(c=>c[0]==="closePath").length>100);
});
test("normal supply calibre narrows progressively, independently of focal ingrowth",()=>{
 const radius=(grade,kind)=>{const rows=LINKS[grade].filter(r=>r.kind===kind);return rows.reduce((sum,r)=>sum+r.points.reduce((n,p)=>n+p[3],0)/r.points.length,0)/rows.length};
 for(const kind of ["arterial","venous","capillary"]){
  for(let i=1;i<5;i++)assert.ok(radius(i,kind)<radius(i-1,kind),kind+" grade "+i);
 }
 assert.ok(radius(4,"arterial")/radius(0,"arterial")<.84);
 assert.ok(radius(4,"capillary")/radius(0,"capillary")<.57);
 assert.ok(radius(4,"ingrowth")>.004);
});
test("off-axis anatomy masks hide the lower marrow network behind overlying AF and bone",()=>{
 const {segmentVisibility}=require("../assets/js/disc-vascular-links.js");
 const tau=Math.PI*2;
 for(let grade=0;grade<5;grade++){
  for(const row of LINKS[grade]){
   assert.equal(row.assembled.length,120);assert.equal(row.exploded.length,120);
   assert.equal(row.intro.length,5);
   assert.ok(row.assembled.every(bits=>bits>=0&&bits<(1<<(row.points.length-1))));
   if(row.sign===-1){assert.equal(segmentVisibility(row,25*tau/120,0),0);assert.equal(segmentVisibility(row,30*tau/120,0),0)}
   for(let i=0;i<120;i++)assert.equal(segmentVisibility(row,(i+.5)*tau/120,0),row.assembled[i]&row.assembled[(i+1)%120]);
  }
  const rotated=projectLinks(grade,Math.PI/2);
  assert.ok(rotated.length>0);assert.ok(rotated.every(row=>row.sign===1));
 }
});

test("tapered mesh faces have radial depth and normals, are clipped to section and depth ordered",()=>{
 for(let grade=0;grade<5;grade++){
  for(const row of LINKS[grade]){
   const faces=vesselMesh(row);
   assert.ok(faces.length>0);
   const a=row.side*Math.PI*.32,n=[-row.side*1.04*Math.cos(a),-row.side*1.42*Math.sin(a),0];
   for(const f of faces){
    assert.ok(Math.abs(Math.hypot(...f.normal)-1)<1e-8);
    for(const v of f.vertices){
     assert.ok(v.every(Number.isFinite));
     if(row.kind!=="ingrowth")assert.ok(v[0]*n[0]+v[1]*n[1]>=-1e-8);
    }
   }
   assert.ok(new Set(faces.map(f=>f.shade)).size>1);
  }
  for(let step=0;step<120;step++){
   const view=projectTubeMeshes(grade,step*Math.PI/60);
   for(let i=0;i<view.length;i++){
    if(i)assert.ok(view[i].depth>=view[i-1].depth);
    for(const polygons of view[i].batches.values())for(const polygon of polygons)assert.ok(polygon.every(p=>p.every(Number.isFinite)));
   }
  }
  assert.equal(projectTubeMeshes(grade,Math.PI).length,0);
  assert.ok(projectTubeMeshes(grade,0,{gap:1,exploded:true}).every(r=>r.kind!=="ingrowth"));
 }
});
