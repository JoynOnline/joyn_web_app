/* ============================================================================
   JOYN — ad attribution capture (gclid / gbraid / wbraid / fbclid / utm_*)
   Load FIRST in <head> on every page that can start a signup or sign-in.

   - Reads the ad parameters from the URL when a visitor arrives with them.
   - FIRST-TOUCH: once a record exists (and is under 90 days old), later visits do
     not overwrite it. landing_page = the path + query of the first attributed visit.
   - Stored in cookie `joyn_attribution` (90 days, first-party) and in localStorage
     `joyn_attribution` as a fallback. Both survive navigation across the website.
   - Sent by js/auth.js as body.attribution on verify-otp and google. The API
     saves it ONLY when it creates a new user; existing users are never changed.
   - Never throws: a storage or parsing problem must not break the page.
   ========================================================================== */
(()=>{'use strict';
const KEY='joyn_attribution',DAYS=90,MAX=200;
const PARAMS=['gclid','gbraid','wbraid','fbclid','utm_source','utm_medium','utm_campaign','utm_term','utm_content'];
const FIELDS=PARAMS.concat('landing_page');

const clean=v=>{v=(v==null?'':String(v)).trim();return v?v.slice(0,MAX):''};

/* keep only the known fields with non-empty values; anything else is dropped */
function pick(src){const o={};if(!src||typeof src!=='object')return null;let any=false;
 FIELDS.forEach(k=>{const v=clean(src[k]);if(v){o[k]=v;any=true}});return any?o:null}

function fromCookie(){try{const m=document.cookie.match(new RegExp('(?:^|;\\s*)'+KEY+'=([^;]*)'));
 return m?pick(JSON.parse(decodeURIComponent(m[1]))):null}catch(e){return null}}

function fromStorage(){try{const raw=localStorage.getItem(KEY);if(!raw)return null;const d=JSON.parse(raw);
 const age=Date.now()-Number(d&&d.captured_at||0);if(!(age>=0&&age<DAYS*864e5))return null;
 return pick(d)}catch(e){return null}}

function writeCookie(rec){try{const secure=location.protocol==='https:'?'; Secure':'';
 document.cookie=KEY+'='+encodeURIComponent(JSON.stringify(rec))+'; Path=/; Max-Age='+(DAYS*86400)+'; SameSite=Lax'+secure}catch(e){}}

function writeStorage(rec){try{localStorage.setItem(KEY,JSON.stringify(rec))}catch(e){}}

/* the record in use: cookie first, then localStorage (and each copy is repaired from the other) */
function current(){
 const c=fromCookie(),s=fromStorage();
 if(c&&!s)writeStorage(Object.assign({},c,{captured_at:Date.now()}));
 if(s&&!c)writeCookie(s);
 return c||s||null}

function capture(){
 const p=new URLSearchParams(location.search);
 const hit={};let any=false;
 PARAMS.forEach(k=>{const v=clean(p.get(k));if(v){hit[k]=v;any=true}});
 if(!any)return;
 if(current())return;                       /* first-touch: keep the earlier record */
 const rec=Object.assign({},hit,{landing_page:clean(location.pathname+location.search),captured_at:Date.now()});
 writeCookie(rec);writeStorage(rec);
}

try{capture()}catch(e){}

window.JoynAttribution={
 /* { gclid?, utm_source?, …, landing_page? } with only the captured keys, or null */
 get(){try{return pick(current())}catch(e){return null}}
};
})();
