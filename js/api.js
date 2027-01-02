/* ============================================================================
   JOYN — API client (the ONLY place that adds credentials/headers or calls fetch for the API)
   Contract: JOYN Web Developer Guide (api.joynonline.in/api/v1).
   - Authorization: Bearer <accessToken>  on every authenticated request.
   - x-business-id: <active business UUID> on every business-scoped request (never on public/auth calls).
   - 401  -> session cleared, user sent to login.  403 -> access-denied handling + business-list refresh.
   - Business switch bumps an "epoch": responses that arrive for a previous business are discarded (never rendered).
   - Token storage: localStorage for persistent web sign-in. Bearer tokens in browser storage are readable by
     any script on the origin (XSS risk); the safer design is an HttpOnly cookie issued by the API. Tokens are never put in URLs or logged.
   ========================================================================== */
(()=>{'use strict';
const C=window.JOYN||{},BASE=(C.API_BASE_URL||'https://api.joynonline.in/api/v1').replace(/\/+$/,''),TIMEOUT=C.API_TIMEOUT_MS||15000;
const K={tok:'joyn:tok',user:'joyn:user',biz:'joyn:biz'};
const store=()=>{try{return C.TOKEN_STORAGE==='local'?localStorage:sessionStorage}catch(e){return null}};
const rd=k=>{try{return store().getItem(k)}catch(e){return null}},wr=(k,v)=>{try{v==null?store().removeItem(k):store().setItem(k,v)}catch(e){}};
// Preserve an existing tab session when switching to persistent storage.
if(C.TOKEN_STORAGE==='local'){
 try{
  const previousToken=sessionStorage.getItem(K.tok);
  if(previousToken&&!localStorage.getItem(K.tok)){
   for(const key of [K.user,K.biz]){
    const value=sessionStorage.getItem(key);
    if(value===null)localStorage.removeItem(key);
    else localStorage.setItem(key,value);
   }
   localStorage.setItem(K.tok,previousToken);
   for(const key of Object.values(K))sessionStorage.removeItem(key);
  }
 }catch(e){}
}
let token=rd(K.tok),bizId=rd(K.biz),epoch=0;const hooks={authLost:()=>{},forbidden:()=>{}};const inflight=new Map();
/* GA4 user_id through Google Tag Manager (container GTM-M38NC33N, Data Layer Variable "user_id").
   The value is ONLY the backend account id (user.id). Never phone, email, Firebase UID or business id.
   null clears it (logout, expired session, account without an id). Tracking can never break sign-in. */
function gaUserId(id){try{const v=(typeof id==='string'||typeof id==='number')?String(id).trim():'';window.dataLayer=window.dataLayer||[];window.dataLayer.push({user_id:v||null})}catch(e){}}
/* A restored session keeps its user_id on refresh and navigation: the dataLayer starts empty on every page load. */
if(token){try{const su=JSON.parse(rd(K.user));gaUserId(su&&su.id)}catch(e){gaUserId(null)}}
class ApiError extends Error{constructor(kind,message,x){super(message||kind);this.kind=kind;Object.assign(this,x||{})}}
const msgOf=d=>{const m=d&&(d.message||d.error||(d.data&&d.data.message));let s=typeof m==='string'?m:(m&&typeof m.message==='string'?m.message:'');
 const L=d&&(d.errors||d.details||(d.data&&d.data.errors));   /* 400/422 validation lists: keep which FIELD was rejected */
 if(Array.isArray(L)&&L.length){const x=L.slice(0,4).map(e=>{if(typeof e==='string')return e;if(!e)return'';const f=e.field||e.param||e.path,t=e.message||e.msg;return t?(f?f+': ':'')+t:''}).filter(Boolean).join('; ');if(x)s=(s?s+' — ':'')+x}
 return s.slice(0,260)};
/* Failure log (console only; never the token, headers or body). Makes 'Could not reach the server' vs a real HTTP error visible in DevTools. */
const warn=(method,path,status,note)=>{try{console.warn('[JOYN API]',method,path.split('?')[0],status==null?'NO HTTP RESPONSE':'HTTP '+status,note||'')}catch(e){}};
async function request(path,{method='GET',body,auth=true,business=true,timeout=TIMEOUT,blob=false}={}){
 const my=epoch,h={Accept:'application/json'};
 if(body!==undefined)h['Content-Type']='application/json';
 if(auth){if(!token)throw new ApiError('unauthorized','Not signed in');h.Authorization='Bearer '+token}
 if(business){if(!bizId)throw new ApiError('no_business','No business selected');h['x-business-id']=bizId}
 const key=method==='GET'?`${method} ${path} ${business?bizId:''} ${my}`:null;
 if(key&&inflight.has(key))return inflight.get(key);          /* de-duplicate identical in-flight GETs */
 const run=(async()=>{
  const ac=new AbortController(),t=setTimeout(()=>ac.abort(),timeout);let r;
  try{r=await fetch(BASE+path,{method,headers:h,body:body!==undefined?JSON.stringify(body):undefined,signal:ac.signal})}
  catch(e){const to=e&&e.name==='AbortError';warn(method,path,null,to?'timed out after '+timeout+'ms (the server may still have processed it)':'fetch rejected: offline, DNS/TLS, CORS block, or a proxy error page without CORS headers — open DevTools > Network to see which');throw new ApiError(to?'timeout':'network',to?'Request timed out':'Network error')}
  finally{clearTimeout(t)}
  if(blob&&r.ok){let b;try{b=await r.blob()}catch(e){throw new ApiError('network','Download interrupted')}if(business&&my!==epoch)throw new ApiError('stale','Response for a previous business discarded');return b}   /* binary download (invoice PDF) */
  let d={},bad=false;try{d=await r.json()}catch(e){bad=true}
  if(business&&my!==epoch)throw new ApiError('stale','Response for a previous business discarded');
  if(!r.ok)warn(method,path,r.status,bad?'non-JSON error body: '+(r.headers.get('content-type')||''):msgOf(d));
  if(r.status===401){if(auth){clearSession();hooks.authLost()}throw new ApiError('unauthorized',msgOf(d),{status:401,data:d})}
  if(r.status===403){hooks.forbidden();throw new ApiError('forbidden',msgOf(d),{status:403,data:d})}
  if(r.status===429){const ra=parseFloat(r.headers.get('Retry-After')),b=d&&(d.retryAfter??d.retry_after);throw new ApiError('rate_limit',msgOf(d),{status:429,retryAfter:Number.isFinite(ra)?ra:(Number.isFinite(+b)&&b!=null?+b:undefined),data:d})}
  if(!r.ok)throw new ApiError(r.status>=500?'server':'http',msgOf(d),{status:r.status,data:d,nonJson:bad});
  if(d&&d.success===false)throw new ApiError('http',msgOf(d),{status:r.status,data:d});
  return d})();
 if(key){inflight.set(key,run);run.then(()=>inflight.delete(key),()=>inflight.delete(key))}
 return run}
function setSession(t,user){token=t;wr(K.tok,t);wr(K.user,user?JSON.stringify(user):null);gaUserId(user&&user.id)}
function setBusiness(id){bizId=id||null;wr(K.biz,bizId);epoch++;inflight.clear()}
function clearSession(){gaUserId(null);token=null;bizId=null;epoch++;inflight.clear();wr(K.tok,null);wr(K.user,null);wr(K.biz,null);
 try{['sessionStorage','localStorage'].forEach(n=>{const s=window[n];Object.keys(s).filter(k=>k.startsWith('joyn:tok')||k.startsWith('joyn:user')||k.startsWith('joyn:biz')||k.startsWith('joyn:onb')).forEach(k=>s.removeItem(k))})}catch(e){}}
function patchUser(o){let u={};try{u=JSON.parse(rd(K.user))||{}}catch(e){}wr(K.user,JSON.stringify({...u,...o}))}
window.JoynApi={patchUser,request,setSession,setBusiness,clearSession,ApiError,base:BASE,
 hasToken:()=>!!token,businessId:()=>bizId,epoch:()=>epoch,storedUser:()=>{try{return JSON.parse(rd(K.user))}catch(e){return null}},
 on:(n,f)=>{hooks[n]=f}};
})();
