// src/modules/hr/hr-modal.js  — tách nguyên văn từ index.html gốc (v2.5.141), KHÔNG đổi logic
// Markup bên dưới được document.write đúng tại vị trí cũ trong DOM (xem index.html).
// ───────────── (hết phần mô tả — bên dưới là mã GỐC, chuyển nguyên văn) ─────────────
document.write(`<!-- Hồ sơ nhân viên đầy đủ (dùng chung cho Thêm / Sửa từ tab Quản lý nhân sự) -->
<div class="modal" id="workerProfileModal">
  <div class="modal-box">
    <div class="modal-handle"></div>
    <div class="modal-title" id="workerProfileTitle">✏️ Sửa hồ sơ nhân viên</div>
    <input type="hidden" id="wpId">
    <div class="hr-wp-av"><div id="wpAvatarBox"></div><div><button type="button" class="btn btn-ghost" id="wpAvatarBtn" onclick="hrAvatarPick()" style="padding:6px 10px;font-size:12px">📷 Đổi ảnh đại diện</button><input type="file" id="wpAvatarFile" accept="image/*" style="display:none" onchange="hrAvatarChosen(this)"><div style="font-size:10.5px;color:var(--text4);margin-top:2px">Ảnh được thu nhỏ tự động (96×96)</div></div></div>
    <div class="modal-row">
      <div class="field"><div class="field-lbl">Họ và tên *</div><input id="wpName" class="field-inp" placeholder="Nguyễn Văn A"></div>
      <div class="field"><div class="field-lbl">Mã nhân viên</div><input id="wpMaNV" class="field-inp" placeholder="NV001"></div>
    </div>
    <div class="modal-row">
      <div class="field"><div class="field-lbl">Giới tính</div>
        <select id="wpGioiTinh" class="field-inp">
          <option value="">-- Chọn --</option>
          <option value="Nam">Nam</option>
          <option value="Nữ">Nữ</option>
          <option value="Khác">Khác</option>
        </select>
      </div>
      <div class="field"><div class="field-lbl">Ngày sinh</div><input id="wpNgaySinh" class="field-inp" type="date"></div>
    </div>
    <div class="modal-row">
      <div class="field"><div class="field-lbl">Số điện thoại</div><input id="wpSdt" class="field-inp" type="tel" placeholder="09xxxxxxxx"></div>
      <div class="field"><div class="field-lbl">CCCD/CMND</div><input id="wpCccd" class="field-inp" placeholder="Số CCCD"></div>
    </div>
    <div class="modal-row">
      <div class="field"><div class="field-lbl">Email</div><input id="wpEmail" class="field-inp" type="email" placeholder="ten@congty.vn"></div>
      <div class="field"><div class="field-lbl">Ngày phép năm</div><input id="wpPhepNam" class="field-inp" type="number" min="0" max="366" step="0.5" placeholder="Mặc định 12"></div>
    </div>
    <div class="field"><div class="field-lbl">Địa chỉ</div><input id="wpDiaChi" class="field-inp" placeholder="Địa chỉ thường trú"></div>
    <div class="modal-row">
      <div class="field"><div class="field-lbl">Chức vụ</div>
        <select id="wpChucVu" class="field-inp">
          <option value="">-- Chọn chức vụ --</option>
          <option value="Công nhân">Công nhân</option>
          <option value="Tổ trưởng">Tổ trưởng</option>
          <option value="Trưởng ca">Trưởng ca</option>
          <option value="Quản đốc">Quản đốc</option>
          <option value="Kế toán">Kế toán</option>
          <option value="Bảo vệ">Bảo vệ</option>
          <option value="Lái xe">Lái xe</option>
          <option value="Kỹ thuật/Bảo trì">Kỹ thuật/Bảo trì</option>
        </select>
      </div>
      <div class="field"><div class="field-lbl">Bộ phận / Tổ</div>
        <select id="wpBoPhan" class="field-inp" onchange="hrProfileDeptChanged()">
          <option value="">-- Chọn bộ phận --</option>
          <option value="Thanh Cái">Thanh Cái</option>
          <option value="Lò">Lò</option>
          <option value="Kéo">Kéo</option>
          <option value="Kho">Kho</option>
          <option value="Băm ép">Băm ép</option>
          <option value="Aomaga">Aomaga</option>
        </select>
      </div>
    </div>
    <div class="field"><div class="field-lbl">Người quản lý trực tiếp</div><select id="wpQuanLy" class="field-inp"><option value="">-- Không --</option></select></div>
    <div class="modal-row">
      <div class="field"><div class="field-lbl">Ngày vào làm</div><input id="wpNgayVaoLam" class="field-inp" type="date"></div>
      <div class="field"><div class="field-lbl">Loại hợp đồng</div>
        <select id="wpLoaiHopDong" class="field-inp">
          <option value="">-- Chọn --</option>
          <option value="Thử việc">Thử việc</option>
          <option value="Chính thức">Chính thức</option>
          <option value="Thời vụ">Thời vụ</option>
          <option value="Khác">Khác</option>
        </select>
      </div>
    </div>
    <div class="modal-row">
      <div class="field" id="wpSalaryField" style="display:none"><div class="field-lbl">🔒 Lương theo ngày (VNĐ/ngày) <span style="font-weight:500;font-size:10.5px;color:#7c3aed">· chỉ Admin thấy</span></div>
        <div style="display:flex;gap:6px;align-items:center"><input id="wpLuongCoBan" class="field-inp" type="text" inputmode="numeric" placeholder="VD: 330000 (tiền 1 ngày công)" autocomplete="off" oninput="wpSalaryInput(this)" onfocus="wpSalaryFocus(this)" onblur="wpSalaryBlur(this)" style="flex:1;min-width:0;font-weight:700"><button type="button" id="wpSalaryUpdBtn" class="ns-chip" style="white-space:nowrap" onclick="nsOpenRaiseForm(document.getElementById('wpId').value)" title="Xem lịch sử thay đổi lương / ghi nhận hàng loạt">📈 Lịch sử</button></div>
        <div id="wpSalaryFmt" style="font-size:12px;font-weight:700;color:#7c3aed;margin-top:3px;min-height:15px"></div>
        <div id="wpSalaryDateWrap" style="display:none;margin-top:6px"><div class="field-lbl" style="margin-bottom:2px">Áp dụng từ ngày <span style="font-weight:500;font-size:10.5px;color:var(--text4)">(đã qua / hôm nay = có hiệu lực ngay; tương lai = tự áp dụng khi đến ngày)</span></div><input id="wpSalaryDate" class="field-inp" type="date"></div>
        <div style="font-size:10.5px;color:var(--text4);margin-top:3px">Sửa trực tiếp tại đây rồi bấm Lưu hồ sơ — mọi lần đổi đều được ghi vào lịch sử theo ngày áp dụng</div></div>
      <div class="field"><div class="field-lbl">Trạng thái</div>
        <select id="wpTrangThai" class="field-inp">
          <option value="Đang làm">🟢 Đang làm</option>
          <option value="Tạm nghỉ">🟡 Tạm nghỉ</option>
          <option value="Đã nghỉ việc">⚪ Đã nghỉ việc</option>
        </select>
      </div>
    </div>
    <div class="modal-row">
      <div class="field"><div class="field-lbl">Ngân hàng</div><input id="wpNganHang" class="field-inp" placeholder="VD: Vietcombank"></div>
      <div class="field"><div class="field-lbl">Số tài khoản</div><input id="wpSoTaiKhoan" class="field-inp" placeholder="Số tài khoản ngân hàng"></div>
    </div>
    <div class="field"><div class="field-lbl">Ghi chú thêm</div><textarea id="wpGhiChu" class="field-inp" style="min-height:55px;resize:vertical" placeholder="Ghi chú khác (nếu có)"></textarea></div>
    <div id="wpHistory"></div>
    <div class="modal-footer">
      <button class="btn btn-ghost" id="wpPrintBtn" onclick="hrPrintProfile()" title="In hồ sơ nhân viên">🖨 In</button>
      <button class="btn btn-ghost" onclick="closeWorkerProfile()">Đóng</button>
      <button class="btn btn-primary" id="wpSaveBtn" onclick="saveWorkerProfile()">💾 Lưu hồ sơ</button>
    </div>
  </div>
</div>`);
