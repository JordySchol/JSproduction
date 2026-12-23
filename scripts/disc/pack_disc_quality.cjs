/* Offline anatomical render cleanup and packing. Requires sharp and ffmpeg.
 * Usage: node scripts/disc/pack_disc_quality.cjs ORIGINAL_DIR NATIVE_RENDER_DIR OUTPUT_DIR [grade] [mode] [group]
 * Native frontal images: NATIVE_RENDER_DIR/{grade}/{cutaway,exploded}-00.png.
 * Other rotations retain their original mesh render, denoised before upsampling.
 * All atlas slots share the same 1200 x 900 pixel dimensions and alpha.
 */
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const sharp=require('sharp'),{renderAnatomyFrame}=require('../../assets/js/disc-experience.js');
sharp.concurrency(1);
const [src,rendered,dest,gradeArg,modeArg,groupArg]=process.argv.slice(2);
if(!src||!rendered||!dest)throw Error('Source, render and output directories are required');
fs.mkdirSync(dest,{recursive:true});
const W=1200,H=900,SW=600,SH=450;
const angle=i=>i*Math.PI/12;
const name=(g,mode,group)=>(mode==='exploded'?'exploded':'turntable')+'-'+g+'-'+group+'.webp';
const grades=gradeArg?[Number(gradeArg)]:[1,2,3,4],modes=modeArg?[modeArg]:['cutaway','exploded'],groups=groupArg!==undefined?[Number(groupArg)]:[0,1,2,3];
async function cleaned(input,mode,native){
 const {data,info}=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true}),{width:w,height:h}=info;
 const rgb=Buffer.alloc(w*h*3);
 for(let i=0,j=0;i<data.length;i+=4,j+=3){rgb[j]=data[i];rgb[j+1]=data[i+1];rgb[j+2]=data[i+2]}
 // Denoise before resampling, with stronger filtering for high-variance
 // exploded geometry. Retain real edges, red vessels, and straight alpha.
 const strength=native?5.1:mode==='exploded'?8.0:6.7;
 const denoise=s=>{
  const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-threads','1','-filter_threads','1','-f','rawvideo','-pixel_format','rgb24','-video_size',w+'x'+h,'-i','pipe:0','-vf','format=yuv444p,nlmeans=s='+s+':p=5:r=11:pc=3:rc=7,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{input:rgb,maxBuffer:w*h*4+65536});
  if(result.status!==0||result.stdout.length!==rgb.length)throw Error('Denoiser failed: '+result.stderr);
  return result.stdout;
 };
 const smooth=denoise(strength);
 // Separated endplates and bone cast deep shadows where Monte Carlo variance
 // is highest. A second, stronger estimate is used only in those regions.
 const shadow=native&&mode==='exploded'?denoise(10):null;
 if(shadow)for(let j=0;j<smooth.length;j+=3){
  const r=shadow[j],g=shadow[j+1],b=shadow[j+2],l=.27*r+.55*g+.18*b;
  const dark=Math.max(0,Math.min(1,(156-l)/65)),vessel=Math.max(0,Math.min(1,(r-g-19)/30));
  const a=dark*(1-.52*vessel);
  for(let c=0;c<3;c++)smooth[j+c]=Math.round(smooth[j+c]+(shadow[j+c]-smooth[j+c])*a);
 }
 for(let i=0,j=0;i<data.length;i+=4,j+=3){
  let a=data[i+3]/255;
  if(a===0)continue;
  let mix=Math.max(0,Math.min(1,(a-.55)/.4));
  for(let c=0;c<3;c++)data[i+c]=Math.round(data[i+c]+(smooth[j+c]-data[i+c])*mix)
 }
 return sharp(data,{raw:{width:w,height:h,channels:4}}).resize(W,H,{kernel:'lanczos3'}).raw().toBuffer();
}
async function main(){
 for(const g of grades)for(const mode of modes)for(const group of groups){
  const file=name(g,mode,group),source=path.join(src,file),frames=[];
  for(let slot=0;slot<6;slot++){
   const index=group*6+slot;
   let input,native=false;
   const png=path.join(rendered,String(g),mode+'-'+String(index).padStart(2,'0')+'.png');
   if(fs.existsSync(png)){native=true;input=png}
   else if(index===0){native=true;input=path.join(src,(mode==='exploded'?'exploded-grade-':'grade-')+g+'.webp')}
   else input=await sharp(source).extract({left:slot%3*SW,top:Math.floor(slot/3)*SH,width:SW,height:SH}).png().toBuffer();
   const p=await cleaned(input,mode,native);
   const pixels=new Uint8ClampedArray(p.buffer,p.byteOffset,p.byteLength),view=(mode==='exploded'?'exploded':'idd')+g;
   renderAnatomyFrame(pixels,W,H,view,angle(index),null,true);
   const tile=await sharp(p,{raw:{width:W,height:H,channels:4}}).png().toBuffer();
   frames.push({input:tile,left:slot%3*W,top:Math.floor(slot/3)*H});
  }
  const output=path.join(dest,file);
  await sharp({create:{width:3*W,height:2*H,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(frames).webp({quality:86,alphaQuality:100,effort:4}).toFile(output);
  const meta=await sharp(output).metadata();
  if(meta.width!==3*W||meta.height!==2*H||!meta.hasAlpha)throw Error('Invalid atlas '+output);
  console.log(file,fs.statSync(output).size);
 }
}
main().catch(e=>{console.error(e);process.exit(1)});
