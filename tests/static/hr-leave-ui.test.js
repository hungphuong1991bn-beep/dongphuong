// KIỂM THỬ giao diện mục Nghỉ phép (v2.16.0): KPI từ dữ liệu thật, 11 cột, menu ⋮ theo trạng thái + quyền,
// duyệt/từ chối/xóa có xác nhận, cửa sổ chi tiết + chỉnh sửa, bộ lọc. Mã THẬT + jsdom.
// Chạy: NODE_PATH=tests/node_modules node tests/static/hr-leave-ui.test.js
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '../..'); const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0; const ok = m => console.log('✓', m, ++n);
const TODAY = '2026-11-17';
function setup(user, nghiPhep){
  const dom = new JSDOM('<body><div id="mc"></div></body>', {url: 'http://localhost/'});
  dom.window.Element.prototype.scrollIntoView = function(){};
  const document = dom.window.document, toasts = [], confirms = [], saved = [];
  const ctx = {console, Date, Object, Math, JSON, parseInt, parseFloat, String, Number, Array, Set, Map, Promise, isNaN, isFinite, document,
    localStorage: {getItem: () => null, setItem(){}, removeItem(){}}, navigator: {onLine: true}, window: dom.window,
    DB: {attendance: {}, attMeta: {}, workers: [
      {id: 'w1', name: 'Nguyễn Văn An', maNV: 'NV001', boPhan: 'Lò', chucVu: 'Công nhân', trangThai: 'Đang làm'},
      {id: 'w2', name: 'Trần Thị Bình', maNV: 'NV002', boPhan: 'Kéo', chucVu: 'Tổ trưởng', trangThai: 'Đang làm'},
      {id: 'w4', name: 'Đỗ Dũng', maNV: 'NV004', boPhan: 'Lò', trangThai: 'Đang làm'}], nghiPhep: nghiPhep, kyLuat: [], lichLamViec: [], hrSalary: {}},
    currentUser: user, currentTab: 'nhanSu', showToast: (m, e) => toasts.push({m, e}), log(){}, lsSave(){ saved.push(1); }, syncArrFieldToServer(){},
    fbOk: () => false, scheduleUIRefresh(){}, goTab(){}, openNhanSuQrModal(){},
    openModal: id => document.getElementById(id).classList.add('open'), closeModal: id => document.getElementById(id).classList.remove('open'),
    confirm2: (t, b, cb) => confirms.push({t, b, cb}), uid: () => 'x1', ensureExcelJs: async () => {}};
  ctx.setTimeout = () => 0; ctx.clearTimeout = () => {}; ctx.setInterval = () => 0; ctx.$ = id => document.getElementById(id);
  vm.createContext(ctx); const run = c => vm.runInContext(c, ctx);
  const tmp = Object.assign({}, ctx); let html = ''; vm.createContext(tmp); tmp.document = {write: h => { html += h; }}; vm.runInContext(rd('src/modules/hr/hr-modal.js'), tmp);
  document.body.insertAdjacentHTML('beforeend', html);
  ['src/core/permissions.js', 'src/utils/date.js'].forEach(f => run(rd(f)));
  run(`todayStr=function(d){ if(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); } return '${TODAY}'; }; function esc(s){return s==null?'':String(s)}`);
  ['src/components/shared/ActionMenu.js', 'src/modules/attendance/attendance-core.js', 'src/modules/attendance/attendance-view.js', 'src/modules/hr/hr-service.js', 'src/modules/hr/hr-salary.js', 'src/modules/hr/hr-insight.js',
   'src/modules/hr/hr-raise.js', 'src/modules/hr/hr-view.js', 'src/modules/hr/hr-leave-discipline.js', 'src/modules/hr/hr-perm.js', 'src/modules/hr/hr-kit.js', 'src/modules/hr/hr-leave-ext.js', 'src/modules/hr/hr-leave-ui.js', 'src/modules/hr/hr-workers.js'].forEach(f => run(rd(f)));
  run(`_attYM='2026-11'; _nsTab='nghiphep'`); run('renderNhanSu()');
  return {ctx, run, document, toasts, confirms, saved};
}
const L = () => [
  {id: 'a1', workerId: 'w1', workerName: 'Nguyễn Văn An', loai: 'Nghỉ ốm', fromDate: '2026-11-16', toDate: '2026-11-18', lydo: 'Sốt', status: 'Đã duyệt', createdAt: '2026-11-10', createdBy: 'uA'},
  {id: 'a2', workerId: 'w2', workerName: 'Trần Thị Bình', loai: 'Nghỉ phép năm', fromDate: '2026-11-25', toDate: '2026-11-26', lydo: 'Việc nhà', status: 'Chờ duyệt', createdAt: '2026-11-12', createdBy: 'uB'},
  {id: 'a3', workerId: 'w4', workerName: 'Đỗ Dũng', loai: 'Nghỉ việc riêng', fromDate: '2026-10-05', toDate: '2026-10-06', lydo: 'x', status: 'Từ chối', createdAt: '2026-10-01', createdBy: 'uA'}];
const ADMIN = {id: 'uA', name: 'Admin', role: 'admin'};
function openMenu(t, id){ const btn = t.document.querySelector(`[data-am-for="np-${id}"]`); assert(btn, 'có nút ⋮ cho ' + id); t.ctx.__b = btn; t.run(`npOpenRowMenu({target:__b, stopPropagation(){}}, '${id}')`); const m = t.document.getElementById('globalActionMenu'); return [...m.querySelectorAll('.am-item')].map(x => x.textContent.trim()); }

// 1. KPI từ dữ liệu thật + 11 cột + 1 nút ⋮/dòng (không còn nút lẻ)
{ const t = setup(ADMIN, L());
  const kpi = [...t.document.querySelectorAll('#npKpi .np-kpi')].map(x => x.querySelector('.np-kpi-lbl').textContent + '=' + x.querySelector('.np-kpi-val').textContent);
  assert.deepStrictEqual(kpi, ['Tổng đơn nghỉ phép=3', 'Chờ duyệt=1', 'Đã duyệt=1', 'Từ chối=1', 'Đang nghỉ hôm nay=1']);
  const th = [...t.document.querySelectorAll('.np-table thead th')].map(x => x.textContent);
  assert.deepStrictEqual(th, ['Nhân viên', 'Mã NV', 'Phòng ban', 'Loại nghỉ phép', 'Từ ngày', 'Đến ngày', 'Số ngày', 'Lý do', 'Ngày gửi đơn', 'Trạng thái', 'Thao tác']);
  const rows = t.document.querySelectorAll('.np-row'); assert.strictEqual(rows.length, 3);
  rows.forEach(r => { assert.strictEqual(r.querySelectorAll('.am-trigger').length, 1); assert.strictEqual(r.querySelectorAll('button').length, 1); assert.strictEqual(r.children.length, 11); });
  const r1 = t.document.querySelector('[data-id="a1"]').textContent; assert(/NV001/.test(r1) && /Lò/.test(r1) && /16\/11\/2026/.test(r1) && /18\/11\/2026/.test(r1) && /Đang nghỉ/.test(r1));
  ok('KPI lấy từ DB thật; bảng đủ 11 cột; mỗi dòng đúng 1 nút ⋮, ngày dd/mm/yyyy, mã NV + phòng ban'); }

// 2. Menu theo trạng thái (Admin) + màu + Xóa cuối có vạch
{ const t = setup(ADMIN, L());
  assert.deepStrictEqual(openMenu(t, 'a2'), ['Xem chi tiết', 'Chỉnh sửa', 'Duyệt đơn', 'Từ chối', 'Xóa']);
  const m = t.document.getElementById('globalActionMenu'); const kids = [...m.children].map(c => c.className);
  assert(/am-neutral/.test(kids[1]) && /am-blue/.test(kids[2]) && /am-sep/.test(kids[3]) && /am-green/.test(kids[4]) && /am-orange/.test(kids[5]) && /am-sep/.test(kids[6]) && /am-red/.test(kids[7]), kids.join('|'));
  assert(m.classList.contains('open') && m.querySelector('.am-title').textContent === 'Trần Thị Bình');
  t.run('closeAllActionMenus()'); assert(!m.classList.contains('open') && !m.classList.contains('am-menu'));
  assert.deepStrictEqual(openMenu(t, 'a1'), ['Xem chi tiết', 'Chỉnh sửa', 'Từ chối', 'Xóa'], 'Đã duyệt: không có Duyệt');
  assert.deepStrictEqual(openMenu(t, 'a3'), ['Xem chi tiết', 'Chỉnh sửa', 'Duyệt đơn', 'Xóa'], 'Từ chối: không có Từ chối');
  ok('Menu ⋮ hiện đúng thao tác theo trạng thái; Xem=trung tính, Sửa=xanh dương, Duyệt=xanh lá, Từ chối=cam, Xóa=đỏ ở cuối có vạch'); }

// 3. Phân quyền giữ nguyên: nhân viên (chủ đơn pending), trưởng phòng, tài khoản thường, viewer
{ let t = setup({id: 'uB', name: 'B', role: 'staff', hrRole: 'employee', workerId: 'w2'}, L());
  assert.deepStrictEqual(openMenu(t, 'a2'), ['Xem chi tiết', 'Chỉnh sửa', 'Xóa'], 'chủ đơn pending: sửa/xóa, KHÔNG tự duyệt');
  assert.deepStrictEqual(openMenu(t, 'a1'), ['Xem chi tiết'], 'đơn người khác: chỉ xem');
  t = setup({id: 'uM', name: 'TP', role: 'staff', hrRole: 'manager', hrDepts: ['Lò']}, L());
  assert.deepStrictEqual(openMenu(t, 'a1'), ['Xem chi tiết', 'Từ chối'], 'TP đúng phạm vi: từ chối đơn đã duyệt (như cũ), không sửa/xóa');
  assert.deepStrictEqual(openMenu(t, 'a2'), ['Xem chi tiết'], 'ngoài phạm vi phòng ban: chỉ xem');
  t = setup({id: 'uS', name: 'S', role: 'staff'}, L()); assert.deepStrictEqual(openMenu(t, 'a2'), ['Xem chi tiết']);
  t = setup({id: 'uV', name: 'V', role: 'viewer'}, L()); assert.deepStrictEqual(openMenu(t, 'a2'), ['Xem chi tiết']);
  assert(!t.document.querySelector('.np-btn-primary'), 'viewer không thấy nút Tạo đơn');
  ok('Phân quyền thao tác giữ nguyên: chủ đơn / trưởng phòng đúng phạm vi / tài khoản thường / chỉ xem'); }

// 4. Duyệt: có hộp xác nhận, chỉ ghi khi bấm xác nhận
{ const t = setup(ADMIN, L()); t.run(`npAskApprove('a2')`);
  const d = t.document.getElementById('npDlg'); assert(d.classList.contains('open') && /Duyệt đơn nghỉ phép\?/.test(d.textContent) && /Trần Thị Bình/.test(d.textContent));
  assert.strictEqual(t.ctx.DB.nghiPhep[1].status, 'Chờ duyệt', 'chưa ghi khi chưa xác nhận');
  t.run(`npDoApprove('a2')`); const r = t.ctx.DB.nghiPhep[1]; assert.strictEqual(r.status, 'Đã duyệt'); assert.strictEqual(r.approvedBy, 'Admin'); assert(r.approvedAt);
  assert(!t.document.getElementById('npDlg').classList.contains('open')); assert(t.toasts.some(x => /Đã duyệt đơn/.test(x.m)));
  assert.strictEqual(t.document.querySelector('#npKpi .np-kpi:nth-child(3) .np-kpi-val').textContent, '2', 'KPI cập nhật sau khi duyệt');
  ok('Duyệt: hộp xác nhận → ghi trạng thái + người duyệt + thông báo; KPI cập nhật ngay'); }

// 5. Từ chối: nhập lý do (không bắt buộc), lưu rejectReason; duyệt lại thì xoá lý do
{ const t = setup(ADMIN, L()); t.run(`npAskReject('a2')`); t.document.getElementById('npRejectReason').value = 'Trùng lịch sản xuất'; t.run(`npDoReject('a2')`);
  let r = t.ctx.DB.nghiPhep[1]; assert.strictEqual(r.status, 'Từ chối'); assert.strictEqual(r.rejectReason, 'Trùng lịch sản xuất');
  t.run(`npViewDetail('a2')`); assert(/Trùng lịch sản xuất/.test(t.document.getElementById('npDlg').textContent), 'chi tiết hiện lý do từ chối');
  t.run(`npDlgClose(); npAskApprove('a2'); npDoApprove('a2')`); r = t.ctx.DB.nghiPhep[1]; assert.strictEqual(r.status, 'Đã duyệt'); assert.strictEqual(r.rejectReason, undefined);
  t.run(`npAskReject('a2'); npDoReject('a2')`); assert.strictEqual(t.ctx.DB.nghiPhep[1].status, 'Từ chối'); assert.strictEqual(t.ctx.DB.nghiPhep[1].rejectReason, undefined, 'từ chối không lý do vẫn được');
  ok('Từ chối: hộp nhập lý do tuỳ chọn, lưu + hiện ở chi tiết; duyệt lại xoá lý do cũ'); }

// 6. Quyền bị chặn ở bước xác nhận (không chỉ ẩn menu)
{ const t = setup({id: 'uB', name: 'B', role: 'staff', hrRole: 'employee', workerId: 'w2'}, L());
  t.run(`npAskApprove('a2')`); assert(!t.document.getElementById('npDlg') || !t.document.getElementById('npDlg').classList.contains('open')); assert(t.toasts.some(x => x.e && /quyền/.test(x.m)));
  t.run(`approveNghiPhep('a2','Đã duyệt')`); assert.strictEqual(t.ctx.DB.nghiPhep[1].status, 'Chờ duyệt', 'không tự duyệt đơn của mình');
  ok('Gọi thẳng duyệt/từ chối khi không có quyền → bị chặn + thông báo lỗi'); }

// 7. Xóa: có xác nhận; chỉ xóa sau khi xác nhận
{ const t = setup(ADMIN, L()); t.run(`deleteNghiPhep('a3')`); assert.strictEqual(t.confirms.length, 1); assert(/Đỗ Dũng/.test(t.confirms[0].b) && /không thể hoàn tác/.test(t.confirms[0].b));
  assert.strictEqual(t.ctx.DB.nghiPhep.length, 3); t.confirms[0].cb(); assert.strictEqual(t.ctx.DB.nghiPhep.length, 2); assert(!t.ctx.DB.nghiPhep.some(k => k.id === 'a3'));
  assert.strictEqual(t.document.querySelectorAll('.np-row').length, 2); ok('Xóa: hộp xác nhận nêu rõ đơn; xóa xong danh sách + KPI vẽ lại'); }

// 8. Chi tiết: đủ nhóm thông tin
{ const t = setup(ADMIN, L()); t.run(`npViewDetail('a1')`); const d = t.document.getElementById('npDlg').textContent;
  ['Thông tin nhân viên', 'Thời gian nghỉ', 'Lý do nghỉ', 'Xử lý đơn', 'NV001', 'Lò', 'Công nhân', 'Nghỉ ốm', '10/11/2026', 'Sốt', 'Đã duyệt'].forEach(x => assert(d.includes(x), x));
  ok('Cửa sổ chi tiết: nhóm Nhân viên / Thời gian nghỉ / Lý do / Xử lý đơn đầy đủ'); }

// 9. Chỉnh sửa: form trong modal, kiểm tra dữ liệu, lưu đúng
{ const t = setup(ADMIN, L()); t.run(`editNghiPhep('a2')`); const m = t.document.getElementById('npFormModal'); assert(m.classList.contains('open'));
  assert.strictEqual(t.document.getElementById('np_worker').value, 'w2'); assert(/Chỉnh sửa đơn nghỉ phép/.test(t.document.getElementById('npFormTitle').textContent));
  assert.strictEqual(t.document.getElementById('npDaysPreview').textContent, '2 ngày');
  t.document.getElementById('np_to').value = '2026-11-20'; t.document.getElementById('np_from').value = '2026-11-25'; t.run('saveNghiPhep()');
  assert(/sau ngày bắt đầu/.test(t.document.getElementById('npFormErr').textContent) && t.document.getElementById('npFormErr').classList.contains('show')); assert(m.classList.contains('open'), 'lỗi → modal vẫn mở');
  t.document.getElementById('np_to').value = '2026-11-27'; t.document.getElementById('np_lydo').value = 'Đổi lịch'; t.run('saveNghiPhep()');
  const r = t.ctx.DB.nghiPhep[1]; assert.strictEqual(r.toDate, '2026-11-27'); assert.strictEqual(r.lydo, 'Đổi lịch'); assert(!m.classList.contains('open'));
  t.run('openNghiPhepForm()'); t.run('saveNghiPhep()'); assert(/chọn nhân viên/.test(t.document.getElementById('npFormErr').textContent));
  ok('Chỉnh sửa: modal điền sẵn, hiện số ngày, báo lỗi ngay trong modal, lưu đúng + đóng modal'); }

// 10. Non-Admin: không có ô Trạng thái; Admin có
{ let t = setup({id: 'uB', name: 'B', role: 'staff', hrRole: 'employee', workerId: 'w2'}, L()); t.run('openNghiPhepForm()');
  assert.strictEqual(t.document.getElementById('np_status').type, 'hidden'); assert.strictEqual([...t.document.getElementById('np_worker').options].filter(o => o.value).length, 1, 'chỉ thấy chính mình');
  t = setup(ADMIN, L()); t.run('openNghiPhepForm()'); assert.strictEqual(t.document.getElementById('np_status').tagName, 'SELECT'); ok('Ô Trạng thái chỉ Admin; nhân viên chỉ chọn được người trong phạm vi'); }

// 11. Bộ lọc: tên/mã (không dấu), phòng ban, trạng thái, khoảng ngày, đang nghỉ, KPI, xóa lọc
{ const t = setup(ADMIN, L()); const cnt = () => t.document.querySelectorAll('.np-row').length;
  t.run(`npSetFilter('q','nv002')`); assert.strictEqual(cnt(), 1); t.run(`npSetFilter('q','nguyen van')`); assert.strictEqual(cnt(), 1); t.run(`npSetFilter('q','')`);
  t.run(`npSetFilter('dept','Lò')`); assert.strictEqual(cnt(), 2); t.run(`npSetFilter('dept','all')`);
  t.run(`npSetFilter('from','2026-11-17'); npSetFilter('to','2026-11-30')`); assert.strictEqual(cnt(), 2, 'giao khoảng ngày: a1 (16-18) + a2 (25-26)'); t.run('npResetFilter()');
  t.run(`npKpiClick('now')`); assert.strictEqual(cnt(), 1); assert(t.document.querySelector('#npKpi .np-kpi.on'));
  t.run(`npKpiClick('pending')`); assert.strictEqual(cnt(), 1); assert.strictEqual(t.run('_npFilter.now'), false);
  assert.strictEqual(t.document.getElementById('npFilterStatus').value, 'Chờ duyệt'); assert(!t.document.getElementById('npFilterClear').disabled);
  t.run(`npKpiClick('pending')`); assert.strictEqual(cnt(), 3, 'bấm lại thẻ = bỏ lọc');
  t.run(`npSetFilter('q','zzz')`); assert(/Không có đơn nào khớp/.test(t.document.getElementById('nghiPhepList').textContent)); t.run('npResetFilter()'); assert.strictEqual(cnt(), 3); assert(t.document.getElementById('npFilterClear').disabled);
  ok('Bộ lọc: tên/mã không dấu, phòng ban, khoảng ngày, trạng thái, đang nghỉ; thẻ KPI bấm để lọc; xóa lọc'); }

// 12. Nội dung độc hại bị escape (tên, lý do, lý do từ chối)
{ const bad = L(); bad[1].workerName = '<img src=x onerror=1>'; bad[1].lydo = '<script>1</script>'; const t = setup(ADMIN, bad);
  assert(!t.document.querySelector('#mc img, #mc script')); t.run(`npAskReject('a2')`); t.document.getElementById('npRejectReason').value = '<b>x</b>'; t.run(`npDoReject('a2')`); t.run(`npViewDetail('a2')`); const h=t.document.getElementById('npDlg').innerHTML; assert(!t.document.querySelector('#npDlg img') && h.includes('&lt;b&gt;x&lt;/b&gt;') && !h.includes('<b>x</b>'));
  ok('Tên / lý do / lý do từ chối chứa HTML đều được escape'); }
console.log('\nOK hr-leave-ui — ' + n + ' nhóm kiểm thử');
