/* ============================================================================
   JOYN — PAYMENTS MODULE (live mode). Replaces the basic table in live-modules.js with the Android-style Payment IN / OUT flow:
   hero summary, filters, day-grouped ledger, record-payment sheet (party picker, balance preview, payment modes), receipts.
   Backend contract (verified in api.joynonline.in/src/controllers/payments.controller.ts):
     GET  /payments  -> latest 200 rows {id,receiptNo,date,partyId,partyName,partyPhone,receivedAmount,paymentType,isPaymentOut,createdAt}
     POST /payments  -> {id,date,partyId,partyName,partyPhone,receivedAmount,paymentType,isPaymentOut}; server assigns receiptNo and
                        subtracts the amount from the party's balance. There is NO edit/delete route, and no notes/discount column,
                        so none is offered here. js/contract.js maps UI field names (amount/paymentMode/paymentDate) to these.
   All requests go through JoynApi.request (auth, x-business-id, epoch). Data lives in the shared JoynLiveModules cache (ST) so
   refresh-on-focus and the 30 s change detector keep working. Routes: #/payments, #/payments/in|out[/<partyId>], #/payments/view/<id>.
   ========================================================================== */
(()=>{'use strict';
const A=window.JoynApp,Api=window.JoynApi,Live=window.JoynLive,LM=window.JoynLiveModules;
if(!A||!A.LIVE||!Api||!Live||!LM||!LM.register||!LM.core)return;
const K=LM.core,{esc,ic,dlg,toast,go}=A,C=window.JOYN||{},CUR=C.CURRENCY||'₹';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const R=v=>K.R(v),num=K.num;
const paise=v=>Math.round((Number(v)||0)*100),fromPaise=p=>p/100;
const AVC=['#c8202b','#1c1917','#d97706','#2563eb','#16a34a','#7c3aed'];
const avc=s=>{let h=0;for(const c of String(s||'?'))h=(h*31+c.charCodeAt(0))>>>0;return AVC[h%AVC.length]};
const MAX_AMT=9999999999.99,PAGE=30,SERVER_CAP=200;
const DEFAULT_MODES=['Cash','UPI','Card','Bank Transfer','Cheque'];
const MODE_ICON={cash:'banknote',upi:'smartphone',card:'credit-card','bank transfer':'landmark',cheque:'file-check'};
const modeIcon=m=>MODE_ICON[String(m).toLowerCase()]||'wallet';
const canonMode=m=>{const s=String(m==null?'':m).trim();if(!s)return'Cash';const k=DEFAULT_MODES.find(d=>d.toLowerCase()===s.toLowerCase());return k||s};
/* ---------- date helpers (YYYY-MM-DD strings are treated as LOCAL calendar days; never via UTC) ---------- */
const pad=n=>String(n).padStart(2,'0'),ymdOf=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>ymdOf(new Date());
const parse=s=>{const m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?new Date(+m[1],+m[2]-1,+m[3]):null};
const fmtD=s=>{const d=parse(s);return d?d.toLocaleDateString(undefined,{day:'2-digit',month:'short',year:'numeric'}):'—'};
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ymdOf(d)};
const dayLabel=s=>{const t=today();if(s===t)return'Today';if(s===addDays(t,-1))return'Yesterday';const d=parse(s);return d?d.toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'Unknown date'};
const fmtTs=s=>{const d=new Date(s);return isNaN(d)?'':d.toLocaleString(undefined,{day:'2-digit',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'})};
/* ---------- amount in words (Indian numbering) ---------- */
const ONES=['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'],TENS=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
const below1000=n=>{let s='';if(n>=100){s+=ONES[Math.floor(n/100)]+' Hundred';n%=100;if(n)s+=' '}if(n>=20){s+=TENS[Math.floor(n/10)];if(n%10)s+='-'+ONES[n%10]}else if(n)s+=ONES[n];return s};
function intWords(n){if(n===0)return'Zero';const parts=[],cr=Math.floor(n/1e7);n%=1e7;const lk=Math.floor(n/1e5);n%=1e5;const th=Math.floor(n/1e3);n%=1e3;
 if(cr)parts.push(below1000(cr)+' Crore');if(lk)parts.push(below1000(lk)+' Lakh');if(th)parts.push(below1000(th)+' Thousand');if(n)parts.push(below1000(n));return parts.join(' ')}
function inWords(v){const p=paise(v);if(!(p>0))return'';const r=Math.floor(p/100),ps=p%100;return`${intWords(r)} Rupee${r===1?'':'s'}${ps?` and ${intWords(ps)} Paise`:''} Only`}
/* ---------- per-business local preferences (custom payment types, last used mode). Preferences only — never payment data. ---------- */
const bk=k=>'joyn:py:'+k+':'+(Api.businessId()||'');
const lsGet=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(bk(k)));return v==null?d:v}catch(e){return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(bk(k),JSON.stringify(v))}catch(e){}};
const customModes=()=>{const a=lsGet('modes',[]);return Array.isArray(a)?a.filter(x=>typeof x==='string'&&x.trim()&&x.length<=30).slice(0,12):[]};
/* ---------- state ---------- */
const UI0=()=>({dir:'all',q:'',mode:'',sort:'new',preset:'all',from:'',to:'',shown:PAGE});
let UI=UI0(),F=null,DLG=null,PENDING=null,spinning=false;
let MEMO={src:null,key:'',out:null};
const st=k=>K.ST[k]||(K.ST[k]={rows:null,raw:null,err:null,loading:false,at:0});
const mounted=()=>!!$('#py-root')&&/^#\/payments(\/|$)/.test(location.hash);
Live.onReset(()=>{UI=UI0();MEMO={src:null,key:'',out:null};PENDING=null;F=null;$$('dialog.py-dlg').forEach(d=>{try{d.close()}catch(e){}})});
function load(k,force){const s=st(k);if(s.loading||(!force&&(s.rows||s.err)))return Promise.resolve();const my=Api.epoch();
 const p=K.fetchK(k).then(()=>{if(my===Api.epoch()){paint();if(F)fpaint();if(DLG&&DLG.pvOpen)ppaint()}});paint();return p}
/* ---------- model ---------- */
const partyOf=id=>id?K.rows('parties').find(p=>String(p.id)===String(id)):null;
function nPay(r){const a=num(r.amount!=null?r.amount:r.receivedAmount),pt=partyOf(r.partyId);
 return{id:String(r.id),no:r.receiptNo!=null&&r.receiptNo!==''?Number(r.receiptNo):null,date:String(r.paymentDate||r.date||'').slice(0,10),partyId:r.partyId||'',
  party:String(r.partyName||'').trim()||(pt&&pt.name)||'Party',phone:String(r.partyPhone||(pt&&pt.contactNumber)||''),amt:a==null?0:a,
  out:Number(r.isPaymentOut)===1||r.isPaymentOut===true,mode:canonMode(r.paymentMode||r.paymentType),created:r.createdAt||''}}
const all=()=>{const s=st('payments');if(!s.rows)return[];if(MEMO.srcAll!==s.rows){MEMO.srcAll=s.rows;MEMO.norm=s.rows.map(nPay);MEMO.key=''}return MEMO.norm};
const inRange=(d,f,t)=>(!f||d>=f)&&(!t||d<=t);
function periodRange(){const t=today(),d=parse(t);switch(UI.preset){
 case'today':return[t,t];case'7d':return[addDays(t,-6),t];case'month':return[ymdOf(new Date(d.getFullYear(),d.getMonth(),1)),t];
 case'lmonth':return[ymdOf(new Date(d.getFullYear(),d.getMonth()-1,1)),ymdOf(new Date(d.getFullYear(),d.getMonth(),0))];
 case'custom':return[UI.from,UI.to];default:return['','']}}
const PERIOD={all:'All time',today:'Today','7d':'Last 7 days',month:'This month',lmonth:'Last month',custom:'Custom range'};
function view(){const src=all(),key=JSON.stringify([UI.dir,UI.q,UI.mode,UI.sort,UI.preset,UI.from,UI.to,today()]);
 if(MEMO.view&&MEMO.key===key&&MEMO.vsrc===src)return MEMO.view;
 const[f,t]=periodRange(),q=UI.q.trim().toLowerCase(),qd=q.replace(/\D/g,'');
 let rows=src.filter(p=>(UI.dir==='all'||(UI.dir==='out')===p.out)&&(!UI.mode||p.mode===UI.mode)&&inRange(p.date,f,t)&&(!q||
  p.party.toLowerCase().includes(q)||p.mode.toLowerCase().includes(q)||(p.no!=null&&('#'+p.no).includes(q.replace(/^#?/,'#')))||(qd&&(p.phone.replace(/\D/g,'').includes(qd)||String(p.amt).includes(qd)))));
 const by={new:(a,b)=>b.date.localeCompare(a.date)||(b.no||0)-(a.no||0),old:(a,b)=>a.date.localeCompare(b.date)||(a.no||0)-(b.no||0),hi:(a,b)=>b.amt-a.amt,lo:(a,b)=>a.amt-b.amt,name:(a,b)=>a.party.localeCompare(b.party)};
 rows=rows.slice().sort(by[UI.sort]||by.new);
 let inP=0,outP=0;rows.forEach(p=>{p.out?outP+=paise(p.amt):inP+=paise(p.amt)});
 const modes={};rows.forEach(p=>{const m=modes[p.mode]||(modes[p.mode]={mode:p.mode,i:0,o:0,n:0});p.out?m.o+=paise(p.amt):m.i+=paise(p.amt);m.n++});
 MEMO.key=key;MEMO.vsrc=src;return MEMO.view={rows,inP,outP,net:inP-outP,modes:Object.values(modes).sort((a,b)=>(b.i+b.o)-(a.i+a.o))}}
const filtersOn=()=>UI.dir!=='all'||UI.q||UI.mode||UI.preset!=='all';
/* ---------- party balance (server semantics: opening_balance>0 = outstanding, <0 = advance; payments subtract) ---------- */
const isSup=p=>/supp|vend/i.test(p.partyType||'');
function bal(p,bv){const b=r2(bv!=null?bv:(num(p.currentBalance)||0)),pay=p.balanceType==='Payable';
 if(Math.abs(b)<0.005)return{k:'none',label:'Settled',amt:0,cls:''};
 if(b>0)return pay?{k:'pay',label:'To pay',amt:b,cls:'pay'}:{k:'recv',label:'To receive',amt:b,cls:'recv'};
 return{k:'adv',label:pay?'Advance paid':'Advance received',amt:-b,cls:'adv'}}
const r2=K.r2;
const partiesFor=out=>K.rows('parties').filter(p=>out?isSup(p):!isSup(p));
const allowed=out=>Live.has(out?'accessPurchase':'accessSales');
/* ---------- page ---------- */
function parseRoute(path){const s=path.split('?')[0].split('/').filter(Boolean);PENDING=null;
 if(s[1]==='in'||s[1]==='out')PENDING={t:'new',dir:s[1],party:s[2]||''};else if(s[1]==='view'&&s[2])PENDING={t:'view',id:s[2]}}
function render(path){parseRoute(path);load('payments');load('parties');K.setCurk(['payments','parties']);
 const inOk=allowed(false),outOk=allowed(true),noIn=inOk?'':'disabled title="You do not have Payment IN access"',noOut=outOk?'':'disabled title="You do not have Payment OUT access"';
 return`<div class="py-wrap" id="py-root"><header class="py-head"><button type="button" class="py-back" data-go="/" aria-label="Back to dashboard">${ic('arrow-left')}</button><div class="py-tt"><h1>Payments</h1><p class="py-hsub" id="py-sub" aria-live="polite"></p></div>
 <div class="py-hb"><button type="button" class="py-ib" data-py="refresh" id="py-rf" aria-label="Refresh payments" title="Refresh">${ic('refresh-cw')}</button><button type="button" class="b grn py-hnew" data-py="new:in" ${noIn}>${ic('arrow-down-left')}Take Payment</button><button type="button" class="b red py-hnew" data-py="new:out" ${noOut}>${ic('arrow-up-right')}Make Payment</button></div></header>
 <div class="py-stats" id="py-tiles" aria-live="polite"></div>
 <section class="card py-filters" id="py-filters" aria-label="Filters"></section>
 <div class="py-grid"><div class="py-main"><div id="py-list"></div></div><aside class="py-aside" id="py-aside" aria-label="Summary"></aside></div>
 <div class="py-bar noprint"><button type="button" class="b grn" data-py="new:in" ${noIn}>${ic('arrow-down-left')}Take Payment</button><button type="button" class="b red" data-py="new:out" ${noOut}>${ic('arrow-up-right')}Make Payment</button></div></div>`}
function tilesHtml(v){const ok=st('payments').rows,nIn=v.rows.filter(p=>!p.out).length,nOut=v.rows.length-nIn,pl=n=>`${n} payment${n===1?'':'s'}`,
 tile=(c,i,l,val,sub)=>`<div class="py-s ${c}"><span class="py-si">${ic(i)}</span><div class="py-sb"><small>${l}</small><b>${val}</b><i>${sub}</i></div></div>`;
 return tile('in','arrow-down-left','Received',ok?R(fromPaise(v.inP)):'—',ok?pl(nIn):'')+tile('out','arrow-up-right','Paid out',ok?R(fromPaise(v.outP)):'—',ok?pl(nOut):'')
  +tile('net '+(ok?(v.net>0?'pos':v.net<0?'neg':''):''),'scale','Net cash flow',ok?(v.net>0?'+':v.net<0?'−':'')+R(fromPaise(Math.abs(v.net))):'—',ok?(v.net>0?'more received than paid':v.net<0?'more paid than received':'balanced'):'')
  +tile('cnt','receipt-text','Payments',ok?v.rows.length:'—',ok?(filtersOn()?'matching your filters':'all recorded'):'')}
function subText(v){const s=st('payments');if(s.err)return'Could not load payments';if(!s.rows)return'Loading…';const n=v.rows.length;return`${n} payment${n===1?'':'s'} · ${UI.preset==='custom'?(UI.from||UI.to?`${UI.from?fmtD(UI.from):'start'} – ${UI.to?fmtD(UI.to):'today'}`:PERIOD.custom):PERIOD[UI.preset]}${UI.dir!=='all'?' · '+(UI.dir==='in'?'Payment IN':'Payment OUT'):''}`}
function filtersHtml(){const modes=[...new Set([...all().map(p=>p.mode)])].sort(),sel=(v,l)=>`<option value="${esc(v)}" ${UI.mode===v?'selected':''}>${esc(l)}</option>`;
 const seg=(k,l,i)=>`<button type="button" data-py="dir:${k}" data-dir="${k}" aria-pressed="${UI.dir===k}">${i?ic(i):''}${l}</button>`,chip=(k,l)=>`<button type="button" class="py-chip" data-py="preset:${k}" aria-pressed="${UI.preset===k}">${l}</button>`;
 return`<div class="py-fr"><div class="py-seg" role="group" aria-label="Direction">${seg('all','All')}${seg('in','IN','arrow-down-left')}${seg('out','OUT','arrow-up-right')}</div>
 <div class="py-search">${ic('search')}<input type="search" class="inp" data-pyf="q" placeholder="Search party, receipt no., mode, amount" aria-label="Search payments" value="${esc(UI.q)}" maxlength="80" autocomplete="off"></div><button type="button" class="b sm py-fclear" data-py="clear" ${filtersOn()?'':'hidden'}>Clear filters</button></div>
 <div class="py-chips" role="group" aria-label="Date range"><span class="py-cl">${ic('calendar')}Period</span>${chip('all','All time')}${chip('today','Today')}${chip('7d','7 days')}${chip('month','This month')}${chip('lmonth','Last month')}${chip('custom','Custom')}</div>
 <div class="py-adv"><label>Payment mode<select class="inp" data-pyf="mode" aria-label="Payment mode"><option value="">All Payment Modes</option>${modes.map(m=>sel(m,m)).join('')}</select></label>
 <label>Sort by<select class="inp" data-pyf="sort" aria-label="Sort payments">${[['new','Date (newest first)'],['old','Date (oldest first)'],['hi','Amount (high to low)'],['lo','Amount (low to high)'],['name','Party name (A–Z)']].map(([v,l])=>`<option value="${v}" ${UI.sort===v?'selected':''}>${l}</option>`).join('')}</select></label>
 ${UI.preset==='custom'?`<label>From<input type="date" class="inp" data-pyf="from" value="${esc(UI.from)}" max="${esc(UI.to||today())}" aria-label="From date"></label><label>To<input type="date" class="inp" data-pyf="to" value="${esc(UI.to)}" min="${esc(UI.from)}" max="${today()}" aria-label="To date"></label>`:''}</div>`}
function rowHtml(p,showDate){const label=`${p.out?'Payment out':'Payment in'}, ${p.party}, ${R(p.amt)}, ${fmtD(p.date)}`;
 return`<li><button type="button" class="py-row ${p.out?'out':'in'}" data-py="view:${esc(p.id)}" aria-label="${esc(label)}"><span class="py-ico ${p.out?'out':'in'}" aria-hidden="true">${ic(p.out?'arrow-up-right':'arrow-down-left')}</span>
 <span class="py-m"><b>${esc(p.party)}</b><small>${p.no!=null?`<span>Receipt #${esc(p.no)}</span>`:''}${showDate?`${p.no!=null?'<i>•</i>':''}<span>${esc(fmtD(p.date))}</span>`:''}<span class="py-mt">${p.no!=null||showDate?'<i>•</i>':''}<span>${esc(p.mode)}</span></span></small></span>
 <span class="py-md"><span class="py-mchip">${ic(modeIcon(p.mode))}${esc(p.mode)}</span></span>
 <span class="py-a"><b class="${p.out?'out':'in'}">${p.out?'−':'+'}${R(p.amt)}</b><small class="py-pill ${p.out?'out':'in'}">${p.out?'Paid out':'Received'}</small></span><span class="py-cv" aria-hidden="true">${ic('chevron-right')}</span></button></li>`}
function listHtml(v){const s=st('payments');
 if(s.err)return K.errBox('payments');
 if(!s.rows)return K.loadingBox;
 if(!all().length)return`<div class="card py-empty">${ic('wallet')}<b>No payments yet</b><p>Record money received from a customer or paid to a supplier. It will show up here with a receipt number.</p><div class="py-acts"><button class="b grn" data-py="new:in" ${allowed(false)?'':'disabled'}>${ic('arrow-down-left')}Take Payment</button><button class="b red" data-py="new:out" ${allowed(true)?'':'disabled'}>${ic('arrow-up-right')}Make Payment</button></div></div>`;
 if(!v.rows.length)return`<div class="card py-empty">${ic('search-x')}<b>No matching payments</b><p>Nothing matches the current filters.</p><div class="py-acts"><button class="b dk" data-py="clear">Clear filters</button></div></div>`;
 const grouped=UI.sort==='new'||UI.sort==='old',shown=v.rows.slice(0,UI.shown);let out='';
 if(grouped){const g=new Map();shown.forEach(p=>{if(!g.has(p.date))g.set(p.date,[]);g.get(p.date).push(p)});
  g.forEach((arr,d)=>{let i=0,o=0;arr.forEach(p=>p.out?o+=paise(p.amt):i+=paise(p.amt));
   out+=`<section class="py-day"><h3 class="py-dh"><span>${esc(dayLabel(d))}</span><small class="py-dt2">${i?`<em class="in">+${R(fromPaise(i))}</em>`:''}${o?`<em class="out">−${R(fromPaise(o))}</em>`:''}</small></h3><ul class="py-rows">${arr.map(p=>rowHtml(p,false)).join('')}</ul></section>`})}
 else out=`<section class="py-day"><ul class="py-rows">${shown.map(p=>rowHtml(p,true)).join('')}</ul></section>`;
 if(v.rows.length>shown.length)out+=`<div class="py-more"><button class="b" data-py="more">Show ${Math.min(PAGE,v.rows.length-shown.length)} more <span class="mut">(${shown.length} of ${v.rows.length})</span></button></div>`;
 if(s.rows.length>=SERVER_CAP)out+=`<p class="py-cap">${ic('info')} The server returns only the latest ${SERVER_CAP} payments, so older ones and the totals above cover just these.</p>`;
 return out}
function asideHtml(v){const s=st('payments'),ps=st('parties');let h='';
 if(s.rows&&v.modes.length){const tot=Math.max(1,...v.modes.map(m=>m.i+m.o));
  h+=`<section class="card"><h2 class="py-sumh">${ic('pie-chart')}By payment mode</h2>${v.modes.map(m=>`<div class="py-mode"><div><span>${ic(modeIcon(m.mode))}${esc(m.mode)}</span><b>${R(fromPaise(m.i+m.o))}</b></div>
  <div class="py-bar2" role="img" aria-label="${esc(m.mode)}: received ${R(fromPaise(m.i))}, paid ${R(fromPaise(m.o))}"><i class="in" style="width:${(m.i/tot*100).toFixed(1)}%"></i><i class="out" style="width:${(m.o/tot*100).toFixed(1)}%"></i></div>
  <small>${m.i?`In ${R(fromPaise(m.i))}`:''}${m.i&&m.o?' · ':''}${m.o?`Out ${R(fromPaise(m.o))}`:''} · ${m.n} payment${m.n===1?'':'s'}</small></div>`).join('')}</section>`}
 if(ps.rows){const cust=partiesFor(false).filter(p=>bal(p).k==='recv'),sup=partiesFor(true).filter(p=>bal(p).k==='pay'),
  sc=cust.reduce((a,p)=>a+paise(bal(p).amt),0),ss=sup.reduce((a,p)=>a+paise(bal(p).amt),0);
  h+=`<section class="card"><h2 class="py-sumh">${ic('hourglass')}Outstanding balances</h2>
  <button type="button" class="py-pend in" data-py="new:in" ${allowed(false)?'':'disabled'}><span class="py-ico sm in">${ic('arrow-down-left')}</span><div><small>To collect · ${cust.length} customer${cust.length===1?'':'s'}</small><b>${R(fromPaise(sc))}</b></div>${ic('chevron-right')}</button>
  <button type="button" class="py-pend out" data-py="new:out" ${allowed(true)?'':'disabled'}><span class="py-ico sm out">${ic('arrow-up-right')}</span><div><small>To pay · ${sup.length} supplier${sup.length===1?'':'s'}</small><b>${R(fromPaise(ss))}</b></div>${ic('chevron-right')}</button></section>`}
 return h}
function paint(){if(!mounted())return;const v=view();
 const set=(id,h)=>{const e=$(id);if(e)e.innerHTML=h};
 set('#py-tiles',tilesHtml(v));const sb=$('#py-sub');if(sb)sb.textContent=subText(v);
 if(!$('#py-filters').dataset.on||$('#py-filters').dataset.n!==String(all().length)){set('#py-filters',filtersHtml());$('#py-filters').dataset.on='1';$('#py-filters').dataset.n=String(all().length)}
 set('#py-list',listHtml(v));set('#py-aside',asideHtml(v));A.icons();pendingOpen()}
function fpaintFilters(){const a=document.activeElement,id=a&&a.dataset&&(a.dataset.py||a.dataset.pyf);const e=$('#py-filters');if(!e)return;e.innerHTML=filtersHtml();A.icons();
 if(id){const n=$(`[data-py="${CSS.escape(a.dataset.py||'')}"]`,e)||$(`[data-pyf="${CSS.escape(a.dataset.pyf||'')}"]`,e);if(n&&n.type!=='search')n.focus()}}
function relist(){UI.shown=PAGE;const v=view();const cb=$('.py-fclear');if(cb)cb.hidden=!filtersOn();$('#py-tiles').innerHTML=tilesHtml(v);$('#py-sub').textContent=subText(v);$('#py-list').innerHTML=listHtml(v);$('#py-aside').innerHTML=asideHtml(v);A.icons()}
/* deep links (#/payments/in/<party>, #/payments/view/<id>) open their sheet once the data they need is present, then the URL is tidied */
function pendingOpen(){if(!PENDING||!mounted())return;const p=PENDING;
 if(p.t==='new'){if(!st('parties').rows&&!st('parties').err)return;PENDING=null;history.replaceState(null,'','#/payments');openForm(p.dir,p.party)}
 else if(p.t==='view'){const s=st('payments');if(!s.rows&&!s.err)return;PENDING=null;history.replaceState(null,'','#/payments');const x=all().find(r=>r.id===p.id);x?openReceipt(x):toast('That payment is not in the latest list.',1)}}
A.after.push(path=>{if(/^\/payments(\/|$)/.test(path)){paint()}});
/* ---------- record-payment sheet ---------- */
const newF=(dir,partyId)=>({dir,partyId:partyId||'',amt:'',date:today(),mode:(lsGet('last','Cash')||'Cash'),busy:false,err:''});
function openForm(dir,partyId){if(DLG&&DLG.isConnected){try{DLG.close()}catch(e){}}
 if(!allowed(dir==='out')){const o=dir==='out';if(allowed(!o))dir=o?'in':'out';else{toast(`You do not have Payment ${dir.toUpperCase()} access.`,1);return}}
 load('parties');F=newF(dir,partyId);if(F.partyId&&!partyOf(F.partyId)&&st('parties').rows)F.partyId='';
 const d=dlg(`<form class="py-form" novalidate aria-labelledby="py-ft"><span class="py-grab"></span>
 <div class="py-fv" id="py-fv"><header class="py-fh"><span class="py-hi" id="py-hi" aria-hidden="true"></span><h2 id="py-ft"></h2><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header>
 <div class="py-body">
  <div class="py-dir" role="radiogroup" aria-label="Payment direction"><button type="button" role="radio" data-py="f-dir:in" data-dir="in">${ic('arrow-down-left')}Payment IN</button><button type="button" role="radio" data-py="f-dir:out" data-dir="out">${ic('arrow-up-right')}Payment OUT</button></div>
  <div class="py-f"><span class="py-lb req" id="py-pl"></span><div id="py-pf"></div></div>
  <div class="py-f"><label class="req" for="py-amt">Amount</label><div class="py-amtbox" id="py-ab"><span aria-hidden="true">${esc(CUR)}</span><input id="py-amt" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-describedby="py-words" maxlength="15"></div><div class="py-words" id="py-words" aria-live="polite"></div><div class="py-qa" id="py-qa"></div></div>
  <div class="py-two"><div class="py-f"><label class="req" for="py-date">Date</label><input type="date" class="inp" id="py-date" max="${today()}" value="${esc(F.date)}"><div class="py-dq" id="py-dq"></div></div><div class="py-f"><span class="py-lb">Receipt no.</span><div class="py-rcno" id="py-rcno"></div></div></div>
  <div class="py-f"><span class="py-lb">Payment mode</span><div class="py-modes" id="py-modes" role="group" aria-label="Payment mode"></div></div>
  <div class="py-after" id="py-after" aria-live="polite"></div><div class="py-warn" id="py-warn" hidden role="status"></div>
  <p class="py-note">${ic('lock')}<span>Saved payments update the party balance and can’t be edited or deleted.</span></p>
  <p class="py-err" id="py-err" role="alert"></p></div>
 <div class="py-foot"><button type="button" class="b" data-x>Cancel</button><button type="submit" class="b main" id="py-save"></button></div></div>
 <div class="py-pv" id="py-pv" hidden><header class="py-fh"><button type="button" class="ib sm" data-py="f-back" aria-label="Back to payment form">${ic('arrow-left')}</button><h2 id="py-pvt">Select party</h2><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header>
  <div class="py-pvs"><div class="py-search">${ic('search')}<input type="search" class="inp" id="py-pq" placeholder="Search name or phone" aria-label="Search parties" autocomplete="off" maxlength="60"></div></div><div class="py-pvl" id="py-pvl" role="listbox" aria-label="Parties"></div></div></form>`,'py-dlg');
 DLG=d;d.pvOpen=false;d.addEventListener('close',()=>{if(DLG===d){DLG=null;F=null}});
 const f=$('form',d);f.addEventListener('submit',e=>{e.preventDefault();save()});
 $('#py-amt',d).addEventListener('input',e=>{const t=e.target,c=cleanAmt(t.value);if(c!==t.value)t.value=c;F.amt=c;F.err='';fpaint()});
 $('#py-date',d).addEventListener('change',e=>{F.date=e.target.value;F.err='';fpaint()});
 $('#py-pq',d).addEventListener('input',()=>ppaint());
 d.addEventListener('keydown',e=>{if(e.key==='Escape'&&d.pvOpen){e.preventDefault();e.stopPropagation();closePicker()}});
 fpaint();setTimeout(()=>{const t=F&&!F.partyId?$('#py-pf button',d):$('#py-amt',d);t&&t.focus()},40)}
function cleanAmt(v){let s=String(v).replace(/[^\d.]/g,'');   /* commas are thousands separators (5,000) and are simply dropped; ₹ and spaces too */
 const i=s.indexOf('.');if(i>=0)s=s.slice(0,i+1)+s.slice(i+1).replace(/\./g,'').slice(0,2);return s.replace(/^0+(?=\d)/,'')}
const amtVal=()=>F&&F.amt!==''&&F.amt!=='.'?Number(F.amt):0;
function check(){if(!F)return'';const p=partyOf(F.partyId);
 if(!F.partyId||!p)return{f:'#py-pf button',m:F&&F.dir==='out'?'Select the supplier you paid.':'Select the customer who paid you.'};
 const a=amtVal();if(!(a>0))return{f:'#py-amt',m:'Enter an amount above 0.'};if(a>MAX_AMT)return{f:'#py-amt',m:`Amount cannot exceed ${R(MAX_AMT)}.`};
 if(!/^\d{4}-\d{2}-\d{2}$/.test(F.date)||!parse(F.date))return{f:'#py-date',m:'Choose a valid date.'};
 if(F.date>today())return{f:'#py-date',m:'The date cannot be in the future.'};
 if(!F.mode||F.mode.length>30)return{f:'',m:'Choose a payment mode.'};
 if(p.name&&p.name.length>150)return{f:'',m:'This party’s name is too long to record.'};return null}
function fpaint(){const d=DLG;if(!d||!F)return;const out=F.dir==='out';{const q=partyOf(F.partyId);if(q&&isSup(q)!==out)F.partyId=''}const p=partyOf(F.partyId),a=amtVal(),b=p?bal(p):null;
 $('#py-ft',d).textContent=out?'Make Payment (OUT)':'Take Payment (IN)';d.dataset.dir=out?'out':'in';{const hi=$('#py-hi',d);if(hi)hi.innerHTML=ic(out?'arrow-up-right':'arrow-down-left')}$('#py-pl',d).textContent=out?'Paid to (supplier)':'Received from (customer)';
 $$('.py-dir button',d).forEach(x=>{const o=x.dataset.dir==='out';x.setAttribute('aria-checked',String(o===out));x.disabled=!allowed(o);x.title=x.disabled?`You do not have Payment ${o?'OUT':'IN'} access`:''});
 $('#py-ab',d).dataset.dir=out?'out':'in';
 $('#py-pf',d).innerHTML=`<button type="button" class="py-pick" data-py="f-party" aria-haspopup="listbox" aria-labelledby="py-pl">${p?`<span class="py-av" style="background:${avc(p.name)}">${esc((p.name||'?').trim().charAt(0).toUpperCase())}</span><span class="py-m"><b>${esc(p.name)}</b><small>${esc(p.contactNumber||'No phone number')}${b&&b.k!=='none'?` <i>•</i> ${esc(b.label)} ${R(b.amt)}`:''}</small></span>`:`<span class="py-m"><span class="ph">${st('parties').err?'Could not load parties — tap to retry':!st('parties').rows?'Loading parties…':out?'Select supplier':'Select customer'}</span></span>`}${ic('chevron-right')}</button>`;
 const full=b&&((!out&&b.k==='recv')||(out&&b.k==='pay'))?b.amt:0;
 $('#py-qa',d).innerHTML=(full?`<button type="button" class="py-chip full" data-py="f-full">${ic('zap')}Full balance ${R(full)}</button>`:'')+[500,1000,5000].map(n=>`<button type="button" class="py-chip q" data-py="f-add:${n}" aria-label="Add ${n} rupees">+${esc(CUR)}${n.toLocaleString('en-IN')}</button>`).join('')+(a>0?`<button type="button" class="py-chip q clr" data-py="f-clr" aria-label="Clear amount">${ic('x')}Clear</button>`:'');
 $('#py-words',d).textContent=a>0&&a<=MAX_AMT?inWords(a):'';{const dq=$('#py-dq',d);if(dq)dq.innerHTML=[['Today',today()],['Yesterday',addDays(today(),-1)]].map(([l,v])=>`<button type="button" class="py-chip q" data-py="f-date:${v}" aria-pressed="${F.date===v}">${l}</button>`).join('')}
 const nos=all().map(x=>x.no).filter(x=>x!=null),next=st('payments').rows?(nos.length?Math.max(...nos):500)+1:null;
 $('#py-rcno',d).innerHTML=next!=null?`#${next}`:'—';
 const cm=customModes(),modes=[...DEFAULT_MODES,...cm.filter(m=>!DEFAULT_MODES.some(x=>x.toLowerCase()===m.toLowerCase()))];if(F.mode&&!modes.some(m=>m.toLowerCase()===F.mode.toLowerCase()))modes.push(F.mode);
 $('#py-modes',d).innerHTML=modes.map(m=>{const cu=cm.includes(m);return`<span class="py-mbw"><button type="button" class="py-mb" data-py="f-mode:${esc(m)}" aria-pressed="${m.toLowerCase()===F.mode.toLowerCase()}">${ic(modeIcon(m))}${esc(m)}</button>${cu?`<button type="button" class="py-mx" data-py="f-rmtype:${esc(m)}" aria-label="Remove payment type ${esc(m)}">${ic('x')}</button>`:''}</span>`}).join('')+`<button type="button" class="py-mb add" data-py="f-addtype">${ic('plus')}Add type</button>`;
 const af=$('#py-after',d),wr=$('#py-warn',d);
 if(p){const nb=bal(p,(num(p.currentBalance)||0)-a),cls=nb.k==='recv'?'due':nb.k==='pay'?'due':nb.k==='adv'?'adv':'ok';
  af.className='py-after '+(nb.k==='none'?'ok':cls);af.innerHTML=`${ic(nb.k==='none'?'circle-check':nb.k==='adv'?'info':'clock')}<div><small>Balance after this payment</small><b>${nb.k==='none'?'Settled':`${esc(nb.label)} ${R(nb.amt)}`}</b></div>`;
  const over=(!out&&b.k==='recv'&&a>b.amt+0.005)||(out&&b.k==='pay'&&a>b.amt+0.005);
  if(a>0&&over){wr.hidden=false;wr.textContent=`This is ${R(r2(a-b.amt))} more than the ${R(b.amt)} outstanding. The extra will be kept as an advance on ${p.name}’s account.`}
  else if(a>0&&!over&&b.k!=='recv'&&b.k!=='pay'&&b.k!=='none'){wr.hidden=false;wr.textContent=`${p.name} currently has an advance balance, so this adds to it.`}
  else if(a>0&&b.k==='none'){wr.hidden=false;wr.textContent=`${p.name} has no outstanding balance. This payment will be recorded as an advance.`}
  else wr.hidden=true}
 else{af.className='py-after';af.innerHTML=`${ic('info')}<div><small>Balance after this payment</small><b>Select a party</b></div>`;wr.hidden=true}
 const sv=$('#py-save',d);sv.disabled=F.busy;sv.className='b main '+(out?'red':'grn');
 sv.innerHTML=F.busy?`${ic('loader-circle')}Saving…`:`${ic('check')}${a>0&&a<=MAX_AMT?`Save ${R(a)}<span class="py-sl">&nbsp;${out?'paid':'received'}</span>`:'Save payment'}`;
 $('#py-err',d).textContent=F.err||'';$('#py-ab',d).removeAttribute('aria-invalid');A.icons()}
/* party picker (a second view inside the same sheet) */
function openPicker(){const d=DLG;if(!d||!F)return;if(st('parties').err||(!st('parties').rows&&!st('parties').loading)){st('parties').err=null;load('parties',true)}
 d.pvOpen=true;$('#py-fv',d).hidden=true;$('#py-pv',d).hidden=false;$('#py-pvt',d).textContent=F.dir==='out'?'Select supplier':'Select customer';$('#py-pq',d).value='';ppaint();setTimeout(()=>$('#py-pq',d).focus(),30)}
function closePicker(){const d=DLG;if(!d)return;d.pvOpen=false;$('#py-pv',d).hidden=true;$('#py-fv',d).hidden=false;fpaint();setTimeout(()=>{const t=$('#py-pf button',d);t&&t.focus()},30)}
function ppaint(){const d=DLG;if(!d||!F||!d.pvOpen)return;const box=$('#py-pvl',d),s=st('parties');
 if(s.err){box.innerHTML=`<div class="py-pvn">Could not load parties.<br>${esc(K.apiMsg(s.err))}<br><button type="button" class="b dk" style="margin-top:12px" data-py="f-retry">${ic('refresh-cw')}Try again</button></div>`;A.icons();return}
 if(!s.rows){box.innerHTML='<div class="py-pvn">Loading parties…</div>';return}
 const out=F.dir==='out',q=$('#py-pq',d).value.trim().toLowerCase(),qd=q.replace(/\D/g,'');
 const list=partiesFor(out).filter(p=>!q||String(p.name||'').toLowerCase().includes(q)||(qd&&String(p.contactNumber||'').replace(/\D/g,'').includes(qd)))
  .sort((a,b)=>{const ra=bal(a),rb=bal(b),oa=ra.k===(out?'pay':'recv')?ra.amt:-1,ob=rb.k===(out?'pay':'recv')?rb.amt:-1;return ob-oa||String(a.name).localeCompare(String(b.name))});
 if(!list.length){box.innerHTML=`<div class="py-pvn">${partiesFor(out).length?'No party matches your search.':`You have no ${out?'suppliers':'customers'} yet.<br><button type="button" class="b" style="margin-top:12px" data-py="f-addparty">${ic('plus')}Add a party</button>`}</div>`;A.icons();return}
 box.innerHTML=list.slice(0,150).map(p=>{const b=bal(p);return`<button type="button" class="py-po" role="option" aria-selected="${String(p.id)===String(F.partyId)}" data-py="f-pick:${esc(p.id)}"><span class="py-av" style="background:${avc(p.name)}">${esc((p.name||'?').trim().charAt(0).toUpperCase())}</span><span class="py-m"><b>${esc(p.name)}</b><small>${esc(p.contactNumber||'No phone number')}</small></span><span class="py-pb ${b.cls}">${b.k==='none'?'<small>Settled</small>':`<b>${R(b.amt)}</b><small>${esc(b.label)}</small>`}</span></button>`}).join('')+(list.length>150?'<div class="py-pvn">Showing the first 150. Type to narrow the list.</div>':'');A.icons()}
function addTypeDialog(){const d=dlg(`<form class="py-form" novalidate><div class="py-fh"><h2>New payment type</h2><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></div><div class="py-body"><div class="py-f"><label class="req" for="py-nt">Name</label><input class="inp" id="py-nt" maxlength="30" autocomplete="off" placeholder="e.g. Wallet, Cheque (HDFC)"></div><p class="py-note">${ic('info')}<span>Saved on this device for this business. Past payments are not changed.</span></p><p class="py-err" id="py-nte" role="alert"></p></div><div class="py-foot"><button type="button" class="b" data-x>Cancel</button><button type="submit" class="b main dk">Add type</button></div></form>`,'py-dlg');
 $('form',d).addEventListener('submit',e=>{e.preventDefault();const v=$('#py-nt',d).value.trim().replace(/\s+/g,' '),er=$('#py-nte',d);
  if(!v){er.textContent='Enter a name.';return}if(v.length>30){er.textContent='Keep it within 30 characters.';return}
  const cm=customModes(),ex=[...DEFAULT_MODES,...cm].find(m=>m.toLowerCase()===v.toLowerCase());
  if(!ex){if(cm.length>=12){er.textContent='You can keep up to 12 custom types. Remove one first.';return}lsSet('modes',[...cm,v])}
  if(F)F.mode=ex||v;d.close();fpaint()});setTimeout(()=>$('#py-nt',d).focus(),30)}
/* save: one request, double-submit guarded; if the outcome is unknown (network/timeout/5xx) the list is re-read before reporting failure */
async function save(){if(!F||F.busy)return;const bad=check();
 if(bad){F.err=bad.m;fpaint();if(bad.f){const el=$(bad.f,DLG);if(el){el.focus();if(bad.f==='#py-amt')$('#py-ab',DLG).setAttribute('aria-invalid','true')}}return}
 const p=partyOf(F.partyId),out=F.dir==='out',amt=r2(amtVal());F.busy=true;F.err='';fpaint();
 const before=new Set(all().map(x=>x.id)),body={partyId:p.id,partyName:p.name,partyPhone:String(p.contactNumber||'').slice(0,15),amount:amt,paymentDate:F.date,paymentMode:F.mode,isPaymentOut:out?1:0};
 let made=null,failed=null;
 try{const r=await Api.request('/payments',{method:'POST',body});made=r&&r.payment||{}}
 catch(e){failed=e;if(['network','timeout','server'].includes(e.kind)){try{await K.fetchK('payments');const hit=all().find(x=>!before.has(x.id)&&x.partyId===p.id&&x.out===out&&Math.abs(x.amt-amt)<0.005&&x.mode===canonMode(F.mode)&&x.date===F.date);if(hit){made={id:hit.id};failed=null}}catch(_){}}}
 if(failed){F.busy=false;F.err=failed.kind==='server'||failed.kind==='network'||failed.kind==='timeout'?K.apiMsg(failed)+' Your payment was not confirmed — check the list before trying again.':K.apiMsg(failed);fpaint();return}
 lsSet('last',F.mode);const d=DLG;F=null;if(d)try{d.close()}catch(e){}
 try{await K.refreshAfterWrite(['payments','parties'])}catch(e){}
 const saved=all().find(x=>x.id===String(made.id))||(made.id?nPay({...made,amount:made.receivedAmount,paymentMode:made.paymentType,paymentDate:made.date}):null);
 toast(`Payment ${out?'OUT':'IN'}${saved&&saved.no!=null?' #'+saved.no:''} saved`);if(mounted())paint();if(saved)openReceipt(saved,true)}
/* ---------- receipt ---------- */
function receiptText(p){const b=Live.bizName&&Live.bizName(),w=inWords(p.amt);
 return[`${p.out?'Payment made':'Payment received'}${p.no!=null?' — Receipt #'+p.no:''}`,b&&b!=='Select business'?`Business: ${b}`:'',`${p.out?'To':'From'}: ${p.party}`,`Amount: ${R(p.amt)}${w?` (${w})`:''}`,`Mode: ${p.mode}`,`Date: ${fmtD(p.date)}`,'','Thank you.'].filter((x,i,a)=>x!==''||(a[i-1]!==''&&i<a.length-1)).join('\n')}
function openReceipt(p,fresh){if(DLG&&DLG.isConnected&&DLG.classList.contains('py-rcd')){try{DLG.close()}catch(e){}}
 const biz=Live.bizName&&Live.bizName(),ph=window.JoynAuth&&JoynAuth.normalizePhone?JoynAuth.normalizePhone(p.phone):'',
 d=dlg(`<form method="dialog" aria-labelledby="py-rt"><span class="py-grab"></span><header class="py-fh"><h2 id="py-rt">Payment ${p.out?'OUT':'IN'} receipt</h2><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header>
 <div class="py-rc"><div class="py-biz">${esc(biz||'')}</div><div class="py-rch"><span class="py-ico ${p.out?'out':'in'}">${ic(fresh?'check':p.out?'arrow-up-right':'arrow-down-left')}</span><small>${fresh?'Saved successfully':p.out?'Payment made':'Payment received'}${p.no!=null?` · Receipt #${esc(p.no)}`:''}</small><div class="amt ${p.out?'out':'in'}">${R(p.amt)}</div><div class="wd">${esc(inWords(p.amt))}</div></div>
 <dl class="py-kv"><div><dt>${p.out?'Paid to':'Received from'}</dt><dd>${esc(p.party)}</dd></div>${p.phone?`<div><dt>Phone</dt><dd>${esc(p.phone)}</dd></div>`:''}<div><dt>Date</dt><dd>${esc(fmtD(p.date))}</dd></div><div><dt>Payment mode</dt><dd>${esc(p.mode)}</dd></div>${p.created?`<div><dt>Recorded</dt><dd>${esc(fmtTs(p.created))}</dd></div>`:''}</dl>
 <div class="py-racts"><button type="button" class="b" data-py="r-share">${ic('share-2')}Share</button><button type="button" class="b" data-py="r-copy">${ic('copy')}Copy</button><button type="button" class="b" data-py="r-print">${ic('printer')}Print</button>${p.partyId?`<button type="button" class="b" data-py="r-stmt">${ic('file-text')}Statement</button>`:'<span></span>'}<button type="button" class="b dk full" data-py="r-again">${ic('plus')}Record another ${p.out?'OUT':'IN'}</button></div></div></form>`,'py-dlg py-rcd');
 d.rc={p,ph};d.dataset.dir=p.out?'out':'in';DLG=d;d.addEventListener('close',()=>{if(DLG===d)DLG=null});
 d.addEventListener('mousedown',e=>{if(e.target===d)d.close()})}
const rcOf=()=>DLG&&DLG.rc;
/* ---------- events ---------- */
const ACT={
 refresh(){const b=$('#py-rf');if(spinning)return;spinning=true;b&&b.classList.add('spin');Promise.all([load('payments',true),load('parties',true)]).finally(()=>{spinning=false;const x=$('#py-rf');x&&x.classList.remove('spin');if(mounted())paint()})},
 retry(){load('payments',true)},
 dir(v){UI.dir=v;fpaintFilters();relist()},
 preset(v){UI.preset=v;if(v!=='custom'){UI.from='';UI.to=''}fpaintFilters();relist()},
 more(){UI.shown+=PAGE;$('#py-list').innerHTML=listHtml(view());A.icons()},
 clear(){const s=UI.sort;UI=UI0();UI.sort=s;fpaintFilters();relist()},
 new(v){const[dir,party]=v.split(':');openForm(dir,party)},
 view(id){const p=all().find(x=>x.id===id);if(p)openReceipt(p)},
 'f-dir'(v){if(!F||F.busy||v===F.dir||!allowed(v==='out'))return;F.dir=v;const p=partyOf(F.partyId);if(p&&(v==='out')!==isSup(p))F.partyId='';F.err='';fpaint()},
 'f-party'(){if(F)openPicker()},'f-back'(){closePicker()},
 'f-pick'(id){if(!F)return;F.partyId=id;F.err='';closePicker()},
 'f-retry'(){st('parties').err=null;load('parties',true).then(ppaint);ppaint()},
 'f-full'(){const p=partyOf(F&&F.partyId);if(!p)return;const b=bal(p);F.amt=String(b.amt.toFixed(2)).replace(/\.00$/,'');$('#py-amt',DLG).value=F.amt;fpaint()},
 'f-date'(v){if(!F||F.busy||!/^\d{4}-\d{2}-\d{2}$/.test(v))return;F.date=v;F.err='';$('#py-date',DLG).value=v;fpaint()},
 'f-add'(v){if(!F||F.busy)return;const n=Number(v)||0,nx=Math.min(MAX_AMT,r2(amtVal()+n));F.amt=String(nx);F.err='';$('#py-amt',DLG).value=F.amt;fpaint()},
 'f-clr'(){if(!F)return;F.amt='';$('#py-amt',DLG).value='';fpaint();$('#py-amt',DLG).focus()},
 'f-mode'(m){if(F){F.mode=m;fpaint()}},'f-addtype'(){addTypeDialog()},
 'f-rmtype'(m){lsSet('modes',customModes().filter(x=>x!==m));if(F&&F.mode===m)F.mode='Cash';fpaint()},
 'f-addparty'(){const d=DLG;if(d)d.close();go('/parties')},
 'r-share'(){const r=rcOf();if(!r)return;const t=receiptText(r.p);
  if(r.ph){window.open(`https://wa.me/91${r.ph}?text=${encodeURIComponent(t)}`,'_blank','noopener,noreferrer');return}
  if(navigator.share)navigator.share({title:`Receipt${r.p.no!=null?' #'+r.p.no:''}`,text:t}).catch(()=>{});else ACT['r-copy']()},
 'r-copy'(){const r=rcOf();if(!r)return;const t=receiptText(r.p);(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Receipt copied'),()=>toast('Copy is not available in this browser.',1))},
 'r-print'(){document.body.classList.add('py-printing');const done=()=>{document.body.classList.remove('py-printing');window.removeEventListener('afterprint',done)};window.addEventListener('afterprint',done);window.print()},
 'r-stmt'(){const r=rcOf();if(!r||!r.p.partyId)return;const d=DLG;d.close();const b=document.createElement('button');b.dataset.lm='party-stmt:'+r.p.partyId;b.hidden=true;document.body.append(b);b.click();b.remove()},
 'r-again'(){const r=rcOf();if(!r)return;const{out,partyId}=r.p;DLG.close();openForm(out?'out':'in',partyId)}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-py]');if(!b||b.disabled)return;const i=b.dataset.py.indexOf(':'),n=i<0?b.dataset.py:b.dataset.py.slice(0,i),v=i<0?'':b.dataset.py.slice(i+1);if(ACT[n]){e.preventDefault();ACT[n](v)}});
document.addEventListener('input',e=>{const t=e.target,k=t.dataset&&t.dataset.pyf;if(!k||!mounted())return;
 if(k==='q'){UI.q=t.value;relist()}else if(k==='from'||k==='to'){UI[k]=t.value;relist();const f=$('[data-pyf=from]'),o=$('[data-pyf=to]');if(f&&o){f.max=UI.to||today();o.min=UI.from||''}}});
document.addEventListener('change',e=>{const t=e.target,k=t.dataset&&t.dataset.pyf;if(!k||!mounted())return;if(k==='mode'||k==='sort'){UI[k]=t.value;relist()}});
/* lets other screens (Parties) open the same record-payment sheet, optionally for one party */
window.JoynPayments={open(dir,partyId){load('payments');load('parties');openForm(dir==='out'?'out':'in',partyId||'')}};
LM.register('payments',render);
})();