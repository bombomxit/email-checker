# InboxPilot Local

## Mục đích

Chrome/Edge Manifest V3 extension quản lý nhiều tài khoản Gmail theo hướng local-first. Token OAuth và dữ liệu email đã đồng bộ nằm trong browser profile của người dùng. Không có backend runtime.

## Quy tắc làm việc

- Làm việc trong thư mục project hiện tại. Không tự tạo Git repository, branch hoặc worktree.
- Không ghi token, API key, mật khẩu hoặc dữ liệu email thật vào source, log, docs hay commit.
- UI không gọi Gmail API trực tiếp. Luồng đi qua adapter, account service, sync service và repository.
- Tài khoản Google dùng `GoogleGmailAdapter`. Tài khoản demo dùng `MockGmailAdapter`.
- Việc nào kéo dài hoặc mở cửa sổ khác (đăng nhập, gửi thư, sync) phải chạy ở service worker, vì popup đóng ngay khi mất focus.
- Manifest giữ `key` ổn định để extension ID không đổi. Không xóa hoặc tạo lại key nếu chưa hiểu tác động OAuth.
- Với thay đổi OAuth, kiểm tra cả `public/manifest.json`, `src/gmail/google-auth.ts`, `src/gmail/google-gmail-adapter.ts` và bundle `dist/`.
- Tăng version thì sửa `version` trong `public/manifest.json` và dòng phiên bản đầu `README.md`. UI tự đọc từ manifest. Tên tác giả nằm ở `AUTHOR` trong `src/shared/constants.ts`, `description` của manifest, `author` của `package.json` và `README.md`.
- Với thay đổi UI, kiểm tra mọi màn trong popup (danh sách, đọc, soạn, thêm hộp thư, cài đặt) ở cả light và dark. Giữ trạng thái loading, empty, error và disabled rõ ràng.

## Lệnh chuẩn

```bash
bun install
bun run test
bun run lint
bun run build
```

Load extension local bằng `dist/` ở `brave://extensions` hoặc `chrome://extensions`, bật Developer mode và chọn Load unpacked. Sau mỗi build cần bấm Reload trên card InboxPilot Local.

## Bản đồ source

Extension chỉ có một trang là `popup.html`, 800×600. Dashboard và trang cài đặt riêng đã bỏ từ bản 0.3.0, không dựng lại.

- `src/ui/app/App.tsx` — điều hướng giữa các màn, phím tắt, khôi phục chỗ đang dở. `app.css` là visual system.
- `src/ui/components/` — cột hộp thư, danh sách, màn đọc, soạn thư, thêm hộp thư, cài đặt, toast, iframe hiển thị email.
- `src/ui/theme.ts` — chọn nền sáng hoặc tối.
- `src/ui/feed.ts` — thứ tự tab, số đếm, chọn và sắp xếp thư (hàm thuần, có test). `use-feed.ts` tải thư cũ và kết quả tìm kiếm.
- `src/ui/use-mailbox.ts` — tài khoản, cache và thao tác thư cho UI. `use-reorder.ts` kéo thả đổi thứ tự hộp thư.
- `src/gmail/google-auth.ts` — Chrome Identity OAuth, lưu token, gia hạn ngầm và revoke.
- `src/gmail/gmail-http.ts` — gọi Gmail API, phân loại lỗi, retry khi chạm quota.
- `src/gmail/google-gmail-adapter.ts` — chuẩn hóa thư, số đếm và thao tác Gmail. `mime.ts` dựng thư gửi đi.
- `src/gmail/mock-gmail-adapter.ts` — dữ liệu demo deterministic.
- `src/gmail/adapters.ts` — chọn adapter theo tài khoản.
- `src/accounts/` — `account-service.ts` kết nối, đổi tên, đổi thứ tự, ngắt kết nối. `account-order.ts` xếp theo `position`. `connect-flow.ts` giữ tiến trình đăng nhập.
- `src/actions/` — thao tác thư và hoàn tác, trả lời, gửi thư.
- `src/storage/` — Dexie/IndexedDB database và repositories.
- `src/sync/` — snapshot INBOX, sync state, concurrency và backoff.
- `src/background/service-worker.ts` — alarm, sync nền, đăng nhập, gửi thư, badge và notification.
- `src/shared/` — hằng số, type, lock, trạng thái popup (`popup-state.ts`), bản chụp để popup mở ngay (`snapshot.ts`), message tới worker (`messages.ts`), thông báo lỗi tiếng Việt.
- `public/manifest.json` — MV3 permissions, stable extension key và icons.

## Tài liệu chi tiết

- [Kiến trúc và luồng dữ liệu](docs/architecture.md)
- [OAuth và xử lý lỗi](docs/oauth-troubleshooting.md)
- [Thiết kế UI](docs/ui-guide.md)
- [Spec sản phẩm](docs/superpowers/specs/2026-12-25-gmail-local-first-extension-design.md)
- [Implementation plan](docs/superpowers/plans/2026-12-25-gmail-local-first-extension.md)

Claude Code và Gemini CLI phải đọc file này trước khi sửa source. Claude Code đọc thêm `CLAUDE.md`, Gemini CLI đọc thêm `GEMINI.md`. Codex, Cursor và OpenCode dùng trực tiếp file này.
