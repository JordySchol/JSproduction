const nav=document.querySelector('.nav-toggle');if(nav)nav.addEventListener('click',()=>{const n=document.querySelector('.navlinks');const open=n.classList.toggle('open');nav.setAttribute('aria-expanded',String(open))});const io='IntersectionObserver'in window?new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('visible');io.unobserve(e.target)}}),{threshold:.09}):null;document.querySelectorAll('.reveal').forEach(el=>io?io.observe(el):el.classList.add('visible'));const pubEl=document.getElementById('pub-list');if(pubEl){fetch('publications.json').then(r=>{if(!r.ok)throw Error('Unable to load publications');return r.json()}).then(items=>{const search=document.getElementById('pub-search'),year=document.getElementById('pub-year'),count=document.getElementById('pub-count');[...new Set(items.map(x=>x.year))].sort((a,b)=>b-a).forEach(y=>{const o=document.createElement('option');o.value=y;o.textContent=y;year.append(o)});function render(){const q=search.value.trim().toLowerCase(),y=year.value;const filtered=items.filter(x=>(!y||String(x.year)===y)&&(!q||`${x.title} ${x.journal} ${x.year}`.toLowerCase().includes(q)));pubEl.replaceChildren();filtered.forEach(x=>{const row=document.createElement('article');row.className='pub';const a=document.createElement('a');a.href=x.url;a.target='_blank';a.rel='noopener noreferrer';a.className='pub-title';a.textContent=x.title;const mid=document.createElement('div');mid.append(a);const journal=document.createElement('span');journal.className='pub-journal';journal.textContent=x.journal;mid.append(journal);const link=document.createElement('a');link.className='pub-link';link.href=x.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='DOI ↗';const yr=document.createElement('span');yr.className='pub-year';yr.textContent=x.year;row.append(yr,mid,link);pubEl.append(row)});count.textContent=`${filtered.length} publications shown`;}search.addEventListener('input',render);year.addEventListener('change',render);render()}).catch(()=>{pubEl.textContent='Publication data could not be loaded. Please view through a local server or GitHub Pages.'})}

/* Liquid-glass background: scroll follows gently, easing to rest. */
(()=>{
 const root=document.body;
 if(!root||document.querySelector('.glass-atmosphere'))return;
 const layer=document.createElement('div');
 layer.className='glass-atmosphere';
 layer.setAttribute('aria-hidden','true');
 layer.innerHTML='<div class="glass-mist glass-mist--top"></div><div class="glass-mist glass-mist--bottom"></div><div class="glass-refraction"></div><div class="glass-pane"></div>';
 root.insertBefore(layer,root.firstChild);
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 let frame=0,currentX=0,currentY=0,goalX=0,goalY=0,velocity=0,lastScroll=window.scrollY;
 const update=()=>{
   currentX+=(goalX-currentX)*.075;
   currentY+=(goalY-currentY)*.075;
   velocity*=.85;
   layer.style.setProperty('--glass-x',currentX.toFixed(2)+'px');
   layer.style.setProperty('--glass-y',currentY.toFixed(2)+'px');
   layer.style.setProperty('--glass-counter-x',(-currentX*.60).toFixed(2)+'px');
   layer.style.setProperty('--glass-counter-y',(-currentY*.75).toFixed(2)+'px');
   layer.style.setProperty('--glass-shine-x',(currentX*.42+velocity*.65).toFixed(2)+'px');
   layer.style.setProperty('--glass-shine-y',(currentY*.55-velocity*.40).toFixed(2)+'px');
   layer.style.setProperty('--glass-pane-x',(currentX*.28-velocity*.25).toFixed(2)+'px');
   layer.style.setProperty('--glass-pane-y',(currentY*.38+velocity*.25).toFixed(2)+'px');
   if(Math.abs(goalX-currentX)>.12||Math.abs(goalY-currentY)>.12||Math.abs(velocity)>.15){
     frame=requestAnimationFrame(update);
   }else{frame=0}
 };
 const onScroll=()=>{
   const y=window.scrollY;
   const delta=Math.max(-70,Math.min(70,y-lastScroll));
   lastScroll=y;
   velocity=Math.max(-16,Math.min(16,velocity+delta*.15));
   goalX=Math.sin(y/740)*35;
   goalY=Math.cos(y/980)*42;
   if(!frame)frame=requestAnimationFrame(update);
 };
 window.addEventListener('scroll',onScroll,{passive:true});
 onScroll();
})();
