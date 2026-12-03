// src/modules/hr/hr-crud.js — v2.15.0: HỢP ĐỒNG · TÀI LIỆU HỒ SƠ · ĐÁNH GIÁ · KỸ NĂNG · ĐÀO TẠO/CHỨNG NHẬN · KHEN THƯỞNG
// Bảng + form sinh từ mô tả (spec). Mọi thao tác: kiểm quyền (hr-perm) → lưu qua hr-store (hàng đợi bền, ETag, xung đột) → ghi nhật ký.
// Lưu ý: "tài liệu đính kèm" = SỔ THEO DÕI hồ sơ giấy/đường dẫn (Drive…). Hệ thống chưa có kho lưu tệp nhị phân.
const HR_CONTRACT_WARN_DAYS = 30;
const HR_CRUD = {
  contracts:{title:'Hợp đồng lao động', area:'contract', icon:'📄', fields:[
    {key:'workerId', label:'Nhân viên', type:'select', required:true, full:true},
    {key:'type', label:'Loại hợp đồng', type:'select', required:true, options:['Thử việc', 'Xác định thời hạn', 'Không xác định thời hạn', 'Thời vụ', 'Khác']},
    {key:'status', label:'Trạng thái', type:'select', required:true, options:['Hiệu lực', 'Hết hạn', 'Đã gia hạn', 'Chấm dứt'], default:'Hiệu lực'},
    {key:'signDate', label:'Ngày ký', type:'date', required:true}, {key:'startDate', label:'Ngày bắt đầu', type:'date', required:true}, {key:'endDate', label:'Ngày kết thúc', type:'date', hint:'Bỏ trống nếu không xác định thời hạn'},
    {key:'note', label:'Ghi chú', type:'textarea', full:true}]},
  hrdocs:{title:'Hồ sơ & tài liệu', area:'docs', icon:'🗂️', fields:[
    {key:'workerId', label:'Nhân viên', type:'select', required:true, full:true}, {key:'name', label:'Tên tài liệu', required:true},
    {key:'kind', label:'Loại', type:'select', options:['CCCD/CMND', 'Sơ yếu lý lịch', 'Bằng cấp', 'Khám sức khỏe', 'Hợp đồng bản giấy', 'Khác']}, {key:'receivedDate', label:'Ngày nhận', type:'date'},
    {key:'link', label:'Đường dẫn (Drive…)', hint:'Chỉ lưu đường dẫn, không lưu tệp'}, {key:'note', label:'Ghi chú', type:'textarea', full:true}]},
  evals:{title:'Đánh giá hiệu suất', area:'eval', icon:'⭐', fields:[
    {key:'workerId', label:'Nhân viên', type:'select', required:true, full:true}, {key:'period', label:'Kỳ đánh giá', required:true, placeholder:'VD: 2026-Q4 hoặc 2026-11'},
    {key:'q', label:'Chất lượng (1–5)', type:'number', min:1, max:5, required:true}, {key:'p', label:'Năng suất (1–5)', type:'number', min:1, max:5, required:true},
    {key:'d', label:'Kỷ luật (1–5)', type:'number', min:1, max:5, required:true}, {key:'c', label:'Phối hợp (1–5)', type:'number', min:1, max:5, required:true},
    {key:'comment', label:'Nhận xét', type:'textarea', full:true}]},
  skills:{title:'Năng lực & kỹ năng', area:'eval', icon:'🛠️', fields:[
    {key:'workerId', label:'Nhân viên', type:'select', required:true, full:true}, {key:'skill', label:'Kỹ năng', required:true},
    {key:'level', label:'Mức độ (1–5)', type:'number', min:1, max:5, required:true}, {key:'note', label:'Ghi chú'}]},
  trains:{title:'Đào tạo & chứng nhận', area:'eval', icon:'🎓', fields:[
    {key:'workerId', label:'Nhân viên', type:'select', required:true, full:true}, {key:'name', label:'Khóa/Chứng nhận', required:true},
    {key:'kind', label:'Loại', type:'select', options:['Đào tạo', 'Chứng nhận'], default:'Đào tạo'}, {key:'issuer', label:'Đơn vị cấp/đào tạo'},
    {key:'date', label:'Ngày hoàn thành/cấp', type:'date', required:true}, {key:'expiry', label:'Ngày hết hạn', type:'date'}]},
  rewards:{title:'Khen thưởng', area:'eval', icon:'🏆', fields:[
    {key:'workerId', label:'Nhân viên', type:'select', required:true, full:true}, {key:'kind', label:'Hình thức', type:'select', options:['Khen thưởng', 'Biểu dương', 'Thưởng thành tích'], default:'Khen thưởng'},
    {key:'date', label:'Ngày', type:'date', required:true}, {key:'content', label:'Nội dung', type:'textarea', required:true, full:true}]}
};
function hrEvalGrade(avg){ return avg >= 4.5 ? 'A' : avg >= 3.5 ? 'B' : avg >= 2.5 ? 'C' : 'D'; }
function hrContractDaysLeft(c){ return (c && c.status === 'Hiệu lực' && c.endDate) ? hrDaysBetween(hrNowYmd(), c.endDate) : null; }
function hrContractsExpiring(days){ days = days == null ? HR_CONTRACT_WARN_DAYS : days; return hrList('contracts').filter(c => { const d = hrContractDaysLeft(c); return d != null && d <= days && hrCan('contract', 'read', c.workerId); }).sort((a, b) => String(a.endDate).localeCompare(String(b.endDate))); }
function hrCrudCanWrite(coll, workerId){ const s = HR_CRUD[coll]; if(s.area === 'eval') return hrCan('eval', 'write', workerId == null ? undefined : workerId); return hrIsAdminUser(); }
function hrCrudRows(coll){ const s = HR_CRUD[coll]; return hrList(coll).filter(r => hrCan(s.area, 'read', r.workerId)); }
function hrCrudSave(coll, v, id){
  const s = HR_CRUD[coll];
  if(!hrCrudCanWrite(coll, v.workerId)) return 'Bạn không có quyền ghi dữ liệu này cho nhân viên đã chọn';
  const w = (DB.workers || []).find(x => x.id === v.workerId); if(!w) return 'Nhân viên không tồn tại';
  if(coll === 'contracts'){
    if(v.endDate && v.startDate && v.endDate < v.startDate) return 'Ngày kết thúc phải sau ngày bắt đầu';
    if(v.type !== 'Không xác định thời hạn' && v.type !== 'Khác' && !v.endDate) return 'Hợp đồng ' + v.type + ' cần ngày kết thúc';
  }
  id = id || v.id || undefined;
  const old = id ? hrGet(coll, id) : null, rec = Object.assign({}, old || {}, v, {id: id, workerName: w.name || ''});
  if(coll === 'evals'){ const avg = (rec.q + rec.p + rec.d + rec.c) / 4; rec.total = Math.round(avg * 100) / 100; rec.grade = hrEvalGrade(avg); }
  if(coll === 'evals' && !old && hrList('evals').some(e => e.workerId === v.workerId && e.period === v.period)) return 'Nhân viên này đã có đánh giá kỳ ' + v.period;
  const saved = hrPut(coll, rec);
  hrAudit(old ? 'Sửa' : 'Thêm', s.title, saved.id, w.name || '', old, saved);
  hrCrudRefresh(coll); return '';
}
function hrCrudDelete(coll, id){
  const r = hrGet(coll, id); if(!r) return;
  if(!hrCrudCanWrite(coll, r.workerId)){ showToast('🔒 Bạn không có quyền xóa dữ liệu này', true); return; }
  confirm2('Xóa ' + HR_CRUD[coll].title.toLowerCase(), 'Xóa bản ghi của ' + (r.workerName || hrWorkerName(r.workerId)) + '?', () => { hrDel(coll, id); hrAudit('Xóa', HR_CRUD[coll].title, id, r.workerName || '', r, null); hrCrudRefresh(coll); showToast('🗑️ Đã xóa'); });
}
function hrCrudForm(coll, id){
  const s = HR_CRUD[coll], rec = id ? hrGet(coll, id) : null;
  if(!hrCrudCanWrite(coll, rec ? rec.workerId : undefined) && !(s.area === 'eval' && hrRoleOf() === 'manager')){ showToast('🔒 Bạn không có quyền thêm/sửa mục này', true); return; }
  const wopts = hrWorkerOptions(w => hrCrudCanWrite(coll, w.id));
  hrFormDialog({title: (rec ? '✏️ Sửa ' : '➕ Thêm ') + s.title.toLowerCase(), values: rec || {}, onSubmit: v => hrCrudSave(coll, v, id),
    fields: s.fields.map(f => f.key === 'workerId' ? Object.assign({}, f, {options: wopts, readonly: !!rec}) : f)});
}
let _hrCrudQ = {}, _hrCrudDept = {};
function hrCrudSetQ(coll, v){ _hrCrudQ[coll] = v; hrCrudRefresh(coll, true); }
function hrCrudSetDept(coll, v){ _hrCrudDept[coll] = v; hrCrudRefresh(coll); }
function hrCrudCells(coll, r){
  const wn = hrEsc(r.workerName || hrWorkerName(r.workerId));
  if(coll === 'contracts'){ const d = hrContractDaysLeft(r), warn = d != null && d <= HR_CONTRACT_WARN_DAYS;
    return [wn, hrEsc(r.type), hrFmtD(r.startDate) + (r.endDate ? ' → ' + hrFmtD(r.endDate) : ' → không thời hạn'), hrEsc(hrFmtD(r.signDate)),
      '<span class="ns-badge" style="color:#fff;background:' + ({'Hiệu lực':'#16a34a', 'Hết hạn':'#dc2626', 'Đã gia hạn':'#0891b2', 'Chấm dứt':'#64748b'}[r.status] || '#64748b') + '">' + hrEsc(r.status) + '</span>' + (d != null ? '<div class="hr-warn' + (d < 0 ? ' bad' : warn ? '' : ' ok') + '">' + (d < 0 ? 'Quá hạn ' + (-d) + ' ngày' : d === 0 ? 'Hết hạn hôm nay' : 'Còn ' + d + ' ngày') + '</div>' : '')]; }
  if(coll === 'hrdocs') return [wn, hrEsc(r.name), hrEsc(r.kind || ''), hrEsc(hrFmtD(r.receivedDate)), r.link ? '<a href="' + hrEsc(/^https?:\/\//i.test(r.link) ? r.link : '#') + '" target="_blank" rel="noopener noreferrer">Mở</a>' + (/^https?:\/\//i.test(r.link) ? '' : ' <small>' + hrEsc(r.link) + '</small>') : '—'];
  if(coll === 'evals') return [wn, hrEsc(r.period), 'Chất lượng ' + r.q + ' · Năng suất ' + r.p + ' · Kỷ luật ' + r.d + ' · Phối hợp ' + r.c, '<b>' + r.total + '</b>', '<span class="hr-grade g' + hrEsc(r.grade) + '">' + hrEsc(r.grade) + '</span>'];
  if(coll === 'skills') return [wn, hrEsc(r.skill), '<span class="hr-lv">' + '●'.repeat(r.level) + '<i>' + '●'.repeat(5 - r.level) + '</i></span>', hrEsc(r.note || ''), ''];
  if(coll === 'trains'){ const d = r.expiry ? hrDaysBetween(hrNowYmd(), r.expiry) : null; return [wn, hrEsc(r.name), hrEsc(r.kind || '') + (r.issuer ? ' · ' + hrEsc(r.issuer) : ''), hrEsc(hrFmtD(r.date)), r.expiry ? hrEsc(hrFmtD(r.expiry)) + (d != null && d <= 60 ? '<div class="hr-warn' + (d < 0 ? ' bad' : '') + '">' + (d < 0 ? 'Đã hết hạn' : 'Còn ' + d + ' ngày') + '</div>' : '') : '—']; }
  return [wn, hrEsc(r.kind || ''), hrEsc(hrFmtD(r.date)), hrEsc(r.content || ''), ''];
}
const HR_CRUD_HEAD = {contracts:['Nhân viên', 'Loại', 'Thời hạn', 'Ngày ký', 'Trạng thái'], hrdocs:['Nhân viên', 'Tài liệu', 'Loại', 'Ngày nhận', 'Liên kết'], evals:['Nhân viên', 'Kỳ', 'Tiêu chí', 'Điểm TB', 'Xếp loại'], skills:['Nhân viên', 'Kỹ năng', 'Mức độ', 'Ghi chú', ''], trains:['Nhân viên', 'Khóa/Chứng nhận', 'Loại', 'Hoàn thành', 'Hết hạn'], rewards:['Nhân viên', 'Hình thức', 'Ngày', 'Nội dung', '']};
function hrCrudTable(coll){
  const s = HR_CRUD[coll], q = (_hrCrudQ[coll] || '').trim().toLowerCase(), dp = _hrCrudDept[coll] || '';
  let rows = hrCrudRows(coll).filter(r => { const w = (DB.workers || []).find(x => x.id === r.workerId); if(dp && (!w || w.boPhan !== dp)) return false; return !q || JSON.stringify(r).toLowerCase().includes(q); });
  rows.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if(!rows.length) return '<div class="hr-empty">' + (hrCrudRows(coll).length ? 'Không có bản ghi khớp bộ lọc' : 'Chưa có ' + s.title.toLowerCase() + ' nào') + '</div>';
  const head = HR_CRUD_HEAD[coll];
  return '<div class="hr-tablewrap"><table class="ns-table hr-table"><thead><tr>' + head.map(h => '<th>' + h + '</th>').join('') + '<th style="width:80px"></th></tr></thead><tbody>' + rows.map(r => {
    const cells = hrCrudCells(coll, r), can = hrCrudCanWrite(coll, r.workerId);
    return '<tr>' + cells.map(c => '<td>' + c + '</td>').join('') + '<td style="white-space:nowrap">' + (can ? '<button class="icon-btn" title="Sửa" onclick="hrCrudForm(\'' + coll + '\',\'' + r.id + '\')">✏️</button>' + (coll === 'contracts' && r.status === 'Hiệu lực' ? '<button class="icon-btn" title="Gia hạn" onclick="hrContractRenewForm(\'' + r.id + '\')">🔁</button>' : '') + '<button class="icon-btn del" title="Xóa" onclick="hrCrudDelete(\'' + coll + '\',\'' + r.id + '\')">🗑</button>' : '') + '</td></tr>';
  }).join('') + '</tbody></table></div>';
}
function hrCrudRefresh(coll, onlyTable){ const e = document.getElementById('hrCrudTbl_' + coll); if(e) e.innerHTML = hrCrudTable(coll); if(!onlyTable && typeof hrProRender === 'function') hrProRender(); }
function hrCrudPanel(coll){
  const s = HR_CRUD[coll], depts = (typeof nsDeptList === 'function') ? nsDeptList() : [];
  return '<div class="hr-toolbar"><b style="color:var(--brand)">' + s.icon + ' ' + hrEsc(s.title) + '</b><span style="flex:1"></span>' +
    '<input class="field-inp" style="width:170px" placeholder="🔍 Tìm…" value="' + hrEsc(_hrCrudQ[coll] || '') + '" oninput="hrCrudSetQ(\'' + coll + '\',this.value)">' +
    '<select class="field-inp" style="width:auto" onchange="hrCrudSetDept(\'' + coll + '\',this.value)"><option value="">Mọi phòng ban</option>' + depts.map(d => '<option' + ((_hrCrudDept[coll] || '') === d ? ' selected' : '') + '>' + hrEsc(d) + '</option>').join('') + '</select>' +
    (hrRoleOf() === 'admin' || (s.area === 'eval' && hrRoleOf() === 'manager') ? '<button class="set-btn hr-btn primary" onclick="hrCrudForm(\'' + coll + '\')">➕ Thêm</button>' : '') + '</div><div id="hrCrudTbl_' + coll + '">' + hrCrudTable(coll) + '</div>';
}
function hrContractRenewForm(id){
  const c = hrGet('contracts', id); if(!c) return;
  hrFormDialog({title: '🔁 Gia hạn / ký hợp đồng mới', submitLabel: 'Gia hạn', values: {type: c.type, signDate: hrNowYmd(), startDate: c.endDate ? c.endDate : hrNowYmd()}, onSubmit: v => hrContractRenew(id, v), fields: [
    {key:'type', label:'Loại hợp đồng mới', type:'select', required:true, options:['Thử việc', 'Xác định thời hạn', 'Không xác định thời hạn', 'Thời vụ', 'Khác']},
    {key:'signDate', label:'Ngày ký', type:'date', required:true}, {key:'startDate', label:'Bắt đầu', type:'date', required:true}, {key:'endDate', label:'Kết thúc', type:'date'}, {key:'note', label:'Ghi chú', type:'textarea', full:true}]});
}
function hrContractRenew(id, v){
  if(!hrIsAdminUser()) return 'Chỉ Quản trị viên được gia hạn hợp đồng';
  const c = hrGet('contracts', id); if(!c) return 'Không tìm thấy hợp đồng';
  if(v.endDate && v.endDate < v.startDate) return 'Ngày kết thúc phải sau ngày bắt đầu';
  if(v.type !== 'Không xác định thời hạn' && v.type !== 'Khác' && !v.endDate) return 'Hợp đồng ' + v.type + ' cần ngày kết thúc';
  const nc = hrPut('contracts', {workerId: c.workerId, workerName: c.workerName, type: v.type, status: 'Hiệu lực', signDate: v.signDate, startDate: v.startDate, endDate: v.endDate || '', note: v.note || '', prevId: c.id});
  hrPut('contracts', Object.assign({}, c, {status: 'Đã gia hạn', renewedBy: nc.id}));
  hrAudit('Gia hạn', 'Hợp đồng', nc.id, c.workerName || '', {type: c.type, endDate: c.endDate, status: c.status}, {type: nc.type, endDate: nc.endDate, status: nc.status});
  hrCrudRefresh('contracts'); return '';
}
// Báo cáo tổng hợp theo phòng ban (đánh giá · kỹ năng · chứng nhận)
function hrDeptReportHtml(){
  const ws = (DB.workers || []).filter(w => (w.trangThai || 'Đang làm') !== 'Đã nghỉ việc' && hrCan('eval', 'read', w));
  const by = {}; ws.forEach(w => { const d = w.boPhan || '(Chưa phân bộ phận)'; (by[d] = by[d] || {n: 0, ids: new Set()}).n++; by[d].ids.add(w.id); });
  const rows = Object.keys(by).sort((a, b) => a.localeCompare(b, 'vi')).map(d => {
    const ids = by[d].ids, ev = hrList('evals').filter(e => ids.has(e.workerId)), avg = ev.length ? Math.round(ev.reduce((s, e) => s + e.total, 0) / ev.length * 100) / 100 : null;
    const exp = hrList('trains').filter(t => ids.has(t.workerId) && t.expiry && hrDaysBetween(hrNowYmd(), t.expiry) <= 60).length;
    return '<tr><td><b>' + hrEsc(d) + '</b></td><td style="text-align:center">' + by[d].n + '</td><td style="text-align:center">' + ev.length + '</td><td style="text-align:center">' + (avg == null ? '—' : '<b>' + avg + '</b> <span class="hr-grade g' + hrEvalGrade(avg) + '">' + hrEvalGrade(avg) + '</span>') + '</td><td style="text-align:center">' + hrList('skills').filter(k => ids.has(k.workerId)).length + '</td><td style="text-align:center">' + hrList('trains').filter(t => ids.has(t.workerId)).length + '</td><td style="text-align:center">' + (exp ? '<span class="hr-warn">' + exp + '</span>' : '0') + '</td><td style="text-align:center">' + hrList('rewards').filter(r => ids.has(r.workerId)).length + '</td></tr>';
  }).join('');
  return rows ? '<div class="hr-tablewrap"><table class="ns-table hr-table"><thead><tr><th>Phòng ban</th><th>Nhân viên</th><th>Lượt đánh giá</th><th>Điểm TB</th><th>Kỹ năng</th><th>Đào tạo/CN</th><th>Sắp hết hạn (≤60 ngày)</th><th>Khen thưởng</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="hr-empty">Chưa có dữ liệu</div>';
}
