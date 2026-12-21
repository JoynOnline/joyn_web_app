/* JOYN — "Contact us" form (modal on desktop, bottom sheet on phones). Opens from any [data-contact-open] element,
   or from the #contact-us link hash. Sends enquiries to the admin panel API set in JOYN.CONTACT_ENDPOINT (js/config.js); while that is empty they are emailed
   to JOYN.CONTACT_EMAIL through FormSubmit (formsubmit.co, AJAX). Success is shown only when the service confirms delivery.
   Request contract: deploy-tools/CONTACT-API.md (POST JSON; any 2xx without "success":false = sent).
   - Never reports success for a message that wasn't accepted by the server.
   - With no endpoint configured, it says so and offers the phone / email from config instead.
   - Draft is kept in sessionStorage while the visitor types; cleared after a successful send.
   - On success pushes a 'generate_lead' dataLayer event (no personal data) for GTM. */
(()=>{
 if(window.__joynContact)return;window.__joynContact=true;
 const C=window.JOYN||{},root=document.documentElement,$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
 const wrap=$('#cm');if(!wrap)return;
 const dlg=$('.cm-dlg',wrap),form=$('#cm-form'),sendBtn=$('#cm-send'),alertBox=$('#cm-alert'),done=$('#cm-done'),body=$('#cm-body');
 const EP=String(C.CONTACT_ENDPOINT||'').trim(),CMAIL=String(C.CONTACT_FORMSUBMIT_ID||C.CONTACT_EMAIL||'').trim(),reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const DRAFT='joyn-contact-draft';let opener=null,open=false,busy=false,timer=0;

 /* ---- contact details from config (side panel + footer) ---- */
 const tel=String(C.SUPPORT_PHONE||'').trim(),mail=String(C.SUPPORT_EMAIL||C.CONTACT_EMAIL||'').trim(),addr=String(C.COMPANY_ADDRESS||'').trim(),hours=String(C.SUPPORT_HOURS||'').trim();
 const fill=(sel,txt,href)=>$$(sel).forEach(el=>{if(!txt){el.hidden=true;return}el.hidden=false;const a=el.querySelector('a,[data-v]')||el;
  a.textContent=txt;if(href&&a.tagName==='A')a.href=href});
 fill('[data-info=phone]',tel,'tel:'+tel.replace(/[^\d+]/g,''));
 fill('[data-info=email]',mail,'mailto:'+mail);
 fill('[data-info=address]',addr,'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(addr));
 fill('[data-info=hours]',hours);
 $$('[data-info-any]').forEach(el=>el.hidden=!(tel||mail||addr));
 $$('[data-info-none]').forEach(el=>el.hidden=!!(tel||mail||addr));

 /* ---- validation ---- */
 const F=n=>form.elements[n];
 const clean=v=>String(v||'').trim().replace(/[ \t]+/g,' ');
 const digits=v=>String(v||'').replace(/\D/g,'').replace(/^(91|0)(?=\d{10}$)/,'');
 const rules={
  topic:()=>F('topic').value?'':'Choose a topic.',
  name:()=>{const v=clean(F('name').value);return !v?'Enter your name.':v.length<2?'Your name needs at least 2 characters.':v.length>80?'Keep your name under 80 characters.':/^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u.test(v)?'':'Use letters, spaces, full stops, hyphens or apostrophes.'},
  phone:()=>{const d=digits(F('phone').value);return !d?'Enter your mobile number.':/^[6-9]\d{9}$/.test(d)?'':'Enter a 10-digit Indian mobile number.'},
  email:()=>{const v=clean(F('email').value),need=(form.querySelector('input[name=pref]:checked')||{}).value==='email';
   if(!v)return need?'Add your email so we can reply by email.':'';return v.length>120?'Keep your email under 120 characters.':/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v)?'':'Enter a valid email, like name@example.com.'},
  businessName:()=>clean(F('businessName').value).length>100?'Keep the business name under 100 characters.':'',
  message:()=>{const v=clean(F('message').value);return !v?'Tell us a little about what you need.':v.length<10?'Add a little more detail (at least 10 characters).':v.length>1000?'Keep your message under 1000 characters.':''},
  consent:()=>F('consent').checked?'':'Please agree so we can contact you about your enquiry.'
 };
 const errEl=n=>$('#cm-'+n+'-e');
 function check(n,show=true){const m=rules[n]();const e=errEl(n);
  const tgt=F(n);
  if(show){if(e)e.textContent=m;tgt&&tgt.setAttribute('aria-invalid',m?'true':'false')}return !m}
 ['name','phone','email','businessName','message','topic'].forEach(n=>{const el=F(n);
  el.addEventListener('blur',()=>{if(el.value||el.getAttribute('aria-invalid')==='true')check(n)});
  el.addEventListener('input',()=>{if(el.getAttribute('aria-invalid')==='true')check(n);saveDraft()})});
 form.addEventListener('change',e=>{const n=e.target.name;if(n==='topic'&&F('topic').getAttribute('aria-invalid')==='true')check('topic');if(n==='consent')check('consent');
  if(n==='pref'&&F('email').getAttribute('aria-invalid')==='true')check('email');saveDraft()});
 const msg=F('message'),cnt=$('#cm-count');const upd=()=>{cnt.textContent=msg.value.length+' / 1000'};msg.addEventListener('input',upd);
 F('phone').addEventListener('input',e=>{const el=e.target,d=el.value.replace(/[^\d]/g,'').slice(0,10);if(el.value!==d)el.value=d});

 /* ---- draft ---- */
 const fields=['name','phone','email','businessName','businessType','topic','message'];
 function saveDraft(){try{const d={};fields.forEach(n=>d[n]=F(n).value);d.pref=(form.querySelector('input[name=pref]:checked')||{}).value||'';sessionStorage.setItem(DRAFT,JSON.stringify(d))}catch(e){}}
 function loadDraft(){try{const d=JSON.parse(sessionStorage.getItem(DRAFT)||'null');if(!d)return;fields.forEach(n=>{if(d[n]!=null)F(n).value=d[n]});
  if(d.pref){const r=form.querySelector(`input[name=pref][value="${CSS.escape(d.pref)}"]`);if(r)r.checked=true}upd()}catch(e){}}

 /* ---- open / close (focus trap, scroll lock, Esc, backdrop) ---- */
 const focusables=()=>$$('a[href],button:not([disabled]),input:not([type=hidden]):not([tabindex="-1"]),select,textarea',dlg).filter(n=>n.offsetParent!==null&&!n.closest('[hidden]'));
 function show(trigger){if(open)return;open=true;clearTimeout(timer);opener=trigger||document.activeElement;
  const topic=trigger&&trigger.dataset&&trigger.dataset.topic;if(topic&&F('topic').querySelector(`option[value="${CSS.escape(topic)}"]`))F('topic').value=topic;
  wrap.hidden=false;const sw=innerWidth-root.clientWidth;root.style.setProperty('--cm-sw',(sw>0?sw:0)+'px');root.classList.add('cm-lock');
  void wrap.offsetWidth;wrap.classList.add('is-in');setTimeout(()=>{const f=body.hidden?$('#cm-done-close'):F('name');(f||dlg).focus({preventScroll:true})},reduce?0:220);
  document.addEventListener('keydown',key,true)}
 function close(){if(!open)return;open=false;document.removeEventListener('keydown',key,true);wrap.classList.remove('is-in');wrap.classList.add('is-out');
  timer=setTimeout(()=>{wrap.hidden=true;wrap.classList.remove('is-out');root.classList.remove('cm-lock');root.style.removeProperty('--cm-sw');
   if(!body.hidden)return;resetForm()},reduce?0:300);
  if(opener&&opener.focus&&document.contains(opener))setTimeout(()=>{try{opener.focus({preventScroll:true})}catch(e){}},reduce?0:310)}
 function key(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
  if(e.key!=='Tab')return;const f=focusables();if(!f.length)return;const a=document.activeElement,first=f[0],last=f[f.length-1];
  if(e.shiftKey&&(a===first||!dlg.contains(a))){e.preventDefault();last.focus()}else if(!e.shiftKey&&(a===last||!dlg.contains(a))){e.preventDefault();first.focus()}}
 document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-contact-open]');
  if(t){e.preventDefault();show(t);return}if(open&&(e.target.closest('[data-cm-close]')||e.target===wrap))close()});
 if(location.hash==='#contact-us')setTimeout(()=>show(null),400);
 addEventListener('hashchange',()=>{if(location.hash==='#contact-us')show(null)});

 /* ---- submit ---- */
 const say=(t,html)=>{alertBox.hidden=false;alertBox.dataset.t=t;alertBox.innerHTML=html};
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fallback=()=>{const b=[];if(tel)b.push(`call <a href="tel:${esc(tel.replace(/[^\d+]/g,''))}">${esc(tel)}</a>`);if(mail)b.push(`email <a href="mailto:${esc(mail)}">${esc(mail)}</a>`);return b.length?' You can also '+b.join(' or ')+'.':''};
 const utm=()=>{const p=new URLSearchParams(location.search),o={};['utm_source','utm_medium','utm_campaign','utm_term','utm_content'].forEach(k=>{const v=p.get(k);if(v)o[k.slice(4)]=v.slice(0,120)});return o};
 /* email delivery (FormSubmit) when no admin-panel endpoint is set: readable table in the inbox, Reply-To = sender */
 const optText=(n)=>{const el=F(n);if(!el)return'';const o=el.options&&el.options[el.selectedIndex];return o?o.textContent.trim():String(el.value||'')};
 function mailBody(p){const b={_subject:'New enquiry: '+(optText('topic')||p.topic||'Website')+' — '+p.name,_template:'table',_captcha:'false',
   Name:p.name,Mobile:p.phone,'Business name':p.businessName||'—','Business type':optText('businessType')||'—',Topic:optText('topic')||p.topic,
   Message:p.message,'Preferred contact':p.preferredContact,Page:location.href.split('#')[0]};
  if(p.email){b.email=p.email}else{b.Email='—'}
  return b}
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;alertBox.hidden=true;
  const order=['name','phone','email','businessName','topic','message','consent'];const bad=order.filter(n=>!check(n));
  if(bad.length){const el=F(bad[0]);el&&el.focus();
   return} /* each field shows its own message; no summary banner (keeps the form on one screen) */
  if(F('website').value){showDone('');return} /* honeypot: bots get a quiet "done" and nothing is sent */
  const useEP=!!EP&&/^https:\/\//.test(EP);
  if(!useEP&&!CMAIL){say('warn','Our contact form isn’t connected yet, so this message can’t be sent right now.'+fallback());return}
  const payload={topic:F('topic').value,name:clean(F('name').value),phone:'+91'+digits(F('phone').value),
   email:clean(F('email').value)||null,businessName:clean(F('businessName').value)||null,businessType:F('businessType').value||null,
   message:clean(F('message').value),preferredContact:(form.querySelector('input[name=pref]:checked')||{}).value||'call',consent:true,
   source:'website',page:location.pathname,referrer:document.referrer||null,utm:utm(),submittedAt:new Date().toISOString()};
  busy=true;sendBtn.disabled=true;sendBtn.classList.add('loading');
  const ac=new AbortController(),to=setTimeout(()=>ac.abort(),15000);
  try{const r=useEP?await fetch(EP,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload),signal:ac.signal})
                  :await fetch('https://formsubmit.co/ajax/'+encodeURIComponent(CMAIL).replace('%40','@'),{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(mailBody(payload)),signal:ac.signal});
   let j=null;try{j=await r.json()}catch(x){}
   if(!useEP&&!(j&&(j.success===true||j.success==='true'))){
    console.warn('[JOYN contact] FormSubmit did not confirm:',j&&j.message);   /* e.g. "This form needs Activation" until the inbox confirms */
    throw new Error('We couldn’t send your message right now')}
   if(!r.ok||(j&&j.success===false)){const m=(j&&(j.message||j.error))||'';throw new Error(r.status===429?'Too many messages in a short time. Please wait a minute and try again.':m&&typeof m==='string'&&m.length<160?m:'')}
   try{(window.dataLayer=window.dataLayer||[]).push({event:'generate_lead',lead_source:'contact_form',topic:payload.topic})}catch(x){}
   try{sessionStorage.removeItem(DRAFT)}catch(x){}
   showDone(payload.name.split(' ')[0],j&&(j.referenceId||j.reference||j.id))}
  catch(err){let m=err.name==='AbortError'?'The server took too long to respond.':esc(err.message)||'We couldn’t send your message.';if(!/[.!?]$/.test(m))m+='.';say('err',m+' Please try again.'+fallback())}
  finally{clearTimeout(to);busy=false;sendBtn.disabled=false;sendBtn.classList.remove('loading')}});

 function showDone(first,ref){body.hidden=true;done.hidden=false;$('#cm-done-name').textContent=first?', '+first:'';
  const r=$('#cm-ref');if(ref){r.hidden=false;$('[data-v]',r).textContent=String(ref).slice(0,40)}else r.hidden=true;
  setTimeout(()=>$('#cm-done-close').focus({preventScroll:true}),60)}
 function resetForm(){form.reset();$$('[aria-invalid]',form).forEach(x=>x.setAttribute('aria-invalid','false'));$$('.cm-err',form).forEach(x=>x.textContent='');
  alertBox.hidden=true;body.hidden=false;done.hidden=true;upd();loadDraft()}
 $('#cm-done-close').addEventListener('click',close);
 loadDraft();upd();
})();