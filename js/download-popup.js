/* JOYN — "Download the App" popup (centered modal on desktop/tablet, bottom sheet on phones).
   Opens from ANY element with [data-dl-open] on the page; never navigates away.
   Everything configurable lives in js/config.js:
     PLAY_STORE_URL, APP_STORE_URL  – store buttons (empty = button stays visible but says the link is coming soon; nothing is invented)
     APP_DOWNLOAD_QR_URL            – QR code target (empty = neutral "QR code coming soon" box)
     SIGNUP_URL                     – "Start free on web" / "Continue on web"
   Behaviour: close on X, backdrop click or Escape; background scroll locked; focus trapped and restored; subtle open/close animation.
   The QR code is drawn with qrcode-generator (the same library and version app.html already uses), loaded only when the popup first opens. */
(()=>{
 if(window.__joynDl)return;window.__joynDl=true;
 const el=document.getElementById('dl');if(!el)return;
 const dlg=el.querySelector('.dl-dlg'),root=document.documentElement,S=window.JOYN||{};
 const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches,phone=matchMedia('(max-width:640px)');
 const title=document.getElementById('dl-title'),msg=document.getElementById('dl-msg');
 let opener=null,open=false,closeTimer=0,qrDone=false;
 const https=u=>{try{return new URL(u).protocol==='https:'}catch(e){return false}};

 /* ---- platform: put the relevant store first on Android / iPhone / iPad ---- */
 const ua=navigator.userAgent||'',iOS=/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),android=/Android/i.test(ua);
 const pref=android?'dl-play':iOS?'dl-ios':'';
 if(pref){const p=document.getElementById(pref);if(p){p.classList.add('is-pref');p.parentElement.prepend(p)}}

 /* ---- store links ---- */
 const wire=(id,url,name)=>{const a=document.getElementById(id);if(!a)return;
  if(https(url)){a.href=url;a.target='_blank';a.rel='noopener noreferrer'}
  else{a.removeAttribute('href');a.setAttribute('role','link');a.setAttribute('aria-disabled','true');a.tabIndex=0;a.title=name+' link coming soon';
   const say=e=>{e.preventDefault();msg.textContent='The '+name+' link will be available soon. You can start free on the web right now.'};
   a.addEventListener('click',say);a.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')say(e)})}};
 /* Google Play campaign referrer: only when the visitor arrived with ad/UTM parameters captured by js/attribution.js.
    Play receives one URL-encoded `referrer` string (e.g. utm_source=google&gclid=abc); the app reads it back as the install referrer.
    Nothing is added for ordinary visits, and an existing referrer on the configured URL is left unchanged. */
 const PLAY_REF_KEYS=['utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','gbraid','wbraid','fbclid'];
 const withPlayReferrer=url=>{try{if(!https(url)||/[?&]referrer=/.test(url))return url;
   const a=window.JoynAttribution&&JoynAttribution.get();if(!a)return url;
   const ref=PLAY_REF_KEYS.filter(k=>a[k]).map(k=>k+'='+encodeURIComponent(a[k])).join('&');
   return ref?url+(url.includes('?')?'&':'?')+'referrer='+encodeURIComponent(ref):url}catch(e){return url}};
 wire('dl-play',withPlayReferrer(S.PLAY_STORE_URL),'Google Play');wire('dl-ios',S.APP_STORE_URL,'App Store');
 el.querySelectorAll('[data-signup]').forEach(a=>a.href=S.SIGNUP_URL||'signup.html');

 /* ---- QR code (lazy) ---- */
 function drawQr(){if(qrDone)return;qrDone=true;const box=document.getElementById('dl-qrc');if(!box)return;const url=S.APP_DOWNLOAD_QR_URL;
  const empty=()=>{box.classList.add('is-empty');box.textContent='QR code coming soon';box.setAttribute('aria-label','QR code coming soon')};
  if(!https(url)){empty();return}
  const paint=()=>{try{const q=window.qrcode(0,'M');q.addData(url);q.make();box.innerHTML=q.createSvgTag({cellSize:4,margin:0,scalable:true});
    box.setAttribute('role','img');box.setAttribute('aria-label','QR code to download the JOYN app')}catch(e){empty()}};
  if(window.qrcode)return paint();
  const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';s.async=true;s.onload=paint;s.onerror=empty;document.head.appendChild(s)}

 /* ---- copy differs between the centered modal and the phone bottom sheet (reference screens 03 / 04) ---- */
 const setCopy=()=>{title.textContent=phone.matches?(title.dataset.mobile||title.textContent):(title.dataset.desktop||title.textContent)};
 phone.addEventListener('change',setCopy);

 const focusables=()=>[...dlg.querySelectorAll('a[href],button:not([disabled]),[tabindex="0"]')].filter(n=>n.offsetParent!==null);
 const lock=on=>{if(on){const sw=innerWidth-root.clientWidth;root.style.setProperty('--dl-sw',(sw>0?sw:0)+'px');root.classList.add('dl-lock')}
  else{root.classList.remove('dl-lock');root.style.removeProperty('--dl-sw')}};

 function show(trigger){if(open)return;open=true;clearTimeout(closeTimer);opener=trigger||document.activeElement;msg.textContent='';setCopy();
  if(!phone.matches)drawQr();
  el.hidden=false;el.classList.remove('is-out','is-in');lock(true);void el.offsetWidth;
  requestAnimationFrame(()=>{el.classList.add('is-in');dlg.focus({preventScroll:true})});
  document.addEventListener('keydown',key,true)}
 function close(){if(!open)return;open=false;document.removeEventListener('keydown',key,true);el.classList.add('is-out');el.classList.remove('is-in');
  closeTimer=setTimeout(()=>{el.hidden=true;el.classList.remove('is-out');lock(false);
   if(opener&&opener.focus&&document.contains(opener)){try{opener.focus({preventScroll:true})}catch(e){}}},reduce?0:300)}
 function key(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
  if(e.key!=='Tab')return;const f=focusables();if(!f.length){e.preventDefault();dlg.focus();return}
  const first=f[0],last=f[f.length-1],a=document.activeElement;
  if(e.shiftKey&&(a===first||a===dlg)){e.preventDefault();last.focus()}else if(!e.shiftKey&&a===last){e.preventDefault();first.focus()}else if(!dlg.contains(a)){e.preventDefault();first.focus()}}
 phone.addEventListener('change',()=>{if(open&&!phone.matches)drawQr()});

 /* one delegated listener: every [data-dl-open] on the page opens it; X / backdrop / empty area close it */
 document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-dl-open]');
  if(t){e.preventDefault();show(t);return}
  if(open&&(e.target.closest('[data-dl-close]')||e.target===el))close()});
 /* swipe down on the sheet handle closes it on phones */
 let y0=null;dlg.addEventListener('touchstart',e=>{y0=dlg.scrollTop<=0?e.touches[0].clientY:null},{passive:true});
 dlg.addEventListener('touchend',e=>{if(y0!=null&&phone.matches&&e.changedTouches[0].clientY-y0>70)close();y0=null},{passive:true});
 addEventListener('pageshow',e=>{if(e.persisted&&open){open=false;el.hidden=true;el.classList.remove('is-in','is-out');lock(false)}});
 /* deep link: index.html#download opens it (handy for QR codes, ads, emails) */
 if(location.hash==='#download')setTimeout(()=>show(null),300);
})();
