const {test}=require('node:test');
const assert=require('node:assert/strict');
const createBlend=require('../assets/js/disc-transition.js');

function setup(t,reduced=false){
 const canvas={width:300,height:200},copies=[],weights=[];
 const ctx={save(){},restore(){},setTransform(){},fillRect(){
  assert.equal(this.globalCompositeOperation,'destination-out');
 },drawImage(){
  assert.equal(this.globalCompositeOperation,'lighter');
  weights.push(this.globalAlpha);
 }};
 global.document={createElement:()=>({getContext:()=>({drawImage:source=>copies.push(source)})})};
 t.after(()=>{delete global.document});
 return {canvas,copies,weights,transition:createBlend(canvas,ctx,reduced)};
}
test('a grade change starts with the displayed image and settles on the new image',t=>{
 const {canvas,copies,weights,transition}=setup(t);
 transition.capture();
 assert.deepEqual(copies,[canvas]);
 for(const ms of [0,162.5,325,487.5])assert.equal(transition.blend(100+ms),true);
 assert.deepEqual(weights,[1,.84375,.5,.15625]);
 assert.equal(transition.blend(750),false);
 assert.equal(transition.active,false);
});
test('reversing a grade change samples the current composite and restarts easing',t=>{
 const {canvas,copies,weights,transition}=setup(t);
 transition.capture();transition.blend(0);transition.blend(325);
 transition.capture();transition.blend(350);
 assert.deepEqual(copies,[canvas,canvas]);
 assert.deepEqual(weights,[1,.5,1]);
 canvas.width++;
 assert.equal(transition.blend(400),false);
 transition.capture();transition.cancel();
 assert.equal(transition.blend(500),false);
});
test('reduced motion skips both snapshot allocation and animation',t=>{
 const {copies,transition}=setup(t,true);
 transition.capture();
 assert.equal(transition.blend(0),false);
 assert.deepEqual(copies,[]);
});

test('custom transition duration and aligned snapshot callback use the same easing',t=>{
 const {transition,canvas}=setup(t);transition.capture();
 assert.equal(transition.progress(10),0);
 assert.equal(transition.progress(335),.5);
 let warped=false;assert.equal(transition.blend(335,(snapshot,ctx)=>{warped=true;assert.equal(snapshot.width,canvas.width);assert.equal(ctx.globalAlpha,.5)}),true);
 assert.ok(warped);
 assert.equal(transition.blend(660),false);
});
