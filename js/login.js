(()=>{const C=window.JOYN||{},$=s=>document.querySelector(s);
const icons=()=>window.lucide&&lucide.createIcons();addEventListener('load',icons);setTimeout(icons,500);$('#yr').textContent=new Date().getFullYear();
const CC=C.PHONE_COUNTRY_CODE||'+91',PL=C.PHONE_LENGTH||10,OL=C.OTP_LENGTH||6,RS=C.OTP_RESEND_SECONDS||30;
document.querySelectorAll('[data-cc]').forEach(e=>e.textContent=CC);
/* country selector (sign-up / sign-in redesign): options from JOYN.COUNTRY_CODES — the API accepts Indian numbers only, so +91 is the default and only entry unless config adds more */
const ccSel=document.getElementById('si_cc');if(ccSel){const L=Array.isArray(C.COUNTRY_CODES)&&C.COUNTRY_CODES.length?C.COUNTRY_CODES:[{code:CC,label:'India'}];ccSel.innerHTML='';L.forEach(o=>{const op=document.createElement('option');op.value=o.code;op.textContent=o.code;op.label=o.code;op.title=o.label||o.code;if(o.code===CC)op.selected=true;ccSel.appendChild(op)})}
const f=$('#fin'),fw=$('#fw'),ph=$('#si_phone'),otp=$('#si_otp'),sub=$('#sub'),rb=f.querySelector('[data-resend]');let st=1,phone='',timer=0;
/* card height follows content smoothly (step change, error messages) */
const fit=()=>{fw.style.height=$('#pn-in').offsetHeight+12+'px'};window.ResizeObserver&&new ResizeObserver(fit).observe($('#pn-in'));addEventListener('load',fit);document.fonts&&document.fonts.ready.then(fit);fit();
const alertBox=m=>{const a=$('#al_in');a.textContent=m||'';a.hidden=!m};
function check(el){let m='';const v=el.value;
 if(el===ph){const n=v.replace(/\D/g,'');m=!n?'Enter your phone number.':n.length!==PL?`Enter a valid ${PL}-digit mobile number.`:/^[6-9]/.test(n)?'':'Enter a valid Indian mobile number (starts with 6, 7, 8 or 9).'}
 else m=!v?'Enter the code we sent you.':new RegExp(`^\\d{${OL}}$`).test(v)?'':`The code has ${OL} digits.`;
 el.setAttribute('aria-invalid',!!m);(el===ph?$('#pf'):$('#otpbox')).classList.toggle('bad',!!m);$('#'+el.id+'_e').textContent=m;return!m}
ph.addEventListener('input',()=>{let d=ph.value.replace(/\D/g,'');if(d.length>PL&&d.startsWith('91'))d=d.slice(2);else if(d.length>PL&&d.startsWith('0'))d=d.slice(1);d=d.slice(0,PL);ph.value=d.length>5?d.slice(0,5)+' '+d.slice(5):d;$('#pf').classList.toggle('ok',d.length===PL);if(ph.getAttribute('aria-invalid')==='true')check(ph)});
ph.addEventListener('input',()=>sync());ph.addEventListener('blur',()=>{if(ph.value)check(ph)});
/* OTP: separate digit boxes (typing, backspace, arrows, paste and SMS autofill) feeding one hidden value */
const ob=$('#otpbox'),boxes=[];
for(let i=0;i<OL;i++){const b=document.createElement('input');b.type='text';b.inputMode='numeric';b.maxLength=i?1:OL;b.autocomplete=i?'off':'one-time-code';b.id='otp'+i;b.setAttribute('data-clarity-mask','true');b.setAttribute('aria-label',`Digit ${i+1} of ${OL}`);ob.appendChild(b);boxes.push(b)}
const sync0=()=>{otp.value=boxes.map(b=>b.value).join('');boxes.forEach(b=>b.classList.toggle('f',!!b.value));if(otp.getAttribute('aria-invalid')==='true')check(otp);if(typeof sync==='function')sync()};
const fill=(i,s)=>{const d=s.replace(/\D/g,'');for(let k=0;k<d.length&&i+k<OL;k++)boxes[i+k].value=d[k];sync0();boxes[Math.min(i+d.length,OL-1)].focus()};
boxes.forEach((b,i)=>{b.addEventListener('input',()=>{const d=b.value.replace(/\D/g,'');b.value='';d?fill(i,d):sync0()});
 b.addEventListener('keydown',e=>{if(e.key==='Backspace'&&!b.value&&i){boxes[i-1].value='';boxes[i-1].focus();sync0()}else if(e.key==='ArrowLeft'&&i)boxes[i-1].focus();else if(e.key==='ArrowRight'&&i<OL-1)boxes[i+1].focus()});
 b.addEventListener('paste',e=>{e.preventDefault();fill(i,(e.clipboardData||window.clipboardData).getData('text'))});b.addEventListener('focus',()=>b.select())});
const go=n=>{st=n;f.querySelectorAll('.st').forEach(s=>s.hidden=s.dataset.step!=n);sub.textContent=n===1?(f.dataset.sub1||"Enter your phone number and we'll send you a one-time code."):(f.dataset.sub2||"Enter the code to continue to your dashboard.");(n===1?ph:boxes[0]).focus({preventScroll:true});fit()};
const busy=(b,on,t)=>{b.disabled=on;b.classList.toggle('loading',on);if(t)b.querySelector('.bl').textContent=t};
let inflight=false,done=false;const btn1=f.querySelector('.st[data-step="1"] button[type=submit]'),btn2=f.querySelector('.st[data-step="2"] button[type=submit]');
/* Continue / Verify stay disabled until the input is complete and while a request is running */
const sync=()=>{btn1.disabled=inflight||!JoynAuth.normalizePhone(ph.value);btn2.disabled=inflight||done||!new RegExp(`^\\d{${OL}}$`).test(otp.value)};
function countdown(n){clearInterval(timer);n=Math.max(0,Math.ceil(n||0));const tick=()=>{rb.textContent=n>0?`Resend code in ${n}s`:'Resend code';rb.disabled=n>0||inflight;if(n<=0)clearInterval(timer);n--};tick();timer=setInterval(tick,1000)}
const fail=e=>alertBox(JoynAuth.userMessage(e));
async function send(resend){if(inflight)return;alertBox('');if(!resend&&!check(ph)){ph.focus();return}
 inflight=true;const btn=resend?rb:btn1,old=resend?'':btn.querySelector('.bl').textContent;busy(btn,true,resend?'':'Sending…');
 try{const num=JoynAuth.normalizePhone(ph.value);const out=await JoynAuth.sendOtp(num);/* resolved = server ACCEPTED the request (not proof of SMS delivery) */
  phone=num;f.querySelector('[data-sent]').textContent=JoynAuth.mask(num);if(!resend)go(2);else boxes.forEach(b=>b.value=''),sync();countdown(out.retryAfter??RS)}
 catch(e){fail(e);if(e.kind==='rate_limit'&&e.retryAfter&&st===2)countdown(e.retryAfter)}
 finally{inflight=false;if(!resend)busy(btn,false,old);else rb.classList.remove('loading');sync();if(resend)rb.disabled=rb.textContent.startsWith('Resend code in')}}

/* ---- Analytics (GTM) after a successful OTP verification — same on login.html and signup.html ----
   is_new_user comes from POST /auth/verify-otp (read in js/auth.js as res.isNewUser).
     true  -> 'sign_up' (conversion; includes the verified phone for Enhanced Conversions)
     false or missing -> 'login' (not a conversion), exactly as in the tracking doc; a missing flag also logs a console warning.
   The redirect to the app waits ~800 ms so GTM tags can fire. Tracking errors can never block sign-in. */
function onOtpVerified(res,phoneNumber){
 try{window.dataLayer=window.dataLayer||[];
  const nu=res&&res.isNewUser;
  if(nu===true&&/^\d{10}$/.test(String(phoneNumber||''))){
   window.dataLayer.push({event:'sign_up',method:'phone_otp',
    event_id:'su_'+Date.now()+'_'+Math.random().toString(36).slice(2,10),
    user_data:{phone_number:'+91'+phoneNumber,email:''}});
  }else{
   window.dataLayer.push({event:'login',method:'phone_otp'});
   if(nu!==false)console.warn('[JOYN analytics] verify-otp response has no is_new_user flag; treated as an existing user (login).');
  }
 }catch(e){}
 setTimeout(()=>location.assign(C.DASHBOARD_URL||'app.html'),800);
}
async function verify(){if(inflight||done)return;alertBox('');if(!check(otp)){boxes[Math.max(0,boxes.findIndex(b=>!b.value))].focus();return}
 inflight=true;const old=btn2.querySelector('.bl').textContent;busy(btn2,true,'Verifying…');
 try{const res=await JoynAuth.verifyOtp(phone,otp.value);done=true;otp.value='';onOtpVerified(res,phone);return}
 catch(e){fail(e);if(['invalid_otp','expired','used'].includes(e.kind)){boxes.forEach(b=>b.value='');sync();boxes[0].focus()}if(e.kind==='rate_limit'&&e.retryAfter)countdown(e.retryAfter)}
 finally{inflight=false;if(!done)busy(btn2,false,old);sync()}}
f.addEventListener('submit',e=>{e.preventDefault();st===1?send(false):verify()});
rb.addEventListener('click',()=>send(true));
f.querySelector('[data-change]').addEventListener('click',()=>{alertBox('');clearInterval(timer);boxes.forEach(b=>b.value='');sync0();otp.setAttribute('aria-invalid','false');$('#otpbox').classList.remove('bad');$('#si_otp_e').textContent='';go(1)});
sync();
/* already signed in (server says so)? skip the form */
if(location.hash==='#expired')alertBox('Your session expired. Please sign in again.');
if(window.JoynAuth)JoynAuth.session().then(u=>{if(u&&u.user)location.replace(C.DASHBOARD_URL||'app.html')});
})();
