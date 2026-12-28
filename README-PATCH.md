# Patch: Báo cáo sản lượng tháng
## File mới (src/modules/monthly-report/)
monthly-report.js, monthly-report-export.js, monthly-report.css
## File sửa
index.html, sw.js (cache v41), src/core/router.js, src/components/Sidebar.js, src/components/BottomNav.js
## Đưa lên GitHub
Giải nén, mở repo > Add file > Upload files, kéo các thư mục/file BÊN TRONG ZIP vào thư mục gốc repo, Commit. Sau đó tải lại app 1–2 lần để nhận cache mới.
## Quy ước số liệu
- Thực chạy = số thanh trong nhật ký (cộng theo công đoạn, lấy công đoạn lớn nhất); kg = thanh x kg đơn / số thanh đơn (quy đổi).
- Hoàn thành = đơn trạng thái Hoàn thành, theo ngày doneAt (giờ VN). Không cộng với nhật ký.
- Tỷ lệ phế liệu = tổng phế liệu / kg nguyên liệu nạp trong Nhật ký đùn cùng bộ lọc.
- Trường "Phế/đầu mẩu" tính là Phế; chỉ mã chi tiết ghi "đầu mẩu" (không kèm "phế") mới tính Đầu mẩu.
## Giới hạn
- Sổ Rút/Đánh bóng/Cắt không có kg, phế liệu. Đơn không có trường mã/tên sản phẩm riêng (dùng "loại"). Chưa tính hiệu suất máy (không có công suất chuẩn).
- Không có ngày kế hoạch: đơn thuộc kỳ nếu có nhật ký, hoàn thành hoặc được tạo trong kỳ.
- "Còn lại/Đang chạy" tính đến ngày cuối kỳ theo trạng thái đơn hiện tại, không phải ảnh chụp lịch sử.
- Biểu đồ trong Excel là ảnh (không tự đổi khi sửa ô). Kế hoạch so thực tế theo tổng, chưa theo từng ngày.
