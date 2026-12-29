/* Verified bibliographic metadata, citation exports and open-access discovery.
   Sources: a locally reviewed metadata cache, Crossref DOI registrations and
   OpenAlex OA locations. No authors or access rights are fabricated. */
(() => {
  'use strict';
  const rows=[...document.querySelectorAll('.archive-record[data-kind="journal"]')];
  const cited=[...document.querySelectorAll('.pub-citation[data-doi]')];
  if(!rows.length&&!cited.length)return;
  /* Keep authors and journal together, OA links alongside research tags,
     and abstract/citation toggles next to one another for every journal card. */
  const localPdfs={"10.1002/jsp2.1018":"2018-np-progenitor-fishing","10.1016/j.jot.2017.02.002":"2017-cell-therapy-clinical-perspective","10.1016/j.jot.2017.02.001":"2017-regulatory-framework","10.1002/jsp2.1013":"2018-cryopreserved-discogenic-cells","10.1007/s00586-026-10373-w":"2026-issls-vertebra","10.14245/ns.26420332.0166":"2026-oxidative-stress","10.1177/21925682261447888":"2026-osteobiologics-meta-analysis","10.1002/jsp2.70187":"2026-lost-in-translation","10.1089/ten.tec.2018.0375":"2019-facs-disc-progenitors","10.22603/ssrr.2019-0019":"2019-rock-inhibitor","10.14245/ns.2040040.020":"2020-wnt-chondrogenic-stimulators","10.3171/2020.8.spine201232":"2021-simultaneous-translation-two-rods","10.3171/case20110":"2021-rubinstein-taybi-scoliosis","10.3171/2020.9.spine201486":"2021-cobalt-chromium-titanium-rods","10.3390/app11083309":"2021-spheroid-culture-cryopreservation","10.3390/app11083673":"2021-growth-factor-combinations","10.3390/ijms22094723":"2021-tie2-whole-tissue-fgf","10.1002/jsp2.1150":"2021-rat-histopathology-scoring","10.1002/jsp2.1147":"2021-rabbit-histopathology-scoring","10.3390/medicina58020267":"2022-clinical-development-regenerative-medicine","10.3390/diagnostics12020551":"2022-surgical-site-infections","10.3390/medicina58091284":"2022-condoliase-injection","10.1002/jsp2.1223":"2022-n-acetylcysteine-cryopreservation","10.1002/jsp2.1228":"2022-vertebral-msc-homing","10.1177/21925682221147867":"2023-low-radiation-robotic-c-arm","10.1016/j.xnsj.2022.100195":"2023-cell-transplantation-trials-review","10.1002/jsp2.1238":"2023-np-cell-extraction-harmonization","10.3390/ijms241512289":"2023-hyaluronic-acid-dmso-cytotoxicity","10.1002/jsp2.1348":"2024-cell-transplantation-prp-review","10.1016/j.wneu.2023.06.144":"2023-smart-glasses-scoliosis","10.3390/ijms242316713":"2023-laminin-511","10.1002/jsp2.1296":"2023-chatgpt-scientific-writing","10.3928/24748307-20240515-02":"2024-newest-vital-sign","10.1007/s00586-024-08163-3":"2024-issls-prize-extracellular-vesicles","10.3390/ijms25158335":"2024-tie2-age-matters","10.1038/s41536-026-00491-w":"2026-tie2-cell-transplantation","10.3171/2021.3.spine21368":"2021-letter-to-editor-hypokyphosis","10.1038/s41598-024-62792-8":"2024-enzymatic-chemonucleolysis","10.4103/isj.isj_17_24":"2024-cell-therapy-clinical-translation","10.3390/jdb12030018":"2024-notochord-to-nucleus-pulposus","10.2106/jbjs.24.01205":"2025-osteobiologics-lumbar-fusion","10.3390/cells13231984":"2024-alginate-vs-hyaluronic-acid","10.1186/s12929-026-01220-7":"2026-tie2-positive-cells-review","10.3389/fsurg.2025.1547829":"2025-forgotten-spine-score-protocol","10.3390/app15126660":"2025-obesity-low-back-pain","10.14245/ns.2551584.792":"2026-gut-disc-axis"};
  const restrictedPdfs=new Set(['10.2217/rme-2016-0168','10.1007/s00264-018-4223-1']);
  rows.forEach(row=>{
    const content=row.querySelector('.pub-title-row')?.parentElement || row.querySelector('.pub-title')?.parentElement;
    if(!content)return;
    const journal=content.querySelector('.pub-journal');
    const authors=content.querySelector('.pub-authors');
    if(journal&&authors){
      const byline=document.createElement('div');
      byline.className='pub-byline';
      content.insertBefore(byline,journal);
      byline.append(authors,journal);
    }
    const oa=content.querySelector('.pub-open-access');
    const tags=content.querySelector('.pub-tags');
    if(oa&&tags){
      const resources=document.createElement('div');
      resources.className='pub-resource-row';
      content.insertBefore(resources,oa);
      resources.append(oa,tags);
    }
      const abstract=row.querySelector(':scope > .pub-abstract');
    const cite=row.querySelector(':scope > .pub-citation');
    if(abstract&&cite){
      const expanders=document.createElement('div');
      expanders.className='pub-expanders pub-expanders-stable';
      const controls=document.createElement('div');
      controls.className='pub-disclosure-controls';
      const panels=document.createElement('div');
      panels.className='pub-disclosure-panels';
      const recordId=row.id||row.dataset.doi.replace(/[^a-z0-9]/gi,'-');
      const makeToggle=(panel,kind,label)=>{
        const button=document.createElement('button');
        button.type='button';
        button.className='pub-disclosure-button pub-disclosure-button-'+kind;
        button.setAttribute('aria-controls',recordId+'-'+kind+'-panel');
        button.setAttribute('aria-expanded','false');
        const chevron=document.createElement('span');
        chevron.className='pub-disclosure-chevron';
        chevron.setAttribute('aria-hidden','true');
        chevron.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 10 4 4 4-4"/></svg>';
        const caption=document.createElement('span');
        caption.textContent=label;
        button.append(chevron,caption);
        button.addEventListener('click',()=>{panel.open=!panel.open});
        return button;
      };
      const abstractButton=makeToggle(abstract,'abstract','Read abstract');
      const citeButton=makeToggle(cite,'citation','Cite this paper');
      controls.append(abstractButton,citeButton);
      const doi=String(row.dataset.doi||'').trim().toLowerCase();
      const local=localPdfs[doi], restricted=restrictedPdfs.has(doi);
      if(local){
        const link=document.createElement('a');
        link.className='pub-disclosure-button pub-disclosure-button-abstract';
        link.href=local?'assets/papers/'+local+'.pdf':'https://doi.org/'+doi;
        link.target='_blank';link.rel='noopener noreferrer';
        link.style.textDecoration='none';
        link.innerHTML='<span class="pub-disclosure-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 16 16 8M9 8h7v7"/></svg></span><span>Read PDF</span>';
        link.title='Read the PDF in the website reader';
        link.dataset.pdfPreview='';
        link.dataset.pdfTitle=(row.querySelector('.pub-title')?.textContent||'Publication PDF').trim();
        link.setAttribute('aria-haspopup','dialog');
        controls.insertBefore(link,citeButton);
        row.querySelectorAll('a.pub-local-pdf').forEach(old=>old.remove());
      }else if(restricted){
        const label=row.querySelector('.pub-restricted');
        if(label){
          label.className='pub-disclosure-button pub-disclosure-button-citation pub-restricted';
          label.style.cssText='cursor:help;display:inline-flex;align-items:center';
          label.innerHTML='<span class="pub-disclosure-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></span><span>Restricted</span>';
          controls.insertBefore(label,citeButton);
        }
      }
      abstract.id=recordId+'-abstract-panel';
      cite.id=recordId+'-citation-panel';
      row.insertBefore(expanders,abstract);
      expanders.append(controls,panels);
      panels.append(abstract,cite);
      [abstract,cite].forEach((panel,i)=>panel.addEventListener('toggle',()=>{
        if(panel.open){
          const other=panel===abstract?cite:abstract;
          if(other.open)other.open=false;
        }
        const button=i===0?abstractButton:citeButton;
        button.setAttribute('aria-expanded',String(panel.open));
      }));
    }
  });
  /* Share canonical links; keep the action row stationary. */
  document.querySelectorAll('.archive-record[data-kind="journal"]').forEach(row=>{
    const title=row.querySelector('.pub-title')?.textContent.trim();
    const url=row.dataset.doi?'https://doi.org/'+row.dataset.doi:row.querySelector('.pub-title[href]')?.href;
    const host=row.querySelector('.pub-disclosure-controls')||row.querySelector('.pub-inpress-main');
    if(!title||!url||!host||row.querySelector('.pub-share'))return;
    const icons={
      Share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.5 6.6-4M8.7 13.5l6.6 4"/>',
      X:'<path d="M4 3h4l12 18h-4L4 3Zm16 0L4 21"/>',
      LinkedIn:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7m0-10v.1M12 17v-7m0 3a3 3 0 0 1 6 0v4"/>',
      Facebook:'<path d="M14 21v-8h3l.5-4H14V7c0-1 .4-2 2-2h2V2h-3c-4 0-6 2-6 5v2H6v4h3v8Z" fill="currentColor" stroke="none"/>',
      Bluesky:'<path fill="currentColor" stroke="none" d="M12 11C9.8 7 4.4 2.2 2.4 3.2.3 4.2 1 10.5 2.5 13c1.1 1.8 3.2 2 5.2 1.6-4.1.8-5 3.3-2.8 5.5 2.5 2.5 5.5-.2 7.1-4.2 1.6 4 4.6 6.7 7.1 4.2 2.2-2.2 1.3-4.7-2.8-5.5 2 .4 4.1.2 5.2-1.6C23 10.5 23.7 4.2 21.6 3.2 19.6 2.2 14.2 7 12 11Z"/>',
      Reddit:'<ellipse cx="12" cy="14" rx="9" ry="6"/><circle cx="3" cy="11" r="2"/><circle cx="21" cy="11" r="2"/><path d="m12 8 2-5 5 1"/><circle cx="20" cy="4" r="1.5"/><circle cx="8.5" cy="13" r=".8" fill="currentColor"/><circle cx="15.5" cy="13" r=".8" fill="currentColor"/><path d="M8 16q4 3 8 0"/>',
      Email:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
      Instagram:'<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
      'Copy link':'<path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/>'
    };
    const colors={X:'#e8f0f5',LinkedIn:'#69b8ff',Facebook:'#79aaff',Bluesky:'#58b5ff',Reddit:'#ff7849',Email:'#8bded0',Instagram:'#f49ac2','Copy link':'#b5cbd9'};
    function decorate(el,label,main=false){
      el.className=main?'pub-disclosure-button pub-disclosure-button-citation pub-share':'pub-share-option';
      const icon=document.createElement('span');icon.className=main?'pub-disclosure-chevron':'pub-share-icon';
      icon.setAttribute('aria-hidden','true');
      icon.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[label]+'</svg>';
      const caption=document.createElement('span');caption.textContent=label;el.append(icon,caption);
      if(!main){
        el.style.cssText='display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;box-sizing:border-box;border:1px solid color-mix(in srgb,currentColor 55%,transparent);border-radius:18px;padding:0 12px;background:transparent;color:'+colors[label]+';font:inherit;font-size:.82rem;font-weight:500;line-height:1;cursor:pointer;text-decoration:none;white-space:nowrap;vertical-align:middle';
        icon.style.cssText='display:flex;align-items:center;justify-content:center;flex:0 0 16px;width:16px;height:16px;line-height:0';
        icon.firstElementChild.style.cssText='display:block;width:16px;height:16px;flex:none';
        caption.style.cssText='display:block;line-height:1;white-space:nowrap';
        if(label==='X'){caption.hidden=true;caption.style.display='none';el.setAttribute('aria-label','Share on X');el.title='Share on X';el.style.width='36px';el.style.padding='0'}
      }
      return caption;
    }
    const panel=document.createElement('div');panel.className='pub-share-panel';panel.style.cssText='display:none;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 0 4px;width:100%;box-sizing:border-box';
    const e=encodeURIComponent;
    [['X','https://twitter.com/intent/tweet?text='+e(title)+'&url='+e(url)],['LinkedIn','https://www.linkedin.com/sharing/share-offsite/?url='+e(url)],['Facebook','https://www.facebook.com/sharer/sharer.php?u='+e(url)],['Bluesky','https://bsky.app/intent/compose?text='+e(title+'\n'+url)],['Reddit','https://www.reddit.com/submit?url='+e(url)+'&title='+e(title)],['Email','mailto:?subject='+e(title)+'&body='+e(title+'\n'+url)]].forEach(([label,href])=>{
      const link=document.createElement('a');decorate(link,label);link.href=href;if(label!=='Email'){link.target='_blank';link.rel='noopener noreferrer'}panel.append(link);
    });
    const copy=document.createElement('button');copy.type='button';const copyCaption=decorate(copy,'Copy link');
    async function copyLink(){try{await navigator.clipboard.writeText(url);copyCaption.textContent='Copied!';return true}catch(_){window.prompt('Copy this paper link:',url);return false}}
    copy.addEventListener('click',copyLink);
    panel.append(copy);
    const button=document.createElement('button');button.type='button';decorate(button,'Share',true);button.style.setProperty('color','#8ecbff','important');button.querySelector('.pub-disclosure-chevron').style.cssText='color:#8ecbff;border-color:#8ecbff';button.setAttribute('aria-expanded','false');
    panel.id=(row.id||'share-'+Array.from(document.querySelectorAll('.pub')).indexOf(row))+'-share-panel';button.setAttribute('aria-controls',panel.id);
    const controls=row.querySelector('.pub-disclosure-controls');
    const panels=row.querySelector('.pub-disclosure-panels');
    host.append(button);
    if(controls){controls.style.alignItems='center';controls.after(panel)}else{host.append(panel)}
    button.addEventListener('click',()=>{
      const open=button.getAttribute('aria-expanded')!=='true';
      if(open&&panels)panels.querySelectorAll('details[open]').forEach(d=>d.open=false);
      button.setAttribute('aria-expanded',String(open));panel.style.display=open?'flex':'none';
    });
    if(panels)panels.querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>{if(d.open){button.setAttribute('aria-expanded','false');panel.style.display='none'}}));
  });
  /* Keep the author disclosure trigger inline; expand a separate panel below the
     entire byline so the journal and author names never jump on toggle. */
  function addAuthorDisclosure(row,target,full,count){
    const byline=target.closest('.pub-byline');
    if(!byline)return;
    const id=(row.id||'pub-'+row.dataset.doi.replace(/[^a-z0-9]/gi,'-'))+'-authors';
    const button=document.createElement('button');
    button.type='button';
    button.className='pub-all-authors-toggle';
    button.textContent='All '+count+' authors';
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-controls',id);
    const panel=document.createElement('div');
    panel.className='pub-all-authors-panel pub-author-full';
    panel.id=id;
    panel.hidden=true;
    panel.append(full);
    button.addEventListener('click',()=>{
      const open=panel.hidden;
      panel.hidden=!open;
      button.setAttribute('aria-expanded',String(open));
    });
    target.append(document.createTextNode(' '),button);
    byline.after(panel);
  }
  /* The published 2021 reply and original scoliosis study share these seven authors.
     Keep the verified reply byline visible even if Crossref omits the author list. */
  const replyDoi='10.3171/2021.3.spine21368';
  const replyAuthors=['Daisuke Sakai','Jordy Schol','Akihiko Hiyama','Hiroyuki Katoh','Masahiro Tanaka','Masato Sato','Masahiko Watanabe'];
  const replyRow=rows.find(row=>String(row.dataset.doi||'').toLowerCase()===replyDoi);
  if(replyRow){
    const target=replyRow.querySelector('.pub-authors');
    if(target){
      target.replaceChildren();
      const label=document.createElement('span');
      label.className='pub-authors-label';label.textContent='Authors · ';
      target.append(label);
      const appendNames=(into,names)=>{
        names.forEach((name,i)=>{
          if(i)into.append(document.createTextNode(', '));
          const el=document.createElement(name==='Jordy Schol'?'strong':'span');
          if(name==='Jordy Schol')el.className='pub-author-self';
          el.textContent=name;into.append(el);
        });
      };
      appendNames(target,replyAuthors.slice(0,5));
      const expanded=document.createElement('span');
      appendNames(expanded,replyAuthors);
      addAuthorDisclosure(replyRow,target,expanded,replyAuthors.length);
      target.dataset.source='Published 2021 response letter';
      target.hidden=false;
    }
  }
  const cache=new Map(), oaCache=new Map();
  let localMetadata={};
  let active=0;
  const queue=[];
  const doiNorm=doi=>String(doi||'').replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').trim().toLowerCase();
  const text=(tag,cls,value)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(value!=null)el.textContent=String(value);
    return el;
  };
  const httpsUrl=url=>{try{const u=new URL(url);return u.protocol==='https:'?u.href:null}catch(_){return null}};
  const safeTitle=value=>String(value||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
  const similar=(a,b)=>{
    const words=s=>new Set(safeTitle(s).toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(x=>x.length>3));
    const lhs=words(a),rhs=words(b);
    if(!lhs.size||!rhs.size)return false;
    let intersect=0;
    lhs.forEach(t=>{if(rhs.has(t))intersect++});
    return intersect/Math.min(lhs.size,rhs.size)>=.52;
  };
  function drain(){
    while(active<3&&queue.length){
      const task=queue.shift();
      active++;
      Promise.resolve().then(task.fn).then(task.resolve,task.reject).finally(()=>{
        active--;
        drain();
      });
    }
  }
  function enqueue(fn){
    return new Promise((resolve,reject)=>{
      queue.push({fn,resolve,reject});
      drain();
    });
  }
  /* Bound requests and rate to avoid hammering public metadata APIs. */
  async function fetchJson(url){
    if(!window.SitePrivacy?.allows('external')) throw Error('External research services disabled');
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),9000);
    try{
      const r=await fetch(url,{signal:controller.signal,headers:{Accept:'application/json'},mode:'cors'});
      if(!r.ok)throw Error('Metadata service returned '+r.status);
      return await r.json();
    }finally{clearTimeout(timer)}
  }
  function validCrossref(work,doi,title){
    return work&&doiNorm(work.DOI)===doi&&Array.isArray(work.title)&&similar(work.title[0],title);
  }
  async function crossref(doi,title){
    const key=doiNorm(doi);
    if(!cache.has(key)){
      const local=localMetadata[key];
      if(local?.crossref&&validCrossref(local.crossref,key,title)){
        cache.set(key,Promise.resolve(local.crossref));
      }else{
        cache.set(key,enqueue(async ()=>{
          const result=await fetchJson('https://api.crossref.org/works/'+encodeURIComponent(key));
          const work=result?.message;
          if(!validCrossref(work,key,title))throw Error('Crossref record does not match paper title and DOI');
          return work;
        }).catch(()=>null));
      }
    }
    return cache.get(key);
  }
  async function openalex(doi){
    const key=doiNorm(doi);
    if(!oaCache.has(key)){
      const local=localMetadata[key]?.openalex;
      if(local&&doiNorm(local.doi)===key){
        oaCache.set(key,Promise.resolve(local));
      }else{
        oaCache.set(key,enqueue(async ()=>{
          const result=await fetchJson('https://api.openalex.org/works/'+encodeURIComponent('https://doi.org/'+key));
          if(doiNorm(result?.doi)!==key)throw Error('OpenAlex DOI mismatch');
          return result;
        }).catch(()=>null));
      }
    }
    return oaCache.get(key);
  }
  async function loadLocalMetadata(){
    try{
      const response=await fetch('data/publication-metadata.json',{cache:'no-cache'});
      if(!response.ok)return;
      const json=await response.json();
      if(json?.records&&typeof json.records==='object')localMetadata=json.records;
    }catch(_){/* Live DOI lookup remains available. */}
  }
  const ready=loadLocalMetadata();
  const isSchol=author=>author?.name==='Jordy Schol'||author?.orcid?.includes('0000-0001-5489-2591')||/^\s*Schol\s*$/i.test(author?.family||'')&&/^\s*J(?:ordy)?\b/i.test(author?.given||'J');
  const displayName=a=>[a.given,a.family].filter(Boolean).join(' ').trim()||a.name||'';
  /* Co-first authorship curated from the published papers' explicit author notes.
     Keep names and order together. Unverified equal contributions are not tagged. */
  const sharedFirstAuthors={
    '10.3390/diagnostics12020551':['Masahiro Kuroiwa','Jordy Schol'],
    '10.1002/jsp2.1018':['Daisuke Sakai','Jordy Schol','Frances C. Bach'],
    '10.3390/ijms25158335':['Yuto Otani','Jordy Schol'],
    '10.1007/s00586-024-08163-3':['Luca Ambrosio','Jordy Schol'],
    '10.3389/fsurg.2025.1547829':['Luca Ambrosio','Jordy Schol'],
    '10.1007/s00586-026-10373-w':['Jordy Schol','Luca Ambrosio'],
    '10.1002/jsp2.70187':['Luca Ambrosio','Jordy Schol'],
    '10.14245/ns.26420332.0166':['Shota Tamagawa','Jordy Schol']
  };
  const normalizeAuthor=name=>String(name||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z ]/g,'').replace(/\s+/g,' ').trim();
  function appendAuthorBand(target,names,makeAuthor){
    const band=text('span','pub-shared-first-band','');
    band.setAttribute('aria-label','Shared first authorship: '+names.map(n=>typeof n==='string'?n:displayName(n)).join(', '));
    band.title='These authors contributed equally and share first authorship';
    names.forEach((a,i)=>{
      if(i)band.append(document.createTextNode(' · '));
      band.append(makeAuthor(a));
    });
    target.append(band);
  }
  /* Display verified co-first names even when third-party author metadata fails. */
  rows.forEach(row=>{
    const group=sharedFirstAuthors[doiNorm(row.dataset.doi)];
    const target=row.querySelector('.pub-authors');
    if(!group||!target)return;
    target.replaceChildren(text('span','pub-authors-label','Authors · '));
    appendAuthorBand(target,group,name=>text(normalizeAuthor(name)==='jordy schol'?'strong':'span',normalizeAuthor(name)==='jordy schol'?'pub-author-self':'',name));
    target.dataset.source='Published author notes';
    target.hidden=false;
    /* The outlined author-name band provides the distinction without a second badge. */
    const distinction=row.querySelector('.pub-contribution');
    if(distinction)distinction.remove();
  });
  function fillAuthors(row,work,source='Crossref'){
    if(String(row.dataset.doi||'').toLowerCase()===replyDoi)return;
    const target=row.querySelector('.pub-authors');
    if(!target||!work||!Array.isArray(work.author)||!work.author.length)return;
    const people=work.author.filter(a=>displayName(a));
    row.dataset.authorSearch=people.map(a=>[displayName(a),a.given,a.family].filter(Boolean).join(' ')).join(' ');
    document.dispatchEvent(new Event('archive:authors-updated'));
    if(!people.length)return;
    target.replaceChildren();
    const label=text('span','pub-authors-label','Authors · ');
    target.append(label);
    const short=people.length>6?people.slice(0,5):people;
    if(people.length>6){
      const author=people.find(isSchol);
      if(author&&!short.includes(author))short.push(author);
    }
    const names=(group,container)=>{
      group.forEach((a,i)=>{
        if(i)container.append(document.createTextNode(', '));
        container.append(text(isSchol(a)?'strong':'span',isSchol(a)?'pub-author-self':'',displayName(a)));
      });
    };
    const group=sharedFirstAuthors[doiNorm(row.dataset.doi)];
    const verifiedBand=group&&people.length>=group.length&&group.every((n,i)=>normalizeAuthor(n)===normalizeAuthor(displayName(people[i])));
    if(verifiedBand){
      appendAuthorBand(target,people.slice(0,group.length),a=>text(isSchol(a)?'strong':'span',isSchol(a)?'pub-author-self':'',displayName(a)));
      if(short.length>group.length){
        target.append(document.createTextNode(', '));
        names(short.slice(group.length),target);
      }
    }else{
      names(short,target);
    }
    if(people.length>6){
      const full=document.createElement('span');
      names(people,full);
      addAuthorDisclosure(row,target,full,people.length);
    }
    target.dataset.source=source;target.title='Author names from '+source;
    target.hidden=false;
  }
  function oaLocation(item,doi){
    if(!item||doiNorm(item.doi)!==doiNorm(doi)||item.open_access?.is_oa!==true)return null;
    const location=item.best_oa_location;
    if(!location?.is_oa)return null;
    const pdf=httpsUrl(location.pdf_url);
    const landing=httpsUrl(location.landing_page_url||item.open_access.oa_url);
    if(pdf)return {href:pdf,label:'Open-access PDF',kind:'pdf'};
    if(landing)return {href:landing,label:'Open-access PDF',kind:'landing'};
    return null;
  }
  function fillOA(row,item){
    const holder=row.querySelector('.pub-open-access');
    if(!holder)return;
    if(localPdfs[doiNorm(row.dataset.doi)]||restrictedPdfs.has(doiNorm(row.dataset.doi))){holder.hidden=true;row.dataset.oaChecked='1';return;}
    const url=oaLocation(item,row.dataset.doi);
    if(!url){
      holder.hidden=true;
      row.dataset.oaChecked='1';
      document.dispatchEvent(new CustomEvent('archive:oa-updated'));
      return;
    }
    holder.href=url.href;
    holder.textContent=url.label+' ↗';
    holder.title='Open-access location indexed by OpenAlex; availability may vary';
    holder.hidden=false;
    row.dataset.oaChecked='1';
    const tags=new Set((row.dataset.tags||'').split('|').filter(Boolean));
    tags.add('Open-access PDF');
    row.dataset.tags=[...tags].join('|');
    row.dataset.search=(row.dataset.search||'')+' open-access pdf';
    holder.classList.add('pub-tag','pub-tag-oa');
    document.dispatchEvent(new CustomEvent('archive:oa-updated'));
  }
  ready.then(()=>{
    for(const row of rows){
      const doi=doiNorm(row.dataset.doi),local=localMetadata[doi]?.openalexSnapshot;
      const title=row.querySelector('.pub-title')?.textContent||'';
      if(local&&doiNorm(local.doi)===doi&&similar(local.title,title)){
        fillAuthors(row,{author:local.authors},'OpenAlex snapshot');
        // Local PDF availability is a separate fact from open-access licensing.
        if(local.openAccess&&localPdfs[doi]){
          const tags=new Set((row.dataset.tags||'').split('|').filter(Boolean));tags.add('Open-access PDF');row.dataset.tags=[...tags].join('|');
        }
      }
    }
    document.dispatchEvent(new CustomEvent('archive:oa-updated'));
  });
  let oaScanStarted=false;
  async function scanOpenAccess(){
    if(oaScanStarted||!window.SitePrivacy?.allows('external'))return;
    oaScanStarted=true;
    await ready;
    await Promise.all(rows.filter(row=>row.dataset.oaChecked!=='1').map(async row=>{
      const result=await openalex(row.dataset.doi);
      fillOA(row,result);
    }));
    document.dispatchEvent(new CustomEvent('archive:oa-updated'));
  }
  document.addEventListener('archive:scan-oa',scanOpenAccess);
  async function hydrateRow(row){
    if(row.dataset.metaRequested||!window.SitePrivacy?.allows('external'))return;
    row.dataset.metaRequested='1';
    await ready;
    const doi=row.dataset.doi;
    const title=row.querySelector('.pub-title')?.textContent||'';
    if(!doi)return;
    const [work,oa]=await Promise.all([crossref(doi,title),openalex(doi)]);
    if(work)fillAuthors(row,work);
    fillOA(row,oa);
  }
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{
      entries.forEach(e=>{if(e.isIntersecting){observer.unobserve(e.target);hydrateRow(e.target)}})
    },{rootMargin:'300px 0px',threshold:0});
    rows.forEach(row=>observer.observe(row));
  }else{
    rows.slice(0,12).forEach(hydrateRow);
  }
  function year(work){
    const date=work?.published?.['date-parts']?.[0]?.[0]||
      work?.issued?.['date-parts']?.[0]?.[0]||work?.created?.['date-parts']?.[0]?.[0];
    return Number.isInteger(date)?date:null;
  }
  function authorCitation(a){
    const initials=String(a.given||'').trim().split(/\s+/).filter(Boolean).map(x=>x[0]?.toUpperCase()+'.').join(' ');
    return [a.family,initials].filter(Boolean).join(', ');
  }
  function citation(work){
    const authors=(work.author||[]).map(authorCitation).filter(Boolean).join('; ');
    const y=year(work)||'n.d.';
    const title=safeTitle(work.title?.[0]||'');
    const journal=safeTitle(work['container-title']?.[0]||'');
    const vol=work.volume?' '+work.volume:'';
    const issue=work.issue?'('+work.issue+')':'';
    const page=work.page?', '+work.page:'';
    const suffix=journal?'. '+journal+vol+issue+page:'';
    return [authors||'Authors not supplied by Crossref','('+y+').',title+suffix+'.','https://doi.org/'+work.DOI].join(' ').replace(/\.\./g,'.');
  }
  function bibEscape(value){
    return String(value||'').replace(/\\/g,'\\textbackslash{}').replace(/[{}]/g,c=>c==='{'?'\\{':'\\}').replace(/[&%#$]/g,c=>'\\'+c);
  }
  function bibtex(work){
    const y=year(work)||'unknown',authors=(work.author||[]).map(a=>[a.given,a.family].filter(Boolean).join(' ')).filter(Boolean);
    const family=(work.author?.[0]?.family||'Research').replace(/[^a-z]/gi,'');
    const key=family+y+(work.DOI||'').replace(/[^a-z0-9]/gi,'').slice(-8);
    const fields={
      author:authors.join(' and '),title:work.title?.[0],journal:work['container-title']?.[0],
      year:y==='unknown'?'':y,volume:work.volume,number:work.issue,pages:work.page,doi:work.DOI,
      url:'https://doi.org/'+work.DOI
    };
    return '@article{'+key+',\n'+Object.entries(fields).filter(([,v])=>v).map(([k,v])=>'  '+k+' = {'+bibEscape(v)+'}').join(',\n')+'\n}\n';
  }
  function ris(work){
    const lines=['TY  - JOUR'];
    (work.author||[]).forEach(a=>{const name=[a.family,a.given].filter(Boolean).join(', ');if(name)lines.push('AU  - '+name)});
    const fields=[['TI',work.title?.[0]],['JO',work['container-title']?.[0]],['PY',year(work)],
      ['VL',work.volume],['IS',work.issue],['SP',work.page],['DO',work.DOI],['UR','https://doi.org/'+work.DOI]];
    fields.forEach(([code,value])=>{if(value)lines.push(code+'  - '+String(value).replace(/[\r\n]+/g,' '))});
    return lines.concat(['ER  - ','']).join('\r\n');
  }
  function save(content,name,type){
    const url=URL.createObjectURL(new Blob([content],{type}));
    const a=document.createElement('a');
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  const citationData=new WeakMap();
  cited.forEach(panel=>{
    const doi=panel.dataset.doi;
    const row=panel.closest('.archive-record');
    const status=panel.querySelector('.citation-status');
    const citationText=panel.querySelector('.citation-text');
    const button=panel.querySelector('.citation-copy');
    const bib=panel.querySelector('.citation-bibtex');
    const risButton=panel.querySelector('.citation-ris');
    async function load(){
      if(citationData.has(panel))return citationData.get(panel);
      if(!window.SitePrivacy?.allows('external')){
        status.textContent='Live citation lookup is disabled in your cookie preferences. Open the DOI link or allow external research services.';
        return null;
      }
      status.textContent='Looking up publisher-registered citation…';
      const result=ready.then(()=>crossref(doi,row?.querySelector('.pub-title')?.textContent||''));
      citationData.set(panel,result);
      const work=await result;
      if(work){
        citationText.textContent=citation(work);
        status.textContent='Verified bibliographic metadata from Crossref';
        [button,bib,risButton].forEach(x=>{if(x)x.disabled=false});
      }else{
        status.textContent='Verified citation metadata is unavailable. Please use the publisher link.';
      }
      return work;
    }
    panel.addEventListener('toggle',()=>{if(panel.open)load()});
    button?.addEventListener('click',async ()=>{
      const work=await load();if(!work)return;
      const value=citation(work);
      try{
        if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(value);
        else {
          const ta=text('textarea','',value);ta.style.position='fixed';ta.style.left='-9999px';
          document.body.append(ta);ta.select();
          if(!document.execCommand('copy'))throw Error('Clipboard unavailable');
          ta.remove();
        }
        status.textContent='Citation copied';
      }catch(_){status.textContent='Clipboard blocked. Select and copy the citation above.'}
    });
    bib?.addEventListener('click',async ()=>{
      const work=await load();if(work)save(bibtex(work),'citation-'+doi.replace(/[^a-z0-9]/gi,'-')+'.bib','text/plain;charset=utf-8');
    });
    risButton?.addEventListener('click',async ()=>{
      const work=await load();if(work)save(ris(work),'citation-'+doi.replace(/[^a-z0-9]/gi,'-')+'.ris','application/x-research-info-systems;charset=utf-8');
    });
  });
})();
