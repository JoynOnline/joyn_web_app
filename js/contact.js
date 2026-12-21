/* JOYN contact form. Validates in the browser and POSTs JSON to JOYN.CONTACT_ENDPOINT (js/config.js).
   If no endpoint is configured the form says so honestly: it NEVER reports success for a message that was not sent.
   Expected request:  POST <CONTACT_ENDPOINT>  Content-Type: application/json  Accept: application/json
     {"name","email","phone","subject","message","page"}     Success = any 2xx response (a JSON body with "success":false is treated as failure). */
(()=>{
const C=window.JOYN||{},$=s=>document.querySelector(s),f=$('#cf');if(!f)return;
const EP=(C.CONTACT_ENDPOINT||'').trim(),status=$('#cf-status'),btn=$('#cf-go'),msg=$('#cf-message'),cnt=$('#cf-n');
if(!EP){const u=$('[data-unconfigured]');if(u)u.hidden=false}
const E={name:'Enter your name.',email:'Enter your email address.',subject:'Choose a subject.',message:'Write a message.'};
const rules={
 name:v=>!v?E.name:v.length<2?'Your name needs at least 2 characters.':v.length>80?'Keep your name under 80 characters.':/^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u.test(v)?'':'Use letters, spaces, full stops, hyphens or apostrophes.',
 email:v=>!v?E.email:v.length>120?'Keep your email under 120 characters.':/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v)?'':'Enter a valid email address, like name@example.com.',
 phone:v=>{if(!v)return'';const d=v.replace(/[\s().-]/g,'');return/^\+?\d{8,15}$/.test(d)?'':'Enter 8 to 15 digits. Add the country code if you are outside India.'},
 subject:v=>v?'':E.subject,
 message:v=>!v?E.message:v.length<10?'Add a little more detail (at least 10 characters).':v.length>2000?'Keep your message under 2000 characters.':''
};
const val=n=>f.elements[n].value.trim().replace(/[ \t]+/g,' ');
function check(n){const el=f.elements[n],m=rules[n](val(n));el.setAttribute('aria-invalid',!!m);$('#cf-'+n+'-e').textContent=m;return!m}
Object.keys(rules).forEach(n=>{const el=f.elements[n];el.addEventListener('blur',()=>{if(el.value||el.getAttribute('aria-invalid')==='true')check(n)});el.addEventListener('input',()=>{if(el.getAttribute('aria-invalid')==='true')check(n)})});
msg.addEventListener('input',()=>cnt.textContent=msg.value.length);
const show=(t,html)=>{status.hidden=false;status.dataset.t=t;status.innerHTML=html};
const fail=(why)=>show('error','<b>Your message was not sent.</b> '+why);
const mail=(C.SUPPORT_EMAIL||'').trim(),alt=mail?' You can email us at <a href="mailto:'+mail+'">'+mail+'</a> instead.':'';
f.addEventListener('submit',async e=>{e.preventDefault();status.hidden=true;
 const ok=Object.keys(rules).map(check),bad=Object.keys(rules).find((n,i)=>!ok[i]);
 if(bad){f.elements[bad].focus();show('error','Please fix the highlighted fields and try again.');return}
 if(f.elements.website.value){show('ok','Thank you. We will be in touch.');return} /* honeypot: bots only */
 if(!EP){fail('Online messages are not switched on yet, so this form cannot send anything.'+alt);return}
 const body={name:val('name'),email:val('email'),phone:val('phone'),subject:val('subject'),message:f.elements.message.value.trim(),page:location.href};
 btn.classList.add('loading');btn.disabled=true;btn.querySelector('.bl').textContent='Sending…';
 const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),15000);
 try{const r=await fetch(EP,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(body),signal:ctl.signal});
  let j=null;try{j=await r.json()}catch(_){}
  if(r.status===429)fail('Too many attempts. Please wait a moment and try again.');
  else if(!r.ok||(j&&j.success===false))fail((r.status>=500?'Something went wrong on our side. ':'The server could not accept it. ')+'Please try again.'+alt);
  else{f.reset();cnt.textContent='0';$$('[aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'));show('ok','<b>Message sent.</b> Thank you for getting in touch.')}}
 catch(err){fail(err.name==='AbortError'?'The request took too long. Check your connection and try again.':'We could not reach the server. Check your connection and try again.'+alt)}
 finally{clearTimeout(tm);btn.classList.remove('loading');btn.disabled=false;btn.querySelector('.bl').textContent='Send message'}});
function $$(s){return[...f.querySelectorAll(s)]}
})();
