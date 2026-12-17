/* Shared, progressively enhanced reader for locally hosted publications.
   Links retain real PDF hrefs, including on mobile and with JavaScript disabled. */
(()=>{
 'use strict';
 if(window.SitePdfReader)return;
 window.SitePdfReader=true;
 const root=new URL('assets/papers/',document.baseURI);
 let dialog=null,frame=null,title=null,openLink=null,downloadLink=null,fallback=null,closeButton=null,previous=null;
 function build(){
  if(dialog)return;
  const template=document.createElement('template');
  template.innerHTML="<dialog class=\"site-pdf-dialog\" id=\"site-pdf-dialog\" aria-labelledby=\"site-pdf-title\">\n  <div class=\"site-pdf-bar\">\n    <h2 id=\"site-pdf-title\" class=\"site-pdf-title\">Publication PDF</h2>\n    <div class=\"site-pdf-controls\">\n      <a id=\"site-pdf-open\" href=\"#\" target=\"_blank\" rel=\"noopener noreferrer\">Open in new tab ↗</a>\n      <a id=\"site-pdf-download\" href=\"#\" download>Download PDF ↓</a>\n      <button type=\"button\" id=\"site-pdf-close\" aria-label=\"Close PDF reader\" title=\"Close PDF reader\">×</button>\n    </div>\n  </div>\n  <div class=\"site-pdf-framewrap\"><iframe id=\"site-pdf-frame\" class=\"site-pdf-frame\" title=\"Publication PDF reader\" src=\"about:blank\"></iframe></div>\n  <p class=\"site-pdf-footer\">If your browser cannot embed the PDF, <a id=\"site-pdf-fallback\" href=\"#\" target=\"_blank\" rel=\"noopener noreferrer\">open the original PDF</a>.</p>\n</dialog>";
  dialog=template.content.firstElementChild;
  document.body.append(dialog);
  frame=dialog.querySelector('#site-pdf-frame');
  title=dialog.querySelector('#site-pdf-title');
  openLink=dialog.querySelector('#site-pdf-open');
  downloadLink=dialog.querySelector('#site-pdf-download');
  fallback=dialog.querySelector('#site-pdf-fallback');
  closeButton=dialog.querySelector('#site-pdf-close');
  closeButton.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{
   if(event.target!==dialog)return;
   const r=dialog.getBoundingClientRect();
   if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
  });
  dialog.addEventListener('close',()=>{
   frame.src='about:blank';
   document.body.classList.remove('site-pdf-modal-open');
   if(previous&&document.contains(previous))previous.focus({preventScroll:true});
   previous=null;
  });
 }
 function paperUrl(link){
  if(!link.getAttribute('href'))return null;
  let url;
  try{url=new URL(link.getAttribute('href'),document.baseURI)}catch(_){return null}
  // Restrict the embedded viewer to the site's own hosted publication PDFs.
  if(url.origin!==root.origin||!url.pathname.startsWith(root.pathname))return null;
  const name=url.pathname.slice(root.pathname.length);
  if(!/^[a-z0-9_-]+[.]pdf$/i.test(name))return null;
  url.hash='';
  return url;
 }
 function prefersNativeReader(){
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  return ios||navigator.pdfViewerEnabled===false||typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function';
 }
 // Delegation also covers the publication buttons added dynamically after startup.
 document.addEventListener('click',event=>{
  if(event.defaultPrevented||(typeof event.button==='number'&&event.button!==0)||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const link=event.target instanceof Element?event.target.closest('a[href]'):null;
  if(!link||link.closest('.site-pdf-dialog')||link.hasAttribute('download'))return;
  const url=paperUrl(link);
  if(!url||prefersNativeReader())return;
  const heading=(link.dataset.pdfTitle||link.closest('.news-card')?.querySelector('h3')?.textContent||link.closest('.archive-record')?.querySelector('.pub-title')?.textContent||'Publication PDF').trim();
  build();
  if(dialog.open)return;
  title.textContent=heading;frame.title='PDF reader: '+heading;
  openLink.href=downloadLink.href=fallback.href=url.href;
  try{dialog.showModal()}catch(_){return} // If embedding is unsupported, follow the original link.
  event.preventDefault();
  previous=link;
  document.body.classList.add('site-pdf-modal-open');
  frame.src=url.href+'#view=FitH';
  closeButton.focus();
 });
})();
