// src/modules/qr/qr-public-ccllv.js — Trang công khai Lịch làm việc + Chấm công (?pub=ccllv).
// Chỉ ĐỌC dữ liệu. Tổng công dùng chung pubComputeTotal() với trang quản trị.

const _pubCcllvTracked = new Set(); // tránh đếm trùng lượt xem cùng 1 tab trong 1 lần mở trang
let _pubCc = { workers:[], attendance:{}, sheets:[], leaves:[], ym:'', tab:'llv', q:'', dept:'', sort:'name', view:'', person:null, dbUrl:'', loadedAt:null };

// Bỏ dấu tiếng Việt để gõ "nguyen van" vẫn tìm ra "Nguyễn Văn"
function pclFold(s){ return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().trim(); }
function pclList(d){ return (Array.isArray(d) ? d : Object.values(d||{})).filter(Boolean); }
function pclDM(s){ const p = String(s||'').split('-'); return p.length===3 ? `${p[2]}/${p[1]}` : String(s||''); }
function pclInitials(n){ return pubEsc(String(n||'?').trim().split(/\s+/).slice(-2).map(x=>x[0]).join('').toUpperCase()); }
function pclRow(wid, ym){ return ((_pubCc.attendance||{})[ym||_pubCc.ym]||{})[wid] || {}; }

// Chỉ ghép dòng lịch với hồ sơ khi chắc chắn đúng người (theo mã, hoặc tên không trùng)
function pclWorkerOf(r){
  if(r.wid){ const w = _pubCc.workers.find(x=>x.id===r.wid); if(w) return w; }
  const nm = String(r.name||'').trim().toLowerCase();
  const hit = _pubCc.workers.filter(x=>String(x.name||'').trim().toLowerCase()===nm);
  return hit.length===1 ? hit[0] : null;
}
function pclScheduleOf(w){
  const out = [];
  _pubCc.sheets.forEach(s=>(s.rows||[]).forEach(r=>{ const x = r && pclWorkerOf(r); if(x && x.id===w.id) out.push({sheet:s, r}); }));
  return out;
}
function pclLeaveText(r, sheet){
  const rec = llvActiveLeave(r.name, _pubCc.leaves, sheet);
  return rec ? `${rec.loai||'Đang nghỉ'}${rec.toDate?`, đến ${pclDM(rec.toDate)}`:''}` : (r.leave||'');
}

function pclStats(row){
  let ot = 0, cong = 0, days = 0, off = 0;
  Object.values(row).forEach(v=>{
    if(v===null || v===undefined || v==='') return;
    const p = parseCongValue(v); cong += p.cong; ot += p.ot;
    if(p.cong>0 || p.ot>0) days++; else off++;
  });
  return { total:pubComputeTotal(row), units:Math.round((cong+Math.floor(ot/8+1e-9))*10)/10, ot:Math.round(ot*10)/10, days, off };
}
function pclCell(raw, leave){
  if(raw===undefined || raw===null || raw==='') return { cls: leave?'leave':'', text: leave?'P':'' };
  return { cls:{full:'full',half:'half',ot:'ot',off:'off'}[attCellInfo(raw).kind] || '', text:pubEsc(raw) };
}

// Thước ca 24 giờ: ca đang chạy được tô vàng. Giờ lấy từ lịch đã đăng, thiếu thì dùng giờ mặc định.
function pclRuler(){
  const now = new Date(), h = now.getHours() + now.getMinutes()/60;
  const lanes = ['ca1','ca2','ca3','hc'].map(k=>{
    let time = '';
    _pubCc.sheets.some(s=>(s.rows||[]).some(r=>r && llvShiftKey(r.time)===k && (time=r.time)));
    if(!time) return '';
    const m = time.match(/(\d{1,2})\s*[h:](\d{2})?\s*[–—-]\s*(\d{1,2})\s*[h:](\d{2})?/i);
    const def = SCH_BUILTIN[k];
    const a = m ? +m[1] + (+m[2]||0)/60 : schTimeToMin(def.start)/60;
    const b = m ? +m[3] + (+m[4]||0)/60 : schTimeToMin(def.end)/60;
    const on = a<b ? (h>=a && h<b) : (h>=a || h<b);
    const bar = (x,y)=>`<i style="left:${x/24*100}%;width:${(y-x)/24*100}%"></i>`;
    return `<div class="pcl-lane${on?' on':''}"><span>${LLV_SHIFT_SHORT[k]}</span><span class="pcl-track" title="${pubEsc(time)}">${a<b?bar(a,b):bar(a,24)+bar(0,b)}<b style="left:${h/24*100}%"></b></span></div>`;
  }).join('');
  return lanes ? `<div class="pcl-ruler"><div class="pcl-sub">Bây giờ ${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}. Ca đang làm tô màu vàng (0h đến 24h).</div>${lanes}</div>` : '';
}

function pclPersonBtn(attr, name, sub, extra, right){
  return `<button class="pcl-person" ${attr}><span class="pcl-av">${pclInitials(name)}</span><span class="pcl-who"><b>${pubEsc(name||'—')}</b><small>${sub}</small>${extra||''}</span>${right||''}</button>`;
}
function pclStatBar(items){ return `<div class="pcl-stats">${items.map(([n,l])=>`<div><b>${n}</b>${l}</div>`).join('')}</div>`; }

function pclScheduleHtml(){
  const q = pclFold(_pubCc.q);
  let people = 0, away = 0; const shifts = new Set();
  const cards = _pubCc.sheets.map((sheet, si)=>{
    const rows = (sheet.rows||[]).map((r, ri)=>{
      if(!r) return null;
      const w = pclWorkerOf(r), dept = (w && w.boPhan) || llvWorkerDept(r.name, _pubCc.workers);
      if(_pubCc.dept && dept!==_pubCc.dept) return null;
      if(q && !pclFold(`${r.name} ${dept}`).includes(q)) return null;
      return Object.assign({}, r, {_ri:ri, _dept:dept});
    }).filter(Boolean);
    if((q || _pubCc.dept) && !rows.length) return '';
    const groups = llvGroupRows(rows).map(g=>{
      shifts.add(g.key);
      const items = g.items.map(({r})=>{
        const lv = pclLeaveText(r, sheet); people++; if(lv) away++;
        return pclPersonBtn(`data-row="${si}:${r._ri}"`, r.name, pubEsc([r._dept, r.time, r.gender].filter(Boolean).join(', ')),
          (lv?`<em>Nghỉ: ${pubEsc(lv)}</em>`:'') + (r.note?`<small>Ghi chú: ${pubEsc(r.note)}</small>`:''));
      }).join('');
      return `<div class="pcl-shift" style="background:${g.meta.bg};color:${g.meta.color}"><span>${g.meta.label}</span><span>${g.items.length} người</span></div><div class="pcl-list">${items}</div>`;
    }).join('');
    return `<section class="pcl-card"><h2>${pubEsc(sheet.name||'Bộ phận')}</h2>${sheet.period?`<div class="pcl-note">Áp dụng: ${pubEsc(sheet.period)}</div>`:''}${sheet.warning?`<div class="pcl-warn">${pubEsc(sheet.warning)}</div>`:''}${groups||'<div class="pcl-empty">Chưa có nhân viên trong lịch</div>'}</section>`;
  }).join('');
  const empty = `<div class="pcl-card pcl-empty">${_pubCc.sheets.length?'Không tìm thấy ai khớp. Thử gõ ngắn hơn hoặc chọn "Tất cả bộ phận".':'Chưa có lịch làm việc nào được đăng.'}</div>`;
  return pclStatBar([[people,'lượt xếp lịch'],[shifts.size,'nhóm ca'],[away,'đang nghỉ'],[_pubCc.sheets.length,'bảng lịch']]) + (cards || empty);
}

function pubCcAvailableMonthsAsc(){
  const set = new Set(Object.keys(_pubCc.attendance||{}).filter(k=>/^\d{4}-\d{2}$/.test(k)));
  set.add(todayStr().slice(0,7));
  return [...set].sort();
}
function pclMonthNav(){
  const months = pubCcAvailableMonthsAsc(), i = months.indexOf(_pubCc.ym);
  return `<div class="pcl-month"><button data-month="-1" aria-label="Tháng trước" ${i<=0?'disabled':''}>‹</button><select data-ym aria-label="Chọn tháng">${months.slice().reverse().map(m=>`<option value="${m}" ${m===_pubCc.ym?'selected':''}>Tháng ${+m.slice(5)}/${m.slice(0,4)}</option>`).join('')}</select><button data-month="1" aria-label="Tháng sau" ${i>=months.length-1?'disabled':''}>›</button></div>`;
}

function pclAttHtml(){
  const ym = _pubCc.ym, [y,m] = ym.split('-').map(Number), monthData = (_pubCc.attendance||{})[ym] || {};
  const q = pclFold(_pubCc.q);
  const rows = attFilterWorkers(_pubCc.workers, {dept:_pubCc.dept||'all'}, monthData)
    .filter(w=>!q || pclFold(`${w.name} ${w.boPhan} ${w.maNV||''}`).includes(q))
    .map(w=>({w, s:pclStats(pclRow(w.id))}));
  rows.sort((a,b)=> _pubCc.sort==='cong' ? b.s.units-a.s.units : _pubCc.sort==='ot' ? b.s.ot-a.s.ot : String(a.w.name||'').localeCompare(b.w.name||'','vi'));
  const sum = k => Math.round(rows.reduce((t,r)=>t+r.s[k],0)*10)/10;
  let body = `<div class="pcl-card pcl-empty">${_pubCc.workers.length?'Không tìm thấy ai khớp.':'Chưa có dữ liệu người lao động.'}</div>`;
  if(rows.length && _pubCc.view==='list'){
    body = `<div class="pcl-card"><div class="pcl-list">${rows.map(({w,s})=>pclPersonBtn(`data-wid="${pubEsc(w.id)}"`, w.name, `${pubEsc(w.boPhan||'Chưa có bộ phận')}, ${s.days} ngày đi làm${s.ot?`, ${s.ot}h tăng ca`:''}`, '', `<span class="pcl-total">${pubEsc(s.total)}<small>công</small></span>`)).join('')}</div></div>`;
  } else if(rows.length){
    const days = Array.from({length:daysInMonth(ym)},(_,i)=>i+1), today = todayStr();
    const mark = d => (weekdayVN(y,m,d)==='CN'?'sun ':'') + (attDateStr(ym,d)===today?'today ':'');
    body = `<div class="pcl-scroll"><table><thead><tr><th>Họ và tên</th>${days.map(d=>`<th class="${mark(d)}">${d}<small>${weekdayVN(y,m,d)}</small></th>`).join('')}<th>Tổng</th></tr></thead><tbody>${rows.map(({w,s})=>{
      const row = pclRow(w.id), lv = attLeaveDays(w, ym, _pubCc.leaves);
      return `<tr><td><button class="pcl-name" data-wid="${pubEsc(w.id)}">${pubEsc(w.name||'—')}</button></td>${days.map(d=>{ const c = pclCell(row[d], lv[d]); return `<td class="${mark(d)}${c.cls}">${c.text}</td>`; }).join('')}<td>${pubEsc(s.total)}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  }
  return pclMonthNav() + pclStatBar([[rows.length,'người'],[sum('units'),'tổng công'],[sum('ot'),'giờ tăng ca'],[sum('off'),'lượt nghỉ (0)']]) + body +
    `<div class="pcl-legend"><span class="full">1: đủ công</span><span class="half">0.5: nửa công</span><span class="ot">1.2: 1 công + 2 giờ</span><span class="off">0: không công</span><span class="leave">P: nghỉ phép đã duyệt</span></div><div class="pcl-note">Đủ 8 giờ tăng ca được quy đổi thành 1 công trong tổng.</div>`;
}

function pclSheetHtml(){
  const p = _pubCc.person, w = p.wid && _pubCc.workers.find(x=>x.id===p.wid);
  const list = w ? pclScheduleOf(w) : [p.entry].filter(Boolean);
  const name = w ? w.name : p.entry.r.name;
  const sched = list.map(({sheet,r})=>`<div class="pcl-warn" style="background:#eef0fa;color:#10163a"><b>${pubEsc(r.time||'Chưa phân ca')}</b><br>${pubEsc([sheet.name, sheet.period].filter(Boolean).join(', '))}${pclLeaveText(r,sheet)?`<br>Nghỉ: ${pubEsc(pclLeaveText(r,sheet))}`:''}${r.note?`<br>Ghi chú: ${pubEsc(r.note)}`:''}</div>`).join('') || '<div class="pcl-note">Chưa có trong lịch làm việc đang đăng.</div>';
  let att = '<div class="pcl-empty">Chưa ghép được bảng công cho tên này. Hãy báo quản lý kiểm tra hồ sơ.</div>';
  if(w){
    const ym = _pubCc.ym, [y,m] = ym.split('-').map(Number), row = pclRow(w.id), s = pclStats(row), lv = attLeaveDays(w, ym, _pubCc.leaves);
    const blank = (new Date(y,m-1,1).getDay()+6)%7;
    att = pclMonthNav() + pclStatBar([[pubEsc(s.total),'tổng công'],[s.ot,'giờ tăng ca'],[s.days,'ngày đi làm'],[Object.keys(lv).length,'ngày phép']]) +
      `<div class="pcl-cal">${['T2','T3','T4','T5','T6','T7','CN'].map(x=>`<span>${x}</span>`).join('')}${'<i></i>'.repeat(blank)}${Array.from({length:daysInMonth(ym)},(_,i)=>{ const d=i+1, c=pclCell(row[d], lv[d]); return `<div class="${c.cls} ${attDateStr(ym,d)===todayStr()?'today':''}">${d}<b>${c.text||'&nbsp;'}</b></div>`; }).join('')}</div>`;
  }
  return `<div class="pcl-sheet" role="dialog" aria-modal="true" aria-label="Chi tiết người lao động"><div style="display:flex;gap:10px;align-items:center;margin-bottom:6px"><span class="pcl-av">${pclInitials(name)}</span><span class="pcl-who"><b>${pubEsc(name||'—')}</b><small>${pubEsc((w&&w.boPhan)||'')}</small></span><div class="pcl-month" style="margin:0"><button data-close>Đóng</button></div></div>${sched}<div style="height:12px"></div>${att}</div>`;
}

// Vẽ lại vùng nội dung (không vẽ lại ô tìm kiếm để khỏi mất con trỏ khi đang gõ)
function pubCcRender(){
  const body = $('pclBody'); if(!body) return;
  const old = body.querySelector('.pcl-scroll'), x = old ? old.scrollLeft : 0;
  body.innerHTML = _pubCc.tab==='cc' ? pclAttHtml() : pclScheduleHtml();
  const now = body.querySelector('.pcl-scroll'); if(now) now.scrollLeft = x;
  document.querySelectorAll('.pcl-tabs button').forEach(b=>b.setAttribute('aria-selected', b.dataset.tab===_pubCc.tab));
  document.querySelectorAll('[data-cconly]').forEach(e=>e.hidden = _pubCc.tab!=='cc');
  $('pclView').textContent = _pubCc.view==='list' ? 'Xem dạng bảng' : 'Xem dạng danh sách';
  const modal = $('pclModal'); modal.hidden = !_pubCc.person; modal.style.display = _pubCc.person ? '' : 'none';
  if(_pubCc.person){ const sc = modal.firstElementChild, top = sc ? sc.scrollTop : 0; modal.innerHTML = pclSheetHtml(); modal.firstElementChild.scrollTop = top; }
}
function pubCcllvSwitchTab(tab){
  _pubCc.tab = tab; pubCcRender();
  if(!_pubCcllvTracked.has(tab)){ _pubCcllvTracked.add(tab); pubTrackScan(tab==='cc' ? 'chamcong' : 'lichlamviec'); }
}
function pclClose(){ _pubCc.person = null; pubCcRender(); }

function pclOnClick(e){
  if(e.target.id==='pclModal') return pclClose();
  const b = e.target.closest('button'); if(!b) return;
  const d = b.dataset;
  if(d.tab) return pubCcllvSwitchTab(d.tab);
  if('reload' in d) return renderPublicCcllv();
  if('close' in d) return pclClose();
  if(b.id==='pclView') _pubCc.view = _pubCc.view==='list' ? 'table' : 'list';
  else if(d.month){ const ms = pubCcAvailableMonthsAsc(), n = ms[ms.indexOf(_pubCc.ym)+ +d.month]; if(n) _pubCc.ym = n; }
  else if(d.wid) _pubCc.person = {wid:d.wid};
  else if(d.row){
    const [si,ri] = d.row.split(':').map(Number), sheet = _pubCc.sheets[si], r = sheet.rows[ri], w = pclWorkerOf(r);
    _pubCc.person = w ? {wid:w.id} : {entry:{sheet,r}};
  } else return;
  pubCcRender();
}
function pclOnChange(e){
  const t = e.target;
  if(t.id==='pclDept') _pubCc.dept = t.value;
  else if(t.id==='pclSort') _pubCc.sort = t.value;
  else if('ym' in t.dataset) _pubCc.ym = t.value;
  else return;
  pubCcRender();
}

function pclMessage(wrap, html){
  wrap.innerHTML = `<div class="pub-msg">${html}<div class="pcl-month" style="justify-content:center;margin-top:16px"><button data-reload>Thử lại</button></div></div>`;
}

async function renderPublicCcllv(){
  $('loginScreen').classList.remove('active');
  $('publicScanScreen').classList.add('active');
  const wrap = $('pubWrap');
  wrap.classList.add('pcl');
  wrap.onclick = pclOnClick; wrap.onchange = pclOnChange;
  wrap.oninput = e=>{ if(e.target.id==='pclSearch'){ _pubCc.q = e.target.value; pubCcRender(); } };
  document.onkeydown = e=>{ if(e.key==='Escape' && _pubCc.person) pclClose(); };
  const vp = document.querySelector('meta[name=viewport]'); // cho phép phóng to để đọc bảng
  if(vp) vp.content = 'width=device-width,initial-scale=1,viewport-fit=cover';
  if(!$('pclFont')){
    const l = document.createElement('link'); l.id = 'pclFont'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600;700;800&display=swap';
    document.head.appendChild(l);
  }
  const dbUrl = (new URLSearchParams(location.search).get('db') || fbUrl() || '').replace(/\/$/,'');
  if(!dbUrl) return pclMessage(wrap, 'Liên kết thiếu thông tin kết nối.<br>Vui lòng liên hệ nhà máy.');
  wrap.innerHTML = '<div class="pub-msg">Đang tải lịch làm việc và bảng công…</div>';

  let dw, da, dl, dn, dh;
  try{
    const get = async p => fetch(await fbAppendAuth(dbUrl + p + '.json'), {cache:'no-store'});
    const [rw, ra, rl, rn, rh] = await Promise.all(['/data/workers','/data/attendance','/data/lichLamViec','/data/nghiPhep','/data/attMeta/holidays'].map(get));
    const bad = [rw,ra,rl].find(r=>!r.ok);
    if(bad) return pclMessage(wrap, `Máy chủ dữ liệu từ chối yêu cầu (HTTP ${bad.status}).<br>Vui lòng liên hệ nhà máy.`);
    [dw, da, dl] = await Promise.all([rw.json(), ra.json(), rl.json()]);
    dn = rn.ok ? await rn.json() : null;
    dh = rh.ok ? await rh.json() : null;
  }catch(e){
    return pclMessage(wrap, 'Không có kết nối mạng hoặc máy chủ không phản hồi.<br>Kiểm tra Wi-Fi/4G rồi thử lại.');
  }

  const first = !_pubCc.loadedAt;
  Object.assign(_pubCc, { workers:pclList(dw), attendance:da||{}, sheets:pclList(dl).map(s=>Object.assign({}, s, {rows:pclList(s.rows)})), leaves:pclList(dn), holidays:dh||{}, dbUrl, loadedAt:new Date(), person:null });
  if(first){ _pubCc.ym = todayStr().slice(0,7); _pubCc.view = window.innerWidth<800 ? 'list' : 'table'; }

  const depts = [...new Set(_pubCc.workers.map(w=>w.boPhan).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi'));
  const t = _pubCc.loadedAt, hol = _pubCc.holidays[todayStr()];
  wrap.innerHTML = `
    <header class="pcl-head">
      <div class="pcl-brand"><img src="${DP_LOGO_DATAURL}" alt="Logo Đông Phương"><span>CÔNG TY CP CÔNG THƯƠNG ĐÔNG PHƯƠNG</span><button data-reload>Làm mới</button></div>
      <h1>Lịch làm việc và bảng công</h1>
      <div class="pcl-sub">${weekdayVN(t.getFullYear(), t.getMonth()+1, t.getDate())}, ${pclDM(todayStr())}/${t.getFullYear()}${hol?`, ${pubEsc(hol)}`:''}. Tải lúc ${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}.</div>
      ${pclRuler()}
    </header>
    <div class="pcl-tabs" role="tablist"><button role="tab" data-tab="llv">Lịch làm việc</button><button role="tab" data-tab="cc">Bảng chấm công</button></div>
    <div class="pcl-bar">
      <input id="pclSearch" type="search" placeholder="Tìm tên (gõ không dấu cũng được)" aria-label="Tìm theo tên" value="${pubEsc(_pubCc.q)}">
      <select id="pclDept" aria-label="Bộ phận"><option value="">Tất cả bộ phận</option>${depts.map(d=>`<option ${d===_pubCc.dept?'selected':''}>${pubEsc(d)}</option>`).join('')}</select>
      <select id="pclSort" data-cconly aria-label="Sắp xếp">${[['name','Xếp theo tên'],['cong','Nhiều công trước'],['ot','Tăng ca nhiều trước']].map(([v,l])=>`<option value="${v}" ${v===_pubCc.sort?'selected':''}>${l}</option>`).join('')}</select>
      <button id="pclView" data-cconly></button>
    </div>
    <div id="pclBody"></div>
    <div id="pclModal" class="pcl-modal" hidden style="display:none"></div>
    <div class="pub-footer">Chạm vào tên để xem chi tiết. Nếu có sai lệch, liên hệ quản lý: <a href="tel:0979698351">0979698351</a> (gọi hoặc Zalo).</div>`;
  pubCcRender();
  if(!_pubCcllvTracked.has(_pubCc.tab)){ _pubCcllvTracked.add(_pubCc.tab); pubTrackScan(_pubCc.tab==='cc'?'chamcong':'lichlamviec'); }
}
