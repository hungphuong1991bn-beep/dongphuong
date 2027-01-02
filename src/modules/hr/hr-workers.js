// src/modules/hr/hr-workers.js  — tách nguyên văn từ index.html gốc (v2.5.141), KHÔNG đổi logic
// ───────────── (hết phần mô tả — bên dưới là mã GỐC, chuyển nguyên văn) ─────────────


// Render lại đúng tab đang mở (Chấm công hoặc Quản lý nhân sự) sau khi danh
// sách người lao động thay đổi — 2 tab dùng CHUNG 1 nguồn dữ liệu DB.workers
// nên luôn phải đồng bộ với nhau dù thao tác được thực hiện ở tab nào.
function refreshWorkerViews(){
  if(currentTab==='nhanSu') renderNhanSu();
  else renderChamCong();
}

// Sinh mã nhân viên tự động dạng NV001, NV002... dựa trên mã lớn nhất đang có
// (không dùng số thứ tự trong mảng vì nhân viên có thể bị xóa giữa chừng).
function nextWorkerCode(){
  let maxN = 0;
  (DB.workers||[]).forEach(w=>{
    const mt = /^NV(\d+)$/.exec(w.maNV||'');
    if(mt) maxN = Math.max(maxN, parseInt(mt[1],10));
  });
  return 'NV' + String(maxN+1).padStart(3,'0');
}

function addWorker(){if(guardViewer())return;
  const id = uid();
  const fromNhanSu = (currentTab==='nhanSu');
  DB.workers.push({
    id, name:'', maNV: nextWorkerCode(), gioiTinh:'', ngaySinh:'', sdt:'', cccd:'',
    diaChi:'', chucVu:'', boPhan:'', ngayVaoLam: todayStr(), loaiHopDong:'',
    nganHang:'', soTaiKhoan:'', trangThai:'Đang làm', ghiChu:''
  });
  saveWorkers();
  log('Thêm người lao động', `Đã thêm 1 người lao động mới vào bảng chấm công (chưa đặt tên)`, '', null, {workerId:id});
  if(typeof hrAudit==='function') hrAudit('Thêm','Nhân viên',id,'(chưa đặt tên)',null,DB.workers[DB.workers.length-1]);
  refreshWorkerViews();
  setTimeout(()=>{
    if(fromNhanSu){ openWorkerProfile(id); }
    else { const el=document.getElementById('wkName_'+id); if(el){ el.focus(); } }
  }, 30);
}
function renameWorker(id, name){if(guardViewer())return;
  const w = DB.workers.find(x=>x.id===id); if(!w) return;
  const old = w.name;
  name = name.trim();
  if(old===name) return;
  w.name = name;
  saveWorkers();
  log('Sửa tên người lao động', `${old||'(chưa có tên)'} → ${name||'(chưa có tên)'}`, '', {name:old}, {name});
}
// Đếm dữ liệu lịch sử gắn với 1 nhân viên (công, nghỉ phép, kỷ luật) — theo workerId.
function workerHistoryCount(id){
  let att = 0;
  Object.keys(DB.attendance||{}).forEach(ym=>{ const r = (DB.attendance[ym]||{})[id]; if(r) att += Object.keys(r).filter(d=>r[d]!==''&&r[d]!=null).length; });
  const leave = (DB.nghiPhep||[]).filter(k=>k.workerId===id).length;
  const disc  = (DB.kyLuat||[]).filter(k=>k.workerId===id).length;
  return {att, leave, disc, total: att+leave+disc};
}
// ── Xoá hồ sơ người ĐÃ NGHỈ VIỆC (chỉ Admin) ──
// Lưu bản lưu trữ lên máy chủ TRƯỚC (bắt buộc thành công) rồi mới xoá. Công, nghỉ phép, kỷ luật, lương KHÔNG bị xoá
// nên khôi phục là trở lại đầy đủ.
const HR_ARCHIVE='/zz_hr_deleted';
function hrPurgeWorker(w, h){
  const name=w.name||'(chưa có tên)';
  confirm2('Xoá hồ sơ đã nghỉ việc',
    `Xoá "${name}" khỏi danh sách nhân sự? Người này có ${h.att} ô công, ${h.leave} đơn nghỉ phép, ${h.disc} kỷ luật. Dữ liệu đó không bị xoá, nhưng tên sẽ KHÔNG còn hiện trong bảng chấm công các tháng cũ (nên xuất Excel trước nếu cần). Có thể khôi phục ở "Hồ sơ đã xoá".`,
    ()=>hrPurgeRun(w.id));
}
async function hrPurgeRun(id){
  const w=DB.workers.find(x=>x.id===id);
  if(!isAdmin() || !w || w.trangThai!=='Đã nghỉ việc') return;
  if(!fbOk() || !navigator.onLine){ showToast('⚠️ Cần có mạng để lưu bản lưu trữ trước khi xoá', true); return; }
  try{ await fbWrite(HR_ARCHIVE+'/'+encodeURIComponent(id), {deletedAt:Date.now(), deletedBy:currentUser.name, worker:w}, 'PUT'); }
  catch(e){ showToast('❌ Chưa xoá: không lưu được bản lưu trữ ('+(e.message||e)+')', true); return; }
  DB.workers = DB.workers.filter(x=>x.id!==id);
  saveWorkers();
  log('Xóa nhân viên đã nghỉ việc', w.name||id);
  refreshWorkerViews(); showToast('🗑 Đã xoá hồ sơ — có thể khôi phục ở "Hồ sơ đã xoá"');
}
async function hrDeletedOpen(){
  if(!isAdmin()) return;
  let list;
  try{ list=Object.values((await fbRead(HR_ARCHIVE))||{}).filter(r=>r&&r.worker).sort((a,b)=>b.deletedAt-a.deletedAt); }
  catch(e){ showToast('Không tải được danh sách hồ sơ đã xoá', true); return; }
  const old=$('hrDeletedModal'); if(old) old.remove();
  const m=document.createElement('div'); m.id='hrDeletedModal'; m.className='au-modal';
  m.onclick=e=>{ if(e.target===m) m.remove(); };
  m.innerHTML=`<div class="au-dialog" role="dialog" aria-modal="true" aria-label="Hồ sơ đã xoá"><header><h3>Hồ sơ đã xoá (${list.length})</h3><button type="button" class="au-btn" onclick="$('hrDeletedModal').remove()">Đóng</button></header>`+
    (list.length?list.map(r=>`<div class="au-tl-item"><b>${logEsc(r.worker.name||'(chưa có tên)')}</b> ${logEsc(r.worker.maNV||'')}<small>Xoá lúc ${new Date(r.deletedAt).toLocaleString('vi-VN')} bởi ${logEsc(r.deletedBy||'')}</small><button type="button" class="au-btn" data-id="${logEsc(r.worker.id)}" onclick="hrRestoreWorker(this.dataset.id)">Khôi phục</button></div>`).join(''):'<p class="au-empty">Chưa có hồ sơ nào</p>')+'</div>';
  document.body.appendChild(m);
}
async function hrRestoreWorker(id){
  if(!isAdmin()) return;
  try{
    const r=await fbRead(HR_ARCHIVE+'/'+encodeURIComponent(id));
    if(!r||!r.worker) return showToast('Không tìm thấy bản lưu trữ', true);
    if(!DB.workers.some(x=>x.id===id)){ DB.workers.push(r.worker); saveWorkers(); log('Khôi phục hồ sơ nhân viên', r.worker.name||id); }
    await fbWrite(HR_ARCHIVE+'/'+encodeURIComponent(id), null, 'DELETE');
    const m=$('hrDeletedModal'); if(m) m.remove();
    refreshWorkerViews(); showToast('✅ Đã khôi phục hồ sơ');
  }catch(e){ showToast('❌ Khôi phục thất bại: '+(e.message||e), true); }
}

// [GĐ1 v2.6.0] LỖI GỐC: trước đây xóa nhân viên còn XÓA LUÔN toàn bộ công đã chấm của người đó ở mọi tháng
// → mất lịch sử không khôi phục được. NAY: nhân viên đã có lịch sử (công / nghỉ phép / kỷ luật) KHÔNG bị xóa;
// chỉ chuyển sang "Đã nghỉ việc" (giữ nguyên mọi dữ liệu, vẫn xem/xuất được). Chỉ hồ sơ trống (thêm nhầm,
// chưa có lịch sử) mới được xóa hẳn. Chỉ Admin.
function deleteWorker(id){if(guardViewer())return;
  if(!isAdmin()){ showToast('🔒 Chỉ Admin được xóa/cho nghỉ việc nhân viên', true); return; }
  const w = DB.workers.find(x=>x.id===id); if(!w) return;
  const h = workerHistoryCount(id);
  if(h.total>0){
    if((w.trangThai||'Đang làm')==='Đã nghỉ việc'){ hrPurgeWorker(w, h); return; }
    confirm2('Cho nghỉ việc (giữ lịch sử)',
      `"${w.name||'(chưa có tên)'}" đã có ${h.att} ô công, ${h.leave} đơn nghỉ phép, ${h.disc} bản ghi kỷ luật nên KHÔNG thể xóa. Chuyển sang trạng thái "Đã nghỉ việc"? Toàn bộ lịch sử vẫn được giữ nguyên.`, ()=>{
      w.trangThai = 'Đã nghỉ việc'; w.ngayNghiViec = w.ngayNghiViec || todayStr();
      saveWorkers();
      if(typeof hrAudit==='function') hrAudit('Sửa','Nhân viên',w.id,w.name||'',{trangThai:'Đang làm'},{trangThai:'Đã nghỉ việc'},'Cho nghỉ việc (giữ lịch sử)');
      log('Cho nghỉ việc', `${w.name||'(chưa có tên)'} · giữ nguyên ${h.att} ô công, ${h.leave} đơn nghỉ phép, ${h.disc} kỷ luật`, '', {trangThai:'Đang làm'}, {trangThai:'Đã nghỉ việc'});
      refreshWorkerViews(); showToast('✅ Đã chuyển sang Đã nghỉ việc — lịch sử được giữ nguyên');
    });
    return;
  }
  confirm2('Xóa hồ sơ trống', `Xóa "${w.name||'(chưa có tên)'}" khỏi hệ thống? Hồ sơ này chưa có công, nghỉ phép hay kỷ luật nào.`, ()=>{
    DB.workers = DB.workers.filter(x=>x.id!==id);
    try{ if(hrSalaryCan() && hrSalaryGet(id)) hrSalarySet(id, 0); }catch(e){}   // dọn luôn mức lương của hồ sơ đã xoá
    saveWorkers();
    if(typeof hrAudit==='function') hrAudit('Xóa','Nhân viên',id,w.name||'',w,null,'Hồ sơ trống');
    log('Xóa người lao động', `${w.name||'(chưa có tên)'} · hồ sơ trống (chưa có lịch sử)`, '', {workerId:id,name:w.name}, null);
    refreshWorkerViews();
    showToast('Đã xóa');
  });
}

// Gán giá trị cho <select>, tự thêm option tạm nếu giá trị cũ (đã lưu trước đó)
// không nằm trong danh sách chuẩn — để không bị mất/trống dữ liệu cũ.
function setSelectKeepCustom(selectId, value){
  const el = document.getElementById(selectId);
  if(!el) return;
  value = value || '';
  if(value && !Array.from(el.options).some(o=>o.value===value)){
    const opt = document.createElement('option');
    opt.value = value; opt.textContent = value + ' (cũ)';
    el.appendChild(opt);
  }
  el.value = value;
}

// ─── Hồ sơ nhân viên đầy đủ (mở modal sửa chi tiết) ───
function openWorkerProfile(id){
  const w = DB.workers.find(x=>x.id===id); if(!w) return;
  const viewer = !(isAdmin() || (typeof hrCan==='function' && hrCan('profile','write',w))); // Admin, hoặc Trưởng phòng đúng phạm vi, được sửa; còn lại chỉ xem
  $('wpId').value = w.id;
  $('wpName').value = w.name||'';
  $('wpMaNV').value = w.maNV||'';
  $('wpGioiTinh').value = w.gioiTinh||'';
  $('wpNgaySinh').value = w.ngaySinh||'';
  $('wpSdt').value = w.sdt||'';
  $('wpCccd').value = w.cccd||'';
  $('wpDiaChi').value = w.diaChi||'';
  setSelectKeepCustom('wpChucVu', w.chucVu||'');
  setSelectKeepCustom('wpBoPhan', w.boPhan||'');
  $('wpNgayVaoLam').value = w.ngayVaoLam||'';
  $('wpLoaiHopDong').value = w.loaiHopDong||'';
  // v2.9.0: LƯƠNG chỉ Admin. Tài khoản khác: ẩn hẳn ô, KHÔNG nạp giá trị nào vào DOM.
  const _canSal = hrSalaryCan();
  if(_canSal){ try{ hrSalaryCaptureLegacy(); }catch(e){} }   // lương cũ còn trong hồ sơ → hiện đúng cho Admin
  const _salBox = document.getElementById('wpSalaryField'); if(_salBox) _salBox.style.display = _canSal ? '' : 'none';
  // v2.12.0: ô lương theo NGÀY sửa trực tiếp được (chỉ Admin). Nhớ mức gốc để biết có đổi hay không.
  const _salInp = $('wpLuongCoBan'), _cur = _canSal ? hrSalaryGet(w.id) : 0;
  _salInp.value = _cur ? _cur.toLocaleString('vi-VN') : '';
  _salInp.dataset.orig = _cur ? String(_cur) : '';
  const _salDate = document.getElementById('wpSalaryDate'); if(_salDate) _salDate.value = todayStr();
  const _salWrap = document.getElementById('wpSalaryDateWrap'); if(_salWrap) _salWrap.style.display = 'none';
  const _salFmt = document.getElementById('wpSalaryFmt'); if(_salFmt) _salFmt.textContent = '';
  $('wpNganHang').value = w.nganHang||'';
  $('wpSoTaiKhoan').value = w.soTaiKhoan||'';
  $('wpTrangThai').value = w.trangThai||'Đang làm';
  $('wpGhiChu').value = w.ghiChu||'';
  document.getElementById('workerProfileTitle').textContent = viewer ? '👁 Hồ sơ nhân viên' : '✏️ Sửa hồ sơ nhân viên';
  document.querySelectorAll('#workerProfileModal input, #workerProfileModal select, #workerProfileModal textarea').forEach(el=>{ el.disabled = viewer; });
  const saveBtn = document.getElementById('wpSaveBtn');
  if(saveBtn) saveBtn.style.display = viewer ? 'none' : '';
  const _hist = document.getElementById('wpHistory'); if(_hist) _hist.innerHTML = renderWorkerHistoryHtml(w);
  if(typeof hrProfileExtOpen==='function') hrProfileExtOpen(w);   // v2.15.0: danh mục phòng/chức vụ, email, quản lý, ảnh, che số nhạy cảm
  if(!viewer && typeof hrProfileApplyMask==='function') hrProfileApplyMask(w);
  document.querySelectorAll('#workerProfileModal input, #workerProfileModal select, #workerProfileModal textarea').forEach(el=>{ if(viewer || el.dataset.masked==='1') el.disabled = true; });
  openModal('workerProfileModal');
}
// Đóng hồ sơ: xoá giá trị lương khỏi ô nhập (không để sót trong DOM sau khi đóng)
function closeWorkerProfile(){
  const el = document.getElementById('wpLuongCoBan'); if(el){ el.value = ''; el.dataset.orig = ''; }
  closeModal('workerProfileModal');
}
// Gõ vào ô lương: tự chèn dấu chấm ngăn cách nghìn; chỉ hiện ô "Áp dụng từ ngày" khi số đã khác mức hiện tại
// v2.12.1: KHÔNG định dạng lại ô khi đang gõ (bản 2.12.0 chèn dấu chấm giữa chừng làm con trỏ/bộ gõ điện thoại nhảy số,
// vd gõ 330000 ra 333000). Đang gõ: chỉ giữ chữ số; hiện số đã định dạng ở dòng bên dưới; ô được định dạng khi rời ô.
function wpSalaryInput(el){
  let v = String(el.value || '');
  if(/\D/.test(v)){ v = v.replace(/\D/g, ''); el.value = v; }   // chỉ ghi lại khi có ký tự lạ → không làm nhảy con trỏ
  const digits = v.replace(/^0+(?=\d)/, '');
  const fmt = document.getElementById('wpSalaryFmt'); if(fmt) fmt.textContent = digits ? '= ' + Number(digits).toLocaleString('vi-VN') + ' VNĐ/ngày' : '';
  const wrap = document.getElementById('wpSalaryDateWrap');
  if(wrap) wrap.style.display = (digits && digits !== (el.dataset.orig || '')) ? '' : 'none';
}
function wpSalaryFocus(el){ el.value = String(el.value || '').replace(/\D/g, ''); }
function wpSalaryBlur(el){
  const d = String(el.value || '').replace(/\D/g, '');
  el.value = d ? Number(d).toLocaleString('vi-VN') : '';
}
function saveWorkerProfile(){
  if(guardViewer())return;
  const id = $('wpId').value;
  const w = DB.workers.find(x=>x.id===id); if(!w) return;
  if(!isAdmin() && !(typeof hrCan==='function' && hrCan('profile','write',w))){ showToast('🔒 Chỉ Admin (hoặc Trưởng phòng đúng phạm vi) mới có quyền sửa hồ sơ nhân viên', true); return; }
  // v2.15.0: hồ sơ vừa được thiết bị khác cập nhật kể từ lúc mở form → KHÔNG ghi đè bản mới bằng bản cũ
  const _sig0 = $('wpId').dataset.sig;
  if(_sig0 && typeof hrWorkerSig==='function' && hrWorkerSig(w) !== _sig0){ showToast('⚠️ Hồ sơ này vừa được cập nhật từ thiết bị khác. Đã nạp lại bản mới nhất — hãy kiểm tra rồi sửa lại.', true); openWorkerProfile(id); return; }
  const _email = (document.getElementById('wpEmail')||{value:''}).value.trim();
  if(_email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(_email)){ showToast('⚠️ Email không hợp lệ', true); return; }
  const _phep = (document.getElementById('wpPhepNam')||{value:''}).value.trim();
  if(_phep!=='' && (!isFinite(Number(_phep)) || Number(_phep)<0 || Number(_phep)>366)){ showToast('⚠️ Ngày phép năm không hợp lệ (0–366)', true); return; }
  const _before = JSON.parse(JSON.stringify(w));
  const _name = $('wpName').value.trim(), _ma = $('wpMaNV').value.trim();
  if(!_name){ showToast('⚠️ Vui lòng nhập họ và tên nhân viên', true); return; }
  if(_ma && DB.workers.some(x=>x.id!==id && (x.maNV||'').trim().toLowerCase()===_ma.toLowerCase())){ showToast('⚠️ Mã nhân viên "'+_ma+'" đã có người khác dùng', true); return; }
  // v2.12.0: lương theo ngày — kiểm tra TRƯỚC khi sửa bất kỳ trường nào để lỗi lương không làm hồ sơ lưu dở
  let _salChange = null;
  if(hrSalaryCan()){
    const _inp = $('wpLuongCoBan'), _txt = String(_inp.value || '').trim(), _raw = _txt.replace(/\D/g, ''), _orig = Number(_inp.dataset.orig) || 0;
    if(_txt && !_raw){ showToast('⚠️ Lương theo ngày không hợp lệ — chỉ nhập số tiền (VNĐ/ngày)', true); return; }
    if(_raw){
      const _n = hrSalaryNum(_raw);
      if(!_n){ showToast('⚠️ Lương theo ngày không hợp lệ — chỉ nhập số tiền (VNĐ/ngày)', true); return; }
      if(_n !== _orig){
        const _d = ($('wpSalaryDate').value || '').trim();
        if(!/^\d{4}-\d{2}-\d{2}$/.test(_d)){ showToast('⚠️ Vui lòng chọn ngày áp dụng mức lương mới', true); return; }
        if(typeof hrSalaryUnitNeedsAction === 'function' && hrSalaryUnitNeedsAction()){ showToast('⚠️ Cần xác nhận quy đổi lương từ tháng sang ngày trước khi sửa lương', true); if(typeof hrSalaryUnitPrompt === 'function') hrSalaryUnitPrompt(); return; }
        _salChange = {workerId: id, date: _d, to: _n};
      }
    }
  }
  w.name = _name;
  w.maNV = _ma;
  w.gioiTinh = $('wpGioiTinh').value;
  w.ngaySinh = $('wpNgaySinh').value;
  w.sdt = $('wpSdt').value.trim();
  if($('wpCccd').dataset.masked!=='1') w.cccd = $('wpCccd').value.trim();   // số bị che (không có quyền xem) thì KHÔNG ghi đè
  w.diaChi = $('wpDiaChi').value.trim();
  w.chucVu = $('wpChucVu').value.trim();
  w.boPhan = $('wpBoPhan').value.trim();
  w.ngayVaoLam = $('wpNgayVaoLam').value;
  w.loaiHopDong = $('wpLoaiHopDong').value;
  if($('wpNganHang').dataset.masked!=='1'){ w.nganHang = $('wpNganHang').value.trim(); w.soTaiKhoan = $('wpSoTaiKhoan').value.trim(); }
  w.trangThai = $('wpTrangThai').value;
  // Ngày nghỉ việc: tự ghi khi chuyển sang "Đã nghỉ việc" (dùng tính thâm niên), bỏ khi quay lại làm việc
  if(w.trangThai==='Đã nghỉ việc'){ if(!w.ngayNghiViec) w.ngayNghiViec = todayStr(); } else { delete w.ngayNghiViec; }
  w.ghiChu = $('wpGhiChu').value.trim();
  w.email = _email; w.phepNam = _phep===''?'':Number(_phep); w.quanLy = (document.getElementById('wpQuanLy')||{value:''}).value || '';
  w.ver = (w.ver||0)+1;
  // v2.9.0: lương lưu riêng (chỉ Admin) — KHÔNG ghi vào hồ sơ chung, KHÔNG đưa số tiền vào nhật ký
  // v2.12.0: lương THEO NGÀY sửa được ngay trong hồ sơ (chỉ Admin) nhưng vẫn đi qua hrRaiseAdd → có lịch sử theo ngày áp dụng
  let _salRes = null;
  if(hrSalaryCan()){
    try{ hrSalaryCaptureLegacy(); }catch(e){}
    delete w.luongCoBan;   // không bao giờ để lương trong hồ sơ chung
    if(_salChange) _salRes = hrRaiseAdd({workerId: _salChange.workerId, date: _salChange.date, to: _salChange.to, adjust: true, reason: 'Sửa từ hồ sơ nhân viên'});
  }
  saveWorkers();
  if(typeof hrAudit==='function') hrAudit('Sửa','Nhân viên',id,w.name||'',_before,w);
  log('Sửa hồ sơ nhân viên', `${w.name||'(chưa có tên)'} · ${w.chucVu||''} ${w.boPhan?('· '+w.boPhan):''}`, '', null, {workerId:id});
  if(_salRes && _salRes.ok) log(_salRes.raise.kind === 'adjust' ? 'Điều chỉnh lương' : 'Tăng lương', `${_salRes.raise.workerName || '?'} · hiệu lực ${_salRes.raise.date} (số tiền không ghi vào nhật ký)`, '');
  const _se = document.getElementById('wpLuongCoBan'); if(_se){ _se.value = ''; _se.dataset.orig = ''; }
  closeModal('workerProfileModal');
  if(_salRes && !_salRes.ok) showToast('✅ Đã lưu hồ sơ — nhưng KHÔNG đổi được lương: ' + _salRes.error, true);
  else showToast(_salRes && _salRes.ok ? '✅ Đã lưu hồ sơ và cập nhật lương theo ngày' : '✅ Đã lưu hồ sơ nhân viên');
  refreshWorkerViews();
}
