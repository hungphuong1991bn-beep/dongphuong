// src/modules/audit/audit-log.js  — tách nguyên văn từ index.html gốc (v2.5.141), KHÔNG đổi logic
// ───────────── (hết phần mô tả — bên dưới là mã GỐC, chuyển nguyên văn) ─────────────


// Hai lớp: actLog (/log, 300 dòng gần nhất — giữ tương thích bản cũ, Tổng quan, chi tiết đơn)
// và nhật ký đầy đủ /zz_audit/{yyyy-mm}/{id} (chỉ thêm, không ghi đè, có mã băm).
// Tiền tố "zz_" để luồng realtime (SSE) KHÔNG tải cả kho nhật ký về mỗi lần mở app.

const AUDIT_PATH='/zz_audit';
const AUDIT_OUTBOX='dp_audit_outbox';
const AUDIT_MAX_QUEUE=2000;
let _auManual=[], _auAuto=[], _auBatchTimer=null, _auFlushing=false, _auLastError='';
const _auBase={};

function saveLog(){
  logSave();
  if(!fbOk()) return;
  fbWrite('/log', actLog.slice(0,300), 'PUT').catch(()=>{});
}

function auActor(){
  const u=(typeof currentUser!=='undefined' && currentUser) || {};
  return {userId:u.id||'', username:u.username||'', user:u.name||u.username||'Chưa đăng nhập', role:u.role||''};
}
function auSource(action){
  const ua=navigator.userAgent||'';
  return (/^AI /.test(action||'')?'AI Trợ lý · ':'')+(/Mobi|Android|iPhone|iPad/i.test(ua)?'Điện thoại':'Máy tính')+(typeof _devId!=='undefined'?' · '+_devId.slice(-6):'');
}
function auNewId(){ return 'e'+Date.now().toString(36)+Math.random().toString(36).slice(2,8); }

// ════════════════════════════════════════════════════════════
// ACTIVITY LOG — chữ ký cũ giữ nguyên, mọi nơi đang gọi log() không phải sửa
// ════════════════════════════════════════════════════════════
function log(action, detail, orderId, before, after){
  const actor=auActor(), id=auNewId();
  const e={ id, ts:Date.now(), user:actor.user, userId:actor.userId, role:actor.role,
    action, detail:''+(detail||''), orderId:orderId||'', before:before?DPAudit.clean(before):null, after:after?DPAudit.clean(after):null, read:false };
  actLog.unshift(e);
  if(actLog.length>300) actLog=actLog.slice(0,300);
  saveLog();
  updateLogBadge();
  const c=DPAudit.classify(action);
  let ch=[];
  if(before||after){
    const obj=v=>!v?null:typeof v==='object'?v:{'Nội dung':v};
    ch=DPAudit.changes(obj(before), obj(after));
  }
  _auManual.push(Object.assign({id, ts:e.ts, action:c.type, label:action, module:c.module, entity:orderId?'Đơn hàng':'', objectId:orderId?String(orderId):'', objectName:'', detail:e.detail, changes:ch, status:'ok', reason:'', source:auSource(action)}, actor));
  auSchedule();
}

// Sự kiện ghi thẳng (thất bại, bảo mật, hệ thống) — không đi qua danh sách 300 dòng
function auditEvent(o){
  const ev=Object.assign({id:auNewId(), ts:Date.now(), action:'Khác', label:'', module:'Hệ thống', entity:'', objectId:'', objectName:'', detail:'', changes:[], status:'ok', reason:'', sec:false, source:auSource()}, auActor(), o);
  auEnqueue([ev]);
  return ev;
}

function auSchedule(){ if(!_auBatchTimer) _auBatchTimer=setTimeout(auCommit, 0); }
function auCommit(){
  _auBatchTimer=null;
  const manual=_auManual, auto=_auAuto; _auManual=[]; _auAuto=[];
  const manualIds=new Set(manual.map(m=>m.id));
  const merged=DPAudit.mergeBatch(manual, auto);
  // Thay đổi dữ liệu không có log() đi kèm: đưa vào danh sách cũ để Tổng quan/chi tiết đơn cũng thấy
  let added=false;
  merged.forEach(ev=>{
    if(manualIds.has(String(ev.id).split('_')[0]) || actLog.some(l=>l.id===ev.id)) return;
    actLog.unshift({id:ev.id, ts:ev.ts, user:ev.user, userId:ev.userId, role:ev.role, action:ev.action+' '+ev.entity.toLowerCase(), detail:ev.objectName, orderId:ev.entity==='Đơn hàng'?ev.objectId:'', before:null, after:null, read:false});
    added=true;
  });
  if(added){ actLog=actLog.slice(0,300); saveLog(); updateLogBadge(); }
  auEnqueue(merged);
}

function auQueue(){ try{ return JSON.parse(localStorage.getItem(AUDIT_OUTBOX)||'[]'); }catch(e){ return []; } }
function auSetQueue(q){
  // Bộ nhớ trình duyệt đầy → bỏ dần dòng cũ nhất thay vì làm hỏng thao tác của người dùng
  while(q.length){ try{ localStorage.setItem(AUDIT_OUTBOX, JSON.stringify(q)); return; }catch(e){ q=q.slice(Math.ceil(q.length/4)); _auLastError='Bộ nhớ máy đầy, một phần nhật ký chưa gửi đã bị bỏ'; } }
  try{ localStorage.removeItem(AUDIT_OUTBOX); }catch(e){}
}
function auEnqueue(events){
  if(!events.length) return;
  let q=auQueue().concat(events);
  if(q.length>AUDIT_MAX_QUEUE) q=q.slice(-AUDIT_MAX_QUEUE);
  auSetQueue(q);
  setTimeout(auFlush, 600);
}
function auPending(){ return auQueue().length + _auManual.length + _auAuto.length; }

// Gửi hàng đợi: PUT "chỉ tạo mới" (if-match null_etag) → gửi lại không sinh trùng, không ghi đè dòng đã có
async function auFlush(){
  if(_auFlushing || !navigator.onLine || !fbOk()) return;
  _auFlushing=true;
  try{
    for(const ev of auQueue()){
      const rec=Object.assign({}, ev); rec.h=await DPAudit.hash(rec);
      await fbWriteETag(AUDIT_PATH+'/'+DPAudit.monthKey(ev.ts)+'/'+ev.id, rec, 'null_etag', 'PUT'); // 412 = đã có trên máy chủ
      auSetQueue(auQueue().filter(x=>x.id!==ev.id));
      _auLastError='';
    }
  }catch(e){ _auLastError=e.message||String(e); }
  finally{ _auFlushing=false; }
}

function updateLogBadge(){
  const n = actLog.filter(l=>!l.read).length;
  const sb = document.getElementById('sbLogBadge');
  if(sb){ sb.style.display=n>0?'inline-block':'none'; sb.textContent=n>9?'9+':n||'!'; }
  const bl = document.getElementById('bnLog');
  if(bl) bl.classList.toggle('show', n>0);
}

// Gộp nhật ký theo id (không thay cả danh sách) để không sót thao tác của thiết bị khác
function dpMergeLog(remote){
  if(!Array.isArray(remote)) remote=remote?Object.values(remote):null;
  if(!remote) return;
  const map=new Map(actLog.map(l=>[l.id,l])), n=map.size;
  remote.forEach(l=>{ if(l && l.id && !map.has(l.id)) map.set(l.id,l); });
  if(map.size===n) return;
  actLog=[...map.values()].sort((a,b)=>b.ts-a.ts).slice(0,300); logSave(); updateLogBadge();
}

// ════════════════════════════════════════════════════════════
// TỰ GHI NHẬN THAY ĐỔI DỮ LIỆU: so sánh trước/sau tại đúng các hàm lưu
// ════════════════════════════════════════════════════════════
function auRebase(fields){
  (fields||Object.keys(DPAudit.COLLS)).forEach(f=>{ _auBase[f]=DPAudit.toMap(DB[f]); });
  if(!fields || fields.indexOf('ordersTrash')>=0) _auBase.ordersTrash=DPAudit.toMap(DB.ordersTrash);
}
function auCapture(fields){
  try{
    fields.forEach(f=>{
      if(!DPAudit.COLLS[f]) return;
      // Chưa có ảnh chụp → chỉ chụp, KHÔNG suy diễn ra sự kiện (tránh ghi nhật ký giả)
      if(_auBase[f]){
        const trash=f==='orders'?new Set((_auBase.ordersTrash||new Map()).keys()):null;
        const actor=auActor(), now=Date.now();
        DPAudit.diffColl(f, _auBase[f], DB[f], trash).forEach(ev=>_auAuto.push(Object.assign({id:auNewId(), ts:now, label:'', detail:'', status:'ok', reason:'', source:auSource(), sec:f==='users'}, ev, actor)));
      }
      _auBase[f]=DPAudit.toMap(DB[f]);
    });
    if(fields.indexOf('ordersTrash')>=0) _auBase.ordersTrash=DPAudit.toMap(DB.ordersTrash);
    if(_auAuto.length) auSchedule();
  }catch(e){ console.warn('[audit] không so sánh được dữ liệu', e); }
}
function auWrap(name, make){ const f=window[name]; if(typeof f==='function' && !f._au){ const g=make(f); g._au=true; window[name]=g; } }
function auInstallHooks(){
  const viewer=()=>typeof isViewer==='function'&&isViewer();
  const notAdmin=()=>typeof isAdmin==='function'&&!isAdmin();
  const onSave=(name, fields, blocked)=>auWrap(name, f=>function(...a){ if(!(blocked||viewer)()) auCapture(typeof fields==='function'?fields(a):fields); return f.apply(this,a); });
  onSave('saveOrders',['orders']); onSave('saveOrdersTrash',['ordersTrash']); onSave('saveUsers',['users']);
  onSave('saveAll',['orders','ordersTrash','users','workers','kyLuat','nghiPhep','lichLamViec','baoTri','qrProducts']);
  onSave('syncArrFieldToServer', a=>[a[0]], ()=>false); // hàm gọi đã qua chốt quyền
  onSave('saveWorkers',['workers']); onSave('saveQrProducts',['qrProducts']); onSave('saveBaoTri',['baoTri']); onSave('saveLichLamViec',['lichLamViec']);
  onSave('saveKhuonCatalog',['khuonCatalog'],notAdmin); onSave('saveKhuonQty',['khuonQty'],notAdmin);
  onSave('syncSlFieldPerRecord', a=>[a[0]], ()=>false);
  // Dữ liệu đến từ máy chủ/bộ nhớ đệm: chỉ làm mới ảnh chụp, không ghi là thao tác của người dùng này
  const onRemote=name=>auWrap(name, f=>function(...a){
    const r=f.apply(this,a);
    if(r && typeof r.then==='function') return r.then(v=>{ auRebase(); return v; });
    auRebase(); return r;
  });
  ['lsLoad','initArrSnapshots','applyDataSnapshot','applyFieldChange','applySingleOrderChange','applySingleSlItemChange',
   'mergeAndSaveOrders','mergeAndSaveUsers','mergeAndSaveArrField','mergeAndSaveOrdersTrash'].forEach(onRemote);

  // Sự kiện presence/thông báo không đụng dữ liệu → không chụp lại (đỡ tốn CPU)
  auWrap('handleRealtimeChange', f=>function(path){ const r=f.apply(this,arguments); if(path==='/'||String(path).indexOf('/data')===0) auRebase(); return r; });
  // Thao tác bị chặn do không đủ quyền → cảnh báo bảo mật (chống lặp 5 giây)
  let lastDeny='';
  ['guardViewer','guardSlEdit','guardCreateOrder','guardNotAdmin'].forEach(n=>auWrap(n, f=>function(...a){
    const blocked=f.apply(this,a);
    const key=n+Math.floor(Date.now()/5000)+(typeof currentTab!=='undefined'?currentTab:'');
    if(blocked && typeof currentUser!=='undefined' && currentUser && key!==lastDeny){ lastDeny=key;
      auditEvent({action:'Từ chối quyền', module:'Bảo mật', status:'denied', reason:'Tài khoản không đủ quyền', detail:'Màn hình: '+(typeof currentTab!=='undefined'?currentTab:''), sec:true}); }
    return blocked;
  }));
  // Nhật ký nhân sự sẵn có (hrAudit) → đưa vào nhật ký hệ thống
  auWrap('hrAudit', f=>function(action, entity, entityId, entityName, before, after, note){
    const r=f.apply(this,arguments);
    try{
      const diff=DPAudit.changes(action==='Thêm'?null:before, action==='Xóa'?null:after);
      _auAuto.push(Object.assign({id:auNewId(), ts:Date.now(), action:action==='Thêm'?'Tạo mới':action==='Sửa'?'Chỉnh sửa':action==='Phê duyệt'?'Duyệt':action, module:'Nhân sự', entity:String(entity||''), objectId:String(entityId||''), objectName:String(entityName||'').slice(0,120), label:'', detail:note||'', changes:diff, status:'ok', reason:'', source:auSource()}, auActor()));
      auSchedule();
    }catch(e){}
    return r;
  });
  // Lỗi ghi lên máy chủ → sự kiện thất bại (tối đa 1 lần/phút cho mỗi nhánh)
  const lastFail={};
  auWrap('syncReportError', f=>function(e, field){
    const r=f.apply(this,arguments);
    if(field!=='đọc dữ liệu' && Date.now()-(lastFail[field]||0)>60000){ lastFail[field]=Date.now();
      auditEvent({action:'Đồng bộ dữ liệu', module:'Hệ thống', status:'fail', reason:String(e&&e.message||e).slice(0,200), detail:'Nhánh: '+field}); }
    return r;
  });
}

document.addEventListener('DOMContentLoaded', ()=>{
  auInstallHooks();
  window.addEventListener('online', ()=>setTimeout(auFlush, 1500));
  window.addEventListener('pagehide', ()=>{ if(_auManual.length||_auAuto.length) auCommit(); });
  setInterval(auFlush, 30000);
  setTimeout(auFlush, 4000);
});

// Bổ sung ghi nhật ký cho các thao tác trước đây không ghi (chỉ ghi khi dữ liệu thật sự đổi)
function dpWatch(name, label, snap){
  const f=window[name]; if(typeof f!=='function') return;
  window[name]=function(...a){
    const b=snap(a), r=f.apply(this,a);
    const done=()=>{ const c=snap(a); if(String(b)===String(c)) return;
      const x=[].concat(b), y=[].concat(c);
      const gone=x.filter(v=>!y.includes(v)).join('; '), added=y.filter(v=>!x.includes(v)).join('; ');
      log(label, (added||gone).slice(0,200), '', gone?{value:gone}:null, added?{value:added}:null); };
    if(r && r.then) r.then(done); else done();
    return r;
  };
}
window.addEventListener('load',()=>{
  const tree=()=>(DB.csTemplates||[]).flatMap(g=>['Nhóm '+g.name].concat((g.sections||[]).flatMap(s=>[g.name+' / '+s.name].concat((s.items||[]).map(i=>g.name+' / '+s.name+' / '+i.name+(i.std?' ('+i.std+')':''))))));
  ['csAddGroup','csRenameGroup','csDeleteGroup','csAddSection','csRenameSection','csDeleteSection','csAddItem','csEditItem','csDeleteItem'].forEach(n=>dpWatch(n,'Sửa mẫu Check Sheet',tree));
  dpWatch('csCycleCell','Ghi Check Sheet',a=>{
    const ym=csYM(), v=((DB.csData[ym]||{})[a[0]]||{})[a[1]]||'';
    let name=a[0]; (DB.csTemplates||[]).forEach(g=>(g.sections||[]).forEach(s=>(s.items||[]).forEach(i=>{ if(i.id===a[0]) name=g.name+' / '+i.name; })));
    return name+' · ngày '+a[1]+'/'+ym+': '+(v==='ok'?'Đạt':v==='ng'?'Không đạt':'Trống');
  });
  ['addQrNote','attachQrImage'].forEach(n=>dpWatch(n,n==='addQrNote'?'Thêm ghi chú QR':'Đính kèm ảnh QR',()=>(DB.qrProducts||[]).map(p=>(p.code||p.id)+' · '+JSON.stringify(p).length+' ký tự')));
});
