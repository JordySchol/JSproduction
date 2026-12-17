/* Conceptual IDD renders and 3D-rendered tissue magnification. No dependencies. */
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

// Camera-projected coordinates exported by scripts/render_disc_micro.py.
const MICRO_GEOMETRY = {"np":{"labels":{"tie2":[201.9,264.02],"pcm":[567.34,308.63],"collagen":[169.88,312.59],"aggrecan":[445.32,440.45]},"flows":{"matrix":[[[256.24,286.14],[299.29,290.1],[333.73,288.23]],[[214.4,263.75],[222.92,248.44],[229.98,230.71]],[[152.92,276.64],[109.87,272.68],[75.43,264.47]],[[194.76,299.03],[186.24,314.34],[179.18,321.98]],[[447.13,239.12],[490.18,243.08],[524.62,241.21]],[[417.49,223.26],[426.01,207.95],[433.07,190.22]],[[373.94,232.39],[330.89,228.43],[296.45,220.22]],[[403.58,248.25],[395.06,263.56],[388.0,271.21]],[[603.36,322.98],[646.41,326.94],[680.85,325.06]],[[561.51,300.59],[570.04,285.28],[577.1,267.55]],[[500.04,313.48],[456.99,309.52],[422.55,301.31]],[[541.88,335.87],[533.36,351.18],[526.3,358.82]]],"signal":[[[256.24,288.56],[298.21,284.56],[339.11,280.66]],[[216.27,262.81],[225.76,237.89],[235.02,213.6]],[[152.92,279.06],[110.95,267.34],[70.05,255.91]],[[192.89,304.81],[183.4,314.0],[174.14,322.97]],[[447.13,244.36],[489.1,240.36],[530.0,236.46]],[[418.81,226.12],[428.31,201.2],[437.56,176.92]],[[373.94,237.63],[331.97,225.91],[291.07,214.49]],[[402.25,255.87],[392.76,265.07],[383.51,274.03]],[[603.36,325.4],[645.33,321.4],[686.23,317.49]],[[563.39,299.65],[572.88,274.73],[582.13,250.44]],[[500.04,315.9],[458.06,304.17],[417.17,292.75]],[[540.01,341.65],[530.51,350.84],[521.26,359.8]]]}},"af":{"labels":{"fibers":[291.75,200.72],"cells":[202.08,400.36],"lamella":[603.86,312.28],"bridges":[582.25,357.71]},"flows":{"matrix":[[[173.76,404.78],[222.8,399.86],[258.56,396.28]],[[323.23,426.6],[372.27,421.68],[408.03,418.09]],[[472.7,448.41],[521.74,443.5],[557.49,439.91]],[[201.68,343.97],[235.48,360.97],[260.13,373.38]],[[351.14,365.78],[384.95,382.79],[409.6,395.19]],[[500.61,387.6],[534.42,404.61],[559.07,417.01]],[[229.59,283.15],[278.62,278.23],[314.38,274.65]],[[379.05,304.97],[428.09,300.05],[463.85,296.47]],[[528.52,326.78],[577.56,321.87],[613.32,318.28]],[[257.5,222.34],[291.3,239.34],[315.95,251.75]],[[406.97,244.15],[440.77,261.16],[465.42,273.56]],[[556.43,265.97],[590.24,282.98],[614.89,295.38]]],"signal":[[[173.76,404.78],[168.85,394.48],[162.81,381.83]],[[323.23,426.6],[318.32,416.29],[312.28,403.65]],[[472.7,448.41],[467.79,438.11],[461.75,425.47]],[[201.68,343.97],[218.68,336.86],[239.55,328.15]],[[351.14,365.78],[368.15,358.68],[389.02,349.96]],[[500.61,387.6],[517.62,380.5],[538.49,371.78]],[[229.59,283.15],[224.67,272.85],[218.64,260.2]],[[379.05,304.97],[374.14,294.66],[368.11,282.02]],[[528.52,326.78],[523.61,316.48],[517.57,303.84]],[[257.5,222.34],[274.5,215.23],[295.37,206.52]],[[406.97,244.15],[423.97,237.05],[444.84,228.33]],[[556.43,265.97],[573.44,258.87],[594.31,250.15]]]}},"ep":{"labels":{"np":[556.99,193.37],"cep":[586.13,287.37],"bone":[627.1,414.48],"capillary":[263.24,308.98]},"flows":{"blood":[[[138.96,463.0],[135.73,393.2],[142.2,344.25],[149.14,307.64],[164.24,301.99],[179.34,310.27],[183.19,352.79],[188.58,413.07],[192.89,465.79]],[[246.83,468.57],[243.59,398.77],[250.06,349.82],[257.0,313.21],[272.1,307.56],[287.2,315.84],[291.05,358.37],[296.44,418.64],[300.76,471.36]],[[354.69,474.15],[351.45,404.34],[357.92,355.39],[364.86,318.79],[379.96,313.14],[395.06,321.42],[398.91,363.94],[404.31,424.21],[408.62,476.93]],[[462.55,479.72],[459.32,409.91],[465.79,360.97],[472.72,324.36],[487.83,318.71],[502.93,326.99],[506.77,369.51],[512.17,429.79],[516.48,482.5]],[[570.41,485.29],[567.18,415.49],[573.65,366.54],[580.59,329.93],[595.69,324.28],[610.79,332.56],[614.64,375.08],[620.03,435.36],[624.35,488.08]]],"nutrient":[[[144.27,302.32],[149.58,279.84],[139.41,250.93],[156.43,188.87]],[[159.37,303.1],[164.68,280.62],[154.51,251.71],[171.53,189.65]],[[174.47,303.88],[179.78,281.4],[169.61,252.49],[186.63,190.43]],[[252.13,307.89],[257.44,285.41],[247.27,256.5],[264.29,194.44]],[[267.24,308.67],[272.54,286.19],[262.37,257.28],[279.4,195.22]],[[282.34,309.45],[287.64,286.97],[277.47,258.06],[294.5,196.0]],[[360.0,313.46],[365.3,290.98],[355.13,262.07],[372.16,200.01]],[[375.1,314.24],[380.41,291.76],[370.23,262.85],[387.26,200.79]],[[390.2,315.02],[395.51,292.54],[385.33,263.63],[402.36,201.57]],[[467.86,319.03],[473.17,296.55],[462.99,267.64],[480.02,205.58]],[[482.96,319.81],[488.27,297.33],[478.1,268.42],[495.12,206.36]],[[498.06,320.59],[503.37,298.11],[493.2,269.2],[510.22,207.14]],[[575.72,324.61],[581.03,302.13],[570.86,273.22],[587.88,211.16]],[[590.82,325.39],[596.13,302.91],[585.96,274.0],[602.98,211.94]],[[605.92,326.17],[611.23,303.69],[601.06,274.78],[618.08,212.72]]],"waste":[[[169.14,197.29],[159.9,249.84],[164.68,282.76],[153.75,302.54]],[[184.24,198.07],[175.0,250.62],[179.78,283.54],[168.85,303.32]],[[199.34,198.85],[190.1,251.4],[194.88,284.32],[183.95,304.1]],[[277.01,202.86],[267.76,255.41],[272.54,288.33],[261.61,308.11]],[[292.11,203.64],[282.86,256.19],[287.64,289.11],[276.71,308.89]],[[307.21,204.43],[297.96,256.97],[302.74,289.89],[291.81,309.67]],[[384.87,208.44],[375.63,260.99],[380.41,293.91],[369.47,313.69]],[[399.97,209.22],[390.73,261.77],[395.51,294.69],[384.57,314.47]],[[415.07,210.0],[405.83,262.55],[410.61,295.47],[399.67,315.25]],[[492.73,214.01],[483.49,266.56],[488.27,299.48],[477.33,319.26]],[[507.83,214.79],[498.59,267.34],[503.37,300.26],[492.44,320.04]],[[522.93,215.57],[513.69,268.12],[518.47,301.04],[507.54,320.82]],[[600.59,219.58],[591.35,272.13],[596.13,305.05],[585.2,324.83]],[[615.69,220.36],[606.45,272.91],[611.23,305.83],[600.3,325.61]],[[630.79,221.14],[621.55,273.69],[626.33,306.61],[615.4,326.39]]]}}};
const TISSUES={
 np:{title:"Nucleus pulposus",alt:"Rounded NP cells within translucent hydrated matrix, with a Tie2-positive cell, pericellular matrix, type II collagen and proteoglycans",labels:{tie2:["Tie2+ progenitor",24,100,"#8ef8b4"],pcm:["Pericellular matrix",592,120,"#9ae6cc"],collagen:["Type II collagen",22,479,"#a1d7e9"],aggrecan:["Proteoglycans",593,498,"#f4d39b"]}},
 af:{title:"Annulus fibrosus",alt:"Alternating angle-ply collagen lamellae with elongated annulus cells between fibers and interlamellar bridges",labels:{fibers:["Aligned collagen",25,106,"#f2cd9b"],cells:["Flattened AF cells",23,505,"#e3abdf"],lamella:["Alternating lamellae",579,119,"#f2cd9b"],bridges:["Interlamellar bridges",572,505,"#a1e6d6"]}},
 ep:{title:"Cartilaginous endplate",alt:"NP above avascular cartilage with chondrocytes, vertebral trabecular bone underneath and terminal blood capillaries below cartilage",labels:{np:["Nucleus pulposus",582,98,"#b6e3e4"],cep:["Avascular cartilage",580,244,"#8fecd8"],bone:["Trabecular bone",588,508,"#f0d9ba"],capillary:["Terminal capillaries",23,492,"#ff9a92"]}}
};
const microPath=part=>"assets/home/disc-micro-3d/"+part+".webp";
const FLOW={matrix:["#ffdb9a",.11,2.4],signal:["#9af5cd",.17,2.9],blood:["#ffac93",.23,2.3],nutrient:["#89f9e0",.16,2.6],waste:["#ffd08a",.12,2.2]};
function paint3D(ctx,t,part,image){
 ctx.clearRect(0,0,800,600);
 const bg=ctx.createRadialGradient(400,295,50,400,295,480);bg.addColorStop(0,"#19333c");bg.addColorStop(.7,"#10212d");bg.addColorStop(1,"#0a142000");ctx.fillStyle=bg;ctx.fillRect(0,0,800,600);
 if(!image)return;
 ctx.drawImage(image,0,0,800,600);
 const {flows,labels}=MICRO_GEOMETRY[part];
 for(const [kind,paths] of Object.entries(flows)){
  const [color,speed,radius]=FLOW[kind];
  paths.forEach((path,i)=>{
   for(let j=0;j<(kind==="blood"?4:3);j++){
    const u=(t*speed+i*.173+j/(kind==="blood"?4:3))%1,pos=u*(path.length-1),k=Math.min(path.length-2,Math.floor(pos)),f=pos-k;
    const jitter=kind==="blood"?0:Math.sin(t*2+i*2+j)*2;
    const x=path[k][0]+(path[k+1][0]-path[k][0])*f+jitter,y=path[k][1]+(path[k+1][1]-path[k][1])*f;
    ctx.globalAlpha=kind==="blood"?.85:Math.min(1,u*7,(1-u)*7)*.92;
    const glow=ctx.createRadialGradient(x-.6,y-.6,.3,x,y,radius*2.4);glow.addColorStop(0,"#fff9e9");glow.addColorStop(.35,color);glow.addColorStop(1,color+"00");ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,radius*2.4,0,TAU);ctx.fill();
   }
  });
 }
 ctx.globalAlpha=1;ctx.font="600 13px system-ui, sans-serif";ctx.textBaseline="middle";
 for(const [key,[name,x,y,color]] of Object.entries(TISSUES[part].labels)){
  const [ax,ay]=labels[key],width=Math.min(212,name.length*7.1+22),end=x>400?x:x+width;
  ctx.strokeStyle=color+"bf";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(end,y);ctx.stroke();
  ctx.fillStyle="#0a1b27";ctx.beginPath();ctx.arc(ax,ay,4.5,0,TAU);ctx.fill();ctx.strokeStyle=color;ctx.stroke();
  ctx.fillStyle="#0c1e2aee";ctx.fillRect(x,y-13,width,26);ctx.strokeStyle=color+"77";ctx.strokeRect(x,y-13,width,26);ctx.fillStyle=color;ctx.fillText(name,x+10,y);
 }
}

function init(){
 const panel=document.querySelector(".disc-experience"),el=id=>document.getElementById(id);
 if(!panel||!el("disc-tissue-layer"))return;
 const stage=el("disc-stage"),layer=el("disc-tissue-layer"),micro=el("disc-micro-canvas"),ctx=micro.getContext("2d"),slider=el("disc-idd-slider"),back=el("disc-tissue-back"),pause=el("disc-micro-pause"),status=el("disc-tissue-status"),title=el("disc-tissue-title"),legend=el("disc-micro-legend");
 const reduced=root.matchMedia("(prefers-reduced-motion: reduce)").matches;
 let mode="",visible=true,playing=!reduced,frame=0,elapsed=0,last=0,activePart="np",image=null,generation=0,failed=false;
 const cache={};
 function stop(){if(frame)root.cancelAnimationFrame(frame);frame=0;last=0}
 function updatePause(){pause.textContent=playing?"Pause animation":"Play animation";pause.setAttribute("aria-pressed",String(!playing))}
 function render(ts){frame=0;if(mode!=="micro"||!ctx)return;const d=Math.min(root.devicePixelRatio||1,2),w=Math.max(1,Math.round(micro.clientWidth*d)),h=Math.max(1,Math.round(micro.clientHeight*d));
  if(micro.width!==w||micro.height!==h){micro.width=w;micro.height=h}
  if(playing&&last)elapsed+=Math.max(0,Math.min(.05,(ts-last)/1000));
  last=ts;ctx.setTransform(w/800,0,0,h/600,0,0);if(failed&&activePart==="np")drawMicro(ctx,elapsed);else paint3D(ctx,elapsed,activePart,image);
  if(playing&&visible&&(image||(failed&&activePart==="np")))frame=root.requestAnimationFrame(render);
 }
 function show(next){stop();generation++;mode=next;layer.hidden=!mode;stage.classList.toggle("disc-tissue-open",!!mode);
  stage.dataset.discMode=mode;panel.querySelectorAll(".disc-view-tools button").forEach(b=>{b.disabled=!!mode});legend.hidden=mode!=="micro";micro.hidden=mode!=="micro";pause.hidden=mode!=="micro";status.textContent="";
  if(mode)panel.dispatchEvent(new CustomEvent("disc:pause"));
 }
 function updateGrade(n){const [name,desc]=GRADES[n];el("disc-idd-grade").textContent=name;slider.setAttribute("aria-valuetext",name);el("disc-idd-description").textContent=desc;}
 function severity(){const n=Number(slider.value);if(mode)show("");updateGrade(n);panel.dispatchEvent(new CustomEvent("disc:grade",{detail:{grade:n}}))}
 function openMicro(part){
  if(!ctx||!TISSUES[part])return;
  show("micro");activePart=part;elapsed=0;failed=false;image=cache[part]||null;
  title.textContent=TISSUES[part].title+" · healthy microenvironment";
  micro.setAttribute("aria-label",TISSUES[part].alt);
  panel.querySelectorAll("[data-micro-legend]").forEach(b=>{b.hidden=b.dataset.microLegend!==part});
  updatePause();const token=generation;
  if(image){render(performance.now());return}
  status.textContent="Loading tissue close-up…";render(performance.now());
  const img=new Image();
  img.onload=()=>{cache[part]=img;if(token!==generation)return;image=img;status.textContent="";stop();render(performance.now())};
  img.onerror=()=>{if(token!==generation)return;failed=true;status.textContent=part==="np"?"3D render unavailable; showing schematic.":"Tissue render unavailable. Return to anatomy and try again.";stop();render(performance.now())};
  img.src=microPath(part);
 }
 function backToAnatomy(){show("");panel.querySelector('[data-disc-part="'+activePart+'"]').focus()}
 slider.addEventListener("input",severity);updateGrade(Number(slider.value));
 panel.addEventListener("disc:grade-ready",e=>{slider.value=String(e.detail.grade);updateGrade(e.detail.grade)});
 back.addEventListener("click",backToAnatomy);
 pause.addEventListener("click",()=>{playing=!playing;stop();updatePause();render(performance.now())});
 panel.addEventListener("disc:micro",e=>openMicro(e.detail?.part||"np"));
 panel.querySelectorAll("[data-disc-part]").forEach(b=>b.addEventListener("click",()=>{openMicro(b.dataset.discPart)}));
 panel.querySelectorAll("[data-disc-view]").forEach(b=>b.addEventListener("click",()=>{if(mode)show("")}));
 panel.addEventListener("keydown",e=>{if(e.key==="Escape"&&mode)backToAnatomy()});
 if("IntersectionObserver" in root)new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(!visible)stop();else if(mode==="micro"&&!frame)render(performance.now())}).observe(stage);
 if("ResizeObserver" in root)new ResizeObserver(()=>{if(mode==="micro"&&!frame)render(performance.now())}).observe(stage);
}
if(typeof module==="object"&&module.exports)module.exports={GRADES,gradePath,scene,drawMicro,TISSUES,MICRO_GEOMETRY,microPath,paint3D};
if(typeof document!=="undefined")init();
})(typeof window==="undefined"?globalThis:window);
