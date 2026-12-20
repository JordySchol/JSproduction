import {createRemoteJWKSet,jwtVerify} from 'jose';
const origin='https://jordyschol.com';
let keys;
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  const headers={'Cache-Control':'private, no-store','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Vary':'Origin'};
  const fail=status=>new Response(null,{status,headers});
  if(request.method!=='GET')return fail(405);
  if(!env.ACCESS_ISSUER||!env.ACCESS_AUD||!env.OWNER_EMAIL)return fail(503);
  try{
   const jwt=request.headers.get('Cf-Access-Jwt-Assertion');
   if(!jwt)return fail(401);
   keys??=createRemoteJWKSet(new URL('/cdn-cgi/access/certs',env.ACCESS_ISSUER));
   const {payload}=await jwtVerify(jwt,keys,{issuer:env.ACCESS_ISSUER,audience:env.ACCESS_AUD,algorithms:['RS256'],requiredClaims:['exp','email']});
   if(payload.email!==env.OWNER_EMAIL)return fail(403);
  }catch{return fail(403);}
  if(url.pathname==='/login')return new Response('Signed in. Return to Visitor Statistics and refresh.',{headers});
  if(url.pathname!=='/summary'||request.headers.get('Origin')!==origin)return fail(403);
  const days=Number(url.searchParams.get('days'));
  if(![7,30].includes(days))return fail(400);
  if(!env.CF_READ_TOKEN||![env.ACCOUNT_ID,env.SITE_TAG].every(x=>/^[a-f0-9]{32}$/i.test(x)))return fail(503);
  const iso=ms=>new Date(ms).toISOString().slice(0,19)+'Z';
  const day=86400000,offset=9*3600000;
  const until=Math.floor((Date.now()+offset)/day)*day-offset;
  const from=until-days*day;
  const query=`{viewer{accounts(filter:{accountTag:"${env.ACCOUNT_ID}"}) {
   totals:rumPageloadEventsAdaptiveGroups(limit:1,filter:{siteTag:"${env.SITE_TAG}",datetime_geq:"${iso(from)}",datetime_lt:"${iso(until)}"}){count sum{visits}}
  }}}`;
  try{
   const response=await fetch('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers:{Authorization:'Bearer '+env.CF_READ_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query})});
   if(!response.ok)return fail(502);
   const body=await response.json();
   const rows=body.data?.viewer?.accounts?.[0]?.totals;
   if(body.errors?.length||!Array.isArray(rows))return fail(502);
   if(!rows.length)return fail(404);
   const views=rows[0].count,visits=rows[0].sum?.visits;
   if(![views,visits].every(n=>Number.isFinite(n)&&n>=0))return fail(502);
   return Response.json({views,visits,start:iso(from+offset).slice(0,10),end:iso(until+offset-1).slice(0,10)},{headers});
  }catch{return fail(502);}
 }
};
