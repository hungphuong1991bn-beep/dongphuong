// KIỂM THỬ "QUẢN LÝ DỮ LIỆU CHẤM CÔNG THEO THÁNG" (v2.9.2) — mã THẬT chạy trong vm, Firebase giả lập có:
//  • PATCH nhiều đường dẫn (nguyên tử), khoá số → mảng, mất mạng, lỗi 500 ở lệnh xoá, nhiều thiết bị;
//  • mật khẩu băm SHA-256 thật (password.js), ExcelJS thật cho bản sao lưu.
// Chạy: node tests/static/attendance-purge.test.js     (cần: cd tests && npm i exceljs)
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.join(__dirname,'../..'); const rd=f=>fs.readFileSync(path.join(root,f),'utf8');
let n=0; const ok=m=>console.log('✓',m,++n); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function fnSrc(src,name){ const s=src.indexOf('function '+name+'('); if(s<0) throw new Error('không thấy '+name);
  let d=0,i=src.indexOf('{',s); for(let j=i;j<src.length;j++){ if(src[j]==='{')d++; else if(src[j]==='}'){ d--; if(!d) return src.slice(s,j+1); } } }
const viewSrc=rd('src/modules/attendance/attendance-view.js'), expSrc=rd('src/modules/attendance/attendance-export.js');
const FORMULA=['parseCongValue','computeCongTotalStr'].map(f=>fnSrc(viewSrc,f)).join('\n');
const EXPORT_FN=['attSheetName','attAddSheet'].map(f=>fnSrc(expSrc,f)).join('\n');
const clone=o=>JSON.parse(JSON.stringify(o));

// ── Firebase giả lập ──
class FakeFB{
  constructor(root){ this.root=root||{}; this.online=true; this.failPatch=false; this.log=[]; this.pushN=0; }
  _parts(p){ return p.split('?')[0].replace(/\.json$/,'').split('/').filter(Boolean); }
  _get(parts){ let node=this.root; for(const k of parts){ if(node==null||typeof node!=='object') return null; node=node[k]; } return node===undefined?null:node; }
  _prune(node){ if(node&&typeof node==='object'){ for(const k of Object.keys(node)){ node[k]=this._prune(node[k]); if(node[k]===null) delete node[k]; } return Object.keys(node).length?node:null; } return node; }
  _arrayify(v){ if(v&&typeof v==='object'){ const ks=Object.keys(v); const o={}; ks.forEach(k=>o[k]=this._arrayify(v[k]));
      if(ks.length&&ks.every(k=>/^\d+$/.test(k))){ const max=Math.max(...ks.map(Number)); if(max<ks.length*2){ const a=[]; for(let i=0;i<=max;i++) a.push(o[i]===undefined?null:o[i]); return a; } } return o; } return v; }
  _gate(){ if(!this.online) throw new TypeError('Failed to fetch'); }
  async read(p){ this._gate(); return JSON.parse(JSON.stringify(this._arrayify(this._get(this._parts(p))))); }
  shallow(p){ this._gate(); const v=this._get(this._parts(p)); return v&&typeof v==='object'?Object.fromEntries(Object.keys(v).map(k=>[k,true])):null; }
  async write(p,data,method){ this._gate(); const parts=this._parts(p); this.log.push(method+' '+p);
    data=data===undefined?null:JSON.parse(JSON.stringify(data));
    if(method==='POST'){ const id='-P'+(++this.pushN); this._set(parts.concat(id),data); return {name:id}; }
    if(method==='PATCH'){
      if(this.failPatch && p==='/data') throw new Error('HTTP 500');
      // Firebase: khoá có "/" trong PATCH = cập nhật nhiều đường dẫn, NGUYÊN TỬ (tính trước, áp dụng một lượt)
      const snap=clone(this.root); try{ Object.keys(data||{}).forEach(k=>this._set(parts.concat(k.split('/').filter(Boolean)),data[k])); }catch(e){ this.root=snap; throw e; }
      return data; }
    this._set(parts,data); return data; }
  _set(parts,val){ if(!parts.length){ this.root=val||{}; return; } let node=this.root; for(let i=0;i<parts.length-1;i++){ if(node[parts[i]]==null||typeof node[parts[i]]!=='object') node[parts[i]]={}; node=node[parts[i]]; } node[parts[parts.length-1]]=val; this.root=this._prune(this.root)||{}; }
}

// ── 1 "thiết bị" = 1 vm context ──
function device(fb,opt={}){
  const store=opt.store||new Map(); const toasts=[], logs=[];
  const dev={net:true,dirty:[],today:opt.today||'2026-12-04'};
  const guard=()=>{ if(dev.net===false) throw new TypeError('Failed to fetch'); };
  const ctx={console,Date,Object,Math,JSON,parseInt,parseFloat,String,Number,Array,Set,Promise,isNaN,TextEncoder,Blob,URL,crypto:require('crypto').webcrypto,
    localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
    navigator:{onLine:true}, window:{addEventListener(){}}, document:{addEventListener(){},querySelector:()=>null,getElementById:()=>null},
    setTimeout:()=>0, clearTimeout(){},                       // định thời nền bị chặn: kiểm thử tự gọi attFlush() khi cần
    DB:{attendance:{},attMeta:{},workers:[],nghiPhep:[]}, currentUser:opt.user||{id:'u2',name:'NV',role:'staff'}, currentTab:'dashboard',
    showToast:(m,e)=>toasts.push(m), log:(a,d)=>logs.push(a+': '+d), lsSave(){ store.set('DBCACHE',JSON.stringify(ctx.DB)); },
    fbOk:()=>true, fbUrl:()=>'https://fb', fbAppendAuth:async u=>u,
    fbRead:async p=>{ guard(); return fb.read(p); }, fbWrite:async(p,d,m)=>{ guard(); return fb.write(p,d,m||'PUT'); },
    fetch:async url=>{ guard(); const m=url.match(/^https:\/\/fb(.*)\.json\?shallow=true$/); const v=fb.shallow(m[1]); return {ok:true,json:async()=>v}; },
    setSyncDot(){}, scheduleUIRefresh(){}, guardViewer(){ return ctx.isViewer(); }, clearDirty(){}, endSave(){},
    getDirtyFields:()=>dev.dirty, todayStr:()=>dev.today, vnDateTimeShort:t=>String(t), attEsc:s=>String(s), renderChamCong(){},
    attExcelReady:async()=>true, attDownloadWb:async()=>{}, _pendingSaves:0 };
  vm.createContext(ctx); const run=c=>vm.runInContext(c,ctx);
  run(rd('src/core/permissions.js')); run(rd('src/modules/auth/password.js')); run(FORMULA); run(EXPORT_FN);
  run(rd('src/modules/attendance/attendance-core.js')); run(rd('src/modules/attendance/attendance-service.js'));
  run(rd('src/modules/attendance/attendance-purge-core.js')); run(rd('src/modules/attendance/attendance-purge.js'));
  return {ctx,run,store,toasts,logs,dev};
}
const mkWorkers=()=>[{id:'w1',maNV:'N01',name:'An',trangThai:'Đang làm',boPhan:'Lò',chucVu:'Thợ'},{id:'w2',maNV:'N02',name:'Bình',trangThai:'Đang làm',boPhan:'Kéo',chucVu:'Thợ'}];

(async()=>{
const adminF={}, staffF={};
{ const d=device(new FakeFB()); const a=await d.run(`makePasswordFields('Admin@123')`); Object.assign(adminF,a); Object.assign(staffF,await d.run(`makePasswordFields('nv123')`)); }
const seed=()=>({
  data:{
    users:[{id:'u1',username:'admin',name:'Quản trị',role:'admin',passwordHash:adminF.passwordHash,salt:adminF.salt},{id:'u2',username:'nv',name:'NV',role:'staff',passwordHash:staffF.passwordHash,salt:staffF.salt}],
    workers:mkWorkers(), orders:{o1:{id:'o1',customer:'KH'}}, lichLamViec:[{id:'l1',rows:[{name:'An',time:'ca1'}]}], shiftAssign:{'2026-09-03':{w1:'ca1'}}, otReg:{'2026-09-03':{w1:2}},
    attendance:{
      '2026-08':{w1:{1:'1',2:'1'},w2:{1:'0.5'}},
      '2026-09':{w1:{1:'1',2:'1.2',3:'0'},w2:{1:'1'}},
      '2026-10':{w1:{1:'1',2:'1',3:'1'},w2:{1:'1'}},
      '2026-12':{w1:{1:'1'},w2:{1:'1'}}
    },
    attMeta:{holidays:{'2026-09-02':'Quốc khánh'},pw:{h:'hh',s:'ss'},months:{'2026-08':{lock:{by:'Quản trị',at:111}},'2026-09':{notes:{w1:'ghi chú T9'}},'2026-10':{notes:{w2:'giữ nguyên'}}}}
  },
  attAudit:{'2026-09':{a1:{ty:'cell',wid:'w1',d:1,o:'',n:'1'}}}
});
const mk=(fb,user,o={})=>{ const d=device(fb,Object.assign({user},o)); d.run(`DB.workers=${JSON.stringify(mkWorkers())}; DB.nghiPhep=[]`);
  d.ctx.DB.attendance=vm.runInContext(`attNormalize(${JSON.stringify(fb.root.data.attendance)})`,d.ctx); d.ctx.DB.attMeta=clone(fb.root.data.attMeta||{}); return d; };
const ADMIN={id:'u1',name:'Quản trị',username:'admin',role:'admin'}, STAFF={id:'u2',name:'NV',username:'nv',role:'staff'};
const PW='Admin@123';
const run=(d,ym,opt)=>d.run(`attPurgeRun(${JSON.stringify(ym)},${JSON.stringify(opt)})`);
const good=(ym,extra)=>Object.assign({typed:'XOA '+ym,password:PW},extra||{});

// ═════════ 1. Logic thuần ═════════
{ const d=device(new FakeFB());
  const E=(ym,t)=>d.run(`attPurgeEligibility(${JSON.stringify(ym)},${JSON.stringify(t)})`);
  assert.strictEqual(E('2026-11','2026-12').ok,true); assert.strictEqual(E('2025-01','2026-12').ok,true);
  assert.strictEqual(E('2026-12','2026-12').reason,'current'); assert.strictEqual(E('2027-01','2026-12').reason,'future');
  ['abc','2026-13','2026-9','2026-09/x','','2026-00'].forEach(b=>assert.strictEqual(E(b,'2026-12').reason,'badym',b));
  assert.strictEqual(E('2026-01','2026-1').reason,'badym');
  assert.strictEqual(E('2026-12','2027-01').ok,true,'qua năm: 12/2026 đã kết thúc khi sang 01/2027');
  ok('Chỉ tháng đã kết thúc được xoá: tháng hiện tại/tương lai/định dạng lạ đều bị chặn (kể cả qua năm)');
  const st=d.run(`attPurgeMonthStats({w1:{1:'1',2:'',3:'0'},w2:{},w3:null,w4:{1:'1.2'}},{w1:'a',w2:''})`);
  assert.strictEqual(st.workers,2); assert.strictEqual(st.records,3); assert.strictEqual(st.notes,1); assert(st.bytes>0);
  assert.strictEqual(d.run(`attPurgeBytes({a:'é'})`),Buffer.byteLength(JSON.stringify({a:'é'})),'đếm byte UTF-8');
  ok('Thống kê tháng: đếm nhân viên có công, bản ghi (ô không rỗng), ghi chú, dung lượng UTF-8');
  const plan=d.run(`attPurgePlan('2026-09',{records:4,workers:2,notes:1,bytes:99},{id:'u1',name:'Q'},5)`);
  assert.deepStrictEqual(plan.touches.sort(),['attMeta/months/2026-09/notes','attMeta/purged/2026-09','attendance/2026-09'].sort());
  assert.strictEqual(plan.patch['attendance/2026-09'],null); assert.strictEqual(plan.patch['attMeta/months/2026-09/notes'],null); assert.strictEqual(plan.base,'/data'); assert(d.run(`attPurgePlanIsScoped(${JSON.stringify(plan)})`));
  assert.throws(()=>d.run(`attPurgePlan('2026-09/../orders',{records:0,workers:0,notes:0,bytes:0},{},1)`),/không hợp lệ/); assert.throws(()=>d.run(`attPurgePlan('..',{},{},1)`));
  assert(!d.run(`attPurgePlanIsScoped({ym:'2026-09',touches:['attendance/2026-09','orders','attMeta/purged/2026-09']})`));
  ok('Lệnh xoá chỉ gồm đúng 3 đường dẫn của tháng chọn; tháng giả mạo đường dẫn bị từ chối; lệnh vượt phạm vi bị chặn');
  const V=(b,a)=>d.run(`attPurgeVerifyAfter('2026-09',${JSON.stringify(b)},${JSON.stringify(a)})`);
  assert(V(['2026-08','2026-09'],['2026-08']).ok); assert(!V(['2026-08','2026-09'],['2026-08','2026-09']).ok); assert(!V(['2026-08','2026-09'],[]).ok);
  assert.deepStrictEqual(clone(V(['2026-08','2026-09'],['2026-08','2026-11']).addedMonths),['2026-11']);
  ok('Kiểm tra sau xoá: tháng đã mất, tháng khác không được mất (tháng mới do máy khác chấm thì bình thường)'); }

// ═════════ 2. Danh sách tháng ═════════
{ const fb=new FakeFB(seed()); const d=mk(fb,ADMIN);
  const L=d.run(`attPurgeListMonths(DB.attendance,DB.attMeta,'2026-12',[])`);
  assert.deepStrictEqual(clone(L).map(r=>r.ym),['2026-12','2026-10','2026-09','2026-08']);
  const r9=L.find(r=>r.ym==='2026-09'); assert.strictEqual(r9.workers,2); assert.strictEqual(r9.records,4); assert.strictEqual(r9.notes,1); assert(r9.canDelete); assert(L.find(r=>r.ym==='2026-08').locked);
  const r12=L.find(r=>r.ym==='2026-12'); assert(!r12.canDelete); assert.strictEqual(r12.blockReason,'current'); assert(L.find(r=>r.ym==='2026-08').canDelete);
  ok('Danh sách tháng: mới nhất trước; số nhân viên / bản ghi / ghi chú / dung lượng đúng; tháng hiện tại không xoá được; hiện cờ "đã chốt"'); }

// ═════════ 3. Chặn quyền + điều kiện — server KHÔNG bị đổi byte nào ═════════
{ const fb=new FakeFB(seed()); const before=JSON.stringify(fb.root);
  const same=m=>assert.strictEqual(JSON.stringify(fb.root),before,'server bị đổi: '+m);
  let r=await run(mk(fb,STAFF),'2026-09',good('2026-09')); assert.strictEqual(r.reason,'noperm'); same('staff');
  const viewer=mk(fb,{id:'u3',name:'V',role:'viewer'}); r=await run(viewer,'2026-09',good('2026-09')); assert.strictEqual(r.reason,'noperm'); same('viewer');
  const sol=mk(fb,{id:'u4',name:'S',role:'solieu'}); r=await run(sol,'2026-09',good('2026-09')); assert.strictEqual(r.reason,'noperm'); same('solieu');
  ok('Nhân viên / tài khoản Xem / tài khoản Chỉ nhập số liệu gọi thẳng hàm xoá → bị chặn, dữ liệu server nguyên vẹn');
  const A=mk(fb,ADMIN);
  fb.root.data.users[0].role='staff'; const b2=JSON.stringify(fb.root);   // Admin bị hạ quyền trên server nhưng máy này còn phiên cũ (role=admin cục bộ)
  r=await run(A,'2026-09',good('2026-09')); assert.strictEqual(r.reason,'server-noperm'); assert.strictEqual(JSON.stringify(fb.root),b2);
  fb.root.data.users[0].role='admin';
  ok('Phiên Admin cũ trên máy nhưng server đã hạ quyền → máy chủ không xác nhận Admin → không xoá');
  r=await run(A,'2026-09',{typed:'XOA 2026-09',password:'sai-mat-khau'}); assert.strictEqual(r.reason,'badpw'); same('sai mật khẩu');
  r=await run(A,'2026-09',{typed:'XOA 2026-09',password:''}); assert.strictEqual(r.reason,'nopw'); same('thiếu mật khẩu');
  r=await run(A,'2026-09',{typed:'XOA 2026-08',password:PW}); assert.strictEqual(r.reason,'badtext'); same('sai chuỗi');
  r=await run(A,'2026-09',{typed:'',password:PW}); assert.strictEqual(r.reason,'badtext'); same('chuỗi rỗng');
  ok('Sai mật khẩu / thiếu mật khẩu / sai chuỗi xác nhận → không xoá');
  for(const [ym,why] of [['2026-12','elig:current'],['2027-01','elig:future'],['2026-9','elig:badym'],['..','elig:badym']]){ r=await run(A,ym,good(ym)); assert.strictEqual(r.reason,why,ym); same(ym); }
  ok('Tháng hiện tại, tháng tương lai, tháng sai định dạng → bị chặn ngay trong hàm xoá (không chỉ ở giao diện)');
  A.ctx._pendingSaves=1; r=await run(A,'2026-09',good('2026-09')); assert.strictEqual(r.reason,'busy'); same('đang ghi'); A.ctx._pendingSaves=0;
  A.dev.dirty=['orders']; r=await run(A,'2026-09',good('2026-09')); assert.strictEqual(r.reason,'busy'); same('dirty'); A.dev.dirty=[];
  A.ctx.navigator.onLine=false; r=await run(A,'2026-09',good('2026-09')); assert.strictEqual(r.reason,'offline'); same('offline'); A.ctx.navigator.onLine=true;
  A.dev.net=false; r=await run(A,'2026-09',good('2026-09')); assert.strictEqual(r.reason,'offline'); same('mất mạng'); A.dev.net=true;
  ok('Đang đồng bộ / còn dữ liệu chờ đồng bộ / mất mạng → không xoá');
  A.run(`attSetCell('2026-12','w1',9,'1')`); assert(A.run(`attPendingCount()`)>0);
  A.dev.net=false; r=await run(A,'2026-09',good('2026-09')); assert(['busy','offline'].includes(r.reason)); same('hàng đợi chấm công'); A.dev.net=true;
  ok('Còn thay đổi chấm công chưa gửi (hàng đợi) → không xoá khi chưa đẩy được lên server');
  await A.run(`attFlush()`); const before2=JSON.stringify(fb.root);   // hàng đợi hợp lệ đã được đẩy xong → lấy mốc mới
  r=await run(A,'2026-09',good('2026-09',{expect:{records:999,workers:2}})); assert.strictEqual(r.reason,'changed'); assert.strictEqual(JSON.stringify(fb.root),before2,'lệch số liệu: server bị đổi');
  ok('Số liệu trên server khác số Admin đã xác nhận (có người vừa nhập) → huỷ, không xoá'); }

// ═════════ 4. Lỗi giữa chừng → không xoá một phần ═════════
{ const fb=new FakeFB(seed()); const before=JSON.stringify(fb.root); const A=mk(fb,ADMIN);
  fb.failPatch=true; const r=await run(A,'2026-09',good('2026-09')); fb.failPatch=false;
  assert.strictEqual(r.reason,'network'); assert.strictEqual(JSON.stringify(fb.root),before,'lệnh xoá lỗi nhưng server đã đổi'); assert(A.ctx.DB.attendance['2026-09'],'bộ nhớ cục bộ phải còn nguyên khi chưa xoá được');
  assert.strictEqual(A.ctx.DB.attMeta.purged,undefined); ok('Lệnh xoá bị lỗi 500 → server và bộ nhớ cục bộ KHÔNG đổi, không có dấu "đã xoá" giả'); }

// ═════════ 5. Xoá thành công đúng phạm vi ═════════
const fb=new FakeFB(seed()); const orig=clone(fb.root);
const A=mk(fb,ADMIN); const B=mk(fb,STAFF); const Cd=mk(fb,STAFF);
// B: máy nhân viên offline đã có thao tác chưa gửi trong tháng sắp bị xoá
B.dev.net=false; B.ctx.navigator.onLine=false; assert(B.run(`attSetCell('2026-09','w1',5,'1')`).changed); assert.strictEqual(B.run(`attPendingCount()`),1);
await sleep(8);
{ const res=await run(A,'2026-09',{typed:'xoa 2026-09',password:PW,expect:{records:4,workers:2}});
  assert.strictEqual(res.ok,true,JSON.stringify(res)); assert.strictEqual(res.stats.records,4); assert.strictEqual(res.stats.workers,2); assert.strictEqual(res.stats.notes,1); assert(res.verify.ok);
  const d=fb.root.data;
  assert.strictEqual(d.attendance['2026-09'],undefined,'tháng chọn phải biến mất');
  ['2026-08','2026-10','2026-12'].forEach(m=>assert.deepStrictEqual(d.attendance[m],orig.data.attendance[m],'tháng '+m+' bị ảnh hưởng'));
  ['users','workers','orders','lichLamViec','shiftAssign','otReg'].forEach(k=>assert.deepStrictEqual(d[k],orig.data[k],k+' bị ảnh hưởng'));
  assert.deepStrictEqual(d.attMeta.holidays,orig.data.attMeta.holidays); assert.deepStrictEqual(d.attMeta.pw,orig.data.attMeta.pw);
  assert.deepStrictEqual(d.attMeta.months['2026-10'],orig.data.attMeta.months['2026-10'],'ghi chú/khoá tháng khác bị ảnh hưởng');
  assert.strictEqual(d.attMeta.months['2026-09'],undefined,'ghi chú tháng đã xoá'); assert.deepStrictEqual(d.attMeta.months['2026-08'],orig.data.attMeta.months['2026-08'],'dấu chốt kỳ tháng khác bị ảnh hưởng');
  const mk9=d.attMeta.purged['2026-09']; assert.strictEqual(mk9.by,'Quản trị'); assert.strictEqual(mk9.uid,'u1'); assert.strictEqual(mk9.records,4); assert.strictEqual(mk9.workers,2); assert(mk9.at>0&&mk9.bytes>0);
  assert.deepStrictEqual(fb.root.attAudit['2026-09'].a1,orig.attAudit['2026-09'].a1,'lịch sử sửa cũ phải được giữ');
  ok('XOÁ ĐÚNG THÁNG: tháng chọn mất; 3 tháng khác, nhân viên, tài khoản, lịch làm việc, ca, tăng ca, ngày lễ, mật khẩu chấm công, đơn hàng đều KHÔNG đổi');
  assert.strictEqual(A.ctx.DB.attendance['2026-09'],undefined); assert.deepStrictEqual(Object.keys(A.ctx.DB.attendance).sort().slice(),['2026-08','2026-10','2026-12']);
  assert.strictEqual(A.run(`attPurgedInfo(DB.attMeta,'2026-09').records`),4); assert(A.logs.some(l=>/Admin xoá dữ liệu chấm công tháng 09\/2026: 4 bản ghi · 2 nhân viên/.test(l)));
  assert.strictEqual(A.run(`_attAuditQ.filter(q=>q.ym==='2026-09'&&q.rec.ty==='purge').length`),1);
  assert.strictEqual(A.run(`attPurgeListMonths(DB.attendance,DB.attMeta,'2026-12',[]).map(r=>r.ym).join()`),'2026-12,2026-10,2026-08');
  assert.strictEqual(A.run(`attPurgeHistory(DB.attMeta).length`),1);
  ok('Sau xoá: bộ nhớ máy Admin, danh sách tháng, lịch sử xoá, Nhật ký thao tác và nhật ký chấm công của tháng được cập nhật (người · thời gian · tháng · số bản ghi)');
  await A.run(`attFlush()`); assert(Object.keys(fb.root.attAudit['2026-09']).length===2,'bản ghi nhật ký "purge" phải lên /attAudit/2026-09');
  const rec=Object.values(fb.root.attAudit['2026-09']).find(x=>x.ty==='purge'); assert.strictEqual(rec.by,'Quản trị'); assert.strictEqual(rec.c,4);
  ok('Nhật ký bền /attAudit/2026-09 có bản ghi xoá (người, thời gian, số bản ghi)');
  const again=await run(A,'2026-09',good('2026-09')); assert.strictEqual(again.reason,'nodata'); ok('Xoá lại tháng đã xoá → báo không còn dữ liệu, không làm gì'); }

// ═════════ 6. Máy khác / máy offline KHÔNG làm dữ liệu sống lại ═════════
{ B.dev.net=true; B.ctx.navigator.onLine=true;
  assert(B.ctx.DB.attendance['2026-09'],'máy B (offline) vẫn giữ tháng cũ trong bộ nhớ');
  const r=await B.run(`attFlush()`); assert.strictEqual(r.ok,true,JSON.stringify(r));
  assert.strictEqual(fb.root.data.attendance['2026-09'],undefined,'ô nhập offline TRƯỚC khi xoá đã làm sống lại tháng đã xoá!');
  assert.strictEqual(B.run(`attPendingCount()`),0); assert.strictEqual((B.ctx.DB.attendance['2026-09']||{}).w1&&B.ctx.DB.attendance['2026-09'].w1[5],undefined);
  ok('Máy offline có ô chưa gửi từ TRƯỚC khi xoá: khi online lại, ô đó bị bỏ — tháng đã xoá KHÔNG sống lại');
  await sleep(8); assert(B.run(`attSetCell('2026-09','w2',7,'1')`).changed); const r2=await B.run(`attFlush()`); assert.strictEqual(r2.ok,true);
  assert.strictEqual(fb.root.data.attendance['2026-09'].w2[7],'1'); assert.strictEqual(Object.keys(fb.root.data.attendance['2026-09']).length,1); assert(fb.root.data.attMeta.purged['2026-09']);
  ok('Nhập lại CỐ Ý sau thời điểm xoá thì được ghi (chỉ đúng ô mới); dấu "đã xoá" vẫn giữ để chặn dữ liệu cũ');
  // đường "dirty" cũ: mergeAndSaveAttendance bổ sung ô cục bộ chưa có trên server — không được bổ sung tháng đã xoá
  const fb2=new FakeFB(seed()); const A2=mk(fb2,ADMIN); await run(A2,'2026-08',good('2026-08')); assert.strictEqual(fb2.root.data.attendance['2026-08'],undefined);
  const stale=mk(fb,STAFF); stale.ctx.DB.attendance['2026-08']={w1:{9:'1'}}; stale.ctx.DB.attMeta={};  // máy cũ: cache còn tháng 08, chưa biết đã xoá
  const stale2=mk(fb2,STAFF); stale2.ctx.DB.attendance['2026-08']={w1:{9:'1'}}; stale2.ctx.DB.attMeta={};
  await stale2.run(`mergeAndSaveAttendance()`); assert.strictEqual(fb2.root.data.attendance['2026-08'],undefined,'mergeAndSaveAttendance làm sống lại tháng đã xoá');
  stale2.ctx.DB.attendance['2026-10']={w1:{9:'1'}}; await stale2.run(`mergeAndSaveAttendance()`); assert.strictEqual(fb2.root.data.attendance['2026-10'].w1[9],'1','tháng chưa xoá vẫn bổ sung bình thường');
  ok('Đường bổ sung dữ liệu cũ (dirty) dùng dấu từ SERVER: tháng đã xoá không sống lại, tháng khác vẫn bổ sung bình thường');
  const snap=await fb.read('/data'); const Dd=mk(fb,STAFF); Dd.ctx.DB.attendance['2026-09']={w1:{1:'1'}};
  Dd.ctx.DB.attMeta={}; Dd.run(`attOnSnapshot(${JSON.stringify({attendance:snap.attendance,attMeta:snap.attMeta})})`); assert(!(Dd.ctx.DB.attendance['2026-09']&&Dd.ctx.DB.attendance['2026-09'].w1),'tải lại: máy phải bỏ tháng đã xoá');
  ok('Máy khác tải lại dữ liệu server: tháng đã xoá biến mất khỏi bộ nhớ');
  const Ev=mk(fb2,STAFF); Ev.ctx.DB.attendance['2026-08']={w1:{1:'1',2:'1'},w2:{1:'0.5'}}; Ev.ctx.DB.attMeta={};
  Ev.run(`attOnRealtime('/data/attendance/2026-08',null)`); Ev.run(`attOnRealtime('/data/attMeta/purged/2026-08',${JSON.stringify(fb2.root.data.attMeta.purged['2026-08'])})`);
  assert.strictEqual(Ev.ctx.DB.attendance['2026-08'],undefined); assert.strictEqual(Ev.run(`attPurgedInfo(DB.attMeta,'2026-08').by`),'Quản trị');
  ok('Đồng bộ realtime: máy khác nhận sự kiện xoá tháng + dấu "đã xoá" và cập nhật ngay'); }

// ═════════ 7. Sao lưu ═════════
{ const fb3=new FakeFB(seed()); const A3=mk(fb3,ADMIN);
  const st=await A3.run(`_attpServerMonth('2026-09')`); assert.strictEqual(st.records,4); assert.strictEqual(st.notes,1); assert.strictEqual(st.rows.w1[2],'1.2');
  const ExcelJS=require(path.join(root,'tests/node_modules/exceljs')); // ExcelJS dùng instanceof Array → mảng sinh ra trong vm (khác realm) bị bỏ qua; trình duyệt chỉ có 1 realm nên không gặp. Bọc để clone sang realm chính.
  const wrapWs=ws=>new Proxy(ws,{get(t,k){ if(k==='addRow') return r=>t.addRow(JSON.parse(JSON.stringify(r))); const v=t[k]; return typeof v==='function'?v.bind(t):v; }});
  const Shim=function(){ const wb=new ExcelJS.Workbook(), aw=wb.addWorksheet.bind(wb); wb.addWorksheet=(nm,o)=>wrapWs(aw(nm,o?JSON.parse(JSON.stringify(o)):o)); return wb; };
  A3.ctx.ExcelJS={Workbook:Shim}; A3.ctx.window.ExcelJS=A3.ctx.ExcelJS;
  const wb=A3.run(`attPurgeBuildWorkbook(ExcelJS,'2026-09',${JSON.stringify(st)},DB.workers,currentUser,1)`);
  const buf=await wb.xlsx.writeBuffer(); const rb=new ExcelJS.Workbook(); await rb.xlsx.load(buf); const ws=rb.worksheets[0];
  assert(/09\/2026/.test(String(ws.getCell(1,1).value))); const head=ws.getRow(4).values.slice(1); assert.strictEqual(head[2],'Họ và tên'); assert.strictEqual(head[5],'1'); assert(head.includes('Tổng công'));
  const an=ws.getRow(5).values.slice(1); assert.strictEqual(an[2],'An'); assert.strictEqual(an[5],'1'); assert.strictEqual(an[6],'1.2'); assert.strictEqual(an[7],'0'); assert.strictEqual(an[an.length-3],'2.2'); assert.strictEqual(an[an.length-1],'ghi chú T9');
  assert.strictEqual(ws.getRow(6).values.slice(1)[2],'Bình'); assert.strictEqual(ws.rowCount,6);
  ok('Bản sao lưu Excel (ExcelJS thật): đủ nhân viên, đủ ngày 1..30, tổng công, giờ tăng ca, ghi chú — đọc từ SERVER');
  const js=A3.run(`attPurgeBackupObject('2026-09',${JSON.stringify(st)},DB.workers,currentUser,7)`); assert.strictEqual(js.counts.records,4); assert.strictEqual(js.attendance.w1[2],'1.2'); assert.strictEqual(js.notes.w1,'ghi chú T9'); assert.strictEqual(js.workers.length,2); assert.strictEqual(js.month,'2026-09');
  ok('Bản sao lưu JSON: đủ ô công, ghi chú, danh sách nhân viên liên quan, hướng dẫn khôi phục');
  fb3.root.data.attendance['2026-09'].w9={4:'1'}; const st2=await A3.run(`_attpServerMonth('2026-09')`); const wb2=A3.run(`attPurgeBuildWorkbook(ExcelJS,'2026-09',${JSON.stringify(st2)},DB.workers,currentUser,1)`);
  const rb2=new ExcelJS.Workbook(); await rb2.xlsx.load(await wb2.xlsx.writeBuffer()); assert(rb2.worksheets[0].getRow(7).values.slice(1)[2].includes('đã xoá hồ sơ'));
  ok('Nhân viên đã bị xoá hồ sơ nhưng còn dữ liệu công vẫn có trong bản sao lưu (không mất lịch sử)'); }

console.log('\nattendance-purge.test: '+n+' nhóm kiểm thử đạt');
})().catch(e=>{ console.error('✗ THẤT BẠI:',e.stack||e); process.exit(1); });
