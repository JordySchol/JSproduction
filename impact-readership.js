/* Source-specific readership statistics. Missing observations never mean zero. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root&&root.document)api.init(root.document);
})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const normalizeDoi=v=>String(v||'').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').toLowerCase();
const amount=v=>/^\d+$/.test(String(v??'').trim())?Number(v):null;
const fmt=v=>v===null?'N/A':v.toLocaleString('en-US');
function parseCSV(input){
  const records=[];let row=[],field='',quoted=false;
  for(let i=0;i<input.length;i++){
    const ch=input[i];
    if(ch==='"'&&quoted&&input[i+1]==='"'){field+='"';i++;}
    else if(ch==='"')quoted=!quoted;
    else if(ch===','&&!quoted){row.push(field);field='';}
    else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&input[i+1]==='\n')i++;row.push(field);field='';if(row.some(v=>v.trim()))records.push(row);row=[];}
    else field+=ch;
  }
  row.push(field);if(row.some(v=>v.trim()))records.push(row);
  const [head,...rows]=records;if(!head)return [];
  return rows.filter(r=>r.some(v=>v.trim())&&!String(r[0]).startsWith('#')).map(r=>Object.fromEntries(head.map((col,i)=>[col.trim(),String(r[i]||'').trim()])));
}
function metrics(rows,papers){
  const known=new Set(papers.map(p=>normalizeDoi(p.doi)));
  const clean=rows.filter(row=>/^\d{4}-\d{2}-\d{2}$/.test(row.date||'')&&known.has(normalizeDoi(row.doi))&&row.source);
  // Latest observation for each provider and DOI. Avoid double counting repeated snapshots.
  const latest=new Map();
  clean.sort((a,b)=>a.date.localeCompare(b.date)).forEach(row=>{
    const key=normalizeDoi(row.doi)+'|'+row.source.toLowerCase();
    latest.set(key,{...row,doi:normalizeDoi(row.doi),views:amount(row.views),downloads:amount(row.downloads),readers:amount(row.readers)});
  });
  const current=[...latest.values()];
  const count=key=>current.filter(r=>r[key]!==null).length;
  const sum=key=>current.reduce((n,r)=>n+(r[key]??0),0);
  return {current,history:clean,coverage:{views:count('views'),downloads:count('downloads'),readers:count('readers')},totals:{views:count('views')?sum('views'):null,downloads:count('downloads')?sum('downloads'):null,readers:count('readers')?sum('readers'):null}};
}
async function init(doc){
  const host=doc.getElementById('impact-readership');if(!host)return;
  const $=id=>doc.getElementById(id);
  const state=$('readership-status');
  try{
    const [pub,usage,snapshotResponse]=await Promise.all([
      fetch('publications.json',{cache:'no-store'}),
      fetch('impact-data/readership.csv',{cache:'no-store'}),
      fetch('impact-data/readership-history.json',{cache:'no-store'}).catch(()=>null)
    ]);
    if(!pub.ok||!usage.ok)throw Error('Source file unavailable');
    const papers=await pub.json(),rows=parseCSV(await usage.text()),data=metrics(rows,papers);
    const snapshots=snapshotResponse?.ok?(await snapshotResponse.json()).snapshots||[]:[];
    const latestSnapshot=snapshots.at(-1);
    const names=new Map(papers.map(p=>[normalizeDoi(p.doi),p]));
    const selectors=['views','downloads','readers'];
    selectors.forEach(key=>{
      const value=$('readership-'+key),coverage=$('readership-'+key+'-coverage');
      value.textContent=fmt(data.totals[key]);
      coverage.textContent=data.coverage[key]+' source-specific records';
    });
    state.textContent=data.current.length?'Latest verified source readings · '+data.current.map(r=>r.date).sort().at(-1):(latestSnapshot?'Source check recorded '+latestSnapshot.date+' · No verified usage counts available yet.':'No verified usage records available yet.');
    const selector=$('readership-metric'),body=$('readership-table-body'),more=$('readership-show-more'),chart=$('readership-trend');
    let expanded=false;
    function render(){
      const key=selector.value;
      const eligible=data.current.filter(r=>r[key]!==null).sort((a,b)=>b[key]-a[key]);
      body.replaceChildren();
      const display=expanded?eligible:eligible.slice(0,10);
      if(!eligible.length){
        const tr=doc.createElement('tr'),td=doc.createElement('td');td.colSpan=4;td.textContent='No verified '+key+' data for tracked publications.';tr.append(td);body.append(tr);
      }
      display.forEach(r=>{
        const paper=names.get(r.doi),tr=doc.createElement('tr');
        const cell=(value)=>{const td=doc.createElement('td');td.textContent=value;tr.append(td);return td;};
        const first=doc.createElement('td'),link=doc.createElement('a');
        link.href=paper?.url||'https://doi.org/'+encodeURIComponent(r.doi);link.textContent=paper?.title||r.doi;
        link.rel='noopener noreferrer';link.target='_blank';first.append(link);tr.append(first);
        cell(fmt(r[key]));cell(r.source);cell(r.date);body.append(tr);
      });
      more.hidden=eligible.length<=10;more.textContent=expanded?'Show fewer':'Show all '+eligible.length+' records';
      globalThis.ImpactReveal?.cancel('readership-trend');
      chart.replaceChildren();
      // Cohort growth needs at least two dated observations for the same paper, source and metric.
      const longitudinal=new Map();
      data.history.forEach(row=>{
        const value=amount(row[key]);if(value===null)return;
        const id=normalizeDoi(row.doi)+'|'+row.source.toLowerCase();
        if(!longitudinal.has(id))longitudinal.set(id,[]);
        longitudinal.get(id).push({date:row.date,value});
      });
      const repeated=[...longitudinal.values()].filter(series=>new Set(series.map(p=>p.date)).size>=2);
      if(!repeated.length){chart.textContent='Growth charts will appear after two verified observations from the same provider and publication.';return;}
      const grouped=new Map();
      repeated.forEach(series=>series.forEach(p=>{
        const key=p.date;const entry=grouped.get(key)||{total:0,count:0};
        entry.total+=p.value;entry.count++;grouped.set(key,entry);
      }));
      const points=[...grouped].sort(([a],[b])=>a.localeCompare(b));
      const max=Math.max(1,...points.map(([,v])=>v.total)),width=700,height=180,pad=30;
      const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.setAttribute('class','ia-chart');svg.setAttribute('aria-label','Available readership observations; total coverage may differ by date');
      const minTime=Date.parse(points[0][0]),maxTime=Date.parse(points.at(-1)[0]);
      const xy=([date,p])=>[pad+(Date.parse(date)-minTime)/Math.max(1,maxTime-minTime)*(width-2*pad),height-pad-(p.total/max)*(height-2*pad)];
      const path=doc.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('d',points.map((p,i)=>(i?'L':'M')+xy(p).join(',')).join(' '));
      path.setAttribute('fill','none');path.setAttribute('stroke','#69ded1');path.setAttribute('stroke-width','3');svg.append(path);
      points.forEach(p=>{const c=doc.createElementNS('http://www.w3.org/2000/svg','circle');const [x,y]=xy(p);c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r','4');c.setAttribute('fill','#69ded1');const title=doc.createElementNS('http://www.w3.org/2000/svg','title');title.textContent=p[0]+': '+fmt(p[1].total)+' across '+p[1].count+' readings';c.append(title);svg.append(c);});
      chart.append(svg);
      globalThis.ImpactReveal?.register(svg,'readership-trend','line');
      const note=doc.createElement('p');note.className='impact-hint';note.textContent='Dates may include different subsets of publications. Compare the same provider and paper before interpreting changes.';chart.append(note);
    }
    selector.addEventListener('change',()=>{expanded=false;render();});
    more.addEventListener('click',()=>{expanded=!expanded;render();});
    render();
  }catch(error){state.textContent='Readership source data unavailable.';console.warn('Readership statistics:',error);}
}
return {parseCSV,metrics,init};
});
