const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vd=require('../assets/js/visitor-dashboard.js');
const cfg={clientId:'123-example.apps.googleusercontent.com',propertyId:'123456789',streamId:'16559280189'};
function raw(request){
 const dims=(request.dimensions||[]).map(x=>x.name),metrics=request.metrics.map(x=>x.name);
 const values={date:'20261215',isoYearIsoWeek:'202651',yearMonth:'202612',countryId:'JP',country:'Japan',sessionSourceMedium:'google / organic',pagePath:'/JSproduction/publications.html',landingPage:'/JSproduction/',deviceCategory:'desktop',newVsReturning:'new'};
 const nums={totalUsers:'5',activeUsers:'4',newUsers:'3',sessions:'7',screenPageViews:'11',userEngagementDuration:'124',engagementRate:'0.6'};
 return {dimensionHeaders:dims.map(name=>({name})),metricHeaders:metrics.map(name=>({name})),rows:[{dimensionValues:dims.map(key=>({value:values[key]})),metricValues:metrics.map(key=>({value:nums[key]}))}],rowCount:1,metadata:{timeZone:'Asia/Tokyo'}};
}
test('read-only dashboard validates configuration and scopes requests to selected GA4 website stream',()=>{
 assert.equal(vd.configured(cfg),true);assert.equal(vd.configured({...cfg,propertyId:'G-123'}),false);assert.equal(vd.configured({...cfg,clientId:'secret'}),false);
 assert.equal(vd.SCOPE,'https://www.googleapis.com/auth/analytics.readonly');
 const reports=vd.plan(30,'isoYearIsoWeek',cfg.streamId);
 assert.equal(reports.length,8);
 assert.deepEqual(reports[0].request.dateRanges,[{startDate:'30daysAgo',endDate:'yesterday'}]);
 assert.deepEqual(reports[1].request.dimensions,[{name:'isoYearIsoWeek'}]);
 for(const row of reports){assert.equal(row.request.dimensionFilter.filter.fieldName,'streamId');assert.equal(row.request.dimensionFilter.filter.stringFilter.value,cfg.streamId);}
 assert.ok(reports.find(x=>x.key==='pages').request.dimensions.every(x=>x.name!=='pagePathPlusQueryString'));
 assert.throws(()=>vd.plan(3000,'date',cfg.streamId));
});
test('parse reports using response headers, preserve unavailable metrics and compute average engagement correctly',()=>{
 const summary=vd.parse(raw(vd.plan(30,'date',cfg.streamId)[0].request));
 assert.deepEqual(vd.summaryValues(summary),{users:5,sessions:7,views:11,newUsers:3,engagement:31,engagementRate:.6});
 assert.equal(vd.summaryValues({rows:[]}).users,null);assert.equal(vd.fmt(null),'N/A');assert.equal(vd.fmt(0),'0');
 const missing=vd.parse({metricHeaders:[{name:'totalUsers'}],rows:[{metricValues:[{value:''}]}],metadata:{subjectToThresholding:true}});
 assert.equal(missing.rows[0].totalUsers,null);assert.equal(missing.thresholded,true);
 assert.equal(vd.duration(3671),'1h 1m');assert.equal(vd.fmtPct(.6),'60%');assert.equal(vd.fmtPct(null),'N/A');
});
test('periods are queried directly, use ISO week starts and do not sum unique users',()=>{
 assert.equal(vd.dateValue('20261215','date'),Date.UTC(2026,11,15));
 assert.equal(vd.dateValue('20260230','date'),null);
 assert.equal(vd.dateValue('202701','isoYearIsoWeek'),Date.UTC(2027,0,4));
 assert.equal(vd.dateValue('202612','yearMonth'),Date.UTC(2026,11,1));
 assert.equal(vd.nextPeriod(Date.UTC(2026,11,1),'yearMonth'),Date.UTC(2027,0,1));
 assert.equal(vd.trendRows([{date:'20261215',totalUsers:5},{date:'20261213',totalUsers:3},{date:'bad',totalUsers:20}],'date').length,2);
 assert.deepEqual(vd.pageLabel('/JSproduction/publications.html'),{label:'Publications',detail:'/JSproduction/publications.html'});
});
test('authenticated reports use only the read-only bearer header, batching, and no client-side persistent cache',async()=>{
 const calls=[];
 const fetcher=async(url,options)=>{calls.push({url,options});const body=JSON.parse(options.body);return {ok:true,json:async()=>({reports:body.requests.map(raw)})};};
 const results=await vd.retrieve(fetcher,cfg,'short-lived-test-token',7,'date');
 assert.equal(calls.length,2);assert.deepEqual(calls.map(x=>JSON.parse(x.options.body).requests.length),[5,3]);assert.equal(Object.keys(results).length,8);
 for(const call of calls){assert.equal(call.options.headers.Authorization,'Bearer short-lived-test-token');assert.equal(call.options.cache,'no-store');assert.equal(call.options.credentials,'omit');assert.match(call.url,/properties\/123456789:batchRunReports$/);assert.ok(!call.url.includes('token'));}
});
test('one incompatible report falls back to separate queries instead of losing all dashboard data',async()=>{
 let calls=0;
 const fetcher=async(url,options)=>{
  calls++;const body=JSON.parse(options.body);
  if(url.endsWith('batchRunReports')&&calls===1)return {ok:false,status:400};
  if(url.endsWith('batchRunReports'))return {ok:true,json:async()=>({reports:body.requests.map(raw)})};
  if(body.dimensions?.[0]?.name==='pagePath')return {ok:false,status:403};
  return {ok:true,json:async()=>raw(body)};
 };
 const reports=await vd.retrieve(fetcher,cfg,'test-token',30,'date');
 assert.equal(reports.pages.error,403);assert.equal(reports.summary.data.rows[0].totalUsers,5);assert.ok(reports.devices.data);
});
class Node {
 constructor(tag='div'){this.tagName=tag;this.children=[];this.attrs={};this.events={};this.style={};this.hidden=false;this.disabled=false;this.value='';this.textContent='';this.classList={toggle(){},add(){}};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;this.textContent='';}
 setAttribute(k,v){this.attrs[k]=String(v);}
 getAttribute(k){return this.attrs[k];}
 addEventListener(k,fn){this.events[k]=fn;}
 querySelectorAll(selector){return this.walk().filter(n=>selector==='[data-country]'?('data-country' in n.attrs):n.tagName===selector);}
 walk(){return this.children.flatMap(n=>n instanceof Node?[n,...n.walk()]:[]);}
 remove(){}
 fire(k,event={}){return this.events[k]?.(event);}
}
function app(config=cfg,consent=true){
 const html=fs.readFileSync(path.join(__dirname,'../visitor-statistics.html'),'utf8');
 const nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(match=>[match[1],new Node()]));
 const head=new Node('head'),switches=['totalUsers','sessions','screenPageViews'].map(value=>Object.assign(new Node('input'),{value,checked:true}));
 nodes.get('vd-period').value='30';nodes.get('vd-grain').value='date';
 const document={head,hidden:false,getElementById:id=>nodes.get(id)||null,createElement:tag=>new Node(tag),createElementNS:(ns,tag)=>new Node(tag),
 querySelectorAll:sel=>sel.includes('vd-trend-switches')?(sel.includes(':checked')?switches.filter(s=>s.checked):switches):[]};
 const calls=[],timers=[],events={};let opened=0,options,requested=0,revoked=0;
 const win={document,AbortController,SitePrivacy:{allows:()=>consent,openSettings:()=>opened++},
  addEventListener:(name,fn)=>events[name]=fn,setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},clearTimeout(){},setInterval(){return 1;},clearInterval(){},
  fetch:async(url,opts)=>{
   calls.push(url);
   if(url.endsWith('/searchAnalytics/query'))return {ok:true,json:async()=>({rows:[]})};
   if(url.endsWith('world-map.json'))return {ok:true,json:async()=>({features:[{properties:{code:'JP',name:'Japan',centroid:[138,36]},geometry:{type:'Polygon',coordinates:[[[130,30],[145,30],[145,44],[130,30]]]}}]})};
   if(url.endsWith(':runReport'))return {ok:true,json:async()=>raw(JSON.parse(opts.body))};
   return {ok:true,json:async()=>({reports:JSON.parse(opts.body).requests.map(raw)})};
  },
  get localStorage(){throw Error('Dashboard must not use persistent storage');},
  google:{accounts:{oauth2:{initTokenClient:o=>{options=o;return{requestAccessToken(){requested++;}}},revoke(){revoked++;}}}}
 };
 vd.init(win,config);
 return {win,nodes,head,calls,events,timers,opened:()=>opened,requested:()=>requested,revoked:()=>revoked,authorization:()=>options,click:id=>nodes.get(id).fire('click')};
}
const flush=async()=>{for(let i=0;i<6;i++)await new Promise(resolve=>setImmediate(resolve));};
test('unconfigured or opted-out dashboard does not load Google sign-in or report data',()=>{
 const a=app({...cfg,clientId:''});assert.equal(a.nodes.get('vd-connect').disabled,true);assert.deepEqual(a.calls,[]);
 const denied=app(cfg,false);denied.click('vd-connect');assert.equal(denied.opened(),1);assert.deepEqual(denied.calls,[]);assert.equal(denied.head.children.length,0);
});
test('Google Identity Services script is loaded only following explicit sign-in preparation',()=>{
 // Remove mock Google library after initialization so the first explicit click must create it.
 const a=app();delete a.win.google;assert.equal(a.head.children.length,0);assert.deepEqual(a.calls,[]);
 a.click('vd-connect');assert.equal(a.head.children.length,1);assert.equal(a.head.children[0].src,'https://accounts.google.com/gsi/client');assert.deepEqual(a.calls,[]);
});
test('authorized mock account receives graphs, refresh and disconnect clear private data',async()=>{
 const a=app();assert.equal(a.nodes.get('vd-reports').hidden,true);assert.deepEqual(a.calls,[]);
 a.click('vd-connect');assert.equal(a.requested(),0);a.click('vd-connect');assert.equal(a.requested(),1);
 assert.equal(a.authorization().scope,vd.SCOPE+' https://www.googleapis.com/auth/webmasters.readonly');assert.equal(a.authorization().include_granted_scopes,false);
 a.authorization().callback({access_token:'test-token',scope:vd.SCOPE,expires_in:3600});await flush();
 assert.equal(a.nodes.get('vd-reports').hidden,false);assert.equal(a.nodes.get('vd-total-users').textContent,'5');assert.equal(a.nodes.get('vd-engagement').textContent,'31s');
 assert.equal(a.nodes.get('vd-trend-chart').querySelectorAll('circle').length,3);assert.ok(a.nodes.get('vd-map').querySelectorAll('path').length>0);
 assert.equal(a.calls.filter(url=>url.endsWith(':batchRunReports')).length,2);assert.equal(a.calls.filter(url=>url.endsWith('/searchAnalytics/query')).length,8);assert.equal(a.calls.length,13);
 a.click('vd-refresh');await flush();assert.equal(a.calls.filter(url=>url.endsWith(':batchRunReports')).length,4);assert.equal(a.calls.length,25);
 a.click('vd-disconnect');assert.equal(a.revoked(),1);assert.equal(a.nodes.get('vd-reports').hidden,true);assert.equal(a.nodes.get('vd-total-users').textContent,'N/A');assert.equal(a.nodes.get('vd-map').children.length,0);
});
test('insufficient scope and expired token never reveal private reports',async()=>{
 const a=app();a.click('vd-connect');a.click('vd-connect');
 a.authorization().callback({access_token:'token',scope:'profile',expires_in:3600});await flush();assert.deepEqual(a.calls,[]);
 a.authorization().callback({access_token:'token',scope:vd.SCOPE,expires_in:3600});await flush();assert.equal(a.nodes.get('vd-reports').hidden,false);
 const expiry=a.timers.find(t=>t.ms>1000000);assert.ok(expiry);expiry.fn();assert.equal(a.nodes.get('vd-reports').hidden,true);assert.equal(a.nodes.get('vd-total-users').textContent,'N/A');
});
test('public portfolio pages link to visitor statistics without publishing report data',()=>{
 const root=path.join(__dirname,'..');
 for(const file of fs.readdirSync(root).filter(p=>p.endsWith('.html')&&p!=='visitor-statistics.html')){
  assert.match(fs.readFileSync(path.join(root,file),'utf8'),/<a[^>]*href="\/?visitor-statistics\.html"[^>]*>Visitor statistics<\/a>/,file);
 }
 const visitor=fs.readFileSync(path.join(root,'visitor-statistics.html'),'utf8');
 assert.match(visitor,/id="vd-reports" hidden/);assert.doesNotMatch(visitor,/GTM-|accounts\.google\.com\/gsi\/client|analyticsdata\.googleapis\.com/);
});

test('the production client is connected to the correct property and remains authorization-gated',async()=>{
 assert.equal(vd.CONFIG.clientId,'527032456175-shm89otfdlfu6eauvhq3q843c05cfup0.apps.googleusercontent.com');assert.equal(vd.CONFIG.propertyId,'570271760');assert.equal(vd.configured(),true);
 const a=app(vd.CONFIG,true);assert.equal(a.nodes.get('vd-connect').disabled,false);assert.equal(a.nodes.get('vd-reports').hidden,true);assert.deepEqual(a.calls,[]);
 a.click('vd-connect');a.click('vd-connect');assert.equal(a.authorization().client_id,vd.CONFIG.clientId);
 assert.deepEqual(a.calls,[]);
 a.authorization().callback({access_token:'test-token',scope:vd.SCOPE,expires_in:3600});await flush();
 assert.ok(a.calls.filter(url=>url.includes('analyticsdata.googleapis.com')).every(url=>url.includes('/properties/570271760:batchRunReports')||url.includes('/properties/570271760:runReport')||url.includes('/properties/571728772:runReport')));
 assert.equal(a.nodes.get('vd-total-users').textContent,'5');
 a.click('vd-disconnect');assert.equal(a.nodes.get('vd-reports').hidden,true);
});

test('comparison uses identical exact calendar dates and stream-specific aggregate counts',async()=>{
 const range=vd.comparisonPeriod(7,new Date('2026-12-27T03:00:00Z'));
 assert.deepEqual(range,{startDate:'2026-12-17',endDate:'2026-12-23'});
 assert.equal(vd.comparisonPeriod(365,new Date('2026-12-27T03:00:00Z')).startDate,'2025-12-24');
 const s=vd.COMPARISON_SITES.map((site,i)=>({...site,propertyId:i?'999999999':'123456789'}));
 const calls=[];
 const fetcher=async(url,opts)=>{
  calls.push({url,...opts});
  if(url.includes('lucaambrosio.com'))return {ok:false,status:403};
  if(url.endsWith('/searchAnalytics/query'))return {ok:true,json:async()=>({rows:[{clicks:3,impressions:100,ctr:.03,position:12.4}]})};
  return {ok:true,json:async()=>raw(JSON.parse(opts.body))};
 };
 const results=await vd.retrieveComparison(fetcher,s,'token',range);
 assert.equal(calls.length,4);
 for(const call of calls){
   const body=JSON.parse(call.body);
   assert.equal(call.headers.Authorization,'Bearer token');
   assert.equal(call.cache,'no-store');
   assert.equal(call.credentials,'omit');
   if(call.url.endsWith(':runReport')){
      assert.deepEqual(body.dateRanges,[range]);assert.equal(body.dimensions,undefined);
      assert.equal(body.dimensionFilter.filter.stringFilter.value,call.url.includes('999999999')?'16633725906':'16559280189');
   }else{assert.equal(body.startDate,range.startDate);assert.equal(body.endDate,range.endDate);assert.equal(body.dataState,'final');}
 }
 assert.deepEqual(vd.comparisonMetrics(results[0]),{users:5,sessions:7,views:11,clicks:3,impressions:100,ctr:.03,position:12.4});
 assert.equal(results[1].search.error,403);
 assert.equal(vd.comparisonMetrics(results[1]).position,null);
 assert.equal(vd.comparisonMetrics(results[1]).users,5);
 assert.equal(vd.comparisonPlan({...s[1],propertyId:''},range),null);
});
test('comparison is hidden and cleared on disconnect; the configured Luca property is fetched only after authorization',async()=>{
 const a=app();
 assert.equal(a.nodes.get('vd-luca-property-setup').hidden,true);
 assert.deepEqual(a.calls,[]);
 a.click('vd-connect');a.click('vd-connect');
 a.authorization().callback({access_token:'test-token',scope:vd.SCOPE,expires_in:3600});await flush();
 assert.ok(a.calls.some(url=>url.includes('/properties/571728772:runReport')));
 assert.equal(a.nodes.get('vd-compare-results').children.length,1);
 a.nodes.get('vd-compare-period').value='7';await a.nodes.get('vd-compare-period').fire('change');await flush();
 assert.ok(a.nodes.get('vd-compare-status').textContent.includes('Shared reporting dates'));
 a.click('vd-disconnect');assert.equal(a.nodes.get('vd-compare-results').children.length,0);assert.equal(a.nodes.get('vd-reports').hidden,true);
});
