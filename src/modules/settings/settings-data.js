// src/modules/settings/settings-data.js — sao lưu/khôi phục, kiểm tra dữ liệu, sức khoẻ hệ thống
const RESTORE_KEYS=['orders','ordersTrash','attendance','workers','kyLuat','nghiPhep','lichLamViec','baoTri','qrProducts','khuonCatalog','khuonQty','csTemplates','csData','nguyenLieuLog','mayRutLog','mayDanhBongLog','cpRecords','hrx'];
const dpList=v=>(Array.isArray(v)?v:Object.values(v||{})).filter(x=>x!=null);

function bkValidate(obj){
  if(!obj||typeof obj!=='object'||!obj.data||typeof obj.data!=='object') return 'Tệp không phải bản sao lưu của hệ thống';
  if(!obj.data.orders) return 'Bản sao lưu không có dữ liệu đơn hàng';
  if(dpList(obj.data.orders).some(o=>typeof o!=='object'||!o.id)) return 'Có đơn hàng thiếu mã — bản sao lưu hỏng';
  return '';
}
const bkKeys=data=>RESTORE_KEYS.filter(k=>data[k]!==undefined&&data[k]!==null);   // không bao giờ khôi phục tài khoản

function dpIntegrity(db){
  const out=[];
  ['orders','workers','qrProducts','baoTri','kyLuat','nghiPhep','lichLamViec'].forEach(f=>{
    const seen=new Set(); let dup=0, miss=0;
    dpList(db[f]).forEach(r=>{ if(!r.id) miss++; else if(seen.has(r.id)) dup++; else seen.add(r.id); });
    if(dup) out.push(f+': '+dup+' mã bị trùng');
    if(miss) out.push(f+': '+miss+' bản ghi thiếu mã');
  });
  const noCust=dpList(db.orders).filter(o=>!o.customer).length; if(noCust) out.push(noCust+' đơn hàng không có tên khách');
  const trash=new Set(dpList(db.ordersTrash).map(o=>o.id)), both=dpList(db.orders).filter(o=>trash.has(o.id)).length; if(both) out.push(both+' đơn vừa nằm trong danh sách vừa nằm trong thùng rác');
  const users=dpList(db.users), names=users.map(u=>String(u.username||'').toLowerCase());
  if(!users.some(u=>u.role==='admin'&&!u.locked)) out.push('Không còn tài khoản Quản trị viên đang hoạt động');
  if(new Set(names).size!==names.length) out.push('Có tên đăng nhập bị trùng');
  if(users.some(u=>u.password)) out.push('Còn tài khoản lưu mật khẩu dạng chữ thường');
  if(users.some(u=>['admin123','nv123','sl123456'].indexOf(u.password)>=0)) out.push('Còn tài khoản dùng mật khẩu mặc định');
  return out;
}
async function dpShallow(path){
  const r=await fetch(await fbAppendAuth(fbUrl()+path+'.json?shallow=true'), {cache:'no-store'});
  if(!r.ok) throw new Error('HTTP '+r.status);
  return Object.keys(await r.json()||{});
}
async function bkListCloud(){
  const out=[];
  for(const [dir,label] of [['/zz_backups','Sao lưu'],['/backups','Sao lưu (bản cũ)'],['/zz_safety','Bản an toàn trước khôi phục']]){
    (await dpShallow(dir)).sort().reverse().forEach(k=>out.push({path:dir+'/'+k, label, key:/^\d{12,}$/.test(k)?new Date(+k).toLocaleString('vi-VN'):k}));
  }
  return out;
}
// Khôi phục: kiểm tra → lưu bản an toàn (bắt buộc thành công) → PATCH đúng các nhánh có trong bản sao
async function bkRestore(obj){
  if(!isAdmin()) throw new Error('Chỉ Quản trị viên được khôi phục');
  if(!navigator.onLine||!fbOk()) throw new Error('Cần có mạng và đã cấu hình Firebase');
  const bad=bkValidate(obj); if(bad) throw new Error(bad);
  if(getDirtyFields().length || (typeof syncPendingTotal==='function'&&syncPendingTotal()>0)) throw new Error('Còn thay đổi chưa đồng bộ. Hãy đợi đồng bộ xong rồi thử lại.');
  const cur=await fbRead('/data'); if(!cur) throw new Error('Không đọc được dữ liệu hiện tại để tạo bản an toàn');
  await fbWrite('/zz_safety/'+Date.now(), {ts:Date.now(), data:cur}, 'PUT');
  const patch={}; bkKeys(obj.data).forEach(k=>patch[k]=obj.data[k]);
  await fbWrite('/data', patch, 'PATCH');
  auditEvent({action:'Khôi phục', module:'Hệ thống', entity:'Dữ liệu', detail:'Bản sao ngày '+(obj.ts?new Date(obj.ts).toLocaleString('vi-VN'):'không rõ')+' · nhánh: '+Object.keys(patch).join(', '), sec:true});
  await auFlush();
  localStorage.setItem(LS_KEY, JSON.stringify({users:DB.users})); // bỏ bộ nhớ đệm cũ để không đẩy ngược dữ liệu trước khôi phục
}

const _dpErrors=[];
window.addEventListener('error', e=>{ _dpErrors.push({ts:Date.now(), msg:String(e.message||'Lỗi tải tài nguyên').slice(0,200)}); if(_dpErrors.length>30) _dpErrors.shift(); });
window.addEventListener('unhandledrejection', e=>{ _dpErrors.push({ts:Date.now(), msg:String(e.reason&&e.reason.message||e.reason).slice(0,200)}); if(_dpErrors.length>30) _dpErrors.shift(); });

async function dpHealth(){
  const out=[], add=(n,ok,d)=>out.push({name:n, ok, detail:d, at:Date.now()});
  const probe=async(n,fn)=>{ const t=performance.now(); try{ const d=await fn(); add(n,true,(d?d+' · ':'')+Math.round(performance.now()-t)+' ms'); }catch(e){ add(n,false,String(e.message||e)); } };
  add('Mạng', navigator.onLine, navigator.onLine?'Trực tuyến':'Mất mạng');
  if(!fbOk()) add('Firebase', null, 'Chưa cấu hình / chế độ offline');
  else {
    await probe('Xác thực Firebase (ẩn danh)', async()=>{ if(!(await fbEnsureAuth())) throw new Error('Không lấy được token'); });
    await probe('Đọc dữ liệu', async()=>{ await dpShallow('/data'); });
    await probe('Ghi nhật ký (/zz_audit)', async()=>{ await fbWrite('/zz_audit_health/'+_devId, {ts:Date.now()}, 'PUT'); await fbWrite('/zz_audit_health/'+_devId, null, 'DELETE'); });
  }
  await probe('GitHub / version.json', async()=>{ const r=await fetch('version.json?t='+Date.now(), {cache:'no-store'}); if(!r.ok) throw new Error('HTTP '+r.status); return 'v'+(await r.json()).version; });
  add('Service Worker', !!(typeof _swReg!=='undefined'&&_swReg), (typeof _swReg!=='undefined'&&_swReg)?'Đang hoạt động':'Chưa đăng ký');
  add('Thư viện Excel', !!window.ExcelJS, window.ExcelJS?'Đã tải':'Chưa tải (tải khi xuất file)');
  add('Thư viện PDF', !!window.jspdf, window.jspdf?'Đã tải':'Chưa tải');
  const pend=(typeof syncPendingTotal==='function'?syncPendingTotal():getDirtyFields().length);
  add('Đồng bộ dữ liệu', pend===0, pend?pend+' thay đổi đang chờ':'Không có thay đổi chờ');
  add('Hàng đợi nhật ký', auPending()===0, auPending()+' sự kiện chờ gửi'+(_auLastError?' · '+_auLastError:''));
  add('Lỗi trong phiên này', _dpErrors.length===0, _dpErrors.length?_dpErrors.length+' lỗi · gần nhất: '+_dpErrors[_dpErrors.length-1].msg:'Không có');
  return out;
}
