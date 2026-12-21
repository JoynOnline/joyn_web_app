/* ============================================================================
   JOYN — SETTINGS (live mode). Web counterpart of the Joyn app's Settings area.

   Screens (all talk to the real backend through JoynApi / contract.js):
     /settings                 hub: business card, shortcuts, account, log out
     /settings/profile         Business Profile  GET/PUT /business/profile, POST /business/upload-logo|upload-signature,
                               GET /business/invoice-themes
     /settings/team            Team members + Roles   /team, /team/:id, /team/:id/status, /team/:id/activity-logs, /roles
     /settings/team/:id        one member: details, permissions, activity log
     /settings/backup          Cloud Backup & Sync    /backup/list|create|settings|trigger-cron|restore/:id|:id|:id/download
     /settings/notifications   Notifications feed     /notifications, /notifications/:id/read, /read-all, /check-low-stock
     /settings/help            Help & legal (links to the public site pages)

   Rules this file follows (same as the rest of the live app):
   * Nothing is stored locally. Every figure/field on screen came from the server a moment ago.
   * The server is the authority on access (403). The UI only hides/disables what the user's role cannot do.
   * After a save the profile is READ BACK from the server and compared with what was sent; any field the
     server did not keep is reported by name. The page never claims a save that did not happen.
   ========================================================================== */
(()=>{'use strict';
const A=window.JoynApp,Api=window.JoynApi,Live=window.JoynLive,Auth=window.JoynAuth;
if(!A||!A.LIVE||!Live||!Api)return;
const {esc,ic,seeIt,emptyS,toast,go}=A,C=window.JOYN||{};
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];

/* ------------------------------------------------------------------ constants (labels follow the Android app) */
const BTYPES=['Retail Business','Wholesale Business','Distributor','Manufacturing','Service','Other'];
const BCATS=['Accounting & CA','Automobiles/ Auto parts','Beverage','Book / Stationary store','Chemicals & Fertilizers','Construction Materials & Equipment','Dairy Farm Products/ Poultry','Electrical & Electronics Equipments','Electronics','Food','Fruit And Vegetable','Furniture','Garment/Fashion & Hosiery','Gifts & Toys','Grocery','Hardware Store','Jewellery & Gems','Logistics','Mobile & Accessories','Paper & Paper Products','Pharmacy/ Medical','Printing','Real Estate','Restaurant/ Hotel','Salon & Spa','Software','Transport & Fuel','Other'];
const STATES=['Andaman and Nicobar Islands','Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chandigarh','Chhattisgarh','Dadra and Nagar Haveli and Daman and Diu','Delhi','Goa','Gujarat','Haryana','Himachal Pradesh','Jammu and Kashmir','Jharkhand','Karnataka','Kerala','Ladakh','Lakshadweep','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Puducherry','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal'];
/* the server's own list (GET /business/invoice-themes); used only if that request fails */
const FALLBACK_THEMES={themes:[
 {id:'classic_blue',name:'Classic Corporate GST',description:'Standard professional business layout with clear tax breakdown, itemized grid, and UPI QR code.',defaultColor:'#4338CA',recommendedFor:'Wholesale, Manufacturing, B2B'},
 {id:'modern_minimal',name:'Modern Clean Minimal',description:'Ultra-clean layout with sleek typography, subtle horizontal lines, and compact header.',defaultColor:'#0F172A',recommendedFor:'Services, Freelancers, Tech, Boutiques'},
 {id:'emerald_elegance',name:'Emerald Elegance',description:'Sophisticated dark emerald theme with bordered containers, badge styling, and payment callouts.',defaultColor:'#059669',recommendedFor:'Retail, Pharmacy, Grocery, General Store'},
 {id:'thermal_pos',name:'Thermal POS (80mm / 3-inch)',description:'Compact receipt roll format optimized for thermal counter printers and fast POS checkout.',defaultColor:'#000000',recommendedFor:'Fast Food, Supermarket, Counter Retail'}],
 colorPresets:[{name:'Indigo Corporate',hex:'#4338CA'},{name:'Sky Tech',hex:'#0284C7'},{name:'Emerald Nature',hex:'#059669'},{name:'Crimson Bold',hex:'#E11D48'},{name:'Amber Warmth',hex:'#D97706'},{name:'Slate Executive',hex:'#1E293B'},{name:'Classic Black',hex:'#000000'}]};
const PERMS=[['accessSales','Sales','Create and view sales invoices, quotations and returns'],['accessPurchase','Purchases','Create and view purchase orders and bills'],['accessInventory','Inventory','Manage items, stock, barcodes and labels'],['accessReports','Reports','View business and GST reports'],['accessAdmin','Admin','Business profile, team, roles and backups'],['accessPartyDetails','Party details','See customer and supplier contact and balance details']];
const PERIODS=[['1day','Today'],['1week','7 days'],['1month','30 days'],['3months','3 months'],['6months','6 months'],['all','All time']];

/* ------------------------------------------------------------------ small helpers */
function apiMsg(e){if(!e||!e.kind)return(e&&e.message&&e.message.length<160)?e.message:'Something went wrong. Please try again.';
 if(e.kind==='forbidden')return'You do not have permission to do this.';if(e.kind==='network')return'Could not reach the server. Check your connection and try again.';
 if(e.kind==='timeout')return'The server took too long to respond. Please try again.';if(e.kind==='rate_limit')return e.retryAfter?`Too many requests. Try again in ${Math.ceil(e.retryAfter)}s.`:'Too many requests. Please wait and try again.';
 if(e.kind==='server')return(e.message&&e.message.length<140&&e.message!==e.kind)?e.message:'Something went wrong on our side. Please try again in a moment.';
 if(e.kind==='no_business')return'Select a business first.';return(e.message&&e.message.length<160)?e.message:'The server rejected this request. Please check the details.'}
const fdt=v=>{if(!v)return'—';const d=new Date(v);return isNaN(d)?'—':d.toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'})};
const fday=v=>{if(!v)return'—';const d=new Date(v);return isNaN(d)?'—':d.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})};
const fsize=n=>{n=Number(n)||0;return n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB'};
const dateOnly=v=>{if(!v)return'';const s=String(v);if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;const d=new Date(s);return isNaN(d)?'':d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const ini=n=>(String(n||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('')||'?').toUpperCase();
const HUES=['#c8202b','#1c1917','#d97706','#2563eb','#16a34a','#7c3aed','#0891b2'];const hue=s=>{let h=0;for(const c of String(s||''))h=(h*31+c.charCodeAt(0))>>>0;return HUES[h%HUES.length]};
const safeImg=u=>{u=String(u||'');return(/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(u)||/^https?:\/\/[^\s"'<>]+$/.test(u))?u:''};
const hex=v=>/^#[0-9a-fA-F]{6}$/.test(String(v||''))?String(v):'';
const avatar=(name,img,cls='')=>{const u=safeImg(img);return u?`<span class="st-av ${cls}"><img src="${esc(u)}" alt=""></span>`:`<span class="st-av ${cls}" style="background:${hue(name)}" aria-hidden="true">${esc(ini(name))}</span>`};
const has=k=>Live.has(k),isAdmin=()=>has('accessAdmin');
const roleLabel=()=>Live.isOwner()?'Owner':((Live.current()&&Live.current().userRole)||'Staff');
const onSettings=()=>/^#\/(settings|team)(\/|$)/.test(location.hash);

/* ------------------------------------------------------------------ data cache (per business; cleared on switch) */
const S={},UI={tab:'members',period:'1month',nf:'all'};let LAST='',DR=null,BASE='',NOTE=null,SAVING=false,PFERR={},CT=false;
Live.onReset(()=>{for(const k in S)delete S[k];LAST='';DR=null;BASE='';NOTE=null;PFERR={};CT=false;UI.tab='members';UI.period='1month';UI.nf='all'});
A.after.push(p=>{if(!/^\/(settings|team)(\/|$)/.test(p))LAST=''});
const rerender=()=>{const y=window.scrollY;A.route();window.scrollTo(0,y)};
const SRC={
 profile:()=>Api.request('/business/profile').then(d=>(d&&d.business)||null),
 themes:()=>Api.request('/business/invoice-themes').then(d=>(d&&Array.isArray(d.themes)&&d.themes.length)?d:FALLBACK_THEMES,()=>FALLBACK_THEMES),
 roles:()=>Api.request('/roles').then(d=>d.roles||[]),
 team:()=>Api.request('/team').then(d=>d.teamMembers||[]),
 backups:()=>Api.request('/backup/list').then(d=>d.backups||[]),
 bset:()=>Api.request('/backup/settings').then(d=>d.settings||{}),
 notifs:()=>Api.request('/notifications?limit=100').then(d=>({list:d.notifications||[],unread:Number(d.unreadCount)||0}))};
function ensure(k,fresh,fetcher){const s=S[k]||(S[k]={d:null,ok:false,err:null,loading:false,at:0});
 if(s.loading)return s;if(!fresh&&(s.ok||s.err))return s;
 const my=Api.epoch(),f=fetcher||(()=>SRC[k]());s.loading=true;s.err=null;
 f().then(d=>{if(my!==Api.epoch())return;s.d=d;s.ok=true;s.at=Date.now()},e=>{if((e&&e.kind==='stale')||my!==Api.epoch())return;s.err=e}).finally(()=>{if(my!==Api.epoch())return;s.loading=false;if(onSettings())rerender()});
 return s}
const val=k=>S[k]&&S[k].ok?S[k].d:null;
const reload=async(keys)=>{await Promise.all(keys.map(k=>{const s=S[k]||(S[k]={d:null,ok:false,err:null,loading:false,at:0}),my=Api.epoch();s.loading=true;
 const f=k.startsWith('logs:')?()=>fetchLogs(k):SRC[k];return f().then(d=>{if(my===Api.epoch()){s.d=d;s.ok=true;s.err=null;s.at=Date.now()}},e=>{if(my===Api.epoch()&&!(e&&e.kind==='stale'))s.err=e}).finally(()=>{if(my===Api.epoch())s.loading=false})}));
 if(window.JoynSync&&window.JoynSync.advance){try{await window.JoynSync.advance()}catch(e){}}if(onSettings())rerender()};
const loadingBox='<div class="card sk" role="status" aria-busy="true"><span class="sr">Loading…</span><i></i><i></i><i></i><i></i></div>';
const errBox=(k,label)=>`<div class="card">${emptyS('triangle-alert',`Could not load ${label||'data'}`,esc(apiMsg(S[k]&&S[k].err)))}<p style="text-align:center"><button class="b dk" data-st="retry:${esc(k)}">${ic('refresh-cw')}Try again</button></p></div>`;
const ih=(icn,t)=>`<div class="st-ih"><span class="st-oi">${ic(icn)}</span><h2>${esc(t)}</h2></div>`;
const tile=(icn,l,v)=>`<div><span>${ic(icn)}${esc(l)}</span><b>${esc(String(v))}</b></div>`;
/* every settings screen shares this dark hero header (same look as the Purchase module). o.sub must already be escaped. */
const page=(title,actions,inner,back,o={})=>`<header class="st-hero"><div class="st-hrow"><div class="st-ht">${back?`<button class="ib st-back" data-go="${back}" aria-label="Back">${ic('arrow-left')}</button>`:''}${o.lead||''}<div class="st-hx"><h1>${title}</h1>${o.sub?`<p class="st-hsub">${o.sub}</p>`:''}</div></div>${actions?`<div class="st-hact">${actions}</div>`:''}</div>${o.tiles?`<div class="st-tiles ${o.tcls||''}">${o.tiles}</div>`:''}</header>${inner}`;
const denied=(what)=>`<div class="card">${emptyS('lock','Access restricted by firm owner',`Your role (${esc(roleLabel())}) cannot open ${esc(what)}. Ask the business owner to update your permissions.`)}<p style="text-align:center"><button class="b dk" data-go="/settings">Back to Settings</button></p></div>`;

/* ------------------------------------------------------------------ generic dialog form (text, tel, email, select, textarea, checkbox, date) */
function fld(f,v){const id='sf_'+f.k,val=v==null?(f.def??''):v,a=`id="${id}" name="${f.k}" ${f.max?`maxlength="${f.max}"`:''} ${f.ph?`placeholder="${esc(f.ph)}"`:''}`;
 if(f.t==='checkbox')return`<label class="st-ck"><input type="checkbox" name="${f.k}" id="${id}" ${val?'checked':''}><span><b>${esc(f.l)}</b>${f.h?`<small>${esc(f.h)}</small>`:''}</span></label>`;
 let el;if(f.t==='select')el=`<select ${a}>${f.o.map(([x,l])=>`<option value="${esc(x)}" ${String(x)===String(val)?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
 else if(f.t==='textarea')el=`<textarea ${a} rows="3">${esc(val)}</textarea>`;
 else el=`<input ${a} type="${f.t==='tel'?'tel':f.t||'text'}" value="${esc(val)}" ${f.t==='tel'?'inputmode="numeric"':''}>`;
 return`<div><label class="lab ${f.req?'req':''}" for="${id}">${esc(f.l)}</label>${el}${f.h?`<small class="mut">${esc(f.h)}</small>`:''}</div>`}
function formDialog({title,fields,vals={},submit,label='Save',intro=''}){
 const d=A.dlg(`<form novalidate><header><h3>${esc(title)}</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb">${intro?`<p class="mut" style="margin:6px 0 4px">${esc(intro)}</p>`:''}${fields.map(f=>fld(f,vals[f.k])).join('')}</div><div class="er" role="alert"></div><footer><button type="button" class="b" data-x>Cancel</button><button class="b dk" data-submit>${esc(label)}</button></footer></form>`,'st-dlg'),f=$('form',d),er=$('.er',d);let busy=false;
 f.addEventListener('submit',async ev=>{ev.preventDefault();if(busy)return;er.textContent='';const v={};
  for(const fl of fields){const el=f.elements.namedItem(fl.k);if(fl.t==='checkbox'){v[fl.k]=el.checked;continue}let x=el.value.trim();const bad=m=>{er.textContent=m;el.focus()};
   if(fl.req&&x==='')return bad(`${fl.l} is required.`);
   if(fl.t==='tel'&&x){const p=Auth.normalizePhone(x);if(!p)return bad('Enter a valid 10-digit mobile number.');x=p}
   if(fl.t==='email'&&x&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x))return bad('Enter a valid email address.');
   v[fl.k]=x}
  busy=true;const b=$('[data-submit]',d);b.disabled=true;try{await submit(v);d.close()}catch(e){er.textContent=apiMsg(e)}finally{busy=false;b.disabled=false}});
 setTimeout(()=>{const x=$('input:not([type=checkbox]),select,textarea',d);if(x)x.focus()},30);return d}

/* ------------------------------------------------------------------ images: read, crop, resize */
function readImage(file){return new Promise((res,rej)=>{if(!file)return rej(new Error('No file chosen.'));
 if(!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type))return rej(new Error('Choose a PNG, JPG or WebP image.'));
 if(file.size>8*1024*1024)return rej(new Error('That image is too large (maximum 8 MB).'));
 const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{URL.revokeObjectURL(u);im.__png=/png|webp|gif/i.test(file.type);res(im)};im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('That file could not be read as an image.'))};im.src=u})}
const MAXLEN=420000;   /* data-URL length cap: the API accepts bodies up to ~1 MB; keep well inside it */
function encode(cv,preferPng){let u=preferPng?cv.toDataURL('image/png'):cv.toDataURL('image/jpeg',.88);
 if(u.length>MAXLEN){u=cv.toDataURL('image/jpeg',.8);if(u.length>MAXLEN){const s=document.createElement('canvas');s.width=Math.round(cv.width*.7);s.height=Math.round(cv.height*.7);const x=s.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,s.width,s.height);x.drawImage(cv,0,0,s.width,s.height);u=s.toDataURL('image/jpeg',.75)}}
 return u.length>MAXLEN?'':u}
/* square crop with drag + zoom (the app: "Photo will be cropped to a standard square size") */
function cropDialog(im,title='Crop photo'){return new Promise(resolve=>{const V=280,OUT=512;let z=1,ox=0,oy=0,done=false;const base=Math.max(V/im.width,V/im.height);
 const d=A.dlg(`<form method="dialog"><header><h3>${esc(title)}</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb st-crop"><canvas width="${V}" height="${V}" id="cr_cv" aria-label="Drag to reposition"></canvas><label class="lab" for="cr_z">Zoom</label><input id="cr_z" type="range" min="1" max="3" step="0.01" value="1"><small class="mut">Drag the photo to reposition it. It will be cropped to a square.</small></div><footer><button type="button" class="b" data-x>Cancel</button><button type="button" class="b dk" id="cr_ok">Use photo</button></footer></form>`,'st-dlg'),cv=$('#cr_cv',d),cx=cv.getContext('2d');
 const clamp=()=>{const w=im.width*base*z,h=im.height*base*z,mx=(w-V)/2,my=(h-V)/2;ox=Math.max(-mx,Math.min(mx,ox));oy=Math.max(-my,Math.min(my,oy))};
 const paint=(c,k)=>{const w=im.width*base*z*k,h=im.height*base*z*k;c.fillStyle='#fff';c.fillRect(0,0,V*k,V*k);c.drawImage(im,V*k/2+ox*k-w/2,V*k/2+oy*k-h/2,w,h)};
 const draw=()=>{clamp();paint(cx,1)};draw();
 let drag=null;cv.style.touchAction='none';cv.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,ox,oy};cv.setPointerCapture(e.pointerId)});
 cv.addEventListener('pointermove',e=>{if(!drag)return;ox=drag.ox+(e.clientX-drag.x);oy=drag.oy+(e.clientY-drag.y);draw()});cv.addEventListener('pointerup',()=>{drag=null});cv.addEventListener('pointercancel',()=>{drag=null});
 $('#cr_z',d).addEventListener('input',e=>{z=parseFloat(e.target.value)||1;draw()});
 $('#cr_ok',d).addEventListener('click',()=>{const o=document.createElement('canvas');o.width=o.height=OUT;paint(o.getContext('2d'),OUT/V);const u=encode(o,im.__png);if(!u){toast('That image is too detailed to store. Try a smaller photo.',1);return}done=true;resolve(u);d.close()});
 d.addEventListener('close',()=>{if(!done)resolve(null)})})}
/* signature: draw with mouse / finger / pen, or upload an image. Output: transparent PNG trimmed to the ink */
function trimTo(cv,maxW,maxH,pad=10){const w=cv.width,h=cv.height,data=cv.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(data[(y*w+x)*4+3]>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
 if(x1<0)return null;x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(w-1,x1+pad);y1=Math.min(h-1,y1+pad);
 const sw=x1-x0+1,sh=y1-y0+1,k=Math.min(1,maxW/sw,maxH/sh),o=document.createElement('canvas');o.width=Math.max(1,Math.round(sw*k));o.height=Math.max(1,Math.round(sh*k));o.getContext('2d').drawImage(cv,x0,y0,sw,sh,0,0,o.width,o.height);return o}
function signDialog(){return new Promise(resolve=>{let done=false,inked=false;
 const d=A.dlg(`<form method="dialog"><header><h3>Create Signature</h3><button type="button" class="ib sm" data-x aria-label="Close">${ic('x')}</button></header><div class="fb"><p class="mut" style="margin:6px 0 10px">Sign with your finger or mouse on the canvas below</p><canvas id="sg_cv" class="st-sig" width="1120" height="400" aria-label="Signature pad"></canvas></div><div class="er" role="alert"></div><footer><button type="button" class="b" id="sg_clr">Clear</button><button type="button" class="b" data-x>Cancel</button><button type="button" class="b dk" id="sg_ok">Save Signature</button></footer></form>`,'st-dlg'),cv=$('#sg_cv',d),cx=cv.getContext('2d'),er=$('.er',d);
 cx.lineCap='round';cx.lineJoin='round';cx.strokeStyle='#111';cx.lineWidth=5;cv.style.touchAction='none';let last=null;
 const pt=e=>{const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)*cv.width/r.width,y:(e.clientY-r.top)*cv.height/r.height}};
 cv.addEventListener('pointerdown',e=>{last=pt(e);cv.setPointerCapture(e.pointerId);cx.beginPath();cx.arc(last.x,last.y,2.5,0,6.3);cx.fillStyle='#111';cx.fill();inked=true;er.textContent=''});
 cv.addEventListener('pointermove',e=>{if(!last)return;const p=pt(e);cx.beginPath();cx.moveTo(last.x,last.y);cx.lineTo(p.x,p.y);cx.stroke();last=p});
 const up=()=>{last=null};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
 $('#sg_clr',d).addEventListener('click',()=>{cx.clearRect(0,0,cv.width,cv.height);inked=false});
 $('#sg_ok',d).addEventListener('click',()=>{const t=inked?trimTo(cv,480,180):null;if(!t){er.textContent='Please draw your signature first.';return}const u=t.toDataURL('image/png');if(u.length>MAXLEN){er.textContent='That signature is too detailed. Please draw it again more simply.';return}done=true;resolve(u);d.close()});
 d.addEventListener('close',()=>{if(!done)resolve(null)})})}
async function signFromFile(file){const im=await readImage(file),k=Math.min(1,480/im.width,180/im.height),cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(im.width*k));cv.height=Math.max(1,Math.round(im.height*k));cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
 const u=cv.toDataURL('image/png');if(u.length>MAXLEN)throw new Error('That signature image is too detailed. Use a smaller or simpler image.');return u}

/* ================================================================== PROFILE */
const TXT=['businessName','ownerName','gstNumber','businessType','businessCategory','description','phone1','phone2','email','website','address','city','state','pincode','country','booksStartDate','bankName','accountNumber','ifscCode','branchName','upiId','invoiceTheme','invoiceColorHex','invoiceTerms'];
const BOOL={showUpiQr:true,showGstOnCard:false,showBusinessTypeOnCard:false,showCategoryOnCard:false};
const LABEL={businessName:'Business Name',ownerName:'Owner Name',gstNumber:'GST Number',businessType:'Business Type',businessCategory:'Business Category',description:'Business Description',phone1:'Phone Number 1',phone2:'Phone Number 2',email:'Email ID',website:'Website',address:'Business Address',city:'City',state:'State',pincode:'Pincode',country:'Country',booksStartDate:'Books Beginning Date',bankName:'Bank Name',accountNumber:'Account Number',ifscCode:'IFSC Code',branchName:'Branch Name',upiId:'UPI ID',invoiceTheme:'Invoice Theme',invoiceColorHex:'Invoice Colour',invoiceTerms:'Terms & Conditions',showUpiQr:'Show UPI QR',showGstOnCard:'Show GSTIN on Card',showBusinessTypeOnCard:'Show Business Type on Card',showCategoryOnCard:'Show Category on Card'};
function draftFrom(b){const d={};for(const k of TXT)d[k]=b[k]==null?'':String(b[k]);d.booksStartDate=dateOnly(b.booksStartDate);d.country=d.country||'India';d.invoiceTheme=d.invoiceTheme||'classic_blue';d.invoiceColorHex=d.invoiceColorHex||'#4338CA';
 for(const k in BOOL)d[k]=b[k]==null?BOOL[k]:!!b[k];return d}
/* validators: return an error string, or '' when fine. All optional fields accept an empty value. */
const V={businessName:v=>v.trim()?'':'Business name is required.',
 gstNumber:v=>!v.trim()||/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v.trim().toUpperCase())?'':'Enter a valid 15-character GSTIN (e.g. 07AABCU9603R1ZX).',
 phone1:v=>!v.trim()?'Phone number is required.':(Auth.normalizePhone(v)?'':'Enter a valid 10-digit mobile number.'),phone2:v=>!v.trim()||Auth.normalizePhone(v)?'':'Enter a valid 10-digit mobile number.',
 email:v=>!v.trim()||/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())?'':'Enter a valid email address.',
 website:v=>!v.trim()||/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(v.trim())?'':'Enter a valid website address.',
 pincode:v=>!v.trim()||/^[1-9][0-9]{5}$/.test(v.trim())?'':'Enter a valid 6-digit pincode.',
 accountNumber:v=>!v.trim()||/^[0-9]{6,20}$/.test(v.trim())?'':'Account number must be 6 to 20 digits.',
 ifscCode:v=>!v.trim()||/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v.trim().toUpperCase())?'':'Enter a valid 11-character IFSC (e.g. HDFC0001234).',
 upiId:v=>!v.trim()||/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(v.trim())?'':'Enter a valid UPI ID (e.g. name@bank).',
 invoiceColorHex:v=>hex(v)?'':'Pick a valid colour.',booksStartDate:v=>!v||/^\d{4}-\d{2}-\d{2}$/.test(v)?'':'Enter a valid date.'};
function validate(){const e={};for(const k in V){const m=V[k](String(DR[k]==null?'':DR[k]));if(m)e[k]=m}return e}
function payload(){const t=k=>String(DR[k]==null?'':DR[k]).trim(),o={};
 for(const k of TXT)o[k]=t(k);
 o.gstNumber=o.gstNumber.toUpperCase();o.ifscCode=o.ifscCode.toUpperCase();
 o.phone1=o.phone1?Auth.normalizePhone(o.phone1):'';o.phone2=o.phone2?Auth.normalizePhone(o.phone2):'';
 if(!o.booksStartDate)delete o.booksStartDate;                 /* a DATE column cannot be set from "" */
 if(o.website&&!/^https?:\/\//i.test(o.website))o.website='https://'+o.website;
 for(const k in BOOL)o[k]=!!DR[k];return o}
const dirty=()=>DR&&JSON.stringify(DR)!==BASE;
/* "Profile Completion" card of the app: share of key details that already have a value on the server (display only) */
function completion(b){const K=['businessName','ownerName','gstNumber','businessType','businessCategory','phone1','email','address','city','state','pincode','description','logoUrl','signatureUrl','upiId'];const n=K.filter(k=>String(b[k]==null?'':b[k]).trim()!=='').length;return{pct:Math.round(n*100/K.length),left:K.length-n}}
function fieldRow(k,o={}){const v=DR[k]==null?'':DR[k],ro=o.ro,id='pf_'+k,e=PFERR[k];let el;
 if(o.sel){const opts=o.sel.includes(v)||!v?o.sel:[v,...o.sel];el=`<select class="inp" id="${id}" data-pf="${k}" ${ro?'disabled':''}><option value="">Select…</option>${opts.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')}</select>`}
 else if(o.ta)el=`<textarea class="inp" id="${id}" data-pf="${k}" rows="${o.rows||3}" maxlength="${o.max||500}" ${ro?'disabled':''} placeholder="${esc(o.ph||'')}">${esc(v)}</textarea>`;
 else el=`<input class="inp" id="${id}" data-pf="${k}" type="${o.t||'text'}" value="${esc(v)}" maxlength="${o.max||150}" ${o.im?`inputmode="${o.im}"`:''} ${o.up?'style="text-transform:uppercase"':''} ${ro?'disabled':''} placeholder="${esc(o.ph||'')}" autocomplete="off">`;
 return`<div class="st-f ${o.wide?'wide':''}"><label class="lab ${o.req?'req':''}" for="${id}">${esc(o.l||LABEL[k])}</label>${el}<div class="fe" id="fe_${k}" role="alert">${e?esc(e):''}</div></div>`}
const sw=(k,l,h,ro)=>`<label class="st-ck"><input type="checkbox" data-pfb="${k}" ${DR[k]?'checked':''} ${ro?'disabled':''}><span><b>${esc(l)}</b>${h?`<small>${esc(h)}</small>`:''}</span></label>`;
function brandBlock(b,ro){const logo=safeImg(b.logoUrl),sig=safeImg(b.signatureUrl);
 return`<div class="st-brand"><div class="st-bi"><div class="st-bph">${logo?`<img src="${esc(logo)}" alt="Business logo">`:`<span class="st-bph-i">${ic('image')}</span>`}</div><div><b>Logo</b><small class="mut">Shown on invoices. Photo will be cropped to a standard square size.</small>
 <div class="st-bt"><label class="b sm ${ro?'dis':''}" ${ro?'aria-disabled="true"':''}>${ic('upload')}${logo?'Tap to change / crop':'Upload logo'}<input type="file" accept="image/png,image/jpeg,image/webp" data-file="logo" hidden ${ro?'disabled':''}></label>${logo&&!ro?`<button type="button" class="b sm" data-st="rmlogo">${ic('trash-2')}Remove</button>`:''}</div></div></div>
 <div class="st-bi"><div class="st-bph wide">${sig?`<img src="${esc(sig)}" alt="Signature">`:`<span class="st-bph-i">${ic('pen-line')}</span>`}</div><div><b>Signature</b><small class="mut">Printed above “Authorised Signatory” on invoices.</small>
 <div class="st-bt"><button type="button" class="b sm" data-st="signdraw" ${ro?'disabled':''}>${ic('pen-line')}${sig?'Draw again':'Create Signature'}</button><label class="b sm ${ro?'dis':''}" ${ro?'aria-disabled="true"':''}>${ic('upload')}Upload Signature<input type="file" accept="image/png,image/jpeg,image/webp" data-file="sig" hidden ${ro?'disabled':''}></label>${sig&&!ro?`<button type="button" class="b sm" data-st="rmsig">${ic('trash-2')}Remove</button>`:''}</div></div></div></div>`}
function invoicePreview(b){const col=hex(DR.invoiceColorHex)||'#4338CA',logo=safeImg(b.logoUrl),nm=DR.businessName||b.businessName||'Your business',th=DR.invoiceTheme;
 return`<div class="st-prev th-${esc(th)}" style="--ic:${col}" aria-label="Invoice preview"><div class="pv-h">${logo?`<img src="${esc(logo)}" alt="">`:`<span class="pv-l">${esc(ini(nm))}</span>`}<div><b>${esc(nm)}</b><small>${esc([DR.city,DR.state].filter(Boolean).join(', ')||'Address')}${DR.gstNumber?' · GSTIN '+esc(DR.gstNumber.toUpperCase()):''}</small></div><span class="pv-t">TAX INVOICE</span></div>
 <div class="pv-r"><i></i><i></i><i></i></div><div class="pv-r s"><i></i><i></i></div><div class="pv-f"><div class="pv-n">${esc((DR.invoiceTerms||'').split('\n')[0]||'Terms & conditions')}</div><div class="pv-q">${DR.showUpiQr&&DR.upiId?'<span>UPI QR</span>':''}</div></div></div>`}
function profileBody(){const s=S.profile,t=S.themes;
 if(s.err&&!s.ok)return errBox('profile','the business profile');
 if(!s.ok||!t||!t.ok||(s.loading&&!DR))return loadingBox;
 const b=s.d;if(!b)return`<div class="card">${emptyS('building-2','No business found','This account has no active business.')}</div>`;
 if(!DR){DR=draftFrom(b);BASE=JSON.stringify(DR)}
 const ro=!isAdmin(),th=t.d,themes=th.themes||[],presets=th.colorPresets||[];
 const sec=(icn,ttl,sub,inner)=>`<section class="card st-sec">${ih(icn,ttl)}${sub?`<p class="mut st-sub">${esc(sub)}</p>`:''}<div class="st-g">${inner}</div></section>`;
 const errs=Object.keys(PFERR).length,cp=completion(b);
 return`${ro?`<div class="note">Access restricted: your role (${esc(roleLabel())}) can view the business profile but not change it.</div>`:''}
 ${NOTE?`<div class="note st-note" role="status"><b>${esc(NOTE.t)}</b>${NOTE.items?`<ul>${NOTE.items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><small>${esc(NOTE.h)}</small>`:''}</div>`:''}
 ${errs?`<div class="note" role="alert" id="pf_sum">Please fix the ${errs} highlighted field${errs>1?'s':''} below.</div>`:''}
 <div class="card st-comp"><div class="st-ring" style="--p:${cp.pct}" role="img" aria-label="Profile completion ${cp.pct} percent"><b>${cp.pct}%</b></div><div><b>Profile Completion</b><small>${cp.left?`Add ${cp.left} more detail${cp.left===1?'':'s'} to complete your profile.`:'Your profile is fully set up.'}</small></div></div>
 ${sec('id-card','Business Identity','',fieldRow('businessName',{req:1,wide:1,ro,max:150,ph:'Enter business name'})+fieldRow('ownerName',{ro,max:100,ph:'Enter owner name'})+fieldRow('gstNumber',{ro,max:15,up:1,ph:'Enter GSTIN number'})+fieldRow('businessType',{ro,sel:BTYPES})+fieldRow('businessCategory',{ro,sel:BCATS}))}
 ${sec('phone','Contact','',fieldRow('phone1',{req:1,ro,t:'tel',im:'numeric',max:15,ph:'Enter phone number'})+fieldRow('phone2',{ro,t:'tel',im:'numeric',max:15,ph:'Enter secondary number'})+fieldRow('email',{ro,t:'email',ph:'Enter email address'})+fieldRow('website',{ro,max:200,ph:'www.example.com'}))}
 ${sec('map-pin','Address','',fieldRow('address',{ro,ta:1,wide:1,rows:2,max:300,ph:'Enter shop / office address'})+fieldRow('city',{ro,max:50,ph:'Enter city'})+fieldRow('state',{ro,sel:STATES})+fieldRow('pincode',{ro,im:'numeric',max:6,ph:'Enter pincode'})+fieldRow('country',{ro,max:50}))}
 ${sec('briefcase','Business Details','',fieldRow('description',{ro,ta:1,wide:1,rows:3,max:500,ph:'Brief description of your business'})+fieldRow('booksStartDate',{ro,t:'date'}))}
 <section class="card st-sec">${ih('image','Logo & Signature')}${brandBlock(b,ro)}</section>
 ${sec('landmark','Bank Details','Printed on invoices so customers know where to pay.',fieldRow('bankName',{ro,max:100})+fieldRow('accountNumber',{ro,im:'numeric',max:20})+fieldRow('ifscCode',{ro,max:11,up:1,ph:'e.g. HDFC0001234'})+fieldRow('branchName',{ro,max:100})+fieldRow('upiId',{ro,max:100,ph:'e.g. name@bank'}))}
 <section class="card st-sec">${ih('palette','Invoice Theme')}<p class="mut st-sub">Choose how your invoices look.</p>
  <div class="st-themes" role="radiogroup" aria-label="Invoice theme">${themes.map(x=>`<button type="button" role="radio" aria-checked="${x.id===DR.invoiceTheme}" class="st-th ${x.id===DR.invoiceTheme?'on':''}" data-st="theme:${esc(x.id)}" ${ro?'disabled':''}><span class="st-thc" style="background:${hex(x.defaultColor)||'#4338CA'}"></span><b>${esc(x.name)}</b><small>${esc(x.description||'')}</small>${x.recommendedFor?`<em>Best for: ${esc(x.recommendedFor)}</em>`:''}</button>`).join('')}</div>
  <label class="lab" for="pf_invoiceColorHex">Accent colour</label><div class="st-colors">${presets.map(p=>`<button type="button" class="st-cc ${String(p.hex).toLowerCase()===String(DR.invoiceColorHex).toLowerCase()?'on':''}" style="background:${hex(p.hex)||'#000'}" title="${esc(p.name)}" aria-label="${esc(p.name)}" data-st="color:${esc(p.hex)}" ${ro?'disabled':''}></button>`).join('')}<input type="color" id="pf_invoiceColorPick" value="${hex(DR.invoiceColorHex)||'#4338ca'}" aria-label="Custom colour" ${ro?'disabled':''}><input class="inp st-hex" id="pf_invoiceColorHex" data-pf="invoiceColorHex" value="${esc(DR.invoiceColorHex)}" maxlength="7" ${ro?'disabled':''} aria-label="Colour code"></div><div class="fe" id="fe_invoiceColorHex" role="alert">${PFERR.invoiceColorHex?esc(PFERR.invoiceColorHex):''}</div>
  <div class="st-g" style="margin-top:12px">${fieldRow('invoiceTerms',{ro,ta:1,wide:1,rows:4,max:1000,l:'Terms & Conditions',ph:'Add terms & conditions'})}</div>
  ${sw('showUpiQr','Show UPI QR on invoices','Needs a UPI ID in Bank Details.',ro)}<div id="pf_prev">${invoicePreview(b)}</div></section>
 <section class="card st-sec">${ih('contact','Digital Business Card')}<p class="mut st-sub">Choose what appears on your shareable business card.</p>${sw('showGstOnCard','Show GSTIN on Card','',ro)}${sw('showBusinessTypeOnCard','Show Business Type on Card','',ro)}${sw('showCategoryOnCard','Show Category on Card','',ro)}</section>
 ${ro?'':`<div class="st-bar" role="region" aria-label="Save changes"><span id="pf_dirty" class="mut">${dirty()?'You have unsaved changes':'All changes saved'}</span><span><button type="button" class="b" data-st="pfdiscard" ${dirty()?'':'disabled'} id="pf_disc">Discard</button> <button type="button" class="b dk" data-st="pfsave" id="pf_save" ${dirty()&&!SAVING?'':'disabled'}>${ic('check')}${SAVING?'Saving…':'Save'}</button></span></div>`}`}
function profilePage(entering){if(entering){DR=null;BASE='';NOTE=null;PFERR={};CT=false}
 ensure('profile',entering);ensure('themes',false);
 const pb=val('profile');
 return page('Business Profile','',profileBody(),'/settings',pb?{lead:avatar(pb.businessName,pb.logoUrl,'lg'),sub:esc(pb.businessName||'')+(pb.ownerName?' · Owner: '+esc(pb.ownerName):'')}:{})}
async function saveProfile(){if(SAVING||!DR||!isAdmin())return;PFERR=validate();
 if(Object.keys(PFERR).length){NOTE=null;rerender();const k=Object.keys(PFERR)[0],el=$('#pf_'+k)||$('#pf_invoiceColorHex');if(el){el.scrollIntoView({block:'center'});el.focus()}return}
 SAVING=true;const body=payload();rerender();
 try{await Api.request('/business/profile',{method:'PUT',body})}
 catch(e){SAVING=false;toast(apiMsg(e),1);rerender();return}
 /* read back: what did the server actually keep? */
 let fresh=null;try{const d=await Api.request('/business/profile');fresh=d&&d.business}catch(e){}
 SAVING=false;
 if(!fresh){NOTE={t:'Saved, but the updated profile could not be re-read from the server. Reload to confirm.'};toast('Saved — please reload to confirm',0);rerender();return}
 const miss=[];
 for(const k of Object.keys(body)){const sent=body[k];
  if(typeof sent==='boolean'){const got=fresh[k];if(got===undefined?sent!==BOOL[k]:!!got!==sent)miss.push(LABEL[k]);continue}
  if(sent==='')continue;                                       /* clearing a field is not verified */
  let got=fresh[k];
  if(k==='booksStartDate')got=dateOnly(got);else if(k==='phone1'||k==='phone2')got=String(got==null?'':got).replace(/\D/g,'').slice(-10);else got=got==null?'':String(got).trim();
  if(k==='gstNumber'||k==='ifscCode')got=got.toUpperCase();
  if(got!==String(sent))miss.push(LABEL[k]||k)}
 S.profile.d=fresh;S.profile.ok=true;DR=draftFrom(fresh);BASE=JSON.stringify(DR);PFERR={};
 if(miss.length){NOTE={t:'Saved, but the server did not keep these fields:',items:miss,h:'Your server needs the “profile fields” backend update (see backend-patch/ in this delivery). Everything else was saved.'};toast('Saved — some fields were not kept by the server',1)}
 else{NOTE=null;toast('Business Profile saved successfully!')}
 try{Live.invalidate();if(A.ACT.liverefresh)A.ACT.liverefresh();if(A.ACT.liverefreshlist)A.ACT.liverefreshlist()}catch(e){}
 rerender()}
async function uploadImage(kind,dataUrl){const logo=kind==='logo';
 try{await Api.request(logo?'/business/upload-logo':'/business/upload-signature',{method:'POST',body:logo?{logo:dataUrl}:{signature:dataUrl}});
  const d=await Api.request('/business/profile');if(d&&d.business){S.profile.d=d.business;const k=logo?'logoUrl':'signatureUrl';if(safeImg(d.business[k])!==safeImg(dataUrl))throw new Error('The server did not keep the image. Please try again.')}
  toast(logo?'Logo saved':'Signature Saved');try{Live.invalidate();if(A.ACT.liverefresh)A.ACT.liverefresh()}catch(e){}rerender()}
 catch(e){toast(apiMsg(e),1)}}
async function removeImage(kind){const logo=kind==='logo';if(!await A.ask(`Remove the ${logo?'logo':'signature'} from your invoices?`,'Remove'))return;
 try{await Api.request('/business/profile',{method:'PUT',body:logo?{logoUrl:''}:{signatureUrl:''}});const d=await Api.request('/business/profile');if(d&&d.business)S.profile.d=d.business;toast(logo?'Logo removed':'Signature removed');try{Live.invalidate();if(A.ACT.liverefresh)A.ACT.liverefresh()}catch(e){}rerender()}catch(e){toast(apiMsg(e),1)}}
async function onFile(kind,input){const f=input.files&&input.files[0];input.value='';if(!f)return;
 try{if(kind==='logo'){const im=await readImage(f),u=await cropDialog(im,'Crop logo');if(u)await uploadImage('logo',u)}
  else{const u=await signFromFile(f);await uploadImage('sig',u)}}catch(e){toast(e.message||'Could not use that image.',1)}}

/* ================================================================== TEAM & ROLES */
const permChips=p=>PERMS.filter(x=>p&&p[x[0]]).map(x=>`<span class="chip">${esc(x[1])}</span>`).join('')||'<span class="mut">No access</span>';
function teamPage(entering,memberId){if(!isAdmin())return page('Team',``,denied('Team & Roles'),'/settings');
 if(memberId)return memberPage(entering,memberId);
 ensure('team',entering);ensure('roles',entering);const T=S.team,R=S.roles,tab=UI.tab;
 const tabs=`<div class="seg st-seg" role="tablist">${[['members','Members','users-round'],['roles','Roles','shield-check']].map(([k,l,i])=>`<button role="tab" aria-selected="${tab===k}" data-st="tab:${k}">${ic(i)}${l}</button>`).join('')}</div>`;
 let inner,tiles='',sub='Add staff and assign roles to manage access.';
 if(tab==='members'){
  if(T.err&&!T.ok)inner=errBox('team','team members');else if(!T.ok)inner=loadingBox;else{const m=T.d,act=m.filter(x=>x.isActive).length;
   sub=`${m.length} team member${m.length===1?'':'s'}`;
   tiles=tile('users-round','Team Members',m.length)+tile('circle-check','Active',act)+tile('circle-off','Not Active',m.length-act);
   inner=`<div class="note">Add staff and assign roles to manage access. Deactivating a member blocks their access to this business immediately (enforced by the server).</div>
   ${m.length?`<div class="st-list">${m.map(x=>`<div class="card st-mem ${x.isActive?'':'off'}"><button class="st-mm" data-st="member:${esc(x.id)}" aria-label="View ${esc(x.name)}">${avatar(x.name,x.photoPath)}<span class="st-mt"><b>${esc(x.name)}</b><small>${esc(x.phone||'')}${x.email?' · '+esc(x.email):''}</small><span class="st-mr"><span class="chip">${esc(x.roleName||'Staff')}</span> ${x.isActive?seeIt('g','Active'):seeIt('r','Not Active')}</span></span></button>
    <div class="st-ma"><button class="b sm" data-st="memedit:${esc(x.id)}" aria-label="Edit ${esc(x.name)}">${ic('pencil')}Edit</button><button class="b sm" data-st="memtoggle:${esc(x.id)}">${x.isActive?'Deactivate':'Activate'}</button><button class="b sm" data-st="memdel:${esc(x.id)}" aria-label="Remove ${esc(x.name)}">${ic('trash-2')}</button></div></div>`).join('')}</div>`:`<div class="card">${emptyS('users','No Team Members Yet','Add staff and assign roles to manage access.')}</div>`}`}}
 else{
  if(R.err&&!R.ok)inner=errBox('roles','roles');else if(!R.ok)inner=loadingBox;else{
   sub=`${R.d.length} role${R.d.length===1?'':'s'} · choose what each team member can open`;
   inner=`<div class="note">Roles decide which parts of Joyn a team member can open. A role that is assigned to a member cannot be deleted.</div>
   <div class="st-list">${R.d.map(r=>`<div class="card st-role"><div class="st-rh"><span class="st-oi sm">${ic('shield-check')}</span><b>${esc(r.name)}</b><span class="st-rb"><button class="b sm" data-st="roleedit:${esc(r.id)}">${ic('pencil')}Edit</button> <button class="b sm" data-st="roledel:${esc(r.id)}" aria-label="Delete ${esc(r.name)}">${ic('trash-2')}</button></span></div><div class="st-pc">${permChips(r)}</div></div>`).join('')||`<div class="card">${emptyS('shield-check','No roles yet','Create a role to start adding team members.')}</div>`}</div>`}}
 const actions=`<button class="b sm" data-st="refresh">${ic('refresh-cw')}Refresh</button>${tab==='members'?`<button class="b red" data-st="memnew">${ic('user-plus')}Add Team Member</button>`:`<button class="b red" data-st="rolenew">${ic('plus')}Create New Role</button>`}`;
 return page('Team & Roles',actions,tabs+inner,'/settings',{sub,tiles,tcls:'st-three'})}
function memberFields(roles,edit){return[{k:'name',l:'Name',req:1,max:80},{k:'phone',l:'Mobile number',t:'tel',req:1,h:edit?'':'They sign in to Joyn with this number.'},{k:'email',l:'Email (optional)',t:'email',max:120},
 {k:'roleId',l:'Role',t:'select',req:1,o:[['','Select Role'],...roles.map(r=>[r.id,r.name])]}]}
function memberForm(id){const R=val('roles')||[],m=id?(val('team')||[]).find(x=>x.id===id):null;
 if(!R.length){toast('Create a role first (Roles tab), then add the member.',1);return}
 formDialog({title:m?'Edit Team Member':'Add Team Member',label:m?'Update Member':'Add Member',fields:memberFields(R,!!m),vals:m?{name:m.name,phone:m.phone,email:m.email,roleId:m.roleId}:{},
  submit:async v=>{if(!v.roleId)throw new Error('Please assign a role.');
   if(m)await Api.request('/team/'+encodeURIComponent(m.id),{method:'PUT',body:{name:v.name,phone:v.phone,email:v.email,roleId:v.roleId}});
   else await Api.request('/team',{method:'POST',body:{name:v.name,phone:v.phone,email:v.email,roleId:v.roleId}});
   toast(m?'Team member updated':'Team member added');await reload(['team'])}})}
async function memberToggle(id){const m=(val('team')||[]).find(x=>x.id===id);if(!m)return;const to=!m.isActive;
 if(!to&&!await A.ask(`Deactivate ${m.name}? They lose access to this business immediately.`,'Deactivate'))return;
 try{await Api.request('/team/'+encodeURIComponent(id)+'/status',{method:'PATCH',body:{isActive:to}});toast(to?'Team member activated':'Team member deactivated');await reload(['team'])}catch(e){toast(apiMsg(e),1)}}
async function memberDel(id){const m=(val('team')||[]).find(x=>x.id===id);if(!m)return;
 if(!await A.ask(`Remove ${m.name} from this business? This cannot be undone.`,'Remove'))return;
 try{await Api.request('/team/'+encodeURIComponent(id),{method:'DELETE'});toast('Team member removed');if(/team\/[^/]+$/.test(location.hash))go('/settings/team');await reload(['team'])}catch(e){toast(apiMsg(e),1)}}
function roleForm(id){const r=id?(val('roles')||[]).find(x=>x.id===id):null;
 const d=formDialog({title:r?'Edit Role':'Create New Role',label:r?'Update Role':'Create Role',intro:'Name the role and choose what it can access.',
  fields:[{k:'name',l:'Name of Role',req:1,max:60,ph:'e.g. Cashier'},...PERMS.map(([k,l,h])=>({k,l,h,t:'checkbox'}))],vals:r?{name:r.name,...Object.fromEntries(PERMS.map(([k])=>[k,!!r[k]]))}:{accessSales:true,accessPartyDetails:true},
  submit:async v=>{const body={name:v.name};for(const[k]of PERMS)body[k]=!!v[k];
   if(r)await Api.request('/roles/'+encodeURIComponent(r.id),{method:'PUT',body});else await Api.request('/roles',{method:'POST',body});
   toast(r?'Role updated':'Role created');await reload(['roles','team'])}});return d}
async function roleDel(id){const r=(val('roles')||[]).find(x=>x.id===id);if(!r)return;const used=(val('team')||[]).filter(m=>m.roleId===id).length;
 if(used){toast(`“${r.name}” is assigned to ${used} team member${used>1?'s':''}. Change their role first.`,1);return}
 if(!await A.ask(`Delete the role “${r.name}”?`,'Delete'))return;
 try{await Api.request('/roles/'+encodeURIComponent(id),{method:'DELETE'});toast('Role deleted');await reload(['roles'])}catch(e){toast(apiMsg(e),1)}}
/* ---- one member: details + permissions + activity log ---- */
const lkey=(id,p)=>'logs:'+(id||'all')+':'+p;
function fetchLogs(k){const[,id,p]=k.split(':');const q=p&&p!=='all'?'period='+p:'period=all';return Api.request((id&&id!=='all'?'/team/'+encodeURIComponent(id)+'/activity-logs':'/team/activity-logs')+'?'+q).then(d=>d.logs||[])}
const LOGI={itemSold:'shopping-cart',itemPurchased:'shopping-bag',custAddedModified:'user-round-pen',paymentIn:'arrow-down-left',paymentOut:'arrow-up-right'};
const R2=v=>(C.CURRENCY||'₹')+Number(v||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
function logList(k,empty){const s=S[k];if(!s||(!s.ok&&!s.err))return loadingBox;if(s.err&&!s.ok)return errBox(k,'the activity log');
 return s.d.length?`<div class="card"><ul class="st-log">${s.d.map(l=>`<li><span class="st-li">${ic(LOGI[l.type]||'history')}</span><span class="st-lt"><b>${esc(l.title||'Activity')}</b><small>${esc(l.subtitle||'')}</small></span><span class="st-la">${l.amount!=null?`<b>${R2(l.amount)}</b>`:''}<small>${esc(fdt(l.timestamp))}</small></span></li>`).join('')}</ul></div>`:`<div class="card">${emptyS('history',empty||'No activity in this period')}</div>`}
const periodBar=()=>`<div class="st-per" role="tablist" aria-label="Period">${PERIODS.map(([k,l])=>`<button role="tab" class="b sm ${UI.period===k?'dk':''}" aria-selected="${UI.period===k}" data-st="period:${k}">${l}</button>`).join('')}</div>`;
function memberPage(entering,id){ensure('team',entering);ensure('roles',false);const T=S.team,k=lkey(id,UI.period);ensure(k,entering,()=>fetchLogs(k));
 if(T.err&&!T.ok)return page('Team Member','',errBox('team','team members'),'/settings/team');if(!T.ok)return page('Team Member','',loadingBox,'/settings/team');
 const m=T.d.find(x=>x.id===id);if(!m)return page('Team Member','',`<div class="card">${emptyS('user-x','Team member not found','They may have been removed.')}<p style="text-align:center"><button class="b dk" data-go="/settings/team">Back to Team</button></p></div>`,'/settings/team');
 return page(esc(m.name),`<button class="b sm" data-st="memedit:${esc(m.id)}">${ic('pencil')}Edit</button><button class="b sm" data-st="memtoggle:${esc(m.id)}">${m.isActive?'Deactivate':'Activate'}</button><button class="b sm" data-st="memdel:${esc(m.id)}">${ic('trash-2')}Remove</button>`,
  `<section class="card st-sec">${ih('contact','Details')}<div class="kvs st-kv"><div class="kv"><span>Mobile</span><b>${esc(m.phone||'—')}</b></div><div class="kv"><span>Email</span><b>${esc(m.email||'—')}</b></div><div class="kv"><span>Last Login</span><b>${esc(fdt(m.lastLoginTime))}</b></div><div class="kv"><span>Added on</span><b>${esc(fday(m.createdAt))}</b></div></div></section>
  <section class="card st-sec">${ih('shield-check','Access')}<div class="st-pc">${permChips(m.permissions)}</div></section>
  <h2 class="st-gh">Activity Log</h2>${periodBar()}${logList(k)}`,'/settings/team',{lead:avatar(m.name,m.photoPath,'lg'),sub:`${esc(m.roleName||'Staff')} · ${m.isActive?'Active':'Not Active'}`})}

/* ================================================================== CLOUD BACKUP */
const bk=b=>({id:b.id,name:b.backup_name||b.backupName||'Backup',type:String(b.backup_type||b.backupType||'MANUAL').toUpperCase(),size:b.file_size_bytes??b.fileSizeBytes,count:b.record_count??b.recordCount,device:b.device_name||b.deviceName||'',at:b.created_at||b.createdAt});
function backupPage(entering){if(!isAdmin())return page('Cloud Backup & Sync','',denied('Cloud Backup & Sync'),'/settings');
 ensure('backups',entering);ensure('bset',entering);const B=S.backups,T=S.bset;
 let head;if(T.err&&!T.ok)head=errBox('bset','backup settings');else if(!T.ok)head=loadingBox;else{const t=T.d;
  head=`<section class="card st-sec st-bsec"><div class="st-srv"><span class="st-dot ok"></span><div><b>Cloud Production Server</b><small class="mut">Connected · ${B.ok?B.d.length+' backup'+(B.d.length===1?'':'s')+' saved':'checking backups…'}</small></div></div>
  <label class="st-ck st-auto"><input type="checkbox" data-st-auto ${t.autoBackupEnabled!==false?'checked':''}><span><b>Automated Nightly Backup</b><small>${t.autoBackupEnabled!==false?'On':'Off'} · Last automated backup: ${esc(t.lastAutoBackupAt?fdt(t.lastAutoBackupAt):'never')}</small></span></label>
  <div class="st-bt"><button class="b red" data-st="bknew">${ic('cloud-upload')}Create Cloud Backup</button><button class="b" data-st="bkcron">${ic('refresh-cw')}Run automated backup now</button></div></section>`}
 let list;if(B.err&&!B.ok)list=errBox('backups','backups');else if(!B.ok)list=loadingBox;else{const L=B.d.map(bk);
  list=L.length?`<div class="st-list">${L.map(x=>`<div class="card st-bkc"><div class="st-bkh"><span class="st-li">${ic(x.type==='MANUAL'?'hard-drive-download':'cloud')}</span><span class="st-lt"><b>${esc(x.name)}</b><small>${esc(fdt(x.at))}${x.device?' · '+esc(x.device):''}</small></span><span class="chip">${esc(x.type)}</span></div>
   <div class="st-bkm"><span>${x.count!=null?esc(String(x.count))+' records':''}</span><span>${x.size!=null?esc(fsize(x.size)):''}</span></div>
   <div class="st-bt"><button class="b sm" data-st="bkdl:${esc(x.id)}">${ic('download')}Download</button><button class="b sm" data-st="bkrestore:${esc(x.id)}">${ic('rotate-ccw')}Restore Now</button><button class="b sm" data-st="bkdel:${esc(x.id)}" aria-label="Delete backup">${ic('trash-2')}</button></div></div>`).join('')}</div>`:`<div class="card">${emptyS('cloud','No cloud backups yet','Create a backup to keep a safe copy of your business data.')}</div>`}
 return page('Cloud Backup & Sync',`<button class="b sm" data-st="refresh">${ic('refresh-cw')}Refresh</button>`,`${head}<h2 class="st-gh">Your backups</h2>${list}`,'/settings',{sub:'Manage automatic sync and cloud database backups'})}
function backupCreate(){formDialog({title:'Create Cloud Backup',label:'Create Backup',intro:'Saves a snapshot of your items, parties, sales, purchases, payments, expenses and team to the Joyn cloud.',fields:[{k:'name',l:'Backup Name (optional)',max:80,ph:'e.g. Before month-end'}],
 submit:async v=>{const body={backupType:'MANUAL',deviceName:'Joyn Web'};if(v.name)body.backupName=v.name;await Api.request('/backup/create',{method:'POST',body,timeout:60000});toast('Cloud backup created successfully!');await reload(['backups','bset'])}})}
async function backupCron(){try{await Api.request('/backup/trigger-cron',{method:'POST',body:{},timeout:60000});toast('Automated backup completed');await reload(['backups','bset'])}catch(e){toast(apiMsg(e),1)}}
async function backupAuto(on,input){const cur=val('bset')||{};
 try{const d=await Api.request('/backup/settings',{method:'PUT',body:{autoBackupEnabled:on,frequency:cur.frequency||'DAILY',retentionDays:cur.retentionDays||30}});S.bset.d={...cur,...(d&&d.settings||{autoBackupEnabled:on})};toast(on?'Automated nightly backup is on':'Automated backup disabled.');rerender()}
 catch(e){input.checked=!on;toast(apiMsg(e),1)}}
async function backupDel(id){const b=(val('backups')||[]).map(bk).find(x=>x.id===id);if(!b)return;if(!await A.ask(`Delete the backup “${b.name}”? This cannot be undone.`,'Delete'))return;
 try{await Api.request('/backup/'+encodeURIComponent(id),{method:'DELETE'});toast('Cloud backup deleted successfully');await reload(['backups'])}catch(e){toast(apiMsg(e),1)}}
async function backupRestore(id){const b=(val('backups')||[]).map(bk).find(x=>x.id===id);if(!b)return;
 if(!await A.ask(`Restore “${b.name}” (${fdt(b.at)})? Items, parties, sales, purchases, payments and expenses saved in this backup are written back and replace the current version of any record with the same ID. Records created after this backup are not deleted. Tip: create a fresh backup first.`,'Restore Now'))return;
 try{const d=await Api.request('/backup/restore/'+encodeURIComponent(id),{method:'POST',body:{},timeout:120000}),st=(d&&d.restoredStats)||{};
  const bits=Object.entries({items:'items',parties:'parties',salesOrders:'sales',purchaseOrders:'purchases',payments:'payments',expenses:'expenses'}).filter(([k])=>st[k]).map(([k,l])=>`${st[k]} ${l}`);
  toast('Backup successfully restored'+(bits.length?' ('+bits.join(', ')+')':''));try{Live.invalidate();if(window.JoynLiveModules&&window.JoynLiveModules.refreshAll)await window.JoynLiveModules.refreshAll()}catch(e){}await reload(['backups'])}
 catch(e){toast('Restore error: '+apiMsg(e),1)}}
async function backupDownload(id){const b=(val('backups')||[]).map(bk).find(x=>x.id===id);if(!b)return;toast('Downloading backup snapshot...');
 try{const d=await Api.request('/backup/'+encodeURIComponent(id)+'/download',{timeout:90000}),a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));a.href=u;a.download='joyn_backup_'+String(b.name).replace(/[^a-zA-Z0-9_-]/g,'_')+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}
 catch(e){toast('Failed to download backup. '+apiMsg(e),1)}}

/* ================================================================== NOTIFICATIONS */
function notifPage(entering){ensure('notifs',entering);const N=S.notifs;let inner;
 if(N.err&&!N.ok)inner=errBox('notifs','notifications');else if(!N.ok)inner=loadingBox;else{const all=N.d.list,L=UI.nf==='unread'?all.filter(n=>!n.isRead):all;
  inner=`<div class="seg st-seg" role="tablist">${[['all','All'],['unread','Unread ('+N.d.unread+')']].map(([k,l])=>`<button role="tab" aria-selected="${UI.nf===k}" data-st="nf:${k}">${l}</button>`).join('')}</div>
  ${L.length?`<div class="st-list">${L.map(n=>`<div class="card st-nt ${n.isRead?'':'unread'}"><span class="st-li">${ic(/stock/i.test(n.type)?'package':'bell')}</span><span class="st-lt"><b>${esc(n.title||'Notification')}</b><small>${esc(n.body||'')}</small><small class="mut">${esc(fdt(n.createdAt))}</small></span><span class="st-ma">${n.isRead?'':`<button class="b sm" data-st="nread:${esc(n.id)}">Mark read</button>`}<button class="b sm" data-st="ndel:${esc(n.id)}" aria-label="Delete notification">${ic('trash-2')}</button></span></div>`).join('')}</div>`:`<div class="card">${emptyS('bell','You’re all caught up','Notifications about stock and your business appear here.')}</div>`}`}
 return page('Notifications',`<button class="b sm" data-st="refresh">${ic('refresh-cw')}Refresh</button>${has('accessInventory')?`<button class="b sm" data-st="nstock">${ic('package-search')}Check low stock</button>`:''}${N.ok&&N.d.unread?`<button class="b sm" data-st="nreadall">${ic('check-check')}Mark all read</button>`:''}`,inner,'/settings',{sub:N.ok?(N.d.unread?`${N.d.unread} new · alerts, stock warnings & system messages`:'Alerts, stock warnings & system messages'):'Alerts, stock warnings & system messages'})}
async function notifOp(fn,msg){try{await fn();if(msg)toast(msg);await reload(['notifs'])}catch(e){toast(apiMsg(e),1)}}

/* ================================================================== HELP */
function helpPage(){const em=C.SUPPORT_EMAIL,ph=C.SUPPORT_PHONE,L=(h,i,t,sb)=>`<a class="st-row" href="${h}" target="_blank" rel="noopener"><span class="st-oi">${ic(i)}</span><span class="st-rt"><b>${t}</b><small>${sb}</small></span><span class="st-ch">${ic('external-link')}</span></a>`;
 return page('Help & Legal','',`<div class="card st-menu">${L('faq.html','circle-help','Help & FAQ','Answers to common questions')}${L('contact.html','message-circle','Contact Us','Send us a message')}${L('privacy-policy.html','shield-check','Privacy Policy','How your data is handled')}${L('terms.html','file-text','Terms of Service','The terms for using Joyn')}${em?L('mailto:'+esc(em),'mail','Email support',esc(em)):''}${ph?L('tel:'+esc(String(ph).replace(/[^\d+]/g,'')),'phone','Call support',esc(ph)):''}</div>`,'/settings',{sub:'FAQ, contact us, privacy policy and terms'})}

/* ================================================================== HUB */
function hub(entering){ensure('profile',entering);const p=val('profile')||{},cur=Live.current()||{},name=p.businessName||cur.businessName||'Your business',U=A.U||{},adm=isAdmin();
 const row=(path,icn,t,sub,ok)=>ok?`<button class="st-row" data-go="${path}"><span class="st-oi">${ic(icn)}</span><span class="st-rt"><b>${t}</b><small>${sub}</small></span><span class="st-ch">${ic('chevron-right')}</span></button>`
  :`<button class="st-row st-lock" data-st="locked:${esc(t)}" aria-disabled="true"><span class="st-oi off">${ic('lock')}</span><span class="st-rt"><b>${t}</b><small>Access restricted by firm owner</small></span><span class="st-lk">LOCKED</span></button>`;
 const grp=(t,inner)=>`<h2 class="st-gh">${t}</h2><div class="card st-menu">${inner}</div>`;
 const tiles=[p.gstNumber&&tile('receipt','GSTIN',p.gstNumber),p.businessCategory&&tile('layout-grid','Category',p.businessCategory),p.phone1&&tile('phone','Phone',p.phone1)].filter(Boolean).join('');
 return page('Settings','',`${grp('Business',row('/settings/profile','building-2','Business Profile','Business details, address, bank details, logo & invoice branding',true)+row('/settings/team','users-round','Team & Roles','Add staff and assign roles to manage access.',adm)+row('/businesses','store','Switch Business','Choose a company or create a new one',true))}
 ${grp('Data & alerts',row('/settings/notifications','bell','Notifications','Alerts, stock warnings & system messages',true)+row('/settings/backup','cloud','Cloud Backup & Sync','Manage automatic sync and cloud database backups',adm)+row('/barcodes','qr-code','Barcodes & QR','Generate new barcodes / QR codes',has('accessInventory')))}
 ${grp('Support',row('/settings/help','circle-help','Help & Legal','FAQ, contact us, privacy policy and terms',true))}
 <h2 class="st-gh">Account</h2><div class="card st-menu"><div class="kvs st-kv"><div class="kv"><span>Signed in as</span><b>${esc(U.name||'')}</b></div>${U.phone&&Auth.normalizePhone(U.phone)?`<div class="kv"><span>Mobile</span><b>${esc(Auth.mask(Auth.normalizePhone(U.phone)))}</b></div>`:''}<div class="kv"><span>Your role</span><b>${esc(roleLabel())}</b></div></div>
 <button class="st-row st-out" data-st="logout"><span class="st-oi">${ic('log-out')}</span><span class="st-rt"><b>Log Out</b><small>Sign out of your account on this device</small></span></button></div>
 <p class="mut st-fine">Bluetooth label-printer pairing and offline phone storage are features of the Joyn mobile app and are not available in a web browser.</p>`,null,{lead:avatar(name,p.logoUrl,'lg'),sub:`${esc(name)} · ${esc(roleLabel())}`,tiles,tcls:'st-first'})}

/* ================================================================== ROUTER */
function render(path){const parts=path.split('/').filter(Boolean);let sub,arg;if(parts[0]==='team'){sub='team';arg=parts[1]}else{sub=parts[1]||'';arg=parts[2]}
 const entering=path!==LAST;LAST=path;
 switch(sub){case'':return hub(entering);case'profile':return profilePage(entering);case'team':return teamPage(entering,arg);
  case'roles':UI.tab='roles';return teamPage(entering);case'backup':return backupPage(entering);case'notifications':return notifPage(entering);case'help':return helpPage();default:return hub(entering)}}

/* ================================================================== EVENTS */
const ACT={
 retry:k=>{if(k.startsWith('logs:')){ensure(k,true,()=>fetchLogs(k))}else ensure(k,true);rerender()},
 refresh:()=>{const h=location.hash;const m=/^#\/(?:settings\/)?(team|backup|notifications)/.exec(h);const keys=m?{team:['team','roles'],backup:['backups','bset'],notifications:['notifs']}[m[1]]:[];if(m&&m[1]==='team'){const mm=/team\/([^/]+)$/.exec(h);if(mm)keys.push(lkey(mm[1],UI.period))}reload(keys)},
 tab:t=>{UI.tab=t;if(/\/settings\/roles/.test(location.hash))go('/settings/team');else rerender()},
 member:id=>go('/settings/team/'+id),memnew:()=>memberForm(),memedit:id=>memberForm(id),memtoggle:memberToggle,memdel:memberDel,
 rolenew:()=>roleForm(),roleedit:roleForm,roledel:roleDel,
 period:p=>{UI.period=p;const mm=/team\/([^/]+)$/.exec(location.hash);if(mm){const k=lkey(mm[1],p);ensure(k,true,()=>fetchLogs(k))}rerender()},
 pfsave:saveProfile,pfdiscard:()=>{if(!DR)return;const b=val('profile');if(b){DR=draftFrom(b);BASE=JSON.stringify(DR)}PFERR={};NOTE=null;CT=false;rerender()},
 theme:id=>{if(!DR||!isAdmin())return;const t=((val('themes')||{}).themes||[]).find(x=>x.id===id);DR.invoiceTheme=id;if(t&&t.defaultColor&&!CT)DR.invoiceColorHex=t.defaultColor;paintDirty();syncTheme()},
 color:h=>{if(!DR||!isAdmin())return;DR.invoiceColorHex=h;CT=true;delete PFERR.invoiceColorHex;paintDirty();syncTheme()},
 signdraw:async()=>{const u=await signDialog();if(u)uploadImage('sig',u)},rmlogo:()=>removeImage('logo'),rmsig:()=>removeImage('sig'),
 bknew:backupCreate,bkcron:backupCron,bkdl:backupDownload,bkrestore:backupRestore,bkdel:backupDel,
 nf:f=>{UI.nf=f;rerender()},nread:id=>notifOp(()=>Api.request('/notifications/'+encodeURIComponent(id)+'/read',{method:'PUT',body:{}})),ndel:id=>notifOp(()=>Api.request('/notifications/'+encodeURIComponent(id),{method:'DELETE'}),'Notification deleted'),
 nreadall:()=>notifOp(()=>Api.request('/notifications/read-all',{method:'PUT',body:{}}),'All notifications marked as read'),
 nstock:async()=>{try{const d=await Api.request('/notifications/check-low-stock',{method:'POST',body:{}});toast((d&&d.message)||'Low stock scan complete');await reload(['notifs'])}catch(e){toast(apiMsg(e),1)}},
 locked:t=>toast(`Access Restricted: your role (${roleLabel()}) cannot open ${t}.`,1),
 logout:async()=>{if(await A.ask('Are you sure you want to log out of your account?','Log Out'))A.ACT.out()}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-st]');if(!b||b.disabled)return;const[n,...r]=b.dataset.st.split(':');if(ACT[n]){e.preventDefault();ACT[n](r.join(':'),b)}});
/* profile form: keep the draft in sync without re-rendering (so typing never loses focus) */
function paintDirty(){const d=dirty(),l=$('#pf_dirty'),s=$('#pf_save'),x=$('#pf_disc');if(l)l.textContent=d?'You have unsaved changes':'All changes saved';if(s)s.disabled=!d||SAVING;if(x)x.disabled=!d}
function syncTheme(){const b=val('profile');if(!b)return;const pv=$('#pf_prev');if(pv)pv.innerHTML=invoicePreview(b);$$('.st-th').forEach(t=>{const on=t.dataset.st==='theme:'+DR.invoiceTheme;t.classList.toggle('on',on);t.setAttribute('aria-checked',String(on))});
 $$('.st-cc').forEach(c=>c.classList.toggle('on',c.dataset.st.toLowerCase()==='color:'+String(DR.invoiceColorHex).toLowerCase()));const h=$('#pf_invoiceColorHex'),p=$('#pf_invoiceColorPick');if(h&&h!==document.activeElement)h.value=DR.invoiceColorHex;if(p&&hex(DR.invoiceColorHex))p.value=DR.invoiceColorHex.toLowerCase();const fe=$('#fe_invoiceColorHex');if(fe)fe.textContent=''}
document.addEventListener('input',e=>{const t=e.target;if(!DR||!t.dataset)return;
 if(t.dataset.pf){DR[t.dataset.pf]=t.value;if(t.dataset.pf==='invoiceColorHex'){CT=true;if(hex(t.value))syncTheme()}else if(['businessName','city','state','gstNumber','invoiceTerms','upiId'].includes(t.dataset.pf)){const pv=$('#pf_prev'),b=val('profile');if(pv&&b)pv.innerHTML=invoicePreview(b)}
  if(PFERR[t.dataset.pf]){const m=V[t.dataset.pf]?V[t.dataset.pf](t.value):'';if(!m){delete PFERR[t.dataset.pf];const fe=$('#fe_'+t.dataset.pf);if(fe)fe.textContent=''}}paintDirty()}
 else if(t.id==='pf_invoiceColorPick'){DR.invoiceColorHex=t.value.toUpperCase();CT=true;paintDirty();syncTheme()}});
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset)return;
 if(t.dataset.pf&&t.tagName==='SELECT'&&DR){DR[t.dataset.pf]=t.value;paintDirty()}
 else if(t.dataset.pfb&&DR){DR[t.dataset.pfb]=t.checked;paintDirty();const b=val('profile'),pv=$('#pf_prev');if(pv&&b)pv.innerHTML=invoicePreview(b)}
 else if(t.dataset.file)onFile(t.dataset.file,t);
 else if(t.hasAttribute&&t.hasAttribute('data-st-auto'))backupAuto(t.checked,t)});
/* leaving with unsaved profile edits */
addEventListener('beforeunload',e=>{if(onSettings()&&/profile/.test(location.hash)&&dirty()){e.preventDefault();e.returnValue=''}});

window.JoynSettings={render,isSettingsPath:p=>/^\/(settings|team)(\/|$)/.test(p)};
})();