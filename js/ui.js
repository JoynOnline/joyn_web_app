/* ============================================================================================================================
   JOYN — UI MOTION & INTERACTION (presentation only: no data, no API calls)
   - page-enter transition when you NAVIGATE (never when data refreshes in the background)
   - dashboard: count-up numbers, chart/ring/bar reveal, staggered tiles (plays on navigation and when fresh data arrives)
   - sliding indicator in the top navigation
   - the "More" dropdown (click, outside click, Esc, arrow keys)
   Everything is skipped when the visitor prefers reduced motion.
   ========================================================================================================================== */
(()=>{'use strict';
const A=window.JoynApp;if(!A||!Array.isArray(A.after))return;
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const reduced=()=>!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
let lastPath=null,last={},indPrev=null,navAt=0;
const fmt=(v,f)=>window.JoynLive&&JoynLive.fmt?JoynLive.fmt(v,f):String(Math.round(v));

function indicator(){const pill=$('.tpill'),i=pill&&$('.ind',pill);if(!i)return;
 const a=$('.tpill>a[aria-current],.tpill .mbtn[aria-current]');
 if(!a||!pill.offsetWidth){i.style.opacity='0';indPrev=null;return}
 const pr=pill.getBoundingClientRect(),ar=a.getBoundingClientRect(),to={x:ar.left-pr.left,w:ar.width},from=indPrev&&!reduced()?indPrev:to;
 i.style.transition='none';i.style.left=from.x+'px';i.style.width=from.w+'px';i.style.opacity='1';
 void i.offsetWidth;i.style.transition='';i.style.left=to.x+'px';i.style.width=to.w+'px';indPrev=to}

function countUp(root){$$('[data-count]',root).forEach(el=>{
 const to=Number(el.dataset.count),k=el.dataset.k||'',f=el.dataset.fmt,from=last[k]??0;last[k]=to;
 if(reduced()||!Number.isFinite(to)||from===to)return;
 const t0=performance.now(),D=1100;el.textContent=fmt(from,f);
 const step=t=>{if(!el.isConnected)return;const p=Math.min(1,(t-t0)/D),e=1-Math.pow(1-p,3);el.textContent=p<1?fmt(from+(to-from)*e,f):fmt(to,f);if(p<1)requestAnimationFrame(step)};
 requestAnimationFrame(step)})}

A.after.push(path=>{
 const navd=path!==lastPath;lastPath=path;if(navd)navAt=Date.now();
 const tp=window.JoynLive&&JoynLive.takePlay?JoynLive.takePlay():false;       /* always consume, so a later refresh does not replay by accident */
 const main=document.getElementById('main'),bento=$('.bento');
 if(navd)last={};
 if(!reduced()){
  if((navd||Date.now()-navAt<1000)&&main)main.classList.add('pg-in');   /* data arriving right after you navigate re-renders: keep the entrance animation, don't cut it off */
  if(bento&&(navd||tp))bento.classList.add('play')}
 countUp(main||document);indicator()});
window.addEventListener('resize',()=>{indPrev=null;indicator()});

/* ---- More dropdown -------------------------------------------------------------------------------------------------------- */
function setOpen(open){const w=$('.mw'),b=$('#mm'),p=$('#mmp');if(!w||!b||!p)return;
 w.classList.toggle('open',open);b.setAttribute('aria-expanded',String(open));p.setAttribute('aria-hidden',String(!open));
 if(open){const f=$('a',p);f&&setTimeout(()=>f.focus({preventScroll:true}),30)}}
document.addEventListener('click',e=>{const w=$('.mw');if(!w)return;
 if(e.target.closest('#mm')){setOpen(!w.classList.contains('open'));return}
 if(w.classList.contains('open')&&(e.target.closest('#mmp a')||!e.target.closest('.mw')))setOpen(false)});
document.addEventListener('keydown',e=>{const w=$('.mw');if(!w||!w.classList.contains('open'))return;
 if(e.key==='Escape'){setOpen(false);const b=$('#mm');b&&b.focus();return}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){const L=$$('#mmp a'),i=L.indexOf(document.activeElement);if(!L.length)return;e.preventDefault();L[(i+(e.key==='ArrowDown'?1:-1)+L.length)%L.length].focus()}});

/* ---- Barcodes page: generate as you choose / type (no extra clicks) ---- */
(()=>{let t=null;const gen=()=>{const i=document.getElementById('bc_i'),v=document.getElementById('bc_v');if(!i||!v||!(i.value||v.value.trim()))return;const L=window.JoynLiveModules;L&&L.bcGen&&L.bcGen()};
 document.addEventListener('change',e=>{if(e.target&&e.target.id==='bc_i'){const v=document.getElementById('bc_v');if(v)v.value='';gen()}});
 document.addEventListener('input',e=>{if(e.target&&e.target.id==='bc_v'){clearTimeout(t);t=setTimeout(gen,350)}})})();
})();
