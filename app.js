/* Site interaction and atmospheric motion. All content remains readable without JS. */
(()=>{
 'use strict';
 /* Keep the portfolio in the current tab. Every outbound HTTP(S) link,
    including links inserted later by a third-party script, opens separately.
    Normal on-site navigation and page anchors stay in this tab. */
 const siteScript=document.querySelector('script[src*="app.js"]');
 const siteRoot=new URL('.',siteScript?.src||document.baseURI);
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

/* Shared language selector. Translation dictionaries must be complete before enabling a locale. */
(()=>{
 const footer=document.querySelector('footer .shell')||document.querySelector('footer');if(!footer)return;
 const bar=document.createElement('div');bar.setAttribute('aria-label','Website language');bar.style.cssText='display:flex;justify-content:center;gap:18px;flex-wrap:wrap;padding:16px 0;font-size:.85rem';
 const locales=[['en','🌐','English'],['ja','🇯🇵','日本語'],['nl','🇳🇱','Nederlands']];
 for(const [lang,flag,label] of locales){const b=document.createElement('button');b.type='button';b.textContent=flag+' '+label;b.lang=lang;b.style.cssText='background:transparent;border:0;color:inherit;font:inherit;padding:5px;cursor:pointer';if(lang==='en'){b.setAttribute('aria-current','true');b.addEventListener('click',()=>{const u=new URL(location.href);u.searchParams.delete('lang');location.href=u.href})}else{b.disabled=true;b.title='Translation in preparation';b.style.opacity='.5';b.style.cursor='default'}bar.append(b)}
 footer.append(bar);
})();

/* Shared profile links and reading progress. */
(()=>{
 const identity=document.querySelector('.footer-identity');
 if(identity){
   const tools=document.createElement('div');
   tools.style.cssText='display:grid;justify-items:start;gap:8px;margin-top:14px;font-size:.85rem;color:var(--muted)';
   tools.innerHTML=`<a href="Jordy-Schol-CV.pdf" download>One-page CV (PDF) ↓</a>
    <details><summary style="cursor:pointer;color:var(--accent);padding:5px 0">Share profile via QR</summary>
    <a href="jordy-schol-qr.png" download style="display:grid;gap:6px">
    <img src="jordy-schol-qr.png" loading="lazy" width="198" height="198" style="max-width:100%;height:auto;border-radius:10px" alt="Scan to open jordyschol.com">Download QR code ↓</a></details>`;
   identity.append(tools);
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

/* Local citation shortcut stays available without third-party research services. */
(()=>{
 for(const row of document.querySelectorAll('.pub.archive-record')){
   const title=row.querySelector('.pub-title');
   const tags=row.querySelector('.pub-tags');
   if(!title||!tags)continue;
   const button=document.createElement('button');
   button.type='button';
   button.textContent='Copy citation';
   button.style.cssText='background:transparent;color:var(--accent);border:1px solid var(--line);border-radius:16px;font:inherit;font-size:.78rem;padding:4px 10px;cursor:pointer';
   button.setAttribute('aria-live','polite');
   button.title='Copy available archive details, including authors when available';
   tags.append(button);
   let timer;
   button.onclick=async()=>{
     const text=selector=>row.querySelector(selector)?.textContent.trim()||'';
     const authors=text('.pub-all-authors-panel')||text('.pub-authors:not([hidden]):not([data-source="Published author notes"])').replace(/^Authors\s*·\s*/,'');
     const link=title.href?.startsWith('https://doi.org/')?title.href:'';
     const value=text('.citation-text')||[authors,title.textContent.trim(),text('.pub-journal'),row.dataset.year,link].filter(Boolean).join('. ').replace(/([.?!])\. /g,'$1 ');
     try{
       await navigator.clipboard.writeText(value);
       button.textContent='Copied ✓';
       clearTimeout(timer);
       timer=setTimeout(()=>button.textContent='Copy citation',2000);
     }catch{window.prompt('Copy this citation',value)}
   };
 }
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
