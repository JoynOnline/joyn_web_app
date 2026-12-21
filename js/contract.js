/* ============================================================================
   JOYN — CONTRACT ADAPTER (backend source of truth: api.joynonline.in src of 2026-10-28)
   The screens speak the Web Developer Guide's field names (salePrice, stockQuantity, gstRate, amount, ...).
   The deployed backend source differs from that guide (see docs/CONTRACT-DISCREPANCIES.md). This layer wraps JoynApi.request and
   translates paths, query strings, request bodies and responses so the UI talks to the REAL routes. Nothing is invented: every
   route and field below was read from the backend controllers. Operations the backend does not provide throw a clear error.
   ========================================================================== */
(()=>{'use strict';
const Api=window.JoynApi;if(!Api||Api.__contract)return;const raw=Api.request.bind(Api),E=Api.ApiError;
const uuid=()=>{try{if(crypto.randomUUID)return crypto.randomUUID()}catch(e){}
 const h=n=>[...Array(n)].map(()=>Math.floor(Math.random()*16).toString(16)).join('');return`${h(8)}-${h(4)}-4${h(3)}-${'89ab'[Math.floor(Math.random()*4)]}${h(3)}-${h(12)}`};
const unsupported=m=>{throw new E('http',m,{status:501})};
const withBiz=p=>{const b=Api.businessId();if(!b)return p;return p+(p.includes('?')?'&':'?')+'businessId='+encodeURIComponent(b)};
/* ---- idempotency: a retried submission reuses the same client id; the server's primary key then rejects a true duplicate ---- */
const pend=new Map(),flight=new Map();   /* flight: identical party submissions currently in flight share ONE request */
function idemId(kind,body){const k=kind+'|'+Api.businessId()+'|'+JSON.stringify(body),n=Date.now();for(const[x,v]of pend)if(n-v.t>120000)pend.delete(x);
 const e=pend.get(k);if(e)return{id:e.id,key:k};const id=uuid();pend.set(k,{id,t:n});return{id,key:k}}
/* ---- field maps: backend -> UI ---- */
const nItem=i=>({...i,itemNo:i.itemCode||(i.itemNumber?'ITM-'+i.itemNumber:''),salePrice:i.sellingPrice,stockQuantity:i.stock,gstRate:i.taxRatePercent,hsnCode:i.hsnSac,itemCode:i.sku,lowStockAlert:i.minStockAlert});
const nParty=p=>{const sg=p.currentBalance!==undefined&&p.currentBalance!==null?Number(p.currentBalance)||0:(/pay/i.test(p.balanceType||'')?-1:1)*Math.abs(Number(p.openingBalance)||0);
 return{...p,_type:p.partyType,_bal:p.balanceType,_signed:sg,currentBalance:Math.abs(sg),balanceType:sg<0?'Payable':'Receivable',partyType:/supp|vend/i.test(p.partyType||'')?'Supplier':'Customer'}};
const nPay=p=>({...p,amount:p.receivedAmount,paymentMode:p.paymentType,paymentDate:p.date,isPaymentOut:p.isPaymentOut?1:0});
const mapList=(d,key,f)=>Array.isArray(d&&d[key])?{...d,[key]:d[key].map(f)}:d;
const digits=v=>String(v||'').replace(/\D/g,'').slice(-10);
/* ---- body maps: UI -> backend ---- */
const V11=()=>!!(window.JOYN&&window.JOYN.BACKEND_V11);
const NATIVE=['name','sku','barcode','barcodeMode','unit','category','hsnSac','location','purchasePrice','sellingPrice','salePriceTaxMode','purchasePriceTaxMode','salePriceTaxType','purchasePriceTaxType','discountOnSalePrice','discountType','taxRateLabel','taxRatePercent','stock','minStockAlert','photoPath'];
function itemBody(b,create){const o={};
 if(b&&b.__native){/* full Android-parity payload (JoynItems). Backend PUT applies name/prices/stock only until BACKEND_V11 */ const core=['name','sellingPrice','purchasePrice','stock'];NATIVE.forEach(k=>{if(b[k]===undefined||b[k]===null)return;if(create||V11()||core.includes(k))o[k]=b[k]});return o}const s=(k,v)=>{if(v!==undefined&&v!==''&&v!==null)o[k]=v};
 s('name',b.name);s('sellingPrice',b.salePrice);s('purchasePrice',b.purchasePrice);
 if(create||V11()){if(create)s('stock',b.openingStock);s('minStockAlert',b.lowStockAlert);s('unit',b.unit);s('hsnSac',b.hsnCode);s('barcode',b.barcode);s('sku',b.itemCode);
  if(b.gstRate!==undefined){s('taxRatePercent',b.gstRate);s('taxRateLabel',Number(b.gstRate)>0?`GST ${b.gstRate}%`:'None')}}
 return o}
const PNATIVE=['name','category','contactNumber','email','address','city','openingBalance','balanceType','creditLimit','partyType','priorityLevel','avatarIndex','photoPath','gstNumber','gstType','state','placeOfSupply','asOfDate'];
function partyBody(b){if(b&&b.__native){const o={};PNATIVE.forEach(k=>{if(b[k]!==undefined)o[k]=b[k]});return o}const sup=/supp|vend/i.test(b.partyType||''),o={};PNATIVE.forEach(k=>{if(b[k]!==undefined&&b[k]!=='')o[k]=b[k]});   /* never silently drop gst/state/priority/etc. on the non-native path */
 return{...o,name:b.name,partyType:/^both$/i.test(b.partyType||'')?'both':sup?'supplier':'customer',contactNumber:digits(b.contactNumber),address:b.billingAddress||b.address||'',
 openingBalance:Number(b.openingBalance)||0,balanceType:b.balanceType?(/pay/i.test(b.balanceType)?'toPay':'toReceive'):(sup?'toPay':'toReceive')}}
async function request(path,opts={}){const method=(opts.method||'GET').toUpperCase(),[p0,qs]=path.split('?'),q=qs?'?'+qs:'';let m;
 /* business profile: no endpoint exists; the owner/profile fields come back with GET /business/my-businesses */
 if(method==='GET'&&p0==='/business/profile'){try{return await raw('/business/profile',opts)}catch(e){if(!(e&&e.status===404))throw e;   /* older server without the Phase-8 profile route */
   const d=await raw('/business/my-businesses',{business:false});const l=(d&&d.businesses)||[],b=l.find(x=>x.id===Api.businessId());return{success:true,business:b||null}}}
 /* items */
 if(p0==='/items'&&method==='GET')return mapList(await raw(withBiz('/items'),opts),'items',nItem);
 if(p0==='/items/summary'){const d=await raw(withBiz('/items')),it=(d.items||[]).map(nItem);
  return{success:true,summary:{totalItems:it.length,lowStockItems:it.filter(i=>i.stock<=i.minStockAlert).length,totalStockValue:Math.round(it.reduce((s,i)=>s+(i.stock||0)*(i.purchasePrice||0),0)*100)/100}}}
 if(p0==='/items'&&method==='POST'){const ib=itemBody(opts.body||{},true),{id,key}=idemId('item',ib);try{const d=await raw('/items',{...opts,body:{...ib,id,businessId:Api.businessId()}});pend.delete(key);return d&&d.item?{...d,item:nItem(d.item)}:d}catch(e){if(e.status&&e.status<500&&e.status!==408)pend.delete(key);throw e}}
 if((m=p0.match(/^\/items\/([^/]+)$/))&&method==='PUT')return raw(p0,{...opts,body:itemBody(opts.body||{},false)});   /* backend PUT applies only name, sellingPrice, purchasePrice, stock */
 /* parties */
 if(p0==='/parties'&&method==='GET')return mapList(await raw(withBiz('/parties'),opts),'parties',nParty);
 if(p0==='/parties'&&method==='POST'){const pb=partyBody(opts.body||{}),{id,key}=idemId('party',pb);
  if(flight.has(key)){try{console.info('[JOYN] duplicate party submit coalesced (same request id)',id)}catch(_){}return flight.get(key)}   /* double-click / Enter+click: one POST only */
  const run=(async()=>{try{const d=await raw('/parties',{...opts,body:{...pb,id,businessId:Api.businessId()}});
    const sp=d&&(d.party||(d.data&&!Array.isArray(d.data)&&d.data.id?d.data:null));
    if(!sp||!sp.id)throw new E('contract','The server did not confirm the party was saved. Check the Parties list before trying again.',{status:200,data:d});   /* keep pend: a retry reuses the SAME id */
    pend.delete(key);return{...d,party:nParty(sp)}}
   catch(e){const q=e&&e.status===409&&e.data&&(e.data.party||e.data.existing);if(q&&q.id){pend.delete(key);try{console.info('[JOYN] server reported duplicate request id; using the original record',q.id)}catch(_){}return{...e.data,success:true,duplicate:true,party:nParty(q)}}
    if(e.status&&e.status<500&&e.status!==408&&e.kind!=='contract')pend.delete(key);throw e}})();
  flight.set(key,run);run.then(()=>flight.delete(key),()=>flight.delete(key));return run}
 if((m=p0.match(/^\/parties\/([^/]+)$/))&&method==='PUT'&&opts.body&&opts.body.__native)return raw(p0,{...opts,body:partyBody(opts.body)});
 if((m=p0.match(/^\/parties\/([^/]+)\/statement$/)))return raw('/reports/party-statement/'+m[1],opts);
 /* payments */
 if(p0==='/payments'&&method==='GET')return mapList(await raw(withBiz('/payments'),opts),'payments',nPay);
 if(p0==='/payments'&&method==='POST'){const b=opts.body||{},body={date:b.paymentDate||b.date,partyId:b.partyId,partyName:b.partyName||'',partyPhone:b.partyPhone||'',receivedAmount:Number(b.amount),paymentType:b.paymentMode||'Cash',isPaymentOut:Number(b.isPaymentOut)===1};
  const{id,key}=idemId('pay',body);try{const d=await raw('/payments',{...opts,body:{...body,id,businessId:Api.businessId()}});pend.delete(key);return d}catch(e){if(e.status&&e.status<500&&e.status!==408)pend.delete(key);throw e}}
 /* sales / purchases: the backend exposes /orders only */
 if(p0==='/sales'||p0==='/sales/orders'){if(method==='GET')return raw(withBiz('/sales/orders'+q),opts);
  const b=opts.body||{},{id,key}=idemId('sale',b);try{const d=await raw('/sales/orders',{...opts,body:{...b,id,businessId:Api.businessId()}});pend.delete(key);return d}catch(e){if(e.status&&e.status<500&&e.status!==408)pend.delete(key);throw e}}
 if(p0==='/purchases'||p0==='/purchases/orders'){if(method==='GET')return raw(withBiz('/purchases/orders'+q),opts);
  const b=opts.body||{},{id,key}=idemId('purch',b);try{const d=await raw('/purchases/orders',{...opts,body:{...b,id,businessId:Api.businessId()}});pend.delete(key);return d}catch(e){if(e.status&&e.status<500&&e.status!==408)pend.delete(key);throw e}}
 if((m=p0.match(/^\/purchases\/([^/]+)$/))){if(method==='DELETE')unsupported('The backend has no purchase-delete route.');return raw('/purchases/orders/'+m[1],opts)}
 /* team */
 if(p0==='/team'&&method==='GET')return raw(withBiz('/team'),opts);
 if(p0==='/team/activity-logs')return raw(withBiz('/team/activity-logs'+(qs?'?'+qs:'')).replace('?businessId','?businessId'),opts);
 /* reports: the backend reads asOfDate (the guide says asOnDate) */
 if(p0.startsWith('/reports/'))return raw(p0+q.replace('asOnDate=','asOfDate='),opts);
 return raw(path,opts)}
Api.request=request;Api.__contract=true;window.JoynContract={normalize:{item:nItem,party:nParty,payment:nPay}};
})();