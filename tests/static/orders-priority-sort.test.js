// Kiểm thử sắp xếp tab Đơn hàng theo mức ưu tiên (GẤP 1 lên đầu → GẤP 8, chưa đặt mức nằm cuối;
// cùng mức thì đơn mới nhập trước) + chia nhóm. Chạy: node tests/static/orders-priority-sort.test.js
const fs=require('fs'), path=require('path'), vm=require('vm'), assert=require('assert');
const R=p=>fs.readFileSync(path.join(__dirname,'..','..',p),'utf8');
const ctx={PRI_COLOR:{'GẤP 1':'#B91C1C','GẤP 2':'#DC2626'}, console};
vm.createContext(ctx);
vm.runInContext(R('src/modules/orders/orders-shared.js').replace(/function priColor[\s\S]*?\n}\n/,''),ctx);
const v=R('src/modules/orders/orders-view.js');
// chỉ nạp các hàm thuần túy cần test
vm.runInContext(v.slice(v.indexOf('function ddIsProducing'), v.indexOf('function ddResetFilters')),ctx);
let n=0; const ok=m=>{n++;console.log('✓',m);};

const L=[
 {id:'a',priority:'GẤP 2',createdAt:100},
 {id:'b',priority:'GẤP 1',createdAt:50},
 {id:'c',priority:'GẤP 8',createdAt:900},
 {id:'d',priority:'GẤP 1',createdAt:300},
 {id:'e',createdAt:999},
 {id:'f',priority:'GẤP 10',createdAt:1},
 {id:'g',priority:'GẤP 2',createdAt:400},
];
const ids=l=>ctx.ddSmartSort(l).map(o=>o.id).join('');
assert.strictEqual(ids(L),'dbgacfe'); ok('GẤP 1 trước GẤP 2…; cùng mức → mới nhập trước; GẤP 10 sau GẤP 8; chưa đặt mức cuối cùng');

const copy=JSON.parse(JSON.stringify(L)); ctx.ddSmartSort(copy);
assert.deepStrictEqual(copy,L); ok('không làm đổi mảng gốc');

// đổi ưu tiên → tự nhảy lên đầu
const L2=JSON.parse(JSON.stringify(L)); L2.find(o=>o.id==='c').priority='GẤP 1';
assert.strictEqual(ids(L2),'cdbgafe'.replace('cdb','cdb')); ok('đơn đổi sang GẤP 1 nhảy vào nhóm đầu (mới nhất trước)');

// nhóm
const html=ctx.ddRenderGrouped(ctx.ddSmartSort(L),(o,i)=>`[${i}:${o.id}]`,(k,c)=>`<${k||'none'}:${c}>`);
assert.strictEqual(html,'<GẤP 1:2>[1:d][2:b]<GẤP 2:2>[3:g][4:a]<GẤP 8:1>[5:c]<GẤP 10:1>[6:f]<none:1>[7:e]'); ok('chia nhóm + STT liên tục');
// ── đơn đang sản xuất nhảy lên trước
const P=[
 {id:'a',priority:'GẤP 1',createdAt:100},
 {id:'b',priority:'GẤP 5',createdAt:50,status:'running'},
 {id:'c',priority:'GẤP 2',createdAt:300,status:'cutting'},
 {id:'d',priority:'GẤP 3',createdAt:20,status:'running'},
 {id:'e',priority:'GẤP 2',createdAt:10,status:'paused'},
];
assert.strictEqual(ids(P),'cdbae'); ok('đang SX (running/cutting) lên trước, trong nhóm theo GẤP; phần còn lại theo GẤP');
const h2=ctx.ddRenderGrouped(ctx.ddSmartSort(P),(o,i)=>`[${o.id}]`,(k,c)=>`<${k}:${c}>`);
assert.strictEqual(h2,'<__producing__:3>[c][d][b]<GẤP 1:1>[a]<GẤP 2:1>[e]'); ok('nhóm Đang sản xuất riêng, rồi các nhóm GẤP');
assert.ok(ctx.ddPriGroupLabel('__producing__').includes('Đang sản xuất')); ok('nhãn nhóm đang SX');
console.log(`\n${n} kiểm thử đạt`);
