(function () {
  'use strict';
  const VIDEO_ID = /^[a-zA-Z0-9_-]{11}$/;
  const CHANNEL = 'https://www.youtube.com/@TheBasicDISCResearch';
  const safeLink = value => typeof value === 'string' && (/^https:\/\//i.test(value) || /^(?!\/|[a-z]+:)[\w./%-]+(?:[?#][\w.%=&/-]+)?$/i.test(value)) && !/[\x00-\x20\\]/.test(value) ? value : null;
  const safeImage = value => value === 'assets/NewsImages/PhD%20defense.JPG' ? value : typeof value === 'string' && /^(assets\/awards|news-images)\/[\w.-]+\.(jpg|jpeg|png|webp|svg)$/i.test(value) ? value : null;
  const realNewsImage = value => typeof value === 'string' && /^(assets\/(?:awards|NewsImages|images\/news)|news-images(?:\/papers)?)\/[\w.% -]+\.(?:jpg|jpeg|png|webp|avif)$/i.test(value) && !value.includes('..') ? value : null;
  const numeric = n => Number.isInteger(n) && n >= 0;
  const validDate = d => typeof d === 'string' && /^\d{4}-\d{2}(?:-\d{2})?(?:T.*)?$/.test(d) && !Number.isNaN(Date.parse(d.length === 7 ? d+'-01' : d));
  function formatDate(value) { return new Intl.DateTimeFormat('en', {month:'long',year:'numeric',timeZone:'UTC', ...(value.length > 7 ? {day:'numeric'} : {})}).format(new Date(value.length===7 ? value+'-01' : value)); }
  function el(tag, cls, txt) { const node=document.createElement(tag); if(cls) node.className=cls;if(txt)node.textContent=txt;return node; }
  function link(url, label, cls) { const a=el('a',cls,label);a.href=url;if(/^https:\/\//i.test(url)){a.target='_blank';a.rel='noopener noreferrer';} return a; }
  async function json(path) { const r=await fetch(path,{cache:'no-store'});if(!r.ok) throw Error(path+' '+r.status);return r.json(); }
  function renderStats(stats) {
    if(!stats)return;
    for(const [name,value] of Object.entries({papers:stats.papers, citations:stats.dimensions_citations, abstracts:stats.abstracts, grants:stats.grants})) {
      const node=document.querySelector('[data-home-metric="'+name+'"]');
      if(node&&numeric(value)) node.textContent=value.toLocaleString('en');
    }
  }
  function renderNews(items) {
    if(!Array.isArray(items))return;
    const list=items.filter(x=>x&&validDate(x.date)&&typeof x.title==='string'&&safeLink(x.url)&&realNewsImage(x.image)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
    const target=document.getElementById('home-news-feed');if(!target)return;
    target.replaceChildren(...list.map(x=>{
      const card=el('article','home-news-card'),a=link(x.url),media=el('div','home-news-image'),img=el('img'),copy=el('div','home-news-copy'),meta=el('div','home-news-meta'),date=el('time',null,formatDate(['2026-phd-defence','2026-m3-teaching'].includes(x.id)?x.date.slice(0,7):x.date));
      img.src=x.image==='assets/awards/2026-biospine-japan.jpg'?'assets/home-biospine.webp':x.image==='assets/awards/2024-issls-milan.jpg'?'assets/home-issls.webp':realNewsImage(x.image);img.alt=typeof x.imageAlt==='string'?x.imageAlt:'';img.loading='lazy';img.decoding='async';media.append(img);
      date.dateTime=x.date;meta.append(el('span',null,x.category||'News'),date);
      const summary=typeof x.summary==='string'?x.summary:'';
      copy.append(meta,el('h3',null,x.title),el('p',null,summary.length>180?summary.slice(0,177).replace(/\s+\S*$/,'')+'…':summary),el('span','home-card-link',(x.label||'Read more')+' ↗'));
      a.append(media,copy);card.append(a);return card;
    }));
  }
  function renderYouTube(v) {
    const target=document.getElementById('home-youtube-latest');
    if(!target||!v||!VIDEO_ID.test(v.video_id||'')||!v.title||!validDate(v.published))return;
    const url='https://www.youtube.com/watch?v='+v.video_id, row=el('div','home-social-video'),details=el('div');
    const date=el('time','home-social-date', 'Latest available upload · '+formatDate(v.published));date.dateTime=v.published;
    details.append(date,el('p','home-social-title',v.title),link(url,'Watch video ↗','home-inline-link'));
    if(v.thumbnail==='assets/home/latest-youtube.jpg'){
      const imageLink=link(url),img=el('img');img.src=v.thumbnail+'?v='+v.video_id;img.alt='Video thumbnail: '+v.title;img.loading='lazy';img.decoding='async';imageLink.append(img);row.append(imageLink,details);
    }else{row.style.gridTemplateColumns='1fr';row.append(details);}
    target.replaceChildren(row,link(CHANNEL,'All videos on YouTube ↗','home-social-channel'));
  }
  function renderLinkedIn(post) {
    const target=document.getElementById('home-linkedin-latest');
    if(!target||!post||!validDate(post.date)||typeof post.title!=='string'||!/^https:\/\/www\.linkedin\.com\/(posts\/|feed\/update\/)/i.test(post.url||'')||!safeLink(post.url))return;
    const date=el('time','home-social-date',(post.source==='linkedin_api'?'Latest available public post · ':'Selected post · ')+formatDate(post.date));date.dateTime=post.date;
    target.replaceChildren(date,el('p','home-social-title',post.title),...(typeof post.description==='string'&&post.description?[el('p','home-social-description',post.description)]:[]),link(post.url,'Read on LinkedIn ↗','home-inline-link'),link('https://www.linkedin.com/in/jordyschol/recent-activity/all/','All recent activity ↗','home-social-channel'));
  }
  function animateScene() {
    const scene=document.getElementById('home-scene'),canvas=scene?.querySelector('canvas');
    if(!scene||!canvas||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const ctx=canvas.getContext('2d');if(!ctx)return;
    const points=Array.from({length:32},()=>({x:Math.random(),y:Math.random(),r:.6+Math.random()*1.5,phase:Math.random()*Math.PI*2,s:.3+Math.random()*.4}));
    let width=0,height=0,visible=true,last=0,frame=0;
    function resize(){const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);width=rect.width;height=rect.height;canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);}
    function draw(t){frame=0;if(!visible||document.hidden)return;if(t-last>32){last=t;ctx.clearRect(0,0,width,height);for(const p of points){const x=(p.x+.018*Math.sin(t*.00035*p.s+p.phase))*width,y=(p.y+.024*Math.cos(t*.0004*p.s+p.phase))*height;ctx.beginPath();ctx.arc(x,y,p.r,0,Math.PI*2);ctx.fillStyle='rgba(126,231,215,'+(.22+.19*Math.sin(t*.0008+p.phase))+')';ctx.fill();}}frame=requestAnimationFrame(draw);}
    function start(){if(!frame&&visible&&!document.hidden)frame=requestAnimationFrame(draw);}
    function stop(){if(frame)cancelAnimationFrame(frame);frame=0;}
    resize();if('ResizeObserver'in window)new ResizeObserver(resize).observe(scene);else addEventListener('resize',resize,{passive:true});
    if('IntersectionObserver'in window)new IntersectionObserver(([e])=>{visible=e.isIntersecting;visible?start():stop();},{threshold:.01}).observe(scene);
    document.addEventListener('visibilitychange',()=>document.hidden?stop():start());
    if(matchMedia('(pointer: fine)').matches){scene.addEventListener('pointermove',e=>{const r=scene.getBoundingClientRect();scene.style.setProperty('--scene-x',((e.clientX-r.left)/r.width-.5)*12+'px');scene.style.setProperty('--scene-y',((e.clientY-r.top)/r.height-.5)*12+'px');},{passive:true});scene.addEventListener('pointerleave',()=>{scene.style.setProperty('--scene-x','0px');scene.style.setProperty('--scene-y','0px');});}
    start();
  }
  if(typeof module!=='undefined')module.exports={safeLink,safeImage,validDate,formatDate,numeric};
  if(typeof document==='undefined')return;
  const cacheReady=json('home-data.json').then(d=>{renderStats(d.stats);renderYouTube(d.youtube);renderLinkedIn(d.linkedin);}).catch(()=>{});
  Promise.allSettled([json('publications.json'),json('scholarly-outputs.json'),json('career-data.json')]).then(async ([papers,outputs,career])=>{
    await cacheReady;
    const stats={};if(papers.status==='fulfilled'&&Array.isArray(papers.value)){
      stats.papers=papers.value.length;
      // The publication archive is maintained newest first.
      const latest=document.getElementById('latest-paper');
      const paper=papers.value.find(p=>p.title && safeLink(p.url));
      if(latest && paper){
        latest.href=paper.url;
        latest.querySelector('span').textContent=paper.title;
        latest.hidden=false;
        latest.style.display='block';
      }
    }
    if(outputs.status==='fulfilled'&&Array.isArray(outputs.value.abstracts))stats.abstracts=outputs.value.abstracts.length;
    if(career.status==='fulfilled'&&Array.isArray(career.value.grants))stats.grants=career.value.grants.length;renderStats(stats);
  });
  json('impact-data/analytics.json').then(d=>{const node=document.querySelector('[data-home-metric="hindex"]');if(node&&numeric(d.author?.h_index))node.textContent=d.author.h_index.toLocaleString('en');}).catch(()=>{});
  json('updates.json').then(renderNews).catch(()=>{});
  animateScene();
})();
