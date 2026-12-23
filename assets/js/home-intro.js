/* Molecular reconstruction: sample the genuine hero artwork into a finite point field.
   A short orbital assembly resolves into the illustration, then a light sweep reveals
   the full-detail source. No external assets, loading screens or blocking UI. */
(function(){
  'use strict';
  const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
  const ease=v=>{v=clamp(v);return v*v*(3-2*v)};
  const mix=(a,b,v)=>a+(b-a)*v;
  const TAU=Math.PI*2;
  const timeline={scatter:340,assemble:1530,scanStart:1540,scanEnd:2350,end:2580};
  function crop(iw,ih,w,h){
    const ratio=Math.max(w/iw,h/ih),sw=w/ratio,sh=h/ratio;
    return {sx:(iw-sw)/2,sy:(ih-sh)/2,sw,sh};
  }
  function particleProgress(elapsed,delay){
    return ease((elapsed-timeline.scatter-delay)/(timeline.assemble-timeline.scatter-delay));
  }
  function scanProgress(elapsed){return ease((elapsed-timeline.scanStart)/(timeline.scanEnd-timeline.scanStart))}
  if(typeof module!=='undefined')module.exports={crop,particleProgress,scanProgress,timeline};
  if(typeof document==='undefined')return;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const dataSaver=window.matchMedia('(prefers-reduced-data: reduce)').matches||navigator.connection?.saveData;
  const hero=document.querySelector('.home-hero');
  const scene=document.getElementById('home-scene');
  const figure=scene?.querySelector('.home-science-art');
  const img=figure?.querySelector('img');
  if(!hero||!scene||!figure||!img||motion.matches||dataSaver)return;

  let running=false,frame=0,layer=null,button=null,started=0,initialWidth=0,initialHeight=0,fadeTimer=0;
  const beginAt=performance.now();
  let initialObserver=null;
  const visible=()=>{
    const r=figure.getBoundingClientRect();
    return r.width>100&&r.height>90&&r.bottom>0&&r.top<innerHeight;
  };
  function revealButton(){
    if(!button){
      button=document.createElement('button');
      button.type='button';button.className='home-intro-replay';
      button.textContent='↻';button.setAttribute('aria-label','Replay disc reconstruction animation');
      button.title='Replay disc reconstruction';
      button.addEventListener('click',()=>start(true));
      scene.append(button);
    }
    button.disabled=running;button.hidden=motion.matches||dataSaver;
  }
  function clean(){
    if(frame)cancelAnimationFrame(frame);frame=0;
    if(fadeTimer)clearTimeout(fadeTimer);fadeTimer=0;
    if(layer)layer.remove();layer=null;
    running=false;hero.classList.remove('home-assembly-active');
    if(button){button.disabled=false;button.hidden=motion.matches||dataSaver}
  }
  function finish(){
    if(!running)return;
    layer?.classList.add('is-finishing');
    fadeTimer=setTimeout(()=>{clean();revealButton()},260);
  }
  // Seeded random positions make the entrance reproducible, with no user tracking.
  function generator(){
    let seed=473109;
    return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  }
  function sample(w,h){
    const n=Math.min(112,Math.max(60,Math.round(w/5.8)));
    const m=Math.min(100,Math.max(36,Math.round(n*h/w)));
    const scratch=document.createElement('canvas');scratch.width=n;scratch.height=m;
    const ctx=scratch.getContext('2d',{willReadFrequently:true});if(!ctx)return null;
    const cut=crop(img.naturalWidth,img.naturalHeight,w,h);
    ctx.drawImage(img,cut.sx,cut.sy,cut.sw,cut.sh,0,0,n,m);
    const pixels=ctx.getImageData(0,0,n,m).data;
    const random=generator(),groups=new Map();
    const step=Math.min(w/n,h/m),mobile=w<440;
    for(let y=0;y<m;y++)for(let x=0;x<n;x++){
      const p=(y*n+x)*4,r=pixels[p],g=pixels[p+1],b=pixels[p+2];
      const luminance=.22*r+.68*g+.10*b;
      if(luminance<23||(luminance<43&&random()<.59))continue;
      // A small quantized colour palette keeps large point clouds inexpensive to draw.
      const quantize=v=>Math.min(255,Math.round((v*1.13+7)/24)*24);
      const color='rgb('+quantize(r)+','+quantize(g)+','+quantize(b)+')';
      if(!groups.has(color))groups.set(color,[]);
      const tx=(x+.5)*w/n,ty=(y+.5)*h/m;
      const phase=random()*TAU,orbit=.19+random()*.30,tilt=(random()-.5)*.73;
      groups.get(color).push({tx,ty,phase,orbit,tilt,delay:random()*255,
        size:step*(.22+random()*.22)*(mobile?1.07:1),speed:.65+random()*.65});
    }
    return {groups,cut};
  }
  function start(replay=false){
    if(running||motion.matches||dataSaver||!img.naturalWidth||!img.naturalHeight)return;
    // Don't unexpectedly start an intro after the visitor has left the hero.
    if(!visible()||(!replay&&performance.now()-beginAt>2000)){revealButton();return}
    const rect=figure.getBoundingClientRect(),w=rect.width,h=rect.height;
    if(w<100||h<90){revealButton();return}
    let data;
    try{data=sample(w,h)}catch(_){return}
    if(!data||!data.groups.size)return;
    const cv=document.createElement('canvas');cv.className='home-assembly-canvas';cv.setAttribute('aria-hidden','true');
    const ctx=cv.getContext('2d',{alpha:false});if(!ctx)return;
    const dpr=Math.min(window.devicePixelRatio||1,1.7);
    cv.width=Math.max(1,Math.round(w*dpr));cv.height=Math.max(1,Math.round(h*dpr));
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const background=ctx.createRadialGradient(w*.52,h*.48,0,w*.52,h*.48,Math.max(w,h)*.75);
    background.addColorStop(0,'#123442');background.addColorStop(.42,'#0b1f2e');background.addColorStop(1,'#070f1b');
    const {groups,cut}=data;
    initialWidth=w;initialHeight=h;running=true;layer=cv;
    hero.classList.add('home-assembly-active');if(button)button.disabled=true;
    figure.append(cv);
    started=performance.now();
    function paint(t){
      frame=0;if(!running||motion.matches||document.hidden||!visible()){clean();revealButton();return}
      const ms=t-started;
      ctx.globalAlpha=1;ctx.fillStyle=background;ctx.fillRect(0,0,w,h);
      const activation=ease(ms/210);
      const scan=scanProgress(ms);
      const cx=w*.51,cy=h*.48,scale=Math.min(w,h);
      const expansion=mix(.40,1,ease(ms/410));
      // Draw two ephemeral orbital traces. They fade before the full image is revealed.
      if(ms<timeline.assemble){
        ctx.globalAlpha=.24*activation*(1-ease((ms-670)/810));ctx.strokeStyle='#73dacf';ctx.lineWidth=.75;
        for(let i=0;i<2;i++){
          ctx.beginPath();ctx.ellipse(cx,cy,scale*(.30+i*.105)*expansion,scale*(.15+i*.052)*expansion,(i===0?-.32:.36)+ms*.00008,0,TAU);ctx.stroke();
        }
      }
      ctx.globalAlpha=activation;
      for(const [color,list] of groups){
        ctx.fillStyle=color;ctx.beginPath();
        for(const p of list){
          const prog=particleProgress(ms,p.delay);
          const angle=p.phase+ms*.0020*p.speed;
          const rr=scale*p.orbit*expansion;
          const ex=Math.cos(angle)*rr,ey=Math.sin(angle)*rr*.42;
          const x0=cx+ex*Math.cos(p.tilt)-ey*Math.sin(p.tilt);
          const y0=cy+ex*Math.sin(p.tilt)+ey*Math.cos(p.tilt);
          const x=mix(x0,p.tx,prog),y=mix(y0,p.ty,prog);
          const size=p.size*mix(.7,1.06,prog);
          if(scan>0&&x<scan*w-1)continue;
          ctx.moveTo(x+size,y);ctx.arc(x,y,size,0,TAU);
        }
        ctx.fill();
      }
      ctx.globalAlpha=1;
      if(scan>0){
        // The scan replaces the constructed point image with the actual illustration.
        const edge=scan*w;
        ctx.save();ctx.beginPath();ctx.rect(0,0,edge+1,h);ctx.clip();
        ctx.drawImage(img,cut.sx,cut.sy,cut.sw,cut.sh,0,0,w,h);ctx.restore();
        if(scan<.999){
          const width=Math.max(12,w*.075);
          const shine=ctx.createLinearGradient(edge-width,0,edge+width*.5,0);
          shine.addColorStop(0,'rgba(122,241,226,0)');
          shine.addColorStop(.58,'rgba(126,255,231,.25)');
          shine.addColorStop(.67,'rgba(218,255,249,.64)');
          shine.addColorStop(1,'rgba(122,241,226,0)');
          ctx.fillStyle=shine;ctx.fillRect(Math.max(0,edge-width),0,width*1.5,h);
        }
      }
      if(ms>=timeline.end){finish();return}
      frame=requestAnimationFrame(paint);
    }
    paint(started);
    // Fade in from the existing artwork; avoid an abrupt flash if the image loaded first.
    requestAnimationFrame(()=>{if(layer===cv)cv.classList.add('is-visible')});
  }
  function interrupt(){if(running){clean();revealButton()}}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()});
  motion.addEventListener?.('change',()=>{if(motion.matches)interrupt();if(button)button.hidden=motion.matches});
  if('ResizeObserver' in window){
    new ResizeObserver(()=>{
      if(!running)return;const r=figure.getBoundingClientRect();
      if(Math.abs(r.width-initialWidth)>3||Math.abs(r.height-initialHeight)>3)interrupt();
    }).observe(figure);
  }
  // Do not keep animation alive after scrolling away.
  if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{if(!e.isIntersecting)interrupt()},{threshold:.01}).observe(figure);
  // On narrow screens the artwork may sit below the fold. Play once when it
  // first comes into view, rather than spending the animation offscreen.
  function autoStart(){
    const r=figure.getBoundingClientRect();
    const showing=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));
    if(showing>=Math.min(110,r.height*.2)){start();return}
    if(!('IntersectionObserver' in window)){revealButton();return}
    initialObserver=new IntersectionObserver(([entry])=>{
      if(entry.intersectionRatio<.18)return;
      initialObserver.disconnect();initialObserver=null;
      start(true);
    },{threshold:.18});
    initialObserver.observe(figure);
  }
  // The locally hosted artwork is already prioritized; avoid delaying real content.
  if(img.complete&&img.naturalWidth)autoStart();
  else img.addEventListener('load',autoStart,{once:true});
})();
