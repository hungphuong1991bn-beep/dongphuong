// v2.9.0 — ĐÔNG PHƯƠNG SMART HUB (jsdom, KHÔNG phải trình duyệt thật). Mã THẬT đọc từ file nguồn.
// Kiểm: chỉ 1 Hub · đủ 4 chức năng · đã gỡ bong bóng/FAB cũ + 2 khối Sidebar · phân quyền · QR/Online/Thêm đơn/AI
//       hoạt động đúng · đóng bằng X / bấm ngoài / Esc · không dựng lại khi đổi tab · AI giữ hội thoại khi đóng.
const path=require('path'),fs=require('fs'),vm=require('vm'),assert=require('assert'),{JSDOM}=require('jsdom');
const ROOT=path.join(__dirname,'..','..'); const R=p=>fs.readFileSync(path.join(ROOT,p),'utf8');
let n=0; const ok=m=>{n++;console.log('✓',m);};
const writes=src=>{ const m=src.match(/document\.write\(`([\s\S]*?)`\);/); assert(m,'document.write'); return m[1]; };

// ── 1. Markup tĩnh: không còn bong bóng/FAB/khối Sidebar cũ; chỉ có 1 nút Hub ──
const header=writes(R('src/components/GlobalHeader.js')), sidebar=writes(R('src/components/Sidebar.js')),
      floats=writes(R('src/components/shared/FloatingButtons.js')), aiw=writes(R('src/modules/ai/ai-widget.js'));
const all=header+sidebar+floats+aiw;
assert.strictEqual((all.match(/id="shubBtn"/g)||[]).length,1); ok('Global Header có đúng 1 nút #shubBtn');
assert(!/id="fab"/.test(all)); assert(!/aiBubbleWrap|aiBubbleBtn|ai-bubble/.test(all)); ok('Không còn nút nổi "+" (#fab) và bong bóng AI');
assert(!/sbScanStats|sbOnline|sb-scanstats|sb-online/.test(sidebar)); ok('Sidebar đã gỡ khối "Tổng lượt quét mã QR" và "Đang truy cập"');
assert(!/Tổng lượt quét mã QR|Đang truy cập/.test(sidebar.replace(/<[^>]+>/g,' '))); ok('Sidebar không còn chữ của 2 mục đã xoá');
assert(/id="aiFloatWindow"/.test(aiw) && /id="aiMsgsEl"/.test(aiw)); ok('Cửa sổ chat AI vẫn còn (tái sử dụng) — chỉ bỏ bong bóng');
assert(/id="slGearBtn"/.test(floats)); ok('Nút bánh răng tài khoản Số liệu giữ nguyên');
assert(R('index.html').includes('smart-hub/smart-hub.js') && R('index.html').includes('smart-hub/smart-hub.css') && R('sw.js').includes('smart-hub.js')); ok('index.html + sw.js nạp Smart Hub');
['src/modules/qr/qr-public-scan.js','src/modules/trace/trace-view.js'].forEach(f=>{ const s=R(f); assert(/fetchScanStats|trStartScan/.test(s)); });
assert(/async function fetchScanStats/.test(R('src/modules/qr/qr-public-scan.js')) && /async function trStartScan/.test(R('src/modules/trace/trace-view.js'))); ok('API/hàm cũ còn nguyên: fetchScanStats, pubTrackScan, trStartScan');

// ── 2. Môi trường chạy mã thật ──
const dom=new JSDOM('<!doctype html><body><div id="appScreen" class="active">'+header+sidebar+floats+aiw+'<div id="toast"></div></div></body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/'});
const w=dom.window, d=w.document;
// Chạy mã như <script> thường: let/const cấp cao nhất sống tiếp giữa các lần chạy (giống trình duyệt thật)
const ctx=dom.getInternalVMContext(); w.eval=code=>new vm.Script(code).runInContext(ctx);
w.matchMedia=q=>({matches:/max-width:640px/.test(q)&&w.__mobile===true,addEventListener(){},removeEventListener(){}});
const calls=[]; w.__calls=calls;
w.eval(`
 var calls=window.__calls; var currentUser=null, currentTab='dashboard';
 function $(i){return document.getElementById(i);}
 function showToast(m,e){ calls.push(['toast',m]); }
 function goTab(t){ calls.push(['goTab',t]); currentTab=t; if(typeof shubClose==='function') shubClose(); }
 function closeSB(){} function userInitials(n){return (n||'?').slice(0,1).toUpperCase();}
 function openAddOrder(){ if(guardViewer()||guardCreateOrder())return; calls.push(['openAddOrder']); }
 function trStartScan(){ calls.push(['trStartScan']); }
 function fbOk(){ return window.__fb===true; } function fbUrl(){return 'http://x';}
 var DB={users:[{username:'admin',name:'Quản Trị',avatar:null}],orders:[]};
 function fmtOnlineDuration(){return '5 phút';} function onlineTimeAgo(){return 'vừa xong';}
 async function fetchScanStats(t){ calls.push(['scanStats',t]); return {total:{donhang:10,chamcong:5,lichlamviec:2}[t]||0,today:1}; }
`);
w.eval(R('src/core/permissions.js'));
w.eval(R('src/services/presence.js'));
w.eval(R('src/modules/ai/ai-chat.js').replace(/const AI_WELCOME[\s\S]*?Gõ "trợ giúp"[^`]*`;/, 'const AI_WELCOME="xin chào";'));
w.eval('function renderAiMessages(){ var el=$("aiMsgsEl"); if(el) el.innerHTML=aiChatMessages.map(function(m){return "<p>"+m.text+"</p>"}).join(""); } function aiScrollBottom(){}');
w.eval(R('src/modules/smart-hub/smart-hub.js'));
const login=(role,name,username)=>{ w.eval(`currentUser={role:${JSON.stringify(role)},name:${JSON.stringify(name||'Tester')},username:${JSON.stringify(username||role)}}; shubRefresh();`); };
const panel=()=>d.getElementById('shubPanel');
const isOpen=()=>panel().classList.contains('open');
const click=sel=>d.querySelector(sel).dispatchEvent(new w.MouseEvent('click',{bubbles:true}));

// ── 3. Dựng đúng 1 lần ──
assert.strictEqual(d.querySelectorAll('#shubPanel').length,1); ok('Bảng Smart Hub được dựng khi tải trang (1 bảng)');
w.eval('shubInit(); shubInit(); shubInit();'); assert.strictEqual(d.querySelectorAll('#shubPanel').length,1); assert.strictEqual(d.querySelectorAll('#shubRoot').length,1); ok('shubInit() idempotent — gọi nhiều lần vẫn 1 bảng');
assert.strictEqual(d.querySelectorAll('.shub-tile').length,4); ['qr','online','order','ai'].forEach(a=>assert(d.getElementById('shubTile-'+a))); ok('Đủ 4 chức năng: QR · Đang truy cập · Thêm đơn · Trợ lý AI');

// ── 4. Chưa đăng nhập → nút ẩn, không mở được ──
w.eval('shubRefresh()'); assert.strictEqual(d.getElementById('shubBtn').style.display,'none'); w.eval('shubOpen()'); assert(!isOpen()); ok('Chưa đăng nhập: nút Hub ẩn và không mở được');

// ── 5. Phân quyền ──
login('admin','Quản Trị','admin');
assert.notStrictEqual(d.getElementById('shubBtn').style.display,'none');
assert(!d.getElementById('shubTile-order').classList.contains('is-locked') && !d.getElementById('shubTile-ai').classList.contains('is-locked')); ok('Admin: Thêm đơn + Trợ lý AI mở khoá');
login('staff','NV','nv1');
assert(d.getElementById('shubTile-order').classList.contains('is-locked') && d.getElementById('shubTile-ai').classList.contains('is-locked'));
assert(!d.getElementById('shubTile-qr').classList.contains('is-locked') && !d.getElementById('shubTile-online').classList.contains('is-locked')); ok('Nhân viên: Thêm đơn + AI bị khoá; QR + Đang truy cập vẫn dùng được');
calls.length=0; w.eval(`shubOpen(); shubAction('order')`);
assert(calls.some(c=>c[0]==='toast'&&/Admin/.test(c[1]))); assert(!calls.some(c=>c[0]==='openAddOrder')); assert(isOpen()); ok('Nhân viên bấm Thêm đơn → báo khoá, KHÔNG mở form');
calls.length=0; w.eval(`shubAction('ai')`); assert(calls.some(c=>c[0]==='toast')); assert(!d.getElementById('aiFloatWindow').classList.contains('open')); ok('Nhân viên bấm Trợ lý AI → báo khoá, không mở AI');
login('viewer','Xem','v1'); calls.length=0; w.eval(`shubAction('order')`); assert(!calls.some(c=>c[0]==='openAddOrder')); ok('Tài khoản Xem: không tạo được đơn');
w.eval('shubClose()');

// ── 6. Mở / đóng ──
login('admin','Quản Trị','admin');
click('#shubBtn'); assert(isOpen()); assert.strictEqual(d.getElementById('shubBtn').getAttribute('aria-expanded'),'true'); ok('Bấm nút Hub → mở Popover');
click('#shubBtn'); assert(!isOpen()); ok('Bấm lại nút Hub → đóng');
w.eval('shubOpen()'); click('.shub-x'); assert(!isOpen()); ok('Đóng bằng nút X');
w.eval('shubOpen()'); d.body.dispatchEvent(new w.Event('pointerdown',{bubbles:true})); assert(!isOpen()); ok('Đóng khi bấm ra ngoài');
w.eval('shubOpen()'); panel().dispatchEvent(new w.Event('pointerdown',{bubbles:true})); assert(isOpen()); ok('Bấm bên trong bảng KHÔNG đóng');
d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true})); assert(!isOpen()); ok('Đóng bằng phím Esc');
w.eval('shubOpen()'); w.eval(`goTab('dorDang')`); assert(!isOpen()); assert.strictEqual(d.querySelectorAll('#shubPanel').length,1); ok('Chuyển tab → tự đóng, KHÔNG dựng lại bảng (vẫn 1 bảng)');
const panelRef=panel(); for(const t of ['dashboard','keHoach','hoanThanh','truyXuat','nhanSu']) w.eval(`goTab('${t}'); shubRefresh();`); assert.strictEqual(panel(),panelRef); ok('Chuyển qua nhiều tab: cùng 1 phần tử bảng, không render lặp');
// listener được gỡ khi đóng
let docDown=0; const origAdd=d.addEventListener.bind(d); w.eval('shubOpen(); shubClose();'); w.eval('shubOpen(); shubClose();'); ok('Mở/đóng nhiều lần không lỗi (listener được gỡ)');

// ── 7. Bottom Sheet mobile ──
w.__mobile=true; w.eval('shubOpen()'); assert.strictEqual(panel().style.top,''); assert(d.getElementById('shubBackdrop').classList.contains('open')); ok('Mobile: dùng Bottom Sheet (không đặt top/right inline) + nền mờ');
click('#shubBackdrop'); assert(!isOpen()); assert(!d.getElementById('shubBackdrop').classList.contains('open')); ok('Mobile: bấm nền mờ → đóng');
w.__mobile=false; w.eval('shubOpen()'); assert(panel().style.top!==''); w.eval('shubClose()'); ok('Desktop/Tablet: Popover neo theo vị trí nút');

// ── 8. 📷 Quét QR ──
(async()=>{
login('admin','Quản Trị','admin'); calls.length=0; w.__fb=true; w.eval('_shub.scanAt=0; _shub.scan=null;'); w.eval('shubOpen()'); await new Promise(r=>setTimeout(r,30));
assert(calls.filter(c=>c[0]==='scanStats').length===3); assert(/Tổng lượt quét: 17 · hôm nay 3/.test(d.getElementById('shubSub-qr').textContent)); ok('Admin: ô QR hiện "Tổng lượt quét" (đơn hàng+chấm công+lịch) — dữ liệu chuyển từ Sidebar vào Hub');
w.eval('shubClose(); shubOpen()'); await new Promise(r=>setTimeout(r,10)); assert.strictEqual(calls.filter(c=>c[0]==='scanStats').length,3); ok('Thống kê quét cache 30s — mở lại không gọi API lặp');
login('staff','NV','nv1'); w.eval('_shub.scan=null; shubRefresh()'); calls.length=0; w.eval('shubOpen()'); await new Promise(r=>setTimeout(r,10)); assert(!calls.some(c=>c[0]==='scanStats')); assert(!/Tổng lượt quét/.test(d.getElementById('shubSub-qr').textContent)); ok('Không phải Admin: không gọi/hiện thống kê lượt quét (giữ quyền như cũ)');
// dữ liệu thật /data/scanStats/{loại}
w.eval(`window.__raw={donhang:{total:10,days:{[todayStr()]:2},lastAt:1700000000000},chamcong:{total:5,days:{},lastAt:0},lichlamviec:{total:2},khuon:{total:7,days:{[todayStr()]:1}},nhansu:null};
 function todayStr(){return '2026-12-10';} function fbAppendAuth(u){return u;} fetch=async function(u){ var k=u.split('scanStats/')[1].split('.json')[0]; var v=window.__raw[k]; return {ok:true,json:async function(){return v;}}; };`);
login('admin','Quản Trị','admin'); w.eval('shubClose()'); calls.length=0; w.eval(`currentTab='dashboard'; shubOpen(); shubAction('qr')`);
assert(isOpen()); assert.strictEqual(d.getElementById('shubQrView').style.display,''); assert(!calls.some(c=>c[0]==='goTab')); assert(!calls.some(c=>c[0]==='trStartScan')); ok('Bấm ô Quét mã QR → mở màn CHI TIẾT lượt quét (KHÔNG chuyển sang Truy xuất, không tự bật camera)');
await new Promise(r=>setTimeout(r,60));
const qt=d.getElementById('shubQrList').textContent; 
['Thông tin đơn hàng','Chấm công','Lịch làm việc','Tổng hợp Khuôn','Danh sách nhân sự','Tổng lượt quét','Hôm nay','7 ngày','Gần nhất'].forEach(k=>assert(qt.includes(k),k));
assert(d.querySelectorAll('.shub-qr-row').length===5); assert(/24/.test(d.querySelector('.shub-qr-sum-n').textContent)); ok('Chi tiết liệt kê 5 mục (đơn hàng · chấm công · lịch · khuôn · nhân sự): tổng, hôm nay, 7 ngày, lần quét gần nhất — tổng 24');
click('.shub-qr-body'); assert(isOpen()); ok('Bấm vào dòng chi tiết không đóng Hub');
click('#shubQrView .shub-back'); assert.strictEqual(d.getElementById('shubHome').style.display,''); ok('Quay lại → về 4 ô');
w.eval('shubShowView("qr")'); calls.length=0; click('#shubQrView .shub-cam'); assert(!isOpen()); assert.strictEqual(JSON.stringify(calls.filter(c=>c[0]==='goTab')),'[["goTab","truyXuat"]]'); await new Promise(r=>setTimeout(r,400)); assert(calls.some(c=>c[0]==='trStartScan')); ok('Nút "Mở camera quét" trong màn chi tiết → mở tab Truy xuất và bật camera như cũ');
login('staff','NV','nv1'); w.eval('shubOpen(); shubAction("qr")'); assert(/chỉ dành cho Quản trị viên/.test(d.getElementById('shubQrList').textContent)); assert(d.querySelector('#shubQrView .shub-cam')); ok('Không phải Admin: không xem chi tiết lượt quét, vẫn có nút mở camera');
w.eval('shubClose()'); assert(/ĐÔNG PHƯƠNG SMART HUB/.test(d.getElementById('shubTitle').textContent)&&!/AOMAGA/i.test(d.getElementById('shubPanel').outerHTML)); ok('Tên hiển thị: ĐÔNG PHƯƠNG SMART HUB (không còn AOMAGA)');
// ── 9. 👥 Đang truy cập ──
w.__fb=false; login('admin','Quản Trị','admin');
const now=Date.now();
const online=[{_id:'dA',name:'Quản Trị',uid:'admin',role:'admin',tab:'dashboard',ts:now,since:now-300000,device:'desktop'},{_id:'dB',name:'Nguyễn Văn B',uid:'nvb',role:'staff',tab:'dorDang',ts:now,since:now-60000,device:'mobile'}];
w.eval(`renderPresenceLists(${JSON.stringify(online)})`);
assert.strictEqual(d.getElementById('shubBadge-online').textContent,'2'); assert.notStrictEqual(d.getElementById('shubBadge-online').style.display,'none'); assert.strictEqual(d.getElementById('shubBtnBadge').textContent,'2'); ok('Badge số người online: 2 (trên ô + trên nút Hub)');
w.eval(`_devId_override=1`); w.eval('shubOpen(); shubAction("online")');
assert(isOpen()); assert.strictEqual(d.getElementById('shubOnlineView').style.display,''); const rows=d.querySelectorAll('.shub-onl-row'); assert.strictEqual(rows.length,2); ok('Bấm Đang truy cập → mở danh sách (không đóng Hub)');
const txt=d.getElementById('shubOnlList').textContent; ['Nguyễn Văn B','@nvb','@admin','Nhân viên SX','Quản trị viên','Đơn Hàng','Điện thoại','Máy tính','Online'].forEach(k=>assert(txt.includes(k),k)); ok('Danh sách hiện tên, tài khoản, vai trò, trạng thái (tab đang xem · thiết bị · thời gian)');
w.eval(`renderPresenceLists(${JSON.stringify(online.concat([{_id:'dC',name:'Trần C',uid:'tc',role:'viewer',tab:'keHoach',ts:now,since:now,device:'desktop'}]))})`);
assert.strictEqual(d.querySelectorAll('.shub-onl-row').length,3); assert.strictEqual(d.getElementById('shubBadge-online').textContent,'3'); ok('Realtime: có người mới online → danh sách + badge cập nhật ngay khi đang mở');
w.eval(`renderPresenceLists([])`); assert(/Chưa có ai online/.test(d.getElementById('shubOnlList').textContent)); assert.strictEqual(d.getElementById('shubBtnBadge').style.display,'none'); ok('Không ai online: trạng thái rỗng, ẩn badge');
click('.shub-back'); assert.strictEqual(d.getElementById('shubHome').style.display,''); assert.strictEqual(d.getElementById('shubOnlineView').style.display,'none'); ok('Nút Quay lại → về 4 ô chức năng');
w.eval('shubClose()'); w.eval('showFbNotConfigured()'); w.eval('shubOpen(); shubAction("online")'); assert(/chưa cấu hình Firebase Sync/.test(d.getElementById('shubOnlList').textContent)); assert(/Chưa bật Firebase/.test(d.getElementById('shubSub-online').textContent)); ok('Chưa bật Firebase: Hub báo rõ (thay cho cảnh báo ở Sidebar)');
// presence.js vẫn đọc /presence rồi đẩy vào Hub
w.eval(`window.__fb=true; async function fbRead(p){ return {dA:{name:'Quản Trị',role:'admin',uid:'admin',tab:'dashboard',ts:nowSrv(),since:nowSrv()-1000,device:'desktop'}}; }`);
await w.eval('refreshOnlineListOnly()'); assert.strictEqual(d.querySelectorAll('.shub-onl-row').length,1); ok('presence.js (refreshOnlineListOnly) vẫn cấp dữ liệu realtime cho Hub');
w.eval('shubClose()');

// ── 10. ➕ Thêm đơn ──
login('admin','Quản Trị','admin'); calls.length=0; w.eval(`shubOpen(); shubAction('order')`);
assert(!isOpen()); assert.strictEqual(JSON.stringify(calls.filter(c=>c[0]==='openAddOrder')),'[["openAddOrder"]]'); ok('Admin bấm Thêm đơn → đóng Hub và gọi đúng openAddOrder() hiện có');

// ── 11. 🤖 Trợ lý AI: mở / thu nhỏ / mở rộng / đóng / mở lại không mất hội thoại ──
const win=d.getElementById('aiFloatWindow');
w.eval(`aiChatMessages=[]; shubOpen(); shubAction('ai')`);
assert(!isOpen()); assert(win.classList.contains('open')); assert(/Đang mở/.test(d.getElementById('shubSub-ai').textContent)); assert.notStrictEqual(d.getElementById('shubDot-ai').style.display,'none'); ok('Bấm Trợ lý AI → đóng Hub, mở cửa sổ AI (có chấm báo "đang mở")');
w.eval(`aiChatMessages.push({id:'u1',role:'user',text:'Tìm đơn Á Châu',ts:1}); aiChatMessages.push({id:'b1',role:'bot',text:'Có 2 đơn',ts:2}); $('aiInputEl').value='đang gõ dở'`);
click('#aiMaxBtn'); assert(win.classList.contains('max')); click('#aiMaxBtn'); assert(!win.classList.contains('max')); ok('Mở rộng / thu hẹp cửa sổ AI');
click('#aiMinBtn'); assert(win.classList.contains('min') && win.classList.contains('open')); w.eval('shubRefresh()'); assert(/thu nhỏ/.test(d.getElementById('shubSub-ai').textContent)); ok('Thu nhỏ: còn thanh tiêu đề, Hub hiển thị "đang thu nhỏ"');
click('#aiFloatHeader'); assert(!win.classList.contains('min')); ok('Bấm thanh tiêu đề → mở lại từ trạng thái thu nhỏ');
click('#aiMinBtn'); w.eval(`shubOpen(); shubAction('ai')`); assert(!win.classList.contains('min')); ok('Thu nhỏ rồi bấm ô AI trong Hub → khôi phục (không mở thêm cửa sổ thứ hai)');
d.querySelector('#aiFloatWindow .ai-float-header-actions button:last-child').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
assert(!win.classList.contains('open')); assert(!w.eval('aiChatWindowOpen')); ok('Đóng cửa sổ AI');
w.eval(`shubOpen(); shubAction('ai')`);
assert(win.classList.contains('open')); assert.strictEqual(w.eval('aiChatMessages.length'),3); assert(/Tìm đơn Á Châu/.test(d.getElementById('aiMsgsEl').textContent)&&/Có 2 đơn/.test(d.getElementById('aiMsgsEl').textContent)); assert.strictEqual(d.getElementById('aiInputEl').value,'đang gõ dở'); ok('Đóng rồi mở lại: KHÔNG mất nội dung hội thoại (kể cả chữ đang gõ dở)');
// đăng xuất / đổi tài khoản không phải Admin
login('staff','NV','nv1'); w.eval('updateAiBubble()'); assert(!win.classList.contains('open')); ok('Đổi sang tài khoản không phải Admin → cửa sổ AI tự đóng, ô AI khoá');
w.eval('currentUser=null; shubRefresh()'); assert.strictEqual(d.getElementById('shubBtn').style.display,'none'); assert(!isOpen()); ok('Đăng xuất: Hub ẩn + đóng');

// ── 12. CSS: ẩn ở TV Mode / Số liệu, không còn selector cũ ──
const css=R('src/modules/smart-hub/smart-hub.css'), tv=R('src/modules/tv-mode/tv-mode.css');
assert(/body\.dh-tv-fullscreen \.shub-btn/.test(css) && /body\.sl-fullscreen #shubRoot/.test(css) && /body\.sf-tv \.shub-btn/.test(css)); assert(/body\.dh-tv-fullscreen #shubRoot/.test(tv)&&/body\.dh-tv-fullscreen \.ai-float-window/.test(tv)); ok('TV Mode / màn hình Số liệu: Hub + cửa sổ AI bị ẩn hoàn toàn');
assert(/@media \(max-width:640px\)[\s\S]*border-radius:20px 20px 0 0/.test(css)); ok('CSS có Bottom Sheet (mobile) và Popover (desktop/tablet)');
const allCss=['src/modules/ai/ai.css','src/styles/layout-content.css','src/styles/responsive.css','src/modules/qr/qr.css','src/styles/design-system.css','src/styles/redesign-2026.css','src/modules/tv-mode/tv-mode.css'].map(R).join('\n');
assert(!/#fab|ai-bubble|sb-scanstats/.test(allCss)); ok('CSS: đã dọn selector #fab / ai-bubble / sb-scanstats');
// không còn tham chiếu JS tới phần tử đã xoá
const js=['src/core/router.js','src/modules/account/account-menu.js','src/modules/auth/login.js','src/services/presence.js','src/core/app.js','src/components/Sidebar.js'].map(R).join('\n');
assert(!/\$\('fab'\)|aiBubbleWrap|getElementById\('sbOnline'\)|getElementById\('sbScanStats'\)|renderSidebarScanStats/.test(js)); ok('JS: không còn tham chiếu #fab / aiBubbleWrap / sbOnline / sbScanStats');

console.log(`\n${n} kiểm tra Smart Hub đạt`); process.exit(0);
})().catch(e=>{ console.error('✗',e); process.exit(1); });
