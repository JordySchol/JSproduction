// Annual portfolio simulation. All output stays in this worker's parent tab.
self.onmessage=({data:{papers,year,frac,output,count}})=>{
 const N=10000, size=11;
 let seed=43891;
 function random(){seed=Math.imul(1664525,seed)+1013904223|0;return ((seed>>>0)+.5)/4294967296}
 // Negative binomial with shape 2 as the sum of two geometric draws.
 function draw(mu){if(mu<=0)return 0;const scale=1/Math.log1p(2/mu);return Math.floor(-Math.log(random())*scale)+Math.floor(-Math.log(random())*scale)}
 function h(values){const bins=new Uint32Array(values.length+1);for(const n of values)bins[Math.min(n,values.length)]++;
 let high=0;for(let j=values.length;j>0;j--){high+=bins[j];if(high>=j)return j}return 0}
 const series=()=>Array.from({length:size},()=>new Uint32Array(N));
 const metrics=Array.from({length:6},series),individual=papers.map(series);
 const total=papers.reduce((v,p)=>v+p.n,0);
 // Annual age curve relative to the first full calendar year.
 const age=a=>a<=0?.22:Math.pow(.91,a-1);
 function model(y,f,items){
  const pools=items.map(p=>{
   let n=0,ex=0;
   for(let t=Math.max(p.start,y-2);t<=y;t++){
    const weight=t===y?1:t===y-1?.8:.5;
    n+=(p.b[t]||0)*weight;ex+=age(t-p.year)*(t===y?f:1)*weight
   }
   return {n,ex}
  });
  const avg=pools.reduce((s,p)=>s+p.n,0)/Math.max(1,pools.reduce((s,p)=>s+p.ex,0));
  return pools.map(p=>p.ex?(p.n+.35*avg)/(p.ex+.35):0)
 }
 const rates=model(year,frac,papers);
 const early=papers.filter(p=>p.start<=p.year+1&&p.year+1<year).map(p=>p.b[p.year+1]||0);
 const pool=early.length?early:rates;
 const old=papers.map(p=>p.n),baseH=h(old);
 const weights=papers.map((p,i)=>Array.from({length:size},(_,j)=>rates[i]*age(year+j-p.year)));
 for(let k=0;k<N;k++){
  const ns=old.slice(),strength=rates.map(()=>.5+random()),newRates=[],born=[];
  let existing=total,first=0,later=0;
  for(let j=0;j<size;j++){
   const dt=j===0?1-frac:1,annual=j===0?papers.reduce((s,p)=>s+(p.b[year]||0),0):0;
   const before=existing+first+later;
   const expected=dt*output;
   for(let a=0,l=Math.floor(expected+random());a<l;a++){
    newRates.push(pool[Math.floor(random()*pool.length)]);born.push(j);ns.push(0)
   }
   for(let i=0;i<papers.length;i++){
    const delta=draw(weights[i][j]*strength[i]*dt);
    existing+=delta;ns[i]+=delta;individual[i][j][k]=ns[i]
   }
   for(let i=0;i<born.length;i++){
    const delta=draw(newRates[i]*age(j-born[i])*dt);
    if(born[i]<=3)first+=delta;else later+=delta;
    ns[i+papers.length]+=delta
   }
   const sum=existing+first+later;
   metrics[0][j][k]=sum;metrics[1][j][k]=h(ns);metrics[2][j][k]=annual+sum-before;
   metrics[3][j][k]=existing;metrics[4][j][k]=existing+first;metrics[5][j][k]=count+born.length
  }
 }
 // Fractional allocation keeps multi-topic papers from being counted twice.
 const topics={};
 for(let i=0;i<papers.length;i++){
  const labels=papers[i].topics||['Other'];
  for(const label of labels){
   const entry=topics[label]??={base:0,path:Array(size).fill(0)};
   entry.base+=papers[i].n/labels.length;
   individual[i].forEach((samples,j)=>entry.path[j]+=samples.reduce((a,b)=>a+b,0)/N/labels.length)
  }
 }
 const targets=[[0,[...new Set([(Math.floor(total/100)+1)*100,2000,2500,5000,10000])].sort((a,b)=>a-b)],[1,[...new Set([baseH+1,25,30,40,50])].sort((a,b)=>a-b)],[5,[100,150,200]]];
 function quant(a){a.sort();return [.025,.1,.5,.9,.975].map(p=>a[Math.ceil(p*a.length)-1])}
 const milestones=targets.flatMap(([m,list])=>list.filter(v=>v>[total,baseH,0,0,0,count][m]).map(v=>{
  const years=new Uint16Array(N);years.fill(9999);
  for(let i=0;i<N;i++)for(let j=0;j<size;j++)if(metrics[m][j][i]>=v){years[i]=year+j;break}
  return {m,v,chances:[1,3,5,10].map(n=>years.reduce((a,t)=>a+(t<=year+n),0)),q:quant(years)}
 }));
 const validation=[];
 for(let t=year-4;t<year;t++){
  const group=papers.filter(p=>p.start<t);
  if(!group.length)continue;
  const r=model(t-1,1,group),samples=new Uint32Array(2000);
  for(let i=0;i<samples.length;i++)group.forEach((p,a)=>samples[i]+=draw(r[a]*age(t-p.year)*(.5+random())));
  validation.push([t,group.reduce((s,p)=>s+(p.b[t]||0),0),quant(samples)])
 }
 self.postMessage({topics,metrics:metrics.map(s=>s.map(quant)),baseH,total,milestones,validation,
  individual:individual.map(s=>s.map(a=>({q:quant(a),prob:[50,100,250].map(v=>Math.round(100*a.reduce((n,c)=>n+(c>=v),0)/N))})))})
};