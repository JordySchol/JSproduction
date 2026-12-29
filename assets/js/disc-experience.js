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
const HD_W=1200,HD_H=900,IDD_W=1200,IDD_H=900,DETAIL_FRAMES={cutaway:[0,1,35,2,34,3,33,4,32,5,31],exploded:[0,1,23,2,22]};
function detailFrame(view,index){
 const grade=MODES[view]?.grade;
 // Degenerated views now have finished high-resolution atlas slots at every angle.
 if(grade)return null;
 return (DETAIL_FRAMES[view]||[]).includes(index)?{index,x:0,y:0,w:HD_W,h:HD_H,finished:true,path:"assets/home/disc-model-healthy-finished/detail-"+view+"-"+String(index).padStart(2,"0")+".webp"}:null;
}
const wrap=(n,max)=>((n%max)+max)%max,clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function atlasFrame(view,angle){const n=MODES[view].count,index=wrap(Math.round(angle/TAU*n),n),group=Math.floor(index/PER),slot=index%PER;return{index,group,x:(slot%3)*W,y:Math.floor(slot/3)*H}}
// Logical rotation coordinates remain at the original 4:3 scale; the
// pathological assets use a separate full-resolution pixel grid.
function atlasAssetFrame(view,angle){
 const f=atlasFrame(view,angle);
 if(!MODES[view]?.grade)return {...f,w:W,h:H,finished:true};
 const slot=f.index%PER;
 return {...f,x:slot%3*IDD_W,y:Math.floor(slot/3)*IDD_H,w:IDD_W,h:IDD_H,finished:true};
}
function atlasPath(view,group){
 return MODES[view]?.grade?"assets/home/disc-model-idd-hd/"+(isExploded(view)?"exploded-":"turntable-")+MODES[view].grade+"-"+group+".webp":"assets/home/disc-model-healthy-finished/"+view+"-"+group+".webp";
}
const MOTION_FACTOR=3,MOTION_PER=PER*MOTION_FACTOR;
function motionFrameAt(view,index){
 const n=MODES[view].count*MOTION_FACTOR;
 index=wrap(index,n);const slot=index%MOTION_PER;
 return {index,group:Math.floor(index/MOTION_PER),x:slot%6*W,y:Math.floor(slot/6)*H,w:W,h:H,angle:index/n*TAU,motion:true,finished:true};
}
function motionFrame(view,angle){return motionFrameAt(view,Math.round(angle/TAU*MODES[view].count*MOTION_FACTOR))}
function motionBracket(view,angle){
 const n=MODES[view].count*MOTION_FACTOR,p=angle/TAU*n,i=Math.floor(p);
 return {a:motionFrameAt(view,i),b:motionFrameAt(view,i+1),mix:p-i};
}
function snapMotionAngle(view,angle){const step=TAU/(MODES[view].count*MOTION_FACTOR);return Math.round(angle/step)*step}
function motionPath(view,group){return "assets/home/disc-model-motion/"+view+"-"+group+".webp"}
function motionDetailFrame(view,index){
 const grade=MODES[view]?.grade;
 if(grade&&index===0)return {index,x:0,y:0,w:HD_W,h:HD_H,finished:true,path:"assets/home/disc-model-motion-detail/"+view+"-"+index+".webp"};
 const base=detailFrame(view,index);
 return base?{...base,path:"assets/home/disc-model-motion-detail/"+view+"-"+index+".webp"}:null;
}
function gradeWarpY(view,delta,y){
 // The source Blender geometry loses axial height with degeneration.
 // Align vertebrae, CEP and IVD to a shared intermediate vertical pose.
 const m=MODES[view],projection=Math.cos(Math.atan2(m.elevation,6)),amount=.27*.37/4*projection/(m.scale*H/W);
 return y-delta*amount*Math.tanh((y-.5)/.12);
}
function gradeWarpBands(view,delta,rect,sw,sh,count=40,strain=0){
 const bands=[];
 for(let i=0;i<count;i++){
  const y=i/count,next=(i+1)/count,top=anatomyDeform(view,strain,0,y),bottom=anatomyDeform(view,strain,1,next);
  const left=anatomyDeform(view,strain,0,(y+next)/2),right=anatomyDeform(view,strain,1,(y+next)/2);
  const dy=Math.round(rect.y+gradeWarpY(view,delta,top.y)*rect.h),ey=Math.round(rect.y+gradeWarpY(view,delta,bottom.y)*rect.h);
  const dx=Math.round(rect.x+left.x*rect.w),ex=Math.round(rect.x+right.x*rect.w);
  if(ey>dy&&ex>dx)bands.push({srcY:y*sh,srcH:sh/count,x:dx,y:dy,w:ex-dx,h:ey-dy});
 }
 return bands;
}
function assemblyFrame(progress){
 const t=clamp(progress,0,1),eased=t*t*(3-2*t),position=eased*(ASSEMBLY_COUNT-1);
 const slot=i=>({index:i,group:Math.floor(i/PER),x:i%3*W,y:Math.floor(i%PER/3)*H,finished:true});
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
 function tissueAt(view,angle,sx,sy,increment=.012,camera=null,returnSurface=false){
  const m=MODES[view],theta=camera?.theta??angle+Math.PI*.10,el=camera?.el??Math.atan2(m.elevation,6),grade=m.grade||0,h=1-.37*grade/4;
  const r=[Math.cos(theta),Math.sin(theta),0],u=[-Math.sin(el)*Math.sin(theta),Math.sin(el)*Math.cos(theta),Math.cos(el)],n=[Math.cos(el)*Math.sin(theta),-Math.cos(el)*Math.cos(theta),Math.sin(el)];
  const scale=camera?.scale??m.scale,px=(sx-.5)*scale,py=(.5-sy)*scale*H/W,base=r.map((v,i)=>v*px+u[i]*py);
  const gap=camera?1-camera.f:isExploded(view)?1:0,cut=view!=="intact",shift=.27*(1-h),ez=.304-shift+.26*gap,bz=.533-shift+.56*gap;
  for(let depth=2;depth>=-2;depth-=increment){
   const x=base[0]+n[0]*depth,y=base[1]+n[1]*depth,z=base[2]+n[2]*depth;
   if(Math.abs(x)>1.66||Math.abs(y)>1.25||Math.abs(z)>bz+.24)continue;
   const a=Math.atan2(x/1.42,-y/1.04),shape=(1+.035*Math.cos(3*a)+.016*Math.sin(5*a)+.012*Math.cos(8*a)),notch=1-.14*Math.exp(-Math.pow(Math.sin((a-Math.PI)/2)/.25,2)),rad=Math.hypot(x/1.42,y/(1.04*notch))/shape;
   const wedge=cut&&Math.abs(a)<Math.PI*.32,az=Math.abs(z-.023*Math.cos(a)*rad-.009*Math.sin(4*a)*rad);
   let part=null;
   if(!wedge&&rad<=1.08&&Math.abs(az-bz)<.19)part="bone";
   else if(!wedge&&rad<1.025&&Math.abs(az-ez)<.041)part="ep";
   else if(az<=.275*h&&rad<=.55)part="np";
   else if(!wedge&&az<=.27*h&&rad<=1.055&&rad>=.53)part="af";
   if(part)return returnSurface?{part,x,y,z,a,rad,depth}:part==="bone"?null:part;
  }
  return null;
 }
 // The source renders contain baked-in, enlarged cell profiles. Reconstruct their
 // low-frequency matrix shading, then composite a single consistent population of
 // nucleated cells. This is a visual optical model, not histomorphometry.
 const NP_STAGES=[
  {cells:28,tie2:6,haze:.14,tint:[123,155,151],fibrosis:.04},
  {cells:19,tie2:2,haze:.27,tint:[130,153,143],fibrosis:.15},
  {cells:11,tie2:0,haze:.41,tint:[146,151,136],fibrosis:.33},
  {cells:5,tie2:0,haze:.56,tint:[151,143,126],fibrosis:.56},
  {cells:0,tie2:0,haze:.70,tint:[156,136,113],fibrosis:.80}
 ];
 function npPopulation(){
  // Stable world-space centres: changing resolution, angle or IDD stage cannot
  // randomly move a surviving cell. Both types share the same radius distribution.
  let seed=17813;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const placed=[],groups={npc:[],tie2:[]};
  const greenSites=[[-.34,-.32,.09],[.34,-.19,.10],[.18,-.39,-.09],[-.17,-.36,-.11],[.01,.08,.14],[-.43,.04,-.06]];
  const candidates=Array.from({length:600},()=>{
   const a=random()*TAU,r=.40*Math.sqrt(random())+.015;
   return {x:1.42*r*Math.sin(a),y:-1.04*r*Math.cos(a),z:(random()-.5)*.255};
  });
  const theta=Math.PI*.1,el=Math.atan2(2.5,6),sx=p=>p.x*Math.cos(theta)+p.y*Math.sin(theta),sy=p=>-Math.sin(el)*p.x*Math.sin(theta)+Math.sin(el)*p.y*Math.cos(theta)+Math.cos(el)*p.z;
  function append(type,p){
   const cell={...p,radius:.030+.012*random(),aspect:.74+.24*random(),rotation:random()*TAU,phase:random()*TAU,type};
   groups[type].push(cell);placed.push(cell);
  }
  for(const [x,y,z] of greenSites)append("tie2",{x,y,z});
  // Farthest-point sampling in world and screen space avoids unnatural
  // stacking at the default camera angle; every smaller subset remains spread.
  const survivorSites=[[-.38,-.31,.015],[.02,-.28,.095],[.36,-.23,.02],[-.12,-.39,-.10],[.27,-.13,-.135]];
  for(const [x,y,z] of survivorSites)append("npc",{x,y,z});
  for(let i=survivorSites.length;i<NP_STAGES[0].cells;i++){
   let best=-1,score=-1;
   for(let j=0;j<candidates.length;j++){
    const p=candidates[j];let gap=Infinity;
    for(const q of placed)gap=Math.min(gap,Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z),1.65*Math.hypot(sx(p)-sx(q),sy(p)-sy(q)));
    const centerBonus=1-.40*Math.max(0,Math.abs(sy(p))-.17);
    const value=gap*(1.04-.20*p.y)*centerBonus;
    if(value>score){best=j;score=value;}
   }
   append("npc",candidates.splice(best,1)[0]);
  }
  return groups;
 }
 const NP_POPULATION=npPopulation();
 function npCellsAt(grade){
  const stage=NP_STAGES[grade];
  return NP_POPULATION.npc.slice(0,stage.cells).concat(NP_POPULATION.tie2.slice(0,stage.tie2));
 }
 function npCamera(view,angle,assembly=null){
  const m=MODES[view],f=assembly===null?(isExploded(view)?0:1):clamp(assembly,0,1),theta=angle+Math.PI*.1;
  const scale=assembly===null?m.scale:5.10-1.20*f,elevation=assembly===null?m.elevation:2.48+.02*f,el=Math.atan2(elevation,6);
  return {theta,scale,el,f,right:[Math.cos(theta),Math.sin(theta),0],
   up:[-Math.sin(el)*Math.sin(theta),Math.sin(el)*Math.cos(theta),Math.cos(el)],
   normal:[Math.cos(el)*Math.sin(theta),-Math.cos(el)*Math.cos(theta),Math.sin(el)]};
 }
 function npProject(cell,grade,camera,w,h){
  const z=cell.z*(1-.37*grade/4),p=[cell.x,cell.y,z],dot=v=>v[0]*p[0]+v[1]*p[1]+v[2]*p[2];
  return {x:w/2+w/camera.scale*dot(camera.right),y:h/2-w/camera.scale*dot(camera.up),depth:dot(camera.normal),
   radius:w/camera.scale*cell.radius,aspect:cell.aspect,rotation:cell.rotation+camera.theta*.55,phase:cell.phase,type:cell.type};
 }
 // Use the same anatomical occlusion field as the tissue picker, but sample
 // the actual exploded / assembly camera rather than the assembled camera.
 function npCoverage(view,angle,w,h,assembly,x0,y0,rw,rh){
  const cam=npCamera(view,angle,assembly),step=Math.max(2,Math.round(w/(w<900?115:160))),cols=Math.ceil(rw/step)+1,rows=Math.ceil(rh/step)+1;
  const field=new Float32Array(cols*rows),coverage=new Float32Array(rw*rh);
  const hh=.29*(1-.37*(MODES[view].grade||0)/4),extentX=Math.hypot(.83*cam.right[0],.62*cam.right[1]),extentY=Math.hypot(.83*cam.up[0],.62*cam.up[1])+hh*Math.abs(cam.up[2]);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const sx=(x0+i*step)/w,sy=(y0+j*step)/h;
   if(Math.abs(sx-.5)*cam.scale>extentX+.04||Math.abs(sy-.5)*cam.scale*H/W>extentY+.04)continue;
   field[j*cols+i]=tissueAt(view,angle,sx,sy,w<900?.045:.035,cam)==="np"?1:0;
  }
  for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){
   const i=Math.floor(x/step),j=Math.floor(y/step),u=x/step-i,v=y/step-j;
   const k=j*cols+i,b=field[k]*(1-u)+field[k+1]*u,t=field[k+cols]*(1-u)+field[k+cols+1]*u;
   const a=b*(1-v)+t*v;
   coverage[y*rw+x]=a*a*(3-2*a);
  }
  return coverage;
 }
 function npMatrix(p,w,h,view,angle,assembly=null){
  const grade=MODES[view].grade||0,stage=NP_STAGES[grade],cam=npCamera(view,angle,assembly);
  const x0=Math.floor(w*.25),y0=Math.floor(h*.30),rw=w-2*x0,rh=h-2*y0;
  const coverage=npCoverage(view,angle,w,h,assembly,x0,y0,rw,rh),stride=rw+1,size=stride*(rh+1);
  const R=new Float64Array(size),G=new Float64Array(size),B=new Float64Array(size),N=new Float64Array(size),legacy=new Uint8Array(rw*rh);
  // Late baked renders have a distinctive orange core. Refine just the nearby
  // silhouette using its source chroma, without spilling over into AF or bone.
  if(grade>=3){
   const src=coverage.slice(),pad=Math.ceil(w*.009);
   for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){
    const j=y*rw+x,i=((y+y0)*w+x+x0)*4,r=p[i],g=p[i+1],b=p[i+2];
    if(src[j]>.99||p[i+3]<160||r-g<29||g-b<20)continue;
    let nearby=0;for(let v=-pad;v<=pad;v+=pad||1)for(let u=-pad;u<=pad;u+=pad||1){const xx=x+u,yy=y+v;if(xx>=0&&xx<rw&&yy>=0&&yy<rh)nearby=Math.max(nearby,src[yy*rw+xx]);}
    if(nearby>.5)coverage[j]=Math.max(src[j],clamp((r-g-29)/12,0,1)*clamp((g-b-20)/12,0,1));
   }
  }
  let present=0;
  const Lg=new Int32Array(size);
  // Find the original violet cell cores, then remove their surrounding
  // cytoplasmic halos as well. This prevents ghost cell shapes at grade four.
  for(let y=0;y<rh;y++){
   let row=0;
   for(let x=0;x<rw;x++){
    const j=y*rw+x,i=((y+y0)*w+x+x0)*4,r=p[i],g=p[i+1],b=p[i+2],a=coverage[j];
    if(p[i+3]<110||a<.92&&r>g+40&&r>b+40&&g-b<11){coverage[j]=0}
    if(grade<2&&a<.96&&r-g>18)coverage[j]*=clamp(1-(r-g-18)/25,0,1);
    const old=coverage[j]>.45&&(grade<2?(b>=g-1&&r>g-18&&b>r+3):(b>g-4&&r-g<42));
    row+=old?1:0;const k=(y+1)*stride+x+1;Lg[k]=Lg[k-stride]+row;
   }
  }
  const sum=(table,x1,y1,x2,y2)=>table[y2*stride+x2]-table[y1*stride+x2]-table[y2*stride+x1]+table[y1*stride+x1];
  const halo=Math.max(3,Math.round(w*(grade<2?.0085:.010)));
  // A masked summed-area table removes old cell profiles without blurring
  // across annulus or endplate boundaries. Preserve the native matrix shading.
  for(let y=0;y<rh;y++){
   let ar=0,ag=0,ab=0,an=0;
   for(let x=0;x<rw;x++){
    const j=y*rw+x,i=((y+y0)*w+x+x0)*4,r=p[i],g=p[i+1],b=p[i+2];
    const oldCell=sum(Lg,Math.max(0,x-halo),Math.max(0,y-halo),Math.min(rw,x+halo+1),Math.min(rh,y+halo+1))>2;
    legacy[j]=oldCell?1:0;
    const weight=coverage[j]>.55&&!oldCell?coverage[j]:0;
    if(weight){ar+=r*weight;ag+=g*weight;ab+=b*weight;an+=weight;present++}
    const k=(y+1)*stride+x+1,l=k-stride;
    R[k]=R[l]+ar;G[k]=G[l]+ag;B[k]=B[l]+ab;N[k]=N[l]+an;
   }
  }
  if(present<20)return null;
  const blur=Math.max(6,Math.round(w*(grade<2?.018:.015))),t=stage.tint;
  const colorMean=[0,0,0];
  const total=N[size-1];colorMean[0]=R[size-1]/total;colorMean[1]=G[size-1]/total;colorMean[2]=B[size-1]/total;
  const lum=rgb=>rgb[0]*.27+rgb[1]*.55+rgb[2]*.18,mean=lum(colorMean),target=lum(t);
  for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){
   const j=y*rw+x,i=((y+y0)*w+x+x0)*4,a=coverage[j];if(a<.015)continue;
   const x1=Math.max(0,x-blur),y1=Math.max(0,y-blur),x2=Math.min(rw,x+blur+1),y2=Math.min(rh,y+blur+1),n=sum(N,x1,y1,x2,y2);
   const d=blur*2,q1=Math.max(0,x-d),r1=Math.max(0,y-d),q2=Math.min(rw,x+d+1),r2=Math.min(rh,y+d+1),broad=sum(N,q1,r1,q2,r2);
   if(n<5&&broad<5)continue;
   const confidence=clamp((n/((x2-x1)*(y2-y1))-.04)*2.8,0,1);
   const weight=n<5?0:broad<5?1:confidence;
   const base=[R,G,B].map(T=>(n>0?sum(T,x1,y1,x2,y2)/n:0)*weight+(broad>0?sum(T,q1,r1,q2,r2)/broad:0)*(1-weight));
   const L=lum(base),rawL=p[i]*.27+p[i+1]*.55+p[i+2]*.18,detail=legacy[j]?0:clamp(rawL-L,-23,23)*clamp((n/((x2-x1)*(y2-y1))-.40)*2.0,0,1),localShade=(L-mean)*(1.24-stage.haze*.35)+detail*(grade<2?.47:.60),u=(x+x0-w*.5)/(w/cam.scale),v=(y+y0-h*.5)/(w/cam.scale);
   // Fine, low contrast matrix texture becomes slightly more fibrillar with
   // advancing fibrosis. No artificial glitter or hard posterized boundary.
   const phase=4.3*Math.sin(u*11+v*9)+2.4*Math.cos(u*31-v*17);
   const fiber=Math.sin(v*105+u*18+phase)*Math.sin(u*31-v*19);
   const texture=stage.fibrosis*(2.1*fiber+1.2*Math.sin(v*61+u*44+phase));
   const wet=.8*Math.sin(u*57+v*42)*Math.cos(v*49-u*13)*(1-stage.haze);
   // Only a diffuse suggestion of the transmitted interior remains in the
   // later stages. The healthy and mild renders already contain this light.
   const transmitted=grade>=2?(1-stage.haze)*(10*Math.tanh((v-.075)*7)-5*Math.exp(-(((u+.22)/.34)**2+((v+.09)/.18)**2))):0;
   const correction=[.22,.44,.62,.78,.84][grade],shaded=mean*(1-correction)+target*correction+localShade+texture+wet+transmitted;
   for(let k=0;k<3;k++){
    const hue=t[k]-target,under=base[k]-L;
    // Grade zero retains more of the original light transmission, whereas the
    // late grades retain shape and diffuse back-light but scatter more strongly.
    const color=shaded+hue*correction+under*(1-correction);
    p[i+k]+=a*(color-p[i+k]);
   }
  }
  return {coverage,x0,y0,rw,rh,camera:cam};
 }
 function rasterNpCell(p,w,h,mask,cell,stage){
  const {x,y,radius:r,aspect,rotation,phase,type,depth}=cell,green=type==="tie2";
  const {coverage,x0,y0,rw,rh}=mask,cos=Math.cos(rotation),sin=Math.sin(rotation);
  const margin=Math.ceil(r*1.23),cx=Math.round(x),cy=Math.round(y);
  if(cx<x0+margin||cx>=x0+rw-margin||cy<y0+margin||cy>=y0+rh-margin||coverage[(cy-y0)*rw+cx-x0]<.88)return;
  const check=Math.max(1,Math.round(r*.62));
  if([[check,0],[-check,0],[0,check],[0,-check]].some(([a,b])=>coverage[(cy+b-y0)*rw+cx+a-x0]<.70))return;
  // Deeper cells are dimmed by matrix haze; front-facing cells retain clear
  // nuclear contrast. Cell body and nucleus use the same relative dimensions
  // for both phenotypes, with color as their only phenotype-specific cue.
  const front=clamp((depth+.40)/.92,0,1),visibility=(.36+.62*front)*(1-stage.haze*(1-front)*.85);
  const body=green?[142,204,144]:[178,157,186],rim=green?[84,128,96]:[125,103,144],nucleus=green?[43,83,62]:[86,63,112];
  for(let py=Math.max(y0,cy-margin);py<=Math.min(y0+rh-1,cy+margin);py++)for(let px=Math.max(x0,cx-margin);px<=Math.min(x0+rw-1,cx+margin);px++){
   const i=(py*w+px)*4,a=coverage[(py-y0)*rw+px-x0];if(a<.5||p[i+3]<128)continue;
   const dx=(px+.5-x)/r,dy=(py+.5-y)/r,ux=dx*cos+dy*sin,uy=(-dx*sin+dy*cos)/aspect;
   const phi=Math.atan2(uy,ux),shape=1+.065*Math.sin(3*phi+phase)+.035*Math.cos(5*phi-phase),d=Math.hypot(ux,uy)/shape;
   const edge=clamp((1-d)*r+.45,0,1),halo=clamp((1.18-d)*r+.3,0,1)*(1-edge)*.12;
   if(edge===0&&halo===0)continue;
   const nx=ux-.17,ny=uy+.11,n=Math.hypot(nx/.46,ny/.53)/(1+.045*Math.sin(3*Math.atan2(ny,nx)+phase)),nEdge=clamp((1-n)*r*.47+.35,0,1);
   const light=clamp(.96-.26*dx-.31*dy+.15*Math.sqrt(Math.max(0,1-d*d)),.68,1.30),membrane=clamp((d-.82)/.18,0,1)*.38;
   const chromatin=.9+.15*Math.sin(ux*21+phase)*Math.cos(uy*18-phase);
   const nucleolus=.12*Math.exp(-((ux-.24)**2+(uy+.18)**2)*48);
   for(let k=0;k<3;k++){
    const background=p[i+k],cyto=(body[k]*(1-membrane)+rim[k]*membrane)*light;
    const core=nucleus[k]*chromatin*light+25*nucleolus;
    const color=(cyto*(1-nEdge*.92)+core*nEdge*.92);
    const alpha=a*visibility*edge*(.71+.23*nEdge);
    p[i+k]=background+(color-background)*alpha+(body[k]-background)*a*halo*visibility;
   }
  }
 }
 function refineNpFrame(p,w,h,view,angle,assembly=null,state=null){
  if(view==="intact")return p;
  if(!isExploded(view)&&assembly===null&&Math.abs(wrap(angle+Math.PI+.314,TAU)-Math.PI)>1.75)return p;
  const mask=npMatrix(p,w,h,view,angle,assembly);if(!mask)return p;
  if(state)state.npMask=mask;
  const grade=MODES[view].grade||0,stage=NP_STAGES[grade];
  const cells=npCellsAt(grade).map(cell=>npProject(cell,grade,mask.camera,w,h)).sort((a,b)=>a.depth-b.depth);
  for(const cell of cells)rasterNpCell(p,w,h,mask,cell,stage);
  return p;
 }
 // Material-aware finishing for every turntable and assembly frame. The
 // original rendered geometry is preserved; only the optical finish changes.
 function anatomyMaterials(w,h,view,angle,assembly){
  const cam=npCamera(view,angle,assembly),step=Math.max(3,Math.round(w/(w<900?78:100)));
  const cols=Math.ceil(w/step)+1,rows=Math.ceil(h/step)+1,size=cols*rows;
  const field=new Uint8Array(size),radial=new Float32Array(size),axial=new Float32Array(size),arc=new Float32Array(size),cut=new Float32Array(size);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const sx=i*step/w,sy=j*step/h;
   if(sx<.12||sx>.88||sy<.24||sy>.76)continue;
   const p=tissueAt(view,angle,sx,sy,.064,cam,true);
   if(!p)continue;
   const k=j*cols+i;
   field[k]=p.part==="af"?1:p.part==="ep"?2:p.part==="np"?3:4;
   radial[k]=p.rad;axial[k]=p.z;arc[k]=p.a;
   cut[k]=view==="intact"?0:clamp(1-Math.abs(Math.abs(p.a)-Math.PI*.32)/.16,0,1);
  }
  return {field,radial,axial,arc,cut,step,cols,rows};
 }
 function finishAnatomyFrame(p,w,h,view,angle,assembly=null,npMask=null,precleaned=false){
  const material=anatomyMaterials(w,h,view,angle,assembly);
  const original=p.slice(),smooth=p.slice(),count=w*h,luma=new Float32Array(count);
  const hd=w>=900,sp=hd?2:1,grade=MODES[view].grade||0;
  const {field,radial,axial,arc,cut,cols,step}=material;
  for(let k=0;k<count;k++){const i=k*4;luma[k]=.27*original[i]+.55*original[i+1]+.18*original[i+2]}
  // Denoise chroma more strongly than luminosity. The bilateral weights
  // protect thin vascular branches, cortical boundaries and lamellar seams.
  const offsets=[-1,1,-w,w,-w-1,-w+1,w-1,w+1];
  if(!precleaned)for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const k=y*w+x,i=k*4;if(original[i+3]<220)continue;
   if(npMask&&x>=npMask.x0&&x<npMask.x0+npMask.rw&&y>=npMask.y0&&y<npMask.y0+npMask.rh&&npMask.coverage[(y-npMask.y0)*npMask.rw+x-npMask.x0]>.85)continue;
   const r=original[i],g=original[i+1],b=original[i+2],L=luma[k];
   let rr=r*1.65,gg=g*1.65,bb=b*1.65,ww=1.65;
   const chroma=r-b,red=clamp((r-g-19)/39,0,1)*clamp((r-b-15)/30,0,1);
   const mineral=clamp(1-Math.abs(r-b)/45,0,1)*clamp((L-95)/55,0,1),cool=clamp((g-r-2)/14,0,1);
   const range=(hd?40:66)+(mineral+cool)*11;
   for(let j=0;j<8;j++){
    const t=k+offsets[j],q=t*4;if(original[q+3]<220)continue;
    const diff=Math.abs(luma[t]-L)+.52*Math.abs(original[q]-original[q+2]-chroma);
    const weight=Math.max(0,1-diff/range)*(j<4?1:.77);
    rr+=weight*original[q];gg+=weight*original[q+1];bb+=weight*original[q+2];ww+=weight;
   }
   rr/=ww;gg/=ww;bb/=ww;
   const avg=.27*rr+.55*gg+.18*bb,lumMix=(hd?.28:.64+.12*mineral+.12*cool)*(1-.63*red),chromaMix=(hd?.45:.89)*(1-.64*red);
   const v=L+(avg-L)*lumMix;
   smooth[i]=v+(r-L)*(1-chromaMix)+(rr-avg)*chromaMix;
   smooth[i+1]=v+(g-L)*(1-chromaMix)+(gg-avg)*chromaMix;
   smooth[i+2]=v+(b-L)*(1-chromaMix)+(bb-avg)*chromaMix;
  }
  for(let k=0;k<count;k++){const i=k*4;luma[k]=.27*smooth[i]+.55*smooth[i+1]+.18*smooth[i+2]}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const k=y*w+x,i=k*4,alpha=original[i+3]/255;
   if(alpha<.025)continue;
   let np=0;
   if(npMask&&x>=npMask.x0&&x<npMask.x0+npMask.rw&&y>=npMask.y0&&y<npMask.y0+npMask.rh)
    np=npMask.coverage[(y-npMask.y0)*npMask.rw+x-npMask.x0];
   // Never recolor the nucleated NPCs or the previously refined NP matrix.
   if(np>.97)continue;
   const gx=x/step,gy=y/step,gxi=Math.floor(gx),gyi=Math.floor(gy),fu=gx-gxi,fv=gy-gyi,m=gyi*cols+gxi;
   const m0=m,m1=m+1,m2=m+cols,m3=m+cols+1;
   const a0=(1-fu)*(1-fv),a1=fu*(1-fv),a2=(1-fu)*fv,a3=fu*fv;
   const h0=field[m0],h1=field[m1],h2=field[m2],h3=field[m3];
   const af=(h0===1?a0:0)+(h1===1?a1:0)+(h2===1?a2:0)+(h3===1?a3:0);
   const ep=(h0===2?a0:0)+(h1===2?a1:0)+(h2===2?a2:0)+(h3===2?a3:0);
   const geoNp=(h0===3?a0:0)+(h1===3?a1:0)+(h2===3?a2:0)+(h3===3?a3:0);
   const r=smooth[i],g=smooth[i+1],b=smooth[i+2],L=luma[k],red=clamp((r-g-17)/38,0,1)*clamp((r-b-13)/31,0,1);
   // Source chroma helps resolve approximate geometric masks at narrow rims:
   // cyan cartilage is smooth; mineral and collagen retain fine porosity.
   const cool=clamp((g-r-3)/16,0,1)*clamp((b-r+1)/15,0,1);
   const cartilage=clamp(ep*.84+cool*.30,0,1)*(1-red),annulus=af*(1-cartilage)*(1-red),bone=(1-annulus)*(1-cartilage)*(1-red);
   let sum=L*2,n=2;
   const dist=sp*2;
   if(x>=dist&&x<w-dist&&y>=dist&&y<h-dist){
    for(let j=0;j<4;j++){
     const q=k+(j===0?-dist:j===1?dist:j===2?-dist*w:dist*w);
     if(original[q*4+3]<200)continue;
     const v=luma[q],weight=Math.max(.12,1-Math.abs(v-L)/82);sum+=v*weight;n+=weight;
    }
   }
   const detail=clamp(L-sum/n,-28,28);
   const gain=precleaned?.07:(hd?.27:.04)+bone*(hd?.25:.07)+annulus*(hd?.23:.10)-cartilage*.08-red*.10;
   // Subtle directional collagen bundles are anchored to the sampled
   // world-space surface, not the screen. Alternate lamellar angle and reduce
   // alignment with IDD. Avoid vascular branches and the NP/AF boundary.
   let fibers=0;
   if(af>.58&&red<.32&&np<.05&&alpha>.88){
    const interp=arr=>arr[m0]*a0+arr[m1]*a1+arr[m2]*a2+arr[m3]*a3;
    const rho=interp(radial),z=interp(axial),phi=interp(arc),face=interp(cut),d=grade/4;
    const lam=clamp(Math.floor((rho-.53)/.47*11),0,10),slope=lam%2===0?.60:-.60;
    const along=face>.22?rho*1.35:phi*.96;
    const crimp=.28*Math.sin(along*22+z*7)+.13*Math.sin(along*51-z*9);
    const phase=(z+(slope*(1-d*.43))*along)*TAU*14+crimp+d*.8*Math.sin(along*31+z*19);
    const fine=Math.sin(phase),coarse=Math.sin(phase*.36+.55*Math.sin(along*12));
    const strength=(5.4+2.4*face)*(1-.28*d)*clamp((af-.58)/.32,0,1);
    fibers=(fine*.62+coarse*.38)*strength*(1-red)*(1-cartilage);
   }
   // Studio illumination: brighter ivory ridge highlights and deeper, softly
   // graded recesses. Keep pressure/deformation geometry and alpha unchanged.
   const X=x/w-.5,Y=y/h-.5,light=1-.22*X-.25*Y;
   const centered=(L-128)/128,contrast=(.20+bone*.065+annulus*.045)*(1-Math.abs(centered)*.60);
   const toned=clamp((L+(L-128)*contrast+detail*gain+4.0+fibers)*light,0,255);
   const hot=clamp((toned-118)/124,0,1),shade=1-hot;
   const sat=1.00+cartilage*.01-bone*.09-annulus*.06-red*.08;
   // A denser ivory cortex, warm off-white collagen, blue-grey cartilage,
   // and deeper red vascular profiles improve material separation.
   const tintR=bone*(2.0+hot*4.8)+annulus*(9.0-2.0*grade/4)-cartilage*1.9+red*1.8,
    tintG=bone*(.4+hot*1.6)+annulus*(4.0-1.4*grade/4)+cartilage*.8-red*2.7,
    tintB=bone*(shade*2.8-hot*2.2)+annulus*(1.0-2.1*grade/4)+cartilage*5.0+red*.7;
   const blend=(1-Math.max(np,geoNp*.10))*(.82+.18*alpha);
   for(let c=0;c<3;c++){
    const value=toned+(smooth[i+c]-L)*sat+(c===0?tintR:c===1?tintG:tintB);
    p[i+c]=original[i+c]+blend*(value-original[i+c]);
   }
  }
  return p;
 }
 // Offline-only anisotropic optical texture: keep cell profiles and vessels
 // intact while adding fine matrix organization to the anatomical surfaces.
 function enhanceTissueTextures(p,w,h,view,angle,assembly=null){
  const m=anatomyMaterials(w,h,view,angle,assembly),{step,cols,field,radial,axial,arc,cut}=m;
  const grade=(MODES[view].grade||0)/4;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const k=(y*w+x)*4;if(p[k+3]<235)continue;
   const gx=x/step,gy=y/step,ix=Math.floor(gx),iy=Math.floor(gy),u=gx-ix,v=gy-iy,i=iy*cols+ix;
   const ids=[i,i+1,i+cols,i+cols+1],weights=[(1-u)*(1-v),u*(1-v),(1-u)*v,u*v];
   let np=0,af=0;for(let j=0;j<4;j++){if(field[ids[j]]===3)np+=weights[j];if(field[ids[j]]===1)af+=weights[j]}
   if(Math.max(np,af)<.68)continue;
   const r=p[k],g=p[k+1],b=p[k+2],L=.27*r+.55*g+.18*b;
   // Vessel branches and the labelled violet/green cell bodies retain their
   // original hues and internal nuclear contrast.
   const red=clamp((r-g-16)/22,0,1)*clamp((r-b-13)/28,0,1);
   const cell=clamp((b-g-2)/12,0,1)*clamp((r-g+7)/13,0,1)+clamp((g-b-10)/20,0,1)*clamp((g-r-12)/24,0,1);
   const mix=arr=>weights.reduce((n,a,j)=>n+a*arr[ids[j]],0);
   const rho=mix(radial),z=mix(axial),phi=mix(arc),face=mix(cut);
   let value=0,wr=0,wg=0,wb=0;
   if(np>.68&&view!=="intact"){
    const q=(x/w-.5)*MODES[view].scale, t=(y/h-.5)*MODES[view].scale*H/W;
    // Translucent hydrated gel shows soft, low-frequency variations in
    // matrix density; later stages reveal delicate disorganized fibrils.
    const broad=Math.sin(q*9+t*5+.7*Math.sin(t*12))*Math.cos(t*11-q*4);
    const ripple=Math.sin(q*34+t*22+1.6*Math.sin(q*10-t*8));
    const fine=Math.sin(t*115+q*38+2.1*Math.sin(q*16+t*8))*Math.sin(q*39-t*13);
    const weight=clamp((np-.68)/.25,0,1)*(1-clamp(cell,0,1))*(1-red);
    value+=(3.9*broad+1.6*ripple+(1.1+2.5*grade)*fine)*weight;
    // Soft subsurface light gives the hydrated material less of a flat,
    // painted appearance without making it glassy or transparent at the edge.
    const moisture=(1-grade)*Math.exp(-(((q+.20)/.49)**2+((t+.03)/.18)**2))*weight;
    value+=3.6*moisture;wr-=.8*moisture;wg+=1.4*moisture;wb+=2.1*moisture;
   }
   if(af>.68){
    const lam=clamp(Math.floor((rho-.53)/.47*11),0,10),slope=lam%2===0?.61:-.61;
    const along=face>.23?rho*1.35:phi*.96;
    const crimp=.39*Math.sin(along*22+z*6)+.19*Math.sin(along*47-z*13);
    const phase=(z+slope*(1-grade*.38)*along)*TAU*23+crimp+grade*.8*Math.sin(along*31+z*19);
    const bundles=.68*Math.sin(phase)+.32*Math.sin(phase*.41+.6*Math.sin(along*11));
    const striae=Math.sin(phase*1.87+.5*Math.sin(along*29));
    const weight=clamp((af-.68)/.25,0,1)*(1-red)*(1-clamp(cell,0,1));
    value+=(4.1*bundles+1.6*striae)*(1-.27*grade)*weight;
    // Slightly warmer collagen at the outer annulus, softer near the core.
    wr+=weight*(1.9+1.1*rho);wg+=weight*.62;wb-=weight*.7;
   }
   const dark=clamp((L-42)/60,0,1),light=clamp((245-L)/42,0,1),a=dark*light;
   p[k]+=a*(value+wr);p[k+1]+=a*(value+wg);p[k+2]+=a*(value+wb);
  }
  return p;
 }
 function renderAnatomyFrame(p,w,h,view,angle,assembly=null,precleaned=false){
  const state={};
  refineNpFrame(p,w,h,view,angle,assembly,state);
  return finishAnatomyFrame(p,w,h,view,angle,assembly,state.npMask,precleaned);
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
function anatomyBands(view,strain,rect,sw,sh,budget=76){
 const strips=Math.max(18,Math.min(budget,Math.round(rect.h/12))),bands=[];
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
 const lowPower=(root.navigator?.hardwareConcurrency||8)<=4||(root.navigator?.deviceMemory||8)<=4;
 const skipIntro=reduced||lowPower;
 const gradeBlend=root.createDiscGradeBlend?.(canvas,ctx,reduced,800);
 const loadButton=panel.querySelector("#disc-load"),loadPhase=panel.querySelector("#disc-load-phase");
 const state={loading:!reduced,loadTime:0,strain:0,view:skipIntro?"cutaway":"exploded",part:"np",angle:0,pose:0,zoom:1,spin:false,selected:false,phase:0,spinStart:0};
 let virtualGrade=0,morph=null;
 let pendingView=null,preferExploded=false,requestedGrade=0;
 let intro=skipIntro?"done":"waiting",introAssets=false,introVisible=false,introElapsed=0,booting=false;
 const atlases=new Map(),details=new Map();let active=false,visible=false,ready=false,failed=false,frame=0,last=0,drag=null,dirty=true,requestedView=0,currentFrameKey="",fadeStart=0,fadeFrom=null,lastDraw=null,lastPaint=0,detailTimer=0;
 function load(v,g,native=false){
  const key=v+":"+g+(native?":native":"");if(atlases.has(key)){const cached=atlases.get(key);atlases.delete(key);atlases.set(key,cached);return cached}
  const item={image:null,promise:null};item.promise=new Promise((resolve,reject)=>{const im=new Image();im.decoding="async";im.onload=()=>{item.image=im;resolve(im);request()};im.onerror=()=>{atlases.delete(key);reject(Error("Unable to load anatomical frame"))};im.src=v==="assemble"||native?atlasPath(v,g):motionPath(v,g)});
  // Every caller handles failures (including background prefetch).
  atlases.set(key,item);
  // Decoded 3600 x 1800 sheets are large. Keep only nearby pathological
  // groups in memory, particularly on mobile, rather than all four.
  if(v!=="assemble"){
   const limit=native?1:canvas.clientWidth<640?2:3,keys=[...atlases.keys()].filter(k=>k.startsWith(v+":")&&k!==key&&k.endsWith(":native")===native);
   while(keys.length>=limit){const victim=keys.shift();atlases.delete(victim)}
  }
  return item;
 }
 function pixelRatio(){return Math.min(root.devicePixelRatio||1,canvas.clientWidth<640?1.75:2)}
 function moving(){return !!drag||state.spin||Math.abs(state.angle-state.pose)>.003}
 function wantDetail(){return !moving()&&!gradeBlend?.active&&canvas.clientWidth*pixelRatio()*state.zoom>W}
 function loadDetail(v,index){
  const d=motionDetailFrame(v,index);if(!d)return null;
  const key=v+":"+index;if(details.has(key))return details.get(key);
  const item={...d,image:null,promise:null};
  item.promise=new Promise(resolve=>{const im=new Image();im.decoding="async";im.onload=()=>{item.image=im;resolve(im);request()};im.onerror=()=>resolve(null);im.src=d.path});
  details.set(key,item);
  if(details.size>5)details.delete(details.keys().next().value);
  return item;
 }
 // Request only the stationary view's detail image. Avoid downloading every
 // high-resolution angle concurrently with homepage content or while dragging.
 function prefetchDetail(v){
  root.clearTimeout?.(detailTimer);
  if(!wantDetail())return;
  const preload=()=>{
   if(!active||state.view!==v||intro!=="done"||!wantDetail())return;
   const f=motionFrame(v,state.pose);
   if(f.index%MOTION_FACTOR!==0)return; // preserve the exact in-between camera angle
   const index=f.index/MOTION_FACTOR;
   if(motionDetailFrame(v,index))loadDetail(v,index);
   else if(MODES[v].grade)load(v,Math.floor(index/PER),true).promise.catch(()=>{});
   request();
  };
  if(root.setTimeout)detailTimer=root.setTimeout(preload,180);else preload();
 }
 let prefetchId=0;
 function prefetch(v){
   const id=++prefetchId;
   let groups=MODES[v].count/PER,center=motionFrame(v,state.pose).group,order=[center,wrap(center-1,groups),wrap(center+1,groups)];
   if(canvas.clientWidth<640)order=order.slice(0,2);
   return order.reduce((p,g)=>p.then(()=>active&&state.view===v&&id===prefetchId?load(v,g).promise:undefined).catch(()=>{}),Promise.resolve())
 }
 function updateSpin(){spinButton.setAttribute("aria-pressed",String(state.spin));spinButton.setAttribute("aria-label",state.spin?"Pause automatic rotation":"Resume automatic rotation");spinButton.firstElementChild.textContent=state.spin?"Ⅱ":"▷"}
 function stop(){state.spin=false;updateSpin()}
 function request(){dirty=true;if(active&&ready&&!frame)frame=root.requestAnimationFrame(tick)}
 function displayState(view){
  views.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.discView===(isExploded(view)?"exploded":MODES[view].grade?"cutaway":view))));viewLabel.textContent=MODES[view].label
 }
 function finishIntro(){
  if(intro==="done")return;
  intro="done";state.view="cutaway";state.angle=state.pose=0;state.phase=0;state.selected=false;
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
  const angle=preserve?state.pose:0;
  // Commit the new severity only once its current view is decoded.
  load(v,motionFrame(v,angle).group).promise.then(()=>{
   if(id!==requestedView)return;
   if(preserve&&lastDraw&&v!==state.view&&!stage.classList.contains?.("disc-tissue-open")){
    gradeBlend?.capture();morph={from:virtualGrade,to:MODES[v].grade||0,view:state.view};
   }else if(!preserve){gradeBlend?.cancel();morph=null;virtualGrade=MODES[v].grade||0}
   state.view=v;state.angle=state.pose=angle;if(!preserve)state.phase=0;
   if(v==="intact"&&state.part==="np")selection("af",false);
   if(loadButton)loadButton.disabled=isExploded(v);displayState(v);hint.textContent="Drag to rotate · Hover over a tissue · Click a tissue to zoom in";
   stage.dataset.discGrade=String(MODES[v].grade||0);
   for(const key of atlases.keys())if(!key.startsWith(v+":")&&key!=="cutaway:0")atlases.delete(key);
   for(const key of details.keys())if(!key.startsWith(v+":"))details.delete(key);request();prefetch(v);prefetchDetail(v);
   panel.dispatchEvent?.(new CustomEvent("disc:grade-ready",{detail:{grade:MODES[v].grade||0}}));
  }).catch(()=>{if(id===requestedView){hint.textContent="Unable to load this view · Try again";panel.dispatchEvent?.(new CustomEvent("disc:grade-ready",{detail:{grade:MODES[state.view].grade||0}}))}});
 }
 function resize(){const r=pixelRatio(),w=Math.max(1,Math.round(canvas.clientWidth*r)),h=Math.max(1,Math.round(canvas.clientHeight*r));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="medium"}}
 function frameRect(){
  const factor=Math.min(canvas.width/W,canvas.height/H)*state.zoom*1.035;
  return{x:(canvas.width-W*factor)/2,y:(canvas.height-H*factor)/2,w:W*factor,h:H*factor}
 }
 function drawFrame(desc,alpha,rect,gradeDelta=0){
  if(!desc)return;ctx.globalAlpha=alpha;
  const sw=desc.w||W,sh=desc.h||H,strain=desc.view?state.strain:0;
  if(gradeDelta){
   for(const band of gradeWarpBands(desc.view,gradeDelta,rect,sw,sh,40,strain))ctx.drawImage(desc.image,desc.x,desc.y+band.srcY,sw,band.srcH,band.x,band.y,band.w,band.h);
  }else if(!strain||isExploded(desc.view))ctx.drawImage(desc.image,desc.x,desc.y,sw,sh,rect.x,rect.y,rect.w,rect.h);
  else{
   // Thin horizontal strips share a smooth strain field; tissue interiors,
   // including the rendered NP cells and AF lamellae, move with that field.
   for(const band of anatomyBands(desc.view,strain,rect,sw,sh,moving()?28:76))
    ctx.drawImage(desc.image,desc.x,desc.y+band.srcY,sw,band.srcH,band.x,band.y,band.w,band.h);
  }
  ctx.globalAlpha=1;
 }
 function drawVascularConnections(view,angle,rect,gradeDelta=0,assembly=null){
  if(!root.DiscVascularLinks||view==="intact")return;
  const m=MODES[view],gap=assembly===null?(isExploded(view)?1:0):1-assembly;
  const options={scale:assembly===null?m.scale:5.10-1.20*assembly,elevation:assembly===null?m.elevation:2.48+.02*assembly,gap,exploded:isExploded(view),assembly:assembly!==null};
  root.DiscVascularLinks.drawLinks(ctx,m.grade||0,angle,rect,options,(x,y)=>{
   const p=assembly===null?anatomyDeform(view,state.strain,x,y):{x,y};
   return {x:p.x,y:gradeDelta?gradeWarpY(view,gradeDelta,p.y):p.y};
  });
 }
 function drawAssembly(progress){
  resize();canvas.dataset.quality="base";const d=assemblyFrame(progress),rect=frameRect(),a=load("assemble",d.a.group),b=load("assemble",d.b.group);
  if(!a.image||!b.image){a.promise.catch(()=>{});b.promise.catch(()=>{});return}
  const first={...d.a,image:a.image};
  const second=d.mix>0?{...d.b,image:b.image}:null;
  if(!first||d.mix>0&&!second)return false;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  stage.classList.add("disc-drawn");
  drawFrame(first,1-d.mix,rect);
  if(d.mix>0){ctx.globalCompositeOperation="lighter";drawFrame(second,d.mix,rect);ctx.globalCompositeOperation="source-over"}
  const assembly=(d.a.index+d.mix)/(ASSEMBLY_COUNT-1);drawVascularConnections("cutaway",0,rect,0,assembly);
  positionCallouts(rect,0,assembly);
  return true;
 }
 function positionCallouts(rect,actualAngle,assembly=null,view=state.view){
  const w=canvas.clientWidth||canvas.width,h=canvas.clientHeight||canvas.height;
  if(!w||!h||stage.classList.contains?.("disc-tissue-open"))return;
  const r={x:rect.x*w/canvas.width,y:rect.y*h/canvas.height,w:rect.w*w/canvas.width,h:rect.h*h/canvas.height};
  for(const button of parts){
   const host=button.parentElement;if(!host)continue;
   const part=button.dataset.discPart,p=calloutProjection(view,actualAngle,part,{assembly,grade:assembly===null&&morph?virtualGrade:MODES[view]?.grade||0});
   const point=assembly===null?{...p,...anatomyDeform(view,state.strain,p.x,p.y)}:p;
   const g=leaderGeometry(point,r,w,h,part);
   host.style.setProperty("--anchor-x",g.x+"px");host.style.setProperty("--anchor-y",g.y+"px");
   host.style.setProperty("--label-x",g.lx+"px");host.style.setProperty("--label-y",g.ly+"px");
   host.style.setProperty("--leader-length",g.length+"px");host.style.setProperty("--leader-angle",g.angle+"rad");
   host.classList.toggle("disc-occluded",p.occluded);
  }
 }
 let waitingForFrame=false;
 function draw(ts){
  resize();
  const f=motionFrame(state.view,state.pose),item=load(state.view,f.group),rect=frameRect();
  const angle=f.angle,original=f.index/MOTION_FACTOR;
  let detail=null,native=null;
  if(wantDetail()&&Number.isInteger(original)){
   detail=details.get(state.view+":"+original);
   if(!detail?.image&&MODES[state.view].grade){
    const d=atlasAssetFrame(state.view,angle),sheet=atlases.get(state.view+":"+d.group+":native");
    if(sheet?.image)native={...d,image:sheet.image,angle,view:state.view};
   }
  }
  if(!item.image)item.promise.catch(()=>{});
  const desc=detail?.image?{...detail,angle,view:state.view}:native|| (item.image?{...f,image:item.image,view:state.view}:null);
  waitingForFrame=!desc;
  if(!desc){
   if(lastDraw&&!gradeBlend?.active){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    drawFrame(lastDraw,1,rect);drawVascularConnections(lastDraw.view,lastDraw.angle??0,rect);
    positionCallouts(rect,lastDraw.angle??0,null,lastDraw.view);
   }
   return;
  }
  const key=desc.view+":"+f.index+(desc.w===HD_W?":hd":":motion");
  if(key!==currentFrameKey){currentFrameKey=key;lastDraw=desc}
  const t=gradeBlend?.progress?.(ts)??1,grade=MODES[state.view].grade||0;
  virtualGrade=morph&&gradeBlend?.active?morph.from+(morph.to-morph.from)*t:grade;
  const gradeDelta=virtualGrade-grade;
  canvas.dataset.quality=desc.w===HD_W?"detail":"motion";
  ctx.clearRect(0,0,canvas.width,canvas.height);
  stage.classList.add("disc-drawn");
  let vascularAngle=desc.angle??angle;
  if(moving()&&!gradeBlend?.active&&!reduced&&!lowPower){
   const bracket=motionBracket(state.view,state.pose),left=load(state.view,bracket.a.group),right=load(state.view,bracket.b.group);
   if(left.image&&right.image&&bracket.mix>.035&&bracket.mix<.965){
    vascularAngle=state.pose;
    drawFrame({...bracket.a,image:left.image,view:state.view},1-bracket.mix,rect);
    ctx.globalCompositeOperation="lighter";
    drawFrame({...bracket.b,image:right.image,view:state.view},bracket.mix,rect);
    ctx.globalCompositeOperation="source-over";
   }else{
    if(!left.image)left.promise.catch(()=>{});if(!right.image)right.promise.catch(()=>{});
    drawFrame(desc,1,rect,gradeDelta);
   }
  }else drawFrame(desc,1,rect,gradeDelta);
  drawVascularConnections(state.view,vascularAngle,rect,gradeDelta);
  if(gradeBlend?.active&&morph){
   const previousDelta=virtualGrade-morph.from;
   gradeBlend.blend(ts,(snapshot,context)=>{
    if(Math.abs(previousDelta)<.001){context.drawImage(snapshot,0,0);return}
    // Warp the previous composite in the same vertical coordinate space.
    const warp=y=>Math.round(rect.y+gradeWarpY(morph.view,previousDelta,(y-rect.y)/rect.h)*rect.h);
    for(let i=0;i<40;i++){const y=canvas.height*i/40,next=canvas.height*(i+1)/40,dy=warp(y),ey=warp(next);
     if(ey>dy)context.drawImage(snapshot,0,y,canvas.width,next-y,0,dy,canvas.width,ey-dy);
    }
   });
  }else gradeBlend?.blend(ts);
  if(!gradeBlend?.active&&morph){morph=null;prefetchDetail(state.view)}
  positionCallouts(rect,moving()?state.pose:angle,null,state.view);
 }
 function tick(ts){
  frame=0;if(!active||!ready){last=0;return}const dt=last?Math.min(.08,(ts-last)/1000):0;last=ts;
  if(intro!=="done"){
   if(intro==="waiting"&&introAssets&&introVisible){intro="playing";introElapsed=0;viewLabel.textContent="Assembling disc";hint.textContent="Assembling the disc…"}
   if(intro==="playing"){
    if(!visible){last=0;return}
    const next=Math.min(ASSEMBLY_DURATION,introElapsed+dt*1000);
    if(drawAssembly(next/ASSEMBLY_DURATION))introElapsed=next;
    if(introElapsed>=ASSEMBLY_DURATION){finishIntro();return}
    frame=root.requestAnimationFrame(tick);
   }else {drawAssembly(0);last=0}
   return;
  }
  const wasMoving=moving();
  const loadActive=visible&&state.loading&&!isExploded(state.view)&&!stage.classList.contains?.("disc-tissue-open")&&!wasMoving&&!gradeBlend?.active;
  if(loadActive){state.loadTime=(state.loadTime+dt)%12;state.strain=anatomyStrain(state.loadTime);dirty=true}
  if(loadPhase){const label=isExploded(state.view)?"":!state.loading?"Loading paused":state.loadTime<1||state.loadTime>=11?"Resting":state.loadTime<6?"Gentle compression · AF tension":"Relaxation · NP rehydration";if(loadPhase.textContent!==label)loadPhase.textContent=label}
  if(visible&&state.spin&&!drag&&!waitingForFrame&&!gradeBlend?.active){state.phase+=dt*.40;state.angle=state.spinStart+.62*Math.sin(state.phase);state.selected=false;dirty=true}
  if(Math.abs(state.angle-state.pose)>.003){
   state.pose=reduced?state.angle:state.pose+(state.angle-state.pose)*(1-Math.exp(-Math.max(dt,.012)/(drag?.038:.055)));
   if(Math.abs(state.angle-state.pose)<.003)state.pose=state.angle;
   dirty=true;
  }
  if(wasMoving&&!moving())prefetchDetail(state.view);
  if(dirty||fadeFrom||gradeBlend?.active){
   // Interactive pointer input is immediate; passive loading uses a 30 fps budget.
   if(moving()||(!loadActive&&!gradeBlend?.active)||ts-lastPaint>=30){draw(ts);dirty=false;lastPaint=ts}
  }
  if(visible&&((state.spin&&!waitingForFrame)||Math.abs(state.angle-state.pose)>.003||loadActive||gradeBlend?.active))frame=root.requestAnimationFrame(tick);else last=0;
 }
 function zoom(n){finishIntro();stop();state.zoom=clamp(state.zoom*n,.72,1.55);request();prefetchDetail(state.view)}
 function reset(){finishIntro();state.loadTime=0;state.strain=0;state.angle=state.pose=0;state.phase=0;state.zoom=1;state.selected=false;request();prefetchDetail(state.view)}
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
 panel.addEventListener?.("disc:pause",()=>{gradeBlend?.cancel();hideTooltip();finishIntro();stop();request()});
 panel.addEventListener?.("disc:grade",e=>changeView(gradeView(e.detail.grade,preferExploded),false,true));
 views.forEach(b=>b.addEventListener("click",()=>changeView(b.dataset.discView==="intact"?"intact":gradeView(requestedGrade,b.dataset.discView==="exploded"),false,false)));
 spinButton.addEventListener("click",()=>{finishIntro();state.spin=!state.spin;state.phase=0;state.spinStart=state.pose;state.selected=false;updateSpin();request();if(!state.spin){state.angle=snapMotionAngle(state.view,state.pose);prefetchDetail(state.view)}});updateSpin();
 panel.querySelector("#disc-zoom-in").addEventListener("click",()=>zoom(1.14));panel.querySelector("#disc-zoom-out").addEventListener("click",()=>zoom(1/1.14));panel.querySelector("#disc-reset").addEventListener("click",reset);
 const tooltip=panel.querySelector("#disc-tissue-tooltip");
 let hoverEvent=null,hoverFrame=0;
 function hideTooltip(){hoverEvent=null;if(hoverFrame)root.cancelAnimationFrame(hoverFrame);hoverFrame=0;if(tooltip)tooltip.hidden=true}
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
  const p=anatomyUndeform(lastDraw.view,state.strain,x,y);return tissueAt(lastDraw.view,lastDraw.angle??0,p.x,p.y);
 }
 function hoverCanvas(e){hoverEvent=e;const part=hitAt(e);if(!part){if(tooltip)tooltip.hidden=true;return}const b=stage.getBoundingClientRect();showTooltip(part,e.clientX-b.left,e.clientY-b.top)}
 if(loadButton){
  function loadStatus(){loadButton.textContent=state.loading?"Loading on":"Loading off";loadButton.setAttribute("aria-pressed",String(state.loading));loadButton.setAttribute("aria-label",state.loading?"Pause disc loading":"Resume disc loading");loadButton.title=state.loading?"Pause disc loading":"Resume disc loading"}
  loadStatus();loadButton.addEventListener("click",()=>{state.loading=!state.loading;loadStatus();request()});
 }
 canvas.addEventListener("pointerleave",hideTooltip);
 for(const b of parts){
  const show=()=>{hoverEvent=null;if(!tooltip)return;const a=b.getBoundingClientRect(),r=stage.getBoundingClientRect();showTooltip(b.dataset.discPart,a.left-r.left,a.bottom-r.top)};
  b.addEventListener("pointerenter",show);b.addEventListener("pointerleave",hideTooltip);b.addEventListener("focus",show);b.addEventListener("blur",hideTooltip);
  b.addEventListener("click",()=>{selection(b.dataset.discPart);hideTooltip()});
 }
 function turn(sign){finishIntro();hideTooltip();stop();state.angle+=sign*TAU/MODES[state.view].count;request();prefetch(state.view);prefetchDetail(state.view)}
 panel.querySelector("#disc-turn-left")?.addEventListener("click",()=>turn(-1));
 panel.querySelector("#disc-turn-right")?.addEventListener("click",()=>turn(1));
 canvas.addEventListener("pointerdown",e=>{hideTooltip();if(e.button!==0)return;finishIntro();gradeBlend?.cancel();morph=null;drag={id:e.pointerId,x:e.clientX,startX:e.clientX,startY:e.clientY};stop();state.selected=false;canvas.setPointerCapture(e.pointerId);request()});
 canvas.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId){if(e.pointerType!=="touch"){hoverEvent=e;if(!hoverFrame)hoverFrame=root.requestAnimationFrame(()=>{hoverFrame=0;if(hoverEvent)hoverCanvas(hoverEvent)})}return;}state.angle+=(e.clientX-drag.x)*.010;drag.x=e.clientX;request()});
 function end(e){
  if(!drag||drag.id!==e.pointerId)return;
  const click=e.type==="pointerup"&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<7;
  drag=null;state.angle=snapMotionAngle(state.view,state.angle);request();prefetch(state.view);prefetchDetail(state.view);
  if(click&&ready&&state.view!=="intact"){
   const part=hitAt(e);if(part){
    selection(part);panel.dispatchEvent(new CustomEvent("disc:micro",{detail:{part}}));
   }
  }
 }
 canvas.addEventListener("pointerup",end);canvas.addEventListener("pointercancel",end);canvas.addEventListener("lostpointercapture",end);
 canvas.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight","+","=","-"].includes(e.key))return;e.preventDefault();finishIntro();stop();state.selected=false;
 if(e.key==="ArrowLeft")state.angle-=TAU/MODES[state.view].count;if(e.key==="ArrowRight")state.angle+=TAU/MODES[state.view].count;if(e.key==="+"||e.key==="=")zoom(1.14);if(e.key==="-")zoom(1/1.14);request();prefetchDetail(state.view)});
 if("IntersectionObserver" in root){
  new IntersectionObserver(entries=>{active=entries[0].isIntersecting;if(active){start();request();if(ready&&intro==="done"){prefetchDetail(state.view)}}else{if(frame)root.cancelAnimationFrame(frame);frame=0;last=0}},{rootMargin:"200px 0px"}).observe(stage);
  // Animation starts only once the model itself, not merely its preloading margin, is visible.
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;introVisible=visible&&entries[0].intersectionRatio>=.24;if(visible){start();request()}},{threshold:[0,.24]}).observe(stage);
 }else {active=true;visible=true;introVisible=true;start()}
 if("ResizeObserver" in root)new ResizeObserver(()=>{request();if(ready&&lastDraw){resize();positionCallouts(frameRect(),lastDraw.angle??0,null,lastDraw.view)}}).observe(stage);else root.addEventListener("resize",request)
}
if(typeof module==="object"&&module.exports)module.exports={MODES,PARTS,atlasFrame,atlasAssetFrame,atlasPath,projection,wrap,assemblyFrame,ASSEMBLY_COUNT,detailFrame,DETAIL_FRAMES,calloutProjection,leaderGeometry,tissueAt,anatomyStrain,anatomyDeform,anatomyUndeform,isExploded,gradeView,anatomyBands,NP_STAGES,npCellsAt,npCamera,npProject,npCoverage,refineNpFrame,finishAnatomyFrame,renderAnatomyFrame,enhanceTissueTextures,MOTION_FACTOR,motionFrame,motionBracket,snapMotionAngle,motionPath,motionDetailFrame,gradeWarpY,gradeWarpBands};
if(typeof document!=="undefined")init()
})(typeof window==="undefined"?globalThis:window);


