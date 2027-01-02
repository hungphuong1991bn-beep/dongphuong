// src/modules/qr/qr-public-ccllv.js — Trang công khai Lịch làm việc + Chấm công (?pub=ccllv).
// Chỉ ĐỌC dữ liệu. Tổng công dùng chung pubComputeTotal() với trang quản trị.

const _pubCcllvTracked = new Set(); // tránh đếm trùng lượt xem cùng 1 tab trong 1 lần mở trang
let _pubCc = { workers:[], attendance:{}, sheets:[], leaves:[], ym:'', tab:'llv', q:'', dept:'', shift:'', sort:'name', view:'', person:null, dbUrl:'', loadedAt:null };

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

// Giờ [bắt đầu, kết thúc] của 1 ca: đọc từ lịch đã đăng, thiếu thì dùng giờ mặc định
function pclShiftTime(k, text){
  const m = String(text||'').match(/(\d{1,2})\s*[h:](\d{2})?\s*[–—-]\s*(\d{1,2})\s*[h:](\d{2})?/i);
  if(m) return [+m[1]+(+m[2]||0)/60, +m[3]+(+m[4]||0)/60];
  const d = SCH_BUILTIN[k];
  return d && d.start ? [schTimeToMin(d.start)/60, schTimeToMin(d.end)/60] : null;
}
function pclIsOn(t){ const n = new Date(), h = n.getHours()+n.getMinutes()/60; return !!t && (t[0]<t[1] ? h>=t[0]&&h<t[1] : h>=t[0]||h<t[1]); }
function pclHM(h){ const m = Math.round(h*60); return `${Math.floor(m/60)}:${String(m%60).padStart(2,'0')}`; }
function pclDur(h){ const m = Math.round(h*60); return `${Math.floor(m/60)} giờ ${m%60} phút`; }

// Trạng thái hiệu lực, suy từ ô "Thời gian áp dụng" gõ tay. Không đọc được ngày thì không gắn nhãn.
function pclPeriod(text){
  const hit = String(text||'').match(/\d{1,2}\/\d{1,2}(\/\d{2,4})?/g);
  if(!hit) return '';
  const yr = (hit[hit.length-1].split('/')[2]) || todayStr().slice(0,4);
  let a = llvParseOneDateTok(hit[0], llvNormYear(yr)), b = llvParseOneDateTok(hit[hit.length-1], llvNormYear(yr));
  if(!a || !b) return '';
  if(a>b && !hit[0].split('/')[2]) a = (+a.slice(0,4)-1) + a.slice(4);
  const t = todayStr();
  const [cls,label] = t<a ? ['soon','Sắp áp dụng'] : t>b ? ['old','Đã hết hạn'] : ['live','Đang áp dụng'];
  return `<span class="pcl-badge ${cls}">${label}</span>`;
}
function pclMe(){ try{ return localStorage.getItem('pcl_me')||''; }catch(e){ return ''; } }
function pclSetMe(id){ try{ pclMe()===id ? localStorage.removeItem('pcl_me') : localStorage.setItem('pcl_me', id); }catch(e){} }

// Thẻ đầu tab: lịch của tôi + ca đang chạy theo lịch đã đăng
function pclNowHtml(){
  const me = _pubCc.workers.find(w=>w.id===pclMe());
  let mine = '<div class="pcl-card pcl-note">Mẹo: chạm vào tên của bạn rồi chọn "Đây là tôi" để lần sau thấy ca của mình ngay đầu trang.</div>';
  if(me){
    const list = pclScheduleOf(me);
    mine = `<button class="pcl-mine" data-wid="${pubEsc(me.id)}"><small>Ca của tôi, ${pubEsc(me.name)}</small>${list.map(({sheet,r})=>{ const lv = pclLeaveText(r,sheet); return `<b>${pubEsc(lv?'Nghỉ: '+lv:(r.time||'Chưa phân ca'))}</b><small>${pubEsc(sheet.name||'')} ${pclPeriod(sheet.period)}</small>`; }).join('')||'<b>Chưa có trong lịch đang đăng</b>'}</button>`;
  }
  const all = _pubCc.sheets.filter(s=>!/pcl-badge (soon|old)/.test(pclPeriod(s.period))).reduce((a,s)=>a.concat((s.rows||[]).map(r=>({r,s,k:llvShiftKey(r.time)}))),[]);
  const now = new Date(), h = now.getHours()+now.getMinutes()/60;
  const cards = ['ca1','ca2','ca3','hc','tangca'].map(k=>{
    const inShift = all.filter(x=>x.k===k); if(!inShift.length) return '';
    const t = pclShiftTime(k, inShift[0].r.time); if(!pclIsOn(t)) return '';
    const total = (t[1]-t[0]+24)%24 || 24, done = (h-t[0]+24)%24;
    const here = inShift.filter(x=>!pclLeaveText(x.r,x.s)).length;
    return `<div class="pcl-live"><div><b>${LLV_SHIFT_SHORT[k]} đang làm</b><span>${here} người theo lịch</span></div><div class="pcl-prog"><i style="width:${Math.min(100,done/total*100)}%"></i></div><small>${pclHM(t[0])} đến ${pclHM(t[1])}, còn ${pclDur(total-done)}</small></div>`;
  }).join('');
  return `<div class="pcl-now">${mine}${cards}</div>`;
}

function pclScheduleHtml(){
  const q = pclFold(_pubCc.q), count = {};
  let people = 0, away = 0;
  const cards = _pubCc.sheets.map((sheet, si)=>{
    const rows = (sheet.rows||[]).map((r, ri)=>{
      const w = pclWorkerOf(r), dept = (w && w.boPhan) || llvWorkerDept(r.name, _pubCc.workers);
      if(_pubCc.dept && dept!==_pubCc.dept) return null;
      if(q && !pclFold(`${r.name} ${dept}`).includes(q)) return null;
      return Object.assign({}, r, {_ri:ri, _dept:dept, _id:w&&w.id});
    }).filter(Boolean);
    const groups = llvGroupRows(rows).map(g=>{
      count[g.key] = (count[g.key]||0) + g.items.length;
      if(_pubCc.shift && _pubCc.shift!==g.key) return '';
      const depts = {}; let off = 0;
      const items = g.items.map(({r},i)=>{
        const lv = pclLeaveText(r, sheet); people++; if(lv){ away++; off++; }
        if(r._dept) depts[r._dept] = (depts[r._dept]||0)+1;
        return `<button class="pcl-person${r._id&&r._id===pclMe()?' me':''}${lv?' away':''}" data-row="${si}:${r._ri}"><span class="pcl-av" style="background:${g.meta.bg};color:${g.meta.color}">${pclInitials(r.name)}</span><span class="pcl-who"><b>${pubEsc(r.name||'—')}</b><small>${pubEsc([r._dept, r.gender].filter(Boolean).join(', '))}</small>${lv?`<em>Nghỉ: ${pubEsc(lv)}</em>`:''}${r.note?`<small>Ghi chú: ${pubEsc(r.note)}</small>`:''}</span><span class="pcl-no">${i+1}</span></button>`;
      }).join('');
      const t = pclShiftTime(g.key, g.items[0].r.time);
      return `<div class="pcl-col" style="--c:${g.meta.color};--b:${g.meta.bg}"><div class="pcl-colhead"><div><b>${g.meta.label}</b><b>${g.items.length-off}/${g.items.length}</b></div><small>${t&&g.key!=='nghi'?`${pclHM(t[0])} đến ${pclHM(t[1])}`:'Không xếp giờ'}${pclIsOn(t)&&g.key!=='nghi'?' · đang trong ca':''}</small><div class="pcl-tags">${Object.entries(depts).map(([d,n])=>`<span>${pubEsc(d)}: ${n}</span>`).join('')}</div></div>${items}</div>`;
    }).join('');
    if(!groups && (q || _pubCc.dept || _pubCc.shift)) return '';
    return `<section class="pcl-sheetbox"><header><h2>${pubEsc(sheet.name||'Bộ phận')}</h2>${pclPeriod(sheet.period)}</header>${sheet.period?`<div class="pcl-note">Áp dụng: ${pubEsc(sheet.period)}</div>`:''}${sheet.warning?`<div class="pcl-warn">${pubEsc(sheet.warning)}</div>`:''}<div class="pcl-board">${groups||'<div class="pcl-empty">Chưa có nhân viên trong lịch</div>'}</div></section>`;
  }).join('');
  const total = Object.values(count).reduce((a,b)=>a+b,0);
  const chips = [['','Tất cả',total]].concat(LLV_SHIFT_ORDER.filter(k=>count[k]||_pubCc.shift===k).map(k=>[k,LLV_SHIFT_SHORT[k],count[k]||0]))
    .map(([k,l,n])=>`<button data-shift="${k}" aria-pressed="${_pubCc.shift===k}">${l} <b>${n}</b></button>`).join('');
  const empty = `<div class="pcl-card pcl-empty">${_pubCc.sheets.length?'Không tìm thấy ai khớp. Thử gõ ngắn hơn hoặc chọn "Tất cả".':'Chưa có lịch làm việc nào được đăng.'}</div>`;
  return pclNowHtml() + `<div class="pcl-chips">${chips}</div><div class="pcl-note" style="margin:0 2px 8px">Đang hiện ${people} lượt xếp lịch, ${away} đang nghỉ. Số trên mỗi ca là người đi làm / tổng.</div>` + (cards || empty);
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
  return `<div class="pcl-sheet" role="dialog" aria-modal="true" aria-label="Chi tiết người lao động"><div style="display:flex;gap:10px;align-items:center;margin-bottom:6px"><span class="pcl-av">${pclInitials(name)}</span><span class="pcl-who"><b>${pubEsc(name||'—')}</b><small>${pubEsc((w&&w.boPhan)||'')}</small></span><div class="pcl-month" style="margin:0"><button data-close>Đóng</button></div></div>${sched}${w?`<div class="pcl-month" style="margin-top:8px"><button data-me="${pubEsc(w.id)}">${pclMe()===w.id?'Bỏ ghim tên tôi':'Đây là tôi'}</button></div>`:''}<div style="height:12px"></div>${att}</div>`;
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
  if('shift' in d){ _pubCc.shift = d.shift; return pubCcRender(); }
  if(d.me){ pclSetMe(d.me); return pubCcRender(); }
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
