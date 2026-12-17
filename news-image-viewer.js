/* Image viewer for illustrated/photo news cards. Images and story links remain usable without JS. */
(()=>{
 'use strict';
 if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return;
 let dialog=null,img=null,status=null,previous=null;
 function build(){
  if(dialog)return;
  const template=document.createElement('template');
  template.innerHTML="<dialog class=\"site-pdf-dialog news-image-dialog\" id=\"news-image-dialog\" aria-labelledby=\"news-image-title\">\n <div class=\"site-pdf-bar\"><h2 class=\"site-pdf-title\" id=\"news-image-title\">News image</h2><div class=\"site-pdf-controls\"><a id=\"news-image-original\" href=\"#\" target=\"_blank\" rel=\"noopener noreferrer\">Open image ↗</a><button type=\"button\" id=\"news-image-close\" aria-label=\"Close image viewer\" title=\"Close image viewer\">×</button></div></div>\n <div class=\"site-pdf-body\">\n  <div class=\"news-image-stage\"><img id=\"news-image-full\" class=\"news-image-full\" alt=\"\"><p id=\"news-image-status\" class=\"news-image-status\" role=\"status\" hidden>Image unavailable. Use the Open image link to retry.</p></div>\n  <aside class=\"site-pdf-meta\" id=\"news-image-meta\" aria-label=\"News announcement details\"><div class=\"site-pdf-meta-heading\">News announcement</div><div class=\"site-pdf-meta-content\">\n   <div id=\"news-image-date\" class=\"news-image-date\"></div><span class=\"news-image-category\" id=\"news-image-category\"></span>\n   <p class=\"news-image-story\" id=\"news-image-summary\"></p><p class=\"news-image-caption\" id=\"news-image-caption\" hidden></p>\n   <a class=\"site-pdf-publisher\" id=\"news-image-source\" href=\"#\" target=\"_blank\" rel=\"noopener noreferrer\" hidden><span id=\"news-image-source-label\">Related information</span><span aria-hidden=\"true\">↗</span></a>\n  </div></aside>\n </div>\n</dialog>";
  dialog=template.content.firstElementChild;document.body.append(dialog);
  img=dialog.querySelector('#news-image-full');status=dialog.querySelector('#news-image-status');
  img.addEventListener('error',()=>{if(dialog.open)status.hidden=false});
  img.addEventListener('load',()=>{status.hidden=true});
  dialog.querySelector('#news-image-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{
   if(event.target!==dialog)return;
   const r=dialog.getBoundingClientRect();
   if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
  });
  dialog.addEventListener('close',()=>{
   img.removeAttribute('src');img.alt='';status.hidden=true;
   document.body.classList.remove('site-pdf-modal-open');
   if(previous&&document.contains(previous))previous.focus({preventScroll:true});
   previous=null;
  });
 }
 function text(id,value){dialog.querySelector('#'+id).textContent=value||''}
 document.addEventListener('click',event=>{
  if(event.defaultPrevented||(typeof event.button==='number'&&event.button!==0)||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const link=event.target instanceof Element?event.target.closest('a[data-news-image]'):null;
  if(!link)return;
  const card=link.closest('.news-card'),sourceImage=link.querySelector('img');
  if(!card||!sourceImage)return;
  let imageUrl;
  try{imageUrl=new URL(link.href,document.baseURI)}catch(_){return}
  if(imageUrl.origin!==new URL(document.baseURI).origin||!/[.](?:jpe?g|png|webp|gif|svg|avif)$/i.test(imageUrl.pathname))return;
  const source=card.querySelector('a.news-story-content-link[href],.news-content a.news-link[href],.news-paper-links a[href]');
  const heading=card.querySelector('h3')?.textContent?.trim()||'News image';
  build();if(dialog.open)return;
  text('news-image-title',heading);text('news-image-date',card.querySelector('time')?.textContent?.trim()||'');
  const category=card.dataset.newsCategory||'News';text('news-image-category',category);
  const meta=dialog.querySelector('#news-image-meta');meta.dataset.category=category;meta.scrollTop=0;
  text('news-image-summary',card.querySelector('.news-content p')?.textContent?.trim()||'');
  const caption=link.dataset.imageCaption||sourceImage.alt;
  text('news-image-caption',caption);dialog.querySelector('#news-image-caption').hidden=!caption;
  const sourceLink=dialog.querySelector('#news-image-source');
  sourceLink.hidden=!source;
  if(source){sourceLink.href=source.href;text('news-image-source-label',(source.querySelector('.news-link')?.textContent||source.textContent||'Related information').trim().replace(/\s*↗\s*$/,''))}
  dialog.querySelector('#news-image-original').href=imageUrl.href;
  try{dialog.showModal()}catch(_){return}
  event.preventDefault();previous=link;document.body.classList.add('site-pdf-modal-open');
  status.hidden=true;img.alt=sourceImage.alt||heading;img.src=imageUrl.href;
  dialog.querySelector('#news-image-close').focus();
 });
})();
