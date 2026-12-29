// src/modules/settings/settings-view.js  — tách nguyên văn từ index.html gốc (v2.5.141), KHÔNG đổi logic
// ───────────── (hết phần mô tả — bên dưới là mã GỐC, chuyển nguyên văn) ─────────────


// Settings
function renderSettings(){
  const u=currentUser; if(!u) return;
  const admin=isAdmin();
  $('mc').innerHTML=`
    <div class="stg">
      <header class="stg-hero">
        <div class="profile-avatar" style="${u.avatar?'':'background:linear-gradient(135deg,var(--brand),var(--brand2));display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:18px'}">${u.avatar?`<img src="${u.avatar}" alt="avatar">`:userInitials(u.name)}</div>
        <div class="stg-who"><h2>${ddEsc(u.name)}</h2><span class="stg-role">${u.role==='admin'?'Quản trị viên':u.role==='staff'?'Nhân viên SX':u.role==='solieu'?'Chỉ nhập Số liệu':'Chỉ xem'}</span>
          <div class="stg-meta">
          ${u.position?`<span>${ddEsc(u.position)}</span>`:''}
          ${u.department?`<span>${ddEsc(u.department)}</span>`:''}
          ${u.email?`<span>${ddEsc(u.email)}</span>`:''}
          ${u.phone?`<span>${ddEsc(u.phone)}</span>`:''}
          </div>
        </div>
      </header>
      <nav class="stg-nav" aria-label="Nhóm cài đặt">
        ${[['Tài khoản','Tài khoản và'],['Thông báo','Chuông và'],['Kết nối','Kết nối và'],['Trạng thái','Trạng thái hệ'],['Hiển thị','Hiển thị'],...(admin?[['Người dùng','Quản lý tài'],['Sao lưu','Sao lưu']]:[]),['Phiên bản','Phiên bản']].map(n=>`<button type="button" onclick="stgJump('${n[1]}')">${n[0]}</button>`).join('')}
      </nav>
      <div class="stg-grid">
        <div class="stg-col">
      <section class="stg-card"><h3>Tài khoản và bảo mật</h3><button type="button" class="stg-row " onclick="openEditProfileModal()"><span class="stg-ic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></span><span class="stg-tx"><b>Sửa thông tin cá nhân</b><small>Họ tên, ảnh đại diện, liên hệ</small></span><span class="stg-go" aria-hidden="true">›</span></button><button type="button" class="stg-row " onclick="openModal('passModal');$('cpOld').value='';$('cpNew').value='';$('cpCf').value=''"><span class="stg-ic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg></span><span class="stg-tx"><b>Đổi mật khẩu</b><small>Bảo vệ tài khoản của bạn</small></span><span class="stg-go" aria-hidden="true">›</span></button></section>
      <section class="stg-card"><h3>Chuông và rung</h3>
      <div class="set-toggle-card">
        <div class="set-toggle-row">
          <span style="font-size:19px">🔊</span>
          <div class="set-toggle-info">
            <div class="set-toggle-title">Âm thanh thông báo</div>
            <div class="set-toggle-sub">Reo chuông khi có đơn mới hoặc đơn vừa xong</div>
          </div>
          <label class="swtch">
            <input type="checkbox" ${notifSoundOn?'checked':''} onchange="toggleNotifSound(this.checked)">
            <span class="swtch-track"><span class="swtch-thumb"></span></span>
          </label>
        </div>
        <div class="set-toggle-row">
          <span style="font-size:19px">📳</span>
          <div class="set-toggle-info">
            <div class="set-toggle-title">Rung điện thoại</div>
            <div class="set-toggle-sub">Rung khi có đơn mới hoặc đơn vừa xong (Android)</div>
          </div>
          <label class="swtch">
            <input type="checkbox" ${notifVibrateOn?'checked':''} onchange="toggleNotifVibrate(this.checked)">
            <span class="swtch-track"><span class="swtch-thumb"></span></span>
          </label>
        </div>
      </div>
      <button type="button" class="stg-row " onclick="testNotifAlert()"><span class="stg-ic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2a2 2 0 01-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg></span><span class="stg-tx"><b>Thử chuông và rung</b><small>Phát thử để kiểm tra thiết bị</small></span><span class="stg-go" aria-hidden="true">›</span></button></section>
      <section class="stg-card"><h3>Kết nối và hệ thống</h3><button type="button" class="stg-row " onclick="$('fbSetup').style.display='flex';$('fbUrlInp').value=localStorage.getItem(FB_KEY)||''"><span class="stg-ic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M18 20V10M12 20V4M6 20v-6"/></svg></span><span class="stg-tx"><b>Cấu hình Firebase Sync</b><small>Đồng bộ dữ liệu giữa các thiết bị</small></span><span class="stg-go" aria-hidden="true">›</span></button>
      ${admin?`<button type="button" class="stg-row " onclick="$('aiSetup').style.display='flex';$('aiKeyInp').value=localStorage.getItem(AI_API_KEY_LS)||''"><span class="stg-ic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 8V4H8"/><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M2 14h2M20 14h2M9 13v2M15 13v2"/></svg></span><span class="stg-tx"><b>Cấu hình AI Copilot nâng cao</b><small>${aiApiEnabled()?'Đang bật':'Trợ lý phân tích sản xuất'}</small></span><span class="stg-go" aria-hidden="true">›</span></button>`:''}
      <button type="button" class="stg-row " onclick="goTab('nhatKy')"><span class="stg-ic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></span><span class="stg-tx"><b>Nhật ký thao tác</b><small>Ai đã làm gì, vào lúc nào</small></span><span class="stg-go" aria-hidden="true">›</span></button></section>
      ${stgStatusCard()}
      ${stgViewCard()}
        </div>
        <div class="stg-col">
      ${admin?stgBackupCard():''}
      ${admin?`<section class="stg-card"><h3>Quản lý tài khoản <span class="stg-count">${DB.users.length}</span></h3><input class="stg-search" type="search" placeholder="Tìm tài khoản..." aria-label="Tìm tài khoản" oninput="stgFindUser(this.value)"><div class="stg-users">
        ${DB.users.map(usr=>`<div class="user-row">
          <div class="user-info">
            <div class="user-name">${usr.role==='admin'?'👑':usr.role==='staff'?'⚙️':usr.role==='solieu'?'📊':'👁'} ${ddEsc(usr.name)}</div>
            <div class="user-sub">@${ddEsc(usr.username)} · ${usr.role==='admin'?'Admin':usr.role==='staff'?'Nhân viên':usr.role==='solieu'?'Chỉ nhập Số liệu':'Xem'}</div>
          </div>
          <button class="icon-btn" onclick="editUser('${usr.id}')">✏️</button>
          ${usr.id!==currentUser.id?`<button class="icon-btn del" onclick="deleteUser('${usr.id}')">🗑</button>`:'<div style="width:32px"></div>'}
        </div>`).join('')}
</div><button type="button" class="stg-row " onclick="openAddUser()"><span class="stg-ic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg></span><span class="stg-tx"><b>Thêm tài khoản mới</b><small>Tạo tài khoản và chọn quyền</small></span><span class="stg-go" aria-hidden="true">›</span></button></section><section class="stg-card"><h3>Thông báo nội bộ</h3><button type="button" class="stg-row " onclick="openAnnounce()"><span class="stg-ic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z"/></svg></span><span class="stg-tx"><b>Viết thông báo cho cả nhóm</b><small>Hiện trên thiết bị của mọi người</small></span><span class="stg-go" aria-hidden="true">›</span></button><button type="button" class="stg-row warn" onclick="clearAnnounce()"><span class="stg-ic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg></span><span class="stg-tx"><b>Xóa thông báo đang hiện</b><small>Gỡ thông báo hiện tại</small></span><span class="stg-go" aria-hidden="true">›</span></button></section>`:''}
      <section class="stg-card"><h3>Phiên bản ứng dụng</h3><div class="ver-card" id="verCardWrap">${buildVersionCard()}</div></section>
      <section class="stg-card"><button type="button" class="stg-row danger" onclick="confirm2('Đăng xuất','Xác nhận đăng xuất?',doLogout)"><span class="stg-ic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg></span><span class="stg-tx"><b>Đăng xuất</b><small>Thoát tài khoản trên thiết bị này</small></span><span class="stg-go" aria-hidden="true">›</span></button></section>
        </div>
      </div>
    </div>
  `;
  updateVerConnDot();
  refreshCacheStorageEstimate();
}

// ── Trạng thái hệ thống, hiển thị, sao lưu ──
function stgStatusCard(){
  const on=navigator.onLine, fb=typeof fbOk==='function'&&fbOk();
  const at=typeof _lastSyncOkAt!=='undefined'&&_lastSyncOkAt ? new Date(_lastSyncOkAt).toLocaleString('vi-VN') : 'Chưa ghi nhận';
  let bytes=0; try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); bytes+=(k.length+localStorage.getItem(k).length)*2; } }catch(e){}
  const item=(k,v,c)=>`<div><dt>${k}</dt><dd class="${c||''}">${v}</dd></div>`;
  return `<section class="stg-card"><h3>Trạng thái hệ thống</h3><dl class="stg-stat">
    ${item('Mạng', on?'Trực tuyến':'Mất mạng', on?'ok':'bad')}${item('Firebase', fb?'Đã cấu hình':'Chưa cấu hình', fb?'ok':'bad')}
    ${item('Đồng bộ gần nhất', at)}${item('Đơn hàng', (DB.orders||[]).length.toLocaleString('vi-VN'))}
    ${item('Tài khoản', (DB.users||[]).length)}${item('Bộ nhớ trên máy', (bytes/1048576).toFixed(2)+' MB')}</dl></section>`;
}
function stgPref(k){ try{ return localStorage.getItem(k)==='1'; }catch(e){ return false; } }
function stgSetMotion(off){ try{ localStorage.setItem('dp_nofx', off?'1':'0'); }catch(e){} document.documentElement.classList.toggle('dp-nofx', off); }
function stgViewCard(){
  const row=(t,sub,on,fn)=>`<label class="stg-row"><span class="stg-tx"><b>${t}</b><small>${sub}</small></span><span class="swtch"><input type="checkbox" ${on?'checked':''} onchange="${fn}"><span class="swtch-track"><span class="swtch-thumb"></span></span></span></label>`;
  return `<section class="stg-card"><h3>Hiển thị</h3>${row('Tắt hiệu ứng chuyển động','Giúp máy yếu hoặc TV chạy mượt hơn',stgPref('dp_nofx'),'stgSetMotion(this.checked)')}${row('Thu gọn menu bên','Dành thêm chỗ cho nội dung (máy tính)',document.body&&document.body.classList.contains('sb-collapsed'),'toggleSBCollapse()')}</section>`;
}
function stgBackupCard(){
  const r=(t,sub,fn)=>`<button type="button" class="stg-row" onclick="${fn}"><span class="stg-tx"><b>${t}</b><small>${sub}</small></span><span class="stg-go" aria-hidden="true">›</span></button>`;
  return `<section class="stg-card"><h3>Sao lưu dữ liệu</h3>${r('Sao lưu lên Firebase','Mỗi ngày một bản, giữ tối đa 30 bản','stgBackupCloud()')}${r('Tải bản sao về máy','Tệp JSON, không kèm danh sách tài khoản','stgBackupFile()')}</section>`;
}
function stgBackupCloud(){
  if(!isAdmin()) return;
  if(!fbOk()) return showToast('Chưa cấu hình Firebase', true);
  confirm2('Sao lưu dữ liệu','Bản sao lưu của hôm nay (nếu có) sẽ được ghi đè. Tiếp tục?', async ()=>{
    try{ if(!(await runBackupNow())) return showToast('Không có dữ liệu để sao lưu', true); log('Sao lưu dữ liệu','Lên Firebase'); showToast('Đã sao lưu lên Firebase'); }
    catch(e){ showToast('Sao lưu thất bại', true); }
  });
}
async function stgBackupFile(){
  if(!isAdmin()) return;
  try{
    const data=fbOk()?await fbRead('/data'):null;
    if(!data) return showToast('Không đọc được dữ liệu từ Firebase', true);
    const copy=Object.assign({},data); delete copy.users;
    const u=URL.createObjectURL(new Blob([JSON.stringify({ts:Date.now(),data:copy})],{type:'application/json'}));
    const a=document.createElement('a'); a.href=u; a.download='dongphuong-sao-luu-'+todayStr(new Date())+'.json'; a.click(); URL.revokeObjectURL(u);
    log('Sao lưu dữ liệu','Tải tệp về máy');
  }catch(e){ showToast('Không tải được bản sao', true); }
}
function stgJump(title){ const h=[...document.querySelectorAll('.stg-card h3')].find(x=>x.textContent.trim().startsWith(title)); if(h) h.parentElement.scrollIntoView({behavior:'smooth',block:'start'}); }
function stgFindUser(q){ q=q.toLowerCase(); document.querySelectorAll('.stg-users .user-row').forEach(r=>{ r.style.display=r.textContent.toLowerCase().includes(q)?'':'none'; }); }
if(typeof document!=='undefined' && document.documentElement && stgPref('dp_nofx')) document.documentElement.classList.add('dp-nofx');
