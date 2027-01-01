/* Manual editorial carousel: preserve reading time, switch slides without layout jumps. */
(() => {
  'use strict';
  const section=document.querySelector('.editorial-features');
  if(!section)return;
  const stage=section.querySelector('.feature-stage');
  const slides=[...stage.querySelectorAll('.feature-card')];
  const dots=[...section.querySelectorAll('.feature-indicators button')];
  const count=section.querySelector('.feature-count');
  let index=0;
  const wrap=i=>(i+slides.length)%slides.length;
  function show(i){
    index=wrap(i);
    slides.forEach((slide,n)=>{
      const active=n===index;
      slide.classList.toggle('is-active',active);
      slide.inert=!active;
      slide.setAttribute('aria-hidden',String(!active));
    });
    dots.forEach((dot,n)=>dot.setAttribute('aria-current',String(n===index)));
    count.textContent=String(index+1).padStart(2,'0')+' / '+String(slides.length).padStart(2,'0');
  }
  section.querySelector('.feature-prev').addEventListener('click',()=>show(index-1));
  section.querySelector('.feature-next').addEventListener('click',()=>show(index+1));
  dots.forEach((dot,i)=>dot.addEventListener('click',()=>show(i)));
  stage.addEventListener('keydown',event=>{
    if(event.target!==stage)return;
    if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();show(index+(event.key==='ArrowRight'?1:-1))}
    else if(event.key==='Home'){event.preventDefault();show(0)}
    else if(event.key==='End'){event.preventDefault();show(slides.length-1)}
  });
  let touch=null;
  stage.addEventListener('touchstart',event=>{if(event.touches.length===1)touch=[event.touches[0].clientX,event.touches[0].clientY]},{passive:true});
  stage.addEventListener('touchend',event=>{
    if(!touch)return;
    const end=event.changedTouches[0],dx=end.clientX-touch[0],dy=end.clientY-touch[1];touch=null;
    if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.4)show(index+(dx<0?1:-1));
  },{passive:true});
  stage.addEventListener('touchcancel',()=>{touch=null},{passive:true});
  let dialog,returnFocus;
  function enlarge(button){
    if(!('HTMLDialogElement' in window)||typeof HTMLDialogElement.prototype.showModal!=='function'){
      window.open(button.closest('figure').querySelector('figcaption a').href,'_blank','noopener,noreferrer');return;
    }
    if(!dialog){
      dialog=document.createElement('dialog');dialog.className='feature-image-dialog';dialog.setAttribute('aria-labelledby','feature-dialog-title');
      dialog.innerHTML='<div class="feature-dialog-bar"><h2 id="feature-dialog-title"></h2><button class="feature-dialog-close" aria-label="Close figure" type="button">×</button></div><img alt=""><div class="feature-dialog-footer"><a target="_blank" rel="noopener noreferrer">Open original figure source ↗</a></div>';
      document.body.append(dialog);
      dialog.querySelector('button').addEventListener('click',()=>dialog.close());
      dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
      dialog.addEventListener('close',()=>returnFocus?.focus());
    }
    const frame=button.closest('figure'),image=button.querySelector('img');
    returnFocus=button;
    dialog.classList.toggle('is-illustration',frame.classList.contains('is-illustration'));
    dialog.querySelector('h2').textContent=frame.querySelector('.feature-caption').textContent;
    const enlarged=dialog.querySelector('img');enlarged.src=image.currentSrc||image.src;enlarged.alt=image.alt;
    dialog.querySelector('a').href=frame.querySelector('figcaption a').href;
    dialog.querySelector('a').textContent=frame.classList.contains('has-supplied-figure')?'Open study source ↗':'Open original figure source ↗';
    dialog.showModal();
  }
  slides.forEach(slide=>{
    const frame=slide.querySelector('figure'),button=frame.querySelector('button'),img=button.querySelector('img'),caption=frame.querySelector('.feature-caption');
    const local=img.dataset.localFallback;
    const supplied=img.hasAttribute('data-featured-local');
    frame.classList.toggle('is-illustration',!supplied);
    function fallback(){
      if(!frame.classList.contains('is-illustration')){
        frame.classList.add('is-illustration');img.alt='Conceptual illustration associated with the featured publication';caption.textContent='Study illustration';img.src=local;
      }else{button.hidden=true;caption.textContent='Figure available from the original source'}
    }
    img.addEventListener('error',fallback);
    if(!supplied&&window.SitePrivacy?.allows('external')&&img.dataset.externalSrc){
      frame.classList.remove('is-illustration');img.referrerPolicy='no-referrer';img.alt=img.dataset.externalAlt||img.alt;caption.textContent=caption.dataset.originalCaption;img.src=img.dataset.externalSrc;
    }
    if(img.complete&&!img.naturalWidth)fallback();
    button.addEventListener('click',()=>enlarge(button));
  });
  show(0);
  section.classList.add('is-ready');
})();
