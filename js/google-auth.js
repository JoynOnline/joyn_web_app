/* ============================================================================
   JOYN — "Continue with Google" (login.html and signup.html)
   Flow (Google Identity Services, authorization-code popup — works with a custom-styled button):
     1. Click  -> Google popup (account picker + consent)        needs JOYN.GOOGLE_CLIENT_ID in js/config.js
     2. Google -> one-time authorization code to this page
     3. POST {API_BASE_URL}{GOOGLE_AUTH_PATH}  {code, redirectUri:"postmessage"}   (backend exchanges + verifies it)
     4. Backend replies like /auth/verify-otp: {accessToken, user, businesses[], is_new_user}
     5. Same as OTP: session stored, dataLayer sign_up / login (method "google"), redirect to the dashboard after ~800 ms.
   Backend contract: deploy-tools/GOOGLE-SIGNIN.md.  If GOOGLE_CLIENT_ID is empty the button stays visible and explains
   that Google sign-in isn't switched on yet (nothing is faked).
   ========================================================================== */
(()=>{'use strict';
const C=window.JOYN||{},ID=(C.GOOGLE_CLIENT_ID||'').trim(),btns=[...document.querySelectorAll('[data-google]')];
if(!btns.length)return;
const alertBox=m=>{const a=document.getElementById('al_in');if(!a)return;a.textContent=m||'';a.hidden=!m;if(m)a.scrollIntoView({block:'nearest',behavior:'smooth'})};
const label=b=>b.querySelector('.ga-l');
let client=null,busy=false,ready=null;

function setBusy(on){busy=on;btns.forEach(b=>{b.disabled=on;b.classList.toggle('loading',on);b.setAttribute('aria-busy',on);const l=label(b);if(l){l.dataset.t=l.dataset.t||l.textContent;l.textContent=on?'Signing you in…':l.dataset.t}})}

/* load Google's script once, early, so the popup can open straight from the click (popup blockers need that) */
function load(){if(ready)return ready;
 ready=new Promise((res,rej)=>{if(window.google&&google.accounts&&google.accounts.oauth2)return res();
  const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.defer=true;
  s.onload=()=>window.google&&google.accounts&&google.accounts.oauth2?res():rej(new Error('gsi'));s.onerror=()=>{ready=null;rej(new Error('gsi'))};document.head.appendChild(s)})
 .then(()=>{client=google.accounts.oauth2.initCodeClient({client_id:ID,scope:'openid email profile',ux_mode:'popup',
   callback:onCode,error_callback:onPopupError})});
 return ready}

function onPopupError(err){setBusy(false);
 /* closing the popup is a normal choice: say nothing */
 if(err&&err.type==='popup_failed_to_open')alertBox('Your browser blocked the Google window. Allow pop-ups for this site and try again.')}

async function onCode(resp){
 if(!resp||resp.error||!resp.code){setBusy(false);if(resp&&resp.error&&resp.error!=='access_denied')alertBox('Google sign-in didn\'t finish. Please try again.');return}
 setBusy(true);alertBox('');
 try{const res=await window.JoynAuth.googleSignIn(resp.code);track(res);setTimeout(()=>location.assign(C.DASHBOARD_URL||'app.html'),800)}
 catch(e){setBusy(false);alertBox(window.JoynAuth?JoynAuth.userMessage(e):'Something went wrong. Please try again.')}}

/* same events as the OTP flow (js/login.js), with method "google"; tracking can never block sign-in */
function track(res){try{window.dataLayer=window.dataLayer||[];const u=(res&&res.user)||{};
 if(res&&res.isNewUser===true){const ud={};if(u.email)ud.email=String(u.email).trim().toLowerCase();
  const p=String(u.phoneNumber||'').replace(/\D/g,'').slice(-10);if(/^[6-9]\d{9}$/.test(p))ud.phone_number='+91'+p;
  dataLayer.push({event:'sign_up',method:'google',event_id:'su_'+Date.now()+'_'+Math.random().toString(36).slice(2,10),user_data:ud})}
 else{dataLayer.push({event:'login',method:'google'});if(!res||res.isNewUser!==false)console.warn('[JOYN analytics] Google sign-in response has no is_new_user flag; treated as login.')}}catch(e){}}

btns.forEach(b=>b.addEventListener('click',()=>{if(busy)return;alertBox('');
 if(!ID){alertBox('Google sign-in isn\'t switched on yet. Please use your mobile number for now.');return}
 if(!window.JoynAuth||!JoynAuth.googleSignIn){alertBox('Something went wrong loading this page. Please refresh and try again.');return}
 if(client){setBusy(true);client.requestCode();return}
 /* script not ready yet (slow network): load, then ask for another click so the popup isn't blocked */
 setBusy(true);load().then(()=>{setBusy(false);alertBox('Google is ready — tap "Continue with Google" again.')})
  .catch(()=>{setBusy(false);alertBox('Couldn\'t reach Google. Check your connection, or use your mobile number.')})}));

if (ID && document.currentScript?.hasAttribute('data-load-on-intent')) {
  const warmUp = () => load().catch(() => {});
  btns.forEach(button => {
    button.addEventListener('pointerenter', warmUp, { once: true });
    button.addEventListener('focus', warmUp, { once: true });
  });
} else if (ID) load().catch(() => {});
})();
