// /* JOYN — Coming Soon popup. Opens on every load/refresh (deliberately no cookie/localStorage/sessionStorage). */
// (()=>{
//  const el=document.getElementById('cs');if(!el)return;
//  const dlg=el.querySelector('.cs-dlg'),root=document.documentElement,body=document.body;
//  const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
//  const S=window.JOYN||{};
//  const bg=['hd','main','footer'];let opener=null,open=false,closeTimer=0;

//  /* social links from js/config.js — only real https:// URLs are used; nothing is invented */
//  const wire=(id,url)=>{const a=document.getElementById(id);if(!a)return;let ok=false;
//   try{const u=new URL(url);ok=u.protocol==='https:'||u.protocol==='http:'}catch(e){}
//   if(ok){a.href=url}else{a.removeAttribute('href');a.setAttribute('role','link');a.setAttribute('aria-disabled','true');a.title='Link will be added soon';a.addEventListener('click',e=>e.preventDefault())}};
//  wire('cs-yt',S.YOUTUBE_URL);wire('cs-ig',S.INSTAGRAM_URL);

//  const focusables=()=>[...dlg.querySelectorAll('a[href],button:not([disabled])')].filter(n=>n.offsetParent!==null);
//  const setBg=on=>{bg.forEach(k=>{const n=k==='hd'?document.getElementById('hd'):document.querySelector(k);if(!n)return;
//   if(on){n.setAttribute('inert','');n.setAttribute('data-cs-inert','')}else if(n.hasAttribute('data-cs-inert')){n.removeAttribute('inert');n.removeAttribute('data-cs-inert')}})};
//  const lock=on=>{
//   if(on){const sw=window.innerWidth-root.clientWidth;root.style.overflow='hidden';body.style.overflow='hidden';if(sw>0)body.style.paddingRight=sw+'px'}
//   else{root.style.overflow='';body.style.overflow='';body.style.paddingRight=''}};

//  function show(){
//   if(open)return;open=true;clearTimeout(closeTimer);opener=document.activeElement;
//   el.hidden=false;el.classList.remove('is-out','is-in');lock(true);setBg(true);
//   void el.offsetWidth;requestAnimationFrame(()=>{el.classList.add('is-in');dlg.focus({preventScroll:true})});
//   document.addEventListener('keydown',key,true)}

//  function close(){
//   if(!open)return;open=false;document.removeEventListener('keydown',key,true);
//   el.classList.add('is-out');el.classList.remove('is-in');
//   const done=()=>{el.hidden=true;el.classList.remove('is-out');lock(false);setBg(false);
//    if(opener&&opener.focus&&document.contains(opener)){try{opener.focus({preventScroll:true})}catch(e){}}};
//   closeTimer=setTimeout(done,reduce?0:280)}

//  function key(e){
//   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
//   if(e.key!=='Tab')return;
//   const f=focusables();if(!f.length){e.preventDefault();dlg.focus();return}
//   const first=f[0],last=f[f.length-1],a=document.activeElement;
//   if(e.shiftKey&&(a===first||a===dlg)){e.preventDefault();last.focus()}
//   else if(!e.shiftKey&&a===last){e.preventDefault();first.focus()}
//   else if(!dlg.contains(a)){e.preventDefault();first.focus()}}

//  el.addEventListener('click',e=>{if(e.target.closest('[data-cs-close]'))close()});

//  /* wait for the preloader (if it is running) so the popup animation isn't hidden behind it; hard failsafe included */
//  let started=false;const go=()=>{if(started)return;started=true;show()};
//  const ready=()=>!root.classList.contains('preloading')&&!document.getElementById('pre');
//  const start=()=>{
//   if(ready()){go();return}
//   const mo=new MutationObserver(()=>{if(ready()){mo.disconnect();go()}});
//   mo.observe(root,{attributes:true,attributeFilter:['class']});
//   const pre=document.getElementById('pre');if(pre)mo.observe(pre.parentNode,{childList:true});
//   setTimeout(()=>{mo.disconnect();go()},4600)};
//  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
//  /* back/forward cache restore counts as a fresh page view */
//  addEventListener('pageshow',e=>{if(e.persisted){started=true;show()}});
// })();
