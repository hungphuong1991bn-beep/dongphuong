// src/modules/hr/hr-leave-ui.js — v2.16.0: GIAO DIỆN mục "Nghỉ phép" của tab Nhân sự (thiết kế lại theo phong cách ERP)
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Chỉ lo TRÌNH BÀY: thẻ KPI · bộ lọc · bảng danh sách · menu thao tác ⋮ · cửa sổ chi tiết/chỉnh sửa/duyệt/từ chối.
// Nghiệp vụ (lưu/sửa/xóa/duyệt, phân quyền, nhật ký, đồng bộ) vẫn ở hr-leave-discipline.js + hr-leave-ext.js + hr-perm.js,
// KHÔNG đổi: file này chỉ gọi lại các hàm đó (approveNghiPhep, saveNghiPhep, deleteNghiPhep, npRowPerms…).
// Số liệu KPI tính trực tiếp từ DB.nghiPhep mỗi lần vẽ — không có số giả, không lưu trùng.
// Menu ⋮ dùng thành phần dùng chung dpActionMenu() (components/shared/ActionMenu.js); style: styles/hr-leave.css + action-menu.css.

// ── Biểu tượng SVG (nét 2px, kế thừa màu chữ) ──
const NP_IC = (function(){
  const svg = function(p, extra){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + p + '</svg>'; };
  return {
    more:  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg>',
    eye:   svg('<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
    edit:  svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/>'),
    check: svg('<path d="M20 6L9 17l-5-5"/>'),
    x:     svg('<path d="M18 6L6 18M6 6l12 12"/>'),
    trash: svg('<path d="M3 6h18"/><path d="M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/>'),
    plus:  svg('<path d="M12 5v14M5 12h14"/>'),
    search:svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
    file:  svg('<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    okc:   svg('<path d="M22 11.1V12a10 10 0 11-5.9-9.1"/><path d="M22 4L12 14.01l-3-3"/>'),
    noc:   svg('<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/>'),
    sun:   svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    cal:   svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>')
  };
})();

// ── Tiện ích định dạng (không dùng new Date(chuỗi) để khỏi lệch múi giờ) ──
function npFmtDate(s){ const p = nsParseYMD(s); return p ? (String(p.d).padStart(2, '0') + '/' + String(p.m).padStart(2, '0') + '/' + p.y) : (s ? nsEsc(String(s)) : '—'); }
function npFmtDateTime(ts){ if(!ts) return ''; const d = new Date(ts); if(isNaN(d)) return ''; const z = n => String(n).padStart(2, '0'); return z(d.getHours()) + ':' + z(d.getMinutes()) + ' · ' + z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear(); }
// id đặt trong onclick="...'ID'..." → escape cả ký tự JS lẫn HTML
function npAttr(id){ return nsEsc(String(id == null ? '' : id).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); }
function npInitials(name){ return typeof workerInitials === 'function' ? workerInitials(name) : String(name || '?').trim().slice(0, 1).toUpperCase(); }
function npFindLeave(id){ return (DB.nghiPhep || []).find(k => k.id === id) || null; }
function npStatusOf(k){ return (k && k.status) || 'Chờ duyệt'; }
const NP_ST_CLASS = {'Chờ duyệt': 'pending', 'Đã duyệt': 'approved', 'Từ chối': 'rejected'};
function npStatusBadge(st){ return '<span class="np-st np-st-' + (NP_ST_CLASS[st] || 'pending') + '"><span class="np-dot"></span>' + nsEsc(st) + '</span>'; }

// ═════════════ THẺ KPI ═════════════
function hrLeaveStats(){
  const all = DB.nghiPhep || [];
  let pending = 0, approved = 0, rejected = 0;
  all.forEach(k => { const st = npStatusOf(k); if(st === 'Chờ duyệt') pending++; else if(st === 'Đã duyệt') approved++; else if(st === 'Từ chối') rejected++; });
  return {total: all.length, pending: pending, approved: approved, rejected: rejected, now: nsOnLeaveTodayIds().size};   // "Đang nghỉ" = số người nghỉ hôm nay (cùng cách tính với thẻ ở đầu tab Nhân sự)
}
function hrLeaveKpiHtml(){
  const s = hrLeaveStats(), F = _npFilter;
  const cards = [
    {key: 'all',      label: 'Tổng đơn nghỉ phép', val: s.total,    ic: NP_IC.file, tone: 'slate', on: npFilterIsDefault()},
    {key: 'pending',  label: 'Chờ duyệt',          val: s.pending,  ic: NP_IC.clock, tone: 'amber', on: F.status === 'Chờ duyệt' && !F.now},
    {key: 'approved', label: 'Đã duyệt',           val: s.approved, ic: NP_IC.okc,  tone: 'green', on: F.status === 'Đã duyệt' && !F.now},
    {key: 'rejected', label: 'Từ chối',            val: s.rejected, ic: NP_IC.noc,  tone: 'red',   on: F.status === 'Từ chối' && !F.now},
    {key: 'now',      label: 'Đang nghỉ hôm nay',  val: s.now,      ic: NP_IC.sun,  tone: 'teal',  on: !!F.now}
  ];
  return cards.map(c => '<button type="button" class="np-kpi np-t-' + c.tone + (c.on ? ' on' : '') + '" aria-pressed="' + (c.on ? 'true' : 'false') + '" onclick="npKpiClick(\'' + c.key + '\')" title="' + (c.key === 'all' ? 'Xem tất cả đơn' : 'Lọc: ' + c.label) + '">' +
    '<span class="np-kpi-ic">' + c.ic + '</span><span class="np-kpi-tx"><span class="np-kpi-val">' + c.val + '</span><span class="np-kpi-lbl">' + c.label + '</span></span></button>').join('');
}
function npKpiClick(key){
  if(key === 'all') _npFilter = npFilterDefault();
  else if(key === 'now'){ _npFilter.now = !_npFilter.now; if(_npFilter.now) _npFilter.status = 'all'; }
  else {
    const st = key === 'pending' ? 'Chờ duyệt' : (key === 'approved' ? 'Đã duyệt' : 'Từ chối');
    _npFilter.now = false;
    _npFilter.status = (_npFilter.status === st) ? 'all' : st;   // bấm lại thẻ đang chọn = bỏ lọc
  }
  npRefreshList();
}
// Đồng bộ thẻ KPI + các ô lọc với _npFilter (không đụng ô đang gõ để không mất con trỏ)
function hrLeaveKpiRefresh(){
  const k = document.getElementById('npKpi'); if(k) k.innerHTML = hrLeaveKpiHtml();
  const F = _npFilter, set = (id, v) => { const e = document.getElementById(id); if(e && e.value !== v && document.activeElement !== e) e.value = v; };
  set('npFilterQ', F.q || ''); set('npFilterDept', F.dept || 'all'); set('npFilterStatus', F.status || 'all'); set('npFilterFrom', F.from || ''); set('npFilterTo', F.to || '');
  const c = document.getElementById('npFilterClear'); if(c) c.disabled = npFilterIsDefault();
}

// ═════════════ KHUNG MỤC NGHỈ PHÉP (thẻ KPI + bộ lọc + danh sách) ═════════════
function hrLeavePanelHtml(o){
  o = o || {};
  const F = _npFilter, canCreate = !!o.leaveForm;
  const opt = (v, label, cur) => '<option value="' + nsEsc(v) + '"' + (cur === v ? ' selected' : '') + '>' + nsEsc(label) + '</option>';
  return '<div class="card np-card">' +
    '<div class="np-top"><div><div class="np-h1">Quản lý nghỉ phép</div><div class="np-h2">Theo dõi, duyệt và quản lý đơn nghỉ phép của nhân viên</div></div>' +
      (canCreate ? '<button type="button" class="np-btn np-btn-primary" onclick="openNghiPhepForm()">' + NP_IC.plus + '<span>Tạo đơn nghỉ phép</span></button>' : '') + '</div>' +
    '<div class="np-kpis" id="npKpi">' + hrLeaveKpiHtml() + '</div>' +
    '<div class="np-filters" id="npFilterBar" role="search">' +
      '<label class="np-ctl np-ctl-q"><span class="np-ctl-l">Tìm kiếm</span><span class="np-q">' + NP_IC.search + '<input id="npFilterQ" class="field-inp" type="search" autocomplete="off" placeholder="Tên hoặc mã nhân viên…" value="' + nsEsc(F.q) + '" oninput="npSetFilter(\'q\', this.value)"></span></label>' +
      '<label class="np-ctl"><span class="np-ctl-l">Phòng ban</span><select id="npFilterDept" class="field-inp" onchange="npSetFilter(\'dept\', this.value)">' + opt('all', 'Tất cả phòng ban', F.dept) + nsDeptList().map(d => opt(d, d, F.dept)).join('') + '</select></label>' +
      '<label class="np-ctl"><span class="np-ctl-l">Trạng thái</span><select id="npFilterStatus" class="field-inp" onchange="npSetFilter(\'status\', this.value)">' + opt('all', 'Tất cả trạng thái', F.status) + opt('Chờ duyệt', 'Chờ duyệt', F.status) + opt('Đã duyệt', 'Đã duyệt', F.status) + opt('Từ chối', 'Từ chối', F.status) + '</select></label>' +
      '<label class="np-ctl"><span class="np-ctl-l">Từ ngày</span><input id="npFilterFrom" class="field-inp" type="date" value="' + nsEsc(F.from) + '" onchange="npSetFilter(\'from\', this.value)" title="Đơn nghỉ có ngày nằm trong khoảng này"></label>' +
      '<label class="np-ctl"><span class="np-ctl-l">Đến ngày</span><input id="npFilterTo" class="field-inp" type="date" value="' + nsEsc(F.to) + '" onchange="npSetFilter(\'to\', this.value)" title="Đơn nghỉ có ngày nằm trong khoảng này"></label>' +
      '<button type="button" id="npFilterClear" class="np-btn np-btn-ghost np-clear" onclick="npResetFilter()"' + (npFilterIsDefault() ? ' disabled' : '') + '>' + NP_IC.x + '<span>Xóa bộ lọc</span></button>' +
    '</div>' +
    '<div id="nghiPhepList">' + renderNghiPhepList() + '</div>' +
    '<div id="hrLeaveSummary" class="np-extra"></div>' +
  '</div>';
}

// ═════════════ BẢNG DANH SÁCH ═════════════
function npTriggerHtml(k, name){
  const id = npAttr(k.id);
  return '<button type="button" class="am-trigger" data-am-for="np-' + nsEsc(k.id) + '" aria-haspopup="menu" aria-expanded="false" aria-label="Thao tác đơn nghỉ phép của ' + nsEsc(name) + '" title="Thao tác" onclick="npOpenRowMenu(event,\'' + id + '\')">' + NP_IC.more + '</button>';
}
function npRowHtml(k, wm, today){
  const w = wm.get(k.workerId) || null, st = npStatusOf(k), id = npAttr(k.id);
  const name = k.workerName || (w && w.name) || '(Nhân viên đã xóa)', days = nsLeaveDays(k);
  return '<tr class="np-row" data-id="' + nsEsc(k.id) + '" onclick="npRowClick(event,\'' + id + '\')">' +
    '<td class="c-emp" data-label="Nhân viên"><div class="np-emp"><span class="np-av" aria-hidden="true">' + nsEsc(npInitials(name)) + '</span><span class="np-emp-tx"><b>' + nsEsc(name) + '</b>' + (npIsOnLeaveNow(k, today) ? '<span class="np-pill np-pill-now">Đang nghỉ</span>' : '') + '</span></div></td>' +
    '<td class="c-code" data-label="Mã NV">' + nsEsc((w && w.maNV) || '—') + '</td>' +
    '<td class="c-dept" data-label="Phòng ban">' + nsEsc((w && (w.boPhan || '').trim()) || '—') + '</td>' +
    '<td class="c-type" data-label="Loại nghỉ phép">' + nsEsc(k.loai || '—') + '</td>' +
    '<td class="c-from" data-label="Từ ngày">' + npFmtDate(k.fromDate) + '</td>' +
    '<td class="c-to" data-label="Đến ngày">' + npFmtDate(k.toDate || k.fromDate) + '</td>' +
    '<td class="c-days" data-label="Số ngày nghỉ">' + (days || '—') + '</td>' +
    '<td class="c-reason" data-label="Lý do">' + (k.lydo ? nsEsc(k.lydo) : '<span class="np-muted">—</span>') + '</td>' +
    '<td class="c-sent" data-label="Ngày gửi đơn">' + npFmtDate(k.createdAt) + '</td>' +
    '<td class="c-status" data-label="Trạng thái">' + npStatusBadge(st) + '</td>' +
    '<td class="c-act">' + npTriggerHtml(k, name) + '</td></tr>';
}
function npEmptyHtml(kind){
  if(kind === 'none') return '<div class="np-empty">' + NP_IC.cal + '<div class="np-empty-t">Chưa có đơn nghỉ phép nào</div><div class="np-empty-s">Các đơn nghỉ phép sẽ hiển thị tại đây sau khi được tạo.</div></div>';
  return '<div class="np-empty">' + NP_IC.search + '<div class="np-empty-t">Không có đơn nào khớp bộ lọc</div><div class="np-empty-s">Thử đổi điều kiện lọc hoặc xóa bộ lọc để xem tất cả đơn.</div><button type="button" class="np-btn np-btn-ghost" onclick="npResetFilter()">' + NP_IC.x + '<span>Xóa bộ lọc</span></button></div>';
}
function renderNghiPhepList(){
  const all = DB.nghiPhep || [];
  if(all.length === 0) return npEmptyHtml('none');
  const list = npFilteredList();
  if(list.length === 0) return npEmptyHtml('filter');
  const wm = npWorkerMap(), today = todayStr();
  const daysApproved = list.filter(k => k.status === 'Đã duyệt').reduce((s, k) => s + nsLeaveDays(k), 0);
  const nCho = list.filter(k => npStatusOf(k) === 'Chờ duyệt').length;
  return '<div class="np-resultbar">' + list.length + ' đơn' + (list.length !== all.length ? ' / ' + all.length : '') + ' · ' + nCho + ' chờ duyệt · <b>' + daysApproved + '</b> ngày nghỉ đã duyệt</div>' +
    '<div class="np-tablewrap"><table class="np-table"><thead><tr>' +
      '<th class="c-emp">Nhân viên</th><th class="c-code">Mã NV</th><th class="c-dept">Phòng ban</th><th class="c-type">Loại nghỉ phép</th><th class="c-from">Từ ngày</th><th class="c-to">Đến ngày</th>' +
      '<th class="c-days">Số ngày</th><th class="c-reason">Lý do</th><th class="c-sent">Ngày gửi đơn</th><th class="c-status">Trạng thái</th><th class="c-act">Thao tác</th>' +
    '</tr></thead><tbody>' + list.map(k => npRowHtml(k, wm, today)).join('') + '</tbody></table></div>';
}
// Bấm vào dòng (không phải nút/liên kết) → xem chi tiết
function npRowClick(ev, id){ if(ev && ev.target && ev.target.closest && ev.target.closest('button,a,input,select,textarea')) return; npViewDetail(id); }

// ═════════════ MENU THAO TÁC ⋮ (dpActionMenu) ═════════════
function npOpenRowMenu(ev, id){
  if(ev && ev.stopPropagation) ev.stopPropagation();
  const k = npFindLeave(id); if(!k) return;
  const P = npRowPerms(k), a = npAttr(id), it = [];
  it.push({label: 'Xem chi tiết', icon: NP_IC.eye, tone: 'neutral', onclick: "npViewDetail('" + a + "')"});
  if(P.edit) it.push({label: 'Chỉnh sửa', icon: NP_IC.edit, tone: 'blue', onclick: "editNghiPhep('" + a + "')"});
  if(P.approve || P.reject) it.push({divider: true});
  if(P.approve) it.push({label: 'Duyệt đơn', icon: NP_IC.check, tone: 'green', onclick: "npAskApprove('" + a + "')"});
  if(P.reject) it.push({label: 'Từ chối', icon: NP_IC.noc, tone: 'orange', onclick: "npAskReject('" + a + "')"});
  if(P.del){ it.push({divider: true}); it.push({label: 'Xóa', icon: NP_IC.trash, tone: 'red', onclick: "deleteNghiPhep('" + a + "')"}); }
  dpActionMenu(ev, 'np-' + id, it, {title: k.workerName || 'Đơn nghỉ phép'});
}

// ═════════════ CỬA SỔ (MODAL) DÙNG CHUNG: chi tiết · duyệt · từ chối ═════════════
function npDlgOpen(o){
  let m = document.getElementById('npDlg');
  if(!m){ m = document.createElement('div'); m.className = 'modal np-modal'; m.id = 'npDlg'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'npDlgTitle'); document.body.appendChild(m); }
  m.innerHTML = '<div class="modal-box np-box"><div class="np-head"><span class="np-head-ic np-t-' + (o.tone || 'slate') + '">' + (o.icon || '') + '</span>' +
    '<div class="np-head-tx"><div class="np-title" id="npDlgTitle">' + nsEsc(o.title) + '</div>' + (o.sub ? '<div class="np-sub">' + nsEsc(o.sub) + '</div>' : '') + '</div>' +
    '<button type="button" class="np-x" aria-label="Đóng" onclick="npDlgClose()">' + NP_IC.x + '</button></div>' +
    '<div class="np-body">' + o.body + '</div><div class="np-foot">' + o.foot + '</div></div>';
  openModal('npDlg');
  const f = m.querySelector('[data-np-focus]'); if(f && f.focus) try{ f.focus({preventScroll: true}); }catch(e){}
}
function npDlgClose(){ if(document.getElementById('npDlg')) closeModal('npDlg'); }
document.addEventListener('keydown', function(e){ if(e.key === 'Escape'){ const m = document.getElementById('npDlg'); if(m && m.classList.contains('open')) npDlgClose(); } });

function npKv(label, valueHtml, full){ return '<div class="np-kv-i' + (full ? ' full' : '') + '"><dt>' + label + '</dt><dd>' + valueHtml + '</dd></div>'; }
function npSection(title, inner){ return '<section class="np-sec"><div class="np-sec-t">' + title + '</div><div class="np-sec-b">' + inner + '</div></section>'; }
// Khối tóm tắt đơn (dùng trong hộp thoại duyệt/từ chối)
function npSummaryHtml(k){
  const w = npWorkerMap().get(k.workerId) || null, name = k.workerName || (w && w.name) || '(Nhân viên đã xóa)', days = nsLeaveDays(k);
  return '<div class="np-sum"><div class="np-emp"><span class="np-av" aria-hidden="true">' + nsEsc(npInitials(name)) + '</span><span class="np-emp-tx"><b>' + nsEsc(name) + '</b><small>' + nsEsc([(w && w.maNV) || '', (w && w.boPhan) || ''].filter(Boolean).join(' · ') || '—') + '</small></span></div>' +
    '<div class="np-sum-r"><span>' + nsEsc(k.loai || 'Nghỉ phép') + '</span><span>' + npFmtDate(k.fromDate) + ' → ' + npFmtDate(k.toDate || k.fromDate) + '</span><b>' + (days ? days + ' ngày' : '—') + '</b></div></div>';
}

// ── Xem chi tiết ──
function npViewDetail(id){
  const k = npFindLeave(id); if(!k){ showToast('⚠️ Không tìm thấy đơn nghỉ phép', true); return; }
  const w = npWorkerMap().get(k.workerId) || null, st = npStatusOf(k), P = npRowPerms(k), days = nsLeaveDays(k);
  const name = k.workerName || (w && w.name) || '(Nhân viên đã xóa)', a = npAttr(id);
  const proc = [npKv('Trạng thái', npStatusBadge(st))];
  if(st === 'Chờ duyệt') proc.push(npKv('Xử lý', '<span class="np-muted">Chưa được xử lý</span>'));
  else {
    proc.push(npKv(st === 'Đã duyệt' ? 'Người duyệt' : 'Người từ chối', k.approvedBy ? nsEsc(k.approvedBy) : '<span class="np-muted">—</span>'));
    proc.push(npKv('Thời điểm xử lý', k.approvedAt ? nsEsc(npFmtDateTime(k.approvedAt)) : '<span class="np-muted">—</span>'));
    if(st === 'Từ chối') proc.push(npKv('Lý do từ chối', k.rejectReason ? '<div class="np-text">' + nsEsc(k.rejectReason) + '</div>' : '<span class="np-muted">Không ghi lý do</span>', true));
  }
  const body =
    npSection('Thông tin nhân viên', '<div class="np-emp np-emp-lg"><span class="np-av" aria-hidden="true">' + nsEsc(npInitials(name)) + '</span><span class="np-emp-tx"><b>' + nsEsc(name) + '</b>' + (npIsOnLeaveNow(k, todayStr()) ? '<span class="np-pill np-pill-now">Đang nghỉ</span>' : '') + '</span></div>' +
      '<dl class="np-kv">' + npKv('Mã nhân viên', nsEsc((w && w.maNV) || '—')) + npKv('Phòng ban', nsEsc((w && w.boPhan) || '—')) + npKv('Chức vụ', nsEsc((w && w.chucVu) || '—')) + '</dl>') +
    npSection('Thời gian nghỉ', '<dl class="np-kv">' + npKv('Loại nghỉ phép', nsEsc(k.loai || '—')) + npKv('Số ngày nghỉ', days ? '<b>' + days + '</b> ngày' : '—') +
      npKv('Từ ngày', npFmtDate(k.fromDate)) + npKv('Đến ngày', npFmtDate(k.toDate || k.fromDate)) + npKv('Ngày gửi đơn', npFmtDate(k.createdAt)) + '</dl>') +
    npSection('Lý do nghỉ', k.lydo ? '<div class="np-text">' + nsEsc(k.lydo) + '</div>' : '<span class="np-muted">Không ghi lý do</span>') +
    npSection('Xử lý đơn', '<dl class="np-kv">' + proc.join('') + '</dl>');
  const foot = '<button type="button" class="np-btn np-btn-ghost" data-np-focus onclick="npDlgClose()">Đóng</button>' +
    (P.edit ? '<button type="button" class="np-btn np-btn-blue" onclick="npDlgClose();editNghiPhep(\'' + a + '\')">' + NP_IC.edit + '<span>Chỉnh sửa</span></button>' : '') +
    (P.reject ? '<button type="button" class="np-btn np-btn-orange" onclick="npDlgClose();npAskReject(\'' + a + '\')">' + NP_IC.noc + '<span>Từ chối</span></button>' : '') +
    (P.approve ? '<button type="button" class="np-btn np-btn-green" onclick="npDlgClose();npAskApprove(\'' + a + '\')">' + NP_IC.check + '<span>Duyệt đơn</span></button>' : '');
  npDlgOpen({tone: 'slate', icon: NP_IC.file, title: 'Chi tiết đơn nghỉ phép', sub: 'Mã đơn: ' + String(k.id), body: body, foot: foot});
}

// ── Duyệt (có bước xác nhận) ──
function npAskApprove(id){
  if(guardViewer()) return;
  const k = npFindLeave(id); if(!k){ showToast('⚠️ Không tìm thấy đơn nghỉ phép', true); return; }
  if(!npRowPerms(k).approve){ showToast('🔒 Bạn không có quyền duyệt đơn này', true); return; }
  const was = npStatusOf(k), a = npAttr(id);
  npDlgOpen({tone: 'green', icon: NP_IC.okc, title: 'Duyệt đơn nghỉ phép?', sub: 'Đơn sẽ chuyển sang trạng thái Đã duyệt',
    body: npSummaryHtml(k) + '<p class="np-msg">' + (was === 'Từ chối' ? 'Đơn này đang ở trạng thái <b>Từ chối</b>. Duyệt lại sẽ chuyển đơn sang <b>Đã duyệt</b> và tính ngày nghỉ cho nhân viên.' : 'Sau khi duyệt, các ngày nghỉ trên được ghi nhận cho nhân viên.') + '</p>',
    foot: '<button type="button" class="np-btn np-btn-ghost" onclick="npDlgClose()">Hủy</button><button type="button" class="np-btn np-btn-green" data-np-focus onclick="npDoApprove(\'' + a + '\')">' + NP_IC.check + '<span>Duyệt đơn</span></button>'});
}
function npDoApprove(id){ npDlgClose(); approveNghiPhep(id, 'Đã duyệt'); }

// ── Từ chối (nhập lý do — không bắt buộc) ──
function npAskReject(id){
  if(guardViewer()) return;
  const k = npFindLeave(id); if(!k){ showToast('⚠️ Không tìm thấy đơn nghỉ phép', true); return; }
  if(!npRowPerms(k).reject){ showToast('🔒 Bạn không có quyền từ chối đơn này', true); return; }
  const was = npStatusOf(k), a = npAttr(id);
  npDlgOpen({tone: 'orange', icon: NP_IC.noc, title: 'Từ chối đơn nghỉ phép?', sub: 'Đơn sẽ chuyển sang trạng thái Từ chối',
    body: npSummaryHtml(k) + (was === 'Đã duyệt' ? '<p class="np-msg np-msg-warn">Đơn này <b>đã được duyệt</b>. Từ chối sẽ thu hồi việc nghỉ đã duyệt.</p>' : '') +
      '<div class="np-field"><label for="npRejectReason">Lý do từ chối <span class="np-opt">(không bắt buộc)</span></label><textarea id="npRejectReason" class="field-inp" maxlength="300" rows="3" placeholder="VD: Trùng lịch sản xuất, chưa đủ số ngày phép…"></textarea></div>',
    foot: '<button type="button" class="np-btn np-btn-ghost" onclick="npDlgClose()">Hủy</button><button type="button" class="np-btn np-btn-orange-solid" data-np-focus onclick="npDoReject(\'' + a + '\')">' + NP_IC.noc + '<span>Từ chối đơn</span></button>'});
  const t = document.getElementById('npRejectReason'); if(t && t.focus) try{ t.focus({preventScroll: true}); }catch(e){}
}
function npDoReject(id){
  const t = document.getElementById('npRejectReason'), note = t ? t.value : '';
  npDlgClose(); approveNghiPhep(id, 'Từ chối', note);
}

// ═════════════ CỬA SỔ NHẬP / CHỈNH SỬA ĐƠN ═════════════
// Giữ nguyên các ID cũ (np_worker, np_loai, np_from, np_to, np_lydo, np_status, npSaveBtn, npFormTitle) để saveNghiPhep()/editNghiPhep() không đổi.
function npWorkerOptionsHtml(){
  const ws = DB.workers || [];
  const list = (isAdmin() || typeof hrLeaveWorkerOptionsHtml !== 'function') ? ws : ws.filter(w => hrIsAdminUser() || hrCan('leave', 'create', w));
  return list.map(w => '<option value="' + nsEsc(w.id) + '">' + nsEsc((w.name || '(Chưa đặt tên)') + (w.maNV ? ' (' + w.maNV + ')' : '')) + '</option>').join('');
}
function npFormHtml(){
  const admin = isAdmin();
  const types = ['Nghỉ phép năm', 'Nghỉ ốm', 'Nghỉ việc riêng', 'Nghỉ thai sản', 'Nghỉ không lương', 'Khác'];
  return '<div class="modal-box np-box"><div class="np-head"><span class="np-head-ic np-t-blue">' + NP_IC.edit + '</span>' +
    '<div class="np-head-tx"><div class="np-title" id="npFormTitle">Tạo đơn nghỉ phép</div><div class="np-sub">Các trường có dấu <span class="np-req">*</span> là bắt buộc</div></div>' +
    '<button type="button" class="np-x" aria-label="Đóng" onclick="closeNghiPhepForm()">' + NP_IC.x + '</button></div>' +
    '<div class="np-body"><div class="np-err" id="npFormErr" role="alert"></div>' +
      npSection('Nhân viên', '<div class="np-field"><label for="np_worker">Nhân viên <span class="np-req">*</span></label><select id="np_worker" class="field-inp" onchange="npFormWorkerChanged()"><option value="">-- Chọn nhân viên --</option>' + npWorkerOptionsHtml() + '</select><div class="np-hint" id="npWorkerMeta"></div></div>') +
      npSection('Thời gian nghỉ', '<div class="np-grid">' +
        '<div class="np-field"><label for="np_loai">Loại nghỉ phép <span class="np-req">*</span></label><select id="np_loai" class="field-inp">' + types.map(t => '<option value="' + t + '">' + t + '</option>').join('') + '</select></div>' +
        '<div class="np-field"><label>Số ngày nghỉ</label><div class="np-days" id="npDaysPreview">—</div></div>' +
        '<div class="np-field"><label for="np_from">Từ ngày <span class="np-req">*</span></label><input type="date" id="np_from" class="field-inp" onchange="npFormDatesChanged()" oninput="npFormDatesChanged()"></div>' +
        '<div class="np-field"><label for="np_to">Đến ngày <span class="np-req">*</span></label><input type="date" id="np_to" class="field-inp" onchange="npFormDatesChanged()" oninput="npFormDatesChanged()"></div></div>') +
      npSection('Lý do nghỉ', '<div class="np-field"><textarea id="np_lydo" class="field-inp" rows="3" maxlength="500" placeholder="Nhập lý do xin nghỉ…" aria-label="Lý do nghỉ"></textarea></div>') +
      (admin
        ? npSection('Xử lý đơn', '<div class="np-field"><label for="np_status">Trạng thái</label><select id="np_status" class="field-inp"><option value="Chờ duyệt">Chờ duyệt</option><option value="Đã duyệt">Đã duyệt</option><option value="Từ chối">Từ chối</option></select><div class="np-hint">Chỉ Quản trị viên được đặt trực tiếp trạng thái.</div></div>')
        : '<input type="hidden" id="np_status" value="Chờ duyệt">') +
    '</div><div class="np-foot"><button type="button" class="np-btn np-btn-ghost" onclick="closeNghiPhepForm()">Hủy</button>' +
    '<button type="button" class="np-btn np-btn-primary" id="npSaveBtn" onclick="saveNghiPhep()">Lưu đơn</button></div></div>';
}
// Dựng cửa sổ ở cuối <body> (không nằm trong vùng nội dung có thể cuộn/biến đổi) và luôn dựng mới để danh sách nhân viên + quyền Admin đúng lúc mở
function npFormEnsure(){
  let m = document.getElementById('npFormModal');
  if(!m){ m = document.createElement('div'); m.className = 'modal np-modal'; m.id = 'npFormModal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'npFormTitle'); document.body.appendChild(m); }
  m.innerHTML = npFormHtml();
  return m;
}
function npFormShow(){
  const e = document.getElementById('npFormErr'); if(e){ e.textContent = ''; e.classList.remove('show'); }
  npFormWorkerChanged(); npFormDatesChanged();
  if(document.getElementById('npFormModal')) openModal('npFormModal');
  const w = document.getElementById('np_worker'); if(w && w.focus) try{ w.focus({preventScroll: true}); }catch(x){}
}
function npFormHide(){ if(document.getElementById('npFormModal')) closeModal('npFormModal'); }
function npFormWorkerChanged(){
  const sel = document.getElementById('np_worker'), meta = document.getElementById('npWorkerMeta'); if(!sel || !meta) return;
  const w = npWorkerMap().get(sel.value); meta.textContent = w ? [w.maNV ? 'Mã NV: ' + w.maNV : '', w.boPhan ? 'Phòng ban: ' + w.boPhan : ''].filter(Boolean).join(' · ') : '';
}
function npFormDatesChanged(){
  const f = document.getElementById('np_from'), t = document.getElementById('np_to'), p = document.getElementById('npDaysPreview'); if(!f || !t || !p) return;
  t.min = f.value || '';
  if(!f.value || !t.value){ p.textContent = '—'; p.classList.remove('bad'); return; }
  const d = nsLeaveDays({fromDate: f.value, toDate: t.value});
  if(!d){ p.textContent = 'Ngày kết thúc phải sau ngày bắt đầu'; p.classList.add('bad'); } else { p.textContent = d + ' ngày'; p.classList.remove('bad'); }
}
