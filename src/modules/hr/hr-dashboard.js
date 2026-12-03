// src/modules/hr/hr-dashboard.js — v2.15.0: TỔNG QUAN NHÂN SỰ — KPI + biểu đồ, tính TRỰC TIẾP từ DB.workers (không dữ liệu mẫu)
function hrDashStats(workers, ymd, onLeaveSet){
  const st = w => (w && w.trangThai) || 'Đang làm', ym = String(ymd).slice(0, 7);
  const act = workers.filter(w => st(w) === 'Đang làm'), paused = workers.filter(w => st(w) === 'Tạm nghỉ'), left = workers.filter(w => st(w) === 'Đã nghỉ việc');
  const count = (list, key) => { const m = {}; list.forEach(w => { const k = String(w[key] || '').trim() || '(Chưa phân loại)'; m[k] = (m[k] || 0) + 1; }); return Object.keys(m).map(k => ({label: k, value: m[k]})).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'vi')); };
  const months = []; { let y = +ym.slice(0, 4), m = +ym.slice(5, 7); for(let i = 11; i >= 0; i--){ let mm = m - i, yy = y; while(mm < 1){ mm += 12; yy--; } months.push(yy + '-' + String(mm).padStart(2, '0')); } }
  const hires = months.map(k => workers.filter(w => String(w.ngayVaoLam || '').slice(0, 7) === k).length);
  const leavers = months.map(k => workers.filter(w => st(w) === 'Đã nghỉ việc' && String(w.ngayNghiViec || '').slice(0, 7) === k).length);
  return {total: workers.length, active: act.length, onLeave: act.filter(w => onLeaveSet && onLeaveSet.has(w.id)).length, paused: paused.length, left: left.length,
    newThisMonth: workers.filter(w => String(w.ngayVaoLam || '').slice(0, 7) === ym).length, deptCount: new Set(act.map(w => String(w.boPhan || '').trim()).filter(Boolean)).size,
    rate: workers.length ? Math.round(act.length / workers.length * 1000) / 10 : 0, byDept: count(act, 'boPhan'), byPos: count(act, 'chucVu'), months: months, hires: hires, leavers: leavers};
}
function hrDashWorkers(){ return (DB.workers || []).filter(w => hrRoleOf() !== 'manager' || hrInScope(w)); }
function hrDashboardHtml(){
  if(!hrCan('report', 'read')) return '<div class="hr-empty">🔒 Bạn không có quyền xem báo cáo tổng quan nhân sự</div>';
  const ws = hrDashWorkers();
  if(!ws.length) return '<div class="hr-empty">Chưa có hồ sơ nhân viên nào. Hãy thêm nhân viên hoặc nhập từ Excel ở tab “Danh sách”.</div>';
  const s = hrDashStats(ws, hrNowYmd(), typeof nsOnLeaveTodayIds === 'function' ? nsOnLeaveTodayIds() : new Set());
  const kpi = (ico, lbl, val, sub, c) => '<div class="hr-kpi" style="--c:' + c + '"><div class="hr-kpi-ico">' + ico + '</div><div><div class="hr-kpi-val">' + val + '</div><div class="hr-kpi-lbl">' + lbl + '</div>' + (sub ? '<div class="hr-kpi-sub">' + sub + '</div>' : '') + '</div></div>';
  const exp = hrCan('contract', 'read') ? hrContractsExpiring() : [];
  const labels = s.months.map(k => k.slice(5) + '/' + k.slice(2, 4));
  return '<div class="hr-kpis">' +
    kpi('👥', 'Tổng nhân viên', s.total, hrRoleOf() === 'manager' ? 'trong phạm vi quản lý' : '', '#2563eb') + kpi('✅', 'Đang làm việc', s.active, '', '#16a34a') +
    kpi('🏖️', 'Nghỉ phép hôm nay', s.onLeave, 'đơn đã duyệt', '#0891b2') + kpi('⏸️', 'Tạm nghỉ', s.paused, '', '#d97706') + kpi('🚪', 'Đã nghỉ việc', s.left, '', '#64748b') +
    kpi('🆕', 'Mới trong tháng', s.newThisMonth, '', '#7c3aed') + kpi('🏢', 'Phòng ban', s.deptCount, 'có nhân viên đang làm', '#0d9488') + kpi('📈', 'Tỷ lệ đang làm', s.rate + '%', s.active + '/' + s.total, '#db2777') + '</div>' +
    (exp.length ? '<div class="hr-alert">⚠️ <b>' + exp.length + '</b> hợp đồng sắp/đã hết hạn (≤' + HR_CONTRACT_WARN_DAYS + ' ngày): ' + exp.slice(0, 4).map(c => hrEsc(c.workerName || hrWorkerName(c.workerId)) + ' (' + hrEsc(hrFmtD(c.endDate)) + ')').join(', ') + (exp.length > 4 ? '…' : '') + ' <a href="#" onclick="goNsTab(\'hopdong\');return false">Xem</a></div>' : '') +
    '<div class="hr-charts"><div class="hr-card"><div class="hr-card-t">Cơ cấu theo phòng ban <small>(đang làm)</small></div>' + hrBarsH(s.byDept.slice(0, 12), {pct: true}) + '</div>' +
    '<div class="hr-card"><div class="hr-card-t">Cơ cấu theo chức vụ <small>(đang làm)</small></div>' + hrBarsH(s.byPos.slice(0, 12), {pct: true}) + '</div>' +
    '<div class="hr-card wide"><div class="hr-card-t">Biến động nhân sự 12 tháng</div>' + hrBarsGrouped(labels, [{name: 'Vào làm', color: '#16a34a', values: s.hires}, {name: 'Nghỉ việc', color: '#dc2626', values: s.leavers}]) + '</div>' +
    '<div class="hr-card wide"><div class="hr-card-t">Tình trạng làm việc</div>' + hrStackBar([{label: 'Đang làm (không nghỉ phép)', value: s.active - s.onLeave, color: '#16a34a'}, {label: 'Nghỉ phép hôm nay', value: s.onLeave, color: '#0891b2'}, {label: 'Tạm nghỉ', value: s.paused, color: '#d97706'}, {label: 'Đã nghỉ việc', value: s.left, color: '#64748b'}]) + '</div></div>';
}
