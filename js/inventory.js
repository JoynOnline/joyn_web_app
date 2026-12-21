/* ============================================================================
   JOYN — INVENTORY MODULE (live mode). Replaces the basic table in live-modules.js with a premium stock overview:
   clickable summary tiles, stock-health bar, "needs restocking" and "top value" panels, search / status filters / sort,
   and a status-first stock list that opens the item. Read-only: the API documents no stock-adjustment endpoint, so
   stock is changed only by sales, purchases and the Joyn app (stated on the page). Data comes from the shared
   JoynLiveModules cache (items + summary), so refresh-on-focus and change detection keep working.
   Stock rules are the same as the Items page: out = stock <= 0, low = stock <= alert level (default 5).
   ========================================================================== */
(()=>{'use strict';
const A=window.JoynApp,Api=window.JoynApi,Live=window.JoynLive,LM=window.JoynLiveModules;
if(!A||!A.LIVE||!Api||!Live||!LM||!LM.register||!LM.core)return;
const K=LM.core,{esc,ic}=A;
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const num=v=>Number(v)||0,r2=v=>Math.round(v*100)/100,R=v=>K.R(v);
const st=k=>K.ST[k]||(K.ST[k]={rows:null,raw:null,err:null,loading:false,at:0});
const PAGE=40,UI0=()=>({q:'',f:'all',sort:'stock',shown:PAGE});let UI=UI0();
Live.onReset(()=>{UI=UI0()});
const mounted=()=>!!$('#iv-root')&&/^#\/inventory(\/|$)/.test(location.hash);

/* ---------- model (same stock rules as the Items page) ---------- */
const stockOf=i=>num(i.stock!=null?i.stock:i.stockQuantity);
const minOf=i=>{const v=i.minStockAlert!=null?i.minStockAlert:i.lowStockAlert;return v==null||v===''?5:num(v)};
const cls=i=>stockOf(i)<=0?'r':(minOf(i)>0&&stockOf(i)<=minOf(i)?'o':'g');
const LBL={g:'In stock',o:'Low stock',r:'Out of stock'};
const valOf=i=>Math.max(0,stockOf(i))*num(i.purchasePrice);
const Q=v=>{const n=r2(v);return Number.isInteger(n)?String(n):String(n)};
const codeOf=i=>i.itemNo||i.itemCode||(i.itemNumber?'ITM-'+i.itemNumber:'');
const rows=()=>st('items').rows||[];
function stats(a){let units=0,val=0,low=0,out=0;a.forEach(i=>{const c=cls(i);units+=Math.max(0,stockOf(i));val+=valOf(i);if(c==='o')low++;else if(c==='r')out++});return{n:a.length,units:r2(units),val:r2(val),low,out,ok:a.length-low-out}}
function view(){const a=rows(),q=UI.q.trim().toLowerCase();let r=a.filter(i=>(!q||`${i.name||''} ${codeOf(i)} ${i.barcode||''} ${i.sku||''}`.toLowerCase().includes(q))&&(UI.f==='all'||(UI.f==='ok'&&cls(i)==='g')||(UI.f==='low'&&cls(i)==='o')||(UI.f==='out'&&cls(i)==='r')));
 const S={stock:(x,y)=>stockOf(x)-stockOf(y),stockd:(x,y)=>stockOf(y)-stockOf(x),name:(x,y)=>String(x.name||'').localeCompare(String(y.name||'')),value:(x,y)=>valOf(y)-valOf(x)};
 r=r.slice().sort(S[UI.sort]||S.stock);return{all:a,rows:r,s:stats(a)}}

/* ---------- pieces ---------- */
const tile=(c,i,l,v,sub,f)=>`<button type="button" class="iv-s ${c} ${UI.f===f?'sel':''}" data-iv="filter:${f}" aria-pressed="${UI.f===f}"><span class="iv-si">${ic(i)}</span><span class="iv-sb"><small>${l}</small><b>${v}</b><i>${sub}</i></span></button>`;
function statsHtml(v){const s=v.s;return tile('dk','package','Total items',s.n,`${Q(s.units)} units in stock`,'all')+tile('gr','indian-rupee','Stock value',R(s.val),'at purchase price','all')+tile(s.low?'or':'','triangle-alert','Low stock',s.low,s.low?'need restocking soon':'all well stocked','low')+tile(s.out?'rd':'','package-x','Out of stock',s.out,s.out?'unavailable to sell':'nothing out of stock','out')}
const chipsHtml=v=>{const s=v.s;return[['all','All items',s.n],['ok','In stock',s.ok],['low','Low stock',s.low],['out','Out of stock',s.out]].map(([k,l,n])=>`<button type="button" class="iv-chip ${k} ${UI.f===k?'on':''}" data-iv="filter:${k}" aria-pressed="${UI.f===k}">${l}<em>${n}</em></button>`).join('')};
function filtersHtml(){return`<div class="iv-fr"><label class="iv-search"><span>${ic('search')}</span><input type="search" data-ivf="q" placeholder="Search by name, code or barcode" aria-label="Search inventory" value="${esc(UI.q)}"></label><label class="iv-sort"><span>${ic('arrow-up-down')}</span><select data-ivf="sort" aria-label="Sort"><option value="stock">Stock: low to high</option><option value="stockd">Stock: high to low</option><option value="name">Name: A to Z</option><option value="value">Value: high to low</option></select></label></div><div class="iv-chips" id="iv-chips" role="group" aria-label="Stock status">${''}</div>`}
function rowHtml(i,cap){const c=cls(i),s=stockOf(i),m=minOf(i),pct=s<=0?0:Math.max(4,Math.min(100,s/(m>0?m*3:cap)*100)),code=codeOf(i);
 return`<button type="button" class="iv-row ${c}" data-go="/items/${esc(i.id)}" aria-label="${esc(i.name)}, ${LBL[c]}, ${Q(s)} ${esc(i.unit||'')} in stock"><span class="iv-st ${c}">${LBL[c]}</span><span class="iv-nm"><span class="iv-av ${c}">${esc((String(i.name||'?').trim()[0]||'?').toUpperCase())}</span><span class="iv-m"><b>${esc(i.name||'Unnamed item')}</b><small>${code?esc(code):''}${code&&i.barcode?' • ':''}${i.barcode?esc(i.barcode):''}${!code&&!i.barcode?'No code':''}</small></span></span><span class="iv-lv"><span class="iv-q"><b>${Q(s)}</b> ${esc(i.unit||'')}</span><span class="iv-pb"><i style="width:${pct}%"></i></span></span><span class="iv-c a"><small>ALERT AT</small><b>${m>0?Q(m):'—'}</b></span><span class="iv-c v"><small>STOCK VALUE</small><b>${R(valOf(i))}</b></span><span class="iv-cv" aria-hidden="true">${ic('chevron-right')}</span></button>`}
function listHtml(v){const s=st('items');if(s.err&&!s.rows)return K.errBox('items');if(!s.rows)return K.loadingBox;
 if(!v.all.length)return`<div class="iv-empty"><span>${ic('warehouse')}</span><h3>No items in inventory yet</h3><p>Add your first item to start tracking stock levels here.</p><button type="button" class="b red" data-go="/items/new">${ic('plus')}Add Item</button></div>`;
 if(!v.rows.length)return`<div class="iv-empty"><span>${ic('search')}</span><h3>No matching items</h3><p>Try a different search or switch the status filter.</p><button type="button" class="b" data-iv="reset">${ic('rotate-ccw')}Clear filters</button></div>`;
 const cap=Math.max(1,...v.all.map(stockOf)),sh=v.rows.slice(0,UI.shown),tot=v.rows.reduce((t,i)=>t+valOf(i),0);
 return`<div class="iv-tbl"><div class="iv-th" aria-hidden="true"><span>Status</span><span>Item</span><span>Stock level</span><span>Alert at</span><span>Stock value</span><span></span></div>${sh.map(i=>rowHtml(i,cap)).join('')}<div class="iv-tf"><span>${v.rows.length} item${v.rows.length===1?'':'s'}</span><b>${R(r2(tot))}</b></div></div>${v.rows.length>sh.length?`<p class="iv-more"><button type="button" class="b" data-iv="more">Show more (${v.rows.length-sh.length})</button></p>`:`<p class="iv-end">Showing all ${v.rows.length}</p>`}`}
const human=k=>String(k).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ').replace(/^./,c=>c.toUpperCase());
function serverSummary(){const s=st('summary');if(s.err&&!s.raw)return`<div class="iv-note warn">${ic('triangle-alert')}<span>The server inventory summary could not be loaded.</span></div>`;if(!s.raw)return'';let o=s.raw;o=o.summary||o.data||o;if(!o||typeof o!=='object'||Array.isArray(o))return'';const ent=Object.entries(o).filter(([,x])=>x!=null&&typeof x!=='object').slice(0,12);if(!ent.length)return'';
 return`<section class="iv-card"><div class="iv-ch"><span class="iv-ci">${ic('server')}</span><h3>Server summary</h3></div><div class="iv-kv">${ent.map(([k,x])=>`<div><span>${esc(human(k))}</span><b>${typeof x==='number'?esc(Q(x)):esc(String(x))}</b></div>`).join('')}</div></section>`}
function asideHtml(v){const s=v.s;if(!v.all.length)return`<div class="iv-note">${ic('info')}<span>Stock changes only through sales, purchases and the Joyn app. Manual stock adjustments are not available.</span></div>`;
 const pc=k=>s.n?Math.round(s[k]/s.n*100):0,need=v.all.filter(i=>cls(i)!=='g').sort((a,b)=>stockOf(a)-stockOf(b)).slice(0,6),top=v.all.slice().sort((a,b)=>valOf(b)-valOf(a)).filter(i=>valOf(i)>0).slice(0,5),mx=top.length?valOf(top[0]):1;
 return`<section class="iv-card"><div class="iv-ch"><span class="iv-ci">${ic('activity')}</span><h3>Stock health</h3></div><div class="iv-hb" role="img" aria-label="${s.ok} in stock, ${s.low} low, ${s.out} out of stock"><i class="g" style="flex:${s.ok}"></i><i class="o" style="flex:${s.low}"></i><i class="r" style="flex:${s.out}"></i></div><ul class="iv-lg"><li><i class="g"></i>In stock<b>${s.ok}</b><em>${pc('ok')}%</em></li><li><i class="o"></i>Low stock<b>${s.low}</b><em>${pc('low')}%</em></li><li><i class="r"></i>Out of stock<b>${s.out}</b><em>${pc('out')}%</em></li></ul></section>
 <section class="iv-card"><div class="iv-ch"><span class="iv-ci or">${ic('triangle-alert')}</span><h3>Needs restocking</h3>${need.length?`<button type="button" class="iv-lnk" data-iv="filter:low">View low</button>`:''}</div>${need.length?`<ul class="iv-rl">${need.map(i=>`<li><button type="button" data-go="/items/${esc(i.id)}"><span class="iv-av ${cls(i)}">${esc((String(i.name||'?').trim()[0]||'?').toUpperCase())}</span><span class="iv-rn"><b>${esc(i.name)}</b><small>Alert at ${minOf(i)>0?Q(minOf(i)):'—'} ${esc(i.unit||'')}</small></span><span class="iv-rq ${cls(i)}">${Q(stockOf(i))}<small>${esc(i.unit||'')}</small></span></button></li>`).join('')}</ul>`:`<p class="iv-ok">${ic('circle-check')}Everything is well stocked.</p>`}</section>
 ${top.length?`<section class="iv-card"><div class="iv-ch"><span class="iv-ci gr">${ic('trophy')}</span><h3>Top stock value</h3></div><ul class="iv-tp">${top.map((i,n)=>`<li><button type="button" data-go="/items/${esc(i.id)}"><span class="iv-tn">${n+1}</span><span class="iv-tb"><b>${esc(i.name)}</b><span class="iv-pb"><i style="width:${Math.max(6,valOf(i)/mx*100)}%"></i></span></span><span class="iv-tv">${R(valOf(i))}</span></button></li>`).join('')}</ul></section>`:''}
 ${serverSummary()}<div class="iv-note">${ic('info')}<span>Stock changes only through sales, purchases and the Joyn app. Manual stock adjustments are not available here.</span></div>`}

/* ---------- page ---------- */
function render(){K.ensure('items');K.ensure('summary');K.setCurk(['items','summary']);
 return`<div class="iv-wrap" id="iv-root"><header class="iv-head"><button type="button" class="iv-back" data-go="/more" aria-label="Back">${ic('arrow-left')}</button><div class="iv-tt"><h1>Inventory</h1><p id="iv-sub" aria-live="polite"></p></div><div class="iv-hb2"><button type="button" class="iv-ib" data-lm="refresh:items" aria-label="Refresh inventory" title="Refresh">${ic('refresh-cw')}</button><button type="button" class="b iv-hbtn" data-go="/items">${ic('package')}Items</button><button type="button" class="b red iv-hbtn" data-go="/items/new">${ic('plus')}Add Item</button></div></header>
 <div class="iv-stats" id="iv-stats"></div><section class="card iv-filters" id="iv-filters"></section>
 <div class="iv-grid"><div class="iv-main" id="iv-list"></div><aside class="iv-aside" id="iv-aside" aria-label="Inventory insights"></aside></div>
 <div class="iv-bar noprint"><button type="button" class="b red" data-go="/items/new">${ic('plus')}Add Item</button></div></div>`}
function paint(){if(!mounted())return;const v=view(),set=(id,h)=>{const e=$(id);if(e)e.innerHTML=h},s=st('items');
 set('#iv-stats',s.rows?statsHtml(v):'');const sb=$('#iv-sub');if(sb)sb.textContent=s.rows?`${v.s.n} item${v.s.n===1?'':'s'} • Stock value ${R(v.s.val)}`:(s.err?'Could not load':'Loading…');
 const f=$('#iv-filters');if(f){if(!f.dataset.on&&s.rows){f.innerHTML=filtersHtml();f.dataset.on='1';const sel=$('[data-ivf=sort]',f);if(sel)sel.value=UI.sort}f.hidden=!s.rows}
 set('#iv-chips',s.rows?chipsHtml(v):'');set('#iv-list',listHtml(v));set('#iv-aside',s.rows?asideHtml(v):'');A.icons()}
(A.after=A.after||[]).push(path=>{if(/^\/inventory(\/|$)/.test(path))paint()});
const refit=()=>{UI.shown=PAGE;paint()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-iv]');if(!b||!mounted())return;const i=b.dataset.iv.indexOf(':'),n=i<0?b.dataset.iv:b.dataset.iv.slice(0,i),v=i<0?'':b.dataset.iv.slice(i+1);
 if(n==='filter'){UI.f=UI.f===v&&v!=='all'?'all':v;refit()}else if(n==='more'){UI.shown+=PAGE;paint()}else if(n==='reset'){UI.q='';UI.f='all';const f=$('#iv-filters');if(f){f.dataset.on='';}refit()}});
document.addEventListener('input',e=>{const t=e.target;if(t.dataset&&t.dataset.ivf==='q'&&mounted()){UI.q=t.value;UI.shown=PAGE;const v=view(),set=(id,h)=>{const x=$(id);if(x)x.innerHTML=h};set('#iv-chips',chipsHtml(v));set('#iv-list',listHtml(v));A.icons()}});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.ivf==='sort'&&mounted()){UI.sort=t.value;refit()}});
LM.register('inventory',render);
})();