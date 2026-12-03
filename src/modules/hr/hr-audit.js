// src/modules/hr/hr-audit.js — v2.15.0: NHẬT KÝ & LỊCH SỬ THAY ĐỔI NHÂN SỰ (bất biến: chỉ thêm, không sửa/xoá)
// Mỗi dòng: người thực hiện · thời gian · loại thao tác · đối tượng · nội dung TRƯỚC / SAU (chỉ các trường thay đổi).
// Số CCCD / tài khoản được che trong nhật ký; mức lương KHÔNG bao giờ được ghi vào đây. Lưu ở /hrPrivate/x/audit (chỉ Admin xem).
const HR_AUDIT_SKIP = ['ver', 'updatedAt', 'updatedBy', 'createdAt', 'createdBy', 'luongCoBan', 'hist', 'id'];
const HR_AUDIT_MASK = ['cccd', 'soTaiKhoan', 'nganHang'];
const HR_FIELD_LABEL = {name:'Họ tên', maNV:'Mã NV', gioiTinh:'Giới tính', ngaySinh:'Ngày sinh', sdt:'SĐT', email:'Email', cccd:'CCCD', diaChi:'Địa chỉ', chucVu:'Chức vụ', boPhan:'Bộ phận', ngayVaoLam:'Ngày vào làm', loaiHopDong:'Loại hợp đồng', trangThai:'Trạng thái', quanLy:'Người quản lý', ghiChu:'Ghi chú', phepNam:'Ngày phép năm', nganHang:'Ngân hàng', soTaiKhoan:'Số tài khoản', status:'Trạng thái đơn', fromDate:'Từ ngày', toDate:'Đến ngày', loai:'Loại', lydo:'Lý do', type:'Loại', signDate:'Ngày ký', startDate:'Bắt đầu', endDate:'Kết thúc', headId:'Trưởng phòng', managerId:'Người quản lý', note:'Ghi chú'};
function hrAuditVal(k, v){ if(v == null || v === '') return ''; if(HR_AUDIT_MASK.indexOf(k) >= 0 && typeof hrMaskValue === 'function') return hrMaskValue(v); if(typeof v === 'object') return JSON.stringify(v).slice(0, 120); return String(v).slice(0, 160); }
function hrAuditDiff(before, after){
  const out = {}, b = before || {}, a = after || {};
  Object.keys(Object.assign({}, b, a)).forEach(k => {
    if(k[0] === '_' || HR_AUDIT_SKIP.indexOf(k) >= 0) return;
    if(JSON.stringify(b[k]) !== JSON.stringify(a[k])) out[k] = [hrAuditVal(k, b[k]), hrAuditVal(k, a[k])];
  });
  return out;
}
// action: Thêm | Sửa | Xóa | Điều chuyển | Phê duyệt | Từ chối | Nhập Excel | Gia hạn …
function hrAudit(action, entity, entityId, entityName, before, after, note){
  try{
    if(typeof hrPut !== 'function' || typeof hrRoleOf !== 'function' || hrRoleOf() === '') return null;   // tài khoản không có vai trò HR: đã có nhật ký hệ thống (log), không đẩy vào hàng đợi
    const u = (typeof currentUser !== 'undefined' && currentUser) || {};
    const rec = {id: 'au' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: Date.now(), by: {id: u.id || '', name: u.name || u.username || 'system', role: u.role || ''},
      action: action, entity: entity, entityId: entityId || '', entityName: String(entityName || '').slice(0, 120), note: note ? String(note).slice(0, 300) : ''};
    if(action === 'Thêm') rec.changes = hrAuditDiff(null, after);
    else if(action === 'Xóa') rec.changes = hrAuditDiff(before, null);
    else rec.changes = hrAuditDiff(before, after);
    return hrPut('audit', rec);
  }catch(e){ console.error('hrAudit', e); return null; }
}
let _hrAuditPage = 1, _hrAuditF = {q:'', action:'all', entity:'all', from:'', to:''};
function hrAuditSetFilter(k, v){ _hrAuditF[k] = v; _hrAuditPage = 1; hrAuditRefresh(); }
function hrAuditMore(){ _hrAuditPage++; hrAuditRefresh(); }
function hrAuditRows(){
  const f = _hrAuditF, q = f.q.trim().toLowerCase();
  return hrList('audit').filter(r => {
    if(f.action !== 'all' && r.action !== f.action) return false;
    if(f.entity !== 'all' && r.entity !== f.entity) return false;
    const d = new Date(r.at), ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if(f.from && ymd < f.from) return false; if(f.to && ymd > f.to) return false;
    if(q && !((r.by && r.by.name || '') + ' ' + r.entityName + ' ' + r.action + ' ' + r.note).toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => b.at - a.at);
}
function hrAuditTable(){
  const rows = hrAuditRows(), show = rows.slice(0, _hrAuditPage * 50);
  if(!rows.length) return '<div class="hr-empty">Chưa có nhật ký phù hợp</div>';
  const ac = {'Thêm':'#16a34a', 'Sửa':'#2563eb', 'Xóa':'#dc2626', 'Điều chuyển':'#7c3aed', 'Phê duyệt':'#0d9488', 'Từ chối':'#d97706'};
  return '<div class="hr-tablewrap"><table class="ns-table hr-table"><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Thao tác</th><th>Đối tượng</th><th>Trước → Sau</th></tr></thead><tbody>' + show.map(r => {
    const ch = Object.keys(r.changes || {}).map(k => '<div class="hr-diff"><b>' + hrEsc(HR_FIELD_LABEL[k] || k) + ':</b> <s>' + hrEsc(r.changes[k][0] || '∅') + '</s> → <span>' + hrEsc(r.changes[k][1] || '∅') + '</span></div>').join('');
    return '<tr><td style="white-space:nowrap">' + hrEsc(hrFmtTs(r.at)) + '</td><td>' + hrEsc(r.by && r.by.name) + '</td><td><span class="ns-badge" style="background:' + (ac[r.action] || '#64748b') + ';color:#fff">' + hrEsc(r.action) + '</span></td><td>' + hrEsc(r.entity) + ' · <b>' + hrEsc(r.entityName) + '</b></td><td>' + (ch || '<span style="color:var(--text4)">—</span>') + (r.note ? '<div style="font-size:11px;color:var(--text3)">' + hrEsc(r.note) + '</div>' : '') + '</td></tr>';
  }).join('') + '</tbody></table></div><div style="font-size:12px;color:var(--text3);margin-top:6px">Hiển thị ' + show.length + '/' + rows.length + (show.length < rows.length ? ' · <a href="#" onclick="hrAuditMore();return false">Xem thêm</a>' : '') + '</div>';
}
function hrAuditRefresh(){ const e = document.getElementById('hrAuditBody'); if(e) e.innerHTML = hrAuditTable(); }
function hrAuditPanel(){
  if(!hrCan('audit', 'read')) return '<div class="hr-empty">🔒 Chỉ Quản trị viên được xem nhật ký thay đổi nhân sự</div>';
  const all = hrList('audit'), acts = Array.from(new Set(all.map(r => r.action))), ents = Array.from(new Set(all.map(r => r.entity)));
  const opt = (arr, cur) => '<option value="all">Tất cả</option>' + arr.map(x => '<option value="' + hrEsc(x) + '"' + (cur === x ? ' selected' : '') + '>' + hrEsc(x) + '</option>').join('');
  return '<div class="hr-toolbar"><input class="field-inp" style="flex:1;min-width:160px" placeholder="🔍 Người thực hiện, đối tượng…" value="' + hrEsc(_hrAuditF.q) + '" oninput="hrAuditSetFilter(\'q\',this.value)">' +
    '<select class="field-inp" style="width:auto" onchange="hrAuditSetFilter(\'action\',this.value)">' + opt(acts, _hrAuditF.action) + '</select>' +
    '<select class="field-inp" style="width:auto" onchange="hrAuditSetFilter(\'entity\',this.value)">' + opt(ents, _hrAuditF.entity) + '</select>' +
    '<input type="date" class="field-inp" style="width:auto" value="' + hrEsc(_hrAuditF.from) + '" onchange="hrAuditSetFilter(\'from\',this.value)" title="Từ ngày"><input type="date" class="field-inp" style="width:auto" value="' + hrEsc(_hrAuditF.to) + '" onchange="hrAuditSetFilter(\'to\',this.value)" title="Đến ngày"></div>' +
    '<div id="hrAuditBody">' + hrAuditTable() + '</div>';
}
