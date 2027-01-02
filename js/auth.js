/* ============================================================================
   JOYN — authentication (production contract from the Web Developer Guide)
     POST /auth/send-otp    {phoneNumber:"10-digit"}               public      -> {success,message}
     POST /auth/verify-otp  {phoneNumber:"10-digit",otp:"123456"}  public      -> {success,accessToken,user,businesses[]}
     POST /auth/google      {code,redirectUri:"postmessage"}         public      -> same shape as verify-otp  (see deploy-tools/GOOGLE-SIGNIN.md)
     GET  /business/my-businesses   Bearer                         -> {success,businesses[]}   (also used to VALIDATE a stored session)
   No refresh-token, "current user" or logout endpoint is documented, so none is called.
   Nothing is mocked: failures surface as errors. All HTTP goes through js/api.js.
   ========================================================================== */
(()=>{'use strict';
const Api=window.JoynApi,E=Api.ApiError;
const digits=s=>String(s||'').replace(/\D/g,'');
/* Normalise to a clean 10-digit Indian mobile. Accepts +91 / 91 / 0 prefixes. Returns '' when not a valid mobile. */
function normalizePhone(v){let d=digits(v);if(d.length===12&&d.startsWith('91'))d=d.slice(2);else if(d.length===11&&d.startsWith('0'))d=d.slice(1);return/^[6-9]\d{9}$/.test(d)?d:''}
const mask=d=>d.length===10?`+91 ${d.slice(0,2)}•••••${d.slice(-3)}`:'';
const keep=e=>({status:e.status,retryAfter:e.retryAfter,data:e.data}); /* copy ONLY transport details; never the original 'kind' */
function map(e,ctx){ /* translate transport errors into auth-specific kinds without leaking server text */
 if(!(e instanceof E))return e;const m=e.message||'';
 if(['rate_limit','server','network','timeout'].includes(e.kind))return e;
 if(ctx==='verify'){if(/expire/i.test(m))return new E('expired',m,keep(e));if(/used/i.test(m))return new E('used',m,keep(e));return new E('invalid_otp',m,keep(e))}
 if(ctx==='send')return new E('send_failed',m,keep(e));
 if(ctx==='google')return new E(e.status===404||e.status===403?'google_denied':'google_failed',m,keep(e)); /* deliberately generic: never reveal whether a number is registered */
 return e}
/* Ad attribution captured by js/attribution.js (first-touch, 90 days). Sent only when present; the API stores it for NEW users only.
   Also sends platform:'web' so the API can record the signup platform on NEW users only. */
function withAttribution(body){body.platform='web';const a=window.JoynAttribution&&JoynAttribution.get();if(a)body.attribution=a;return body}
async function sendOtp(phone){const p=normalizePhone(phone);if(!p)throw new E('validation','Invalid phone');
 try{await Api.request('/auth/send-otp',{method:'POST',body:withAttribution({phoneNumber:p}),auth:false,business:false});return{}}catch(e){throw map(e,'send')}}
async function verifyOtp(phone,otp){const p=normalizePhone(phone);if(!p||!/^\d{4,8}$/.test(String(otp)))throw new E('validation','Invalid input');
 let d;try{d=await Api.request('/auth/verify-otp',{method:'POST',body:withAttribution({phoneNumber:p,otp:String(otp)}),auth:false,business:false})}catch(e){throw map(e,'verify')}
 return start(d,'verify-otp')}
/* Shared by OTP and Google: store the session and report whether this is a new account. */
function start(d,src){const raw=d||{};d=raw.data&&raw.data.accessToken&&!raw.accessToken?raw.data:raw;
 if(!d||!d.accessToken||typeof d.accessToken!=='string')throw new E('contract',src+' returned no accessToken');
 Api.setSession(d.accessToken,d.user?{id:d.user.id,fullName:d.user.fullName,phoneNumber:d.user.phoneNumber,email:d.user.email}:null);
 Api.setBusiness(null);   /* Phase 1: a fresh sign-in ALWAYS goes through company selection, never straight into a remembered business */
 /* is_new_user (from the backend) drives the analytics sign_up/login event; null when the response doesn't carry it */
 const nu=[raw.is_new_user,raw.isNewUser,raw.data&&raw.data.is_new_user,raw.data&&raw.data.isNewUser].find(v=>typeof v==='boolean');
 return{user:d.user||null,businesses:Array.isArray(d.businesses)?d.businesses:[],isNewUser:typeof nu==='boolean'?nu:null}}
/* Google: the browser gets a one-time authorization code from Google (popup); the backend exchanges and verifies it. */
async function googleSignIn(code){if(!code||typeof code!=='string')throw new E('validation','No Google code');
 const C=window.JOYN||{};let d;
 try{d=await Api.request(C.GOOGLE_AUTH_PATH||'/auth/google',{method:'POST',body:withAttribution({code,redirectUri:'postmessage'}),auth:false,business:false})}catch(e){throw map(e,'google')}
 return start(d,'google')}
/* Validate the stored session with the SERVER. user+businesses | null (no/invalid session) | {gate} (cannot tell: network/server). */
async function session(){
 if(!Api.hasToken()){session.expired=false;return null}
 try{const d=await Api.request('/business/my-businesses',{business:false});
  const u=Api.storedUser();if(!u||!u.id)return{gate:'contract'};
  return{user:u,businesses:Array.isArray(d.businesses)?d.businesses:[]}}
 catch(e){if(e.kind==='unauthorized'){session.expired=true;return null}if(e.kind==='network'||e.kind==='timeout')return{gate:'net'};return{gate:'server'}}}
session.expired=false;
async function logout(){Api.clearSession()} /* no server-side logout is documented: the token stays valid until it expires on the server */
const T={network:'Could not reach the server. Check your connection and try again.',timeout:'The server took too long to respond. Please try again.',server:'Something went wrong on our side. Please try again in a moment.',
 rate_limit:'Too many attempts. Please wait before trying again.',invalid_otp:'That code is incorrect. Check it and try again.',expired:'That code has expired. Request a new one.',used:'That code was already used. Request a new one.',
 send_failed:'We could not send a code to this number. Check the number and try again.',contract:'The server replied in an unexpected way. Please contact support.',validation:'Please check the details and try again.',
 google_failed:'We couldn\'t sign you in with Google. Please try again, or use your mobile number.',google_denied:'This Google account can\'t be used to sign in. Please use your mobile number.',http:'Something went wrong. Please try again.'};
function userMessage(e){if(!e||!e.kind)return T.http;if(e.kind==='rate_limit'&&e.retryAfter)return`Too many attempts. Try again in ${Math.ceil(e.retryAfter)}s.`;return T[e.kind]||T.http}
const gateMessage=g=>({net:'Could not reach the Joyn server. Check your connection and try again.',server:'The Joyn server returned an error. Please try again.',contract:'Your session is incomplete. Please sign in again.'}[g]||'Please sign in.');
window.JoynAuth={sendOtp,verifyOtp,googleSignIn,session,logout,userMessage,gateMessage,normalizePhone,mask};
})();
