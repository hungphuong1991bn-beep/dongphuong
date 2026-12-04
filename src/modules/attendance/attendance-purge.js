// src/modules/attendance/attendance-purge.js — v2.9.2 (MỚI)
// ════════════════════════════════════════════════════════════════════════════
// QUẢN LÝ DỮ LIỆU CHẤM CÔNG THEO THÁNG — chỉ Admin: xem dung lượng từng tháng, sao lưu (Excel/JSON), xoá tháng cũ.
// Logic thuần: attendance-purge-core.js. Nạp SAU attendance-gate.js (bọc renderChamCong để thêm nút).
//
// AN TOÀN (xem docs/ATTENDANCE-PURGE.md):
//  • Chỉ tháng ĐÃ KẾT THÚC mới xoá được; tháng hiện tại/tương lai bị cấm (kiểm ở giao diện VÀ trong attPurgeRun).
//  • Xoá bằng MỘT lệnh PATCH nhiều đường dẫn tại /data → Firebase thực hiện NGUYÊN TỬ (không bao giờ xoá dở).
//  • Trước khi xoá: kiểm Admin từ dữ liệu SERVER (/data/users) + nhập lại mật khẩu; chặn nếu còn dữ liệu chưa đồng bộ.
//  • Đọc lại số liệu tháng trên SERVER ngay trước khi xoá; lệch với số đã xác nhận → huỷ, hỏi lại.
//  • Sau khi xoá: đọc lại SERVER — tháng đã mất, tháng khác còn nguyên; ghi dấu + nhật ký; máy offline cũ không ghi sống lại được.
//  • KHÔNG đụng: hồ sơ NV, tài khoản, phòng ban, ca, lịch làm việc, ngày lễ, mật khẩu chấm công, tháng khác, lịch sử sửa (/attAudit).
// GIỚI HẠN THẬT: app chạy hoàn toàn ở trình duyệt, không có máy chủ riêng; "backend" ở đây là Firebase Realtime Database
// (đăng nhập ẩn danh, không phân biệt Admin). Nên việc kiểm Admin ở trên là lớp bảo vệ ở ỨNG DỤNG, không phải ở Rules.
// ════════════════════════════════════════════════════════════════════════════
var _attPurgeUi = {busy:false, serverMonths:null, serverOk:null, backup:{}, ask:null};

function attpYMText(ym){ var p = String(ym).split('-'); return p[1] + '/' + p[0]; }
function attpTodayYM(){ return todayStr().slice(0, 7); }
function attpToast(m, err){ try{ showToast(m, !!err); }catch(e){} }

// ── Đọc SERVER (nguồn đúng, không tin bộ nhớ cục bộ) ─────────────────────────
async function _attpShallow(path){
  var r = await fetch(await fbAppendAuth(fbUrl() + path + '.json?shallow=true'), {cache:'no-store'});
  if(!r.ok) throw new Error('HTTP ' + r.status);
  var v = await r.json();
  return (v && typeof v === 'object') ? Object.keys(v) : [];
}
// Dữ liệu 1 tháng trên server → {stats, raw}. Firebase trả khoá số liên tiếp dưới dạng MẢNG → chuẩn hoá bằng attNormalize.
async function _attpServerMonth(ym){
  var raw = await fbRead('/data/attendance/' + ym);
  var notes = await fbRead('/data/attMeta/months/' + ym + '/notes');
  var norm = {}; if(raw && typeof raw === 'object'){ var wrap = {}; wrap[ym] = raw; norm = attNormalize(wrap)[ym] || {}; }
  var nn = {}; if(notes && typeof notes === 'object') Object.keys(notes).forEach(function(w){ if(notes[w] != null && notes[w] !== '') nn[w] = String(notes[w]); });
  return attPurgeMonthStats(norm, nn);
}

// ── Điều kiện chặn: dữ liệu đang đồng bộ / giao dịch chưa hoàn tất ──────────────
function attPurgeBusyReason(){
  if(typeof fbOk === 'function' && !fbOk()) return 'Máy đang ở chế độ chỉ-cục-bộ (chưa kết nối Firebase) — không thể xoá an toàn.';
  if(typeof navigator !== 'undefined' && navigator.onLine === false) return 'Máy đang mất kết nối mạng.';
  if(typeof _pendingSaves !== 'undefined' && _pendingSaves > 0) return 'Đang đồng bộ dữ liệu lên máy chủ — thử lại sau vài giây.';
  if(typeof getDirtyFields === 'function'){ var d = getDirtyFields(); if(d.length) return 'Còn dữ liệu chưa đồng bộ lên máy chủ (' + d.join(', ') + ').'; }
  if(attPendingCount() > 0) return 'Còn ' + attPendingCount() + ' thay đổi chấm công/lịch chưa gửi lên máy chủ.';
  if(typeof _attFlushing !== 'undefined' && _attFlushing) return 'Đang gửi dữ liệu chấm công lên máy chủ.';
  if(typeof slQueueAny === 'function' && slQueueAny()) return 'Còn dữ liệu Số liệu chưa gửi lên máy chủ.';
  return '';
}
// Admin theo SERVER: đọc /data/users mới nhất, tìm đúng tài khoản đang đăng nhập, phải còn vai trò admin và đúng mật khẩu.
async function attPurgeVerifyAdminServer(password){
  var raw = await fbRead('/data/users');
  var arr = Array.isArray(raw) ? raw : Object.values(raw || {});
  var me = arr.find(function(u){ return u && currentUser && u.id === currentUser.id; });
  if(!me || me.role !== 'admin') return {ok:false, reason:'server-noperm'};
  if(!password) return {ok:false, reason:'nopw'};
  var good = false; try{ good = await verifyPassword(me, password); }catch(e){ good = false; }
  return good ? {ok:true} : {ok:false, reason:'badpw'};
}
var ATT_PURGE_FAIL_TEXT = {
  noperm:'Chỉ Quản trị viên (Admin) mới được xoá dữ liệu chấm công.', 'server-noperm':'Máy chủ không xác nhận tài khoản này là Admin — không xoá.',
  nopw:'Hãy nhập mật khẩu Admin để xác nhận.', badpw:'Mật khẩu không đúng.', badtext:'Chuỗi xác nhận chưa đúng.',
  offline:'Không có kết nối tới máy chủ — không xoá.', busy:'', nodata:'Tháng này không còn dữ liệu chấm công trên máy chủ.',
  changed:'Dữ liệu tháng này vừa thay đổi trên máy chủ (có người đang nhập). Hãy mở lại hộp thoại để xem số liệu mới.',
  network:'Máy chủ không nhận lệnh xoá — CHƯA XOÁ GÌ cả (lệnh xoá là nguyên tử). Kiểm tra mạng rồi thử lại.',
  'verify-failed':'Đã gửi lệnh nhưng kiểm tra lại trên máy chủ chưa khớp — hãy tải lại trang và kiểm tra.'
};
function attPurgeFailText(r){
  if(!r) return ''; if(r.reason && r.reason.indexOf('elig:') === 0) return ATT_PURGE_REASON_TEXT[r.reason.slice(5)] || 'Tháng này không được phép xoá.';
  return (r.reason === 'busy' ? r.detail : ATT_PURGE_FAIL_TEXT[r.reason]) || r.error || 'Không xoá được.';
}

// ── THỰC HIỆN XOÁ — mọi kiểm tra nằm ở ĐÂY (không phụ thuộc giao diện) ───────────
// opt: {typed, password, expect:{records,workers}}  →  {ok, reason, detail?, error?, stats?, marker?, verify?}
async function attPurgeRun(ym, opt){
  opt = opt || {};
  if(typeof isAdmin !== 'function' || !isAdmin()) return {ok:false, reason:'noperm'};
  var el = attPurgeEligibility(ym, attpTodayYM()); if(!el.ok) return {ok:false, reason:'elig:' + el.reason};
  if(String(opt.typed || '').trim().toUpperCase() !== attPurgeConfirmWord(ym)) return {ok:false, reason:'badtext'};
  if(_attPurgeUi.busy) return {ok:false, reason:'busy', detail:'Đang có một thao tác xoá khác đang chạy.'};
  _attPurgeUi.busy = true;
  try{
    var busy = attPurgeBusyReason();
    if(busy && attPendingCount() > 0 && /chưa gửi|Đang gửi/.test(busy)){ try{ await attFlush(); }catch(e){} busy = attPurgeBusyReason(); }   // thử đẩy nốt hàng đợi 1 lần
    if(busy) return {ok:false, reason: /kết nối|chỉ-cục-bộ/.test(busy) ? 'offline' : 'busy', detail:busy};
    var adm; try{ adm = await attPurgeVerifyAdminServer(opt.password); }catch(e){ return {ok:false, reason:'offline', error:e.message}; }
    if(!adm.ok) return {ok:false, reason:adm.reason};
    var stats; try{ stats = await _attpServerMonth(ym); }catch(e){ return {ok:false, reason:'offline', error:e.message}; }
    if(!stats.records && !stats.notes) return {ok:false, reason:'nodata'};
    if(opt.expect && (stats.records !== opt.expect.records || stats.workers !== opt.expect.workers)) return {ok:false, reason:'changed', stats:stats};
    var before; try{ before = await _attpShallow('/data/attendance'); }catch(e){ return {ok:false, reason:'offline', error:e.message}; }
    var plan = attPurgePlan(ym, stats, currentUser, Date.now());
    if(!attPurgePlanIsScoped(plan)) return {ok:false, reason:'network', error:'Lệnh xoá vượt phạm vi tháng đã chọn — đã chặn.'};
    var busy2 = attPurgeBusyReason(); if(busy2) return {ok:false, reason:'busy', detail:busy2};      // trạng thái có thể đổi trong lúc chờ mạng
    try{ await fbWrite(plan.base, plan.patch, 'PATCH'); }                                           // NGUYÊN TỬ: hoặc cả 3 nhánh, hoặc không gì cả
    catch(e){ return {ok:false, reason:'network', error:e.message}; }
    var after, verify, marker;
    try{
      after = await _attpShallow('/data/attendance'); verify = attPurgeVerifyAfter(ym, before, after);
      marker = await fbRead('/data/attMeta/purged/' + ym);
    }catch(e){ verify = {ok:false, error:e.message}; }
    // ── cập nhật bộ nhớ cục bộ (các máy khác nhận qua đồng bộ realtime) ──
    if(DB.attendance) delete DB.attendance[ym];
    var mm = _attMetaMonth(ym, false); if(mm && mm.notes) delete mm.notes;
    if(!DB.attMeta) DB.attMeta = {}; if(!DB.attMeta.purged) DB.attMeta.purged = {}; DB.attMeta.purged[ym] = plan.marker;
    _attPurgeStaleOutbox();
    _lastSyncedAttendanceSnapshot = flattenAttendance(DB.attendance);
    _attSaveMeta(); try{ lsSave(); }catch(e){}
    // ── nhật ký: chung (Nhật ký thao tác) + riêng của tháng (/attAudit) + dấu bền (/data/attMeta/purged) ──
    try{ log('Admin xoá dữ liệu chấm công tháng ' + attpYMText(ym), stats.records + ' bản ghi · ' + stats.workers + ' nhân viên · ' + stats.notes + ' ghi chú · ' + attPurgeFmtBytes(stats.bytes), ''); }catch(e){}
    attAuditPush(ym, {ty:'purge', m:'Admin xoá dữ liệu chấm công của tháng', c:stats.records, w:stats.workers, n:stats.notes, b:stats.bytes});
    attScheduleFlush(50);
    try{ if(typeof currentTab !== 'undefined' && currentTab === 'chamCong') renderChamCong(); else if(typeof scheduleUIRefresh === 'function') scheduleUIRefresh(false); }catch(e){}
    if(verify && !verify.ok) return {ok:false, reason:'verify-failed', stats:stats, marker:plan.marker, verify:verify, error:(verify.lostMonths && verify.lostMonths.length) ? 'Tháng khác bị ảnh hưởng: ' + verify.lostMonths.join(', ') : (verify.stillThere ? 'Tháng vẫn còn trên máy chủ' : verify.error)};
    return {ok:true, stats:stats, marker:plan.marker, verify:verify};
  } finally { _attPurgeUi.busy = false; }
}

// ── SAO LƯU: Excel + JSON (đọc từ SERVER, không phụ thuộc bộ lọc đang chọn trên màn hình) ──
function attPurgeBuildWorkbook(ExcelLib, ym, stats, workersList, actor, nowMs){
  var n = attDaysIn(ym), m = attpYMText(ym), wb = new ExcelLib.Workbook();
  var wmap = {}; (workersList || []).forEach(function(w){ if(w) wmap[w.id] = w; });
  var ids = Object.keys(stats.rows); Object.keys(stats.noteMap).forEach(function(w){ if(ids.indexOf(w) < 0) ids.push(w); });
  var order = {}; (workersList || []).forEach(function(w, i){ if(w) order[w.id] = i; });
  ids.sort(function(a, b){ var x = order[a] == null ? 1e9 : order[a], y = order[b] == null ? 1e9 : order[b]; return x - y; });
  var head = ['STT', 'Mã NV', 'Họ và tên', 'Bộ phận', 'Chức vụ']; for(var d = 1; d <= n; d++) head.push(String(d)); head.push('Tổng công', 'Giờ TC', 'Ghi chú');
  var rows = [['SAO LƯU BẢNG CHẤM CÔNG THÁNG ' + m], ['Xuất bởi ' + ((actor && actor.name) || '?') + ' lúc ' + new Date(nowMs || Date.now()).toLocaleString('vi-VN') + ' — tạo trước khi xoá dữ liệu tháng này'], [], head];
  ids.forEach(function(id, i){
    var w = wmap[id] || {}, row = stats.rows[id] || {}, ot = 0;
    Object.keys(row).forEach(function(k){ ot += parseCongValue(row[k]).ot; });
    var cells = []; for(var d2 = 1; d2 <= n; d2++) cells.push(row[d2] !== undefined ? String(row[d2]) : '');
    rows.push([i + 1, w.maNV || '', w.name || ('(đã xoá hồ sơ) ' + id), w.boPhan || '', w.chucVu || ''].concat(cells, [computeCongTotalStr(row), ot > 0 ? Math.round(ot * 10) / 10 + 'h' : '', stats.noteMap[id] || '']));
  });
  var widths = [5, 10, 24, 14, 14]; for(var k = 0; k < n; k++) widths.push(4.2); widths.push(10, 8, 30);
  var sunCols = []; for(var s = 1; s <= n; s++){ if(attIsSunday(ym, s)) sunCols.push(5 + s); }
  var ws = attAddSheet(wb, attSheetName('Cham cong ' + m.replace('/', '-')), rows, {widths:widths, mergeRows:[1, 2], hdr:4, hdrRows:1, last:rows.length, leftCols:[3, 4, 5, 5 + n + 3], sunCols:sunCols, freezeX:3, freezeY:4});
  return wb;
}
async function attPurgeExportExcel(ym){
  if(!isAdmin()) return false;
  try{
    var st = await _attpServerMonth(ym);
    if(!st.records && !st.notes){ attpToast('⚠️ Tháng ' + attpYMText(ym) + ' không có dữ liệu để sao lưu', true); return false; }
    if(!(await attExcelReady())) return false;
    var wb = attPurgeBuildWorkbook(window.ExcelJS, ym, st, DB.workers || [], currentUser, Date.now());
    await attDownloadWb(wb, 'ChamCong_' + ym + '_SAOLUU.xlsx');
    _attPurgeUi.backup[ym] = Object.assign(_attPurgeUi.backup[ym] || {}, {excel:Date.now(), records:st.records});
    attpToast('✅ Đã tải bản sao lưu Excel tháng ' + attpYMText(ym)); attpRefreshAsk(); return true;
  }catch(e){ attpToast('❌ Không tạo được bản sao lưu: ' + (e && e.message || e), true); return false; }
}
async function attPurgeExportJson(ym){
  if(!isAdmin()) return false;
  try{
    var st = await _attpServerMonth(ym);
    if(!st.records && !st.notes){ attpToast('⚠️ Tháng ' + attpYMText(ym) + ' không có dữ liệu để sao lưu', true); return false; }
    var obj = attPurgeBackupObject(ym, st, DB.workers || [], currentUser, Date.now());
    var blob = new Blob([JSON.stringify(obj, null, 1)], {type:'application/json'}), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'ChamCong_' + ym + '_SAOLUU.json'; document.body.appendChild(a); a.click();
    setTimeout(function(){ a.remove(); URL.revokeObjectURL(url); }, 1500);
    _attPurgeUi.backup[ym] = Object.assign(_attPurgeUi.backup[ym] || {}, {json:Date.now(), records:st.records});
    attpToast('✅ Đã tải bản sao lưu JSON tháng ' + attpYMText(ym)); attpRefreshAsk(); return true;
  }catch(e){ attpToast('❌ Không tạo được bản sao lưu: ' + (e && e.message || e), true); return false; }
}

// ════════════════════════════════════════════════════════════════════════════
// GIAO DIỆN
// ════════════════════════════════════════════════════════════════════════════
function _attpClose(id){ var el = document.getElementById(id); if(el) el.remove(); }
function attPurgeClose(){ if(_attPurgeUi.busy) return; _attpClose('attpAsk'); _attpClose('attpMain'); _attPurgeUi.ask = null; }
function _attpOverlay(id, html){
  _attpClose(id);
  var d = document.createElement('div'); d.id = id; d.className = 'attp-ov'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
  d.innerHTML = html; document.body.appendChild(d); return d;
}
function attpStatusBadge(r){
  if(r.blockReason === 'current') return '<span class="attp-badge attp-badge--warn">Tháng hiện tại</span>';
  if(r.blockReason === 'future')  return '<span class="attp-badge attp-badge--info">Tương lai</span>';
  return r.locked ? '<span class="attp-badge attp-badge--ok">Đã kết thúc · đã chốt</span>' : '<span class="attp-badge attp-badge--gray">Đã kết thúc</span>';
}
function attpListHtml(){
  var list = attPurgeListMonths(DB.attendance, DB.attMeta, attpTodayYM(), _attPurgeUi.serverMonths || []);
  var hist = attPurgeHistory(DB.attMeta);
  var total = list.reduce(function(s, r){ return s + r.bytes; }, 0), delable = list.filter(function(r){ return r.canDelete; }).reduce(function(s, r){ return s + r.bytes; }, 0);
  var net = _attPurgeUi.serverOk === false ? '<div class="attp-note attp-note--warn">⚠️ Không đọc được máy chủ — danh sách lấy từ bộ nhớ máy này. Chức năng xoá sẽ kiểm tra lại máy chủ trước khi chạy.</div>' : '';
  var rows = list.map(function(r){
    var q = "'" + r.ym + "'", can = r.canDelete && !r.notLoaded;
    var why = r.canDelete ? '' : (ATT_PURGE_REASON_TEXT[r.blockReason] || '');
    return '<tr>'
      + '<td data-l="Tháng"><b>' + attpYMText(r.ym) + '</b></td>'
      + '<td data-l="Nhân viên" class="attp-n">' + (r.notLoaded ? '—' : r.workers) + '</td>'
      + '<td data-l="Bản ghi" class="attp-n">' + (r.notLoaded ? '—' : r.records.toLocaleString('vi-VN')) + '</td>'
      + '<td data-l="Dung lượng ước tính" class="attp-n">' + (r.notLoaded ? '—' : attPurgeFmtBytes(r.bytes)) + '</td>'
      + '<td data-l="Trạng thái">' + attpStatusBadge(r) + '</td>'
      + '<td class="attp-act">'
      +   '<button class="attp-btn attp-btn--sm" onclick="attPurgeExportExcel(' + q + ')" title="Tải bản sao lưu Excel">📗 Excel</button>'
      +   '<button class="attp-btn attp-btn--sm" onclick="attPurgeExportJson(' + q + ')" title="Tải bản sao lưu JSON (khôi phục được)">💾 JSON</button>'
      +   '<button class="attp-btn attp-btn--sm attp-btn--danger" ' + (can ? '' : 'disabled ') + 'title="' + attEsc(why || 'Xoá dữ liệu chấm công tháng này') + '" onclick="attPurgeAsk(' + q + ')">🗑 Xoá</button>'
      + '</td></tr>';
  }).join('');
  var histHtml = hist.length ? '<div class="attp-h3">Lịch sử xoá</div><div class="attp-hist">' + hist.map(function(h){
    return '<div class="attp-hist-i"><b>' + attpYMText(h.ym) + '</b> · ' + attEsc(h.by) + ' · ' + attEsc(vnDateTimeShort(h.at)) + ' · ' + h.records.toLocaleString('vi-VN') + ' bản ghi · ' + h.workers + ' nhân viên · ' + attPurgeFmtBytes(h.bytes) + '</div>'; }).join('') + '</div>' : '';
  return net + (list.length ? '<div class="attp-tw"><table class="attp-table"><thead><tr><th>Tháng</th><th class="attp-n">Nhân viên</th><th class="attp-n">Bản ghi</th><th class="attp-n">Dung lượng ước tính</th><th>Trạng thái</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
      + '<div class="attp-sum">Tổng đang lưu: <b>' + attPurgeFmtBytes(total) + '</b> · có thể giải phóng (tháng đã kết thúc): <b>' + attPurgeFmtBytes(delable) + '</b></div>'
    : '<div class="attp-empty">Chưa có tháng nào có dữ liệu chấm công.</div>') + histHtml;
}
function attPurgeOpen(){
  if(typeof isAdmin !== 'function' || !isAdmin()){ attpToast('🔒 Chỉ Quản trị viên (Admin) mới dùng được chức năng này', true); return; }
  _attpOverlay('attpMain', '<div class="attp-box"><div class="attp-hd"><div><div class="attp-kicker">Quản trị · chỉ Admin</div><div class="attp-title">🗂 Quản lý dữ liệu chấm công</div></div>'
    + '<button class="attp-x" onclick="attPurgeClose()" aria-label="Đóng">✕</button></div>'
    + '<div class="attp-note">Xoá dữ liệu chấm công của các <b>tháng đã kết thúc</b> để giảm dung lượng. Chỉ xoá bảng công + ghi chú của <b>đúng tháng chọn</b> — '
    + 'hồ sơ nhân viên, tài khoản, phòng ban, ca, lịch làm việc, ngày lễ, cấu hình và các tháng khác được giữ nguyên. <b>Nên tải bản sao lưu trước khi xoá.</b></div>'
    + '<div id="attpList">' + attpListHtml() + '</div></div>');
  attPurgeRefresh();
}
async function attPurgeRefresh(){
  try{ _attPurgeUi.serverMonths = await _attpShallow('/data/attendance'); _attPurgeUi.serverOk = true; }
  catch(e){ _attPurgeUi.serverMonths = null; _attPurgeUi.serverOk = false; }
  var el = document.getElementById('attpList'); if(el) el.innerHTML = attpListHtml();
}

// ── Hộp thoại xác nhận xoá (2 tầng: xem số liệu + sao lưu → gõ chuỗi xác nhận + mật khẩu) ──
async function attPurgeAsk(ym){
  if(!isAdmin()){ attpToast('🔒 Chỉ Quản trị viên (Admin) mới được xoá dữ liệu chấm công', true); return; }
  var el = attPurgeEligibility(ym, attpTodayYM()); if(!el.ok){ attpToast('🚫 ' + ATT_PURGE_REASON_TEXT[el.reason], true); return; }
  _attPurgeUi.ask = {ym:ym, stats:null, loading:true, error:''};
  _attpOverlay('attpAsk', '<div class="attp-box attp-box--sm"><div class="attp-empty">⏳ Đang đọc số liệu tháng ' + attpYMText(ym) + ' trên máy chủ…</div></div>');
  try{ _attPurgeUi.ask.stats = await _attpServerMonth(ym); }catch(e){ _attPurgeUi.ask.error = 'Không đọc được máy chủ: ' + (e && e.message || e); }
  _attPurgeUi.ask.loading = false; attpRefreshAsk();
}
function attpRefreshAsk(){
  var a = _attPurgeUi.ask; if(!a || !document.getElementById('attpAsk')) return;
  var ym = a.ym, m = attpYMText(ym), st = a.stats, q = "'" + ym + "'";
  var keepT = (document.getElementById('attpTyped') || {}).value || '', keepP = (document.getElementById('attpPw') || {}).value || '', keepC = !!(document.getElementById('attpAck') || {}).checked;
  var body;
  if(a.error){ body = '<div class="attp-note attp-note--err">' + attEsc(a.error) + '</div>'; }
  else if(!st.records && !st.notes){ body = '<div class="attp-note">Tháng này không còn dữ liệu chấm công trên máy chủ.</div>'; }
  else {
    var bk = _attPurgeUi.backup[ym] || {}, saved = !!(bk.excel || bk.json);
    var busy = attPurgeBusyReason();
    body = '<div class="attp-warn"><b>⚠️ Sẽ xoá VĨNH VIỄN dữ liệu chấm công tháng ' + m + '</b> — không hoàn tác được.</div>'
      + '<div class="attp-stats"><div><b>' + st.workers + '</b><span>nhân viên</span></div><div><b>' + st.records.toLocaleString('vi-VN') + '</b><span>bản ghi (ô công)</span></div>'
      + '<div><b>' + st.notes + '</b><span>ghi chú</span></div><div><b>' + attPurgeFmtBytes(st.bytes) + '</b><span>dung lượng ước tính</span></div></div>'
      + '<ul class="attp-keep"><li>✅ <b>Giữ nguyên:</b> hồ sơ nhân viên, tài khoản &amp; phân quyền, phòng ban, ca, lịch làm việc, ngày lễ, cấu hình, dấu chốt kỳ, lịch sử sửa, và <b>mọi tháng khác</b>.</li></ul>'
      + (busy ? '<div class="attp-note attp-note--err">⛔ ' + attEsc(busy) + ' Chưa thể xoá.</div>' : '')
      + '<div class="attp-h3">1. Sao lưu trước khi xoá</div><div class="attp-row">'
      + '<button class="attp-btn" onclick="attPurgeExportExcel(' + q + ')">📗 Tải Excel' + (bk.excel ? ' ✓' : '') + '</button>'
      + '<button class="attp-btn" onclick="attPurgeExportJson(' + q + ')">💾 Tải JSON' + (bk.json ? ' ✓' : '') + '</button></div>'
      + '<label class="attp-chk"><input type="checkbox" id="attpAck" onchange="attpValidate()"' + (keepC ? ' checked' : '') + '> ' + (saved ? 'Tôi hiểu việc xoá này không thể hoàn tác.' : 'Tôi <b>chưa</b> tải bản sao lưu và vẫn hiểu việc xoá này không thể hoàn tác.') + '</label>'
      + '<div class="attp-h3">2. Xác nhận lần cuối</div>'
      + '<label class="attp-lbl">Gõ <code>' + attPurgeConfirmWord(ym) + '</code> để xác nhận</label><input id="attpTyped" class="attp-inp" autocomplete="off" spellcheck="false" oninput="attpValidate()" value="' + attEsc(keepT) + '">'
      + '<label class="attp-lbl">Mật khẩu Admin của bạn (' + attEsc((currentUser && (currentUser.username || currentUser.name)) || '') + ')</label><input id="attpPw" type="password" class="attp-inp" autocomplete="current-password" oninput="attpValidate()" value="' + attEsc(keepP) + '">'
      + '<div id="attpMsg" class="attp-msg"></div>';
  }
  var canGo = st && (st.records || st.notes) && !a.error;
  var h = '<div class="attp-box attp-box--sm"><div class="attp-hd"><div><div class="attp-kicker attp-kicker--red">Xoá dữ liệu</div><div class="attp-title">🗑 Tháng ' + m + '</div></div>'
    + '<button class="attp-x" onclick="attPurgeCancelAsk()" aria-label="Đóng">✕</button></div>' + body
    + '<div class="attp-ft"><button class="attp-btn attp-btn--ghost" onclick="attPurgeCancelAsk()">Huỷ</button>'
    + (canGo ? '<button id="attpGo" class="attp-btn attp-btn--danger attp-btn--pri" disabled onclick="attPurgeSubmit()">🗑 Xoá vĩnh viễn tháng ' + m + '</button>' : '') + '</div></div>';
  var ov = document.getElementById('attpAsk'); ov.innerHTML = h;
  if(canGo){ attpValidate(); var t = document.getElementById('attpTyped'); if(t && keepT) try{ t.focus(); }catch(e){} }
}
function attPurgeCancelAsk(){ if(_attPurgeUi.busy) return; _attpClose('attpAsk'); _attPurgeUi.ask = null; }
function attpValidate(){
  var a = _attPurgeUi.ask; if(!a) return; var go = document.getElementById('attpGo'); if(!go) return;
  var typed = String((document.getElementById('attpTyped') || {}).value || '').trim().toUpperCase(), pw = (document.getElementById('attpPw') || {}).value || '', ack = !!(document.getElementById('attpAck') || {}).checked;
  go.disabled = !(typed === attPurgeConfirmWord(a.ym) && pw.length > 0 && ack && !attPurgeBusyReason() && !_attPurgeUi.busy);
}
async function attPurgeSubmit(){
  var a = _attPurgeUi.ask; if(!a || !a.stats) return;
  var go = document.getElementById('attpGo'), msg = document.getElementById('attpMsg');
  var typed = (document.getElementById('attpTyped') || {}).value || '', pw = (document.getElementById('attpPw') || {}).value || '';
  if(go){ go.disabled = true; go.textContent = '⏳ Đang kiểm tra và xoá…'; }
  var r = await attPurgeRun(a.ym, {typed:typed, password:pw, expect:{records:a.stats.records, workers:a.stats.workers}});
  if(r.ok){
    var s = r.stats; _attPurgeUi.ask = null; _attpClose('attpAsk');
    attpToast('🗑 Đã xoá dữ liệu chấm công tháng ' + attpYMText(a.ym) + ': ' + s.records.toLocaleString('vi-VN') + ' bản ghi · ' + s.workers + ' nhân viên');
    attPurgeRefresh(); return;
  }
  if(r.reason === 'changed' && r.stats){ a.stats = r.stats; }
  if(r.reason === 'changed' || r.reason === 'nodata'){ attpRefreshAsk(); var m2 = document.getElementById('attpMsg'); if(m2) m2.textContent = '⚠️ ' + attPurgeFailText(r); return; }
  if(go){ go.textContent = '🗑 Xoá vĩnh viễn tháng ' + attpYMText(a.ym); }
  if(msg){ msg.textContent = '⛔ ' + attPurgeFailText(r); }
  if(r.reason === 'badpw'){ var p = document.getElementById('attpPw'); if(p){ p.value = ''; try{ p.focus(); }catch(e){} } }
  attpValidate();
  if(r.reason === 'verify-failed'){ attPurgeRefresh(); }
}
document.addEventListener('keydown', function(e){
  if(e.key !== 'Escape') return;
  if(document.getElementById('attpAsk')) attPurgeCancelAsk(); else if(document.getElementById('attpMain')) attPurgeClose();
});

// ── Gắn nút (chỉ Admin) + báo "tháng này đã bị xoá dữ liệu" trên tab Chấm công ──
(function(){
  if(typeof renderChamCong !== 'function') return;
  var _orig = renderChamCong;
  renderChamCong = function(){
    _orig.apply(this, arguments);
    try{
      if(!document.querySelector('.att2')) return;
      var ym = curYM(), p = attPurgedInfo(DB.attMeta, ym);
      var head = document.querySelector('.att2 .att2-head');
      if(p && head && !document.getElementById('attpBanner')){
        head.insertAdjacentHTML('afterend', '<div id="attpBanner" class="att2-info">🗂 Dữ liệu chấm công tháng ' + attpYMText(ym) + ' đã được <b>' + attEsc(p.by || '?') + '</b> xoá lúc ' + attEsc(vnDateTimeShort(p.at)) + ' (' + (p.records || 0).toLocaleString('vi-VN') + ' bản ghi) để giải phóng dung lượng. Bảng bên dưới chỉ gồm dữ liệu nhập sau thời điểm đó.</div>');
      }
      if(typeof isAdmin === 'function' && isAdmin()){
        var tools = document.querySelector('.att2-tools');
        if(tools && !document.getElementById('attpBtn')){
          var b = document.createElement('button'); b.id = 'attpBtn'; b.className = 'set-btn att2-btn'; b.textContent = '🗂 Quản lý dữ liệu chấm công'; b.onclick = attPurgeOpen; tools.appendChild(b);
        }
      }
    }catch(e){}
  };
})();
