/* Studio-lit Blender-rendered 3D anatomical turntable.
 * Every frame is a render of the same original mesh from a different camera angle.
 * No WebGL, outside model service, or tracking dependency is required. */
(function(root){
"use strict";
const MODES={cutaway:{count:36,scale:3.90,elevation:2.5,label:"Cutaway view"},intact:{count:24,scale:3.90,elevation:2.5,label:"Intact view"},exploded:{count:24,scale:5.10,elevation:2.48,label:"Exploded view"}};
const TAU=Math.PI*2,W=600,H=450,PER=6,ASSEMBLY_COUNT=18,ASSEMBLY_DURATION=1450;
// High-resolution cutaway and exploded frames, covering the exposed anatomy.
const HD_W=1200,HD_H=900,DETAIL_FRAMES={cutaway:[0,1,35,2,34,3,33,4,32,5,31],exploded:[0,1,23,2,22]};
function detailFrame(view,index){
 return (DETAIL_FRAMES[view]||[]).includes(index)?{index,x:0,y:0,w:HD_W,h:HD_H,path:"assets/home/disc-model-detail/"+view+"-"+String(index).padStart(2,"0")+".webp"}:null;
}
const wrap=(n,max)=>((n%max)+max)%max,clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function atlasFrame(view,angle){const n=MODES[view].count,index=wrap(Math.round(angle/TAU*n),n),group=Math.floor(index/PER),slot=index%PER;return{index,group,x:(slot%3)*W,y:Math.floor(slot/3)*H}}
function assemblyFrame(progress){
 const t=clamp(progress,0,1),eased=t*t*(3-2*t),position=eased*(ASSEMBLY_COUNT-1);
 const slot=i=>({index:i,group:Math.floor(i/PER),x:i%3*W,y:Math.floor(i%PER/3)*H});
 return {a:slot(Math.floor(position)),b:slot(Math.min(ASSEMBLY_COUNT-1,Math.ceil(position))),mix:position-Math.floor(position)};
}
const PARTS={
np:{title:"Nucleus pulposus",desc:"Rounded nucleus pulposus cells are dispersed within a highly hydrated, proteoglycan-rich matrix that fills the central disc cavity and distributes compressive loads.",link:"Explore disc cell biology",href:"research.html#progenitors",point:[.05,-.52,.025]},
af:{title:"Annulus fibrosus",desc:"Elongated fibroblast-like cells in the outer annulus align with collagen-rich lamellae. The concentric layers surround the nucleus pulposus and resist tensile forces.",link:"Explore regenerative therapeutics",href:"research.html#therapeutics",point:[.96,-.47,.025]},
ep:{title:"Cartilaginous endplates",desc:"Chondrocytes occupy lacunae within the thin, avascular cartilaginous endplates. Nutrients diffuse into the disc from vertebral capillary beds adjoining the endplates.",link:"Explore clinical translation",href:"research.html#measurement",point:[.85,-.39,-.304]}
};
function projection(view,angle,part){
 const m=MODES[view],theta=angle+Math.PI*.10,p=PARTS[part].point.slice();if(view==="exploded"&&part==="ep")p[2]-=.26;
 const el=Math.atan2(m.elevation,6),right=[Math.cos(theta),Math.sin(theta),0],up=[-Math.sin(el)*Math.sin(theta),Math.sin(el)*Math.cos(theta),Math.cos(el)],dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0);
 if(view==="intact"&&part==="np")return null;
 // Annotations appear only near the front of the cutaway, where their target is visible.
 const az=wrap(angle+Math.PI,TAU)-Math.PI;if(Math.abs(az)>.65)return null;
 return {x:.5+dot(p,right)/m.scale,y:.5-dot(p,up)/(m.scale*H/W)};
}
// Project the same anatomical landmarks used to render the Blender camera.
 // In rear-facing frames the NP is internal; a dashed leader signals occlusion.
 function calloutProjection(view,angle,part,{assembly=null,grade=0}={}){
  const m=MODES[view],theta=angle+Math.PI*.10,p=PARTS[part].point.slice();
  const f=assembly===null?(view==="exploded"?0:1):clamp(assembly,0,1);
  if(part==="ep")p[2]-=.26*(1-f);
  if(grade){const h=1-.37*grade/4;p[2]=part==="ep"?p[2]+.27*(1-h):p[2]*h}
  const scale=assembly===null?m.scale:5.10-1.20*f,elevation=assembly===null?m.elevation:2.48+.02*f;
  const el=Math.atan2(elevation,6),right=[Math.cos(theta),Math.sin(theta),0],up=[-Math.sin(el)*Math.sin(theta),Math.sin(el)*Math.cos(theta),Math.cos(el)],dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
  const az=wrap(angle+Math.PI,TAU)-Math.PI;
  return {x:.5+dot(p,right)/scale,y:.5-dot(p,up)/(scale*H/W),occluded:Math.abs(az)>.65||(view==="intact"&&part==="np")};
 }
 const LABELS={np:[.22,.17],af:[.78,.24],ep:[.73,.78]};
 function leaderGeometry(p,rect,width,height,part){
  const a=LABELS[part],x=clamp((rect.x+p.x*rect.w),8,width-8),y=clamp((rect.y+p.y*rect.h),8,height-8),lx=a[0]*width,ly=a[1]*height;
  return {x,y,lx,ly,length:Math.hypot(lx-x,ly-y),angle:Math.atan2(ly-y,lx-x)};
 }
function init(){
 const panel=document.querySelector(".disc-experience");if(!panel)return;
 const stage=panel.querySelector("#disc-stage"),canvas=panel.querySelector("#disc-canvas"),ctx=canvas.getContext("2d"),hint=panel.querySelector("#disc-hint"),viewLabel=panel.querySelector("#disc-view-label");
 const parts=[...panel.querySelectorAll("[data-disc-part]")],views=[...panel.querySelectorAll("[data-disc-view]")],spinButton=panel.querySelector("#disc-spin");
 const reduced=root.matchMedia("(prefers-reduced-motion: reduce)").matches;
 const state={view:reduced?"cutaway":"exploded",part:"np",angle:0,zoom:1,spin:!reduced,selected:false,phase:0};
 let intro=reduced?"done":"waiting",introAssets=false,introVisible=false,introElapsed=0,booting=false;
 const atlases=new Map(),details=new Map();let active=false,ready=false,failed=false,frame=0,last=0,drag=null,dirty=true,requestedView=0,currentFrameKey="",fadeStart=0,fadeFrom=null,lastDraw=null;
 function path(v,g){return "assets/home/disc-model-vascular/"+v+"-"+g+".webp"}
 function load(v,g){
  const key=v+":"+g;if(atlases.has(key))return atlases.get(key);
  const item={image:null,promise:null};item.promise=new Promise((resolve,reject)=>{const im=new Image();im.decoding="async";im.onload=()=>{item.image=im;resolve(im);request()};im.onerror=()=>{atlases.delete(key);reject(Error("Unable to load anatomical frame"))};im.src=path(v,g)});
  // Every caller handles failures (including background prefetch).
  atlases.set(key,item);return item;
 }
 function wantDetail(){return canvas.clientWidth*Math.min(root.devicePixelRatio||1,2)*state.zoom>W}
 function loadDetail(v,index){
  const d=detailFrame(v,index);if(!d)return null;
  const key=v+":"+index;if(details.has(key))return details.get(key);
  const item={...d,image:null,promise:null};
  item.promise=new Promise(resolve=>{const im=new Image();im.decoding="async";im.onload=()=>{item.image=im;resolve(im);request()};im.onerror=()=>resolve(null);im.src=d.path});
  details.set(key,item);return item;
 }
 let detailPrefetchView=null;
 function prefetchDetail(v){
  if(!wantDetail()||!DETAIL_FRAMES[v]||detailPrefetchView===v)return;
  detailPrefetchView=v;
  // Load the centre first, then alternate sides. On smaller screens load only the requested view.
  if(canvas.clientWidth<640)return;
  return DETAIL_FRAMES[v].reduce((p,index)=>p.then(()=>state.view===v&&intro==="done"&&active?loadDetail(v,index).promise:undefined),Promise.resolve())
 }
 function prefetch(v){
   let groups=MODES[v].count/PER,order=[0,groups-1,...Array.from({length:groups-2},(_,i)=>i+1)];
   return order.reduce((p,g)=>p.then(()=>state.view===v?load(v,g).promise:undefined).catch(()=>{}),Promise.resolve())
 }
 function updateSpin(){spinButton.setAttribute("aria-pressed",String(state.spin));spinButton.setAttribute("aria-label",state.spin?"Pause automatic rotation":"Resume automatic rotation");spinButton.firstElementChild.textContent=state.spin?"Ⅱ":"▷"}
 function stop(){state.spin=false;updateSpin()}
 function request(){dirty=true;if(active&&ready&&!frame)frame=root.requestAnimationFrame(tick)}
 function displayState(view){
  views.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.discView===view)));viewLabel.textContent=MODES[view].label
 }
 function finishIntro(){
  if(intro==="done")return;
  intro="done";state.view="cutaway";state.angle=0;state.phase=0;state.selected=false;
  currentFrameKey="";lastDraw=null;fadeFrom=null;
  displayState("cutaway");hint.textContent="Drag to rotate · Click the nucleus to zoom in";
  for(const key of atlases.keys())if(key.startsWith("assemble:"))atlases.delete(key);
  if(ready){request();prefetch("cutaway");prefetchDetail("cutaway")}
 }
 function selection(p,focus=true){
  if(focus)finishIntro();
  if(!PARTS[p])return;state.part=p;const d=PARTS[p];
  parts.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.discPart===p)));
  panel.querySelector("#disc-part-title").textContent=d.title;panel.querySelector("#disc-part-description").textContent=d.desc;
  const link=panel.querySelector("#disc-part-link");link.href=d.href;link.textContent=d.link+" ↗";
  if(focus){state.selected=true;if(state.view==="intact")changeView("cutaway",true);request()}
 }
 function changeView(v,focus=false){
  if(!MODES[v])return;finishIntro();if(!ready)return;const id=++requestedView;stop();state.selected=focus;hint.textContent="Loading "+MODES[v].label.toLowerCase()+"…";
  load(v,0).promise.then(()=>{
   if(id!==requestedView)return;
   state.view=v;state.angle=0;state.phase=0;
   if(v==="intact"&&state.part==="np")selection("af",false);
   displayState(v);hint.textContent="Drag to rotate · Click the nucleus to zoom in";for(const key of atlases.keys())if(!key.startsWith(v+":")&&key!=="cutaway:0")atlases.delete(key);for(const key of details.keys())if(!key.startsWith(v+":"))details.delete(key);detailPrefetchView=null;request();prefetch(v);prefetchDetail(v);
  }).catch(()=>{if(id===requestedView)hint.textContent="Unable to load this view · Try again"});
 }
 function resize(){const r=Math.min(root.devicePixelRatio||1,2),w=Math.max(1,Math.round(canvas.clientWidth*r)),h=Math.max(1,Math.round(canvas.clientHeight*r));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high"}}
 function frameRect(){
  const factor=Math.min(canvas.width/W,canvas.height/H)*state.zoom;
  return{x:(canvas.width-W*factor)/2,y:(canvas.height-H*factor)/2,w:W*factor,h:H*factor}
 }
 function drawFrame(desc,alpha,rect){if(!desc)return;ctx.globalAlpha=alpha;ctx.drawImage(desc.image,desc.x,desc.y,desc.w||W,desc.h||H,rect.x,rect.y,rect.w,rect.h);ctx.globalAlpha=1}
 function drawAssembly(progress){
  resize();canvas.dataset.quality="base";const d=assemblyFrame(progress),rect=frameRect(),a=load("assemble",d.a.group),b=load("assemble",d.b.group);
  if(!a.image||!b.image){a.promise.catch(()=>{});b.promise.catch(()=>{});return}
  ctx.clearRect(0,0,canvas.width,canvas.height);
  drawFrame({...d.a,image:a.image},1-d.mix,rect);
  if(d.mix>0){ctx.globalCompositeOperation="lighter";drawFrame({...d.b,image:b.image},d.mix,rect);ctx.globalCompositeOperation="source-over"}
  positionCallouts(rect,0,(d.a.index+d.mix)/ (ASSEMBLY_COUNT-1));
 }
 function positionCallouts(rect,actualAngle,assembly=null){
  const grade=Number(stage.dataset.discGrade||0),w=canvas.clientWidth||canvas.width,h=canvas.clientHeight||canvas.height;
  if(!w||!h)return;
  const r=grade?{x:0,y:0,w,h}:{x:rect.x*w/canvas.width,y:rect.y*h/canvas.height,w:rect.w*w/canvas.width,h:rect.h*h/canvas.height};
  for(const button of parts){
   const host=button.parentElement;if(!host)continue;
   const part=button.dataset.discPart,p=calloutProjection(grade?"cutaway":state.view,grade?0:actualAngle,part,{assembly:grade?null:assembly,grade});
   const g=leaderGeometry(p,r,w,h,part);
   host.style.setProperty("--anchor-x",g.x+"px");host.style.setProperty("--anchor-y",g.y+"px");
   host.style.setProperty("--label-x",g.lx+"px");host.style.setProperty("--label-y",g.ly+"px");
   host.style.setProperty("--leader-length",g.length+"px");host.style.setProperty("--leader-angle",g.angle+"rad");
   host.classList.toggle("disc-occluded",p.occluded);
  }
 }
 function draw(ts){
  resize();const d=atlasFrame(state.view,state.angle),item=load(state.view,d.group),detail=wantDetail()?loadDetail(state.view,d.index):null,rect=frameRect();
  const hd=Boolean(detail&&detail.image),key=state.view+":"+d.index+(hd?":hd":":base");
  if(!item.image&&!hd){item.promise.catch(()=>{});if(lastDraw){ctx.clearRect(0,0,canvas.width,canvas.height);drawFrame(lastDraw,1,rect);positionCallouts(rect,lastDraw.index/MODES[lastDraw.view].count*TAU)}return}
  // Always match the exact camera angle: replace the preview only after its detail frame loads.
  const desc=hd?{...detail,view:state.view}:{...d,image:item.image,view:state.view};
  if(key!==currentFrameKey){fadeFrom=lastDraw&&lastDraw.index!==desc.index?lastDraw:null;fadeStart=ts;currentFrameKey=key;lastDraw=desc}
  const t=reduced||drag||!state.spin?1:clamp((ts-fadeStart)/55,0,1);
  canvas.dataset.quality=hd?"detail":"base";
  ctx.clearRect(0,0,canvas.width,canvas.height);
  // Crossfade camera views for a short transition; manual dragging stays immediate.
  if(fadeFrom&&t<1){drawFrame(fadeFrom,1-t,rect);ctx.globalCompositeOperation="lighter";drawFrame(desc,t,rect);ctx.globalCompositeOperation="source-over"}else{drawFrame(desc,1,rect);fadeFrom=null}
  positionCallouts(rect,d.index/MODES[state.view].count*TAU);
 }
 function tick(ts){
  frame=0;if(!active||!ready)return;const dt=last?Math.min(.08,(ts-last)/1000):0;last=ts;
  if(intro!=="done"){
   if(intro==="waiting"&&introAssets&&introVisible){intro="playing";introElapsed=0;viewLabel.textContent="Assembling disc";hint.textContent="Assembling the disc…"}
   if(intro==="playing"){
    introElapsed+=dt*1000;drawAssembly(clamp(introElapsed/ASSEMBLY_DURATION,0,1));
    if(introElapsed>=ASSEMBLY_DURATION){finishIntro();return}
    frame=root.requestAnimationFrame(tick);
   }else {drawAssembly(0);last=0}
   return;
  }
  if(state.spin&&!drag){state.phase+=dt*.56;state.angle=.62*Math.sin(state.phase);state.selected=false;dirty=true}
  if(dirty||fadeFrom){draw(ts);dirty=false}
  if(state.spin||fadeFrom)frame=root.requestAnimationFrame(tick);else last=0;
 }
 function zoom(n){finishIntro();stop();state.zoom=clamp(state.zoom*n,.72,1.55);request();prefetchDetail(state.view)}
 function reset(){finishIntro();state.angle=0;state.phase=0;state.zoom=1;state.selected=false;request()}
 function start(){
  if(ready||failed||booting)return;booting=true;
  if(!ctx){failed=true;hint.textContent="Static anatomical illustration";views.forEach(b=>b.disabled=true);return}
  function markReady(){
   ready=true;stage.classList.add("disc-ready");displayState(state.view);request();
   if(intro==="done"){prefetch(state.view);prefetchDetail(state.view)}
  }
  function fallback(){
   if(intro!=="done")finishIntro();
   load("cutaway",0).promise.then(markReady).catch(()=>{failed=true;hint.textContent="Static anatomical illustration";views.forEach(b=>b.disabled=true)});
  }
  if(intro==="done"){fallback();return}
  // Load the first frame in advance, then the complete one-time assembly sequence.
  const first=load("assemble",0),cutaway=load("cutaway",0);
  first.promise.then(markReady).catch(fallback);
  Promise.all([first.promise,cutaway.promise,...Array.from({length:ASSEMBLY_COUNT/PER-1},(_,i)=>load("assemble",i+1).promise)])
   .then(()=>{introAssets=true;request()}).catch(()=>{finishIntro();if(!ready)fallback()});
 }
 parts.forEach(b=>b.addEventListener("click",()=>selection(b.dataset.discPart)));
 // The extension owns the severity/micro views. Stop the original turntable underneath.
 panel.addEventListener?.("disc:pause",()=>{finishIntro();stop();request()});
 panel.addEventListener?.("disc:labels",()=>{if(ready){resize();positionCallouts(frameRect(),state.angle)}request()});
 views.forEach(b=>b.addEventListener("click",()=>changeView(b.dataset.discView)));
 spinButton.addEventListener("click",()=>{finishIntro();state.spin=!state.spin;state.phase=0;state.selected=false;updateSpin();request()});updateSpin();
 panel.querySelector("#disc-zoom-in").addEventListener("click",()=>zoom(1.14));panel.querySelector("#disc-zoom-out").addEventListener("click",()=>zoom(1/1.14));panel.querySelector("#disc-reset").addEventListener("click",reset);
 canvas.addEventListener("pointerdown",e=>{if(e.button!==0)return;finishIntro();drag={id:e.pointerId,x:e.clientX,startX:e.clientX,startY:e.clientY};stop();state.selected=false;canvas.setPointerCapture(e.pointerId);request()});
 canvas.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId)return;state.angle+=(e.clientX-drag.x)*.011;drag.x=e.clientX;request()});
 function end(e){
  if(!drag||drag.id!==e.pointerId)return;
  const click=e.type==="pointerup"&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<7;
  drag=null;
  if(click&&ready&&state.view!=="intact"){
   const b=canvas.getBoundingClientRect(),r=frameRect(),p=projection(state.view,state.angle,"np");
   if(p&&Math.hypot((e.clientX-b.left)/b.width*canvas.width-(r.x+p.x*r.w),(e.clientY-b.top)/b.height*canvas.height-(r.y+p.y*r.h))<r.w*.145){
    selection("np");panel.dispatchEvent(new CustomEvent("disc:micro"));
   }
  }
 }
 canvas.addEventListener("pointerup",end);canvas.addEventListener("pointercancel",end);canvas.addEventListener("lostpointercapture",end);
 canvas.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight","+","=","-"].includes(e.key))return;e.preventDefault();finishIntro();stop();state.selected=false;
 if(e.key==="ArrowLeft")state.angle-=TAU/MODES[state.view].count;if(e.key==="ArrowRight")state.angle+=TAU/MODES[state.view].count;if(e.key==="+"||e.key==="=")zoom(1.14);if(e.key==="-")zoom(1/1.14);request()});
 if("IntersectionObserver" in root){
  new IntersectionObserver(entries=>{active=entries[0].isIntersecting;if(active){start();request();if(ready&&intro==="done"){detailPrefetchView=null;prefetchDetail(state.view)}}else{if(frame)root.cancelAnimationFrame(frame);frame=0;last=0}},{rootMargin:"200px 0px"}).observe(stage);
  // Animation starts only once the model itself, not merely its preloading margin, is visible.
  new IntersectionObserver(entries=>{introVisible=entries[0].isIntersecting&&entries[0].intersectionRatio>=.24;if(introVisible){start();request()}},{threshold:[0,.24]}).observe(stage);
 }else {active=true;introVisible=true;start()}
 if("ResizeObserver" in root)new ResizeObserver(()=>{request();if(ready){resize();positionCallouts(frameRect(),state.angle)}}).observe(stage);else root.addEventListener("resize",request)
}
if(typeof module==="object"&&module.exports)module.exports={MODES,PARTS,atlasFrame,projection,wrap,assemblyFrame,ASSEMBLY_COUNT,detailFrame,DETAIL_FRAMES,calloutProjection,leaderGeometry};
if(typeof document!=="undefined")init();
})(typeof window==="undefined"?globalThis:window);

