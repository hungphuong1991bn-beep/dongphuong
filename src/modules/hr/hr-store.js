// src/modules/hr/hr-store.js — v2.15.0: KHO DỮ LIỆU CHO PHÂN HỆ NHÂN SỰ MỞ RỘNG (phòng ban, chức vụ, điều chuyển,
// hợp đồng, tài liệu, đánh giá, kỹ năng, đào tạo, khen thưởng, nhật ký). Mẫu thiết kế theo cp-core.js nhưng ghi nguyên tử.
// ─────────────────────────────────────────────────────────────────────────────
// • Mỗi bản ghi nằm riêng tại  /data/hrx/{bộ}/{id}  (không nhạy cảm)  hoặc  /hrPrivate/x/{bộ}/{id}  (nhạy cảm).
//   KHÔNG BAO GIỜ ghi đè cả nhánh → hai thiết bị sửa 2 bản ghi khác nhau không đè nhau.
// • Mỗi bản ghi có `ver` (số phiên bản). Sửa = so sánh ver trên máy chủ với ver lúc mình bắt đầu sửa (base), rồi GHI NGUYÊN TỬ
//   bằng ETag (if-match). Có người sửa trước → XUNG ĐỘT: giữ bản của họ, cất bản của mình để chọn "Giữ bản của tôi".
// • ID do thiết bị sinh ra → gửi lại (retry) cùng id là idempotent: KHÔNG tạo bản ghi trùng.
// • Hàng đợi bền trong localStorage → mất mạng / tải lại trang / tắt máy không mất thao tác; tự gửi lại (online, 30s, đăng nhập).
// • Bộ nhạy cảm chỉ được nạp về máy khi người dùng có quyền đọc (hr-perm.js) và bị xoá khỏi máy khi đăng xuất.
const HRS_COLLS = {
  depts:{root:'data'}, positions:{root:'data'}, transfers:{root:'data'}, avatars:{root:'data'},
  contracts:{root:'priv'}, hrdocs:{root:'priv'}, evals:{root:'priv'}, skills:{root:'priv'}, trains:{root:'priv'}, rewards:{root:'priv'}, audit:{root:'priv'}
};
const HRS_LS = 'sx_hrx_v1', HRS_QK = 'sx_hrx_q_v1', HRS_CK = 'sx_hrx_conf_v1';
let _hrsQ = {}, _hrsTimer = null, _hrsFlushing = false, _hrsFails = 0, _hrsLastErr = '', _hrsSaveT = null;
if(typeof DB === 'object' && DB && !DB.hrx) DB.hrx = {};

function hrsPath(coll, id){ const c = HRS_COLLS[coll]; if(!c) throw new Error('Bộ dữ liệu không hợp lệ: ' + coll); return (c.root === 'priv' ? '/hrPrivate/x/' : '/data/hrx/') + coll + (id ? '/' + id : ''); }
function hrsIsPriv(coll){ return !!(HRS_COLLS[coll] && HRS_COLLS[coll].root === 'priv'); }
function hrsActor(){ const u = (typeof currentUser !== 'undefined') ? currentUser : null; return u ? (u.name || u.username || u.id) : 'system'; }
function hrsUid(p){ return (p || 'h') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function hrsClone(o){ return JSON.parse(JSON.stringify(o)); }
function hrsStrip(r){ const o = {}; Object.keys(r).forEach(k => { if(k[0] !== '_') o[k] = r[k]; }); return o; }
function hrsArr(coll){ if(!DB.hrx) DB.hrx = {}; return DB.hrx[coll] || (DB.hrx[coll] = []); }
function hrList(coll){ return hrsArr(coll).filter(r => r && r.id && !r.void); }
function hrGet(coll, id){ return hrsArr(coll).find(r => r && r.id === id) || null; }

function hrsLoadLocal(){
  try{ const d = JSON.parse(localStorage.getItem(HRS_LS) || '{}'); if(d && typeof d === 'object') DB.hrx = d; }catch(e){ DB.hrx = DB.hrx || {}; }
  try{ _hrsQ = JSON.parse(localStorage.getItem(HRS_QK) || '{}') || {}; }catch(e){ _hrsQ = {}; }
  // khôi phục bản ghi đang chờ gửi nếu bộ đệm chính chưa kịp ghi
  Object.keys(_hrsQ).forEach(k => { const q = _hrsQ[k]; if(q && q.op === 'put' && q.rec){ const c = k.slice(0, k.indexOf('/')), arr = hrsArr(c), i = arr.findIndex(r => r.id === q.rec.id);
    if(i < 0) arr.push(hrsClone(q.rec)); else if((arr[i].ver || 0) < (q.rec.ver || 0)) arr[i] = hrsClone(q.rec); } });
}
function hrsSaveLocalNow(){ try{ localStorage.setItem(HRS_LS, JSON.stringify(DB.hrx || {})); }catch(e){ if(!hrsSaveLocalNow._w){ hrsSaveLocalNow._w = 1; if(typeof showToast === 'function') showToast('⚠️ Bộ nhớ thiết bị đầy — dữ liệu nhân sự vẫn đồng bộ lên máy chủ nhưng không lưu đệm được', true); } } }
function hrsSaveLocal(){ clearTimeout(_hrsSaveT); _hrsSaveT = setTimeout(hrsSaveLocalNow, 100); }
function hrsSaveQ(){ try{ localStorage.setItem(HRS_QK, JSON.stringify(_hrsQ)); }catch(e){} }
hrsLoadLocal();
function hrStorePending(){ return Object.keys(_hrsQ).filter(k => hrsAllowedToSend(k)).length; }   // chỉ đếm mục tài khoản hiện tại gửi được

// Thêm/sửa 1 bản ghi. Trả về bản ghi đã gắn ver/updatedAt/updatedBy. Có kiểm tra quyền ghi theo `area` (nếu truyền).
function hrPut(coll, rec, opt){
  opt = opt || {};
  if(!rec.id) rec.id = hrsUid(coll.slice(0, 2));
  const arr = hrsArr(coll), i = arr.findIndex(r => r.id === rec.id), old = i >= 0 ? arr[i] : null;
  const key = coll + '/' + rec.id, q = _hrsQ[key];
  const base = q ? q.base : (old ? (old.ver || 0) : 0);
  rec.ver = (old ? (old.ver || 0) : (rec.ver || 0)) + 1;
  rec.updatedAt = Date.now(); rec.updatedBy = hrsActor();
  if(!rec.createdAt){ rec.createdAt = rec.updatedAt; rec.createdBy = rec.updatedBy; }
  if(i >= 0) arr[i] = rec; else arr.push(rec);
  _hrsQ[key] = {op:'put', base: base, rec: hrsStrip(rec)};   // lưu luôn nội dung trong hàng đợi (ghi đồng bộ) → đóng trang đột ngột vẫn không mất
  hrsSaveLocal(); hrsSaveQ(); hrsSchedule(250);
  return rec;
}
function hrDel(coll, id){
  const arr = hrsArr(coll), i = arr.findIndex(r => r.id === id); if(i < 0) return false;
  const old = arr[i], key = coll + '/' + id, q = _hrsQ[key];
  arr.splice(i, 1);
  if(q && q.base === 0 && q.op === 'put') delete _hrsQ[key];          // chưa từng lên máy chủ → bỏ luôn, không cần xoá
  else _hrsQ[key] = {op:'del', base: q ? q.base : (old.ver || 0)};
  hrsSaveLocal(); hrsSaveQ(); hrsSchedule(250);
  return true;
}
function hrsSchedule(ms){ clearTimeout(_hrsTimer); _hrsTimer = setTimeout(hrStoreFlush, ms == null ? 1000 : ms); }

// ── Xung đột ──
function hrStoreConflicts(){ try{ return JSON.parse(localStorage.getItem(HRS_CK) || '[]'); }catch(e){ return []; } }
function hrsSaveConf(l){ try{ localStorage.setItem(HRS_CK, JSON.stringify(l.slice(-40))); }catch(e){} }
function hrsConflict(coll, id, mine, theirs, why){
  const l = hrStoreConflicts(); l.push({coll, id, at: Date.now(), by: hrsActor(), why: why || 'edited', mine: mine ? hrsStrip(mine) : null, theirs: theirs || null}); hrsSaveConf(l);
  const arr = hrsArr(coll), i = arr.findIndex(r => r.id === id);
  if(theirs){ if(i >= 0) arr[i] = theirs; else arr.push(theirs); } else if(i >= 0) arr.splice(i, 1);
  hrsSaveLocal();
  try{ if(typeof syncLogEvent === 'function') syncLogEvent('error', 'Xung đột dữ liệu nhân sự: ' + coll + '/' + id, coll); }catch(e){}
  try{ if(typeof showToast === 'function') showToast('⚠️ Một bản ghi nhân sự vừa được thiết bị khác sửa — đã giữ bản mới nhất, bản của bạn được cất ở mục Xung đột', true); }catch(e){}
}
function hrConflictUseTheirs(i){ const l = hrStoreConflicts(); l.splice(i, 1); hrsSaveConf(l); }
function hrConflictKeepMine(i){
  const l = hrStoreConflicts(), c = l[i]; if(!c) return false;
  if(c.mine){ const cur = hrGet(c.coll, c.id); const rec = Object.assign({}, c.mine, {ver: cur ? cur.ver : (c.theirs ? c.theirs.ver : 0)}); hrPut(c.coll, rec); }
  l.splice(i, 1); hrsSaveConf(l); return true;
}

// ── Gửi lên máy chủ: ghi nguyên tử bằng ETag ──
async function hrsSendOne(key, q){
  const ix = key.indexOf('/'), coll = key.slice(0, ix), id = key.slice(ix + 1), path = hrsPath(coll, id);
  for(let attempt = 0; attempt < 4; attempt++){
    const {data: srv, etag} = await fbReadETag(path);
    if(q.op === 'del'){
      if(srv && (srv.ver || 0) > (q.base || 0)){ hrsConflict(coll, id, null, srv, 'edited-after-delete'); return; }
      const r = await fbWriteETag(path, null, etag, 'DELETE'); if(r.ok) return; continue;
    }
    const mine = hrGet(coll, id) || q.rec; if(!mine) return;
    if((q.base || 0) === 0){
      if(srv && (srv.ver || 0) > 0 && JSON.stringify(hrsStrip(srv)) !== JSON.stringify(hrsStrip(mine))){ hrsConflict(coll, id, mine, srv, 'id-exists'); return; }
    } else {
      if(!srv){ hrsConflict(coll, id, mine, null, 'deleted-elsewhere'); return; }
      if((srv.ver || 0) > (q.base || 0)){ hrsConflict(coll, id, mine, srv, 'edited'); return; }
    }
    const r = await fbWriteETag(path, hrsStrip(mine), etag, 'PUT'); if(r.ok) return;
    // 412: có người ghi xen giữa lúc đọc và ghi → đọc lại và kiểm tra lại
  }
  throw new Error('HTTP 412 (không ghi được sau nhiều lần thử)');
}
function hrsAllowedToSend(key){
  const coll = key.slice(0, key.indexOf('/'));
  if(!hrsIsPriv(coll)) return true;
  return typeof hrCanAny === 'function' ? (hrIsAdminUser() || hrRoleOf() !== '') : true;
}
async function hrStoreFlush(){
  if(_hrsFlushing) return;
  const keys = Object.keys(_hrsQ);
  if(!keys.length) return;
  if(typeof fbOk === 'function' && !fbOk()) return;
  if(typeof navigator !== 'undefined' && navigator.onLine === false) return;
  _hrsFlushing = true; if(typeof beginSave === 'function') beginSave();
  try{
    if(typeof setSyncDot === 'function') setSyncDot('saving');
    for(const key of keys){
      const q = _hrsQ[key]; if(!q) continue;
      if(!hrsAllowedToSend(key)) continue;       // chưa đăng nhập tài khoản có quyền → GIỮ nguyên trong hàng đợi, không mất
      await hrsSendOne(key, q);
      delete _hrsQ[key]; hrsSaveQ();           // chỉ xoá khỏi hàng đợi SAU KHI máy chủ xác nhận
    }
    _hrsFails = 0; _hrsLastErr = ''; hrsSaveLocal();
    if(typeof setSyncDot === 'function') setSyncDot('ok');
  }catch(e){
    _hrsFails++; _hrsLastErr = (e && e.message) || 'lỗi mạng';
    if(typeof syncReportError === 'function') syncReportError(e, 'nhân sự');
    if(typeof setSyncDot === 'function') setSyncDot('error');
    hrsSchedule(Math.min(60000, 4000 * Math.pow(2, Math.min(_hrsFails, 4))));
  }finally{
    _hrsFlushing = false; if(typeof endSave === 'function') endSave();
    if(!_hrsFails && Object.keys(_hrsQ).some(k => keys.indexOf(k) < 0)) hrsSchedule(400);   // chỉ lên lịch lại khi có thao tác MỚI phát sinh trong lúc gửi
    if(typeof hrRefreshUI === 'function') hrRefreshUI();
  }
}

// ── Nhận dữ liệu từ máy chủ ──
function hrsApplyRemote(coll, id, val){
  if(!HRS_COLLS[coll] || !id) return false;
  if(_hrsQ[coll + '/' + id]) return false;             // bản cục bộ đang chờ gửi → ưu tiên, xử lý ở lúc gửi
  const arr = hrsArr(coll), i = arr.findIndex(r => r && r.id === id);
  if(val == null){ if(i >= 0){ arr.splice(i, 1); return true; } return false; }
  if(i < 0){ arr.push(val); return true; }
  if((val.ver || 0) >= (arr[i].ver || 0) && JSON.stringify(val) !== JSON.stringify(arr[i])){ arr[i] = val; return true; }
  return false;
}
function hrsApplyColl(coll, raw){
  let ch = false; const seen = new Set();
  const list = !raw ? [] : (Array.isArray(raw) ? raw : Object.values(raw));
  list.forEach(r => { if(r && r.id){ seen.add(r.id); if(hrsApplyRemote(coll, r.id, r)) ch = true; } });
  // bản ghi có ở máy này, đã đồng bộ (không nằm trong hàng đợi) mà máy chủ không còn → đã bị xoá ở nơi khác
  hrsArr(coll).slice().forEach(r => { if(r && r.id && !seen.has(r.id) && !_hrsQ[coll + '/' + r.id]){ if(hrsApplyRemote(coll, r.id, null)) ch = true; } });
  return ch;
}
function hrStoreOnSnapshot(hrx){      // /data/hrx (bộ không nhạy cảm) — gọi từ đồng bộ lõi
  let ch = false;
  Object.keys(HRS_COLLS).forEach(c => { if(!hrsIsPriv(c)) { if(hrsApplyColl(c, hrx && hrx[c])) ch = true; } });
  if(ch){ hrsSaveLocal(); }
  return ch;
}
function hrsCanLoadPriv(){ return typeof hrRoleOf === 'function' && hrRoleOf() !== ''; }
async function hrStoreLoadPriv(){      // /hrPrivate/x — CHỈ nạp khi tài khoản có vai trò HR
  if(!hrsCanLoadPriv() || (typeof fbOk === 'function' && !fbOk())) return false;
  try{
    const raw = await fbRead('/hrPrivate/x'); let ch = false;
    Object.keys(HRS_COLLS).forEach(c => { if(hrsIsPriv(c) && hrsApplyColl(c, raw && raw[c])) ch = true; });
    if(ch){ hrsSaveLocal(); if(typeof hrRefreshUI === 'function') hrRefreshUI(); }
    return true;
  }catch(e){ if(typeof syncReportError === 'function') syncReportError(e, 'nhân sự (riêng tư)'); return false; }
}
function hrStoreOnRealtime(path, val){
  let m = /^\/data\/hrx(?:\/([a-z]+)(?:\/([^\/]+))?)?$/.exec(path);
  let priv = false;
  if(!m){ m = /^\/hrPrivate\/x(?:\/([a-z]+)(?:\/([^\/]+))?)?$/.exec(path); priv = true; }
  if(!m) return false;
  if(priv && !hrsCanLoadPriv()) return true;
  let ch = false;
  if(!m[1]){ if(priv) hrStoreLoadPriv(); else ch = hrStoreOnSnapshot(val); }
  else if(HRS_COLLS[m[1]] && hrsIsPriv(m[1]) === priv){
    if(!m[2]) ch = hrsApplyColl(m[1], val); else ch = hrsApplyRemote(m[1], m[2], val);
  }
  if(ch){ hrsSaveLocal(); if(typeof hrRefreshUI === 'function') hrRefreshUI(); }
  return true;
}
function hrStoreOnBoot(){ hrsSchedule(1500); hrStoreLoadPriv(); }
function hrStoreOnLogout(){
  Object.keys(HRS_COLLS).forEach(c => { if(hrsIsPriv(c) && DB.hrx) DB.hrx[c] = []; });
  hrsSaveLocalNow();
}
if(typeof window !== 'undefined' && window.addEventListener) window.addEventListener('online', () => { hrsSchedule(500); setTimeout(hrStoreLoadPriv, 1500); });   // có mạng lại → gửi hàng đợi + đối soát bộ riêng tư
if(typeof setInterval === 'function'){
  setInterval(() => { if(hrStorePending() && !_hrsFlushing) hrStoreFlush(); }, 30000);
  setInterval(() => { if(typeof document === 'undefined' || !document.hidden) hrStoreLoadPriv(); }, 300000);   // đối soát định kỳ 5 phút (phòng sự kiện realtime bị lỡ khi mạng chập chờn)
}
