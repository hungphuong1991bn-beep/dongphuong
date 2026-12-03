// KIỂM THỬ kho dữ liệu nhân sự (hr-store.js + hr-perm.js) — mã THẬT, Firebase giả lập có ETag, 2 thiết bị, mất mạng.
// Chạy: node tests/static/hr-store.test.js
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const root = path.join(__dirname, '../..'); const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0; const ok = m => console.log('✓', m, ++n);

class Server{ constructor(){ this.d = {}; this.down = false; this.failNext = 0; this.writes = []; this.racer = null; }
  _g(p){ return p.split('/').filter(Boolean).reduce((o, k) => (o == null ? null : o[k]), this.d) ?? null; }
  _s(p, v){ const ks = p.split('/').filter(Boolean); let o = this.d; ks.slice(0, -1).forEach(k => { if(o[k] == null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; });
    if(v == null) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v)); }
  etag(p){ const v = this._g(p); return v == null ? 'null_etag' : 'e' + JSON.stringify(v).length + ':' + JSON.stringify(v).split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7); }
  gate(){ if(this.down) throw new TypeError('Failed to fetch'); if(this.failNext > 0){ this.failNext--; throw new Error('HTTP 500'); } } }

function device(server, user){
  const store = new Map(); const toasts = [];
  const ctx = { console, Date, Object, Math, JSON, parseInt, String, Number, Array, Set, Promise, Error, TypeError, isFinite, clearTimeout,
    localStorage: {getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)},
    navigator: {onLine: true}, window: {addEventListener(){}}, DB: {workers: []}, currentUser: user, showToast: (m, e) => toasts.push(m),
    fbOk: () => true, setSyncDot(){}, beginSave(){}, endSave(){},
    fbRead: async p => { server.gate(); return JSON.parse(JSON.stringify(server._g(p))); },
    fbReadETag: async p => { server.gate(); return {data: JSON.parse(JSON.stringify(server._g(p))), etag: server.etag(p)}; },
    fbWriteETag: async (p, data, etag, method) => { server.gate(); if(server.racer){ const r = server.racer; server.racer = null; r(); }
      if(server.etag(p) !== etag) return {ok: false, conflict: true}; server.writes.push((method || 'PUT') + ' ' + p); server._s(p, method === 'DELETE' ? null : data); return {ok: true}; },
  };
  ctx.setTimeout = () => 0; ctx.setInterval = () => 0; vm.createContext(ctx);
  ['src/modules/hr/hr-perm.js', 'src/modules/hr/hr-store.js'].forEach(f => vm.runInContext(rd(f), ctx));
  return {ctx, store, toasts, run: c => vm.runInContext(c, ctx)};
}
const ADMIN = {id: 'u1', name: 'Admin', role: 'admin'}, STAFF = {id: 'u2', name: 'NV', role: 'staff'};

(async () => {
  // 1) Mất mạng: thao tác vào hàng đợi bền; tải lại trang vẫn còn; có mạng thì gửi đúng 1 lần
  let S = new Server(), A = device(S, ADMIN);
  S.down = true;
  A.run(`hrPut('depts', {id:'d1', name:'Lò', headId:''})`);
  await A.run('hrStoreFlush()');
  assert.strictEqual(A.run('hrStorePending()'), 1); assert.strictEqual(S._g('/data/hrx/depts/d1'), null);
  ok('Mất mạng: bản ghi giữ trong hàng đợi, chưa lên máy chủ');
  const A2 = device(S, ADMIN); A2.store.set('sx_hrx_v1', A.store.get('sx_hrx_v1')); A2.store.set('sx_hrx_q_v1', A.store.get('sx_hrx_q_v1'));
  A2.run('hrsLoadLocal()'); assert.strictEqual(A2.run('hrStorePending()'), 1); assert.strictEqual(A2.run(`hrGet('depts','d1').name`), 'Lò');
  ok('Tải lại trang: dữ liệu + hàng đợi còn nguyên');
  S.down = false; await A2.run('hrStoreFlush()'); await A2.run('hrStoreFlush()');
  assert.strictEqual(A2.run('hrStorePending()'), 0); assert.strictEqual(S._g('/data/hrx/depts/d1').name, 'Lò'); assert.strictEqual(S.writes.length, 1);
  ok('Có mạng: gửi đúng 1 lần, gửi lại không tạo bản ghi trùng');

  // 2) Lỗi tạm thời 500 → retry thành công, vẫn 1 bản ghi
  S = new Server(); A = device(S, ADMIN); S.failNext = 1;
  A.run(`hrPut('positions', {id:'p1', name:'Tổ trưởng', deptId:'d1'})`); await A.run('hrStoreFlush()');
  assert.strictEqual(A.run('hrStorePending()'), 1); await A.run('hrStoreFlush()');
  assert.strictEqual(A.run('hrStorePending()'), 0); assert.strictEqual(Object.keys(S._g('/data/hrx/positions')).length, 1);
  ok('Lỗi 500 rồi thử lại: không mất, không nhân đôi');

  // 3) Hai thiết bị sửa cùng bản ghi → xung đột, không ghi đè âm thầm
  S = new Server(); const D1 = device(S, ADMIN), D2 = device(S, ADMIN);
  D1.run(`hrPut('depts', {id:'d1', name:'Lò', note:'v1'})`); await D1.run('hrStoreFlush()');
  D2.run(`hrStoreOnSnapshot({depts:{d1:${JSON.stringify(S._g('/data/hrx/depts/d1'))}}})`);
  D1.run(`hrPut('depts', Object.assign({}, hrGet('depts','d1'), {note:'D1 sửa'}))`); await D1.run('hrStoreFlush()');
  D2.run(`hrPut('depts', Object.assign({}, hrGet('depts','d1'), {note:'D2 sửa'}))`); await D2.run('hrStoreFlush()');
  assert.strictEqual(S._g('/data/hrx/depts/d1').note, 'D1 sửa');
  assert.strictEqual(D2.run('hrStoreConflicts().length'), 1); assert.strictEqual(D2.run(`hrGet('depts','d1').note`), 'D1 sửa');
  ok('Xung đột: giữ bản mới nhất của thiết bị kia, bản của D2 được cất lại');
  D2.run('hrConflictKeepMine(0)'); await D2.run('hrStoreFlush()');
  assert.strictEqual(S._g('/data/hrx/depts/d1').note, 'D2 sửa'); assert.strictEqual(S._g('/data/hrx/depts/d1').ver, 3);
  ok('Chọn "Giữ bản của tôi": ghi lại với ver mới');

  // 4) Ghi xen giữa lúc đọc và ghi (412) → đọc lại, phát hiện xung đột, không đè
  S = new Server(); const E1 = device(S, ADMIN), E2 = device(S, ADMIN);
  E1.run(`hrPut('depts', {id:'d2', name:'Kéo'})`); await E1.run('hrStoreFlush()');
  E2.run(`hrStoreOnSnapshot({depts:{d2:${JSON.stringify(S._g('/data/hrx/depts/d2'))}}})`);
  E2.run(`hrPut('depts', Object.assign({}, hrGet('depts','d2'), {name:'Kéo 2'}))`);
  S.racer = () => S._s('/data/hrx/depts/d2', Object.assign({}, S._g('/data/hrx/depts/d2'), {name:'Người khác', ver: 2}));
  await E2.run('hrStoreFlush()');
  assert.strictEqual(S._g('/data/hrx/depts/d2').name, 'Người khác'); assert.strictEqual(E2.run('hrStoreConflicts().length'), 1);
  ok('Ghi chen ngang (412): ghi nguyên tử bằng ETag, không đè dữ liệu mới');

  // 5) Xoá vs sửa
  S = new Server(); const F1 = device(S, ADMIN), F2 = device(S, ADMIN);
  F1.run(`hrPut('depts', {id:'d3', name:'Kho'})`); await F1.run('hrStoreFlush()');
  F2.run(`hrStoreOnSnapshot({depts:{d3:${JSON.stringify(S._g('/data/hrx/depts/d3'))}}})`);
  F1.run(`hrPut('depts', Object.assign({}, hrGet('depts','d3'), {name:'Kho mới'}))`); await F1.run('hrStoreFlush()');
  F2.run(`hrDel('depts','d3')`); await F2.run('hrStoreFlush()');
  assert.strictEqual(S._g('/data/hrx/depts/d3').name, 'Kho mới'); ok('Xóa trên máy cũ không xoá mất bản vừa được sửa ở máy khác');

  // 6) Nhận realtime: thêm, sửa, xoá
  S = new Server(); const G = device(S, ADMIN);
  G.run(`hrStoreOnRealtime('/data/hrx/depts/x1', {id:'x1', name:'A', ver:1})`); assert.strictEqual(G.run(`hrList('depts').length`), 1);
  G.run(`hrStoreOnRealtime('/data/hrx/depts/x1', {id:'x1', name:'B', ver:2})`); assert.strictEqual(G.run(`hrGet('depts','x1').name`), 'B');
  G.run(`hrStoreOnRealtime('/data/hrx/depts/x1', {id:'x1', name:'cũ', ver:1})`); assert.strictEqual(G.run(`hrGet('depts','x1').name`), 'B');
  G.run(`hrStoreOnRealtime('/data/hrx/depts/x1', null)`); assert.strictEqual(G.run(`hrList('depts').length`), 0);
  ok('Realtime: thêm/sửa/xoá áp đúng từng bản ghi, không lùi về phiên bản cũ');

  // 7) Bộ nhạy cảm: tài khoản không có vai trò HR không bị nạp, không bị gửi, và không mất hàng đợi
  S = new Server(); const H = device(S, STAFF);
  assert.strictEqual(await H.run('hrStoreLoadPriv()'), false);
  H.run(`hrPut('contracts', {id:'c1', workerId:'w1'})`); await H.run('hrStoreFlush()');
  assert.strictEqual(S._g('/hrPrivate/x/contracts/c1'), null); assert.strictEqual(Object.keys(JSON.parse(H.store.get('sx_hrx_q_v1'))).length, 1); assert.strictEqual(H.run('hrStorePending()'), 0);   // còn trong hàng đợi (không mất) nhưng không tính là 'chờ gửi' của tài khoản này
  ok('Tài khoản không có vai trò HR: không nạp/không gửi dữ liệu riêng tư, hàng đợi giữ nguyên');
  S._s('/hrPrivate/x/contracts/c9', {id:'c9', workerId:'w1', ver:1});
  const M = device(S, {id:'u5', name:'TP', role:'staff', hrRole:'manager', hrDepts:['Lò']});
  await M.run('hrStoreLoadPriv()'); assert.strictEqual(M.run(`hrList('contracts').length`), 1);
  M.run('hrStoreOnLogout()'); assert.strictEqual(M.run(`hrList('contracts').length`), 0);
  ok('Trưởng phòng nạp được bộ riêng tư; đăng xuất xoá khỏi bộ nhớ máy');

  // 8) Ma trận phân quyền
  const W = [{id:'w1', boPhan:'Lò'}, {id:'w2', boPhan:'Kéo'}];
  const P = (user, code) => { const d = device(new Server(), user); d.ctx.DB.workers = W; return d.run(code); };
  const mgr = {id:'m', role:'staff', hrRole:'manager', hrDepts:['Lò']}, emp = {id:'e', role:'staff', workerId:'w1'}, plain = {id:'s', role:'staff'}, view = {id:'v', role:'viewer'};
  assert(P(ADMIN, `hrCan('audit','read')`)); assert(!P(mgr, `hrCan('audit','read')`)); assert(!P(mgr, `hrCan('salary','read','w1')`));
  assert(P(mgr, `hrCan('leave','approve','w1')`)); assert(!P(mgr, `hrCan('leave','approve','w2')`)); assert(!P(mgr, `hrCan('profile','write','w2')`));
  assert(P(mgr, `hrCan('contract','read','w1')`) && !P(mgr, `hrCan('contract','read','w2')`));
  assert(P(emp, `hrCan('leave','create','w1')`) && !P(emp, `hrCan('leave','create','w2')`) && !P(emp, `hrCan('leave','approve','w1')`));
  assert(P(emp, `hrCan('contract','read','w1')`) && !P(emp, `hrCan('contract','read','w2')`) && !P(emp, `hrCan('profile','write','w1')`));
  assert(!P(plain, `hrCan('contract','read','w1')`) && !P(plain, `hrCan('eval','read')`) && !P(view, `hrCan('profile','write','w1')`));
  assert(!P(plain, `hrCan('sensitive','read','w1')`) && P(mgr, `hrCan('sensitive','read','w1')`) && P(emp, `hrCan('sensitive','read','w1')`) && !P(emp, `hrCan('sensitive','read','w2')`));
  assert.strictEqual(P(plain, `hrMaskValue('079123456789')`), '•••••••••789');
  ok('Ma trận phân quyền: admin / trưởng phòng (đúng phạm vi) / nhân viên (chỉ của mình) / tài khoản thường; không tự duyệt đơn của mình');
  console.log('\nhr-store.test:', n, 'nhóm kiểm thử đạt');
})().catch(e => { console.error('✗', e); process.exit(1); });
