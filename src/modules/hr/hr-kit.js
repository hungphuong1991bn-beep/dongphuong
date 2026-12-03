// src/modules/hr/hr-kit.js — v2.15.0: tiện ích giao diện dùng chung cho phân hệ Nhân sự mở rộng (form động, bảng, biểu đồ SVG)
function hrEsc(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function hrNowYmd(){ return (typeof todayStr === 'function') ? todayStr() : new Date().toISOString().slice(0, 10); }
function hrFmtD(iso){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || '—'); }
function hrFmtTs(ts){ if(!ts) return '—'; const d = new Date(ts), p = n => String(n).padStart(2, '0'); return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
function hrDaysBetween(a, b){ const pa = /^(\d{4})-(\d{2})-(\d{2})/.exec(a || ''), pb = /^(\d{4})-(\d{2})-(\d{2})/.exec(b || ''); if(!pa || !pb) return null; return Math.round((Date.UTC(+pb[1], +pb[2] - 1, +pb[3]) - Date.UTC(+pa[1], +pa[2] - 1, +pa[3])) / 86400000); }
function hrWorkerName(id){ const w = ((typeof DB !== 'undefined' && DB.workers) || []).find(x => x.id === id); return w ? (w.name || '(chưa đặt tên)') : '(đã xoá)'; }
function hrWorkerOptions(filterFn){
  return ((DB.workers || []).filter(w => !filterFn || filterFn(w))).slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'vi'))
    .map(w => ({v: w.id, l: (w.name || '(chưa đặt tên)') + (w.maNV ? ' · ' + w.maNV : '') + (w.boPhan ? ' · ' + w.boPhan : '')}));
}

// ── Hộp thoại form động ──
let _hrFormCb = null, _hrFormSpec = null;
function hrFormDialog(o){
  let el = document.getElementById('hrFormModal');
  if(!el){ el = document.createElement('div'); el.className = 'modal'; el.id = 'hrFormModal'; document.body.appendChild(el); }
  _hrFormSpec = o; _hrFormCb = o.onSubmit;
  const v = o.values || {};
  const field = f => {
    const val = v[f.key] != null ? v[f.key] : (f.default != null ? f.default : '');
    const id = 'hrf_' + f.key, ro = f.readonly ? ' disabled' : '';
    let inp;
    if(f.type === 'select'){
      const opts = (f.options || []).map(x => typeof x === 'object' ? x : {v: x, l: x});
      inp = '<select id="' + id + '" class="field-inp"' + ro + '><option value="">-- Chọn --</option>' + opts.map(x => '<option value="' + hrEsc(x.v) + '"' + (String(x.v) === String(val) ? ' selected' : '') + '>' + hrEsc(x.l) + '</option>').join('') + '</select>';
    } else if(f.type === 'textarea'){ inp = '<textarea id="' + id + '" class="field-inp" style="min-height:60px;resize:vertical" placeholder="' + hrEsc(f.placeholder || '') + '"' + ro + '>' + hrEsc(val) + '</textarea>'; }
    else inp = '<input id="' + id + '" class="field-inp" type="' + (f.type || 'text') + '" value="' + hrEsc(val) + '" placeholder="' + hrEsc(f.placeholder || '') + '"' + (f.type === 'number' ? ' step="any"' + (f.min != null ? ' min="' + f.min + '"' : '') + (f.max != null ? ' max="' + f.max + '"' : '') : '') + ro + '>';
    return '<div class="field" style="' + (f.full ? 'grid-column:1/-1' : '') + '"><div class="field-lbl">' + hrEsc(f.label) + (f.required ? ' *' : '') + '</div>' + inp + (f.hint ? '<div style="font-size:10.5px;color:var(--text4);margin-top:2px">' + hrEsc(f.hint) + '</div>' : '') + '</div>';
  };
  el.innerHTML = '<div class="modal-box"><div class="modal-handle"></div><div class="modal-title">' + hrEsc(o.title) + '</div>' +
    '<div class="hr-form-grid">' + (o.fields || []).map(field).join('') + '</div><div id="hrFormErr" class="hr-form-err" role="alert"></div>' +
    '<div class="modal-footer"><button class="btn btn-ghost" type="button" onclick="hrFormClose()">Hủy</button><button class="btn btn-primary" type="button" id="hrFormOk" onclick="hrFormSubmit()">' + hrEsc(o.submitLabel || '💾 Lưu') + '</button></div></div>';
  if(typeof openModal === 'function') openModal('hrFormModal'); else el.classList.add('open');
}
function hrFormClose(){ if(typeof closeModal === 'function') closeModal('hrFormModal'); else { const e = document.getElementById('hrFormModal'); if(e) e.classList.remove('open'); } _hrFormCb = null; }
function hrFormValues(){
  const out = {};
  ((_hrFormSpec && _hrFormSpec.fields) || []).forEach(f => { const e = document.getElementById('hrf_' + f.key); if(!e) return; let x = e.value; if(typeof x === 'string') x = x.trim(); out[f.key] = (f.type === 'number' && x !== '') ? Number(x) : x; });
  return out;
}
function hrFormSubmit(){
  const spec = _hrFormSpec; if(!spec || !_hrFormCb) return;
  const vals = hrFormValues(), err = document.getElementById('hrFormErr');
  for(const f of spec.fields){
    if(f.required && (vals[f.key] === '' || vals[f.key] == null)){ err.textContent = '⚠️ Vui lòng nhập: ' + f.label; return; }
    if(f.type === 'number' && vals[f.key] !== '' && vals[f.key] != null){ if(!isFinite(vals[f.key])){ err.textContent = '⚠️ ' + f.label + ' không hợp lệ'; return; } if(f.min != null && vals[f.key] < f.min || f.max != null && vals[f.key] > f.max){ err.textContent = '⚠️ ' + f.label + ' phải từ ' + (f.min != null ? f.min : '…') + ' đến ' + (f.max != null ? f.max : '…'); return; } }
  }
  const r = _hrFormCb(vals);
  if(typeof r === 'string' && r){ err.textContent = '⚠️ ' + r; return; }
  hrFormClose();
}

// ── Biểu đồ SVG nhẹ ──
function hrBarsH(items, o){      // items: [{label, value, color?}] — thanh ngang, không tràn chữ
  o = o || {}; const max = Math.max(1, ...items.map(i => i.value)), total = items.reduce((s, i) => s + i.value, 0);
  if(!items.length || !total) return '<div class="hr-empty">Chưa có dữ liệu</div>';
  return '<div class="hr-bars">' + items.map((i, k) => '<div class="hr-bar-row" title="' + hrEsc(i.label) + ': ' + i.value + '"><span class="hr-bar-lbl">' + hrEsc(i.label) + '</span><span class="hr-bar-track"><span class="hr-bar-fill" style="width:' + Math.max(2, Math.round(i.value / max * 100)) + '%;background:' + (i.color || ['#2563eb', '#0d9488', '#7c3aed', '#d97706', '#db2777', '#0891b2'][k % 6]) + '"></span></span><b class="hr-bar-val">' + i.value + (o.pct ? ' <small>' + Math.round(i.value / total * 100) + '%</small>' : '') + '</b></div>').join('') + '</div>';
}
function hrBarsGrouped(labels, series){   // series: [{name,color,values[]}]
  const max = Math.max(1, ...series.flatMap(s => s.values)), W = 560, H = 170, pl = 26, pb = 22, n = labels.length, gw = (W - pl) / Math.max(1, n), bw = Math.max(4, Math.min(16, gw / (series.length + 1)));
  if(!series.some(s => s.values.some(v => v > 0))) return '<div class="hr-empty">Chưa có biến động trong 12 tháng gần đây</div>';
  let g = '';
  [0, .5, 1].forEach(t => { const y = H - pb - (H - pb - 8) * t; g += '<line x1="' + pl + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="currentColor" opacity=".12"/><text x="2" y="' + (y + 3) + '" font-size="9" fill="currentColor" opacity=".6">' + Math.round(max * t) + '</text>'; });
  labels.forEach((l, i) => { const x0 = pl + i * gw + (gw - bw * series.length) / 2;
    series.forEach((s, k) => { const h = (H - pb - 8) * (s.values[i] / max); g += '<rect x="' + (x0 + k * bw) + '" y="' + (H - pb - h) + '" width="' + (bw - 1) + '" height="' + h + '" rx="2" fill="' + s.color + '"><title>' + hrEsc(l + ' · ' + s.name + ': ' + s.values[i]) + '</title></rect>'; });
    g += '<text x="' + (pl + i * gw + gw / 2) + '" y="' + (H - 6) + '" font-size="9" text-anchor="middle" fill="currentColor" opacity=".7">' + hrEsc(l) + '</text>'; });
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="hr-svg" role="img" aria-label="Biến động nhân sự theo tháng">' + g + '</svg><div class="hr-legend">' + series.map(s => '<span><i style="background:' + s.color + '"></i>' + hrEsc(s.name) + '</span>').join('') + '</div>';
}
function hrStackBar(parts){      // parts: [{label,value,color}]
  const total = parts.reduce((s, p) => s + p.value, 0); if(!total) return '<div class="hr-empty">Chưa có dữ liệu</div>';
  return '<div class="hr-stack" role="img">' + parts.filter(p => p.value > 0).map(p => '<span style="width:' + (p.value / total * 100) + '%;background:' + p.color + '" title="' + hrEsc(p.label + ': ' + p.value) + '">' + (p.value / total > .08 ? p.value : '') + '</span>').join('') + '</div><div class="hr-legend">' + parts.map(p => '<span><i style="background:' + p.color + '"></i>' + hrEsc(p.label) + ' <b>' + p.value + '</b></span>').join('') + '</div>';
}
