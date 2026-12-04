// src/modules/attendance/attendance-purge-core.js — v2.9.2 (MỚI)
// ════════════════════════════════════════════════════════════════════════════
// QUẢN LÝ DỮ LIỆU CHẤM CÔNG THEO THÁNG — LOGIC THUẦN (không DOM, không mạng, không ghi dữ liệu)
//
// Cấu trúc dữ liệu liên quan (KHÔNG đổi):
//   /data/attendance/{YYYY-MM}/{workerId}/{ngày}   ← DỮ LIỆU CHẤM CÔNG của tháng (bị xoá)
//   /data/attMeta/months/{YYYY-MM}/notes/{wid}     ← ghi chú theo người-tháng (xoá cùng tháng)
//   /data/attMeta/months/{YYYY-MM}/lock            ← dấu chốt kỳ (GIỮ NGUYÊN)
//   /data/attMeta/purged/{YYYY-MM}                 ← DẤU ĐÃ XOÁ (MỚI): ai · lúc nào · bao nhiêu bản ghi.
//                                                    Đồng thời là "bia mộ" chặn máy offline cũ ghi sống lại.
//
// KHÔNG BAO GIỜ đụng tới: hồ sơ nhân viên, tài khoản/phân quyền, phòng ban, ca, lịch làm việc,
// ngày lễ (/data/attMeta/holidays), mật khẩu chấm công (/data/attMeta/pw), cấu hình, tháng khác.
// Phạm vi xoá được CỐ ĐỊNH ở attPurgePlan() — chỉ 2 nhánh con của đúng 1 tháng.
// ════════════════════════════════════════════════════════════════════════════

// Tháng đã kết thúc = tháng nằm TRƯỚC tháng hiện tại. Tháng hiện tại và tương lai bị cấm xoá.
// Trả {ok, reason}: reason = 'badym' | 'current' | 'future'
function attPurgeEligibility(ym, todayYM){
  if(typeof attValidYM === 'function' ? !attValidYM(ym) : !/^\d{4}-(0[1-9]|1[0-2])$/.test(ym || '')) return {ok:false, reason:'badym'};
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(todayYM || '')) return {ok:false, reason:'badym'};
  if(ym === todayYM) return {ok:false, reason:'current'};
  if(ym > todayYM) return {ok:false, reason:'future'};
  return {ok:true};
}
var ATT_PURGE_REASON_TEXT = {
  badym:   'Tháng không hợp lệ.',
  current: 'Không được xoá tháng hiện tại.',
  future:  'Không được xoá tháng tương lai.'
};

// Độ dài UTF-8 (byte) của một giá trị JSON — dùng làm "dung lượng ước tính" (Firebase tính theo JSON).
function attPurgeBytes(v){
  var s = JSON.stringify(v === undefined ? null : v);
  if(typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
  var n = 0; for(var i = 0; i < s.length; i++){ var c = s.charCodeAt(i); n += c < 0x80 ? 1 : c < 0x800 ? 2 : (c >= 0xD800 && c <= 0xDBFF ? (i++, 4) : 3); }
  return n;
}
function attPurgeFmtBytes(b){
  b = Number(b) || 0;
  if(b < 1024) return b + ' B';
  if(b < 1024 * 1024) return (b / 1024).toFixed(b < 10240 ? 1 : 0) + ' KB';
  return (b / 1024 / 1024).toFixed(2) + ' MB';
}

// Thống kê 1 tháng từ dữ liệu THÔ (đã chuẩn hoá: {wid:{ngày:'giá trị'}}) và ghi chú {wid:'text'}.
//   workers  = số nhân viên có ≥ 1 ô công không rỗng
//   records  = số ô công không rỗng (mỗi ô là 1 nút dữ liệu trên Firebase)
//   notes    = số ghi chú người-tháng sẽ bị xoá cùng
//   bytes    = dung lượng JSON ước tính của 2 nhánh sẽ bị xoá
function attPurgeMonthStats(monthRows, notes){
  var workers = 0, records = 0, clean = {};
  Object.keys(monthRows || {}).forEach(function(wid){
    var r = monthRows[wid]; if(!r || typeof r !== 'object') return;
    var n = 0, row = {};
    Object.keys(r).forEach(function(d){ var v = r[d]; if(v !== null && v !== undefined && v !== ''){ n++; row[d] = String(v); } });
    if(n){ workers++; records += n; clean[wid] = row; }
  });
  var nn = 0, cn = {};
  Object.keys(notes || {}).forEach(function(w){ var t = notes[w]; if(t !== null && t !== undefined && t !== ''){ nn++; cn[w] = String(t); } });
  return {workers:workers, records:records, notes:nn, bytes:attPurgeBytes(clean) + attPurgeBytes(cn), rows:clean, noteMap:cn};
}

// Danh sách các tháng có dữ liệu (mới nhất trước) — từ bộ nhớ (DB.attendance + attMeta).
// extraYMs: các tháng server báo có nhưng chưa có trong bộ nhớ (hiếm) → hiện với cờ notLoaded.
function attPurgeListMonths(att, meta, todayYM, extraYMs){
  var set = {};
  Object.keys(att || {}).forEach(function(ym){ if(/^\d{4}-\d{2}$/.test(ym)) set[ym] = 1; });
  var out = [];
  Object.keys(set).forEach(function(ym){
    var m = meta && meta.months && meta.months[ym];
    var st = attPurgeMonthStats(att[ym], m && m.notes);
    if(!st.records && !st.notes) return;                    // tháng rỗng: không liệt kê
    out.push(attPurgeRow(ym, st, meta, todayYM, false));
  });
  (extraYMs || []).forEach(function(ym){
    if(set[ym] || !/^\d{4}-\d{2}$/.test(ym)) return;
    out.push(attPurgeRow(ym, {workers:0, records:0, notes:0, bytes:0}, meta, todayYM, true));
  });
  out.sort(function(a, b){ return a.ym < b.ym ? 1 : a.ym > b.ym ? -1 : 0; });
  return out;
}
function attPurgeRow(ym, st, meta, todayYM, notLoaded){
  var el = attPurgeEligibility(ym, todayYM);
  var m = meta && meta.months && meta.months[ym];
  return {ym:ym, workers:st.workers, records:st.records, notes:st.notes, bytes:st.bytes, notLoaded:!!notLoaded,
          canDelete:el.ok, blockReason:el.ok ? '' : el.reason, locked:!!(m && m.lock), lock:(m && m.lock) || null};
}
// Các tháng đã bị xoá (từ dấu /data/attMeta/purged) — mới nhất trước, để hiện "lịch sử xoá".
function attPurgeHistory(meta){
  var p = (meta && meta.purged) || {}, out = [];
  Object.keys(p).forEach(function(ym){ var x = p[ym]; if(x && typeof x === 'object') out.push({ym:ym, at:x.at||0, by:x.by||'', records:x.records||0, workers:x.workers||0, notes:x.notes||0, bytes:x.bytes||0}); });
  out.sort(function(a, b){ return (b.at||0) - (a.at||0); });
  return out;
}
function attPurgedInfo(meta, ym){ var p = meta && meta.purged && meta.purged[ym]; return (p && typeof p === 'object') ? p : null; }

// ── Lệnh xoá — MỘT lần PATCH nhiều đường dẫn tại /data (Firebase cập nhật NGUYÊN TỬ: hoặc xong cả 3, hoặc không gì cả) ──
//   attendance/{ym}               = null   → xoá toàn bộ ô công của đúng tháng này
//   attMeta/months/{ym}/notes     = null   → xoá ghi chú người-tháng của đúng tháng này (KHÔNG đụng lock / lastUnlock)
//   attMeta/purged/{ym}           = dấu    → ai · lúc nào · bao nhiêu bản ghi (nhật ký bền, đồng bộ mọi máy)
// Mọi khoá đều được dựng từ ym ĐÃ KIỂM TRA định dạng chặt (^\d{4}-\d{2}$) nên không thể chứa "/" hay ký tự lạ.
function attPurgePlan(ym, stats, actor, nowMs){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym || '')) throw new Error('Tháng không hợp lệ: ' + ym);
  var marker = {at:nowMs || Date.now(), by:String(actor && actor.name || '?').slice(0, 80), uid:String(actor && actor.id || ''),
                records:stats.records|0, workers:stats.workers|0, notes:stats.notes|0, bytes:stats.bytes|0};
  var patch = {};
  patch['attendance/' + ym] = null;
  patch['attMeta/months/' + ym + '/notes'] = null;
  patch['attMeta/purged/' + ym] = marker;
  return {ym:ym, base:'/data', patch:patch, marker:marker, touches:Object.keys(patch)};
}
// Chốt an toàn tĩnh: mọi đường dẫn trong lệnh phải nằm trong đúng 3 nhánh của tháng đã chọn.
function attPurgePlanIsScoped(plan){
  var ym = plan.ym, ok = ['attendance/' + ym, 'attMeta/months/' + ym + '/notes', 'attMeta/purged/' + ym];
  return plan.touches.length === 3 && plan.touches.every(function(k){ return ok.indexOf(k) >= 0; });
}

// Sau khi xoá: kiểm tra trên SERVER — tháng đã biến mất, các tháng khác còn nguyên (so khoá trước/sau).
// beforeKeys/afterKeys: mảng khoá tháng dưới /data/attendance (đọc ?shallow=true).
function attPurgeVerifyAfter(ym, beforeKeys, afterKeys){
  var b = (beforeKeys || []).filter(function(k){ return k !== ym; }).sort(), a = (afterKeys || []).slice().sort();
  var stillThere = a.indexOf(ym) >= 0;
  var lost = b.filter(function(k){ return a.indexOf(k) < 0; });          // tháng khác bị mất (KHÔNG được xảy ra)
  var added = a.filter(function(k){ return b.indexOf(k) < 0; });         // tháng mới do máy khác vừa chấm (bình thường)
  return {ok:!stillThere && !lost.length, stillThere:stillThere, lostMonths:lost, addedMonths:added};
}

// ── Chặn "sống lại" từ máy offline/cache cũ ───────────────────────────────
// Thao tác trong hàng đợi (outbox) tạo TRƯỚC thời điểm xoá, thuộc tháng đã xoá → bỏ (không gửi lên).
// Thao tác tạo SAU thời điểm xoá (người dùng cố ý nhập lại) → giữ.
function attPurgeIsStaleOp(op, meta){
  if(!op || !op.ym) return false;
  if(op.kind !== 'cell' && op.kind !== 'note') return false;
  var p = attPurgedInfo(meta, op.ym); if(!p) return false;
  return (op.ts || 0) < (p.at || 0);
}
// Ô cục bộ chưa có trên server thuộc tháng đã xoá → KHÔNG được "bổ sung" lên server (mergeAndSaveAttendance).
function attPurgeBlocksLocalCell(meta, ym){ return !!attPurgedInfo(meta, ym); }

// ── Bản sao lưu JSON đầy đủ (khôi phục thủ công được) ────────────────────
function attPurgeBackupObject(ym, stats, workersList, actor, nowMs){
  var ids = {}; Object.keys(stats.rows || {}).forEach(function(w){ ids[w] = 1; }); Object.keys(stats.noteMap || {}).forEach(function(w){ ids[w] = 1; });
  var ws = (workersList || []).filter(function(w){ return w && ids[w.id]; }).map(function(w){ return {id:w.id, maNV:w.maNV||'', name:w.name||'', boPhan:w.boPhan||'', chucVu:w.chucVu||''}; });
  return {type:'dongphuong-attendance-backup', version:1, month:ym, exportedAt:nowMs || Date.now(), exportedBy:(actor && actor.name) || '?',
          counts:{workers:stats.workers, records:stats.records, notes:stats.notes}, attendance:stats.rows, notes:stats.noteMap, workers:ws,
          restoreHint:'Khôi phục: ghi lại "attendance" vào /data/attendance/' + ym + ' và "notes" vào /data/attMeta/months/' + ym + '/notes.'};
}
function attPurgeConfirmWord(ym){ return 'XOA ' + ym; }
