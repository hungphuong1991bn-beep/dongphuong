// src/components/shared/ActionMenu.js  — tách nguyên văn từ index.html gốc (v2.5.141), KHÔNG đổi logic
// ───────────── (hết phần mô tả — bên dưới là mã GỐC, chuyển nguyên văn) ─────────────

// Đóng toàn bộ menu ⋯/⋮ đang mở (dùng chung cho dd-menu & ht-menu)
function closeAllActionMenus(){
  const menu = document.getElementById('globalActionMenu');
  if(menu){ menu.classList.remove('open','am-menu'); menu.style.display='none'; menu.innerHTML=''; menu.dataset.forId=''; menu.removeAttribute('role'); }
  // Nút ⋮ đang ở trạng thái mở (menu dựng bởi dpActionMenu) → trả về đóng, cho trình đọc màn hình
  document.querySelectorAll('[data-am-btn][aria-expanded="true"]').forEach(function(b){ b.setAttribute('aria-expanded','false'); });
}
// Định vị menu ⋯/⋮ theo position:fixed để không bị Card/danh sách che/cắt,
// tự lật lên trên hoặc sang trái nếu không đủ chỗ phía dưới/phải màn hình
function openActionMenu(menuEl, btnEl){
  const r = btnEl.getBoundingClientRect();
  menuEl.style.left = '-9999px'; menuEl.style.top = '-9999px';
  menuEl.classList.add('open'); menuEl.style.display = 'block';
  const mw = menuEl.offsetWidth || 180, mh = menuEl.offsetHeight || 120;
  const vw = window.innerWidth, vh = window.innerHeight;
  let left = r.right - mw;
  if(left < 8) left = 8;
  if(left + mw > vw - 8) left = Math.max(8, vw - 8 - mw);
  let top = r.bottom + 4;
  if(top + mh > vh - 8) top = r.top - mh - 4;
  if(top < 8) top = 8;
  menuEl.style.left = left + 'px';
  menuEl.style.top = top + 'px';
}
document.addEventListener('click', closeAllActionMenus);
window.addEventListener('scroll', closeAllActionMenus, true);
window.addEventListener('resize', closeAllActionMenus);

// ── Menu ⋯/⋮ dùng chung (gắn cuối body, luôn nổi trên cùng, không bị danh sách
// làm mới đè mất giữa chừng như trước) ──
(function(){
  if(!document.getElementById('globalActionMenu')){
    const gm = document.createElement('div');
    gm.id = 'globalActionMenu';
    gm.className = 'dd-menu';
    document.body.appendChild(gm);
  }
  // Lớp nền mờ chỉ hiện ở điện thoại khi menu mở dạng bảng trượt từ đáy (xem action-menu.css)
  const gmEl = document.getElementById('globalActionMenu');
  if(gmEl && !document.getElementById('amBackdrop')){
    const bd = document.createElement('div');
    bd.id = 'amBackdrop';
    bd.setAttribute('aria-hidden','true');
    gmEl.insertAdjacentElement('afterend', bd);
  }
})();

// ════════════════════════════════════════════════════════════
// MENU THAO TÁC DÙNG CHUNG  dpActionMenu(ev, key, items, opts)
// Một nút ⋮ mỗi dòng → menu có icon + tên thao tác + đường phân cách.
//   ev    : sự kiện click của nút ⋮ (để định vị menu cạnh nút)
//   key   : định danh duy nhất cho dòng (bấm lại cùng dòng = đóng menu)
//   items : [{label, icon(SVG html), tone:'neutral|blue|green|orange|red', onclick:'mã JS dạng chuỗi'} | {divider:true}]
//   opts  : {title} — tiêu đề hiện ở bảng trượt trên điện thoại
// Định vị/lật lên/lật trái do openActionMenu() ở trên lo (position:fixed, không bị bảng cắt).
// Điện thoại (≤640px): menu hiện dạng bảng trượt từ đáy, hàng cao ≥48px để bấm cảm ứng.
// onclick của từng mục do mã gọi tạo ra (không nhận chuỗi từ người dùng); label luôn được escape.
// ════════════════════════════════════════════════════════════
function dpAmEsc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function dpActionMenuHtml(items, opts){
  opts = opts || {};
  // bỏ đường kẻ đứng đầu/cuối/liên tiếp để không có vạch thừa
  const clean = []; (items||[]).forEach(function(it){ if(!it) return; if(it.divider){ if(clean.length && !clean[clean.length-1].divider) clean.push(it); } else clean.push(it); });
  while(clean.length && clean[clean.length-1].divider) clean.pop();
  return (opts.title ? '<div class="am-title">' + dpAmEsc(opts.title) + '</div>' : '') + clean.map(function(it){
    if(it.divider) return '<div class="am-sep" role="separator"></div>';
    return '<button type="button" role="menuitem" class="am-item am-' + dpAmEsc(it.tone || 'neutral') + '" onclick="closeAllActionMenus();' + (it.onclick || '') + '">' +
      (it.icon || '') + '<span>' + dpAmEsc(it.label) + '</span></button>';
  }).join('');
}
function dpActionMenu(ev, key, items, opts){
  if(ev && ev.stopPropagation) ev.stopPropagation();
  const menu = document.getElementById('globalActionMenu');
  if(!menu) return;
  const wasOpenForThis = menu.classList.contains('open') && menu.dataset.forId === key;
  closeAllActionMenus();
  if(wasOpenForThis) return;
  const btn = ev && ev.target && ev.target.closest ? ev.target.closest('button') : null;
  menu.innerHTML = dpActionMenuHtml(items, opts);
  if(!menu.querySelector('.am-item')){ menu.innerHTML = ''; return; }   // không có thao tác hợp lệ nào → không mở menu rỗng
  menu.className = 'dd-menu am-menu';
  menu.setAttribute('role', 'menu');
  menu.dataset.forId = key;
  if(btn){
    btn.setAttribute('data-am-btn', '1'); btn.setAttribute('aria-expanded', 'true');
    openActionMenu(menu, btn);
    const first = menu.querySelector('.am-item'); if(first && first.focus) try{ first.focus({preventScroll:true}); }catch(e){}
  }
}
// Bàn phím: Esc đóng menu; ↑/↓ di chuyển giữa các mục
document.addEventListener('keydown', function(e){
  const menu = document.getElementById('globalActionMenu');
  if(!menu || !menu.classList.contains('open') || !menu.classList.contains('am-menu')) return;
  if(e.key === 'Escape'){ const id = menu.dataset.forId; closeAllActionMenus(); const b = document.querySelector('[data-am-for="' + id + '"]'); if(b && b.focus) b.focus(); return; }
  if(e.key === 'ArrowDown' || e.key === 'ArrowUp'){
    const its = Array.prototype.slice.call(menu.querySelectorAll('.am-item')); if(!its.length) return;
    let i = its.indexOf(document.activeElement); i = e.key === 'ArrowDown' ? (i + 1) % its.length : (i <= 0 ? its.length - 1 : i - 1);
    its[i].focus(); e.preventDefault();
  }
});
