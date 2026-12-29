const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const original=fs.readFileSync(path.join(root,'assets/js/site-privacy.js'),'utf8');
const configured=original.replace(/const MEASUREMENT_ID = '[^']*';/,"const MEASUREMENT_ID = 'G-TEST123456';");
const key='jsproduction-privacy-choice',version='2026-12-16-v1:G-TEST123456';
const choice=(analytics,external,at=Date.now())=>JSON.stringify({version,at,analytics,external});
class Node {
 constructor(tag='div',text=''){this.tagName=tag;this.textContent=text;this.children=[];this.dataset={};this.events={};this.hidden=false;this.classList={add(){}};}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(k,v){this[k]=v;}
 addEventListener(k,fn){this.events[k]=fn;}
 querySelector(tag){return this.walk().find(n=>n.tagName===tag)||null;}
 walk(){return this.children.flatMap(n=>n instanceof Node?[n,...n.walk()]:[]);}
 focus(){}
 click(){this.events.click?.();}
}
function browser({code=configured,saved=null,pathname='/JSproduction/publications.html',referrer='https://www.linkedin.com/feed/?private=1',search='?utm_source=linkedin&utm_medium=social&email=private@example.com',cookie='jsproduction_ga=abc; other_ga=def'}={}){
 const local=new Map(saved===null?[]:[[key,saved]]),session=new Map(),writes=[];
 const storage=map=>({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)});
 const head=new Node('head'),body=new Node('body'),html=new Node('html'),events={},windowEvents={};
 const document={head,body,documentElement:html,readyState:'loading',title:'Test',referrer,baseURI:'https://jordyschol.github.io/JSproduction/',
  createElement:t=>new Node(t),addEventListener:(n,fn)=>events[n]=fn,
  querySelector:s=>s.startsWith('.__dimensions')||s.startsWith('.altmetric')?new Node('div'):null,querySelectorAll:()=>[],
  get cookie(){return cookie},set cookie(v){writes.push(v)}
 };
 let reloads=0;
 const location={origin:'https://jordyschol.github.io',pathname,search,reload(){reloads++}};
 const window={addEventListener:(n,fn)=>windowEvents[n]=fn};
 const context=vm.createContext({window,document,location,localStorage:storage(local),sessionStorage:storage(session),URL,URLSearchParams,Date,JSON,Object,Number,Error});
 vm.runInContext(code,context);events.DOMContentLoaded();
 return {window,document,html,local,session,writes,windowEvents,scripts:()=>head.children.map(n=>n.src||n.href),reloads:()=>reloads,
  button:label=>body.walk().find(n=>n.tagName==='button'&&n.textContent===label),banner:()=>body.walk().find(n=>n.id==='site-privacy-banner')};
}
test('first visit and rejected choice make no optional network request',()=>{
 const b=browser();assert.equal(b.html.dataset.externalServices,'blocked');assert.equal(b.html.dataset.analyticsConsent,'blocked');assert.deepEqual(b.scripts(),[]);
 assert.equal(b.banner().hidden,false);assert.equal(b.window['ga-disable-G-TEST123456'],true);assert.ok(!b.window.dataLayer);
 b.button('Reject all').click();assert.equal(b.banner().hidden,true);assert.equal(JSON.parse(b.local.get(key)).analytics,false);
 const rejected=browser({saved:b.local.get(key)});assert.deepEqual(rejected.scripts(),[]);assert.equal(rejected.banner().hidden,true);
});
test('analytics and third-party grants are independent and only load after permission',()=>{
 let b=browser({saved:choice(true,false)});
 assert.equal(b.scripts().length,1);assert.match(b.scripts()[0],/googletagmanager/);
 assert.equal(b.html.dataset.externalServices,'blocked');
 const cfg=[...b.window.dataLayer].find(x=>x[0]==='config')[2];
 assert.equal(cfg.page_location,'https://jordyschol.github.io/JSproduction/publications.html');assert.equal(cfg.page_referrer,'https://www.linkedin.com/');
 assert.equal(cfg.campaign_source,'linkedin');assert.equal(cfg.allow_google_signals,false);assert.equal(cfg.allow_ad_personalization_signals,false);
 b=browser({saved:choice(false,true)});assert.equal(b.scripts().length,3);assert.ok(b.scripts().every(s=>!s.includes('googletagmanager')));assert.ok(!b.window.dataLayer);
 b=browser({saved:choice(true,true)});assert.equal(b.scripts().length,4);
});
test('withdrawal disables GA, clears only portfolio cookies, and reloads into blocked state',()=>{
 const b=browser({saved:choice(true,true)});b.button('Cookie settings').click();b.button('Reject all').click();
 assert.equal(b.reloads(),1);assert.equal(b.window['ga-disable-G-TEST123456'],true);assert.ok(b.writes.length>0);assert.ok(b.writes.every(s=>s.startsWith('jsproduction_ga=')));
 const fresh=browser({saved:b.local.get(key)});assert.equal(fresh.scripts().length,0);
});
test('expired, malformed and new-provider choices fail closed; visitor dashboard excluded from measurement',()=>{
 for(const saved of [choice(true,true,Date.now()-181*86400000),'invalid',JSON.stringify({version:'old',at:Date.now(),analytics:true,external:true})])assert.deepEqual(browser({saved}).scripts(),[]);
 const b=browser({saved:choice(true,false),pathname:'/JSproduction/visitor-statistics.html'});assert.deepEqual(b.scripts(),[]);assert.equal(b.window['ga-disable-G-TEST123456'],true);
});
test('unconnected deployment never sends analytics; accept all changes only external service choice',()=>{
 const code=original.replace(/const MEASUREMENT_ID = '[^']*';/,"const MEASUREMENT_ID = '';");let b=browser({code});
 b.button('Accept all').click();const item=JSON.parse(b.local.get(key));assert.equal(item.analytics,false);assert.equal(item.external,true);assert.equal(b.reloads(),1);
 b=browser({code,saved:b.local.get(key)});assert.equal(b.scripts().length,3);assert.ok(b.scripts().every(s=>!s.includes('googletagmanager')));
});
test('every portfolio HTML page uses the local consent gate and has no eager external scripts, styles, preconnects or images',()=>{
 for(const p of fs.readdirSync(root).filter(p=>p.endsWith('.html'))){
  const html=fs.readFileSync(path.join(root,p),'utf8');
  assert.match(html,/<script src="\/?assets\/js\/site-privacy\.js\?/i,p);
  for(const m of html.matchAll(/<(script|img|iframe|link|source|embed|object|video|audio)\b[^>]*>/gi)){
   const tag=m[0];if(/^<link\b/i.test(tag)&&/rel="canonical"/i.test(tag))continue;
   assert.doesNotMatch(tag,/(?:\s)(?:src|srcset|href|data|poster)\s*=\s*["'](?:https?:)?\/\//i,p+' '+tag.slice(0,150));
  }
 }
 const css=fs.readFileSync(path.join(root,'assets/css/style.css'),'utf8');
 assert.doesNotMatch(css,/@import\s+[^;]*https?:/i);
 // Profile icons are now local even when external research services are disabled.
 const career=fs.readFileSync(path.join(root,'assets/js/career.js'),'utf8');
 const profiles=career.slice(career.indexOf('function renderProfiles'),career.indexOf('const MONTH_NAMES'));
 assert.ok(profiles.includes("img.src='assets/images/profiles/'+slug+'.svg'"));
 assert.doesNotMatch(profiles,/https?:|fetch\(|\.domain/);
 for(const name of ['linkedin','researchgate','scholar','orcid','scopus']){
  const svg=fs.readFileSync(path.join(root,'assets/images/profiles',name+'.svg'),'utf8');
  assert.doesNotMatch(svg,/<script|(?:href|src)\s*=|url\(/i);
 }
 const pubs=fs.readFileSync(path.join(root,'publications.html'),'utf8');
 assert.match(pubs,/data-external-src="https:\/\//);
 for(const file of ['assets/js/publication-tools.js','assets/js/publication-abstracts.js','assets/js/featured-carousel.js'])assert.match(fs.readFileSync(path.join(root,file),'utf8'),/SitePrivacy\?\.allows\('external'\)/,file);
});

test('production GA4 ID is loaded only after consent and never via Tag Manager', () => {
 const id='G-0GKFVQ17JW', keyVersion='2026-12-16-v1:'+id;
 assert.ok(original.includes("const MEASUREMENT_ID = '"+id+"';"));
 const fresh=browser({code:original});
 assert.deepEqual(fresh.scripts(),[]);
 assert.equal(fresh.window['ga-disable-'+id],true);
 fresh.button('Accept all').click();
 assert.equal(fresh.reloads(),1);
 const granted=browser({code:original,saved:fresh.local.get(key)});
 assert.ok(granted.scripts().includes('https://www.googletagmanager.com/gtag/js?id='+id));
 assert.ok(granted.scripts().every(url=>!url.includes('gtm.js')));
 assert.equal(JSON.parse(fresh.local.get(key)).version,keyVersion);
 granted.button('Cookie settings').click();granted.button('Reject all').click();
 assert.equal(granted.window['ga-disable-'+id],true);
 assert.deepEqual(browser({code:original,saved:granted.local.get(key)}).scripts(),[]);
});
