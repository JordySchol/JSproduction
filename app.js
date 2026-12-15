/* Site interaction and atmospheric motion. All content remains readable without JS. */
(()=>{
 'use strict';
 /* All outbound HTTP(S) links, including dynamically embedded publication badges,
    open in a separate tab. On-site links retain normal same-tab navigation. */
 const siteScript=document.querySelector('script[src*="app.js"]');
 const siteRoot=new URL('.',siteScript?siteScript.src:window.location.href);
 const sitePath=siteRoot.pathname.endsWith('/')?siteRoot.pathname:siteRoot.pathname+'/';
 function isExternalLink(link){
   const href=link.getAttribute('href');
   if(!href||href.startsWith('#')||/^(?:mailto|tel|sms|javascript|data|blob):/i.test(href))return false;
   let url;
   try{url=new URL(href,document.baseURI)}catch(_){return false}
   if(url.protocol!=='http:'&&url.protocol!=='https:')return false;
   return url.origin!==siteRoot.origin||
     (url.pathname!==sitePath.slice(0,-1)&&!url.pathname.startsWith(sitePath));
 }
 function configureOutboundLink(link){
   if(!link||!link.matches('a[href]')||!isExternalLink(link))return;
   if(link.getAttribute('target')!=='_blank')link.setAttribute('target','_blank');
   const rel=new Set((link.getAttribute('rel')||'').split(/\s+/).filter(Boolean));
   if(!rel.has('noopener')||!rel.has('noreferrer')){
     rel.add('noopener');rel.add('noreferrer');
     link.setAttribute('rel',[...rel].join(' '));
   }
 }
 document.querySelectorAll('a[href]').forEach(configureOutboundLink);
 /* External providers may insert badges after load, so normalize anchors as soon
    as they arrive, without blocking browser-native link activation. */
 if('MutationObserver' in window){
   const badgeLinksObserver=new MutationObserver(records=>{
     records.forEach(record=>{
       if(record.type==='attributes'){
         configureOutboundLink(record.target);
         return;
       }
       record.addedNodes.forEach(node=>{
         if(node.nodeType!==1)return;
         if(node.matches('a[href]'))configureOutboundLink(node);
         node.querySelectorAll('a[href]').forEach(configureOutboundLink);
       });
     });
   });
   badgeLinksObserver.observe(document.body,{
     childList:true,subtree:true,attributes:true,attributeFilter:['href']
   });
 }
 function normalizeLinkOnActivation(event){
   const target=event.target;
   const element=target?.nodeType===1?target:target?.parentElement;
   const anchor=element?.closest?.('a[href]');
   if(anchor)configureOutboundLink(anchor);
 }
 document.addEventListener('click',normalizeLinkOnActivation,true);
 document.addEventListener('auxclick',normalizeLinkOnActivation,true);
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
