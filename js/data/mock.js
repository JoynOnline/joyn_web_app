/* ============================================================================
   JOYN — TEMPORARY MOCK DATA LAYER  (frontend phase only)
   - The ONLY place with sample business data. Nothing here is real or sent anywhere.
   - Seeded through the same service functions the UI uses (JoynApp.S.*), so stock,
     balances, GST and reports are consistent with the screens.
   - Enabled by MOCK_DATA:true in js/config.js. Stored only in this browser (localStorage).
   - Phase 2: delete this file, set MOCK_DATA:false, and replace JoynApp.Store with API calls
     (see docs/HANDOVER.md).
   ========================================================================== */
window.JOYN_MOCK={seed(A){
 const db=A.db,S=A.S,P=A.P,uid=A.uid,day=n=>new Date(Date.now()-n*864e5).toISOString().slice(0,10),ts=(n,h=11)=>Date.now()-n*864e5-(12-h)*36e5;
 db.cats=['Grocery','Snacks','Personal Care','Household','Stationery','Electrical'];db.locs=['Shelf A','Shelf B','Back store'];
 db.biz={businessName:'Sharma General Store',ownerName:'Rakesh Sharma',gstNumber:'07ABCDE1234F1Z5',businessType:'Retailer',businessCategory:'Grocery & FMCG',phone1:'+919876500000',phone2:'',email:'store@example.com',website:'',address:'12, Main Market, Karol Bagh',city:'New Delhi',state:'Delhi',pincode:'110005',country:'India',description:'Neighbourhood grocery and daily-needs store.',booksStartDate:day(120),showGstOnCard:1,showBusinessTypeOnCard:1,showCategoryOnCard:0};
 const IT=[['Aashirvaad Atta 5kg','ATA5','Grocery','1101','pcs',265,228,5,10,40,'Shelf A'],['Basmati Rice 1kg','RIC1','Grocery','1006','kg',120,98,5,20,80,'Shelf A'],['Toor Dal 1kg','DAL1','Grocery','0713','kg',165,140,5,15,60,'Shelf A'],['Sunflower Oil 1L','OIL1','Grocery','1512','l',150,128,5,20,70,'Shelf B'],['Tata Salt 1kg','SLT1','Grocery','2501','pcs',28,22,0,30,120,'Shelf B'],['Sugar 1kg','SUG1','Grocery','1701','kg',48,41,5,30,100,'Shelf B'],['Parle-G Biscuit','BIS1','Snacks','1905','pcs',10,8,18,50,200,'Shelf A'],['Maggi Noodles 4-pack','NOD4','Snacks','1902','pcs',56,47,12,25,90,'Shelf A'],['Amul Butter 500g','BUT5','Grocery','0405','pcs',285,262,12,10,30,'Shelf B'],['Surf Excel 1kg','SRF1','Household','3402','pcs',230,198,18,12,35,'Back store'],['Dettol Soap','DTS1','Personal Care','3401','pcs',48,38,18,20,80,'Back store'],['Colgate Toothpaste','CGT1','Personal Care','3306','pcs',95,78,18,15,50,'Back store'],['Notebook A4','NBK4','Stationery','4820','pcs',60,44,12,20,70,'Shelf B'],['LED Bulb 9W','LED9','Electrical','8539','pcs',120,85,12,10,8,'Back store']];
 IT.forEach((r,i)=>{const it={id:'i'+(i+1),name:r[0],sku:r[1],barcode:'890'+String(1000000+i*7919).slice(0,7)+String(i).padStart(2,'0'),cat:r[2],hsn:r[3],unit:r[4],sell:P(r[5]),buy:P(r[6]),tax:r[7],min:r[8],loc:r[10],desc:''};db.items.push(it);db.moves.push({id:uid(),item:it.id,q:r[9],reason:'Opening stock',ref:'',date:day(120)})});
 const PA=[['Ramesh Traders','customer','9810011111','Delhi',0,'toReceive','high'],['Anita Sharma','customer','9810022222','Gurugram',0,'toReceive','medium'],['Kiran Provision Store','customer','9810033333','Noida',1500,'toReceive','medium'],['Hotel Annapurna','customer','9810044444','New Delhi',0,'toReceive','high'],['Gupta Wholesale Mart','supplier','9899011111','Delhi',2000,'toPay','high'],['Metro Distributors','supplier','9899022222','Faridabad',0,'toPay','medium'],['Singh Agencies','supplier','9899033333','Delhi',0,'toPay','low'],['HUL Distributor','supplier','9899044444','Ghaziabad',0,'toPay','medium']];
 PA.forEach((r,i)=>db.parties.push({id:'p'+(i+1),name:r[0],type:r[1],phone:r[2],email:r[0].split(' ')[0].toLowerCase()+'@example.com',addr:'Shop '+(i+3)+', '+r[3],city:r[3],prio:r[6],balType:r[5],open:P(r[4]),credit:r[1]==='customer'?P(50000):0,created:day(120)}));
 const L=(id,q,d=0)=>{const i=S.item(id);return{itemId:id,name:i.name,unit:i.unit,qty:q,price:i.sell,cost:i.buy,disc:d,tax:i.tax,hsn:i.hsn}},LB=(id,q)=>{const i=S.item(id);return{itemId:id,name:i.name,unit:i.unit,qty:q,price:i.buy,cost:i.buy,disc:0,tax:i.tax,hsn:i.hsn}};
 const mk=(kind,off,pid,lines,{paid=0,mode='credit',mth='UPI',mode2='excl',disc=0,one=''}={})=>{const p=S.party(pid),no=S.nextNo(kind),date=day(off),inv={kind,no,date,due:day(off-15),partyId:one?'':pid,oneTime:one,partyName:one||p.name,phone:p?.phone||'',mode,lines,invDisc:P(disc),paid0:0,taxMode:mode2,state:'Delhi',desc:'',tc:'Goods once sold will not be taken back.'};const r=S.saveInvoice(inv,paid===99999?S.calc(lines,P(disc),mode2).total:P(paid),mth);if(typeof r==='string')console.warn('mock seed:',r);else r.rec.created=ts(off)};
 mk('purchase',60,'p5',[LB('i1',30),LB('i2',40),LB('i3',30),LB('i4',30)],{paid:15000,mth:'Bank'});
 mk('purchase',45,'p8',[LB('i10',20),LB('i11',40),LB('i12',30)],{paid:5000,mth:'Bank'});
 mk('purchase',30,'p6',[LB('i7',100),LB('i8',50),LB('i9',15)],{paid:6000,mth:'Cash'});
 mk('purchase',12,'p7',[LB('i13',40),LB('i14',10)],{paid:0});
 mk('sale',44,'p1',[L('i1',6),L('i2',10),L('i4',6)],{paid:1500});
 mk('sale',40,'p4',[L('i2',20),L('i3',12),L('i6',15)],{paid:2000,mth:'Bank'});
 mk('sale',35,'p2',[L('i8',6),L('i7',12),L('i11',4)],{mode:'cash',paid:99999,mth:'Cash',one:''});
 mk('sale',31,'p3',[L('i5',20),L('i6',10),L('i4',4)],{paid:500});
 mk('sale',26,'p1',[L('i10',4),L('i12',6),L('i11',8)],{paid:1000,mode2:'incl'});
 mk('sale',22,'p4',[L('i1',8),L('i3',10),L('i9',3)],{paid:3000,disc:50});
 mk('sale',17,'p2',[L('i13',10),L('i14',3)],{paid:0});
 mk('sale',13,'p3',[L('i2',12),L('i5',15),L('i6',12)],{paid:1200,mth:'Cash'});
 mk('sale',9,'p1',[L('i8',8),L('i7',20,5),L('i10',2)],{paid:0});
 mk('sale',6,'p4',[L('i4',8),L('i1',6),L('i2',10)],{paid:2500,mth:'Bank'});
 mk('sale',3,'p2',[L('i12',3),L('i11',5)],{mode:'cash',paid:99999,mth:'UPI'});
 mk('sale',2,'p3',[L('i14',2),L('i13',6)],{paid:200});
 mk('sale',1,'p4',[L('i3',10),L('i6',10),L('i9',2)],{paid:0});
 mk('sale',0,'p1',[L('i7',15),L('i8',4)],{paid:0,one:''});
 db.payments.push({id:uid(),receiptNo:1,dir:'out',amt:P(3000),disc:0,date:day(10),method:'Bank',party:'p5',ref:'',note:'Settlement'},{id:uid(),receiptNo:2,dir:'in',amt:P(2500),disc:0,date:day(8),method:'UPI',party:'p1',ref:'',note:'Part settlement'},{id:uid(),receiptNo:3,dir:'in',amt:P(1480),disc:P(20),date:day(4),method:'Cash',party:'p3',ref:'',note:'Opening dues, 20 discount allowed'});
 db.roles=[{id:'r1',name:'Admin',acc:{sales:1,purchase:1,inventory:1,reports:1,admin:1,partyDetails:1}},{id:'r2',name:'Sales Executive',acc:{sales:1,purchase:0,inventory:0,reports:0,admin:0,partyDetails:1}},{id:'r3',name:'Store Manager',acc:{sales:0,purchase:1,inventory:1,reports:1,admin:0,partyDetails:0}}];
 db.team=[{id:'t1',name:'Priya Nair',phone:'+919811100001',email:'priya@example.com',roleId:'r2',active:1,last:ts(0,9)},{id:'t2',name:'Arjun Mehta',phone:'+919811100002',email:'arjun@example.com',roleId:'r3',active:1,last:ts(1,18)},{id:'t3',name:'Neha Kapoor',phone:'+919811100003',email:'',roleId:'r2',active:0,last:ts(20,15)}];
 const AC=(by,t,text,n,h)=>db.activity.push({id:uid(),by,t,text,at:ts(n,h)});db.activity=db.activity||[];
 AC('Priya Nair','sale','Sale created for Hotel Annapurna',1,17);AC('Priya Nair','party','Party Kiran Provision Store updated',3,12);AC('Arjun Mehta','purchase','Purchase from Singh Agencies created',12,15);AC('Arjun Mehta','item','Stock adjusted: Notebook A4',5,10);AC('Priya Nair','payment','Payment IN recorded',4,16);AC('Neha Kapoor','sale','Sale created for Anita Sharma',20,14);
 db.labels=[{id:uid(),name:'Shelf price labels',type:'qr',showName:1,showPrice:1,bg:'#ffffff',size:'md',rows:[{itemId:'i1',copies:2},{itemId:'i4',copies:2},{itemId:'i9',copies:1}]}];
 S.log('system','Demo data loaded');
}};
