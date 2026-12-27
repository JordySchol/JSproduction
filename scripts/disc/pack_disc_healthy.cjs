/* Bake the optical finish into healthy-disc assets, eliminating per-frame
 * ray marching, cell compositing and denoising from browser interaction.
 * Run from the repo root with Node and sharp installed.
 */
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const {MODES,ASSEMBLY_COUNT,renderAnatomyFrame}=require('../../assets/js/disc-experience.js');
const root='assets/home',out=path.join(root,'disc-model-healthy-finished');
fs.mkdirSync(out,{recursive:true});
sharp.concurrency(1);
async function finish(input,w,h,view,index,assembly=null){
 const {data}=await sharp(input).ensureAlpha().resize(w,h).raw().toBuffer({resolveWithObject:true});
 renderAnatomyFrame(new Uint8ClampedArray(data.buffer,data.byteOffset,data.byteLength),w,h,view,index/Math.max(1,MODES[view].count)*Math.PI*2,assembly);
 return sharp(data,{raw:{width:w,height:h,channels:4}}).png().toBuffer();
}
async function main(){
 // Finish native detail frames first so matching rotation slots use the
 // same high-quality anatomy and cell positions downsampled from that image.
 for(const file of fs.readdirSync(path.join(root,'disc-model-detail')).filter(f=>/^(cutaway|exploded)-\d+\.webp$/.test(f))){
  const [view,index]=file.replace('.webp','').split('-');
  const tile=await finish(path.join(root,'disc-model-detail',file),1200,900,view,Number(index));
  await sharp(tile).webp({quality:89,alphaQuality:100,effort:4}).toFile(path.join(out,'detail-'+file));
  console.log('detail-'+file);
 }
 for(const file of fs.readdirSync(path.join(root,'disc-model-vascular')).filter(f=>/^(cutaway|intact|exploded|assemble)-\d+\.webp$/.test(f))){
  const [mode,group]=file.replace('.webp','').split('-'),source=path.join(root,'disc-model-vascular',file),tiles=[];
  const w=600,h=450;
  for(let slot=0;slot<6;slot++){
   const index=Number(group)*6+slot,left=slot%3*w,top=Math.floor(slot/3)*h;
   const original=await sharp(source).extract({left,top,width:w,height:h}).png().toBuffer();
   const detail=path.join(out,'detail-'+(mode==='assemble'&&index===ASSEMBLY_COUNT-1?'cutaway-00':mode+'-'+String(index).padStart(2,'0'))+'.webp');
   const tile=fs.existsSync(detail)?await sharp(detail).resize(w,h).png().toBuffer():await finish(original,w,h,mode==='assemble'?'cutaway':mode,mode==='assemble'?0:index,mode==='assemble'?index/(ASSEMBLY_COUNT-1):null);
   tiles.push({input:tile,left,top});
  }
  await sharp({create:{width:w*3,height:h*2,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(tiles).webp({quality:88,alphaQuality:100,effort:4}).toFile(path.join(out,file));
  console.log(file);
 }

}
main().catch(e=>{console.error(e);process.exit(1)});
