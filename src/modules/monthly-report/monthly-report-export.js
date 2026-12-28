// Xuất Excel 11 sheet (ExcelJS có sẵn trong dự án).
function bslSheet(wb,name,title,head,data,sub,total=true){
  const ws=wb.addWorksheet(name,{pageSetup:{paperSize:9,orientation:head.length>6?'landscape':'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'4:4'},views:[{state:'frozen',ySplit:4}]});
  [['CÔNG TY ĐÔNG PHƯƠNG — '+title,16],[sub,10]].forEach((t,i)=>{ ws.getCell(i+1,1).value=t[0]; ws.getCell(i+1,1).font={name:'Arial',size:t[1],bold:!i,color:{argb:'FF0B2A5B'}}; });
  const paint=(row,fill,font)=>head.forEach((_,i)=>{ const c=row.getCell(i+1); c.border={top:{style:'thin'},bottom:{style:'thin'},left:{style:'thin'},right:{style:'thin'}}; c.alignment={vertical:'middle',wrapText:true}; c.font={name:'Arial',size:10,...font}; if(fill) c.fill={type:'pattern',pattern:'solid',fgColor:{argb:fill}}; if(typeof c.value==='number'||c.value?.formula) c.numFmt=/%/.test(head[i])?'0.00%':'#,##0.##'; });
  const h=ws.getRow(4); h.values=head; paint(h,'FF0B2A5B',{bold:true,color:{argb:'FFFFFFFF'}});
  if(!data.length){ ws.getCell('A5').value='Không có dữ liệu trong kỳ'; }
  data.forEach((d,i)=>{ const r=ws.getRow(5+i); r.values=d.map(v=>v==null||v===''?'Chưa ghi':v); paint(r,i%2?'FFEAF1FB':null); });
  if(data.length&&total){ const n=4+data.length, r=ws.getRow(n+1);
    head.forEach((t,i)=>{ const L=ws.getColumn(i+1).letter; if(i&&!/%|STT|Ngày/.test(t)&&data.some(d=>typeof d[i]==='number')) r.getCell(i+1).value={formula:`SUM(${L}5:${L}${n})`,result:data.reduce((s,d)=>s+(Number(d[i])||0),0)}; });
    r.getCell(1).value='TỔNG CỘNG'; paint(r,'FFD6E4F7',{bold:true});
    ws.autoFilter={from:{row:4,column:1},to:{row:n,column:head.length}}; }
  head.forEach((t,i)=>ws.getColumn(i+1).width=Math.min(40,Math.max(i?11:8,...[t,...data.map(d=>d[i])].map(v=>String(v??'').length+2))));
  return ws;
}
function bslChart(items){
  const c=document.createElement('canvas'); c.width=900; c.height=60+items.length*46; const g=c.getContext('2d'), max=Math.max(1,...items.map(x=>x[1]));
  g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.font='18px Arial';
  items.forEach((x,i)=>{ const y=30+i*46; g.fillStyle='#0b2a5b'; g.fillText(x[0],10,y+20); g.fillStyle='#2563eb'; g.fillRect(230,y,520*x[1]/max,28); g.fillStyle='#0b2a5b'; g.fillText(x[1].toLocaleString('vi-VN',{maximumFractionDigits:1})+' kg',240+520*x[1]/max,y+20); });
  return {base64:c.toDataURL('image/png'),width:c.width*.7,height:c.height*.7};
}
async function bslExport(){
  try{
    showToast('⏳ Đang tạo Excel…'); await ensureExcelJs();
    const D=bslData(), k=D.k, wb=new ExcelJS.Workbook();
    const sub=`Kỳ ${D.a} đến ${D.b} · Xuất lúc ${new Date().toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}`;
    const add=(n,head,data,total)=>bslSheet(wb,n,n,head,data,sub,total);
    const ov=add('TỔNG QUAN THÁNG',['Chỉ số','Giá trị','Đơn vị'],[['Đơn hàng',k.orders,'đơn'],['Mã sản phẩm (loại)',k.products,'loại'],['Kế hoạch',k.planKg,'kg'],['Thực chạy (quy đổi)',k.ranKg,'kg'],['Hoàn thành',k.doneKg,'kg'],['Đang chạy',k.runKg,'kg'],['Còn lại',k.remainKg,'kg'],['Phoi',k.phoi,'kg'],['Phế',k.phe,'kg'],['Đầu mẩu',k.dauMau,'kg'],['Tổng phế liệu',k.tong,'kg'],['Nguyên liệu nạp đùn (mẫu số)',k.input,'kg']],false);
    ov.getRow(17).values=['Tỷ lệ phế liệu / NL nạp',k.input?{formula:'B15/B16',result:k.tong/k.input}:'Chưa có mẫu số']; ov.getCell('B17').numFmt='0.00%';
    ov.getColumn(1).width=34; ov.getColumn(2).width=20;
    ov.addImage(wb.addImage({base64:bslChart([['Kế hoạch',k.planKg],['Thực chạy',k.ranKg],['Hoàn thành',k.doneKg],['Phoi',k.phoi],['Phế',k.phe],['Đầu mẩu',k.dauMau]]).base64,extension:'png'}),{tl:{col:0,row:19},ext:{width:630,height:267}});
    add('CHI TIẾT SẢN LƯỢNG',['Ngày','Công đoạn','Máy','Khách hàng','Số thanh','Kg NL nạp','Quy cách ghi NK'],D.logs.map(r=>[r.date,r.stage,r.mac,r.khachHang,bslN(r.soThanh),r.stage==='Đùn'?bslN(r.soLuong):0,r.quyCach||r.loaiThanhPham]));
    add('BÁO CÁO THEO ĐƠN HÀNG',['STT',...BSL_COLS.map(c=>c[1])],D.rows.map((r,i)=>[i+1,...BSL_COLS.map(c=>c[0]==='rate'&&r.rate!=null?r.rate/100:r[c[0]])]));
    add('BÁO CÁO THEO KHÁCH HÀNG',['Khách hàng','Số đơn','KH (kg)','Thực chạy (kg)','Hoàn thành (kg)','Phế liệu (kg)'],bslGroup(D.rows,r=>r.customer,[g=>g.length,g=>bslSum(g,'planKg'),g=>bslSum(g,'ranKg'),g=>bslSum(g,'doneKg'),g=>bslSum(g,'scrap')]));
    add('BÁO CÁO THEO CÔNG ĐOẠN',['Công đoạn',...BSL_AGG],bslLogAgg(D,r=>r.stage));
    add('BÁO CÁO THEO MÁY',['Máy',...BSL_AGG],bslLogAgg(D,r=>r.mac));
    const po=new Map((DB.orders||[]).map(o=>[o.id,o.po]));
    const scrap=(n,keys,heads)=>add(n,['Ngày','Mã đơn','Khách hàng','Máy','Sản phẩm',...heads],D.scrapRows.filter(r=>keys.some(x=>r[x])).map(r=>[r.date,po.get(r.donHangId),r.khachHang,r.mac,r.loaiThanhPham,...keys.map(x=>r[x])]));
    scrap('CHI TIẾT PHOI',['phoi'],['Phoi (kg)']);
    scrap('CHI TIẾT PHẾ',['phe'],['Phế (kg)']);
    scrap('CHI TIẾT ĐẦU MẨU',['dauMau'],['Đầu mẩu (kg)']);
    add('TỔNG HỢP PHẾ LIỆU',['Ngày','Phoi (kg)','Phế (kg)','Đầu mẩu (kg)','Tổng (kg)'],bslGroup(D.scrapRows,r=>r.date,['phoi','phe','dauMau','tong'].map(x=>g=>bslSum(g,x))));
    const dc=add('ĐỐI CHIẾU KẾ HOẠCH – THỰC TẾ',['Mã đơn','Khách hàng','KH (thanh)','Thực chạy (thanh)','Hoàn thành (thanh)','Chênh lệch chạy - KH'],D.rows.map(r=>[r.po,r.customer,r.plan,r.ran,r.done,r.ran==null?null:r.ran-r.plan]));
    D.rows.forEach((r,i)=>{ if(r.ran!=null) dc.getCell(5+i,6).value={formula:`D${5+i}-C${5+i}`,result:r.ran-r.plan}; });
    const url=URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const a=document.createElement('a'); a.href=url; a.download=`BaoCaoSanLuong_${D.a}_${D.b}.xlsx`; a.click(); setTimeout(()=>URL.revokeObjectURL(url),5000);
    showToast('✅ Đã xuất Excel');
  }catch(e){ console.error(e); showToast('⚠️ Không xuất được Excel: '+e.message,true); }
}
