(()=>{'use strict';
function fit(){document.querySelectorAll('button[data-news-expand]').forEach(btn=>{
const card=btn.closest('.news-card'),panel=document.getElementById(btn.getAttribute('aria-controls')),body=card?.querySelector('.news-content');
if(!panel||!body||!panel.textContent.trim()){btn.hidden=true;if(panel)panel.hidden=true;return;}
if(!card.getClientRects().length||!body.clientHeight)return;
if(btn.getAttribute('aria-expanded')==='true')return;
btn.hidden=true;panel.hidden=false;panel.classList.add('fits-inline');
if(body.scrollHeight>body.clientHeight+1){panel.hidden=true;panel.classList.remove('fits-inline');btn.hidden=false;}
});}
document.addEventListener('click',event=>{const btn=event.target instanceof Element?event.target.closest('button[data-news-expand]'):null;if(!btn)return;const panel=document.getElementById(btn.getAttribute('aria-controls'));if(!panel||!panel.textContent.trim()||!btn.closest('.news-card')?.contains(panel))return;const open=btn.getAttribute('aria-expanded')!=='true';btn.setAttribute('aria-expanded',String(open));panel.hidden=!open;btn.firstChild.textContent=open?'Collapse ':'Expand ';if(!open)fit();});
let pending=false;function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;fit();});}
document.addEventListener('DOMContentLoaded',schedule);window.addEventListener('load',schedule);window.addEventListener('resize',schedule);document.fonts?.ready.then(schedule);document.addEventListener('input',schedule);document.addEventListener('change',schedule);document.addEventListener('click',schedule);schedule();
})();