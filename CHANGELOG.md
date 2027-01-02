# Nâng cấp Nhật ký hệ thống và Cài đặt

## Mới
- Nhật ký đầy đủ tại `/zz_audit/{yyyy-mm}/{id}`: chỉ thêm, mỗi sự kiện một bản ghi, có mã SHA-256, hàng đợi khi mất mạng.
- So sánh giá trị trước/sau cho: đơn hàng, tài khoản, nhân viên, kỷ luật, nghỉ phép, lịch làm việc, bảo trì, thành phẩm QR, 2 nhóm khuôn, 3 sổ số liệu. Kho HR riêng được nối qua `hrAudit`.
- Ghi đăng nhập sai, tài khoản bị khoá, từ chối quyền, thiết bị đăng nhập mới, lỗi đồng bộ.
- Giao diện nhật ký: 6 thẻ thống kê, bảng 8 cột, dòng thời gian, lịch sử đối tượng, bộ lọc kết hợp, sắp xếp, phân trang; xuất Excel, PDF, CSV, In.
- Cài đặt: 11 nhóm, tìm kiếm, lưu/huỷ/mặc định, lịch sử cấu hình, chống ghi đè.
- Khoá/mở khoá tài khoản, buộc đăng xuất, hết phiên, chính sách mật khẩu và đăng nhập sai.
- Màu chủ đạo, cỡ chữ, mật độ bảng, ẩn mục menu, mức thông báo theo loại.
- Khôi phục dữ liệu có kiểm tra và bản an toàn; kiểm tra toàn vẹn; kiểm tra sức khoẻ; sao lưu tự động (mặc định TẮT).

## Lỗi đã sửa
- Nhân viên xoá được toàn bộ nhật ký: đã bỏ chức năng xoá.
- Nhật ký đầy đủ không còn phụ thuộc `/log` (bị ghi đè cả danh sách, giới hạn 300 dòng).
- Đăng nhập thất bại trước đây không được ghi.

## Thay đổi hành vi cần biết
- Bản sao lưu mới ghi vào `/zz_backups`; bản cũ ở `/backups` giữ nguyên và vẫn khôi phục được.
- Luồng realtime chỉ nghe các khoá gốc `<= "z"` để không tải kho nhật ký mỗi lần mở app.
- `/log` vẫn được ghi như cũ để tương thích.

## Theo từng file (xem thêm DANH-SACH-FILE.md)
| File | Nội dung |
|---|---|
| audit/audit-core.js (mới) | So sánh, lọc bí mật, gộp chống trùng, mã băm |
| audit/audit-log.js | Hàng đợi, gửi "chỉ tạo mới", gắn vào các hàm lưu |
| audit/audit-view.js, audit.css, audit-export.js | Giao diện và báo cáo |
| settings/settings-config.js (mới) | Cấu hình, tuỳ chọn cá nhân, mật khẩu, phiên |
| settings/settings-data.js (mới) | Khôi phục, toàn vẹn, sức khoẻ |
| settings/settings-view.js, settings.css | Trung tâm cài đặt |
| auth/login.js | Ghi đăng nhập, chặn tài khoản khoá, giới hạn theo cấu hình |
| account/account-users.js | Chính sách mật khẩu |
| orders/orders-view.js | Nút xem lịch sử đơn mở nhật ký đã lọc |
| services/backup.js | Đường dẫn sao lưu mới |
| services/notification.js | Mức thông báo theo loại |
| services/sync-realtime.js | Bỏ qua khoá zz_, nhận cấu hình mới |
| index.html, sw.js | Nạp file mới, cache v64, sau đó v65 |
| tests/ | 1 test logic mới, 1 E2E mới, cập nhật giả lập và đường dẫn sao lưu |

## Đổi màu nền
- Thanh bên trái và màn hình Điều hành sản xuất dùng nền Xanh navy `#000080` (file mới `src/styles/theme-navy.css`; sửa `index.html`, `sw.js` cache v65).

## Chỉ Admin thấy Nhật ký và Cài đặt; hai tab rộng toàn khung
- Tài khoản khác không thấy 2 tab và gọi thẳng cũng không mở được; bỏ mục cấu hình "Quyền xem nhật ký".
- Đổi mật khẩu, sửa hồ sơ, đăng xuất: dùng ảnh đại diện trên thanh đầu trang. Tài khoản Số liệu: nút bánh răng mở menu này.
- Nhân viên không còn vào được các tuỳ chọn giao diện, thông báo và thẻ phiên bản nằm trong Cài đặt.
- Nút chuông và ô tài khoản ở Điều hành SX mở bảng thông báo và menu tài khoản; ẩn các lối tắt sang Nhật ký với người không phải Admin.
- sw.js cache v66.

## Đồng bộ màu xanh sang navy #000080
- Khung, nút, tiêu đề và mục đang chọn màu xanh dương đậm/vừa đổi sang #000080 (sửa trực tiếp trong các file CSS và style viết thẳng trong JS; cache v67).
- Giữ nguyên: xanh lá, xanh ngọc, nền xanh rất nhạt, biểu đồ vẽ bằng mã, file xuất/in.

## Admin xoá được nhân sự đã nghỉ việc
- Nút 🗑 trên người "Đã nghỉ việc": lưu bản lưu trữ vào `/zz_hr_deleted` rồi mới xoá (cần mạng). Người đang làm có lịch sử vẫn phải chuyển "Đã nghỉ việc" trước.
- Nút "🗄 Hồ sơ đã xoá" để khôi phục. Công, nghỉ phép, kỷ luật, lương không bị xoá; tên không còn hiện ở bảng chấm công tháng cũ cho tới khi khôi phục.
- Bản lưu trữ vẫn chứa thông tin cá nhân của người đã xoá.
- Sửa lỗi một thao tác nhân sự bị ghi nhật ký hai lần. sw.js cache v68.
- Rules Firebase cần cho phép ghi `zz_hr_deleted`.

## Giao diện Chấm công mới
- Bảng tự co vừa khung: đủ 31 ngày, không cuộn ngang, không khung cuộn lồng; chỉ cuộn trang khi nhiều nhân viên, hàng ngày tháng đứng yên.
- Bộ phận và chức vụ nằm dưới tên; đầu trang navy, dải chỉ số gọn.
- Điện thoại/khung hẹp (≤880px): mỗi nhân viên là tờ lịch 7 cột.
- File: `attendance-view.js`, `styles/attendance-modern.css` (mới), `index.html`, `sw.js` (cache v69). Công thức tính công và dữ liệu không đổi.
