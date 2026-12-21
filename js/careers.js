/* ============================================================================
   JOYN careers page (careers.html)
   - Team filter + expandable job details (deep links: careers.html#full-stack-developer opens that role)
   - "Apply" opens the application form with the role pre-selected
   - Form: name, mobile (+91), email, role, CV (PDF/DOC/DOCX, max 5 MB), optional portfolio link, "Why should we choose you?", consent
   - Delivery (js/config.js):
       1. CAREERS_ENDPOINT set  -> multipart POST to your own backend / admin panel (deploy-tools/CAREERS-API.md)
       2. otherwise CAREERS_EMAIL -> emailed to that inbox through FormSubmit (formsubmit.co), CV attached.
          Sent as a normal form post into a hidden frame; FormSubmit then redirects to careers-sent.html on this site,
          which proves delivery. No confirmation within 60 s = the candidate is asked to email the CV instead.
          Use CAREERS_FORMSUBMIT_ID (the random ID FormSubmit emails you after activation) to keep the address out of the page.
     It never shows success unless delivery was confirmed.
   - dataLayer: job_apply_open {job_id}, job_application_submit {job_id}
   ========================================================================== */
(()=>{'use strict';
const C=window.JOYN||{},$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const push=o=>{try{(window.dataLayer=window.dataLayer||[]).push(o)}catch(e){}};

/* ---------- filter + details ---------- */
const jobs=$$('.cr-job');
function setOpen(j,on){j.classList.toggle('open',on);const b=$('.cr-more',j);b.setAttribute('aria-expanded',on);$('span',b).textContent=on?'Hide details':'View details'}
jobs.forEach(j=>$('.cr-more',j).addEventListener('click',()=>setOpen(j,!j.classList.contains('open'))));
$$('.cr-f').forEach(b=>b.addEventListener('click',()=>{const f=b.dataset.f;
 $$('.cr-f').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
 let n=0;jobs.forEach(j=>{const show=f==='all'||j.dataset.team===f;j.hidden=!show;if(show){n++;j.classList.add('in')}});$('#cr-none').hidden=n>0}));
function fromHash(){const id=decodeURIComponent(location.hash.slice(1));const j=id&&document.getElementById(id);
 if(j&&j.classList.contains('cr-job')){setOpen(j,true);setTimeout(()=>j.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'}),reduce?0:350)}}
addEventListener('hashchange',fromHash);fromHash();

/* ---------- application form ---------- */
const wrap=$('#ap');if(!wrap)return;
const dlg=$('.cm-dlg',wrap),form=$('#ap-form'),body=$('#ap-body'),done=$('#ap-done'),send=$('#ap-send'),alertEl=$('#ap-alert');
const role=$('#ap-role'),cvIn=$('#ap-cv'),drop=$('#ap-drop'),fileBox=$('#ap-file'),why=$('#ap-why'),count=$('#ap-count');
const root=document.documentElement;
const TITLES={};$$('option',role).forEach(o=>{if(o.value)TITLES[o.value]=o.textContent});
const HINTS={'full-stack-developer':'Tell us about one feature you personally built: what it did and the technologies you used.',
 'digital-marketing-executive':'Describe a campaign you improved: your role, the budget and how you measured the results.',
 'content-creator-video-editor':'Share a video you made that you’re proud of and what made it work.',
 general:'Tell us what you do best and how you could help JOYN grow.'};
const MAX=5*1024*1024,OK_EXT=/\.(pdf|docx?)$/i,MIN_WHY=50;
let cv=null,open=false,opener=null,timer=0,busy=false;

function setRole(v){role.value=TITLES[v]?v:'';const t=TITLES[role.value];
 $('#ap-role-t').textContent=t?(role.value==='general'?'a role at JOYN':t):'a role at JOYN';
 why.placeholder=HINTS[role.value]||'Tell us what you’ve done and why you’re a great fit for this role';clearErr('role')}
role.addEventListener('change',()=>setRole(role.value));

const focusables=()=>$$('a[href],button:not([disabled]),input:not([type=hidden]):not([tabindex="-1"]),select,textarea',dlg).filter(n=>n.offsetParent!==null&&!n.closest('[hidden]')&&!(n.type==='file'&&n.closest('[hidden]')));
function key(e){if(e.key==='Escape'){e.preventDefault();close();return}
 if(e.key!=='Tab')return;const f=focusables();if(!f.length)return;const a=document.activeElement,first=f[0],last=f[f.length-1];
 if(e.shiftKey&&(a===first||!dlg.contains(a))){e.preventDefault();last.focus()}else if(!e.shiftKey&&(a===last||!dlg.contains(a))){e.preventDefault();first.focus()}}
function show(v,btn){if(open){setRole(v);return}open=true;opener=btn||document.activeElement;clearTimeout(timer);
 if(!done.hidden){reset()}setRole(v);
 wrap.hidden=false;const sw=innerWidth-root.clientWidth;root.style.setProperty('--cm-sw',(sw>0?sw:0)+'px');root.classList.add('cm-lock');
 void wrap.offsetWidth;wrap.classList.add('is-in');document.addEventListener('keydown',key,true);
 setTimeout(()=>{($('#ap-name')||dlg).focus({preventScroll:true})},reduce?0:220);
 push({event:'job_apply_open',job_id:role.value||'none'})}
function close(){if(!open)return;open=false;document.removeEventListener('keydown',key,true);wrap.classList.remove('is-in');wrap.classList.add('is-out');
 timer=setTimeout(()=>{wrap.hidden=true;wrap.classList.remove('is-out');root.classList.remove('cm-lock');root.style.removeProperty('--cm-sw');
  if(!done.hidden)reset();if(opener&&opener.focus&&document.contains(opener))try{opener.focus({preventScroll:true})}catch(e){}},reduce?0:300)}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-apply]');if(b){e.preventDefault();
 const m=$('#mn'),bg=$('#bg');if(m&&bg&&bg.getAttribute('aria-expanded')==='true')bg.click();show(b.dataset.apply,b)}});
$$('[data-ap-close]',wrap).forEach(b=>b.addEventListener('click',close));
$('#ap-done-close').addEventListener('click',close);

/* ---------- fields + validation ---------- */
const F=n=>form.elements[n];
function err(n,m){const e=$('#ap-'+n+'-e');if(e)e.textContent=m?(/[.!?]$/.test(m)?m:m+'.'):'';
 const el=n==='cv'?drop:F(n);if(el&&el.setAttribute){if(n!=='cv')el.setAttribute('aria-invalid',!!m);(n==='cv'?drop:el).classList.toggle('bad',!!m)}
 if(n==='cv')cvIn.setAttribute('aria-invalid',!!m)}
const clearErr=n=>err(n,'');
const phoneDigits=v=>{let d=String(v||'').replace(/\D/g,'');if(d.length===12&&d.startsWith('91'))d=d.slice(2);else if(d.length===11&&d.startsWith('0'))d=d.slice(1);return d};
function normUrl(v){v=String(v||'').trim();if(!v)return'';if(!/^https?:\/\//i.test(v))v='https://'+v;try{const u=new URL(v);return/\./.test(u.hostname)?u.href:null}catch(e){return null}}
const rules={
 name:()=>{const v=F('name').value.trim();return v.length<2?'Enter your full name':v.length>80?'Name is too long':''},
 phone:()=>{const d=phoneDigits(F('phone').value);return!d?'Enter your mobile number':!/^[6-9]\d{9}$/.test(d)?'Enter a valid 10-digit Indian mobile number':''},
 email:()=>{const v=F('email').value.trim();return!v?'Enter your email':!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)?'Enter a valid email address':''},
 role:()=>role.value?'':'Choose the role you’re applying for',
 cv:()=>!cv?'Upload your CV (PDF, DOC or DOCX)':'',
 portfolio:()=>normUrl(F('portfolio').value)===null?'Enter a valid link, e.g. https://github.com/yourname':'',
 why:()=>{const n=why.value.trim().length;return!n?'Tell us why we should choose you':n<MIN_WHY?`Please write at least ${MIN_WHY} characters (${MIN_WHY-n} more)`:''},
 consent:()=>F('consent').checked?'':'Please agree so we can review your application'};
['name','phone','email','portfolio','why'].forEach(n=>{const el=F(n);
 el.addEventListener('blur',()=>{if(el.value.trim())err(n,rules[n]())});
 el.addEventListener('input',()=>{if(el.getAttribute('aria-invalid')==='true')err(n,rules[n]());save()})});
F('phone').addEventListener('input',e=>{const d=phoneDigits(e.target.value).slice(0,10);e.target.value=d.length>5?d.slice(0,5)+' '+d.slice(5):d});
F('consent').addEventListener('change',()=>clearErr('consent'));
const upd=()=>{count.textContent=why.value.length+' / 1500'};why.addEventListener('input',upd);

/* ---------- CV file ---------- */
const size=b=>b<1024*1024?Math.max(1,Math.round(b/1024))+' KB':(b/1024/1024).toFixed(1)+' MB';
function pick(f){if(!f)return;
 if(!OK_EXT.test(f.name)){err('cv','Please upload a PDF, DOC or DOCX file');cvIn.value='';return}
 if(f.size>MAX){err('cv',`This file is ${size(f.size)}. The maximum is 5 MB`);cvIn.value='';return}
 if(f.size===0){err('cv','This file looks empty. Please choose another file');cvIn.value='';return}
 cv=f;clearErr('cv');$('#ap-file-n').textContent=f.name;$('#ap-file-s').textContent=size(f.size)+' · ready to send';drop.hidden=true;fileBox.hidden=false;cvIn.required=false}
function unpick(){cv=null;cvIn.value='';fileBox.hidden=true;drop.hidden=false;cvIn.required=true;cvIn.focus()}
cvIn.addEventListener('change',()=>pick(cvIn.files&&cvIn.files[0]));
$('#ap-file-x').addEventListener('click',unpick);
['dragenter','dragover'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.add('over')}));
['dragleave','drop'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.remove('over')}));
drop.addEventListener('drop',e=>pick(e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0]));
/* a file dropped anywhere on the open dialog also counts; elsewhere the browser must not navigate away */
dlg.addEventListener('dragover',e=>e.preventDefault());dlg.addEventListener('drop',e=>{e.preventDefault();if(!drop.hidden)pick(e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0])});

/* ---------- draft (text fields only; files can't be stored) ---------- */
const DK='joyn-apply-draft';
function save(){try{sessionStorage.setItem(DK,JSON.stringify({name:F('name').value,phone:F('phone').value,email:F('email').value,portfolio:F('portfolio').value,why:why.value}))}catch(e){}}
try{const d=JSON.parse(sessionStorage.getItem(DK)||'null');if(d)['name','phone','email','portfolio','why'].forEach(k=>{if(d[k])F(k).value=d[k]});upd()}catch(e){}

/* ---------- submit ---------- */
const alertBox=m=>{alertEl.innerHTML='';if(m)alertEl.append(...(Array.isArray(m)?m:[m]));alertEl.hidden=!m;if(m)alertEl.scrollIntoView({block:'nearest'})};
function link(href,text){const a=document.createElement('a');a.href=href;a.textContent=text;return a}
form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;alertBox('');
 const bad=Object.keys(rules).filter(n=>{const m=rules[n]();err(n,m);return!!m});
 if(bad.length){const n=bad[0];const el=n==='cv'?cvIn:n==='role'?role:F(n);el&&el.focus();return}
 if(F('website').value)return;   /* honeypot */
 const ep=String(C.CAREERS_ENDPOINT||'').trim(),mail=String(C.CAREERS_EMAIL||'').trim(),fsid=String(C.CAREERS_FORMSUBMIT_ID||'').trim();
 if(!ep&&!mail&&!fsid){alertBox('Online applications aren\u2019t connected yet. Please try again soon.');return}
 if(!ep){return viaEmail(mail,fsid)}
 const fd=new FormData();
 fd.append('jobId',role.value);fd.append('jobTitle',TITLES[role.value]||'');
 fd.append('name',F('name').value.trim());fd.append('phone','+91'+phoneDigits(F('phone').value));fd.append('email',F('email').value.trim());
 fd.append('portfolio',normUrl(F('portfolio').value)||'');fd.append('why',why.value.trim());fd.append('consent','true');
 fd.append('source','website-careers');fd.append('pageUrl',location.href.split('#')[0]);fd.append('cv',cv,cv.name);
 sending(true);
 const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),60000);
 try{const r=await fetch(ep,{method:'POST',body:fd,signal:ctl.signal,headers:{Accept:'application/json'}});
  let d={};try{d=await r.json()}catch(x){}
  if(!r.ok||d.success===false){const s=r.status;
   alertBox(s===413?'Your CV is too large for the server. Please upload a file under 5 MB.':s===415?'This file type isn’t accepted. Please upload a PDF, DOC or DOCX.':
    s===429?'Too many attempts. Please wait a minute and try again.':(s===400||s===422)&&d.message?String(d.message):'We couldn’t send your application. Please try again.');return}
  success(d.referenceId||d.reference||d.id||(d.data&&(d.data.referenceId||d.data.id)))}
 catch(x){alertBox(x.name==='AbortError'?'The upload took too long. Check your connection and try again.':'Couldn’t reach the server. Check your connection and try again.')}
 finally{clearTimeout(to);sending(false)}});
function success(ref){
 push({event:'job_application_submit',job_id:role.value});
 $('#ap-done-name').textContent=F('name').value.trim()?', '+F('name').value.trim().split(/\s+/)[0]:'';
 $('#ap-done-role').textContent=role.value==='general'?'a role at JOYN':TITLES[role.value];
 const rf=$('#ap-ref');rf.hidden=!ref;if(ref)$('[data-v]',rf).textContent=String(ref);
 body.hidden=true;done.hidden=false;try{sessionStorage.removeItem(DK)}catch(x){}
 setTimeout(()=>$('#ap-done-close').focus({preventScroll:true}),60)}
const sending=on=>{busy=on;send.disabled=on;send.classList.toggle('loading',on);$('.ap-send-l',send).textContent=on?'Sending\u2026':'Submit application'};

/* ---------- email delivery through FormSubmit (CV attached) ---------- */
function viaEmail(mail,fsid){
 const fallback=()=>{const m=mail||'';alertBox(m?['We couldn\u2019t confirm that your application was sent. Please email your CV and a short note to ',link('mailto:'+m+'?subject='+encodeURIComponent('Application: '+(TITLES[role.value]||'JOYN')),m),'.']
                         :'We couldn\u2019t confirm that your application was sent. Please try again in a few minutes.')};
 if(!/^https?:$/.test(location.protocol)){fallback();return}   /* needs the live site (FormSubmit redirects back to careers-sent.html) */
 let dt;try{dt=new DataTransfer();dt.items.add(cv)}catch(x){dt=null}
 if(!dt){fallback();return}
 const name='ap-sink-'+Date.now(),ifr=document.createElement('iframe');ifr.name=name;ifr.title='';ifr.tabIndex=-1;ifr.setAttribute('aria-hidden','true');
 ifr.style.cssText='position:absolute;width:1px;height:1px;border:0;left:-9999px;top:0;visibility:hidden';
 const f=document.createElement('form');f.method='POST';f.enctype='multipart/form-data';f.target=name;f.hidden=true;
 f.action='https://formsubmit.co/'+encodeURIComponent(fsid||mail).replace('%40','@');
 const nm=F('name').value.trim(),title=role.value==='general'?'General application':TITLES[role.value];
 const add=(k,v)=>{const i=document.createElement('input');i.type='hidden';i.name=k;i.value=v;f.appendChild(i)};
 add('_subject','New job application: '+title+' \u2014 '+nm);add('_template','table');add('_captcha','false');add('_honey','');
 add('_next',new URL('careers-sent.html',location.href).href);
 add('Role',title);add('name',nm);add('Mobile','+91 '+phoneDigits(F('phone').value));add('email',F('email').value.trim());
 add('Portfolio',normUrl(F('portfolio').value)||'(not given)');add('Why should we choose you?',why.value.trim());add('Applied from',location.href.split('#')[0]);
 const fi=document.createElement('input');fi.type='file';fi.name='attachment';fi.files=dt.files;f.appendChild(fi);
 document.body.append(ifr,f);sending(true);
 let finished=false;const end=ok=>{if(finished)return;finished=true;clearTimeout(t);sending(false);setTimeout(()=>{ifr.remove();f.remove()},1000);ok?success(''):fallback()};
 const t=setTimeout(()=>end(false),60000);
 ifr.addEventListener('load',()=>{let ok=false;try{const d=ifr.contentWindow.document;ok=!!(d&&d.querySelector('[data-joyn-sent]'))}catch(x){ok=false}
  /* FormSubmit's own pages (activation needed, error) are on its domain and can't be read: treat as not confirmed */
  end(ok)});
 f.submit()}
function reset(){form.reset();cv=null;fileBox.hidden=true;drop.hidden=false;cvIn.required=true;Object.keys(rules).forEach(clearErr);alertBox('');upd();body.hidden=false;done.hidden=true}
})();
