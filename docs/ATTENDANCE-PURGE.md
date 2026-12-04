# Quản lý dữ liệu chấm công theo tháng (v2.9.2)

Tab **Chấm công → 🗂 Quản lý dữ liệu chấm công** (chỉ Admin).

## Dữ liệu nào bị xoá / giữ
| Xoá (đúng 1 tháng đã chọn) | Giữ nguyên |
|---|---|
| `/data/attendance/{YYYY-MM}` (toàn bộ ô công) | Hồ sơ NV, tài khoản/phân quyền, phòng ban, ca, lịch làm việc (`lichLamViec`, `shiftAssign`, `otReg`, `shiftCatalog`), ngày lễ, mật khẩu chấm công, cấu hình |
| `/data/attMeta/months/{YYYY-MM}/notes` (ghi chú người-tháng) | Dấu chốt kỳ (`lock`), mọi tháng khác, lịch sử sửa `/attAudit` |
| *Ghi thêm:* `/data/attMeta/purged/{YYYY-MM}` = {ai, lúc nào, số bản ghi/nhân viên/ghi chú, byte} | |

Cả 3 nhánh đi trong **một** lệnh `PATCH /data` nhiều đường dẫn → Firebase thực hiện nguyên tử (không bao giờ xoá dở).

## Quy trình (tất cả kiểm tra nằm trong `attPurgeRun`, không chỉ ở giao diện)
Admin cục bộ → tháng đã kết thúc → chuỗi `XOA YYYY-MM` → không còn dữ liệu chờ đồng bộ (đẩy nốt hàng đợi 1 lần) →
**Admin theo server** (đọc `/data/users`, vai trò admin + đúng mật khẩu) → đọc lại tháng trên server, lệch số đã xác nhận thì huỷ →
kiểm tra phạm vi lệnh → xoá → đọc lại server (tháng đã mất, tháng khác còn đủ) → cập nhật máy + ghi nhật ký (Nhật ký thao tác, `/attAudit/{ym}`, dấu `purged`).

## Chống "sống lại" từ máy offline
Dấu `purged` là "bia mộ": thao tác chấm công tạo **trước** lúc xoá bị bỏ khi máy online lại; nhập lại **sau** lúc xoá vẫn được ghi.
Dấu được đọc từ SERVER trước mỗi lần gửi hàng đợi / bổ sung ô cũ (`_attRefreshPurgedMarkers`).

## Giới hạn cần biết (trung thực)
1. **Không có backend riêng.** App chạy ở trình duyệt, nói chuyện thẳng Firebase bằng đăng nhập ẩn danh; Firebase Rules **không phân biệt được Admin**. Kiểm quyền Admin ở trên là lớp bảo vệ ở ứng dụng (đọc `/data/users` từ server + nhập lại mật khẩu), **không** chặn được người có URL + token ẩn danh tự gọi REST. Chặn thật cần Firebase Custom Claims (Cloud Function/Admin SDK) rồi viết Rules theo `auth.token.admin` — chưa làm (cần backend).
2. "Tháng đã kết thúc" tính theo đồng hồ máy Admin (giờ VN).
3. Chưa có nút "Khôi phục": bản sao lưu JSON chứa đủ dữ liệu + hướng dẫn ghi lại thủ công.
4. Lịch sử sửa `/attAudit/{ym}` được **giữ** (là bằng chứng kiểm toán) nên không giải phóng phần dung lượng này.
5. **Chưa** đổi cách tải dữ liệu lúc mở app: `initAndStartSync` vẫn đọc cả `/data` và SSE vẫn nghe gốc → chưa có phân trang/tải theo tháng. Xoá tháng cũ làm nhẹ đúng phần này; tải theo khoảng thời gian cần viết lại lõi đồng bộ (rủi ro cao, cần đo trên Firebase thật) nên để riêng.

## Triển khai
Copy đè các file thay đổi (xem CHANGELOG 2.9.2) lên repo GitHub Pages — không cần build, không đổi cấu trúc dữ liệu, không cần sửa Rules.
`sw.js` đã nâng `CACHE` lên v37 để máy người dùng nạp danh sách file mới. Sau khi đẩy: đăng nhập Admin → Chấm công → mở "Quản lý dữ liệu" kiểm tra danh sách tháng **trước** khi xoá thật; thử xoá bằng 1 tháng nhỏ, đã có bản sao lưu.
