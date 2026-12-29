// src/modules/audit/audit-view.js  — tách nguyên văn từ index.html gốc (v2.5.141), KHÔNG đổi logic
// ───────────── (hết phần mô tả — bên dưới là mã GỐC, chuyển nguyên văn) ─────────────


// Nhật ký
const ACT_ICO={'Đăng nhập':'🔑','Đăng xuất':'🚪','Thêm đơn':'🆕','Sửa đơn':'✏️','Xóa đơn':'🗑️','Đang chạy':'⚙️','Xong':'✅','Chờ SX':'⏳','Sửa TK':'👤','Thêm TK':'➕','Xóa TK':'🗑️','Đổi MK':'🔐','Đổi MK TK':'🔐','Chấm công':'🗓️','Thêm người lao động':'➕','Sửa tên người lao động':'✏️','Xóa người lao động':'🗑️','Lưu chấm công':'💾','Tự chốt sổ chấm công':'📦','Kỷ luật':'⚠️','Nghỉ phép':'🏖️'};
// Format before/after thành dạng dễ đọc
function fmtLogChange(obj){
  if(!obj) return '';
  if(typeof obj !== 'object') return String(obj);
  const labelMap = {
    status: v=>({pending:'⏳ Chờ SX',running:'⚙️ Đang chạy',done:'✅ Xong',cutting:'⚙️ Đang chạy'}[v]||v),
    customer: v=>`Khách: ${v}`,
    priority: v=>`Ưu tiên: ${v}`,
    doneQty: v=>`Đã chạy: ${v} thanh`,
    matCodes: v=>v&&v.length?`Mã NL: ${v.join(', ')}`:'',
    note: v=>v?`Ghi chú: ${v}`:'',
    role: v=>({admin:'👑 Admin',staff:'⚙️ Nhân viên',viewer:'👁 Xem'}[v]||v),
    công: v=>`Công: ${v}`,
  };
  return Object.entries(obj)
    .filter(([k,v])=>v!==null&&v!==undefined&&v!=='')
    .map(([k,v])=>{ const f=labelMap[k]; return f?f(v):`${k}: ${Array.isArray(v)?v.join(', '):v}`; })
    .filter(Boolean).join(' · ');
}

let _logSearchQ='', _logUser='', _logCat='', _logDate='';
const LOG_CATS=[['don','Đơn hàng',/đơn|Đang chạy|Xong|Chờ SX|dừng|tiếp tục/i],['cl','Chất lượng, thiết bị',/check|QR|khuôn|bảo trì|máy|CP|kiểm/i],['ns','Nhân sự, công',/công|lương|nghỉ|người|nhân|kỷ luật|lịch/i],['tk','Tài khoản',/đăng|TK|MK/i],['khac','Khác',/./]];
const LOG_FIELDS={status:'Trạng thái',customer:'Khách hàng',priority:'Ưu tiên',doneQty:'Đã sản xuất',qty:'Số lượng',kg:'Khối lượng',note:'Ghi chú',deliveryDate:'Hạn giao',po:'PO',role:'Quyền',value:'Nội dung',matCodes:'Mã nguyên liệu',stage:'Công đoạn',length:'Chiều dài',width:'Rộng',thickness:'Dày',phi:'Phi'};
const logEsc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const logCat=l=>LOG_CATS.find(c=>c[2].test(l.action||''))||LOG_CATS[4];
const logVal=v=>v==null||v===''?'—':typeof v==='object'?JSON.stringify(v):({pending:'Chờ SX',running:'Đang chạy',done:'Xong',paused:'Tạm dừng'}[v]||String(v));
function logChanges(l){
  const b=l.before, a=l.after;
  if(!b && !a) return [];
  if((b&&typeof b!=='object')||(a&&typeof a!=='object')) return [['Nội dung',logVal(b),logVal(a)]];
  return [...new Set(Object.keys(b||{}).concat(Object.keys(a||{})))].map(k=>[LOG_FIELDS[k]||k, logVal((b||{})[k]), logVal((a||{})[k])]).filter(r=>r[1]!==r[2]);
}
function logFiltered(){
  const q=_logSearchQ.toLowerCase();
  return actLog.filter(l=>(!_logUser||l.user===_logUser) && (!_logCat||logCat(l)[0]===_logCat) && (!_logDate||todayStr(new Date(l.ts))===_logDate)
    && (!q||[l.action,l.detail,l.user,l.orderId,JSON.stringify([l.before,l.after])].join(' ').toLowerCase().includes(q)));
}
function logSet(k,v){ if(k==='q')_logSearchQ=v; if(k==='u')_logUser=v; if(k==='c')_logCat=v; if(k==='d')_logDate=v; logPaint(); }
function logPaint(){
  const box=$('logList'); if(!box) return;
  const list=logFiltered(); let day='';
  box.innerHTML=list.length?list.map(l=>{
    const dt=new Date(l.ts), d=dt.toLocaleDateString('vi-VN',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'});
    const head=d!==day?`<h3 class="lg-day">${day=d}</h3>`:'';
    const ch=logChanges(l);
    return `${head}<article class="lg-item ${/xóa|xoá/i.test(l.action)?'del':logCat(l)[0]}"><time>${dt.toLocaleTimeString('vi-VN')}</time><div class="lg-card">
      <div class="lg-top"><span aria-hidden="true">${ACT_ICO[l.action]||'📌'}</span><b>${logEsc(l.action)}</b><span class="lg-tag">${logCat(l)[1]}</span><span class="lg-who">${logEsc(l.user)} · ${({admin:'Admin',staff:'Nhân viên',solieu:'Số liệu'})[l.role]||'Xem'}</span></div>
      ${l.detail?`<p>${logEsc(l.detail)}</p>`:''}${l.orderId?`<small>Mã đơn: ${logEsc(l.orderId)}</small>`:''}
      ${ch.length?`<details><summary>${ch.length} thay đổi</summary><table><tr><th>Mục</th><th>Trước</th><th>Sau</th></tr>${ch.map(r=>`<tr><td>${logEsc(r[0])}</td><td>${logEsc(r[1])}</td><td>${logEsc(r[2])}</td></tr>`).join('')}</table></details>`:''}
    </div></article>`;
  }).join(''):'<div class="empty">Không có thao tác phù hợp</div>';
  $('logCount').textContent=list.length+' / '+actLog.length+' thao tác';
}
function logExport(){
  const cell=v=>{ let s=String(v==null?'':v); if(/^[=+\-@]/.test(s)) s="'"+s; return '"'+s.replace(/"/g,'""')+'"'; };
  const rows=[['Thời gian','Người dùng','Thao tác','Chi tiết','Mã đơn','Thay đổi']].concat(logFiltered().map(l=>[new Date(l.ts).toLocaleString('vi-VN'),l.user,l.action,l.detail,l.orderId,logChanges(l).map(r=>r[0]+': '+r[1]+' → '+r[2]).join('; ')]));
  const u=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\n')],{type:'text/csv'}));
  const x=document.createElement('a'); x.href=u; x.download='nhat-ky-'+todayStr(new Date())+'.csv'; x.click(); URL.revokeObjectURL(u);
}
function renderNhatKy(){
  actLog.forEach(l=>l.read=true); logSave(); updateLogBadge();
  const old=$('logSearch'), focus=old&&document.activeElement===old;
  const today=todayStr(new Date()), td=actLog.filter(l=>todayStr(new Date(l.ts))===today);
  const users=[...new Set(actLog.map(l=>l.user))];
  const stat=(n,t)=>`<div class="lg-stat"><b>${n}</b>${t}</div>`;
  $('mc').innerHTML=`<div class="lg">
    <header class="lg-head"><div><h2>Nhật ký thao tác</h2><span id="logCount"></span></div><div><button onclick="logExport()">Xuất CSV</button>${isAdmin()?'<button onclick="clearLog()">Xoá nhật ký</button>':''}</div></header>
    <div class="lg-stats">${stat(td.length,'Thao tác hôm nay')}${stat(new Set(td.map(l=>l.user)).size,'Người thao tác hôm nay')}${stat(td.filter(l=>/sửa/i.test(l.action)).length,'Lần sửa hôm nay')}${stat(td.filter(l=>/xóa|xoá/i.test(l.action)).length,'Lần xoá hôm nay')}</div>
    <div class="lg-filter">
      <input id="logSearch" type="search" aria-label="Tìm kiếm" placeholder="Tìm thao tác, người dùng, mã đơn..." value="${logEsc(_logSearchQ)}" oninput="logSet('q',this.value)">
      <select aria-label="Người dùng" onchange="logSet('u',this.value)"><option value="">Mọi người dùng</option>${users.map(u=>`<option ${u===_logUser?'selected':''}>${logEsc(u)}</option>`).join('')}</select>
      <select aria-label="Phân hệ" onchange="logSet('c',this.value)"><option value="">Mọi phân hệ</option>${LOG_CATS.map(c=>`<option value="${c[0]}" ${c[0]===_logCat?'selected':''}>${c[1]}</option>`).join('')}</select>
      <input type="date" aria-label="Ngày" value="${_logDate}" onchange="logSet('d',this.value)">
    </div>
    <div id="logList"></div></div>`;
  logPaint();
  if(focus) $('logSearch').focus();
}
function clearLog(){if(guardViewer())return; confirm2('Xoá nhật ký','Xoá toàn bộ nhật ký thao tác?',()=>{ actLog=[]; saveLog(); renderNhatKy(); showToast('Đã xoá nhật ký'); }); }
