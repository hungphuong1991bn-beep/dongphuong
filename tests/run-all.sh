#!/usr/bin/env bash
# Chạy toàn bộ kiểm thử: so BẢN GỐC (tag baseline-v2.5.141) với bản hiện tại.
# Yêu cầu: node ≥ 18, `npm i` trong thư mục tests/ (playwright + acorn), python3 + pillow + numpy.
set -e; cd "$(dirname "$0")/.."; ROOT=$PWD; TMP=${TMPDIR:-/tmp}/sx-refactor-test; rm -rf "$TMP"; mkdir -p "$TMP"
git worktree add -f "$TMP/baseline" baseline-v2.5.141 >/dev/null 2>&1 || git --work-tree="$TMP/baseline" checkout baseline-v2.5.141 -- . 
export NODE_PATH="${NODE_PATH:-$ROOT/tests/node_modules}"; export ACORN_PATH="${ACORN_PATH:-$ROOT/tests/node_modules/acorn}"
echo "== 1. Kiểm chứng tĩnh =="; node tests/static/verify-sw.js; node tools/refactor/verify.js "$TMP/baseline/index.html" "$ROOT"
echo "== 2. Giao diện (DOM/CSS/ảnh) =="; node tests/e2e/capture.js "$TMP/baseline" "$TMP/cap_base"; node tests/e2e/capture.js "$ROOT" "$TMP/cap_new"; python3 tests/e2e/compare.py "$TMP/cap_base" "$TMP/cap_new" --px-tol 0.1
echo "== 3. Chức năng/đồng bộ =="; node tests/e2e/functional.js "$TMP/baseline" "$TMP/func_base"; node tests/e2e/functional.js "$ROOT" "$TMP/func_new"; diff "$TMP/func_base/func-results.json" "$TMP/func_new/func-results.json" && echo "✓ chức năng trùng bản gốc"
echo "== 4. Độ ổn định đồng bộ chéo thiết bị (A↔B, 40 vòng thêm đơn) =="
echo " bản GỐC (chỉ để đối chứng, được phép có lỗi):"; node tests/e2e/sync-stress.js "$TMP/baseline" 40 5 || true
echo " bản MỚI (bắt buộc 0 lỗi):"; node tests/e2e/sync-stress.js "$ROOT" 40 5
echo "== 5. Giai đoạn 3-4: logic dải thông tin, CSV, thông báo, wake lock (jsdom, không phải trình duyệt thật) =="
node tests/static/trace-engine.test.js
node tests/static/phase3-insight.test.js
node tests/static/manual-cleanup.test.js
node tests/static/materials-core.test.js
node tests/static/materials-view.test.js
node tests/static/prodlots-core.test.js
timeout 120 node tests/static/phase4-notif-tv.test.js
echo "== 6. Bước 2: dp-ui (thông báo, trạng thái, chặn đóng modal, trạng thái đồng bộ Header) – jsdom =="
node tests/static/dp-ui.test.js
echo "== 7. Bước 3: Sidebar nhóm lại + DataTable dùng chung – jsdom =="
node tests/static/dp-step3.test.js
node tests/static/machine-assign.test.js
node tests/static/attendance-data.test.js   # GĐ1: dữ liệu chấm công (Firebase giả lập, 2 thiết bị, mất mạng, khoá kỳ)
node tests/static/attendance-view.test.js   # GĐ1: giao diện chấm công
node tests/static/attendance-purge.test.js  # v2.9.2: Admin xoá dữ liệu chấm công theo tháng (phạm vi, quyền, nguyên tử, chống sống lại, sao lưu)
node tests/static/hr-delete-sync.test.js    # GĐ1: xoá nhân viên giữ lịch sử + lỗi xoá sống lại
node tests/static/schedule-data.test.js     # GĐ2: dữ liệu lịch theo ngày (ca, nhân lực, hàng loạt, 2 thiết bị, mất mạng)
node tests/static/schedule-view.test.js     # GĐ2: giao diện lịch ngày/tuần/tháng/ca
node tests/static/hr-salary.test.js         # v2.9.0: lương chỉ Admin (Firebase giả lập)
node tests/static/hr-view.test.js           # v2.9.0: giao diện Quản lý nhân sự (jsdom)
node tests/static/molds-export.test.js   # v2.10.1: xuất Excel Tổng hợp Khuôn không bỏ sót chủng loại
node tests/static/solieu-export-sync.test.js   # v2.13.2: tab Số liệu — xuất Excel đủ dòng/cột + xoá đồng bộ mọi thiết bị (Firebase giả lập, ExcelJS thật)
node tests/static/run-clock.test.js         # v2.14.0: TẠM DỪNG/TIẾP TỤC — đồng hồ cộng dồn, chuyển đơn cùng máy, chặn trùng máy, đổi máy (TEST 1-5)
node tests/static/run-concurrency.test.js   # v2.14.0: nhiều thiết bị cùng thao tác (Firebase giả lập có ETag), F5/thiết bị khác, mất mạng (TEST 7)
node tests/static/trace-history.test.js     # v2.14.0: bảng truy xuất sản xuất tab Đơn hoàn thành, đơn cũ thiếu dữ liệu, lưu trữ không đổi (TEST 6,8,9)
# v2.14.0: E2E giao diện thật (cần Chromium; đặt PW_EXE nếu playwright không tìm thấy trình duyệt) — tạm dừng/tiếp tục 2 thiết bị, quyền nhân viên, bảng truy xuất
node tests/e2e/runctl-ui.js "$ROOT"
node tests/static/dashboard-sf.test.js   # v2.8.51: Tổng quan Smart Factory — quy tắc dữ liệu
node tests/e2e/dashboard-sf.js "$ROOT" /tmp/sf-shots   # Tổng quan Smart Factory: 6 kích thước màn hình, lọc, drawer, TV, offline
node tests/e2e/attendance-purge-ui.js "$ROOT" /tmp/attp-shots   # v2.9.2: giao diện thật — Admin xoá tháng, nhân viên bị chặn, điện thoại
