/* Site interaction and atmospheric motion. All content remains readable without JS. */
(()=>{
 'use strict';
 // Reuse the existing signature artwork across all navigation headers.
 document.querySelectorAll('.site-header a.brand').forEach(link=>{
  const logo=document.createElement('img');logo.className='brand-signature';logo.src=new URL('favicon-js-20261227.svg',document.baseURI).href;logo.alt='';logo.width=38;logo.height=38;
  const name=document.createElement('span');name.className='brand-expanded';name.textContent='Jordy Schol';name.setAttribute('aria-hidden','true');
  link.setAttribute('aria-label','Jordy Schol, homepage');link.replaceChildren(logo,name);
 });

 /* Keep the portfolio in the current tab. Every outbound HTTP(S) link,
    including links inserted later by a third-party script, opens separately.
    Normal on-site navigation and page anchors stay in this tab. */

 const siteRoot=new URL('.',document.baseURI);
 const sitePrefix=siteRoot.pathname.endsWith('/')?siteRoot.pathname:siteRoot.pathname+'/';
 function isOutbound(link){
   if(!link?.matches?.('a[href]'))return false;
   const href=link.getAttribute('href');
   if(!href||href[0]==='#'||/^(?:mailto|tel|sms|javascript|data|blob):/i.test(href))return false;
   try{
     const url=new URL(href,document.baseURI);
     if(url.protocol!=='https:'&&url.protocol!=='http:')return false;
     return url.origin!==siteRoot.origin||
       (url.pathname!==sitePrefix.slice(0,-1)&&!url.pathname.startsWith(sitePrefix));
   }catch(_){return false}
 }
 function ensureOutboundTarget(link){
   if(!isOutbound(link))return;
   if(link.getAttribute('target')!=='_blank')link.setAttribute('target','_blank');
   const rel=new Set((link.getAttribute('rel')||'').split(/\s+/).filter(Boolean));
   if(!rel.has('noopener')||!rel.has('noreferrer')){
     rel.add('noopener');rel.add('noreferrer');
     link.setAttribute('rel',[...rel].join(' '));
   }
 }
 document.querySelectorAll('a[href]').forEach(ensureOutboundTarget);
 if('MutationObserver' in window){
   const observer=new MutationObserver(mutations=>{
     for(const change of mutations){
       if(change.type==='attributes'){
         ensureOutboundTarget(change.target);
       }else{
         for(const node of change.addedNodes){
           if(node.nodeType!==1)continue;
           ensureOutboundTarget(node);
           node.querySelectorAll('a[href]').forEach(ensureOutboundTarget);
         }
       }
     }
   });
   observer.observe(document.body,{
     childList:true,subtree:true,attributes:true,
     attributeFilter:['href','target','rel']
   });
 }
 const normalizeOutboundEvent=event=>{
   const target=event.target?.nodeType===1?event.target:event.target?.parentElement;
   const anchor=target?.closest?.('a[href]');
   if(anchor)ensureOutboundTarget(anchor);
 };
 document.addEventListener('pointerdown',normalizeOutboundEvent,true);
 document.addEventListener('click',normalizeOutboundEvent,true);
 document.addEventListener('auxclick',normalizeOutboundEvent,true);
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
 const header=document.querySelector('.site-header');
 const toggle=document.querySelector('.nav-toggle');
 const links=document.querySelector('.navlinks');
 function closeMenu(){if(links&&toggle){links.classList.remove('open');toggle.setAttribute('aria-expanded','false')}}
 if(toggle&&links){
   toggle.addEventListener('click',()=>{
     const open=links.classList.toggle('open');
     toggle.setAttribute('aria-expanded',String(open));
   });
   links.addEventListener('click',e=>{if(e.target.closest('a'))closeMenu()});
   window.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});
   document.addEventListener('pointerdown',e=>{if(!e.target.closest('.nav'))closeMenu()});
 }
 const setHeader=()=>{if(header)header.classList.toggle('scrolled',window.scrollY>35)};
 window.addEventListener('scroll',setHeader,{passive:true});setHeader();
 if(!reduce.matches&&'IntersectionObserver' in window){
   const targets=[...document.querySelectorAll('.reveal')];
   if(targets.length){
     document.documentElement.classList.add('js-motion');
     const io=new IntersectionObserver(entries=>{
       entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('visible');io.unobserve(entry.target)}})
     },{rootMargin:'0px 0px -24px 0px',threshold:.05});
     targets.forEach(el=>io.observe(el));
     window.setTimeout(()=>{targets.forEach(el=>el.classList.add('visible'));io.disconnect()},2200);
   }
 }
 const layer=document.createElement('div');
 layer.className='glass-atmosphere';layer.setAttribute('aria-hidden','true');
 layer.innerHTML='<div class="glass-mist glass-mist--top"></div><div class="glass-mist glass-mist--bottom"></div><div class="glass-refraction"></div><div class="glass-pane"></div>';
 document.body.prepend(layer);
 if(reduce.matches||window.matchMedia('(prefers-reduced-data: reduce)').matches)return;
 let raf=0,x=0,y=0,tx=0,ty=0,velocity=0,last=window.scrollY;
 function frame(){
   x+=(tx-x)*.076;y+=(ty-y)*.076;velocity*=.84;
   layer.style.setProperty('--glass-x',x.toFixed(1)+'px');
   layer.style.setProperty('--glass-y',y.toFixed(1)+'px');
   layer.style.setProperty('--glass-counter-x',(-x*.55).toFixed(1)+'px');
   layer.style.setProperty('--glass-counter-y',(-y*.68).toFixed(1)+'px');
   layer.style.setProperty('--glass-shine-x',(x*.45+velocity*.7).toFixed(1)+'px');
   layer.style.setProperty('--glass-shine-y',(y*.53-velocity*.4).toFixed(1)+'px');
   layer.style.setProperty('--glass-pane-x',(x*.25-velocity*.22).toFixed(1)+'px');
   layer.style.setProperty('--glass-pane-y',(y*.34+velocity*.25).toFixed(1)+'px');
   if(Math.abs(tx-x)>.15||Math.abs(ty-y)>.15||Math.abs(velocity)>.2)raf=requestAnimationFrame(frame);else raf=0;
 }
 function moveGlass(){
   const s=window.scrollY,d=Math.max(-65,Math.min(65,s-last));last=s;
   velocity=Math.max(-16,Math.min(16,velocity+d*.14));
   tx=Math.sin(s/780)*32;ty=Math.cos(s/960)*39;
   if(!raf)raf=requestAnimationFrame(frame);
 }
 window.addEventListener('scroll',moveGlass,{passive:true});moveGlass();
})();

/* Shared profile links and reading progress. */
(()=>{
 const identity=document.querySelector('.footer-identity');
 if(identity){
   const share=document.createElement('button');
   share.type='button';share.className='footer-qr-trigger';
   share.setAttribute('aria-haspopup','dialog');share.setAttribute('aria-controls','profile-share-dialog');
   share.innerHTML='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h4m-7 4v-3m7-4v1m0 6h-3"/></svg><span>Share profile</span>';
   const script=document.currentScript;
   const qr=new URL('../../jordy-schol-qr.png',script?.src||new URL('assets/js/app.js',document.baseURI)).href;
   const modal=document.createElement('dialog');modal.id='profile-share-dialog';
   modal.className='footer-qr-dialog';modal.setAttribute('aria-labelledby','profile-share-title');
   modal.innerHTML='<div class="footer-qr-head"><div><h2 id="profile-share-title">Share profile</h2><p>Scan with your phone to visit JordySchol.com.</p></div><button type="button" class="footer-qr-close" aria-label="Close sharing dialog" autofocus>×</button></div><img width="198" height="198" alt="QR code for JordySchol.com"><div class="footer-qr-actions"><a download="JordySchol-QR.png">Download QR code <span aria-hidden="true">↓</span></a><button type="button" class="footer-qr-copy">Copy website link</button></div><div class="footer-qr-feedback" role="status" aria-live="polite"></div>';
   modal.querySelector('img').src=qr;modal.querySelector('a').href=qr;
   identity.append(share);document.body.append(modal);
   const feedback=modal.querySelector('.footer-qr-feedback');
   const copy=modal.querySelector('.footer-qr-copy');
   share.addEventListener('click',()=>{feedback.textContent='';if(modal.showModal)modal.showModal();else window.open(qr,'_blank','noopener')});
   modal.querySelector('.footer-qr-close').addEventListener('click',()=>modal.close());
   modal.addEventListener('click',ev=>{if(ev.target===modal)modal.close()});
   copy.addEventListener('click',async()=>{
     try{await navigator.clipboard.writeText('https://jordyschol.com/');feedback.textContent='Website link copied.'}
     catch(_){feedback.textContent='Website: https://jordyschol.com/'}
   });
 }
 const footer=document.querySelector('.footer-bottom,.impact-footer');
 if(footer){
   const time=document.createElement('time');
   const date=new Date(document.lastModified);
   if(Number.isFinite(+date)){
     time.dateTime=date.toISOString();
     time.textContent='Last updated '+date.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Tokyo'});
     time.style.cssText='font-size:.78rem;color:var(--muted,#abc6d3)';
     footer.append(time);
   }
 }
 const bar=document.createElement('div');
 bar.setAttribute('aria-hidden','true');
 bar.style.cssText='position:fixed;inset:0 0 auto;height:2px;pointer-events:none;background:var(--accent,#88e4d6);transform-origin:left;z-index:9999;opacity:.8';
 document.body.append(bar);
 function update(){
   const range=document.documentElement.scrollHeight-innerHeight;
   bar.style.transform='scaleX('+(range>innerHeight*.75?Math.min(1,Math.max(0,scrollY/range)):0)+')';
 }
 addEventListener('scroll',update,{passive:true});
 addEventListener('resize',update);
 if(window.ResizeObserver)new ResizeObserver(update).observe(document.body);
 update();
})();

/* Keep the announcement current even for pages left open during the defence. */
(()=>{
 const feed=document.querySelector('#home-news-feed');
 const story=document.querySelector('[data-defence]');
 if(!feed&&!story)return;
 const cutoff=Date.parse('2026-12-24T19:00:00+09:00');
 function refresh(){
   const card=story||feed.querySelector('a[href$="#phd-defence"]');
   if(!card)return;
   const summary=card.querySelector('p');
   if(!summary)return;
   const after=Date.now()>=cutoff;
   const copy=after
     ?'On 24 December, I presented my doctoral research at Tokai University on how nucleus pulposus cells could help repair degenerating intervertebral discs.'
     :'On 24 December at 18:00 JST, I will present my doctoral research at Tokai University on how nucleus pulposus cells could help repair degenerating intervertebral discs.';
   if(summary.textContent!==copy)summary.textContent=copy;
 }
 if(feed)new MutationObserver(refresh).observe(feed,{childList:true});
 refresh();
 const delay=cutoff-Date.now();
 if(delay>0&&delay<2147483647)setTimeout(refresh,delay);
 addEventListener('pageshow',refresh);
 document.addEventListener('visibilitychange',refresh);
})();



/* Collapsible research bibliographies; preserve direct citation navigation. */
(()=>{
 const sections=[...document.querySelectorAll('div.research-references')];
 if(!sections.length)return;
 const style=document.createElement('style');
 style.textContent='.research-references>summary{cursor:pointer;color:var(--accent,#83e4d5);font-weight:650;padding:10px 0;line-height:1.5}.research-references>summary:focus-visible{outline:2px solid var(--accent,#83e4d5);outline-offset:4px}.research-references:not([open])>ol{display:none}';
 document.head.append(style);
 sections.forEach(section=>{
  const heading=section.querySelector('h2,h3'),list=section.querySelector('ol');
  if(!heading||!list)return;
  const details=document.createElement('details');
  for(const attr of section.attributes)details.setAttribute(attr.name,attr.value);
  const summary=document.createElement('summary');
  summary.textContent=heading.textContent+' ('+list.children.length+')';
  details.append(summary);
  while(section.firstChild){const child=section.firstChild;if(child===heading)child.remove();else details.append(child)}
  section.replaceWith(details);
 });
 function reveal(hash){
  if(!hash||!hash.startsWith('#ref-')&&!hash.startsWith('#references-'))return;
  const target=document.getElementById(hash.slice(1));
  const details=target?.closest('details.research-references');
  if(details)details.open=true;
 }
 document.addEventListener('click',event=>{
  const link=event.target.closest('a[href^="#ref-"],a[href^="#references-"]');
  if(link)reveal(link.hash);
 });
 window.addEventListener('hashchange',()=>reveal(location.hash));
 reveal(location.hash);
})();
