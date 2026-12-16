/* Original procedural disc geometry and WebGL renderer. No external models, APIs or dependencies. */
(function (root) {
  "use strict";
  const PI=Math.PI, TAU=2*PI, clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const sub=(a,b)=>a.map((x,i)=>x-b[i]), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], norm=a=>{const d=Math.hypot(...a)||1;return a.map(v=>v/d)}, dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
  // Elliptical, subtly kidney-shaped lumbar disc outline, with a slight posterior indentation.
  function outline(a,r,y){
    const notch=1-.09*Math.exp(-Math.pow(Math.sin((a-PI)/2)/.24,2));
    const shape=1+.022*Math.cos(3*a)+.012*Math.sin(5*a);
    return [1.30*r*Math.sin(a)*shape, y, .94*r*Math.cos(a)*notch*shape];
  }
  function mesh(){return {vertices:[],indices:[]}}
  // Parametric surface with smooth local normals. Vertex data: position, normal, UV.
  function surface(m,nu,nv,fn,sign=1){
    const offset=m.vertices.length/8;
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
      const u=i/nu,v=j/nv,p=fn(u,v),du=sub(fn(Math.min(1,u+.0001),v),fn(Math.max(0,u-.0001),v)),dv=sub(fn(u,Math.min(1,v+.0001)),fn(u,Math.max(0,v-.0001)));
      let n=norm(cross(du,dv)).map(x=>x*sign);if(Math.hypot(...n)<.01)n=[0,1,0];
      m.vertices.push(...p,...n,u,v);
    }
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const k=offset+j*(nu+1)+i; m.indices.push(k,k+1,k+nu+1,k+1,k+nu+2,k+nu+1)}
  }
  // One concentric annular lamella, with bulging lateral wall and solid cut faces.
  function ring(a0,a1,inner,outer,h,center,cut,bulge=.032,curvature=.028){
    const m=mesh(), a=u=>a0+(a1-a0)*u;
    const rad=(r,t)=>r*(1+bulge*Math.sin(PI*t));
    const height=(r,t)=>center+(t-.5)*(h+curvature*(1-r));
    const p=(u,r,t)=>outline(a(u),rad(r,t),height(r,t));
    surface(m,92,12,(u,v)=>p(u,outer,v),1);
    if(inner>.001)surface(m,92,9,(u,v)=>p(u,inner,v),-1);
    surface(m,92,5,(u,v)=>p(u,inner+(outer-inner)*v,1),-1);
    surface(m,92,5,(u,v)=>p(u,inner+(outer-inner)*v,0),1);
    if(cut)for(const u of [0,1])surface(m,6,10,(s,t)=>p(u,inner+(outer-inner)*s,t),u===0?1:-1);
    return m;
  }
  // Hydrated core is a shallow ellipsoid, full rather than cut away so its volume is apparent.
  function core(){
    const m=mesh();
    surface(m,92,42,(u,v)=>{
      const a=u*TAU, ph=.001+(PI-.002)*v, r=.565*Math.sin(ph), p=outline(a,r,.245*Math.cos(ph));
      p[2]-=.065;return p;
    },-1);return m;
  }
  function createGeometry(view){
    const cut=view!=="intact", a0=cut?PI*.29:0, a1=cut?TAU-PI*.29:TAU;
    const parts=[];
    const palette=[[.69,.47,.34],[.77,.56,.39],[.63,.43,.31],[.79,.61,.43],[.70,.48,.33],[.84,.65,.47],[.66,.44,.32],[.75,.53,.37],[.78,.56,.39]];
    const layers=9;
    for(let i=0;i<layers;i++){
      const inner=.53+i*.47/layers, outer=.53+(i+1)*.47/layers;
      // The layers have narrow grooves. Outer bands follow the same contiguous anatomy.
      parts.push({part:"af",kind:1,color:palette[i],offset:0,mesh:ring(a0,a1,inner+.002,outer-.002,.49+(i%3)*.007,0,cut,.035,.025)});
    }
    parts.push({part:"np",kind:2,color:[.22,.69,.65],offset:0,mesh:core()});
    parts.push({part:"ep",kind:3,color:[.65,.76,.72],offset:-1,mesh:ring(0,TAU,0,1.005,.09,-.315,false,.014,.007)});
    parts.push({part:"ep",kind:3,color:[.72,.83,.78],offset:1,mesh:ring(a0,a1,0,1.005,.09,.315,cut,.014,.007)});
    return parts;
  }
  const vert=`attribute vec3 aPos; attribute vec3 aNormal; attribute vec2 aUV;
uniform vec3 uRight,uUp,uForward; uniform vec2 uScale; uniform float uDistance,uOffset,uZoom;
varying vec3 vNormal,vLocal,vView; varying vec2 vUV;
void main(){vec3 p=aPos+vec3(0.,uOffset,0.); float x=dot(p,uRight), y=dot(p,uUp), z=dot(p,uForward); float w=uDistance-z;
gl_Position=vec4(x*uScale.x*uZoom,y*uScale.y*uZoom,(w-2.0)*.09,w);
vNormal=vec3(dot(aNormal,uRight),dot(aNormal,uUp),dot(aNormal,uForward));vLocal=aPos;vUV=aUV;vView=vec3(-x,-y,w);}`;
  const frag=`precision mediump float; varying vec3 vNormal,vLocal,vView;varying vec2 vUV;
uniform vec3 uColor;uniform float uKind,uSelected;
float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec3 n=normalize(vNormal), eye=normalize(vView);float d=max(dot(n,normalize(vec3(-.55,.77,.72))),0.);
float fill=max(dot(n,normalize(vec3(.68,.05,.66))),0.);float rim=pow(1.-max(dot(n,eye),0.),2.8);
vec3 halfv=normalize(normalize(vec3(-.55,.77,.72))+eye);
float f=noise(vLocal*26.)*.55+noise(vLocal*63.)*.30+noise(vLocal*128.)*.15; vec3 base=uColor;
float spec=pow(max(dot(n,halfv),0.),uKind==2.?32.:18.);float rough=.20;
if(uKind==1.){float a=atan(vLocal.x/1.30,vLocal.z/.94);float radial=length(vec2(vLocal.x/1.30,vLocal.z/.94));float fibers=sin(a*88.+vLocal.y*89.+sin(a*9.)*1.4);float crossfib=sin(a*78.-vLocal.y*82.);float grain=.86+.07*fibers+.045*crossfib+.13*f;float lam=sin(radial*420.+f*1.5);base*=grain*(.96+.05*lam);rough=.13;}
if(uKind==2.){float micro=noise(vLocal*12.);base*=.85+.25*micro+.12*f;spec*=1.9;rough=.28;}
if(uKind==3.){base*=.85+.24*f;rough=.20;}
vec3 c=base*(.25+.72*d+.15*fill)+vec3(.20,.33,.34)*rim*.34+vec3(.85,.94,.89)*spec*rough;
c+=uSelected*(base*.115+vec3(.025,.055,.045)*rim); c=pow(clamp(c,0.,1.),vec3(.86));gl_FragColor=vec4(c,1.);}`;
  function shader(gl,type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const err=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw Error(err)}return sh}
  function renderer(canvas,gl){
    const pg=gl.createProgram(), vs=shader(gl,gl.VERTEX_SHADER,vert),fs=shader(gl,gl.FRAGMENT_SHADER,frag);gl.attachShader(pg,vs);gl.attachShader(pg,fs);gl.linkProgram(pg);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(pg,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pg));
    gl.useProgram(pg);gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
    const A=Object.fromEntries(["aPos","aNormal","aUV"].map(k=>[k,gl.getAttribLocation(pg,k)]));
    const U=Object.fromEntries(["uRight","uUp","uForward","uScale","uDistance","uOffset","uZoom","uColor","uKind","uSelected"].map(k=>[k,gl.getUniformLocation(pg,k)]));
    const cache={};
    function model(view){
      const key=view==="intact"?"intact":"cutaway";
      if(!cache[key])cache[key]=createGeometry(key).map(p=>{
        const vb=gl.createBuffer(),ib=gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(p.mesh.vertices),gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(p.mesh.indices),gl.STATIC_DRAW);
        return {...p,vb,ib,count:p.mesh.indices.length};
      });return cache[key];
    }
    return function draw(s){
      const ratio=Math.min(root.devicePixelRatio||1,1.65),w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(pg);
      const forward=[Math.sin(s.yaw)*Math.cos(s.pitch),Math.sin(s.pitch),Math.cos(s.yaw)*Math.cos(s.pitch)],right=norm(cross([0,1,0],forward)),up=cross(forward,right);
      gl.uniform3fv(U.uRight,right);gl.uniform3fv(U.uUp,up);gl.uniform3fv(U.uForward,forward);
      const aspect=w/h;const scale=3.25/Math.max(1,1.20/aspect);gl.uniform2f(U.uScale,scale/aspect,scale);gl.uniform1f(U.uDistance,4.65);gl.uniform1f(U.uZoom,s.zoom);
      for(const p of model(s.view)){
        gl.bindBuffer(gl.ARRAY_BUFFER,p.vb);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,p.ib);
        for(const [k,n,o] of [["aPos",3,0],["aNormal",3,12],["aUV",2,24]])if(A[k]>=0){gl.enableVertexAttribArray(A[k]);gl.vertexAttribPointer(A[k],n,gl.FLOAT,false,32,o)}
        gl.uniform1f(U.uOffset,p.offset*s.explode);gl.uniform3fv(U.uColor,p.color);gl.uniform1f(U.uKind,p.kind);gl.uniform1f(U.uSelected,p.part===s.part?1:0);
        gl.drawElements(gl.TRIANGLES,p.count,gl.UNSIGNED_SHORT,0);
      }
    };
  }
  const PARTS={
    np:{title:"Nucleus pulposus",desc:"The hydrated central tissue helps distribute compressive loads. Loss of its cellular and matrix homeostasis is central to disc degeneration.",link:"Explore disc cell biology",href:"research.html#progenitors"},
    af:{title:"Annulus fibrosus",desc:"Concentric collagen-rich lamellae surround the nucleus pulposus and resist tensile forces. Their integrity is crucial to the mechanical function of the disc.",link:"Explore regenerative therapeutics",href:"research.html#therapeutics"},
    ep:{title:"Cartilaginous endplates",desc:"Thin layers at the superior and inferior interfaces help transmit loads and provide a route for nutrient transport between the vertebral bodies and disc.",link:"Explore clinical translation",href:"research.html#measurement"}
  };
  function init(){
    const panel=document.querySelector(".disc-experience");if(!panel)return;
    const stage=panel.querySelector("#disc-stage"),canvas=panel.querySelector("#disc-canvas"), hint=panel.querySelector("#disc-hint"),viewLabel=panel.querySelector("#disc-view-label");
    const partButtons=[...panel.querySelectorAll("[data-disc-part]")],viewButtons=[...panel.querySelectorAll("[data-disc-view]")],spin=panel.querySelector("#disc-spin");
    const reduced=root.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const s={view:"cutaway",part:"np",yaw:.40,pitch:.56,zoom:1.05,explode:0,spin:!reduced,phase:0};
    let draw=null, visible=false, frame=0,last=0,drag=null,dirty=true,ready=false;
    function updateSpin(){spin.setAttribute("aria-pressed",String(s.spin));spin.setAttribute("aria-label",s.spin?"Pause automatic rotation":"Resume automatic rotation");spin.firstElementChild.textContent=s.spin?"Ⅱ":"▷"}
    function request(){dirty=true;if(visible&&ready&&!frame)frame=root.requestAnimationFrame(tick)}
    function tick(ts){
      frame=0;if(!visible||!ready)return;
      const dt=last?Math.min(.05,(ts-last)/1e3):0;last=ts;
      const target=s.view==="exploded"?.50:0, priorExplosion=s.explode;
      if(reduced)s.explode=target;else s.explode+=(target-s.explode)*(1-Math.exp(-dt*7));
      if(Math.abs(target-s.explode)<.001)s.explode=target;
      if(s.spin&&!drag){s.phase+=dt*.39;s.yaw=.40+Math.sin(s.phase)*.48}
      if(dirty||s.spin||priorExplosion!==s.explode){draw(s);dirty=false}
      if(s.spin||s.explode!==target)frame=root.requestAnimationFrame(tick);else last=0;
    }
    function view(v){
      if(!ready||!["cutaway","intact","exploded"].includes(v))return;s.view=v;
      if(v==="intact"&&s.part==="np")selectPart("af",false);
      viewButtons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.discView===v)));
      viewLabel.textContent={cutaway:"Cutaway view",intact:"Intact view",exploded:"Exploded view"}[v];request()
    }
    function selectPart(p,changeView=true){
      if(!PARTS[p])return;s.part=p;const d=PARTS[p];
      partButtons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.discPart===p)));
      panel.querySelector("#disc-part-title").textContent=d.title;panel.querySelector("#disc-part-description").textContent=d.desc;
      const link=panel.querySelector("#disc-part-link");link.href=d.href;link.textContent=d.link+" ↗";
      if(changeView&&p==="np"&&s.view==="intact")view("cutaway");request()
    }
    partButtons.forEach(b=>b.addEventListener("click",()=>selectPart(b.dataset.discPart)));
    viewButtons.forEach(b=>b.addEventListener("click",()=>view(b.dataset.discView)));
    function stopSpin(){s.spin=false;updateSpin()}
    function zoomBy(n){s.zoom=clamp(s.zoom*n,.65,1.6);request()}
    panel.querySelector("#disc-zoom-in").addEventListener("click",()=>zoomBy(1.13));panel.querySelector("#disc-zoom-out").addEventListener("click",()=>zoomBy(1/1.13));
    panel.querySelector("#disc-reset").addEventListener("click",()=>{s.yaw=.40;s.pitch=.56;s.zoom=1.05;s.phase=0;request()});
    spin.addEventListener("click",()=>{s.spin=!s.spin;s.phase=0;updateSpin();request()});updateSpin();
    canvas.addEventListener("pointerdown",e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};stopSpin();canvas.setPointerCapture(e.pointerId)});
    canvas.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;s.yaw+=dx*.009;s.pitch=clamp(s.pitch+dy*.008,-1.12,1.25);drag.x=e.clientX;drag.y=e.clientY;request()});
    function end(e){if(drag&&e.pointerId===drag.id)drag=null}
    canvas.addEventListener("pointerup",end);canvas.addEventListener("pointercancel",end);canvas.addEventListener("lostpointercapture",end);
    canvas.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","+","=","-"].includes(e.key))return;e.preventDefault();stopSpin();if(e.key==="ArrowLeft")s.yaw-=.13;if(e.key==="ArrowRight")s.yaw+=.13;if(e.key==="ArrowUp")s.pitch=clamp(s.pitch+.12,-1.12,1.25);if(e.key==="ArrowDown")s.pitch=clamp(s.pitch-.12,-1.12,1.25);if(e.key==="+"||e.key==="=")zoomBy(1.13);if(e.key==="-")zoomBy(1/1.13);request()});
    function fallback(){ready=false;stage.classList.remove("disc-ready");viewLabel.textContent="Anatomical illustration";stage.querySelector(".disc-live").lastChild.textContent=" Anatomical illustration";hint.textContent="3D rendering is unavailable on this device";viewButtons.forEach(b=>b.disabled=true);if(frame)root.cancelAnimationFrame(frame);frame=0;last=0;}
    function start(){
      if(ready)return;
      try{const gl=canvas.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:false});if(!gl)throw Error("WebGL unavailable");draw=renderer(canvas,gl);ready=true;stage.classList.add("disc-ready");stage.querySelector(".disc-live").lastChild.textContent=" Interactive 3D model";hint.textContent="Drag to rotate · Select a view below";draw(s);request()}catch(e){fallback()}
    }
    canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();fallback()});
    canvas.addEventListener("webglcontextrestored",()=>{viewButtons.forEach(b=>b.disabled=false);start();view(s.view)});
    if("IntersectionObserver" in root){new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible){start();request()}else{if(frame)root.cancelAnimationFrame(frame);frame=0;last=0}},{rootMargin:"180px 0px"}).observe(stage)}
    else{visible=true;start()}
    if("ResizeObserver" in root)new ResizeObserver(()=>request()).observe(stage);else root.addEventListener("resize",request);
  }
  if(typeof module==="object"&&module.exports)module.exports={createGeometry,outline,ring,core,PARTS,vert,frag};
  if(typeof document!=="undefined")init();
})(typeof window==="undefined"?globalThis:window);
