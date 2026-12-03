// src/modules/hr/hr-pro-ui.js — v2.15.0: điều phối các tab Nhân sự mở rộng (Tổng quan · Tổ chức · Hợp đồng & hồ sơ · Năng lực & đánh giá · Nhật ký)
// Chỉ GẮN THÊM tab vào thanh tab sẵn có của renderNhanSu(); không đổi các tab cũ. Mỗi tab dựng khi mở, dữ liệu lấy trực tiếp từ DB + kho hr-store.
const HR_PRO_TABS = [
  {id:'tongquan', label:'📊 Tổng quan', show:() => hrCan('report', 'read'), html:() => hrDashboardHtml()},
  {id:'tochuc', label:'🏢 Tổ chức', show:() => hrCan('org', 'read'), html:() => hrOrgPanelHtml()},
  {id:'hopdong', label:'📄 Hợp đồng & hồ sơ', show:() => hrRoleOf() !== '', html:() => hrSubPanel('hopdong', [['contracts', '📄 Hợp đồng'], ['hrdocs', '🗂️ Hồ sơ & tài liệu']])},
  {id:'danhgia', label:'⭐ Năng lực & đánh giá', show:() => hrRoleOf() !== '', html:() => hrSubPanel('danhgia', [['evals', '⭐ Đánh giá'], ['skills', '🛠️ Kỹ năng'], ['trains', '🎓 Đào tạo/Chứng nhận'], ['rewards', '🏆 Khen thưởng'], ['_report', '📈 Báo cáo phòng ban']])},
  {id:'nhatky', label:'🧾 Nhật ký', show:() => hrCan('audit', 'read'), html:() => hrAuditPanel()}
];
let _hrSub = {hopdong: 'contracts', danhgia: 'evals'};
function hrProTabIsPro(id){ return HR_PRO_TABS.some(t => t.id === id); }
function hrProTabAllowed(id){ const t = HR_PRO_TABS.find(x => x.id === id); try{ return !!(t && t.show()); }catch(e){ return false; } }
function hrProTabButtons(cur){ return HR_PRO_TABS.filter(t => hrProTabAllowed(t.id)).map(t => '<button class="ns-tab' + (cur === t.id ? ' active' : '') + '" data-tab="' + t.id + '" onclick="goNsTab(\'' + t.id + '\')">' + t.label + '</button>').join(''); }
function hrProPanels(cur){ return HR_PRO_TABS.filter(t => hrProTabAllowed(t.id)).map(t => '<div class="ns-panel' + (cur === t.id ? ' active' : '') + '" data-tab="' + t.id + '"><div class="card hr-pro" id="hrp_' + t.id + '" style="padding:14px"></div></div>').join(''); }
function hrSubPanel(tab, subs){
  const cur = _hrSub[tab];
  return '<div class="hr-seg" role="tablist">' + subs.map(s => '<button type="button" class="' + (cur === s[0] ? 'on' : '') + '" role="tab" onclick="hrSubSet(\'' + tab + '\',\'' + s[0] + '\')">' + s[1] + '</button>').join('') + '</div>' +
    (cur === '_report' ? '<div class="hr-toolbar"><b style="color:var(--brand)">📈 Báo cáo tổng hợp theo phòng ban</b></div>' + hrDeptReportHtml() : hrCrudPanel(cur));
}
function hrSubSet(tab, v){ _hrSub[tab] = v; hrProRender(tab); }
function hrProRender(tab){
  try{
    if(typeof currentTab !== 'undefined' && currentTab !== 'nhanSu') return;
    const t = tab || ((typeof _nsTab !== 'undefined') ? _nsTab : ''); const def = HR_PRO_TABS.find(x => x.id === t); if(!def) return;
    const el = document.getElementById('hrp_' + t); if(!el || !hrProTabAllowed(t)) return;
    el.innerHTML = def.html();
  }catch(e){ console.error('hrProRender', e); const el = document.getElementById('hrp_' + tab); if(el) el.innerHTML = '<div class="hr-empty">⚠️ Không dựng được tab này: ' + hrEsc(e && e.message) + '</div>'; }
}
// Dữ liệu từ thiết bị khác về → chỉ vẽ lại tab đang mở, KHÔNG vẽ lại khi người dùng đang gõ / đang mở hộp thoại
function hrRefreshUI(){
  try{
    if(typeof currentTab === 'undefined' || currentTab !== 'nhanSu' || typeof _nsTab === 'undefined' || !hrProTabIsPro(_nsTab)) return;
    const a = document.activeElement; if(a && a.closest && a.closest('.hr-pro') && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    if(document.querySelector('.modal.open')) return;
    clearTimeout(hrRefreshUI._t); hrRefreshUI._t = setTimeout(() => hrProRender(_nsTab), 150);
  }catch(e){}
}
// ── Hộp "Xung đột cần xử lý" (mở từ bảng trạng thái đồng bộ) ──
function hrOpenConflicts(){
  let el = document.getElementById('hrConfModal'); if(!el){ el = document.createElement('div'); el.className = 'modal'; el.id = 'hrConfModal'; document.body.appendChild(el); }
  const l = hrStoreConflicts(), why = {edited:'Bản ghi đã được thiết bị khác sửa', 'deleted-elsewhere':'Bản ghi đã bị xóa ở thiết bị khác', 'edited-after-delete':'Bản ghi bạn xóa đã được sửa ở thiết bị khác', 'id-exists':'Mã bản ghi đã tồn tại'};
  const fld = r => r ? Object.keys(r).filter(k => ['id', 'ver', 'updatedAt', 'updatedBy', 'createdAt', 'createdBy'].indexOf(k) < 0 && typeof r[k] !== 'object').slice(0, 5).map(k => hrEsc(k) + ': ' + hrEsc(String(r[k]).slice(0, 40))).join(' · ') : '(không còn)';
  el.innerHTML = '<div class="modal-box"><div class="modal-handle"></div><div class="modal-title">⚠️ Xung đột dữ liệu nhân sự</div>' + (l.length ? l.map((c, i) => '<div class="hr-card" style="margin-bottom:8px"><div style="font-weight:700">' + hrEsc(c.coll) + ' · ' + hrEsc(why[c.why] || c.why) + '</div><div class="hr-diff"><b>Bản máy chủ (đang dùng):</b> ' + fld(c.theirs) + '</div><div class="hr-diff"><b>Bản của bạn:</b> ' + fld(c.mine) + '</div><div style="display:flex;gap:8px;margin-top:6px"><button class="btn btn-ghost" onclick="hrConflictUseTheirs(' + i + ');hrOpenConflicts()">Dùng bản máy chủ</button>' + (c.mine ? '<button class="btn btn-primary" onclick="hrConflictKeepMine(' + i + ');hrOpenConflicts()">Giữ bản của tôi</button>' : '') + '</div></div>').join('') : '<div class="hr-empty">Không còn xung đột</div>') + '<div class="modal-footer"><button class="btn btn-ghost" onclick="closeModal(\'hrConfModal\');hrProRender()">Đóng</button></div></div>';
  openModal('hrConfModal');
}

// ── Trường nhân sự trong form tài khoản (chỉ Admin lưu được — kiểm tra ở saveUser) ──
function hrUserFormFill(u){
  const sel = document.getElementById('ufWorkerId'); if(!sel) return;
  sel.innerHTML = '<option value="">— Chưa liên kết —</option>' + hrWorkerOptions().map(o => '<option value="' + hrEsc(o.v) + '">' + hrEsc(o.l) + '</option>').join('');
  sel.value = (u && u.workerId) || ''; document.getElementById('ufHrRole').value = (u && u.hrRole) || ''; document.getElementById('ufHrDepts').value = (u && Array.isArray(u.hrDepts)) ? u.hrDepts.join(', ') : '';
}
function hrUserFormRead(){
  const role = document.getElementById('ufHrRole'); if(!role) return {fields: {}};
  const r = role.value, wid = document.getElementById('ufWorkerId').value, depts = document.getElementById('ufHrDepts').value.split(',').map(x => x.trim()).filter(Boolean);
  if(r === 'manager' && !depts.length) return {error: 'Trưởng phòng cần nhập ít nhất 1 phòng ban phụ trách'};
  if(r === 'employee' && !wid) return {error: 'Vai trò Nhân viên cần liên kết hồ sơ nhân viên'};
  return {fields: {hrRole: r, workerId: wid, hrDepts: r === 'manager' ? depts : []}};
}
