/* Standalone project-page media and accessible publication scrolling. */
(()=>{
 'use strict';
 const page=document.querySelector('.topic-page');if(!page)return;
 const track=page.querySelector('.topic-paper-track'),controls=page.querySelector('.topic-carousel-controls');
 if(track&&controls){
  const buttons=[...controls.querySelectorAll('button')];
  const update=()=>{
   const max=track.scrollWidth-track.clientWidth;
   controls.hidden=max<5;
   buttons[0].disabled=track.scrollLeft<3;
   buttons[1].disabled=track.scrollLeft>=max-3;
  };
  buttons.forEach(b=>b.addEventListener('click',()=>{
   const item=track.querySelector('.topic-paper-card');
   if(!item)return;
   track.scrollBy({left:Number(b.dataset.carouselDir)*(item.getBoundingClientRect().width+12),
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }));
  track.addEventListener('scroll',update,{passive:true});
  if('ResizeObserver' in window)new ResizeObserver(update).observe(track);
  else window.addEventListener('resize',update);
  update();
 }
 if(!('HTMLDialogElement' in window))return;
 const dialog=document.createElement('dialog');
 dialog.className='topic-lightbox';dialog.setAttribute('aria-labelledby','topic-image-heading');
 dialog.innerHTML='<header><strong id="topic-image-heading"></strong><button type="button" aria-label="Close illustration" autofocus>×</button></header><img alt=""><p></p>';
 document.body.append(dialog);
 if(!dialog.showModal)return;
 const figure=page.querySelector('.project-art'),img=dialog.querySelector('img'),label=dialog.querySelector('strong'),note=dialog.querySelector('p');
 if(!figure)return;
 figure.setAttribute('aria-haspopup','dialog');
 figure.addEventListener('click',ev=>{
  if(ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey||ev.button!==0)return;
  ev.preventDefault();img.src=figure.href;img.alt=figure.querySelector('img').alt;
  label.textContent=figure.closest('figure').querySelector('figcaption').textContent;
  note.textContent=(figure.dataset.note||'')+' AI-assisted conceptual illustration; not to scale.';
  dialog.showModal();
 });
 dialog.querySelector('button').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',ev=>{if(ev.target===dialog)dialog.close()});
})();
