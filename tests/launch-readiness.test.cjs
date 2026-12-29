const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('DOI publication records have unique pages, canonical links and citation identifiers',()=>{
 const records=JSON.parse(read('publications.json')).filter(p=>p.doi);
 const seen=new Set();
 for(const record of records){
  const doi=record.doi.toLowerCase();assert.ok(!seen.has(doi),doi);seen.add(doi);
  const filename='papers/pub-'+doi.replace(/[^a-z0-9]+/g,'-')+'.html';
  const html=read(filename);
  assert.ok(html.includes('https://jordyschol.com/'+filename),filename);
  const citation=html.match(/name="citation_doi" content="([^"]+)"/i);
  assert.equal(citation?.[1].toLowerCase(),doi);
 }
});
test('configured local PDF references point to actual PDF files',()=>{
 const source=read('assets/js/publication-tools.js');
 const map=JSON.parse(source.match(/const localPdfs=(\{[^;]+\});/)[1]);
 for(const [doi,slug] of Object.entries(map)){
  const file=path.join(root,'assets/papers',slug+'.pdf');
  const fd=fs.openSync(file,'r');try{const bytes=Buffer.alloc(5);fs.readSync(fd,bytes,0,5,0);assert.equal(bytes.toString(),'%PDF-',doi)}finally{fs.closeSync(fd)}
 }
});
test('LinkedIn preview is present and used by the homepage',()=>{
 const img='assets/home/linkedin-preview.jpg';
 assert.ok(read('index.html').includes('https://jordyschol.com/'+img));
 const bytes=fs.readFileSync(path.join(root,img));assert.equal(bytes[0],255);assert.equal(bytes[1],216);assert.ok(bytes.length>10000);
});
