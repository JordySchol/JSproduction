/* Accessible, native-scrolling carousel for curated publication figures. */
(() => {
  'use strict';
  const carousel=document.querySelector('.featured-carousel');
  if(!carousel)return;
  const slides=[...carousel.querySelectorAll('.featured-slide')];
  const dots=[...document.querySelectorAll('.featured-carousel-dots button')];
  const prev=document.querySelector('.featured-carousel-prev');
  const next=document.querySelector('.featured-carousel-next');
  const count=document.querySelector('.featured-carousel-counter');
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  let index=0;
  const clamp=n=>Math.max(0,Math.min(slides.length-1,n));
  const update=i=>{
    index=clamp(i);
    dots.forEach((dot,n)=>dot.setAttribute('aria-current',n===index?'true':'false'));
    if(count)count.textContent=String(index+1).padStart(2,'0')+' / '+String(slides.length).padStart(2,'0');
    if(prev)prev.disabled=index===0;
    if(next)next.disabled=index===slides.length-1;
  };
  const go=i=>{
    const n=clamp(i);
    carousel.scrollTo({left:slides[n].offsetLeft-slides[0].offsetLeft,behavior:reduce.matches?'auto':'smooth'});
    update(n);
  };
  prev?.addEventListener('click',()=>go(index-1));
  next?.addEventListener('click',()=>go(index+1));
  dots.forEach((dot,i)=>dot.addEventListener('click',()=>go(i)));
  carousel.addEventListener('keydown',event=>{
    if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
      event.preventDefault();go(index+(event.key==='ArrowRight'?1:-1));
    }else if(event.key==='Home'){event.preventDefault();go(0)}
    else if(event.key==='End'){event.preventDefault();go(slides.length-1)}
  });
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
    const showFallback=()=>{
      img.style.display='none';
      img.setAttribute('aria-hidden','true');
      const fallback=img.parentElement.querySelector('.featured-figure-fallback');
      if(fallback){fallback.hidden=false;fallback.style.display='grid';}
      img.parentElement.classList.add('figure-unavailable');
    };
    img.addEventListener('error',showFallback);
    if(img.complete&&!img.naturalWidth)showFallback();
  });
  update(0);
})();
