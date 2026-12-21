/* JOYN homepage v3 motion — quiet and premium.
   - Preloader: first visit per browser session only (skipped for reduced motion); hides on load, min ~0.9 s, max 3 s.
   - Hero enters after the preloader (html.ready); scroll reveals for [data-rv]; children of [data-stagger] get staggered delays.
   - Numbers in the illustrative cards count up once when they appear.
   - Light parallax on the lower device mockups; social icons appear only for URLs set in JOYN.SOCIAL (js/config.js). */
(()=>{
 const root=document.documentElement,$$=s=>[...document.querySelectorAll(s)];
 const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches,C=window.JOYN||{};

 /* ---- preloader ---- */
 const start=performance.now();let readyDone=false;
 const ready=()=>{if(readyDone)return;readyDone=true;
  if(root.classList.contains('pre-on')){root.classList.add('pre-done');try{sessionStorage.setItem('joyn-pre','1')}catch(e){}
   setTimeout(()=>{root.classList.remove('pre-on');const p=document.getElementById('pre3');p&&p.remove()},650)}
  root.classList.add('ready')};
 if(root.classList.contains('pre-on')){
  const go=()=>setTimeout(ready,Math.max(0,900-(performance.now()-start)));
  document.readyState==='complete'?go():addEventListener('load',go,{once:true});
  setTimeout(ready,3000);
 }else ready();

 /* ---- stagger + reveal ---- */
 $$('[data-stagger]').forEach(g=>[...g.querySelectorAll(':scope > [data-rv], :scope > li[data-rv]')].forEach((c,i)=>c.style.setProperty('--d',(i*0.09).toFixed(2)+'s')));
 const els=$$('[data-rv], .sg3');
 if(reduce||!('IntersectionObserver' in window)){els.forEach(e=>e.classList.add('in'))}
 else{const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);count(e.target)}}),{threshold:.14,rootMargin:'0px 0px -6% 0px'});els.forEach(e=>io.observe(e))}

 /* ---- count-ups (Indian number format) ---- */
 const fmt=n=>n.toLocaleString('en-IN');
 function count(scope){if(reduce)return;scope.querySelectorAll('[data-count]').forEach(el=>{if(el.dataset.done)return;el.dataset.done=1;
  const end=+el.dataset.count,pre=el.textContent.trim().startsWith('₹')?'₹':'',t0=performance.now(),dur=1100;
  const step=t=>{const p=Math.min(1,(t-t0)/dur),v=Math.round(end*(1-Math.pow(1-p,3)));el.textContent=pre+fmt(v);if(p<1)requestAnimationFrame(step)};
  el.textContent=pre+'0';setTimeout(()=>requestAnimationFrame(step),350)})}

 /* ---- header state + light parallax ---- */
 const hd=document.getElementById('hd'),par=$$('.dev--sm,.dev--glance');let tk=0;
 const frame=()=>{tk=0;hd&&hd.classList.toggle('sc',scrollY>8);
  if(!reduce&&innerWidth>820)par.forEach(d=>{const r=d.getBoundingClientRect(),c=Math.max(-1,Math.min(1,(r.top+r.height/2-innerHeight/2)/innerHeight));d.style.setProperty('--py',(c*-18).toFixed(1)+'px')})};
 addEventListener('scroll',()=>{if(!tk)tk=requestAnimationFrame(frame)},{passive:true});frame();

 /* ---- active nav link ---- */
 const links=$$('.nv3-links a[data-s]');
 if('IntersectionObserver' in window)['features','how'].forEach(id=>{const sec=document.getElementById(id);if(!sec)return;
  new IntersectionObserver(es=>es.forEach(e=>links.forEach(a=>{if(a.dataset.s===id)a.classList.toggle('on',e.isIntersecting)})),{rootMargin:'-45% 0px -50%'}).observe(sec)});


 /* ---- mobile menu (self-contained; js/navigation.js is not loaded on the homepage) ---- */
 const bg=document.getElementById('bg'),mn=document.getElementById('mn');
 if(bg&&mn){const set=o=>{mn.classList.toggle('open',o);bg.setAttribute('aria-expanded',String(o));bg.setAttribute('aria-label',o?'Close menu':'Menu')};
  bg.addEventListener('click',e=>{e.stopPropagation();set(!mn.classList.contains('open'))});
  mn.addEventListener('click',e=>{if(e.target.closest('a,button'))set(false)});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&mn.classList.contains('open')){set(false);bg.focus()}});
  document.addEventListener('click',e=>{if(mn.classList.contains('open')&&!e.target.closest('#hd'))set(false)});
  matchMedia('(min-width:821px)').addEventListener('change',e=>{if(e.matches)set(false)})}

 /* ---- dashboard screenshots: real <img> in the HTML; js/config.js can point them elsewhere ---- */
 const shots={desktop:C.DASHBOARD_PREVIEW_DESKTOP,mobile:C.DASHBOARD_PREVIEW_MOBILE};
 $$('img[data-shot]').forEach(i=>{const u=shots[i.dataset.shot];if(u&&i.getAttribute('src')!==u)i.src=u});

 /* ---- year ---- */
 const yr=document.getElementById('yr');if(yr)yr.textContent=new Date().getFullYear();

 /* ---- social links from config ---- */
 const S=C.SOCIAL||{};$$('[data-social]').forEach(a=>{const u=S[a.dataset.social];if(u&&/^https:\/\//.test(u)){a.href=u;a.hidden=false}});
})();
