/* JOYN marketing pages — page behaviours: tabs, scroll-spy, how-it-works timeline, FAQ accordion + search. */
(()=>{
const $=(s,r)=>(r||document).querySelector(s),$$=(s,r)=>[...(r||document).querySelectorAll(s)];
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
/* ---- tabs (About "Why JOYN", Solutions business types) ---- */
$$('[data-tabs]').forEach(w=>{
 const tabs=$$('[role=tab]',w),panels=tabs.map(t=>document.getElementById(t.getAttribute('aria-controls'))),hashy=w.hasAttribute('data-hash');
 const sel=(i,focus,scroll)=>{tabs.forEach((t,k)=>{const on=k===i;t.setAttribute('aria-selected',on);t.tabIndex=on?0:-1;panels[k].hidden=!on});
  if(focus)tabs[i].focus();if(hashy&&scroll!==false)history.replaceState(null,'','#'+panels[i].id)};
 tabs.forEach((t,i)=>{t.addEventListener('click',()=>sel(i));
  t.addEventListener('keydown',e=>{const n=tabs.length;let k=null;
   if(e.key==='ArrowRight'||e.key==='ArrowDown')k=(i+1)%n;else if(e.key==='ArrowLeft'||e.key==='ArrowUp')k=(i+n-1)%n;else if(e.key==='Home')k=0;else if(e.key==='End')k=n-1;
   if(k!==null){e.preventDefault();sel(k,true)}})});
 sel(0,false,false);
 if(hashy){const go=(scroll)=>{const id=location.hash.slice(1),i=panels.findIndex(p=>p.id===id);if(i<0)return;sel(i,false,false);
   if(scroll)w.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'})};
  addEventListener('hashchange',()=>go(true));if(location.hash)setTimeout(()=>go(true),60)}
});
/* ---- scroll-spy for [data-spy] links (feature chips, FAQ categories, legal contents) ---- */
const spy=$$('a[data-spy]');
if(spy.length){const map=new Map();spy.forEach(a=>{const t=document.getElementById(a.dataset.spy);if(t)map.set(t,a)});
 const cur=a=>{spy.forEach(x=>x.classList.toggle('on',x===a));const box=a.parentElement;
  if(box&&box.scrollWidth>box.clientWidth)box.scrollTo({left:a.offsetLeft-box.clientWidth/2+a.clientWidth/2,behavior:reduce?'auto':'smooth'})};
 const o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)cur(map.get(e.target))}),{rootMargin:'-30% 0px -60% 0px'});
 map.forEach((a,t)=>o.observe(t))}
/* ---- how it works: scroll-linked progress line and active step ---- */
const tl=$('#tl');
if(tl){const st=$$('.x-st',tl);let t=0;
 const upd=()=>{t=0;const mid=innerHeight*.5;let active=-1;
  st.forEach((s,i)=>{const r=s.getBoundingClientRect(),gap=parseFloat(getComputedStyle(tl).rowGap)||0,span=r.height+gap;
   const f=Math.min(1,Math.max(0,(mid-(r.top+r.height/2))/span+.5));s.style.setProperty('--fill',f.toFixed(3));
   if(r.top+r.height/2<=mid+r.height*.5&&r.bottom>=mid-r.height*.5)active=i});
  if(active<0)active=st.findIndex(s=>s.getBoundingClientRect().top>mid)-1;
  st.forEach((s,i)=>{s.classList.toggle('on',i===active);s.classList.toggle('done',i<active)})};
 const q=()=>{if(!t)t=requestAnimationFrame(upd)};addEventListener('scroll',q,{passive:true});addEventListener('resize',q);upd()}
/* ---- FAQ: accordion + search ---- */
const fq=$$('.fq');
if(fq.length){
 const set=(q,open)=>{q.classList.toggle('open',open);$('button',q).setAttribute('aria-expanded',open)};
 fq.forEach(q=>$('button',q).addEventListener('click',()=>set(q,!q.classList.contains('open'))));
 const input=$('#faq-q');
 if(input){const empty=$('#faq-empty'),cats=$$('[data-cat]');
  input.addEventListener('input',()=>{const v=input.value.trim().toLowerCase();let n=0;
   fq.forEach(q=>{const hit=!v||q.textContent.toLowerCase().includes(v);q.hidden=!hit;if(hit)n++});
   cats.forEach(c=>c.hidden=!$$('.fq:not([hidden])',c).length);if(empty)empty.hidden=n>0})}
 /* deep link to a question, e.g. faq.html#fqb-team-0 */
 const h=location.hash.slice(1),b=h&&document.getElementById(h);if(b&&b.closest('.fq'))set(b.closest('.fq'),true);
}
})();
