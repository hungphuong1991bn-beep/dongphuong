// src/modules/settings/settings-view.js — trung tâm Cài đặt hệ thống
const STG_SECTIONS=[['overview','Tổng quan','🏠',false],['account','Tài khoản của tôi','👤',false],['general','Cài đặt chung','🏢',true],['users','Người dùng & quyền','👥',true],['appearance','Giao diện','🎨',false],['notify','Thông báo','🔔',false],['production','Sản xuất','🏭',false],['data','Dữ liệu & sao lưu','💾',true],['security','Bảo mật','🛡️',true],['integrations','Tích hợp','🔌',true],['system','Hệ thống & bảo trì','🧰',false]];
const STG_INDEX=[['Đổi mật khẩu, hồ sơ, đăng xuất','account'],['Tên doanh nghiệp, logo, địa chỉ, liên hệ, tên hệ thống','general'],['Ngôn ngữ, múi giờ, định dạng, đơn vị','general'],['Thêm tài khoản, vai trò, khoá, mở khoá, phiên đăng nhập, lịch sử đăng nhập','users'],['Màu chủ đạo, cỡ chữ, mật độ bảng, menu, hiệu ứng','appearance'],['Âm thanh, rung, thông báo đơn hàng, thông báo nội bộ','notify'],['Ca làm việc, máy móc, công đoạn, khuôn, check sheet','production'],['Sao lưu, khôi phục, đồng bộ, kiểm tra toàn vẹn, dung lượng','data'],['Mật khẩu, hết phiên, đăng nhập sai, quyền xem nhật ký','security'],['Firebase, GitHub, AI, đồng bộ','integrations'],['Phiên bản, cập nhật, sức khoẻ, hiệu năng, lỗi','system']];
let _stgSec='overview', _stgBase=null, _stgDraft=null, _stgHealth=null, _stgBackups=null, _stgRestore=null, _stgHistory=null, _stgLogins=null, _stgSessions=null, _stgIssues=null;

const stgVisible=()=>STG_SECTIONS.filter(s=>!s[3]||isAdmin());
const stgCard=(title,body,sub)=>`<section class="stg-card"><h3>${title}</h3>${sub?`<p class="stg-sub">${sub}</p>`:''}${body}</section>`;
const stgBtn=(label,fn,cls)=>`<button type="button" class="au-btn ${cls||''}" onclick="${fn}">${label}</button>`;
const stgRow=(t,sub,fn,cls)=>`<button type="button" class="stg-row ${cls||''}" onclick="${fn}"><span class="stg-tx"><b>${t}</b><small>${sub}</small></span><span class="stg-go" aria-hidden="true">›</span></button>`;
const stgKv=rows=>`<dl class="stg-stat">${rows.map(r=>`<div><dt>${r[0]}</dt><dd class="${r[2]||''}">${r[1]}</dd></div>`).join('')}</dl>`;

function stgDraftInit(){ if(!_stgDraft||!stgDirty()){ _stgBase=cfgFill(cfgGet()); _stgDraft=cfgFill(cfgGet()); } }
const stgDirty=()=>_stgDraft?cfgPaths(_stgBase,_stgDraft).length:0;
function stgEdit(path,v){ const [g,k]=path.split('.'); _stgDraft[g][k]=v; stgBar(); }
function stgField(path,label,type,opts){
  const v=cfgAt(_stgDraft,path);
  let el;
  if(type==='select') el=`<select onchange="stgEdit('${path}',this.value)">${opts.map(o=>`<option value="${o[0]}"${o[0]===v?' selected':''}>${o[1]}</option>`).join('')}</select>`;
  else if(type==='check') el=`<input type="checkbox" ${v?'checked':''} onchange="stgEdit('${path}',this.checked)">`;
  else if(type==='number') el=`<input type="number" value="${v}" oninput="stgEdit('${path}',this.value===''?NaN:Number(this.value))">`;
  else el=`<input type="${type||'text'}" maxlength="200" value="${logEsc(v)}" oninput="stgEdit('${path}',this.value)">`;
  return `<label class="stg-field ${type==='check'?'check':''}"><span>${label}</span>${el}</label>`;
}
function stgBar(){
  const b=$('stgBar'); if(!b) return;
  const n=stgDirty(); b.classList.toggle('show', n>0); const t=$('stgBarTxt'); if(t) t.textContent=n+' thay đổi chưa lưu';
}
async function stgSave(){
  const btn=$('stgSaveBtn'); if(btn){ btn.disabled=true; btn.textContent='Đang lưu…'; }
  const r=await cfgSave(_stgBase,_stgDraft);
  showToast((r.ok?'✅ ':'⚠️ ')+r.msg, !r.ok);
  if(r.ok){ _stgDraft=null; _stgHistory=null; }
  if(btn){ btn.disabled=false; btn.textContent='Lưu thay đổi'; }
  renderSettings();
}
async function stgCancel(){ await cfgLoad(); _stgDraft=null; renderSettings(); }
function stgDefaults(group){ confirm2('Khôi phục mặc định','Đưa các mục ở màn hình này về mặc định? Cần bấm "Lưu thay đổi" để áp dụng.',()=>{ _stgDraft[group]=Object.assign({},CFG_DEFAULT[group]); renderSettings(); }); }
function stgLogo(input){
  const f=input.files&&input.files[0]; if(!f) return;
  if(!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>60*1024) return showToast('Logo phải là PNG/JPG/WEBP dưới 60 KB', true);
  const rd=new FileReader(); rd.onload=()=>{ _stgDraft.company.logo=rd.result; renderSettings(); }; rd.readAsDataURL(f);
}
function stgGo(sec){ _stgSec=sec; renderSettings(); const m=$('mainWrap'); if(m) m.scrollTop=0; }
function stgSearch(q){
  q=_stripDiacritics(q.toLowerCase().trim());
  const ok=new Set(STG_INDEX.concat(STG_SECTIONS.map(s=>[s[1],s[0]])).filter(x=>_stripDiacritics(x[0].toLowerCase()).includes(q)).map(x=>x[1]));
  document.querySelectorAll('.stg-menu button').forEach(b=>{ b.style.display=!q||ok.has(b.dataset.s)?'':'none'; });
}

// ── Từng nhóm ──
function stgStatusCard(){
  const on=navigator.onLine, fb=fbOk(), pend=typeof syncPendingTotal==='function'?syncPendingTotal():getDirtyFields().length;
  const at=typeof _lastSyncOkAt!=='undefined'&&_lastSyncOkAt?new Date(_lastSyncOkAt).toLocaleString('vi-VN'):'Chưa ghi nhận';
  let bytes=0; try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); bytes+=(k.length+localStorage.getItem(k).length)*2; } }catch(e){}
  return stgCard('Trạng thái hệ thống', stgKv([['Mạng',on?'Trực tuyến':'Mất mạng',on?'ok':'bad'],['Firebase',fb?'Đã cấu hình':'Chưa cấu hình',fb?'ok':'bad'],['Đồng bộ gần nhất',at],['Chờ đồng bộ',pend+' thay đổi',pend?'bad':'ok'],['Đơn hàng',(DB.orders||[]).length.toLocaleString('vi-VN')],['Tài khoản',(DB.users||[]).length],['Bộ nhớ trên máy',(bytes/1048576).toFixed(2)+' MB'],['Nhật ký chờ gửi',auPending()]]));
}
function stgSecOverview(){
  const u=currentUser, c=cfgGet().company;
  return stgStatusCard()+stgCard('Truy cập nhanh', stgRow('Nhật ký hệ thống','Ai đã làm gì, thay đổi ra sao',"goTab('nhatKy')")+stgVisible().slice(1).map(s=>stgRow(s[2]+' '+s[1], (STG_INDEX.find(x=>x[1]===s[0])||[''])[0], `stgGo('${s[0]}')`)).join(''), logEsc(c.name)+' · '+logEsc(u.name)+' · '+roleLabel(u.role));
}
function stgSecAccount(){
  const u=currentUser;
  return stgCard('Tài khoản và bảo mật', stgRow('Sửa thông tin cá nhân','Họ tên, ảnh đại diện, liên hệ','openEditProfileModal()')+stgRow('Đổi mật khẩu','Bảo vệ tài khoản của bạn',"openModal('passModal');$('cpOld').value='';$('cpNew').value='';$('cpCf').value=''")+stgRow('Đăng xuất','Thoát tài khoản trên thiết bị này',"confirm2('Đăng xuất','Xác nhận đăng xuất?',doLogout)",'danger'), logEsc(u.name)+' (@'+logEsc(u.username)+') · '+roleLabel(u.role));
}
function stgSecGeneral(){
  stgDraftInit(); const c=_stgDraft.company;
  return stgCard('Doanh nghiệp', `<div class="stg-form">${stgField('company.name','Tên doanh nghiệp')}${stgField('company.systemName','Tên hệ thống (tiêu đề trang)')}${stgField('company.taxCode','Mã số thuế')}${stgField('company.address','Địa chỉ')}${stgField('company.phone','Điện thoại','tel')}${stgField('company.email','Email','email')}
      <label class="stg-field"><span>Logo (dưới 60 KB)</span><input type="file" accept="image/png,image/jpeg,image/webp" onchange="stgLogo(this)"></label>
      <div class="stg-logo">${c.logo?`<img src="${logEsc(c.logo)}" alt="Logo">${stgBtn('Dùng logo mặc định',"_stgDraft.company.logo='';renderSettings()")}`:'<small>Đang dùng logo mặc định</small>'}</div></div><div class="stg-foot">${stgBtn('Khôi phục mặc định',"stgDefaults('company')")}</div>`, 'Tên và logo áp dụng cho tiêu đề trang, menu bên và báo cáo nhật ký')
    + stgCard('Định dạng hiện hành', stgKv([['Ngôn ngữ','Tiếng Việt'],['Múi giờ','Theo thiết bị'],['Ngày tháng','vi-VN (ngày/tháng/năm)'],['Số','vi-VN (1.234,5)'],['Tiền tệ','VND'],['Đơn vị đo','kg · mm · thanh']]), 'Các định dạng này đang cố định trong toàn bộ module, chưa thể đổi tại đây')
    + stgHistoryCard();
}
function stgHistoryCard(){
  return stgCard('Lịch sử cấu hình', _stgHistory===null?stgRow('Xem các phiên bản trước','20 bản gần nhất','stgLoadHistory()'):(_stgHistory.length?_stgHistory.map((h,i)=>stgRow(new Date(h.ts).toLocaleString('vi-VN'),'Trước khi '+logEsc(h.by)+' lưu · bấm để nạp lại vào biểu mẫu',`stgUseHistory(${i})`)).join(''):'<p class="stg-sub">Chưa có phiên bản nào</p>'));
}
async function stgLoadHistory(){
  try{ const keys=(await dpShallow('/zz_cfgHistory')).sort().reverse().slice(0,20); _stgHistory=(await Promise.all(keys.map(k=>fbRead('/zz_cfgHistory/'+k)))).filter(Boolean); }
  catch(e){ return showToast('Không tải được lịch sử cấu hình', true); }
  renderSettings();
}
function stgUseHistory(i){ stgDraftInit(); _stgDraft=cfgFill(_stgHistory[i].cfg); renderSettings(); showToast(stgDirty()?'Đã nạp. Kiểm tra rồi bấm "Lưu thay đổi"':'Bản này giống cấu hình hiện tại'); }

function stgSecUsers(){
  const users=DB.users.map(u=>`<div class="user-row"><div class="user-info"><div class="user-name">${roleIcon(u.role)} ${logEsc(u.name)}${u.locked?' <span class="au-badge fail">Đã khoá</span>':''}</div><div class="user-sub">@${logEsc(u.username)} · ${roleLabel(u.role)}${u.lastLoginAt?' · đăng nhập '+new Date(u.lastLoginAt).toLocaleString('vi-VN'):''}</div></div>
    <button class="icon-btn" title="Sửa" onclick="editUser('${logEsc(u.id)}')">✏️</button>${u.id!==currentUser.id?`<button class="icon-btn" title="${u.locked?'Mở khoá':'Khoá'}" onclick="stgLock('${logEsc(u.id)}')">${u.locked?'🔓':'🔒'}</button><button class="icon-btn" title="Buộc đăng xuất mọi thiết bị" onclick="stgKick('${logEsc(u.id)}')">⏏️</button><button class="icon-btn del" title="Xoá" onclick="deleteUser('${logEsc(u.id)}')">🗑</button>`:''}</div>`).join('');
  const M=[['Xem dữ liệu',1,1,1,0],['Tạo đơn hàng mới',1,0,0,0],['Thêm/sửa/xoá nghiệp vụ',1,1,0,0],['Nhập Số liệu',1,1,0,1],['Sửa danh mục/kho Khuôn',1,0,0,0],['Quản lý tài khoản & cấu hình',1,0,0,0]];
  return stgCard(`Tài khoản <span class="stg-count">${DB.users.length}</span>`, `<input class="stg-search" type="search" placeholder="Tìm tài khoản…" aria-label="Tìm tài khoản" oninput="stgFindUser(this.value)"><div class="stg-users">${users}</div>${stgRow('Thêm tài khoản mới','Tạo tài khoản và chọn quyền','openAddUser()')}`)
    + stgCard('Quyền theo vai trò', `<div class="au-wrap"><table class="au-table stg-matrix"><thead><tr><th>Thao tác</th><th>Admin</th><th>Nhân viên</th><th>Xem</th><th>Số liệu</th></tr></thead><tbody>${M.map(r=>`<tr>${r.map((v,i)=>`<td data-l="${['Thao tác','Admin','Nhân viên','Xem','Số liệu'][i]}">${i?(v?'✓':'—'):v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, 'Bảng tóm tắt quyền cố định trong mã nguồn (một số module có quy tắc riêng). Đổi vai trò bằng nút Sửa; chưa hỗ trợ tự định nghĩa vai trò/quyền.')
    + stgCard('Thiết bị đang truy cập', _stgSessions===null?stgRow('Tải danh sách','Theo tín hiệu hoạt động của thiết bị','stgLoadSessions()'):(_stgSessions.length?_stgSessions.map(s=>`<div class="stg-line"><b>${logEsc(s.name||s.user||'?')}</b><small>${deviceInfo(s.device||s.type).label} · ${roleLabel(s.role)}</small></div>`).join(''):'<p class="stg-sub">Không có thiết bị nào</p>'))
    + stgCard('Lịch sử đăng nhập', _stgLogins===null?stgRow('Tải lịch sử','Đăng nhập, đăng xuất, thất bại (30 ngày)','stgLoadLogins()'):stgEvents(_stgLogins));
}
const stgEvents=list=>list.length?list.slice(0,30).map(e=>`<div class="stg-line"><b>${logEsc(e.user)} · ${logEsc(auAct(e))}</b><small>${new Date(e.ts).toLocaleString('vi-VN')} · ${AU_STATUS[e.status||'ok']}${e.reason?' · '+logEsc(e.reason):''} · ${logEsc(e.source||'')}</small></div>`).join(''):'<p class="stg-sub">Chưa có dữ liệu</p>';
async function stgLoadLogins(){ _auF=auDef(); await auLoad(); _stgLogins=auCollect().filter(e=>/Đăng nhập|Đăng xuất/.test(e.action+' '+e.label)).sort((a,b)=>b.ts-a.ts); renderSettings(); }
async function stgLoadSessions(){ try{ _stgSessions=presenceOnlineList(await fbRead('/presence')).map(x=>Array.isArray(x)?x[1]:x); }catch(e){ return showToast('Không đọc được danh sách thiết bị', true); } renderSettings(); }
function stgLock(id){
  if(!isAdmin()) return;
  const u=DB.users.find(x=>x.id===id); if(!u||u.id===currentUser.id) return;
  if(!u.locked && u.role==='admin' && DB.users.filter(x=>x.role==='admin'&&!x.locked).length<=1) return showToast('Phải còn ít nhất 1 Admin hoạt động', true);
  confirm2(u.locked?'Mở khoá tài khoản':'Khoá tài khoản', `${u.locked?'Mở khoá':'Khoá'} tài khoản "${u.name}"?`, ()=>{ u.locked=!u.locked; saveUsers(); renderSettings(); });
}
function stgKick(id){
  if(!isAdmin()) return;
  const u=DB.users.find(x=>x.id===id); if(!u) return;
  confirm2('Kết thúc phiên', `Đăng xuất "${u.name}" khỏi mọi thiết bị đang mở?`, ()=>{ u.forceLogoutAt=Math.max(Date.now(), Number(u.forceLogoutAt||0)+1); saveUsers(); showToast('Đã gửi lệnh đăng xuất'); });
}
function stgFindUser(q){ q=q.toLowerCase(); document.querySelectorAll('.stg-users .user-row').forEach(r=>{ r.style.display=r.textContent.toLowerCase().includes(q)?'':'none'; }); }

function stgPref(k){ try{ return localStorage.getItem(k)==='1'; }catch(e){ return false; } }
function stgSetMotion(off){ try{ localStorage.setItem('dp_nofx', off?'1':'0'); }catch(e){} document.documentElement.classList.toggle('dp-nofx', off); }
function stgMenuToggle(tab,show){ const h=new Set(prefGet().hidden); show?h.delete(tab):h.add(tab); prefSet('hidden',[...h]); }
function stgSecAppearance(){
  const p=prefGet();
  const chk=(t,on,fn)=>`<label class="stg-field check"><span>${t}</span><input type="checkbox" ${on?'checked':''} onchange="${fn}"></label>`;
  const sel=(t,v,opts,fn)=>`<label class="stg-field"><span>${t}</span><select onchange="${fn}">${opts.map(o=>`<option value="${o[0]}"${String(o[0])===String(v)?' selected':''}>${o[1]}</option>`).join('')}</select></label>`;
  const items=[...document.querySelectorAll('.sb-item')].filter(x=>x.id.startsWith('sbi-')&&x.id!=='sbi-settings').map(x=>[x.id.slice(4), x.title.replace(/[🆕!]|\(Audit\)/g,'').trim()]);
  return stgCard('Tuỳ chọn cá nhân', `<div class="stg-form">${sel('Màu chủ đạo',p.accent,[['','Mặc định'],['#2856d6','Xanh dương'],['#0c7a54','Xanh lá'],['#6c3fc5','Tím'],['#b4530a','Cam đất']],"prefSet('accent',this.value)")}${sel('Cỡ chữ nội dung',p.zoom,[[90,'Nhỏ'],[100,'Mặc định'],[110,'Lớn'],[120,'Rất lớn']],"prefSet('zoom',Number(this.value))")}${chk('Bảng dữ liệu gọn (dày hàng)',p.dense,"prefSet('dense',this.checked)")}${chk('Tắt hiệu ứng chuyển động',stgPref('dp_nofx'),'stgSetMotion(this.checked)')}${chk('Thu gọn menu bên (máy tính)',document.body.classList.contains('sb-collapsed'),'toggleSBCollapse()')}</div><div class="stg-foot">${stgBtn('Khôi phục mặc định',"prefReset();stgSetMotion(false);renderSettings()")}</div>`, 'Áp dụng ngay, lưu theo tài khoản trên thiết bị này. Giao diện tối chưa được hỗ trợ.')
    + stgCard('Mục hiển thị trên menu', `<div class="stg-form">${items.map(i=>chk(logEsc(i[1]), !p.hidden.includes(i[0]), `stgMenuToggle('${i[0]}',this.checked)`)).join('')}</div>`, 'Chỉ ẩn khỏi menu của bạn, không thay đổi quyền')
    + stgCard('Dashboard', stgRow('Mở Tổng quan để sắp xếp bố cục','Dùng công cụ bố cục sẵn có trên Tổng quan',"goTab('dashboard')"));
}
function stgSetNotify(t,v){ const n=Object.assign({},prefGet().notify); n[t]=v; prefSet('notify',n); }
function stgSecNotify(){
  const p=prefGet(), T=[['order_new','Đơn hàng mới'],['order_done','Đơn hoàn thành'],['order_run','Sản xuất: bắt đầu/tiếp tục chạy'],['order_pause','Sản xuất: tạm dừng'],['broadcast','Thông báo nội bộ'],['system','Cảnh báo hệ thống/AI'],['warning','Cảnh báo dữ liệu Số liệu']];
  const chk=(t,on,fn)=>`<label class="stg-field check"><span>${t}</span><input type="checkbox" ${on?'checked':''} onchange="${fn}"></label>`;
  return stgCard('Chuông và rung', `<div class="stg-form">${chk('Âm thanh thông báo',notifSoundOn,'toggleNotifSound(this.checked)')}${chk('Rung điện thoại',notifVibrateOn,'toggleNotifVibrate(this.checked)')}</div>${stgRow('Thử chuông và rung','Phát thử để kiểm tra thiết bị','testNotifAlert()')}`)
    + stgCard('Theo loại thông báo', `<div class="stg-form">${T.map(t=>`<label class="stg-field"><span>${t[1]}</span><select onchange="stgSetNotify('${t[0]}',this.value)">${[['high','Ưu tiên cao (chuông + hiện)'],['normal','Thường (hiện, ít chuông)'],['off','Tắt']].map(o=>`<option value="${o[0]}"${dpNotifLevel(t[0])===o[0]?' selected':''}>${o[1]}</option>`).join('')}</select></label>`).join('')}</div>`, 'Chỉ liệt kê loại mà hệ thống đang phát. Thông báo kho, chất lượng, nhân sự, quá hạn chưa có nguồn phát.')
    + (isAdmin()?stgCard('Thông báo nội bộ', stgRow('Viết thông báo cho cả nhóm','Hiện trên thiết bị của mọi người','openAnnounce()')+stgRow('Xoá thông báo đang hiện','Gỡ thông báo hiện tại','clearAnnounce()')):'');
}
function stgSecProduction(){
  return stgCard('Thiết lập sản xuất hiện có', stgRow('Ca làm việc & lịch','Cấu hình ca, phân ca, giờ làm',"goTab('lichLamViec')")+stgRow('Máy & công đoạn','Phân công máy trong Kế hoạch SX',"goTab('keHoach')")+stgRow('Khuôn','Danh mục và số lượng khuôn',"goTab('khuon')")+stgRow('Mẫu Check Sheet thiết bị','Hạng mục và tiêu chuẩn kiểm tra',"goTab('checkSheet')")+stgRow('Chất lượng (ControlPlan)','Tiêu chuẩn và phân quyền phê duyệt',"goTab('controlPlan')"), 'Các thiết lập này được quản lý ngay trong module tương ứng, không tạo bản trùng tại đây')
    + stgCard('Danh mục cố định', stgKv([['Công đoạn',STAGES.map(s=>s.label).join(' → ')],['Số máy',MACHINES.length]]), 'Được định nghĩa trong mã nguồn; chưa chỉnh được trên giao diện');
}
function stgSecData(){
  stgDraftInit();
  const list=_stgBackups===null?stgRow('Xem lịch sử sao lưu','Các bản trên Firebase','stgLoadBackups()'):(_stgBackups.length?_stgBackups.map((b,i)=>stgRow(logEsc(b.key),b.label+' · bấm để kiểm tra trước khi khôi phục',`stgPickCloud(${i})`)).join(''):'<p class="stg-sub">Chưa có bản sao lưu</p>');
  let pv='';
  if(_stgRestore){
    const d=_stgRestore.data;
    pv=stgCard('Kiểm tra bản sao trước khi khôi phục', `<div class="au-wrap"><table class="au-table"><thead><tr><th>Nhánh</th><th>Hiện tại</th><th>Trong bản sao</th></tr></thead><tbody>${bkKeys(d).map(k=>`<tr><td data-l="Nhánh">${k}</td><td data-l="Hiện tại">${dpList(DB[k]).length||'—'}</td><td data-l="Bản sao">${dpList(d[k]).length}</td></tr>`).join('')}</tbody></table></div>
      <p class="stg-sub">⚠️ Các nhánh trên sẽ bị thay bằng bản sao. Tài khoản không bị đụng tới. Một bản an toàn của dữ liệu hiện tại được lưu trước. Hãy đảm bảo các máy khác đã đồng bộ và tạm ngừng nhập liệu.</p>
      <div class="stg-form"><label class="stg-field"><span>Gõ KHOI PHUC để xác nhận</span><input id="stgRsTxt" autocomplete="off"></label></div><div class="stg-foot">${stgBtn('Huỷ','_stgRestore=null;renderSettings()')}${stgBtn('Khôi phục dữ liệu','stgDoRestore()','primary')}</div>`);
  }
  return stgStatusCard()
    + stgCard('Sao lưu', stgRow('Sao lưu lên Firebase ngay','Mỗi ngày một bản, giữ tối đa 30 bản','stgBackupCloud()')+stgRow('Tải bản sao về máy','Tệp JSON, không kèm danh sách tài khoản','stgBackupFile()')+`<div class="stg-form">${stgField('backup.auto','Tự động sao lưu mỗi 24 giờ (khi máy Admin đang mở)','check')}</div>`)
    + stgCard('Khôi phục', list+`<div class="stg-form"><label class="stg-field"><span>Hoặc chọn tệp JSON đã tải</span><input type="file" accept="application/json,.json" onchange="stgPickFile(this)"></label></div>`) + pv
    + stgCard('Kiểm tra toàn vẹn', stgRow('Kiểm tra dữ liệu ngay','Trùng mã, thiếu trường, tài khoản bất thường','_stgIssues=dpIntegrity(DB);renderSettings()')+(_stgIssues===null?'':_stgIssues.length?_stgIssues.map(x=>`<div class="stg-line">⚠️ ${logEsc(x)}</div>`).join(''):'<div class="stg-line">✅ Không phát hiện vấn đề</div>')+stgRow('Trạng thái đồng bộ & lỗi','Xem chi tiết và thử gửi lại','syncStatusOpen()'));
}
async function stgLoadBackups(){ try{ _stgBackups=await bkListCloud(); }catch(e){ return showToast('Không tải được danh sách: '+e.message, true); } renderSettings(); }
function stgSetRestore(obj){ const bad=bkValidate(obj); if(bad) return showToast('⚠️ '+bad, true); _stgRestore=obj; renderSettings(); }
async function stgPickCloud(i){ try{ stgSetRestore(await fbRead(_stgBackups[i].path)); }catch(e){ showToast('Không đọc được bản sao', true); } }
function stgPickFile(inp){ const f=inp.files&&inp.files[0]; if(!f) return; const rd=new FileReader(); rd.onload=()=>{ try{ stgSetRestore(JSON.parse(rd.result)); }catch(e){ showToast('⚠️ Tệp JSON không hợp lệ', true); } }; rd.readAsText(f); }
async function stgDoRestore(){
  if(($('stgRsTxt').value||'').trim().toUpperCase()!=='KHOI PHUC') return showToast('Chưa gõ đúng cụm xác nhận', true);
  const obj=_stgRestore; _stgRestore=null;
  try{ showToast('⏳ Đang tạo bản an toàn và khôi phục…'); await bkRestore(obj); showToast('✅ Đã khôi phục, đang tải lại…'); setTimeout(()=>location.reload(),1200); }
  catch(e){ showToast('❌ '+e.message, true); auditEvent({action:'Khôi phục', module:'Hệ thống', status:'fail', reason:e.message, sec:true}); renderSettings(); }
}
function stgBackupCloud(){
  if(!isAdmin()) return;
  if(!fbOk()) return showToast('Chưa cấu hình Firebase', true);
  confirm2('Sao lưu dữ liệu','Bản sao lưu của hôm nay (nếu có) sẽ được ghi đè. Tiếp tục?', async ()=>{
    try{ if(!(await runBackupNow())) return showToast('Không có dữ liệu để sao lưu', true); log('Sao lưu dữ liệu','Lên Firebase'); _stgBackups=null; showToast('Đã sao lưu lên Firebase'); renderSettings(); }
    catch(e){ showToast('Sao lưu thất bại', true); auditEvent({action:'Sao lưu', module:'Hệ thống', status:'fail', reason:e.message}); }
  });
}
async function stgBackupFile(){
  if(!isAdmin()) return;
  try{
    const data=fbOk()?await fbRead('/data'):null;
    if(!data) return showToast('Không đọc được dữ liệu từ Firebase', true);
    const copy=Object.assign({},data); delete copy.users;
    auSave(new Blob([JSON.stringify({ts:Date.now(),data:copy})],{type:'application/json'}), 'dongphuong-sao-luu-'+auToday(0)+'.json');
    log('Sao lưu dữ liệu','Tải tệp về máy');
  }catch(e){ showToast('Không tải được bản sao', true); auditEvent({action:'Sao lưu', module:'Hệ thống', status:'fail', reason:e.message}); }
}
function stgSecSecurity(){
  stgDraftInit();
  const sc=[['all','Xem toàn bộ'],['own','Chỉ thao tác của mình'],['none','Không được xem']];
  return stgCard('Mật khẩu và đăng nhập', `<div class="stg-form">${stgField('security.minPass','Độ dài mật khẩu tối thiểu','number')}${stgField('security.requireMix','Bắt buộc có cả chữ và số','check')}${stgField('security.maxFails','Số lần sai trước khi khoá tạm','number')}${stgField('security.lockSec','Thời gian khoá đầu tiên (giây)','number')}${stgField('security.idleMin','Hết phiên sau (phút không thao tác, 0 = tắt)','number')}</div><div class="stg-foot">${stgBtn('Khôi phục mặc định',"stgDefaults('security')")}</div>`, 'Mật khẩu áp dụng khi tạo/đổi mới. Các giới hạn được kiểm tra trên thiết bị (hệ thống chưa có máy chủ riêng).')
    + stgCard('Quyền xem nhật ký', `<div class="stg-form">${stgField('audit.staffScope','Nhân viên','select',sc)}${stgField('audit.viewerScope','Chỉ xem / Số liệu','select',sc)}</div>`, 'Quản trị viên luôn xem toàn bộ. Không ai xoá hoặc sửa được nhật ký từ giao diện.')
    + stgCard('Cảnh báo bảo mật gần đây', _stgLogins===null?stgRow('Tải dữ liệu','Đăng nhập thất bại, thiết bị mới, từ chối quyền','stgLoadSec()'):stgEvents(_stgLogins.filter(e=>e.sec)))
    + stgHistoryCard();
}
async function stgLoadSec(){ _auF=auDef(); await auLoad(); _stgLogins=auCollect().sort((a,b)=>b.ts-a.ts); renderSettings(); }
function stgSecIntegrations(){
  const h=_stgHealth||[], st=n=>{ const x=h.find(y=>y.name.startsWith(n)); return x?[(x.ok?'✅ ':x.ok===false?'❌ ':'➖ ')+logEsc(x.detail)+' · '+new Date(x.at).toLocaleTimeString('vi-VN'), x.ok?'ok':x.ok===false?'bad':'']:['Chưa kiểm tra','']; };
  return stgCard('Dịch vụ đang dùng', stgKv([['Firebase Authentication',...st('Xác thực')],['Firebase Realtime Database (lưu trữ & đồng bộ)',...st('Đọc')],['GitHub / phiên bản triển khai',...st('GitHub')],['AI Copilot',aiApiEnabled()?'Đang bật':'Chưa cấu hình']])+`<div class="stg-foot">${stgBtn('Kiểm tra kết nối','stgCheck()','primary')}</div>`, 'Không hiển thị API key hay thông tin xác thực')
    + stgCard('Cấu hình', stgRow('Firebase Sync','Đổi địa chỉ đồng bộ trên máy này',"$('fbSetup').style.display='flex';$('fbUrlInp').value=localStorage.getItem(FB_KEY)||''")+stgRow('AI Copilot nâng cao','Khoá được nhập trong hộp thoại riêng',"$('aiSetup').style.display='flex';$('aiKeyInp').value=localStorage.getItem(AI_API_KEY_LS)||''"));
}
async function stgCheck(){
  showToast('⏳ Đang kiểm tra…'); _stgHealth=await dpHealth();
  const bad=_stgHealth.filter(x=>x.ok===false).length;
  auditEvent({action:'Kiểm tra hệ thống', module:'Hệ thống', status:'ok', detail:bad?bad+' mục cần chú ý':'Tất cả đạt'});
  renderSettings();
}
function stgSecSystem(){
  const nav=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0], mem=performance.memory;
  return stgCard('Phiên bản ứng dụng', `<div class="ver-card" id="verCardWrap">${buildVersionCard()}</div>`)
    + stgStatusCard()
    + stgCard('Kiểm tra sức khoẻ', (_stgHealth?_stgHealth.map(x=>`<div class="stg-line"><b>${x.ok?'✅':x.ok===false?'❌':'➖'} ${x.name}</b><small>${logEsc(x.detail)}</small></div>`).join(''):'')+`<div class="stg-foot">${_stgHealth?stgBtn('Tải báo cáo','stgReport()'):''}${stgBtn('Kiểm tra ngay','stgCheck()','primary')}</div>`)
    + stgCard('Hiệu năng & môi trường', stgKv([['Tải trang',nav&&nav.duration?(nav.duration/1000).toFixed(1)+' giây':'—'],['Bộ nhớ JS',mem?(mem.usedJSHeapSize/1048576).toFixed(0)+' MB':'Trình duyệt không cung cấp'],['Địa chỉ',logEsc(location.host||'tệp cục bộ')],['Lỗi trong phiên',_dpErrors.length]]))
    + stgCard('Lịch sử cập nhật', stgKv([['Bản đang chạy',(_versionInfo&&_versionInfo.version)||APP_VERSION],['Cập nhật lúc',_versionInfo&&_versionInfo.updatedAt?new Date(_versionInfo.updatedAt).toLocaleString('vi-VN'):'—']]), 'Chi tiết thay đổi xem trong CHANGELOG của repository');
}
function stgReport(){ auSave(new Blob([(_stgHealth||[]).map(x=>`${x.ok?'ĐẠT':x.ok===false?'LỖI':'BỎ QUA'}\t${x.name}\t${x.detail}`).join('\n')],{type:'text/plain;charset=utf-8'}), 'kiem-tra-he-thong-'+auToday(0)+'.txt'); }

function renderSettings(){
  if(!currentUser) return;
  if(!stgVisible().some(s=>s[0]===_stgSec)) _stgSec='overview';
  const body={overview:stgSecOverview,account:stgSecAccount,general:stgSecGeneral,users:stgSecUsers,appearance:stgSecAppearance,notify:stgSecNotify,production:stgSecProduction,data:stgSecData,security:stgSecSecurity,integrations:stgSecIntegrations,system:stgSecSystem}[_stgSec]();
  $('mc').innerHTML=`<div class="stg">
    <header class="stg-hero"><div class="stg-who"><h2>Cài đặt hệ thống</h2><p>Quản trị doanh nghiệp, người dùng, dữ liệu và bảo mật tại một nơi</p></div><input class="stg-q" type="search" placeholder="Tìm cài đặt…" aria-label="Tìm cài đặt" oninput="stgSearch(this.value)"></header>
    <div class="stg-layout"><nav class="stg-menu" aria-label="Danh mục cài đặt">${stgVisible().map(s=>`<button type="button" data-s="${s[0]}" class="${s[0]===_stgSec?'on':''}" onclick="stgGo('${s[0]}')"><span aria-hidden="true">${s[2]}</span> ${s[1]}</button>`).join('')}</nav>
      <div class="stg-main">${body}</div></div>
    <div class="stg-savebar" id="stgBar"><span id="stgBarTxt"></span>${stgBtn('Huỷ thay đổi','stgCancel()')}<button type="button" class="au-btn primary" id="stgSaveBtn" onclick="stgSave()">Lưu thay đổi</button></div></div>`;
  stgBar();
  if(_stgSec==='system'){ updateVerConnDot(); refreshCacheStorageEstimate(); }
}
if(typeof document!=='undefined' && document.documentElement && stgPref('dp_nofx')) document.documentElement.classList.add('dp-nofx');
