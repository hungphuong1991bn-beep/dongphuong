// src/modules/audit/audit-export.js — Xuất Excel / PDF / CSV / In theo đúng bộ lọc đang chọn
const AU_HEAD=['STT','Thời gian','Người thực hiện','Tài khoản','Vai trò','Module','Hoạt động','Đối tượng','Mã đối tượng','Kết quả','Nội dung','Thay đổi (trước → sau)','Lý do thất bại','Mã sự kiện'];
function auExportRows(){
  return _auRows.map((e,i)=>[i+1,new Date(e.ts).toLocaleString('vi-VN'),e.user||'',e.username||'',AU_ROLE[e.role]||'',e.module||'',auAct(e),auObj(e),e.objectId||'',AU_STATUS[e.status||'ok'],e.detail||'',
    auCanDetail(e)?(e.changes||[]).map(c=>c.f+': '+(c.b||'∅')+' → '+(c.a||'∅')).join('; '):'(không có quyền xem)', e.reason||'', e.id]);
}
function auMeta(){
  const f=_auF, co=typeof cfgGet==='function'?cfgGet().company.name:'';
  const count=k=>{ const m={}; _auRows.forEach(e=>{ const x=k(e); m[x]=(m[x]||0)+1; }); return Object.keys(m).map(x=>x+': '+m[x]).join(' · '); };
  const flt=[f.user&&'Người: '+f.user, f.module&&'Module: '+f.module, f.action&&'Loại: '+f.action, f.status&&'Trạng thái: '+AU_STATUS[f.status], f.obj&&'Đối tượng: '+f.obj, f.text&&'Nội dung: '+f.text, f.q&&'Từ khoá: '+f.q].filter(Boolean).join(' · ');
  return {title:(co?co+' — ':'')+'BÁO CÁO NHẬT KÝ HỆ THỐNG', lines:[
    'Thời gian: '+(f.from||'đầu')+' đến '+(f.to||'nay'), 'Người xuất: '+((currentUser&&currentUser.name)||'')+' · Lúc: '+new Date().toLocaleString('vi-VN'),
    'Bộ lọc: '+(flt||'không'), 'Tổng: '+_auRows.length+' hoạt động · '+(count(e=>AU_STATUS[e.status||'ok'])||'—'), 'Theo module: '+(count(e=>e.module)||'—')]};
}
function auGuardExport(){
  if(auScope()==='none') return false;
  if(!_auRows.length){ showToast('Không có dữ liệu để xuất', true); return false; }
  return true;
}
const auExported=kind=>auditEvent({action:'Xuất báo cáo', module:'Hệ thống', detail:kind+' · '+_auRows.length+' dòng nhật ký'});
const auFile=ext=>'nhat-ky-'+auToday(0)+'.'+ext;
function auSave(blob, name){ const u=URL.createObjectURL(blob), a=document.createElement('a'); a.href=u; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),1000); }
async function auExportExcel(){
  if(!auGuardExport()) return;
  try{
    showToast('⏳ Đang tạo file Excel…');
    await ensureExcelJs();
    const wb=new ExcelJS.Workbook(), ws=wb.addWorksheet('Nhật ký'), m=auMeta();
    ws.addRow([m.title]).font={bold:true,size:14}; m.lines.forEach(l=>ws.addRow([l])); ws.addRow([]);
    const head=ws.addRow(AU_HEAD); head.eachCell(c=>{ c.font={bold:true,color:{argb:'FFFFFFFF'}}; c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF132C66'}}; });
    auExportRows().forEach(r=>ws.addRow(r).eachCell(c=>{ c.alignment={vertical:'top',wrapText:true}; }));
    [6,19,20,14,13,16,22,28,18,12,32,50,24,20].forEach((w,i)=>ws.getColumn(i+1).width=w);
    ws.views=[{state:'frozen',ySplit:head.number}];
    auSave(new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), auFile('xlsx'));
    auExported('Excel');
  }catch(e){ showToast('Không xuất được Excel (cần mạng để tải thư viện)', true); auditEvent({action:'Xuất báo cáo', status:'fail', reason:String(e.message||e), detail:'Excel'}); }
}
function auExportPdf(){
  if(!auGuardExport()) return;
  if(!window.jspdf) return showToast('Thư viện PDF chưa tải được, hãy kiểm tra mạng', true);
  const MAX=1000, doc=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'landscape'}), m=auMeta();
  doc.addFileToVFS('WorkSans-Regular.ttf', WS_REGULAR_B64); doc.addFont('WorkSans-Regular.ttf','WorkSans','normal');
  doc.addFileToVFS('WorkSans-Bold.ttf', WS_BOLD_B64); doc.addFont('WorkSans-Bold.ttf','WorkSans','bold');
  const W=[10,28,30,26,34,42,18,89], H=['STT','Thời gian','Người','Module','Hoạt động','Đối tượng','Kết quả','Thay đổi / Nội dung'];
  let y=12;
  const line=(cells,bold)=>{
    doc.setFont('WorkSans',bold?'bold':'normal'); doc.setFontSize(7.5);
    const parts=cells.map((c,i)=>doc.splitTextToSize(String(c),W[i]-2).slice(0,8)), h=Math.max(...parts.map(p=>p.length))*3.2+2;
    if(y+h>200){ doc.addPage(); y=12; if(!bold) line(H,true); doc.setFont('WorkSans','normal'); }
    let x=8; parts.forEach((p,i)=>{ doc.text(p,x+1,y+3); x+=W[i]; }); y+=h; doc.setDrawColor(215); doc.line(8,y-0.5,285,y-0.5);
  };
  doc.setFont('WorkSans','bold'); doc.setFontSize(13); doc.text(m.title,8,y); y+=6;
  doc.setFont('WorkSans','normal'); doc.setFontSize(8.5);
  m.lines.concat(_auRows.length>MAX?['PDF chỉ in '+MAX+' dòng đầu — dùng Excel để lấy đủ.']:[]).forEach(l=>{ const t=doc.splitTextToSize(l,277); doc.text(t,8,y); y+=t.length*4; });
  y+=2; line(H,true);
  auExportRows().slice(0,MAX).forEach(r=>line([r[0],r[1],r[2],r[5],r[6],r[7],r[9],r[11]||r[10]]));
  const n=doc.getNumberOfPages(); for(let i=1;i<=n;i++){ doc.setPage(i); doc.setFontSize(7); doc.text('Trang '+i+'/'+n,270,206); }
  doc.save(auFile('pdf')); auExported('PDF');
}
function auPrint(){
  if(!auGuardExport()) return;
  const w=window.open('','_blank'); if(!w) return showToast('Trình duyệt đã chặn cửa sổ in', true);
  const m=auMeta(), col=[0,1,2,5,6,7,9,11];
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${logEsc(m.title)}</title><style>body{font:11px system-ui;margin:16px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:4px;text-align:left;vertical-align:top;word-break:break-word}@page{size:landscape}</style><h2>${logEsc(m.title)}</h2>${m.lines.map(l=>`<div>${logEsc(l)}</div>`).join('')}<br><table><thead><tr>${col.map(i=>`<th>${AU_HEAD[i]}</th>`).join('')}</tr></thead><tbody>${auExportRows().map(r=>`<tr>${col.map(i=>`<td>${logEsc(r[i])}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
  w.document.close(); w.focus(); setTimeout(()=>w.print(),300); auExported('In');
}
function logExport(){
  if(!auGuardExport()) return;
  const cell=v=>{ let s=String(v==null?'':v); if(/^[=+\-@\t\r]/.test(s)) s="'"+s; return '"'+s.replace(/"/g,'""')+'"'; };
  auSave(new Blob(['\ufeff'+[AU_HEAD].concat(auExportRows()).map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}), auFile('csv'));
  auExported('CSV');
}
