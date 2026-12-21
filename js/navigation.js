/* JOYN marketing pages — navigation: sticky header, sliding indicator, mobile menu, footer year, support details, icons. */
(()=>{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],C=window.JOYN||{};
const icons=()=>window.lucide&&lucide.createIcons();icons();addEventListener('load',icons);
const yr=$('#yr');if(yr)yr.textContent=new Date().getFullYear();
/* header background after scrolling */
const hd=$('#hd');if(hd){const f=()=>hd.classList.toggle('sc',scrollY>30);f();addEventListener('scroll',f,{passive:true})}
/* mobile menu */
const bg=$('#bg'),mn=$('#mn');
if(bg&&mn){const set=o=>{mn.classList.toggle('open',o);bg.setAttribute('aria-expanded',o);bg.setAttribute('aria-label',o?'Close menu':'Menu')};
 bg.addEventListener('click',()=>set(!mn.classList.contains('open')));
 mn.addEventListener('click',e=>{if(e.target.closest('a'))set(false)});
 addEventListener('keydown',e=>{if(e.key==='Escape'&&mn.classList.contains('open')){set(false);bg.focus()}});
 document.addEventListener('click',e=>{if(mn.classList.contains('open')&&!e.target.closest('#hd'))set(false)});
 matchMedia('(min-width:901px)').addEventListener('change',e=>{if(e.matches)set(false)})}
/* sliding indicator behind the active / hovered link */
const nav=$('.links'),ind=$('.x-ind');
if(nav&&ind){const links=$$('.links a'),act=nav.querySelector('a.on');
 const to=a=>{if(!a){ind.classList.remove('on');links.forEach(l=>l.classList.remove('under'));return}
  ind.style.width=(a.offsetWidth-32)+'px';ind.style.transform='translateX('+(a.offsetLeft+16)+'px)';ind.classList.add('on');links.forEach(l=>l.classList.toggle('under',l===a))};
 const rest=()=>to(act);
 if(act){ind.style.transition='none';rest();requestAnimationFrame(()=>requestAnimationFrame(()=>ind.style.transition=''))}
 links.forEach(a=>{a.addEventListener('pointerenter',()=>to(a));a.addEventListener('focus',()=>to(a));a.addEventListener('blur',rest)});
 nav.addEventListener('pointerleave',rest);addEventListener('resize',rest);document.fonts&&document.fonts.ready.then(rest)}
/* optional support details (js/config.js: SUPPORT_EMAIL, SUPPORT_PHONE) */
const mail=(C.SUPPORT_EMAIL||'').trim(),tel=(C.SUPPORT_PHONE||'').trim();
if(mail||tel){const mk=(v,p)=>{const a=document.createElement('a');a.href=p+v.replace(/\s+/g,p==='tel:'?'':' ');a.textContent=v;return a};
 const sup=$('#sup');if(sup){sup.hidden=false;if(mail)sup.appendChild(mk(mail,'mailto:'));if(tel)sup.appendChild(mk(tel,'tel:'))}
 const d=$('[data-details]');if(d){d.hidden=false;if(mail)d.appendChild(mk(mail,'mailto:'));if(tel)d.appendChild(mk(tel,'tel:'));const fb=$('[data-fallback]');if(fb)fb.hidden=true}
 const sl=$('[data-support-line]');if(sl)sl.textContent='You can also reach us at '+[mail,tel].filter(Boolean).join(' or ')+'.'}
})();
