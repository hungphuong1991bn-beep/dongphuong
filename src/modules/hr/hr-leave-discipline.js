// src/modules/hr/hr-leave-discipline.js  — tách nguyên văn từ index.html gốc (v2.5.141), KHÔNG đổi logic
// ───────────── (hết phần mô tả — bên dưới là mã GỐC, chuyển nguyên văn) ─────────────


function parseCongValNum(s){ const n=parseFloat(s); return isNaN(n)?0:n; }

let _npEditId = null; // id đơn nghỉ phép đang SỬA (null = đang thêm mới)
// Bộ lọc danh sách đơn nghỉ phép (v2.9.0; v2.16: thêm phòng ban, khoảng ngày, "đang nghỉ"). month giữ lại để tương thích.
function npFilterDefault(){ return {status:'all', month:'', q:'', dept:'all', from:'', to:'', now:false}; }
let _npFilter = npFilterDefault();
function npFilterIsDefault(){ const F=_npFilter; return F.status==='all' && !F.month && !(F.q||'').trim() && (!F.dept||F.dept==='all') && !F.from && !F.to && !F.now; }
// Vẽ lại danh sách + thẻ KPI/ô lọc (hrLeaveKpiRefresh nằm ở hr-leave-ui.js) theo bộ lọc hiện tại
function npRefreshList(){
  const el=document.getElementById('nghiPhepList'); if(el && typeof renderNghiPhepList==='function') el.innerHTML = renderNghiPhepList();
  if(typeof hrLeaveKpiRefresh==='function') hrLeaveKpiRefresh();
}
function npSetFilter(k, v){ _npFilter[k] = v; npRefreshList(); }
function npResetFilter(){ _npFilter = npFilterDefault(); npRefreshList(); }
function npSetFormMode(edit){
  const t=document.getElementById('npFormTitle'), b=document.getElementById('npSaveBtn');
  if(t) t.textContent = edit ? 'Chỉnh sửa đơn nghỉ phép' : 'Tạo đơn nghỉ phép';
  if(b) b.textContent = edit ? 'Lưu thay đổi' : 'Lưu đơn';
}
// Báo lỗi nhập liệu: toast (như cũ) + dòng lỗi ngay trong cửa sổ nhập (nếu đang mở)
function npFail(msg){
  showToast('⚠️ '+msg, true);
  const e=document.getElementById('npFormErr'); if(e){ e.textContent=msg; e.classList.add('show'); }
}
function openNghiPhepForm(){if(guardViewer())return;
  if(typeof npFormEnsure==='function') npFormEnsure();
  _npEditId=null; npSetFormMode(false);
  const setV=(id,v)=>{const e=document.getElementById(id); if(e) e.value=v;};
  setV('np_worker',''); setV('np_loai','Nghỉ phép năm'); setV('np_from',todayStr()); setV('np_to',todayStr()); setV('np_lydo',''); setV('np_status','Chờ duyệt');
  if(typeof npFormShow==='function') npFormShow();
}
function closeNghiPhepForm(){
  if(typeof npFormHide==='function') npFormHide();
  _npEditId=null; npSetFormMode(false);
}
function editNghiPhep(id){if(guardViewer())return;
  const rec=(DB.nghiPhep||[]).find(k=>k.id===id);
  if(!rec){ showToast('⚠️ Không tìm thấy đơn nghỉ phép', true); return; }
  if(!isAdmin() && !(typeof npOwnPending==='function' && npOwnPending(rec))){ showToast('🔒 Bạn chỉ được sửa đơn đang chờ duyệt do chính mình tạo', true); return; }
  if(typeof npFormEnsure==='function') npFormEnsure();
  const sel=document.getElementById('np_worker'); if(!sel) return;
  if(rec.workerId && ![...sel.options].some(o=>o.value===rec.workerId)){
    const op=document.createElement('option'); op.value=rec.workerId; op.textContent=(rec.workerName||'(Nhân viên đã xoá)'); sel.appendChild(op);
  }
  const setV=(i,v)=>{const e=document.getElementById(i); if(e) e.value=v;};
  setV('np_worker',rec.workerId||''); setV('np_loai',rec.loai||'Nghỉ phép năm');
  setV('np_from',rec.fromDate||todayStr()); setV('np_to',rec.toDate||todayStr());
  setV('np_lydo',rec.lydo||''); setV('np_status',rec.status||'Chờ duyệt');
  _npEditId=id; npSetFormMode(true);
  if(typeof npFormShow==='function') npFormShow();
}
function saveNghiPhep(){if(guardViewer())return;
  const workerId = document.getElementById('np_worker').value;
  const loai     = document.getElementById('np_loai').value;
  const from     = document.getElementById('np_from').value;
  const to       = document.getElementById('np_to').value;
  const lydo     = document.getElementById('np_lydo').value.trim();
  let status   = document.getElementById('np_status').value;
  const _err=document.getElementById('npFormErr'); if(_err){ _err.textContent=''; _err.classList.remove('show'); }
  if(!workerId){ npFail('Vui lòng chọn nhân viên'); return; }
  if(!isAdmin()){   // v2.15.0: không phải Admin → chỉ được gửi đơn CHỜ DUYỆT cho người trong phạm vi của mình
    if(typeof hrCan!=='function' || !hrCan('leave','create',workerId)){ showToast('🔒 Bạn không có quyền tạo đơn nghỉ cho nhân viên này', true); return; }
    status = 'Chờ duyệt';
  }
  if(!from||!to){ npFail('Vui lòng nhập ngày'); return; }
  if(to<from){ npFail('Ngày kết thúc phải sau ngày bắt đầu'); return; }
  if(lydo.length>500){ npFail('Lý do tối đa 500 ký tự'); return; }
  if(!DB.nghiPhep) DB.nghiPhep=[];
  const _dup = nsFindLeaveOverlap(workerId, from, to, _npEditId);
  if(_dup){
    confirm2('Đơn nghỉ bị trùng ngày',
      `Nhân viên này đã có đơn "${_dup.loai||'Nghỉ phép'}" (${_dup.status||'Chờ duyệt'}) từ ${fmtDate(_dup.fromDate)} đến ${fmtDate(_dup.toDate||_dup.fromDate)} trùng với khoảng ngày vừa chọn. Vẫn lưu đơn mới?`,
      ()=>_saveNghiPhepNow(workerId, loai, from, to, lydo, status));
    return;
  }
  _saveNghiPhepNow(workerId, loai, from, to, lydo, status);
}
function _saveNghiPhepNow(workerId, loai, from, to, lydo, status){
  if(!DB.nghiPhep) DB.nghiPhep=[];
  const worker = DB.workers.find(w=>w.id===workerId);
  let _isEdit = false;
  const _npRec = _npEditId ? DB.nghiPhep.find(k=>k.id===_npEditId) : null;
  if(_npRec){
    _isEdit = true;
    const _npBefore = Object.assign({}, _npRec);
    Object.assign(_npRec, {workerId, workerName:worker?worker.name:(_npRec.workerName||''), loai, fromDate:from, toDate:to, lydo, status, updatedAt:todayStr()});
    if(typeof hrAudit==='function') hrAudit('Sửa','Đơn nghỉ phép',_npRec.id,_npRec.workerName,_npBefore,_npRec);
  } else {
    DB.nghiPhep.unshift({id:'np_'+Date.now()+Math.random().toString(36).slice(2,6), workerId, workerName:worker?worker.name:'', loai, fromDate:from, toDate:to, lydo, status, createdAt:todayStr(), createdBy:(typeof currentUser!=='undefined'&&currentUser)?currentUser.id:''});
    if(typeof hrAudit==='function') hrAudit('Thêm','Đơn nghỉ phép',DB.nghiPhep[0].id,worker?worker.name:'',null,{loai,fromDate:from,toDate:to,status,lydo});
  }
  lsSave();
  syncArrFieldToServer('nghiPhep', '/data/nghiPhep');
  log('Nghỉ phép',`${_isEdit?'Sửa đơn: ':''}${worker?worker.name:'?'} · ${loai} · ${from}→${to}`,'','','');
  showToast(_isEdit?'✅ Đã cập nhật đơn nghỉ phép':'✅ Đã lưu đơn nghỉ phép');
  closeNghiPhepForm();
  // Render lại TOÀN BỘ tab quản lý nhân sự (không chỉ riêng danh sách đơn
  // nghỉ phép) — trước đây chỉ cập nhật #nghiPhepList nên thẻ thống kê
  // "Đơn nghỉ phép" ở đầu trang và cột "Nghỉ phép (tháng)" ở tab Danh sách
  // NV bị đứng yên, không phản ánh đơn vừa thêm cho tới khi chuyển tab.
  renderNhanSu();
}
function deleteNghiPhep(id){if(guardViewer())return;
  const _npDel=(DB.nghiPhep||[]).find(k=>k.id===id);
  if(!isAdmin() && !(typeof npOwnPending==='function' && npOwnPending(_npDel))){ showToast('🔒 Bạn chỉ được xóa đơn đang chờ duyệt do chính mình tạo', true); return; }
  const _what = _npDel ? ` của "${_npDel.workerName||'nhân viên'}" (${_npDel.loai||'Nghỉ phép'}, ${fmtDate(_npDel.fromDate)} → ${fmtDate(_npDel.toDate||_npDel.fromDate)})` : '';
  confirm2('Xóa đơn nghỉ phép',`Xác nhận xóa đơn nghỉ phép${_what}? Thao tác này không thể hoàn tác.`,()=>{
    DB.nghiPhep=(DB.nghiPhep||[]).filter(k=>k.id!==id);
    if(typeof hrAudit==='function' && _npDel) hrAudit('Xóa','Đơn nghỉ phép',id,_npDel.workerName,_npDel,null);
    lsSave();
    syncArrFieldToServer('nghiPhep', '/data/nghiPhep');
    showToast('🗑️ Đã xóa');
    renderNhanSu();
  });
}
// note (tuỳ chọn): lý do từ chối — chỉ dùng khi status === 'Từ chối', lưu cùng đơn (rejectReason). Quyền/ghi nhật ký/đồng bộ giữ nguyên.
function approveNghiPhep(id, status, note){if(guardViewer())return;
  const rec=(DB.nghiPhep||[]).find(k=>k.id===id);
  if(!rec){ showToast('⚠️ Không tìm thấy đơn nghỉ phép', true); return; }
  if(!isAdmin() && (typeof hrCan!=='function' || !hrCan('leave','approve',rec.workerId))){ showToast('🔒 Bạn không có quyền duyệt đơn này (chỉ Admin hoặc Trưởng phòng đúng phạm vi, không tự duyệt đơn của mình)', true); return; }
  const _prev=rec.status;
  rec.status=status; rec.approvedBy=(typeof currentUser!=='undefined'&&currentUser)?(currentUser.name||currentUser.username||currentUser.id):''; rec.approvedAt=Date.now();
  const _reason = status==='Từ chối' ? String(note==null?'':note).trim() : '';
  if(_reason) rec.rejectReason=_reason; else delete rec.rejectReason;   // duyệt lại / từ chối không lý do → bỏ lý do cũ
  if(typeof hrAudit==='function') hrAudit(status==='Đã duyệt'?'Phê duyệt':'Từ chối','Đơn nghỉ phép',id,rec.workerName,{status:_prev},_reason?{status:status,rejectReason:_reason}:{status:status});
  lsSave();
  syncArrFieldToServer('nghiPhep', '/data/nghiPhep');
  showToast(status==='Đã duyệt'?'✅ Đã duyệt đơn':'❌ Đã từ chối đơn');
  // Render lại toàn bộ tab để tình trạng nghỉ (đã duyệt/từ chối) cập nhật
  // đồng thời ở mọi nơi hiển thị trong tab quản lý nhân sự, không chỉ riêng
  // bảng danh sách đơn nghỉ phép.
  renderNhanSu();
}
// Bỏ dấu + chữ thường để tìm "nguyen van an" ra "Nguyễn Văn An"
function npNorm(s){ return String(s==null?'':s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d'); }
function npWorkerMap(){ const m=new Map(); (DB.workers||[]).forEach(w=>m.set(w.id,w)); return m; }
function npIsOnLeaveNow(k, today){ return k.status==='Đã duyệt' && (k.fromDate||'')<=today && today<=(k.toDate||k.fromDate||''); }
function npFilteredList(){
  const F=_npFilter, q=npNorm((F.q||'').trim()), wm=npWorkerMap(), today=todayStr();
  let from=F.from||'', to=F.to||''; if(from && to && from>to){ const t=from; from=to; to=t; }   // nhập ngược → tự đảo
  return (DB.nghiPhep||[]).filter(k=>{
    const w=wm.get(k.workerId)||{};
    if(F.status!=='all' && (k.status||'Chờ duyệt')!==F.status) return false;
    if(F.now && !npIsOnLeaveNow(k, today)) return false;
    if(F.dept && F.dept!=='all' && (w.boPhan||'').trim()!==F.dept) return false;
    if(F.month && !(k.fromDate||'').startsWith(F.month)) return false;
    const a=k.fromDate||'', b=k.toDate||k.fromDate||'';
    if(from && b<from) return false;   // đơn nghỉ giao với khoảng [từ…đến]
    if(to && a>to) return false;
    if(q && !npNorm((k.workerName||w.name||'')+' '+(w.maNV||'')+' '+(k.lydo||'')+' '+(k.loai||'')).includes(q)) return false;
    return true;
  }).slice().sort((a,b)=>String(b.fromDate||'').localeCompare(String(a.fromDate||'')));
}
// Quyền thao tác trên TỪNG đơn — một nơi duy nhất cho menu ⋮ và cửa sổ chi tiết. Quy tắc nghiệp vụ giữ nguyên như bản trước:
//  • Duyệt: người có quyền duyệt, đơn chưa ở trạng thái "Đã duyệt"; Từ chối: đơn chưa "Từ chối"
//  • Sửa/Xóa: Admin, hoặc chủ đơn khi đơn còn "Chờ duyệt"
//  • Tài khoản chỉ xem: không có thao tác ghi
function npRowPerms(k){
  const admin=isAdmin(), st=(k&&k.status)||'Chờ duyệt';
  const ro = typeof isViewer==='function' && isViewer();
  const canAp = admin || (typeof hrCan==='function' && hrCan('leave','approve',k.workerId));
  const mine = admin || npOwnPending(k);
  return {view:true, approve:!ro && !!canAp && st!=='Đã duyệt', reject:!ro && !!canAp && st!=='Từ chối', edit:!ro && !!mine, del:!ro && !!mine};
}

// ── Kỷ luật (v2.9.0: thêm SỬA bản ghi + bộ lọc) ──
let _klEditId = null; // id bản ghi kỷ luật đang SỬA (null = thêm mới)
let _klFilter = {loai:'all', month:'', q:''};
function klRefreshList(){ const el=document.getElementById('kyLuatList'); if(el) el.innerHTML = renderKyLuatList(); }
function klSetFilter(k, v){ _klFilter[k] = v; klRefreshList(); }
function klResetFilter(){
  _klFilter = {loai:'all', month:'', q:''};
  const set=(id,v)=>{ const e=document.getElementById(id); if(e) e.value=v; };
  set('klFilterQ',''); set('klFilterLoai','all'); set('klFilterMonth','');
  klRefreshList();
}
function klSetFormMode(edit){
  const t=document.getElementById('klFormTitle'), b=document.getElementById('klSaveBtn');
  if(t) t.textContent = edit ? '✏️ Sửa hồ sơ kỷ luật' : '📝 Ghi nhận vi phạm';
  if(b) b.textContent = edit ? '💾 Cập nhật' : '💾 Lưu kỷ luật';
}
function klFillForm(rec){
  const setV=(id,v)=>{const e=document.getElementById(id); if(e) e.value=v;};
  setV('kl_worker', rec.workerId||''); setV('kl_date', rec.date||todayStr()); setV('kl_loai', rec.loai||'Khiển trách');
  setV('kl_nguoiqd', rec.nguoiqd||''); setV('kl_lydo', rec.lydo||''); setV('kl_ghichu', rec.ghichu||'');
}
function openKyLuatForm(){if(guardViewer())return;
  const f = document.getElementById('kyLuatForm');
  _klEditId = null; klSetFormMode(false); klFillForm({});
  if(f){ f.style.display='block'; f.scrollIntoView({behavior:'smooth',block:'start'}); }
}
function closeKyLuatForm(){
  const f = document.getElementById('kyLuatForm');
  if(f) f.style.display='none';
  _klEditId = null; klSetFormMode(false);
}
function editKyLuat(id){if(guardViewer())return;
  const rec=(DB.kyLuat||[]).find(k=>k.id===id);
  if(!rec){ showToast('⚠️ Không tìm thấy bản ghi kỷ luật', true); return; }
  const f=document.getElementById('kyLuatForm'); if(!f) return;
  const sel=document.getElementById('kl_worker');
  if(sel && rec.workerId && ![...sel.options].some(o=>o.value===rec.workerId)){
    const op=document.createElement('option'); op.value=rec.workerId; op.textContent=(rec.workerName||'(Nhân viên đã xoá)'); sel.appendChild(op);
  }
  klFillForm(rec); _klEditId=id; klSetFormMode(true);
  f.style.display='block'; f.scrollIntoView({behavior:'smooth',block:'start'});
}

function saveKyLuat(){if(guardViewer())return;
  const workerId = document.getElementById('kl_worker').value;
  const date     = document.getElementById('kl_date').value;
  const loai     = document.getElementById('kl_loai').value;
  const lydo     = document.getElementById('kl_lydo').value.trim();
  const nguoiqd  = document.getElementById('kl_nguoiqd').value.trim();
  const ghichu   = document.getElementById('kl_ghichu').value.trim();
  if(!workerId){ showToast('⚠️ Vui lòng chọn người vi phạm', true); return; }
  if(!date){ showToast('⚠️ Vui lòng chọn ngày vi phạm', true); return; }
  if(!lydo){ showToast('⚠️ Vui lòng nhập lý do vi phạm', true); return; }
  const worker = DB.workers.find(w=>w.id===workerId);
  if(!DB.kyLuat) DB.kyLuat=[];
  const old = _klEditId ? DB.kyLuat.find(k=>k.id===_klEditId) : null;
  if(old){
    Object.assign(old, {workerId, workerName:worker?worker.name:(old.workerName||''), date, loai, lydo, nguoiqd, ghichu, updatedAt:todayStr()});
  } else {
    DB.kyLuat.unshift({ id:'kl_'+Date.now(), workerId, workerName:worker?worker.name:'', date, loai, lydo, nguoiqd, ghichu, createdAt:todayStr() });
  }
  lsSave();
  syncArrFieldToServer('kyLuat', '/data/kyLuat');
  log('Kỷ luật', `${old?'Sửa: ':''}${worker?worker.name:'?'} · ${loai} · ${date}`, '', '', '');
  showToast(old?'✅ Đã cập nhật kỷ luật':'✅ Đã lưu kỷ luật');
  closeKyLuatForm();
  // Vẽ lại cả tab để thẻ thống kê + cột "Kỷ luật" ở Danh sách NV cập nhật theo
  renderNhanSu();
}

function deleteKyLuat(id){if(guardViewer())return;
  confirm2('Xóa kỷ luật','Xác nhận xóa bản ghi kỷ luật này?', ()=>{
    DB.kyLuat = (DB.kyLuat||[]).filter(k=>k.id!==id);
    lsSave();
    syncArrFieldToServer('kyLuat', '/data/kyLuat');
    showToast('🗑️ Đã xóa');
    renderNhanSu();
  });
}

function klFilteredList(){
  const q=(_klFilter.q||'').trim().toLowerCase();
  return (DB.kyLuat||[]).filter(k=>{
    if(_klFilter.loai!=='all' && k.loai!==_klFilter.loai) return false;
    if(_klFilter.month && !(k.date||'').startsWith(_klFilter.month)) return false;
    if(q && !((k.workerName||'')+' '+(k.lydo||'')+' '+(k.nguoiqd||'')).toLowerCase().includes(q)) return false;
    return true;
  }).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
}
function renderKyLuatList(){
  const all = (DB.kyLuat||[]);
  if(all.length===0) return `<div style="text-align:center;color:var(--text4);padding:18px;font-size:13px">Chưa có hồ sơ kỷ luật nào</div>`;
  const list = klFilteredList();
  if(list.length===0) return `<div style="text-align:center;color:var(--text4);padding:18px;font-size:13px">Không có bản ghi nào khớp bộ lọc</div>`;
  const admin = isAdmin();
  const loaiColor = {'Khiển trách':'#f59e0b','Cảnh cáo':'#ef4444','Hạ bậc lương':'#8b5cf6','Sa thải':'#dc2626','Phạt tiền':'#f97316','Khác':'#6b7280'};
  return `<div style="font-size:12px;color:var(--text3);margin-bottom:8px">${list.length} bản ghi${list.length!==all.length?' / '+all.length:''}</div>
  <div style="overflow-x:auto">
    <table style="border-collapse:collapse;width:100%;font-size:12px;min-width:600px">
      <thead>
        <tr style="background:var(--bg)">
          <th style="border:1px solid var(--border);padding:7px 8px;text-align:left">Ngày</th>
          <th style="border:1px solid var(--border);padding:7px 8px;text-align:left">Người vi phạm</th>
          <th style="border:1px solid var(--border);padding:7px 8px;text-align:center">Hình thức</th>
          <th style="border:1px solid var(--border);padding:7px 8px;text-align:left">Lý do</th>
          <th style="border:1px solid var(--border);padding:7px 8px;text-align:left">Người quyết định</th>
          <th style="border:1px solid var(--border);padding:7px 8px;text-align:left">Ghi chú</th>
          ${admin?'<th style="border:1px solid var(--border);padding:7px 8px;width:64px"></th>':''}
        </tr>
      </thead>
      <tbody>
        ${list.map(k=>`<tr>
          <td style="border:1px solid var(--border);padding:6px 8px;white-space:nowrap">${nsEsc(k.date||'')}</td>
          <td style="border:1px solid var(--border);padding:6px 8px;font-weight:600">${nsEsc(k.workerName||'')}</td>
          <td style="border:1px solid var(--border);padding:6px 8px;text-align:center">
            <span style="display:inline-block;padding:2px 8px;border-radius:20px;font-size:11px;font-weight:700;color:#fff;background:${loaiColor[k.loai]||'#6b7280'}">${nsEsc(k.loai||'')}</span>
          </td>
          <td style="border:1px solid var(--border);padding:6px 8px;max-width:220px">${nsEsc(k.lydo||'')}</td>
          <td style="border:1px solid var(--border);padding:6px 8px">${nsEsc(k.nguoiqd||'—')}</td>
          <td style="border:1px solid var(--border);padding:6px 8px;color:var(--text3)">${nsEsc(k.ghichu||'')}</td>
          ${admin?`<td style="border:1px solid var(--border);padding:4px;text-align:center;white-space:nowrap"><button class="icon-btn" onclick="editKyLuat('${nsEsc(k.id)}')" style="font-size:13px" title="Sửa">✏️</button><button class="icon-btn del" onclick="deleteKyLuat('${nsEsc(k.id)}')" style="font-size:13px" title="Xóa">🗑</button></td>`:''}
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}

function npOwnPending(rec){ const me=(typeof currentUser!=='undefined'&&currentUser)?currentUser.id:''; return !!(rec && me && rec.createdBy===me && (rec.status||'Chờ duyệt')==='Chờ duyệt'); }
