const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require('path').join(__dirname,'../disc-experience.js'),'utf8');
function mock(reduced){
 const observers=[],frames=new Map(),images=[],draws=[];let id=0;
 function el(dataset={}){return {dataset,style:{},attrs:{},textContent:'',hidden:false,classList:{add(){}},firstElementChild:{textContent:''},listeners:{},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,f){this.listeners[k]=f},querySelector(){return el()}}}
 const ids={};for(const key of ['disc-stage','disc-canvas','disc-hint','disc-view-label','disc-hotspot','disc-spin','disc-part-title','disc-part-description','disc-part-link','disc-zoom-in','disc-zoom-out','disc-reset'])ids['#'+key]=el();
 const canvas=ids['#disc-canvas'];Object.assign(canvas,{width:600,height:450,clientWidth:600,clientHeight:450,getContext:()=>({clearRect(){},drawImage(im){draws.push(im.src)}}),setPointerCapture(){}});
 const views=['cutaway','intact','exploded'].map(v=>el({discView:v})),parts=['np','af','ep'].map(p=>el({discPart:p}));
 const panel={querySelector:s=>ids[s],querySelectorAll:s=>s==='[data-disc-view]'?views:parts};
 const document={querySelector:()=>panel};
 class IntersectionObserver{constructor(cb,options){this.cb=cb;this.options=options;observers.push(this)}observe(){}}
 class ResizeObserver{observe(){}}
 class Image{set src(v){this._src=v;images.push(v);Promise.resolve().then(()=>this.onload?.())}get src(){return this._src}}
 const window={matchMedia:()=>({matches:reduced}),devicePixelRatio:1,IntersectionObserver,ResizeObserver,requestAnimationFrame(fn){frames.set(++id,fn);return id},cancelAnimationFrame(i){frames.delete(i)},addEventListener(){}};
 vm.runInNewContext(source,{window,document,Image,IntersectionObserver,ResizeObserver});
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 function step(ts){const work=[...frames.values()];frames.clear();work.forEach(fn=>fn(ts))}
 function near(){observers[0].cb([{isIntersecting:true,intersectionRatio:0}])}
 function visible(){observers[1].cb([{isIntersecting:true,intersectionRatio:.5}])}
 return {ids,views,parts,images,draws,near,visible,step,flush};
}
test('assembly waits for actual viewport intersection, completes once, then preserves view controls',async()=>{
 const m=mock(false);m.near();await m.flush();m.step(100);
 assert.equal(m.ids['#disc-view-label'].textContent,'Exploded view');
 assert.ok(m.draws.at(-1).includes('assemble-0'));
 m.step(150);assert.equal(m.ids['#disc-view-label'].textContent,'Exploded view');
 m.visible();m.step(200);assert.equal(m.ids['#disc-view-label'].textContent,'Assembling disc');
 for(let t=216;t<1800;t+=16)m.step(t);
 await m.flush();m.step(1800);
 assert.equal(m.ids['#disc-view-label'].textContent,'Cutaway view');
 m.visible();m.step(1900);assert.equal(m.ids['#disc-view-label'].textContent,'Cutaway view');
 m.views[2].listeners.click();await m.flush();m.step(2000);
 assert.equal(m.ids['#disc-view-label'].textContent,'Exploded view');
});
test('manual tissue interaction skips assembly and retains the chosen tissue',async()=>{
 const m=mock(false);m.near();await m.flush();m.step(100);m.visible();m.step(200);
 m.parts[1].listeners.click();await m.flush();m.step(230);
 assert.equal(m.ids['#disc-view-label'].textContent,'Cutaway view');
 assert.equal(m.ids['#disc-part-title'].textContent,'Annulus fibrosus');
});
test('reduced motion skips assembly assets and defaults to the cutaway view',async()=>{
 const m=mock(true);m.near();m.visible();await m.flush();m.step(100);
 assert.equal(m.ids['#disc-view-label'].textContent,'Cutaway view');
 assert.ok(!m.images.some(src=>src.includes('assemble-')));
});
