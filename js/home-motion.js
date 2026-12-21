/* JOYN homepage v2 motion (index.html only).
   - Hero video: picks assets/hero-video-540.mp4 on phones / slow connections, assets/hero-video.mp4 otherwise.
     Not loaded at all with Data Saver or reduced motion (the poster image stays). Pauses while the hero is off-screen.
   - "Pause motion": stops the video, the marquee and the pulse; remembered for the visitor (localStorage, best effort).
   - Hero is an inset rounded card under a solid header; it insets a little more on scroll down and returns on scroll up (--s).
   - Hero headline: word-by-word blur-in.
   - Product stage: --p goes 0→1 as it scrolls into view (CSS tilts the screenshots flat). */
(()=>{
 const $=s=>document.querySelector(s),hero=$('.hv'),hd=$('#hd');if(!hero)return;
 const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const conn=navigator.connection||{},save=!!conn.saveData,slow=/(^|-)2g|3g/.test(conn.effectiveType||'');
 const store={get(){try{return localStorage.getItem('joyn-motion')}catch(e){return null}},set(v){try{localStorage.setItem('joyn-motion',v)}catch(e){}}};

 /* headline words */
 let i=0;hero.querySelectorAll('[data-words]').forEach(l=>{const words=l.textContent.trim().split(/\s+/);l.textContent='';
  words.forEach((w,k)=>{const s=document.createElement('span');s.className='w';s.style.setProperty('--i',i++);s.textContent=w;l.appendChild(s);if(k<words.length-1)l.appendChild(document.createTextNode(' '))})});

 /* video */
 const v=$('#hv'),btn=$('#hv-pause');let userPaused=store.get()==='off'||reduce,inView=true;
 const want=()=>!userPaused&&inView&&!document.hidden;
 const sync=()=>{if(!v||!v.src)return;if(want()){const p=v.play();p&&p.catch(()=>{})}else v.pause()};
 if(v&&!save&&!reduce){
  v.src=(innerWidth<=760||slow)?v.dataset.srcSmall:v.dataset.src;v.preload='auto';
  v.addEventListener('playing',()=>v.classList.add('on'),{once:true});
  v.addEventListener('error',()=>{v.removeAttribute('src');v.classList.remove('on')});
  sync();
  /* some browsers block autoplay until the first interaction */
  ['pointerdown','touchstart','keydown','scroll'].forEach(ev=>addEventListener(ev,()=>{if(v.paused)sync()},{once:true,passive:true}));
 }
 const setPaused=p=>{userPaused=p;hero.classList.toggle('is-paused',p);if(btn){btn.setAttribute('aria-pressed',String(p));btn.querySelector('span').textContent=p?'Play motion':'Pause motion'}sync()};
 setPaused(userPaused);
 btn&&btn.addEventListener('click',()=>{setPaused(!userPaused);store.set(userPaused?'off':'on')});
 new IntersectionObserver(es=>{inView=es[0].isIntersecting;sync()},{threshold:.05}).observe(hero);
 document.addEventListener('visibilitychange',sync);

 /* header over hero + reading progress + product tilt (one rAF-throttled scroll handler) */
 const stage=$('#ps-stage');let t=0;
 const frame=()=>{t=0;const y=scrollY,hh=hd?hd.offsetHeight:0;
  /* hero shrinks into a rounded card while scrolling down, grows back on the way up (--s 0→1 over the first half of the hero) */
  const sh=reduce?0:Math.min(1,Math.max(0,y/(hero.offsetHeight*.5)));hero.style.setProperty('--s',sh.toFixed(4));hero.style.setProperty('--hh',(hd?hd.offsetHeight:76)+'px');
  if(hd){hd.classList.remove('nv--over');document.documentElement.style.setProperty('--hh',hh+'px');
   const max=document.documentElement.scrollHeight-innerHeight;hd.style.setProperty('--read',max>0?Math.min(1,y/max).toFixed(4):0)}
  if(stage&&!reduce){const r=stage.getBoundingClientRect(),p=Math.min(1,Math.max(0,(innerHeight-r.top)/(innerHeight*.72)));stage.style.setProperty('--p',p.toFixed(3))}};
 const onScroll=()=>{if(!t)t=requestAnimationFrame(frame)};
 addEventListener('scroll',onScroll,{passive:true});addEventListener('resize',onScroll,{passive:true});frame();
})();
