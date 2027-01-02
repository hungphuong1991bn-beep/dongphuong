// Logic thuần của nhật ký và cấu hình (không cần trình duyệt)
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const A = require('../../src/modules/audit/audit-core.js');
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('✓ ' + name); };
const cfgCtx = () => {
  const c = {console, localStorage:{getItem:()=>null,setItem(){},removeItem(){}}, document:{addEventListener(){}, documentElement:{}}, setInterval(){}, setTimeout(){}};
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../../src/modules/settings/settings-config.js'),'utf8'), c);
  return c;
};
(async () => {
  await t('loại bỏ mật khẩu, token, lương; che CCCD', () => {
    const ch = A.changes({passwordHash:'a', salt:'b', token:'x', luongCoBan:1, cccd:'001122334455', name:'A'}, {passwordHash:'c', salt:'d', token:'y', luongCoBan:2, cccd:'009988776655', name:'B'});
    const s = JSON.stringify(ch); assert(!ch.some(c => ['a','b','c','d','x','y','1','2'].includes(c.b) || ['c','d','y','2'].includes(c.a)) && !/0099887|001122/.test(s), s); assert(ch.some(c => c.f === 'Mật khẩu'));
    assert(!JSON.stringify(A.clean({a:{apiKey:'k', pw:'p'}, password:'q'})).match(/"k"|"p"|"q"/));
  });
  await t('so sánh: tạo, sửa, đổi trạng thái, xoá, không đổi', () => {
    const base = A.toMap([{id:'1', qty:100, status:'pending'}, {id:'2', qty:1}]);
    const d = A.diffColl('orders', base, [{id:'1', qty:150, status:'pending'}, {id:'3', qty:5}]);
    assert.deepStrictEqual(d.map(e => e.action + e.objectId).sort(), ['Chỉnh sửa1','Tạo mới3','Xóa2']);
    assert.strictEqual(A.diffColl('orders', base, [{id:'1', qty:100, status:'done'}, {id:'2', qty:1}])[0].action, 'Đổi trạng thái');
    assert.strictEqual(A.diffColl('orders', base, [{id:'1', qty:100, status:'pending', version:9}, {id:'2', qty:1}]).length, 0);
  });
  await t('gộp log() với so sánh dữ liệu, giữ tên thao tác gốc', () => {
    const m = A.mergeBatch([{id:'l1', action:'Xóa', label:'Xóa đơn', module:'Đơn hàng', objectId:'1'}], [{id:'a1', action:'Xóa', module:'Đơn hàng', objectId:'1', changes:[]}]);
    assert.strictEqual(m.length, 1); assert.strictEqual(m[0].label, 'Xóa đơn'); assert.strictEqual(m[0].id, 'l1');
  });
  await t('hai nguồn báo cùng một thao tác chỉ thành một sự kiện', () => {
    const e = {id:'a', action:'Xóa', module:'Nhân sự', objectId:'w1', changes:[]};
    assert.strictEqual(A.mergeBatch([], [e, Object.assign({}, e, {id:'b', detail:'x'})]).length, 1);
  });
  await t('mã băm không đổi sau khi Firebase bỏ null/rỗng; phát hiện sửa đổi', async () => {
    const e = {id:'1', a:'x', b:null, c:[], d:{}}; const h = await A.hash(e);
    assert.strictEqual(await A.hash({a:'x', id:'1'}), h); assert.notStrictEqual(await A.hash({a:'y', id:'1'}), h);
  });
  await t('cấu hình: mặc định giữ hành vi cũ, kiểm tra giá trị', () => {
    const c = cfgCtx(), d = c.cfgGet();
    assert.deepStrictEqual([d.security.minPass, d.security.maxFails, d.security.lockSec, d.security.idleMin, d.backup.auto], [4,5,15,0,false]);
    assert.strictEqual(c.cfgValidate(d), '');
    const bad = c.cfgFill(d); bad.security.minPass = 2; assert(c.cfgValidate(bad));
  });
  await t('cấu hình: ghép 3 chiều không ghi đè người khác', () => {
    const c = cfgCtx(), base = c.cfgFill(null), mine = c.cfgFill(null), server = c.cfgFill(null);
    mine.company.phone = '1'; server.company.email = 'a@b.vn';
    let r = c.cfgMerge(base, mine, server); assert.strictEqual(r.next.company.phone, '1'); assert.strictEqual(r.next.company.email, 'a@b.vn'); assert.strictEqual(r.conflicts.length, 0);
    server.company.phone = '2'; r = c.cfgMerge(base, mine, server); assert.strictEqual(r.conflicts.join(), 'company.phone'); assert.strictEqual(r.next.company.phone, '2');
  });
  await t('phiên: khoá, buộc đăng xuất, hết giờ', () => {
    const c = cfgCtx();
    assert(c.dpSessionReason({locked:true}, 0, 0, 0, 0));
    assert(c.dpSessionReason({forceLogoutAt:5}, 0, 0, 0, 0)); assert.strictEqual(c.dpSessionReason({forceLogoutAt:5}, 0, 0, 5, 0), '');
    assert(c.dpSessionReason({}, 61001*2, 1, 0, 1)); assert.strictEqual(c.dpSessionReason({}, 30000, 1, 0, 1), '');
  });
  console.log('audit-settings.test: ' + n + ' nhóm kiểm thử đạt');
})().catch(e => { console.error('✗', e); process.exit(1); });
