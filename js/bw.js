/* JOYN — black & white redesign helpers, loaded on every public page.
   - [data-logo]            -> src from JOYN.LOGO_URL
   - [data-preview=desktop|mobile] -> dashboard screenshot from JOYN.DASHBOARD_PREVIEW_DESKTOP / _MOBILE (placeholder stays when empty)
   - [data-signup] / [data-login] / [data-help] -> hrefs from JOYN.SIGNUP_URL / LOGIN_URL / HELP_URL
   - #hd gets .sc after scrolling (sticky header border); #yr gets the year. Safe to load next to js/navigation.js. */
(()=>{
 const C=window.JOYN||{},$$=s=>[...document.querySelectorAll(s)];
 const run=()=>{
  if(C.LOGO_URL)$$('img[data-logo]').forEach(i=>{if(i.getAttribute('src')!==C.LOGO_URL)i.src=C.LOGO_URL});
  const src={desktop:C.DASHBOARD_PREVIEW_DESKTOP||C.APP_SCREENSHOT_URL||C.DASH_SCREENSHOT_URL||'',mobile:C.DASHBOARD_PREVIEW_MOBILE||''};
  $$('[data-preview]').forEach(box=>{const url=src[box.dataset.preview];if(!url)return;
   const img=new Image();img.alt=box.dataset.alt||'JOYN dashboard preview';img.decoding='async';
   img.onload=()=>box.classList.add('has-img');img.onerror=()=>img.remove();img.src=url;box.prepend(img)});
  $$('[data-signup]').forEach(a=>a.href=C.SIGNUP_URL||'signup.html');
  $$('[data-login]').forEach(a=>a.href=C.LOGIN_URL||'signup.html');
  $$('[data-help]').forEach(a=>a.href=C.HELP_URL||'faq.html');
  const yr=document.getElementById('yr');if(yr)yr.textContent=new Date().getFullYear();
  const hd=document.getElementById('hd');if(hd){const f=()=>hd.classList.toggle('sc',scrollY>8);f();addEventListener('scroll',f,{passive:true})}
 };
 document.readyState==='loading'?document.addEventListener('DOMContentLoaded',run):run();
})();
