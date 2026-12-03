# NÂNG CẤP v2.15.0 — Đồng bộ đa thiết bị & Phân hệ Nhân sự

> Bản nâng cấp **trực tiếp trên source hiện có** (PWA thuần JS + Firebase Realtime Database REST/SSE). Không dựng lại ứng dụng, không đổi công nghệ, không đổi cấu trúc dữ liệu cũ, không xoá/di chuyển dữ liệu hiện có.
> Tài liệu này nói **đúng những gì đã làm và đã kiểm thử**, và **ghi rõ những gì CHƯA làm được** (mục 6–7). Không có chức năng nào được giả lập là đã hoạt động.

## 1. Kết quả kiểm tra kiến trúc (trước khi sửa)

| Hạng mục | Hiện trạng |
|---|---|
| Frontend | HTML + JS thuần chia module `src/**`, không build step; PWA (sw.js, cache app-shell) |
| Backend / DB | Không có server riêng. Firebase Realtime Database, gọi bằng REST + SSE (`services/firebase.js`, `sync.js`, `sync-realtime.js`) |
| Đồng bộ lõi | **Đã có sẵn**: SSE realtime, đọc 1 lần khi mở, merge theo `id` từng bản ghi, cờ "dirty" bền theo nhánh, hàng đợi bền cho Số liệu/Chấm công/ControlPlan/Lương, ETag cho đơn hàng |
| Xác thực | Firebase **Anonymous Auth dùng chung**; tài khoản/mật khẩu (băm SHA-256+salt) nằm trong `/data/users`; vai trò admin/staff/viewer/solieu chỉ kiểm tra ở **trình duyệt** |
| Nhân sự (trước) | Hồ sơ NV, nghỉ phép, kỷ luật, lương/tăng lương (chỉ Admin), QR công khai. Chưa có: phòng ban/chức vụ quản lý được, hợp đồng, đánh giá, nhật ký, nhập Excel, ảnh, phân trang, phân quyền trưởng phòng/nhân viên |

**Quyết định thiết kế:** vì đồng bộ lõi đã SSE + incremental + merge theo bản ghi, **không viết lại**. Chỉ bổ sung những chỗ còn thiếu (mục 2) và xây dữ liệu HR mới trên một kho bản ghi riêng có kiểm soát phiên bản (mục 3).

## 2. PHẦN 1 — Đồng bộ

### Đã làm
- **Trung tâm trạng thái đồng bộ** (`services/sync-status.js`, `styles/sync-status.css`) — **tái dùng** chấm/nút đồng bộ ở Global Header (`#syncDot` desktop, `#mhSyncDot` mobile); *không* thêm nút/thanh mới. Bấm vào → một bảng dùng chung mọi tab, hiển thị: Đang đồng bộ · Đã đồng bộ · Mất kết nối · **Số mục đang chờ** (kèm nhóm: Đơn hàng, Nhân sự, Sổ số liệu, Chấm công…) · **Lỗi + nguyên nhân tiếng Việt** (401/403/412/429/5xx/mất mạng) · **Thời điểm đồng bộ gần nhất (đầy đủ ngày giờ)** · nút **Thử lại ngay** · nút Làm mới dữ liệu (nút ⟳ cũ vẫn giữ) · nhật ký 100 dòng. Dòng phụ dưới nhãn ở Header hiện "Chờ gửi N".
- **Phát hiện offline chính xác hơn:** ngoài sự kiện `online/offline` của trình duyệt (không đáng tin khi wifi không ra Internet), khi đang Offline/Lỗi hệ thống **dò máy chủ thật** mỗi 8 giây và **tự gửi lại** khi thông.
- **Thử lại ngay** = dò kết nối → gửi lại *mọi* hàng đợi (nhánh dirty qua hàm merge sẵn có `syncFlushDirty`, Số liệu, Chấm công, ControlPlan, Lương, HR mới) → mở lại SSE nếu đang rơi về polling → đọc đối soát → chỉ báo "xong" khi **không còn mục chờ**.
- **Chống đọc trùng:** `doPoll` nay chạy tối đa 1 lượt + 1 lượt kế tiếp (trước đây nhiều sự kiện dồn dập tạo nhiều lần đọc cả `/data`).
- **Nhật ký lỗi đồng bộ:** ghi tại các điểm bắt lỗi (ghi nhánh, ghi toàn bộ, đọc, khởi động, thử lại); token/`?auth=`/apiKey bị che; tối đa 100 dòng, lưu trên máy.
- Đối soát dữ liệu riêng tư HR khi có mạng lại và định kỳ 5 phút.

### Không đổi (cố ý)
Thuật toán merge/SSE/dirty/ETag của đơn hàng, Số liệu, Chấm công… giữ nguyên để không phá hệ thống đang vận hành.

## 3. Kho dữ liệu Nhân sự mới (`hr-store.js`)
- Mỗi bản ghi nằm riêng: `/data/hrx/{bộ}/{id}` (không nhạy cảm: `depts, positions, transfers, avatars`) và `/hrPrivate/x/{bộ}/{id}` (nhạy cảm: `contracts, hrdocs, evals, skills, trains, rewards, audit`). **Không bao giờ ghi đè cả nhánh.**
- **Kiểm soát xung đột:** mỗi bản ghi có `ver`; sửa so `ver` máy chủ với `ver` lúc bắt đầu sửa, rồi **ghi nguyên tử bằng ETag (if-match)**. Có người sửa trước → giữ bản mới, **cất bản của bạn** để chọn "Giữ bản của tôi / Dùng bản máy chủ" (mở từ bảng đồng bộ). Xoá vs sửa cũng được bảo vệ.
- **Retry an toàn:** ID do thiết bị sinh → gửi lại cùng ID là idempotent, không nhân đôi bản ghi. Lỗi tạm (5xx/mạng) → lùi dần 4s…60s.
- **Mất mạng / tải lại / tắt máy:** hàng đợi bền trong localStorage, **chứa cả nội dung bản ghi** (đóng trang đột ngột vẫn không mất). Chỉ xoá khỏi hàng đợi sau khi máy chủ xác nhận.
- Hồ sơ nhân viên (`DB.workers`, cơ chế cũ): thêm kiểm tra **"vừa được thiết bị khác sửa"** khi lưu (so chữ ký nội dung lúc mở form) → không ghi đè bản mới bằng bản cũ.

## 4. PHẦN 2 — Nhân sự (tab "Quản lý nhân sự")
Các tab cũ giữ nguyên; thêm tab mới ngay trên thanh tab sẵn có:

| Yêu cầu | Trạng thái | Ghi chú |
|---|---|---|
| Dashboard KPI + biểu đồ | **Đã làm** — tab "📊 Tổng quan" | 8 KPI (tổng, đang làm, nghỉ phép hôm nay, tạm nghỉ, đã nghỉ, mới trong tháng, số phòng ban, tỷ lệ); biểu đồ theo phòng ban, chức vụ, biến động 12 tháng, tình trạng làm việc. Tính trực tiếp từ `DB.workers`; rỗng → thông báo, không số mẫu |
| Hồ sơ NV đủ trường | **Đã làm** | Thêm Email, Người quản lý trực tiếp, Ngày phép năm, **ảnh đại diện** (thu 96×96, lưu riêng) |
| Tìm kiếm / lọc / sắp xếp | Đã có sẵn | giữ nguyên |
| Phân trang | **Đã làm** | 25/50/100/200 dòng |
| Xuất Excel | Đã có, **bổ sung cột** Email, Địa chỉ, Người quản lý, Ghi chú | |
| Nhập Excel có kiểm tra | **Đã làm** | Xem trước; bắt thiếu tên, trùng mã (hệ thống + trong file), ngày/email/SĐT/giới tính/trạng thái sai; chỉ nhập dòng hợp lệ; tự cấp mã NV nối tiếp; có **tệp mẫu chỉ có tiêu đề** |
| In hồ sơ | **Đã làm** | Nút 🖨 trong hồ sơ; số nhạy cảm che theo quyền |
| Phòng ban / chức vụ | **Đã làm** — tab "🏢 Tổ chức" | Thêm/sửa/xoá; chức vụ theo phòng; trưởng phòng + người quản lý; **chặn xoá/đổi tên khi còn nhân viên hoặc lịch làm việc**; "Khai báo" các phòng đang dùng trong hồ sơ (không tạo dữ liệu giả) |
| Sơ đồ tổ chức | **Đã làm** | dạng thẻ cây theo phòng, kèm danh sách nhân viên |
| Điều chuyển + lịch sử | **Đã làm** | Chỉ Admin; cập nhật hồ sơ, ghi lịch sử, gỡ vai trò trưởng phòng cũ, ghi nhật ký |
| Chấm công & ca làm việc | **Giữ nguyên module hiện có** (Chấm công, Lịch làm việc, ca, tăng ca, khoá tháng) | **Chưa thêm** "đi muộn / về sớm": hệ thống không có giờ vào/ra thực tế để tính; theo yêu cầu không suy diễn giờ công. Cần nguồn dữ liệu giờ quẹt/giờ vào-ra trước khi làm |
| Nghỉ phép | **Đã làm** | Nhân viên (có liên kết hồ sơ) gửi đơn của chính mình; Admin / Trưởng phòng đúng phạm vi duyệt/từ chối (dấu người duyệt + giờ); không tự duyệt đơn của mình; **số dư phép** (cấp/đã dùng/chờ/còn); **lịch nghỉ theo tháng**; lịch sử đơn |
| Hợp đồng & hồ sơ | **Đã làm** — tab "📄 Hợp đồng & hồ sơ" | Loại, ngày ký/bắt đầu/kết thúc, trạng thái, **cảnh báo ≤30 ngày** (cả ở Tổng quan), **gia hạn giữ chuỗi lịch sử**. "Tài liệu đính kèm" = **sổ theo dõi hồ sơ + đường dẫn (Drive…)**, *không* lưu tệp (hệ thống chưa có kho tệp) |
| Đánh giá & năng lực | **Đã làm** — tab "⭐ Năng lực & đánh giá" | Đánh giá theo kỳ (4 tiêu chí → điểm TB, xếp loại A–D, không trùng kỳ), kỹ năng, đào tạo/chứng nhận (cảnh báo hết hạn ≤60 ngày), khen thưởng, **báo cáo theo phòng ban**. Kỷ luật dùng tab Kỷ luật có sẵn |
| Phân quyền HR | **Đã làm ở giao diện + chốt chặn trước khi ghi** | xem mục 5, **và giới hạn ở mục 7** |
| Nhật ký thay đổi | **Đã làm** — tab "🧾 Nhật ký" (chỉ Admin) | Người thực hiện, thời gian, loại thao tác (Thêm/Sửa/Xóa/Điều chuyển/Phê duyệt/Từ chối/Gia hạn/Nhập Excel), **trước → sau từng trường**; CCCD/tài khoản bị che; **không ghi lương**; bất biến (chỉ thêm); lọc theo người/thao tác/đối tượng/ngày |
| Responsive / TV | **Đã làm bằng CSS** (lưới tự co, bảng cuộn trong khung, không tràn trang); TV Mode: chữ lớn, ẩn nút thao tác | **Chưa kiểm thử bằng trình duyệt/thiết bị thật** (xem mục 6) |

## 5. Phân quyền HR (`hr-perm.js`)
Không thêm vai trò mới (tránh ảnh hưởng tab khác). Dùng 3 trường tuỳ chọn của tài khoản (Cài đặt ▸ Tài khoản, chỉ Admin lưu): `hrRole` (`manager`/`employee`), `workerId` (hồ sơ NV của chính họ), `hrDepts[]` (phòng phụ trách).

| | Admin | Trưởng phòng | Nhân viên | Tài khoản thường / Xem |
|---|---|---|---|---|
| Hồ sơ | toàn quyền | xem + sửa trong phòng mình (không xoá) | xem của mình | xem danh sách cơ bản (CCCD/STK **bị che**) |
| Hợp đồng, tài liệu | toàn quyền | xem trong phòng | xem của mình | không |
| Đánh giá/kỹ năng/đào tạo/khen thưởng | toàn quyền | thêm/sửa trong phòng | xem của mình | không |
| Nghỉ phép | duyệt tất cả | duyệt trong phòng (không tự duyệt) | gửi đơn của mình, xoá đơn chờ của mình | xem |
| Điều chuyển, phòng ban, nhập Excel | có | không | không | không |
| Nhật ký, lương | có | không | không | không |

Đã vá luôn lỗ hổng cũ: trước đây `approveNghiPhep` chỉ chặn tài khoản "Xem" nên tài khoản `staff` duyệt được qua console; `saveUser` không kiểm tra Admin.

## 6. Kết quả kiểm thử
**Đã chạy (Node + jsdom, mã thật, Firebase giả lập có ETag, 2 thiết bị):**
- `hr-store.test.js` — 12 nhóm: mất mạng → hàng đợi bền; tải lại trang; gửi lại không nhân đôi; lỗi 500 rồi thử lại; **2 thiết bị sửa cùng bản ghi → xung đột, không ghi đè**; ghi xen giữa (412); xoá vs sửa; realtime thêm/sửa/xoá không lùi phiên bản; bộ riêng tư không nạp/không gửi khi thiếu quyền; ma trận quyền.
- `hr-modules.test.js` — 18 nhóm: KPI đúng số liệu; nhập Excel (9 loại lỗi); nhật ký trước/sau & che số; phòng ban/điều chuyển; hợp đồng/gia hạn/đánh giá; duyệt phép đúng quyền; số dư phép; trung tâm đồng bộ (lọc token, phân loại lỗi, đếm hàng chờ, thử lại thành công/thất bại).
- `hr-render.test.js` — 7 nhóm: dựng mọi tab cho 4 vai trò, đúng tab/đúng quyền, **chống XSS** (tên có `<img onerror>` được escape, link `javascript:` bị chặn).
- **Toàn bộ test tĩnh có sẵn: không hồi quy.** Chỉ 2 file lỗi (`attendance-data`, `hr-delete-sync`) — **lỗi này có sẵn ở bản gốc** (cần file `/tmp/*.orig.js` không có trong repo).
- Nạp nguyên `index.html` trong jsdom: không lỗi script khi khởi động; chạy thao tác thật (thêm phòng ban, điều chuyển, duyệt phép, nhật ký, che CCCD, mở bảng đồng bộ).

**CHƯA kiểm thử được (môi trường không có):** Firebase thật; nhiều thiết bị/tài khoản thật; Chromium/Safari/điện thoại/TV (nên **chưa xác nhận bằng mắt** bố cục responsive); hiệu năng với dữ liệu lớn; cài PWA & cập nhật service worker trên máy đang chạy. **Cần kiểm thử nghiệm thu trên hệ thống thật theo mục 8 trước khi coi là xong.**

## 7. Vấn đề còn tồn tại / việc cần làm tiếp (trung thực)
1. **Phân quyền chưa được ép ở backend.** Firebase đang dùng Anonymous Auth chung; mọi thiết bị đã đăng nhập đều có cùng quyền đọc/ghi ở tầng Firebase. Phần mềm kiểm tra vai trò ở giao diện + trước khi ghi, nhưng **người am hiểu kỹ thuật vẫn có thể đọc/ghi thẳng Firebase**. Để ép thật cần: đăng nhập Firebase theo từng người (hoặc Cloud Function cấp custom claims) + **Firebase Rules** theo vai trò. Đây là thay đổi hạ tầng, cần chủ hệ thống quyết định — **không thể làm từ phía ứng dụng**. Gợi ý Rules ở mục 9 (**chưa kiểm thử**).
2. **Dữ liệu "riêng tư" (`/hrPrivate/*`, gồm cả lương cũ) vẫn truyền tới mọi thiết bị** qua luồng SSE gốc `/`; ứng dụng chỉ không nạp/không hiển thị. Chỉ Rules mới chặn thật. Tương tự `/data/users` (băm mật khẩu) đọc được trước đăng nhập (đã ghi trong `password.js`).
3. CCCD / số tài khoản vẫn nằm trong `DB.workers` (đồng bộ tới mọi máy); hiện chỉ **che hiển thị**. Chuyển sang `/hrPrivate` cần di chuyển dữ liệu — chưa làm để không rủi ro cho dữ liệu đang chạy.
4. **Đi muộn/về sớm**: chưa làm (không có nguồn giờ vào/ra). **Tài liệu đính kèm dạng tệp**: chưa có kho tệp (chỉ lưu đường dẫn).
5. Nhật ký HR và ảnh đại diện tăng dung lượng theo thời gian: ảnh ~3 KB/người nằm trong `/data` (mọi lần đọc `/data` đều tải); nhật ký là nhánh riêng, chưa có chính sách lưu trữ/xoá cũ. Nên theo dõi sau 3–6 tháng.
6. Bản gốc có 2 test hỏng sẵn do thiếu `/tmp/*.orig.js` — chưa sửa.
7. Số ngày phép mặc định 12/năm (hằng `HR_LEAVE_DEFAULT_DAYS`); chưa có quy tắc cộng dồn/thâm niên.

## 8. Hướng dẫn triển khai an toàn
**Không có migration CSDL.** Mọi dữ liệu mới nằm ở nhánh **mới** (`/data/hrx/*`, `/hrPrivate/x/*`) và trường mới trên hồ sơ/tài khoản (`email, quanLy, phepNam`, `hrRole, workerId, hrDepts`, `createdBy/approvedBy/approvedAt` của đơn phép). Dữ liệu cũ không bị đọc lại/ghi lại/xoá. Code cũ bỏ qua các trường lạ.
1. **Backup trước:** Firebase Console ▸ Realtime Database ▸ ⋮ ▸ *Export JSON* (toàn bộ), cất cùng bản source hiện tại (tag git `pre-2.15.0`).
2. Chạy test: `cd tests && npm ci && cd .. && for f in tests/static/*.test.js; do node $f; done` (kỳ vọng chỉ 2 file lỗi có sẵn).
3. **Thử trước trên bản sao**: dùng project Firebase thử (hoặc nhánh preview) với bản export; kiểm tra danh mục mục 8.1.
4. Triển khai (push `main` → GitHub Pages/hosting như hiện nay). `sw.js` đã tăng cache `v34 → v35` nên máy đang dùng sẽ nhận bản mới sau lần mở/tải lại.
5. **Rollback:** deploy lại tag `pre-2.15.0`. Dữ liệu cũ không bị ảnh hưởng. Nhánh mới `/data/hrx`, `/hrPrivate/x` có thể để nguyên (bản cũ bỏ qua) hoặc xoá thủ công nếu muốn dọn.
6. Vào **Cài đặt ▸ Tài khoản** gán `Vai trò nhân sự` cho Trưởng phòng/nhân viên cần dùng; vào tab **Tổ chức ▸ Khai báo** để đăng ký các phòng ban đang dùng.

### 8.1 Danh mục nghiệm thu trên hệ thống thật (cần làm)
- 2 máy + 1 điện thoại, 3 tài khoản (Admin, Trưởng phòng, Nhân viên): thêm/sửa/xoá phòng ban, hợp đồng, đánh giá → máy kia thấy trong vài giây, không F5.
- Hai máy cùng sửa **một** hồ sơ/hợp đồng → máy sau nhận cảnh báo/xung đột, không mất dữ liệu.
- Tắt mạng (chế độ máy bay) → thao tác vẫn nhận; bảng đồng bộ hiện "Mất kết nối — N mục chờ"; bật mạng → tự gửi, N về 0; tải lại trang khi đang offline → dữ liệu còn.
- Nhân viên gửi đơn nghỉ → Trưởng phòng đúng phòng duyệt; Trưởng phòng khác phòng không thấy nút duyệt; nhân viên không tự duyệt.
- Nhập Excel mẫu có lỗi cố ý; xuất Excel; in hồ sơ.
- Kiểm tra bố cục: điện thoại dọc/ngang, tablet, laptop, TV Mode; Console không lỗi.
- Các tab Đơn hàng, Kế hoạch, Điều hành SX, Khuôn, Báo cáo hoạt động như cũ.

## 9. Gợi ý Firebase Rules (CHƯA KIỂM THỬ — thử trên project thử trước)
Những quy tắc **không cần** đổi cách đăng nhập (chỉ cần `auth != null`) và có thể giảm rủi ro ghi sai:
```json
{
  "rules": {
    "hrPrivate": {
      "x": {
        "audit": { "$id": { ".write": "auth != null && !data.exists()",
          ".validate": "newData.hasChildren(['id','at','action','entity'])" } },
        "$coll": { "$id": { ".write": "auth != null",
          ".validate": "newData.hasChildren(['id','ver']) && newData.child('ver').isNumber()" } }
      }
    },
    "data": { "hrx": { "$coll": { "$id": { ".write": "auth != null",
      ".validate": "newData.hasChildren(['id','ver'])" } } } }
  }
}
```
(Nhật ký chỉ được tạo, không sửa/xoá.) Giữ nguyên các rule hiện có của các nhánh khác khi gộp. **Phân quyền theo vai trò thật sự** cần custom claims (Cloud Function/Admin SDK) và đăng nhập theo từng người — xem mục 7.1.

## 10. Danh sách file
**Mới:** `src/services/sync-status.js`; `src/modules/hr/{hr-perm,hr-kit,hr-store,hr-audit,hr-org,hr-crud,hr-dashboard,hr-profile-ext,hr-leave-ext,hr-pro-ui}.js`; `src/styles/{sync-status,hr-pro}.css`; `tests/static/{hr-store,hr-modules,hr-render}.test.js`; `docs/HR-UPGRADE.md`.
**Sửa:** `index.html` (đăng ký script/css), `sw.js` (danh sách cache + `v35`), `src/components/GlobalHeader.js`, `src/services/sync.js`, `src/services/sync-realtime.js`, `src/core/app.js`, `src/modules/auth/login.js`, `src/modules/account/{account-modals,account-users}.js`, `src/modules/hr/{hr-view,hr-workers,hr-modal,hr-insight,hr-leave-discipline}.js`, `docs/CHANGELOG.md`.
