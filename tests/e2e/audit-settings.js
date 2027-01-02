#!/usr/bin/env node
// E2E Nhật ký + Cài đặt trên trình duyệt thật, Firebase giả lập:  node tests/e2e/audit-settings.js <gốc> [thư-mục-ảnh]
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { MockDb, startServer, stubExternal, FB_PREFIX } = require('./mock-firebase');
const { seedData } = require('./seed');
const root = path.resolve(process.argv[2] || '.'), shots = process.argv[3] || '/tmp/as-shots';
fs.mkdirSync(shots, {recursive:true});
const nm = path.join(__dirname, '../node_modules');
let pass = 0, fail = 0;
const ok = (name, v, extra) => { if(v) pass++; else fail++; console.log((v ? 'PASS ' : 'FAIL ') + name + (!v && extra !== undefined ? '  → ' + JSON.stringify(extra).slice(0,300) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let browser, port, db;
async function device(vp){
  const ctx = await browser.newContext({viewport: vp || {width:1440,height:900}, serviceWorkers:'block', locale:'vi-VN', timezoneId:'Asia/Ho_Chi_Minh', acceptDownloads:true});
  await stubExternal(ctx);
  // Thư viện CDN lấy từ node_modules (nếu có)
  for(const [re, f] of [[/exceljs(\.min)?\.js/, 'exceljs/dist/exceljs.min.js'], [/jspdf\.umd/, 'jspdf/dist/jspdf.umd.min.js']])
    if(fs.existsSync(path.join(nm, f))) await ctx.route(re, r => r.fulfill({contentType:'application/javascript', body: fs.readFileSync(path.join(nm, f))}));
  await ctx.addInitScript(u => { try{ if(!localStorage.getItem('sx_fb_url')) localStorage.setItem('sx_fb_url', u); }catch(e){} }, `http://127.0.0.1:${port}${FB_PREFIX}`);
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/index.html`); await page.waitForTimeout(1500);
  return {ctx, page, errs};
}
async function login(p, u, pw){ await p.fill('#lu', u); await p.fill('#lp', pw); await p.click('#loginBtn'); await p.waitForTimeout(2200); }
const trail = () => Object.values(db.get('/zz_audit') || {}).flatMap(m => Object.values(m));
const flush = async p => { await p.waitForTimeout(300); await p.evaluate(() => auFlush()); await p.waitForTimeout(900); };
const order = (id, extra) => Object.assign({id, status:'pending', createdAt:Date.now(), customer:'Khách E2E', po:'PO-E2E', qty:100, kg:10, priority:'GẤP 3', thickness:'5', width:'30', length:4000, deliveryDate:'2027-01-05', note:''}, extra);

(async () => {
  db = new MockDb(seedData); const s = await startServer(root, db); port = s.port;
  browser = await chromium.launch({executablePath: process.env.PW_EXE || undefined});
  const A = await device(), p = A.page;

  // ── Đăng nhập ──
  await login(p, 'admin', 'matkhau-sai'); await flush(p);
  ok('đăng nhập sai được ghi là thất bại', trail().some(e => e.action==='Đăng nhập' && e.status==='fail' && e.username==='admin'), trail());
  await login(p, 'admin', 'admin123'); await flush(p);
  ok('đăng nhập đúng được ghi, đúng người', trail().some(e => e.action==='Đăng nhập' && e.status==='ok' && e.userId==='u1'));
  ok('không có mật khẩu/mã băm mật khẩu trong nhật ký', !/admin123|matkhau-sai|passwordHash|"salt"/.test(JSON.stringify(trail())));
  ok('tải dữ liệu từ máy chủ không sinh nhật ký giả', !trail().some(e => e.action==='Tạo mới'), trail().filter(e=>e.action==='Tạo mới').length);

  // ── Tạo / sửa / xoá ──
  await p.evaluate(o => { DB.orders.push(o); log('Thêm đơn', o.customer, o.id); saveOrders(); }, order('e2e1')); await flush(p);
  let ev = trail().filter(e => e.objectId==='e2e1');
  ok('tạo đơn: đúng 1 sự kiện (không ghi trùng)', ev.length===1 && ev[0].action==='Tạo mới', ev);
  await p.evaluate(() => { const o=DB.orders.find(x=>x.id==='e2e1'); o.qty=150; o.deliveryDate='2027-01-08'; saveOrders(); }); await flush(p);
  ev = trail().filter(e => e.objectId==='e2e1' && e.action==='Chỉnh sửa');
  const ch = (ev[0]||{}).changes || [];
  ok('sửa đơn: ghi đúng giá trị trước và sau', ch.some(c=>c.f==='Số lượng'&&c.b==='100'&&c.a==='150') && ch.some(c=>c.f==='Hạn giao'&&c.b==='2027-01-05'&&c.a==='2027-01-08'), ch);
  ok('người thực hiện và vai trò đúng', ev[0] && ev[0].userId==='u1' && ev[0].role==='admin');
  await p.evaluate(() => deleteOrder('e2e1')); await p.waitForTimeout(200); await p.evaluate(() => cfOK()); await flush(p);
  ev = trail().filter(e => e.objectId==='e2e1' && /Xóa/.test(e.action));
  ok('xoá đơn: đúng 1 sự kiện, giữ giá trị trước', ev.length===1 && ev[0].changes.some(c=>c.b==='150'), ev);
  ok('bản ghi trên máy chủ có mã băm hợp lệ', await p.evaluate(async list => { for(const e of list) if(await DPAudit.hash(e)!==e.h) return false; return list.length>0; }, trail()));

  // ── Thiết bị thứ hai không bị gán thay đổi của người khác ──
  const B = await device(); await login(B.page, 'nhanvien', 'nv123'); await flush(B.page);
  await p.evaluate(o => { DB.orders.push(o); saveOrders(); }, order('e2e2')); await flush(p); await B.page.waitForTimeout(2000);
  await B.page.evaluate(() => saveOrders()); await flush(B.page);
  ev = trail().filter(e => e.objectId==='e2e2');
  ok('thay đổi đồng bộ về không bị ghi cho người nhận', ev.length===1 && ev[0].userId==='u1', ev.map(e=>[e.user,e.action]));

  // ── Mất mạng ──
  await A.ctx.setOffline(true);
  await p.evaluate(() => { const o=DB.orders.find(x=>x.id==='e2e2'); o.qty=777; saveOrders(); }); await p.waitForTimeout(1500);
  ok('mất mạng: sự kiện nằm trong hàng đợi', await p.evaluate(() => auQueue().some(e=>e.objectId==='e2e2')));
  await A.ctx.setOffline(false); await p.waitForTimeout(3000); await flush(p); await flush(p);
  ok('có mạng lại: gửi đủ, không trùng', trail().filter(e=>e.objectId==='e2e2' && e.changes && e.changes.some(c=>c.a==='777')).length===1 && await p.evaluate(()=>auQueue().length===0), await p.evaluate(()=>[auQueue().length,_auLastError]));

  // ── Giao diện nhật ký ──
  await p.evaluate(() => goTab('nhatKy')); await p.waitForTimeout(2000);
  const head = await p.$$eval('.au-table th', t => t.map(x=>x.textContent.replace(/[▲▼]/g,'').trim()));
  ok('bảng đủ 8 cột', head.join('|')==='STT|Thời gian|Người thực hiện|Module|Hoạt động|Đối tượng|Kết quả|Chi tiết', head);
  ok('6 thẻ thống kê', (await p.$$('.au-stat')).length===6);
  ok('không còn nút xoá nhật ký', !(await p.$('text=Xoá nhật ký')) && await p.evaluate(()=>typeof clearLog==='undefined'));
  await p.screenshot({path:shots+'/nhatky-desktop.png'});
  await p.fill('#auObjF', 'e2e1'); await p.waitForTimeout(200);
  ok('lọc theo mã đối tượng', await p.evaluate(() => _auRows.length>0 && _auRows.every(e=>e.objectId==='e2e1')));
  await p.evaluate(() => { auSet('status','fail'); });
  ok('lọc kết hợp', await p.evaluate(() => _auRows.length===0));
  await p.evaluate(() => auReset()); await p.waitForTimeout(1200);
  await p.fill('#logSearch', 'khach e2e'); ok('tìm nhanh không dấu', await p.evaluate(() => _auRows.length>0));
  await p.evaluate(() => auReset()); await p.waitForTimeout(800);
  await p.evaluate(() => { for(let i=0;i<40;i++) auditEvent({action:'Khác', detail:'phân trang '+i}); auPaint(); auGo(2); });
  ok('phân trang', await p.evaluate(() => _auPage===2 && document.querySelectorAll('.au-table tbody tr').length>0 && document.querySelector('.au-table tbody td').textContent==='26'));
  await p.evaluate(() => { auGo(1); auSortBy('user'); auSortBy('ts'); });
  ok('sắp xếp theo thời gian mới nhất', await p.evaluate(() => _auRows[0].ts>=_auRows[_auRows.length-1].ts));
  await p.evaluate(() => auDetail(_auRows.find(e=>e.changes.some(c=>c.a==='150')).id));
  ok('hộp chi tiết có bảng trước/sau và lịch sử', !!(await p.$('.au-diff')) && /Lịch sử đối tượng/.test(await p.textContent('.au-dialog')));
  await p.screenshot({path:shots+'/nhatky-chitiet.png'}); await p.evaluate(() => auCloseDetail());

  // ── Xuất ──
  for(const [fn, ext] of [['auExportExcel()','xlsx'], ['auExportPdf()','pdf'], ['logExport()','csv']]){
    try{
      const [d] = await Promise.all([p.waitForEvent('download', {timeout:15000}), p.evaluate(fn)]);
      const f = shots+'/export.'+ext; await d.saveAs(f); ok('xuất '+ext, fs.statSync(f).size>300);
    }catch(e){ ok('xuất '+ext, false, e.message); }
  }
  const [pop] = await Promise.all([A.ctx.waitForEvent('page'), p.evaluate(() => auPrint())]);
  ok('in báo cáo có tiêu đề và người xuất', /BÁO CÁO NHẬT KÝ/.test(await pop.content()) && /Người xuất/.test(await pop.content())); await pop.close();

  // ── Tài khoản: chính sách mật khẩu, khoá, buộc đăng xuất ──
  await p.evaluate(() => { goTab('settings'); stgGo('security'); }); await p.waitForTimeout(400);
  await p.evaluate(() => { stgEdit('security.minPass', 8); return stgSave(); }); await p.waitForTimeout(1200);
  ok('lưu cấu hình bảo mật lên /appConfig', (db.get('/appConfig')||{}).security?.minPass===8);
  ok('chính sách mật khẩu được áp dụng', await p.evaluate(() => !!dpPasswordError('abc12') && !dpPasswordError('abcdefg1')));
  await B.page.waitForTimeout(800);
  ok('thiết bị khác nhận cấu hình mới', await B.page.evaluate(() => cfgGet().security.minPass===8));
  await p.evaluate(() => stgLock('u2')); await p.evaluate(() => cfOK()); await p.waitForTimeout(2000);
  ok('khoá tài khoản ghi nhật ký', await (async()=>{ await flush(p); return trail().some(e=>e.action==='Khoá tài khoản' && e.objectId==='u2'); })(), trail().filter(e=>e.objectId==='u2'));
  await B.page.evaluate(() => dpSessionCheck()); await B.page.waitForTimeout(500);
  ok('phiên của tài khoản bị khoá bị kết thúc', await B.page.evaluate(() => !currentUser));
  await login(B.page, 'nhanvien', 'nv123');
  ok('tài khoản bị khoá không đăng nhập được', await B.page.evaluate(() => !currentUser && /bị khoá/.test(document.getElementById('loginErr').textContent)));
  await p.evaluate(() => stgLock('u2')); await p.evaluate(() => cfOK()); await p.waitForTimeout(1500);
  await login(B.page, 'nhanvien', 'nv123');
  ok('mở khoá thì đăng nhập lại được', await B.page.evaluate(() => !!currentUser));

  // ── Phân quyền: chỉ Admin thấy Nhật ký & Cài đặt ──
  const hidden = await B.page.evaluate(() => ['sbi-nhatKy','sbi-settings','bn-nhatKy','bn-settings'].every(i => getComputedStyle(document.getElementById(i)).display==='none'));
  ok('nhân viên không thấy 2 tab ở menu', hidden, await B.page.evaluate(() => [currentUser.role].concat(['sbi-nhatKy','sbi-settings','bn-nhatKy','bn-settings'].map(i => { const e=document.getElementById(i); return i+':'+getComputedStyle(e).display+':'+e.style.display; }))));
  ok('nhân viên gọi thẳng cũng không mở được', await B.page.evaluate(() => { goTab('nhatKy'); const a=currentTab; goTab('settings'); return a!=='nhatKy' && currentTab!=='settings' && !document.querySelector('#mc .au, #mc .stg'); }));
  ok('nhân viên vẫn mở được menu tài khoản (đổi mật khẩu, đăng xuất)', await B.page.evaluate(() => { toggleAccountDropdown(); const t=document.getElementById('accDropdown').textContent; closeAccountDropdown(); return /Đổi mật khẩu/.test(t) && /Đăng xuất/.test(t); }));
  ok('admin vẫn thấy 2 tab', await p.evaluate(() => ['sbi-nhatKy','sbi-settings'].every(i => getComputedStyle(document.getElementById(i)).display!=='none')));
  ok('nhân viên không lưu được cấu hình', await B.page.evaluate(async () => !(await cfgSave(cfgFill(cfgGet()), cfgFill({security:{minPass:6}}))).ok));
  const C = await device(); await login(C.page, 'sonhap', 'sl123456');
  const role = await C.page.evaluate(() => currentUser && currentUser.role);
  if(role){ await C.page.click('#slGearBtn'); await C.page.waitForTimeout(400);
    ok('tài khoản Số liệu: bánh răng mở menu đăng xuất', await C.page.evaluate(() => currentTab==='soLieu' && document.getElementById('accDropdown').classList.contains('open') && /Đăng xuất/.test(document.getElementById('accDropdown').textContent)));
  } else console.log('BỎ QUA: dữ liệu mẫu không có tài khoản Số liệu đăng nhập được');
  await p.setViewportSize({width:1920,height:1000});
  for(const t of ['nhatKy','settings']){ await p.evaluate(x => goTab(x), t); await p.waitForTimeout(900);
    const w = await p.evaluate(() => [document.querySelector('#mc > div').getBoundingClientRect().width, document.getElementById('mainWrap').clientWidth]);
    ok('màn 1920px: '+t+' rộng toàn khung', w[0] >= w[1]-64, w); await p.screenshot({path:shots+'/full-'+t+'.png'}); }
  await p.setViewportSize({width:1440,height:900});

  // ── Cài đặt ──
  await p.evaluate(() => { _stgDraft=null; goTab('settings'); stgGo('general'); stgEdit('company.systemName','ERP Kiểm Thử'); return stgSave(); }); await p.waitForTimeout(1000);
  ok('tên hệ thống được áp dụng', await p.title()==='ERP Kiểm Thử');
  await p.reload(); await p.waitForTimeout(2500);
  ok('cấu hình còn nguyên sau tải lại', await p.title()==='ERP Kiểm Thử');
  ok('dữ liệu không hợp lệ bị từ chối', await p.evaluate(async () => !(await cfgSave(cfgFill(cfgGet()), Object.assign(cfgFill(cfgGet()), {security:{minPass:1,requireMix:false,maxFails:5,lockSec:15,idleMin:0}}))).ok));
  const conflict = await p.evaluate(async () => { const base=cfgFill(cfgGet()), mine=cfgFill(base); mine.company.phone='111'; await fbWrite('/appConfig/company/phone','999','PUT'); return await cfgSave(base, mine); });
  ok('không ghi đè thay đổi của người khác', conflict.conflict===true && db.get('/appConfig').company.phone==='999', conflict);
  ok('có lịch sử cấu hình', Object.keys(db.get('/zz_cfgHistory')||{}).length>=2);
  await p.evaluate(() => { _stgDraft=null; goTab('settings'); stgGo('appearance'); prefSet('dense',true); prefSet('zoom',110); stgMenuToggle('khuon',false); });
  ok('giao diện cá nhân được áp dụng', await p.evaluate(() => document.body.classList.contains('dp-dense') && getComputedStyle(document.getElementById('sbi-khuon')).display==='none'));
  await p.evaluate(() => { prefReset(); });
  ok('khôi phục mặc định giao diện', await p.evaluate(() => !document.body.classList.contains('dp-dense') && getComputedStyle(document.getElementById('sbi-khuon')).display!=='none'));
  ok('tắt loại thông báo có hiệu lực', await p.evaluate(() => { stgSetNotify('system','off'); const n=addNotif('system','x','y'); return n.read===true && dpNotifLevel('system')==='off'; }));

  // ── Sao lưu / khôi phục ──
  await p.evaluate(() => runBackupNow()); await p.waitForTimeout(500);
  ok('sao lưu nằm ngoài luồng realtime (/zz_backups)', Object.keys(db.get('/zz_backups')||{}).length===1);
  ok('từ chối bản sao hỏng', await p.evaluate(() => !!bkValidate({data:{}}) && !!bkValidate({data:{orders:[{}]}})));
  const usersBefore = JSON.stringify(db.get('/data/users'));
  const res = await p.evaluate(async () => { const list=await bkListCloud(); const bk=await fbRead(list[0].path); await fbWrite('/data/orders/e2e2', null, 'DELETE'); await new Promise(r=>setTimeout(r,1500)); try{ await bkRestore(bk); return 'ok'; }catch(e){ return e.message; } });
  ok('khôi phục đưa đơn đã xoá trở lại', res==='ok' && !!db.get('/data/orders/e2e2'), res);
  ok('có bản an toàn trước khôi phục, không đụng tài khoản', Object.keys(db.get('/zz_safety')||{}).length===1 && JSON.stringify(db.get('/data/users'))===usersBefore);
  await p.reload(); await p.waitForTimeout(3000);
  ok('tải lại sau khôi phục vẫn đăng nhập, có đơn', await p.evaluate(() => !!currentUser && DB.orders.some(o=>o.id==='e2e2')));

  // ── Xoá nhân sự đã nghỉ việc ──
  await p.evaluate(() => { DB.workers.push({id:'wq',name:'Nghỉ Việc E2E',trangThai:'Đã nghỉ việc'}); DB.attendance=DB.attendance||{}; DB.attendance['2026-11']={wq:{5:'1'}}; saveWorkers(); }); await p.waitForTimeout(1500);
  await p.evaluate(() => deleteWorker('wq')); await p.evaluate(() => cfOK()); await p.waitForTimeout(2000); await flush(p);
  const onServer = () => Object.values(db.get('/data/workers')||{}).some(w => w && w.id==='wq');
  ok('admin xoá được người đã nghỉ có dữ liệu công', !onServer() && await p.evaluate(() => !DB.workers.some(w=>w.id==='wq')));
  ok('có bản lưu trữ, dữ liệu công giữ nguyên', !!db.get('/zz_hr_deleted/wq') && await p.evaluate(() => DB.attendance['2026-11'].wq[5]==='1'));
  const dels = trail().filter(e => e.objectId==='wq' && e.action==='Xóa');
  ok('xoá ghi đúng 1 sự kiện', dels.length===1, dels.map(e=>[e.label,e.detail]));
  ok('nhân viên thường không xoá/khôi phục được', await B.page.evaluate(async () => { await hrRestoreWorker('wq'); return !DB.workers.some(w=>w.id==='wq'); }) && !!db.get('/zz_hr_deleted/wq'));
  await p.evaluate(() => { goTab('nhanSu'); return hrDeletedOpen(); }); await p.waitForTimeout(500);
  await p.click('#hrDeletedModal [data-id="wq"]'); await p.waitForTimeout(2000);
  ok('khôi phục đưa hồ sơ trở lại', onServer() && !db.get('/zz_hr_deleted/wq'));

  // ── Mọi mục cài đặt + mọi tab, máy tính và điện thoại ──
  const secs = ['overview','account','general','users','appearance','notify','production','data','security','integrations','system'];
  await p.evaluate(() => goTab('settings'));
  for(const sec of secs){ await p.evaluate(x => stgGo(x), sec); await p.waitForTimeout(100); }
  await p.evaluate(() => stgGo('integrations')); await p.evaluate(() => stgCheck()); await p.waitForTimeout(1500);
  ok('kiểm tra sức khoẻ trả kết quả', await p.evaluate(() => _stgHealth && _stgHealth.length>=8 && _stgHealth.find(x=>x.name.startsWith('Đọc')).ok===true));
  await p.evaluate(() => stgGo('users')); await p.screenshot({path:shots+'/caidat-desktop.png'});
  await p.setViewportSize({width:375,height:760});
  const wide = [];
  for(const sec of secs){ await p.evaluate(x => stgGo(x), sec); await p.waitForTimeout(150);
    const over = await p.evaluate(() => { const m=document.getElementById('mainWrap'); return m.scrollWidth-m.clientWidth; }); if(over>1) wide.push([sec,over]); }
  ok('điện thoại: cài đặt không tràn ngang', !wide.length, wide);
  await p.evaluate(() => stgGo('general')); await p.screenshot({path:shots+'/caidat-mobile.png'});
  await p.evaluate(() => goTab('nhatKy')); await p.waitForTimeout(1500);
  ok('điện thoại: nhật ký không tràn ngang', await p.evaluate(() => { const m=document.getElementById('mainWrap'); return m.scrollWidth-m.clientWidth<=1; }));
  await p.screenshot({path:shots+'/nhatky-mobile.png'});
  await p.setViewportSize({width:1440,height:900});
  for(const t of ['dashboard','dorDang','keHoach','dieuHanh','hoanThanh','khachHang','qrCode','nhanSu','lichLamViec','chamCong','baoTriMay','khuon','checkSheet','soLieu','nhatKy','settings','controlPlan','truyXuat','bcSanLuong']){ await p.evaluate(x => goTab(x), t); await p.waitForTimeout(250); }
  ok('19 tab mở không có lỗi JavaScript (mọi thiết bị)', !A.errs.length && !B.errs.length, A.errs.concat(B.errs).slice(0,5));

  // ── Từng nhóm dữ liệu đều được so sánh trước/sau ──
  const missing = await p.evaluate(async () => {
    const cases={workers:'saveWorkers',kyLuat:'-',nghiPhep:'-',lichLamViec:'saveLichLamViec',baoTri:'saveBaoTri',qrProducts:'saveQrProducts',khuonCatalog:'saveKhuonCatalog',khuonQty:'saveKhuonQty',nguyenLieuLog:'saveNguyenLieuLog',mayRutLog:'saveMayRutLog',mayDanhBongLog:'saveMayDanhBongLog'};
    const miss=[];
    for(const [f,fn] of Object.entries(cases)){
      auRebase([f]);
      const id='cov_'+f; const rec={id,name:'Kiểm thử '+f,date:'2026-12-31',createdAt:Date.now(),ts:Date.now()};
      if(Array.isArray(DB[f])) DB[f].push(rec); else { DB[f]=DB[f]||{}; DB[f][id]=rec; }
      if(typeof window[fn]==='function') window[fn](); else syncArrFieldToServer(f);
      await new Promise(r=>setTimeout(r,60));
      if(!auQueue().some(e=>e.objectId===id) && !_auRemote.has(id) && !actLog.some(l=>l.detail==='Kiểm thử '+f)) miss.push(f+':'+typeof window[fn]);
    }
    // Dọn bản ghi thử (thiếu trường hiển thị) trước khi mở các tab
    for(const f of Object.keys(cases)){ if(Array.isArray(DB[f])) DB[f]=DB[f].filter(r=>r.id!=='cov_'+f); else delete DB[f]['cov_'+f]; }
    return miss;
  });
  ok('11 nhóm dữ liệu còn lại đều được ghi khi lưu', !missing.length, missing);

  console.log(`\n${pass} PASS · ${fail} FAIL`);
  await browser.close(); s.server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
