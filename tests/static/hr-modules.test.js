// KIỂM THỬ các module Nhân sự mở rộng + trung tâm trạng thái đồng bộ — chạy MÃ THẬT trong vm (không sao chép logic).
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const root = path.join(__dirname, '../..'); const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0; const ok = m => console.log('✓', m, ++n);
function mk(user, files, extra){
  const store = new Map(), toasts = [], saved = {w: 0}, ctx = Object.assign({console, Date, Object, Math, JSON, String, Number, Array, Set, Promise, Error, isFinite, parseFloat, parseInt, RegExp, clearTimeout,
    localStorage: {getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)},
    navigator: {onLine: true}, window: {addEventListener(){}}, document: {getElementById: () => null, addEventListener(){}, querySelector: () => null}, currentUser: user, setTimeout: () => 0, setInterval: () => 0,
    DB: {workers: [], nghiPhep: [], lichLamViec: [], hrx: {}}, showToast: (m, e) => toasts.push(m), fbOk: () => false, setSyncDot(){}, beginSave(){}, endSave(){},
    confirm2: (t, b, cb) => cb(), saveWorkers: () => { saved.w++; }, log(){}, refreshWorkerViews(){}, todayStr: () => '2026-12-03', curYM: () => '2026-12', daysInMonth: ym => 31,
    isAdmin: () => user && user.role === 'admin', isViewer: () => user && (user.role === 'viewer' || user.role === 'solieu'), guardViewer: () => user && (user.role === 'viewer'),
    lsSave(){}, syncArrFieldToServer(){}, renderNhanSu(){}, fmtDate: d => d, uid: () => 'id' + Math.random().toString(36).slice(2, 8)}, extra || {});
  vm.createContext(ctx); files.forEach(f => vm.runInContext(rd(f), ctx)); return {ctx, store, toasts, saved, run: c => vm.runInContext(c, ctx)};
}
const ADMIN = {id: 'u1', name: 'Admin', role: 'admin'};
const CORE = ['src/modules/hr/hr-perm.js', 'src/modules/hr/hr-kit.js', 'src/modules/hr/hr-store.js', 'src/modules/hr/hr-audit.js'];
const WORKERS = () => [
  {id: 'w1', name: 'Nguyễn Văn A', maNV: 'NV001', boPhan: 'Lò', chucVu: 'Công nhân', trangThai: 'Đang làm', ngayVaoLam: '2026-12-01'},
  {id: 'w2', name: 'Trần Thị B', maNV: 'NV002', boPhan: 'Kéo', chucVu: 'Tổ trưởng', trangThai: 'Đang làm', ngayVaoLam: '2025-03-10'},
  {id: 'w3', name: 'Lê C', maNV: 'NV003', boPhan: 'Lò', chucVu: 'Công nhân', trangThai: 'Tạm nghỉ', ngayVaoLam: '2024-01-05'},
  {id: 'w4', name: 'Phạm D', maNV: 'NV004', boPhan: 'Kéo', chucVu: 'Công nhân', trangThai: 'Đã nghỉ việc', ngayVaoLam: '2023-06-01', ngayNghiViec: '2026-11-20'}];

// 1) KPI & biểu đồ lấy từ dữ liệu thật
let A = mk(ADMIN, CORE.concat(['src/modules/hr/hr-dashboard.js']));
let st = A.run(`hrDashStats(${JSON.stringify(WORKERS())}, '2026-12-03', new Set(['w2']))`);
assert.deepStrictEqual([st.total, st.active, st.onLeave, st.paused, st.left, st.newThisMonth, st.deptCount, st.rate], [4, 2, 1, 1, 1, 1, 2, 50]);
assert.deepStrictEqual(JSON.parse(JSON.stringify(st.byDept)), [{label: 'Kéo', value: 1}, {label: 'Lò', value: 1}]);
assert.strictEqual(st.months.length, 12); assert.strictEqual(st.months[11], '2026-12'); assert.strictEqual(st.hires[11], 1); assert.strictEqual(st.leavers[10], 1);
ok('KPI/biểu đồ: tổng, đang làm, nghỉ phép, tạm nghỉ, nghỉ việc, mới trong tháng, theo phòng, 12 tháng — đúng với dữ liệu');
A.ctx.DB.workers = []; assert(/Chưa có hồ sơ/.test(A.run('hrDashboardHtml()'))); ok('Không có dữ liệu → trạng thái rỗng, không dùng số mẫu');

// 2) Nhập Excel: kiểm tra lỗi, trùng mã, ngày/giới tính/email/SĐT
A = mk(ADMIN, CORE.concat(['src/modules/hr/hr-profile-ext.js']));
const exist = WORKERS();
const res = A.run(`hrImportValidate(${JSON.stringify([
  {name: 'Hoàng E', maNV: 'nv010', gioiTinh: 'nam', ngaySinh: '15/04/1995', sdt: '0912 345 678', email: 'e@x.vn', boPhan: 'Lò', ngayVaoLam: '01/12/2026', trangThai: ''},
  {name: 'Trùng hệ thống', maNV: 'NV001'},
  {name: 'Trùng file 1', maNV: 'NV050'}, {name: 'Trùng file 2', maNV: 'nv050'},
  {name: '', maNV: 'NV060'}, {name: 'Sai ngày', ngaySinh: '31/02/2000'}, {name: 'Sai email', email: 'abc'}, {name: 'Sai SĐT', sdt: '12ab'},
  {name: 'Sai GT', gioiTinh: 'xyz'}, {name: 'Sai TT', trangThai: 'Nghỉ lung tung'}, {name: 'Số điện thoại số', sdt: 912345678}, {name: 'Serial', ngayVaoLam: 46000}, {name: 'Phòng mới', boPhan: 'Phòng X', quanLy: 'Không có ai'}])}, ${JSON.stringify(exist)}, ['Lò', 'Kéo'], '2026-12-03')`);
const it = res.items, E = i => it[i].errors.join('|');
assert.strictEqual(it[0].errors.length, 0); assert.strictEqual(it[0].data.maNV, 'NV010'); assert.strictEqual(it[0].data.ngaySinh, '1995-04-15'); assert.strictEqual(it[0].data.gioiTinh, 'Nam'); assert.strictEqual(it[0].data.sdt, '0912345678'); assert.strictEqual(it[0].data.trangThai, 'Đang làm');
assert(/đã tồn tại/.test(E(1))); assert(/Trùng mã trong file/.test(E(2)) && /Trùng mã trong file/.test(E(3))); assert(/Thiếu họ và tên/.test(E(4)));
assert(/Ngày sinh không hợp lệ/.test(E(5))); assert(/Email/.test(E(6))); assert(/Số điện thoại/.test(E(7))); assert(/Giới tính/.test(E(8))); assert(/Trạng thái/.test(E(9)));
assert.strictEqual(it[10].errors.length, 0); assert.strictEqual(it[10].data.sdt, '0912345678'); assert.strictEqual(it[11].errors.length, 0); assert(/^20\d\d-\d\d-\d\d$/.test(it[11].data.ngayVaoLam));
assert(it[12].warnings.some(w => /Phòng ban mới/.test(w)) && it[12].warnings.some(w => /người quản lý/.test(w)));
assert.strictEqual(res.valid + res.invalid, it.length); assert.strictEqual(res.invalid, 9);
assert.deepStrictEqual(JSON.parse(JSON.stringify(A.run(`hrNextCodes(['NV001','NV010','abc'], 2)`))), ['NV011', 'NV012']);
ok('Nhập Excel: bắt trùng mã (trong hệ thống & trong file), thiếu tên, ngày/email/SĐT/giới tính/trạng thái sai; dòng đúng vẫn nhập được');
A.ctx.DB.workers = WORKERS(); A.ctx.uid = () => 'nid' + Math.random(); 
A.run(`_hrImportPlan = hrImportValidate([{name:'Mới 1', maNV:''}, {name:'Mới 2', maNV:'', quanLy:'NV001'}, {name:'Lỗi', email:'x'}], DB.workers, [])`);
A.ctx.closeModal = () => {}; A.run('hrImportApply()');
assert.strictEqual(A.ctx.DB.workers.length, 6); assert.deepStrictEqual(A.ctx.DB.workers.slice(4).map(w => w.maNV), ['NV005', 'NV006']); assert.strictEqual(A.ctx.DB.workers[5].quanLy, 'w1'); assert.strictEqual(A.saved.w, 1);
ok('Áp dụng nhập: chỉ dòng hợp lệ, tự cấp mã nối tiếp, liên kết người quản lý, lưu 1 lần');

// 3) Nhật ký: so sánh trước/sau, che số nhạy cảm, không ghi lương
A = mk(ADMIN, CORE);
const df = A.run(`hrAuditDiff({name:'A', cccd:'079123456789', luongCoBan:330000, ver:1, boPhan:'Lò'}, {name:'B', cccd:'079123456780', luongCoBan:400000, ver:2, boPhan:'Lò'})`);
assert.deepStrictEqual(Object.keys(df).sort(), ['cccd', 'name']); assert(!/079123456789/.test(JSON.stringify(df)) && /789/.test(df.cccd[0])); assert(!('luongCoBan' in df));
A.run(`hrAudit('Sửa','Nhân viên','w1','A',{name:'A'},{name:'B'})`); const au = A.run(`hrList('audit')`); assert.strictEqual(au.length, 1); assert.strictEqual(au[0].by.name, 'Admin'); assert.strictEqual(au[0].action, 'Sửa'); assert(au[0].at > 0);
const P = mk({id: 'p', role: 'staff'}, CORE); P.run(`hrAudit('Sửa','Nhân viên','w1','A',{name:'A'},{name:'B'})`); assert.strictEqual(P.run(`hrList('audit').length`), 0);
assert(/Chỉ Quản trị viên/.test(P.run('hrAuditPanel()')));
ok('Nhật ký: người thực hiện/thời gian/loại thao tác/trước-sau; che CCCD; không ghi lương; chỉ Admin xem');

// 4) Phòng ban: chặn xóa/đổi tên khi còn nhân viên; điều chuyển có lịch sử; gỡ vai trò trưởng phòng
A = mk(ADMIN, CORE.concat(['src/modules/hr/hr-org.js']), {nsDeptList: () => ['Lò', 'Kéo'], nsPositionList: () => []}); A.ctx.DB.workers = WORKERS();
A.run(`hrPut('depts', {id:'dL', name:'Lò', headId:'w1', managerId:''}); hrPut('depts', {id:'dT', name:'Tổ trống', headId:'', managerId:''}); hrPut('positions', {id:'pX', deptId:'dT', name:'Tổ phó'})`);
A.run(`hrDeptDelete('dL')`); assert.strictEqual(A.run(`!!hrGet('depts','dL')`), true); assert(A.toasts.some(t => /Không thể xoá "Lò"/.test(t)));
assert(/không thể đổi tên/.test(A.run(`hrDeptSave({name:'Lò 2'}, 'dL')`))); assert(/đã tồn tại/.test(A.run(`hrDeptSave({name:'lò'}, 'dT')`)));
A.run(`hrDeptDelete('dT')`); assert.strictEqual(A.run(`!!hrGet('depts','dT')`), false); assert.strictEqual(A.run(`hrList('positions').length`), 0);
ok('Phòng ban: không xóa/đổi tên khi còn nhân viên; xóa phòng trống kèm chức vụ; không trùng tên');
assert.strictEqual(A.run(`hrTransferWorker('w1','Kéo','Tổ trưởng','2026-12-03','Điều động')`), '');
assert.strictEqual(A.ctx.DB.workers[0].boPhan, 'Kéo'); assert.strictEqual(A.ctx.DB.workers[0].chucVu, 'Tổ trưởng'); assert.strictEqual(A.saved.w, 1);
const th = A.run('hrTransferHistory()'); assert.strictEqual(th.length, 1); assert.deepStrictEqual([th[0].fromDept, th[0].toDept, th[0].reason], ['Lò', 'Kéo', 'Điều động']);
assert.strictEqual(A.run(`hrGet('depts','dL').headId`), ''); assert(A.run(`hrList('audit')`).some(r => r.action === 'Điều chuyển'));
assert(/không thay đổi/.test(A.run(`hrTransferWorker('w1','Kéo','Tổ trưởng','2026-12-03','')`)));
const M = mk({id: 'm', role: 'staff', hrRole: 'manager', hrDepts: ['Lò']}, CORE.concat(['src/modules/hr/hr-org.js'])); M.ctx.DB.workers = WORKERS();
assert(/Chỉ Quản trị viên/.test(M.run(`hrTransferWorker('w1','Kéo','','2026-12-03','')`))); assert.strictEqual(M.ctx.DB.workers[0].boPhan, 'Lò');
ok('Điều chuyển: ghi lịch sử + nhật ký, gỡ vai trò trưởng phòng cũ, chặn điều chuyển rỗng; Trưởng phòng không được điều chuyển');

// 5) Hợp đồng / đánh giá: quyền, cảnh báo hết hạn, gia hạn giữ lịch sử
A = mk(ADMIN, CORE.concat(['src/modules/hr/hr-crud.js'])); A.ctx.DB.workers = WORKERS();
assert(/Ngày kết thúc phải sau/.test(A.run(`hrCrudSave('contracts', {workerId:'w1', type:'Xác định thời hạn', status:'Hiệu lực', signDate:'2026-01-01', startDate:'2026-01-01', endDate:'2025-01-01'})`)));
assert(/cần ngày kết thúc/.test(A.run(`hrCrudSave('contracts', {workerId:'w1', type:'Thời vụ', status:'Hiệu lực', signDate:'2026-01-01', startDate:'2026-01-01'})`)));
assert.strictEqual(A.run(`hrCrudSave('contracts', {id:'c1', workerId:'w1', type:'Xác định thời hạn', status:'Hiệu lực', signDate:'2026-01-01', startDate:'2026-01-01', endDate:'2026-12-20'})`), '');
assert.strictEqual(A.run(`hrCrudSave('contracts', {id:'c2', workerId:'w2', type:'Xác định thời hạn', status:'Hiệu lực', signDate:'2026-01-01', startDate:'2026-01-01', endDate:'2027-12-20'})`), '');
assert.deepStrictEqual(JSON.parse(JSON.stringify(A.run(`hrContractsExpiring().map(c=>c.id)`))), ['c1']); assert.strictEqual(A.run(`hrContractDaysLeft(hrGet('contracts','c1'))`), 17);
assert.strictEqual(A.run(`hrContractRenew('c1', {type:'Xác định thời hạn', signDate:'2026-12-20', startDate:'2026-12-21', endDate:'2027-12-20'})`), '');
assert.strictEqual(A.run(`hrGet('contracts','c1').status`), 'Đã gia hạn'); assert.strictEqual(A.run(`hrList('contracts').length`), 3); assert(A.run(`hrList('contracts').some(c => c.prevId === 'c1' && c.status === 'Hiệu lực')`));
assert.strictEqual(A.run(`hrContractsExpiring().length`), 0);
assert.strictEqual(A.run(`hrCrudSave('evals', {id:'e1', workerId:'w1', period:'2026-Q4', q:5, p:4, d:4, c:5})`), ''); assert.strictEqual(A.run(`hrGet('evals','e1').total`), 4.5); assert.strictEqual(A.run(`hrGet('evals','e1').grade`), 'A');
assert(/đã có đánh giá kỳ/.test(A.run(`hrCrudSave('evals', {workerId:'w1', period:'2026-Q4', q:1, p:1, d:1, c:1})`)));
const MG = mk({id: 'm', role: 'staff', hrRole: 'manager', hrDepts: ['Lò']}, CORE.concat(['src/modules/hr/hr-crud.js'])); MG.ctx.DB.workers = WORKERS();
assert.strictEqual(MG.run(`hrCrudSave('evals', {workerId:'w1', period:'2026-Q4', q:3, p:3, d:3, c:3})`), ''); assert(/không có quyền/.test(MG.run(`hrCrudSave('evals', {workerId:'w2', period:'2026-Q4', q:3, p:3, d:3, c:3})`)));
assert(/không có quyền/.test(MG.run(`hrCrudSave('contracts', {workerId:'w1', type:'Khác', status:'Hiệu lực', signDate:'2026-01-01', startDate:'2026-01-01'})`)));
ok('Hợp đồng: kiểm tra ngày, cảnh báo ≤30 ngày, gia hạn giữ chuỗi lịch sử; Đánh giá: tính điểm/xếp loại, không trùng kỳ; Trưởng phòng chỉ đánh giá người trong phòng, không sửa hợp đồng');

// 6) Nghỉ phép: gửi đơn, duyệt đúng quyền, không tự duyệt, số dư phép
const LV = CORE.concat(['src/modules/hr/hr-insight.js', 'src/modules/hr/hr-leave-discipline.js', 'src/modules/hr/hr-leave-ext.js']);
const stub = {npFilteredList: () => [], renderNghiPhepList: () => '', hrSalaryCan: () => false, workerHistoryCount: () => ({}), sanitizeDisplayText: x => x};
function leaveEnv(user){ const e = mk(user, LV, stub); e.ctx.DB.workers = WORKERS(); e.ctx.DB.nghiPhep = [{id: 'np1', workerId: 'w1', workerName: 'A', loai: 'Nghỉ phép năm', fromDate: '2026-12-01', toDate: '2026-12-03', status: 'Chờ duyệt', createdBy: 'x'},
  {id: 'np2', workerId: 'w2', workerName: 'B', loai: 'Nghỉ phép năm', fromDate: '2026-12-01', toDate: '2026-12-02', status: 'Chờ duyệt', createdBy: 'x'}]; return e; }
let L = leaveEnv({id: 's', role: 'staff'}); L.run(`approveNghiPhep('np1','Đã duyệt')`); assert.strictEqual(L.ctx.DB.nghiPhep[0].status, 'Chờ duyệt'); assert(L.toasts.some(t => /không có quyền duyệt/.test(t)));
L = leaveEnv({id: 'm', name: 'TP', role: 'staff', hrRole: 'manager', hrDepts: ['Lò']}); L.run(`approveNghiPhep('np2','Đã duyệt')`); assert.strictEqual(L.ctx.DB.nghiPhep[1].status, 'Chờ duyệt');
L.run(`approveNghiPhep('np1','Đã duyệt')`); const r1 = L.ctx.DB.nghiPhep[0]; assert.strictEqual(r1.status, 'Đã duyệt'); assert.strictEqual(r1.approvedBy, 'TP'); assert(r1.approvedAt > 0);
assert(L.run(`hrList('audit')`).some(a => a.action === 'Phê duyệt' && a.entityId === 'np1'));
L = leaveEnv({id: 'm', name: 'TP', role: 'staff', hrRole: 'manager', hrDepts: ['Lò'], workerId: 'w1'}); L.run(`approveNghiPhep('np1','Đã duyệt')`); assert.strictEqual(L.ctx.DB.nghiPhep[0].status, 'Chờ duyệt');
ok('Duyệt phép: tài khoản thường bị chặn; Trưởng phòng chỉ duyệt đúng phòng, có dấu người duyệt + nhật ký; không tự duyệt đơn của mình');
L = leaveEnv({id: 'e1', name: 'NV A', role: 'staff', workerId: 'w1'});
const form = { np_worker: {value: 'w1'}, np_loai: {value: 'Nghỉ ốm'}, np_from: {value: '2026-12-10'}, np_to: {value: '2026-12-11'}, np_lydo: {value: 'Ốm'}, np_status: {value: 'Đã duyệt'} };
L.ctx.document.getElementById = id => form[id] || null; L.run('_npEditId = null; saveNghiPhep()');
const mine = L.ctx.DB.nghiPhep[0]; assert.strictEqual(mine.status, 'Chờ duyệt'); assert.strictEqual(mine.createdBy, 'e1'); assert.strictEqual(L.ctx.DB.nghiPhep.length, 3);
form.np_worker.value = 'w2'; form.np_from.value = form.np_to.value = '2026-12-20'; L.run('saveNghiPhep()'); assert.strictEqual(L.ctx.DB.nghiPhep.length, 3); assert(L.toasts.some(t => /không có quyền tạo đơn/.test(t)));
L.run(`deleteNghiPhep('np2')`); assert(L.ctx.DB.nghiPhep.some(k => k.id === 'np2')); L.run(`deleteNghiPhep('${mine.id}')`); assert.strictEqual(L.ctx.DB.nghiPhep.length, 2);
ok('Nhân viên: gửi đơn cho chính mình (luôn ở trạng thái Chờ duyệt dù cố chọn Đã duyệt), không tạo đơn cho người khác, chỉ xóa đơn chờ duyệt của mình');
const bal = L.run(`hrLeaveBalance('w1', 2026)`); assert.deepStrictEqual([bal.allow, bal.used, bal.pending, bal.left], [12, 0, 3, 12]);
L.ctx.DB.nghiPhep[0].status = 'Đã duyệt'; assert.strictEqual(L.run(`hrLeaveBalance('w1', 2026).used`), 3); L.ctx.DB.workers[0].phepNam = 5; assert.strictEqual(L.run(`hrLeaveBalance('w1', 2026).left`), 2);
L.ctx.DB.nghiPhep.push({id: 'x', workerId: 'w1', loai: 'Nghỉ phép năm', fromDate: '2025-12-30', toDate: '2026-01-02', status: 'Đã duyệt'}); assert.strictEqual(L.run(`hrLeaveBalance('w1', 2026).used`), 5);
ok('Số dư phép: cấp/đã dùng/chờ duyệt/còn lại, ghi đè theo người, đơn vắt qua năm chỉ tính phần trong năm');

// 7) Trung tâm trạng thái đồng bộ
const SS = ['src/services/sync-status.js'];
let S1 = mk(ADMIN, CORE.concat(SS), {getDirtyFields: () => ['orders', 'workers'], SL_FIELDS: ['a'], slQueueCount: () => 2, attPendingCount: () => 3, cpPending: () => 0});
const msg = S1.run(`ssSanitize('GET https://x.firebaseio.com/data.json?auth=eyJhbGciOiJSUzI1NiJ9.abcdefghijklmnopqrstu.sig123456789&key=AIzaSyA1234567890abcdefghijk')`);
assert(!/eyJ|AIza|auth=e/.test(msg) && /auth=\*\*\*/.test(msg)); ok('Nhật ký đồng bộ: token / apiKey bị che, không bao giờ ghi ra');
assert.strictEqual(S1.run(`ssClassify(new Error('HTTP 401')).code`), 'auth'); assert.strictEqual(S1.run(`ssClassify(new Error('HTTP 403')).code`), 'denied'); assert.strictEqual(S1.run(`ssClassify(new TypeError('Failed to fetch')).code`), 'network'); assert.strictEqual(S1.run(`ssClassify(new Error('HTTP 503')).code`), 'server'); assert.strictEqual(S1.run(`ssClassify(new Error('HTTP 412')).code`), 'conflict');
assert(/quyền/.test(S1.run(`ssClassify(new Error('HTTP 403')).cause`))); ok('Phân loại nguyên nhân lỗi: 401/403/412/5xx/mất mạng → thông báo tiếng Việt dễ hiểu');
assert.strictEqual(S1.run('syncPendingTotal()'), 2 + 2 + 3); assert.deepStrictEqual(JSON.parse(JSON.stringify(S1.run('syncPendingBreakdown()').map(x => x.label))), ['Đơn hàng', 'Nhân sự', 'Sổ số liệu', 'Ô chấm công']);
S1.run(`hrPut('depts', {id:'d1', name:'X'})`); assert.strictEqual(S1.run('syncPendingTotal()'), 8); ok('Đếm số mục chờ đồng bộ gộp từ mọi hàng đợi (đơn, nhân sự, số liệu, chấm công, phân hệ nhân sự mới)');
S1.run(`_ssState = 'offline'`); assert.strictEqual(S1.run('syncStatusLabelOverride()'), 'Chờ gửi 8'); S1.run(`_ssState = 'ok'`); assert.strictEqual(S1.run('syncStatusLabelOverride()'), 'Chờ gửi 8');
assert.strictEqual(S1.run('ssHeadline().cls'), 'wait'); S1.run(`_ssState = 'error'`); assert.strictEqual(S1.run('ssHeadline().cls'), 'err'); S1.run(`_ssState = 'offline'`); assert.strictEqual(S1.run('ssHeadline().cls'), 'off');
let S2 = mk(ADMIN, SS, {}); assert.strictEqual(S2.run('syncStatusLabelOverride()'), ''); assert.strictEqual(S2.run('ssHeadline().text'), 'Đã đồng bộ'); ok('Trạng thái hiển thị: Đã đồng bộ / Đang chờ N / Mất kết nối / Thất bại');
S2.run(`syncReportError(new Error('HTTP 403 https://a/b.json?auth=SECRETSECRET'), 'orders')`); const lg = S2.run('syncLogList()'); assert.strictEqual(lg.length, 1); assert(!/SECRETSECRET/.test(JSON.stringify(lg))); assert.strictEqual(S2.run('_ssLastErr.code'), 'denied');
for(let i = 0; i < 130; i++) S2.run(`syncLogEvent('info','x${i}')`); assert.strictEqual(S2.run('syncLogList().length'), 100); ok('Nhật ký lỗi đồng bộ: ghi nguyên nhân, đã lọc bí mật, giới hạn 100 dòng');
const calls = []; let S3 = mk(ADMIN, CORE.concat(SS), {fbOk: () => true, fbAppendAuth: async u => u, fbUrl: () => 'https://x', fetch: async () => ({ok: true}), getDirtyFields: () => [], syncFlushDirty: async () => calls.push('dirty'), doPoll: async () => calls.push('poll'), hrStoreFlush: async () => calls.push('hr') });
S3.run(`hrPut('depts', {id:'q1', name:'Q'})`); S3.run('hrStoreFlush = async () => { calls.push("hr"); _hrsQ = {}; }'.replace('calls', 'globalThis.__c')); S3.ctx.__c = calls;
const rr = S3.run('syncRetryNow({silent:true})'); rr.then(v => { assert.strictEqual(v.ok, true); assert(calls.includes('dirty') && calls.includes('hr') && calls.includes('poll')); ok('Thử lại ngay: kiểm tra kết nối → gửi hàng đợi → đọc đối soát → báo không còn mục chờ'); 
  let S4 = mk(ADMIN, SS, {fbOk: () => true, fbAppendAuth: async u => u, fbUrl: () => 'https://x', fetch: async () => { throw new TypeError('Failed to fetch'); }, getDirtyFields: () => ['orders']}); const dots = []; S4.ctx.setSyncDot = s => dots.push(s);
  return S4.run('syncRetryNow({silent:true})').then(v => { assert.strictEqual(v.ok, false); assert.strictEqual(v.reason, 'offline'); assert.strictEqual(dots[dots.length - 1], 'offline'); ok('Thử lại khi vẫn mất mạng: giữ nguyên hàng đợi, báo Offline, không báo thành công giả'); console.log('\nhr-modules.test:', n, 'nhóm kiểm thử đạt'); }); }).catch(e => { console.error('✗', e); process.exit(1); });
