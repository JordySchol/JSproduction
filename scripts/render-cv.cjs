const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
(async()=>{
 const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
 let browser;
 try {
  for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:8765/career-print.html')).ok)break}catch{} await new Promise(r=>setTimeout(r,200));}
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  await page.goto('http://127.0.0.1:8765/career-print.html',{waitUntil:'load'});
  await page.waitForSelector('.cv-print-page .cv-resume-row');
  await page.waitForFunction(()=>{const a=[...document.querySelectorAll('[data-openalex-metric]')];return a.length===2&&a.every(x=>/^\d[\d,]*$/.test(x.textContent.trim()))});
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));for(const a of document.querySelectorAll('.cv-print-page a[href]')){const u=new URL(a.href);if(u.hostname==='127.0.0.1')a.href='https://jordyschol.com'+u.pathname+u.search+u.hash;}});
  await page.emulateMedia({media:'print'});
  await page.pdf({path:'Jordy-Schol-CV.pdf',format:'A4',preferCSSPageSize:true,printBackground:true});
  if(fs.statSync('Jordy-Schol-CV.pdf').size<10000)throw Error('Unexpectedly small PDF');
 } finally {if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
