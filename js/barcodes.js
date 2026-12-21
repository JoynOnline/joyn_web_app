/* ============================================================================
   JOYN — BARCODES & QR (live mode). Web counterpart of the Android "Barcodes & QR" screen ("Generate new barcodes / QR codes").
   Reference = strings recovered from the Android APK (compiled Flutter): tabs Barcode / QR Code · "Barcode Type" · "Barcode Value" ·
   "QR Code Value" / "QR Data (URL / Text)" · "Barcode Settings" ("Show text below barcode", text align, "Barcode Background") ·
   "QR Appearance" ("QR Shape", eye shape, error-correction level, "QR Background", "QR padding") · "Scan Code" ("Enter barcode/QR code", "Code scanned!") ·
   "Add to Label" · "Print / Open PDF Preview" ("System print / PDF", "Select Copies:", "Same Barcode for all Qty" / "Different Barcode for each Qty",
   "Batch Print (n)", "Paste CSV / Excel data", "Each row = one label").
   Data: items come from the real backend (GET /items through JoynLiveModules); "generate a new code" uses GET /barcode/generate (same call as the Items form).
   Codes are drawn in the browser with JsBarcode (1-D) and qrcode-generator (QR). Nothing here is written to the server.
   Exposes window.JoynCodes (bar, qr, scan, printPages) which js/labels.js reuses for the Label Editor.
   ========================================================================== */
(()=>{'use strict';
const A=window.JoynApp,LM=window.JoynLiveModules,Api=window.JoynApi;if(!A||!A.LIVE||!LM||!LM.core||!Api)return;
const K=LM.core,{esc,ic,toast}=A,$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const NS='http://www.w3.org/2000/svg';
/* ---------------- code rendering (shared with the Label Editor) ---------------- */
const BT=[['CODE128','CODE 128'],['CODE39','CODE 39'],['EAN13','EAN-13'],['EAN8','EAN-8'],['UPC','UPC-A'],['UPCE','UPC-E'],['ITF','ITF'],['ISBN','ISBN'],['codabar','Codabar']];
const BL=Object.fromEntries(BT),HELP={EAN13:'EAN-13 needs 12 digits (a check digit is added) or 13 digits.',EAN8:'EAN-8 needs 7 digits (a check digit is added) or 8 digits.',UPC:'UPC-A needs 11 digits (a check digit is added) or 12 digits.',UPCE:'UPC-E needs 6 to 8 digits.',CODE39:'CODE 39 accepts capital letters, digits and - . $ / + % space.',ITF:'ITF barcode can only encode an even number of digits.',ISBN:'ISBN needs 13 digits starting with 978 or 979.',codabar:'Codabar accepts digits and - $ : / . +, optionally framed by A, B, C or D.'};
function bar(v,o){o=o||{};v=String(v==null?'':v);if(!v)throw Error('Enter a value to encode.');if(!window.JsBarcode)throw Error('Barcode library did not load.');
 let f=o.type||'CODE128';if(f==='ISBN'){if(!/^(978|979)\d{10}$/.test(v))throw Error(HELP.ISBN);f='EAN13'}
 if(f==='ITF'&&(!/^\d+$/.test(v)||v.length%2))throw Error(HELP.ITF);
 const s=document.createElementNS(NS,'svg');
 try{JsBarcode(s,v,{format:f,displayValue:o.showText!==false,textAlign:o.align||'center',background:o.bg||'#ffffff',lineColor:'#111111',margin:o.margin==null?10:o.margin,height:o.h||80,width:2,fontSize:16,font:'sans-serif'})}
 catch(e){throw Error(HELP[o.type]||(v.length>80?'Unable to fit data in barcode':'This value cannot be encoded as '+(BL[o.type]||o.type)+'.'))}
 let vb=s.getAttribute('viewBox');if(!vb){const w=parseFloat(s.getAttribute('width')),h=parseFloat(s.getAttribute('height'));if(w&&h)s.setAttribute('viewBox','0 0 '+w+' '+h)}
 s.setAttribute('width','100%');s.setAttribute('height','100%');s.setAttribute('preserveAspectRatio','xMidYMid meet');s.removeAttribute('style');s.setAttribute('xmlns',NS);return s.outerHTML}
const eyeAt=(r,c,n)=>(r<7&&c<7)||(r<7&&c>=n-7)||(r>=n-7&&c<7);
function qr(v,o){o=o||{};v=String(v==null?'':v);if(!v)throw Error('Enter a value to encode.');if(!window.qrcode)throw Error('QR library did not load.');
 const q=qrcode(0,o.ec||'M');try{q.addData(v);q.make()}catch(e){throw Error('Unable to fit data in barcode')}
 const n=q.getModuleCount(),pad=Math.max(0,Math.min(8,o.pad==null?2:+o.pad)),S=n+2*pad,rnd=o.shape==='circle';let d='';
 for(let r=0;r<n;r++)for(let c=0;c<n;c++){if(!q.isDark(r,c)||eyeAt(r,c,n))continue;const x=c+pad,y=r+pad;
  d+=rnd?`M${x} ${y+.5}a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0z`:`M${x} ${y}h1v1h-1z`}
 [[0,0],[0,n-7],[n-7,0]].forEach(([r,c])=>{const x=c+pad,y=r+pad;
  d+=o.eye==='circle'?`M${x} ${y+3.5}a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0zM${x+1} ${y+3.5}a2.5 2.5 0 1 1 5 0a2.5 2.5 0 1 1 -5 0zM${x+2} ${y+3.5}a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0z`
   :`M${x} ${y}h7v7h-7zM${x+1} ${y+1}v5h5v-5zM${x+2} ${y+2}h3v3h-3z`});
 return`<svg xmlns="${NS}" viewBox="0 0 ${S} ${S}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet"><rect width="${S}" height="${S}" fill="${esc(o.bg||'#ffffff')}"/><path d="${d}" fill="#111111" fill-rule="evenodd"/></svg>`}
/* ---------------- scan dialog ---------------- */
let CAM=null;const stopCam=()=>{if(CAM){CAM.stop=true;try{CAM.stream.getTracks().forEach(t=>t.stop())}catch(e){}CAM=null}};
function scan(onCode){const can='BarcodeDetector'in window&&navigator.mediaDevices&&navigator.mediaDevices.getUserMedia;
 const d=A.dlg(`<form method="dialog" novalidate><header><h3>Scan Code</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb bq-sc">
  <video id="bqs_v" class="bq-vid" playsinline muted hidden></video><p class="mut" id="bqs_m">${can?'Opening scanner…':'Camera scanning is not supported in this browser. Enter the code below.'}</p>
  <div class="bq-row"><input class="inp" id="bqs_i" maxlength="100" placeholder="Enter barcode/QR code" autocomplete="off"><button type="button" class="b dk" id="bqs_go">Done</button></div>
  <button type="button" class="b" id="bqs_again" hidden>${ic('scan-line')}Scan Again</button><div class="er" id="bqs_e" role="alert"></div></div></form>`);
 const fin=c=>{c=String(c||'').trim();if(!c){$('#bqs_e',d).textContent='Enter a code first.';return}stopCam();d.close();toast('Code scanned!');onCode(c)};
 d.addEventListener('close',stopCam);$('#bqs_go',d).onclick=()=>fin($('#bqs_i',d).value);$('#bqs_i',d).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();fin(e.target.value)}});
 async function start(){if(!can)return;const m=$('#bqs_m',d),ag=$('#bqs_again',d);ag.hidden=true;
  try{const det=new BarcodeDetector(),v=$('#bqs_v',d),stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});stopCam();CAM={stream,stop:false};v.hidden=false;v.srcObject=stream;await v.play();m.textContent='Scanning will happen automatically';
   const loop=async()=>{if(!CAM||CAM.stop)return;try{const r=await det.detect(v);if(r&&r[0]&&r[0].rawValue){fin(r[0].rawValue);return}}catch(e){}setTimeout(loop,250)};loop()}
  catch(e){m.textContent='Could not open the camera'+(e&&e.name==='NotAllowedError'?' (permission denied)':'')+'. Enter the code below.';ag.hidden=false;ag.onclick=start}}
 start();setTimeout(()=>{const i=$('#bqs_i',d);if(i)i.focus()},30);return d}
/* ---------------- print: every body child except #bq-print is hidden while printing ---------------- */
function printPages(pages,size){let box=$('#bq-print');if(box)box.remove();box=document.createElement('div');box.id='bq-print';box.setAttribute('aria-hidden','true');
 box.innerHTML=pages.map(p=>`<div class="bq-pg">${p}</div>`).join('');document.body.append(box);
 let st=$('#bq-pgsz');if(st)st.remove();if(size){st=document.createElement('style');st.id='bq-pgsz';st.textContent=`@page{size:${size.w}mm ${size.h}mm;margin:0}`;document.head.append(st)}
 document.body.classList.add('bq-printing');if(size)document.body.classList.add('bq-exact');
 const done=()=>{document.body.classList.remove('bq-printing','bq-exact');box.remove();if(st)st.remove();removeEventListener('afterprint',done)};addEventListener('afterprint',done);
 setTimeout(()=>window.print(),60)}
window.JoynCodes={bar,qr,scan,printPages,BT,BL};

/* ---------------- page state ---------------- */
const dB=()=>({tab:'barcode',type:'CODE128',bv:'',qv:'',item:'',q:'',showText:true,align:'center',bg:'#ffffff',shape:'square',eye:'square',ec:'M',qbg:'#ffffff',pad:2,err:''});
let B=dB();K.Live.onReset(()=>{B=dB()});
const it=id=>K.find('items',id),isQ=()=>B.tab==='qr',val=()=>isQ()?B.qv:B.bv;
const codeOf=i=>i?(i.barcode||i.itemCode||i.id):'';
const price=i=>i&&i.salePrice!=null&&i.salePrice!==''?K.R(i.salePrice):'';
const rerender=()=>{const y=scrollY;A.route();scrollTo(0,y)};
function opts(){return isQ()?{ec:B.ec,shape:B.shape,eye:B.eye,bg:B.qbg,pad:B.pad}:{type:B.type,showText:B.showText,align:B.align,bg:B.bg}}
function draw(v,o,qrMode){return(qrMode?qr:bar)(v,o)}
function prevInner(){const v=val().trim(),i=it(B.item);if(!v)return{html:'<span class="mut">Your code appears here</span>',err:'',cap:''};
 try{const h=draw(v,opts(),isQ()),cap=i?`<b>${esc(i.name)}</b>${price(i)?`<span>${esc(price(i))}</span>`:''}`:'';return{html:`<div class="bq-code ${isQ()?'q':'b'}">${h}</div>`,err:'',cap}}
 catch(e){return{html:'<span class="mut">Your code appears here</span>',err:e.message||'Could not generate this code.',cap:''}}}
function paint(){const p=prevInner(),a=$('#bq_prev'),e=$('#bq_err'),c=$('#bq_cap');if(a)a.innerHTML=p.html;if(e)e.textContent=p.err;if(c)c.innerHTML=p.cap;B.err=p.err;
 const ok=!!val().trim()&&!p.err;$$('[data-bq="print"],[data-bq="label"]').forEach(b=>b.disabled=!ok)}
const row=(l,inner)=>`<div class="bq-fld"><label class="lab">${l}</label>${inner}</div>`;
const sg=(k,cur,arr)=>`<div class="bq-seg" role="group">${arr.map(([v,l])=>`<button type="button" class="${cur===v?'on':''}" aria-pressed="${cur===v}" data-bq="set:${k}:${v}">${l}</button>`).join('')}</div>`;
const color=(k,v)=>`<div class="bq-color"><input type="color" value="${esc(v)}" data-bqc="${k}" aria-label="Color"><span>${esc(v.toUpperCase())}</span></div>`;
function results(){const q=B.q.trim().toLowerCase();if(!q)return'';const a=K.rows('items').filter(i=>`${i.name||''} ${i.category||''} ${i.barcode||''} ${i.itemCode||''}`.toLowerCase().includes(q)).slice(0,8);
 return a.length?a.map(i=>`<button type="button" class="bq-res" data-bq="pick:${esc(i.id)}"><b>${esc(i.name)}</b><small>${esc([i.category,i.barcode||i.itemCode,price(i)].filter(Boolean).join(' · '))}</small></button>`).join(''):'<div class="bq-res none">No matching items</div>'}
function barcodesPage(){K.ensure('items');K.setCurk(['items']);const items=K.ST.items,cur=it(B.item),qm=isQ();
 const picker=`<div class="bq-fld"><label class="lab" for="bq_s">Item (optional)</label>${cur?`<div class="bq-chip"><span><b>${esc(cur.name)}</b><small>${esc(price(cur))}</small></span><button type="button" class="ib sm" data-bq="clear" aria-label="Remove item">${ic('x')}</button></div>`
  :`<div class="bq-row"><input id="bq_s" class="inp" type="search" data-bqi="q" value="${esc(B.q)}" placeholder="${items.rows?'Search by name, category, barcode...':'Loading items…'}" autocomplete="off"><button type="button" class="b" data-bq="scan" aria-label="Scan code">${ic('scan-line')}Scan</button></div><div class="bq-res-l" id="bq_res">${results()}</div>`}</div>`;
 const valueFld=row(qm?'QR Data (URL / Text)':'Barcode Value',`<div class="bq-row"><input id="bq_v" class="inp" data-bqi="v" maxlength="${qm?500:100}" value="${esc(val())}" placeholder="${qm?'QR Code Value':'Barcode Value'}" autocomplete="off"><button type="button" class="b" data-bq="scan" aria-label="Scan code">${ic('scan-line')}</button>${qm?'':`<button type="button" class="b" data-bq="gen" aria-label="Generate new barcode" title="Generate new barcode">${ic('refresh-cw')}</button>`}</div>`);
 const bset=`<div class="bq-grp"><b class="sect">Barcode Settings</b>${row('Barcode Type',`<select class="inp" data-bqs="type">${BT.map(([v,l])=>`<option value="${v}"${B.type===v?' selected':''}>${l}</option>`).join('')}</select>`)}
  <label class="bq-tg"><input type="checkbox" data-bqk="showText"${B.showText?' checked':''}><span>Show text below barcode</span></label>
  ${B.showText?row('Text align',sg('align',B.align,[['left','Left'],['center','Center'],['right','Right']])):''}${row('Barcode Background',color('bg',B.bg))}</div>`;
 const qset=`<div class="bq-grp"><b class="sect">QR Appearance</b>${row('QR Shape',sg('shape',B.shape,[['square','Square'],['circle','Circle']]))}${row('Eye shape',sg('eye',B.eye,[['square','Square'],['circle','Circle']]))}
  ${row('Error correction',`<select class="inp" data-bqs="ec">${[['L','Low'],['M','Medium'],['Q','Quartile'],['H','High']].map(([v,l])=>`<option value="${v}"${B.ec===v?' selected':''}>${l}</option>`).join('')}</select>`)}
  ${row('QR Background',color('qbg',B.qbg))}${row('QR padding: <b id="bq_padv">'+B.pad+'</b>',`<input type="range" min="0" max="8" step="1" value="${B.pad}" data-bqr="pad" aria-label="QR padding">`)}</div>`;
 const p=prevInner(),ok=!!val().trim()&&!p.err;
 return K.page('Barcodes &amp; QR',`<button class="b" data-go="/labels">${ic('tags')}My Labels</button>`,
 `<p class="lede">Generate new barcodes / QR codes</p><div class="bq-g"><div class="card bq-f"><div class="seg bq-tabs" role="tablist">${[['barcode','Barcode','barcode'],['qr','QR Code','qr-code']].map(([k,l,i])=>`<button role="tab" aria-selected="${B.tab===k}" data-bq="tab:${k}">${ic(i)}${l}</button>`).join('')}</div>
 ${picker}${valueFld}${qm?qset:bset}</div>
 <div class="card bq-p"><h2 class="rgh">Preview</h2><div class="bq-prev" id="bq_prev">${p.html}</div><div class="bq-cap" id="bq_cap">${p.cap}</div><div class="er" id="bq_err" role="alert">${esc(p.err)}</div>
 <div class="bq-act"><button class="b red" data-bq="label"${ok?'':' disabled'}>${ic('tags')}Add to Label</button><button class="b dk" data-bq="print"${ok?'':' disabled'}>${ic('printer')}Print / Open PDF Preview</button></div></div></div>`)}
/* ---------------- print dialog ---------------- */
function addStr(s,n){let a=s.split('').reverse(),c=n,i=0;while(c>0&&i<a.length||c>0){const d=(+a[i]||0)+c;a[i]=String(d%10);c=Math.floor(d/10);i++}return a.reverse().join('')}
function nextVal(v,type,i){if(!i)return v;const body={EAN13:/^\d{13}$/,EAN8:/^\d{8}$/,UPC:/^\d{12}$/}[type];if(body&&body.test(v))return addStr(v.slice(0,-1),i);
 const m=/^(.*?)(\d+)$/.exec(v);return m?m[1]+addStr(m[2],i):v+'-'+(i+1)}
function parseCsv(t){return String(t||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>{const c=l.split(/\t|,/).map(x=>x.trim().replace(/^"|"$/g,''));return{v:c[0],t:c.slice(1).join(' ')}}).filter(r=>r.v)}
function printDialog(){const v=val().trim();if(!v||B.err)return;
 const d=A.dlg(`<form method="dialog" novalidate><header><h3>Print Label</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb bq-pd">
 <label class="lab" for="pd_n">Select Copies:</label><input id="pd_n" class="inp" type="number" min="1" max="200" value="1" inputmode="numeric">
 <div class="bq-modes" role="radiogroup"><label><input type="radio" name="pd_m" value="same" checked><span>Same Barcode for all Qty</span></label><label><input type="radio" name="pd_m" value="diff"><span>Different Barcode for each Qty</span></label></div>
 <p class="mut" id="pd_h">Each label carries the same value.</p>
 <label class="lab" for="pd_c">Paste CSV / Excel data</label><textarea id="pd_c" class="inp" rows="4" placeholder="value, text (optional)"></textarea><small class="mut">Each row = one label. When rows are pasted they replace the copies above.</small>
 <div class="er" id="pd_e" role="alert"></div></div><footer class="bq-ft"><button type="button" class="b" data-x>Cancel</button><button type="button" class="b dk" id="pd_go">${ic('printer')}<span id="pd_gl">Print</span></button></footer><p class="mut bq-sys">System print / PDF</p></form>`);
 const n=()=>Math.max(1,Math.min(200,parseInt($('#pd_n',d).value,10)||1)),mode=()=>($('input[name=pd_m]:checked',d)||{}).value,csv=()=>parseCsv($('#pd_c',d).value);
 const upd=()=>{const c=csv().length,t=c||n();$('#pd_gl',d).textContent=t>1?`Batch Print (${t})`:'Print';$('#pd_h',d).textContent=mode()==='diff'?'Batch print: each label’s value increases by one.':'Each label carries the same value.'};
 d.addEventListener('input',upd);d.addEventListener('change',upd);
 $('#pd_go',d).onclick=()=>{const c=csv(),i=it(B.item);let list;
  if(c.length)list=c.map(r=>({v:r.v,t:r.t}));else list=Array.from({length:n()},(_,k)=>({v:mode()==='diff'?nextVal(v,B.type,k):v,t:''}));
  try{const pages=list.map(r=>{const cap=r.t?`<span>${esc(r.t)}</span>`:(i&&!c.length?`<b>${esc(i.name)}</b>${price(i)?`<span>${esc(price(i))}</span>`:''}`:'');return`<div class="bq-lbl"><div class="bq-code ${isQ()?'q':'b'}">${draw(r.v,opts(),isQ())}</div><div class="bq-cap">${cap}</div></div>`});
   d.close();printPages(pages,null)}catch(e){$('#pd_e',d).textContent=(e.message||'Could not print.')+(c.length?' Check the pasted rows.':'')}};
 upd()}
/* ---------------- actions ---------------- */
const ACT={
 tab:t=>{B.tab=t==='qr'?'qr':'barcode';rerender()},
 set:s=>{const[k,v]=s.split(':');B[k]=v;rerender()},
 pick:id=>{const i=it(id);if(!i)return;B.item=id;B.q='';const c=String(codeOf(i));B.bv=c;B.qv=c;rerender()},
 clear:()=>{B.item='';rerender()},
 scan:()=>scan(c=>{const m=K.rows('items').find(i=>String(i.barcode||'')===c||String(i.itemCode||'')===c);if(m){B.item=m.id;B.q=''}B.bv=c;B.qv=c;rerender()}),
 gen:async()=>{try{const d=await Api.request('/barcode/generate');if(!d||!d.barcode)throw 0;B.bv=String(d.barcode);B.item='';rerender()}catch(e){toast(e&&e.kind?K.apiMsg(e):'Could not generate a code.',1)}},
 print:printDialog,
 label:()=>{const v=val().trim();if(!v||B.err)return;const i=it(B.item);if(window.JoynLabels)window.JoynLabels.fromCode({kind:isQ()?'qr':'barcode',value:v,opts:opts(),name:i?i.name:'',price:i?price(i):''});else toast('Labels are not available.',1)}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-bq]');if(!b||b.disabled||!/^#\/barcodes/.test(location.hash))return;const[n,...r]=b.dataset.bq.split(':');if(ACT[n]){e.preventDefault();ACT[n](r.join(':'))}});
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset||!/^#\/barcodes/.test(location.hash))return;
 if(t.dataset.bqi==='v'){if(isQ())B.qv=t.value;else B.bv=t.value;paint()}
 else if(t.dataset.bqi==='q'){B.q=t.value;const r=$('#bq_res');if(r)r.innerHTML=results()}
 else if(t.dataset.bqr==='pad'){B.pad=+t.value;const p=$('#bq_padv');if(p)p.textContent=t.value;paint()}
 else if(t.dataset.bqc){B[t.dataset.bqc]=t.value;const s=t.nextElementSibling;if(s)s.textContent=t.value.toUpperCase();paint()}});
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!/^#\/barcodes/.test(location.hash))return;
 if(t.dataset.bqs){B[t.dataset.bqs]=t.value;paint()}else if(t.dataset.bqk==='showText'){B.showText=t.checked;rerender()}});
LM.register('barcodes',barcodesPage);
})();
