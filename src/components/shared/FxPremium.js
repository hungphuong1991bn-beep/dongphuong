// src/components/shared/FxPremium.js — hiệu ứng giao diện (đi cặp với src/styles/fx-premium.css).
// Chỉ trang trí: không đọc/ghi DB, không đổi logic. Chạy lỗi thì app vẫn hoạt động bình thường.
(function(){
  'use strict';
  const mq = q => !!(window.matchMedia && window.matchMedia(q).matches);
  const off = () => mq('(prefers-reduced-motion:reduce)') || /\b(dh-tv-fullscreen|sf-tv)\b/.test(document.body.className);
  const EASE = 'cubic-bezier(.16,1,.3,1)';

  // ── Chuyển tab: các khối trượt vào lần lượt, thanh tiến độ chạy dài ra ──
  // Chỉ chạy khi ĐỔI TAB; đồng bộ realtime vẽ lại cùng tab thì không diễn lại (tránh nhấp nháy).
  function enter(){
    const mc = document.getElementById('mc');
    if(!mc || off() || !mc.animate) return;
    let box = mc;
    while(box.children.length === 1 && box.firstElementChild.children.length) box = box.firstElementChild;
    let i = 0;
    for(const el of box.children){
      if(!el.offsetHeight) continue;
      const pos = getComputedStyle(el).position;
      if(pos === 'fixed' || pos === 'sticky') continue;
      // fill:'backwards' → diễn xong không để lại transform nào trên phần tử
      el.animate([{opacity:0, transform:'translateY(16px)'},{opacity:1, transform:'none'}],
        {duration:480, delay:i*55, easing:EASE, fill:'backwards'});
      if(++i >= 8) break;
    }
    mc.querySelectorAll('.kh-bar-fill,.progress-fill,.khc-progress-fill,.ver-storage-fill,.sf-mbar i,.sf-prog i').forEach((el,n)=>{
      if(n < 40) el.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}],
        {duration:900, delay:220, easing:EASE, fill:'backwards'});
    });
  }
  const goTabGoc = window.goTab;
  if(typeof goTabGoc === 'function'){
    let last = null;
    window.goTab = function(){
      const r = goTabGoc.apply(this, arguments);
      try{
        const now = document.body.dataset.tab;
        if(now !== last){ last = now; enter(); }
      }catch(e){}
      return r;
    };
  }

  // ── Đèn rọi theo con trỏ: 1 lớp phủ duy nhất, không chèn gì vào thẻ ──
  const CARDS = '.sf-kpi,.sf-panel,.dd-stat,.khc-card,.khm-stat-card,.np-kpi,.att2-card,.htm-stat,.profile-card';
  if(mq('(hover:hover) and (pointer:fine)')){
    const spot = document.createElement('div');
    spot.id = 'fxpSpot'; spot.setAttribute('aria-hidden','true');
    document.body.appendChild(spot);
    let x = 0, y = 0, target = null, queued = false;
    const hide = () => { target = null; spot.classList.remove('on'); };
    const draw = () => {
      queued = false;
      const card = target && target.isConnected && !off() && target.closest(CARDS);
      if(!card) return hide();
      const r = card.getBoundingClientRect();
      // không vẽ đè lên header khi thẻ đã cuộn khuất bên dưới
      const wrap = document.getElementById('mainWrap');
      const top = wrap ? wrap.getBoundingClientRect().top : 0;
      spot.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;` +
        `border-radius:${getComputedStyle(card).borderRadius};clip-path:inset(${Math.max(0, top-r.top)}px 0 0 0);` +
        `--mx:${x-r.left}px;--my:${y-r.top}px`;
      spot.classList.add('on');
    };
    const queue = () => { if(!queued){ queued = true; requestAnimationFrame(draw); } };
    document.addEventListener('pointermove', e => { x = e.clientX; y = e.clientY; target = e.target; queue(); }, {passive:true});
    document.addEventListener('scroll', hide, {passive:true, capture:true});
    document.addEventListener('click', hide, true);
    document.documentElement.addEventListener('pointerleave', hide);
  }

  // ── Gợn sóng khi bấm nút (lớp phủ tạm, không sửa nội dung nút) ──
  const PRESS = '.btn,.ds-btn,.login-btn,.kh-abtn,.bn,.sb-item,.dd-status-tab';
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest(PRESS);
    if(!b || b.disabled || off()) return;
    const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
    const d = 2 * Math.hypot(r.width, r.height);
    const wave = document.createElement('span');
    wave.className = 'fxp-ripple'; wave.setAttribute('aria-hidden','true');
    wave.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${cs.borderRadius};color:${cs.color}`;
    const dot = document.createElement('i');
    dot.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX-r.left-d/2}px;top:${e.clientY-r.top-d/2}px`;
    wave.appendChild(dot);
    document.body.appendChild(wave);
    setTimeout(() => wave.remove(), 600);
  }, {passive:true});
})();
