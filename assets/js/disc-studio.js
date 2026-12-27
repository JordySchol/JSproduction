/* Original teaching sections, qualitative load overlays and matched comparisons.
 * Section coordinates, staining intensity and load amplitudes are schematic. */
(function(root){
"use strict";
const names=["Healthy","Mild","Moderate","Severe","Advanced"],clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),tau=Math.PI*2;
const colors={np:"#62d7e1",af:"#ffb86d",ep:"#c4a9fd"};
const legends={
 mechanics:[["NP · pressure",colors.np],["AF · tension",colors.af],["CEP · load transfer",colors.ep]],
 biology:[["NP · matrix/cells","#62d7e1"],["AF · matrix architecture","#ffb86d"],["CEP · exchange","#87eab5"]],
 slice:[["NP","#67d6ce"],["AF","#c9a17b"],["Cartilage","#8ed0b6"],["Bone","#d4c4a6"]],
 mri:[["Higher illustrative signal","#e8eef5"],["Lower illustrative signal","#56616d"]],
 histology:[["PG-rich matrix (SafO-inspired)","#e26a59"],["Collagen/bone (green counterstain)","#7cad95"]],
 compare:[]
};
const notes={
 mechanics:["Qualitative load distribution","Color follows the principal mechanical role of each tissue and varies with the loading cycle. Colors are categorical, not calibrated stress, strain or strength. Highlighting follows visible tissue in assembled views. Degeneration may redistribute load from NP toward the AF."],
 biology:["Cellular and matrix biology","Region highlights identify matrix maintenance, lamellar architecture and endplate exchange. Select a tissue for its animated cellular close-up; particle counts and colors are illustrative."],
 slice:["Interactive sectional anatomy","Move the plane through a simplified anatomical volume. Axial section runs from inferior to superior; sagittal section from left to right. Geometry is representative, not a patient-specific reconstruction."],
 mri:["T2-inspired sagittal section","Hydrated NP is typically brighter on T2-weighted MRI. With degeneration, signal, NP/AF distinction and disc height may diminish. Synthetic anatomy and contrast only, not an MRI, quantitative T2 map or Pfirrmann grade."],
 histology:["Safranin O / fast green inspired matrix map","Red-orange illustrates proteoglycan-rich matrix; green illustrates collagen-rich regions. Colors are conceptual, not a real stained section, measured concentration or histological grade. Select NP, AF or CEP for a schematic tissue field."],
 compare:["Matched anatomical comparison","Left: healthy reference. Right: the selected severity. Identical viewing orientation and a synchronized illustrative loading cycle. Choose the same tissue at either scale; select a different severity on the main slider. The single-tissue view shows detailed crimp and biological flow."]
};
function comparisonPath(part,g){return part==="disc"?"assets/home/disc-model-motion-detail/"+(g?"idd"+g:"cutaway")+"-0.webp":"assets/home/disc-micro-edu/"+part+"-"+g+".webp"}
function phase(t){const u=clamp((t%10-1)/8,0,1);return Math.sin(Math.PI*u)**2}
function phaseLabel(t){const p=t%10;return p<1||p>=9?"Relaxed":p<5?"Loading":"Recovery"}
function blend(a,b,t){return a.map((v,i)=>Math.round(v+(b[i]-v)*t))}
function rgb(v){return "rgb("+v.join(",")+")"}
function dimensions(grade,depth,plane){const d=clamp(grade,0,4)/4,z=clamp(depth,-1,1);return {d,z,height:1-.37*d,outer:plane==="sagittal"?Math.sqrt(Math.max(0,1-z*z*.94)):1-.035*Math.abs(z),core:plane==="sagittal"?Math.sqrt(Math.max(0,1-(z/.64)**2)):Math.sqrt(Math.max(.35,1-.42*z*z)),cartilage:plane==="axial"&&Math.abs(z)>.90}}
function contour(ctx,cx,cy,rx,ry,grade,shift=0){ctx.beginPath();for(let i=0;i<=72;i++){const a=i*tau/72,notch=1-.12*Math.exp(-((Math.sin((a-Math.PI/2)/2)/.26)**2)),irreg=1+.022*Math.cos(3*a+shift)+.013*Math.sin(5*a+shift)+grade*.009*Math.cos(9*a+shift),x=cx+rx*Math.cos(a)*irreg,y=cy+ry*Math.sin(a)*notch*irreg;i?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.closePath()}
function rounded(ctx,x,y,w,h,r=12){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,Math.min(r,h/2,w/2));else ctx.rect(x,y,w,h)}
function text(ctx,value,x,y,size=13,color="#d7ebe9",align="left",weight=500){ctx.font=weight+" "+size+"px system-ui,sans-serif";ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillText(value,x,y)}
function glow(ctx,x,y,r,c,alpha){if(!Number.isFinite(x)||!Number.isFinite(y)||r<1)return;let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(.42,c+"a0");g.addColorStop(1,c+"00");ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore()}
function mapOverlay(ctx,regions,strain,mode,grade=0){if(mode!=="mechanics"&&mode!=="biology")return;ctx.save();ctx.globalCompositeOperation="source-atop";
 for(const [part,x,y,r] of regions){const c=mode==="biology"&&part==="ep"?"#87eab5":colors[part],shift=part==="np"?1-.28*grade/4:part==="af"? .78+.22*grade/4:.68;glow(ctx,x,y,r,c,mode==="mechanics"?(0.10+.34*strain)*shift:.21)}
 ctx.restore();
}
function stainField(ctx,grade,part,labels){
 const d=grade/4,pg=rgb(blend([199,79,66],[103,145,108],d)),green="#779e81",rng=(()=>{let n=grade*251+part.charCodeAt(0)*313;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)})();
 const cell=(x,y,rx,ry,angle=0)=>{ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.beginPath();ctx.ellipse(0,0,rx+2,ry+2,0,0,tau);ctx.fillStyle="#e6b4a98d";ctx.fill();ctx.beginPath();ctx.ellipse(0,0,rx*.78,ry*.75,0,0,tau);ctx.fillStyle="#62506b";ctx.fill();ctx.restore()};
 ctx.save();rounded(ctx,48,80,704,438,20);ctx.clip();ctx.fillStyle=pg;ctx.fillRect(48,80,704,438);
 if(part==="np"){for(let i=0;i<130;i++){const x=48+rng()*704,y=80+rng()*438;ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+20,y-4,x+40,y+9,x+65,y+3);ctx.strokeStyle=grade>1?"#608e6f42":"#eab3a728";ctx.lineWidth=grade>1?1.8:.8;ctx.stroke()}
  for(let i=0;i<Math.max(7,16-2*grade);i++)cell(78+rng()*635,108+rng()*375,6+rng()*3,5+rng()*2,rng()*tau);
  if(grade>=2){for(let i=0;i<5;i++)cell(555+(i%3)*13,285+Math.floor(i/3)*14,6,5,rng()*tau);ctx.beginPath();ctx.moveTo(230,380);ctx.bezierCurveTo(305,360,330,389,410,365);ctx.strokeStyle="#25353a";ctx.lineWidth=3+grade;ctx.stroke()}
 }else if(part==="af"){for(let l=0;l<9;l++){const y=80+l*49;ctx.fillStyle=l%2?"#8caf8d":"#628b72";ctx.fillRect(48,y,704,49);ctx.strokeStyle="#b4c6a7";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(48,y);ctx.bezierCurveTo(260,y+Math.sin(l)*4,550,y-4,752,y);ctx.stroke();
  ctx.save();ctx.beginPath();ctx.rect(48,y,704,49);ctx.clip();for(let i=-4;i<39;i++){const x=48+i*22;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+(l%2?-44:44),y+24,x+(l%2?-78:78)+d*Math.sin(i)*10,y+49);ctx.strokeStyle="#e5e3bc4a";ctx.lineWidth=1.2;ctx.stroke()}ctx.restore();
  for(let i=0;i<3;i++)cell(90+rng()*620,y+14+rng()*21,9,2.4,l%2?-.55:.55)}
  if(grade>=2){ctx.beginPath();ctx.moveTo(480,155);ctx.lineTo(450,210);ctx.lineTo(477,253);ctx.lineTo(445,292);ctx.strokeStyle="#243832";ctx.lineWidth=grade*2;ctx.stroke()}
 }else{ctx.fillStyle=green;ctx.fillRect(48,306,704,212);ctx.fillStyle=pg;ctx.beginPath();ctx.moveTo(48,80);ctx.lineTo(752,80);ctx.lineTo(752,306);for(let i=20;i>=0;i--)ctx.lineTo(48+i*704/20,305+grade*3*Math.sin(i*1.7));ctx.closePath();ctx.fill();for(let i=0;i<Math.max(6,17-grade*2);i++)cell(72+rng()*650,105+rng()*170,7,5,rng()*tau);for(let i=0;i<45;i++){let x=48+rng()*704,y=320+rng()*190;ctx.beginPath();ctx.ellipse(x,y,12+rng()*18,5+rng()*12,rng()*tau,0,tau);ctx.fillStyle="#d1c9a8";ctx.fill()}if(grade>1)for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(120+rng()*575,270+rng()*28,5+rng()*9,0,tau);ctx.fillStyle="#486b5b";ctx.fill()}}
 ctx.restore();if(labels){text(ctx,"SCHEMATIC TISSUE FIELD · SAFRANIN O / FAST GREEN INSPIRED",400,31,12,"#8bd8cc","center",650);text(ctx,part.toUpperCase()+" · "+names[grade],400,54,14,"#d9ece9","center");text(ctx,"Illustrative stain pattern · not a micrograph or measured concentration",400,552,13,"#c5d6de","center")}
}
function drawSection(ctx,grade,depth,plane,mode,part="disc",labels=true){
 const m=dimensions(grade,depth,plane),d=m.d,axial=plane==="axial",stain=mode==="histology",mr=mode==="mri";ctx.clearRect(0,0,800,600);
 const bg=ctx.createRadialGradient(400,280,70,400,280,450);bg.addColorStop(0,mr?"#171d23":"#1a3038");bg.addColorStop(1,"#08121d");ctx.fillStyle=bg;ctx.fillRect(0,0,800,600);
 if(stain&&part!=="disc"){stainField(ctx,grade,part,labels);return}
 const af=mr?rgb(blend([61,68,75],[45,49,54],d)):stain?"#6b9c80":"#b39172",np=mr?rgb(blend([223,231,236],[61,66,70],d)):stain?rgb(blend([225,82,67],[102,143,103],d)):rgb(blend([100,191,184],[153,103,78],d)),cep=mr?"#49525b":stain?rgb(blend([206,97,76],[104,148,117],d)):"#8ac2ad",bone=mr?"#7a8289":stain?"#8ca88a":"#b9a98b";
 if(axial){
  let rx=277*m.outer,ry=185*m.outer;
  ctx.save();ctx.translate(0,11);ctx.shadowColor="#0009";ctx.shadowBlur=22;ctx.shadowOffsetY=12;contour(ctx,400,286,rx,ry,grade);ctx.fillStyle=m.cartilage?cep:af;ctx.fill();ctx.restore();
  contour(ctx,400,286,rx,ry,grade);ctx.save();ctx.clip();
  if(!m.cartilage){
   for(let k=0;k<11;k++){const f=1-k*.038;contour(ctx,400,286,rx*f,ry*f,grade,k*.3);ctx.fillStyle=stain?(k%2?"#83a78a":"#6e9c82"):k%2?"#bc9b7c":"#9a795e";ctx.fill();ctx.strokeStyle=stain?"#456f5f":"#775b49";ctx.lineWidth=1.4;ctx.stroke()}
   const crx=rx*.60*m.core,cry=ry*.62*m.core,gr=ctx.createRadialGradient(375,260,15,400,286,crx);gr.addColorStop(0,np);gr.addColorStop(1,stain?rgb(blend([183,88,73],[100,136,104],d)):rgb(blend([49,131,127],[109,75,60],d)));contour(ctx,400,286,crx,cry,grade,1);ctx.fillStyle=gr;ctx.fill();
   // Fine, deterministic, low-contrast matrix striations; no fabricated cells or quantitative density.
   ctx.save();contour(ctx,400,286,crx,cry,grade,1);ctx.clip();for(let i=0;i<46;i++){let y=286-cry+i*cry*2/46;ctx.beginPath();ctx.moveTo(400-crx,y);ctx.bezierCurveTo(370,y+Math.sin(i*2)*10,430,y+Math.cos(i*1.2)*14,400+crx,y+Math.sin(i)*6);ctx.strokeStyle=stain?"#a7523e24":"#d5ece51b";ctx.lineWidth=.9;ctx.stroke()}ctx.restore();
  }else {for(let i=0;i<8;i++){contour(ctx,400,286,rx*(.98-i*.10),ry*(.98-i*.10),grade,i);ctx.strokeStyle="#d6eee325";ctx.stroke()}}
  ctx.restore();
  if(labels){text(ctx,"Anterior",400,72,13,"#a1b9c6","center");text(ctx,"Posterior",400,508,13,"#a1b9c6","center");text(ctx,"R",100,286,14,"#a1b9c6","center");text(ctx,"L",700,286,14,"#a1b9c6","center");text(ctx,m.cartilage?"Endplate interface":"Axial section through disc",400,548,17,"#d6edec","center",650)}
 }else{
  const w=520*m.outer,x=400-w/2,h=126*m.height,top=300-h/2,bottom=300+h/2,epH=7,bodyH=125;
  const arch=5+3*(1-d),edge=(u)=>Math.sin(u*Math.PI)*arch;
  // Curved, mildly irregular cortical boundaries and opposed endplate contours.
  const line=(y,sign,reverse=false)=>{for(let i=0;i<=40;i++){const u=reverse?1-i/40:i/40,xx=x+w*u,yy=y+sign*edge(u)+1.2*d*Math.sin(u*Math.PI*6);i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy)}};
  const shape=(a,b,upperSign,lowerSign,side=12)=>{ctx.beginPath();ctx.moveTo(x+side,a+3);ctx.bezierCurveTo(x+w*.22,a+upperSign*arch,x+w*.76,a+upperSign*arch,x+w-side,a+3);ctx.quadraticCurveTo(x+w+4,a+5,x+w,b-12);ctx.quadraticCurveTo(x+w,b-1,x+w-side,b-3);ctx.bezierCurveTo(x+w*.78,b+lowerSign*arch,x+w*.22,b+lowerSign*arch,x+side,b-3);ctx.quadraticCurveTo(x-4,b-5,x,b-14);ctx.quadraticCurveTo(x-4,a+4,x+side,a+3);ctx.closePath()};
  const body=(y,upper)=>{
   shape(y,y+bodyH,upper?1:1,upper?-1:-1);
   let grad=ctx.createLinearGradient(x,y,x+w,y+bodyH);grad.addColorStop(0,mr?"#5d646a":bone);grad.addColorStop(.42,mr?"#939ba1":bone);grad.addColorStop(1,mr?"#545d64":stain?"#577d66":"#8a785f");ctx.fillStyle=grad;ctx.fill();ctx.strokeStyle=mr?"#30373e":stain?"#597765":"#7f705b";ctx.lineWidth=mr?4:3;ctx.stroke();ctx.save();ctx.clip();
   for(let i=0;i<24;i++){const bx=x+(i*137.5+17)%w,by=y+(i*43.7+13)%bodyH,r=18+12*Math.sin(i*1.9)**2,g=ctx.createRadialGradient(bx,by,0,bx,by,r);g.addColorStop(0,mr?(i%2?"#d3dbe51a":"#222c3835"):stain?"#e5dfb72a":"#e8c99738");g.addColorStop(1,"#00000000");ctx.fillStyle=g;ctx.fillRect(bx-r,by-r,r*2,r*2)}
   if(!mr)for(let i=0;i<64;i++){const bx=x+(i*137.5)%w,by=y+(i*43.7)%bodyH;ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(bx+5+9*Math.sin(i),by+11*Math.cos(i*1.7));ctx.strokeStyle=stain?"#d5dbc350":"#f3e1c048";ctx.lineWidth=1.8;ctx.stroke()}
   ctx.restore()
  };
  body(top-bodyH-epH,true);body(bottom+epH,false);
  // Smooth opposing endplate curvature and subtle asymmetric disc bulging.
  ctx.beginPath();ctx.moveTo(x,top+5);ctx.bezierCurveTo(x+w*.22,top-arch,x+w*.78,top-arch,x+w,top+5);ctx.bezierCurveTo(x+w+13+6*d,top+h*.26,x+w+10+6*d,bottom-h*.25,x+w,bottom-5);ctx.bezierCurveTo(x+w*.78,bottom+arch,x+w*.22,bottom+arch,x,bottom-5);ctx.bezierCurveTo(x-9,top+h*.68,x-10,top+h*.30,x,top+5);ctx.closePath();
  const afGrad=ctx.createLinearGradient(x,top,x+w,bottom);afGrad.addColorStop(0,af);afGrad.addColorStop(.55,mr?"#4d565e":stain?"#80a98c":"#bca185");afGrad.addColorStop(1,af);ctx.fillStyle=afGrad;ctx.fill();ctx.strokeStyle=mr?"#30373e":stain?"#547762":"#765b4b";ctx.lineWidth=2.5;ctx.stroke();ctx.save();ctx.clip();
  if(!mr)for(let i=0;i<19;i++){const xx=x+i*w/19;ctx.beginPath();ctx.moveTo(xx,top-8);ctx.bezierCurveTo(xx-9+Math.sin(i)*5,top+h*.30,xx+8*Math.cos(i),bottom-h*.28,xx,bottom+8);ctx.strokeStyle=stain?"#375e4d55":"#e2bd9166";ctx.lineWidth=1.8;ctx.stroke()}
  if(m.core>.02){
   const rx=w*.355*m.core,ry=h*.49;ctx.save();ctx.translate(400,300);ctx.scale(rx,ry);
   const gradient=ctx.createRadialGradient(-.10,-.06,.04,0,0,1.02);gradient.addColorStop(0,np);gradient.addColorStop(.48,np);gradient.addColorStop(.77,mr?rgb(blend([157,172,181],[63,67,71],d)):np);gradient.addColorStop(1,mr?af:stain?rgb(blend([170,99,77],[106,146,108],d)):"#9c9078");
   ctx.beginPath();for(let i=0;i<=64;i++){const a=i*tau/64,r=1+.025*Math.sin(a*3)+d*.055*Math.sin(a*7);const xx=r*Math.cos(a),yy=r*Math.sin(a)*(1-.10*Math.cos(a*2));i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy)}ctx.closePath();ctx.fillStyle=gradient;ctx.fill();ctx.clip();
   for(let i=0;i<18;i++){const bx=.82*Math.sin(i*9.13),by=.65*Math.cos(i*4.23),rr=.18+.12*Math.sin(i*3.14)**2,g=ctx.createRadialGradient(bx,by,0,bx,by,rr);g.addColorStop(0,mr?(i%2?"#f1f2ec14":"#37414e20"):stain?"#e9c4a91a":"#dfefdd25");g.addColorStop(1,"#00000000");ctx.fillStyle=g;ctx.fillRect(bx-rr,by-rr,rr*2,rr*2)}
   ctx.restore()
  }
  ctx.restore();
  ctx.strokeStyle=cep;ctx.lineWidth=mr?4:epH;line(top-4,-1);ctx.stroke();line(bottom+4,1);ctx.stroke();
  if(labels&&!mr){if(m.core>.02)text(ctx,"NP",400,300,14,"#f1faff","center",650);text(ctx,"AF",x+w*.08,300,13,"#f1faff","center",650)}
  if(labels){text(ctx,"Anterior",x,540,13,"#a1b9c6","left");text(ctx,"Posterior",x+w,540,13,"#a1b9c6","right");text(ctx,"Sagittal section",400,566,16,"#d6edec","center",650)}
 }
 if(labels){
  // Small plane locator; depth and direction are consistent with the section slider.
  const lx=705,ly=52;ctx.strokeStyle="#9bb4b98a";ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(lx,ly,20,13,0,0,tau);ctx.stroke();
  ctx.strokeStyle="#71e1d0";ctx.lineWidth=2;ctx.beginPath();if(axial){ctx.moveTo(lx-20,ly-11*m.z);ctx.lineTo(lx+20,ly-11*m.z)}else{ctx.moveTo(lx+17*m.z,ly-13);ctx.lineTo(lx+17*m.z,ly+13)}ctx.stroke();
  text(ctx,mode==="mri"?"SYNTHETIC T2-INSPIRED CONTRAST":stain?"SCHEMATIC MATRIX STAIN":"CONCEPTUAL ANATOMICAL SECTION",400,29,12,"#8bd8cc","center",650);text(ctx,names[grade]+" · "+(part==="disc"?"Whole disc":part.toUpperCase()+" in anatomical context"),400,51,13,"#c5d7de","center")}
}
function init(){
 const panel=document.querySelector("#interactive-disc"),el=id=>document.getElementById(id);if(!panel||!el("atlas-studio-layer"))return;
 const stage=el("disc-stage"),layer=el("atlas-studio-layer"),canvas=el("atlas-studio-canvas"),ctx=canvas.getContext("2d"),grade=el("disc-idd-slider"),buttons=[...panel.querySelectorAll("[data-atlas-lens]")],depth=el("atlas-section-depth"),time=el("atlas-compare-time"),play=el("atlas-compare-play"),present=el("atlas-present"),labels=el("atlas-labels"),reduced=root.matchMedia("(prefers-reduced-motion: reduce)").matches;
 let mode="anatomy",plane="axial",playing=false,elapsed=0,frame=0,last=0,lastPaint=0,token=0,images=null,cache=new Map(),visible=true,presentation=false,restoreLabels=true;
 const isAlt=()=>["slice","mri","histology","compare"].includes(mode),part=()=>stage.dataset.microPart||"disc",notify=()=>panel.dispatchEvent(new CustomEvent("atlas:lens"));
 const title=el("atlas-lens-title"),note=el("atlas-lens-note"),key=el("atlas-lens-key"),status=el("atlas-studio-status");
 function stop(){if(frame)root.cancelAnimationFrame(frame);frame=0;last=0;lastPaint=0}
 function updatePlay(){play.textContent=playing?"Pause synchronized cycle":"Play synchronized cycle";play.setAttribute("aria-pressed",String(playing))}
 function clearImages(){token++;images=null;cache.clear();status.textContent=""}
 function img(path){if(cache.has(path))return cache.get(path);const p=new Promise((resolve,reject)=>{const i=new Image();i.decoding="async";i.onload=()=>resolve(i);i.onerror=reject;i.src=path});cache.set(path,p);while(cache.size>2)cache.delete(cache.keys().next().value);return p}
 function loadCompare(){const id=++token,g=Number(grade.value),p=part();status.textContent="Loading matched tissue views…";render();Promise.all([img(comparisonPath(p,0)),img(comparisonPath(p,g))]).then(rows=>{if(id!==token||mode!=="compare")return;images={rows,g,p};status.textContent="";render();if(!reduced)canvas.animate?.([{opacity:.72},{opacity:1}],{duration:220,easing:"ease-out"})}).catch(()=>{if(id===token)status.textContent="Comparison unavailable. Change severity to retry."})}
 function size(){const ratio=Math.min(root.devicePixelRatio||1,1.5),w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}return {w,h}}
 function compareDraw(w,h){
  ctx.clearRect(0,0,w,h);if(!images)return;const mobile=canvas.clientWidth<540,s=phase(elapsed),gap=8,aw=mobile?w:w/2,ah=mobile?h/2:h;
  images.rows.forEach((im,i)=>{const x=mobile?0:aw*i,y=mobile?ah*i:0,gg=i?images.g:0,sc=Math.min((aw-gap*2)/im.naturalWidth,(ah-54)/im.naturalHeight),dw=im.naturalWidth*sc,dh=im.naturalHeight*sc,cy=y+ah/2+6;
   ctx.save();ctx.beginPath();ctx.rect(x,y,aw,ah);ctx.clip();
   // Same phase and same frontal projection. The comparison is inexpensive;
   // tissue-specific crimp and flow remain in the single-anatomy viewer.
   const rect={x:x+(aw-dw)/2,y:cy-dh/2,w:dw,h:dh};
   if(images.p==="disc"&&root.DiscAtlasMacro&&s>.001){
    for(const band of root.DiscAtlasMacro.anatomyBands(root.DiscAtlasMacro.gradeView(gg),s,rect,im.naturalWidth,im.naturalHeight,24))ctx.drawImage(im,0,band.srcY,im.naturalWidth,band.srcH,band.x,band.y,band.w,band.h)
   }else if(images.p!=="disc"&&root.DiscAtlasMicro){
    ctx.save();ctx.translate(rect.x,rect.y);ctx.scale(dw/800,dh/600);root.DiscAtlasMicro.drawDeformed(ctx,im,images.p,gg,elapsed,24);ctx.restore()
   }else ctx.drawImage(im,rect.x,rect.y,dw,dh);
   if(!presentation){text(ctx,i?names[gg]:"Healthy reference",x+aw/2,y+20,Math.min(17,aw/18),"#e5f4f3","center",650)}
   ctx.restore()
  });
  ctx.strokeStyle="#53777b80";ctx.lineWidth=1;ctx.beginPath();if(mobile){ctx.moveTo(12,h/2);ctx.lineTo(w-12,h/2)}else{ctx.moveTo(w/2,14);ctx.lineTo(w/2,h-14)}ctx.stroke();
 }
 function render(ts=performance.now()){if(frame){root.cancelAnimationFrame(frame);frame=0}if(!isAlt()||!visible)return;if(playing&&mode==="compare"){if(last)elapsed=(elapsed+Math.min(.08,(ts-last)/1000))%10;last=ts;if(lastPaint&&ts-lastPaint<48){frame=root.requestAnimationFrame(render);return}}lastPaint=ts;
 const {w,h}=size();if(mode==="compare"){ctx.setTransform(1,0,0,1,0,0);compareDraw(w,h);time.value=String(Math.round(elapsed*100));el("atlas-compare-phase").textContent=phaseLabel(elapsed);if(playing&&images)frame=root.requestAnimationFrame(render)}
 else{const scale=Math.min(w/800,h/600);ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);ctx.setTransform(scale,0,0,scale,(w-800*scale)/2,(h-600*scale)/2);drawSection(ctx,Number(grade.value),Number(depth.value)/100,mode==="mri"?"sagittal":plane,mode,part(),!presentation&&labels.getAttribute("aria-pressed")==="true")}
 }
 function updateDepth(){const v=Number(depth.value);el("atlas-depth-label").textContent=plane==="axial"?"Inferior to superior":"Left to right";el("atlas-depth-value").textContent=v===0?"Midplane":Math.abs(v)+"% "+(plane==="axial"?(v<0?"inferior":"superior"):(v<0?"left":"right"));depth.setAttribute("aria-valuetext",el("atlas-depth-value").textContent)}
 function setMode(next){if(!["anatomy",...Object.keys(notes)].includes(next))return;stop();playing=false;updatePlay();clearImages();mode=next;panel.dataset.atlasLens=mode;stage.dataset.atlasAlt=String(isAlt());layer.hidden=!isAlt();layer.dataset.compare=String(mode==="compare");
 buttons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.atlasLens===mode)));el("atlas-lens-panel").hidden=mode==="anatomy";el("atlas-section-controls").hidden=!["slice","mri","histology"].includes(mode);el("atlas-compare-controls").hidden=mode!=="compare";
 if(mode==="mri")plane="sagittal";panel.querySelectorAll("[data-section-plane]").forEach(b=>{b.disabled=mode==="mri";b.setAttribute("aria-pressed",String(b.dataset.sectionPlane===plane))});
 if(mode!=="anatomy"){[title.textContent,note.textContent]=notes[mode];key.replaceChildren();for(const [name,c] of legends[mode]){const span=document.createElement("span"),dot=document.createElement("i");dot.style.setProperty("--key-color",c);span.append(dot,document.createTextNode(name));key.append(span)}
 const refs=mode==="mri"?[["Pfirrmann et al.","10.1097/00007632-200109010-00011"]]:mode==="histology"?[["Human histopathology","10.1002/jsp2.1167"]]:mode==="mechanics"?[["Human AF mechanics","10.1016/j.jbiomech.2005.04.007"]]:[];
 for(const [name,doi] of refs){const a=document.createElement("a");a.textContent=name;a.href="https://doi.org/"+doi;a.target="_blank";a.rel="noopener noreferrer";key.append(a)}
 }
 updateDepth();notify();refresh();
 }
 function refresh(){if(!isAlt())return;el("atlas-section-controls").hidden=mode==="compare"||(mode==="histology"&&part()!=="disc");if(mode==="compare")loadCompare();else render()}
 buttons.forEach(b=>b.addEventListener("click",()=>setMode(b.dataset.atlasLens)));
 panel.querySelectorAll("[data-section-plane]").forEach(b=>b.addEventListener("click",()=>{plane=b.dataset.sectionPlane;panel.querySelectorAll("[data-section-plane]").forEach(c=>c.setAttribute("aria-pressed",String(c===b)));updateDepth();render()}));
 depth.addEventListener("input",()=>{updateDepth();render()});time.addEventListener("input",()=>{playing=false;stop();updatePlay();elapsed=Number(time.value)/100;render()});
 play.addEventListener("click",()=>{playing=!playing;stop();updatePlay();render()});
 grade.addEventListener("input",refresh);panel.addEventListener("atlas:scale",refresh);labels.addEventListener("click",()=>{if(isAlt())render()});
 function endPresentation(){presentation=false;panel.classList.remove("atlas-presentation");present.textContent="Present";present.setAttribute("aria-pressed","false");if(restoreLabels&&labels.getAttribute("aria-pressed")==="false")labels.click();notify();if(isAlt())render()}
 present.addEventListener("click",async()=>{if(presentation){if(document.fullscreenElement===panel)try{await document.exitFullscreen()}catch{}endPresentation();return}
  presentation=true;restoreLabels=labels.getAttribute("aria-pressed")==="true";if(restoreLabels)labels.click();panel.classList.add("atlas-presentation");present.textContent="Exit presentation";present.setAttribute("aria-pressed","true");if(document.fullscreenEnabled&&panel.requestFullscreen&&!document.fullscreenElement)try{await panel.requestFullscreen()}catch{}notify();if(isAlt())render()
 });
 document.addEventListener("fullscreenchange",()=>{if(presentation&&!document.fullscreenElement)endPresentation()});
 panel.addEventListener("keydown",e=>{if(e.key==="Escape"&&presentation)endPresentation()});
 if("ResizeObserver" in root)new ResizeObserver(()=>{if(isAlt())render()}).observe(stage);
 if("IntersectionObserver" in root)new IntersectionObserver(e=>{visible=e[0].isIntersecting;if(!visible)stop();else if(isAlt())render()}).observe(stage);
}
const api={comparisonPath,phase,phaseLabel,dimensions,drawSection,mapOverlay,notes,legends};
if(typeof module==="object"&&module.exports)module.exports=api;else root.DiscAtlasStudio=api;
if(typeof document!=="undefined")init();
})(typeof window==="undefined"?globalThis:window);
