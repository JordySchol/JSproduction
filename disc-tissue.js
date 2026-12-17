/* Conceptual IDD renders and animated NP tissue magnification. No dependencies. */
(function(root){
"use strict";
const GRADES=[
 ["Healthy","Hydrated, proteoglycan-rich nucleus, regular annular lamellae and intact cartilage endplates."],
 ["Mild","Early matrix dehydration and fewer NP cells; mild loss of annular organization."],
 ["Moderate","The nucleus becomes more fibrotic and less hydrated, the disc narrows, and focal endplate disruption can appear."],
 ["Marked","Further loss of cells and disc height, irregular annular layers and focal endplate defects. Vascular ingrowth may occur."],
 ["Advanced","A substantially collapsed, fibrotic disc with sparse NP cells, disorganized lamellae and compromised endplates. Focal vascular ingrowth is illustrated."]
];
const gradePath=n=>"assets/home/disc-model-idd/grade-"+n+".webp";
const TAU=Math.PI*2;
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
function scene(){
 const r=rng(729),cells=[{x:252,y:240,rx:66,ry:49,a:-.4},{x:566,y:351,rx:75,ry:57,a:.32},{x:615,y:114,rx:44,ry:35,a:-.25},{x:126,y:457,rx:47,ry:36,a:.45}];
 const fibers=Array.from({length:110},()=>({x:r()*860-30,y:r()*660-30,l:40+r()*170,a:r()*TAU,w:.5+r()*2.1,k:r()*TAU,alpha:.07+r()*.24}));
 const pgs=Array.from({length:195},()=>({x:r()*800,y:r()*600,a:r()*TAU,l:10+r()*23,alpha:.22+r()*.35}));
 const particles=Array.from({length:76},(_,i)=>({cell:i%cells.length,a:r()*TAU,s:r(),v:.05+r()*.11,kind:i%3}));
 return {cells,fibers,pgs,particles};
}
const SCENE=scene();
function drawMicro(ctx,t){
 const {cells,fibers,pgs,particles}=SCENE;
 ctx.clearRect(0,0,800,600);
 let bg=ctx.createRadialGradient(390,300,10,390,300,455);
 bg.addColorStop(0,"#1b4550");bg.addColorStop(.66,"#102d39");bg.addColorStop(1,"#0a152280");
 ctx.fillStyle=bg;ctx.fillRect(0,0,800,600);
 // Collagen type II fibrils, fine curved strands in different focal planes.
 for(const f of fibers){
  let dx=Math.cos(f.a)*f.l,dy=Math.sin(f.a)*f.l;
  ctx.beginPath();ctx.moveTo(f.x,f.y);
  ctx.bezierCurveTo(f.x+dx*.33+Math.sin(f.k)*18,f.y+dy*.33+Math.cos(f.k)*20,f.x+dx*.66-Math.sin(f.k)*14,f.y+dy*.66,f.x+dx,f.y+dy);
  ctx.strokeStyle="rgba(132,192,219,"+f.alpha+")";ctx.lineWidth=f.w;ctx.stroke();
 }
 // Aggrecan-like bottlebrush units: central proteins with numerous GAG side chains.
 for(const p of pgs){
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.a);ctx.strokeStyle="rgba(222,189,126,"+p.alpha+")";ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(-p.l/2,0);ctx.lineTo(p.l/2,0);
  for(let j=-p.l/2+2;j<p.l/2;j+=4){ctx.moveTo(j-1,-4);ctx.lineTo(j,0);ctx.lineTo(j+1,4)}ctx.stroke();ctx.restore();
 }
 for(let i=0;i<cells.length;i++){
  const c=cells[i],pulse=1+.018*Math.sin(t*1.4+i);
  ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.a);ctx.scale(pulse,pulse);
  // A translucent matrix sheath surrounds the rounded cell.
  const halo=ctx.createRadialGradient(0,0,c.ry*.54,0,0,c.rx*1.65);
  halo.addColorStop(0,"#78d8b51c");halo.addColorStop(.58,"#77dabb5e");halo.addColorStop(.84,"#5ab59d44");halo.addColorStop(1,"#58c3af00");
  ctx.fillStyle=halo;ctx.beginPath();ctx.ellipse(0,0,c.rx*1.46,c.ry*1.55,0,0,TAU);ctx.fill();
  ctx.strokeStyle="#95e5ca74";ctx.lineWidth=1.4;ctx.beginPath();ctx.ellipse(0,0,c.rx*1.23,c.ry*1.25,0,0,TAU);ctx.stroke();
  // Cell membrane receptors and attachments linking to surrounding ECM fibers.
  for(let j=0;j<10;j++){let a=j*TAU/10+i*.4,ex=Math.cos(a)*c.rx,ey=Math.sin(a)*c.ry;
   ctx.strokeStyle="#c3f5dd97";ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(ex,ey);ctx.lineTo(ex*1.33,ey*1.33);ctx.lineTo(ex*1.6+Math.sin(a)*9,ey*1.6-Math.cos(a)*9);ctx.stroke();
   ctx.fillStyle="#e5fff1";ctx.beginPath();ctx.arc(ex*1.05,ey*1.05,2.8,0,TAU);ctx.fill();
  }
  let body=ctx.createRadialGradient(-c.rx*.35,-c.ry*.40,3,0,0,c.rx*1.1);
  body.addColorStop(0,"#d9aac9");body.addColorStop(.45,"#9b719d");body.addColorStop(.8,"#694b79");body.addColorStop(1,"#342d52");
  ctx.fillStyle=body;ctx.strokeStyle="#d9b8d7b8";ctx.lineWidth=1.7;ctx.beginPath();
  for(let j=0;j<=72;j++){let a=j*TAU/72,f=1+.025*Math.sin(a*5+i)+.018*Math.cos(a*8+t*.35),x=Math.cos(a)*c.rx*f,y=Math.sin(a)*c.ry*f;j?ctx.lineTo(x,y):ctx.moveTo(x,y)}
  ctx.closePath();ctx.fill();ctx.stroke();
  // Cytoplasmic organelle-like details and eccentric nucleus.
  for(let j=0;j<8;j++){let a=j*2.4+i;ctx.fillStyle="#e6bbd139";ctx.beginPath();ctx.ellipse(Math.cos(a)*c.rx*.63,Math.sin(a)*c.ry*.55,4,1.8,a,0,TAU);ctx.fill()}
  let n=ctx.createRadialGradient(-c.rx*.16,-c.ry*.21,2,c.rx*.09,-c.ry*.04,c.ry*.56);n.addColorStop(0,"#b497d1");n.addColorStop(.55,"#64477e");n.addColorStop(1,"#2c284c");
  ctx.fillStyle=n;ctx.strokeStyle="#c1a2d28e";ctx.beginPath();ctx.ellipse(c.rx*.07,-c.ry*.04,c.rx*.38,c.ry*.52,.2,0,TAU);ctx.fill();ctx.stroke();
  ctx.fillStyle="#edcbe879";ctx.beginPath();ctx.arc(c.rx*.06,-c.ry*.16,c.ry*.11,0,TAU);ctx.fill();ctx.restore();
 }
 // Particles emerge from membranes and move outward: illustrative secretion/diffusion.
 for(const p of particles){const c=cells[p.cell],u=(p.s+t*p.v)%1,a=p.a+c.a;
  const x=c.x+Math.cos(a)*(c.rx+u*76)+Math.sin(t*.7+p.s*12)*u*7,
        y=c.y+Math.sin(a)*(c.ry+u*76)+Math.cos(t*.65+p.s*9)*u*7;
  ctx.globalAlpha=(1-u)*.82;ctx.fillStyle=p.kind?"#ffd493":"#95f3cf";ctx.beginPath();ctx.arc(x,y,p.kind?2.4:3.1,0,TAU);ctx.fill();ctx.globalAlpha=1;
  if(!p.kind&&u>.35){ctx.strokeStyle="#9fe6c897";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x-6,y-4);ctx.lineTo(x+6,y+4);for(let k=-4;k<=4;k+=4){ctx.moveTo(x+k-2,y+k*.66-3);ctx.lineTo(x+k,y+k*.66);ctx.lineTo(x+k+2,y+k*.66+3)}ctx.stroke()}
 }
}
function init(){
 const panel=document.querySelector(".disc-experience"),el=id=>document.getElementById(id);
 if(!panel||!el("disc-tissue-layer"))return;
 const stage=el("disc-stage"),layer=el("disc-tissue-layer"),image=el("disc-idd-image"),micro=el("disc-micro-canvas"),ctx=micro.getContext("2d"),slider=el("disc-idd-slider"),back=el("disc-tissue-back"),pause=el("disc-micro-pause"),status=el("disc-tissue-status"),title=el("disc-tissue-title"),legend=el("disc-micro-legend");
 const reduced=root.matchMedia("(prefers-reduced-motion: reduce)").matches;
 const cache=new Map();let mode="",visible=true,playing=!reduced,frame=0,elapsed=0,last=0,request=0;
 function stop(){if(frame)root.cancelAnimationFrame(frame);frame=0;last=0}
 function updatePause(){pause.textContent=playing?"Pause animation":"Play animation";pause.setAttribute("aria-pressed",String(!playing))}
 function render(ts){frame=0;if(mode!=="micro"||!ctx)return;const d=Math.min(root.devicePixelRatio||1,2),w=Math.max(1,Math.round(micro.clientWidth*d)),h=Math.max(1,Math.round(micro.clientHeight*d));
  if(micro.width!==w||micro.height!==h){micro.width=w;micro.height=h}
  if(playing&&last)elapsed+=Math.max(0,Math.min(.05,(ts-last)/1000));
  last=ts;ctx.setTransform(w/800,0,0,h/600,0,0);drawMicro(ctx,elapsed);
  if(playing&&visible)frame=root.requestAnimationFrame(render);
 }
 function show(next){stop();mode=next;request++;layer.hidden=!mode;stage.classList.toggle("disc-tissue-open",!!mode);
  stage.dataset.discMode=mode;stage.dataset.discGrade="";legend.hidden=mode!=="micro";micro.hidden=mode!=="micro";image.hidden=mode!=="idd";pause.hidden=mode!=="micro";status.textContent="";
  if(mode){panel.dispatchEvent(new CustomEvent("disc:pause"));panel.querySelectorAll("[data-disc-view]").forEach(b=>b.setAttribute("aria-pressed","false"))}
 }
 function load(n){if(cache.has(n))return cache.get(n);let p=new Promise((resolve,reject)=>{let im=new Image();im.onload=()=>resolve(im);im.onerror=()=>{cache.delete(n);reject(Error("Render unavailable"))};im.src=gradePath(n)});cache.set(n,p);return p}
 function updateGrade(n){
  const [name,desc]=GRADES[n];el("disc-idd-grade").textContent=name;slider.setAttribute("aria-valuetext",name);el("disc-idd-description").textContent=desc;
 }
 function severity(){
  const n=Number(slider.value);updateGrade(n);
  if(n===0){if(mode)close();return}
  show("idd");const token=++request,[name,desc]=GRADES[n];
  title.textContent="IDD · "+name;image.hidden=true;stage.dataset.discMode="loading";status.textContent="Loading rendered cutaway…";
  load(n).then(im=>{if(mode!=="idd"||request!==token)return;image.src=im.src;image.alt=name+" conceptual intervertebral disc cutaway. "+desc;image.hidden=false;stage.dataset.discGrade=String(n);stage.dataset.discMode="idd";status.textContent="";panel.dispatchEvent(new CustomEvent("disc:labels"));}).catch(()=>{if(mode==="idd"&&request===token)status.textContent="Render unavailable. Choose another severity or return to anatomy."});
 }
 function openMicro(){if(!ctx)return;show("micro");title.textContent="Healthy NP · microenvironment";updatePause();render(performance.now());}
 function close(){show("");slider.value="0";updateGrade(0);panel.querySelector('[data-disc-view="cutaway"]').click()}
 function backToAnatomy(){if(mode==="micro"&&Number(slider.value)>0){severity();panel.querySelector('[data-disc-part="np"]').focus()}else{close();panel.querySelector('[data-disc-view="cutaway"]').focus()}}
 slider.addEventListener("input",severity);updateGrade(Number(slider.value));
 back.addEventListener("click",backToAnatomy);
 pause.addEventListener("click",()=>{playing=!playing;stop();updatePause();render(performance.now())});
 panel.addEventListener("disc:micro",openMicro);
 panel.querySelectorAll("[data-disc-part]").forEach(b=>b.addEventListener("click",()=>{if(b.dataset.discPart==="np")openMicro()}));
 panel.querySelectorAll("[data-disc-view]").forEach(b=>b.addEventListener("click",()=>{if(mode){show("");slider.value="0";updateGrade(0)}}));
 panel.addEventListener("keydown",e=>{if(e.key==="Escape"&&mode)backToAnatomy()});
 if("IntersectionObserver" in root)new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(!visible)stop();else if(mode==="micro"&&!frame)render(performance.now())}).observe(stage);
 if("ResizeObserver" in root)new ResizeObserver(()=>{if(mode==="micro"&&!frame)render(performance.now())}).observe(stage);
}
if(typeof module==="object"&&module.exports)module.exports={GRADES,gradePath,scene,drawMicro};
if(typeof document!=="undefined")init();
})(typeof window==="undefined"?globalThis:window);
