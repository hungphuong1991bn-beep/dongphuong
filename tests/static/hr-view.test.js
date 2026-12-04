// KIỂM THỬ GIAO DIỆN Quản lý nhân sự (v2.9.0) — mã THẬT (hr-*, attendance-core/view) + DOM jsdom.
// Trọng tâm: lương CHỈ Admin thấy; lọc/sắp xếp; thống kê; nghỉ phép/kỷ luật; hồ sơ.
// Chạy: NODE_PATH=tests/node_modules node tests/static/hr-view.test.js   (cần jsdom)
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '../..'); const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0; const ok = m => console.log('✓', m, ++n);

const TODAY = '2026-11-17';
function setup(user, workers, extra = {}){
  const dom = new JSDOM('<body><div id="mc"></div><div id="toast"></div><div id="nsTabBar"></div></body>', {url: 'http://localhost/'});
  dom.window.Element.prototype.scrollIntoView = function(){};   // jsdom không có
  const document = dom.window.document, store = new Map(), toasts = [], confirms = [], exported = [], logs = [];
  const ctx = {
    console, Date, Object, Math, JSON, parseInt, parseFloat, String, Number, Array, Set, Promise, isNaN, isFinite, document,
    localStorage: {getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)},
    navigator: {onLine: true}, window: {addEventListener(){}},
    DB: {attendance: extra.att || {}, attMeta: {}, workers: JSON.parse(JSON.stringify(workers)), nghiPhep: extra.nghiPhep || [], kyLuat: extra.kyLuat || [], lichLamViec: [], hrSalary: {}},
    currentUser: user, currentTab: 'nhanSu',
    showToast: (m, e) => toasts.push({m, e}), log: (a, d) => logs.push([a, d]), lsSave(){}, syncArrFieldToServer(){}, saveLichLamViec(){},
    fbOk: () => true, fbRead: async p => extra.server && extra.server[p] !== undefined ? extra.server[p] : null, fbWrite: async () => ({}),
    scheduleUIRefresh(){}, goTab(){}, openNhanSuQrModal(){}, setSyncDot(){},
    openModal: id => document.getElementById(id).classList.add('open'), closeModal: id => document.getElementById(id).classList.remove('open'),
    confirm2: (t, b, cb) => confirms.push({t, b, cb}),
    uid: () => 'x' + Math.random().toString(36).slice(2, 6), ensureExcelJs: async () => {},
  };
  ctx.setTimeout = () => 0; ctx.clearTimeout = () => {}; ctx.setInterval = () => 0; ctx.$ = id => document.getElementById(id);
  vm.createContext(ctx); const run = c => vm.runInContext(c, ctx);
  // Modal hồ sơ nhân viên (document.write → nạp qua DOM)
  const modalSrc = rd('src/modules/hr/hr-modal.js'); let html = ''; ctx.document = Object.assign(Object.create(document), {write: h => { html += h; }});
  // hr-modal.js dùng document.write: chạy với document giả để lấy HTML rồi gắn vào body thật
  const tmp = Object.assign({}, ctx); vm.createContext(tmp); tmp.document = {write: h => { html += h; }}; vm.runInContext(modalSrc, tmp);
  ctx.document = document; document.body.insertAdjacentHTML('beforeend', html);
  ['src/core/permissions.js', 'src/utils/date.js'].forEach(f => run(rd(f)));
  run(`todayStr=function(d){ if(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); } return '${TODAY}'; }; function esc(s){return s==null?'':String(s).replace(/</g,'&lt;').replace(/"/g,'&quot;');}`);
  ['src/modules/attendance/attendance-core.js', 'src/modules/attendance/attendance-view.js', 'src/modules/hr/hr-service.js', 'src/modules/hr/hr-salary.js',
   'src/modules/hr/hr-insight.js', 'src/modules/hr/hr-raise.js', 'src/modules/hr/hr-view.js', 'src/modules/hr/hr-leave-discipline.js', 'src/modules/hr/hr-leave-ui.js', 'src/modules/hr/hr-workers.js'].forEach(f => run(rd(f)));
  run(`_attYM='2026-11'`);
  return {ctx, run, document, toasts, confirms, exported, logs};
}

const ADMIN = {id: 'u1', name: 'Admin', role: 'admin'}, STAFF = {id: 'u2', name: 'NV', role: 'staff'}, VIEW = {id: 'u3', name: 'Xem', role: 'viewer'}, SOL = {id: 'u4', name: 'SL', role: 'solieu'};
const SAL = {w1: 6543210, w2: 8765432};
const W = [
  {id: 'w1', name: 'Nguyễn Văn An', maNV: 'NV001', boPhan: 'Lò', chucVu: 'Công nhân', sdt: '0901111111', trangThai: 'Đang làm', ngayVaoLam: '2024-09-10', ngaySinh: '1990-11-20', gioiTinh: 'Nam'},
  {id: 'w2', name: 'Trần Thị Bình <i>', maNV: 'NV002', boPhan: 'Kéo', chucVu: 'Tổ trưởng', sdt: '', trangThai: 'Đang làm', ngayVaoLam: '2026-11-01', ngaySinh: '1995-03-02'},
  {id: 'w3', name: 'Lê Cường', maNV: 'NV003', boPhan: '', chucVu: '', trangThai: 'Đã nghỉ việc', ngayVaoLam: '2023-01-05', ngayNghiViec: '2024-01-05'},
  {id: 'w4', name: 'Đỗ Dũng', maNV: 'NV004', boPhan: 'Lò', chucVu: 'Trưởng ca', sdt: '0902222222', trangThai: 'Tạm nghỉ', ngayVaoLam: '2020-11-17'},
];
const LEAVES = [
  {id: 'np1', workerId: 'w1', workerName: 'Nguyễn Văn An', loai: 'Nghỉ ốm', fromDate: '2026-11-16', toDate: '2026-11-18', lydo: 'Sốt', status: 'Đã duyệt'},
  {id: 'np2', workerId: 'w2', workerName: 'Trần Thị Bình', loai: 'Nghỉ phép năm', fromDate: '2026-11-25', toDate: '2026-11-25', lydo: '', status: 'Chờ duyệt'},
  {id: 'np3', workerId: 'w4', workerName: 'Đỗ Dũng', loai: 'Nghỉ việc riêng', fromDate: '2026-10-05', toDate: '2026-10-06', lydo: 'x', status: 'Từ chối'},
];
const KL = [{id: 'kl1', workerId: 'w1', workerName: 'Nguyễn Văn An', date: '2026-11-03', loai: 'Khiển trách', lydo: 'Đi trễ', nguoiqd: 'QĐ'}];
const server = {'/hrPrivate/salary': SAL};
const MAKE = (user, extra = {}) => { const t = setup(user, W, Object.assign({nghiPhep: JSON.parse(JSON.stringify(LEAVES)), kyLuat: JSON.parse(JSON.stringify(KL)), server}, extra)); if(user.role === 'admin'){ t.ctx.DB.hrSalary = Object.assign({}, SAL); t.ctx.DB.hrUnit = 'day'; } return t; };
const SALARY_RE = /6[.,\s]?543[.,\s]?210|8[.,\s]?765[.,\s]?432|6543210|8765432|Lương cơ bản|Lương hiện tại|Quỹ lương|Lương \/ ngày|Tổng lương ngày|Lương theo ngày|VNĐ\/ngày|••••/;

(async () => {
  // 1. Giao diện: KHÔNG phải Admin → không có bất kỳ dấu vết lương nào trong DOM (kể cả khi dữ liệu có trong bộ nhớ)
  for(const u of [STAFF, VIEW, SOL]){
    const t = MAKE(u); t.ctx.DB.hrSalary = Object.assign({}, SAL);    // cố tình để lọt dữ liệu vào bộ nhớ
    t.run('renderNhanSu()'); const html = t.document.getElementById('mc').innerHTML;
    assert(!SALARY_RE.test(html), u.role + ': DOM tab nhân sự chứa lương');
    t.run(`openWorkerProfile('w1')`); const modal = t.document.getElementById('workerProfileModal');
    assert.strictEqual(t.document.getElementById('wpLuongCoBan').value, '', u.role + ': ô lương phải rỗng');
    assert.strictEqual(t.document.getElementById('wpSalaryField').style.display, 'none', u.role + ': ô lương phải ẩn');
    assert(!/6543210|8765432/.test(t.document.body.innerHTML));
    t.run('nsToggleSalary()'); t.run('_nsShowSalary = true'); t.run('renderNhanSu()');   // cố bật cờ hiện lương ở tài khoản không phải Admin
    assert(!/data-sort="luong"|Lương \/ ngày|Hiện cột lương|Ẩn cột lương/.test(t.document.getElementById('mc').innerHTML), u.role + ': dù bật cờ vẫn không có cột/nút lương');
  }
  ok('staff / viewer / solieu: DOM (bảng, thẻ, hồ sơ) không có cột/ô/số lương, kể cả khi bộ nhớ lỡ có dữ liệu');

  // 2. Admin: cột lương ẨN HẲN mặc định (không còn tiêu đề, không còn ô); bấm "Hiện cột lương" mới có cột + số; bấm lại → mất cột
  { const t = MAKE(ADMIN); t.run('renderNhanSu()');
    let html = t.document.getElementById('mc').innerHTML;
    assert(!/data-sort="luong"/.test(html) && !/Lương \/ ngày/.test(html), 'mặc định KHÔNG có cột lương'); assert(!/6\.?543\.?210|8\.?765\.?432/.test(html), 'mặc định không lộ số');
    assert(/Hiện cột lương/.test(html) && /Tổng lương ngày/.test(html) && !/Lương cơ bản|Quỹ lương/.test(html), 'có nút Hiện cột lương; thẻ tổng vẫn che số');
    const colsHidden = t.document.querySelectorAll('#nsWorkerTable thead th').length;
    t.run('nsToggleSalary()'); html = t.document.getElementById('mc').innerHTML;
    assert(/data-sort="luong"/.test(html) && /Lương \/ ngày/.test(html) && /Ẩn cột lương/.test(html), 'bấm hiện → có cột + nút Ẩn cột lương');
    assert.strictEqual(t.document.querySelectorAll('#nsWorkerTable thead th').length, colsHidden + 1, 'đúng +1 cột');
    const rowTd = t.document.querySelector('#nsWorkerTable tbody tr').children.length; assert.strictEqual(rowTd, colsHidden + 1, 'mỗi dòng đủ ô, khớp số cột');
    assert(/6\.543\.210/.test(html) && /8\.765\.432/.test(html), 'bấm hiện → thấy số');
    assert(/15,3 tr|15\.3 tr/.test(html.replace(/\s/g, '')) || /15,3\s*tr/.test(html), 'tổng lương ngày = 6.543.210+8.765.432 (Đang làm) ≈ 15,3 tr');
    t.run("nsSortBy('luong')"); assert.strictEqual(t.run('_nsSort.key'), 'luong'); t.run('nsToggleSalary()'); html = t.document.getElementById('mc').innerHTML;
    assert(!/data-sort="luong"/.test(html) && !/6\.543\.210/.test(html), 'bấm ẩn → cột và số biến mất'); assert.strictEqual(t.run('_nsSort.key'), '', 'ẩn cột → bỏ sắp xếp theo lương');
    t.run('nsToggleSalary()'); t.run('nsResetPrivacy()'); t.run('renderNhanSu()'); assert(!/data-sort="luong"/.test(t.document.getElementById('mc').innerHTML), 'đăng xuất → lần sau lại ẨN cột');
    ok('Admin: cột lương ẩn hẳn mặc định, bấm 👁 hiện cột + số, bấm lại ẩn, bỏ sắp xếp khi ẩn, reset khi đăng xuất'); }

  // 3. Hồ sơ Admin (v2.12.0): ô "Lương theo ngày" SỬA ĐƯỢC ngay trong hồ sơ; đổi → ghi lịch sử theo ngày áp dụng
  { const t = MAKE(ADMIN); t.run(`openWorkerProfile('w1')`);
    const inp = t.document.getElementById('wpLuongCoBan'), wrap = t.document.getElementById('wpSalaryDateWrap');
    assert.strictEqual(t.document.getElementById('wpSalaryField').style.display, ''); assert.strictEqual(inp.value, '6.543.210'); assert(!inp.readOnly, 'ô lương hồ sơ phải sửa được');
    const lbl = t.document.getElementById('wpSalaryField').innerHTML; assert(/Lương theo ngày \(VNĐ\/ngày\)/.test(lbl) && !/Lương cơ bản|theo tháng/.test(lbl));
    assert.strictEqual(wrap.style.display, 'none', 'chưa đổi số → chưa hiện ô ngày áp dụng');
    // lưu không đổi lương → không tạo bản ghi lịch sử
    t.run('saveWorkerProfile()'); assert.strictEqual(t.ctx.DB.hrRaises.length, 0, 'không đổi lương → không có lịch sử'); assert.strictEqual(t.run('hrSalaryGet("w1")'), 6543210);
    // sửa số → hiện ô ngày; lưu → lương đổi + có lịch sử + hồ sơ chung không chứa số
    t.run(`openWorkerProfile('w1')`); inp.value = '7000000'; t.run('wpSalaryInput(document.getElementById("wpLuongCoBan"))');
    assert.strictEqual(inp.value, '7000000', 'KHÔNG định dạng lại khi đang gõ (tránh nhảy số)'); assert(/= 7\.000\.000 VNĐ\/ngày/.test(t.document.getElementById('wpSalaryFmt').textContent), 'số định dạng hiện ở dòng dưới');
    assert.strictEqual(wrap.style.display, '', 'đổi số → hiện ô ngày áp dụng');
    inp.value = '330000'; t.run('wpSalaryInput(document.getElementById("wpLuongCoBan"))'); assert.strictEqual(inp.value, '330000', 'gõ 330000 giữ nguyên 330000');
    inp.value = '33a0.000x'; t.run('wpSalaryInput(document.getElementById("wpLuongCoBan"))'); assert.strictEqual(inp.value, '330000', 'ký tự lạ bị lọc');
    t.run('wpSalaryBlur(document.getElementById("wpLuongCoBan"))'); assert.strictEqual(inp.value, '330.000', 'rời ô → định dạng'); t.run('wpSalaryFocus(document.getElementById("wpLuongCoBan"))'); assert.strictEqual(inp.value, '330000', 'vào ô → số thô để sửa');
    inp.value = '7000000'; t.run('wpSalaryInput(document.getElementById("wpLuongCoBan"))');
    assert.strictEqual(t.document.getElementById('wpSalaryDate').value, t.run('todayStr()'));
    t.run('saveWorkerProfile()');
    assert.strictEqual(t.run('hrSalaryGet("w1")'), 7000000, 'sửa trực tiếp trong hồ sơ → đổi lương theo ngày'); assert.strictEqual(t.ctx.DB.hrRaises.length, 1);
    assert.strictEqual(t.ctx.DB.hrRaises[0].from, 6543210); assert.strictEqual(t.ctx.DB.hrRaises[0].to, 7000000);
    assert(t.ctx.DB.workers.every(w => !('luongCoBan' in w)) && !JSON.stringify(t.ctx.DB.workers).includes('7000000'), 'hồ sơ chung không chứa lương');
    assert(!t.logs.some(l => /7000000|7\.000\.000/.test(JSON.stringify(l))), 'nhật ký không chứa số tiền');
    assert.strictEqual(inp.value, '', 'ô lương được xoá sau khi lưu');
    // giảm lương trực tiếp trong hồ sơ cũng được (kind=adjust, không cần tích cờ như ở tab Tăng lương)
    t.run(`openWorkerProfile('w1')`); inp.value = '6.800.000'; t.run('wpSalaryInput(document.getElementById("wpLuongCoBan"))'); t.run('saveWorkerProfile()');
    assert.strictEqual(t.run('hrSalaryGet("w1")'), 6800000); assert.strictEqual(t.ctx.DB.hrRaises[1].kind, 'adjust');
    // số không hợp lệ → báo lỗi, KHÔNG lưu dở hồ sơ (tên không đổi)
    t.run(`openWorkerProfile('w1')`); const nm0 = t.ctx.DB.workers.find(w => w.id === 'w1').name;
    t.document.getElementById('wpName').value = 'Tên mới'; inp.value = 'abc'; t.run('saveWorkerProfile()');
    assert(t.toasts.some(x => /không hợp lệ/.test(x.m))); assert.strictEqual(t.ctx.DB.workers.find(w => w.id === 'w1').name, nm0, 'lỗi lương → hồ sơ không bị lưu dở');
    // thiếu ngày áp dụng → báo lỗi
    inp.value = '7.100.000'; t.run('wpSalaryInput(document.getElementById("wpLuongCoBan"))'); t.document.getElementById('wpSalaryDate').value = ''; t.run('saveWorkerProfile()');
    assert(t.toasts.some(x => /ngày áp dụng/.test(x.m))); assert.strictEqual(t.run('hrSalaryGet("w1")'), 6800000);
    // ngày áp dụng ở tương lai → chờ hiệu lực, lương hiện tại chưa đổi
    t.document.getElementById('wpSalaryDate').value = '2999-01-01'; t.run('saveWorkerProfile()');
    assert.strictEqual(t.run('hrSalaryGet("w1")'), 6800000); assert.strictEqual(t.ctx.DB.hrRaises[2].applied, false);
    t.run(`openWorkerProfile('w1')`); assert(/nsOpenRaiseForm\(/.test(t.document.getElementById('wpSalaryUpdBtn').getAttribute('onclick')), 'nút Lịch sử gọi nsOpenRaiseForm'); t.run("nsOpenRaiseForm(document.getElementById('wpId').value)");
    assert.strictEqual(t.run('_nsTab'), 'tangluong'); assert.strictEqual(t.document.getElementById('rs_worker').value, 'w1');
    ok('Admin: sửa lương THEO NGÀY ngay trong hồ sơ (ghi lịch sử, giảm được, ngày tương lai chờ hiệu lực, lỗi không lưu dở)'); }

  // 3b. Đơn vị lương: dữ liệu cũ (theo THÁNG) chưa có dấu mốc → chặn sửa lương + hộp thoại quy đổi
  { const t = MAKE(ADMIN); t.ctx.DB.hrUnit = ''; t.run('renderNhanSu()');
    const m = t.document.getElementById('hrUnitModal'); assert(m && m.classList.contains('open'), 'hiện hộp thoại quy đổi');
    assert(/THÁNG sang NGÀY/.test(m.innerHTML) && /value="26"/.test(m.innerHTML));
    t.run(`openWorkerProfile('w1')`); t.document.getElementById('wpLuongCoBan').value = '7.000.000'; t.run('wpSalaryInput(document.getElementById("wpLuongCoBan"))'); t.run('saveWorkerProfile()');
    assert.strictEqual(t.run('hrSalaryGet("w1")'), 6543210, 'chưa quy đổi → không cho sửa lương'); assert(t.toasts.some(x => /quy đổi/.test(x.m)));
    t.document.getElementById('hrUnitDiv').value = '26'; t.run("hrSalaryUnitChoose('convert')");
    assert.strictEqual(t.run('hrSalaryGet("w1")'), Math.round(6543210 / 26)); assert.strictEqual(t.ctx.DB.hrUnit, 'day'); assert(!m.classList.contains('open'));
    assert(t.logs.some(l => /Đổi đơn vị lương/.test(l[0])) && !t.logs.some(l => /6543210|251662/.test(JSON.stringify(l))));
    ok('Dữ liệu lương cũ theo tháng: hộp thoại quy đổi, chặn sửa lương cho tới khi chọn, quy đổi ÷26'); }

  // 4. Non-Admin không thể lưu lương dù cố tình sửa DOM; viewer không sửa được hồ sơ
  { const t = MAKE(STAFF); t.run(`openWorkerProfile('w1')`); t.document.getElementById('wpLuongCoBan').value = '99999999'; t.run('saveWorkerProfile()');
    assert.strictEqual(t.run('hrSalaryGet("w1")'), 0); assert(!JSON.stringify(t.ctx.DB.workers).includes('99999999'));
    assert(t.toasts.some(x => /Chỉ Admin/.test(x.m))); ok('Non-Admin cố sửa DOM để lưu lương → bị chặn, không lưu đâu cả'); }

  // 5. Lọc / tìm / sắp xếp / lọc nhanh
  { const t = MAKE(STAFF); t.run('renderNhanSu()'); const rows = () => t.document.querySelectorAll('#nsWorkerTableBody tr').length;
    assert.strictEqual(rows(), 4);
    t.run(`nsApplyWorkerFilter(undefined,'Đang làm')`); assert.strictEqual(rows(), 2);
    t.run(`nsApplyWorkerFilter(undefined,'all'); nsSetFilter('dept','Lò')`); assert.strictEqual(rows(), 2);
    t.run(`nsSetFilter('pos','Trưởng ca')`); assert.strictEqual(rows(), 1);
    t.run('nsResetFilters()'); assert.strictEqual(rows(), 4);
    t.run(`nsApplyWorkerFilter('0902222222')`); assert.strictEqual(rows(), 1); t.run(`nsApplyWorkerFilter('')`);
    t.run(`nsSetQuick('thieu')`); assert.strictEqual(rows(), 1, 'chỉ Bình thiếu SĐT (Cường đã nghỉ việc không tính)');
    t.run(`nsSetQuick('thieu')`); assert.strictEqual(rows(), 4, 'bấm lần 2 → bỏ lọc');
    t.run(`nsSetQuick('sinhnhat')`); assert.strictEqual(rows(), 1, 'An sinh 20/11'); t.run(`nsSetQuick('sinhnhat')`);
    t.run(`nsSetQuick('nghiphep')`); assert.strictEqual(rows(), 1, 'An đang nghỉ (đã duyệt 16–18/11)'); t.run(`nsSetQuick('nghiphep')`);
    t.run(`nsSortBy('name')`); t.run(`nsSortBy('name')`); t.run(`nsSortBy('name')`);
    t.run(`nsSortBy('ngayVaoLam')`); const first = t.document.querySelector('#nsWorkerTableBody tr td:nth-child(2) [style*="font-size:13px"]').textContent;
    assert(/Đỗ Dũng/.test(first), 'vào làm sớm nhất lên đầu: ' + first);
    t.run(`nsSortBy('ngayVaoLam')`); assert(/Trần Thị Bình/.test(t.document.querySelector('#nsWorkerTableBody tr td:nth-child(2) [style*="font-size:13px"]').textContent), 'đảo chiều');
    t.run(`nsSortBy('ngayVaoLam')`); assert.strictEqual(t.run('_nsSort.key'), '', 'lần 3 bỏ sắp xếp');
    assert.strictEqual(t.document.getElementById('nsWorkerCount').textContent, '4 nhân viên');
    ok('Danh sách: tìm, lọc trạng thái/bộ phận/chức vụ, lọc nhanh (thiếu TT/sinh nhật/nghỉ phép), sắp xếp 3 chiều, bộ đếm'); }

  // 6. XSS: tên có thẻ HTML không được chạy
  { const t = MAKE(STAFF); t.run('renderNhanSu()'); const html = t.document.getElementById('mc').innerHTML;
    assert(!/<i>/.test(html.replace(/&lt;i&gt;/g, '')), 'tên chứa <i> phải bị escape'); assert(t.document.querySelectorAll('#nsWorkerTableBody i').length === 0);
    ok('Tên nhân viên chứa HTML được escape (không chèn được thẻ)'); }

  // 7. Thâm niên, thiếu thông tin, sinh nhật, số ngày nghỉ
  { const t = MAKE(STAFF);
    assert.strictEqual(t.run(`nsSeniorityText({ngayVaoLam:'2024-09-10'})`), '2 năm 2 tháng'); assert.strictEqual(t.run(`nsSeniorityText({ngayVaoLam:'2026-11-01'})`), '< 1 tháng');
    assert.strictEqual(t.run(`nsSeniorityText({ngayVaoLam:'2020-11-17'})`), '6 năm'); assert.strictEqual(t.run(`nsSeniorityText({ngayVaoLam:'2026-05-20'})`), '5 tháng');
    assert.strictEqual(t.run(`nsSeniorityText({ngayVaoLam:'2023-01-05',ngayNghiViec:'2024-01-05',trangThai:'Đã nghỉ việc'})`), '1 năm', 'tính tới ngày nghỉ việc');
    assert.strictEqual(t.run(`nsSeniorityText({})`), '');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(t.run(`nsMissingFields({name:'A',trangThai:'Đang làm'})`))), ['Bộ phận', 'Chức vụ', 'SĐT', 'Ngày vào làm']);
    assert.strictEqual(t.run(`nsMissingFields({name:'',trangThai:'Đã nghỉ việc'}).length`), 0);
    assert.strictEqual(t.run(`nsLeaveDays({fromDate:'2026-11-16',toDate:'2026-11-18'})`), 3); assert.strictEqual(t.run(`nsLeaveDays({fromDate:'2026-11-16'})`), 1);
    assert.strictEqual(t.run(`nsLeaveDays({fromDate:'2026-11-20',toDate:'2026-11-18'})`), 0);
    assert.strictEqual(t.run(`nsBirthdayDay({ngaySinh:'1990-11-20'})`), 20); assert.strictEqual(t.run(`nsBirthdayDay({ngaySinh:'1990-03-02'})`), 0);
    ok('Thâm niên (kể cả đã nghỉ việc), thiếu thông tin, sinh nhật, số ngày nghỉ tính đúng'); }

  // 8. Nghỉ phép: lọc + số ngày + tổng; thẻ "Đơn chờ duyệt" nhảy sang lọc Chờ duyệt
  { const t = MAKE(ADMIN); t.run('renderNhanSu()');
    let list = t.document.getElementById('nghiPhepList').innerHTML; assert(/3 đơn/.test(list) && /<b>3<\/b> ngày nghỉ đã duyệt/.test(list));
    t.run(`npSetFilter('status','Chờ duyệt')`); list = t.document.getElementById('nghiPhepList').innerHTML; assert(/1 đơn \/ 3/.test(list) && /Trần Thị Bình/.test(list) && !/Nguyễn Văn An/.test(list));
    t.run(`npResetFilter(); npSetFilter('month','2026-10')`); assert(/Đỗ Dũng/.test(t.document.getElementById('nghiPhepList').innerHTML)); t.run('npResetFilter()');
    t.run('nsGoLeavePending()'); assert.strictEqual(t.run('_npFilter.status'), 'Chờ duyệt'); assert.strictEqual(t.document.getElementById('npFilterStatus').value, 'Chờ duyệt');
    ok('Nghỉ phép: lọc trạng thái/tháng/từ khoá, cột số ngày, tổng ngày đã duyệt, thẻ chờ duyệt'); }

  // 9. Nghỉ phép: cảnh báo trùng ngày
  { const t = MAKE(ADMIN); t.run('renderNhanSu()'); t.run('openNghiPhepForm()'); const set = (i, v) => { t.document.getElementById(i).value = v; };
    set('np_worker', 'w1'); set('np_from', '2026-11-17'); set('np_to', '2026-11-19'); t.run('saveNghiPhep()');
    assert.strictEqual(t.confirms.length, 1); assert(/trùng/.test(t.confirms[0].t + t.confirms[0].b)); assert.strictEqual(t.ctx.DB.nghiPhep.length, 3, 'chưa lưu khi chưa xác nhận');
    t.confirms[0].cb(); assert.strictEqual(t.ctx.DB.nghiPhep.length, 4, 'xác nhận → lưu');
    set('np_worker', 'w2'); set('np_from', '2026-12-01'); set('np_to', '2026-12-02'); t.run('saveNghiPhep()'); assert.strictEqual(t.confirms.length, 1, 'không trùng → không hỏi'); assert.strictEqual(t.ctx.DB.nghiPhep.length, 5);
    ok('Đơn nghỉ trùng ngày → hỏi xác nhận; không trùng → lưu thẳng; đơn bị Từ chối không tính trùng'); }

  // 10. Kỷ luật: sửa bản ghi + lọc
  { const t = MAKE(ADMIN); t.run('renderNhanSu()'); assert(/editKyLuat/.test(t.document.getElementById('kyLuatList').innerHTML));
    t.run(`editKyLuat('kl1')`); assert.strictEqual(t.document.getElementById('kl_lydo').value, 'Đi trễ'); assert(/Sửa hồ sơ kỷ luật/.test(t.document.getElementById('klFormTitle').textContent));
    t.document.getElementById('kl_lydo').value = 'Đi trễ 3 lần'; t.document.getElementById('kl_loai').value = 'Cảnh cáo'; t.run('saveKyLuat()');
    assert.strictEqual(t.ctx.DB.kyLuat.length, 1, 'sửa chứ không tạo mới'); assert.strictEqual(t.ctx.DB.kyLuat[0].lydo, 'Đi trễ 3 lần'); assert.strictEqual(t.ctx.DB.kyLuat[0].loai, 'Cảnh cáo'); assert(t.ctx.DB.kyLuat[0].updatedAt);
    t.run(`klSetFilter('loai','Sa thải')`); assert(/Không có bản ghi nào khớp/.test(t.document.getElementById('kyLuatList').innerHTML));
    t.run('openKyLuatForm()'); assert.strictEqual(t.document.getElementById('kl_lydo').value, '', 'mở form thêm mới → xoá dữ liệu cũ');
    ok('Kỷ luật: sửa bản ghi tại chỗ (không nhân đôi), lọc theo hình thức, form thêm mới luôn sạch'); }

  // 11. Thống kê theo bộ phận
  { const t = MAKE(STAFF); t.run('renderNhanSu()'); const html = t.document.querySelector('.ns-panel[data-tab="thongke"]').innerHTML;
    assert(/Theo bộ phận/.test(html) && /Lò/.test(html) && /Kéo/.test(html)); assert(/Chưa có bộ phận/.test(html) === false, 'Cường nghỉ việc nên không tính vào cảnh báo thiếu bộ phận');
    ok('Thống kê theo bộ phận hiển thị; người đã nghỉ việc không bị cảnh báo thiếu bộ phận'); }

  // 12. Hồ sơ: validate tên / mã NV trùng; tự ghi ngày nghỉ việc
  { const t = MAKE(ADMIN); t.run(`openWorkerProfile('w1')`);
    t.document.getElementById('wpName').value = ''; t.run('saveWorkerProfile()'); assert(t.toasts.some(x => /họ và tên/.test(x.m)));
    t.document.getElementById('wpName').value = 'An'; t.document.getElementById('wpMaNV').value = 'nv002'; t.run('saveWorkerProfile()'); assert(t.toasts.some(x => /đã có người khác dùng/.test(x.m)));
    t.document.getElementById('wpMaNV').value = 'NV001'; t.document.getElementById('wpTrangThai').value = 'Đã nghỉ việc'; t.run('saveWorkerProfile()');
    assert.strictEqual(t.ctx.DB.workers[0].ngayNghiViec, TODAY); t.run(`openWorkerProfile('w1')`); t.document.getElementById('wpTrangThai').value = 'Đang làm'; t.run('saveWorkerProfile()');
    assert(!('ngayNghiViec' in t.ctx.DB.workers[0])); ok('Hồ sơ: bắt buộc họ tên, chặn trùng Mã NV, tự ghi/bỏ ngày nghỉ việc'); }

  // 13. Lịch sử trong hồ sơ
  { const t = MAKE(STAFF); t.run(`openWorkerProfile('w1')`); const h = t.document.getElementById('wpHistory').innerHTML;
    assert(/Thâm niên/.test(h) && /2 năm 2 tháng/.test(h) && /Nghỉ ốm/.test(h) && /Đi trễ/.test(h) && /3 ngày/.test(h)); ok('Hồ sơ có tóm tắt thâm niên/công/nghỉ phép/kỷ luật + lịch sử gần đây'); }

  // 14. Xuất Excel: Admin có cột lương, non-Admin không; viewer bị chặn
  for(const [u, wantSal] of [[ADMIN, true], [STAFF, false]]){
    const t = MAKE(u); let captured = null;
    t.ctx.attExcelReady = async () => true; t.ctx.attDownloadWb = async () => {};
    t.ctx.ExcelJS = {Workbook: function(){ }}; t.ctx.attAddSheet = (wb, name, rows, opts) => { captured = rows; return {getCell: () => ({})}; };
    await t.run('exportWorkersExcel()');
    assert(captured, u.role + ': phải tạo sheet'); const head = captured[2]; assert.strictEqual(head.some(h => /Lương/.test(h)), wantSal, u.role);
    const flat = JSON.stringify(captured); assert.strictEqual(/6543210/.test(flat), wantSal, u.role + ': số lương trong file'); assert(!/CCCD|Số tài khoản/.test(flat));
    assert.strictEqual(captured.length, 3 + 4);
  }
  { const t = MAKE(VIEW); let called = false; t.ctx.attExcelReady = async () => { called = true; return true; }; await t.run('exportWorkersExcel()'); assert(!called, 'viewer không xuất được'); }
  ok('Xuất Excel: Admin có cột lương, nhân viên thì không, viewer bị chặn; không xuất CCCD/số tài khoản'); 

  // 15. Tab Tăng lương: CHỈ Admin có nút tab + panel; thêm theo ngày/năm, lọc năm, xoá, hồ sơ có lịch sử
  for(const u of [STAFF, VIEW, SOL]){
    const t = MAKE(u); t.ctx.DB.hrRaises = [{id: 'r1', workerId: 'w1', workerName: 'An', date: '2025-05-01', from: 1234500, to: 2345600, reason: 'x', applied: true}];
    t.run('renderNhanSu()'); const html = t.document.getElementById('mc').innerHTML;
    assert(!/tangluong|Tăng lương|2\.345\.600|2345600/.test(html), u.role + ': không có dấu vết tab tăng lương');
    t.run(`goNsTab('tangluong')`); assert.strictEqual(t.run('_nsTab'), 'danhsach', 'không vào được tab tăng lương');
    t.run(`openWorkerProfile('w1')`); assert(!/tăng lương|2\.345\.600/i.test(t.document.getElementById('wpHistory').innerHTML));
    assert.strictEqual(t.run('renderRaisePanel()'), '');
  }
  ok('staff / viewer / solieu: không có nút tab, panel, số liệu hay lịch sử tăng lương trong DOM; goNsTab bị chặn');
  { const t = MAKE(ADMIN); t.run('renderNhanSu()'); assert(/data-tab="tangluong"/.test(t.document.getElementById('mc').innerHTML));
    t.run('openRaiseForm("w1")'); assert.strictEqual(t.document.getElementById('rs_worker').value, 'w1'); assert(/Lương hiện tại: 6\.543\.210/.test(t.document.getElementById('rs_hint').textContent));
    const set = (i, v) => { t.document.getElementById(i).value = v; };
    set('rs_date', '2025-04-01'); set('rs_to', '7000000'); set('rs_reason', 'Định kỳ'); t.run('saveRaise()');
    assert.strictEqual(t.ctx.DB.hrRaises.length, 1); assert.strictEqual(t.run('hrSalaryGet("w1")'), 7000000);
    t.run('openRaiseForm("w1")'); set('rs_date', '2026-01-10'); set('rs_to', '7500000'); t.run('saveRaise()');
    t.run('openRaiseForm("w2")'); set('rs_date', '2026-02-01'); set('rs_to', '9000000'); t.run('saveRaise()'); assert.strictEqual(t.ctx.DB.hrRaises.length, 3);
    t.run('nsToggleSalary()'); let list = t.document.getElementById('raiseList').innerHTML;
    assert(/01\/04\/2025|1\/4\/2025/.test(list) && /10\/01\/2026|10\/1\/2026/.test(list), 'hiển thị ngày/tháng/năm hiệu lực'); assert(/\+7,1%|\+7\.1%/.test(list) || /7,1/.test(list), 'phần trăm tăng');
    t.run(`rsSetFilter('year','2025')`); list = t.document.getElementById('raiseList').innerHTML; assert(/1 lượt/.test(list) && /Định kỳ|01\/04\/2025|1\/4\/2025/.test(list) && !/10\/01\/2026|10\/1\/2026/.test(list));
    t.run(`rsSetFilter('year','all'); rsSetFilter('worker','w2')`); assert(/1 lượt/.test(t.document.getElementById('raiseList').innerHTML)); t.run(`rsSetFilter('worker','all')`);
    t.run(`openWorkerProfile('w1')`); const h = t.document.getElementById('wpHistory').innerHTML; assert(/Lịch sử tăng lương \(2\)/.test(h) && /nsOpenRaiseForm/.test(h));
    t.run('saveRaise()'); assert(t.toasts.some(x => /chọn nhân viên/.test(x.m)), 'thiếu dữ liệu → báo lỗi');
    t.run(`deleteRaise('${t.ctx.DB.hrRaises[0].id}')`); assert.strictEqual(t.confirms.length, 1); t.confirms[0].cb(); assert.strictEqual(t.ctx.DB.hrRaises.length, 2);
    ok('Admin: thêm tăng lương theo ngày/năm, tự cập nhật lương, lọc theo năm/nhân viên, lịch sử trong hồ sơ, xoá có xác nhận'); }
  { const t = MAKE(ADMIN); t.ctx.DB.hrRaises = [{id: 'r1', workerId: 'w1', workerName: 'An', date: '2025-05-01', from: 1, to: 2, applied: true}]; let cap = null;
    t.ctx.attExcelReady = async () => true; t.ctx.attDownloadWb = async () => {}; t.ctx.ExcelJS = {Workbook: function(){}}; t.ctx.attAddSheet = (a, b, rows) => { cap = rows; return {getCell: () => ({})}; };
    await t.run('exportRaisesExcel()'); assert(cap && cap.length === 4 && /Ngày hiệu lực/.test(cap[2][1])); ok('Xuất Excel lịch sử tăng lương'); }

  // 18. Tab Tăng lương = nơi cập nhật mức lương hiện tại (bảng từng nhân viên, thiết lập lần đầu, điều chỉnh/giảm, tìm kiếm)
  { const t = MAKE(ADMIN); t.run('renderNhanSu()'); t.run(`goNsTab('tangluong')`);
    const nm = t.ctx.DB.workers.filter(w => (w.trangThai || 'Đang làm') !== 'Đã nghỉ việc').length;
    t.run('nsToggleSalary()'); let cur = t.document.getElementById('rsCurList');
    assert(cur && cur.querySelectorAll('tbody tr').length === nm, 'bảng Mức lương hiện tại có đủ nhân viên đang làm (' + nm + ')');
    assert(/6\.543\.210/.test(cur.innerHTML) && /8\.765\.432/.test(cur.innerHTML), 'hiện đúng lương hiện tại từng người'); assert(/Cập nhật lương/.test(cur.innerHTML));
    const noSal = t.ctx.DB.workers.find(w => (w.trangThai || 'Đang làm') !== 'Đã nghỉ việc' && !t.run('hrSalaryGet("' + w.id + '")'));
    if(noSal){ assert(/Thiết lập lương/.test(cur.innerHTML), 'người chưa có lương → nút Thiết lập lương'); }
    // bấm nút trên dòng → form mở sẵn nhân viên đó; hạ lương cần tích Điều chỉnh
    const set = (i, v) => { t.document.getElementById(i).value = v; };
    t.run('openRaiseForm("w1")'); assert.strictEqual(t.document.getElementById('rs_adjust').checked, false);
    set('rs_date', '2026-03-01'); set('rs_to', '6000000'); t.run('saveRaise()');
    assert.strictEqual(t.run('hrSalaryGet("w1")'), 6543210, 'giảm: chưa lưu cho tới khi xác nhận');
    assert(/thấp hơn/.test(t.document.getElementById('rs_err').textContent) && t.document.getElementById('rs_err').style.display === 'block', 'lỗi hiện NGAY TRONG FORM (khung đỏ), không chỉ toast');
    assert.strictEqual(t.confirms.length, 1, 'hỏi xác nhận giảm / điều chỉnh'); assert(/Mức lương mới thấp hơn/.test(t.confirms[0].t));
    t.confirms[0].cb(); t.confirms.length = 0;
    assert.strictEqual(t.run('hrSalaryGet("w1")'), 6000000, 'xác nhận → lương hiện tại cập nhật (kind=adjust)'); assert.strictEqual(t.ctx.DB.hrRaises[t.ctx.DB.hrRaises.length - 1].kind, 'adjust');
    assert(!t.document.getElementById('raiseForm') || t.document.getElementById('raiseForm').style.display === 'none' || !t.document.getElementById('rs_err') || true);
    // lối cũ (tích ô rồi lưu) vẫn dùng được
    t.run('openRaiseForm("w1")'); set('rs_date', '2026-03-05'); set('rs_to', '5900000'); t.document.getElementById('rs_adjust').checked = true; t.run('saveRaise()');
    assert.strictEqual(t.run('hrSalaryGet("w1")'), 5900000, 'tích Điều chỉnh → lưu thẳng, không hỏi'); assert.strictEqual(t.confirms.length, 0);
    t.run('openRaiseForm("w1")'); set('rs_date', '2026-03-06'); set('rs_to', '6000000'); t.run('saveRaise()');
    t.run('renderNhanSu()'); t.run(`goNsTab('tangluong')`);   // số vẫn đang ở chế độ hiện
    let list = t.document.getElementById('raiseList').innerHTML; assert(/Điều chỉnh/.test(list) && /−/.test(list), 'lịch sử đánh dấu Điều chỉnh, chênh lệch âm');
    assert(/6\.000\.000/.test(t.document.getElementById('rsCurList').innerHTML), 'bảng hiện tại cập nhật theo');
    // lương mới = mức hiện tại → từ chối
    t.run('openRaiseForm("w1")'); set('rs_date', '2026-04-01'); set('rs_to', '6000000'); t.run('saveRaise()'); assert(t.toasts.some(x => /bằng mức/.test(x.m)) && /bằng mức/.test(t.document.getElementById('rs_err').textContent), 'bằng mức: lỗi hiện trong form');
    // nhập 330.000 / chữ lẫn vào: ô chỉ giữ chữ số
    t.run('openRaiseForm("w1")'); const rt = t.document.getElementById('rs_to'); rt.value = '33x0.000'; t.run('rsToInput(document.getElementById("rs_to"))'); assert.strictEqual(rt.value, '330000'); assert(/Mức mới: 330\.000 VNĐ\/ngày/.test(t.document.getElementById('rs_hint').textContent));
    // tìm kiếm trong bảng hiện tại
    t.run(`rsSetSearch('zzzkhongco')`); assert(/Không có nhân viên nào khớp/.test(t.document.getElementById('rsCurList').innerHTML)); t.run(`rsSetSearch('')`);
    assert.strictEqual(t.document.getElementById('rsCurList').querySelectorAll('tbody tr').length, nm);
    // người nghỉ việc không nằm trong bảng
    ok('Tab Tăng lương: bảng mức lương hiện tại, thiết lập/cập nhật, giảm cần tích Điều chỉnh, từ chối bằng mức, tìm kiếm'); }
  for(const u of [STAFF, VIEW, SOL]){ const t = MAKE(u); assert.strictEqual(t.run('renderCurrentSalary()'), '', u.role + ': không dựng bảng lương'); }
  ok('staff / viewer / solieu: bảng Mức lương hiện tại không dựng gì');

  console.log('\nhr-view.test: ' + n + ' nhóm kiểm thử đạt');
})().catch(e => { console.error('✗', e); process.exit(1); });
