const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require('path').join(__dirname,'../assets/js/disc-experience.js'),'utf8');
function mock(reduced, dpr=1, failDetail=false, worker=null,failMotion=false,stageSheet=false){
 const observers=[],frames=new Map(),images=[],draws=[];let id=0;
 function el(dataset={}){return {dataset,style:{},attrs:{},textContent:'',hidden:false,classList:{add(){}},firstElementChild:{textContent:''},listeners:{},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,f){this.listeners[k]=f},querySelector(){return el()}}}
 const ids={};for(const key of ['disc-stage','disc-canvas','disc-hint','disc-view-label','disc-hotspot','disc-spin','disc-part-title','disc-part-description','disc-part-link','disc-zoom-in','disc-zoom-out','disc-reset','disc-turn-left','disc-turn-right'])ids['#'+key]=el();
 const canvas=ids['#disc-canvas'];Object.assign(canvas,{width:600,height:450,clientWidth:600,clientHeight:450,getContext:()=>({clearRect(){},drawImage(im){draws.push(im.src)}}),setPointerCapture(){}});
 const views=['cutaway','intact','exploded'].map(v=>el({discView:v})),parts=['np','af','ep'].map(p=>el({discPart:p}));
 const panel={querySelector:s=>ids[s],querySelectorAll:s=>s==='[data-disc-view]'?views:parts,events:{},addEventListener(k,f){this.events[k]=f},dispatchEvent(e){this.events[e.type]?.(e)}};
 const document={querySelector:()=>panel,createElement(type){assert.equal(type,"canvas");const sheet={getContext:()=>({drawImage(im){sheet.src=im.src},getImageData(){return {data:new Uint8ClampedArray(sheet.width*sheet.height*4)}},putImageData(){}})};return sheet}};
 class IntersectionObserver{constructor(cb,options){this.cb=cb;this.options=options;observers.push(this)}observe(){}}
 class ResizeObserver{observe(){}}
 class Image{set src(v){this.naturalWidth=stageSheet&&v.endsWith("-stages.webp")?1800:0;this._src=v;images.push(v);Promise.resolve().then(()=>(failMotion&&v.includes("disc-motion"))||(failDetail&&v.includes("disc-model-detail"))?this.onerror?.():this.onload?.())}get src(){return this._src}}
 const window={matchMedia:()=>({matches:reduced}),devicePixelRatio:dpr,IntersectionObserver,ResizeObserver,requestAnimationFrame(fn){frames.set(++id,fn);return id},cancelAnimationFrame(i){frames.delete(i)},addEventListener(){}};
 if(worker){
  document.currentScript={src:'disc-experience.js'};
  window.Worker=class{constructor(){return worker}};
  window.OffscreenCanvas=class{};
  window.createImageBitmap=async()=>({});
 }
 class CustomEvent{constructor(type,opts={}){this.type=type;this.detail=opts.detail}}
 vm.runInNewContext(source,{window,Worker:window.Worker,document,Image,IntersectionObserver,ResizeObserver,CustomEvent});
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 function step(ts){const work=[...frames.values()];frames.clear();work.forEach(fn=>fn(ts))}
 function near(){observers[0].cb([{isIntersecting:true,intersectionRatio:0}])}
 function visible(){observers[1].cb([{isIntersecting:true,intersectionRatio:.5}])}
 return {ids,views,parts,images,draws,near,visible,step,flush,panel,CustomEvent};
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

test('high-density and zoomed views load an exact matching HD image',async()=>{
 const m=mock(true,2);m.near();m.visible();await m.flush();m.step(100);await m.flush();m.step(116);
 assert.equal(m.ids['#disc-canvas'].width,1200);
 assert.equal(m.ids['#disc-canvas'].dataset.quality,'detail');
 assert.ok(m.draws.at(-1).includes('cutaway-00.webp'));
 m.ids['#disc-canvas'].listeners.keydown({key:'ArrowRight',preventDefault(){}});
 await m.flush();m.step(132);await m.flush();m.step(148);
 assert.ok(m.draws.at(-1).includes('cutaway-01.webp'));
 m.views[2].listeners.click();await m.flush();m.step(164);await m.flush();m.step(180);
 assert.ok(m.draws.at(-1).includes('exploded-00.webp'));
});
test('failed HD downloads retain the base atlas and zoom pauses rotation',async()=>{
 const m=mock(false,2,true);m.near();m.visible();await m.flush();m.step(100);
 m.ids['#disc-zoom-in'].listeners.click();await m.flush();m.step(116);await m.flush();m.step(132);
 assert.equal(m.ids['#disc-canvas'].dataset.quality,'base');
 assert.ok(m.draws.at(-1).includes('disc-motion/cutaway-0'));
 assert.equal(m.ids['#disc-spin'].attrs['aria-pressed'],'false');
});


test('each severity selects its own 360 degree atlas; zoom and rotation remain active',async()=>{
 const m=mock(true);m.near();m.visible();await m.flush();m.step(100);
 let now=120;
 for(let grade=1;grade<=4;grade++){
  m.panel.dispatchEvent(new m.CustomEvent('disc:grade',{detail:{grade}}));await m.flush();m.step(now+=20);await m.flush();m.step(now+=20);
  assert.ok(m.draws.at(-1).includes('disc-model-idd-hd/turntable-'+grade+'-')||m.draws.at(-1).includes('grade-'+grade+'.webp'));
  for(let j=0;j<7;j++)m.ids['#disc-turn-right'].listeners.click();
  await m.flush();m.step(now+=20);await m.flush();m.step(now+=20);
  assert.ok(m.draws.at(-1).includes('turntable-'+grade+'-'));
  m.ids['#disc-zoom-in'].listeners.click();m.step(now+=20);
  assert.ok(m.draws.at(-1).includes('turntable-'+grade+'-'));
 }
 m.panel.dispatchEvent(new m.CustomEvent('disc:grade',{detail:{grade:0}}));await m.flush();m.step(now+=20);await m.flush();m.step(now+=20);
 assert.match(m.ids['#disc-view-label'].textContent,/Cutaway view/);
});

test('switching exploded mode retains severity, and IDD changes retain exploded mode',async()=>{
 const m=mock(true);m.near();m.visible();await m.flush();m.step(100);
 m.panel.dispatchEvent(new m.CustomEvent('disc:grade',{detail:{grade:2}}));await m.flush();m.step(120);
 m.views[2].listeners.click();await m.flush();m.step(140);assert.ok(m.draws.at(-1).includes('exploded-2-'));
 m.panel.dispatchEvent(new m.CustomEvent('disc:grade',{detail:{grade:4}}));await m.flush();m.step(160);assert.ok(m.draws.at(-1).includes('exploded-4-'));
 m.views[0].listeners.click();await m.flush();m.step(180);assert.ok(m.draws.at(-1).includes('turntable-4-'));
});


test('worker delays never expose the baked NP blobs during assembly or rotation',async()=>{
 const pending=[];
 const worker={postMessage:job=>pending.push(job)};
 const complete=()=>{
  const {key}=pending.shift();
  worker.onmessage({data:{key,image:{src:'processed:'+key}}});
 };
 const intro=mock(false,1,false,worker,true);
 intro.near();await intro.flush();intro.step(10);await intro.flush();
 assert.deepEqual(intro.draws,[]);
 complete();intro.step(20);
 assert.match(intro.draws.at(-1),/^processed:assembly/);

 const m=mock(true,1,false,worker,true);
 m.near();await m.flush();m.step(100);await m.flush();
 assert.deepEqual(m.draws,[]);
 complete();m.step(110);
 const previous=m.draws.at(-1);
 assert.match(previous,/^processed:cutaway/);
 m.ids['#disc-turn-right'].listeners.click();m.step(120);await m.flush();
 assert.equal(m.draws.at(-1),previous);
 complete();m.step(130);
 assert.notEqual(m.draws.at(-1),previous);
 assert.ok(m.draws.every(src=>src.startsWith('processed:')));
});

test('prepared frames bypass the worker and one front sheet covers all four IDD stages',async()=>{
 const worker={postMessage(){assert.fail('prepared frames dispatched to worker')}};
 const m=mock(true,1,false,worker,false,true);
 m.near();m.visible();await m.flush();m.step(100);
 assert.match(m.draws.at(-1),/disc-motion\/cutaway-0/);
 for(let grade=1;grade<=4;grade++){
  m.panel.dispatchEvent(new m.CustomEvent('disc:grade',{detail:{grade}}));
  await m.flush();m.step(100+grade*100);
  assert.match(m.draws.at(-1),/turntable-stages.webp/);
 }
 assert.equal(m.images.filter(src=>src.includes("turntable-stages")).length,1);
 assert.ok(!m.images.some(src=>src.includes("idd-hd")));
 m.ids['#disc-turn-right'].listeners.click();m.step(700);await m.flush();m.step(810);
 assert.match(m.draws.at(-1),/idd-hd\/turntable-4-0/);
});