/* ============================================================================
   JOYN — HOME DASHBOARD ANALYTICS (additive; extends the existing Bento dashboard in live.js)

   DATA POLICY
   - Every figure is computed from the SAME authenticated, business-scoped list endpoints the module screens use
     (parties, items, sales/orders, purchases/orders, payments), already loaded once per business by live.js, plus
     GET /reports/profit-loss (documented startDate/endDate) for profit. No new endpoint paths are invented.
   - Nothing is fabricated: if the server does not return a field a widget needs, the widget is NOT drawn. It is
     listed in "Not shown, and why" at the bottom of the dashboard instead of showing a misleading number.
   - Date filters run in the browser on the already-loaded lists (no extra requests, no mock data). Dates are
     compared as local calendar days (browser time zone).
   ========================================================================== */
(()=>{'use strict';
const A=window.JoynApp,Api=window.JoynApi,Live=window.JoynLive,C=window.JOYN||{},CUR=C.CURRENCY||'₹';
if(!A||!Api||!Live||!Live.dataset)return;
const {esc,ic}=A;

/* ---------- small utilities ---------- */
const num=v=>{const n=typeof v==='string'?parseFloat(v):v;return typeof n==='number'&&Number.isFinite(n)?n:null};
const pick=(o,ks)=>{if(!o||typeof o!=='object')return undefined;for(const k of ks)if(o[k]!=null&&o[k]!=='')return o[k]};
const r2=v=>Math.round(v*100)/100;
const sum=(a,f)=>a.reduce((s,x)=>s+(f?f(x):x),0);
const rowsOf=(d,ks)=>{if(!d)return null;for(const k of ks)if(Array.isArray(d[k]))return d[k];if(Array.isArray(d.data))return d.data;
 if(d.data&&typeof d.data==='object'){for(const k of ks)if(Array.isArray(d.data[k]))return d.data[k]}const a=Object.values(d).find(Array.isArray);return a||[]};
const fnum=n=>Math.round(n).toLocaleString();
const body=a=>Math.abs(a-Math.round(a))<.005?Math.round(a).toLocaleString():a.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const money=v=>{const n=Number(v)||0;return(n<0?'−':'')+CUR+body(Math.abs(n))};
const r1=v=>String(Math.round(v*10)/10);
const cmp=n=>{const a=Math.abs(n),s=n<0?'−':'';return a>=1e7?s+CUR+r1(a/1e7)+'Cr':a>=1e5?s+CUR+r1(a/1e5)+'L':a>=1e3?s+CUR+r1(a/1e3)+'K':s+CUR+Math.round(a)};
const pct=(v,t)=>t>0?Math.round(v/t*100):0;

/* ---------- dates (local calendar days, 'YYYY-MM-DD') ---------- */
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parseD=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const dayKey=v=>{if(v==null||v==='')return'';const s=String(v);if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;const d=new Date(s);return isNaN(d)?'':ymd(d)};
const startOfDay=()=>{const t=new Date();t.setHours(0,0,0,0);return t};
const monday=d=>{const x=new Date(d);x.setDate(x.getDate()-((x.getDay()+6)%7));return x};
const fmtD=(d,o)=>d.toLocaleDateString(undefined,o||{day:'numeric',month:'short'});
const fmtRange=(a,b)=>a.getTime()===b.getTime()?fmtD(a,{day:'numeric',month:'short',year:'numeric'}):fmtD(a,{day:'numeric',month:'short'})+' – '+fmtD(b,{day:'numeric',month:'short',year:'numeric'});

const PRESETS=[['today','Today'],['yesterday','Yesterday'],['7d','Last 7 days'],['30d','Last 30 days'],['month','This month'],['lastmonth','Previous month'],['year','This year'],['custom','Custom']];
const SK='joyn:dx';
const S=(()=>{let s={};try{s=JSON.parse(sessionStorage.getItem(SK))||{}}catch(e){}return{preset:PRESETS.some(p=>p[0]===s.preset)?s.preset:'30d',from:s.from||'',to:s.to||'',gran:['auto','day','week','month'].includes(s.gran)?s.gran:'auto',more:{},err:''}})();
const saveS=()=>{try{sessionStorage.setItem(SK,JSON.stringify({preset:S.preset,from:S.from,to:S.to,gran:S.gran}))}catch(e){}};

/* current range + the equivalent previous range */
function rangeOf(){const t=startOfDay();let a,b,pa,pb;
 switch(S.preset){
  case'today':a=b=t;pa=pb=addDays(t,-1);break;
  case'yesterday':a=b=addDays(t,-1);pa=pb=addDays(t,-2);break;
  case'7d':a=addDays(t,-6);b=t;pa=addDays(t,-13);pb=addDays(t,-7);break;
  case'30d':a=addDays(t,-29);b=t;pa=addDays(t,-59);pb=addDays(t,-30);break;
  case'month':{a=new Date(t.getFullYear(),t.getMonth(),1);b=t;pa=new Date(t.getFullYear(),t.getMonth()-1,1);const end=new Date(t.getFullYear(),t.getMonth(),0),want=addDays(pa,t.getDate()-1);pb=want>end?end:want;break}
  case'lastmonth':a=new Date(t.getFullYear(),t.getMonth()-1,1);b=new Date(t.getFullYear(),t.getMonth(),0);pa=new Date(t.getFullYear(),t.getMonth()-2,1);pb=new Date(t.getFullYear(),t.getMonth()-1,0);break;
  case'year':a=new Date(t.getFullYear(),0,1);b=t;pa=new Date(t.getFullYear()-1,0,1);pb=new Date(t.getFullYear()-1,t.getMonth(),t.getDate());break;
  default:{let f=S.from&&/^\d{4}-\d{2}-\d{2}$/.test(S.from)?parseD(S.from):null,u=S.to&&/^\d{4}-\d{2}-\d{2}$/.test(S.to)?parseD(S.to):null;
   if(!f||!u){f=addDays(t,-29);u=t}if(f>u)[f,u]=[u,f];a=f;b=u;const n=Math.round((b-a)/864e5)+1;pb=addDays(a,-1);pa=addDays(pb,-(n-1))}}
 return{a:ymd(a),b:ymd(b),pa:ymd(pa),pb:ymd(pb),da:a,db:b,dpa:pa,dpb:pb,n:Math.round((b-a)/864e5)+1}}
const gname=g=>g==='day'?'Daily':g==='week'?'Weekly':'Monthly';
const gran=R=>S.gran==='day'&&R.n>366?'week':S.gran!=='auto'?S.gran:R.n<=31?'day':R.n<=120?'week':'month';   /* a forced daily view of more than a year would draw thousands of points: use weeks */
const keyFor=(d,g)=>g==='day'?d:g==='month'?d.slice(0,7):ymd(monday(parseD(d)));
function buckets(a,b,g){const out=[];let c=parseD(a);const e=parseD(b);
 if(g==='day'){for(;c<=e;c=addDays(c,1))out.push({key:ymd(c),label:fmtD(c)})}
 else if(g==='week'){for(c=monday(c);c<=e;c=addDays(c,7))out.push({key:ymd(c),label:fmtD(c)})}
 else{for(c=new Date(c.getFullYear(),c.getMonth(),1);c<=e;c=new Date(c.getFullYear(),c.getMonth()+1,1))out.push({key:ymd(c).slice(0,7),label:c.toLocaleString(undefined,{month:'short',year:'2-digit'})})}
 return out}
function series(rows,val,a,b,g){const bk=buckets(a,b,g),m=new Map(bk.map(x=>[x.key,0]));
 rows.forEach(r=>{if(r.date<a||r.date>b)return;const k=keyFor(r.date,g);if(m.has(k))m.set(k,m.get(k)+val(r))});return{labels:bk.map(x=>x.label),vals:bk.map(x=>r2(m.get(x.key)))}}

/* ---------- normalisers (accept the same candidate field names live.js / live-modules.js use) ---------- */
const SM={no:['invoiceNumber','invoiceNo','orderNumber','number'],date:['invoiceDate','saleDate','orderDate','date','createdAt'],total:['totalAmount','total','grandTotal'],paid:['paidAmount','amountPaid','receivedAmount'],party:['partyName','customerName'],pid:['partyId','customerId']};
const PM={no:['orderNo','billNumber','purchaseNumber','invoiceNumber','number'],date:['purchaseDate','billDate','invoiceDate','orderDate','date','createdAt'],total:['totalAmount','total','grandTotal'],paid:['paidAmount','amountPaid'],party:['partyName','supplierName'],pid:['partyId','supplierId']};
const linesOf=r=>{const L=pick(r,['items','lineItems','orderItems']);if(!Array.isArray(L))return null;
 return L.map(l=>{const q=num(pick(l,['qty','quantity'])),p=num(pick(l,['price','unitPrice','rate'])),am=num(pick(l,['amount','total','lineTotal']));
  return{id:String(pick(l,['itemId','productId','id'])||''),name:String(pick(l,['name','itemName','productName'])||''),qty:q,amt:am!=null?am:(q!=null&&p!=null?r2(q*p):null)}})};
function docs(raw,keys,M){if(!raw)return null;const out=[],skip={noTotal:0,noDate:0};
 rowsOf(raw,keys).forEach(r=>{const total=num(pick(r,M.total)),date=dayKey(pick(r,M.date));if(total==null){skip.noTotal++;return}if(!date){skip.noDate++;return}
  const paid=num(pick(r,M.paid));out.push({id:r.id,no:pick(r,M.no),date,ts:String(pick(r,['createdAt','updatedAt'])||''),total,paid,due:paid==null?null:r2(Math.max(0,total-paid)),party:String(pick(r,M.party)||''),pid:String(pick(r,M.pid)||''),lines:linesOf(r)})});
 out.skip=skip;return out}
const modeOf=m=>{const s=String(m||'').toLowerCase();return/cash/.test(s)?'Cash':/upi|gpay|google ?pay|phone ?pe|paytm|bhim/.test(s)?'UPI':/bank|neft|imps|rtgs|transfer/.test(s)?'Bank':/card|credit card|debit/.test(s)?'Card':'Other'};
function pays(raw){if(!raw)return null;const out=[];
 rowsOf(raw,['payments']).forEach(p=>{const amt=num(pick(p,['amount','receivedAmount'])),date=dayKey(pick(p,['paymentDate','date','createdAt']));if(amt==null||!date)return;
  out.push({id:p.id,date,ts:String(pick(p,['createdAt','updatedAt'])||''),amt,out:Number(p.isPaymentOut)===1||p.isPaymentOut===true,mode:modeOf(pick(p,['paymentMode','paymentType'])),rawMode:String(pick(p,['paymentMode','paymentType'])||''),party:String(p.partyName||''),pid:String(p.partyId||'')})});return out}
function partiesOf(raw){if(!raw)return null;return rowsOf(raw,['parties']).map(p=>{const b=num(p.currentBalance)||0,s=/pay/i.test(p.balanceType||'')?-b:b;
 return{id:String(p.id),name:String(p.name||'—'),type:p.partyType==='Supplier'?'Supplier':'Customer',recv:s>0.005?r2(s):0,pay:s<-0.005?r2(-s):0,created:dayKey(pick(p,['createdAt','created_at','createdOn'])),hasCreated:pick(p,['createdAt','created_at','createdOn'])!=null}})}
function itemsOf(raw){if(!raw)return null;return rowsOf(raw,['items']).map(i=>{const st=num(i.stockQuantity)||0,pp=num(i.purchasePrice)||0,al=num(i.lowStockAlert)||0;
 return{id:String(i.id),name:String(i.name||'—'),unit:i.unit||'pcs',st,pp,al,val:Math.max(0,st)*pp,out:st<=0,low:st>0&&al>0&&st<=al}})}

/* ---------- model (memoised per load + range) ---------- */
let memo=null;const PL=new Map();
const dataVer=()=>{const d=Live.dataset();return(Live.bizId()||'')+'|'+(d.loadedAt||0)};
function permissions(){return{S:Live.has('accessSales'),P:Live.has('accessPurchase'),I:Live.has('accessInventory'),R:Live.has('accessReports')}}
function base(){const{data:D,errors:E}=Live.dataset(),k=dataVer();
 if(memo&&memo.k===k)return memo;
 const sales=docs(D.sales,['sales','invoices','orders'],SM),purch=docs(D.purchases,['purchases','bills','orders'],PM),parties=partiesOf(D.parties),items=itemsOf(D.items);
 const m={k,E,sales,purch,pay:pays(D.payments),parties,items,partyById:new Map((parties||[]).map(p=>[p.id,p])),itemById:new Map((items||[]).map(i=>[i.id,i]))};
 m.salesLines=!!sales&&sales.length>0&&sales.every(r=>r.lines);m.purchLines=!!purch&&purch.length>0&&purch.every(r=>r.lines);
 memo=m;return m}
const within=(rows,a,b)=>rows?rows.filter(r=>r.date>=a&&r.date<=b):null;
const tot=(rows,f)=>rows?r2(sum(rows,f||(r=>r.total))):null;
const delta=(cur,prev)=>{if(cur==null||prev==null)return null;if(prev===0)return cur===0?{z:1}:{isNew:1};return{p:Math.round((cur-prev)/Math.abs(prev)*100)}};
function aggProducts(rows,m){const map=new Map();(rows||[]).forEach(r=>(r.lines||[]).forEach(l=>{const id=l.id,it=m.itemById.get(id),nm=l.name||(it&&it.name)||'Item',k=id||nm.toLowerCase();
 const e=map.get(k)||{id,name:nm,qty:0,amt:0,n:0};e.qty+=l.qty||0;e.amt+=l.amt||0;e.n++;map.set(k,e)}));return map}
function aggParty(rows){const map=new Map();(rows||[]).forEach(r=>{const k=r.pid||('n:'+r.party.toLowerCase());if(!r.pid&&!r.party)return;const e=map.get(k)||{pid:r.pid,name:r.party||'—',amt:0,n:0};e.amt+=r.total;e.n++;if(r.party)e.name=r.party;map.set(k,e)});return[...map.values()]}

/* ---------- Profit & Loss (documented report; schema is not, so only exact known keys are read) ---------- */
const PLK={gross:['grossProfit','gross_profit'],net:['netProfit','net_profit'],exp:['totalExpenses','totalExpense'],rev:['totalRevenue','totalIncome','totalSales']};
const deepFind=(o,ks,d)=>{d=d||0;if(!o||typeof o!=='object'||d>4)return null;for(const k of ks){if(o[k]!=null&&typeof o[k]!=='object'){const v=num(o[k]);if(v!=null)return v}}
 for(const v of Object.values(o))if(v&&typeof v==='object'){const r=deepFind(v,ks,d+1);if(r!=null)return r}return null};
const plRead=d=>({gross:deepFind(d,PLK.gross),net:deepFind(d,PLK.net),exp:deepFind(d,PLK.exp),rev:deepFind(d,PLK.rev),keys:Object.keys((d&&d.data&&typeof d.data==='object'&&!Array.isArray(d.data)?d.data:d)||{}).slice(0,12)});
let plTimer=0,plPending='';
function ensurePL(R){if(!Live.has('accessReports'))return null;const key=(Live.bizId()||'')+'|'+R.a+'|'+R.b;let e=PL.get(key);if(e)return e;
 if(plPending&&plPending!==key&&PL.get(plPending)&&PL.get(plPending).state==='loading')PL.delete(plPending);   /* user moved on before it fired: forget it so it is requested again if they come back */
 e={state:'loading'};PL.set(key,e);clearTimeout(plTimer);plPending=key;
 plTimer=setTimeout(async()=>{plPending='';const my=Api.epoch();
  try{const q=(a,b)=>Api.request('/reports/profit-loss?startDate='+a+'&endDate='+b),[c,p]=await Promise.all([q(R.a,R.b),q(R.pa,R.pb)]);
   if(my!==Api.epoch())return;e.cur=plRead(c);e.prev=plRead(p);e.state='ok'}
  catch(x){if(x&&x.kind==='stale')return;e.state='err';e.err=x}
  paint()},250);
 return e}

/* ---------- presentational helpers ---------- */
let MISS=[];const need=(w,why)=>{if(!MISS.some(x=>x[0]===w))MISS.push([w,why])};
const na=(w,why)=>{need(w,why);return`<span class="dxna" title="${esc(why)}">Not available</span>`};
const dbadge=(d,o)=>{o=o||{};if(!d)return'';if(d.z)return'<span class="dxd nu">no change</span>';if(d.isNew)return'<span class="dxd nu">new</span>';
 const up=d.p>=0,good=o.cost?null:up;return`<span class="dxd ${d.p===0?'nu':o.cost?'nu':good?'up':'dn'}">${ic(up?'trending-up':'trending-down')}${up?'+':''}${d.p}%</span>`};
function kpi(o){const inner=`<span class="dxk-l">${o.icon?ic(o.icon):''}${esc(o.label)}</span><b class="dxk-v">${o.value}</b><span class="dxk-s">${o.delta||''}${o.sub?`<small>${o.sub}</small>`:''}</span>`;
 return o.href?`<a class="dxk ${o.cls||''}" href="#${o.href}">${inner}</a>`:`<div class="dxk ${o.cls||''}">${inner}</div>`}
const kpiNA=(label,w,why,icon)=>kpi({label,value:na(w,why),icon,cls:'nad'});
const empty=(t,s)=>`<div class="dxe">${esc(t)}${s?`<small>${esc(s)}</small>`:''}</div>`;
const card=(title,inner,o)=>{o=o||{};return`<article class="dxc ${o.cls||''}"><header><h3>${title}</h3>${o.right||''}</header>${inner}</article>`};
const sec=(id,tone,icon,title,sub,inner,right)=>`<section class="dxs t-${tone}" id="dx-${id}" aria-labelledby="dxh-${id}"><header class="dxs-h"><span class="dxs-i">${ic(icon)}</span><div><h2 id="dxh-${id}">${title}</h2><p>${sub}</p></div>${right||''}</header>${inner}</section>`;
function paged(key,arr,fn,step){step=step||6;const n=S.more[key]||step,shown=arr.slice(0,n);return{rows:shown.map(fn),more:arr.length>n?`<button type="button" class="dxmore" data-dx="more:${key}">Show ${Math.min(step,arr.length-n)} more <small>(${arr.length-n} left)</small></button>`:''}}

function barList(rows,o){o=o||{};if(!rows.length)return empty(o.empty||'Nothing to show for this period');const mx=Math.max(...rows.map(r=>r.v),1e-9);
 return`<ul class="dxb">${rows.map(r=>{const w=Math.max(r.v>0?3:0,Math.round(r.v/mx*100)),inner=`<span class="dxb-n"><b>${esc(r.name)}</b>${r.sub?`<small>${r.sub}</small>`:''}</span><span class="dxb-v">${r.val}</span><i class="dxb-bar"><u class="${r.warn||''}" style="width:${w}%"></u></i>`;
  return`<li>${r.lm?`<button type="button" data-lm="${esc(r.lm)}">${inner}</button>`:r.go?`<a href="#${r.go}">${inner}</a>`:`<div>${inner}</div>`}</li>`}).join('')}</ul>`}
const COL=['#c8202b','#1c1917','#d97706','#2563eb','#16a34a','#7c3aed','#0891b2'];
function donut(parts,centre,o){o=o||{};const T=sum(parts,p=>p.v);if(!(T>0))return empty(o.empty||'No data for this period');let off=0;
 const segs=parts.map((p,i)=>{const L=p.v/T*100,s=`<circle r="15.915" cx="21" cy="21" fill="none" stroke="${p.c||COL[i%COL.length]}" stroke-width="6" stroke-dasharray="${L.toFixed(3)} ${(100-L).toFixed(3)}" stroke-dashoffset="${(25-off).toFixed(3)}"/>`;off+=L;return s}).join('');
 return`<div class="dxdn"><div class="dxdn-r"><svg viewBox="0 0 42 42" aria-hidden="true"><circle r="15.915" cx="21" cy="21" fill="none" stroke="#efeae1" stroke-width="6"/>${segs}</svg><div class="dxdn-c">${centre}</div></div>
 <ul class="dxlg">${parts.map((p,i)=>`<li><i style="background:${p.c||COL[i%COL.length]}"></i><span>${esc(p.name)}</span><b>${o.fmt?o.fmt(p.v):fnum(p.v)}</b><small>${pct(p.v,T)}%</small></li>`).join('')}</ul></div>`}
function lineChart(o){const n=o.labels.length,all=o.series.flatMap(s=>s.vals);if(!n||all.every(v=>!v))return empty(o.empty||'No activity in this period');
 if(n<2)return colChart(o);const mx=Math.max(...all,1)*1.08,X=i=>(i*100/(n-1)).toFixed(2),Y=v=>(96-(v/mx)*92).toFixed(2);
 const lines=o.series.map((s,k)=>{const pts=s.vals.map((v,i)=>X(i)+','+Y(v)).join(' ');return(k===0&&!s.dash?`<polygon points="0,100 ${pts} 100,100" fill="${s.color}" opacity=".08"/>`:'')+`<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="${s.dash?1.8:2.4}" ${s.dash?'stroke-dasharray="5 4"':''} stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`}).join('');
 const ticks=[0,1,2,3].map(i=>mx*i/3),step=Math.max(1,Math.ceil(n/6)),xl=o.labels.map((l,i)=>i%step===0?`<span style="left:${X(i)}%">${esc(l)}</span>`:'').join('');
 const hits=o.labels.map((l,i)=>`<i style="left:${(i/n*100).toFixed(2)}%;width:${(100/n).toFixed(2)}%" title="${esc(l)}: ${o.series.map(s=>s.name+' '+money(s.vals[i])).join(' · ')}"></i>`).join('');
 return`<div class="dxch"><div class="dxy">${ticks.slice().reverse().map(t=>`<span>${cmp(t)}</span>`).join('')}</div><div class="dxp"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="${esc(o.aria||'Trend chart')}">${[0,1,2,3].map(i=>`<line x1="0" x2="100" y1="${(96-i*92/3).toFixed(1)}" y2="${(96-i*92/3).toFixed(1)}" stroke="#ece6dc" stroke-width="1" vector-effect="non-scaling-stroke"/>`).join('')}${lines}</svg><div class="dxhit">${hits}</div><div class="dxx">${xl}</div></div></div>${legend(o.series)}<p class="sr">${esc(o.aria||'Trend')}: ${o.series.map(s=>s.name+' total '+money(sum(s.vals))).join('; ')}.</p>`}
function colChart(o){const n=o.labels.length,all=o.series.flatMap(s=>s.vals);if(!n||all.every(v=>!v))return empty(o.empty||'No activity in this period');const mx=Math.max(...all,1),step=Math.max(1,Math.ceil(n/7));
 return`<div class="dxcol" style="--n:${n}">${o.labels.map((l,i)=>`<div class="g" title="${esc(l)}: ${o.series.map(s=>s.name+' '+money(s.vals[i])).join(' · ')}">${o.series.map(s=>`<i style="height:${Math.max(s.vals[i]>0?2:0,s.vals[i]/mx*100).toFixed(1)}%;background:${s.color}"></i>`).join('')}</div>`).join('')}</div>
 <div class="dxcl" style="--n:${n}">${o.labels.map((l,i)=>`<span>${i%step===0?esc(l):''}</span>`).join('')}</div>${legend(o.series)}<p class="sr">${esc(o.aria||'Chart')}: ${o.series.map(s=>s.name+' total '+money(sum(s.vals))).join('; ')}.</p>`}
const legend=ss=>ss.length>1?`<ul class="dxlg h">${ss.map(s=>`<li><i style="background:${s.color}${s.dash?';opacity:.55':''}"></i>${esc(s.name)}</li>`).join('')}</ul>`:'';
const stChip=r=>r.due==null?'':r.due<=0.005?A.seeIt('g','Paid'):r.paid>0?A.seeIt('o','Partial'):A.seeIt('r','Unpaid');

/* ---------- sections ---------- */
function sectionNote(m,keys,labels){const bad=keys.filter(k=>m.E[k]);return bad.length?`<div class="dxwarn" role="status">${ic('triangle-alert')}<span>Could not load ${bad.map(k=>labels[k]||k).join(', ')}. Widgets that need it say “Not available”; the rest still work.</span><button type="button" class="lnk" data-act="liverefresh">Retry</button></div>`:''}
const LAB={sales:'sales',purchases:'purchases',parties:'parties',items:'items',payments:'payments'};

function flow(m,R){const g=gran(R);
 const o={g,salesC:within(m.sales,R.a,R.b),salesP:within(m.sales,R.pa,R.pb),purC:within(m.purch,R.a,R.b),purP:within(m.purch,R.pa,R.pb),payC:within(m.pay,R.a,R.b),payP:within(m.pay,R.pa,R.pb)};
 const inn=x=>x&&x.filter(p=>!p.out),outt=x=>x&&x.filter(p=>p.out);
 o.inC=inn(o.payC);o.inP=inn(o.payP);o.outC=outt(o.payC);o.outP=outt(o.payP);return o}

function secOverview(m,R,F,P,pl){
 const per=[],now=[],sd=delta;
 /* ---- this period (flows, compared with the equivalent previous period) ---- */
 if(P.S){if(m.sales)per.push(kpi({label:'Total sales',icon:'indian-rupee',value:money(tot(F.salesC)),delta:dbadge(sd(tot(F.salesC),tot(F.salesP))),sub:`${F.salesC.length} invoice${F.salesC.length===1?'':'s'}`,href:'/sales',cls:'hero'}));else per.push(kpiNA('Total sales','Total sales',m.E.sales?'The sales list could not be loaded.':'Sales list unavailable.','indian-rupee'))}
 if(P.P){if(m.purch)per.push(kpi({label:'Total purchases',icon:'shopping-cart',value:money(tot(F.purC)),delta:dbadge(sd(tot(F.purC),tot(F.purP)),{cost:1}),sub:`${F.purC.length} bill${F.purC.length===1?'':'s'}`,href:'/purchases'}));else per.push(kpiNA('Total purchases','Total purchases',m.E.purchases?'The purchase list could not be loaded.':'Purchase list unavailable.','shopping-cart'))}
 if(m.pay&&(P.S||P.P)){per.push(kpi({label:'Money received',icon:'wallet',value:money(tot(F.inC,x=>x.amt)),delta:dbadge(sd(tot(F.inC,x=>x.amt),tot(F.inP,x=>x.amt))),sub:'payment records',href:'/payments'}));
  per.push(kpi({label:'Money paid',icon:'send',value:money(tot(F.outC,x=>x.amt)),delta:dbadge(sd(tot(F.outC,x=>x.amt),tot(F.outP,x=>x.amt)),{cost:1}),sub:'payment records',href:'/payments'}))}
 if(P.R){if(pl&&pl.state==='ok'&&pl.cur.gross!=null)per.push(kpi({label:'Gross profit',icon:'trending-up',value:money(pl.cur.gross),delta:dbadge(pl.prev.gross!=null?sd(pl.cur.gross,pl.prev.gross):null),sub:'Profit & Loss report',href:'/reports/profit-loss'}));
  else per.push(kpiNA('Gross profit','Gross profit & net profit',pl&&pl.state==='ok'?'The Profit & Loss report responded but no gross-profit field was recognised (fields seen: '+(pl.cur.keys.join(', ')||'none')+').':pl&&pl.state==='err'?'The Profit & Loss report could not be loaded.':'Loading from the Profit & Loss report…','trending-up'))}
 else per.push(kpiNA('Gross profit','Gross profit & net profit','Needs the Reports permission (Profit & Loss report).','trending-up'));
 if(P.S||P.P)per.push(kpiNA('Sales & purchase returns','Sales returns & purchase returns','The server exposes no sales-return or purchase-return endpoint, so returns cannot be counted.','undo-2'));
 /* ---- right now (snapshots: no previous-period comparison is possible) ---- */
 if(m.parties&&(P.S||P.P)){now.push(kpi({label:'Receivables',icon:'arrow-down-left',value:money(sum(m.parties,p=>p.recv)),sub:`${m.parties.filter(p=>p.recv>0).length} parties owe you`,href:'/reports/parties'}));
  now.push(kpi({label:'Payables',icon:'arrow-up-right',value:money(sum(m.parties,p=>p.pay)),sub:`${m.parties.filter(p=>p.pay>0).length} parties you owe`,href:'/reports/parties'}))}
 if(P.I){if(m.items){now.push(kpi({label:'Inventory value',icon:'boxes',value:money(sum(m.items,i=>i.val)),sub:'stock × purchase price',href:'/inventory'}));now.push(kpi({label:'Products',icon:'package',value:fnum(m.items.length),href:'/items'}))}
  else now.push(kpiNA('Inventory value','Inventory value','The items list could not be loaded.','boxes'))}
 if(m.parties&&(P.S||P.P)){now.push(kpi({label:'Customers',icon:'users',value:fnum(m.parties.filter(p=>p.type==='Customer').length),href:'/parties'}));now.push(kpi({label:'Suppliers',icon:'truck',value:fnum(m.parties.filter(p=>p.type==='Supplier').length),href:'/parties'}))}
 let chart='';const ss=[];
 if(m.sales)ss.push({name:'Sales',color:'#c8202b',...series(m.sales,r=>r.total,R.a,R.b,F.g)});
 if(m.purch)ss.push({name:'Purchases',color:'#1c1917',...series(m.purch,r=>r.total,R.a,R.b,F.g)});
 if(m.pay&&(P.S||P.P))ss.push({name:'Money received',color:'#16a34a',...series(m.pay.filter(p=>!p.out),r=>r.amt,R.a,R.b,F.g)});
 if(ss.length)chart=card('Revenue &amp; business activity',lineChart({labels:ss[0].labels,series:ss,aria:'Sales, purchases and money received'}),{cls:'wide',right:`<span class="dxsub">${gname(F.g)} · ${esc(fmtRange(R.da,R.db))}</span>`});
 const grp=(t,a)=>a.length?`<h3 class="dxgh">${t}</h3><div class="dxkg k6">${a.join('')}</div>`:'';
 return sec('overview','red','layout-dashboard','Business overview','Period totals are compared with the equivalent previous period; “Right now” is today’s position.',grp('This period',per)+grp('Right now',now)+chart)}

function secSales(m,R,F,P){if(!P.S)return'';
 if(!m.sales)return sec('sales','red','receipt-indian-rupee','Sales analytics','Revenue, products and customers.',sectionNote(m,['sales'],LAB)+empty('Sales data is not available right now'));
 const cur=F.salesC,prev=F.salesP,T=tot(cur),n=cur.length,t=ymd(startOfDay()),ms=t.slice(0,7);
 const today=tot(m.sales.filter(r=>r.date===t)),month=tot(m.sales.filter(r=>r.date.startsWith(ms))),gr=delta(T,tot(prev));
 const kp=[kpi({label:'Total sales',value:money(T),delta:dbadge(gr),sub:'selected period',href:'/sales',cls:'hero'}),kpi({label:'Number of sales',value:fnum(n),delta:dbadge(delta(n,prev.length)),href:'/sales'}),
  kpi({label:'Average sale value',value:n?money(T/n):'—',delta:n&&prev.length?dbadge(delta(T/n,tot(prev)/prev.length)):'',href:'/sales'}),
  kpi({label:'Today’s sales',value:money(today),sub:'today',href:'/sales'}),kpi({label:'This month’s sales',value:money(month),sub:new Date().toLocaleString(undefined,{month:'long'}),href:'/sales'}),
  kpi({label:'Growth vs previous period',value:gr?(gr.p!=null?(gr.p>=0?'+':'')+gr.p+'%':gr.isNew?'New':'0%'):'—',sub:`vs ${esc(fmtRange(R.dpa,R.dpb))}`,cls:gr&&gr.p<0?'neg':''})];
 /* trend */
 const cs=series(m.sales,r=>r.total,R.a,R.b,F.g),ps=series(m.sales,r=>r.total,R.pa,R.pb,F.g);
 const gtog=`<div class="dxseg" role="group" aria-label="Chart interval">${[['auto','Auto'],['day','Daily'],['week','Weekly'],['month','Monthly']].map(x=>`<button type="button" data-dx="gran:${x[0]}" aria-pressed="${S.gran===x[0]}">${x[1]}</button>`).join('')}</div>`;
 const trend=card('Sales trend vs previous period',lineChart({labels:cs.labels,series:[{name:'This period',color:'#c8202b',vals:cs.vals},{name:'Previous period',color:'#9a9188',dash:1,vals:ps.vals.slice(0,cs.vals.length).concat(Array(Math.max(0,cs.vals.length-ps.vals.length)).fill(0))}],aria:'Sales this period and the previous equivalent period'}),{cls:'wide',right:gtog});
 /* products */
 let prod='';
 if(m.salesLines){const A1=aggProducts(cur,m),A0=aggProducts(prev,m),arr=[...A1.values()],byQ=arr.slice().sort((x,y)=>y.qty-x.qty).slice(0,6),byR=arr.slice().sort((x,y)=>y.amt-x.amt).slice(0,6),T2=sum(arr,x=>x.amt);
  const least=arr.slice().sort((x,y)=>x.qty-y.qty).slice(0,5),decl=arr.map(x=>{const p=A0.get(x.id||x.name.toLowerCase());return p&&p.qty>0&&x.qty<p.qty?{...x,pq:p.qty,ch:Math.round((x.qty-p.qty)/p.qty*100)}:null}).filter(Boolean).sort((x,y)=>x.ch-y.ch).slice(0,5);
  const lost=[...A0.values()].filter(p=>!A1.has(p.id||p.name.toLowerCase())&&p.qty>0).slice(0,5).map(p=>({...p,pq:p.qty,qty:0,ch:-100}));const dec=decl.concat(lost).sort((x,y)=>x.ch-y.ch).slice(0,6);
  const unsold=m.items?m.items.filter(i=>!A1.has(i.id)).length:null;
  prod=`<div class="dxg2">${card('Most selling · by quantity',barList(byQ.map(x=>({name:x.name,v:x.qty,val:fnum(x.qty)+' units',sub:money(x.amt),go:'/items'})),{empty:'No sales lines in this period'}))}
  ${card('Most selling · by revenue',barList(byR.map(x=>({name:x.name,v:x.amt,val:money(x.amt),sub:pct(x.amt,T2)+'% of sales',go:'/items'})),{empty:'No sales lines in this period'}))}
  ${card('Least selling',barList(least.map(x=>({name:x.name,v:x.qty,val:fnum(x.qty)+' units',sub:money(x.amt),go:'/items',warn:'w'})),{empty:'No sales lines in this period'})+(unsold!=null&&unsold>0?`<p class="dxfoot">${unsold} product${unsold===1?'':'s'} had no sales in this period.</p>`:''))}
  ${card('Products with declining sales',dec.length?A.table(['Product','>Before','>Now','>Change'],dec.map(x=>({c:[`<b>${esc(x.name)}</b>`,fnum(x.pq),fnum(x.qty),`<span class="dxd dn">${x.ch}%</span>`],go:'/items'})),''):empty('No product sold less than in the previous period'))}
  ${card('Product-wise sales contribution',donut((()=>{const top=arr.slice().sort((x,y)=>y.amt-x.amt),h=top.slice(0,5).map(x=>({name:x.name,v:x.amt})),r=sum(top.slice(5),x=>x.amt);return r>0?h.concat([{name:'Others',v:r,c:'#c9c1b6'}]):h})(),`<b>${arr.length}</b><small>products</small>`,{fmt:cmp,empty:'No sales lines in this period'}),{cls:'wide'})}</div>`}
 else prod=card('Product performance',na('Product-wise sales analytics','The sales list does not include line items, so quantities and revenue per product cannot be computed. A per-item sales report endpoint is needed.')+'<p class="dxfoot">Most/least selling, declining products and product contribution need line items.</p>');
 /* customers */
 const cust=aggParty(cur),topV=cust.slice().sort((x,y)=>y.amt-x.amt).slice(0,6),topN=cust.slice().sort((x,y)=>y.n-x.n||y.amt-x.amt).slice(0,6);
 const lmOf=c=>c.pid&&m.partyById.has(c.pid)?'party-stmt:'+c.pid:'';
 const newC=m.parties?m.parties.filter(p=>p.type==='Customer'&&p.created&&p.created>=R.a&&p.created<=R.b):null,hasCr=m.parties&&m.parties.some(p=>p.hasCreated);
 const custHtml=`<div class="dxg2">${card('Top customers · by sales value',barList(topV.map(c=>({name:c.name,v:c.amt,val:money(c.amt),sub:pct(c.amt,T)+'% of revenue',lm:lmOf(c),go:lmOf(c)?'':'/parties'})),{empty:'No sales in this period'}))}
  ${card('Top customers · by number of orders',barList(topN.map(c=>({name:c.name,v:c.n,val:c.n+' order'+(c.n===1?'':'s'),sub:money(c.amt),lm:lmOf(c),go:lmOf(c)?'':'/parties'})),{empty:'No sales in this period'}))}
  ${card('New customers',hasCr?(newC.length?`<div class="dxbig">${newC.length}</div><ul class="dxl">${newC.slice(0,5).map(p=>`<li><button type="button" data-lm="party-stmt:${esc(p.id)}">${esc(p.name)}<small>${esc(p.created)}</small></button></li>`).join('')}</ul>`:empty('No new customers in this period')):na('New customers','The parties list has no creation date field, so new customers cannot be identified.'))}</div>`;
 /* recent */
 const rec=cur.slice().sort((x,y)=>(y.date+y.ts).localeCompare(x.date+x.ts)),pg=paged('recSales',rec,r=>({c:[esc(r.no??'—'),esc(r.date),esc(r.party||'—'),money(r.total),stChip(r)||'—'],go:'/sales'}));
 const hi=cur.slice().sort((x,y)=>y.total-x.total).slice(0,5),pend=m.sales.filter(r=>r.due!=null&&r.due>0.005).sort((x,y)=>y.due-x.due);
 const recent=`<div class="dxg2">${card('Recent sales',rec.length?A.table(['No','Date','Customer','>Total','Status'],pg.rows,'')+pg.more:empty('No sales in this period'),{cls:'wide'})}
  ${card('Highest-value sales',hi.length?A.table(['No','Customer','>Total'],hi.map(r=>({c:[esc(r.no??'—'),esc(r.party||'—'),money(r.total)],go:'/sales'})),''):empty('No sales in this period'))}
  ${card('Pending &amp; incomplete sales',m.sales.some(r=>r.paid!=null)?(pend.length?`<p class="dxfoot top">${pend.length} invoice${pend.length===1?'':'s'} · ${money(sum(pend,r=>r.due))} to collect · all dates</p>`+A.table(['No','Customer','>Due'],pend.slice(0,5).map(r=>({c:[esc(r.no??'—'),esc(r.party||'—'),`<b class="neg">${money(r.due)}</b>`],go:'/sales'})),''):empty('All invoices are fully paid')):na('Pending sales','The sales list does not return a paid amount, so unpaid invoices cannot be identified.'))}</div>`;
 return sec('sales','red','receipt-indian-rupee','Sales analytics','Revenue, products and customers for the selected period.',sectionNote(m,['sales','parties','items'],LAB)+`<div class="dxkg k6">${kp.join('')}</div>${trend}${prod}${custHtml}${recent}`)}

function secPurchases(m,R,F,P){if(!P.P)return'';
 if(!m.purch)return sec('purchases','blue','shopping-cart','Purchase analytics','Spend, suppliers and bills.',sectionNote(m,['purchases'],LAB)+empty('Purchase data is not available right now'));
 const cur=F.purC,prev=F.purP,T=tot(cur),n=cur.length,t=ymd(startOfDay()),ms=t.slice(0,7),cost={cost:1};
 const kp=[kpi({label:'Total purchases',value:money(T),delta:dbadge(delta(T,tot(prev)),cost),sub:'selected period',href:'/purchases',cls:'hero'}),kpi({label:'Purchase transactions',value:fnum(n),delta:dbadge(delta(n,prev.length),cost),href:'/purchases'}),
  kpi({label:'Average bill value',value:n?money(T/n):'—',href:'/purchases'}),kpi({label:'Today’s purchases',value:money(tot(m.purch.filter(r=>r.date===t))),href:'/purchases'}),kpi({label:'This month’s purchases',value:money(tot(m.purch.filter(r=>r.date.startsWith(ms)))),sub:new Date().toLocaleString(undefined,{month:'long'}),href:'/purchases'})];
 if(m.parties)kp.push(kpi({label:'Outstanding supplier payments',value:money(sum(m.parties,p=>p.pay)),sub:`${m.parties.filter(p=>p.pay>0).length} suppliers to pay · now`,href:'/reports/parties',cls:'warn'}));
 const cs=series(m.purch,r=>r.total,R.a,R.b,F.g),ps=series(m.purch,r=>r.total,R.pa,R.pb,F.g);
 const trend=card('Purchase trend vs previous period',lineChart({labels:cs.labels,series:[{name:'This period',color:'#2563eb',vals:cs.vals},{name:'Previous period',color:'#9a9188',dash:1,vals:ps.vals.slice(0,cs.vals.length).concat(Array(Math.max(0,cs.vals.length-ps.vals.length)).fill(0))}],aria:'Purchases this period and the previous equivalent period'}),{cls:'wide'});
 const sup=aggParty(cur).sort((x,y)=>y.amt-x.amt).slice(0,6),lmOf=c=>c.pid&&m.partyById.has(c.pid)?'party-stmt:'+c.pid:'';
 let prods;if(m.purchLines){const arr=[...aggProducts(cur,m).values()].sort((x,y)=>y.qty-x.qty).slice(0,6);prods=card('Most purchased products',barList(arr.map(x=>({name:x.name,v:x.qty,val:fnum(x.qty)+' units',sub:money(x.amt),go:'/items'})),{empty:'No purchase lines in this period'}))}
 else prods=card('Most purchased products',na('Most purchased products','The purchase list does not include line items, so quantities per product cannot be computed.'));
 const rec=cur.slice().sort((x,y)=>(y.date+y.ts).localeCompare(x.date+x.ts)),pg=paged('recPur',rec,r=>({c:[esc(r.no??'—'),esc(r.date),esc(r.party||'—'),money(r.total),stChip(r)||'—'],go:'/purchases'}));
 const pay=m.parties?m.parties.filter(p=>p.pay>0).sort((x,y)=>y.pay-x.pay).slice(0,6):null;
 return sec('purchases','blue','shopping-cart','Purchase analytics','Spend, suppliers and bills for the selected period.',sectionNote(m,['purchases','parties','items'],LAB)+`<div class="dxkg k6">${kp.join('')}</div>${trend}
  <div class="dxg2">${card('Top suppliers · supplier-wise contribution',barList(sup.map(c=>({name:c.name,v:c.amt,val:money(c.amt),sub:pct(c.amt,T)+'% of purchases',lm:lmOf(c),go:lmOf(c)?'':'/parties'})),{empty:'No purchases in this period'}))}${prods}
  ${card('Outstanding supplier payments',pay?barList(pay.map(p=>({name:p.name,v:p.pay,val:money(p.pay),lm:'party-stmt:'+p.id,warn:'w'})),{empty:'No outstanding supplier balances'}):na('Outstanding supplier payments','The parties list could not be loaded.'))}
  ${card('Recent purchases',rec.length?A.table(['No','Date','Supplier','>Total','Status'],pg.rows,'')+pg.more:empty('No purchases in this period'),{cls:'wide'})}</div>`)}

function secParties(m,R,F,P){if(!(P.S||P.P))return'';
 if(!m.parties)return sec('parties','green','users','Parties analytics','Customers and suppliers.',sectionNote(m,['parties'],LAB)+empty('Party data is not available right now'));
 const cu=m.parties.filter(p=>p.type==='Customer'),su=m.parties.filter(p=>p.type==='Supplier'),hasCr=m.parties.some(p=>p.hasCreated),inR=p=>p.created&&p.created>=R.a&&p.created<=R.b;
 const kp=[kpi({label:'Total customers',icon:'users',value:fnum(cu.length),href:'/parties'}),kpi({label:'Total suppliers',icon:'truck',value:fnum(su.length),href:'/parties'}),
  hasCr?kpi({label:'New customers',value:fnum(cu.filter(inR).length),sub:'selected period',href:'/parties'}):kpiNA('New customers','New customers & suppliers','The parties list has no creation date field.'),
  hasCr?kpi({label:'New suppliers',value:fnum(su.filter(inR).length),sub:'selected period',href:'/parties'}):kpiNA('New suppliers','New customers & suppliers','The parties list has no creation date field.'),
  kpi({label:'Total receivables · now',value:money(sum(m.parties,p=>p.recv)),href:'/reports/parties',cls:'good'}),kpi({label:'Total payables · now',value:money(sum(m.parties,p=>p.pay)),href:'/reports/parties',cls:'warn'})];
 const R1=m.parties.filter(p=>p.recv>0).sort((x,y)=>y.recv-x.recv),P1=m.parties.filter(p=>p.pay>0).sort((x,y)=>y.pay-x.pay),TR=sum(R1,p=>p.recv),TP=sum(P1,p=>p.pay);
 const topC=P.S&&m.sales?aggParty(F.salesC).sort((x,y)=>y.amt-x.amt).slice(0,6):null,topS=P.P&&m.purch?aggParty(F.purC).sort((x,y)=>y.amt-x.amt).slice(0,6):null;
 const lmOf=c=>c.pid&&m.partyById.has(c.pid)?'party-stmt:'+c.pid:'';
 const cs=m.pay?series(m.pay.filter(p=>!p.out),r=>r.amt,R.a,R.b,F.g):null,ss=m.pay?series(m.pay.filter(p=>p.out),r=>r.amt,R.a,R.b,F.g):null;
 const ev=[];if(m.sales)F.salesC.forEach(r=>ev.push({t:'Sale',date:r.date,ts:r.ts,party:r.party,amt:r.total,go:'/sales'}));if(m.purch)F.purC.forEach(r=>ev.push({t:'Purchase',date:r.date,ts:r.ts,party:r.party,amt:r.total,go:'/purchases'}));
 if(m.pay)(F.payC||[]).forEach(p=>ev.push({t:p.out?'Payment out':'Payment in',date:p.date,ts:p.ts,party:p.party,amt:p.amt,go:'/payments'}));
 ev.sort((x,y)=>(y.date+y.ts).localeCompare(x.date+x.ts));const pg=paged('recParty',ev,e=>({c:[esc(e.t),esc(e.date),esc(e.party||'—'),money(e.amt)],go:e.go}));
 return sec('parties','green','users','Parties analytics','Who buys from you, who you buy from, and who owes what.',sectionNote(m,['parties','sales','purchases','payments'],LAB)+`<div class="dxkg k6">${kp.join('')}</div>
  <div class="dxg2">${card('Top customers by sales',topC?barList(topC.map(c=>({name:c.name,v:c.amt,val:money(c.amt),sub:pct(c.amt,tot(F.salesC))+'% of sales',lm:lmOf(c),go:lmOf(c)?'':'/parties'})),{empty:'No sales in this period'}):na('Top customers by sales','Needs the Sales permission and the sales list.'))}
  ${card('Top suppliers by purchases',topS?barList(topS.map(c=>({name:c.name,v:c.amt,val:money(c.amt),sub:pct(c.amt,tot(F.purC))+'% of purchases',lm:lmOf(c),go:lmOf(c)?'':'/parties'})),{empty:'No purchases in this period'}):na('Top suppliers by purchases','Needs the Purchase permission and the purchase list.'))}
  ${card('Highest outstanding · customers (receivables)',barList(R1.slice(0,6).map(p=>({name:p.name,v:p.recv,val:money(p.recv),sub:pct(p.recv,TR)+'% of receivables',lm:'party-stmt:'+p.id,warn:'w'})),{empty:'No customer owes you anything'}))}
  ${card('Highest outstanding · suppliers (payables)',barList(P1.slice(0,6).map(p=>({name:p.name,v:p.pay,val:money(p.pay),sub:pct(p.pay,TP)+'% of payables',lm:'party-stmt:'+p.id,warn:'w'})),{empty:'You owe no supplier anything'}))}
  ${card('Customer payment collection trend',cs?lineChart({labels:cs.labels,series:[{name:'Received from customers',color:'#16a34a',vals:cs.vals}],aria:'Payments received from customers'}):na('Payment collection trend','The payments list could not be loaded.'))}
  ${card('Supplier payment trend',ss?lineChart({labels:ss.labels,series:[{name:'Paid to suppliers',color:'#d97706',vals:ss.vals}],aria:'Payments made to suppliers'}):na('Supplier payment trend','The payments list could not be loaded.'))}
  ${card('Recent party activity',ev.length?A.table(['Type','Date','Party','>Amount'],pg.rows,'')+pg.more:empty('No party activity in this period'),{cls:'wide'})}</div>`)}

function secInventory(m,R,F,P){if(!P.I)return'';
 if(!m.items)return sec('inventory','orange','boxes','Inventory analytics','Stock levels and value.',sectionNote(m,['items'],LAB)+empty('Inventory data is not available right now'));
 const it=m.items,out=it.filter(i=>i.out),low=it.filter(i=>i.low),qty=sum(it,i=>Math.max(0,i.st)),val=sum(it,i=>i.val);
 const kp=[kpi({label:'Total products',icon:'package',value:fnum(it.length),href:'/items'}),kpi({label:'Total stock quantity',icon:'layers',value:fnum(qty),href:'/inventory'}),kpi({label:'Inventory valuation',icon:'indian-rupee',value:money(val),sub:'stock × purchase price',href:'/inventory'}),
  kpi({label:'Low stock',icon:'triangle-alert',value:fnum(low.length),cls:low.length?'warn':'',href:'/inventory'}),kpi({label:'Out of stock',icon:'circle-x',value:fnum(out.length),cls:out.length?'neg':'',href:'/inventory'}),kpi({label:'Healthy stock',icon:'circle-check',value:it.length?Math.round((it.length-low.length-out.length)/it.length*100)+'%':'—',href:'/inventory'})];
 const warnRows=out.concat(low.slice().sort((x,y)=>x.st/(x.al||1)-y.st/(y.al||1))),need_=warnRows.map(i=>({name:i.name,v:i.out?1:Math.max(.05,1-i.st/(i.al||1)),val:i.out?A.seeIt('r','Out of stock'):A.seeIt('o','Low · '+fnum(i.st)+' '+esc(i.unit)),sub:i.out?'Reorder level '+fnum(i.al):'Reorder level '+fnum(i.al)+' · short by '+fnum(Math.max(0,i.al-i.st)),go:'/inventory',warn:i.out?'r':'w'}));
 const pg=paged('restock',need_,x=>x,6);
 const valuable=it.slice().sort((x,y)=>y.val-x.val).slice(0,6),dist=(()=>{const s=it.filter(i=>i.val>0).sort((x,y)=>y.val-x.val),h=s.slice(0,5).map(i=>({name:i.name,v:i.val})),r=sum(s.slice(5),i=>i.val);return r>0?h.concat([{name:'Others',v:r,c:'#c9c1b6'}]):h})();
 let fast,slow;
 if(m.salesLines){const A1=aggProducts(F.salesC,m),f=[...A1.values()].sort((x,y)=>y.qty-x.qty).slice(0,6);
  fast=card('Fast-moving products',barList(f.map(x=>({name:x.name,v:x.qty,val:fnum(x.qty)+' sold',sub:m.itemById.get(x.id)?'In stock: '+fnum(m.itemById.get(x.id).st):'',go:'/inventory'})),{empty:'No sales in this period'}));
  const s=it.filter(i=>i.st>0).map(i=>({i,q:(A1.get(i.id)||{qty:0}).qty})).sort((x,y)=>x.q-y.q||y.i.val-x.i.val).slice(0,6);
  slow=card('Slow-moving products',barList(s.map(x=>({name:x.i.name,v:x.i.val,val:x.q?fnum(x.q)+' sold':A.seeIt('o','No sales'),sub:fnum(x.i.st)+' in stock · '+money(x.i.val)+' tied up',go:'/inventory',warn:'w'})),{empty:'Nothing in stock'}))}
 else{const why='The sales list does not include line items, so sales velocity per product cannot be computed.';fast=card('Fast-moving products',na('Fast-moving & slow-moving products',why));slow=card('Slow-moving products',na('Fast-moving & slow-moving products',why))}
 need('Stock movement trends','The server exposes no stock-ledger / stock-movement endpoint, so stock in/out over time cannot be charted.');
 return sec('inventory','orange','boxes','Inventory analytics','Stock position now. Fast/slow movers use the selected period.',sectionNote(m,['items','sales'],LAB)+`<div class="dxkg k6">${kp.join('')}</div>
  <div class="dxg2">${card(`Products requiring restocking <span class="dxcount ${warnRows.length?'w':''}">${warnRows.length}</span>`,warnRows.length?barList(pg.rows.map(x=>x),{})+pg.more:empty('All products are above their reorder level'),{cls:'wide'})}
  ${card('Most valuable inventory',barList(valuable.map(i=>({name:i.name,v:i.val,val:money(i.val),sub:fnum(i.st)+' '+esc(i.unit)+' in stock',go:'/inventory'})),{empty:'No stock value yet'}))}
  ${card('Stock distribution · by value',donut(dist,`<b>${cmp(val)}</b><small>in stock</small>`,{fmt:cmp,empty:'No stock value yet'}))}${fast}${slow}
  ${card('Stock movement trend',na('Stock movement trends','The server exposes no stock-ledger / stock-movement endpoint, so stock in/out over time cannot be charted.'))}</div>`)}

function secPayments(m,R,F,P,pl){if(!(P.S||P.P))return'';
 if(!m.pay)return sec('payments','violet','wallet','Payments &amp; expenses','Money received and paid.',sectionNote(m,['payments'],LAB)+empty('Payment data is not available right now'));
 const inC=F.inC,outC=F.outC,rcv=tot(inC,x=>x.amt),pd=tot(outC,x=>x.amt),onInv=m.sales&&P.S?tot(F.salesC.filter(r=>r.paid!=null),r=>r.paid):null;
 const kp=[kpi({label:'Money received',icon:'arrow-down-left',value:money(rcv),delta:dbadge(delta(rcv,tot(F.inP,x=>x.amt))),sub:`${inC.length} payment${inC.length===1?'':'s'}`,href:'/payments',cls:'good'}),
  kpi({label:'Money paid',icon:'arrow-up-right',value:money(pd),delta:dbadge(delta(pd,tot(F.outP,x=>x.amt)),{cost:1}),sub:`${outC.length} payment${outC.length===1?'':'s'}`,href:'/payments'}),
  onInv!=null?kpi({label:'Paid on invoices',icon:'receipt',value:money(onInv),sub:'amount received when sales were billed',href:'/sales'}):kpiNA('Paid on invoices','Paid on invoices','The sales list does not return a paid amount.'),
  m.parties?kpi({label:'Pending collections · now',icon:'hourglass',value:money(sum(m.parties,p=>p.recv)),href:'/reports/parties',cls:'warn'}):kpiNA('Pending collections','Pending collections & payments','The parties list could not be loaded.'),
  m.parties?kpi({label:'Pending payments · now',icon:'hourglass',value:money(sum(m.parties,p=>p.pay)),href:'/reports/parties',cls:'warn'}):kpiNA('Pending payments','Pending collections & payments','The parties list could not be loaded.')];
 const modes=['Cash','UPI','Bank','Card','Other'],agg=mo=>({i:sum(inC.filter(p=>p.mode===mo),p=>p.amt),o:sum(outC.filter(p=>p.mode===mo),p=>p.amt),n:inC.concat(outC).filter(p=>p.mode===mo).length});
 const tile=mo=>{const a=agg(mo);return`<div class="dxmt"><b>${mo}</b><span>${a.n} txn${a.n===1?'':'s'}</span><em class="g">In ${money(a.i)}</em><em>Out ${money(a.o)}</em></div>`};
 const cs=series(inC,r=>r.amt,R.a,R.b,F.g),os=series(outC,r=>r.amt,R.a,R.b,F.g);
 const rec=F.payC.slice().sort((x,y)=>(y.date+y.ts).localeCompare(x.date+x.ts)),pg=paged('recPay',rec,p=>({c:[esc(p.date),esc(p.party||'—'),p.out?A.seeIt('r','Paid'):A.seeIt('g','Received'),esc(p.mode),money(p.amt)],go:'/payments'}));
 const exp=pl&&pl.state==='ok'&&pl.cur.exp!=null?`<div class="dxbig">${money(pl.cur.exp)}</div><p class="dxfoot">Total expenses for the period from the Profit &amp; Loss report. A per-category split needs an expense-by-category report from the server.</p>`:'';
 if(!exp)need('Expense breakdown by category','No expense-by-category data is available from a verified endpoint (the /reports/expenses response format is not documented).');
 return sec('payments','violet','wallet','Payments &amp; expenses','Money actually received and paid — not the same as sales revenue.',sectionNote(m,['payments','sales','parties'],LAB)+`<div class="dxkg k5">${kp.join('')}</div>
  <div class="dxg2">${card('Payment method breakdown · received',donut(modes.map(mo=>({name:mo,v:agg(mo).i})).filter(x=>x.v>0),`<b>${cmp(rcv)}</b><small>received</small>`,{fmt:cmp,empty:'No payments received in this period'}))}
  ${card('Payment method breakdown · paid',donut(modes.map(mo=>({name:mo,v:agg(mo).o})).filter(x=>x.v>0),`<b>${cmp(pd)}</b><small>paid</small>`,{fmt:cmp,empty:'No payments made in this period'}))}
  ${card('Cash · UPI · Bank · Card · Other',`<div class="dxmts">${modes.map(tile).join('')}</div>`,{cls:'wide'})}
  ${card(gname(F.g)+' payment trend',lineChart({labels:cs.labels,series:[{name:'Received',color:'#16a34a',vals:cs.vals},{name:'Paid',color:'#d97706',vals:os.vals}],aria:'Payments received and paid'}),{cls:'wide'})}
  ${card('Expense breakdown by category',exp||na('Expense breakdown by category','No expense-by-category data is available from a verified endpoint (the /reports/expenses response format is not documented).'))}
  ${card('Recent payments',rec.length?A.table(['Date','Party','Direction','Mode','>Amount'],pg.rows,'')+pg.more:empty('No payments in this period'),{cls:'wide'})}</div>`)}

function secPerformance(m,R,F,P,pl){if(!(P.S||P.P||P.R))return'';
 const kp=[];
 if(P.R){const ok=pl&&pl.state==='ok';
  kp.push(ok&&pl.cur.gross!=null?kpi({label:'Gross profit',value:money(pl.cur.gross),delta:dbadge(pl.prev.gross!=null?delta(pl.cur.gross,pl.prev.gross):null),sub:'Profit & Loss report',href:'/reports/profit-loss'}):kpiNA('Gross profit','Gross profit & net profit',ok?'The Profit & Loss report responded but no gross-profit field was recognised (fields seen: '+(pl.cur.keys.join(', ')||'none')+').':pl&&pl.state==='err'?'The Profit & Loss report could not be loaded.':'Loading from the Profit & Loss report…'));
  kp.push(ok&&pl.cur.net!=null?kpi({label:'Net profit',value:money(pl.cur.net),delta:dbadge(pl.prev.net!=null?delta(pl.cur.net,pl.prev.net):null),sub:'Profit & Loss report',href:'/reports/profit-loss'}):kpiNA('Net profit','Gross profit & net profit',ok?'No net-profit field was recognised in the Profit & Loss report.':'Profit & Loss report unavailable.'));
  if(ok&&pl.cur.exp!=null&&pl.cur.rev!=null)kp.push(kpi({label:'Revenue vs expenses',value:`${cmp(pl.cur.rev)} <small>vs</small> ${cmp(pl.cur.exp)}`,sub:'Profit & Loss report',href:'/reports/profit-loss'}));else kp.push(kpiNA('Revenue vs expenses','Revenue vs expenses','Needs revenue and expense totals from the Profit & Loss report, which were not recognised.'))}
 else kp.push(kpiNA('Profit','Gross profit, net profit, revenue vs expenses','Needs the Reports permission.'));
 need('Profit trends','Profit over time needs a profit-by-period report; the Profit & Loss report returns one total per date range.');
 need('Profitability by product','Needs cost of goods per sold item (purchase cost at the time of sale), which the server does not return.');
 const sg=m.sales&&P.S?delta(tot(F.salesC),tot(F.salesP)):null,pg_=m.purch&&P.P?delta(tot(F.purC),tot(F.purP)):null,rg=m.pay?delta(tot(F.inC,x=>x.amt),tot(F.inP,x=>x.amt)):null;
 kp.push(kpi({label:'Sales growth',value:sg&&sg.p!=null?(sg.p>=0?'+':'')+sg.p+'%':sg&&sg.isNew?'New':sg?'0%':'—',cls:sg&&sg.p<0?'neg':'good',sub:'vs previous period'}));
 if(m.purch&&P.P)kp.push(kpi({label:'Purchase growth',value:pg_&&pg_.p!=null?(pg_.p>=0?'+':'')+pg_.p+'%':pg_&&pg_.isNew?'New':pg_?'0%':'—',sub:'vs previous period'}));
 if(m.pay)kp.push(kpi({label:'Collections growth',value:rg&&rg.p!=null?(rg.p>=0?'+':'')+rg.p+'%':rg&&rg.isNew?'New':rg?'0%':'—',cls:rg&&rg.p<0?'neg':'',sub:'money received'}));
 let svp='';if(m.sales&&m.purch&&P.S&&P.P){const a=series(m.sales,r=>r.total,R.a,R.b,F.g),b=series(m.purch,r=>r.total,R.a,R.b,F.g);const dif=tot(F.salesC)-tot(F.purC);
  svp=card('Sales vs purchases',colChart({labels:a.labels,series:[{name:'Sales',color:'#c8202b',vals:a.vals},{name:'Purchases',color:'#1c1917',vals:b.vals}],aria:'Sales versus purchases'})+`<p class="dxfoot top">Sales minus purchases this period: <b class="${dif<0?'neg':''}">${money(dif)}</b>. This is a comparison of billing, not profit.</p>`,{cls:'wide'})}
 let best='';if(m.salesLines&&P.S){const arr=[...aggProducts(F.salesC,m).values()].sort((x,y)=>y.amt-x.amt).slice(0,6);best=card('Best performing products · by sales value',barList(arr.map(x=>({name:x.name,v:x.amt,val:money(x.amt),sub:fnum(x.qty)+' units',go:'/items'})),{empty:'No sales lines in this period'}))}
 else if(P.S)best=card('Best performing products',na('Best performing products','The sales list does not include line items.'));
 /* alerts: only from computed, verifiable data */
 const al=[];const add=(lvl,t,s,go)=>al.push({lvl,t,s,go});
 if(m.items){const o=m.items.filter(i=>i.out).length,l=m.items.filter(i=>i.low).length;if(o)add('r',`${o} product${o===1?'':'s'} out of stock`,'Restock to avoid lost sales.','/inventory');if(l)add('o',`${l} product${l===1?'':'s'} running low`,'At or below the reorder level.','/inventory')}
 if(m.sales){const u=m.sales.filter(r=>r.due!=null&&r.due>0.005);if(u.length)add('o',`${u.length} unpaid or part-paid invoice${u.length===1?'':'s'}`,`${money(sum(u,r=>r.due))} still to collect.`,'/sales');
  const cur=tot(F.salesC),pv=tot(F.salesP);if(pv>0&&cur<pv*0.8)add('r',`Sales are down ${Math.round((pv-cur)/pv*100)}% vs the previous period`,`${money(cur)} now vs ${money(pv)} before.`,'/sales');
  const rows=F.salesC.filter(r=>r.paid!=null),bill=sum(rows,r=>r.total);if(rows.length>=5&&bill>0&&sum(rows,r=>r.paid)/bill<0.7)add('o','Less than 70% of billed sales has been collected',`Invoice collection rate ${pct(sum(rows,r=>r.paid),bill)}% in this period.`,'/sales');
  const tc=aggParty(F.salesC).sort((x,y)=>y.amt-x.amt)[0];if(tc&&F.salesC.length>=5&&tot(F.salesC)>0&&tc.amt/tot(F.salesC)>0.4)add('o',`${esc(tc.name)} is ${pct(tc.amt,tot(F.salesC))}% of your sales`,'High dependence on one customer.','/parties')}
 if(m.parties){const r=sum(m.parties,p=>p.recv),p=sum(m.parties,p=>p.pay);if(p>0&&p>r)add('o','You owe more than you are owed',`Payables ${money(p)} vs receivables ${money(r)}.`,'/reports/parties')}
 const alerts=card('Important business alerts',al.length?`<ul class="dxal">${al.map(a=>`<li class="${a.lvl}"><a href="#${a.go}">${ic(a.lvl==='r'?'circle-alert':'triangle-alert')}<span><b>${a.t}</b><small>${esc(a.s)}</small></span>${ic('chevron-right')}</a></li>`).join('')}</ul>`:`<div class="dxok">${ic('circle-check')}<span>No alerts. Stock, collections and sales look healthy.</span></div>`,{cls:'wide'});
 return sec('performance','cyan','chart-no-axes-combined','Business performance','Profit comes only from the Profit &amp; Loss report; nothing is estimated.',`<div class="dxkg k5">${kp.join('')}</div><div class="dxg2">${svp}${best}${alerts}</div>`)}

function missingBox(){if(!MISS.length)return'';return`<details class="dxmiss"><summary>${ic('info')}Not shown, and why <span>${MISS.length}</span></summary><ul>${MISS.map(x=>`<li><b>${esc(x[0])}</b><span>${esc(x[1])}</span></li>`).join('')}</ul><p>These widgets are left out on purpose instead of showing a guessed number. They become available once the server supplies the data.</p></details>`}

/* ---------- toolbar ---------- */
function toolbar(R){const bar=`<div class="dxf" role="group" aria-label="Dashboard date range">${PRESETS.map(p=>`<button type="button" data-dx="preset:${p[0]}" aria-pressed="${S.preset===p[0]}">${p[1]}</button>`).join('')}</div>`;
 const custom=S.preset==='custom'?`<div class="dxcu"><label>From <input type="date" data-dxd="from" value="${esc(R.a)}" max="${esc(ymd(startOfDay()))}"></label><label>To <input type="date" data-dxd="to" value="${esc(R.b)}" max="${esc(ymd(startOfDay()))}"></label>${S.err?`<span class="dxerr" role="alert">${esc(S.err)}</span>`:''}</div>`:'';
 const P=permissions(),nav=[['overview','Overview',1],['sales','Sales',P.S],['purchases','Purchases',P.P],['parties','Parties',P.S||P.P],['inventory','Inventory',P.I],['payments','Payments',P.S||P.P],['performance','Performance',1]].filter(x=>x[2]);
 const jump=c=>`<nav class="dxjump ${c}" aria-label="Jump to section">${nav.map(x=>`<button type="button" data-dx="jump:${x[0]}">${x[1]}</button>`).join('')}</nav>`;
 return`<div class="dxbar"><div class="dxbar-in">${bar}${custom}<p class="dxcmp">${esc(fmtRange(R.da,R.db))} <span>vs ${esc(fmtRange(R.dpa,R.dpb))}</span></p></div>${jump('d')}</div>${jump('m')}`}

function inner(){MISS=[];const m=base(),R=rangeOf(),P=permissions(),F=flow(m,R),pl=P.R?ensurePL(R):null;
 return toolbar(R)+secOverview(m,R,F,P,pl)+secSales(m,R,F,P)+secPurchases(m,R,F,P)+secParties(m,R,F,P)+secInventory(m,R,F,P)+secPayments(m,R,F,P,pl)+secPerformance(m,R,F,P,pl)+missingBox()}
function render(){if(!Live.active)return'';const{data}=Live.dataset();if(!data||!Object.keys(data).length)return'';
 try{return`<div id="dx" class="dx">${inner()}</div>`}catch(e){console.error('Dashboard analytics failed',e);return`<div id="dx" class="dx"><div class="dxwarn" role="alert">${ic('triangle-alert')}<span>The analytics sections could not be drawn. The summary above is unaffected.</span><button type="button" class="lnk" data-act="liverefresh">Retry</button></div></div>`}}
function paint(focus){const el=document.getElementById('dx');if(!el)return;const y=window.scrollY;try{el.innerHTML=inner()}catch(e){console.error(e);return}A.icons();window.scrollTo(0,y);
 if(focus){const f=el.querySelector(`[data-dx="${focus}"]`)||el.querySelector(`[data-dxd="${focus}"]`);if(f)f.focus({preventScroll:true})}}

/* ---------- events ---------- */
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-dx]');if(!b||!document.getElementById('dx'))return;const[k,...r]=b.dataset.dx.split(':'),v=r.join(':');
 if(k==='preset'){S.preset=v;S.err='';if(v==='custom'&&!S.from){const R=rangeOf();S.from=R.a;S.to=R.b}S.more={};saveS();paint(b.dataset.dx)}
 else if(k==='gran'){S.gran=v;saveS();paint(b.dataset.dx)}
 else if(k==='more'){S.more[v]=(S.more[v]||6)+6;paint(b.dataset.dx)}
 else if(k==='jump'){const t=document.getElementById('dx-'+v);if(t){const bar=document.querySelector('.dxbar'),off=(bar?bar.offsetHeight:0)+8;window.scrollTo({top:t.getBoundingClientRect().top+window.scrollY-off,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}}});
document.addEventListener('change',e=>{const i=e.target.closest&&e.target.closest('[data-dxd]');if(!i)return;const k=i.dataset.dxd;S[k]=i.value;
 const f=S.from,t=S.to;S.err='';if(f&&t){if(f>t){S.err='“From” is after “To”. The dates were swapped.';S.from=t;S.to=f}else if((parseD(t)-parseD(f))/864e5>1830)S.err='Choose a range of at most 5 years.'}
 S.more={};saveS();paint(k)});
Live.onReset(()=>{memo=null;PL.clear();S.more={}});

window.JoynDash={render,party:id=>{const p=base().partyById.get(String(id));return p?{id:p.id,name:p.name}:null},_test:{rangeOf,buckets,series,docs,delta,modeOf,dayKey,setPreset:(p,f,t)=>{S.preset=p;S.from=f||'';S.to=t||''}}};
})();
