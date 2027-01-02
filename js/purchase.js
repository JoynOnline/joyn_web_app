/* ============================================================================
   JOYN — PURCHASE MODULE (live mode only). Reproduces the Android Purchase flow: list, new, details, edit, share/print, delete.
   Reference: docs/PURCHASE-CHECKLIST.md.  Backend gaps: docs/PURCHASE-BACKEND-REQUIREMENTS.md.
   - All requests go through JoynApi.request (auth, x-business-id, epoch handling). No URLs are hard-coded here.
   - Real backend today: GET /purchases/orders, GET /purchases/orders/:id, POST /purchases/orders, POST /payments (Payment OUT).
   - Backend-pending operations are gated by JOYN.PURCHASE_API flags (js/config.js). While a flag is false the screen is complete but the
     action says plainly that the server cannot do it yet. Nothing is faked and nothing is stored locally except form preferences.
   ========================================================================== */
(()=>{'use strict';
const A=window.JoynApp,Api=window.JoynApi,Live=window.JoynLive;if(!A||!A.LIVE||!Api||!Live)return;
const {esc,ic,emptyS,toast,go,dlg,ask}=A,C=window.JOYN||{},CUR=C.CURRENCY||'₹',$=(s,r=document)=>r.querySelector(s),$id=i=>document.getElementById(i);
const CAP=()=>Object.assign({update:false,remove:false,paidOnPurchase:false,extraFields:false,customOrderNo:false,attachments:false,pdf:false,shareLink:false,serverFilters:false},C.PURCHASE_API||{});
const num=v=>{const n=typeof v==='string'?parseFloat(v):v;return Number.isFinite(n)?n:null},r2=x=>Math.round((x+Number.EPSILON)*100)/100;
const gstOf=i=>num(i.gstRate??i.taxRatePercent??i.taxRate)||0;
const R=v=>CUR+Number(v||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const ymd=v=>String(v||'').slice(0,10),dmy=s=>{const m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[3]}/${m[2]}/${m[1]}`:''};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const pick=(o,ks)=>{for(const k of ks)if(o&&o[k]!=null)return o[k]};
const onPage=()=>/^#\/purchases(\/|$)/.test(location.hash),again=()=>{if(onPage())A.route()};
const TAXR=[0,0.25,3,5,12,18,28,40],PAYT=['Cash','Cheque','Bank Transfer'];
const STATES=['Andaman and Nicobar Islands','Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chandigarh','Chhattisgarh','Dadra and Nagar Haveli and Daman and Diu','Delhi','Goa','Gujarat','Haryana','Himachal Pradesh','Jammu and Kashmir','Jharkhand','Karnataka','Kerala','Ladakh','Lakshadweep','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Puducherry','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal'];
function apiMsg(e){if(!e||!e.kind)return'Something went wrong. Please try again.';
 if(e.kind==='forbidden')return'You do not have permission to do this.';if(e.kind==='network')return'Could not reach the server. Check your connection and try again.';if(e.kind==='timeout')return'The server took too long to respond. Please try again.';
 if(e.kind==='rate_limit')return'Too many requests. Please wait and try again.';if(e.kind==='server')return'Something went wrong on our side. Please try again in a moment.';if(e.kind==='no_business')return'Select a business first.';
 if(e.status===404||e.status===405||e.status===501)return'The server does not support this action yet.';return(e.message&&e.message.length<160)?e.message:'The server rejected this request. Please check the details.'}

/* ---------------- data (per business, cleared on switch) ---------------- */
const D={orders:null,norm:null,items:null,parties:null,err:{},busy:{}};let FORM=null,DET=null,resumeAddItem=false;
const UI={q:'',no:'',ds:'',of:'',ot:'',df:'',dt:'',amin:'',amax:'',sort:'date_desc',page:1,showF:true},PAGE=20;let PRINT_AFTER='';
const reset=()=>{D.orders=D.norm=D.items=D.parties=null;D.err={};D.busy={};FORM=null;DET=null;resumeAddItem=false};Live.onReset(reset);
const SRC={orders:()=>Live.firstOk(Live.EP.purchases),items:()=>Api.request('/items'),parties:()=>Api.request('/parties')};
const KEY={orders:['orders','purchases','bills'],items:['items'],parties:['parties']};
const rowsOf=(d,ks)=>{if(!d)return[];for(const k of ks)if(Array.isArray(d[k]))return d[k];if(Array.isArray(d.data))return d.data;return[]};
function load(k,force){if(D.busy[k]||(!force&&(D[k]||D.err[k])))return;D.busy[k]=true;D.err[k]=null;const my=Api.epoch();
 SRC[k]().then(d=>{if(my!==Api.epoch())return;D[k]=rowsOf(d,KEY[k]);if(k==='orders')D.norm=D.orders.map(nOrder)},e=>{if(e.kind==='stale'||my!==Api.epoch())return;D.err[k]=e}).finally(()=>{D.busy[k]=false;if(my===Api.epoch())again()})}
const retry=k=>{D.err[k]=null;D[k]=null;load(k,true);again()};
const isSupplier=p=>/supp|vend/i.test(p.partyType||'');
const partyById=id=>(D.parties||[]).find(p=>p.id===id);
/* ---------------- model ---------------- */
const jparse=s=>{try{return JSON.parse(s)}catch(e){return[]}};
function nLine(l){const t=String(l.discountType||'').toLowerCase();return{itemId:l.itemId||l.id||'',name:l.name||l.itemName||'Item',category:l.category||'',unit:l.unit||'',qty:num(l.qty??l.quantity)||0,price:num(l.price??l.unitPrice??l.purchasePrice)||0,
 disc:num(l.discount)||0,discType:t&&!/^(amount|amt|flat|fixed|rupee|inr)/.test(t)?'pct':'amt',rate:num(l.gstRate??l.taxRate??l.taxRatePercent)||0,amount:num(l.amount??l.total),taxMode:l.taxMode||'',oneTime:!!l.oneTime}}
function nOrder(r){const it=Array.isArray(r.items)?r.items:(typeof r.items==='string'?jparse(r.items):[]);
 return{id:r.id,businessId:r.businessId||'',no:pick(r,['orderNo','purchaseNumber','billNumber','invoiceNumber','number']),date:ymd(pick(r,['date','purchaseDate','billDate','createdAt'])),due:ymd(r.dueDate),partyId:r.partyId||'',party:r.partyName||r.supplierName||'',
  lines:it.map(nLine),total:num(pick(r,['totalAmount','total','grandTotal']))||0,paid:num(pick(r,['paidAmount','amountPaid'])),payType:r.paymentType||r.paymentMode||'',state:r.stateOfSupply||'',note:r.description||r.notes||'',
  terms:r.termsAndConditions||'',taxMode:r.taxMode||'',phone:r.partyPhone||r.supplierPhone||'',oneTime:!!(r.isOneTimeSupplier||r.isOneTime),files:Array.isArray(r.attachments)?r.attachments:[],created:r.createdAt||''}}
/* Calculation (matches the sales editor): amount = qty x price; discount in % or ₹ of that; GST on the discounted value.
   Excl. = price excludes GST (tax added). Incl. = price already contains GST (tax is carved out). Whole-paise rounding per line. */
function calcLine(l,mode){mode=l.taxMode||mode;const q=num(l.qty)||0,p=num(l.price)||0,rate=num(l.rate)||0,d=num(l.disc)||0,base=r2(q*p),disc=l.discType==='pct'?r2(base*Math.min(Math.max(d,0),100)/100):Math.min(Math.max(r2(d),0),base),net=r2(base-disc);
 let taxable,tax,total;if(mode==='incl'){taxable=r2(net/(1+rate/100));tax=r2(net-taxable);total=net}else{taxable=net;tax=r2(net*rate/100);total=r2(net+tax)}return{base,disc,net,taxable,tax,total}}
function calcAll(lines,mode){const rows=lines.map(l=>calcLine(l,mode)),s=f=>r2(rows.reduce((a,x)=>a+x[f],0));return{rows,sub:s('base'),disc:s('disc'),taxable:s('taxable'),tax:s('tax'),total:s('total'),qty:lines.reduce((a,l)=>a+(num(l.qty)||0),0)}}
const statusOf=o=>o.paid==null?'':o.total-o.paid<=0.005?'Paid':o.paid>0?'Partial':'Unpaid';
const chip=s=>s?`<span class="chip ${{Paid:'g',Partial:'o',Unpaid:'r'}[s]}">${s}</span>`:'';
const nextNo=()=>D.norm?Math.max(2000,...D.norm.map(o=>num(o.no)||0))+1:null;
/* ---------------- preferences (Android "settings" gear; per device) ---------------- */
const PK='joyn:pu:prefs',PD={showState:true,showNotes:true,showTerms:true,quickAdd:true,taxMode:'excl',payType:'Cash'};
const prefs=()=>{try{return Object.assign({},PD,JSON.parse(localStorage.getItem(PK)||'{}'))}catch(e){return{...PD}}};
const savePrefs=p=>{try{localStorage.setItem(PK,JSON.stringify(p))}catch(e){}};
const pend=(why)=>CAP().extraFields?'':`<span class="pu-pend" title="${esc(why||'The server does not store this on the purchase yet. It is sent with the request and will be kept once the backend supports it.')}">${ic('clock')}Not stored yet</span>`;

/* =============================== LIST (Android "Purchase Orders") =============================== */
/* Filter Settings (gear in the Filters card): which filters are shown on the main screen. Saved on this device. */
const LFK='joyn:pu:lf',LF_ALL=[['party','Party Name','store'],['no','Order No','hash'],['due','Due Status','triangle-alert'],['odate','Order Date','calendar'],['ddate','Due Date','calendar-check'],['amt','Amount Range','indian-rupee']];
let LF=(()=>{try{const a=JSON.parse(localStorage.getItem(LFK));if(Array.isArray(a))return a.filter(k=>LF_ALL.some(x=>x[0]===k))}catch(e){}return['party']})();
const lfSave=()=>{try{localStorage.setItem(LFK,JSON.stringify(LF))}catch(e){}};
const LF_CLEAR={party:{q:''},no:{no:''},due:{ds:''},odate:{of:'',ot:''},ddate:{df:'',dt:''},amt:{amin:'',amax:''}};
/* Balance = total − paid. The server stores no paid amount per purchase, so until it does, balance equals the total (same as the app). */
const balOf=o=>r2(Math.max(0,o.total-(o.paid||0)));
const dueState=o=>balOf(o)>0.005?(o.due&&o.due<today()?'overdue':'pending'):'paid';
const plain=v=>CUR+Number(v||0).toFixed(2),plain0=v=>CUR+(Number.isInteger(v)?v:Number(v).toFixed(2));
function view(){const on=k=>LF.includes(k);let a=(D.norm||[]).filter(o=>{
 if(on('party')&&UI.q.trim()&&!o.party.toLowerCase().includes(UI.q.trim().toLowerCase()))return false;
 if(on('no')&&UI.no.trim()&&!String(o.no).includes(UI.no.trim().replace(/^#/,'')))return false;
 if(on('due')&&UI.ds&&dueState(o)!==UI.ds)return false;
 if(on('odate')&&((UI.of&&o.date<UI.of)||(UI.ot&&o.date>UI.ot)))return false;
 if(on('ddate')&&((UI.df&&(!o.due||o.due<UI.df))||(UI.dt&&(!o.due||o.due>UI.dt))))return false;
 if(on('amt')){const mn=num(UI.amin),mx=num(UI.amax);if((mn!=null&&o.total<mn)||(mx!=null&&o.total>mx))return false}return true});
 const [k,dir]=UI.sort.split('_'),sg=dir==='asc'?1:-1,cmp={date:(x,y)=>x.date.localeCompare(y.date)||(num(x.no)||0)-(num(y.no)||0),no:(x,y)=>(num(x.no)||0)-(num(y.no)||0),amount:(x,y)=>x.total-y.total,party:(x,y)=>x.party.localeCompare(y.party)}[k];return a.sort((x,y)=>sg*cmp(x,y))}
const filtersOn=()=>LF.some(k=>Object.keys(LF_CLEAR[k]).some(f=>UI[f]));
const SORTS=[['date_desc','Newest first'],['date_asc','Oldest first'],['no_desc','Number high → low'],['no_asc','Number low → high'],['amount_desc','Amount high → low'],['amount_asc','Amount low → high'],['party_asc','Party A → Z'],['party_desc','Party Z → A']];
function card(o){const st=dueState(o);return`<article class="pu-oc2 pux-oc" data-pu="open:${esc(o.id)}" tabindex="0" role="link" aria-label="Purchase ${esc(o.no)} ${esc(o.party)}"><div class="pu-c1"><b class="pu-cn">${esc(o.party||'—')}</b><span class="pu-cno">#${esc(o.no??'—')}</span></div>
 <div class="pu-c2"><span class="pu-st ${st}">${st.toUpperCase()}</span><span class="pu-cd">${esc(o.date)}</span></div>
 <div class="pu-c3 pux-c3"><div><small>Total</small><b>${plain(o.total)}</b></div><div><small>Paid</small><b>${plain(o.paid||0)}</b></div><div><small>Balance</small><b class="${st==='paid'?'':'pux-due'}">${plain(balOf(o))}</b></div><div class="pu-ca"><button type="button" class="pu-ic" data-pu="rshare:${esc(o.id)}" aria-label="Share purchase ${esc(o.no)}">${ic('share-2')}</button><button type="button" class="pu-ic pux-del" data-pu="rdel:${esc(o.id)}" aria-label="Delete purchase ${esc(o.no)}">${ic('trash-2')}</button></div></div></article>`}
function listBody(){if(D.err.orders)return`<div class="card">${emptyS('triangle-alert','Could not load purchase orders',esc(apiMsg(D.err.orders)))}<p style="text-align:center"><button class="b dk" data-pu="retry:orders">${ic('refresh-cw')}Try again</button></p></div>`;
 if(!D.norm)return'<div class="card sk" role="status" aria-busy="true"><span class="sr">Loading…</span><i></i><i></i><i></i><i></i></div>';
 if(!D.norm.length)return`<div class="pu-empty2">${ic('shopping-cart')}<b>No Purchase Orders Yet</b><p>Tap “Add Purchase Order” to create your first order</p></div>`;
 const all=view(),pages=Math.max(1,Math.ceil(all.length/PAGE));UI.page=Math.min(Math.max(1,UI.page),pages);const rows=all.slice((UI.page-1)*PAGE,UI.page*PAGE);
 if(!all.length)return`<div class="pu-empty2">${ic('search')}<b>No matching purchase orders</b><p>Try different filters.</p><button class="b" data-pu="clear">Clear filters</button></div>`;
 const tT=r2(all.reduce((x,o)=>x+o.total,0)),tP=r2(all.reduce((x,o)=>x+(o.paid||0),0)),tB=r2(all.reduce((x,o)=>x+balOf(o),0));
 return`<div class="pu-cards pux-tbl"><div class="pux-th" aria-hidden="true"><span>Status</span><span>Party</span><span>Date</span><span>Total</span><span>Paid</span><span>Balance</span><span></span></div>${rows.map(card).join('')}<div class="pux-tf"><span>Total of ${all.length} order${all.length===1?'':'s'}</span><span>${plain(tT)}</span><span>${plain(tP)}</span><span class="${tB>0.005?'pux-due':''}">${plain(tB)}</span><span></span></div></div>`
  +(pages>1?`<div class="pu-pager noprint"><span class="mut">Showing ${(UI.page-1)*PAGE+1}–${(UI.page-1)*PAGE+rows.length} of ${all.length}</span><span><button class="b sm" data-pu="page:${UI.page-1}" ${UI.page<=1?'disabled':''}>Previous</button> <button class="b sm" data-pu="page:${UI.page+1}" ${UI.page>=pages?'disabled':''}>Next</button></span></div>`:'')
  +(D.orders.length>=200&&!CAP().serverFilters?'<p class="mut pu-cap">The server returns the latest 200 purchase orders. Older orders are not listed until the backend supports paging and search.</p>':'')}
const statsHtml=()=>{if(!D.norm||!D.norm.length)return'';const a=view(),tot=r2(a.reduce((s,o)=>s+o.total,0)),pd=r2(a.reduce((s,o)=>s+(o.paid||0),0)),due=r2(a.reduce((s,o)=>s+balOf(o),0)),np=a.filter(o=>dueState(o)==='paid').length,pc=tot>0?Math.round(pd/tot*1000)/10:0;
 return`<div class="pux-s dk"><small>Total purchases</small><b>${plain(tot)}</b></div><div class="pux-s"><small>Paid</small><b>${plain(pd)}</b><i>${pc}% paid</i></div><div class="pux-s ${due>0.005?'or':''}"><small>Balance to pay</small><b>${plain(due)}</b></div><div class="pux-s"><small>Paid orders</small><b>${np} of ${a.length}</b></div>`};
const sumText=()=>{if(!D.norm)return'Loading…';const a=view(),t=r2(a.reduce((s,o)=>s+o.total,0)),od=a.filter(o=>dueState(o)==='overdue').length;return`${a.length} order${a.length===1?'':'s'} • ${plain0(t)}${od?` • ${od} overdue`:''}`};
function filterFields(){const f=[],inp=(id,k,ph,type='text',extra='')=>`<input id="${id}" class="inp" type="${type}" data-pq="${k}" placeholder="${ph}" value="${esc(UI[k])}" ${extra}>`;
 LF.forEach(k=>{
  if(k==='party')f.push(`<label class="lab" for="pu-q">Party Name</label><div class="pu-search">${ic('store')}<input id="pu-q" class="inp" type="search" data-pq="q" placeholder="Search by party name" value="${esc(UI.q)}"></div>`);
  if(k==='no')f.push(`<label class="lab" for="pu-no">Order No</label>${inp('pu-no','no','e.g. 2001','text','inputmode="numeric"')}`);
  if(k==='due')f.push(`<label class="lab" for="pu-ds">Due Status</label><select id="pu-ds" class="inp" data-pq="ds">${[['','All'],['overdue','Overdue'],['pending','Pending'],['paid','Paid']].map(([v,l])=>`<option value="${v}" ${UI.ds===v?'selected':''}>${l}</option>`).join('')}</select>`);
  if(k==='odate')f.push(`<span class="lab">Order Date</span><div class="pu-two2"><label class="sr" for="pu-of">From</label>${inp('pu-of','of','From','date')}<label class="sr" for="pu-ot">To</label>${inp('pu-ot','ot','To','date')}</div>`);
  if(k==='ddate')f.push(`<span class="lab">Due Date</span><div class="pu-two2"><label class="sr" for="pu-df">From</label>${inp('pu-df','df','From','date')}<label class="sr" for="pu-dt">To</label>${inp('pu-dt','dt','To','date')}</div>`);
  if(k==='amt')f.push(`<span class="lab">Amount Range</span><div class="pu-two2"><label class="sr" for="pu-amin">Minimum</label>${inp('pu-amin','amin','Min','number','min="0" step="any" inputmode="decimal"')}<label class="sr" for="pu-amax">Maximum</label>${inp('pu-amax','amax','Max','number','min="0" step="any" inputmode="decimal"')}</div>`)});
 return f.length?`<div class="pux-fgrid">${f.map((h,i)=>`<div class="pux-f${/pu-two2/.test(h)?' pux-fd':''}">${h}</div>`).join('')}</div>`:''}
function listPage(){load('orders');
 return`<div class="pu-lwrap pux"><header class="pu-hero pu-lhero"><div class="pu-hrow"><div class="pu-lt"><button class="ib" data-go="/" aria-label="Back">${ic('arrow-left')}</button><div><h1>Purchase Orders</h1><p class="pu-hsub" id="pu-sum">${esc(sumText())}</p></div></div>
 <div class="pu-hbtn"><button class="b red pux-newtop" data-go="/purchases/new">${ic('plus')}Add Purchase Order</button><button class="ib" data-pu="sort" aria-label="Sort purchase orders">${ic('arrow-up-down')}</button><button class="ib" data-pu="filters" aria-label="${UI.showF?'Hide':'Show'} filters" aria-pressed="${UI.showF}">${ic('sliders-horizontal')}</button></div></div></header>
 <div class="pux-stats" id="pux-stats">${statsHtml()}</div>
 ${UI.showF?`<section class="card pu-filters"><div class="pu-fh"><span class="pu-fbar"></span><span class="pu-oi sm">${ic('filter')}</span><b>Filters</b>${filtersOn()?'<button class="b sm" data-pu="clear">Clear filters</button>':''}<button class="pu-gear" data-pu="lfs" aria-label="Filter settings">${ic('settings')}</button></div>${LF.length?filterFields():'<p class="mut pu-hint">No filters are shown. Use the gear to choose filters.</p>'}</section>`:''}
 <div id="pu-list">${listBody()}</div>
 <div class="pu-bar noprint pu-addbar"><button class="b dk pu-save" data-go="/purchases/new">${ic('plus')}Add Purchase Order</button></div></div>`}
function lfSheet(){const rows=()=>LF_ALL.map(([k,l,i])=>`<button class="pu-fsr ${LF.includes(k)?'on':''}" data-pu="lft:${k}" role="switch" aria-checked="${LF.includes(k)}"><span class="pu-oi sm ${LF.includes(k)?'dk':''}">${ic(i)}</span><b>${l}</b><span class="pu-sw"><i></i></span></button>`).join('');
 const d=dlg(`<div class="pu-sheet pu-fs"><span class="pu-grab"></span><div class="pu-fsh"><span class="pu-oi sm">${ic('sliders-horizontal')}</span><h2>Filter Settings</h2><span class="pu-cnt" id="pu-fcnt">${LF.length}/6</span></div><p class="mut">Toggle filters to show/hide them on the main screen</p><div id="pu-fslist">${rows()}</div><button class="b dk pu-save pu-done" data-x>${ic('check')}Done</button></div>`,'pu-dlg pu-sheetd');
 d.refreshRows=()=>{$('#pu-fslist',d).innerHTML=rows();$('#pu-fcnt',d).textContent=LF.length+'/6';A.icons()};return d}
let LFD=null;
const closeSheets=()=>document.querySelectorAll('dialog.pu-sheetd').forEach(d=>d.close());
const byId=id=>(D.norm||[]).find(o=>o.id===id);
const withOrder=(id,fn)=>{const o=byId(id);if(!o)return;DET={id:o.id,o,err:null};fn(o)};
/* =============================== FORM (new / edit) =============================== */
const newForm=()=>{const P=prefs();return{mode:'new',id:'',orderNo:null,orderNoCustom:false,date:today(),due:today(),partyId:'',oneTime:false,name:'',phone:'',taxMode:P.taxMode,lines:[],paidOn:false,paid:'',paidTouched:false,totOv:null,payType:P.payType,state:'',note:'',terms:'',termsOpen:false,files:[],saving:false,err:'',dirty:false,bizId:Api.businessId(),loaded:true,loadErr:null}};
const curNo=F=>F.orderNo!=null?F.orderNo:nextNo();
const T=()=>{const t=calcAll(FORM.lines,FORM.taxMode);t.auto=t.total;if(FORM.totOv!=null&&FORM.totOv!==''){const v=num(FORM.totOv);if(v!=null&&v>=0)t.total=r2(v)}return t},paidVal=t=>FORM.paidOn?(FORM.paidTouched?num(FORM.paid)||0:t.total):0;
const pct=()=>(FORM.partyId||(FORM.oneTime&&FORM.name.trim())?50:0)+(FORM.lines.length?50:0);
function ring(p){const r=22,c=2*Math.PI*r;return`<svg class="pu-ring" viewBox="0 0 56 56" role="img" aria-label="Form ${p}% complete"><circle cx="28" cy="28" r="${r}" fill="none" stroke="#ffffff33" stroke-width="4"/><circle cx="28" cy="28" r="${r}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c*(1-p/100)}" transform="rotate(-90 28 28)"/><text x="28" y="32" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">${p}%</text></svg>`}
const SEC={
 top(){const t=T(),paid=paidVal(t),ed=FORM.mode==='edit';return`<div class="pu-hrow"><button class="ib" data-pu="back" aria-label="Back">${ic('arrow-left')}</button><div class="pu-hbtn"><button class="ib" data-pu="scan" aria-label="Scan item barcode">${ic('scan-barcode')}</button><button class="ib" data-pu="settings" aria-label="Purchase settings">${ic('settings')}</button>${ring(pct())}</div></div>
  <h1>${ed?'Edit Purchase':'New Purchase'}</h1><p class="pu-hsub">Order #${esc(curNo(FORM)??'…')} • ${esc(dmy(FORM.date))}</p>
  <div class="pu-tiles"><div>${ic('package')}Items<b id="pu-t-items">${FORM.lines.length}</b></div><div class="dk">${ic('receipt')}Total<b id="pu-t-total">${R(t.total)}</b></div><div>${ic('trending-up')}Due<b id="pu-t-due">${R(Math.max(0,r2(t.total-paid)))}</b></div></div>`},
 order(){const ed=FORM.mode==='edit';return`<div class="pu-ord"><div class="pu-oc"><span class="pu-oi">${ic('hash')}</span><div><small>Order No.</small><button class="pu-ob" data-pu="orderno" ${ed?'disabled title="The purchase number cannot be changed when editing"':''}>#${esc(curNo(FORM)??'…')} ${ic(ed?'lock':'chevron-down')}</button></div></div>
  <div class="pu-oc"><span class="pu-oi">${ic('calendar')}</span><div><label for="pf-date"><small>Date</small></label><input id="pf-date" class="pu-di" type="date" data-pf="date" value="${esc(FORM.date)}" required></div></div></div>`},
 party(){const p=partyById(FORM.partyId);return`<div class="pu-sh"><span class="pu-oi sm">${ic('store')}</span><h2>Party Details</h2><button class="pu-chipb" data-pu="onetime" aria-pressed="${FORM.oneTime}">${ic('zap')}One-time</button></div>
  <p class="mut pu-hint">${FORM.oneTime?'One-time supplier: just type the name. It is not added to your parties.':'Tap party field to pick from saved parties'}</p>
  ${FORM.oneTime?`<label class="lab req" for="pf-name">Party Name</label><input id="pf-name" class="inp" data-pf="name" maxlength="150" value="${esc(FORM.name)}" placeholder="Enter party name" autocomplete="off">`
  :`<label class="lab req" for="pu-party">Party</label><button id="pu-party" class="pu-pick" data-pu="party">${p ? JoynAvatars.person(p) : ic('store')}<span class="${p?'':'ph'}">${p?esc(p.name)+(p.contactNumber?` · ${esc(p.contactNumber)}`:''):FORM.partyId?'Saved party (not in list)':'Tap to select party'}</span>${ic('chevron-down')}</button>`}
  <label class="lab" for="pf-due">Due Date</label><input id="pf-due" class="inp" type="date" data-pf="due" value="${esc(FORM.due)}" min="${esc(FORM.date)}">`},
 items(){const t=T(),P=prefs(),qa=P.quickAdd?quickItems():[];return`<div class="pu-ih"><span class="pu-oi sm dk">${ic('check')}</span><h2>Purchased Items</h2><select class="pu-tm" data-pf="taxMode" aria-label="Prices include or exclude GST"><option value="excl" ${FORM.taxMode==='excl'?'selected':''}>Excl.</option><option value="incl" ${FORM.taxMode==='incl'?'selected':''}>Incl.</option></select></div>
  ${FORM.lines.length?FORM.lines.map((l,i)=>lineHtml(l,i,t.rows[i])).join('')+`<div class="sxsum2" id="pu-isum">${isum(t)}</div>`:`<div class="pu-noitems"><span>${ic('archive')}</span><b>No items added yet</b><p>Tap below to add your first item</p></div>`}
  ${qa.length?`<div class="pu-qa"><div class="pu-qh"><b>${ic('zap')}Quick Add</b><span class="mut">${qa.length} saved</span></div><div class="pu-chips">${qa.map(i=>`<button class="pu-q" data-pu="item-add:${esc(i.id)}:1">${ic('plus')}${esc(i.name)}</button>`).join('')}</div></div>`:''}
  <button class="pu-add" data-pu="items">${ic('plus')}Add Items</button>`},
 pay(){const t=T(),paid=paidVal(t),bal=r2(t.total-paid),manual=FORM.totOv!=null&&FORM.totOv!=='';return`<div class="pu-sh"><span class="pu-oi sm">${ic('receipt')}</span><h2>Payment Summary</h2></div>
  <div class="pu-brk" id="pu-brk">${brk(t)}</div>
  <div class="pu-tot2"><div class="pu-tl"><b>Total Amount</b><small class="mut" id="pu-totcap">${manual?'(Edited — tap ₹ for auto)':'(Auto from items)'}</small></div><button type="button" class="pu-rup" data-pu="tot-reset" aria-label="Reset total to the amount from items" title="Reset to the amount from items">${CUR}</button><input id="pf-tot" class="pu-tin" type="number" step="any" min="0" inputmode="decimal" data-pf="totOv" aria-label="Total amount" placeholder="0.00" value="${manual?esc(FORM.totOv):(t.auto>0?t.auto.toFixed(2):'')}"></div>
  <div class="pu-paid"><label class="pu-chk"><input type="checkbox" data-pf="paidOn" ${FORM.paidOn?'checked':''}><span>Paid</span></label><div class="pu-money"><span>${CUR}</span><input id="pf-paid" type="number" step="any" min="0" inputmode="decimal" data-pf="paid" aria-label="Amount paid" ${FORM.paidOn?'':'disabled'} value="${FORM.paidOn?esc(FORM.paidTouched?FORM.paid:t.total):''}" placeholder="0.00"></div></div>
  <div class="pu-bal ${bal>0.005?'due':'ok'}" id="pu-bal">${ic(bal>0.005?'clock':'check')}<span>Balance Due</span><b id="pu-balv">${R(Math.max(0,bal))}</b></div>
  ${FORM.paidOn&&paid>0&&!CAP().paidOnPurchase?`<p class="mut pu-hint">${partyById(FORM.partyId)?'On save, the paid amount is also recorded as a <b>Payment OUT</b> to this supplier.':'No saved supplier is selected, so no payment entry can be recorded for this amount.'}</p>`:''}`},
 more(){const P=prefs(),cap=CAP();return`<div class="pu-sh"><span class="pu-oi sm">${ic('sliders-horizontal')}</span><h2>More Details</h2></div>
  ${cap.extraFields?'':'<p class="note pu-pn">The server currently saves the number, dates, supplier, items and total. Payment type, state of supply, notes, terms and attachments are kept in this form and sent with the request, but will not show after saving until the backend supports them.</p>'}
  <button class="pu-row" data-pu="paytype"><span class="pu-ri g">${ic('credit-card')}</span><b>Payment Type</b><span class="v">${esc(FORM.payType)}</span>${ic('chevron-right')}</button>
  ${P.showState?`<button class="pu-row" data-pu="state"><span class="pu-ri o">${ic('map-pin')}</span><b>State of Supply</b><span class="v ${FORM.state?'':'ph'}">${esc(FORM.state||'Select State')}</span>${ic('chevron-right')}</button>`:''}
  ${P.showNotes?`<label class="lab" for="pf-note">Description / Note</label><div class="pu-note"><textarea id="pf-note" class="inp" data-pf="note" rows="4" maxlength="1000" placeholder="Add Note">${esc(FORM.note)}</textarea><button class="pu-img" data-pu="file:img" aria-label="Attach image">${ic('image')}<span class="pu-plus">${ic('plus')}</span></button></div>
  <button class="pu-doc" data-pu="file:doc">${ic('file-text')}Add Document</button><p class="mut pu-hint">${ic('info')} Internet is required to upload${cap.attachments?'':' · uploads are not available on the server yet'}</p>
  ${FORM.files.length?`<ul class="pu-files">${FORM.files.map((f,i)=>`<li>${ic(/^image\//.test(f.type)?'image':'file-text')}<span>${esc(f.name)}</span><small class="mut">${Math.max(1,Math.round(f.size/1024))} KB</small><button class="ib sm" data-pu="file-rm:${i}" aria-label="Remove ${esc(f.name)}">${ic('x')}</button></li>`).join('')}</ul>`:''}
  <input type="file" id="pu-fimg" accept="image/*" hidden><input type="file" id="pu-fdoc" accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" hidden>`:''}
  ${P.showTerms?`<button class="pu-th" data-pu="terms-toggle">${ic('gavel')}<b>Terms &amp; Conditions</b>${ic('chevron-down')}</button>
  ${FORM.terms?`<button class="pu-termsv" data-pu="terms-edit" aria-label="Edit terms and conditions">${esc(FORM.terms)}</button>`:''}`:''}`},
 bar(){const ed=FORM.mode==='edit',cap=CAP(),lock=ed&&!cap.update;return`<div class="pu-bar noprint">${ed?'':`<button class="b" data-pu="save-new" ${FORM.saving?'disabled':''}>Save &amp; New</button>`}<button class="b dk pu-save" data-pu="save" ${FORM.saving||lock?'disabled':''} ${lock?'title="The server cannot update purchases yet"':''}>${ic('check')}${ed?'Save changes':'Save'}</button><button class="ib" data-pu="menu" aria-label="More actions">${ic('ellipsis-vertical')}</button></div>`}};
const brk=t=>`<div class="tot"><span>Subtotal</span><b>${R(t.sub)}</b></div><div class="tot"><span>Discount</span><b>− ${R(t.disc)}</b></div><div class="tot"><span>Taxable value</span><b>${R(t.taxable)}</b></div><div class="tot"><span>GST</span><b>${R(t.tax)}</b></div>`;
const isum=t=>`<span>Total Qty <b>${t.qty}</b></span><span>Discount <b>${R(t.disc)}</b></span><span>Tax <b>${R(t.tax)}</b></span>`;
function lineHtml(l,i,x){const it=(D.items||[]).find(z=>z.id===l.itemId),d=num(l.disc)||0,dt=d>0?(l.discType==='pct'?` · Disc ${d}%`:` · Disc ${R(d)}`):'';
 return`<div class="lin pu-lin"><button type="button" class="pu-lmain" data-pu="item-edit:${i}" aria-label="Edit ${esc(l.name)}"><span class="r1"><span><b>${esc(l.name)}</b>${l.oneTime?'<em class="pu-ot">One-time</em>':''}<br><small class="mut">${esc(l.qty)} ${esc(l.unit||'')} × ${R(l.price)}${dt}${+l.rate?` · GST ${esc(l.rate)}%`:''}${it&&!l.oneTime?` · in stock ${esc(it.stockQuantity??it.stock??'?')}`:''}</small></span><span id="pu-la${i}">${R(x.total)}</span></span>
 <small class="mut" id="pu-lt${i}">Taxable ${R(x.taxable)} · GST ${R(x.tax)}</small></button><button type="button" class="ib sm pu-rm" data-pu="rm:${i}" aria-label="Remove ${esc(l.name)}">${ic('trash-2')}</button></div>`}
  function quickItems(){
  return [...(D.items || [])].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '')
  );
}
const set=(id,v)=>{const e=$id(id);if(e)e.textContent=v};
function paintNums(){if(!FORM)return;const t=T(),paid=paidVal(t),bal=r2(t.total-paid);
 t.rows.forEach((x,i)=>{set('pu-la'+i,R(x.total));set('pu-lt'+i,`Taxable ${R(x.taxable)} · GST ${R(x.tax)}`)});
 set('pu-t-items',FORM.lines.length);set('pu-t-total',R(t.total));set('pu-t-due',R(Math.max(0,bal)));const man=FORM.totOv!=null&&FORM.totOv!=='',te=$id('pf-tot');if(te&&!man&&document.activeElement!==te)te.value=t.auto>0?t.auto.toFixed(2):'';set('pu-totcap',man?'(Edited — tap ₹ for auto)':'(Auto from items)');set('pu-balv',R(Math.max(0,bal)));
 const b=$id('pu-bal');if(b){b.classList.toggle('due',bal>0.005);b.classList.toggle('ok',bal<=0.005)}const pe=$id('pf-paid');if(pe&&FORM.paidOn&&!FORM.paidTouched)pe.value=t.total;const bk=$id('pu-brk');if(bk)bk.innerHTML=brk(t);const is=$id('pu-isum');if(is)is.innerHTML=isum(t)}
function paint(...ids){ids.forEach(k=>{const e=$id('pu-'+k+'-s');if(e)e.innerHTML=SEC[k]()});A.icons();paintNums()}
function loadForm(mode,id){const bid=Api.businessId();if(FORM&&FORM.bizId!==bid)FORM=null;
 if(mode==='new'){if(!FORM||FORM.mode!=='new')FORM=newForm();return}
 if(FORM&&FORM.mode==='edit'&&FORM.id===id)return;FORM={...newForm(),mode:'edit',id,loaded:false};const my=Api.epoch();
 Api.request('/purchases/orders/'+encodeURIComponent(id)).then(r=>{if(my!==Api.epoch()||!FORM||FORM.id!==id)return;const o=nOrder(r.order||r.purchase||r.data||r);
  if(!o.id||(o.businessId&&o.businessId!==Api.businessId()))throw{kind:'http',status:404,message:'Purchase not found.'};
  Object.assign(FORM,{loaded:true,orderNo:o.no,date:o.date,due:o.due||o.date,partyId:o.partyId,oneTime:!o.partyId,name:o.partyId?'':o.party,phone:o.phone,taxMode:o.taxMode==='incl'||o.lines.some(l=>l.taxMode==='incl')?'incl':'excl',
   lines:o.lines.map(l=>({...l,rate:l.rate})),totOv:Math.abs(o.total-calcAll(o.lines,o.taxMode==='incl'||o.lines.some(l=>l.taxMode==='incl')?'incl':'excl').total)>0.005?String(o.total):null,paidOn:o.paid!=null&&o.paid>0,paid:o.paid!=null?String(o.paid):'',paidTouched:o.paid!=null,payType:o.payType||FORM.payType,state:o.state,note:o.note,terms:o.terms});
  again()}).catch(e=>{if(e.kind==='stale'||my!==Api.epoch())return;if(FORM&&FORM.id===id){FORM.loadErr=e;FORM.loaded=true}again()})}
function formPage(mode,id){load('items');load('parties');load('orders');loadForm(mode,id);const ed=mode==='edit',cap=CAP();
const head=t=>`<div class="hd"><h1 class="pt" style="margin:0">${t}</h1></div>`;
 if(D.err.items||D.err.parties)return head(ed?'Edit Purchase':'New Purchase')+`<div class="card">${emptyS('triangle-alert','Could not load items or parties',esc(apiMsg(D.err.items||D.err.parties)))}<p style="text-align:center"><button class="b dk" data-pu="retry:${D.err.items?'items':'parties'}">${ic('refresh-cw')}Try again</button></p></div>`;
 if(FORM.loadErr)return head('Edit Purchase')+`<div class="card">${emptyS('search','Purchase not found',esc(apiMsg(FORM.loadErr)))}<p style="text-align:center"><button class="b dk" data-go="/purchases">Back to purchase orders</button></p></div>`;
 if(!D.items||!D.parties||(!D.orders&&!D.err.orders)||!FORM.loaded)return head(ed?'Edit Purchase':'New Purchase')+'<div class="card sk" role="status" aria-busy="true"><span class="sr">Loading…</span><i></i><i></i><i></i><i></i></div>';
 return`<div class="pu-form slx2"><header class="pu-hero" id="pu-top-s">${SEC.top()}</header>
 ${ed&&!cap.update?`<div class="note pu-pn"><b>Backend pending:</b> the server has no purchase-update route yet, so changes cannot be saved. The screen is complete and will save automatically once <code>PUT /purchases/orders/:id</code> exists and <code>PURCHASE_API.update</code> is set to true.</div>`:''}
 <div class="pu-grid"><div class="pu-col"><section class="card pu-order" id="pu-order-s">${SEC.order()}</section><section class="card" id="pu-party-s">${SEC.party()}</section><section class="card pu-items" id="pu-items-s">${SEC.items()}</section></div>
 <div class="pu-col"><section class="card" id="pu-pay-s">${SEC.pay()}</section><section class="card" id="pu-more-s">${SEC.more()}</section><div class="er" id="pu-err" role="alert">${esc(FORM.err)}</div><div id="pu-bar-s">${SEC.bar()}</div></div></div></div>`}

/* ---- pickers ---- */
function partyList(q){q=(q||'').toLowerCase();const a=(D.parties||[]).filter(p=>(p.name+' '+(p.contactNumber||'')).toLowerCase().includes(q)).sort((x,y)=>isSupplier(y)-isSupplier(x)||x.name.localeCompare(y.name));
 return a.length?a.map(p=>`<button class="pu-opt ${p.id===FORM.partyId?'on':''}" data-pu="party-set:${esc(p.id)}">${JoynAvatars.person(p)}<b>${esc(p.name)}</b><small class="mut">${esc(p.contactNumber||'')} ${isSupplier(p)?'':'· customer'}</small>${p.id===FORM.partyId?ic('check'):''}</button>`).join(''):`<p class="mut" style="padding:12px">${(D.parties||[]).length?'No matching parties.':'No parties yet.'}</p><p style="padding:0 12px 12px"><button class="b" data-pu="party-add">${ic('plus')}Add a party</button></p>`}
function itemList(q){q=(q||'').toLowerCase();const a=(D.items||[]).filter(i=>(i.name+' '+(i.itemCode||'')+' '+(i.barcode||'')+' '+(i.category||'')).toLowerCase().includes(q));
 return a.length?a.map(i=>{const n=FORM.lines.find(l=>l.itemId===i.id);return`<button class="pu-opt ${n?'on':''}" data-pu="item-add:${esc(i.id)}"><span><b>${esc(i.name)}</b><br><small class="mut">${esc(i.category||'')} stock ${esc(i.stockQuantity??i.stock??'?')} ${esc(i.unit||'')} · ${R(i.purchasePrice)} · GST ${esc(gstOf(i))}%</small></span>${n?`<span class="chip g">Added ×${esc(n.qty)}</span>`:ic('plus')}</button>`}).join(''):'<p class="mut" style="padding:12px">'+((D.items||[]).length?'No matching items.':'No items yet. Add items in Items first.')+'</p>'}
const picker=(title,body,extra='')=>{const d=dlg(`<form method="dialog"><header><h3>${esc(title)}</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb">${body}</div>${extra}</form>`,'pu-dlg');$('form',d).addEventListener('submit',e=>e.preventDefault());return d};
function addItem(id,qty=1){const it=(D.items||[]).find(i=>i.id===id);if(!it)return false;const ex=FORM.lines.find(l=>l.itemId===id);FORM.dirty=true;
 if(ex)ex.qty=(num(ex.qty)||0)+qty;else FORM.lines.push({itemId:it.id,name:it.name,category:it.category||'',unit:it.unit||'',qty,price:(window.JoynItems&&window.JoynItems.unitPrice?window.JoynItems.unitPrice(it,'purchase'):(num(it.purchasePrice)||0)),disc:0,discType:'pct',rate:num(gstOf(it))||0});
 paint('top','items','pay');return true}
function scanFind(code){const v=String(code||'').trim().toLowerCase();if(!v)return null;return(D.items||[]).find(i=>String(i.barcode||'').toLowerCase()===v||String(i.itemCode||'').toLowerCase()===v)||false}
function scanAdd(code){const it=scanFind(code);if(!it)return it;addItem(it.id);return it}
function scanDlg(cb){if(typeof cb!=='function')cb=null;const cam='BarcodeDetector' in window&&navigator.mediaDevices&&navigator.mediaDevices.getUserMedia,d=picker('Scan item',`<label class="lab" for="pu-sc">Barcode or item code</label><input id="pu-sc" class="inp" autocomplete="off" placeholder="Scan with a barcode reader or type the code, then press Enter"><div class="er" id="pu-sce" role="alert" style="padding:6px 0"></div><p class="mut" id="pu-scok"></p>${cam?'<video id="pu-vid" playsinline muted style="width:100%;border-radius:12px;display:none"></video>':''}`,`<footer>${cam?'<button type="button" class="b" id="pu-cam">'+ic('camera')+'Use camera</button>':''}<button type="button" class="b dk" data-x>Done</button></footer>`);
 const inp=$('#pu-sc',d),er=$('#pu-sce',d),ok=$('#pu-scok',d);let stream=null,timer=null;const stop=()=>{clearInterval(timer);if(stream)stream.getTracks().forEach(t=>t.stop());stream=null};d.addEventListener('close',stop);
 const take=v=>{er.textContent='';ok.textContent='';const r=cb?scanFind(v):scanAdd(v);if(r===false)er.textContent='No item has this barcode or code.';else if(r){if(cb){d.close();cb(r);return}ok.textContent='Added: '+r.name}inp.value='';inp.focus()};
 inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();take(inp.value)}});setTimeout(()=>inp.focus(),30);
 if(cam)$('#pu-cam',d).addEventListener('click',async()=>{try{const det=new window.BarcodeDetector(),v=$('#pu-vid',d);stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});v.srcObject=stream;v.style.display='block';await v.play();let last='',lt=0;
  timer=setInterval(async()=>{try{const c=await det.detect(v);if(c.length&&(c[0].rawValue!==last||Date.now()-lt>2500)){last=c[0].rawValue;lt=Date.now();take(last)}}catch(e){}},400)}catch(e){er.textContent='Could not use the camera. Allow camera access, or type the code instead.'}})}
function settingsDlg(){const P=prefs(),d=dlg(`<form novalidate><header><h3>Purchase settings</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb"><p class="mut" style="font-size:13px">These preferences are saved on this device only.</p>
 ${[['quickAdd','Show Quick Add'],['showState','Show State of Supply'],['showNotes','Show Description / Note and attachments'],['showTerms','Show Terms & Conditions']].map(([k,l])=>`<label class="pu-chk" style="margin:10px 0"><input type="checkbox" name="${k}" ${P[k]?'checked':''}><span>${l}</span></label>`).join('')}
 <label class="lab" for="ps-tm">Default prices</label><select id="ps-tm" name="taxMode" class="inp"><option value="excl" ${P.taxMode==='excl'?'selected':''}>Excl. GST</option><option value="incl" ${P.taxMode==='incl'?'selected':''}>Incl. GST</option></select>
 <label class="lab" for="ps-pt">Default payment type</label><select id="ps-pt" name="payType" class="inp">${[...new Set([...PAYT,P.payType])].map(x=>`<option ${P.payType===x?'selected':''}>${esc(x)}</option>`).join('')}</select></div><footer><button type="button" class="b" data-x>Cancel</button><button class="b dk">Save</button></footer></form>`,'pu-dlg');
 $('form',d).addEventListener('submit',e=>{e.preventDefault();const f=e.target.elements,n={};['quickAdd','showState','showNotes','showTerms'].forEach(k=>n[k]=f[k].checked);n.taxMode=f.taxMode.value;n.payType=f.payType.value;savePrefs(n);d.close();if(FORM)paint('items','more');toast('Settings saved')})}
function orderNoDlg(){const d=dlg(`<form novalidate><header><h3>Order Number</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb"><label class="lab" for="on-v">Order number</label><input id="on-v" class="inp" type="number" min="1" step="1" inputmode="numeric" value="${esc(curNo(FORM)??'')}">${CAP().customOrderNo?'':'<p class="mut" style="font-size:13px">Note: the server currently assigns purchase numbers itself. A custom number is sent with the request, but the saved number may differ.</p>'}<div class="er" id="on-e" role="alert" style="padding:6px 0"></div></div><footer><button type="button" class="b" data-x>Cancel</button><button class="b dk">Update</button></footer></form>`,'pu-dlg');
 $('form',d).addEventListener('submit',e=>{e.preventDefault();const v=Number($('#on-v',d).value),er=$('#on-e',d);if(!Number.isInteger(v)||v<1){er.textContent='Enter a whole number of 1 or more.';return}
  if((D.norm||[]).some(o=>num(o.no)===v)){er.textContent='This order number is already used.';return}FORM.orderNo=v;FORM.orderNoCustom=true;FORM.dirty=true;d.close();paint('top','order')})}
const textDlg=(title,val,cb)=>{const d=dlg(`<form novalidate><header><h3>${esc(title)}</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb"><textarea id="tx-v" class="inp" rows="8" maxlength="2000" style="width:100%">${esc(val)}</textarea></div><footer><button type="button" class="b" data-x>Cancel</button><button class="b dk">Apply</button></footer></form>`,'pu-dlg');
 $('form',d).addEventListener('submit',e=>{e.preventDefault();cb($('#tx-v',d).value.trim());d.close()});setTimeout(()=>$('#tx-v',d).focus(),30)};
function bankAcct(){const b=Live.current&&Live.current()||{},n=String(b.bankName||'').trim(),a=String(b.accountNumber||'').replace(/\s/g,'');return n?(n+(a?' ••'+a.slice(-4):'')).slice(0,30):''}
function savedTerms(){const b=Live.current&&Live.current()||{},t=b.invoiceTerms||b.invoice_terms||'';return String(t||'').split(/\n+/).map(s=>s.trim()).filter(Boolean)}


/* ---- Android "Add Item" dialog (add + edit a purchased item) ---- */
const UNITS=['Pcs','Nos','Kg','g','Ltr','ml','Box','Pack','Dozen','Set','Bag','Meter'];
function aiDlg(idx){const edit=idx>=0,src=edit?FORM.lines[idx]:null,items=D.items||[];if(edit&&!src)return;
 const base0=edit?calcLine(src,FORM.taxMode).base:0,
 S={ot:edit?(!!src.oneTime||!src.itemId):false,name:edit?src.name:'',itemId:edit?src.itemId:'',qty:edit?String(src.qty):'1',unit:edit?(src.unit||''):'',price:edit&&src.price?String(src.price):'',tax:edit?+src.rate>0:false,rate:edit?+src.rate||0:0,mode:edit?(src.taxMode||FORM.taxMode):FORM.taxMode,
  pct:edit&&num(src.disc)?String(src.discType==='pct'?src.disc:(base0>0?r2(num(src.disc)/base0*100):'')):''};
 const units=[...new Set([...UNITS,...items.map(i=>i.unit).filter(Boolean),S.unit].filter(Boolean))],rates=TAXR.includes(S.rate)?TAXR:[...TAXR,S.rate].sort((a,b)=>a-b);
 const d=dlg(`<form novalidate class="pu-ai"><header class="pu-aih"><span class="pu-oi dk">${ic('package-plus')}</span><div><h3>${edit?'Edit Item':'Add Item'}</h3><small class="mut">Fill in the item details</small></div><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header>
 <div class="fb pu-aib">
 <div class="pu-aisw-row"><div class="pu-aisw"><span class="pu-oi sm">${ic('zap')}</span><div><b>One Time Item</b><small class="mut" id="ai-ots">Quick one-off entry</small></div><button type="button" class="pu-sw2" id="ai-ot" role="switch" aria-checked="false" aria-label="One time item"><i></i></button></div></div>
 <label class="lab req" for="ai-n">Item Name</label><div class="pu-ainw"><div class="pu-ain"><span class="pu-aiic">${ic('archive')}</span><input id="ai-n" autocomplete="off" maxlength="150" placeholder="Type to search or scan…"></div><button type="button" class="ib" id="ai-scan" aria-label="Scan item barcode">${ic('scan-barcode')}</button></div><div class="pu-sug" id="ai-sug" hidden></div>
 <div id="ai-oo" hidden><label class="lab req" for="ai-op">Price</label><div class="pu-ain"><span class="pu-aiic">${CUR}</span><input id="ai-op" type="number" step="any" min="0" inputmode="decimal" placeholder="0.00"></div></div>
 <div id="ai-full">
 <div class="pu-ai2"><div><label class="lab req" for="ai-q">Quantity</label><div class="pu-ain"><span>#</span><input id="ai-q" type="number" step="1" min="1" inputmode="numeric"></div></div><div><label class="lab" for="ai-u">Unit</label><select id="ai-u" class="inp"><option value="">Select Unit</option>${units.map(u=>`<option ${u===S.unit?'selected':''}>${esc(u)}</option>`).join('')}</select></div></div>
 <div class="pu-ai2 pu-air"><div><label class="lab req" for="ai-p">Rate (Price/Unit)</label><div class="pu-ain"><span>${CUR}</span><input id="ai-p" type="number" step="any" min="0" inputmode="decimal" placeholder="0.00"></div></div><div><label class="lab">Tax</label><div class="pu-taxcard" id="ai-txc"><span id="ai-txl">Without Tax</span><button type="button" class="pu-sw2" id="ai-tx" role="switch" aria-checked="false" aria-label="With tax"><i></i></button></div></div></div>
 <div class="pu-aimode" id="ai-mw" hidden><span class="pu-modechip">${ic('receipt')}<b id="ai-ml">Exclusive</b></span><button type="button" class="pu-sw2" id="ai-mt" role="switch" aria-checked="false" aria-label="Price includes tax"><i></i></button></div>
 <section class="pu-aitot"><h4>${ic('calculator')}Totals &amp; Taxes</h4><div class="tot"><span id="ai-sl">Subtotal (Rate x Qty)</span><b id="ai-sub"></b></div><label class="lab" for="ai-dp">Discount</label><div class="pu-ai2 pu-aid"><div class="pu-ain"><input id="ai-dp" type="number" step="any" min="0" max="100" inputmode="decimal" placeholder="0" aria-label="Discount percent"><span class="pu-unit">%</span></div><div class="pu-ain ro"><span>${CUR}</span><input id="ai-da" readonly tabindex="-1" placeholder="0.00" aria-label="Discount amount"></div></div>
 <div id="ai-tr" hidden><label class="lab" for="ai-g">Tax %</label><div class="pu-ai2 pu-aid"><select id="ai-g" class="inp">${rates.map(r=>`<option value="${r}" ${r===S.rate?'selected':''}>${r?r+'%':'None'}</option>`).join('')}</select><div class="pu-ain ro"><span>${CUR}</span><input id="ai-tt" readonly tabindex="-1" placeholder="0.00" aria-label="Tax amount"></div></div></div>
 <div class="pu-aigt"><b>Total Amount</b><span class="pu-amt" id="ai-tot"></span></div></section>
 </div>
 <div class="er" id="ai-e" role="alert"></div></div>
 <footer><button class="b dk pu-save pu-aiok" id="ai-ok">${ic(edit?'check':'plus')}${edit?'Update Item':'Add Item'}</button></footer></form>`,'pu-dlg pu-aidlg');
 const g=i=>$('#'+i,d),op=$('#ai-op',d),n=g('ai-n'),q=g('ai-q'),u=g('ai-u'),pr=g('ai-p'),dp=g('ai-dp'),da=g('ai-da'),gs=g('ai-g'),er=g('ai-e'),sug=g('ai-sug');
 const cur=()=>({qty:q.value,price:pr.value,rate:S.tax?S.rate:0,disc:dp.value,discType:'pct',taxMode:S.mode});
 const calc=()=>{const c=calcLine(cur(),S.mode);da.value=c.disc>0?c.disc.toFixed(2):'';g('ai-tt').value=S.tax&&c.tax>0?c.tax.toFixed(2):'';
  g('ai-sub').textContent=R(c.base);g('ai-tr').hidden=!S.tax;g('ai-mw').hidden=!S.tax;g('ai-ml').textContent=S.mode==='incl'?'Inclusive':'Exclusive';sw(g('ai-mt'),S.mode==='incl');g('ai-tot').textContent=R(c.total)};
 const sw=(b,on)=>{b.classList.toggle('on',on);b.setAttribute('aria-checked',on)};
 const paintSw=()=>{sw(g('ai-ot'),S.ot);sw(g('ai-tx'),S.tax);g('ai-txl').textContent=S.tax?'With Tax':'Without Tax';sw(g('ai-tx'),S.tax);g('ai-txc').classList.toggle('on',S.tax);n.placeholder=S.ot?'Enter item name':'Type to search or scan…';g('ai-full').hidden=S.ot;g('ai-oo').hidden=!S.ot;g('ai-scan').hidden=S.ot;g('ai-ots').textContent=S.ot?'Name + Price only':'Quick one-off entry';if(S.ot)sug.hidden=true;calc()};
 const fillFrom=it=>{S.itemId=it.id;n.value=it.name;S.name=it.name;if(it.unit){if(![...u.options].some(o=>o.value===it.unit))u.add(new Option(it.unit,it.unit));u.value=it.unit}
  pr.value=num(it.purchasePrice)?String(it.purchasePrice):pr.value;const r=gstOf(it);S.tax=r>0;S.rate=r;if(r>0)S.mode=it.purchasePriceTaxMode==='withTax'?'incl':FORM.taxMode;if(![...gs.options].some(o=>+o.value===r))gs.add(new Option(r?r+'%':'None',r));gs.value=String(r);sug.hidden=true;paintSw()};
 const showSug=()=>{if(S.ot){sug.hidden=true;return}const v=n.value.trim().toLowerCase();
  const a=items.filter(i=>(i.name+' '+(i.itemCode||'')+' '+(i.barcode||'')).toLowerCase().includes(v));
const head=`<div class="pu-sug-head"><span>Saved Items</span>${edit?'':`<button type="button" class="b" data-pu="newitem">${ic('plus')}New Item</button>`}</div>`;
const list=a.length?a.map(i=>`<button type="button" class="pu-opt" data-aiid="${esc(i.id)}"><span><b>${esc(i.name)}</b><br><small class="mut">stock ${esc(i.stockQuantity??i.stock??'?')} ${esc(i.unit||'')} · ${R(i.purchasePrice)} · GST ${esc(gstOf(i))}%</small></span></button>`).join(''):`<p class="mut pu-hint">No matching item in your inventory. Turn on “One Time Item” for a one-off entry.</p>`;
sug.innerHTML=head+list;sug.hidden=false;A.icons()};
 n.value=S.name;q.value=S.qty;pr.value=S.price;op.value=S.price;dp.value=S.pct;gs.value=String(S.rate);paintSw();
 g('ai-ot').addEventListener('click',()=>{S.ot=!S.ot;if(S.ot){S.itemId='';if(pr.value&&!op.value)op.value=pr.value}else if(op.value&&!pr.value)pr.value=op.value;paintSw();setTimeout(()=>n.focus(),0)});
 g('ai-tx').addEventListener('click',()=>{S.tax=!S.tax;paintSw()});g('ai-mt').addEventListener('click',()=>{S.mode=S.mode==='incl'?'excl':'incl';calc()});
 gs.addEventListener('change',()=>{S.rate=+gs.value;calc()});
 n.addEventListener('input',()=>{S.name=n.value;if(S.itemId){const it=items.find(i=>i.id===S.itemId);if(!it||it.name!==n.value)S.itemId=''}showSug();er.textContent=''});
 n.addEventListener('focus',showSug);
 sug.addEventListener('click',e=>{const b=e.target.closest("[data-aiid]");if(b){const it=items.find(i=>i.id===b.dataset.aiid);if(it)fillFrom(it)}});
 [q,pr,op].forEach(e=>e.addEventListener('input',()=>{er.textContent='';calc()}));
 dp.addEventListener('input',()=>{er.textContent='';calc()});
 g('ai-scan').addEventListener('click',()=>scanDlg(it=>{if(S.ot){S.ot=false}fillFrom(it)}));
 d.addEventListener('close',()=>{});setTimeout(()=>n.focus(),30);
 $('form',d).addEventListener('submit',e=>{e.preventDefault();const name=n.value.trim(),qty=S.ot?(edit?num(S.qty)||1:1):num(q.value),price=num(S.ot?op.value:pr.value),dv=num(dp.value)||0,c=calcLine(cur(),S.mode),fail=(m,el)=>{er.textContent=m;if(el)el.focus()};
  if(!name)return fail('Enter the item name.',n);
  let it=null;if(!S.ot){it=items.find(i=>i.id===S.itemId)||items.find(i=>i.name.trim().toLowerCase()===name.toLowerCase());if(!it)return fail('Pick an item from your inventory, or turn on “One Time Item” for a one-off entry.',n)}
  if(S.ot){if(price==null||price<0)return fail('Enter the price.',op)}else{
  if(!(qty>0)||!Number.isInteger(qty))return fail('Quantity must be a whole number above 0.',q);
  if(price==null||price<0)return fail('Enter the rate (price per unit).',pr);
  if(dv<0||dv>100)return fail('Discount must be between 0 and 100%.',dp)}
  const line={itemId:it?it.id:'',oneTime:S.ot,name:it?it.name:name,category:it?(it.category||''):'',unit:S.ot?'':u.value,qty,price,disc:S.ot?0:dv,discType:'pct',rate:S.ot||!S.tax?0:S.rate,taxMode:S.ot?FORM.taxMode:S.mode};FORM.dirty=true;
  if(edit)FORM.lines[idx]={...FORM.lines[idx],...line};
  else{const ex=it&&FORM.lines.find(l=>l.itemId===it.id&&!l.oneTime);if(ex){ex.qty=(num(ex.qty)||0)+qty;toast('Quantity added to the existing item')}else FORM.lines.push(line)}
  d.close();paint('top','items','pay')})}
/* ---- save ---- */
function validate(){const F=FORM,t=T(),paid=paidVal(t),party=partyById(F.partyId),ph=F.phone.trim(),A_=window.JoynAuth;
 if(!F.date)return['Choose the purchase date.','pf-date'];
 if(F.oneTime){if(!F.name.trim())return['Enter the party name.','pf-name']}
 else if(!F.partyId||(!party&&F.mode==='new'))return['Select a party.','pu-party'];
 if(F.due&&F.due<F.date)return['Due date cannot be before the purchase date.','pf-due'];
 if(!F.lines.length)return['Add at least one item.',null];
 for(let i=0;i<F.lines.length;i++){const l=F.lines[i],q=num(l.qty),p=num(l.price),d=num(l.disc)||0;
  if(!(q>0)||!Number.isInteger(q))return[`${l.name}: quantity must be a whole number above 0 (stock is kept in whole units).`,'pl-q'+i];
  if(p==null||p<0)return[`${l.name}: price cannot be negative.`,'pl-p'+i];if(d<0||(l.discType==='pct'&&d>100))return[`${l.name}: discount is not valid.`,'pl-d'+i];
  if(l.discType==='amt'&&d>q*p+0.005)return[`${l.name}: discount cannot exceed the line amount.`,'pl-d'+i]}
 if(F.paidOn&&(paid<0||paid>t.total+0.005))return['Paid amount must be between 0 and the total.','pf-paid'];
 return null}
function buildBody(party){const F=FORM,t=T(),paid=paidVal(t),ph=F.phone.replace(/\D/g,'').slice(-10),lines=t.rows.map((x,i)=>{const l=F.lines[i];return{id:l.itemId,itemId:l.itemId,name:l.name,itemName:l.name,category:l.category||'',unit:l.unit||'',qty:+l.qty,quantity:+l.qty,price:+l.price,unitPrice:+l.price,
  oneTime:!!l.oneTime,discount:num(l.disc)||0,discountType:l.discType==='pct'?'percent':'amount',discountAmount:x.disc,gstRate:+l.rate,taxMode:l.taxMode||F.taxMode,taxableAmount:x.taxable,taxAmount:x.tax,amount:x.total}});
 const b={date:F.date,dueDate:F.due||F.date,partyId:party?party.id:'',partyName:party?party.name:F.name.trim(),items:lines,totalAmount:t.total,taxMode:F.taxMode,isOneTimeSupplier:F.oneTime,partyPhone:party?(party.contactNumber||''):'',paymentType:F.payType,
  paidAmount:r2(paid),balanceAmount:r2(Math.max(0,t.total-paid)),stateOfSupply:F.state,description:F.note.trim(),termsAndConditions:F.terms.trim()};if(F.orderNoCustom)b.orderNo=F.orderNo;return b}
async function afterWrite(){Live.invalidate();D.orders=D.norm=D.items=D.parties=null;DET=null;if(window.JoynSync&&window.JoynSync.advance)try{await window.JoynSync.advance()}catch(e){}
 const L=window.JoynLiveModules;if(L&&L.refreshAll)try{await L.refreshAll()}catch(e){}}
async function save(again_){const F=FORM;if(!F||F.saving)return;const cap=CAP(),bad=validate(),er=()=>$id('pu-err'),ed=F.mode==='edit';
 const fail=(m,f)=>{F.err=m;if(er())er().textContent=m;const e=f&&$id(f);if(e)e.focus()};if(bad)return fail(bad[0],bad[1]);F.err='';if(er())er().textContent='';
 if(ed&&!cap.update){return fail('The server cannot update purchases yet (backend pending). See the note at the top of this page.')}
 if(F.files.length&&!cap.attachments&&!await ask(`${F.files.length} attachment${F.files.length>1?'s':''} cannot be uploaded yet (backend pending). Save the purchase without ${F.files.length>1?'them':'it'}?`,'Save anyway'))return;
 const party=partyById(F.partyId);if(!ed&&F.partyId&&!party)return fail('The selected party is no longer available. Select another party.');
 F.saving=true;paint('bar');const body=buildBody(party),before=new Set((D.norm||[]).map(o=>o.id));let saved=null,payMsg='';
 try{
  if(ed)saved=(await Api.request('/purchases/orders/'+encodeURIComponent(F.id),{method:'PUT',body:{...body,id:F.id}})).order||{id:F.id};
  else{try{const r=await Api.request('/purchases/orders',{method:'POST',body});saved=r.order||r.purchase||r.data||r}
   catch(e){if(['network','timeout','server'].includes(e.kind)){/* outcome unknown: look for the order before reporting failure */
     const d=await SRC.orders().catch(()=>null),f=d&&rowsOf(d,KEY.orders).find(r=>!before.has(r.id)&&String(r.partyName||'')===body.partyName&&Math.abs((num(r.totalAmount)||0)-body.totalAmount)<0.005);if(f)saved=f;else throw e}else throw e}}
  const t=T(),paid=paidVal(t);
  if(!ed&&F.paidOn&&paid>0&&!cap.paidOnPurchase){if(party){try{await Api.request('/payments',{method:'POST',body:{partyId:party.id,partyName:party.name,partyPhone:party.contactNumber||'',amount:r2(paid),paymentDate:F.date,paymentMode:F.payType==='Bank Transfer'?'Bank Transfer':F.payType,isPaymentOut:1}})}
   catch(e){payMsg=' The purchase was saved, but the payment could not be recorded: '+apiMsg(e)+' Record it from the purchase page.'}}}
  const no=saved&&pick(saved,['orderNo','purchaseNumber']),diff=!ed&&F.orderNoCustom&&no!=null&&Number(no)!==Number(F.orderNo);
  toast((ed?'Purchase updated':`Purchase #${no??''} saved`)+(diff?` (the server assigned #${no})`:'')+payMsg,!!payMsg);
  const wasNew=!ed;await afterWrite();FORM=null;if(again_&&wasNew){FORM=newForm();FORM.bizId=Api.businessId();A.route();load('orders');load('items');load('parties')}else go(ed&&saved&&saved.id?'/purchases/'+saved.id:'/purchases')
 }catch(e){F.saving=false;if(FORM===F){paint('bar');fail(['timeout','network'].includes(e.kind)?'Could not confirm the save. Check the purchase list before trying again — it may already be saved. Retrying is safe: the same request id is reused.':apiMsg(e))}}}
const discard=async()=>{if(FORM&&FORM.dirty&&!await ask('Discard this purchase? Everything you entered will be lost.','Discard'))return;const e=FORM&&FORM.mode==='edit'?FORM.id:'';FORM=null;go(e?'/purchases/'+e:'/purchases')};

/* =============================== DETAILS =============================== */
function detailPage(id){load('parties');if(!DET||DET.id!==id){DET={id,o:null,err:null};const my=Api.epoch(),d0=DET;
  Api.request('/purchases/orders/'+encodeURIComponent(id)).then(r=>{if(my!==Api.epoch()||DET!==d0)return;const o=nOrder(r.order||r.purchase||r.data||r);
   if(!o.id||(o.businessId&&o.businessId!==Api.businessId()))throw{kind:'http',status:404,message:'Purchase not found.'};d0.o=o;again();if(PRINT_AFTER===id){PRINT_AFTER='';setTimeout(printIt,500)}}).catch(e=>{if(e.kind==='stale'||my!==Api.epoch()||DET!==d0)return;d0.err=e;again()})}
 if(DET.err)return`<div class="hd"><h1 class="pt" style="margin:0">Purchase</h1></div><div class="card">${emptyS('search','Purchase not found',esc(apiMsg(DET.err)))}<p style="text-align:center"><button class="b dk" data-go="/purchases">Back to purchase orders</button></p></div>`;
 if(!DET.o)return'<div class="hd"><h1 class="pt" style="margin:0">Purchase</h1></div><div class="card sk" role="status" aria-busy="true"><span class="sr">Loading…</span><i></i><i></i><i></i><i></i></div>';
 const o=DET.o,mode=o.taxMode==='incl'||o.lines.some(l=>l.taxMode==='incl')?'incl':'excl',t=calcAll(o.lines,mode),adj=r2(o.total-t.total),party=partyById(o.partyId),cap=CAP(),st=statusOf(o),bal=o.paid==null?null:Math.max(0,r2(o.total-o.paid));
 const pbal=party?num(party.currentBalance):null;
 const sub=[o.party||'—',dmy(o.date)].filter(Boolean).join(' • '),qty=t.qty;
 const row=(ico,cls,l,v)=>v?`<div class="pu-row pu-ro"><span class="pu-ri ${cls}">${ic(ico)}</span><b>${l}</b><span class="v">${esc(v)}</span></div>`:'';
 const stc=dueState(o),kv=(l,v)=>`<div class="kv"><span>${l}</span><b>${v}</b></div>`,phone=(party&&party.contactNumber)||o.phone||'',taxable=t.taxable,
  subl=[o.party||'—',dmy(o.date),o.payType||'',o.state||''].filter(Boolean).join(' • ')+(o.due?` • Due ${dmy(o.due)}`:''),
  tbl=A.table(['#','Item','>Qty','>Price','>Disc.','>Tax','>Amount'],o.lines.map((l,n)=>{const x=calcLine(l,mode),amt=l.amount!=null?l.amount:x.total;return{c:[n+1,`<b>${esc(l.name)}</b>${l.category?`<br><small class="mut">${esc(l.category)}</small>`:''}`,`${esc(l.qty)} ${esc(l.unit||'')}`,R(l.price),x.disc?R(x.disc):'—',`${esc(l.rate)}%${x.tax?`<br><small class="mut">${R(x.tax)}</small>`:''}`,R(amt)]}}),emptyS('package','No item details','This purchase has no line items.')),
  tiles=bal==null?`<div class="dk">${ic('receipt')}Total<b>${R(o.total)}</b></div><div>${ic('package')}Items<b>${o.lines.length}</b></div><div>${ic('layers')}Qty<b>${esc(qty)}</b></div>`:`<div class="dk">${ic('receipt')}Total<b>${R(o.total)}</b></div><div>${ic('wallet')}Paid<b>${R(o.paid||0)}</b></div><div class="${bal>0.005?'or':''}">${ic('trending-up')}Balance Due<b>${R(bal)}</b></div>`;
 return`<div class="pu-form slx2 pu-det"><header class="pu-hero"><div class="pu-hrow"><button type="button" class="ib" data-go="/purchases" aria-label="Back to purchase orders">${ic('arrow-left')}</button><div class="pu-hbtn"><button type="button" class="ib" data-pu="edit" aria-label="Edit purchase" title="Edit">${ic('pencil')}</button><button type="button" class="ib" data-pu="del" aria-label="Delete purchase" title="Delete">${ic('trash-2')}</button></div></div>
 <h1>Purchase Order #${esc(o.no??'—')} ${st?`<span class="pu-st ${stc}">${esc(st)}</span>`:''}</h1><p class="pu-hsub">${esc(subl)}</p>
 <div class="pu-tiles">${tiles}</div></header>
 <div class="pu-grid"><div class="pu-col">
 <section class="card"><div class="pu-sh"><span class="pu-oi sm">${ic('store')}</span><h2>Supplier</h2>${o.partyId?'':'<span class="chip n">One-time</span>'}</div><div class="kvs">${kv('Name',o.partyId?`<a href="#/parties/${esc(o.partyId)}">${esc(o.party||'—')}</a>`:esc(o.party||'—'))}${phone?kv('Phone',`<a href="tel:${esc(phone)}">${esc(phone)}</a>`):''}${party&&party.address?kv('Address',esc(party.address)):''}${pbal!=null?kv('Supplier balance now',`${R(Math.abs(pbal))} ${/pay/i.test(party.balanceType||'')||pbal>=0?'payable':'receivable'}`):''}</div></section>
 <section class="card"><div class="pu-sh"><span class="pu-oi sm">${ic('hash')}</span><h2>Order Details</h2></div><div class="kvs">${kv('Order number','#'+esc(o.no??'—'))}${kv('Order date',esc(dmy(o.date)))}${o.due?kv('Due date',esc(dmy(o.due))):''}${kv('Payment type',esc(o.payType||'—'))}${kv('State of supply',esc(o.state||'—'))}${kv('Prices',mode==='incl'?'Incl. GST':'Excl. GST')}</div></section>
 <section class="card pu-items"><div class="pu-ih"><span class="pu-oi sm dk">${ic('check')}</span><h2>Purchased Items (${o.lines.length})</h2></div><div class="itd">${tbl}</div><div class="itm">${o.lines.map(l=>{const x=calcLine(l,mode),amt=l.amount!=null?l.amount:x.total;return`<div class="iti"><div><b>${esc(l.name)}</b>${l.category?`<small class="mut"> · ${esc(l.category)}</small>`:''}<div class="mut">${esc(l.qty)}${l.unit?' '+esc(l.unit):''} × ${R(l.price)}${x.disc?' · Disc '+R(x.disc):''}${l.rate?' · GST '+esc(l.rate)+'% ('+R(x.tax)+')':''}</div></div><b>${R(amt)}</b></div>`}).join('')||emptyS('package','No item details','This purchase has no line items.')}</div></section>
 ${o.note||o.terms||o.files.length?`<section class="card">${o.note?`<div class="pu-sh"><span class="pu-oi sm">${ic('file-text')}</span><h2>Description / Note</h2></div><p class="ptxt">${esc(o.note)}</p>`:''}${o.terms?`<div class="pu-sh" style="margin-top:12px"><span class="pu-oi sm">${ic('gavel')}</span><h2>Terms &amp; Conditions</h2></div><p class="ptxt">${esc(o.terms)}</p>`:''}${o.files.length?`<div class="pu-sh" style="margin-top:12px"><span class="pu-oi sm">${ic('paperclip')}</span><h2>Attachments</h2></div><ul class="pu-files">${o.files.map(f=>`<li>${ic('paperclip')}<span>${esc(f.name||f.url||'Attachment')}</span></li>`).join('')}</ul>`:''}</section>`:''}
 </div><div class="pu-col"><section class="card"><div class="pu-sh"><span class="pu-oi sm">${ic('receipt')}</span><h2>Payment Summary</h2></div>
  <div class="pu-brk"><div class="tot"><span>Subtotal</span><b>${R(t.sub)}</b></div><div class="tot"><span>Discount</span><b>− ${R(t.disc)}</b></div><div class="tot"><span>Taxable value</span><b>${R(taxable)}</b></div><div class="tot"><span>GST${mode==='incl'?' (included)':''}</span><b>${R(t.tax)}</b></div>${Math.abs(adj)>0.005?`<div class="tot"><span>Adjustment</span><b>${adj<0?'− ':''}${R(Math.abs(adj))}</b></div>`:''}<div class="tot"><span>Total Qty</span><b>${esc(qty)}</b></div><div class="tot"><span>Effective Tax Rate</span><b>${taxable>0?r2(t.tax/taxable*100):0}%</b></div></div>
  <div class="pu-total"><div><b>Total Amount</b></div><span class="pu-amt">${R(o.total)}</span></div>
  ${o.paid!=null?`<div class="tot"><span>Paid</span><b>${R(o.paid)}</b></div><div class="pu-bal ${bal>0.005?'due':'ok'}">${ic(bal>0.005?'clock':'check')}<span>${bal>0.005?'Balance Due':'Paid in Full'}</span><b>${R(bal)}</b></div>`:'<p class="mut pu-hint">The server does not record a paid amount against a purchase. Payments made to this supplier are under <a href="#/payments">Payments</a>.</p>'}</section>
 <p class="mut pu-hint noprint">Stock and the supplier balance were updated by the server when this purchase was created.</p>
 <div class="pu-bar noprint pu-act"><button type="button" class="b" data-pu="edit">${ic('pencil')}Edit</button><button type="button" class="b dk pu-save" data-pu="share">${ic('share-2')}Share Order</button><button type="button" class="ib" data-pu="dmenu" aria-label="More actions">${ic('ellipsis-vertical')}</button></div>
 </div></div></div>`}
/* ---- share / print / pay / delete ---- */
function shareText(o){const biz=A.bizName?A.bizName():'',mode=o.taxMode==='incl'?'incl':'excl',t=calcAll(o.lines,mode),adj=r2(o.total-t.total),party=partyById(o.partyId);
 const L=[`*Purchase Order #${o.no}*`,biz?`${biz}`:'',`Date: ${dmy(o.date)}${o.due?`   Due: ${dmy(o.due)}`:''}`,`Supplier: ${o.party}${(party&&party.contactNumber)||o.phone?' ('+((party&&party.contactNumber)||o.phone)+')':''}`,'','Items:'];
 o.lines.forEach((l,i)=>{const x=calcLine(l,mode);L.push(`${i+1}. ${l.name} — ${l.qty} ${l.unit} × ${R(l.price)}${x.disc?`, disc ${R(x.disc)}`:''}, GST ${l.rate}% = ${R(l.amount!=null?l.amount:x.total)}`)});
 L.push('',`Subtotal: ${R(t.sub)}`);if(t.disc)L.push(`Discount: −${R(t.disc)}`);L.push(`GST: ${R(t.tax)}`);if(Math.abs(adj)>0.005)L.push(`Adjustment: ${R(adj)}`);L.push(`*Total: ${R(o.total)}*`);
 if(o.paid!=null)L.push(`Paid: ${R(o.paid)}`,`Balance: ${R(Math.max(0,o.total-o.paid))}`);if(o.note)L.push('',`Note: ${o.note}`);if(o.terms)L.push('',`Terms:\n${o.terms}`);return L.filter((x,i,a)=>!(x===''&&a[i-1]==='')).join('\n')}
function shareDlg(){const o=DET&&DET.o;if(!o)return;const txt=shareText(o),party=partyById(o.partyId),ph=String((party&&party.contactNumber)||o.phone||'').replace(/\D/g,'').slice(-10),wa=`https://wa.me/${ph?'91'+ph:''}?text=${encodeURIComponent(txt)}`,bal=balOf(o),tile=(k,i,l)=>`<button type="button" class="shbtn" data-sh="${k}">${ic(i)}<span>${l}</span></button>`;
 const d=dlg(`<form method="dialog" class="shs"><header><h3>Share purchase</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb"><div class="shsum"><div><small>#${esc(o.no)}</small><b>${esc(o.party||'Supplier')}</b></div><div class="r"><small>${bal>0.005?'Balance due':'Paid in full'}</small><b>${R(bal>0.005?bal:o.total)}</b></div></div>
 <div class="shgrid"><a class="shbtn shwa" href="${esc(wa)}" target="_blank" rel="noopener noreferrer">${ic('message-circle')}<span>WhatsApp</span></a>${navigator.share?tile('native','share-2','Share…'):''}${tile('print','printer','Print / PDF')}${tile('copy','copy','Copy message')}</div>
 ${ph?'':'<p class="mut" style="font-size:13px">No phone number on file: WhatsApp will let you choose the contact.</p>'}<details class="shdet"><summary>Message preview</summary><pre class="shmsg" id="pu-sp">${esc(txt)}</pre></details></div></form>`);
 d.addEventListener('click',async ev=>{const b=ev.target.closest('[data-sh]');if(!b)return;const k=b.dataset.sh;
  if(k==='copy'){try{await navigator.clipboard.writeText(txt);toast('Message copied')}catch(e){const s=window.getSelection(),r=document.createRange(),pre=$('#pu-sp',d);const det=$('.shdet',d);if(det)det.open=true;r.selectNodeContents(pre);s.removeAllRanges();s.addRange(r);toast('Press Ctrl+C to copy',1)}}
  else if(k==='native'){try{await navigator.share({title:`Purchase #${o.no}`,text:txt})}catch(e){}}
  else if(k==='print'){d.close();if(location.hash==='#/purchases/'+o.id)printIt();else{PRINT_AFTER=o.id;DET=null;go('/purchases/'+o.id)}}})}
function printIt(){const o=DET&&DET.o;if(!o)return;const t=document.title;document.title=`Purchase-${o.no}-${(o.party||'').replace(/[^\w]+/g,'_')}`;const back=()=>{document.title=t;window.removeEventListener('afterprint',back)};window.addEventListener('afterprint',back);window.print()}
function payDlg(){const o=DET&&DET.o;if(!o)return;const party=partyById(o.partyId);if(!party){toast('One-time suppliers have no ledger. Payments can only be recorded for a saved supplier.',1);return}
 const sug=o.paid!=null?Math.max(0,r2(o.total-o.paid)):'',d=dlg(`<form novalidate><header><h3>Record payment to ${esc(party.name)}</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb"><p class="mut" style="font-size:13px">Recorded as a Payment OUT to this supplier. The server does not link payments to a single purchase; it reduces the supplier's balance.</p>
 <label class="lab req" for="rp-a">Amount</label><input id="rp-a" class="inp" type="number" step="any" min="0" inputmode="decimal" value="${esc(sug)}"><label class="lab req" for="rp-d">Date</label><input id="rp-d" class="inp" type="date" value="${today()}"><label class="lab" for="rp-m">Payment mode</label><select id="rp-m" class="inp">${PAYT.map(x=>`<option>${x}</option>`).join('')}</select><div class="er" id="rp-e" role="alert" style="padding:6px 0"></div></div><footer><button type="button" class="b" data-x>Cancel</button><button class="b dk" data-submit>Record payment</button></footer></form>`,'pu-dlg');
 let busy=false;$('form',d).addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const a=num($('#rp-a',d).value),er=$('#rp-e',d);if(!(a>0)){er.textContent='Enter an amount above 0.';return}if(!$('#rp-d',d).value){er.textContent='Choose a date.';return}
  busy=true;$('[data-submit]',d).disabled=true;try{await Api.request('/payments',{method:'POST',body:{partyId:party.id,partyName:party.name,partyPhone:party.contactNumber||'',amount:r2(a),paymentDate:$('#rp-d',d).value,paymentMode:$('#rp-m',d).value,isPaymentOut:1}});d.close();toast('Payment recorded');await afterWrite();again()}
  catch(x){er.textContent=apiMsg(x);busy=false;$('[data-submit]',d).disabled=false}})}
function pendingDlg(title,msg,spec){dlg(`<form method="dialog"><header><h3>${esc(title)}</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb"><p>${msg}</p><p class="mut" style="font-size:13px">Backend requirement: <code>${esc(spec)}</code>. The screen is ready and will work as soon as the server provides it and <code>PURCHASE_API</code> is enabled in <code>js/config.js</code>. See docs/PURCHASE-BACKEND-REQUIREMENTS.md.</p></div><footer><button class="b dk" data-x>OK</button></footer></form>`,'pu-dlg')}
async function del(){const o=DET&&DET.o;if(!o)return;if(!CAP().remove)return pendingDlg('Delete is not available yet','The server has no way to delete a purchase, and it must reverse stock and the supplier balance when it does. Nothing was changed.','DELETE /purchases/orders/:id');
 if(!await ask(`Delete purchase #${o.no}? The server reverses its stock and supplier balance. This cannot be undone.`,'Delete'))return;
 try{await Api.request('/purchases/orders/'+encodeURIComponent(o.id),{method:'DELETE'});toast('Purchase deleted');await afterWrite();go('/purchases')}catch(e){toast(e.status===409?(e.message||'This purchase cannot be deleted (stock would go negative).'):apiMsg(e),1)}}

/* =============================== events =============================== */
const ACT={
 refresh:()=>{D.orders=D.norm=null;load('orders',true);load('parties',true);again()},retry:k=>retry(k),filters:()=>{UI.showF=!UI.showF;again()},clear:()=>{Object.assign(UI,{q:'',no:'',ds:'',of:'',ot:'',df:'',dt:'',amin:'',amax:'',page:1});again()},
 open:id=>go('/purchases/'+id),rprint:id=>{PRINT_AFTER=id;DET=null;go('/purchases/'+id)},rshare:id=>withOrder(id,()=>shareDlg()),
 rmenu:id=>{const o=byId(id);if(!o)return;dlg(`<div class="pu-sheet"><span class="pu-grab"></span><p class="pu-mt"><b>${esc(o.party||'Purchase')}</b> <span class="mut">#${esc(o.no)}</span></p><button class="pu-opt" data-pu="rview:${esc(id)}">${ic('eye')}View details</button><button class="pu-opt" data-pu="redit:${esc(id)}">${ic('pencil')}Edit</button><button class="pu-opt" data-pu="rpay:${esc(id)}">${ic('wallet')}Record payment</button><button class="pu-disc" data-pu="rdel:${esc(id)}">${ic('trash-2')}Delete</button></div>`,'pu-dlg pu-sheetd')},
 rview:id=>{closeSheets();go('/purchases/'+id)},redit:id=>{closeSheets();go(`/purchases/${id}/edit`)},rpay:id=>{closeSheets();withOrder(id,()=>payDlg())},rdel:id=>{closeSheets();withOrder(id,()=>del())},
 sort:()=>{dlg(`<div class="pu-sheet"><span class="pu-grab"></span><p class="pu-mt"><b>Sort by</b></p>${SORTS.map(([v,l])=>`<button class="pu-opt ${UI.sort===v?'on':''}" data-pu="sort-set:${v}">${l}${UI.sort===v?ic('check'):''}</button>`).join('')}</div>`,'pu-dlg pu-sheetd')},
 'sort-set':v=>{UI.sort=v;UI.page=1;closeSheets();again()},
 lfs:()=>{LFD=lfSheet()},lft:k=>{if(LF.includes(k)){LF=LF.filter(x=>x!==k);Object.assign(UI,LF_CLEAR[k])}else LF=LF_ALL.map(x=>x[0]).filter(x=>x===k||LF.includes(x));lfSave();if(LFD&&LFD.open)LFD.refreshRows();UI.page=1;again()},
 page:n=>{UI.page=+n;const l=$id('pu-list');if(l){l.innerHTML=listBody();A.icons()}},
 back:()=>discard(),menu:()=>{const d=dlg(`<div class="pu-sheet"><span class="pu-grab"></span><button class="pu-disc" data-pu="discard">${ic('trash-2')}Discard</button></div>`,'pu-dlg pu-sheetd')},discard:()=>{document.querySelectorAll('dialog.pu-sheetd').forEach(d=>d.close());discard()},
 scan:()=>scanDlg(),settings:settingsDlg,orderno:()=>{if(FORM.mode==='new')orderNoDlg()},
 onetime:()=>{FORM.oneTime=!FORM.oneTime;FORM.dirty=true;if(FORM.oneTime)FORM.partyId='';paint('party','top','pay')},
 party:()=>{const d=picker('Select party',`<input class="inp" data-pq-d="party" placeholder="Search parties" aria-label="Search parties" autocomplete="off"><div class="pu-olist" id="pu-plist">${partyList('')}</div>`);setTimeout(()=>$('input',d).focus(),30)},
 'party-set':id=>{FORM.partyId=id;FORM.oneTime=false;FORM.dirty=true;document.querySelectorAll('dialog.pu-dlg').forEach(d=>d.close());paint('party','top')},'party-add':()=>{document.querySelectorAll('dialog.pu-dlg').forEach(d=>d.close());go('/parties')},
 items:()=>aiDlg(-1),'item-edit':i=>aiDlg(+i),
 newitem:()=>{
  resumeAddItem = true;
  window.JoynItemReturnPath='/purchases/new';
  document.querySelectorAll('dialog.pu-dlg').forEach(d=>d.close());
  go('/items/new');
},
 'item-add':(id,q)=>{const a=addItem(id,1);const l=$id('pu-ilist');if(l){const s=$('[data-pq-d="items"]');l.innerHTML=itemList(s?s.value:'');A.icons()}if(a&&q)toast('Item added')},
 rm:i=>{FORM.lines.splice(+i,1);FORM.dirty=true;paint('items','top','pay')},
 paytype:()=>{const bk=bankAcct(),opts=[['Cash','indian-rupee','g'],['Cheque','receipt','o'],['Bank Transfer','landmark','n'],...(bk?[[bk,'landmark','n']]:[])];
  dlg(`<div class="pu-sheet"><span class="pu-grab"></span><div class="pu-sht"><h2>Payment Type</h2><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></div><div class="pu-shl">${opts.map(([v,i,c])=>`<button class="pu-pt ${FORM.payType===v?'on':''}" data-pu="paytype-set:${esc(v)}"><span class="pu-ri ${c}">${ic(i)}</span><b>${esc(v)}</b>${FORM.payType===v?ic('check'):''}</button>`).join('')}</div><div class="pu-shl pu-shl2"><button class="pu-pt" data-pu="bank-add"><span class="pu-ri n sm">${ic('plus')}</span><b>Add Bank A/c</b></button></div></div>`,'pu-dlg pu-sheetd')},'bank-add':()=>{closeSheets();window.open(location.href.split('#')[0]+'#/settings/profile','_blank','noopener');toast('Bank details are added in Business Profile (opened in a new tab). Refresh this page afterwards to pick the account here.')},
 'paytype-set':v=>{FORM.payType=v;FORM.dirty=true;document.querySelectorAll('dialog.pu-dlg').forEach(d=>d.close());paint('more')},
 state:()=>{const d=picker('State of Supply',`<input class="inp" data-pq-d="state" placeholder="Search state" aria-label="Search state" autocomplete="off"><div class="pu-olist" id="pu-slist">${stateList('')}</div>`);setTimeout(()=>$('input',d).focus(),30)},
 'state-set':i=>{FORM.state=i==='-'?'':STATES[+i];FORM.dirty=true;document.querySelectorAll('dialog.pu-dlg').forEach(d=>d.close());paint('more')},
 'terms-toggle':()=>dlg(`<div class="pu-sheet"><span class="pu-grab"></span><h2 class="pu-shc">Terms &amp; Conditions</h2><div class="pu-shl"><button class="pu-pt" data-pu="terms-saved">${ic('bookmark')}<b>Select saved T&amp;C</b></button><button class="pu-pt" data-pu="terms-edit">${ic('file-pen-line')}<b>Add terms &amp; Conditions</b></button><button class="pu-pt" data-pu="terms-none">${ic('ban')}<b>None</b></button></div></div>`,'pu-dlg pu-sheetd'),'terms-none':()=>{FORM.terms='';FORM.dirty=true;closeSheets();paint('more')},'terms-edit':()=>{closeSheets();textDlg('Terms & Conditions',FORM.terms,v=>{FORM.terms=v;FORM.dirty=true;paint('more')})},
 'terms-saved':()=>{closeSheets();const a=savedTerms();picker('Saved T&C',a.length?`<div class="pu-olist"><button class="pu-opt" data-pu="terms-set:all"><span><b>Use all saved terms</b><br><small class="mut">${a.length} line${a.length>1?'s':''} from your business profile</small></span></button>${a.map((x,i)=>`<button class="pu-opt" data-pu="terms-set:${i}"><span>${esc(x)}</span></button>`).join('')}</div>`:'<p class="mut">No saved terms were found on this business. Use “Add terms &amp; Conditions” to type your own.</p>')},
 'terms-set':i=>{const a=savedTerms();FORM.terms=i==='all'?a.join('\n'):a[+i]||'';FORM.dirty=true;document.querySelectorAll('dialog.pu-dlg').forEach(d=>d.close());paint('more')},
 file:k=>{const e=$id(k==='img'?'pu-fimg':'pu-fdoc');if(e)e.click()},'file-rm':i=>{FORM.files.splice(+i,1);paint('more')},
 'tot-reset':()=>{FORM.totOv=null;FORM.dirty=true;paint('pay','top')},save:()=>save(false),'save-new':()=>save(true),
 dmenu:()=>{dlg(`<div class="pu-sheet"><span class="pu-grab"></span><button class="pu-opt" data-pu="dact:print">${ic('printer')}Print / PDF</button><button class="pu-opt" data-pu="dact:pay">${ic('wallet')}Record payment</button><button class="pu-disc" data-pu="dact:del">${ic('trash-2')}Delete</button></div>`,'pu-dlg pu-sheetd')},dact:k=>{document.querySelectorAll('dialog.pu-sheetd').forEach(d=>d.close());ACT[k]()},
 share:shareDlg,print:printIt,pay:payDlg,del,edit:()=>{if(DET&&DET.o)go(`/purchases/${DET.o.id}/edit`)}};
const stateList=q=>{q=(q||'').toLowerCase();const a=STATES.map((s,i)=>[s,i]).filter(([s])=>s.toLowerCase().includes(q));return`<button class="pu-opt" data-pu="state-set:-"><span class="mut">Not specified</span></button>`+a.map(([s,i])=>`<button class="pu-opt ${FORM.state===s?'on':''}" data-pu="state-set:${i}">${esc(s)}${FORM.state===s?ic('check'):''}</button>`).join('')};
document.addEventListener('click',e=>{const b=e.target.closest('[data-pu]');if(!b||b.disabled)return;const[n,...r]=b.dataset.pu.split(':');if(ACT[n]){e.preventDefault();ACT[n](...r)}});
function lineInput(t){const[k,i]=t.dataset.pl.split(':'),l=FORM&&FORM.lines[+i];if(!l)return;l[k]=t.value;FORM.dirty=true;paintNums()}
function onField(t,ev){const f=t.dataset.pf;if(!FORM||!f)return;FORM.dirty=true;
 if(f==='paidOn'){FORM.paidOn=t.checked;FORM.paidTouched=false;FORM.paid='';paint('pay','top');return}
 if(f==='paid'){FORM.paid=t.value;FORM.paidTouched=true;paintNums();return}
 if(f==='totOv'){FORM.totOv=t.value===''?null:t.value;paintNums();return}
 if(f==='taxMode'){FORM.taxMode=t.value;FORM.lines.forEach(l=>l.taxMode=t.value);paint('items','pay','top');return}
 FORM[f]=t.value;if(f==='name')paint('top');if(f==='date'){if(FORM.due<FORM.date||!FORM.due)FORM.due=FORM.date;const due=$id('pf-due');if(due){due.min=FORM.date;due.value=FORM.due}const s=$('.pu-hsub');if(s)s.textContent=`Order #${curNo(FORM)??'…'} • ${dmy(FORM.date)}`}}
const onAny=e=>{const t=e.target;if(!t||!t.dataset)return;
 if(t.dataset.pl)return lineInput(t);if(t.dataset.pf)return onField(t,e);
 if(t.dataset.pq){UI[t.dataset.pq]=t.value;UI.page=1;const l=$id('pu-list');if(l){l.innerHTML=listBody();A.icons()}set('pu-sum',sumText());{const st=$id('pux-stats');if(st)st.innerHTML=statsHtml()}return}
 if(t.dataset.pqD){const v=t.value,id={party:'pu-plist',items:'pu-ilist',state:'pu-slist'}[t.dataset.pqD],l=$id(id);if(l){l.innerHTML=t.dataset.pqD==='party'?partyList(v):t.dataset.pqD==='items'?itemList(v):stateList(v);A.icons()}}};
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList&&e.target.classList.contains('pu-oc2'))ACT.open(e.target.dataset.pu.split(':')[1])});document.addEventListener('input',onAny);document.addEventListener('change',e=>{const t=e.target;if(t.tagName==='SELECT'||t.type==='checkbox')onAny(e);/* text inputs are handled on 'input' only: repainting on blur would swallow the click that caused the blur */
 if(t.id==='pu-fimg'||t.id==='pu-fdoc'){const f=t.files&&t.files[0];t.value='';if(!f||!FORM)return;if(f.size>5*1024*1024){toast('Files must be 5 MB or smaller.',1);return}if(FORM.files.length>=5){toast('You can attach up to 5 files.',1);return}FORM.files.push(f);FORM.dirty=true;paint('more')}});
/* refresh-based sync (sync.js calls JoynLiveModules.refreshAll): drop caches so an Android-created purchase shows up */
const L0=window.JoynLiveModules;if(L0&&L0.refreshAll){const old=L0.refreshAll;L0.refreshAll=function(){if(!FORM){D.orders=D.norm=D.items=D.parties=null;D.err={};DET=null}return old.apply(this,arguments)}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&onPage()&&D.orders&&!FORM&&/^#\/purchases\/?$/.test(location.hash)){D.norm=D.orders=null;load('orders',true);again()}});
A.after.push(path => {
  if (path !== '/purchases/new' || !resumeAddItem) return;

  resumeAddItem = false;
  window.JoynItemReturnPath = '';

  const epoch = Api.epoch();
  SRC.items().then(data => {
    if (epoch !== Api.epoch()) return;

    D.items = rowsOf(data, KEY.items);

    if (FORM && location.hash === '#/purchases/new') {
      aiDlg(-1);
    }
  }).catch(error => {
    if (error.kind !== 'stale') toast(apiMsg(error), 1);
  });
});
window.JoynPurchase={render:path=>{const sg=path.split('/').filter(Boolean);if(sg.length===1)return listPage();if(sg[1]==='new')return formPage('new');if(sg[2]==='edit')return formPage('edit',sg[1]);return detailPage(sg[1])},calc:{line:calcLine,all:calcAll},normalize:nOrder};
})();