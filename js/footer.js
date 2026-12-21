/* JOYN — footer contact column. Reads the verified details from js/config.js (COMPANY_ADDRESS, SUPPORT_PHONE, SUPPORT_EMAIL, BUSINESS_HOURS)
   and renders only what has been filled in — no address, phone number or email is ever invented. Loaded on every marketing page. */
(()=>{
 const box=document.getElementById('ft-ct');if(!box)return;
 const C=window.JOYN||{},s=v=>typeof v==='string'?v.trim():'';
 const addr=s(C.COMPANY_ADDRESS),phone=s(C.SUPPORT_PHONE),mail=s(C.SUPPORT_EMAIL),hours=s(C.BUSINESS_HOURS);
 const NS='http://www.w3.org/2000/svg';
 const ICON={ /* Lucide shapes, inline so they never depend on the icon CDN */
  pin:'<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  phone:'<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  mail:'<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'};
 const icon=k=>{const v=document.createElementNS(NS,'svg');v.setAttribute('viewBox','0 0 24 24');v.setAttribute('width','18');v.setAttribute('height','18');v.setAttribute('fill','none');v.setAttribute('stroke','currentColor');v.setAttribute('stroke-width','1.75');v.setAttribute('stroke-linecap','round');v.setAttribute('stroke-linejoin','round');v.setAttribute('aria-hidden','true');v.innerHTML=ICON[k];return v};
 const row=(k,label,node)=>{const li=document.createElement('li');const ic=document.createElement('span');ic.className='ft-ic';ic.appendChild(icon(k));
  const tx=document.createElement('span');tx.className='ft-tx';const sm=document.createElement('small');sm.textContent=label;tx.append(sm,node);li.append(ic,tx);box.appendChild(li)};
 const link=(txt,href,ext)=>{const a=document.createElement('a');a.href=href;a.textContent=txt;if(ext){a.target='_blank';a.rel='noopener noreferrer'}return a};
 let n=0;
 if(addr){row('pin','Address',link(addr,'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(addr),true));n++}
 if(phone&&phone.replace(/\D/g,'').length>=7){row('phone','Phone',link(phone,'tel:'+phone.replace(/[^\d+]/g,'')));n++}
 if(mail&&/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(mail)){row('mail','Support email',link(mail,'mailto:'+mail));n++}
 if(hours){const sp=document.createElement('span');sp.textContent=hours;row('clock','Business hours',sp);n++}
 const none=document.querySelector('[data-ft-none]');if(none)none.hidden=n>0;
})();
