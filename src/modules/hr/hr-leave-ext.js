// src/modules/hr/hr-leave-ext.js — v2.15.0: NGHỈ PHÉP — nhân viên gửi đơn · quản lý duyệt/từ chối · số dư phép · lịch nghỉ tháng
// Đơn vẫn nằm ở DB.nghiPhep (đồng bộ như cũ). Phần này chỉ bổ sung: kiểm quyền (hr-perm), dấu người duyệt/giờ duyệt, số dư phép, lịch tháng.
const HR_LEAVE_DEFAULT_DAYS = 12;   // số ngày phép năm mặc định; ghi đè riêng từng người ở ô "Ngày phép năm" trong hồ sơ
function hrLeaveFormAllowed(){ const r = hrRoleOf(); return r === 'admin' || r === 'manager' || r === 'employee'; }
function hrLeaveShowActions(){ return hrLeaveFormAllowed(); }
function hrLeaveWorkerOptionsHtml(workers){
  const ok = workers.filter(w => hrIsAdminUser() || hrCan('leave', 'create', w));
  return ok.map(w => '<option value="' + hrEsc(w.id) + '">' + hrEsc(w.name || '(Chưa đặt tên)') + '</option>').join('');
}
function hrLeaveAllowance(w){ const n = Number(w && w.phepNam); return (w && w.phepNam !== '' && w.phepNam != null && isFinite(n) && n >= 0) ? n : HR_LEAVE_DEFAULT_DAYS; }
function hrLeaveDaysInYear(k, year){
  const a = nsParseYMD(k.fromDate), b = nsParseYMD(k.toDate || k.fromDate); if(!a || !b) return 0;
  const s = Math.max(Date.UTC(a.y, a.m - 1, a.d), Date.UTC(year, 0, 1)), e = Math.min(Date.UTC(b.y, b.m - 1, b.d), Date.UTC(year, 11, 31));
  return e < s ? 0 : Math.round((e - s) / 86400000) + 1;
}
function hrLeaveBalance(workerId, year){
  const w = (DB.workers || []).find(x => x.id === workerId), allow = hrLeaveAllowance(w);
  let used = 0, pending = 0;
  (DB.nghiPhep || []).forEach(k => { if(k.workerId !== workerId || k.loai !== 'Nghỉ phép năm') return; const d = hrLeaveDaysInYear(k, year); if(k.status === 'Đã duyệt') used += d; else if((k.status || 'Chờ duyệt') === 'Chờ duyệt') pending += d; });
  return {allow: allow, used: used, pending: pending, left: allow - used};
}
function hrLeaveActionsCell(k){
  const admin = isAdmin(), me = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : '';
  const canAp = admin || hrCan('leave', 'approve', k.workerId), own = !!me && k.createdBy === me && (k.status || 'Chờ duyệt') === 'Chờ duyệt';
  const id = hrEsc(k.id), btn = (c, bg, fg, label, fn) => '<button class="chip" style="font-size:11px;padding:3px 7px;background:' + bg + ';color:' + fg + ';border:none;cursor:pointer;border-radius:5px" onclick="' + fn + '">' + label + '</button> ';
  return '<td style="text-align:center;white-space:nowrap">' +
    (canAp && k.status !== 'Đã duyệt' ? btn('', '#dcfce7', '#166534', '✓ Duyệt', "approveNghiPhep('" + id + "','Đã duyệt')") : '') +
    (canAp && k.status !== 'Từ chối' ? btn('', '#fee2e2', '#dc2626', '✗ Từ chối', "approveNghiPhep('" + id + "','Từ chối')") : '') +
    (admin || own ? '<button class="icon-btn" onclick="editNghiPhep(\'' + id + '\')" title="Sửa đơn" style="font-size:13px">✏️</button><button class="icon-btn del" onclick="deleteNghiPhep(\'' + id + '\')" title="Xóa" style="font-size:13px">🗑</button>' : '') + '</td>';
}
let _hrLeaveCal = '';
function hrLeaveCalSet(v){ _hrLeaveCal = v; const e = document.getElementById('hrLeaveCalBody'); if(e) e.innerHTML = hrLeaveCalHtml(); }
function hrLeaveCalHtml(){
  const ym = _hrLeaveCal || curYM(), nd = daysInMonth(ym), first = ym + '-01', last = ym + '-' + String(nd).padStart(2, '0');
  const rows = (DB.nghiPhep || []).filter(k => (k.status || 'Chờ duyệt') !== 'Từ chối' && (k.fromDate || '') <= last && first <= (k.toDate || k.fromDate || '') && (hrIsAdminUser() || hrCan('leave', 'read', k.workerId)));
  const ids = Array.from(new Set(rows.map(k => k.workerId)));
  if(!ids.length) return '<div class="hr-empty">Không có ai nghỉ trong tháng này</div>';
  const cell = (wid, d) => { const ds = ym + '-' + String(d).padStart(2, '0'); const k = rows.find(x => x.workerId === wid && x.fromDate <= ds && ds <= (x.toDate || x.fromDate)); return '<td class="hr-cal-c' + (k ? (k.status === 'Đã duyệt' ? ' ok' : ' wait') : '') + '" title="' + (k ? hrEsc(k.loai + ' · ' + (k.status || 'Chờ duyệt')) : '') + '"></td>'; };
  return '<div class="hr-tablewrap"><table class="hr-cal"><thead><tr><th>Nhân viên</th>' + Array.from({length: nd}, (_, i) => '<th>' + (i + 1) + '</th>').join('') + '</tr></thead><tbody>' +
    ids.map(id => '<tr><td class="hr-cal-n">' + hrEsc(hrWorkerName(id)) + '</td>' + Array.from({length: nd}, (_, i) => cell(id, i + 1)).join('') + '</tr>').join('') + '</tbody></table></div><div class="hr-legend"><span><i style="background:#16a34a"></i>Đã duyệt</span><span><i style="background:#f59e0b"></i>Chờ duyệt</span></div>';
}
function hrLeaveSummaryHtml(){
  const y = new Date().getFullYear(), ws = (DB.workers || []).filter(w => (w.trangThai || 'Đang làm') === 'Đang làm' && hrCan('leave', 'read') && (hrRoleOf() === 'admin' || hrRoleOf() === 'manager' ? (hrIsAdminUser() || hrInScope(w)) : (hrRoleOf() === 'employee' ? hrIsSelf(w) : true)));
  const rows = ws.map(w => ({w: w, b: hrLeaveBalance(w.id, y)})).sort((a, b) => String(a.w.name).localeCompare(String(b.w.name), 'vi'));
  return '<details class="hr-fold"><summary>📅 Số ngày phép năm ' + y + ' (' + rows.length + ' người)</summary>' + (rows.length ? '<div class="hr-tablewrap"><table class="ns-table hr-table"><thead><tr><th>Nhân viên</th><th style="text-align:center">Được cấp</th><th style="text-align:center">Đã dùng</th><th style="text-align:center">Chờ duyệt</th><th style="text-align:center">Còn lại</th></tr></thead><tbody>' +
    rows.map(r => '<tr><td>' + hrEsc(r.w.name || '(chưa đặt tên)') + '</td><td style="text-align:center">' + r.b.allow + '</td><td style="text-align:center">' + r.b.used + '</td><td style="text-align:center">' + (r.b.pending || '—') + '</td><td style="text-align:center"><b style="color:' + (r.b.left < 0 ? '#dc2626' : '#16a34a') + '">' + r.b.left + '</b></td></tr>').join('') + '</tbody></table></div><div style="font-size:11px;color:var(--text4);margin-top:4px">Chỉ tính loại “Nghỉ phép năm”. Mặc định ' + HR_LEAVE_DEFAULT_DAYS + ' ngày/năm; chỉnh riêng từng người trong hồ sơ (ô “Ngày phép năm”).</div>' : '<div class="hr-empty">Chưa có dữ liệu</div>') + '</details>' +
    '<details class="hr-fold"><summary>🗓️ Lịch nghỉ theo tháng</summary><div class="hr-toolbar"><input type="month" class="field-inp" style="width:auto" value="' + hrEsc(_hrLeaveCal || curYM()) + '" onchange="hrLeaveCalSet(this.value)"></div><div id="hrLeaveCalBody">' + hrLeaveCalHtml() + '</div></details>';
}
function hrLeaveAfterRender(){
  const st = document.getElementById('np_status'); if(st && !isAdmin()){ const f = st.closest('div'); if(f) f.style.display = 'none'; st.value = 'Chờ duyệt'; }
  const host = document.getElementById('hrLeaveSummary'); if(host) host.innerHTML = hrLeaveSummaryHtml();
}
