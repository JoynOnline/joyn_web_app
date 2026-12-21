/* ============================================================================
   JOYN — LABELS (live mode): "My Labels", "New Label" (size) and the "Label Editor". Android reference = strings recovered from the APK:
   My Labels (search "Search labels...", "No saved labels yet", "Create your first label and save it here for quick access.", "No matching labels"),
   card actions Rename Label / Duplicate Label / Delete Label? / Print Label, New Label (name "e.g., Product Sticker", Gap Label / Continuous Roll, size in mm; app default 50x38mm),
   Label Editor (Add Text · Add Barcode · Add QR Code · Add Image · Add Line · Add Sticker (emoji), text bold/italic/underline/alignment/colour/opacity,
   "Label background color", border style, Grid, Save Label -> "Label saved", printing an unsaved label -> save first).
   Like the Android app, label designs are stored on the device (here: this browser, per business) — the Joyn server has no label endpoint.
   Printing = the browser's system print / PDF at the exact label size. Bluetooth thermal printers (Seznik / FlashLabel / TSPL) cannot be driven from this web app.
   ========================================================================== */
(()=>{'use strict';
const A=window.JoynApp,LM=window.JoynLiveModules,Api=window.JoynApi,C=window.JoynCodes;if(!A||!A.LIVE||!LM||!LM.core||!Api||!C)return;
const K=LM.core,{esc,ic,toast}=A,$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const KEY='joyn_saved_labels_v2',GK='joyn_label_grid_v1',bk=()=>KEY+':'+(Api.businessId()||'');
function load(){try{const a=JSON.parse(localStorage.getItem(bk())||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
function save(a){try{localStorage.setItem(bk(),JSON.stringify(a));return true}catch(e){toast('Could not save: browser storage is full or blocked.',1);return false}}
const uid=()=>'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const PRESETS=[['50x38','50 × 38 mm',50,38],['4x6','4 × 6 in',101.6,152.4],['custom','Custom size',0,0]];
const num=(v,d)=>{const n=parseFloat(v);return Number.isFinite(n)?n:d},cl=(v,a,b)=>Math.min(b,Math.max(a,v));
const blank=(w,h,roll,name)=>({id:'',name:name||'',w,h,roll:!!roll,bg:'#ffffff',bs:'none',bc:'#111111',bw:.4,els:[]});
let E=null,SEL='',ZOOM=1,GRID=(()=>{try{return localStorage.getItem(GK)==='1'}catch(e){return false}})(),LQ='',SZ={name:'',roll:false,p:'50x38',w:50,h:38};
K.Live.onReset(()=>{E=null;SEL='';ZOOM=1;LQ='';SZ={name:'',roll:false,p:'50x38',w:50,h:38}});
const rerender=()=>{const y=scrollY;A.route();scrollTo(0,y)};
/* ---------------- label rendering (px for the editor, mm for printing) ---------------- */
const PT=.3528;
function elHtml(e,u){const f=u.f;let inner='';
 try{if(e.t==='text')inner=`<div class="lb-tx" style="font-size:${f(e.size*PT)};font-weight:${e.b?800:500};font-style:${e.i?'italic':'normal'};text-decoration:${e.u?'underline':'none'};text-align:${e.al};color:${esc(e.c)}">${esc(e.text||'').replace(/\n/g,'<br>')}</div>`;
 else if(e.t==='barcode')inner=C.bar(e.value,{...e.o,fit:true,margin:2});else if(e.t==='qr')inner=C.qr(e.value,e.o||{});
 else if(e.t==='image')inner=`<img src="${esc(e.src)}" alt="" style="width:100%;height:100%;object-fit:contain">`;
 else if(e.t==='line')inner=`<div style="width:100%;height:100%;background:${esc(e.c)}"></div>`;
 else if(e.t==='shape')inner=`<div style="width:100%;height:100%;box-sizing:border-box;background:${esc(e.fill)};border:${f(e.sw)} solid ${esc(e.c)};border-radius:${e.shape==='ellipse'?'50%':e.shape==='round'?f(2):'0'}"></div>`;
 else if(e.t==='sticker')inner=`<div class="lb-st" style="font-size:${f(Math.min(e.w,e.h)*.8)}">${esc(e.text)}</div>`}
 catch(x){inner=`<div class="lb-bad" title="${esc(x.message)}">!</div>`}
 return inner}
function lblHtml(L,u,ed){const f=u.f,bs={none:'none',solid:'solid',dashed:'dashed',dotted:'dotted',double:'double'}[L.bs]||'none';
 return`<div class="lb" style="width:${f(L.w)};height:${f(L.h)};background:${esc(L.bg)};${bs!=='none'?`border:${f(Math.max(.2,L.bw))} ${bs} ${esc(L.bc)};`:''}${ed&&GRID?`background-image:linear-gradient(#0001 1px,transparent 1px),linear-gradient(90deg,#0001 1px,transparent 1px);background-size:${f(5)} ${f(5)};`:''}">`+
 L.els.map(e=>`<div class="lb-el${ed&&e.id===SEL?' sel':''}${e.lock?' lk':''}" ${ed?`data-eid="${e.id}"`:''} style="left:${f(e.x)};top:${f(e.y)};width:${f(e.w)};height:${f(e.h)};opacity:${e.op};transform:rotate(${e.r||0}deg)">${elHtml(e,u)}${ed&&e.id===SEL&&!e.lock?'<i class="lb-h" data-rs="1"></i>':''}</div>`).join('')+'</div>'}
const PX=()=>({f:v=>(v*pxmm()).toFixed(2)+'px'}),MM={f:v=>(+v).toFixed(2)+'mm'};
const pxmm=()=>{const L=E,base=cl(560/Math.max(L?L.w:50,20),2,9);return base*ZOOM};
/* ---------------- My Labels ---------------- */
function listPage(){const all=load(),q=LQ.trim().toLowerCase(),a=q?all.filter(l=>l.name.toLowerCase().includes(q)):all;
 const card=l=>{const k=Math.min(1,200/(l.w*3.2),120/(l.h*3.2));const u={f:v=>(v*3.2*k).toFixed(2)+'px'};
  return`<article class="card lbc"><button type="button" class="lbc-pv" data-lb="edit:${esc(l.id)}" aria-label="Edit ${esc(l.name)}"><span class="lbc-fit">${lblHtml(l,u,false)}</span></button>
  <div class="lbc-i"><b>${esc(l.name)}</b><small class="mut">${+l.w.toFixed(1)} × ${+l.h.toFixed(1)} mm · ${l.roll?'Continuous Roll':'Gap Label'}</small></div>
  <div class="lbc-a"><button class="b sm" data-lb="edit:${esc(l.id)}">${ic('pencil')}Edit</button><button class="b sm dk" data-lb="print:${esc(l.id)}">${ic('printer')}Print Label</button>
  <button class="ib sm" data-lb="rename:${esc(l.id)}" aria-label="Rename Label" title="Rename Label">${ic('type')}</button><button class="ib sm" data-lb="dup:${esc(l.id)}" aria-label="Duplicate Label" title="Duplicate Label">${ic('copy')}</button><button class="ib sm" data-lb="del:${esc(l.id)}" aria-label="Delete Label" title="Delete Label">${ic('trash-2')}</button></div></article>`};
 return K.page('My Labels',`<button class="b" data-go="/barcodes">${ic('qr-code')}Barcodes &amp; QR</button><button class="b red" data-lb="new">${ic('plus')}New Label</button>`,
 `${all.length?`<div class="tools"><input class="q" type="search" data-lbq="1" value="${esc(LQ)}" placeholder="Search labels..." aria-label="Search labels"></div>`:''}
 ${a.length?`<div class="lbg" id="lbg">${a.map(card).join('')}</div>`:`<div class="card">${A.emptyS('tags',all?'No matching labels':'No saved labels yet',all?'Try a different name.':'Create your first label and save it here for quick access.')}${all?'':`<p style="text-align:center"><button class="b red" data-lb="new">${ic('plus')}New Label</button></p>`}</div>`}`)}
/* ---------------- New Label (size) ---------------- */
function newPage(){const P=SZ.p;return K.page('New Label',`<button class="b" data-go="/labels">${ic('arrow-left')}My Labels</button>`,
 `<div class="card lbn2"><label class="lab" for="nl_n">Label name</label><input id="nl_n" class="inp" data-lbn="name" maxlength="60" value="${esc(SZ.name)}" placeholder="e.g., Product Sticker" autocomplete="off">
 <span class="lab">Paper media type</span><div class="bq-seg">${[[0,'Gap Label'],[1,'Continuous (Roll)']].map(([v,l])=>`<button type="button" class="${!!v===SZ.roll?'on':''}" data-lb="roll:${v}">${l}</button>`).join('')}</div>
 <span class="lab">Label size</span><div class="bq-seg">${PRESETS.map(([k,l])=>`<button type="button" class="${P===k?'on':''}" data-lb="size:${k}">${l}</button>`).join('')}</div>
 <div class="bq-two"><div><label class="lab" for="nl_w">Width (mm)</label><input id="nl_w" class="inp" type="number" min="10" max="300" step="0.1" data-lbn="w" value="${SZ.w}"${P==='custom'?'':' readonly'}></div><div><label class="lab" for="nl_h">Height (mm)</label><input id="nl_h" class="inp" type="number" min="10" max="400" step="0.1" data-lbn="h" value="${SZ.h}"${P==='custom'?'':' readonly'}></div></div>
 <div class="er" id="nl_e" role="alert"></div><p style="margin-top:14px"><button class="b red" data-lb="cont">Continue</button></p></div>`)}
/* ---------------- Label Editor ---------------- */
const STK=['⭐','❤️','🔥','✅','❗','📦','🏷️','💰','🎁','🛒','👍','🌟','🆕','🔖','✂️','☎️'];
const sel=()=>E&&E.els.find(e=>e.id===SEL);
const FL=(l,inner)=>`<div class="le-f"><label>${l}</label>${inner}</div>`;
const NI=(k,v,st)=>`<input class="inp" type="number" step="${st||.5}" data-lp="${k}" value="${+(+v).toFixed(2)}">`;
function panel(){const e=sel(),L=E;
 const lab=`<div class="le-sec"><b class="sect">Label</b>${FL('Label name',`<input class="inp" data-ll="name" maxlength="60" value="${esc(L.name)}" placeholder="e.g., Product Sticker">`)}
  <div class="bq-two">${FL('Width (mm)',`<input class="inp" type="number" step=".5" min="10" max="300" data-ll="w" value="${+L.w.toFixed(1)}">`)}${FL('Height (mm)',`<input class="inp" type="number" step=".5" min="10" max="400" data-ll="h" value="${+L.h.toFixed(1)}">`)}</div>
  ${FL('Label background color',`<input type="color" data-ll="bg" value="${esc(L.bg)}">`)}
  ${FL('Border',`<select class="inp" data-ll="bs">${[['none','None'],['solid','Solid'],['dashed','Dashed'],['dotted','Dotted'],['double','Double']].map(([v,t])=>`<option value="${v}"${L.bs===v?' selected':''}>${t}</option>`).join('')}</select>`)}
  ${L.bs!=='none'?`<div class="bq-two">${FL('Border color',`<input type="color" data-ll="bc" value="${esc(L.bc)}">`)}${FL('Width (mm)',`<input class="inp" type="number" step=".1" min=".2" max="4" data-ll="bw" value="${L.bw}">`)}</div>`:''}</div>`;
 if(!e)return lab+'<p class="mut le-hint">Select an element on the label to edit it.</p>';
 let sp='';
 if(e.t==='text')sp=FL('Text',`<textarea class="inp" rows="3" data-lp="text" id="le_text">${esc(e.text)}</textarea>`)+`<div class="bq-two">${FL('Font size (pt)',NI('size',e.size,1))}${FL('Text color',`<input type="color" data-lp="c" value="${esc(e.c)}">`)}</div>
   <div class="le-tb"><button type="button" class="${e.b?'on':''}" data-le="tg:b" aria-label="Bold" aria-pressed="${!!e.b}"><b>B</b></button><button type="button" class="${e.i?'on':''}" data-le="tg:i" aria-label="Italic" aria-pressed="${!!e.i}"><i>I</i></button><button type="button" class="${e.u?'on':''}" data-le="tg:u" aria-label="Underline" aria-pressed="${!!e.u}"><u>U</u></button>
   ${['left','center','right'].map(a=>`<button type="button" class="${e.al===a?'on':''}" data-le="al:${a}" aria-label="Align ${a}">${ic('align-'+a)}</button>`).join('')}</div>`;
 else if(e.t==='barcode')sp=FL('Value',`<input class="inp" data-lp="value" maxlength="100" value="${esc(e.value)}">`)+FL('Barcode Type',`<select class="inp" data-lpo="type">${C.BT.map(([v,t])=>`<option value="${v}"${e.o.type===v?' selected':''}>${t}</option>`).join('')}</select>`)+`<label class="bq-tg"><input type="checkbox" data-lpo="showText"${e.o.showText!==false?' checked':''}><span>Show text below barcode</span></label>`;
 else if(e.t==='qr')sp=FL('QR Data (URL / Text)',`<input class="inp" data-lp="value" maxlength="300" value="${esc(e.value)}">`)+`<div class="bq-two">${FL('QR Shape',`<select class="inp" data-lpo="shape">${[['square','Square'],['circle','Circle']].map(([v,t])=>`<option value="${v}"${e.o.shape===v?' selected':''}>${t}</option>`).join('')}</select>`)}${FL('Eye shape',`<select class="inp" data-lpo="eye">${[['square','Square'],['circle','Circle']].map(([v,t])=>`<option value="${v}"${e.o.eye===v?' selected':''}>${t}</option>`).join('')}</select>`)}</div>`;
 else if(e.t==='line')sp=FL('Color',`<input type="color" data-lp="c" value="${esc(e.c)}">`);
 else if(e.t==='shape')sp=FL('Shape',`<select class="inp" data-lp="shape">${[['rect','Rectangle'],['round','Rounded'],['ellipse','Ellipse']].map(([v,t])=>`<option value="${v}"${e.shape===v?' selected':''}>${t}</option>`).join('')}</select>`)+`<div class="bq-two">${FL('Fill',`<input type="color" data-lp="fill" value="${esc(e.fill==='transparent'?'#ffffff':e.fill)}">`)}${FL('Border',`<input type="color" data-lp="c" value="${esc(e.c)}">`)}</div><label class="bq-tg"><input type="checkbox" data-lpf="1"${e.fill==='transparent'?' checked':''}><span>No fill</span></label>`+FL('Border width (mm)',NI('sw',e.sw,.1));
 else if(e.t==='sticker')sp=FL('Emoji',`<input class="inp" data-lp="text" maxlength="4" value="${esc(e.text)}">`);
 return lab+`<div class="le-sec"><b class="sect">${{text:'Text',barcode:'Barcode',qr:'QR Code',image:'Image',line:'Line',shape:'Shape',sticker:'Sticker'}[e.t]}</b>${sp}
  <div class="bq-two">${FL('X (mm)',NI('x',e.x))}${FL('Y (mm)',NI('y',e.y))}${FL('Width (mm)',NI('w',e.w))}${FL('Height (mm)',NI('h',e.h))}</div>
  <div class="bq-two">${FL('Rotation (°)',NI('r',e.r||0,5))}${FL('Opacity',`<input type="range" min=".1" max="1" step=".05" data-lp="op" value="${e.op}">`)}</div>
  <div class="le-tb"><button type="button" class="${e.lock?'on':''}" data-le="lock" aria-pressed="${!!e.lock}">${ic('lock')}Lock</button><button type="button" data-le="front">${ic('bring-to-front')}Front</button><button type="button" data-le="back">${ic('send-to-back')}Back</button><button type="button" data-le="dup">${ic('copy')}Copy</button><button type="button" class="del" data-le="rm">${ic('trash-2')}Delete</button></div></div>`}
const tools=()=>`<div class="le-tools" role="toolbar" aria-label="Add elements">${[['text','type','Add Text'],['barcode','barcode','Add Barcode'],['qr','qr-code','Add QR Code'],['image','image','Add Image'],['line','minus','Add Line'],['shape','square','Add Shape'],['sticker','smile','Add Sticker']].map(([k,i,l])=>`<button type="button" class="b sm" data-le="add:${k}">${ic(i)}${l}</button>`).join('')}</div>
 <div class="le-stk" id="le_stk" hidden>${STK.map(s=>`<button type="button" data-le="stk:${s}" aria-label="Sticker ${s}">${s}</button>`).join('')}</div>`;
function editorPage(path){const id=path.split('/')[2];
 if(id==='draft'){if(!E)return K.page('Label Editor','',`<div class="card">${A.emptyS('tags','No label open','Start from My Labels.')}<p style="text-align:center"><button class="b red" data-go="/labels">My Labels</button></p></div>`)}
 else if(!E||E.id!==id){const l=load().find(x=>x.id===id);if(!l)return K.page('Label Editor','',`<div class="card">${A.emptyS('search','Label not found','It may have been deleted in another tab.')}<p style="text-align:center"><button class="b dk" data-go="/labels">My Labels</button></p></div>`);E=JSON.parse(JSON.stringify(l));SEL=''}
 return K.page('Label Editor',`<button class="b" data-lb="back">${ic('arrow-left')}My Labels</button><button class="b" data-lb="print-cur">${ic('printer')}Print Label</button><button class="b red" data-lb="save">${ic('save')}Save Label</button>`,
 `${tools()}<div class="le-g"><div class="card le-cv"><div class="le-bar"><label class="bq-tg"><input type="checkbox" data-lg="1"${GRID?' checked':''}><span>Grid</span></label><span class="le-z"><button type="button" class="ib sm" data-le="zo" aria-label="Zoom out">${ic('minus')}</button><b id="le_zv">${Math.round(ZOOM*100)}%</b><button type="button" class="ib sm" data-le="zi" aria-label="Zoom in">${ic('plus')}</button></span></div><div class="le-scroll"><div id="le_cv" class="le-cv-in">${lblHtml(E,PX(),true)}</div></div></div><aside class="card le-pn" id="le_pn">${panel()}</aside></div>`)}
function paintCv(){const c=$('#le_cv');if(c)c.innerHTML=lblHtml(E,PX(),true);const z=$('#le_zv');if(z)z.textContent=Math.round(ZOOM*100)+'%';A.icons()}
function paintPn(){const p=$('#le_pn');if(p){p.innerHTML=panel();A.icons()}}
function paintAll(){paintCv();paintPn()}
/* ---------------- element factory ---------------- */
function addEl(t,extra){const L=E,id='e'+Math.random().toString(36).slice(2,8),mx=L.w,my=L.h,bw=Math.min(40,mx-4);
 const d={text:{w:Math.min(30,mx-4),h:8,text:'Text',size:12,c:'#111111',al:'left'},barcode:{w:bw,h:Math.min(16,my-4),value:'123456789012',o:{type:'CODE128',showText:true,align:'center',bg:'#ffffff'}},qr:{w:Math.min(20,mx-4,my-4),h:Math.min(20,mx-4,my-4),value:'https://joynonline.com',o:{shape:'square',eye:'square',ec:'M',bg:'#ffffff',pad:1}},
  image:{w:Math.min(18,mx-4),h:Math.min(18,my-4)},line:{w:Math.min(30,mx-4),h:.4,c:'#111111'},shape:{w:Math.min(20,mx-4),h:Math.min(12,my-4),shape:'rect',fill:'transparent',c:'#111111',sw:.4},sticker:{w:10,h:10,text:'⭐'}}[t];
 const e={id,t,x:Math.max(1,(mx-d.w)/2),y:Math.max(1,(my-d.h)/2),r:0,op:1,lock:0,...JSON.parse(JSON.stringify(d)),...(extra||{})};if(t==='text'){e.b=0;e.i=0;e.u=0}
 L.els.push(e);SEL=id;paintAll();if(t==='text'){const x=$('#le_text');if(x){x.focus();x.select()}}return e}
function pickImage(){const i=document.createElement('input');i.type='file';i.accept='image/png,image/jpeg,image/webp,image/gif';
 i.onchange=()=>{const f=i.files&&i.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const m=480,k=Math.min(1,m/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);
  const e=addEl('image',{src:c.toDataURL('image/png')});e.h=Math.min(e.w*im.height/im.width,E.h-2);paintAll()};im.onerror=()=>toast('That image could not be read.',1);im.src=r.result};r.readAsDataURL(f)};i.click()}
/* ---------------- save / print / list actions ---------------- */
function askName(title,val,cb){const d=A.dlg(`<form method="dialog" novalidate><header><h3>${title}</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb"><label class="lab" for="nm_i">Label name</label><input id="nm_i" class="inp" maxlength="60" value="${esc(val)}" placeholder="e.g., Product Sticker" autocomplete="off"><div class="er" id="nm_e" role="alert"></div></div><footer class="bq-ft"><button type="button" class="b" data-x>Cancel</button><button type="submit" class="b dk">Save</button></footer></form>`);
 const go=ev=>{ev.preventDefault();const v=$('#nm_i',d).value.trim();if(!v){$('#nm_e',d).textContent='Label name is required.';return}d.close();cb(v)};d.querySelector('form').addEventListener('submit',go);setTimeout(()=>{const i=$('#nm_i',d);if(i){i.focus();i.select()}},30)}
function saveCur(then){const go=()=>{const all=load(),c=JSON.parse(JSON.stringify(E));if(!c.id){c.id=uid()}const i=all.findIndex(x=>x.id===c.id);if(i>=0)all[i]=c;else all.unshift(c);if(!save(all))return;E.id=c.id;toast('Label saved');if(location.hash.endsWith('/draft'))history.replaceState(null,'','#/labels/'+c.id);if(then)then()};
 if(!E.name.trim())askName('Save Label','',v=>{E.name=v;paintPn();go()});else go()}
function pagesFor(L,n){return Array.from({length:n},()=>lblHtml(L,MM,false))}
function printLabel(L){const d=A.dlg(`<form method="dialog" novalidate><header><h3>Print Label</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb"><label class="lab" for="pl_n">Select Copies:</label><input id="pl_n" class="inp" type="number" min="1" max="200" value="1" inputmode="numeric"><p class="mut">${+L.w.toFixed(1)} × ${+L.h.toFixed(1)} mm · System print / PDF</p></div><footer class="bq-ft"><button type="button" class="b" data-x>Cancel</button><button type="button" class="b dk" id="pl_go">${ic('printer')}Print</button></footer></form>`);
 $('#pl_go',d).onclick=()=>{const n=cl(parseInt($('#pl_n',d).value,10)||1,1,200);d.close();C.printPages(pagesFor(L,n),{w:L.w,h:L.h})}}
/* App parity: an unsaved label must be saved before it can be printed. */
function printCur(){if(!E.id||!load().some(x=>x.id===E.id)){toast('Save the label first.',1);return}const saved=load().find(x=>x.id===E.id);if(JSON.stringify({...saved})!==JSON.stringify(E)){toast('Save your changes first.',1);return}printLabel(E)}
const getL=id=>load().find(x=>x.id===id);
const ACT={
 new:()=>{SZ={name:'',roll:false,p:'50x38',w:50,h:38};A.go('/labels/new')},
 roll:v=>{SZ.roll=v==='1';rerender()},
 size:k=>{SZ.p=k;const p=PRESETS.find(x=>x[0]===k);if(p&&p[2]){SZ.w=p[2];SZ.h=p[3]}rerender()},
 cont:()=>{const w=num(SZ.w,0),h=num(SZ.h,0),e=$('#nl_e');if(w<10||w>300||h<10||h>400){e.textContent='Width must be 10–300 mm and height 10–400 mm.';return}E=blank(w,h,SZ.roll,SZ.name.trim());SEL='';ZOOM=1;A.go('/labels/draft')},
 edit:id=>A.go('/labels/'+id),
 back:()=>A.go('/labels'),
 save:()=>saveCur(),
 'print-cur':printCur,
 print:id=>{const l=getL(id);if(l)printLabel(l)},
 rename:id=>{const l=getL(id);if(!l)return;askName('Rename Label',l.name,v=>{const a=load(),x=a.find(y=>y.id===id);if(x){x.name=v;if(save(a)){toast('Label saved');rerender()}}})},
 dup:id=>{const l=getL(id);if(!l)return;const a=load(),c=JSON.parse(JSON.stringify(l));c.id=uid();c.name=l.name+' (copy)';a.unshift(c);if(save(a)){toast('Label duplicated');rerender()}},
 del:async id=>{const l=getL(id);if(!l)return;if(await A.ask('Delete Label? “'+l.name+'” will be removed from this browser.','Delete')){const a=load().filter(x=>x.id!==id);if(save(a)){toast('Label deleted');rerender()}}}};
const EA={
 add:t=>{if(t==='image')return pickImage();if(t==='sticker'){const s=$('#le_stk');if(s)s.hidden=!s.hidden;return}addEl(t)},
 stk:s=>{addEl('sticker',{text:s});const x=$('#le_stk');if(x)x.hidden=true},
 tg:k=>{const e=sel();if(!e)return;e[k]=e[k]?0:1;paintAll()},al:a=>{const e=sel();if(e){e.al=a;paintAll()}},
 lock:()=>{const e=sel();if(e){e.lock=e.lock?0:1;paintAll()}},front:()=>{const e=sel();if(!e)return;E.els=E.els.filter(x=>x!==e).concat(e);paintAll()},back:()=>{const e=sel();if(!e)return;E.els=[e].concat(E.els.filter(x=>x!==e));paintAll()},
 dup:()=>{const e=sel();if(!e)return;const c=JSON.parse(JSON.stringify(e));c.id='e'+Math.random().toString(36).slice(2,8);c.x=Math.min(E.w-c.w,c.x+2);c.y=Math.min(E.h-c.h,c.y+2);E.els.push(c);SEL=c.id;paintAll()},
 rm:()=>{if(!sel())return;E.els=E.els.filter(x=>x.id!==SEL);SEL='';paintAll()},
 zi:()=>{ZOOM=Math.min(3,+(ZOOM+.25).toFixed(2));paintCv()},zo:()=>{ZOOM=Math.max(.5,+(ZOOM-.25).toFixed(2));paintCv()}};
const onLabels=()=>/^#\/labels(\/|$)/.test(location.hash),onEd=()=>onLabels()&&!!E&&!/^#\/labels\/?(new)?$/.test(location.hash);
document.addEventListener('click',e=>{if(!onLabels())return;let b=e.target.closest('[data-lb]');if(b&&!b.disabled){const[n,...r]=b.dataset.lb.split(':');if(ACT[n]){e.preventDefault();ACT[n](r.join(':'));return}}
 b=e.target.closest('[data-le]');if(b&&onEd()){const[n,...r]=b.dataset.le.split(':');if(EA[n]){e.preventDefault();EA[n](r.join(':'))}return}
 if(onEd()&&e.target.closest('#le_cv')&&!e.target.closest('.lb-el')){SEL='';paintAll()}});
/* drag / resize with pointer events */
let DR=null;
document.addEventListener('pointerdown',e=>{if(!onEd())return;const el=e.target.closest('.lb-el');if(!el||!el.closest('#le_cv'))return;const id=el.dataset.eid,x=E.els.find(v=>v.id===id);if(!x)return;
 const rs=!!e.target.closest('[data-rs]');if(SEL!==id){SEL=id;paintAll()}if(x.lock)return;e.preventDefault();DR={id,rs,sx:e.clientX,sy:e.clientY,ox:x.x,oy:x.y,ow:x.w,oh:x.h,pm:pxmm()};try{document.setPointerCapture&&document.documentElement.setPointerCapture(e.pointerId)}catch(_){}});
document.addEventListener('pointermove',e=>{if(!DR)return;const x=E.els.find(v=>v.id===DR.id);if(!x)return;const dx=(e.clientX-DR.sx)/DR.pm,dy=(e.clientY-DR.sy)/DR.pm;
 if(DR.rs){x.w=cl(DR.ow+dx,1,E.w-x.x);x.h=cl(DR.oh+dy,.2,E.h-x.y)}else{x.x=cl(DR.ox+dx,0,Math.max(0,E.w-x.w));x.y=cl(DR.oy+dy,0,Math.max(0,E.h-x.h))}
 x.x=+x.x.toFixed(2);x.y=+x.y.toFixed(2);x.w=+x.w.toFixed(2);x.h=+x.h.toFixed(2);const n=$(`.lb-el[data-eid="${x.id}"]`);if(n){const f=PX().f;n.style.left=f(x.x);n.style.top=f(x.y);n.style.width=f(x.w);n.style.height=f(x.h)}});
const endDrag=()=>{if(DR){DR=null;paintAll()}};document.addEventListener('pointerup',endDrag);document.addEventListener('pointercancel',endDrag);
document.addEventListener('keydown',e=>{if(!onEd()||!SEL||/INPUT|TEXTAREA|SELECT/.test((e.target.tagName||'')))return;const x=sel();if(!x||x.lock)return;const st=e.shiftKey?2:.5;
 if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();EA.rm()}else if(/^Arrow/.test(e.key)){e.preventDefault();if(e.key==='ArrowLeft')x.x=Math.max(0,x.x-st);if(e.key==='ArrowRight')x.x=Math.min(E.w-x.w,x.x+st);if(e.key==='ArrowUp')x.y=Math.max(0,x.y-st);if(e.key==='ArrowDown')x.y=Math.min(E.h-x.h,x.y+st);paintAll()}});
/* inputs */
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset||!onLabels())return;
 if(t.dataset.lbq){LQ=t.value;rerender();const i=$('[data-lbq]');if(i){i.focus();i.setSelectionRange(LQ.length,LQ.length)}return}
 if(t.dataset.lbn){const k=t.dataset.lbn;SZ[k]=k==='name'?t.value:num(t.value,SZ[k]);return}
 if(!E)return;
 if(t.dataset.lp){const e2=sel();if(!e2)return;const k=t.dataset.lp;let v=t.type==='number'||t.type==='range'?num(t.value,0):t.value;if(k==='size')v=cl(v,4,200);if(k==='op')v=cl(v,.1,1);if(k==='w'||k==='h')v=Math.max(.2,v);if(k==='sw')v=Math.max(0,v);e2[k]=v;paintCv()}
 else if(t.dataset.lpo){const e2=sel();if(e2&&t.type!=='checkbox'){e2.o[t.dataset.lpo]=t.value;paintCv()}}
 else if(t.dataset.ll){const k=t.dataset.ll;let v=t.value;if(k==='w'||k==='h'){const n=num(v,0);if(n<10)return;v=cl(n,10,k==='w'?300:400)}if(k==='bw')v=cl(num(v,.4),.2,4);E[k]=v;if(k==='name')return;paintCv()}});
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!onLabels())return;
 if(t.dataset.lg){GRID=t.checked;try{localStorage.setItem(GK,GRID?'1':'0')}catch(_){}paintCv();return}
 if(!E)return;
 if(t.dataset.lpo&&t.type==='checkbox'){const e2=sel();if(e2){e2.o[t.dataset.lpo]=t.checked;paintCv()}}
 else if(t.dataset.lpf){const e2=sel();if(e2){e2.fill=t.checked?'transparent':'#ffffff';paintAll()}}
 else if(t.dataset.lpo||t.dataset.lp==='shape'){paintAll()}
 else if(t.dataset.ll==='bs'){paintAll()}else if(t.dataset.ll==='w'||t.dataset.ll==='h')paintAll()});
/* ---------------- entry points ---------------- */
function render(path){const p=path.split('/').filter(Boolean);if(p.length===1)return listPage();if(p[1]==='new')return newPage();return editorPage(path)}
function fromCode({kind,value,opts,name,price}){const w=50,h=38;E=blank(w,h,false,'');SEL='';ZOOM=1;
 if(kind==='qr'){addEl('qr',{value,o:{...opts},w:22,h:22,x:(w-22)/2,y:3})}else{addEl('barcode',{value,o:{...opts},w:42,h:16,x:4,y:4})}
 if(name)addEl('text',{text:name,size:9,w:w-6,h:6,x:3,y:kind==='qr'?27:22,al:'center',b:1});if(price)addEl('text',{text:price,size:9,w:w-6,h:5,x:3,y:kind==='qr'?32:28,al:'center'});SEL='';A.go('/labels/draft')}
window.JoynLabels={render,fromCode};
LM.register('labels',render);
})();
