/* ============================================================================
   JOYN — CHANGE DETECTION (refresh-based, NOT push). The backend has no WebSocket/SSE. It does expose GET /sync/pull?since=<ISO>,
   a read-only delta of items/parties/sales/purchases/payments/expenses changed since a timestamp (used by the Android app's sync).
   Every 30 s while the tab is visible, this asks for changes since the last server timestamp; if anything changed (e.g. made in the
   Android app) the open lists reload. One request in flight at a time; backs off on errors; stops for a business that forbids it.
   ========================================================================== */
(()=>{'use strict';
const Api=window.JoynApi,Live=window.JoynLive;if(!Api||!Live)return;
let since=null,busy=false,delay=30000,timer=null,dead=null;
let base=Date.now()-10000;   /* baseline = page load (minus a small skew margin): a change made BEFORE the first probe is still detected */
const sched=()=>{clearTimeout(timer);timer=setTimeout(()=>tick(true),delay)};
async function pull(reload){const my=Api.epoch(),biz=Api.businessId();
 const q=since||new Date(base).toISOString();
 const d=await Api.request('/sync/pull?since='+encodeURIComponent(q));
 if(my!==Api.epoch())return;
 const delta=(d&&d.delta)||{},n=Object.values(delta).reduce((a,x)=>a+(Array.isArray(x)?x.length:0),0);
 since=(d&&d.serverTimestamp)||q;
 if(reload&&n>0&&window.JoynLiveModules&&window.JoynLiveModules.refreshAll)window.JoynLiveModules.refreshAll()}
async function tick(reload){if(busy||document.hidden||!Api.hasToken()||!Api.businessId()||dead===Api.businessId()){sched();return}
 busy=true;try{await pull(reload);delay=30000}catch(e){if(e&&e.status===403)dead=Api.businessId();else delay=Math.min(delay*2,240000)}finally{busy=false;sched()}}
window.JoynSync={advance:async()=>{if(busy||!Api.businessId())return;busy=true;try{await pull(false)}catch(e){}finally{busy=false}},tick:()=>tick(true)};
Live.onReset(()=>{since=null;base=Date.now()-10000;dead=null;delay=30000});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick(true)});
sched();
})();
