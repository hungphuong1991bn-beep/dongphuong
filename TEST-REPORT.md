# Báo cáo kiểm thử (31/12/2026)
Môi trường: Node + Chromium headless, Firebase **giả lập**. Chưa chạy trên Firebase thật.

| Bộ test | Kết quả |
|---|---|
| tests/static (36 file, gồm verify-sw) | 35 đạt, 1 lỗi có sẵn |
| tests/static/audit-settings.test.js (mới) | 8/8 nhóm đạt |
| tests/e2e/audit-settings.js (mới) | 63/63 đạt |
| tests/e2e/functional.js (cũ) | Đạt mọi kiểm tra tuyệt đối |

**Lỗi có sẵn từ trước:** `dp-step3.test.js` mong 18 mục, thực tế 19. Lỗi xuất hiện cả trên mã gốc, tôi không sửa.

E2E mới gồm: chỉ Admin thấy 2 tab, bánh răng tài khoản Số liệu, 2 tab rộng toàn khung ở 1920px, đăng nhập đúng/sai, tạo/sửa/xoá và giá trị trước/sau, không ghi trùng, không gán thay đổi đồng bộ cho người nhận, mất mạng rồi gửi lại, lọc/tìm/phân trang/sắp xếp, xuất Excel/PDF/CSV/In, lưu và áp dụng cấu hình, xung đột cấu hình, khoá tài khoản, phân quyền, sao lưu/khôi phục, sức khoẻ, không tràn ngang ở 375px, mở 19 tab không lỗi JavaScript.

## Lỗi phát hiện và sửa trong lúc kiểm thử
- Gộp sự kiện làm mất tên thao tác cụ thể ("Xóa đơn" thành "Xóa").
- `functional.js` tìm bản sao ở đường dẫn cũ (cập nhật theo thiết kế mới).

## Chưa kiểm tra được
- Firebase thật: truy vấn realtime `orderBy="$key"&endAt="z"`, `if-match: null_etag`, Rules hiện tại. Nếu truy vấn realtime bị từ chối, app chuyển sang tải định kỳ.
- Điện thoại thật, Safari/iOS, bản đóng gói Desktop/Android.
- Các E2E khác (capture/compare, attendance-purge-ui, controlplan, ui-audit, perf, sync-stress, runctl, header-qa, dashboard-sf) chưa chạy.
- Hiệu năng với dữ liệu lớn và nhật ký nhiều tháng.

## Yêu cầu CHƯA làm
- Giao diện tối; đổi ngôn ngữ, múi giờ, định dạng ngày/số, tiền tệ, đơn vị.
- Tự định nghĩa vai trò/quyền; thực thi bảo mật và ghi nhật ký phía máy chủ.
- Thông báo kho, chất lượng, nhân sự, công việc, quá hạn (hệ thống chưa có nguồn phát).
- Cấu hình đơn vị sản xuất, trạng thái, cảnh báo tiến độ, định mức, quy trình duyệt (chỉ có liên kết tới thiết lập sẵn có).
- Quản lý thiết bị đăng nhập (chỉ xem thiết bị đang online và buộc đăng xuất theo tài khoản).
- Lịch sao lưu tuỳ chỉnh (chỉ 24 giờ, khi máy Admin đang mở).
- Chấm công, ControlPlan, Check Sheet, ma trận chấm công khách hàng: ghi theo log sẵn có của module, không đảm bảo có giá trị trước/sau; thao tác nào module không gọi log thì có thể chưa được ghi.
- Thay đổi do tác vụ tự động chạy trên máy nào sẽ đứng tên người đang đăng nhập máy đó.

## Lưu ý dữ liệu
Nhật ký không tự xoá nên sẽ lớn dần. Nhật ký cũ trong `/log` vẫn hiển thị, ghi là "Bản ghi cũ".
