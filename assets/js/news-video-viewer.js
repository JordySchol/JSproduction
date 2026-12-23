/* A local, consent-gated YouTube viewer using the publication reader's layout. */
(()=>{
 'use strict';
 if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return;
 let dialog=null,previous=null,stage=null;
 const $=id=>dialog.querySelector('#'+id);
 const clear=()=>{if(stage)stage.replaceChildren()};
 function build(){
  if(dialog)return;
  const t=document.createElement('template');
  t.innerHTML=`<dialog class="site-pdf-dialog news-video-dialog" aria-labelledby="news-video-title">
   <div class="site-pdf-bar"><h2 class="site-pdf-title" id="news-video-title">Video</h2><div class="site-pdf-controls"><a id="news-video-open" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a><button id="news-video-close" type="button" aria-label="Close video viewer">×</button></div></div>
   <div class="site-pdf-body"><div class="news-video-stage" id="news-video-stage"></div>
    <aside class="site-pdf-meta" aria-label="Video information" data-collapsed="false"><div class="site-pdf-meta-heading">Video information</div><button class="site-pdf-meta-toggle" type="button" aria-expanded="true" aria-controls="news-video-facts">Video details <span aria-hidden="true">⌄</span></button><div class="site-pdf-meta-content" id="news-video-facts">
    <dl class="site-pdf-facts"><div><dt>Channel</dt><dd>The Basic DISC Research</dd></div><div><dt>Published</dt><dd id="news-video-date"></dd></div><div><dt>Views</dt><dd id="news-video-views"></dd></div></dl>
    <p id="news-video-description"></p><div class="news-video-actions"><a class="site-pdf-publisher news-video-subscribe" href="https://www.youtube.com/@TheBasicDISCResearch?sub_confirmation=1" target="_blank" rel="noopener noreferrer">Subscribe on YouTube ↗</a><a class="site-pdf-publisher" id="news-video-like" target="_blank" rel="noopener noreferrer">Like on YouTube ↗</a></div><p class="site-pdf-metrics-note">Liking and subscribing take place on YouTube and may require sign-in.</p></div></aside>
   </div></dialog>`;
  dialog=t.content.firstElementChild;document.body.append(dialog);stage=$('news-video-stage');
  $('news-video-close').addEventListener('click',()=>dialog.close());
  const meta=dialog.querySelector('.site-pdf-meta'),toggle=dialog.querySelector('.site-pdf-meta-toggle');
  toggle.addEventListener('click',()=>{const open=meta.dataset.collapsed==='true';meta.dataset.collapsed=String(!open);toggle.setAttribute('aria-expanded',String(open))});
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()});
  dialog.addEventListener('close',()=>{clear();document.body.classList.remove('site-pdf-modal-open');if(previous?.isConnected)previous.focus({preventScroll:true});previous=null});
 }
 function play(id,title,url){
  clear();
  if(!window.SitePrivacy?.allows('external')){
   const msg=document.createElement('div');msg.className='news-video-consent';
   const p=document.createElement('p');p.textContent='Embedded playback uses YouTube, an optional external service. Enable external services in your privacy preferences or watch the video directly on YouTube.';
   const settings=document.createElement('button');settings.type='button';settings.textContent='Privacy settings';settings.addEventListener('click',()=>{dialog.close();window.SitePrivacy?.openSettings()});
   const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Watch on YouTube ↗';msg.append(p,settings,link);stage.append(msg);return;
  }
  const frame=document.createElement('iframe');frame.className='news-video-frame';frame.title=title;frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';frame.allowFullscreen=true;
  frame.src='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&rel=0';stage.append(frame);
 }
 document.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const link=e.target instanceof Element?e.target.closest('.news-video-media[href]'):null;
  const card=link?.closest('.news-card');if(!card)return;
  const id=card.dataset.newsVideoId;if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))return;
  const title=card.querySelector('h3')?.textContent||'Video';const url='https://www.youtube.com/watch?v='+id;
  build();if(dialog.open)return;
  $('news-video-title').textContent=title;$('news-video-open').href=url;$('news-video-like').href=url;
  $('news-video-date').textContent=card.querySelector('time')?.textContent||card.dataset.newsYear||'Not available';
  const views=card.dataset.newsVideoViews;
  $('news-video-views').textContent=/^\d+$/.test(views||'')&&Number.isSafeInteger(Number(views))?Number(views).toLocaleString('en-US')+(card.dataset.newsVideoViewsAt?' (as of '+card.dataset.newsVideoViewsAt+')':''):'Not available';
  const desc=$('news-video-description');desc.textContent=card.dataset.newsVideoDescription||'';desc.hidden=!desc.textContent;
  try{dialog.showModal()}catch(_){return}
  e.preventDefault();previous=link;document.body.classList.add('site-pdf-modal-open');play(id,title,url);$('news-video-close').focus();
 });
})();
