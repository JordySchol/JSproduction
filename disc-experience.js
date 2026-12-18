/* Studio-lit Blender-rendered 3D anatomical turntable.
 * Every frame is a render of the same original mesh from a different camera angle.
 * No WebGL, outside model service, or tracking dependency is required. */
(function(root){
"use strict";
const MODES={cutaway:{count:36,scale:3.90,elevation:2.5,label:"Cutaway view"},intact:{count:24,scale:3.90,elevation:2.5,label:"Intact view"},exploded:{count:24,scale:5.10,elevation:2.48,label:"Exploded view",exploded:true}};
const GRADE_NAMES=["Healthy","Mild","Moderate","Severe","Advanced"];
for(let g=1;g<=4;g++){
 MODES["idd"+g]={count:24,scale:3.90,elevation:2.5,label:GRADE_NAMES[g]+" degeneration",grade:g};
 MODES["exploded"+g]={count:24,scale:5.10,elevation:2.48,label:GRADE_NAMES[g]+" · Exploded",grade:g,exploded:true};
}
const isExploded=view=>Boolean(MODES[view]?.exploded);
const gradeView=(grade,exploded=false)=>exploded?(grade?"exploded"+grade:"exploded"):(grade?"idd"+grade:"cutaway");
const TAU=Math.PI*2,W=600,H=450,PER=6,ASSEMBLY_COUNT=18,ASSEMBLY_DURATION=1450;
// High-resolution cutaway and exploded frames, covering the exposed anatomy.
const HD_W=1200,HD_H=900,DETAIL_FRAMES={cutaway:[0,1,35,2,34,3,33,4,32,5,31],exploded:[0,1,23,2,22]};
function detailFrame(view,index){
 const grade=MODES[view]?.grade;
 if(grade&&isExploded(view))return null;
 if(grade)return index===0?{index,x:0,y:0,w:960,h:720,path:"assets/home/disc-model-idd/grade-"+grade+".webp"}:null;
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
 const m=MODES[view],theta=angle+Math.PI*.10,p=PARTS[part].point.slice();if(isExploded(view)&&part==="ep")p[2]-=.26;
 const el=Math.atan2(m.elevation,6),right=[Math.cos(theta),Math.sin(theta),0],up=[-Math.sin(el)*Math.sin(theta),Math.sin(el)*Math.cos(theta),Math.cos(el)],dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0);
 if(view==="intact"&&part==="np")return null;
 // Annotations appear only near the front of the cutaway, where their target is visible.
 const az=wrap(angle+Math.PI,TAU)-Math.PI;if(Math.abs(az)>.65)return null;
 return {x:.5+dot(p,right)/m.scale,y:.5-dot(p,up)/(m.scale*H/W)};
}
// Project the same anatomical landmarks used to render the Blender camera.
 // In rear-facing frames the NP is internal; a dashed leader signals occlusion.
 function calloutProjection(view,angle,part,{assembly=null,grade=MODES[view]?.grade||0}={}){
  const m=MODES[view],theta=angle+Math.PI*.10,p=PARTS[part].point.slice();
  const f=assembly===null?(isExploded(view)?0:1):clamp(assembly,0,1);
  if(part==="ep")p[2]-=.26*(1-f);
  if(grade){const h=1-.37*grade/4;p[2]=part==="ep"?p[2]+.27*(1-h):p[2]*h}
  const scale=assembly===null?m.scale:5.10-1.20*f,elevation=assembly===null?m.elevation:2.48+.02*f;
  const el=Math.atan2(elevation,6),right=[Math.cos(theta),Math.sin(theta),0],up=[-Math.sin(el)*Math.sin(theta),Math.sin(el)*Math.cos(theta),Math.cos(el)],dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
  const az=wrap(angle+Math.PI,TAU)-Math.PI;
  return {x:.5+dot(p,right)/scale,y:.5-dot(p,up)/(scale*H/W),occluded:Math.abs(az)>.65||(view==="intact"&&part==="np")};
 }
 // Approximate the visible anatomical surfaces using the same orthographic camera,
 // elliptical anatomy, cutaway wedge, disc compression and exploded layer offsets.
 function tissueAt(view,angle,sx,sy,increment=.012){
  const m=MODES[view],theta=angle+Math.PI*.10,el=Math.atan2(m.elevation,6),grade=m.grade||0,h=1-.37*grade/4;
  const r=[Math.cos(theta),Math.sin(theta),0],u=[-Math.sin(el)*Math.sin(theta),Math.sin(el)*Math.cos(theta),Math.cos(el)],n=[Math.cos(el)*Math.sin(theta),-Math.cos(el)*Math.cos(theta),Math.sin(el)];
  const px=(sx-.5)*m.scale,py=(.5-sy)*m.scale*H/W,base=r.map((v,i)=>v*px+u[i]*py);
  const exploded=isExploded(view),cut=view!=="intact",shift=.27*(1-h),ez=.304-shift+(exploded?.26:0),bz=.533-shift+(exploded?.56:0);
  for(let depth=2;depth>=-2;depth-=increment){
   const [x,y,z]=base.map((v,i)=>v+n[i]*depth),a=Math.atan2(x/1.42,-y/1.04),shape=(1+.035*Math.cos(3*a)+.016*Math.sin(5*a)+.012*Math.cos(8*a)),notch=1-.14*Math.exp(-Math.pow(Math.sin((a-Math.PI)/2)/.25,2)),rad=Math.hypot(x/1.42,y/(1.04*notch))/shape;
   const wedge=cut&&Math.abs(a)<Math.PI*.32,az=Math.abs(z-.023*Math.cos(a)*rad-.009*Math.sin(4*a)*rad);
   if(!wedge&&rad<=1.08&&Math.abs(az-bz)<.19)return null;
   if(!wedge&&rad<1.025&&Math.abs(az-ez)<.041)return "ep";
   if(az<=.275*h&&rad<=.55)return "np";
   if(!wedge&&az<=.27*h&&rad<=1.055&&rad>=.53)return "af";
  }
  return null;
 }
 // Composite the exposed gel against a shaded inner wall before applying strain.
// Sample the same anatomical occlusion field as the tissue picker.
const gelCache=new Map();
function gelFrame(d){
 const view=d.view||"cutaway",m=MODES[view],g=m.grade||0;
 const angle=d.view?wrap(d.index/m.count*TAU+Math.PI,TAU)-Math.PI:0;
 if(!d.image||view==="intact"||Math.abs(angle+.314)>1.75)return d;
 const w=d.w||W,h=d.h||H,key=[d.view||"assembly",d.index,w].join("/");
 if(gelCache.has(key))return gelCache.get(key);
 const sheet=document.createElement("canvas");sheet.width=w;sheet.height=h;
 const c=sheet.getContext("2d"),s=w/W;
 c.drawImage(d.image,d.x,d.y,w,h,0,0,w,h);
 const f=d.view?(m.exploded?0:1):d.index/(ASSEMBLY_COUNT-1);
 const scale=5.1-1.2*f,k=w/scale,theta=angle+.1*Math.PI;
 const x0=Math.floor(w*.27),y0=Math.floor(h*.32);
 const im=c.getImageData(x0,y0,w-2*x0,h-2*y0),p=im.data;
 const mask=document.createElement("canvas");mask.width=im.width;mask.height=im.height;
 const mc=mask.getContext("2d"),step=7*s;
 for(let y=0;y<im.height;y+=step)for(let x=0;x<im.width;x+=step){
  const u=(x+x0+step/2)/w-.5,v=(y+y0+step/2)/h-.5;
  if(tissueAt(view,angle,.5+u*scale/m.scale,.5+v*scale/m.scale,.045)==="np")mc.fillRect(x,y,step,step);
 }
 mc.filter="blur("+3*s+"px)";mc.globalCompositeOperation="copy";mc.drawImage(mask,0,0);
 const a=mc.getImageData(0,0,im.width,im.height).data;
 const opacity=[.18,.26,.35,.45,.56][g];
 const original=g===4?p.slice():null;
 for(let i=0;i<p.length;i+=4){
  const x=i/4%im.width,y=Math.floor(i/4/im.width);
  let coverage=a[i+3]/255;
  if(g>=3&&coverage>.1&&p[i]-p[i+1]>45&&p[i+1]-p[i+2]>19&&Math.abs(x+x0-w/2)<k*.8&&Math.abs(y+y0-h/2)<k*.44)coverage=1;
  if(!coverage)continue;
  const depth=(y+y0-h/2)/k,light=1+.26*Math.tanh((depth-.13)*12);
  const wall=[119+g*10,164-g*2,164-g*6];
  // Remove small pre-rendered cell bodies from the final fibrotic stage.
  if(original&&coverage>.06&&(p[i+1]-p[i+2]<32||p[i]-p[i+1]<59)){
   let r=0,b=0,t=0,n=0;
   for(let j=-10;j<=10;j+=4)for(let l=-10;l<=10;l+=4){
    const q=i+4*(Math.round(j*s)*im.width+Math.round(l*s));
    if(original[q]-original[q+1]>36&&original[q+1]-original[q+2]>12){
     r+=original[q];t+=original[q+1];b+=original[q+2];n++;
    }
   }
   if(n>5){const mix=clamp(Math.max(32-p[i+1]+p[i+2],59-p[i]+p[i+1])/15,0,1);p[i]+=mix*(r/n-p[i]);p[i+1]+=mix*(t/n-p[i+1]);p[i+2]+=mix*(b/n-p[i+2]);coverage=Math.max(coverage,mix*clamp((n-6)/12,0,1))}
  }
  for(let j=0;j<3;j++){
   const inner=g<2?128+(p[i+j]-110)*1.42+[0,13,16][j]:wall[j]*light+.34*(p[i+j]-[162,116,85][j]);
   p[i+j]+=coverage*(1-opacity)*(inner-p[i+j]);
  }
 }
 c.putImageData(im,x0,y0);
 // Fixed 3D locations keep the surviving cells registered during rotation.
 const cells=[[-.35,-.29,.10],[.15,-.4,-.08],[.37,-.23,.09],[-.12,-.45,-.11],[.01,-.21,.14],[-.46,-.16,-.09]];
 const others=[[-.39,-.22,-.11],[.31,-.27,-.1],[-.17,-.3,.03],[.02,-.24,-.12],[.34,-.22,.1],[-.06,-.4,.14],[.15,-.25,.11],[-.18,-.45,-.08],[.49,-.16,.01],[-.47,-.21,.02]];
 const greenCount=[6,2,0,0,0][g];
 const visible=cells.slice(0,greenCount).concat(g===1?others:[]);
 for(const [index,[x,y,z]] of visible.entries()){
  const green=index<greenCount;
  const X=w/2+k*(x*Math.cos(theta)+y*Math.sin(theta)),Y=h/2+k*(.384*(x*Math.sin(theta)-y*Math.cos(theta))-.923*z);
  const i=4*((Math.round(Y)-y0)*im.width+Math.round(X)-x0);
  if(!(a[i+3]>160)||p[i]>p[i+1]+19)continue;
  const r=k*(green?.031:.025),fill=c.createRadialGradient(X-r*.33,Y-r*.4,0,X,Y,r);
  if(!green){fill.addColorStop(0,"#c8b7de");fill.addColorStop(.65,"#826e9cba");fill.addColorStop(1,"#49446744")}else{
  fill.addColorStop(0,"#d4ffc1");fill.addColorStop(.45,"#50db78");fill.addColorStop(.84,"#109652");fill.addColorStop(1,"#13604666");}
  c.fillStyle=fill;c.beginPath();c.arc(X,Y,r,0,TAU);c.fill();
 }
 const result={...d,image:sheet,x:0,y:0};
 if(gelCache.size>=6)gelCache.delete(gelCache.keys().next().value);
 gelCache.set(key,result);return result;
}
const LABELS={np:[.22,.17],af:[.78,.24],ep:[.73,.78]};
 function leaderGeometry(p,rect,width,height,part){
  const a=LABELS[part],x=clamp((rect.x+p.x*rect.w),8,width-8),y=clamp((rect.y+p.y*rect.h),8,height-8),lx=a[0]*width,ly=a[1]*height;
  return {x,y,lx,ly,length:Math.hypot(lx-x,ly-y),angle:Math.atan2(ly-y,lx-x)};
 }
// Gentle projected deformation of the rendered anatomy, not a finite-element model.
// Translate the vertebral blocks toward one another, concentrate axial strain
// across the disc band and expand the annulus radially during loading.
function anatomyStrain(t){const u=clamp(((t%12)-1)/10,0,1);return Math.sin(Math.PI*u)**2}
function anatomyDeform(view,strain,x,y){
 if(isExploded(view)||!strain)return {x,y};
 const grade=MODES[view]?.grade||0,a=strain*(1-.42*grade/4),center=.52,band=.145-.035*grade/4;
 const z=(y-center)/band,bulge=Math.exp(-z*z*1.85);
 return {x:.5+(x-.5)*(1+.085*a*bulge),y:y-.021*a*Math.tanh(z*1.65)};
}
function anatomyUndeform(view,strain,x,y){
 let low=-.1,high=1.1;
 for(let i=0;i<24;i++){const mid=(low+high)/2;if(anatomyDeform(view,strain,.5,mid).y<y)low=mid;else high=mid}
 const sy=(low+high)/2,scale=(anatomyDeform(view,strain,1,sy).x-.5)*2;
 return {x:.5+(x-.5)/scale,y:sy};
}
function anatomyBands(view,strain,rect,sw,sh){
 const strips=Math.max(72,Math.min(220,Math.round(rect.h/3))),bands=[];
 for(let i=0;i<strips;i++){
  const y=i/strips,next=(i+1)/strips,top=anatomyDeform(view,strain,0,y),bottom=anatomyDeform(view,strain,1,next);
  const left=anatomyDeform(view,strain,0,(y+next)/2),right=anatomyDeform(view,strain,1,(y+next)/2);
  const dx=Math.round(rect.x+left.x*rect.w),ex=Math.round(rect.x+right.x*rect.w),dy=Math.round(rect.y+top.y*rect.h),ey=Math.round(rect.y+bottom.y*rect.h);
  // Integer destination boundaries tile exactly, without subpixel gaps or alpha overlap.
  if(ey>dy&&ex>dx)bands.push({srcY:sh*y,srcH:sh/strips,x:dx,y:dy,w:ex-dx,h:ey-dy});
 }
 return bands;
}
function init(){
 const panel=document.querySelector(".disc-experience");if(!panel)return;
 const stage=panel.querySelector("#disc-stage"),canvas=panel.querySelector("#disc-canvas"),ctx=canvas.getContext("2d"),hint=panel.querySelector("#disc-hint"),viewLabel=panel.querySelector("#disc-view-label");
 const parts=[...panel.querySelectorAll("[data-disc-part]")],views=[...panel.querySelectorAll("[data-disc-view]")],spinButton=panel.querySelector("#disc-spin");
 const reduced=root.matchMedia("(prefers-reduced-motion: reduce)").matches;
 const loadButton=panel.querySelector("#disc-load"),loadPhase=panel.querySelector("#disc-load-phase");
 const state={loading:!reduced,loadTime:0,strain:0,view:reduced?"cutaway":"exploded",part:"np",angle:0,zoom:1,spin:false,selected:false,phase:0};
 let pendingView=null,preferExploded=false,requestedGrade=0;
 let intro=reduced?"done":"waiting",introAssets=false,introVisible=false,introElapsed=0,booting=false;
 const atlases=new Map(),details=new Map();let active=false,ready=false,failed=false,frame=0,last=0,drag=null,dirty=true,requestedView=0,currentFrameKey="",fadeStart=0,fadeFrom=null,lastDraw=null;
 function path(v,g){return MODES[v]?.grade?"assets/home/disc-model-idd/"+(isExploded(v)?"exploded-":"turntable-")+MODES[v].grade+"-"+g+".webp":"assets/home/disc-model-vascular/"+v+"-"+g+".webp"}
 function load(v,g){
  const key=v+":"+g;if(atlases.has(key))return atlases.get(key);
  const item={image:null,promise:null};item.promise=new Promise((resolve,reject)=>{const im=new Image();im.decoding="async";im.onload=()=>{item.image=im;resolve(im);request()};im.onerror=()=>{atlases.delete(key);reject(Error("Unable to load anatomical frame"))};im.src=path(v,g)});
  // Every caller handles failures (including background prefetch).
  atlases.set(key,item);return item;
 }
 function wantDetail(){return canvas.clientWidth*Math.min(root.devicePixelRatio||1,3)*state.zoom>W}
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
  views.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.discView===(isExploded(view)?"exploded":MODES[view].grade?"cutaway":view))));viewLabel.textContent=MODES[view].label
 }
 function finishIntro(){
  if(intro==="done")return;
  intro="done";state.view="cutaway";state.angle=0;state.phase=0;state.selected=false;
  currentFrameKey="";lastDraw=null;fadeFrom=null;
  displayState("cutaway");hint.textContent="Drag to rotate · Click a tissue to zoom in";
  for(const key of atlases.keys())if(key.startsWith("assemble:"))atlases.delete(key);
  if(ready){request();prefetch("cutaway");prefetchDetail("cutaway")}
 }
 function selection(p,focus=true){
  if(focus)finishIntro();
  if(!PARTS[p])return;state.part=p;const d=PARTS[p];
  parts.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.discPart===p)));
  panel.querySelector("#disc-part-title").textContent=d.title;panel.querySelector("#disc-part-description").textContent=d.desc;
  if(focus){state.selected=true;if(state.view==="intact")changeView("cutaway",true);request()}
 }
 function changeView(v,focus=false,preserve=false){
  if(!MODES[v])return;finishIntro();preferExploded=isExploded(v);requestedGrade=MODES[v].grade||0;if(!ready){pendingView={v,focus,preserve};return}const id=++requestedView;if(!preserve)stop();state.selected=focus;hint.textContent="Loading "+MODES[v].label.toLowerCase()+"…";
  const angle=preserve?state.angle:0;
  // Commit the new severity only once its current view is decoded.
  load(v,atlasFrame(v,angle).group).promise.then(()=>{
   if(id!==requestedView)return;
   state.view=v;state.angle=angle;if(!preserve)state.phase=0;
   if(v==="intact"&&state.part==="np")selection("af",false);
   displayState(v);hint.textContent="Drag to rotate · Hover over a tissue · Click a tissue to zoom in";
   stage.dataset.discGrade=String(MODES[v].grade||0);
   for(const key of atlases.keys())if(!key.startsWith(v+":")&&key!=="cutaway:0")atlases.delete(key);
   for(const key of details.keys())if(!key.startsWith(v+":"))details.delete(key);detailPrefetchView=null;request();prefetch(v);prefetchDetail(v);
   panel.dispatchEvent?.(new CustomEvent("disc:grade-ready",{detail:{grade:MODES[v].grade||0}}));
  }).catch(()=>{if(id===requestedView){hint.textContent="Unable to load this view · Try again";panel.dispatchEvent?.(new CustomEvent("disc:grade-ready",{detail:{grade:MODES[state.view].grade||0}}))}});
 }
 function resize(){const r=Math.min(root.devicePixelRatio||1,3),w=Math.max(1,Math.round(canvas.clientWidth*r)),h=Math.max(1,Math.round(canvas.clientHeight*r));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high"}}
 function frameRect(){
  const factor=Math.min(canvas.width/W,canvas.height/H)*state.zoom;
  return{x:(canvas.width-W*factor)/2,y:(canvas.height-H*factor)/2,w:W*factor,h:H*factor}
 }
 function drawFrame(desc,alpha,rect){
  if(!desc)return;desc=gelFrame(desc);ctx.globalAlpha=alpha;
  const sw=desc.w||W,sh=desc.h||H,strain=desc.view?state.strain:0;
  if(!strain||isExploded(desc.view))ctx.drawImage(desc.image,desc.x,desc.y,sw,sh,rect.x,rect.y,rect.w,rect.h);
  else{
   // Thin horizontal strips share a smooth strain field; tissue interiors,
   // including the rendered NP cells and AF lamellae, move with that field.
   for(const band of anatomyBands(desc.view,strain,rect,sw,sh))
    ctx.drawImage(desc.image,desc.x,desc.y+band.srcY,sw,band.srcH,band.x,band.y,band.w,band.h);
  }
  ctx.globalAlpha=1;
 }
 function drawAssembly(progress){
  resize();canvas.dataset.quality="base";const d=assemblyFrame(progress),rect=frameRect(),a=load("assemble",d.a.group),b=load("assemble",d.b.group);
  if(!a.image||!b.image){a.promise.catch(()=>{});b.promise.catch(()=>{});return}
  ctx.clearRect(0,0,canvas.width,canvas.height);
  drawFrame({...d.a,image:a.image},1-d.mix,rect);
  if(d.mix>0){ctx.globalCompositeOperation="lighter";drawFrame({...d.b,image:b.image},d.mix,rect);ctx.globalCompositeOperation="source-over"}
  positionCallouts(rect,0,(d.a.index+d.mix)/ (ASSEMBLY_COUNT-1));
 }
 function positionCallouts(rect,actualAngle,assembly=null,view=state.view){
  const w=canvas.clientWidth||canvas.width,h=canvas.clientHeight||canvas.height;
  if(!w||!h)return;
  const r={x:rect.x*w/canvas.width,y:rect.y*h/canvas.height,w:rect.w*w/canvas.width,h:rect.h*h/canvas.height};
  for(const button of parts){
   const host=button.parentElement;if(!host)continue;
   const part=button.dataset.discPart,p=calloutProjection(view,actualAngle,part,{assembly});
   const point=assembly===null?{...p,...anatomyDeform(view,state.strain,p.x,p.y)}:p;
   const g=leaderGeometry(point,r,w,h,part);
   host.style.setProperty("--anchor-x",g.x+"px");host.style.setProperty("--anchor-y",g.y+"px");
   host.style.setProperty("--label-x",g.lx+"px");host.style.setProperty("--label-y",g.ly+"px");
   host.style.setProperty("--leader-length",g.length+"px");host.style.setProperty("--leader-angle",g.angle+"rad");
   host.classList.toggle("disc-occluded",p.occluded);
  }
 }
 function draw(ts){
  resize();const d=atlasFrame(state.view,state.angle),item=load(state.view,d.group),detail=wantDetail()?loadDetail(state.view,d.index):null,rect=frameRect();
  const hd=Boolean(detail&&detail.image),key=state.view+":"+d.index+(hd?":hd":":base");
  if(!item.image&&!hd){item.promise.catch(()=>{});if(lastDraw){ctx.clearRect(0,0,canvas.width,canvas.height);drawFrame(lastDraw,1,rect);positionCallouts(rect,lastDraw.index/MODES[lastDraw.view].count*TAU,null,lastDraw.view)}return}
  // Always match the exact camera angle: replace the preview only after its detail frame loads.
  const desc=hd?{...detail,view:state.view}:{...d,image:item.image,view:state.view};
  if(key!==currentFrameKey){fadeFrom=lastDraw&&lastDraw.view===desc.view&&lastDraw.index!==desc.index?lastDraw:null;fadeStart=ts;currentFrameKey=key;lastDraw=desc}
  const t=reduced||drag||!state.spin?1:clamp((ts-fadeStart)/55,0,1);
  canvas.dataset.quality=hd?"detail":"base";
  ctx.clearRect(0,0,canvas.width,canvas.height);
  // Crossfade camera views for a short transition; manual dragging stays immediate.
  if(fadeFrom&&t<1){drawFrame(fadeFrom,1-t,rect);ctx.globalCompositeOperation="lighter";drawFrame(desc,t,rect);ctx.globalCompositeOperation="source-over"}else{drawFrame(desc,1,rect);fadeFrom=null}
  positionCallouts(rect,d.index/MODES[state.view].count*TAU);if(hoverEvent)hoverCanvas(hoverEvent);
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
  const loadActive=state.loading&&!isExploded(state.view)&&!stage.classList.contains?.("disc-tissue-open");
  if(loadActive){state.loadTime=(state.loadTime+dt)%12;state.strain=anatomyStrain(state.loadTime);dirty=true}
  if(loadPhase)loadPhase.textContent=isExploded(state.view)?"":!state.loading?"Loading paused":state.loadTime<1||state.loadTime>=11?"Resting":state.loadTime<6?"Gentle compression · AF tension":"Relaxation · NP rehydration";
  if(state.spin&&!drag){state.phase+=dt*.56;state.angle=.62*Math.sin(state.phase);state.selected=false;dirty=true}
  if(dirty||fadeFrom){draw(ts);dirty=false}
  if(state.spin||fadeFrom||loadActive)frame=root.requestAnimationFrame(tick);else last=0;
 }
 function zoom(n){finishIntro();stop();state.zoom=clamp(state.zoom*n,.72,1.55);request();prefetchDetail(state.view)}
 function reset(){finishIntro();state.loadTime=0;state.strain=0;state.angle=0;state.phase=0;state.zoom=1;state.selected=false;request()}
 function start(){
  if(ready||failed||booting)return;booting=true;
  if(!ctx){failed=true;hint.textContent="Static anatomical illustration";views.forEach(b=>b.disabled=true);return}
  function markReady(){
   ready=true;stage.classList.add("disc-ready");displayState(state.view);request();if(pendingView){const {v,focus,preserve}=pendingView;pendingView=null;changeView(v,focus,preserve)}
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
 // The extension owns the severity/micro views. Stop the original turntable underneath.
 panel.addEventListener?.("disc:pause",()=>{hideTooltip();finishIntro();stop();request()});
 panel.addEventListener?.("disc:grade",e=>changeView(gradeView(e.detail.grade,preferExploded),false,true));
 views.forEach(b=>b.addEventListener("click",()=>changeView(b.dataset.discView==="intact"?"intact":gradeView(requestedGrade,b.dataset.discView==="exploded"),false,false)));
 spinButton.addEventListener("click",()=>{finishIntro();state.spin=!state.spin;state.phase=0;state.selected=false;updateSpin();request()});updateSpin();
 panel.querySelector("#disc-zoom-in").addEventListener("click",()=>zoom(1.14));panel.querySelector("#disc-zoom-out").addEventListener("click",()=>zoom(1/1.14));panel.querySelector("#disc-reset").addEventListener("click",reset);
 const tooltip=panel.querySelector("#disc-tissue-tooltip");
 let hoverEvent=null;
 function hideTooltip(){hoverEvent=null;if(tooltip)tooltip.hidden=true}
 function showTooltip(part,x,y){
  if(!tooltip||!PARTS[part])return;
  const d=PARTS[part];panel.querySelector("#disc-part-title").textContent=d.title;panel.querySelector("#disc-part-description").textContent=d.desc;
  tooltip.hidden=false;const w=stage.clientWidth||canvas.clientWidth,h=stage.clientHeight||canvas.clientHeight;
  const tw=tooltip.offsetWidth||240,th=tooltip.offsetHeight||110;
  tooltip.style.left=clamp(x+14,8,Math.max(8,w-tw-8))+"px";tooltip.style.top=clamp(y+14,8,Math.max(8,h-th-8))+"px";
 }
 function hitAt(e){
  if(!ready||intro!=="done"||!lastDraw)return null;
  const b=canvas.getBoundingClientRect(),r=frameRect(),x=((e.clientX-b.left)/b.width*canvas.width-r.x)/r.w,y=((e.clientY-b.top)/b.height*canvas.height-r.y)/r.h;
  if(x<0||x>1||y<0||y>1)return null;
  const p=anatomyUndeform(lastDraw.view,state.strain,x,y);return tissueAt(lastDraw.view,lastDraw.index/MODES[lastDraw.view].count*TAU,p.x,p.y);
 }
 function hoverCanvas(e){hoverEvent=e;const part=hitAt(e);if(!part){if(tooltip)tooltip.hidden=true;return}const b=stage.getBoundingClientRect();showTooltip(part,e.clientX-b.left,e.clientY-b.top)}
 if(loadButton){
  function loadStatus(){loadButton.setAttribute("aria-pressed",String(state.loading));loadButton.setAttribute("aria-label",state.loading?"Pause disc loading":"Resume disc loading");loadButton.title=state.loading?"Pause disc loading":"Resume disc loading"}
  loadStatus();loadButton.addEventListener("click",()=>{state.loading=!state.loading;loadStatus();request()});
 }
 canvas.addEventListener("pointerleave",hideTooltip);
 for(const b of parts){
  const show=()=>{hoverEvent=null;if(!tooltip)return;const a=b.getBoundingClientRect(),r=stage.getBoundingClientRect();showTooltip(b.dataset.discPart,a.left-r.left,a.bottom-r.top)};
  b.addEventListener("pointerenter",show);b.addEventListener("pointerleave",hideTooltip);b.addEventListener("focus",show);b.addEventListener("blur",hideTooltip);
  b.addEventListener("click",()=>{selection(b.dataset.discPart);hideTooltip()});
 }
 function turn(sign){finishIntro();hideTooltip();stop();state.angle+=sign*TAU/MODES[state.view].count;request()}
 panel.querySelector("#disc-turn-left")?.addEventListener("click",()=>turn(-1));
 panel.querySelector("#disc-turn-right")?.addEventListener("click",()=>turn(1));
 canvas.addEventListener("pointerdown",e=>{hideTooltip();if(e.button!==0)return;finishIntro();drag={id:e.pointerId,x:e.clientX,startX:e.clientX,startY:e.clientY};stop();state.selected=false;canvas.setPointerCapture(e.pointerId);request()});
 canvas.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId){if(e.pointerType!=="touch")hoverCanvas(e);return;}state.angle+=(e.clientX-drag.x)*.011;drag.x=e.clientX;request()});
 function end(e){
  if(!drag||drag.id!==e.pointerId)return;
  const click=e.type==="pointerup"&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<7;
  drag=null;
  if(click&&ready&&state.view!=="intact"){
   const part=hitAt(e);if(part){
    selection(part);panel.dispatchEvent(new CustomEvent("disc:micro",{detail:{part}}));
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
 if("ResizeObserver" in root)new ResizeObserver(()=>{request();if(ready&&lastDraw){resize();positionCallouts(frameRect(),lastDraw.index/MODES[lastDraw.view].count*TAU,null,lastDraw.view)}}).observe(stage);else root.addEventListener("resize",request)
}
if(typeof module==="object"&&module.exports)module.exports={MODES,PARTS,atlasFrame,projection,wrap,assemblyFrame,ASSEMBLY_COUNT,detailFrame,DETAIL_FRAMES,calloutProjection,leaderGeometry,tissueAt,anatomyStrain,anatomyDeform,anatomyUndeform,isExploded,gradeView,anatomyBands};
if(typeof document!=="undefined")init();
})(typeof window==="undefined"?globalThis:window);

