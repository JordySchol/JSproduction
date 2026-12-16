/* Accessible single-card publication carousel with gentle, pause-on-interaction autoplay. */
(() => {
  'use strict';
  const carousel=document.querySelector('.featured-carousel');
  if(!carousel)return;
  const slides=[...carousel.querySelectorAll('.featured-slide')];
  const dots=[...document.querySelectorAll('.featured-carousel-dots button')];
  const prev=document.querySelector('.featured-carousel-prev');
  const next=document.querySelector('.featured-carousel-next');
  const count=document.querySelector('.featured-carousel-counter');
  const region=carousel.closest('.featured-publications')||carousel.parentElement;
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  const DELAY=9000;
  let index=0,timer=0,hovered=false,focused=false,visible=true;
  const clamp=n=>Math.max(0,Math.min(slides.length-1,n));
  function update(i){
    index=clamp(i);
    dots.forEach((dot,n)=>dot.setAttribute('aria-current',n===index?'true':'false'));
    if(count)count.textContent=String(index+1).padStart(2,'0')+' / '+String(slides.length).padStart(2,'0');
    if(prev)prev.disabled=index===0;
    if(next)next.disabled=index===slides.length-1;
  }
  function go(i){
    const n=clamp(i);
    carousel.scrollTo({left:slides[n].offsetLeft-slides[0].offsetLeft,behavior:reduce.matches?'auto':'smooth'});
    update(n);
  }
  function pause(){if(timer){clearInterval(timer);timer=0}}
  function mayPlay(){
    return slides.length>1&&!reduce.matches&&!hovered&&!focused&&visible&&
      !document.hidden&&!region.hidden;
  }
  function sync(){
    pause();
    if(mayPlay())timer=window.setInterval(()=>{
      if(!mayPlay()){pause();return}
      go((index+1)%slides.length);
    },DELAY);
  }
  function manual(i){go(i);sync()}
  prev?.addEventListener('click',()=>manual(index-1));
  next?.addEventListener('click',()=>manual(index+1));
  dots.forEach((dot,i)=>dot.addEventListener('click',()=>manual(i)));
  carousel.addEventListener('keydown',event=>{
    if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
      event.preventDefault();manual(index+(event.key==='ArrowRight'?1:-1));
    }else if(event.key==='Home'){event.preventDefault();manual(0)}
    else if(event.key==='End'){event.preventDefault();manual(slides.length-1)}
  });
  region.addEventListener('pointerenter',()=>{hovered=true;sync()});
  region.addEventListener('pointerleave',()=>{hovered=false;sync()});
  region.addEventListener('focusin',()=>{focused=true;sync()});
  region.addEventListener('focusout',event=>{
    if(!event.relatedTarget||!region.contains(event.relatedTarget)){focused=false;sync()}
  });
  region.addEventListener('touchstart',()=>{hovered=true;sync()},{passive:true});
  region.addEventListener('touchend',()=>{hovered=false;sync()},{passive:true});
  document.addEventListener('visibilitychange',sync);
  reduce.addEventListener?.('change',sync);
  if('IntersectionObserver' in window){
    const io=new IntersectionObserver(entries=>{
      visible=entries[0]?.isIntersecting??true;sync();
    },{threshold:0.1});
    io.observe(region);
  }
  let scheduled=false;
  carousel.addEventListener('scroll',()=>{
    if(scheduled)return;
    scheduled=true;
    requestAnimationFrame(()=>{
      scheduled=false;
      let closest=0,dist=Infinity;
      slides.forEach((slide,i)=>{
        const delta=Math.abs((slide.offsetLeft-slides[0].offsetLeft)-carousel.scrollLeft);
        if(delta<dist){closest=i;dist=delta}
      });
      update(closest);
    });
  },{passive:true});
  carousel.querySelectorAll('.featured-figure img').forEach(img=>{
    const frame=img.closest('.featured-figure');
    const fit=()=>{if(!img.naturalWidth||!img.naturalHeight)return;const ratio=img.naturalWidth/img.naturalHeight;const slide=frame.closest('.featured-slide');slide.style.setProperty('--figure-ratio',ratio);slide.style.setProperty('--figure-column',Math.max(29,Math.min(59,ratio*43))+'%');slide.classList.toggle('figure-landscape',ratio>1.65);};img.addEventListener('load',fit);if(img.complete)fit();
    const remoteAllowed=window.SitePrivacy?.allows('external');
    if(!remoteAllowed && img.dataset.externalSrc){
      frame.classList.add('figure-local-fallback');
      const caption=frame.querySelector('.featured-figure-caption');
      if(caption)caption.textContent='Study illustration · Open the original paper ↗';
    }
    const showFallback=()=>{
      const frame=img.closest('.featured-figure');
      if(!frame.classList.contains('figure-local-fallback')&&img.dataset.localFallback){
        frame.classList.add('figure-local-fallback');
        img.alt='Conceptual illustration associated with the featured publication';
        img.src=img.dataset.localFallback;
        const caption=frame.querySelector('.featured-figure-caption');
        if(caption)caption.textContent='Study illustration · Open the original paper ↗';
        return;
      }
      img.style.display='none';
      img.setAttribute('aria-hidden','true');
      const fallback=frame.querySelector('.featured-figure-fallback');
      if(fallback){fallback.hidden=false;fallback.style.display='grid'}
      frame.classList.add('figure-unavailable');
    };
    img.addEventListener('error',showFallback);
    if(remoteAllowed && img.dataset.externalSrc){
      img.referrerPolicy='no-referrer';
      img.alt=img.dataset.externalAlt||img.alt;
      const caption=frame.querySelector('.featured-figure-caption');
      if(caption?.dataset.externalCaption) caption.textContent=caption.dataset.externalCaption+' ↗';
      img.src=img.dataset.externalSrc;
    }
    if(img.complete&&!img.naturalWidth)showFallback();
  });
  update(0);sync();
})();
