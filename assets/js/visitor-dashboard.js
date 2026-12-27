/* Private visitor analytics. No credentials or report data are persisted.
   Google Identity Services provides a short-lived, read-only token after an
   explicit user action. Google Analytics enforces property permissions. */
(function(scope,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(scope?.document)api.init(scope);
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const CONFIG=Object.freeze({
    clientId:'527032456175-shm89otfdlfu6eauvhq3q843c05cfup0.apps.googleusercontent.com',
    propertyId:'570271760',
    streamId:'16559280189'
  });
  const SCOPE='https://www.googleapis.com/auth/analytics.readonly';
  const SEARCH_SCOPE='https://www.googleapis.com/auth/webmasters.readonly';
  const API='https://analyticsdata.googleapis.com/v1beta/properties/';
  const GIS='https://accounts.google.com/gsi/client';
  const DATE_OPTIONS=[7,30,90,365];
  const GRAINS=['date','isoYearIsoWeek','yearMonth'];
  const SERIES=[
    {key:'totalUsers',label:'Visitors',color:'#65ded4'},
    {key:'sessions',label:'Sessions',color:'#79a9f5'},
    {key:'screenPageViews',label:'Page views',color:'#bba6f6'}
  ];
  const SUMMARY=['totalUsers','sessions','screenPageViews','newUsers','activeUsers','userEngagementDuration','engagementRate'];
  const COUNT=['sessions','totalUsers'];
  const numeric=value=>{
    if((typeof value!=='number'&&typeof value!=='string')||(typeof value==='string'&&!value.trim()))return null;
    const n=Number(value);return Number.isFinite(n)&&n>=0?n:null;
  };
  const fmt=value=>numeric(value)===null?'N/A':Number(value).toLocaleString('en-US',{maximumFractionDigits:0});
  const fmtPct=value=>numeric(value)===null?'N/A':(100*Number(value)).toLocaleString('en-US',{maximumFractionDigits:1})+'%';
  function duration(seconds){
    const n=numeric(seconds);if(n===null)return 'N/A';
    const s=Math.round(n),h=Math.floor(s/3600),m=Math.floor(s%3600/60);
    return h?h+'h '+m+'m':m?m+'m '+s%60+'s':s+'s';
  }
  function configured(config=CONFIG){
    return /^[\w.-]+\.apps\.googleusercontent\.com$/.test(config.clientId)&&/^\d+$/.test(config.propertyId)&&/^\d+$/.test(config.streamId);
  }
  function plan(days=30,grain='date',streamId=CONFIG.streamId){
    days=Number(days);
    if(!DATE_OPTIONS.includes(days)||!GRAINS.includes(grain)||!/^\d+$/.test(streamId))throw Error('Invalid reporting parameters');
    const report=(key,dimensions,metrics,{order,limit}={})=>{
      const request={dateRanges:[{startDate:days+'daysAgo',endDate:'yesterday'}],
        metrics:metrics.map(name=>({name})),
        dimensionFilter:{filter:{fieldName:'streamId',stringFilter:{matchType:'EXACT',value:streamId,caseSensitive:true}}}};
      if(dimensions.length)request.dimensions=dimensions.map(name=>({name}));
      if(order)request.orderBys=[order];
      if(limit)request.limit=String(limit);
      return {key,request};
    };
    const ascending=dimensionName=>({dimension:{dimensionName},desc:false});
    const descending=metricName=>({metric:{metricName},desc:true});
    return [
      report('summary',[],SUMMARY),
      report('trend',[grain],SERIES.map(s=>s.key),{order:ascending(grain),limit:400}),
      report('countries',['countryId','country'],['totalUsers','sessions'],{order:descending('totalUsers'),limit:300}),
      report('sources',['sessionSourceMedium'],COUNT,{order:descending('sessions'),limit:20}),
      report('pages',['pagePath'],['screenPageViews','totalUsers'],{order:descending('screenPageViews'),limit:20}),
      report('landing',['landingPage'],COUNT,{order:descending('sessions'),limit:20}),
      report('devices',['deviceCategory'],COUNT,{order:descending('sessions'),limit:15}),
      report('returning',['newVsReturning'],COUNT,{order:descending('sessions'),limit:15})
    ];
  }
  function parse(raw){
    if(!raw||typeof raw!=='object')throw Error('Malformed report');
    const dimensions=(raw.dimensionHeaders||[]).map(h=>h.name),metrics=(raw.metricHeaders||[]).map(h=>h.name);
    const rows=(Array.isArray(raw.rows)?raw.rows:[]).map(row=>{
      const item={};
      dimensions.forEach((name,i)=>{item[name]=typeof row.dimensionValues?.[i]?.value==='string'?row.dimensionValues[i].value:'(not set)'});
      metrics.forEach((name,i)=>{item[name]=numeric(row.metricValues?.[i]?.value)});
      return item;
    });
    const meta=raw.metadata||{};
    return {rows,rowCount:numeric(raw.rowCount),timezone:typeof meta.timeZone==='string'?meta.timeZone:'',
      thresholded:meta.subjectToThresholding===true,dataLoss:meta.dataLossFromOtherRow===true,sampled:Array.isArray(meta.samplingMetadatas)&&meta.samplingMetadatas.length>0};
  }
  async function query(fetcher,propertyId,token,endpoint,payload,signal){
    if(!/^\d+$/.test(propertyId)||typeof token!=='string'||!token)throw Error('Authorization required');
    const response=await fetcher(API+propertyId+':'+endpoint,{
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},
      body:JSON.stringify(payload),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal
    });
    if(!response.ok){const error=Error('Analytics API returned '+response.status);error.status=response.status;throw error;}
    return response.json();
  }
  async function retrieve(fetcher,config,token,days,grain,signal){
    const items=plan(days,grain,config.streamId),out={};
    for(let start=0;start<items.length;start+=5){
      const batch=items.slice(start,start+5);
      if(signal?.aborted)break;
      try{
        const response=await query(fetcher,config.propertyId,token,'batchRunReports',{requests:batch.map(item=>item.request)},signal);
        if(!Array.isArray(response.reports)||response.reports.length!==batch.length)throw Error('Incomplete Analytics response');
        batch.forEach((item,index)=>out[item.key]={data:parse(response.reports[index])});
      }catch(error){
        if(error.status===400&&!signal?.aborted){
          // A single incompatible report should not hide every other panel.
          await Promise.all(batch.map(async item=>{
            try{out[item.key]={data:parse(await query(fetcher,config.propertyId,token,'runReport',item.request,signal))};}
            catch(e){out[item.key]={error:e.status||'network'};}
          }));
        }else batch.forEach(item=>out[item.key]={error:error.status||'network'});
      }
    }
    return out;
  }
  // Add another site here once its owner grants Google reporting access.
  const COMPARISON_SITES=Object.freeze([
    {key:'jordy',name:'Jordy Schol',domain:'jordyschol.com',propertyId:CONFIG.propertyId,streamId:CONFIG.streamId,searchSite:'sc-domain:jordyschol.com',color:'#65ded4'},
    {key:'luca',name:'Luca Ambrosio',domain:'lucaambrosio.com',propertyId:'571728772',streamId:'16633725906',searchSite:'sc-domain:lucaambrosio.com',color:'#e6a088'}
  ]);
  const COMPARISON_METRICS=['totalUsers','sessions','screenPageViews'];
  function comparisonPeriod(days,now=new Date()){
    days=Number(days);if(![7,30,365].includes(days))throw Error('Invalid comparison period');
    // Search Console dates follow Pacific time. Use a shared finalized window,
    // with a three-day lag, rather than compare different days across properties.
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(now);
    const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
    const end=Date.UTC(+p.year,+p.month-1,+p.day)-3*86400000,start=end-(days-1)*86400000;
    const iso=t=>new Date(t).toISOString().slice(0,10);
    return {startDate:iso(start),endDate:iso(end)};
  }
  function comparisonPlan(site,range){
    if(!/^\d+$/.test(site.propertyId)||!/^\d+$/.test(site.streamId))return null;
    return {dateRanges:[range],metrics:COMPARISON_METRICS.map(name=>({name})),dimensionFilter:{filter:{fieldName:'streamId',stringFilter:{matchType:'EXACT',value:site.streamId,caseSensitive:true}}}};
  }
  async function retrieveComparison(fetcher,sites,token,range,signal){
    const settle=async(fn)=>{try{return {data:await fn()};}catch(e){return {error:e.status||'network'};}};
    return Promise.all(sites.map(async site=>{
      const plan=comparisonPlan(site,range);
      const ga=plan?settle(async()=>parse(await query(fetcher,site.propertyId,token,'runReport',plan,signal))):Promise.resolve({error:'setup'});
      const sc=site.searchSite?settle(async()=>{
        const response=await fetcher('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(site.searchSite)+'/searchAnalytics/query',{
          method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},
          body:JSON.stringify({...range,dimensions:[],type:'web',dataState:'final',rowLimit:1}),
          cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal
        });
        if(!response.ok){const e=Error('Search Console API returned '+response.status);e.status=response.status;throw e;}
        return response.json();
      }):Promise.resolve({error:'setup'});
      const [analytics,search]=await Promise.all([ga,sc]);
      return {site,analytics,search};
    }));
  }
  function comparisonMetrics(result){
    const a=result.analytics?.data?.rows?.[0]||{},g=result.search?.data?.rows?.[0]||{};
    return {users:numeric(a.totalUsers),sessions:numeric(a.sessions),views:numeric(a.screenPageViews),clicks:numeric(g.clicks),impressions:numeric(g.impressions),ctr:numeric(g.ctr),position:numeric(g.position)};
  }
  function dateValue(value,grain){
    const s=String(value||'');
    if(grain==='date'&&/^\d{8}$/.test(s)){
      const y=+s.slice(0,4),m=+s.slice(4,6),d=+s.slice(6);
      const date=new Date(Date.UTC(y,m-1,d));
      return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d?date.getTime():null;
    }
    if(grain==='yearMonth'&&/^\d{6}$/.test(s)){
      const y=+s.slice(0,4),m=+s.slice(4);return m>=1&&m<=12?Date.UTC(y,m-1,1):null;
    }
    if(grain==='isoYearIsoWeek'&&/^\d{6}$/.test(s)){
      const y=+s.slice(0,4),w=+s.slice(4);if(w<1||w>53)return null;
      const jan4=new Date(Date.UTC(y,0,4)),monday=jan4.getTime()-((jan4.getUTCDay()+6)%7)*86400000;return monday+(w-1)*7*86400000;
    }
    return null;
  }
  function dateLabel(time,grain){
    if(!Number.isFinite(time))return 'N/A';
    return new Date(time).toLocaleDateString('en-US',{month:'short',...(grain==='yearMonth'?{}:{day:'numeric'}),year:'numeric',timeZone:'UTC'});
  }
  function nextPeriod(time,grain){
    if(grain==='yearMonth'){const d=new Date(time);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1);}
    return time+(grain==='isoYearIsoWeek'?7:1)*86400000;
  }
  function trendRows(rows,grain){
    return rows.map(row=>({...row,time:dateValue(row[grain],grain)})).filter(row=>row.time!==null).sort((a,b)=>a.time-b.time);
  }
  function summaryValues(report){
    const r=report?.rows?.[0]||{},active=numeric(r.activeUsers),engagement=numeric(r.userEngagementDuration);
    return {users:numeric(r.totalUsers),sessions:numeric(r.sessions),views:numeric(r.screenPageViews),newUsers:numeric(r.newUsers),
      engagement:active>0&&engagement!==null?engagement/active:null,engagementRate:numeric(r.engagementRate)};
  }
  function pageLabel(path){
    const s=String(path||'(not set)'),clean=s.replace(/^\/JSproduction\/?/,'/').replace(/\?.*$/,'');
    const known={'/':'Homepage','/index.html':'Homepage','/publications.html':'Publications','/career.html':'Career & CV','/career-print.html':'Printable CV','/about.html':'About','/research.html':'Research','/news.html':'News','/contact.html':'Contact','/impact-history.html':'Publication statistics','/privacy.html':'Privacy'};
    return {label:known[clean]||clean,detail:known[clean]?s:''};
  }
  function reportError(errors){
    const codes=Object.values(errors||{}).map(x=>x.error).filter(Boolean);
    if(codes.includes(401))return 'Your Google authorization has expired. Connect again to view the reports.';
    if(codes.includes(403))return 'Google did not authorize the report. Check that the Analytics Data API is enabled and that your Google account has access to this property and is an allowed OAuth test user.';
    if(codes.includes(429))return 'Google Analytics reporting quota is temporarily exhausted. Please refresh later.';
    if(codes.includes(400))return 'One or more reports could not be retrieved from Google Analytics. Check the configured property and stream.';
    return 'The reports could not be retrieved. Check your connection and try again.';
  }

  function init(window,config=CONFIG){
    const document=window.document,$=id=>document.getElementById(id);
    if(!$('vd-status'))return;
    const allowed=()=>window.SitePrivacy?.allows('external')===true;
    const state={token:null,expiresAt:0,client:null,data:{},world:null,grain:'date',range:null,sequence:0,controller:null,expiryTimer:null,refreshTimer:null,loading:false,comparisonController:null,comparisonSequence:0};
    const status=value=>$('vd-status').textContent=value;
    const msg=value=>$('vd-auth-message').textContent=value;
    const connect=$('vd-connect'),controls=$('vd-controls'),reports=$('vd-reports'),auth=$('vd-auth');
    const el=(tag,className,text)=>{const n=document.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=String(text);return n;};
    const svg=(tag,attrs={},text)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));if(text!==undefined)n.textContent=String(text);return n;};
    const set=(id,value)=>{$(id).textContent=value;};
    const empty=(host,message)=>{host.replaceChildren(el('div','vd-empty',message));};
    const fetcher=(...args)=>window.fetch(...args);
    const active=()=>allowed()&&state.token&&Date.now()<state.expiresAt;
    const reportOf=key=>state.data[key]?.data;
    const summaryIds=['vd-total-users','vd-sessions','vd-views','vd-new-users','vd-engagement','vd-engagement-rate'];
    const renderIds=['vd-trend-table','vd-country-table','vd-source-table','vd-page-table','vd-landing-table','vd-device-table','vd-returning-table','vd-map','vd-trend-chart'];
    function clearRendered(){
      state.comparisonSequence++;state.comparisonController?.abort();state.comparisonController=null;
      $('vd-compare-results')?.replaceChildren();if($('vd-compare-status'))set('vd-compare-status','');
      summaryIds.forEach(id=>set(id,'N/A')); $('vd-search-results')?.replaceChildren();
      renderIds.forEach(id=>$(id).replaceChildren());
      set('vd-country-count','');set('vd-trend-period','');set('vd-updated','');
      set('vd-map-selection','Select a highlighted country to see its visitor count.');
      $('vd-report-notice').hidden=true;$('vd-report-notice').textContent='';
      $('vd-trend-empty').hidden=false;
      reports.hidden=true;
    }
    function disconnect(message, revoke=false){
      const token=state.token;
      state.sequence++;state.controller?.abort();state.controller=null;
      state.token=null;state.expiresAt=0;state.data={};state.range=null;state.loading=false;
      if(state.expiryTimer)window.clearTimeout(state.expiryTimer);state.expiryTimer=null;
      if(state.refreshTimer)window.clearInterval(state.refreshTimer);state.refreshTimer=null;
      clearRendered();auth.hidden=false;controls.hidden=true;
      connect.disabled=!configured(config);connect.textContent=state.client?'Connect Google Analytics':'Prepare Google sign-in';
      status(message||'Private report · not connected to your account');
      msg(configured(config)?'Sign in with the Google account that has access to this website’s Analytics property. Your authorization is read-only.':'Dashboard ready. Google Cloud OAuth client ID and Analytics Property ID are required to connect.');
      if(revoke&&token&&allowed())try{window.google?.accounts?.oauth2?.revoke(token,()=>{});}catch(_){}
    }
    function reportUnavailable(key){
      return state.data[key]?.error?'Report unavailable. Try refreshing.':'No recorded data for this selection.';
    }
    function addTable(id,headings,rows,columns,{barKey=null}={}){
      const host=$(id);if(!rows.length){empty(host,'No recorded data for this selection.');return;}
      const scroll=el('div','impact-table-scroll'),table=el('table','impact-table');
      const thead=el('thead'),tr=el('tr');
      headings.forEach(value=>{const th=el('th','',value);th.setAttribute('scope','col');tr.append(th);});thead.append(tr);table.append(thead);
      const tbody=el('tbody'),max=barKey?Math.max(1,...rows.map(row=>numeric(row[barKey])||0)):1;
      rows.forEach(row=>{
        const item=el('tr');
        columns.forEach((get,i)=>{
          const td=el('td');
          const value=get(row);
          if(i===0&&value&&typeof value==='object'){
            td.append(el('span','vd-rank-label',value.label));
            if(value.detail)td.append(el('span','impact-doi',value.detail));
          }else td.textContent=String(value??'N/A');
          if(i===0&&barKey){const bar=el('div','vd-bar-track'),fill=el('span');bar.setAttribute('aria-hidden','true');fill.style.width=Math.min(100,100*(numeric(row[barKey])||0)/max)+'%';bar.append(fill);td.append(bar);}
          item.append(td);
        });tbody.append(item);
      });
      table.append(tbody);scroll.append(table);host.replaceChildren(scroll);
    }
    function summary(){
      const s=summaryValues(reportOf('summary'));
      set('vd-total-users',fmt(s.users));set('vd-sessions',fmt(s.sessions));set('vd-views',fmt(s.views));set('vd-new-users',fmt(s.newUsers));
      set('vd-engagement',duration(s.engagement));set('vd-engagement-rate',fmtPct(s.engagementRate));
    }
    function trend(){
      const data=reportOf('trend'),chart=$('vd-trend-chart'),placeholder=$('vd-trend-empty');
      chart.replaceChildren();placeholder.hidden=false;
      if(!data){placeholder.textContent=reportUnavailable('trend');empty($('vd-trend-table'),reportUnavailable('trend'));set('vd-trend-period','');return;}
      const rows=trendRows(data.rows,state.grain),selected=new Set([...document.querySelectorAll('#vd-trend-switches input:checked')].map(n=>n.value));
      const selectedSeries=SERIES.filter(item=>selected.has(item.key)),all=rows.flatMap(row=>selectedSeries.map(item=>numeric(row[item.key]))).filter(n=>n!==null);
      set('vd-trend-period',rows.length+' reported '+(state.grain==='date'?'days':state.grain==='yearMonth'?'months':'weeks'));
      addTable('vd-trend-table',['Period','Visitors','Sessions','Page views'],rows,[r=>dateLabel(r.time,state.grain),r=>fmt(r.totalUsers),r=>fmt(r.sessions),r=>fmt(r.screenPageViews)]);
      if(!rows.length||!all.length||!selectedSeries.length){placeholder.textContent=selectedSeries.length?'No recorded observations.':'Select a metric to display.';return;}
      placeholder.hidden=true;
      const left=66,right=22,top=25,bottom=43,width=960,height=330,pw=width-left-right,ph=height-top-bottom;
      const low=rows[0].time,high=rows[rows.length-1].time;
      const maximum=Math.max(4,Math.ceil(Math.max(...all)/4)*4),x=time=>left+(high===low ? .5 : (time-low)/(high-low))*pw,y=value=>top+ph-value/maximum*ph;
      for(let k=0;k<=4;k++){const val=maximum*k/4,yy=y(val);chart.append(svg('line',{x1:left,x2:width-right,y1:yy,y2:yy,class:'impact-gridline'}),svg('text',{x:left-9,y:yy+4,class:'impact-axis','text-anchor':'end'},fmt(val)));}
      const ticks=[...new Set([low,rows[Math.floor((rows.length-1)/2)].time,high])];
      ticks.forEach((time,i)=>chart.append(svg('text',{x:x(time),y:height-12,class:'impact-axis','text-anchor':ticks.length===1?'middle':i===0?'start':i===ticks.length-1?'end':'middle'},dateLabel(time,state.grain))));
      selectedSeries.forEach(item=>{
        let path='',previous=null;
        rows.forEach(row=>{
          const value=numeric(row[item.key]);if(value===null){previous=null;return;}
          const join=previous!==null&&nextPeriod(previous,state.grain)===row.time;
          path+=(join?' L':' M')+x(row.time).toFixed(2)+' '+y(value).toFixed(2);previous=row.time;
        });
        if(path)chart.append(svg('path',{d:path,stroke:item.color,class:'impact-line'}));
        rows.forEach(row=>{const value=numeric(row[item.key]);if(value===null)return;const mark=svg('circle',{cx:x(row.time),cy:y(value),r:rows.length>100?2.3:4,fill:item.color,class:'impact-mark vd-trend-dot',tabindex:0});mark.append(svg('title',{},dateLabel(row.time,state.grain)+' · '+item.label+': '+fmt(value)));chart.append(mark);});
      });
    }
    function mapSelection(code,name,users,sessions){
      set('vd-map-selection',name+': '+fmt(users)+' visitors · '+fmt(sessions)+' sessions');
      $('vd-map').querySelectorAll('[data-country]').forEach(node=>node.classList.toggle('vd-map-selected',node.getAttribute('data-country')===code));
    }
    function geography(){
      const r=reportOf('countries'),host=$('vd-map'),table=$('vd-country-table');
      if(!r){empty(host,reportUnavailable('countries'));empty(table,reportUnavailable('countries'));set('vd-country-count','');return;}
      const rows=r.rows.slice().sort((a,b)=>(numeric(b.totalUsers)||0)-(numeric(a.totalUsers)||0));
      const byCode=new Map(rows.filter(row=>/^[A-Z]{2}$/.test(row.countryId)).map(row=>[row.countryId,row]));
      set('vd-country-count',byCode.size+' reported countries');
      addTable('vd-country-table',['Country','Visitors','Sessions'],rows,[row=>({label:row.country||'(not set)',detail:/^[A-Z]{2}$/.test(row.countryId)?row.countryId:''}),row=>fmt(row.totalUsers),row=>fmt(row.sessions)],{barKey:'totalUsers'});
      if(!rows.length){empty(host,'No country observations for this selection.');set('vd-map-selection','No recorded countries.');return;}
      if(!Array.isArray(state.world?.features)){empty(host,'Geographic basemap unavailable. Countries are listed below.');return;}
      const world=state.world,canvas=svg('svg',{viewBox:'0 0 960 480',role:'group','aria-label':'Interactive map of visitor countries'}),max=Math.max(1,...rows.map(row=>numeric(row.totalUsers)||0));
      const projection=point=>[(point[0]+180)/360*960,(90-point[1])/180*480];
      const polygon=rings=>rings.map(ring=>ring.map((point,index)=>(index?'L':'M')+projection(point).map(v=>v.toFixed(1)).join(',')).join(' ')+'Z').join(' ');
      for(let lon=-150;lon<180;lon+=30){const x=projection([lon,0])[0];canvas.append(svg('line',{x1:x,x2:x,y1:0,y2:480,class:'vd-map-grid'}));}
      for(let lat=-60;lat<=60;lat+=30){const y=projection([0,lat])[1];canvas.append(svg('line',{x1:0,x2:960,y1:y,y2:y,class:'vd-map-grid'}));}
      const points=[];
      function interact(node,code,row){
        const name=row.country||code,value=fmt(row.totalUsers);
        node.setAttribute('data-country',code);node.setAttribute('role','button');node.setAttribute('tabindex','0');node.setAttribute('aria-label',name+': '+value+' visitors');
        const select=()=>mapSelection(code,name,row.totalUsers,row.sessions);
        node.addEventListener('click',select);node.addEventListener('focus',select);node.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();select();}});
      }
      world.features.forEach(feature=>{
        const g=feature.geometry,code=feature.properties?.code,record=byCode.get(code),count=numeric(record?.totalUsers);
        const polys=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:[];
        const path=svg('path',{d:polys.map(polygon).join(' '),fill:count>0?'rgba(101,222,212,'+(.23+.57*Math.sqrt(count/max))+')':'#163244',class:'vd-map-country'+(record?' vd-map-observed':''),'fill-rule':'evenodd'});
        path.append(svg('title',{},(feature.properties?.name||code||'Country')+': '+(record?fmt(count)+' visitors':'Not reported')));
        canvas.append(path);if(record){interact(path,code,record);if(count>0&&Array.isArray(feature.properties?.centroid))points.push({code,row:record,point:projection(feature.properties.centroid),count});}
      });
      points.sort((a,b)=>b.count-a.count).forEach(point=>{
        const bubble=svg('circle',{cx:point.point[0],cy:point.point[1],r:3+16*Math.sqrt(point.count/max),class:'vd-map-bubble'});
        bubble.append(svg('title',{},point.row.country+': '+fmt(point.count)+' visitors'));interact(bubble,point.code,point.row);canvas.append(bubble);
      });
      host.replaceChildren(canvas);set('vd-map-selection','Select a highlighted country to see its visitor count.');
    }
    function breakdown(key,id,headings,cols,barKey){
      const data=reportOf(key);if(!data){empty($(id),reportUnavailable(key));return;}
      addTable(id,headings,data.rows,cols,{barKey});
    }
    function render(){
      summary();trend();geography();
      breakdown('sources','vd-source-table',['Source / medium','Sessions','Visitors'],[r=>r.sessionSourceMedium,r=>fmt(r.sessions),r=>fmt(r.totalUsers)],'sessions');
      breakdown('pages','vd-page-table',['Page','Views','Visitors'],[r=>pageLabel(r.pagePath),r=>fmt(r.screenPageViews),r=>fmt(r.totalUsers)],'screenPageViews');
      breakdown('landing','vd-landing-table',['Landing page','Sessions','Visitors'],[r=>pageLabel(r.landingPage),r=>fmt(r.sessions),r=>fmt(r.totalUsers)],'sessions');
      breakdown('devices','vd-device-table',['Device','Sessions','Visitors'],[r=>r.deviceCategory,r=>fmt(r.sessions),r=>fmt(r.totalUsers)],'sessions');
      breakdown('returning','vd-returning-table',['Visitor type','Sessions','Visitors'],[r=>r.newVsReturning==='new'?'New':r.newVsReturning==='returning'?'Returning':r.newVsReturning,r=>fmt(r.sessions),r=>fmt(r.totalUsers)],'sessions');
      const items=Object.values(state.data),data=items.filter(x=>x.data).map(x=>x.data),notice=$('vd-report-notice'),warnings=[];
      if(items.some(x=>x.error))warnings.push('Some report sections are unavailable. '+reportError(state.data));
      if(data.some(x=>x.thresholded))warnings.push('Google applied privacy thresholds; some rows may be omitted.');
      if(data.some(x=>x.dataLoss))warnings.push('Google grouped some high-cardinality values into other rows.');
      if(data.some(x=>x.sampled))warnings.push('Google indicated sampled report data.');
      if(data.length&&!data.some(x=>x.rows.length))warnings.push('No report data yet for this period. New GA4 properties may take time to receive and process consented visits.');
      notice.textContent=warnings.join(' ');notice.hidden=!warnings.length;
      const timezone=data.find(x=>x.timezone)?.timezone;
      set('vd-period-note','Last '+$('vd-period').value+' complete calendar days ending yesterday'+(timezone?' · Property time zone: '+timezone:'')+'. Recent data may still be processing. Reports refresh every five minutes while this tab is open and visible.');
    }
    function comparisonSiteList(){
      // The numeric property ID is not a credential. An ID entered here remains
      // in this tab only; the existing read-only OAuth token controls access.
      const entered=String($('vd-luca-property')?.value||'').trim();
      return COMPARISON_SITES.map(site=>{
        if(site.key==='jordy')return {...site,propertyId:config.propertyId,streamId:config.streamId};
        if(site.key==='luca'&&!site.propertyId&&/^\d{6,15}$/.test(entered))return {...site,propertyId:entered};
        return site;
      });
    }
    function comparisonStatus(result){
      const problems=[];
      const describe=(source,o,missing)=>{
        if(o.error==='setup')problems.push(source+': '+missing);
        else if(o.error===403||o.error===404)problems.push(source+': access or verification required');
        else if(o.error===401)problems.push(source+': reconnect');
        else if(o.error===429)problems.push(source+': quota reached');
        else if(o.error)problems.push(source+': unavailable');
        else if(!o.data?.rows?.length)problems.push(source+': no reported data');
        else if(o.data.thresholded||o.data.sampled||o.data.dataLoss)problems.push(source+': partial reporting');
      };
      describe('Analytics',result.analytics,'property ID needed');
      describe('Search',result.search,'property not configured');
      return problems.join(' · ')||'Reports available';
    }
    function renderComparison(results,range){
      const host=$('vd-compare-results');
      const rows=results.map(result=>({...result,...comparisonMetrics(result)}));
      const headings=['Website','Visitors','Sessions','Page views','Search clicks','Impressions','CTR','Avg. position'];
      const scroll=el('div','vd-compare-scroll'),table=el('table','vd-compare-table');
      const thead=el('thead'),head=el('tr');
      headings.forEach(label=>{const th=el('th','',label);th.setAttribute('scope','col');head.append(th);});thead.append(head);table.append(thead);
      const tbody=el('tbody'),maxUsers=Math.max(1,...rows.map(r=>r.users??0)),maxClicks=Math.max(1,...rows.map(r=>r.clicks??0));
      rows.forEach(row=>{
        const tr=el('tr'),site=el('th','vd-compare-name');site.setAttribute('scope','row');
        const mark=el('span','vd-compare-site-mark');mark.style.background=row.site.color;mark.setAttribute('aria-hidden','true');
        site.append(mark,el('span','vd-compare-site',row.site.name),el('small','',row.site.domain),el('small','vd-compare-coverage',comparisonStatus(row)));tr.append(site);
        ['users','sessions','views','clicks','impressions','ctr','position'].forEach(key=>{
          const n=row[key],td=el('td');
          td.append(el('strong','',key==='ctr'?fmtPct(n):key==='position'?(n===null?'N/A':n.toFixed(1)):fmt(n)));
          if((key==='users'||key==='clicks')&&n!==null){
            const bar=el('div','vd-compare-meter'),fill=el('span');fill.style.background=row.site.color;fill.style.width=(100*n/(key==='users'?maxUsers:maxClicks))+'%';bar.setAttribute('aria-hidden','true');bar.append(fill);td.append(bar);
          }
          tr.append(td);
        });tbody.append(tr);
      });table.append(tbody);scroll.append(table);host.replaceChildren(scroll);
      set('vd-compare-status',range.startDate+' to '+range.endDate+' · Shared reporting dates');
    }
    async function refreshComparison(){
      if(!active()||!$('vd-compare-results')||reports.hidden)return;
      const days=Number($('vd-compare-period').value)||30,range=comparisonPeriod(days),seq=++state.comparisonSequence,token=state.token;
      state.comparisonController?.abort();const controller=new window.AbortController();state.comparisonController=controller;
      $('vd-compare-results').replaceChildren();set('vd-compare-status','Loading private comparison reports…');
      try{
        const results=await retrieveComparison(fetcher,comparisonSiteList(),token,range,controller.signal);
        if(!active()||seq!==state.comparisonSequence||controller.signal.aborted)return;
        if(results.some(r=>r.analytics.error===401||r.search.error===401)){disconnect('Google authorization expired. Connect again.');return;}
        renderComparison(results,range);
      }catch(_){if(active()&&seq===state.comparisonSequence&&!controller.signal.aborted)set('vd-compare-status','Comparison unavailable. Try refreshing.');}
    }
    async function searchReport(days,signal,sequence){
      const host=$('vd-search-results');if(!host)return;
      const end=new Date(Date.now()-3*86400000),start=new Date(end.getTime()-(days-1)*86400000);
      const date=d=>d.toISOString().slice(0,10);
      const request=async dimensions=>{
        const response=await fetcher('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent('sc-domain:jordyschol.com')+'/searchAnalytics/query',{method:'POST',headers:{Authorization:'Bearer '+state.token,'Content-Type':'application/json'},body:JSON.stringify({startDate:date(start),endDate:date(end),dimensions,type:'web',dataState:'final',rowLimit:dimensions[0]==='date'?400:20}),cache:'no-store',credentials:'omit',signal});
        if(!response.ok)throw Error('Search Console API: '+response.status);return response.json();
      };
      host.textContent='Loading Google Search Console reports…';
      try{
        const results=await Promise.all([[],['date'],['query'],['page'],['country'],['device']].map(request));
        if(!active()||sequence!==state.sequence||signal.aborted)return;
        host.replaceChildren();
        host.append(el('p','impact-hint',date(start)+' to '+date(end)+' · Finalized Google web search data; recent days excluded.'));
        const row=results[0].rows?.[0];
        const grid=el('div','vd-kpis');
        const pct=v=>Number.isFinite(v)?(v*100).toFixed(2)+'%':'N/A';
        const pos=v=>Number.isFinite(v)?v.toFixed(1):'N/A';
        [['Search clicks',fmt(row?.clicks)],['Search impressions',fmt(row?.impressions)],['Click-through rate',pct(row?.ctr)],['Average position',pos(row?.position)]].forEach(([label,value])=>{const card=el('div','impact-kpi');card.append(el('div','impact-kpi-label',label),el('strong','',value));grid.append(card);});host.append(grid);
        ['Search history','Top search queries','Top search pages','Search countries','Search devices'].forEach((label,i)=>{
          const details=el('details','ia-details');details.open=i===0;details.append(el('summary','',label));const body=el('div','vd-report-body');body.id='vd-sc-table-'+i;details.append(body);host.append(details);
          const rows=results[i+1].rows||[];
          addTable(body.id,[label,'Clicks','Impressions','CTR','Position'],rows,[r=>r.keys?.[0]||'',r=>fmt(r.clicks),r=>fmt(r.impressions),r=>pct(r.ctr),r=>pos(r.position)]);
        });
        host.append(el('p','impact-hint','Search Console excludes some anonymized queries. Top rows do not necessarily sum to property totals. Average position is not a fixed ranking.'));
      }catch(e){if(active()&&sequence===state.sequence&&!signal.aborted)host.textContent='Search Console unavailable. Enable the Google Search Console API in your Google Cloud project, reconnect and grant read-only Search Console access. '+e.message;}
    }
    async function refresh(){
      if(!active()){disconnect('Authorization expired or external services are disabled. Connect again.');return;}
      const days=Number($('vd-period').value),grain=$('vd-grain').value,sequence=++state.sequence;
      state.controller?.abort();const controller=new window.AbortController();state.controller=controller;
      state.loading=true;$('vd-refresh').disabled=true;status('Retrieving private Google Analytics reports…');
      // Keep the last successful view on same-period refreshes to avoid a layout jump.
      // Never display a previous date range or interval as the new selection.
      const keepPrior=state.range===days&&state.grain===grain&&!reports.hidden&&Object.values(state.data).some(x=>x.data);
      if(!keepPrior){state.data={};clearRendered();}
      try{
        const next=await retrieve(fetcher,config,state.token,days,grain,controller.signal);
        if(!active()||sequence!==state.sequence||controller.signal.aborted)return;
        if(Object.values(next).some(x=>x.error===401)){disconnect('Google authorization expired. Connect again.');return;}
        const available=Object.values(next).some(x=>x.data);
        if(available){
          state.data=next;state.grain=grain;state.range=days;
          if(!state.world)try{
            const response=await fetcher('impact-data/world-map.json',{cache:'force-cache',credentials:'same-origin',signal:controller.signal});if(response.ok)state.world=await response.json();
          }catch(_){}
          if(!active()||sequence!==state.sequence||controller.signal.aborted)return;
          reports.hidden=false;render();
          set('vd-updated','Updated '+new Date().toLocaleString());
          status('Private reports connected');
          searchReport(days,controller.signal,sequence);
          refreshComparison();
        }else{
          const notice=$('vd-report-notice');notice.textContent=reportError(next)+(keepPrior?' The previous report remains displayed.':'');notice.hidden=false;status(keepPrior?'Reports could not refresh':'Reports unavailable');
        }
      }catch(_){if(active()&&sequence===state.sequence){status(keepPrior?'Reports could not refresh':'Reports unavailable');const notice=$('vd-report-notice');notice.textContent='Could not fetch reports. Try refreshing.'+(keepPrior?' The previous report remains displayed.':'');notice.hidden=false;}}
      finally{if(sequence===state.sequence){state.loading=false;$('vd-refresh').disabled=false;}}
    }
    function authorized(response){
      if(!allowed()){disconnect('External services are disabled.');return;}
      if(response?.error||!response?.access_token||!String(response.scope||'').split(/\s+/).includes(SCOPE)){
        connect.disabled=false;status('Google authorization was not granted');msg('Choose the Google account with Analytics access and grant the read-only Analytics permission to continue.');return;
      }
      const ttl=Number(response.expires_in);
      if(!Number.isFinite(ttl)||ttl<=5){connect.disabled=false;status('Google returned an invalid or expired authorization. Please connect again.');return;}
      state.token=response.access_token;state.expiresAt=Date.now()+Math.max(0,ttl-5)*1000;
      if(state.expiryTimer)window.clearTimeout(state.expiryTimer);
      if(state.refreshTimer)window.clearInterval(state.refreshTimer);
      state.expiryTimer=window.setTimeout(()=>disconnect('Google authorization expired. Connect again.'),Math.min(2147483647,Math.max(0,state.expiresAt-Date.now())));
      state.refreshTimer=window.setInterval(()=>{if(!document.hidden&&!state.loading&&active())refresh();},300000);
      auth.hidden=true;controls.hidden=false;refresh();
    }
    function oauthError(){connect.disabled=false;status('Google sign-in did not complete');msg('If a popup was blocked, allow Google sign-in popups and try again.');}
    function initClient(){
      try{
        state.client=window.google.accounts.oauth2.initTokenClient({client_id:config.clientId,scope:SCOPE+' '+SEARCH_SCOPE,include_granted_scopes:false,callback:authorized,error_callback:oauthError});
        connect.textContent='Connect Google Analytics';connect.disabled=false;status('Google sign-in ready');msg('Click Connect Google Analytics and select the account that owns or has access to the property.');
      }catch(_){connect.disabled=false;status('Google sign-in unavailable');msg('Check your OAuth client ID and authorized JavaScript origin.');}
    }
    function prepare(){
      if(!configured(config))return;
      if(!allowed()){status('External services are disabled');msg('Allow external services in Cookie settings before requesting Google sign-in.');window.SitePrivacy?.openSettings();return;}
      if(state.client){
        try{connect.disabled=true;state.client.requestAccessToken({prompt:'select_account'});}catch(_){oauthError();}
        return;
      }
      if(window.google?.accounts?.oauth2){initClient();return;}
      connect.disabled=true;status('Preparing Google sign-in…');
      const script=el('script');script.src=GIS;script.async=true;script.referrerPolicy='no-referrer';
      const timer=window.setTimeout(()=>{script.remove();oauthError();},12000);
      script.addEventListener('load',()=>{window.clearTimeout(timer);if(allowed())initClient();else oauthError();},{once:true});
      script.addEventListener('error',()=>{window.clearTimeout(timer);script.remove();oauthError();},{once:true});document.head.append(script);
    }
    connect.addEventListener('click',prepare);
    $('vd-disconnect').addEventListener('click',()=>disconnect('Google Analytics disconnected.',true));
    $('vd-refresh').addEventListener('click',refresh);
    $('vd-compare-period')?.addEventListener('change',refreshComparison);
    $('vd-luca-property')?.addEventListener('change',refreshComparison);
    if($('vd-luca-property-setup'))$('vd-luca-property-setup').hidden=!!COMPARISON_SITES.find(x=>x.key==='luca')?.propertyId;
    $('vd-period').addEventListener('change',refresh);$('vd-grain').addEventListener('change',refresh);
    document.querySelectorAll('#vd-trend-switches input').forEach(n=>n.addEventListener('change',()=>{if(active()&&reportOf('trend'))trend();}));
    window.addEventListener('pagehide',()=>{if(state.token)disconnect('Google Analytics disconnected.');});
    window.addEventListener('pageshow',event=>{if(event.persisted&&state.token)disconnect('Connect again to view private reports.');});
    disconnect(configured(config)?'Private report · not connected to your account':'Dashboard ready · Google Cloud connection pending');
  }
  return {CONFIG,SCOPE,configured,numeric,fmt,fmtPct,duration,plan,parse,retrieve,dateValue,dateLabel,nextPeriod,trendRows,summaryValues,pageLabel,reportError,COMPARISON_SITES,comparisonPeriod,comparisonPlan,retrieveComparison,comparisonMetrics,init};
});
