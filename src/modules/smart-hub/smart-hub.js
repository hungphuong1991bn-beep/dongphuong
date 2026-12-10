// src/modules/smart-hub/smart-hub.js — AOMAGA SMART HUB (v2.9.0)
// ════════════════════════════════════════════════════════════════════
// MỘT trung tâm điều khiển duy nhất thay cho các bong bóng nổi cũ:
//   📷 Quét mã QR  ·  👥 Đang truy cập  ·  ➕ Thêm đơn  ·  🤖 Trợ lý AI
// • Nút mở: #shubBtn nằm trong Global Header (xem components/GlobalHeader.js) — chỉ 1 nút trên toàn app.
// • Bảng điều khiển #shubPanel được dựng ĐÚNG 1 LẦN (shubInit idempotent), chuyển tab KHÔNG dựng lại.
// • Desktop/Tablet: Popover neo dưới nút · Mobile (≤640px): Bottom Sheet.
// • Không tạo dữ liệu/API mới: tái sử dụng trStartScan (quét QR), fetchScanStats (thống kê lượt quét),
//   presence (Firebase heartbeat), openAddOrder (+ guardCreateOrder), openAiChatWindow (AI hiện có).
// ════════════════════════════════════════════════════════════════════

const _shub = {
  open: false,
  view: 'home',          // 'home' | 'online'
  online: [],            // danh sách đang truy cập (đã lọc TTL) — do presence.js đẩy vào
  offlineMsg: false,     // true = chưa cấu hình Firebase → không có nguồn presence
  scan: null,            // {tong, homNay, donhang, chamcong, lichlamviec}
  scanAt: 0,
  scanBusy: false,
  built: false,
  onDocDown: null,
  onKey: null
};

// ── Icon (SVG line, đồng bộ phong cách icon của app) ───────────────
const SHUB_ICONS = {
  hub:    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><circle cx="17.25" cy="17.25" r="3.75"/></svg>',
  qr:     '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2"/><rect x="8" y="8" width="3" height="3"/><rect x="13" y="8" width="3" height="3"/><rect x="8" y="13" width="3" height="3"/><path d="M13 13h3v3"/></svg>',
  online: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>',
  order:  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M12 8v8M8 12h8"/></svg>',
  ai:     '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="7" width="12" height="10" rx="3"/><path d="M12 3v4M9 12h.01M15 12h.01M9.5 15.5c.7.6 1.6 1 2.5 1s1.8-.4 2.5-1"/><path d="M3 11h1M20 11h1"/></svg>',
  back:   '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
  close:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  lock:   '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/></svg>'
};

function shubEsc(s){
  return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function shubIsMobile(){
  try{ return window.matchMedia('(max-width:640px)').matches; }catch(e){ return false; }
}

// ── Quyền (dùng đúng hàm phân quyền hiện có của app) ───────────────
function shubCan(act){
  if(typeof currentUser==='undefined' || !currentUser) return false;
  if(act==='order') return typeof canCreateOrder==='function' ? !!canCreateOrder() : false;   // CHỈ Admin
  if(act==='ai')    return typeof isAdmin==='function' ? !!isAdmin() : false;                  // CHỈ Admin
  return true;                                                                                  // QR + Đang truy cập: mọi vai trò đã đăng nhập
}

// ── Dựng bảng điều khiển — đúng 1 lần ──────────────────────────────
function shubTile(act, cls, icon, name, subId, sub, extra){
  return `<button type="button" class="shub-tile ${cls}" data-act="${act}" id="shubTile-${act}" onclick="shubAction('${act}')" role="menuitem">
      <span class="shub-ic">${icon}</span>
      <span class="shub-tx"><span class="shub-name">${name}</span><span class="shub-sub" id="${subId}">${sub}</span></span>
      ${extra||''}
    </button>`;
}
function shubInit(){
  if(_shub.built || document.getElementById('shubPanel')) { _shub.built = true; return; }
  const host = document.createElement('div');
  host.id = 'shubRoot';
  host.innerHTML = `
  <div class="shub-backdrop" id="shubBackdrop" onclick="shubClose()"></div>
  <div class="shub-panel" id="shubPanel" role="dialog" aria-label="AOMAGA Smart Hub" aria-hidden="true">
    <div class="shub-grab" aria-hidden="true"></div>
    <div class="shub-head">
      <span class="shub-head-ic">${SHUB_ICONS.hub}</span>
      <div class="shub-head-tx"><div class="shub-head-title" id="shubTitle">AOMAGA SMART HUB</div><div class="shub-head-sub" id="shubHeadSub">Trung tâm điều khiển</div></div>
      <button type="button" class="shub-x" onclick="shubClose()" aria-label="Đóng Smart Hub" title="Đóng">${SHUB_ICONS.close}</button>
    </div>
    <div class="shub-body">
      <div class="shub-view shub-home" id="shubHome" role="menu">
        <div class="shub-grid">
          ${shubTile('qr','shub-t-qr',SHUB_ICONS.qr,'Quét mã QR','shubSub-qr','Camera · tra cứu truy xuất')}
          ${shubTile('online','shub-t-online',SHUB_ICONS.online,'Đang truy cập','shubSub-online','Đang tải…','<span class="shub-badge shub-badge-green" id="shubBadge-online" style="display:none">0</span>')}
          ${shubTile('order','shub-t-order',SHUB_ICONS.order,'Thêm đơn','shubSub-order','Tạo đơn hàng mới')}
          ${shubTile('ai','shub-t-ai',SHUB_ICONS.ai,'Trợ lý AI','shubSub-ai','Hỏi · ra lệnh bằng tiếng Việt','<span class="shub-dot" id="shubDot-ai" style="display:none"></span>')}
        </div>
      </div>
      <div class="shub-view shub-onl" id="shubOnlineView" style="display:none">
        <div class="shub-onl-bar">
          <button type="button" class="shub-back" onclick="shubShowView('home')" aria-label="Quay lại Smart Hub">${SHUB_ICONS.back}<span>Quay lại</span></button>
          <span class="shub-onl-count" id="shubOnlCount"></span>
        </div>
        <div class="shub-onl-list" id="shubOnlList"></div>
      </div>
    </div>
  </div>`;
  document.body.appendChild(host);
  _shub.built = true;
  shubRefresh();
}

// ── Mở / đóng ──────────────────────────────────────────────────────
function shubPlace(){
  const p = document.getElementById('shubPanel'), b = document.getElementById('shubBtn');
  if(!p) return;
  if(shubIsMobile() || !b){ p.style.top=''; p.style.right=''; p.style.left=''; return; }  // Bottom Sheet do CSS lo
  const r = b.getBoundingClientRect();
  const vw = document.documentElement.clientWidth || window.innerWidth;
  p.style.top   = Math.round(r.bottom + 8) + 'px';
  p.style.right = Math.max(8, Math.round(vw - r.right)) + 'px';
  p.style.left  = 'auto';
}
function shubToggle(ev){
  if(ev && ev.stopPropagation) ev.stopPropagation();
  _shub.open ? shubClose() : shubOpen();
}
function shubOpen(){
  if(typeof currentUser==='undefined' || !currentUser) return;
  shubInit();
  const p = document.getElementById('shubPanel'); if(!p) return;
  shubRefresh();
  shubShowView('home', true);
  shubPlace();
  _shub.open = true;
  document.getElementById('shubBackdrop').classList.add('open');
  p.classList.add('open'); p.setAttribute('aria-hidden','false');
  const b = document.getElementById('shubBtn'); if(b){ b.classList.add('active'); b.setAttribute('aria-expanded','true'); }
  document.body.classList.add('shub-open');
  // đóng khi bấm ra ngoài / nhấn Esc
  _shub.onDocDown = e=>{
    const t = e.target;
    if(p.contains(t) || (b && b.contains(t))) return;
    shubClose();
  };
  _shub.onKey = e=>{ if(e.key==='Escape'){ shubClose(); try{ b && b.focus(); }catch(_){} } };
  document.addEventListener('pointerdown', _shub.onDocDown, true);
  document.addEventListener('keydown', _shub.onKey, true);
  window.addEventListener('resize', shubPlace);
  shubLoadScanStats();           // chỉ Admin + có Firebase; cache 30s
  try{ const first = p.querySelector('.shub-tile:not(.is-locked)'); first && first.focus({preventScroll:true}); }catch(_){}
}
function shubClose(){
  const p = document.getElementById('shubPanel');
  if(_shub.onDocDown){ document.removeEventListener('pointerdown', _shub.onDocDown, true); _shub.onDocDown=null; }
  if(_shub.onKey){ document.removeEventListener('keydown', _shub.onKey, true); _shub.onKey=null; }
  window.removeEventListener('resize', shubPlace);
  _shub.open = false;
  if(p){ p.classList.remove('open'); p.setAttribute('aria-hidden','true'); }
  const bd = document.getElementById('shubBackdrop'); if(bd) bd.classList.remove('open');
  const b = document.getElementById('shubBtn'); if(b){ b.classList.remove('active'); b.setAttribute('aria-expanded','false'); }
  try{ document.body.classList.remove('shub-open'); }catch(_){}
}

// ── Chuyển giữa màn hình chính và danh sách "Đang truy cập" ────────
function shubShowView(v, silent){
  _shub.view = v;
  const home = document.getElementById('shubHome'), onl = document.getElementById('shubOnlineView');
  if(!home || !onl) return;
  home.style.display = v==='home' ? '' : 'none';
  onl.style.display  = v==='online' ? '' : 'none';
  const t = document.getElementById('shubHeadSub');
  if(t) t.textContent = v==='online' ? 'Đang truy cập' : 'Trung tâm điều khiển';
  if(v==='online'){
    shubRenderOnline();
    if(!silent && typeof refreshOnlineListOnly==='function'){ try{ refreshOnlineListOnly(); }catch(e){} }  // làm mới nhẹ (CHỈ ĐỌC /presence, không ghi heartbeat) khi mở danh sách
  }
}

// ── 4 chức năng ────────────────────────────────────────────────────
function shubAction(act){
  const lockedMsg = {
    order: '🔒 Chỉ Quản trị viên (Admin) mới có quyền tạo đơn hàng mới',
    ai:    '🔒 Trợ lý AI chỉ dành cho Quản trị viên (Admin)'
  };
  if(!shubCan(act)){ if(typeof showToast==='function') showToast(lockedMsg[act]||'🔒 Không có quyền', true); return; }
  if(act==='online'){ shubShowView('online'); return; }
  shubClose();
  if(act==='qr')    return shubOpenQr();
  if(act==='order') return shubOpenOrder();
  if(act==='ai')    return shubOpenAi();
}
// 📷 Quét QR — dùng NGUYÊN chức năng quét hiện có (trStartScan, tab Truy xuất & Khiếu nại):
// quét xong tự tra cứu mã (trSet → trExtractQr) đúng như trước.
function shubOpenQr(){
  if(typeof goTab!=='function') return;
  if(typeof currentTab==='undefined' || currentTab!=='truyXuat') goTab('truyXuat');
  setTimeout(()=>{ if(typeof trStartScan==='function') trStartScan(); }, 320);
}
// ➕ Thêm đơn — gọi lại đúng openAddOrder() (đã tự kiểm tra quyền guardViewer + guardCreateOrder)
function shubOpenOrder(){
  if(typeof openAddOrder==='function') openAddOrder();
}
// 🤖 Trợ lý AI — dùng lại cửa sổ AI hiện có; đang thu nhỏ thì khôi phục, đang mở thì giữ nguyên
function shubOpenAi(){
  if(typeof openAiChatWindow!=='function') return;
  if(typeof aiChatWindowOpen!=='undefined' && aiChatWindowOpen && typeof restoreAiChatWindow==='function'){ restoreAiChatWindow(); return; }
  openAiChatWindow();
}

// ── Làm mới trạng thái hiển thị (rẻ: chỉ đổi class/text, không dựng lại DOM) ──
function shubRefresh(){
  const btn = document.getElementById('shubBtn');
  const logged = (typeof currentUser!=='undefined') && !!currentUser;
  if(btn) btn.style.display = logged ? '' : 'none';
  if(!logged){ if(_shub.open) shubClose(); return; }
  const set = (id, fn)=>{ const el=document.getElementById(id); if(el) fn(el); };
  // Thêm đơn
  const oOk = shubCan('order');
  set('shubTile-order', el=>{ el.classList.toggle('is-locked', !oOk); el.setAttribute('aria-disabled', oOk?'false':'true'); });
  set('shubSub-order', el=>{ el.innerHTML = oOk ? 'Tạo đơn hàng mới' : SHUB_ICONS.lock+' Chỉ Quản trị viên'; });
  // Trợ lý AI
  const aOk = shubCan('ai');
  set('shubTile-ai', el=>{ el.classList.toggle('is-locked', !aOk); el.setAttribute('aria-disabled', aOk?'false':'true'); });
  const aiOpen = (typeof aiChatWindowOpen!=='undefined') && aiChatWindowOpen;
  const aiMin  = (typeof aiChatWindowMin!=='undefined') && aiChatWindowMin;
  set('shubSub-ai', el=>{ el.innerHTML = !aOk ? SHUB_ICONS.lock+' Chỉ Quản trị viên' : aiOpen ? (aiMin?'Đang thu nhỏ — bấm để mở lại':'Đang mở') : 'Hỏi · ra lệnh bằng tiếng Việt'; });
  set('shubDot-ai', el=>{ el.style.display = (aOk && aiOpen) ? '' : 'none'; });
  // Đang truy cập (badge)
  shubRenderOnlineBadge();
  // QR: dòng phụ
  shubRenderQrSub();
}

// ── 📷 Thống kê lượt quét — chuyển từ Sidebar vào Smart Hub (CHỈ Admin, cache 30s) ──
async function shubLoadScanStats(force){
  if(typeof isAdmin!=='function' || !isAdmin() || typeof fbOk!=='function' || !fbOk() || typeof fetchScanStats!=='function') return;
  const now = Date.now();
  if(!force && _shub.scan && (now-_shub.scanAt)<30000) { shubRenderQrSub(); return; }
  if(_shub.scanBusy) return;
  _shub.scanBusy = true;
  try{
    const [donhang, chamcong, lichlamviec] = await Promise.all([
      fetchScanStats('donhang'), fetchScanStats('chamcong'), fetchScanStats('lichlamviec')
    ]);
    const tong   = (donhang?.total||0)+(chamcong?.total||0)+(lichlamviec?.total||0);
    const homNay = (donhang?.today||0)+(chamcong?.today||0)+(lichlamviec?.today||0);
    _shub.scan = {tong, homNay, donhang, chamcong, lichlamviec}; _shub.scanAt = Date.now();
    shubRenderQrSub();
  }catch(e){ /* im lặng — không ảnh hưởng phần còn lại */ }
  finally{ _shub.scanBusy = false; }
}
function shubRenderQrSub(){
  const el = document.getElementById('shubSub-qr'); if(!el) return;
  const t = document.getElementById('shubTile-qr');
  const s = _shub.scan;
  if(s && typeof isAdmin==='function' && isAdmin()){
    el.textContent = `Tổng lượt quét: ${s.tong} · hôm nay ${s.homNay}`;
    if(t) t.title = `Tổng lượt quét mã QR: ${s.tong} (hôm nay ${s.homNay})\n📦 Đơn hàng: ${s.donhang?.total||0}\n🗓️ Chấm công: ${s.chamcong?.total||0}\n📅 Lịch làm việc: ${s.lichlamviec?.total||0}`;
  } else {
    el.textContent = 'Camera · tra cứu truy xuất';
    if(t) t.title = 'Quét mã QR bằng camera';
  }
}

// ── 👥 Đang truy cập — presence.js đẩy dữ liệu vào đây (giữ nguyên cơ chế realtime) ──
function shubSetOnline(list){
  _shub.online = Array.isArray(list) ? list : [];
  _shub.offlineMsg = false;
  shubRenderOnlineBadge();
  if(_shub.open && _shub.view==='online') shubRenderOnline();
}
function shubSetOnlineUnavailable(){
  _shub.online = []; _shub.offlineMsg = true;
  shubRenderOnlineBadge();
  if(_shub.open && _shub.view==='online') shubRenderOnline();
}
function shubRenderOnlineBadge(){
  const n = _shub.online.length;
  const b = document.getElementById('shubBadge-online');
  if(b){ b.textContent = n; b.style.display = n>0 ? '' : 'none'; }
  const sub = document.getElementById('shubSub-online');
  if(sub){
    sub.textContent = _shub.offlineMsg ? 'Chưa bật Firebase Sync' : n>0 ? `${n} người đang online` : 'Chưa có dữ liệu';
  }
  const hb = document.getElementById('shubBtnBadge');
  if(hb){ hb.textContent = n>99?'99+':n; hb.style.display = n>0 ? '' : 'none'; }
}
function shubRenderOnline(){
  const list = document.getElementById('shubOnlList'), cnt = document.getElementById('shubOnlCount');
  if(!list) return;
  if(_shub.offlineMsg){
    if(cnt) cnt.textContent = '';
    list.innerHTML = `<div class="shub-empty" style="cursor:pointer" onclick="shubClose();goTab('settings')">⚠️ Thiết bị này chưa cấu hình Firebase Sync — bấm để vào Cài đặt bật lên, nếu không sẽ không thấy được ai đang truy cập</div>`;
    return;
  }
  const online = _shub.online;
  if(cnt) cnt.innerHTML = `<span class="shub-live"></span>${online.length} online` + (online.length && typeof roleBreakdownTxt==='function' ? ` <span class="shub-onl-bd">${shubEsc(roleBreakdownTxt(online))}</span>` : '');
  if(!online.length){ list.innerHTML = '<div class="shub-empty">Chưa có ai online</div>'; return; }
  const meId = (typeof _devId!=='undefined') ? _devId : null;
  list.innerHTML = online.map(u=>{
    const isMe = u._id===meId;
    const d = (typeof deviceInfo==='function') ? deviceInfo(u.device) : {icon:'💻',label:''};
    const tabTxt = (typeof TAB_LABEL!=='undefined' && TAB_LABEL[u.tab]) || u.tab || '—';
    const durTxt = u.since && typeof fmtOnlineDuration==='function' ? fmtOnlineDuration(u.since) : (typeof onlineTimeAgo==='function' ? onlineTimeAgo(u.ts) : '');
    const col = (typeof roleColor==='function') ? roleColor(u.role) : '#64748b';
    const av = (typeof presenceAvatarHTML==='function') ? presenceAvatarHTML(u) : shubEsc((u.name||'?').slice(0,1));
    return `<div class="shub-onl-row${isMe?' me':''}" title="${shubEsc(`${u.name} · ${typeof roleLabel==='function'?roleLabel(u.role):u.role} · Đang xem: ${tabTxt} · ${d.label} · Online ${durTxt}`)}">
      <div class="shub-onl-av" style="box-shadow:0 0 0 2px ${col}">${av}</div>
      <div class="shub-onl-body">
        <div class="shub-onl-name">${shubEsc(u.name||'—')}${isMe?' <span class="shub-me">Bạn</span>':''}</div>
        <div class="shub-onl-meta">
          ${u.uid?`<span class="shub-onl-acc">@${shubEsc(u.uid)}</span>`:''}
          <span class="shub-onl-role" style="background:${col}1a;color:${col}">${typeof roleIcon==='function'?roleIcon(u.role):''} ${shubEsc(typeof roleLabel==='function'?roleLabel(u.role):u.role)}</span>
        </div>
        <div class="shub-onl-st">🟢 Online · 👀 ${shubEsc(tabTxt)} · ${d.icon} ${shubEsc(d.label)}${durTxt?` · ⏱ ${shubEsc(durTxt)}`:''}</div>
      </div>
    </div>`;
  }).join('');
}

// ── Hàm dùng chung với phần cũ (chuyển từ Sidebar.js) ─────────────
// Tra avatar THẬT của 1 người trong danh sách "Đang truy cập" — presence (nhịp tim online) chỉ gửi
// tên/vai trò để nhẹ, KHÔNG gửi kèm ảnh avatar mỗi 20s; avatar luôn được lấy tươi từ DB.users (đã
// đồng bộ Firebase) theo "uid" (username) gửi kèm presence, fallback so tên nếu thiết bị cũ chưa
// gửi uid. Dùng chung cho Smart Hub và dải "Đang truy cập" trên Tổng quan.
function presenceAvatarHTML(u){
  const match = (typeof DB!=='undefined' && DB.users)
    ? DB.users.find(x=>(u.uid && x.username===u.uid) || x.name===u.name)
    : null;
  const avatar = match && match.avatar;
  return avatar ? `<img src="${avatar}" alt="avatar">` : userInitials(u.name);
}
// Điểm nhận danh sách presence (gọi từ presence.js mỗi lần heartbeat / có tín hiệu SSE).
// TRƯỚC ĐÂY vẽ vào khối "Đang truy cập" + "Tổng lượt quét" ở Sidebar; NAY đẩy vào Smart Hub.
function renderPresenceLists(online){
  shubSetOnline(online);
  // Đồng bộ luôn dải chi tiết trên Dashboard (nếu đang mở) để số liệu luôn mới.
  if(document.getElementById('onlineEl')){
    _lastOnlineList = online;
    renderOnlineStrip();
  }
}

// ── Khởi động: dựng bảng đúng 1 lần khi DOM sẵn sàng ───────────────
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', shubInit);
else shubInit();
