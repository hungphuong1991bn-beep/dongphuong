// src/modules/audit/audit-core.js — logic thuần của nhật ký (không đụng DOM/mạng, test được bằng Node)
(function(root){
  // Không bao giờ đưa vào nhật ký
  const SECRET = /pass(word)?|salt|token|secret|api_?key|refresh|^pin$|^pw$|luong|salary/i;
  const MASK = ['cccd','soTaiKhoan','nganHang'];
  const NOISE = ['version','ver','updatedAt','updatedBy','lastLoginAt','createdAt','hist'];
  const LABEL = {status:'Trạng thái',stage:'Công đoạn',customer:'Khách hàng',priority:'Ưu tiên',doneQty:'Đã sản xuất',qty:'Số lượng',kg:'Khối lượng',note:'Ghi chú',ghiChu:'Ghi chú',deliveryDate:'Hạn giao',po:'PO',type:'Loại',material:'Vật liệu',thickness:'Dày',width:'Rộng',length:'Dài',phi:'Phi',address:'Địa chỉ',diaChi:'Địa chỉ',name:'Họ tên',username:'Tài khoản',role:'Quyền',email:'Email',phone:'Điện thoại',sdt:'Điện thoại',chucVu:'Chức vụ',position:'Chức vụ',boPhan:'Bộ phận',department:'Bộ phận',trangThai:'Trạng thái',locked:'Khoá tài khoản',forceLogoutAt:'Buộc đăng xuất',machineAssign:'Phân công máy',ngaySinh:'Ngày sinh',date:'Ngày',fromDate:'Từ ngày',toDate:'Đến ngày',lydo:'Lý do',loai:'Loại',matCodes:'Mã nguyên liệu',avatar:'Ảnh đại diện'};
  const COLLS = {
    orders:{module:'Đơn hàng', entity:'Đơn hàng', name:r=>[r.customer,r.po].filter(Boolean).join(' · ')},
    users:{module:'Tài khoản', entity:'Tài khoản', name:r=>r.name||r.username},
    workers:{module:'Nhân sự', entity:'Nhân viên', name:r=>r.name},
    kyLuat:{module:'Nhân sự', entity:'Kỷ luật', name:r=>r.workerName||r.loai},
    nghiPhep:{module:'Nhân sự', entity:'Nghỉ phép', name:r=>r.workerName||r.loai},
    lichLamViec:{module:'Công việc', entity:'Lịch làm việc', name:r=>r.title||r.name||r.date},
    baoTri:{module:'Thiết bị', entity:'Bảo trì máy', name:r=>r.machineName||r.machine||r.title},
    qrProducts:{module:'Kho', entity:'Thành phẩm QR', name:r=>r.code||r.customer},
    khuonCatalog:{module:'Thiết bị', entity:'Danh mục khuôn', name:r=>r.name||r.size},
    khuonQty:{module:'Thiết bị', entity:'Kho khuôn', name:r=>r.name||r.size},
    nguyenLieuLog:{module:'Sản xuất', entity:'Nhật ký đùn', name:r=>r.date||r.ngay},
    mayRutLog:{module:'Sản xuất', entity:'Nhật ký rút', name:r=>r.date||r.ngay},
    mayDanhBongLog:{module:'Sản xuất', entity:'Nhật ký đánh bóng/cắt', name:r=>r.date||r.ngay}
  };
  const STATUS = {pending:'Chờ SX',running:'Đang chạy',done:'Hoàn thành',paused:'Tạm dừng',cancelled:'Đã huỷ',approved:'Đã duyệt',rejected:'Từ chối'};

  function val(k, v){
    if(v===undefined || v===null || v==='') return '';
    if(MASK.indexOf(k)>=0) return '••••'+String(v).slice(-3);
    if(typeof v==='boolean') return v?'Có':'Không';
    if(typeof v==='object') v = JSON.stringify(clean(v));
    v = String(v);
    if(/^data:/.test(v)) return '[tệp/ảnh]';
    if((k==='status'||k==='trangThai') && STATUS[v]) return STATUS[v];
    return v.length>200 ? v.slice(0,200)+'…' : v;
  }
  function clean(o){
    if(Array.isArray(o)) return o.map(clean);
    if(!o || typeof o!=='object') return typeof o==='string' && /^data:/.test(o) ? '[tệp/ảnh]' : o;
    const r={}; Object.keys(o).forEach(k=>{ if(!SECRET.test(k)) r[k]=clean(o[k]); }); return r;
  }
  const isObj = v => v && typeof v==='object' && !Array.isArray(v);
  function changes(before, after){
    const b=before||{}, a=after||{}, out=[];
    Object.keys(Object.assign({},b,a)).forEach(k=>{
      if(k[0]==='_' || NOISE.indexOf(k)>=0 || k==='id') return;
      if(JSON.stringify(b[k])===JSON.stringify(a[k])) return;
      // Mật khẩu: chỉ ghi "đã thay đổi", không bao giờ ghi giá trị
      if(SECRET.test(k)){ if(/pass|salt/i.test(k) && before && after && !out.some(c=>c.f==='Mật khẩu')) out.push({f:'Mật khẩu', b:'••••', a:'•••• (đã đổi)'}); return; }
      if(isObj(b[k]) || isObj(a[k])){
        const x=b[k]||{}, y=a[k]||{};
        Object.keys(Object.assign({},x,y)).forEach(s=>{ if(!SECRET.test(s) && JSON.stringify(x[s])!==JSON.stringify(y[s])) out.push({f:(LABEL[k]||k)+' › '+(LABEL[s]||s), b:val(s,x[s]), a:val(s,y[s])}); });
        return;
      }
      const c={f:LABEL[k]||k, b:val(k,b[k]), a:val(k,a[k])};
      if(c.b!==c.a) out.push(c);
    });
    return out.slice(0,40);
  }
  function toMap(list){
    const m=new Map();
    (Array.isArray(list)?list:Object.values(list||{})).forEach(r=>{ if(r && r.id!=null) m.set(String(r.id), JSON.stringify(r)); });
    return m;
  }
  function orderModule(keys){
    if(keys.some(k=>/^(machineAssign|planned|planDate)/.test(k))) return 'Kế hoạch sản xuất';
    if(keys.some(k=>/^(doneQty|stage|progress|run|paused|startedAt|sessions|accum)/i.test(k))) return 'Sản xuất';
    return 'Đơn hàng';
  }
  function actionFor(beforeRec, afterRec, keys){
    const s = afterRec.status!==undefined ? 'status' : 'trangThai';
    if(keys.indexOf(s)>=0){
      const v=String(afterRec[s]);
      if(/approved|đã duyệt/i.test(v)) return 'Duyệt';
      if(/rejected|từ chối/i.test(v)) return 'Từ chối';
      if(/cancel|huỷ|hủy/i.test(v)) return 'Hủy';
      return 'Đổi trạng thái';
    }
    if(keys.length===1 && keys[0]==='locked') return afterRec.locked?'Khoá tài khoản':'Mở khoá tài khoản';
    return 'Chỉnh sửa';
  }
  // So sánh ảnh chụp trước (Map id→JSON) với dữ liệu hiện tại → danh sách sự kiện
  function diffColl(field, baseMap, list, trashIds){
    const def=COLLS[field], now=toMap(list), out=[];
    const mk=(action, rec, id, ch, module)=>({action, module:module||def.module, entity:def.entity, objectId:id, objectName:String(def.name(rec)||'').slice(0,120), changes:ch});
    now.forEach((js,id)=>{
      const old=baseMap.get(id);
      if(old===js) return;
      const a=JSON.parse(js);
      if(old===undefined){ out.push(mk(trashIds&&trashIds.has(id)?'Khôi phục':'Tạo mới', a, id, changes(null,a))); return; }
      const b=JSON.parse(old), ch=changes(b,a); if(!ch.length) return;
      const keys=Object.keys(Object.assign({},a,b)).filter(k=>NOISE.indexOf(k)<0 && JSON.stringify(a[k])!==JSON.stringify(b[k]));
      out.push(mk(actionFor(b,a,keys), a, id, ch, field==='orders'?orderModule(keys):null));
    });
    baseMap.forEach((js,id)=>{ if(!now.has(id)){ const b=JSON.parse(js); out.push(mk('Xóa', b, id, changes(b,null))); } });
    if(out.length>200) return [{action:'Thay đổi hàng loạt', module:def.module, entity:def.entity, objectId:'', objectName:out.length+' bản ghi', changes:[]}];
    return out;
  }
  // Phân loại cho các lời gọi log() sẵn có
  function classify(action){
    const a=String(action||'');
    const module = /đăng nhập|đăng xuất|bảo mật|từ chối quyền/i.test(a)?'Bảo mật' : /cài đặt|cấu hình|sao lưu|khôi phục|dọn|phiên|đồng bộ|xung đột/i.test(a)?'Hệ thống'
      : /TK|MK|tài khoản|mật khẩu/.test(a)?'Tài khoản' : /kế hoạch|phân công|thăng cấp/i.test(a)?'Kế hoạch sản xuất' : /controlplan|QC|check ?sheet|chất lượng/i.test(a)?'Chất lượng'
      : /kho|QR/i.test(a)?'Kho' : /khuôn|bảo trì|máy/i.test(a)?'Thiết bị' : /lịch|công việc/i.test(a)?'Công việc' : /công đoạn|tiến độ|sản xuất|nhật ký đùn|chạy/i.test(a)?'Sản xuất'
      : /đơn|giao hàng/i.test(a)?'Đơn hàng' : /công|lương|nghỉ|người|nhân|kỷ luật|hồ sơ/i.test(a)?'Nhân sự' : 'Khác';
    const type = /đăng nhập/i.test(a)?'Đăng nhập' : /đăng xuất/i.test(a)?'Đăng xuất' : /xóa|xoá|dọn/i.test(a)?'Xóa' : /thêm|tạo|nhập nhân viên/i.test(a)?'Tạo mới' : /sao lưu/i.test(a)?'Sao lưu' : /khôi phục/i.test(a)?'Khôi phục'
      : /xuất kho/i.test(a)?'Xuất kho' : /nhập kho/i.test(a)?'Nhập kho' : /^xuất/i.test(a)?'Xuất báo cáo' : /sửa|đổi|cập nhật|điều chuyển|ghi|phân|chốt|mở khoá|cấu hình/i.test(a)?'Chỉnh sửa' : 'Khác';
    return {module, type};
  }
  const FAMILY = {'Đơn hàng':1,'Kế hoạch sản xuất':1,'Sản xuất':1,'Khác':1};
  const sameFamily=(a,b)=>a===b || (FAMILY[a]&&FAMILY[b]) || (a==='Tài khoản'&&b==='Bảo mật');
  // Gộp lời gọi log() và sự kiện so sánh dữ liệu trong CÙNG một thao tác (chống ghi trùng)
  function mergeBatch(manual, autoRaw){
    const seen=new Map();
    const auto=autoRaw.filter(e=>{
      if(!e.objectId) return true;
      const k=e.module+'|'+e.objectId+'|'+e.action, first=seen.get(k);
      if(!first){ seen.set(k,e); return true; }
      if(!first.detail) first.detail=e.detail||'';
      return false;
    });
    const out=[], used=new Set();
    manual.forEach(m=>{
      let hit=auto.filter((e,i)=>!used.has(i) && m.objectId && e.objectId===m.objectId);
      if(!hit.length && !m.objectId && !/đăng/i.test(m.action)) hit=auto.filter((e,i)=>!used.has(i) && sameFamily(e.module,m.module));
      if(!hit.length){ out.push(m); return; }
      hit.forEach((e,n)=>{ const i=auto.indexOf(e); used.add(i);
        out.push(Object.assign({}, m, e, {id:n?m.id+'_'+n:m.id, label:m.label, detail:m.detail, source:m.source})); });
    });
    auto.forEach((e,i)=>{ if(!used.has(i)) out.push(e); });
    return out;
  }
  // Chuẩn hoá như Realtime Database (bỏ null, object/mảng rỗng) rồi sắp khoá — để mã băm khớp sau khi tải lại
  function canon(v){
    if(Array.isArray(v)){ const a=v.map(canon).filter(x=>x!==undefined); return a.length?a:undefined; }
    if(v && typeof v==='object'){ const o={}; let n=0; Object.keys(v).sort().forEach(k=>{ if(k==='h') return; const x=canon(v[k]); if(x!==undefined){ o[k]=x; n++; } }); return n?o:undefined; }
    return v===null?undefined:v;
  }
  async function hash(ev){
    const c=root.crypto||require('crypto').webcrypto;
    const buf=await c.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(canon(ev))));
    return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
  }
  const monthKey = ts => { const d=new Date(ts); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); };

  const api={COLLS, LABEL, val, clean, changes, toMap, diffColl, classify, mergeBatch, canon, hash, monthKey};
  root.DPAudit=api;
  if(typeof module!=='undefined' && module.exports) module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
