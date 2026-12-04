#!/usr/bin/env node
// E2E giao diện thật: Quản lý dữ liệu chấm công (Admin xoá tháng cũ). Cần Chromium (PW_EXE nếu playwright không tự tìm thấy).
//   node tests/e2e/attendance-purge-ui.js <thư-mục-gốc> <thư-mục-ảnh>
const fs=require('fs'),path=require('path');
const {chromium}=require('playwright');
const {MockDb,startServer,stubExternal,FB_PREFIX}=require('./mock-firebase');
const root=path.resolve(process.argv[2]||'.'), out=path.resolve(process.argv[3]||'/tmp/attp-shots'); fs.mkdirSync(out,{recursive:true});
const ym=o=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+o);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');};
const M=[ym(-3),ym(-2),ym(-1),ym(0)];
const workers=Object.fromEntries(Array.from({length:5},(_,i)=>['w'+i,{id:'w'+i,name:'NV'+i,trangThai:'Đang làm',boPhan:'SX',maNV:'M'+i}]));
const att={}; M.forEach(m=>{att[m]={}; for(let i=0;i<5;i++){att[m]['w'+i]={}; for(let d=1;d<=20;d++) att[m]['w'+i][d]=(d%7?'1':'0');}});
const seed={data:{workers,attendance:att,orders:{o1:{id:'o1',status:'pending',customer:'K',createdAt:Date.now(),version:1}}}};
let fail=0; const ok=(c,m)=>{console.log((c?'  ✓ ':'  ✗ ')+m); if(!c) fail++;};
(async()=>{
  const db=new MockDb(seed); const {server,port}=await startServer(root,db);
  const browser=await chromium.launch(process.env.PW_EXE?{executablePath:process.env.PW_EXE,args:process.env.PW_ARGS?JSON.parse(process.env.PW_ARGS):[]}:{});
  async function open(user,pass,w,h){
    const ctx=await browser.newContext({viewport:{width:w,height:h},serviceWorkers:'block',locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh'});
    await stubExternal(ctx); await ctx.addInitScript(({u})=>{try{localStorage.setItem('sx_fb_url',u);}catch(e){}},{u:`http://127.0.0.1:${port}${FB_PREFIX}`});
    const page=await ctx.newPage(); page.errs=[]; page.on('pageerror',e=>page.errs.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/index.html`); await page.waitForTimeout(500);
    await page.fill('#lu',user); await page.fill('#lp',pass); await page.click('#loginBtn'); await page.waitForTimeout(2500);
    await page.evaluate(()=>goTab('chamCong')); await page.waitForTimeout(700); return page;
  }
  // ── Admin, máy tính ──
  let page=await open('admin','admin123',1440,900);
  ok(await page.locator('#attpBtn').count()===1,'Admin thấy nút "Quản lý dữ liệu chấm công"');
  await page.click('#attpBtn'); await page.waitForTimeout(700);
  const rows=await page.locator('#attpMain .attp-table tbody tr').count(); ok(rows===4,`danh sách có 4 tháng (có ${rows})`);
  ok(await page.locator(`#attpMain tr:has-text("${M[3].slice(5)}/${M[3].slice(0,4)}") button:has-text("Xoá")`).isDisabled(),'tháng hiện tại: nút Xoá bị khoá');
  ok(await page.locator(`#attpMain tr:has-text("${M[0].slice(5)}/${M[0].slice(0,4)}") button:has-text("Xoá")`).isEnabled(),'tháng cũ: nút Xoá bật');
  await page.screenshot({path:`${out}/1-list.png`});
  const target=M[0];
  await page.click(`#attpMain tr:has-text("${target.slice(5)}/${target.slice(0,4)}") button:has-text("Xoá")`); await page.waitForTimeout(700);
  ok(await page.locator('#attpGo').isDisabled(),'nút xoá vĩnh viễn khoá khi chưa xác nhận');
  await page.screenshot({path:`${out}/2-confirm.png`});
  await page.fill('#attpTyped','XOA '+target); await page.fill('#attpPw','sai'); await page.check('#attpAck');
  ok(await page.locator('#attpGo').isEnabled(),'đủ 3 điều kiện → nút bật');
  await page.click('#attpGo'); await page.waitForTimeout(1200);
  ok(/Mật khẩu không đúng/.test(await page.textContent('#attpMsg')),'sai mật khẩu → báo lỗi, không xoá');
  ok(!!db.get('/data/attendance/'+target),'server vẫn còn tháng sau khi sai mật khẩu');
  await page.fill('#attpPw','admin123'); await page.click('#attpGo'); await page.waitForTimeout(2000);
  ok(!db.get('/data/attendance/'+target),'xoá đúng: tháng chọn biến mất trên server');
  ok(M.slice(1).every(m=>db.get('/data/attendance/'+m)),'các tháng khác còn nguyên');
  ok(db.get('/data/workers')&&db.get('/data/orders/o1'),'nhân viên và đơn hàng còn nguyên');
  const mk=db.get('/data/attMeta/purged/'+target); ok(mk&&mk.records===100&&mk.workers===5,'dấu đã xoá: 100 bản ghi / 5 nhân viên'+(mk?'':' (thiếu)'));
  ok(await page.locator('#attpMain .attp-table tbody tr').count()===3&&/Lịch sử xoá/.test(await page.textContent('#attpMain')),'danh sách cập nhật còn 3 tháng + có lịch sử xoá');
  await page.screenshot({path:`${out}/3-after.png`});
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(page.errs.length===0,'không lỗi JS: '+page.errs.slice(0,2).join('|'));
  // ── điện thoại ──
  const ph=await open('admin','admin123',390,844); await ph.click('#attpBtn'); await ph.waitForTimeout(600);
  ok(await ph.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'điện thoại: không tràn ngang');
  await ph.screenshot({path:`${out}/4-phone-list.png`});
  await ph.click(`#attpMain tr:has-text("${M[1].slice(5)}/${M[1].slice(0,4)}") button:has-text("Xoá")`); await ph.waitForTimeout(600);
  await ph.screenshot({path:`${out}/5-phone-confirm.png`});
  ok(await ph.evaluate(()=>{const b=document.querySelector('#attpAsk .attp-box');return b.scrollWidth<=b.clientWidth+1;}),'điện thoại: hộp xác nhận không tràn ngang');
  // ── nhân viên: không có nút; gọi thẳng hàm bị chặn ──
  db.set('/data/users/9',{id:'ustaff',username:'nv1',name:'NV Một',role:'staff',password:'nv1234'});
  await new Promise(r=>setTimeout(r,500));
  const st=await open('nv1','nv1234',1280,800);
  ok(await st.locator('#attpBtn').count()===0,'nhân viên: không có nút quản lý dữ liệu');
  const r=await st.evaluate(ym=>attPurgeRun(ym,{typed:'XOA '+ym,password:'nv1234'}),M[0]);
  ok(r.reason==='noperm','nhân viên gọi thẳng attPurgeRun → bị chặn');
  ok(!!db.get('/data/attendance/'+M[2]),'dữ liệu không đổi sau khi nhân viên thử gọi');
  await browser.close(); server.close(); console.log(fail?`\n${fail} LỖI`:'\nTẤT CẢ ĐẠT'); process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
