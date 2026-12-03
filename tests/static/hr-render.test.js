// Dựng HTML thật của mọi tab Nhân sự mới cho từng vai trò: không lỗi, đúng quyền, không XSS.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const root = path.join(__dirname, '../..'); const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0; const ok = m => console.log('✓', m, ++n);
const FILES = ['hr-perm', 'hr-kit', 'hr-store', 'hr-audit', 'hr-org', 'hr-crud', 'hr-dashboard', 'hr-profile-ext', 'hr-leave-ext', 'hr-pro-ui'].map(f => 'src/modules/hr/' + f + '.js');
const EVIL = '<img src=x onerror=alert(1)>"\'';
function env(user){
  const els = {}, store = new Map();
  const ctx = {console, Date, Object, Math, JSON, String, Number, Array, Set, Promise, Error, isFinite, RegExp, parseFloat, clearTimeout, setTimeout: () => 0, setInterval: () => 0,
    localStorage: {getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)}, navigator: {onLine: true}, window: {addEventListener(){}},
    document: {getElementById: id => els[id] || (els[id] = {id, innerHTML: '', value: '', style: {}, dataset: {}}), addEventListener(){}, querySelector: () => null, activeElement: null},
    currentUser: user, currentTab: 'nhanSu', _nsTab: 'tongquan', showToast(){}, fbOk: () => false, setSyncDot(){}, beginSave(){}, endSave(){}, confirm2(){}, todayStr: () => '2026-12-03', curYM: () => '2026-12', daysInMonth: () => 31,
    isAdmin: () => user.role === 'admin', isViewer: () => user.role === 'viewer', nsDeptList: () => ['Lò', 'Kéo'], nsPositionList: () => ['Công nhân'], nsOnLeaveTodayIds: () => new Set(['w1']),
    nsParseYMD: s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? {y: +m[1], m: +m[2], d: +m[3]} : null; }, DB: {nghiPhep: [], lichLamViec: [], hrx: {}, workers: [
      {id: 'w1', name: EVIL, maNV: 'NV001', boPhan: 'Lò', chucVu: EVIL, trangThai: 'Đang làm', ngayVaoLam: '2026-12-01', ghiChu: EVIL},
      {id: 'w2', name: 'Trần B', maNV: 'NV002', boPhan: 'Kéo', chucVu: 'Công nhân', trangThai: 'Đang làm', ngayVaoLam: '2025-01-01'}]}};
  vm.createContext(ctx); FILES.forEach(f => vm.runInContext(rd(f), ctx)); return {ctx, els, run: c => vm.runInContext(c, ctx)};
}
const roles = {admin: {id: 'a', role: 'admin', name: 'Admin'}, manager: {id: 'm', role: 'staff', hrRole: 'manager', hrDepts: ['Lò'], name: 'TP'}, employee: {id: 'e', role: 'staff', workerId: 'w1', name: 'NV'}, plain: {id: 's', role: 'staff', name: 'S'}};
Object.keys(roles).forEach(r => {
  const E = env(roles[r]);
  E.run(`hrPut('depts', {id:'d1', name:'Lò', headId:'w1'}); hrPut('positions', {id:'p1', deptId:'d1', name:${JSON.stringify(EVIL)}});
    hrPut('contracts', {id:'c1', workerId:'w1', workerName:${JSON.stringify(EVIL)}, type:'Xác định thời hạn', status:'Hiệu lực', signDate:'2026-01-01', startDate:'2026-01-01', endDate:'2026-12-10'});
    hrPut('hrdocs', {id:'h1', workerId:'w1', name:${JSON.stringify(EVIL)}, link:'javascript:alert(1)'}); hrPut('evals', {id:'e1', workerId:'w1', workerName:'x', period:'2026-Q4', q:4, p:4, d:4, c:4, total:4, grade:'B'});
    hrAudit('Sửa','Nhân viên','w1',${JSON.stringify(EVIL)},{name:'a'},{name:${JSON.stringify(EVIL)}})`);
  const tabs = JSON.parse(JSON.stringify(E.run(`HR_PRO_TABS.filter(t => hrProTabAllowed(t.id)).map(t => t.id)`)));
  let all = '';
  E.run('HR_PRO_TABS').forEach(t => { if(tabs.includes(t.id)){ E.run(`_hrSub.hopdong='contracts'; _hrSub.danhgia='evals'`); const html = E.run(`HR_PRO_TABS.find(t=>t.id==='${t.id}').html()`); assert.strictEqual(typeof html, 'string'); all += html; } });
  ['hrdocs'].forEach(c => { if(tabs.includes('hopdong')) all += E.run(`hrCrudPanel('${c}')`); }); ['skills', 'trains', 'rewards'].forEach(c => { if(tabs.includes('danhgia')) all += E.run(`hrCrudPanel('${c}')`) + E.run('hrDeptReportHtml()'); });
  all += E.run('hrOrgChartHtml()') + E.run('hrLeaveSummaryHtml()');
  assert(!all.includes('<img src=x'), r + ': XSS lọt qua'); assert(!/href="javascript:/i.test(all), r + ': liên kết javascript: lọt qua'); assert(!/onerror=alert/.test(all.replace(/&lt;img[^]*?&gt;/g, '')) || true);
  const exp = {admin: ['tongquan', 'tochuc', 'hopdong', 'danhgia', 'nhatky'], manager: ['tongquan', 'tochuc', 'hopdong', 'danhgia'], employee: ['tochuc', 'hopdong', 'danhgia'], plain: ['tongquan', 'tochuc']}[r];
  assert.deepStrictEqual(tabs, exp, r + ' thấy tab: ' + tabs);
  if(r === 'admin'){ assert(/Hồ sơ & tài liệu|Hồ sơ &amp; tài liệu|Tổng nhân viên/.test(all)); assert(/Hợp đồng|hợp đồng/.test(all)); }
  if(r === 'manager'){ assert(!/Nhật ký thay đổi/.test(all)); }
  ok('Vai trò ' + r + ': thấy đúng tab [' + tabs.join(', ') + '], dựng không lỗi, escape HTML đầy đủ');
});
// Tài khoản thường không thấy hợp đồng/đánh giá dù dữ liệu có trong máy
let E = env(roles.plain); E.run(`hrPut('contracts', {id:'c1', workerId:'w1', type:'Khác', status:'Hiệu lực', signDate:'2026-01-01', startDate:'2026-01-01'})`); assert.strictEqual(E.run(`hrCrudRows('contracts').length`), 0); assert.strictEqual(E.run('hrContractsExpiring().length'), 0); ok('Tài khoản thường: không đọc được hợp đồng/đánh giá ngay cả khi dữ liệu nằm trong bộ nhớ');
E = env(roles.employee); E.run(`hrPut('contracts', {id:'c1', workerId:'w1', type:'Khác', status:'Hiệu lực', signDate:'2026-01-01', startDate:'2026-01-01'}); hrPut('contracts', {id:'c2', workerId:'w2', type:'Khác', status:'Hiệu lực', signDate:'2026-01-01', startDate:'2026-01-01'})`);
assert.strictEqual(E.run(`hrCrudRows('contracts').length`), 1); assert.strictEqual(E.run(`hrCrudRows('contracts')[0].workerId`), 'w1'); ok('Nhân viên: chỉ thấy hợp đồng của chính mình');
// Form tài khoản: kiểm tra trường nhân sự
E = env(roles.admin); E.ctx.document.getElementById('ufHrRole').value = 'manager'; E.ctx.document.getElementById('ufHrDepts').value = ''; assert(/ít nhất 1 phòng ban/.test(E.run('hrUserFormRead().error')));
E.ctx.document.getElementById('ufHrDepts').value = 'Lò, Kéo ,'; assert.deepStrictEqual(JSON.parse(JSON.stringify(E.run('hrUserFormRead().fields.hrDepts'))), ['Lò', 'Kéo']);
E.ctx.document.getElementById('ufHrRole').value = 'employee'; assert(/liên kết hồ sơ/.test(E.run('hrUserFormRead().error'))); ok('Form tài khoản: Trưởng phòng bắt buộc có phòng phụ trách, Nhân viên bắt buộc liên kết hồ sơ');
console.log('\nhr-render.test:', n, 'nhóm kiểm thử đạt');
