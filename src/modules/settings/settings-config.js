// src/modules/settings/settings-config.js — cấu hình dùng chung (/appConfig), tuỳ chọn cá nhân, phiên đăng nhập
const CFG_LS='dp_app_cfg';
// Mặc định = đúng hành vi trước khi nâng cấp
const CFG_DEFAULT={
  company:{name:'Đông Phương', systemName:'Đông Phương ERP', taxCode:'', address:'', phone:'', email:'', logo:''},
  security:{minPass:4, requireMix:false, maxFails:5, lockSec:15, idleMin:0},
  audit:{staffScope:'all', viewerScope:'all'},
  backup:{auto:false}
};
const CFG_RULES={'security.minPass':[4,32],'security.maxFails':[3,20],'security.lockSec':[5,3600],'security.idleMin':[0,1440]};
let _cfg=null;

function cfgFill(src){
  const out={};
  Object.keys(CFG_DEFAULT).forEach(g=>{ out[g]={}; Object.keys(CFG_DEFAULT[g]).forEach(k=>{ const v=src&&src[g]?src[g][k]:undefined; out[g][k]=(typeof v===typeof CFG_DEFAULT[g][k])?v:CFG_DEFAULT[g][k]; }); });
  return out;
}
function cfgGet(){
  if(!_cfg){ try{ _cfg=cfgFill(JSON.parse(localStorage.getItem(CFG_LS)||'null')); }catch(e){ _cfg=cfgFill(null); } }
  return _cfg;
}
function cfgStore(c){ _cfg=cfgFill(c); try{ localStorage.setItem(CFG_LS, JSON.stringify(_cfg)); }catch(e){} cfgApply(); }
function cfgPaths(a,b){ const out=[]; Object.keys(CFG_DEFAULT).forEach(g=>Object.keys(CFG_DEFAULT[g]).forEach(k=>{ if(a[g][k]!==b[g][k]) out.push(g+'.'+k); })); return out; }
const cfgAt=(c,p)=>{ const [g,k]=p.split('.'); return c[g][k]; };
function cfgValidate(c){
  for(const p of Object.keys(CFG_RULES)){ const v=cfgAt(c,p), [a,b]=CFG_RULES[p]; if(!Number.isInteger(v)||v<a||v>b) return 'Giá trị phải là số nguyên từ '+a+' đến '+b+' ('+p+')'; }
  if(!c.company.name.trim()) return 'Tên doanh nghiệp không được để trống';
  if(c.company.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.company.email)) return 'Email không hợp lệ';
  if(c.company.logo && (!/^data:image\/(png|jpe?g|webp);base64,/.test(c.company.logo) || c.company.logo.length>90000)) return 'Logo phải là ảnh PNG/JPG/WEBP nhỏ (dưới 60 KB)';
  if(['all','own','none'].indexOf(c.audit.staffScope)<0 || ['all','own','none'].indexOf(c.audit.viewerScope)<0) return 'Phạm vi xem nhật ký không hợp lệ';
  return '';
}
// Ghép 3 chiều: chỉ áp các mục MÌNH đã đổi; mục người khác vừa đổi khác giá trị → báo xung đột, không ghi đè
function cfgMerge(base, draft, server){
  const next=cfgFill(server), conflicts=[];
  cfgPaths(base,draft).forEach(p=>{
    if(cfgAt(next,p)!==cfgAt(base,p) && cfgAt(next,p)!==cfgAt(draft,p)) conflicts.push(p);
    else { const [g,k]=p.split('.'); next[g][k]=draft[g][k]; }
  });
  return {next, conflicts};
}
async function cfgLoad(){
  if(typeof fbOk!=='function'||!fbOk()||!navigator.onLine) return false;
  try{ const d=await fbRead('/appConfig'); if(d) cfgStore(d); return true; }catch(e){ return false; }
}
async function cfgSave(base, draft){
  if(!isAdmin()) return {ok:false, msg:'Chỉ Quản trị viên được thay đổi cấu hình hệ thống'};
  const err=cfgValidate(draft); if(err) return {ok:false, msg:err};
  const paths=cfgPaths(base,draft); if(!paths.length) return {ok:false, msg:'Không có thay đổi nào'};
  let next;
  try{
    if(!fbOk()) next=cfgMerge(base,draft,cfgGet()).next;
    else {
      if(!navigator.onLine) throw new Error('Mất mạng — chưa lưu được, thay đổi vẫn giữ trên biểu mẫu');
      let done=false;
      for(let i=0;i<3&&!done;i++){
        const cur=await fbReadETag('/appConfig');
        const m=cfgMerge(base,draft,cur.data);
        if(m.conflicts.length) return {ok:false, conflict:true, msg:'Người khác vừa sửa: '+m.conflicts.join(', ')+'. Bấm "Huỷ thay đổi" để xem giá trị mới.'};
        next=m.next;
        const w=await fbWriteETag('/appConfig', Object.assign({updatedAt:Date.now(), updatedBy:currentUser.name}, next), cur.etag, 'PUT');
        if(w.ok){ done=true; fbWrite('/zz_cfgHistory/'+Date.now(), {ts:Date.now(), by:currentUser.name, cfg:cfgFill(cur.data)}, 'PUT').catch(()=>{}); }
      }
      if(!done) throw new Error('Cấu hình đang được ghi liên tục, thử lại sau');
    }
  }catch(e){ auditEvent({action:'Chỉnh sửa', module:'Cài đặt', status:'fail', reason:String(e.message||e)}); return {ok:false, msg:'Lưu thất bại: '+(e.message||e)}; }
  auditEvent({action:'Chỉnh sửa', module:'Cài đặt', entity:'Cấu hình hệ thống', objectId:'appConfig', detail:paths.join(', '), sec:paths.some(p=>/^(security|audit)\./.test(p)),
    changes:paths.map(p=>({f:p, b:/logo/.test(p)?'[ảnh cũ]':String(cfgAt(base,p)), a:/logo/.test(p)?'[ảnh mới]':String(cfgAt(next,p))}))});
  cfgStore(next);
  return {ok:true, msg:'Đã lưu '+paths.length+' thay đổi'};
}

// ── Tuỳ chọn cá nhân (theo tài khoản, trên thiết bị này) ──
const PREF_DEFAULT={accent:'', zoom:100, dense:false, hidden:[], notify:{}};
const prefKey=()=>'dp_pref_'+((typeof currentUser!=='undefined'&&currentUser&&currentUser.id)||'guest');
function prefGet(){ try{ return Object.assign({}, PREF_DEFAULT, JSON.parse(localStorage.getItem(prefKey())||'{}')); }catch(e){ return Object.assign({},PREF_DEFAULT); } }
function prefSet(k,v){ const p=prefGet(); p[k]=v; try{ localStorage.setItem(prefKey(), JSON.stringify(p)); }catch(e){} prefApply(); }
function prefReset(){ try{ localStorage.removeItem(prefKey()); }catch(e){} prefApply(); }
function prefApply(){
  const p=prefGet(), root=document.documentElement;
  if(/^#[0-9a-f]{6}$/i.test(p.accent)){ root.style.setProperty('--brand',p.accent); root.style.setProperty('--brand2',p.accent); }
  else { root.style.removeProperty('--brand'); root.style.removeProperty('--brand2'); }
  if(document.body) document.body.classList.toggle('dp-dense', !!p.dense);
  let st=document.getElementById('dpPrefStyle'); if(!st){ st=document.createElement('style'); st.id='dpPrefStyle'; document.head.appendChild(st); }
  const hide=(p.hidden||[]).filter(t=>/^[A-Za-z]+$/.test(t)&&t!=='settings');
  st.textContent=(hide.length?hide.map(t=>`#sbi-${t},#bn-${t}`).join(',')+'{display:none!important}':'')+([90,110,120].includes(+p.zoom)?`#mc{zoom:${p.zoom/100}}`:'');
}
function dpNotifLevel(type){ const v=(prefGet().notify||{})[type]; return v==='off'||v==='normal'?v:'high'; }
function cfgApply(){
  if(typeof document==='undefined') return;
  const c=cfgGet().company;
  if(c.systemName) document.title=c.systemName;
  const logo=document.getElementById('sbBrandLogo');
  if(logo){ const src=c.logo || (typeof DP_LOGO_DATAURL!=='undefined'?DP_LOGO_DATAURL:''); if(src) logo.src=src; }
}

// ── Chính sách mật khẩu & phiên ──
function dpPasswordError(pw){
  const s=cfgGet().security;
  if(pw.length<s.minPass) return 'Mật khẩu ít nhất '+s.minPass+' ký tự';
  if(s.requireMix && !(/[A-Za-zÀ-ỹ]/.test(pw)&&/\d/.test(pw))) return 'Mật khẩu phải có cả chữ và số';
  return '';
}
const lsNum=k=>Number(localStorage.getItem(k)||0);
function dpSessionStart(user){
  try{
    localStorage.setItem('dp_force_seen', String(user.forceLogoutAt||0));
    localStorage.setItem('dp_last_active', String(Date.now()));
    const known=JSON.parse(localStorage.getItem('dp_known_users')||'[]');
    if(known.indexOf(user.id)<0){
      auditEvent({action:'Cảnh báo', label:'Đăng nhập trên thiết bị mới', module:'Bảo mật', userId:user.id, user:user.name, username:user.username, role:user.role, detail:'Lần đầu tài khoản này đăng nhập trên thiết bị', sec:true});
      localStorage.setItem('dp_known_users', JSON.stringify(known.concat(user.id)));
    }
    prefApply();
  }catch(e){}
}
function dpSessionReason(user, now, lastActive, forceSeen, idleMin){
  if(user.locked) return 'Tài khoản đã bị khoá';
  if(Number(user.forceLogoutAt||0)>forceSeen) return 'Quản trị viên kết thúc phiên';
  if(idleMin>0 && lastActive && now-lastActive>idleMin*60000) return 'Hết phiên do không thao tác '+idleMin+' phút';
  return '';
}
function dpSessionCheck(){
  if(typeof currentUser==='undefined'||!currentUser) return;
  const u=DB.users.find(x=>x.id===currentUser.id); if(!u) return;
  const tv=typeof dhTvLocked==='function'&&dhTvLocked();
  const why=dpSessionReason(u, Date.now(), lsNum('dp_last_active'), lsNum('dp_force_seen'), tv?0:cfgGet().security.idleMin);
  if(!why) return;
  auditEvent({action:'Đăng xuất', label:'Kết thúc phiên', module:'Bảo mật', reason:why, detail:why, sec:true});
  doLogout(); showToast('🔒 '+why, true);
}
document.addEventListener('DOMContentLoaded', ()=>{
  let last=0;
  const touch=()=>{ if(Date.now()-last<5000) return; dpSessionCheck(); last=Date.now(); if(typeof currentUser!=='undefined'&&currentUser) localStorage.setItem('dp_last_active', String(last)); };
  ['click','keydown','touchstart'].forEach(e=>document.addEventListener(e, touch, {passive:true}));
  setInterval(dpSessionCheck, 15000);
  setTimeout(()=>{ dpSessionCheck(); prefApply(); cfgApply(); cfgLoad(); }, 800);
  // Sao lưu tự động: tắt mặc định; chỉ chạy trên máy Admin khi được bật (tối đa 1 bản/24 giờ)
  setInterval(()=>{ if(cfgGet().backup.auto && typeof currentUser!=='undefined' && currentUser && isAdmin() && navigator.onLine) maybeRunAutoBackup(); }, 30*60*1000);
});
