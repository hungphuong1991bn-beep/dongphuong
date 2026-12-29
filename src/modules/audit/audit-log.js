// src/modules/audit/audit-log.js  — tách nguyên văn từ index.html gốc (v2.5.141), KHÔNG đổi logic
// ───────────── (hết phần mô tả — bên dưới là mã GỐC, chuyển nguyên văn) ─────────────


function saveLog(){
  logSave();
  if(!fbOk()) return;
  fbWrite('/log', actLog.slice(0,300), 'PUT').catch(()=>{});
}

// ════════════════════════════════════════════════════════════
// ACTIVITY LOG
// ════════════════════════════════════════════════════════════
function log(action, detail, orderId, before, after){
  const e = {
    id:'l'+Date.now()+Math.random().toString(36).slice(2,5),
    ts: Date.now(),
    user: currentUser?.name||'?',
    userId: currentUser?.id||'?',
    role: currentUser?.role||'?',
    action, detail:''+( detail||''), orderId:orderId||'',
    before: before||null, after: after||null,
    read: false
  };
  actLog.unshift(e);
  if(actLog.length>300) actLog=actLog.slice(0,300);
  saveLog();
  updateLogBadge();
}

function updateLogBadge(){
  const n = actLog.filter(l=>!l.read).length;
  const sb = document.getElementById('sbLogBadge');
  if(sb){ sb.style.display=n>0?'inline-block':'none'; sb.textContent=n>9?'9+':n||'!'; }
  const bl = document.getElementById('bnLog');
  if(bl) bl.classList.toggle('show', n>0);
}

// Gộp nhật ký theo id (không thay cả danh sách) để không sót thao tác của thiết bị khác
function dpMergeLog(remote){
  if(!Array.isArray(remote)) return;
  const map=new Map(actLog.map(l=>[l.id,l])), n=map.size;
  remote.forEach(l=>{ if(l && l.id && !map.has(l.id)) map.set(l.id,l); });
  if(map.size===n) return;
  actLog=[...map.values()].sort((a,b)=>b.ts-a.ts).slice(0,300); logSave(); updateLogBadge();
}
// Bổ sung ghi nhật ký cho các thao tác trước đây không ghi (chỉ ghi khi dữ liệu thật sự đổi)
function dpWatch(name, label, snap){
  const f=window[name]; if(typeof f!=='function') return;
  window[name]=function(...a){
    const b=snap(a), r=f.apply(this,a);
    const done=()=>{ const c=snap(a); if(String(b)===String(c)) return;
      const x=[].concat(b), y=[].concat(c);
      const gone=x.filter(v=>!y.includes(v)).join('; '), added=y.filter(v=>!x.includes(v)).join('; ');
      log(label, (added||gone).slice(0,200), '', gone?{value:gone}:null, added?{value:added}:null); };
    if(r && r.then) r.then(done); else done();
    return r;
  };
}
window.addEventListener('load',()=>{
  const tree=()=>(DB.csTemplates||[]).flatMap(g=>['Nhóm '+g.name].concat((g.sections||[]).flatMap(s=>[g.name+' / '+s.name].concat((s.items||[]).map(i=>g.name+' / '+s.name+' / '+i.name+(i.std?' ('+i.std+')':''))))));
  ['csAddGroup','csRenameGroup','csDeleteGroup','csAddSection','csRenameSection','csDeleteSection','csAddItem','csEditItem','csDeleteItem'].forEach(n=>dpWatch(n,'Sửa mẫu Check Sheet',tree));
  dpWatch('csCycleCell','Ghi Check Sheet',a=>{
    const ym=csYM(), v=((DB.csData[ym]||{})[a[0]]||{})[a[1]]||'';
    let name=a[0]; (DB.csTemplates||[]).forEach(g=>(g.sections||[]).forEach(s=>(s.items||[]).forEach(i=>{ if(i.id===a[0]) name=g.name+' / '+i.name; })));
    return name+' · ngày '+a[1]+'/'+ym+': '+(v==='ok'?'Đạt':v==='ng'?'Không đạt':'Trống');
  });
  ['addQrNote','attachQrImage'].forEach(n=>dpWatch(n,n==='addQrNote'?'Thêm ghi chú QR':'Đính kèm ảnh QR',()=>(DB.qrProducts||[]).map(p=>(p.code||p.id)+' · '+JSON.stringify(p).length+' ký tự')));
});
