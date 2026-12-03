// src/modules/hr/hr-profile-ext.js — v2.15.0: HỒ SƠ MỞ RỘNG — ảnh đại diện · in hồ sơ · nhập Excel (có kiểm tra) · danh mục phòng/chức vụ trong form
// ── Ảnh đại diện: thu nhỏ 96×96 JPEG (~3 KB) và lưu RIÊNG từng bản ghi (hrx.avatars/{workerId}) — không làm phình hồ sơ chung.
function hrAvatarGet(id){ const a = (typeof hrGet === 'function') ? hrGet('avatars', id) : null; return a && a.data ? a.data : ''; }
function hrInitials(n){ const p = String(n || '?').trim().split(/\s+/); return (p[p.length - 1] || '?').slice(0, 1).toUpperCase(); }
function hrAvatarHtml(w, size){
  size = size || 32; const img = hrAvatarGet(w.id);
  if(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(img)) return '<img class="hr-avatar" src="' + img + '" alt="" width="' + size + '" height="' + size + '" style="width:' + size + 'px;height:' + size + 'px">';
  return '<span class="hr-avatar hr-avatar-i" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * .45) + 'px">' + hrEsc(hrInitials(w.name)) + '</span>';
}
function hrAvatarPick(){ const id = document.getElementById('wpId').value; if(!id) return; const w = (DB.workers || []).find(x => x.id === id); if(!w || !hrCan('profile', 'write', w)){ showToast('🔒 Bạn không có quyền đổi ảnh', true); return; } document.getElementById('wpAvatarFile').click(); }
function hrAvatarFromFile(file, workerId){
  return new Promise((res, rej) => {
    if(!file || !/^image\//.test(file.type)) return rej(new Error('Chỉ chọn tệp ảnh'));
    if(file.size > 8 * 1024 * 1024) return rej(new Error('Ảnh quá lớn (tối đa 8 MB)'));
    const fr = new FileReader();
    fr.onerror = () => rej(new Error('Không đọc được tệp')); 
    fr.onload = () => { const im = new Image(); im.onerror = () => rej(new Error('Ảnh không hợp lệ')); im.onload = () => {
      const S = 96, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), m = Math.min(im.width, im.height);
      x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); x.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, S, S);
      res(c.toDataURL('image/jpeg', 0.62)); }; im.src = fr.result; };
    fr.readAsDataURL(file);
  });
}
async function hrAvatarChosen(inp){
  const f = inp.files && inp.files[0]; inp.value = ''; if(!f) return;
  const id = document.getElementById('wpId').value, w = (DB.workers || []).find(x => x.id === id); if(!w) return;
  try{
    const data = await hrAvatarFromFile(f, id);
    hrPut('avatars', {id: id, data: data});
    hrAudit('Sửa', 'Nhân viên', id, w.name || '', null, null, 'Cập nhật ảnh đại diện');
    hrProfileAvatarPaint(w); if(typeof refreshWorkerViews === 'function') refreshWorkerViews(); showToast('✅ Đã cập nhật ảnh đại diện');
  }catch(e){ showToast('⚠️ ' + (e.message || e), true); }
}
function hrProfileAvatarPaint(w){ const b = document.getElementById('wpAvatarBox'); if(b) b.innerHTML = hrAvatarHtml(w, 64); }

// ── Form hồ sơ: danh mục phòng ban/chức vụ, người quản lý, che số nhạy cảm ──
function hrProfileFillSelects(w){
  const fill = (id, list, cur) => { const el = document.getElementById(id); if(!el) return; const first = el.options[0] ? el.options[0].outerHTML : '<option value="">-- Chọn --</option>';
    el.innerHTML = first + list.map(v => '<option value="' + hrEsc(v) + '">' + hrEsc(v) + '</option>').join(''); };
  if(typeof nsDeptList === 'function') fill('wpBoPhan', nsDeptList());
  hrProfilePositions(w ? w.boPhan : '', w ? w.chucVu : '');
  const mg = document.getElementById('wpQuanLy');
  if(mg){ mg.innerHTML = '<option value="">-- Không --</option>' + hrWorkerOptions(x => !w || x.id !== w.id).map(o => '<option value="' + hrEsc(o.v) + '">' + hrEsc(o.l) + '</option>').join(''); mg.value = (w && w.quanLy) || ''; }
}
// Chức vụ theo bộ phận: nếu phòng đã khai báo chức vụ riêng → chỉ hiện chức vụ của phòng đó (giữ nguyên giá trị cũ nếu khác)
function hrProfilePositions(dept, cur){
  const el = document.getElementById('wpChucVu'); if(!el) return;
  const d = (typeof hrDeptByName === 'function') ? hrDeptByName(dept) : null, own = d ? hrPositionsOf(d.id).map(p => p.name) : [];
  const list = own.length ? own : (typeof nsPositionList === 'function' ? nsPositionList() : []);
  el.innerHTML = '<option value="">-- Chọn chức vụ --</option>' + list.map(v => '<option value="' + hrEsc(v) + '">' + hrEsc(v) + '</option>').join('');
  if(cur != null) setSelectKeepCustom('wpChucVu', cur || '');
}
function hrProfileDeptChanged(){ const cur = document.getElementById('wpChucVu').value; hrProfilePositions(document.getElementById('wpBoPhan').value, cur); }
const HR_MASKED_FIELDS = [['wpCccd', 'cccd'], ['wpSoTaiKhoan', 'soTaiKhoan'], ['wpNganHang', 'nganHang']];
function hrProfileApplyMask(w){
  const vis = hrSensitiveVisible(w);
  HR_MASKED_FIELDS.forEach(([id, key]) => { const el = document.getElementById(id); if(!el) return; el.dataset.masked = vis ? '' : '1'; if(!vis){ el.value = hrMaskValue(w[key]); el.disabled = true; } });
}
function hrProfileExtOpen(w){
  const idEl = document.getElementById('wpId'); idEl.dataset.sig = hrWorkerSig(w);
  hrProfileFillSelects(w);
  setSelectKeepCustom('wpBoPhan', w.boPhan || ''); hrProfilePositions(w.boPhan, w.chucVu);
  const set = (id, v) => { const e = document.getElementById(id); if(e) e.value = v == null ? '' : v; };
  set('wpEmail', w.email); set('wpPhepNam', w.phepNam); set('wpQuanLy', w.quanLy);
  hrProfileAvatarPaint(w); hrProfileApplyMask(w);
  const canW = hrCan('profile', 'write', w), pr = document.getElementById('wpPrintBtn'); if(pr) pr.style.display = '';
  const av = document.getElementById('wpAvatarBtn'); if(av) av.style.display = canW ? '' : 'none';
}
// Chữ ký nội dung hồ sơ lúc mở: nếu lúc lưu đã khác → thiết bị khác vừa sửa → KHÔNG ghi đè
function hrWorkerSig(w){ const o = {}; ['name', 'maNV', 'gioiTinh', 'ngaySinh', 'sdt', 'email', 'cccd', 'diaChi', 'chucVu', 'boPhan', 'ngayVaoLam', 'loaiHopDong', 'trangThai', 'ghiChu', 'nganHang', 'soTaiKhoan', 'quanLy', 'phepNam'].forEach(k => { o[k] = w[k] == null ? '' : w[k]; }); return JSON.stringify(o); }

// ── In hồ sơ nhân viên ──
function hrPrintProfile(id){
  id = id || document.getElementById('wpId').value; const w = (DB.workers || []).find(x => x.id === id); if(!w) return;
  const vis = hrSensitiveVisible(w), mk = v => vis ? (v || '—') : (hrMaskValue(v) || '—');
  const row = (l, v) => '<tr><th>' + hrEsc(l) + '</th><td>' + hrEsc(v == null || v === '' ? '—' : v) + '</td></tr>';
  const mgr = w.quanLy ? hrWorkerName(w.quanLy) : '';
  const leaves = (DB.nghiPhep || []).filter(k => k.workerId === id && k.status === 'Đã duyệt').slice(0, 8);
  const cons = hrCan('contract', 'read', w) ? hrList('contracts').filter(c => c.workerId === id).sort((a, b) => String(b.startDate).localeCompare(String(a.startDate))).slice(0, 5) : [];
  const trs = hrTransferHistory(id).slice(0, 5);
  const img = hrAvatarGet(id);
  const html = '<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Hồ sơ ' + hrEsc(w.name) + '</title><style>body{font:13px/1.45 Arial,sans-serif;color:#111;margin:24px}h1{font-size:18px;margin:0}h2{font-size:14px;margin:18px 0 6px;border-bottom:1px solid #999;padding-bottom:3px}.top{display:flex;gap:16px;align-items:center;border-bottom:2px solid #1e3a8a;padding-bottom:10px}.av{width:90px;height:90px;border:1px solid #aaa;object-fit:cover;display:flex;align-items:center;justify-content:center;font-size:36px;color:#555}table{border-collapse:collapse;width:100%}th{text-align:left;width:34%;color:#444;font-weight:600;padding:4px 6px;border-bottom:1px solid #ddd}td{padding:4px 6px;border-bottom:1px solid #ddd}.sub{color:#555;font-size:12px}footer{margin-top:26px;font-size:11px;color:#666;display:flex;justify-content:space-between}</style></head><body>' +
    '<div class="top">' + (/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(img) ? '<img class="av" src="' + img + '">' : '<div class="av">' + hrEsc(hrInitials(w.name)) + '</div>') + '<div><h1>HỒ SƠ NHÂN VIÊN</h1><div style="font-size:16px;font-weight:700">' + hrEsc(w.name) + '</div><div class="sub">Mã NV: ' + hrEsc(w.maNV || '—') + ' · ' + hrEsc(w.chucVu || '—') + ' · ' + hrEsc(w.boPhan || '—') + '</div></div></div>' +
    '<h2>Thông tin cá nhân</h2><table>' + row('Giới tính', w.gioiTinh) + row('Ngày sinh', w.ngaySinh ? hrFmtD(w.ngaySinh) : '') + row('Số điện thoại', w.sdt) + row('Email', w.email) + row('CCCD/CMND', mk(w.cccd)) + row('Địa chỉ', w.diaChi) + '</table>' +
    '<h2>Công việc</h2><table>' + row('Bộ phận', w.boPhan) + row('Chức vụ', w.chucVu) + row('Người quản lý trực tiếp', mgr) + row('Ngày vào làm', w.ngayVaoLam ? hrFmtD(w.ngayVaoLam) : '') + row('Loại hợp đồng', w.loaiHopDong) + row('Trạng thái', w.trangThai || 'Đang làm') + (w.ngayNghiViec ? row('Ngày nghỉ việc', hrFmtD(w.ngayNghiViec)) : '') + row('Ghi chú', w.ghiChu) + '</table>' +
    (cons.length ? '<h2>Hợp đồng</h2><table>' + cons.map(c => row(c.type + ' (' + c.status + ')', hrFmtD(c.startDate) + (c.endDate ? ' → ' + hrFmtD(c.endDate) : ' → không thời hạn'))).join('') + '</table>' : '') +
    (trs.length ? '<h2>Lịch sử điều chuyển</h2><table>' + trs.map(t => row(hrFmtD(t.date), (t.fromDept || '—') + ' → ' + t.toDept)).join('') + '</table>' : '') +
    (leaves.length ? '<h2>Nghỉ phép đã duyệt (gần đây)</h2><table>' + leaves.map(k => row(k.loai || '', hrFmtD(k.fromDate) + ' → ' + hrFmtD(k.toDate || k.fromDate))).join('') + '</table>' : '') +
    '<footer><span>In ngày ' + hrFmtD(hrNowYmd()) + ' bởi ' + hrEsc((currentUser && (currentUser.name || currentUser.username)) || '') + '</span><span>Đông Phương ERP/MES</span></footer></body></html>';
  const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(fr);
  fr.contentDocument.open(); fr.contentDocument.write(html); fr.contentDocument.close();
  setTimeout(() => { try{ fr.contentWindow.focus(); fr.contentWindow.print(); }catch(e){ showToast('⚠️ Không mở được hộp thoại in', true); } setTimeout(() => fr.remove(), 4000); }, 250);
  hrAudit('Sửa', 'Nhân viên', id, w.name || '', null, null, 'In hồ sơ');
}

// ── Nhập Excel: đọc → KIỂM TRA từng dòng → xem trước → chỉ nhập dòng hợp lệ ──
const HR_IMPORT_COLS = [
  {k:'maNV', h:'Mã nhân viên', al:['ma nv', 'ma nhan vien', 'manv', 'ma']}, {k:'name', h:'Họ và tên', al:['ho va ten', 'ho ten', 'ten', 'ten nhan vien']},
  {k:'gioiTinh', h:'Giới tính', al:['gioi tinh', 'gioitinh']}, {k:'ngaySinh', h:'Ngày sinh', al:['ngay sinh', 'ngaysinh']}, {k:'sdt', h:'Số điện thoại', al:['so dien thoai', 'sdt', 'dien thoai']},
  {k:'email', h:'Email', al:['email', 'e-mail', 'thu dien tu']}, {k:'diaChi', h:'Địa chỉ', al:['dia chi', 'diachi']}, {k:'boPhan', h:'Phòng ban', al:['phong ban', 'bo phan', 'to', 'phongban']},
  {k:'chucVu', h:'Chức vụ', al:['chuc vu', 'chucvu']}, {k:'ngayVaoLam', h:'Ngày vào làm', al:['ngay vao lam', 'ngay vao', 'ngayvaolam']}, {k:'loaiHopDong', h:'Loại hợp đồng', al:['loai hop dong', 'hop dong']},
  {k:'trangThai', h:'Trạng thái', al:['trang thai', 'trangthai']}, {k:'quanLy', h:'Người quản lý trực tiếp', al:['nguoi quan ly truc tiep', 'nguoi quan ly', 'quan ly', 'quan ly truc tiep']}, {k:'ghiChu', h:'Ghi chú', al:['ghi chu', 'ghichu']}];
function hrNorm(s){ return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9@ .\-]/g, ' ').replace(/\s+/g, ' ').trim(); }
function hrCellText(v){
  if(v == null) return ''; if(v instanceof Date) return v;
  if(typeof v === 'object'){ if(v.richText) return v.richText.map(t => t.text).join(''); if(v.text != null) return String(v.text); if(v.result != null) return hrCellText(v.result); if(v.hyperlink) return String(v.text || v.hyperlink); return ''; }
  return typeof v === 'number' ? v : String(v).trim();
}
function hrParseDate(v){      // → 'YYYY-MM-DD' | '' (trống) | null (không hợp lệ)
  if(v === '' || v == null) return '';
  const pad = n => String(n).padStart(2, '0'), ok = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y >= 1900 && y <= 2100 ? y + '-' + pad(m) + '-' + pad(d) : null; };
  if(v instanceof Date) return isNaN(v) ? null : ok(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  if(typeof v === 'number'){ if(v < 1 || v > 80000) return null; const d = new Date(Math.round((v - 25569) * 86400000)); return ok(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
  const s = String(v).trim(); let m;
  if((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) return ok(+m[1], +m[2], +m[3]);
  if((m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(s))) return ok(+m[3], +m[2], +m[1]);
  return null;
}
function hrNextCodes(codes, n){ let max = 0; codes.forEach(c => { const m = /^NV(\d+)$/i.exec(String(c || '').trim()); if(m) max = Math.max(max, +m[1]); }); return Array.from({length: n}, (_, i) => 'NV' + String(max + i + 1).padStart(3, '0')); }
const HR_STATUSES = ['Đang làm', 'Tạm nghỉ', 'Đã nghỉ việc'];
// rows: [{maNV, name, ...}] (giá trị thô từ Excel) → {items:[{line, data, errors[], warnings[]}], valid, invalid}
function hrImportValidate(rows, existing, depts, today){
  today = today || hrNowYmd(); const items = [], seen = {}, byCode = {}, byName = {};
  (existing || []).forEach(w => { if(w.maNV) byCode[String(w.maNV).trim().toLowerCase()] = w; });
  rows.forEach((r, i) => { const c = String(r.maNV || '').trim().toLowerCase(); if(c){ (seen[c] = seen[c] || []).push(i); } });
  const fileCode = {}; rows.forEach(r => { const c = String(r.maNV || '').trim().toLowerCase(); if(c) fileCode[c] = r; });
  const deptSet = new Set((depts || []).map(d => d.toLowerCase()));
  rows.forEach((r, i) => {
    const e = [], w = [], d = {}, line = r._line || (i + 2), t = k => String(r[k] == null ? '' : r[k]).trim();
    d.name = t('name'); if(!d.name) e.push('Thiếu họ và tên'); else if(d.name.length > 80) e.push('Họ tên quá dài');
    d.maNV = t('maNV').toUpperCase();
    if(d.maNV){
      if(!/^[A-Z0-9._\-]{1,20}$/.test(d.maNV)) e.push('Mã nhân viên chứa ký tự không hợp lệ');
      const key = d.maNV.toLowerCase();
      if(seen[key] && seen[key].length > 1) e.push('Trùng mã trong file (dòng ' + seen[key].map(x => (rows[x]._line || x + 2)).join(', ') + ')');
      if(byCode[key]) e.push('Mã đã tồn tại trong hệ thống (' + (byCode[key].name || byCode[key].maNV) + ')');
    } else w.push('Chưa có mã → hệ thống tự cấp');
    const g = hrNorm(t('gioiTinh')); if(g){ d.gioiTinh = ({'nam': 'Nam', 'male': 'Nam', 'nu': 'Nữ', 'female': 'Nữ', 'khac': 'Khác', 'other': 'Khác'})[g]; if(!d.gioiTinh) e.push('Giới tính không hợp lệ (Nam/Nữ/Khác)'); } else d.gioiTinh = '';
    ['ngaySinh', 'ngayVaoLam'].forEach(k => { const p = hrParseDate(r[k]); if(p === null){ e.push((k === 'ngaySinh' ? 'Ngày sinh' : 'Ngày vào làm') + ' không hợp lệ (dd/mm/yyyy)'); d[k] = ''; } else d[k] = p; });
    if(d.ngaySinh){ const age = (Date.parse(today) - Date.parse(d.ngaySinh)) / 31557600000; if(age < 14 || age > 80) w.push('Ngày sinh bất thường (tuổi ' + Math.round(age) + ')'); }
    if(!d.ngayVaoLam) w.push('Thiếu ngày vào làm'); else if(d.ngayVaoLam > today) w.push('Ngày vào làm ở tương lai');
    let ph = t('sdt').replace(/[\s.\-()]/g, ''); if(typeof r.sdt === 'number') ph = String(r.sdt); if(ph && /^[1-9]\d{8,9}$/.test(ph) && typeof r.sdt === 'number') ph = '0' + ph;
    if(ph && !/^\+?\d{9,12}$/.test(ph)) e.push('Số điện thoại không hợp lệ'); d.sdt = ph;
    d.email = t('email'); if(d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) e.push('Email không hợp lệ');
    d.diaChi = t('diaChi'); d.boPhan = t('boPhan'); d.chucVu = t('chucVu'); d.loaiHopDong = t('loaiHopDong'); d.ghiChu = t('ghiChu');
    if(d.boPhan && !deptSet.has(d.boPhan.toLowerCase())) w.push('Phòng ban mới: "' + d.boPhan + '"');
    const st = t('trangThai'); if(!st) d.trangThai = 'Đang làm'; else { const f = HR_STATUSES.find(x => hrNorm(x) === hrNorm(st)); if(f) d.trangThai = f; else { e.push('Trạng thái không hợp lệ (Đang làm / Tạm nghỉ / Đã nghỉ việc)'); d.trangThai = ''; } }
    const mq = t('quanLy'); d._quanLyRef = mq;
    if(mq){ const k = mq.toLowerCase(), hit = byCode[k] || (existing || []).find(x => hrNorm(x.name) === hrNorm(mq)) || (fileCode[k] ? {_file: true} : null) || rows.find(x => hrNorm(x.name) === hrNorm(mq)); if(!hit) w.push('Không tìm thấy người quản lý "' + mq + '" — bỏ qua'); }
    items.push({line: line, data: d, errors: e, warnings: w});
  });
  return {items: items, valid: items.filter(x => !x.errors.length).length, invalid: items.filter(x => x.errors.length).length};
}
let _hrImportPlan = null;
async function hrImportPick(){ if(hrGuard('profile', 'create')) return; let el = document.getElementById('hrImportFile'); if(!el){ el = document.createElement('input'); el.type = 'file'; el.id = 'hrImportFile'; el.accept = '.xlsx'; el.style.display = 'none'; el.onchange = () => hrImportFile(el); document.body.appendChild(el); } el.click(); }
async function hrImportFile(el){
  const f = el.files && el.files[0]; el.value = ''; if(!f) return;
  if(!/\.xlsx$/i.test(f.name)){ showToast('⚠️ Chỉ nhận tệp .xlsx', true); return; }
  if(f.size > 5 * 1024 * 1024){ showToast('⚠️ Tệp quá lớn (tối đa 5 MB)', true); return; }
  if(typeof attExcelReady !== 'function' || !(await attExcelReady())) return;
  try{
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer()); const ws = wb.worksheets[0];
    if(!ws){ showToast('⚠️ Tệp không có trang tính', true); return; }
    let hdrRow = 0, map = {};
    for(let r = 1; r <= Math.min(10, ws.rowCount); r++){ const m = {}; ws.getRow(r).eachCell((c, ci) => { const n = hrNorm(hrCellText(c.value)); const col = HR_IMPORT_COLS.find(x => x.al.indexOf(n) >= 0 || hrNorm(x.h) === n); if(col && !Object.values(m).includes(col.k)) m[ci] = col.k; }); if(Object.values(m).includes('name')){ hdrRow = r; map = m; break; } }
    if(!hdrRow){ showToast('⚠️ Không tìm thấy dòng tiêu đề có cột “Họ và tên”. Hãy dùng tệp mẫu.', true); return; }
    const rows = []; for(let r = hdrRow + 1; r <= ws.rowCount; r++){ const o = {_line: r}; let any = false; ws.getRow(r).eachCell((c, ci) => { if(map[ci]){ const v = hrCellText(c.value); o[map[ci]] = v; if(v !== '') any = true; } }); if(any) rows.push(o); }
    if(!rows.length){ showToast('⚠️ Tệp không có dòng dữ liệu', true); return; }
    if(rows.length > 2000){ showToast('⚠️ Tối đa 2000 dòng mỗi lần nhập', true); return; }
    _hrImportPlan = hrImportValidate(rows, DB.workers, typeof nsDeptList === 'function' ? nsDeptList() : []);
    hrImportPreview();
  }catch(e){ console.error(e); showToast('❌ Không đọc được tệp Excel: ' + (e && e.message || e), true); }
}
function hrImportPreview(){
  const p = _hrImportPlan; if(!p) return;
  let el = document.getElementById('hrImportModal'); if(!el){ el = document.createElement('div'); el.className = 'modal'; el.id = 'hrImportModal'; document.body.appendChild(el); }
  const bad = p.items.filter(x => x.errors.length), warn = p.items.filter(x => !x.errors.length && x.warnings.length);
  el.innerHTML = '<div class="modal-box" style="max-width:720px"><div class="modal-handle"></div><div class="modal-title">📤 Kiểm tra dữ liệu nhập Excel</div>' +
    '<div class="hr-imp-sum"><span class="ok">✅ ' + p.valid + ' dòng hợp lệ</span><span class="bad">❌ ' + p.invalid + ' dòng lỗi (sẽ bỏ qua)</span><span class="warn">⚠️ ' + warn.length + ' cảnh báo</span></div>' +
    '<div class="hr-imp-list">' + (bad.slice(0, 80).map(x => '<div class="hr-imp bad"><b>Dòng ' + x.line + '</b> · ' + hrEsc(x.data.name || '(thiếu tên)') + ': ' + x.errors.map(hrEsc).join('; ') + '</div>').join('') + warn.slice(0, 40).map(x => '<div class="hr-imp warn"><b>Dòng ' + x.line + '</b> · ' + hrEsc(x.data.name) + ': ' + x.warnings.map(hrEsc).join('; ') + '</div>').join('') || '<div class="hr-imp ok">Không có lỗi hay cảnh báo.</div>') + (bad.length > 80 ? '<div class="hr-imp">… và ' + (bad.length - 80) + ' dòng lỗi khác</div>' : '') + '</div>' +
    '<div class="modal-footer"><button class="btn btn-ghost" onclick="closeModal(\'hrImportModal\')">Hủy</button><button class="btn btn-primary" ' + (p.valid ? '' : 'disabled') + ' onclick="hrImportApply()">Nhập ' + p.valid + ' nhân viên hợp lệ</button></div></div>';
  openModal('hrImportModal');
}
function hrImportApply(){
  const p = _hrImportPlan; if(!p || hrGuard('profile', 'create')) return;
  const good = p.items.filter(x => !x.errors.length); if(!good.length) return;
  const latest = new Set((DB.workers || []).map(w => String(w.maNV || '').trim().toLowerCase()));
  const clash = good.filter(x => x.data.maNV && latest.has(x.data.maNV.toLowerCase()));      // kiểm tra lại: có thiết bị khác vừa thêm trùng mã
  if(clash.length){ showToast('⚠️ Mã ' + clash[0].data.maNV + ' vừa được dùng ở nơi khác — hãy chọn lại tệp để kiểm tra lại', true); closeModal('hrImportModal'); _hrImportPlan = null; return; }
  const need = good.filter(x => !x.data.maNV), codes = hrNextCodes((DB.workers || []).map(w => w.maNV), need.length); need.forEach((x, i) => { x.data.maNV = codes[i]; });
  const created = good.map(x => { const d = x.data; return {id: uid(), name: d.name, maNV: d.maNV, gioiTinh: d.gioiTinh, ngaySinh: d.ngaySinh, sdt: d.sdt, email: d.email, cccd: '', diaChi: d.diaChi, chucVu: d.chucVu, boPhan: d.boPhan,
    ngayVaoLam: d.ngayVaoLam, loaiHopDong: d.loaiHopDong, nganHang: '', soTaiKhoan: '', trangThai: d.trangThai, ghiChu: d.ghiChu, quanLy: '', _ref: d._quanLyRef, ver: 1}; });
  created.forEach(c => { if(c.trangThai === 'Đã nghỉ việc') c.ngayNghiViec = todayStr(); });
  created.forEach(c => { const ref = String(c._ref || '').trim(); delete c._ref; if(!ref) return; const k = ref.toLowerCase(); const hit = (DB.workers || []).concat(created).find(x => String(x.maNV || '').toLowerCase() === k) || (DB.workers || []).concat(created).find(x => hrNorm(x.name) === hrNorm(ref)); if(hit && hit.id !== c.id) c.quanLy = hit.id; });
  DB.workers.push.apply(DB.workers, created); saveWorkers();
  hrAudit('Nhập Excel', 'Nhân viên', '', created.length + ' nhân viên', null, null, 'Mã: ' + created.slice(0, 30).map(c => c.maNV).join(', ') + (created.length > 30 ? '…' : '') + ' · bỏ qua ' + p.invalid + ' dòng lỗi');
  try{ log('Nhập nhân viên từ Excel', created.length + ' nhân viên mới (bỏ qua ' + p.invalid + ' dòng lỗi)', ''); }catch(e){}
  closeModal('hrImportModal'); _hrImportPlan = null; if(typeof refreshWorkerViews === 'function') refreshWorkerViews();
  showToast('✅ Đã nhập ' + created.length + ' nhân viên' + (p.invalid ? ' · bỏ qua ' + p.invalid + ' dòng lỗi' : ''));
}
async function hrImportTemplate(){
  if(typeof attExcelReady !== 'function' || !(await attExcelReady())) return;
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Nhan_vien'), gd = wb.addWorksheet('Huong_dan');
  ws.addRow(HR_IMPORT_COLS.map(c => c.h)); ws.getRow(1).font = {bold: true}; ws.columns = HR_IMPORT_COLS.map(c => ({width: Math.max(14, c.h.length + 4)}));
  [['HƯỚNG DẪN NHẬP NHÂN VIÊN'], ['• Bắt buộc: Họ và tên. Mã nhân viên bỏ trống = hệ thống tự cấp (NV001, NV002…).'], ['• Ngày nhập dạng dd/mm/yyyy. Giới tính: Nam / Nữ / Khác.'], ['• Trạng thái: Đang làm / Tạm nghỉ / Đã nghỉ việc (bỏ trống = Đang làm).'], ['• Người quản lý trực tiếp: nhập Mã NV hoặc Họ tên đã có trong hệ thống/trong file.'], ['• Mã nhân viên không được trùng với hệ thống hoặc trong file; dòng lỗi sẽ bị bỏ qua, dòng đúng vẫn được nhập.'], ['• Không nhập CCCD, ngân hàng, lương qua tệp này — nhập trực tiếp trong hồ sơ.']].forEach(r => gd.addRow(r)); gd.getColumn(1).width = 100;
  await attDownloadWb(wb, 'Mau_nhap_nhan_vien.xlsx');
}
