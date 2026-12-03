// src/modules/hr/hr-org.js — v2.15.0: PHÒNG BAN · CHỨC VỤ · SƠ ĐỒ TỔ CHỨC · ĐIỀU CHUYỂN (có lịch sử)
// Hồ sơ nhân viên vẫn lưu tên bộ phận/chức vụ dạng chữ (w.boPhan, w.chucVu) như cũ để không ảnh hưởng Chấm công / Lịch làm việc.
// Danh mục phòng ban/chức vụ (hrx.depts, hrx.positions) chỉ bổ sung: trưởng phòng, người quản lý, chức vụ theo từng phòng.
function hrDepts(){ return hrList('depts').slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi')); }
function hrDeptByName(n){ n = String(n || '').trim().toLowerCase(); return hrList('depts').find(d => String(d.name).trim().toLowerCase() === n) || null; }
function hrPositionsOf(deptId){ return hrList('positions').filter(p => p.deptId === deptId).sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi')); }
function hrWorkersInDept(name){ return (DB.workers || []).filter(w => String(w.boPhan || '').trim() === String(name || '').trim()); }
function hrDeptRefs(d){    // mọi dữ liệu còn tham chiếu tới phòng ban
  const ws = hrWorkersInDept(d.name);
  const sch = (DB.lichLamViec || []).filter(x => x && Object.keys(x).some(k => typeof x[k] === 'string' && x[k].trim() === String(d.name).trim() && /bo|phan|dept|nhom|to/i.test(k))).length;
  return {workers: ws.length, active: ws.filter(w => (w.trangThai || 'Đang làm') !== 'Đã nghỉ việc').length, schedules: sch};
}
function hrDeptSave(v, id){
  if(hrGuard('org', 'write')) return 'Không có quyền';
  const name = String(v.name || '').trim(); if(!name) return 'Nhập tên phòng ban';
  const dup = hrDepts().find(d => d.id !== id && d.name.trim().toLowerCase() === name.toLowerCase()); if(dup) return 'Tên phòng ban đã tồn tại';
  const old = id ? hrGet('depts', id) : null;
  if(old && old.name !== name){ const r = hrDeptRefs(old); if(r.workers || r.schedules) return 'Phòng ban đang có ' + r.workers + ' nhân viên' + (r.schedules ? ' và dữ liệu lịch làm việc' : '') + ' — không thể đổi tên. Hãy điều chuyển nhân viên sang phòng mới.'; }
  if(v.headId && !(DB.workers || []).some(w => w.id === v.headId)) return 'Trưởng phòng không hợp lệ';
  const rec = Object.assign({}, old || {}, {id: id || undefined, name: name, headId: v.headId || '', managerId: v.managerId || '', note: v.note || ''});
  const before = old ? Object.assign({}, old) : null;
  const saved = hrPut('depts', rec);
  hrAudit(old ? 'Sửa' : 'Thêm', 'Phòng ban', saved.id, name, before, saved);
  hrOrgRefresh(); return '';
}
function hrDeptDelete(id){
  if(hrGuard('org', 'write')) return;
  const d = hrGet('depts', id); if(!d) return;
  const r = hrDeptRefs(d);
  if(r.workers || r.schedules){ showToast('🚫 Không thể xoá "' + d.name + '": còn ' + r.workers + ' nhân viên' + (r.schedules ? ' + dữ liệu lịch làm việc' : '') + ' thuộc phòng ban này. Hãy điều chuyển trước.', true); return; }
  const poss = hrPositionsOf(id);
  confirm2('Xóa phòng ban', 'Xóa "' + d.name + '"' + (poss.length ? ' cùng ' + poss.length + ' chức vụ thuộc phòng này' : '') + '? (Không có nhân viên nào thuộc phòng ban này.)', () => {
    poss.forEach(p => hrDel('positions', p.id)); hrDel('depts', id);
    hrAudit('Xóa', 'Phòng ban', id, d.name, d, null); hrOrgRefresh(); showToast('🗑️ Đã xóa phòng ban');
  });
}
function hrPositionSave(deptId, v, id){
  if(hrGuard('org', 'write')) return 'Không có quyền';
  const name = String(v.name || '').trim(); if(!name) return 'Nhập tên chức vụ';
  if(hrPositionsOf(deptId).some(p => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) return 'Chức vụ đã có trong phòng ban này';
  const old = id ? hrGet('positions', id) : null, d = hrGet('depts', deptId);
  if(old && old.name !== name && hrWorkersInDept(d && d.name).some(w => w.chucVu === old.name)) return 'Đang có nhân viên giữ chức vụ này — không thể đổi tên';
  const saved = hrPut('positions', Object.assign({}, old || {}, {id: id || undefined, deptId: deptId, name: name}));
  hrAudit(old ? 'Sửa' : 'Thêm', 'Chức vụ', saved.id, (d ? d.name + ' / ' : '') + name, old, saved); hrOrgRefresh(); return '';
}
function hrPositionDelete(id){
  if(hrGuard('org', 'write')) return;
  const p = hrGet('positions', id); if(!p) return; const d = hrGet('depts', p.deptId);
  const n = hrWorkersInDept(d && d.name).filter(w => w.chucVu === p.name).length;
  if(n){ showToast('🚫 Không thể xoá chức vụ "' + p.name + '": ' + n + ' nhân viên đang giữ.', true); return; }
  confirm2('Xóa chức vụ', 'Xóa chức vụ "' + p.name + '"?', () => { hrDel('positions', id); hrAudit('Xóa', 'Chức vụ', id, p.name, p, null); hrOrgRefresh(); });
}
// Đăng ký các tên phòng ban đang dùng trong hồ sơ nhưng chưa có trong danh mục (không tạo dữ liệu giả — chỉ ghi nhận tên có thật)
function hrUndeclaredDepts(){ const have = new Set(hrDepts().map(d => d.name.trim().toLowerCase())); const out = new Set(); (DB.workers || []).forEach(w => { const n = String(w.boPhan || '').trim(); if(n && !have.has(n.toLowerCase())) out.add(n); }); return Array.from(out); }
function hrDeclareDepts(){
  if(hrGuard('org', 'write')) return;
  const names = hrUndeclaredDepts(); names.forEach(n => { const s = hrPut('depts', {name: n, headId: '', managerId: '', note: ''}); hrAudit('Thêm', 'Phòng ban', s.id, n, null, s, 'Khai báo từ dữ liệu hồ sơ có sẵn'); });
  hrOrgRefresh(); showToast('✅ Đã khai báo ' + names.length + ' phòng ban đang dùng trong hồ sơ');
}

// ── Điều chuyển ──
function hrTransferWorker(workerId, toDept, toPos, date, reason){
  if(hrGuard('profile', 'transfer')) return 'Chỉ Quản trị viên được điều chuyển nhân viên';
  const w = (DB.workers || []).find(x => x.id === workerId); if(!w) return 'Không tìm thấy nhân viên';
  toDept = String(toDept || '').trim(); toPos = String(toPos || '').trim();
  if(!toDept) return 'Chọn phòng ban mới';
  if(toDept === String(w.boPhan || '').trim() && toPos === String(w.chucVu || '').trim()) return 'Phòng ban và chức vụ không thay đổi';
  if(!date) return 'Chọn ngày hiệu lực';
  const before = {boPhan: w.boPhan || '', chucVu: w.chucVu || ''};
  // nếu đang là trưởng phòng / người quản lý của phòng cũ → gỡ khỏi vai trò đó (ghi vào nhật ký)
  const lost = [];
  hrDepts().forEach(d => { if((d.headId === w.id || d.managerId === w.id) && d.name !== toDept){ const nd = Object.assign({}, d); if(d.headId === w.id) nd.headId = ''; if(d.managerId === w.id) nd.managerId = ''; hrPut('depts', nd); lost.push(d.name); } });
  w.boPhan = toDept; w.chucVu = toPos || w.chucVu || '';
  w.ver = (w.ver || 0) + 1;
  saveWorkers();
  const t = hrPut('transfers', {workerId: w.id, workerName: w.name || '', fromDept: before.boPhan, fromPos: before.chucVu, toDept: toDept, toPos: w.chucVu, date: date, reason: reason || ''});
  hrAudit('Điều chuyển', 'Nhân viên', w.id, w.name || '', before, {boPhan: w.boPhan, chucVu: w.chucVu}, (reason ? 'Lý do: ' + reason : '') + (lost.length ? ' · Gỡ vai trò trưởng/quản lý phòng: ' + lost.join(', ') : ''));
  try{ log('Điều chuyển nhân viên', (w.name || '?') + ': ' + (before.boPhan || '—') + ' → ' + toDept, '', before, {boPhan: toDept, chucVu: w.chucVu}); }catch(e){}
  if(typeof refreshWorkerViews === 'function') refreshWorkerViews(); hrOrgRefresh();
  return '';
}
function hrTransferHistory(workerId){ return hrList('transfers').filter(t => !workerId || t.workerId === workerId).sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.createdAt - a.createdAt); }

// ── Giao diện ──
function hrOrgRefresh(){ if(typeof hrProRender === 'function') hrProRender('tochuc'); }
function hrDeptForm(id){
  const d = id ? hrGet('depts', id) : null, wo = hrWorkerOptions(w => (w.trangThai || 'Đang làm') !== 'Đã nghỉ việc');
  hrFormDialog({title: d ? '✏️ Sửa phòng ban' : '➕ Thêm phòng ban', values: d || {}, onSubmit: v => hrDeptSave(v, id), fields: [
    {key:'name', label:'Tên phòng ban / tổ', required:true, full:true}, {key:'headId', label:'Trưởng phòng', type:'select', options: wo}, {key:'managerId', label:'Người quản lý', type:'select', options: wo}, {key:'note', label:'Ghi chú', type:'textarea', full:true}]});
}
function hrPositionForm(deptId, id){ const p = id ? hrGet('positions', id) : null; hrFormDialog({title: p ? '✏️ Sửa chức vụ' : '➕ Thêm chức vụ', values: p || {}, onSubmit: v => hrPositionSave(deptId, v, id), fields: [{key:'name', label:'Tên chức vụ', required:true, full:true}]}); }
function hrTransferForm(workerId){
  const w = workerId ? (DB.workers || []).find(x => x.id === workerId) : null;
  hrFormDialog({title: '🔀 Điều chuyển nhân viên', submitLabel: 'Điều chuyển', values: w ? {workerId: w.id, date: hrNowYmd()} : {date: hrNowYmd()}, onSubmit: v => hrTransferWorker(v.workerId, v.toDept, v.toPos, v.date, v.reason), fields: [
    {key:'workerId', label:'Nhân viên', type:'select', required:true, full:true, options: hrWorkerOptions(x => (x.trangThai || 'Đang làm') !== 'Đã nghỉ việc')},
    {key:'toDept', label:'Phòng ban mới', type:'select', required:true, options: (typeof nsDeptList === 'function' ? nsDeptList() : [])},
    {key:'toPos', label:'Chức vụ mới', type:'select', options: (typeof nsPositionList === 'function' ? nsPositionList() : []), hint:'Bỏ trống = giữ chức vụ hiện tại'},
    {key:'date', label:'Ngày hiệu lực', type:'date', required:true}, {key:'reason', label:'Lý do', type:'textarea', full:true}]});
}
function hrOrgChartHtml(){
  const ds = hrDepts(); const act = w => (w.trangThai || 'Đang làm') === 'Đang làm';
  const byName = n => hrWorkersInDept(n).filter(act);
  const undeclared = hrUndeclaredDepts();
  if(!ds.length && !undeclared.length) return '<div class="hr-empty">Chưa có phòng ban nào. Bấm “➕ Thêm phòng ban” để bắt đầu.</div>';
  const card = (name, d) => {
    const members = byName(name), head = d && d.headId ? hrWorkerName(d.headId) : '', mgr = d && d.managerId ? hrWorkerName(d.managerId) : '';
    const poss = d ? hrPositionsOf(d.id) : [];
    return '<div class="hr-org-node"><div class="hr-org-title">' + hrEsc(name) + '<span class="hr-org-cnt">' + members.length + ' người</span></div>' +
      '<div class="hr-org-line"><span>Trưởng phòng</span><b>' + (head ? hrEsc(head) : '<i>chưa đặt</i>') + '</b></div><div class="hr-org-line"><span>Quản lý</span><b>' + (mgr ? hrEsc(mgr) : '<i>chưa đặt</i>') + '</b></div>' +
      (poss.length ? '<div class="hr-org-pos">' + poss.map(p => '<span>' + hrEsc(p.name) + ' · ' + members.filter(m => m.chucVu === p.name).length + '</span>').join('') + '</div>' : '') +
      (members.length ? '<details class="hr-org-mem"><summary>Danh sách nhân viên</summary>' + members.map(m => '<div>' + hrEsc(m.name || '(chưa đặt tên)') + ' <small>' + hrEsc(m.chucVu || '') + '</small></div>').join('') + '</details>' : '') + '</div>';
  };
  return '<div class="hr-org"><div class="hr-org-root">ĐÔNG PHƯƠNG</div><div class="hr-org-children">' + ds.map(d => card(d.name, d)).join('') + undeclared.map(n => card(n, null).replace('hr-org-node', 'hr-org-node hr-org-undecl')).join('') + '</div></div>';
}
function hrOrgPanelHtml(){
  const canW = hrCan('org', 'write'), ds = hrDepts(), und = hrUndeclaredDepts();
  const rows = ds.map(d => { const r = hrDeptRefs(d), poss = hrPositionsOf(d.id);
    return '<tr><td><b>' + hrEsc(d.name) + '</b></td><td>' + (d.headId ? hrEsc(hrWorkerName(d.headId)) : '—') + '</td><td>' + (d.managerId ? hrEsc(hrWorkerName(d.managerId)) : '—') + '</td><td style="text-align:center">' + r.active + (r.workers !== r.active ? ' <small>/ ' + r.workers + '</small>' : '') + '</td>' +
      '<td>' + (poss.map(p => '<span class="hr-chip">' + hrEsc(p.name) + (canW ? ' <a href="#" title="Sửa" onclick="hrPositionForm(\'' + d.id + '\',\'' + p.id + '\');return false">✏️</a><a href="#" title="Xóa" onclick="hrPositionDelete(\'' + p.id + '\');return false">✕</a>' : '') + '</span>').join('') || '<span style="color:var(--text4)">—</span>') + (canW ? ' <a href="#" class="hr-add" onclick="hrPositionForm(\'' + d.id + '\');return false">+ chức vụ</a>' : '') + '</td>' +
      (canW ? '<td style="white-space:nowrap"><button class="icon-btn" title="Sửa" onclick="hrDeptForm(\'' + d.id + '\')">✏️</button><button class="icon-btn del" title="Xóa" onclick="hrDeptDelete(\'' + d.id + '\')">🗑</button></td>' : '') + '</tr>'; }).join('');
  const hist = hrTransferHistory().slice(0, 30).map(t => '<tr><td style="white-space:nowrap">' + hrEsc(hrFmtD(t.date)) + '</td><td>' + hrEsc(t.workerName) + '</td><td>' + hrEsc(t.fromDept || '—') + (t.fromPos ? ' <small>(' + hrEsc(t.fromPos) + ')</small>' : '') + '</td><td>→ ' + hrEsc(t.toDept) + (t.toPos ? ' <small>(' + hrEsc(t.toPos) + ')</small>' : '') + '</td><td>' + hrEsc(t.reason || '') + '</td><td>' + hrEsc(t.updatedBy || '') + '</td></tr>').join('');
  return '<div class="hr-toolbar"><b style="color:var(--brand)">🏢 Phòng ban & chức vụ</b><span style="flex:1"></span>' +
    (canW && und.length ? '<button class="set-btn hr-btn" onclick="hrDeclareDepts()" title="Ghi nhận các phòng ban đang dùng trong hồ sơ nhưng chưa khai báo">Khai báo ' + und.length + ' phòng ban đang dùng</button>' : '') +
    (hrCan('profile', 'transfer') ? '<button class="set-btn hr-btn" onclick="hrTransferForm()">🔀 Điều chuyển</button>' : '') +
    (canW ? '<button class="set-btn hr-btn primary" onclick="hrDeptForm()">➕ Thêm phòng ban</button>' : '') + '</div>' +
    (rows ? '<div class="hr-tablewrap"><table class="ns-table hr-table"><thead><tr><th>Phòng ban</th><th>Trưởng phòng</th><th>Người quản lý</th><th style="text-align:center">Nhân viên</th><th>Chức vụ</th>' + (canW ? '<th></th>' : '') + '</tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="hr-empty">Chưa khai báo phòng ban nào' + (und.length ? ' — có ' + und.length + ' tên phòng ban đang dùng trong hồ sơ (bấm “Khai báo”)' : '') + '</div>') +
    '<div class="hr-sub">Sơ đồ tổ chức</div>' + hrOrgChartHtml() +
    '<div class="hr-sub">Lịch sử điều chuyển</div>' + (hist ? '<div class="hr-tablewrap"><table class="ns-table hr-table"><thead><tr><th>Hiệu lực</th><th>Nhân viên</th><th>Từ</th><th>Sang</th><th>Lý do</th><th>Người thực hiện</th></tr></thead><tbody>' + hist + '</tbody></table></div>' : '<div class="hr-empty">Chưa có lần điều chuyển nào</div>');
}
