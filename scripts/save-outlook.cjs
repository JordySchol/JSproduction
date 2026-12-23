// node scripts/save-outlook.cjs analytics.json YYYY-MM-DD output-directory revision
// Only revision identifiers and dates goes in Git. Keep the numeric report private.
const fs=require('node:fs'),path=require('node:path');
const [source,today,dir]=process.argv.slice(2),read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const data=read(source),date=data.date.slice(0,10),year=+date.slice(0,4);
if(!/^\d{4}-\d\d-\d\d$/.test(today)||!Number.isFinite(Date.parse(date))||Math.abs(Date.parse(today)-Date.parse(date))>14*86400000||data.works.length<45)throw Error('Check snapshot freshness and coverage');
const papers=data.works.filter(w=>Number.isInteger(w.citations)&&w.citations>=0).map(w=>({n:w.citations,year:w.openalex_year??w.year,start:w.annual_counts_available?Math.max(w.openalex_year??w.year,w.annual_counts_start??9999):9999,b:Object.fromEntries((w.counts_by_year||[]).map(r=>[r.year,r.cited_by_count]))}));
if(papers.length<data.works.length*.9)throw Error('Low coverage');
const input={papers,year,count:data.works.length,output:data.works.filter(w=>w.year>=year-3&&w.year<year).length/3,frac:(Date.parse(date)+86400000-Date.UTC(year,0,1))/(Date.UTC(year+1,0,1)-Date.UTC(year,0,1))};
const month=today.slice(0,7),revision=process.argv[5];
if(!/^[a-f0-9]{40}$/.test(revision))throw Error('Supply the source revision');
const ledger=read(path.join(__dirname,'../impact-data/outlook-revisions.json'));
if(ledger.some(r=>r.saved.slice(0,7)===month))throw Error('Already archived');
let result;
global.self={postMessage:r=>result=r};
require('../assets/js/publication-model-v2.js');self.onmessage({data:input});
const {metrics,baseH,total}=result;
const record={saved:today,date,model:2,revision};
const report={saved:today,sourceDate:date,model:2,scenario:'Current pace',papersPerYear:input.output,measured:{citations:total,hIndex:baseH,papers:input.count},percentiles:[2.5,10,50,90,97.5],yearEnds:metrics[0].map((q,j)=>({year:year+j,citations:q,hIndex:metrics[1][j],annualCitations:metrics[2][j],papers:metrics[5][j]})),milestones:result.milestones.map(r=>({target:r.v,metric:['citations','h-index',null,null,null,'papers'][r.m],percentByYears:[1,3,5,10].map((n,i)=>[year+n,r.chances[i]/100])}))};
if(report.yearEnds.some(r=>r.citations[0]<total||r.hIndex[0]<baseH))throw Error('Non-monotone forecast');
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'Publication-outlook-'+month+'.json'),JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(path.join(dir,'outlook-revisions.json'),JSON.stringify([...ledger,record])+'\n');
