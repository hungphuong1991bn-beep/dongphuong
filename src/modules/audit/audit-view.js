// src/modules/audit/audit-view.js — giao diện Nhật ký hệ thống
const ACT_ICO={'Đăng nhập':'🔑','Đăng xuất':'🚪','Thêm đơn':'🆕','Sửa đơn':'✏️','Xóa đơn':'🗑️','Đang chạy':'⚙️','Xong':'✅','Chờ SX':'⏳','Sửa TK':'👤','Thêm TK':'➕','Xóa TK':'🗑️','Đổi MK':'🔐','Đổi MK TK':'🔐','Chấm công':'🗓️','Thêm người lao động':'➕','Sửa tên người lao động':'✏️','Xóa người lao động':'🗑️','Lưu chấm công':'💾','Tự chốt sổ chấm công':'📦','Kỷ luật':'⚠️','Nghỉ phép':'🏖️'};
function fmtLogChange(obj){
  if(!obj) return '';
  if(typeof obj !== 'object') return String(obj);
  return Object.keys(obj).filter(k=>obj[k]!==null&&obj[k]!==undefined&&obj[k]!=='').map(k=>(DPAudit.LABEL[k]||k)+': '+DPAudit.val(k,obj[k])).join(' · ');
}
const logEsc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const AU_ROLE={admin:'Quản trị viên',staff:'Nhân viên',viewer:'Chỉ xem',solieu:'Số liệu'};
const AU_STATUS={ok:'Thành công',fail:'Thất bại',denied:'Bị từ chối'};
const AU_SENSITIVE=['Tài khoản','Nhân sự','Bảo mật','Cài đặt'];

const auToday=(off)=>{ const d=new Date(); d.setDate(d.getDate()-(off||0)); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const auYmd=ts=>{ const d=new Date(ts); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const auDef=()=>({from:auToday(30), to:auToday(0), user:'', module:'', action:'', status:'', obj:'', text:'', q:''});
let _auF=auDef(), _auSort={k:'ts',d:-1}, _auPage=1, _auSize=25, _auMode='table', _auRows=[], _auAll=[], _auBusy=false, _auErr='';
const _auRemote=new Map(); let _auMonths=null;

function auScope(){
  if(typeof currentUser==='undefined'||!currentUser) return 'none';
  if(isAdmin()) return 'all';
  const c=typeof cfgGet==='function'?cfgGet().audit:{staffScope:'all',viewerScope:'all'};
  return currentUser.role==='staff'?c.staffScope:c.viewerScope;
}
function auCanDetail(e){ return isAdmin() || AU_SENSITIVE.indexOf(e.module)<0 || e.userId===currentUser.id; }

async function auLoad(){
  _auErr='';
  if(!fbOk()) { _auErr='Chưa cấu hình Firebase: chỉ hiển thị nhật ký trên máy này.'; return; }
  _auBusy=true; auPaint();
  try{
    await auFlush();
    const r=await fetch(await fbAppendAuth(fbUrl()+AUDIT_PATH+'.json?shallow=true'), {cache:'no-store'});
    if(!r.ok) throw new Error('HTTP '+r.status);
    const keys=Object.keys(await r.json()||{});
    const a=(_auF.from||'0000').slice(0,7), b=(_auF.to||'9999').slice(0,7), now=DPAudit.monthKey(Date.now());
    _auMonths=_auMonths||new Set();
    for(const m of keys.filter(k=>k>=a&&k<=b).sort()){
      if(_auMonths.has(m) && m!==now) continue;
      const data=await fbRead(AUDIT_PATH+'/'+m);
      for(const ev of Object.values(data||{})){
        if(!ev||!ev.id) continue;
        ev.bad=!!ev.h && (await DPAudit.hash(ev))!==ev.h;
        _auRemote.set(ev.id, ev);
      }
      _auMonths.add(m);
    }
  }catch(e){ _auErr='Không tải được nhật ký từ máy chủ ('+(e.message||e)+'). Đang hiển thị dữ liệu trên máy.'; }
  _auBusy=false;
}
function auLegacy(l){
  const c=DPAudit.classify(l.action);
  const obj=v=>!v?null:typeof v==='object'?v:{'Nội dung':v};
  return {id:l.id, ts:l.ts, user:l.user, userId:l.userId, role:l.role, username:'', action:c.type, label:l.action, module:c.module, entity:l.orderId?'Đơn hàng':'', objectId:l.orderId||'', objectName:'', detail:l.detail, changes:(l.before||l.after)?DPAudit.changes(obj(l.before),obj(l.after)):[], status:'ok', reason:'', source:'Bản ghi cũ'};
}
function auCollect(){
  const m=new Map();
  actLog.forEach(l=>{ if(l&&l.id) m.set(l.id, auLegacy(l)); });
  _auRemote.forEach((v,k)=>m.set(k,v));
  auQueue().forEach(e=>{ if(!m.has(e.id)||m.get(e.id).source==='Bản ghi cũ') m.set(e.id,Object.assign({pending:true},e)); });
  let list=[...m.values()];
  const s=auScope();
  if(s==='none') return [];
  if(s==='own') list=list.filter(e=>e.userId===currentUser.id);
  return list.map(e=>Object.assign({changes:[]},e));
}
function auMatch(e,f){
  const d=auYmd(e.ts), low=s=>_stripDiacritics(String(s||'').toLowerCase());
  if(f.from&&d<f.from) return false;
  if(f.to&&d>f.to) return false;
  if(f.user&&e.user!==f.user) return false;
  if(f.module&&e.module!==f.module) return false;
  if(f.action&&e.action!==f.action) return false;
  if(f.status&&(e.status||'ok')!==f.status) return false;
  if(f.obj&&!low(e.objectId+' '+e.objectName).includes(low(f.obj))) return false;
  const content=[e.label,e.detail,e.reason].concat(auCanDetail(e)?(e.changes||[]).map(c=>c.f+' '+c.b+' '+c.a):[]).join(' ');
  if(f.text&&!low(content).includes(low(f.text))) return false;
  if(f.q&&!low([e.user,e.username,e.module,e.action,e.entity,e.objectId,e.objectName,content].join(' ')).includes(low(f.q))) return false;
  return true;
}
const auObj=e=>[e.entity, e.objectName||e.objectId].filter(Boolean).join(': ')||'—';
const auAct=e=>e.label||e.action;

function auStats(rows){
  const today=auToday(0);
  return [['Tổng hoạt động',rows.length],['Hoạt động hôm nay',rows.filter(e=>auYmd(e.ts)===today).length],
    ['Thành công',rows.filter(e=>(e.status||'ok')==='ok').length,'ok'],['Thất bại',rows.filter(e=>(e.status||'ok')!=='ok').length,'bad'],
    ['Người dùng hoạt động',new Set(rows.filter(e=>e.userId).map(e=>e.userId)).size],['Cảnh báo bảo mật',rows.filter(e=>e.sec&&(e.status!=='ok'||e.action==='Cảnh báo')||e.bad).length,'warn']];
}
function auSet(k,v){ _auF[k]=v; _auPage=1; if(k==='from'||k==='to') auLoad().then(auPaint); else auPaint(); }
function auReset(){ _auF=auDef(); _auPage=1; renderNhatKy(); }
function auSortBy(k){ _auSort={k, d:_auSort.k===k?-_auSort.d:(k==='ts'?-1:1)}; auPaint(); }
function auGo(p){ _auPage=p; auPaint(); }
function auMode(m){ _auMode=m; auPaint(); }
function auSetSize(n){ _auSize=+n; _auPage=1; auPaint(); }
function auFillSelect(id, values, cur, all, labels){
  const el=$(id); if(!el) return;
  el.innerHTML=`<option value="">${all}</option>`+values.map(v=>`<option value="${logEsc(v)}"${v===cur?' selected':''}>${logEsc(labels?labels[v]||v:v)}</option>`).join('');
}
function auPaint(){
  const box=$('auBody'); if(!box) return;
  _auAll=auCollect();
  const uniq=k=>[...new Set(_auAll.map(e=>e[k]).filter(Boolean))].sort();
  auFillSelect('auUser',uniq('user'),_auF.user,'Mọi người thực hiện');
  auFillSelect('auModule',uniq('module'),_auF.module,'Mọi module');
  auFillSelect('auAction',uniq('action'),_auF.action,'Mọi loại thao tác');
  const key={ts:e=>e.ts,user:e=>e.user,module:e=>e.module,action:auAct,obj:auObj,status:e=>e.status||'ok'}[_auSort.k];
  _auRows=_auAll.filter(e=>auMatch(e,_auF)).sort((a,b)=>{ const x=key(a),y=key(b); return (x<y?-1:x>y?1:0)*_auSort.d || b.ts-a.ts; });
  $('auStats').innerHTML=auStats(_auRows).map(s=>`<div class="au-stat ${s[2]||''}"><small>${s[0]}</small><b>${s[1].toLocaleString('vi-VN')}</b></div>`).join('');
  const pages=Math.max(1,Math.ceil(_auRows.length/_auSize)); _auPage=Math.min(_auPage,pages);
  const start=(_auPage-1)*_auSize, rows=_auRows.slice(start,start+_auSize);
  const pend=auPending();
  $('auNote').innerHTML=[_auBusy?'⏳ Đang tải…':'', _auErr?'⚠️ '+logEsc(_auErr):'', pend?`${pend} sự kiện đang chờ gửi lên máy chủ${_auLastError?' (lỗi: '+logEsc(_auLastError)+')':''}`:''].filter(Boolean).join(' · ');
  const badge=e=>`<span class="au-badge ${e.status||'ok'}">${AU_STATUS[e.status||'ok']}</span>${e.pending?' <span title="Chưa gửi lên máy chủ">🕓</span>':''}${e.bad?' <span class="au-badge fail">Sai mã băm</span>':''}`;
  const time=e=>new Date(e.ts).toLocaleString('vi-VN');
  if(!rows.length){ box.innerHTML=`<div class="au-empty">${_auBusy?'Đang tải nhật ký…':'Không có hoạt động phù hợp với bộ lọc'}</div>`; }
  else if(_auMode==='timeline'){
    let day='';
    box.innerHTML='<div class="au-tl">'+rows.map(e=>{ const d=new Date(e.ts).toLocaleDateString('vi-VN',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'}); const h=d!==day?`<h4>${day=d}</h4>`:'';
      return `${h}<button type="button" class="au-tl-item ${e.status||'ok'}" onclick="auDetail('${logEsc(e.id)}')"><time>${new Date(e.ts).toLocaleTimeString('vi-VN')}</time><b>${logEsc(e.user)}</b> · ${logEsc(auAct(e))} <span class="au-mod">${logEsc(e.module)}</span><small>${logEsc(auObj(e))}</small></button>`; }).join('')+'</div>';
  } else {
    const th=(t,k)=>`<th><button type="button" onclick="auSortBy('${k}')">${t}${_auSort.k===k?(_auSort.d>0?' ▲':' ▼'):''}</button></th>`;
    box.innerHTML=`<div class="au-wrap"><table class="au-table"><thead><tr><th>STT</th>${th('Thời gian','ts')}${th('Người thực hiện','user')}${th('Module','module')}${th('Hoạt động','action')}${th('Đối tượng','obj')}${th('Kết quả','status')}<th>Chi tiết</th></tr></thead><tbody>`+
      rows.map((e,i)=>`<tr><td data-l="STT">${start+i+1}</td><td data-l="Thời gian" class="au-nw">${time(e)}</td><td data-l="Người thực hiện"><b>${logEsc(e.user)}</b><small>${AU_ROLE[e.role]||''}</small></td><td data-l="Module"><span class="au-mod">${logEsc(e.module)}</span></td><td data-l="Hoạt động"><b>${logEsc(auAct(e))}</b>${e.detail?`<small>${logEsc(String(e.detail).slice(0,90))}</small>`:''}</td><td data-l="Đối tượng">${logEsc(auObj(e))}</td><td data-l="Kết quả">${badge(e)}</td><td data-l="Chi tiết"><button type="button" class="au-btn" onclick="auDetail('${logEsc(e.id)}')">Xem${(e.changes||[]).length?' ('+e.changes.length+')':''}</button></td></tr>`).join('')+'</tbody></table></div>';
  }
  $('auPager').innerHTML=`<span>${_auRows.length?start+1:0}–${start+rows.length} / ${_auRows.length}</span><button type="button" class="au-btn" ${_auPage<=1?'disabled':''} onclick="auGo(${_auPage-1})">‹ Trước</button><span>Trang ${_auPage}/${pages}</span><button type="button" class="au-btn" ${_auPage>=pages?'disabled':''} onclick="auGo(${_auPage+1})">Sau ›</button><select aria-label="Số dòng mỗi trang" onchange="auSetSize(this.value)">${[25,50,100].map(n=>`<option value="${n}"${n===_auSize?' selected':''}>${n} dòng</option>`).join('')}</select>`;
}
function auCloseDetail(){ const m=$('auModal'); if(m) m.remove(); }
function auDetail(id){
  const e=_auAll.find(x=>x.id===id); if(!e) return;
  auCloseDetail();
  const row=(k,v)=>`<div><dt>${k}</dt><dd>${logEsc(v||'—')}</dd></div>`;
  const ch=e.changes||[];
  const hist=e.objectId?_auAll.filter(x=>x.objectId===e.objectId).sort((a,b)=>b.ts-a.ts):[];
  const m=document.createElement('div'); m.id='auModal'; m.className='au-modal';
  m.onclick=ev=>{ if(ev.target===m) auCloseDetail(); };
  m.innerHTML=`<div class="au-dialog" role="dialog" aria-modal="true" aria-label="Chi tiết hoạt động"><header><h3>${logEsc(auAct(e))}</h3><button type="button" class="au-btn" onclick="auCloseDetail()">Đóng</button></header>
    <dl class="au-dl">${row('Mã sự kiện',e.id)}${row('Thời gian',new Date(e.ts).toLocaleString('vi-VN'))}${row('Người thực hiện',e.user)}${row('Tài khoản',e.username)}${row('Vai trò',AU_ROLE[e.role]||e.role)}${row('Module',e.module)}${row('Loại thao tác',e.action)}${row('Đối tượng',auObj(e))}${row('Mã đối tượng',e.objectId)}${row('Trạng thái',AU_STATUS[e.status||'ok'])}${e.reason?row('Lý do thất bại',e.reason):''}${row('Nguồn',e.source)}${row('Nội dung',e.detail)}</dl>
    ${!auCanDetail(e)?'<p class="au-empty">Giá trị trước/sau của module này chỉ Quản trị viên được xem.</p>':ch.length?`<div class="au-wrap"><table class="au-diff"><thead><tr><th>Trường thay đổi</th><th>Giá trị trước</th><th>Giá trị sau</th></tr></thead><tbody>${ch.map(c=>`<tr><td>${logEsc(c.f)}</td><td class="old">${logEsc(c.b||'∅')}</td><td class="new">${logEsc(c.a||'∅')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="au-empty">Thao tác này không kèm giá trị trước/sau.</p>'}
    ${hist.length>1?`<h4>Lịch sử đối tượng (${hist.length})</h4><div class="au-tl">${hist.slice(0,50).map(x=>`<button type="button" class="au-tl-item ${x.status||'ok'}" onclick="auDetail('${logEsc(x.id)}')"><time>${new Date(x.ts).toLocaleString('vi-VN')}</time><b>${logEsc(x.user)}</b> · ${logEsc(auAct(x))}<small>${auCanDetail(x)?logEsc((x.changes||[]).slice(0,3).map(c=>c.f+': '+(c.b||'∅')+' → '+(c.a||'∅')).join(' · ')):''}</small></button>`).join('')}</div>`:''}</div>`;
  document.body.appendChild(m);
}
// Mở nhật ký đã lọc theo một đối tượng (toàn thời gian đã lưu)
function auOpenHistory(id){ _auF=Object.assign(auDef(),{from:'',obj:String(id)}); _auPage=1; goTab('nhatKy'); }

function renderNhatKy(){
  actLog.forEach(l=>l.read=true); logSave(); updateLogBadge();
  if(auScope()==='none'){ $('mc').innerHTML='<div class="au"><div class="au-empty">🔒 Tài khoản của bạn không được phân quyền xem nhật ký. Liên hệ Quản trị viên.</div></div>'; return; }
  const inp=(id,k,type,ph)=>`<input id="${id}" type="${type}" placeholder="${ph}" aria-label="${ph}" value="${logEsc(_auF[k])}" ${type==='date'?'onchange':'oninput'}="auSet('${k}',this.value)">`;
  const sel=(id,k,label)=>`<select id="${id}" aria-label="${label}" onchange="auSet('${k}',this.value)"></select>`;
  $('mc').innerHTML=`<div class="au">
    <header class="au-head"><div><h2>Nhật ký hệ thống</h2><p>Ai đã làm gì, khi nào, thay đổi ra sao${auScope()==='own'?' · chỉ hiển thị thao tác của bạn':''}</p></div>
      <div class="au-actions"><button type="button" class="au-btn" onclick="auMode(_auMode==='table'?'timeline':'table')">Bảng / Dòng thời gian</button><button type="button" class="au-btn primary" onclick="auExportExcel()">Xuất Excel</button><button type="button" class="au-btn" onclick="auExportPdf()">Xuất PDF</button><button type="button" class="au-btn" onclick="logExport()">CSV</button><button type="button" class="au-btn" onclick="auPrint()">In</button><button type="button" class="au-btn" onclick="_auMonths=null;auLoad().then(auPaint)">Làm mới</button></div></header>
    <div class="au-stats" id="auStats"></div>
    <div class="au-filter">
      <input id="logSearch" type="search" aria-label="Tìm nhanh" placeholder="Tìm nhanh (không cần dấu)…" value="${logEsc(_auF.q)}" oninput="auSet('q',this.value)">
      <label>Từ ${inp('auFrom','from','date','Từ ngày')}</label><label>Đến ${inp('auTo','to','date','Đến ngày')}</label>
      ${sel('auUser','user','Người thực hiện')}${sel('auModule','module','Module')}${sel('auAction','action','Loại thao tác')}
      <select aria-label="Trạng thái" onchange="auSet('status',this.value)"><option value="">Mọi trạng thái</option>${Object.keys(AU_STATUS).map(k=>`<option value="${k}"${_auF.status===k?' selected':''}>${AU_STATUS[k]}</option>`).join('')}</select>
      ${inp('auObjF','obj','text','Mã đối tượng')}${inp('auText','text','text','Nội dung')}
      <button type="button" class="au-btn" onclick="auReset()">Xoá bộ lọc</button>
    </div>
    <div class="au-note" id="auNote" role="status"></div>
    <div id="auBody"></div><div class="au-pager" id="auPager"></div></div>`;
  auPaint();
  auLoad().then(auPaint);
}
