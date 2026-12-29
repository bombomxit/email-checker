# InboxPilot Local

Phiên bản 1.0.1. Tác giả: [Sammy Dev](https://github.com/bombomxit).

InboxPilot Local là extension kiểm tra thư chưa đọc của nhiều hộp Gmail ngay trong popup: đọc toàn bộ nội dung, tìm kiếm, trả lời, soạn thư, lưu trữ, xóa và đánh dấu đã đọc hết. Đây là Chrome/Edge Manifest V3 extension chạy theo hướng local-first. Token OAuth và dữ liệu email đã đồng bộ nằm trong browser profile của người dùng. Extension không cần domain hoặc backend runtime.

## Chạy local

```bash
bun install
bun run dev
```

Mở `http://localhost:5173/popup.html` rồi bấm **Xem thử với thư mẫu**. Đăng nhập Google chỉ chạy trong extension đã cài.

## Build extension

```bash
bun run test
bun run lint
bun run build
```

Load thư mục `dist/` tại `brave://extensions` hoặc `chrome://extensions` với Developer mode và Load unpacked. Sau mỗi build, bấm Reload trên card InboxPilot Local rồi mở popup mới.

## Gmail OAuth

Bản build dùng `chrome.identity.launchWebAuthFlow()` với OAuth client loại Web. Để kết nối Gmail thật:

1. Tạo `.env` từ `.env.example`, rồi điền OAuth client ID vào `VITE_GOOGLE_CLIENT_ID`. Giữ file `.env` trên máy và không commit các file `.env.*` chứa cấu hình thật. Vite đưa biến `VITE_` vào bundle, vì vậy không đặt client secret hoặc token vào biến này.
2. Trong Google Cloud, bật Gmail API cho project, tạo OAuth client loại **Web application** và đăng ký redirect URI `https://<extension-id>.chromiumapp.org/`. Lấy extension ID trên card InboxPilot tại trang Extensions sau khi load `dist/`. Extension giữ ID ổn định bằng `manifest.key`.
3. Khi OAuth app ở chế độ Testing, thêm các tài khoản cần dùng vào **Google Auth Platform → Audience → Test users**. Xem hướng dẫn chi tiết và xử lý lỗi trong [OAuth và xử lý lỗi](docs/oauth-troubleshooting.md).
4. Chạy `bun run build`, sau đó bấm Reload trên card extension để nạp cấu hình mới.

Bấm **Thêm hộp thư** ở cuối danh sách hộp thư rồi chọn tài khoản Google. Popup đóng lại khi cửa sổ Google hiện ra và tự mở lại khi đăng nhập xong. Google báo "Access blocked" (403) thì làm theo hướng dẫn hiện ngay trong popup, hoặc xem [OAuth và xử lý lỗi](docs/oauth-troubleshooting.md). Kéo hộp thư lên, xuống ở cột trái để đổi thứ tự. Nút **Xem thử với thư mẫu** tạo tài khoản demo, không gọi Google.

Service worker đặt lịch kiểm tra thư mỗi 30 giây cho mọi tài khoản, kể cả khi không mở popup. Trình duyệt có thể trì hoãn alarm, nhất là khi máy ngủ; thời gian phát hiện còn phụ thuộc Gmail và thời gian sync. Nếu lượt trước chưa xong thì bỏ qua alarm tiếp theo. Gmail Pub/Sub realtime cần backend notification gateway và chưa được bật.

## Kiểm tra

- `bun run test` — unit test cho OAuth, Gmail API, tài khoản, sync, thao tác thư và định dạng hiển thị.
- `bun run lint` — ESLint với TypeScript parser.
- `bun run build` — TypeScript check và MV3 artifact build.

## Tài liệu

- [Quy tắc và bản đồ source](AGENTS.md)
- [Kiến trúc và luồng dữ liệu](docs/architecture.md)
- [OAuth và troubleshooting](docs/oauth-troubleshooting.md)
- [Hướng dẫn UI](docs/ui-guide.md)
- [Spec sản phẩm](docs/superpowers/specs/2026-12-25-gmail-local-first-extension-design.md)
- [Implementation plan](docs/superpowers/plans/2026-12-25-gmail-local-first-extension.md)

## Tác giả

InboxPilot Local do **Sammy Dev** làm, GitHub [@bombomxit](https://github.com/bombomxit). Báo lỗi hoặc góp ý tại [Issues](https://github.com/bombomxit/email-checker/issues), kèm số phiên bản ở cuối cột hộp thư. Không gửi token, email thật hoặc ảnh chụp có thông tin riêng, vì Issues ai cũng xem được.
