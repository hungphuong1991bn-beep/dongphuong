# Cách cài bản vá

## Trước khi làm (bắt buộc)
1. Tải một bản sao dữ liệu: Firebase Console > Realtime Database > Export JSON.
2. Mở tab **Rules** và kiểm tra app được đọc/ghi: `appConfig`, `zz_audit`, `zz_audit_health`, `zz_backups`, `zz_safety`, `zz_cfgHistory`, `zz_hr_deleted`. Nếu Rules chỉ cho phép từng nhánh, hãy thêm các nhánh này theo cùng điều kiện đang dùng cho `data`.
3. Bản vá dựa trên mã nguồn bạn đã gửi. Nếu repository đã có thay đổi mới hơn, hãy so sánh (`git diff`) trước khi ghi đè.

## Cài
1. Giải nén `DONGPHUONG_ERP_AUDIT_SETTINGS_PATCH.zip`.
2. Chép toàn bộ vào thư mục gốc repository, chọn **ghi đè**.
3. Chạy `git status`, đối chiếu với DANH-SACH-FILE.md (chú ý các file mới).
4. `git add -A && git commit -m "Nang cap Nhat ky va Cai dat" && git push`
5. Đợi GitHub Pages triển khai, rồi tải lại app trên **mọi thiết bị**. Máy chạy bản cũ vẫn xoá được `/log` và không gửi nhật ký mới.

## Kiểm tra sau triển khai
1. Cài đặt > Hệ thống & bảo trì > **Kiểm tra ngay**: mọi mục Firebase phải đạt.
2. Đăng nhập sai một lần, sửa một đơn, mở Nhật ký: phải thấy 2 sự kiện, không còn dòng "đang chờ gửi".
3. Mở 2 máy, sửa đơn ở máy A: máy B phải cập nhật gần như ngay (kiểm tra bộ lọc realtime mới).
4. Cài đặt > Dữ liệu > Sao lưu ngay, rồi xem danh sách bản sao.

## Quay lại bản cũ
`git revert <commit>` rồi push. Dữ liệu cũ không bị đổi cấu trúc; chỉ thêm trường `locked`, `forceLogoutAt` ở tài khoản và các nhánh mới. Lưu ý bản cũ không chặn tài khoản đã khoá.

## Giới hạn bảo mật (đọc kỹ)
App không có máy chủ riêng và dùng đăng nhập Firebase ẩn danh. Phân quyền, khoá tài khoản, hết phiên và quyền xem nhật ký chỉ được kiểm tra **trên trình duyệt**. Người có kiến thức kỹ thuật vẫn đọc/sửa được database, gồm cả mã băm mật khẩu và nhật ký. Mã SHA-256 chỉ phát hiện sửa đổi vô ý hoặc sơ sài. Muốn bảo vệ thật sự cần Firebase Authentication theo từng người, Rules theo vai trò (nhật ký chỉ tạo mới) hoặc Cloud Functions. Không tự dán Rules khi chưa xem Rules hiện tại: quyền ghi ở cấp cha sẽ vô hiệu hoá giới hạn ở cấp con.
