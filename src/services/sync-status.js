// src/services/sync-status.js — v2.15.0: TRUNG TÂM TRẠNG THÁI ĐỒNG BỘ (dùng chung mọi tab)
// ─────────────────────────────────────────────────────────────────────────────
// • KHÔNG thêm nút/thanh mới: tái dùng chỉ báo #syncDot (desktop) và #mhSyncDot (mobile) có sẵn ở Global Header.
//   Bấm vào → mở bảng trạng thái (cùng một bảng cho mọi tab). Nút ⟳ cũ vẫn là "Làm mới dữ liệu".
// • KHÔNG đổi thuật toán đồng bộ lõi (SSE + merge theo id + hàng đợi "dirty"). File này chỉ:
//     1) gom TRẠNG THÁI: đang đồng bộ · đã đồng bộ · mất kết nối · đang chờ N mục · lỗi (kèm nguyên nhân) · lần cuối
//     2) ĐẾM số mục đang chờ gửi từ MỌI hàng đợi bền hiện có (dirty, Số liệu, Chấm công, Lương, ControlPlan, HR)
//     3) ghi NHẬT KÝ lỗi đồng bộ (đã lọc token/khoá, tối đa 100 dòng, lưu máy này)
//     4) dò kết nối thật khi Offline/Lỗi (navigator.onLine không đáng tin) và TỰ gửi lại khi có mạng
//     5) nút "Thử lại ngay" gửi lại toàn bộ hàng đợi rồi đọc đối soát từ máy chủ
// • Không bao giờ ghi token / apiKey / URL có ?auth= vào nhật ký (xem ssSanitize).

const SS_LOG_KEY = 'sx_sync_log_v1';
const SS_LOG_MAX = 100;
const SS_PROBE_MS = 8000;

let _ssLog = [];
let _ssState = 'ok';            // ok | saving | error | offline  (trạng thái chấm tròn hiện tại)
let _ssLastErr = null;          // {at, code, cause, detail}
let _ssLastOkAt = 0;
let _ssProbeTimer = null;
let _ssRetrying = false;
let _ssPanelOpen = false;
let _ssTick = null;
try{ const a = JSON.parse(localStorage.getItem(SS_LOG_KEY) || '[]'); if(Array.isArray(a)) _ssLog = a.slice(-SS_LOG_MAX); }catch(e){ _ssLog = []; }

// ── Làm sạch chuỗi trước khi ghi nhật ký: tuyệt đối không để lộ token / khoá API ──
function ssSanitize(s){
  return String(s == null ? '' : s)
    .replace(/([?&](?:auth|access_token|key|token)=)[^&\s"']+/gi, '$1***')
    .replace(/eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.?[A-Za-z0-9_\-]*/g, '***')
    .replace(/AIza[0-9A-Za-z_\-]{20,}/g, '***')
    .slice(0, 240);
}

// ── Phân loại lỗi → nguyên nhân dễ hiểu bằng tiếng Việt ──
function ssClassify(err){
  const raw = ssSanitize((err && err.message) || err || '');
  const m = /HTTP\s+(\d{3})/i.exec(raw);
  const code = m ? +m[1] : 0;
  if(code === 401) return {code:'auth', cause:'Thiết bị chưa được xác thực với máy chủ (401). Tải lại trang; nếu vẫn lỗi, nhờ Admin kiểm tra Firebase Authentication.', detail:raw};
  if(code === 403) return {code:'denied', cause:'Thiết bị/tài khoản không có quyền đọc hoặc ghi dữ liệu này (403 – Firebase Rules).', detail:raw};
  if(code === 412) return {code:'conflict', cause:'Dữ liệu vừa được thiết bị khác thay đổi (xung đột phiên bản).', detail:raw};
  if(code === 429) return {code:'rate', cause:'Máy chủ đang giới hạn tốc độ (429). Sẽ tự thử lại.', detail:raw};
  if(code >= 500) return {code:'server', cause:'Máy chủ Firebase đang lỗi (' + code + '). Sẽ tự thử lại.', detail:raw};
  if(code >= 400) return {code:'http', cause:'Máy chủ từ chối yêu cầu (' + code + ').', detail:raw};
  if(/failed to fetch|networkerror|load failed|network request failed|typeerror/i.test(raw)) return {code:'network', cause:'Mất kết nối tới máy chủ (mạng yếu hoặc ngắt).', detail:raw};
  if(/quota|storage|full/i.test(raw)) return {code:'quota', cause:'Bộ nhớ thiết bị đầy — dữ liệu chưa lưu đệm được.', detail:raw};
  return {code:'unknown', cause:'Lỗi không xác định khi đồng bộ.', detail:raw};
}

function ssSaveLog(){ try{ localStorage.setItem(SS_LOG_KEY, JSON.stringify(_ssLog.slice(-SS_LOG_MAX))); }catch(e){} }
function syncLogEvent(kind, msg, field){
  _ssLog.push({t: Date.now(), kind: String(kind || 'info'), field: field || '', msg: ssSanitize(msg)});
  if(_ssLog.length > SS_LOG_MAX) _ssLog = _ssLog.slice(-SS_LOG_MAX);
  ssSaveLog();
}
// Gọi từ các điểm bắt lỗi của đồng bộ (đã thêm vào sync.js / sync-realtime.js)
function syncReportError(err, ctx){
  try{
    const c = ssClassify(err);
    _ssLastErr = {at: Date.now(), code: c.code, cause: c.cause, detail: c.detail, ctx: ctx || ''};
    syncLogEvent('error', (ctx ? '[' + ctx + '] ' : '') + c.cause + (c.detail ? ' · ' + c.detail : ''), ctx);
    if(c.code === 'network') ssStartProbe();
  }catch(e){}
  return _ssLastErr;
}
function syncLogList(){ return _ssLog.slice().reverse(); }
function syncLogClear(){ _ssLog = []; ssSaveLog(); if(_ssPanelOpen) ssRender(); }

// ── Đếm số mục đang chờ gửi — từ MỌI hàng đợi bền hiện có ──
function ssSafe(fn, dflt){ try{ const v = fn(); return v == null ? dflt : v; }catch(e){ return dflt; } }
function syncPendingBreakdown(){
  const out = [];
  const dirty = ssSafe(() => typeof getDirtyFields === 'function' ? getDirtyFields() : [], []);
  const dirtyLabel = {orders:'Đơn hàng', ordersTrash:'Thùng rác đơn', users:'Tài khoản', attendance:'Chấm công', csData:'Check Sheet', workers:'Nhân sự', kyLuat:'Kỷ luật', nghiPhep:'Nghỉ phép', lichLamViec:'Lịch làm việc', baoTri:'Bảo trì', qrProducts:'Mã QR', khuonCatalog:'Khuôn', khuonQty:'Số lượng khuôn', csTemplates:'Mẫu Check Sheet'};
  dirty.forEach(f => out.push({key:'dirty:' + f, label: dirtyLabel[f] || f, n: 1}));
  const sl = ssSafe(() => (typeof SL_FIELDS !== 'undefined' && typeof slQueueCount === 'function') ? SL_FIELDS.reduce((s, f) => s + slQueueCount(f), 0) : 0, 0);
  if(sl) out.push({key:'sl', label:'Sổ số liệu', n: sl});
  const att = ssSafe(() => typeof attPendingCount === 'function' ? attPendingCount() : 0, 0);
  if(att) out.push({key:'att', label:'Ô chấm công', n: att});
  const cp = ssSafe(() => typeof cpPending === 'function' ? cpPending() : 0, 0);
  if(cp) out.push({key:'cp', label:'ControlPlan', n: cp});
  const sal = ssSafe(() => (typeof hrSalaryCan === 'function' && hrSalaryCan() && typeof hrSalaryPendingLoad === 'function') ? Object.keys(hrSalaryPendingLoad()).length : 0, 0);
  if(sal) out.push({key:'sal', label:'Lương (bảo mật)', n: sal});
  const hr = ssSafe(() => typeof hrStorePending === 'function' ? hrStorePending() : 0, 0);
  if(hr) out.push({key:'hr', label:'Nhân sự (phân hệ mới)', n: hr});
  return out;
}
function syncPendingTotal(){ return syncPendingBreakdown().reduce((s, x) => s + x.n, 0); }
function syncConflictCount(){ return ssSafe(() => typeof hrStoreConflicts === 'function' ? hrStoreConflicts().length : 0, 0); }

// ── Móc từ setSyncDot() ở Global Header ──
function syncStatusOnDot(state){
  const prev = _ssState; _ssState = state;
  if(state === 'ok'){ _ssLastOkAt = Date.now(); ssStopProbe(); }
  else if(state === 'offline'){ ssStartProbe(); }
  if(prev !== state && (state === 'offline' || state === 'error' || (state === 'ok' && (prev === 'offline' || prev === 'error')))){
    syncLogEvent(state === 'ok' ? 'info' : state, state === 'ok' ? 'Đã đồng bộ trở lại' : (state === 'offline' ? 'Mất kết nối Internet' : 'Lỗi đồng bộ'));
  }
  ssPaintSub();
  if(_ssPanelOpen) ssRender();
}
// Dòng phụ dưới nhãn đồng bộ ở Header: hiện số mục chờ / nguyên nhân ngắn khi cần
function syncStatusLabelOverride(){
  const n = syncPendingTotal();
  if(_ssState === 'offline') return n ? 'Chờ gửi ' + n : 'Mất kết nối';
  if(_ssState === 'error') return n ? 'Lỗi · chờ ' + n : 'Bấm xem lỗi';
  if(n > 0 && _ssState !== 'saving') return 'Chờ gửi ' + n;
  return '';
}
function ssPaintSub(){
  try{
    const t = document.getElementById('syncTimeAgo'); if(!t) return;
    const o = syncStatusLabelOverride();
    if(o) t.textContent = o;
    else if(typeof tickSyncAgo === 'function') tickSyncAgo();
  }catch(e){}
}

// ── Dò kết nối thật: chỉ chạy khi đang Offline/Lỗi; có mạng → tự gửi lại ──
async function syncProbe(){
  if(typeof fbOk === 'function' && !fbOk()) return false;
  try{
    const url = await fbAppendAuth(fbUrl() + '/.json?shallow=true');
    const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const to = ctl ? setTimeout(() => ctl.abort(), 6000) : null;
    const r = await fetch(url, {cache:'no-store', signal: ctl ? ctl.signal : undefined});
    if(to) clearTimeout(to);
    if(!r.ok) throw new Error('HTTP ' + r.status);
    return true;
  }catch(e){ return false; }
}
function ssStartProbe(){
  if(_ssProbeTimer || typeof setInterval !== 'function') return;
  _ssProbeTimer = setInterval(async () => {
    if(typeof document !== 'undefined' && document.hidden) return;
    if(await syncProbe()){ ssStopProbe(); syncLogEvent('info', 'Kết nối máy chủ đã trở lại — tự gửi lại dữ liệu chờ'); syncRetryNow({silent:true}); }
  }, SS_PROBE_MS);
}
function ssStopProbe(){ if(_ssProbeTimer){ clearInterval(_ssProbeTimer); _ssProbeTimer = null; } }

// ── Thử lại ngay: gửi lại MỌI hàng đợi → đọc đối soát từ máy chủ ──
async function syncRetryNow(opts){
  opts = opts || {};
  if(_ssRetrying) return {ok:false, busy:true};
  if(typeof currentUser === 'undefined' || !currentUser || (typeof fbOk === 'function' && !fbOk())) return {ok:false, reason:'noauth'};
  _ssRetrying = true;
  if(typeof setSyncDot === 'function') setSyncDot('saving');
  if(_ssPanelOpen) ssRender();
  try{
    if(!(await syncProbe())){
      if(typeof setSyncDot === 'function') setSyncDot('offline');
      syncLogEvent('offline', 'Thử lại: chưa kết nối được máy chủ');
      return {ok:false, reason:'offline'};
    }
    // 1) nhánh "dirty" của đồng bộ lõi (hàm này nằm trong sync.js, dùng đúng các hàm merge sẵn có)
    if(typeof syncFlushDirty === 'function') await syncFlushDirty();
    // 2) các hàng đợi bền riêng của từng phân hệ
    const jobs = [];
    if(typeof slQueueAny === 'function' && slQueueAny() && typeof slFlushAll === 'function') jobs.push(slFlushAll());
    if(typeof attFlush === 'function' && typeof attPendingCount === 'function' && attPendingCount()) jobs.push(Promise.resolve(attFlush()));
    if(typeof cpFlush === 'function' && typeof cpPending === 'function' && cpPending()) jobs.push(cpFlush());
    if(typeof hrSalaryFlush === 'function' && typeof hrSalaryCan === 'function' && hrSalaryCan()) jobs.push(Promise.resolve(hrSalaryFlush()));
    if(typeof hrStoreFlush === 'function') jobs.push(hrStoreFlush());
    await Promise.all(jobs.map(p => Promise.resolve(p).catch(e => syncReportError(e, 'retry'))));
    // 3) đối soát: đọc lại từ máy chủ + mở lại realtime nếu đang rơi về polling
    if(typeof startRealtimeStream === 'function' && typeof _sse !== 'undefined' && !_sse) startRealtimeStream();
    if(typeof doPoll === 'function') await doPoll();
    if(typeof hrStoreLoadPriv === 'function') await hrStoreLoadPriv().catch(() => {});
    const left = syncPendingTotal();
    if(left === 0){ _ssLastErr = null; if(typeof setSyncDot === 'function') setSyncDot('ok'); syncLogEvent('info', 'Thử lại thành công — không còn mục chờ'); }
    else { if(typeof setSyncDot === 'function') setSyncDot('error'); syncLogEvent('error', 'Thử lại xong nhưng còn ' + left + ' mục chờ gửi'); }
    if(!opts.silent && typeof showToast === 'function') showToast(left === 0 ? '✅ Đã đồng bộ xong, không còn mục chờ' : '⚠️ Còn ' + left + ' mục chưa gửi được — xem nguyên nhân ở chỉ báo đồng bộ', left !== 0);
    return {ok: left === 0, left};
  }catch(e){
    syncReportError(e, 'retry');
    if(typeof setSyncDot === 'function') setSyncDot('error');
    return {ok:false, error:e};
  }finally{
    _ssRetrying = false; ssPaintSub(); if(_ssPanelOpen) ssRender();
  }
}

// ── Bảng trạng thái (mở từ chỉ báo đồng bộ có sẵn) ──
function ssFmtFull(ts){
  if(!ts) return '—';
  const d = new Date(ts), p = n => String(n).padStart(2, '0');
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}
function ssH(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function ssHeadline(){
  const n = syncPendingTotal(), online = !(typeof navigator !== 'undefined' && navigator.onLine === false);
  if(_ssRetrying || _ssState === 'saving') return {cls:'busy', icon:'⟳', text:'Đang đồng bộ…'};
  if(!online || _ssState === 'offline') return {cls:'off', icon:'📴', text: n ? 'Mất kết nối — ' + n + ' mục đang chờ' : 'Mất kết nối'};
  if(_ssState === 'error') return {cls:'err', icon:'⚠️', text: n ? 'Đồng bộ thất bại — ' + n + ' mục đang chờ' : 'Đồng bộ thất bại'};
  if(n > 0) return {cls:'wait', icon:'⏳', text: n + ' mục đang chờ đồng bộ'};
  return {cls:'ok', icon:'✅', text:'Đã đồng bộ'};
}
function ssRealtimeText(){
  const sse = ssSafe(() => (typeof _sse !== 'undefined' && _sse && typeof _sseConnected !== 'undefined' && _sseConnected), false);
  const online = !(typeof navigator !== 'undefined' && navigator.onLine === false);
  if(!online) return 'Không có Internet';
  return sse ? 'Realtime (SSE) đang hoạt động' : 'Realtime chưa kết nối — dùng đọc dự phòng 8 giây/lần';
}
function ssRender(){
  const el = document.getElementById('syncPanel'); if(!el) return;
  const h = ssHeadline(), br = syncPendingBreakdown(), conf = syncConflictCount();
  const err = _ssLastErr;
  const logRows = syncLogList().slice(0, 12).map(r => '<div class="ssp-log ' + ssH(r.kind) + '"><span>' + ssFmtFull(r.t).slice(11) + '</span><span>' + ssH(r.msg) + '</span></div>').join('');
  el.innerHTML =
    '<div class="ssp-head ' + h.cls + '"><span class="ssp-ico' + (h.cls === 'busy' ? ' spin' : '') + '">' + h.icon + '</span><b>' + ssH(h.text) + '</b>' +
    '<button type="button" class="ssp-x" onclick="syncStatusClose()" aria-label="Đóng">✕</button></div>' +
    '<div class="ssp-body">' +
    '<div class="ssp-row"><span>Kết nối</span><b>' + ssH(ssRealtimeText()) + '</b></div>' +
    '<div class="ssp-row"><span>Lần đồng bộ gần nhất</span><b>' + ssH(ssFmtFull(_ssLastOkAt || (typeof _lastSyncOkAt !== 'undefined' ? _lastSyncOkAt : 0))) + '</b></div>' +
    '<div class="ssp-row"><span>Đang chờ đồng bộ</span><b>' + (br.length ? syncPendingTotal() + ' mục' : 'Không') + '</b></div>' +
    (br.length ? '<div class="ssp-chips">' + br.map(x => '<span class="ssp-chip">' + ssH(x.label) + (x.n > 1 ? ' ×' + x.n : '') + '</span>').join('') + '</div>' : '') +
    (conf ? '<div class="ssp-row warn"><span>Xung đột cần xử lý</span><b>' + conf + ' <a href="#" onclick="syncStatusClose();if(typeof hrOpenConflicts===\'function\')hrOpenConflicts();return false">Xem</a></b></div>' : '') +
    (err ? '<div class="ssp-err"><b>Nguyên nhân gần nhất</b> (' + ssH(ssFmtFull(err.at)) + ')<br>' + ssH(err.cause) + (err.detail ? '<br><small>' + ssH(err.detail) + '</small>' : '') + '</div>' : '') +
    '<div class="ssp-actions">' +
    '<button type="button" class="ssp-btn primary" ' + (_ssRetrying ? 'disabled' : '') + ' onclick="syncRetryNow()">↻ Thử lại ngay</button>' +
    '<button type="button" class="ssp-btn" onclick="syncStatusRefreshView()">Làm mới dữ liệu</button>' +
    '</div>' +
    '<details class="ssp-details"><summary>Nhật ký đồng bộ (' + _ssLog.length + ')</summary>' + (logRows || '<div class="ssp-log"><span></span><span>Chưa có sự kiện</span></div>') +
    (_ssLog.length ? '<button type="button" class="ssp-link" onclick="syncLogClear()">Xóa nhật ký</button>' : '') + '</details>' +
    '</div>';
}
function ssPlace(trigger){
  const el = document.getElementById('syncPanel'); if(!el) return;
  const narrow = window.innerWidth <= 640;
  if(narrow){ el.style.left = '8px'; el.style.right = '8px'; el.style.top = ((trigger && trigger.getBoundingClientRect ? trigger.getBoundingClientRect().bottom : 56) + 6) + 'px'; el.style.width = 'auto'; return; }
  const r = trigger && trigger.getBoundingClientRect ? trigger.getBoundingClientRect() : {right: window.innerWidth - 16, bottom: 56};
  el.style.width = '340px'; el.style.right = 'auto';
  el.style.left = Math.max(8, Math.min(window.innerWidth - 348, r.right - 340)) + 'px';
  el.style.top = (r.bottom + 6) + 'px';
}
function syncStatusOpen(trigger){
  let el = document.getElementById('syncPanel');
  if(!el){ el = document.createElement('div'); el.id = 'syncPanel'; el.className = 'sync-panel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Trạng thái đồng bộ'); document.body.appendChild(el); }
  _ssPanelOpen = true; ssRender(); ssPlace(trigger); el.classList.add('open');
  if(!_ssTick) _ssTick = setInterval(() => { if(_ssPanelOpen) ssRender(); }, 5000);
}
function syncStatusClose(){
  _ssPanelOpen = false; const el = document.getElementById('syncPanel'); if(el) el.classList.remove('open');
  if(_ssTick){ clearInterval(_ssTick); _ssTick = null; }
}
function syncStatusToggle(ev, trigger){
  if(ev && ev.stopPropagation) ev.stopPropagation();
  if(_ssPanelOpen) syncStatusClose(); else syncStatusOpen(trigger || (ev && ev.currentTarget));
}
function syncStatusRefreshView(){ if(typeof topbarRefreshClick === 'function') topbarRefreshClick(null); if(typeof doPoll === 'function') doPoll(); }

if(typeof document !== 'undefined'){
  document.addEventListener('click', e => { if(_ssPanelOpen && !(e.target.closest && (e.target.closest('#syncPanel') || e.target.closest('#syncDot') || e.target.closest('#mhSyncDot')))) syncStatusClose(); });
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && _ssPanelOpen) syncStatusClose(); });
}
if(typeof window !== 'undefined' && window.addEventListener){
  window.addEventListener('online', () => { syncLogEvent('info', 'Thiết bị báo đã có mạng — kiểm tra kết nối máy chủ'); setTimeout(() => syncRetryNow({silent:true}), 600); });
  window.addEventListener('offline', () => { syncLogEvent('offline', 'Thiết bị báo mất mạng'); });
}
