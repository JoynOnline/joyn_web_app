/* JOYN marketing pages — motion + small demo interactions. Respects prefers-reduced-motion (CSS also disables the animations). */
(()=>{
const $=s=>document.querySelector(s),$$=(s,r)=>[...(r||document).querySelectorAll(s)];
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
/* scroll reveal */
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.1,rootMargin:'0px 0px -4% 0px'});
$$('.rv').forEach(e=>io.observe(e));
/* word-masked heading reveal (same technique as the homepage) */
const so=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');so.unobserve(e.target)}}),{threshold:.25});
$$('[data-split]').forEach(h=>{const mu=h.querySelector('.mu'),muW=mu?mu.textContent.trim().split(/\s+/):[],txt=h.textContent.replace(/\s+/g,' ').trim();
 h.setAttribute('aria-label',txt);const words=txt.split(' '),start=muW.length?words.length-muW.length:words.length;let i=0;
 h.innerHTML=words.map((w,k)=>`<span class="w${k>=start?' mu':''}" aria-hidden="true"><span style="--i:${i++}">${w}</span></span>`).join(' ');so.observe(h)});
/* pointer spotlight on surfaces */
if(!reduce)document.addEventListener('pointermove',e=>{const c=e.target.closest&&e.target.closest('.sf');if(!c)return;const r=c.getBoundingClientRect();c.style.setProperty('--mx',e.clientX-r.left+'px');c.style.setProperty('--my',e.clientY-r.top+'px')},{passive:true});
/* demo segmented controls inside the illustrative mock-ups: buttons[data-k] switch panes[data-pane="id:key"] */
const scopeOf=el=>el.closest('.x-app')||document;
document.addEventListener('click',e=>{
 const b=e.target.closest('.x-seg button,.x-replist button.x-rep');
 if(b){const box=b.closest('[data-for]');if(!box)return;const id=box.dataset.for,key=b.dataset.k,sc=scopeOf(b);
  $$('button',box).forEach(x=>x.setAttribute('aria-pressed',x===b));
  $$('[data-pane*="'+id+':"]',sc).forEach(p=>p.hidden=!p.dataset.pane.split(' ').includes(id+':'+key));
  if(b.dataset.t){const t=$('[data-title]',sc);if(t)t.textContent=b.dataset.t}return}
 const f=e.target.closest('.x-flip');
 if(f){const row=f.closest('.x-tr'),off=row.classList.toggle('is-off');f.setAttribute('aria-pressed',off)}
});
})();
