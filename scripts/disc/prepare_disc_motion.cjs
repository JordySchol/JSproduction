/* Prepare textured source frames for the offline optical-flow packer. */
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const {MODES,atlasPath,detailFrame,DETAIL_FRAMES,enhanceTissueTextures}=require('../../assets/js/disc-experience.js');
const dest=process.argv[2]||'/tmp/ivd-motion-frames',detailDir='assets/home/disc-model-motion-detail';
const all=process.argv[3]?[process.argv[3]]:Object.keys(MODES);
fs.mkdirSync(dest,{recursive:true});fs.mkdirSync(detailDir,{recursive:true});sharp.concurrency(1);
async function finish(input,w,h,view,index){
 const {data}=await sharp(input).ensureAlpha().resize(w,h).raw().toBuffer({resolveWithObject:true});
 enhanceTissueTextures(new Uint8ClampedArray(data.buffer,data.byteOffset,data.byteLength),w,h,view,index*2*Math.PI/MODES[view].count);
 return sharp(data,{raw:{width:w,height:h,channels:4}}).png().toBuffer();
}
async function main(){
 for(const view of all){
  const dir=path.join(dest,view);fs.mkdirSync(dir,{recursive:true});
  const grade=MODES[view].grade||0,w=grade?1200:600,h=grade?900:450;
  for(let group=0;group<MODES[view].count/6;group++){
   const source=atlasPath(view,group);
   for(let j=0;j<6;j++){
    const index=group*6+j;
    const tile=await sharp(source).extract({left:j%3*w,top:Math.floor(j/3)*h,width:w,height:h}).png().toBuffer();
    const native=detailFrame(view,index);
    let input=tile,high=grade&&index===0;
    if(native&&fs.existsSync(native.path)){input=native.path;high=true}
    if(high){
     const hd=await finish(input,1200,900,view,index);
     await sharp(hd).webp({quality:90,alphaQuality:100,effort:4}).toFile(path.join(detailDir,view+'-'+index+'.webp'));
     await sharp(hd).resize(600,450).png().toFile(path.join(dir,index+'.png'));
    }else{
     const frame=await finish(input,600,450,view,index);
     await sharp(frame).png().toFile(path.join(dir,index+'.png'));
    }
   }
  }
  console.log(view,MODES[view].count);
 }
}
main().catch(e=>{console.error(e);process.exit(1)});
