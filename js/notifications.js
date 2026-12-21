/* ============================================================================
   JOYN — NOTIFICATIONS (live mode). Web counterpart of the Joyn app's bell icon + "Notifications" screen.
   Reference (decompiled strings of the Android APK, NotificationsScreen): filter tabs "All Alerts (n)" · "Unread (n)" · "Low Stock (n)";
   actions "Mark all as read" and "Scan Low Stock" ("N new low stock alert(s) generated!"); per-card delete and copy ("Notification copied to clipboard");
   notification types LOW_STOCK_ALERT · PAYMENT_REMINDER · SYSTEM; relative times ("Just now", "5m ago", "2h ago", "3d ago");
   empty states "All Caught Up!" / "No notifications in this filter category.".
   Endpoints (all through JoynApi.request, same contract already used by Settings → Notifications):
     GET /notifications?limit=N  -> { notifications:[{id,title,body,type,isRead,createdAt}], unreadCount }
     PUT /notifications/:id/read · PUT /notifications/read-all · DELETE /notifications/:id · POST /notifications/check-low-stock
   Not on the web: POST /notifications/register-token (phone push token; browsers have no FCM token here).
   Pieces: JoynNotifications.bell(cls) is the header button (badge updates in place); render(path) is the page for #/notifications
   (and #/settings/notifications). The badge refreshes on load, every 60 s while the tab is visible, on return to the tab, and after every action.
   ========================================================================== */
(()=>{'use strict';
const A=window.JoynApp,Api=window.JoynApi,Live=window.JoynLive;if(!A||!A.LIVE||!Api||!Live)return;
const {esc,ic,emptyS,toast}=A,$$=(s,r=document)=>[...r.querySelectorAll(s)];
const N={list:[],unread:0,ok:false,err:null,loading:false};let F='all',ENTER=true,badge=0,lastPoll=0,timer=null;
const kind=n=>/stock/i.test(n.type||'')?'stock':/remind|payment/i.test(n.type||'')?'pay':'sys';
const KI={stock:['package','Low stock'],pay:['indian-rupee','Payment reminder'],sys:['info','System']};
const text=n=>String(n.body??n.message??'');
const ago=v=>{const t=new Date(v).getTime();if(!t)return'';const s=Math.max(0,(Date.now()-t)/1000);
 if(s<60)return'Just now';if(s<3600)return Math.floor(s/60)+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';if(s<604800)return Math.floor(s/86400)+'d ago';
 return new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})};
const msg=e=>(e&&e.message)||'Something went wrong. Please try again.';
const onPage=()=>/^#\/(settings\/)?notifications(\/|$)/.test(location.hash);
const rerender=()=>{const y=window.scrollY;A.route();window.scrollTo(0,y)};

/* ---------- header bell (badge updated in place, no re-render) ---------- */
const lab=n=>n>0?`Notifications, ${n} unread`:'Notifications';
const bell=cls=>`<button type="button" class="${cls||'ib'} nbell" data-go="/notifications" aria-label="${lab(badge)}" title="Notifications">${ic('bell')}<span class="nb"${badge>0?'':' hidden'} aria-hidden="true">${badge>9?'9+':badge}</span></button>`;
function paint(){$$('.nbell').forEach(b=>{b.setAttribute('aria-label',lab(badge));const s=b.querySelector('.nb');if(s){s.textContent=badge>9?'9+':badge;s.hidden=!(badge>0)}})}
function setBadge(n){n=Math.max(0,Number(n)||0);if(n!==badge){badge=n;paint()}}

/* ---------- data ---------- */
async function load(){if(N.loading)return;const my=Api.epoch();N.loading=true;N.err=null;
 try{const d=await Api.request('/notifications?limit=100');if(my!==Api.epoch())return;N.list=Array.isArray(d.notifications)?d.notifications:[];N.unread=Number(d.unreadCount)||0;N.ok=true;setBadge(N.unread)}
 catch(e){if(e&&e.kind==='stale'||my!==Api.epoch())return;N.err=e}
 finally{if(my===Api.epoch()){N.loading=false;if(onPage())rerender()}}}
async function poll(force){if(document.hidden||!Api.hasToken()||!Api.businessId())return;if(!force&&Date.now()-lastPoll<20000)return;lastPoll=Date.now();const my=Api.epoch();
 try{const d=await Api.request('/notifications?limit=1');if(my===Api.epoch()&&d&&d.unreadCount!=null)setBadge(d.unreadCount)}catch(e){}}
const sched=()=>{clearTimeout(timer);timer=setTimeout(()=>{poll(true);sched()},60000)};
Live.onReset(()=>{N.list=[];N.unread=0;N.ok=false;N.err=null;N.loading=false;F='all';ENTER=true;lastPoll=0;badge=0;paint();setTimeout(()=>poll(true),400)});
A.after.push(p=>{if(!/^\/(settings\/)?notifications/.test(p))ENTER=true;paint();poll(false)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll(true)});sched();setTimeout(()=>poll(true),1200);

async function act(fn,ok){try{const r=await fn();if(ok)toast(ok);await load();return r}catch(e){toast(msg(e),1)}}
const stockOk=()=>Live.has('accessInventory');

/* ---------- page ---------- */
function card(n){const k=kind(n),[i,l]=KI[k],un=!n.isRead,id=esc(n.id);
 return`<article class="card nt-c ${un?'unread':''}" data-ntk="${k}"><button type="button" class="nt-m" data-nt="open:${id}" aria-label="Open: ${esc(n.title||'Notification')}"><span class="nt-i nt-${k}">${ic(i)}</span><span class="nt-t"><b>${esc(n.title||'Notification')}${un?' <em class="nt-u">UNREAD</em>':''}</b><span class="nt-b">${esc(text(n))}</span><small class="mut">${esc(l)} · ${esc(ago(n.createdAt))}</small></span></button><span class="nt-a"><button type="button" class="ib sm" data-nt="copy:${id}" aria-label="Copy notification" title="Copy">${ic('copy')}</button><button type="button" class="ib sm" data-nt="del:${id}" aria-label="Delete notification" title="Delete">${ic('trash-2')}</button></span></article>`}
function render(path){const back=/^\/settings/.test(path||'')?'/settings':'/';
 if(ENTER){ENTER=false;load()}else if(!N.ok&&!N.loading&&!N.err)load();
 const all=N.list,ul=all.filter(n=>!n.isRead),st=all.filter(n=>kind(n)==='stock');
 const tabs=[['all',`All Alerts (${all.length})`],['unread',`Unread (${N.ok?N.unread:ul.length})`],['stock',`Low Stock (${st.length})`]];
 const L=F==='unread'?ul:F==='stock'?st:all;let inner;
 if(N.err&&!N.ok)inner=`<div class="card">${emptyS('triangle-alert','Could not load notifications',esc(msg(N.err)))}<p style="text-align:center"><button class="b dk" data-nt="retry">${ic('refresh-cw')}Try again</button></p></div>`;
 else if(!N.ok)inner='<div class="card sk" role="status" aria-busy="true"><span class="sr">Loading…</span><i></i><i></i><i></i><i></i></div>';
 else inner=L.length?`<div class="nt-l" role="list">${L.map(card).join('')}</div>`:`<div class="card">${all.length?emptyS('bell','No notifications in this filter category.','Try another tab.'):emptyS('check-check','All Caught Up!','Stock alerts and business messages appear here.')}</div>`;
 const acts=`<button class="b sm" data-nt="refresh"${N.loading?' disabled':''}>${ic('refresh-cw')}Refresh</button>${stockOk()?`<button class="b sm" data-nt="scan">${ic('package-search')}Scan Low Stock</button>`:''}${N.ok&&N.unread?`<button class="b sm dk" data-nt="readall">${ic('check-check')}Mark all as read</button>`:''}`;
 return`<div class="hd"><div class="st-ttl"><button class="ib sm st-back" data-go="${back}" aria-label="Back">${ic('arrow-left')}</button><h1 class="pt" style="margin:0">Notifications</h1></div><div class="st-acts">${acts}</div></div>
 <div class="seg nt-seg" role="tablist" aria-label="Filter notifications">${tabs.map(([k,l])=>`<button role="tab" aria-selected="${F===k}" data-nt="f:${k}">${esc(l)}</button>`).join('')}</div>${N.loading&&N.ok?'<div class="note" role="status">Refreshing…</div>':''}${inner}`}

/* ---------- actions ---------- */
const find=id=>N.list.find(n=>String(n.id)===String(id));
const GO={stock:'/inventory',pay:'/parties'};
const ACT={
 f:k=>{F=k;rerender()},retry:()=>{N.err=null;load();rerender()},refresh:()=>{load();rerender()},
 open:async id=>{const n=find(id);if(!n)return;if(!n.isRead){n.isRead=true;N.unread=Math.max(0,N.unread-1);setBadge(N.unread);Api.request('/notifications/'+encodeURIComponent(id)+'/read',{method:'PUT',body:{}}).then(()=>{},()=>{n.isRead=false;N.unread++;setBadge(N.unread);if(onPage())rerender()})}
  const to=GO[kind(n)];if(to&&Live.has(to==='/inventory'?'accessInventory':'accessPartyDetails'))A.go(to);else rerender()},
 copy:async id=>{const n=find(id);if(!n)return;const t=[n.title,text(n)].filter(Boolean).join('\n');
  try{await navigator.clipboard.writeText(t);toast('Notification copied to clipboard')}catch(e){const x=document.createElement('textarea');x.value=t;x.style.cssText='position:fixed;opacity:0';document.body.append(x);x.select();let ok=false;try{ok=document.execCommand('copy')}catch(_){}x.remove();toast(ok?'Notification copied to clipboard':'Could not copy',!ok)}},
 del:id=>act(()=>Api.request('/notifications/'+encodeURIComponent(id),{method:'DELETE'}),'Notification deleted'),
 readall:()=>act(()=>Api.request('/notifications/read-all',{method:'PUT',body:{}}),'All notifications marked as read'),
 scan:async()=>{try{const d=await Api.request('/notifications/check-low-stock',{method:'POST',body:{}});
   const n=['count','generated','created','newAlerts','alertsCreated','newNotifications'].map(k=>d&&d[k]).find(v=>typeof v==='number');
   toast(n>0?`${n} new low stock alert(s) generated!`:n===0?'Great! No new low stock alerts':(d&&d.message)||'Low stock scan complete');await load()}catch(e){toast(msg(e),1)}}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-nt]');if(!b||b.disabled)return;const[n,...r]=b.dataset.nt.split(':');if(ACT[n]){e.preventDefault();ACT[n](r.join(':'))}});
window.JoynNotifications={bell,render,count:()=>badge,refresh:()=>poll(true)};
})();
