# Nâng cấp ĐÔNG PHƯƠNG SMART HUB — báo cáo bàn giao

## Kết quả
- **1 nút Smart Hub duy nhất** trong Global Header (cạnh 🔔 Thông báo / Tài khoản). Bấm → bảng 4 ô: 📷 Quét mã QR · 👥 Đang truy cập · ➕ Thêm đơn · 🤖 Trợ lý AI.
- Đã **xoá**: nút nổi "+" (`#fab`), bong bóng AI (`#aiBubbleWrap`), và 2 khối ở Sidebar trái ("📷 Tổng lượt quét mã QR", "🟢 Đang truy cập").
- Không xoá dữ liệu/API: `/data/scanStats`, `/presence`, `fetchScanStats`, `pubTrackScan`, lịch sử quét, người dùng, phân quyền giữ nguyên.

## File mới
| File | Vai trò |
|---|---|
| `src/modules/smart-hub/smart-hub.js` | Logic Hub: dựng bảng 1 lần, mở/đóng, 4 chức năng, phân quyền, nhận dữ liệu presence |
| `src/modules/smart-hub/smart-hub.css` | Nút Header, Popover (desktop/tablet), Bottom Sheet (mobile), ẩn ở TV Mode |
| `tests/static/smart-hub.test.js` | 56 kiểm tra tự động (jsdom) |
| `docs/UPGRADE-SMART-HUB.md` | Tài liệu này |

## File đã sửa
`index.html` · `sw.js` (CACHE v38 + 2 asset mới) · `src/components/GlobalHeader.js` (thêm nút) · `src/components/Sidebar.js` (gỡ 2 khối + hàm vẽ cũ) · `src/components/shared/FloatingButtons.js` (gỡ nút +) · `src/modules/ai/ai-widget.js`, `ai-chat.js`, `ai.css` (bỏ bong bóng; cửa sổ AI thêm Thu nhỏ/Mở rộng) · `src/services/presence.js` · `src/core/router.js` · `src/modules/auth/login.js` · `src/modules/account/account-menu.js` · CSS: `layout-content.css`, `responsive.css`, `qr.css`, `design-system.css`, `redesign-2026.css`, `dashboard.css`, `tv-mode.css` · tests: `dp-step3.test.js`, `tests/e2e/functional.js` · `docs/CHANGELOG.md`, `docs/MODULES.md`.

## Hành vi từng chức năng
- **Quét mã QR**: bấm ô → mở màn **chi tiết các lượt quét** theo từng mục (Thông tin đơn hàng · Chấm công · Lịch làm việc · Tổng hợp Khuôn · Danh sách nhân sự): tổng, hôm nay, 7 ngày, lần quét gần nhất, kèm tổng cộng (đọc thật từ `/data/scanStats/*`, chỉ Admin xem). Nút **"Mở camera quét"** trong màn này mới chuyển sang tab Truy xuất và bật camera (`trStartScan()`, như cũ). Camera dùng `BarcodeDetector` (Chrome/Edge/Android); Safari/Firefox sẽ báo dán mã/link.
- **Đang truy cập**: badge số người online (trên ô và trên nút Hub); bấm → danh sách tên · @tài khoản · vai trò · tab đang xem · thiết bị · thời gian online; cập nhật realtime theo `presence.js`.
- **Thêm đơn**: gọi `openAddOrder()` (đã kiểm tra quyền). Tài khoản không phải Admin thấy ô bị khoá + thông báo.
- **Trợ lý AI**: chỉ Admin. Cửa sổ neo góc dưới-phải (không che Header); Thu nhỏ (còn thanh tiêu đề) · Mở rộng · Đóng; đóng/mở lại không mất hội thoại.

## Cập nhật lên GitHub
1. Giải nén ZIP, **chép đè** toàn bộ vào thư mục repo (giữ cấu trúc; không có `node_modules`).
2. `git add -A && git commit -m "feat: Đông Phương Smart Hub — gộp bong bóng nổi, gọn Sidebar"` rồi `git push`.
3. Workflow `bump-version.yml` tự tăng `version.json`; app nhận bản mới qua cơ chế cập nhật có sẵn (sw.js CACHE đã đổi sang v38 để dọn cache cũ).
4. Chạy kiểm thử tĩnh (tuỳ chọn): `cd tests && npm i && node static/smart-hub.test.js`.
