// src/modules/ai/ai-widget.js  — tách nguyên văn từ index.html gốc (v2.5.141), KHÔNG đổi logic
// Markup bên dưới được document.write đúng tại vị trí cũ trong DOM (xem index.html).
// ───────────── (hết phần mô tả — bên dưới là mã GỐC, chuyển nguyên văn) ─────────────
document.write(`<!-- v2.9.0: bong bóng AI nổi đã được gộp vào ĐÔNG PHƯƠNG SMART HUB (Global Header) — chỉ còn cửa sổ chat, mở từ Smart Hub -->
<!-- Cửa sổ AI Trợ lý nổi (chỉ Admin) -->
<div class="ai-float-window" id="aiFloatWindow" role="dialog" aria-label="AI Trợ lý">
  <div class="ai-float-header" id="aiFloatHeader" onclick="aiHeaderClick(event)">
    <div>
      <div class="ai-float-header-title">🤖 AI Trợ lý</div>
      <div class="ai-float-header-sub">Đổi ưu tiên · Tìm đơn / khách hàng</div>
    </div>
    <div class="ai-float-header-actions">
      <button class="ai-float-icon-btn" id="aiMaxBtn" onclick="toggleAiChatExpand()" title="Mở rộng / thu hẹp" aria-label="Mở rộng cửa sổ AI">
        <svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
      </button>
      <button class="ai-float-icon-btn" id="aiMinBtn" onclick="minimizeAiChatWindow()" title="Thu nhỏ" aria-label="Thu nhỏ cửa sổ AI">
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"/></svg>
      </button>
      <button class="ai-float-icon-btn" onclick="closeAiChatWindow()" title="Đóng (nội dung hội thoại được giữ lại)" aria-label="Đóng cửa sổ AI">
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    </div>
  </div>
  <div class="ai-msgs" id="aiMsgsEl"></div>
  <div class="ai-hint-row" id="aiHintRow">
    <span class="ai-hint-chip" onclick="aiFillPrompt('Đưa đơn ')">Đổi ưu tiên</span>
    <span class="ai-hint-chip" onclick="aiFillPrompt('Cho đơn ')">Cho chạy</span>
    <span class="ai-hint-chip" onclick="aiFillPrompt('Tìm đơn ')">Tìm đơn</span>
    <span class="ai-hint-chip" onclick="aiFillPrompt('Đơn quá hạn')">Đơn quá hạn</span>
    <span class="ai-hint-chip" onclick="aiFillPrompt('Báo cáo hôm nay')">Báo cáo hôm nay</span>
    <span class="ai-hint-chip" onclick="aiFillPrompt('Danh sách khách hàng')">Danh sách khách hàng</span>
  </div>
  <div class="ai-inputbar">
    <textarea class="ai-input" id="aiInputEl" rows="1" placeholder="VD: Đưa đơn Á Châu lên gấp 1..." onkeydown="aiInputKeydown(event)" oninput="chatAutoGrow(this)"></textarea>
    <button class="ai-send-btn" id="aiSendBtn" onclick="sendAiChatMessage()" title="Gửi">
      <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
    </button>
  </div>
</div>`);
