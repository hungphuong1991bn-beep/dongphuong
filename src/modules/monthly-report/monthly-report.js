// Báo cáo sản lượng tháng — CHỈ ĐỌC dữ liệu, không ghi DB/Firebase.
const BSL = {f:{}, page:0, sort:['date',-1], q:''};
const bslN = v => Number(v)||0;
const bslDay = v => !v ? '' : (typeof v==='string' && /^\d{4}-\d\d-\d\d/.test(v)) ? v.slice(0,10) : new Date(new Date(v).getTime()+7*36e5).toISOString().slice(0,10);
const bslUniq = a => { const m=new Map(); (a||[]).forEach((r,i)=>{ if(!r) return; const k=r.id||'#'+i, o=m.get(k); if(!o||bslN(r.updatedAt)>=bslN(o.updatedAt)) m.set(k,r); }); return [...m.values()]; };
const bslSum = (a,k) => a.reduce((s,r)=>s+bslN(r[k]),0);
const bslE = s => String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const bslF = v => v==null||v==='' ? '<i>chưa ghi</i>' : typeof v==='number' ? v.toLocaleString('vi-VN',{maximumFractionDigits:2}) : bslE(v);
const bslMac = id => (MACHINES.find(m=>m.id===id)||{}).name || id || '(chưa ghi máy)';
const bslSpec = o => o.isRound||bslN(o.phi) ? 'Φ'+o.phi+'×'+o.length : (o.thickness||'?')+'×'+(o.width||'?')+'×'+(o.length||'?');
const bslStage = {dun:'Đùn',rut:'Rút',danhbong:'Đánh bóng'};
const bslStatus = {pending:'Chờ sản xuất',running:'Đang sản xuất',paused:'Tạm dừng',done:'Hoàn thành'};

function bslLogs(){
  const map=(arr,stageOf)=>bslUniq(arr).map(r=>({...r, date:bslDay(r.ngay), stage:stageOf(r), mac:bslMac(r.may)}));
  return [...map(DB.nguyenLieuLog,()=>'Đùn'), ...map(DB.mayRutLog,()=>'Rút'), ...map(DB.mayDanhBongLog,r=>r.congDoan||'Đánh bóng')];
}
// Trường "Phế/đầu mẩu" tính là PHẾ; chỉ phần có mã ghi "đầu mẩu" (không kèm "phế") mới tính Đầu mẩu.
function bslScrap(r){
  let dauMau=0;
  (r.pheItems||[]).forEach(it=>{
    const t=String(it.ma||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();
    if(/dau mau/.test(t) && !/\bphe\b/.test(t)) dauMau+=bslN(it.kg);
  });
  const phoi=bslN(r.phoi), phe=Math.max(0,+(bslN(r.phe)-dauMau).toFixed(3));
  return {phoi, phe, dauMau, tong:phoi+phe+dauMau};
}
// Thanh thực chạy của 1 đơn: cộng theo từng công đoạn rồi lấy MAX (không cộng trùng qua công đoạn).
function bslRan(rows){ const s={}; rows.forEach(r=>{ if(r.soThanh) s[r.stage]=(s[r.stage]||0)+bslN(r.soThanh); }); return Object.keys(s).length?Math.max(...Object.values(s)):null; }
function bslRange(){
  const f=BSL.f; if(!f.month){ const t=bslDay(Date.now()); f.year=t.slice(0,4); f.month=t.slice(5,7); }
  const last=new Date(Date.UTC(+f.year,+f.month,0)).getUTCDate();
  return f.from||f.to ? [f.from||'0000', f.to||'9999'] : [`${f.year}-${f.month}-01`, `${f.year}-${f.month}-${last}`];
}
function bslData(){
  const f=BSL.f, [a,b]=bslRange(), inR=d=>d>=a&&d<=b, all=bslLogs(), orders=bslUniq(DB.orders);
  const okO=o=>(!f.customer||o.customer===f.customer)&&(!f.order||o.id===f.order)&&(!f.product||o.type===f.product)&&(!f.spec||bslSpec(o)===f.spec)&&(!f.status||o.status===f.status);
  const orderF=f.customer||f.order||f.product||f.spec||f.status, okIds=new Set(orders.filter(okO).map(o=>o.id));
  const logs=all.filter(r=>inR(r.date)&&(!f.stage||r.stage===f.stage)&&(!f.machine||r.mac===f.machine)&&(!orderF||okIds.has(r.donHangId)));
  const rows=[];
  orders.filter(okO).forEach(o=>{
    const L=logs.filter(r=>r.donHangId===o.id), done=o.status==='done'&&inR(bslDay(o.doneAt));
    if(!(L.length||done||((f.stage||f.machine)?false:inR(bslDay(o.createdAt))))) return;
    const unit=bslN(o.qty)&&bslN(o.kg)?bslN(o.kg)/bslN(o.qty):null, ran=bslRan(L), ranAll=bslRan(all.filter(r=>r.donHangId===o.id&&r.date<=b));
    const sc=L.filter(r=>r.stage==='Đùn').map(bslScrap), has=sc.length>0, input=bslSum(L.filter(r=>r.stage==='Đùn'),'soLuong');
    const conLai=o.status==='done'?0:Math.max(0,bslN(o.qty)-(ranAll||0));
    rows.push({id:o.id, date:done?bslDay(o.doneAt):(L.map(r=>r.date).sort().pop()||bslDay(o.createdAt)), po:o.po||'', customer:o.customer||'', product:o.type||'', material:o.material||'', spec:bslSpec(o),
      plan:bslN(o.qty), planKg:bslN(o.kg), ran, ranKg:ran!=null&&unit!=null?ran*unit:null, done:done?bslN(o.qty):0, doneKg:done?bslN(o.kg):0,
      runKg:o.status!=='done'&&ranAll!=null&&unit!=null?Math.min(ranAll,bslN(o.qty))*unit:0, remain:conLai, remainKg:unit!=null?conLai*unit:0,
      input:has?input:null, phoi:has?bslSum(sc,'phoi'):null, phe:has?bslSum(sc,'phe'):null, dauMau:has?bslSum(sc,'dauMau'):null, scrap:has?bslSum(sc,'tong'):null,
      rate:input?bslSum(sc,'tong')/input*100:null,
      stage:[...new Set(L.map(r=>r.stage))].join(', ')||bslStage[o.stage]||'', machine:[...new Set(L.map(r=>r.mac))].join(', '), status:bslStatus[o.status]||o.status||''});
  });
  const scrapRows=logs.filter(r=>r.stage==='Đùn').map(r=>({...r,...bslScrap(r)})).filter(r=>r.tong);
  const input=bslSum(logs.filter(r=>r.stage==='Đùn'),'soLuong');
  const k={orders:rows.length, products:new Set(rows.map(r=>r.product)).size};
  ['plan','planKg','ran','ranKg','done','doneKg','runKg','remain','remainKg'].forEach(x=>k[x]=bslSum(rows,x));
  ['phoi','phe','dauMau','tong'].forEach(x=>k[x]=bslSum(scrapRows,x));
  k.input=input; k.rate=input?k.tong/input*100:null;
  return {a,b,rows,logs,scrapRows,k,unlinked:logs.filter(r=>!orders.some(o=>o.id===r.donHangId))};
}
// Gộp theo khoá (công đoạn, máy, khách, quy cách, ngày…)
function bslGroup(list,key,cols){
  const m={}; list.forEach(r=>{ const g=key(r)||'(chưa ghi)'; (m[g]=m[g]||[]).push(r); });
  return Object.keys(m).sort().map(g=>[g,...cols.map(c=>c(m[g]))]);
}
function bslLogAgg(D,key){
  const byId=new Map(bslUniq(DB.orders).map(o=>[o.id,o]));
  const kg=r=>{ const o=byId.get(r.donHangId); return o&&bslN(o.qty)?bslN(r.soThanh)*bslN(o.kg)/bslN(o.qty):0; };
  return bslGroup(D.logs,key,[g=>g.length,g=>bslSum(g,'soThanh'),g=>g.reduce((s,r)=>s+kg(r),0),g=>bslSum(g.filter(r=>r.stage==='Đùn'),'soLuong'),g=>g.filter(r=>r.stage==='Đùn').reduce((s,r)=>s+bslScrap(r).tong,0)]);
}
const BSL_AGG=['Số dòng NK','Thanh ghi NK','Kg quy đổi','Kg NL nạp (đùn)','Phế liệu (kg)'];
const BSL_COLS=[['date','Ngày SX'],['po','Mã đơn (PO)'],['customer','Khách hàng'],['product','Sản phẩm'],['material','Nguyên liệu'],['spec','Quy cách'],['plan','KH (thanh)'],['ran','Thực chạy (thanh)'],['done','Hoàn thành (thanh)'],['doneKg','Kg hoàn thành'],['phoi','Phoi'],['phe','Phế'],['dauMau','Đầu mẩu'],['scrap','Tổng PL'],['rate','PL / NL nạp %'],['stage','Công đoạn'],['machine','Máy'],['status','Trạng thái']];
const bslTable=(h,r)=>`<div class="bsl-scroll"><table><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr>${r.map(c=>`<tr>${c.map(v=>`<td>${bslF(v)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${h.length}">Không có dữ liệu trong kỳ</td></tr>`}</table></div>`;
const bslBars=(title,data)=>{ const max=Math.max(1,...data.map(d=>d[1])); return `${title?`<section><h3>${title}</h3>`:''}${data.filter(d=>d[1]).map(d=>`<div class="bsl-bar"><span>${bslE(d[0])}</span><i><b style="width:${d[1]/max*100}%"></b></i><em>${bslF(+d[1].toFixed(2))}</em></div>`).join('')||'<p>Chưa có dữ liệu trong kỳ</p>'}${title?'</section>':''}`; };

const bslCols=data=>{ const d=data.filter(x=>x[1]), max=Math.max(1,...d.map(x=>x[1])); return d.length?`<div class="bsl-cols">${d.map(x=>`<div title="${bslE(x[0])}: ${bslF(+x[1].toFixed(2))} kg"><em>${bslF(Math.round(x[1]))}</em><i style="height:${x[1]/max*110}px"></i><span>${bslE(x[0])}</span></div>`).join('')}</div>`:'<p class="bsl-empty">Chưa có đơn hoàn thành trong kỳ</p>'; };

// % phế theo tháng (toàn nhà máy) = tổng phế liệu / sản lượng thực chạy (kg) của chính tháng đó.
// Sản lượng: mỗi đơn lấy số thanh MAX giữa các công đoạn trong tháng × kg/thanh.
function bslMonthly(end){
  const logs=bslLogs(), orders=bslUniq(DB.orders), [y,m]=end.split('-').map(Number);
  return Array.from({length:12},(_,i)=>{
    const ym=new Date(Date.UTC(y,m-12+i,1)).toISOString().slice(0,7), L=logs.filter(r=>r.date.slice(0,7)===ym), by={};
    L.forEach(r=>(by[r.donHangId]=by[r.donHangId]||[]).push(r));
    const out=orders.reduce((t,o)=>bslN(o.qty)?t+(bslRan(by[o.id]||[])||0)*bslN(o.kg)/bslN(o.qty):t,0);
    const scrap=L.filter(r=>r.stage==='Đùn').reduce((t,r)=>t+bslScrap(r).tong,0);
    return {ym,out,scrap,rate:out?scrap/out*100:null};
  });
}
function bslCompare(end){
  const M=bslMonthly(end), V=M.filter(x=>x.rate!=null), now=bslDay(Date.now()).slice(0,7);
  const head='<section class="bsl-wide"><h3>So sánh % phế theo tháng (toàn nhà máy)</h3>';
  if(!V.length) return head+'<p class="bsl-empty">Chưa có sản lượng trong 12 tháng này</p></section>';
  const hi=V.reduce((a,b)=>b.rate>a.rate?b:a), lo=V.reduce((a,b)=>b.rate<a.rate?b:a), max=hi.rate||1;
  const name=x=>x.ym.slice(5)+'/'+x.ym.slice(0,4)+(x.ym===now?' (chưa hết tháng)':''), n=v=>bslF(+v.toFixed(2));
  const cls=x=>hi.rate===lo.rate?'':x===hi?'hi':x===lo?'lo':'';
  const diff=(x,i)=>{ const p=M[i-1]; if(x.rate==null||!p||p.rate==null) return '—'; const d=+(x.rate-p.rate).toFixed(2); return d?`<span class="${d>0?'bsl-up':'bsl-down'}">${d>0?'▲ tăng':'▼ giảm'} ${n(Math.abs(d))}</span>`:'Không đổi'; };
  return head+(hi.rate===lo.rate?'':`<p class="bsl-sum"><span class="bsl-up">Cao nhất: ${name(hi)}, ${n(hi.rate)}%</span><span class="bsl-down">Thấp nhất: ${name(lo)}, ${n(lo.rate)}%</span></p>`)
    +`<div class="bsl-cols">${M.map(x=>`<div class="${cls(x)}"><em>${x.rate==null?'—':n(x.rate)+'%'}</em><i style="height:${(x.rate||0)/max*110}px"></i><span>${x.ym.slice(5)}/${x.ym.slice(2,4)}</span></div>`).join('')}</div>
    <div class="bsl-scroll"><table><tr><th>Tháng</th><th>Sản lượng (kg)</th><th>Phế liệu (kg)</th><th>% phế</th><th>So tháng trước (điểm %)</th></tr>${M.map((x,i)=>x.out||x.scrap?`<tr class="${cls(x)}"><td>${name(x)}</td><td>${n(x.out)}</td><td>${n(x.scrap)}</td><td><b>${x.rate==null?'—':n(x.rate)+'%'}</b></td><td>${diff(x,i)}</td></tr>`:'').reverse().join('')}</table></div></section>`;
}

function renderBaoCaoSL(){
  const mc=$('mc'); if(!mc) return;
  if(!$('bslRoot')) mc.innerHTML='<div id="bslRoot"></div>';
  const el=$('bslRoot');
  try{
  const D=bslData(), f=BSL.f, k=D.k, os=bslUniq(DB.orders);
  const sel=(key,label,list)=>`<label>${label}<select onchange="bslSet('${key}',this.value)">${['year','month'].includes(key)?'':'<option value="">Tất cả</option>'}${list.map(x=>{const [v,t]=Array.isArray(x)?x:[x,x];return `<option value="${bslE(v)}"${f[key]===v?' selected':''}>${bslE(t)}</option>`}).join('')}</select></label>`;
  const uniq=fn=>[...new Set(os.map(fn).filter(Boolean))].sort();
  const y=+bslDay(Date.now()).slice(0,4);
  const num=v=>v==null?'—':bslF(+v.toFixed(2));
  const card=(label,v,unit,note,pct)=>`<div><small>${label}</small><strong>${num(v)} <u>${unit}</u></strong>${pct==null?'':`<i><b style="width:${Math.min(100,pct)}%"></b></i>`}<small>${note}</small></div>`;
  const share=v=>k.planKg?v/k.planKg*100:0;
  const sumBy=(list,key,val)=>bslGroup(list,key,[g=>g.reduce((s,r)=>s+val(r),0)]);
  const week=d=>'Tuần '+Math.ceil(+d.slice(8)/7)+' · '+d.slice(5,7);
  const months=sumBy(os.filter(o=>o.status==='done'&&o.doneAt),o=>bslDay(o.doneAt).slice(0,7),o=>bslN(o.kg)).slice(-12);
  let list=D.rows.filter(r=>!BSL.q||Object.values(r).join(' ').toLowerCase().includes(BSL.q.toLowerCase()));
  const [sk,sd]=BSL.sort; list.sort((x,z)=>String(x[sk]??'').localeCompare(String(z[sk]??''),'vi',{numeric:true})*sd);
  const pages=Math.max(1,Math.ceil(list.length/20)); BSL.page=Math.min(BSL.page,pages-1);
  const done=D.rows.filter(r=>r.done), by=BSL.by||'day';
  const trend={day:['Ngày',()=>sumBy(done,r=>r.date.slice(8)+'/'+r.date.slice(5,7),r=>r.doneKg)],week:['Tuần',()=>sumBy(done,r=>week(r.date),r=>r.doneKg)],month:['12 tháng',()=>months]};
  const seg=Object.entries(trend).map(([id,t])=>`<button class="${by===id?'on':''}" onclick="BSL.by='${id}';renderBaoCaoSL()">${t[0]}</button>`).join('');
  const tab=BSL.tab||'tongQuan', adv=['from','to','order','product','spec','stage','machine','status'], nAdv=adv.filter(x=>f[x]).length;
  const date=(x,t)=>`<label>${t}<input type="date" value="${f[x]||''}" onchange="bslSet('${x}',this.value)"></label>`;
  const vn=d=>/^\d{4}-\d\d-\d\d$/.test(d)?d.split('-').reverse().join('/'):'…';
  let body='';
  if(tab==='tongQuan') body=`<div class="bsl-grid">${bslCompare(f.year+'-'+f.month)}
    <section class="bsl-wide"><div class="bsl-title"><h3>Kg hoàn thành${by==='month'?' (toàn nhà máy)':''}</h3><div class="bsl-seg">${seg}</div></div>${bslCols(trend[by][1]())}</section>
    ${bslBars('Kg hoàn thành theo khách hàng',sumBy(D.rows,r=>r.customer,r=>r.doneKg).sort((x,z)=>z[1]-x[1]))}
    <section><h3>Phế liệu</h3><div class="bsl-scrap"><div><strong>${num(k.tong)} <u>kg</u></strong><small>Tổng phế liệu</small></div><div><strong>${num(k.ranKg?k.tong/k.ranKg*100:null)} <u>%</u></strong><small>Trên ${num(k.ranKg)} kg sản lượng thực chạy</small></div></div>
    ${[['Phoi','phoi'],['Phế','phe'],['Đầu mẩu','dauMau']].map(([t,x])=>{const pc=k.tong?k[x]/k.tong*100:0;return `<div class="bsl-bar"><span>${t}</span><i><b style="width:${pc}%"></b></i><em>${num(k[x])} kg</em></div>`}).join('')}</section></div>`;
  else if(tab==='donHang') body=`<section><div class="bsl-title"><h3>${list.length} đơn hàng</h3><input placeholder="Tìm kiếm rồi nhấn Enter" value="${bslE(BSL.q)}" onchange="BSL.q=this.value;BSL.page=0;renderBaoCaoSL()"></div>
    <div class="bsl-scroll"><table><tr><th>STT</th>${BSL_COLS.map(c=>`<th onclick="BSL.sort=['${c[0]}',${sk===c[0]?-sd:1}];renderBaoCaoSL()">${c[1]}${sk===c[0]?(sd>0?' ▲':' ▼'):''}</th>`).join('')}</tr>${list.slice(BSL.page*20,BSL.page*20+20).map((r,i)=>`<tr class="bsl-row" onclick="bslDetail('order','${bslE(r.id)}')"><td>${BSL.page*20+i+1}</td>${BSL_COLS.map(c=>`<td>${bslF(r[c[0]])}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${BSL_COLS.length+1}">Không có đơn nào khớp bộ lọc</td></tr>`}</table></div>
    <div class="bsl-pager"><button onclick="BSL.page=Math.max(0,BSL.page-1);renderBaoCaoSL()">‹</button> Trang ${BSL.page+1}/${pages} <button onclick="BSL.page++;renderBaoCaoSL()">›</button></div></section>`;
  else body=`<section><h3>Theo công đoạn</h3>${bslTable(['Công đoạn',...BSL_AGG],bslLogAgg(D,r=>r.stage))}</section>
    <section><h3>Theo máy</h3>${bslTable(['Máy',...BSL_AGG],bslLogAgg(D,r=>r.mac))}<p>Xem nhật ký từng máy:</p><div class="bsl-chips">${[...new Set(D.logs.map(r=>r.mac))].map(m=>`<button data-m="${bslE(m)}" onclick="bslDetail('mac',this.dataset.m)">${bslE(m)}</button>`).join('')}</div></section>`;
  el.innerHTML=`<div class="bsl-head"><div><h2>Báo cáo sản lượng tháng</h2><span>${vn(D.a)} – ${vn(D.b)}</span></div><button onclick="bslReset()">Đặt lại bộ lọc</button><button class="bsl-primary" onclick="bslExport()">Xuất Excel</button></div>
  <div class="bsl-bar-filter"><div class="bsl-filters">${sel('year','Năm',[y,y-1,y-2,y-3].map(String))}${sel('month','Tháng',Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0')))}${sel('customer','Khách hàng',uniq(o=>o.customer))}</div>
  <details${BSL.adv?' open':''} ontoggle="BSL.adv=this.open"><summary>Bộ lọc nâng cao${nAdv?` (${nAdv} đang áp dụng)`:''}</summary><div class="bsl-filters">${date('from','Từ ngày')}${date('to','Đến ngày')}${sel('order','Mã đơn',os.map(o=>[o.id,(o.po||o.id)+' · '+(o.customer||'')]))}${sel('product','Sản phẩm',uniq(o=>o.type))}${sel('spec','Quy cách',uniq(bslSpec))}${sel('stage','Công đoạn',['Đùn','Rút','Đánh bóng','Cắt'])}${sel('machine','Máy',[...new Set(bslLogs().map(r=>r.mac))].sort())}${sel('status','Trạng thái',Object.entries(bslStatus))}</div></details></div>
  <div class="bsl-kpis">${card('Hoàn thành',k.doneKg,'kg','đơn xác nhận xong trong kỳ',share(k.doneKg))}${card('Thực chạy',k.ranKg,'kg',num(k.ran)+' thanh, quy đổi ra kg',share(k.ranKg))}${card('Kế hoạch',k.planKg,'kg',num(k.orders)+' đơn có hoạt động')}${card('Đang chạy',k.runKg,'kg','đã ghi nhật ký, chưa xong')}${card('Còn lại',k.remainKg,'kg','kế hoạch trừ đã ghi nhật ký')}</div>
  <nav class="bsl-tabs">${[['tongQuan','Tổng quan'],['donHang','Chi tiết đơn hàng'],['may','Công đoạn và máy']].map(([id,t])=>`<button class="${tab===id?'on':''}" onclick="BSL.tab='${id}';renderBaoCaoSL()">${t}</button>`).join('')}</nav>
  ${body}<div id="bslDetail"></div>
  <p class="bsl-note">Đối soát: ${D.logs.length} dòng nhật ký, ${D.unlinked.length} dòng chưa gắn đơn (vẫn tính vào phế liệu, không tính vào sản lượng theo đơn), ${D.rows.filter(r=>r.done&&r.ran==null).length} đơn hoàn thành không có số thanh trong nhật ký.</p>`;
  }catch(e){ console.error(e); el.innerHTML='<p>⚠️ Không dựng được báo cáo: '+bslE(e.message)+'</p>'; }
}
function bslSet(k,v){ BSL.f[k]=v; if(k==='year'||k==='month') BSL.f.from=BSL.f.to=''; BSL.page=0; renderBaoCaoSL(); }
function bslReset(){ BSL.f={}; BSL.q=''; BSL.page=0; renderBaoCaoSL(); }
function bslDetail(type,key){
  const L=bslData().logs.filter(r=>type==='mac'?r.mac===key:r.donHangId===key), os=new Map((DB.orders||[]).map(o=>[o.id,o]));
  $('bslDetail').innerHTML=`<section><h3>Nhật ký ${type==='mac'?'máy '+bslE(key):'của đơn'}</h3>${bslTable(['Ngày','Công đoạn','Máy','Đơn / khách','Thanh','Kg NL','Phoi','Phế/ĐM'],L.map(r=>{const o=os.get(r.donHangId);return [r.date,r.stage,r.mac,o?(o.po||'')+' '+o.customer:r.khachHang||'',r.soThanh??null,r.soLuong??null,r.phoi??null,r.phe??null]}))}</section>`;
  $('bslDetail').scrollIntoView({behavior:'smooth'});
}
