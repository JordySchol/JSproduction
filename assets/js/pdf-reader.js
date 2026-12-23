/* Shared, progressively enhanced reader for locally hosted publications.
   Links retain real PDF hrefs, including on mobile and with JavaScript disabled. */
(()=>{
 'use strict';
 if(window.SitePdfReader)return;
 window.SitePdfReader=true;
 const root=new URL('assets/papers/',document.baseURI);
 let dialog=null,frame=null,title=null,openLink=null,downloadLink=null,fallback=null,closeButton=null,previous=null;
 let metadataCache=null, selection=0;
 function build(){
  if(dialog)return;
  const template=document.createElement('template');
  template.innerHTML="<dialog class=\"site-pdf-dialog\" id=\"site-pdf-dialog\" aria-labelledby=\"site-pdf-title\">\n <div class=\"site-pdf-bar\">\n  <h2 id=\"site-pdf-title\" class=\"site-pdf-title\">Publication PDF</h2>\n  <div class=\"site-pdf-controls\"><a id=\"site-pdf-open\" href=\"#\" target=\"_blank\" rel=\"noopener noreferrer\">Open in new tab ↗</a><a id=\"site-pdf-download\" href=\"#\" download>Download PDF ↓</a><button type=\"button\" id=\"site-pdf-close\" aria-label=\"Close PDF reader\" title=\"Close PDF reader\">×</button></div>\n </div>\n <div class=\"site-pdf-body\">\n  <div class=\"site-pdf-framewrap\"><iframe id=\"site-pdf-frame\" class=\"site-pdf-frame\" title=\"Publication PDF reader\" src=\"about:blank\"></iframe></div>\n  <aside class=\"site-pdf-meta\" id=\"site-pdf-meta\" aria-label=\"Publication details\" data-collapsed=\"true\">\n   <div class=\"site-pdf-meta-heading\">Publication details</div>\n   <button type=\"button\" class=\"site-pdf-meta-toggle\" id=\"site-pdf-meta-toggle\" aria-expanded=\"false\" aria-controls=\"site-pdf-meta-content\">Publication details <span aria-hidden=\"true\">⌄</span></button>\n   <div class=\"site-pdf-meta-content\" id=\"site-pdf-meta-content\">\n    <dl class=\"site-pdf-facts\">\n     <div><dt>Journal</dt><dd id=\"site-pdf-journal\">Loading…</dd></div>\n     <div><dt>Published</dt><dd id=\"site-pdf-date\">Loading…</dd></div>\n     <div><dt>Authors</dt><dd id=\"site-pdf-authors\">Loading…</dd></div>\n    </dl>\n    <a class=\"site-pdf-publisher\" id=\"site-pdf-publisher\" href=\"#\" target=\"_blank\" rel=\"noopener noreferrer\" hidden>Publisher website <span aria-hidden=\"true\">↗</span></a>\n    <div class=\"site-pdf-doi\" id=\"site-pdf-doi\" hidden></div>\n    <div class=\"site-pdf-metrics\" id=\"site-pdf-metrics\" hidden>\n     <div class=\"site-pdf-metrics-heading\">Research impact</div>\n     <div id=\"site-pdf-badge-wrap\" class=\"site-pdf-badge-wrap\" hidden></div>\n     <div class=\"site-pdf-metric-links\"><a id=\"site-pdf-dimensions\" href=\"#\" target=\"_blank\" rel=\"noopener noreferrer\">Dimensions ↗</a><a id=\"site-pdf-altmetric\" href=\"#\" target=\"_blank\" rel=\"noopener noreferrer\">Altmetric ↗</a></div>\n     <p class=\"site-pdf-metrics-note\" id=\"site-pdf-metrics-note\" hidden>Live badges require external services permission.</p>\n    </div>\n   </div>\n  </aside>\n </div>\n <p class=\"site-pdf-footer\">If your browser cannot embed the PDF, <a id=\"site-pdf-fallback\" href=\"#\" target=\"_blank\" rel=\"noopener noreferrer\">open the original PDF</a>.</p>\n</dialog>";
  dialog=template.content.firstElementChild;
  document.body.append(dialog);
  frame=dialog.querySelector('#site-pdf-frame');
  title=dialog.querySelector('#site-pdf-title');
  openLink=dialog.querySelector('#site-pdf-open');
  downloadLink=dialog.querySelector('#site-pdf-download');
  fallback=dialog.querySelector('#site-pdf-fallback');
  closeButton=dialog.querySelector('#site-pdf-close');
  closeButton.addEventListener('click',()=>dialog.close());
  const meta=dialog.querySelector('#site-pdf-meta'),toggle=dialog.querySelector('#site-pdf-meta-toggle');
  toggle.addEventListener('click',()=>{
   const collapsed=meta.dataset.collapsed==='true';
   meta.dataset.collapsed=String(!collapsed);
   toggle.setAttribute('aria-expanded',String(collapsed));
  });
  dialog.addEventListener('click',event=>{
   if(event.target!==dialog)return;
   const r=dialog.getBoundingClientRect();
   if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
  });
  dialog.addEventListener('close',()=>{
   frame.src='about:blank';
   selection++;
   dialog.querySelector('#site-pdf-badge-wrap').replaceChildren();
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

 function setText(id,value){
  dialog.querySelector('#'+id).textContent=value||'Not available';
 }
 function localMetadata(){
  if(!metadataCache){
   metadataCache=fetch('data/pdf-reader-metadata.json?v=20261217metadata',{credentials:'same-origin'})
    .then(r=>{if(!r.ok)throw Error('metadata unavailable');return r.json()})
    .then(data=>data?.records||{}).catch(()=>{metadataCache=null;return {}});
  }
  return metadataCache;
 }
 function formatDate(record){
  const date=record?.published,precision=record?.precision;
  if(date&&/^\d{4}-\d{2}-\d{2}$/.test(date)){
   if(precision==='year')return date.slice(0,4);
   const parsed=new Date(date+'T00:00:00Z');
   if(!Number.isNaN(parsed.getTime())){
    return new Intl.DateTimeFormat('en-GB',{year:'numeric',month:'long',...(precision==='day'?{day:'numeric'}:{}),timeZone:'UTC'}).format(parsed);
   }
  }
  return record?.year?String(record.year):'Not available';
 }
 function getFallback(link){
  const row=link.closest('.archive-record'),news=link.closest('.news-card');
  const doi=row?.dataset.doi||news?.querySelector('a[href^="https://doi.org/"]')?.getAttribute('href')?.replace(/^https:\/\/doi\.org\//i,'');
  return {doi:doi?.toLowerCase(),journal:row?.querySelector('.pub-journal')?.textContent?.trim(),year:row?.dataset.year||news?.dataset.newsYear};
 }
 function safeDoi(value){
  const clean=String(value||'').trim().toLowerCase();
  return /^10\.\d{4,9}\/[a-z0-9.()_+;:/-]+$/i.test(clean)?clean:null;
 }
 function badgeDocument(doi){
  // The DOI has already been validated. This isolated document loads each provider's
  // existing official circular badge once for just the selected paper.
  const d=doi.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;color:#dbe8ef;font:12px system-ui,sans-serif;background:transparent}.badges{display:grid;grid-template-columns:1fr 1fr;align-items:center;justify-items:center;gap:8px;min-height:72px}.badge{display:flex;align-items:center;justify-content:center;width:100%;min-height:70px}.altmetric-embed,.__dimensions_badge_embed__{display:block}</style></head><body><div class="badges"><div class="badge"><span class="__dimensions_badge_embed__" data-doi="'+d+'" data-style="small_circle" data-legend="never"></span></div><div class="badge"><div class="altmetric-embed" data-doi="'+d+'" data-badge-type="donut"></div></div></div><script async referrerpolicy="no-referrer" src="https://integration-badge.dimensions.ai/static/ai/badge.js"><\/script><script async referrerpolicy="no-referrer" src="https://embed.altmetric.com/assets/embed.js"><\/script></body></html>';
 }
 function showMeta(record){
  setText('site-pdf-journal',record.journal);
  setText('site-pdf-date',formatDate(record));
  setText('site-pdf-authors',record.firstAuthor?record.firstAuthor+(record.authorCount>1?' et al.':''):'Not available');
  dialog.querySelector('#site-pdf-date').title=record.dateSource?'Publication date: '+record.dateSource:'';
  if(record.title){title.textContent=record.title;frame.title='PDF reader: '+record.title}
  const doi=safeDoi(record.doi),publisher=dialog.querySelector('#site-pdf-publisher'),doiNode=dialog.querySelector('#site-pdf-doi'),metrics=dialog.querySelector('#site-pdf-metrics'),badgeWrap=dialog.querySelector('#site-pdf-badge-wrap'),note=dialog.querySelector('#site-pdf-metrics-note');
  publisher.hidden=doiNode.hidden=metrics.hidden=!doi;
  badgeWrap.replaceChildren();badgeWrap.hidden=true;note.hidden=true;
  if(!doi)return;
  const path=doi.split('/').map(encodeURIComponent).join('/');
  publisher.href='https://doi.org/'+path;
  doiNode.textContent=doi;
  dialog.querySelector('#site-pdf-dimensions').href='https://badge.dimensions.ai/details/doi/'+path;
  dialog.querySelector('#site-pdf-altmetric').href='https://www.altmetric.com/details/doi/'+path;
  if(window.SitePrivacy?.allows('external')){
   const badges=document.createElement('iframe');
   badges.className='site-pdf-badge-frame';
   badges.title='Dimensions citation badge and Altmetric attention badge';
   badges.referrerPolicy='no-referrer';
   badges.srcdoc=badgeDocument(doi);
   badgeWrap.append(badges);
   badgeWrap.hidden=false;
  }else note.hidden=false;
 }
 function openMetadata(url,link){
  const request=++selection;
  const slug=url.pathname.slice(root.pathname.length).replace(/[.]pdf$/i,'');
  let fallback=getFallback(link);
  const meta=dialog.querySelector('#site-pdf-meta');
  meta.dataset.collapsed='true';dialog.querySelector('#site-pdf-meta-toggle').setAttribute('aria-expanded','false');meta.scrollTop=0;
  setText('site-pdf-journal','Loading…');setText('site-pdf-date','Loading…');setText('site-pdf-authors','Loading…');
  ['site-pdf-publisher','site-pdf-doi','site-pdf-metrics','site-pdf-badge-wrap'].forEach(id=>dialog.querySelector('#'+id).hidden=true);
  dialog.querySelector('#site-pdf-badge-wrap').replaceChildren();
  localMetadata().then(records=>{
   if(request!==selection||!dialog.open)return;
   showMeta({...fallback,...(records[slug]||{})});
  });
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
  openMetadata(url,link);
  closeButton.focus();
 });
})();
