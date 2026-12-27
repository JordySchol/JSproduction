/* Blend complete atlas frames, including transparent margins. One temporary
 * canvas per active transition, even when the slider reverses mid-fade. */
(function(root){
 "use strict";
 function createGradeBlend(canvas,ctx,reduced,duration=650){
  let snapshot=null,start=null;
  function cancel(){snapshot=null;start=null}
  function capture(){
   if(reduced||!canvas.width||!canvas.height)return;
   const copy=snapshot||document.createElement("canvas");
   copy.width=canvas.width;copy.height=canvas.height;
   const previous=copy.getContext("2d");
   if(!previous){cancel();return}
   previous.drawImage(canvas,0,0);
   snapshot=copy;start=null;
  }
  function progress(now){
   if(!snapshot)return 1;
   if(start===null)start=now;
   const t=Math.max(0,Math.min(1,(now-start)/duration));
   return t*t*(3-2*t);
  }
  function blend(now,drawPrevious){
   if(!snapshot)return false;
   const t=progress(now);
   if(t>=1||snapshot.width!==canvas.width||snapshot.height!==canvas.height){
    cancel();return false;
   }
   const weight=1-t;
   // Weight both premultiplied images, so overlapping pixels do not darken.
   ctx.save();
   ctx.setTransform(1,0,0,1,0,0);
   ctx.globalAlpha=weight;
   ctx.globalCompositeOperation="destination-out";
   ctx.fillStyle="#000";
   ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.globalCompositeOperation="lighter";
   if(drawPrevious)drawPrevious(snapshot,ctx);else ctx.drawImage(snapshot,0,0);
   ctx.restore();
   return true;
  }
  return {capture,blend,cancel,progress,get active(){return !!snapshot}};
 }
 if(typeof module==="object"&&module.exports)module.exports=createGradeBlend;
 else root.createDiscGradeBlend=createGradeBlend;
})(typeof window==="undefined"?globalThis:window);
