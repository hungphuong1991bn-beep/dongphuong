// src/modules/hr/hr-perm.js — v2.15.0: PHÂN QUYỀN NHÂN SỰ (kiểm tra ở giao diện + trước khi ghi/gửi)
// ─────────────────────────────────────────────────────────────────────────────
// Không thêm vai trò mới vào hệ thống (tránh ảnh hưởng các tab khác). Phân quyền HR dựa trên 3 trường tuỳ chọn
// của tài khoản (đặt ở Cài đặt ▸ Tài khoản):  hrRole ('manager' | 'employee' | ''), workerId (hồ sơ NV của chính họ),
// hrDepts[] (bộ phận mà Trưởng phòng quản lý).
//   • admin            → toàn quyền.
//   • manager          → chỉ trong phạm vi hrDepts: xem/sửa hồ sơ (không xoá), xem hợp đồng, duyệt nghỉ phép, đánh giá, báo cáo.
//   • employee         → chỉ hồ sơ của chính mình: xem hồ sơ/hợp đồng/đánh giá, gửi yêu cầu nghỉ phép.
//   • còn lại (staff, viewer…) → như hiện nay: xem danh sách cơ bản (CCCD/số tài khoản bị che), KHÔNG thấy hợp đồng/đánh giá/nhật ký.
// GIỚI HẠN: đây là kiểm tra ở ỨNG DỤNG. Firebase đang dùng Anonymous Auth chung nên máy chủ chưa tự chặn theo vai trò
// (cần Rules + custom claims, xem docs/HR-UPGRADE.md §7).

function hrUser(){ return (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null; }
function hrIsAdminUser(){ const u = hrUser(); return !!u && u.role === 'admin'; }
function hrRoleOf(){ const u = hrUser(); return !u ? '' : (u.role === 'admin' ? 'admin' : (u.hrRole === 'manager' ? 'manager' : (u.workerId ? 'employee' : (u.hrRole === 'employee' ? 'employee' : '')))); }
function hrSelfId(){ const u = hrUser(); return u && u.workerId ? String(u.workerId) : ''; }
function hrScopeDepts(){ const u = hrUser(); return (u && Array.isArray(u.hrDepts)) ? u.hrDepts.map(x => String(x).trim()).filter(Boolean) : []; }
function hrWorkerOf(t){ if(!t) return null; if(typeof t === 'object') return t; return ((typeof DB !== 'undefined' && DB.workers) || []).find(w => w.id === t) || null; }
function hrInScope(t){ const w = hrWorkerOf(t); if(!w) return false; return hrScopeDepts().indexOf(String(w.boPhan || '').trim()) >= 0; }
function hrIsSelf(t){ const w = hrWorkerOf(t); const me = hrSelfId(); return !!(w && me && w.id === me); }

// area: profile | sensitive | contract | docs | attendance | leave | eval | report | org | audit | salary
// action: read | write | create | approve | delete | transfer | export
function hrCan(area, action, target){
  const role = hrRoleOf();
  // Tài khoản thường (không có vai trò HR): chỉ XEM các mục cơ bản như hiện nay; không hợp đồng / đánh giá / nhật ký / ghi gì cả
  if(!role){ if(!hrUser()) return false; return action === 'read' && ['profile', 'org', 'report', 'leave', 'attendance'].indexOf(area) >= 0; }
  if(role === 'admin') return true;
  if(typeof isViewer === 'function' && isViewer() && role !== 'employee' && role !== 'manager' && action !== 'read') return false;
  const scoped = role === 'manager';
  const own = role === 'employee';
  const hasTarget = target != null;
  const okTarget = !hasTarget ? true : (scoped ? hrInScope(target) : (own ? hrIsSelf(target) : false));
  switch(area){
    case 'salary': case 'audit': return false;
    case 'org': return action === 'read';
    case 'profile':
      if(action === 'read') return scoped || own ? (hasTarget ? (okTarget || true) : true) : true;   // danh sách cơ bản ai cũng xem (như hiện nay)
      if(action === 'write') return scoped && okTarget;
      if(action === 'export') return scoped;
      return false;
    case 'sensitive': return (scoped || own) && hasTarget && okTarget && action === 'read';
    case 'contract': case 'docs': case 'eval':
      if(action === 'read') return (scoped || own) && okTarget;
      if(area === 'eval' && action === 'write') return scoped && okTarget;
      return false;
    case 'attendance': return action === 'read' ? ((scoped || own) ? okTarget : true) : false;
    case 'leave':
      if(action === 'read') return true;
      if(action === 'create') return (own && hrIsSelf(target)) || (scoped && okTarget);
      if(action === 'approve') return scoped && okTarget && !hrIsSelf(target);   // không tự duyệt đơn của chính mình
      return false;
    case 'report': return action === 'read' && (scoped || !own);
  }
  return false;
}
function hrCanAny(area, action){ return hrRoleOf() === 'admin' || (hrRoleOf() !== '' && hrCan(area, action)); }
// Che số nhạy cảm khi người xem không có quyền (chỉ che hiển thị; xem GIỚI HẠN ở đầu file)
function hrMaskValue(v){ v = String(v == null ? '' : v); if(!v) return ''; return v.length <= 4 ? '••••' : '•'.repeat(v.length - 3) + v.slice(-3); }
function hrSensitiveVisible(w){ return hrIsAdminUser() || hrCan('sensitive', 'read', w); }
function hrGuard(area, action, target){
  if(hrCan(area, action, target)) return false;
  if(typeof showToast === 'function') showToast('🔒 Bạn không có quyền thực hiện thao tác này (' + area + '/' + action + ')', true);
  return true;
}
