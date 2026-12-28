# Gmail Multi-Account Local-First Extension — Design Spec

## 1. Mục tiêu

Xây một Chrome/Edge extension miễn phí, local-first, quản lý nhiều tài khoản Gmail cá nhân và Google Workspace trong một giao diện thống nhất. Bản đầu chạy được không cần domain hoặc backend. Dữ liệu email đã đồng bộ và token OAuth chỉ nằm trên máy người dùng.

Mục tiêu sử dụng thực tế là khoảng 10 tài khoản, có thể mở rộng đến 20–100 tài khoản mà không làm hỏng trải nghiệm hoặc vượt quota do đồng bộ thiếu kiểm soát.

## 2. Phạm vi bản đầu

### Có

- Thêm, xóa, tạm dừng và sắp xếp nhiều tài khoản Gmail.
- OAuth Gmail với quyền đọc và thay đổi thư theo lựa chọn của người dùng.
- Inbox hợp nhất và inbox theo từng tài khoản.
- Đọc thread và nội dung HTML/text của email.
- Tìm kiếm, lọc theo tài khoản, người gửi, nhãn, trạng thái đọc và thời gian.
- Đánh dấu đã đọc/chưa đọc, archive, trash, star, unstar, add/remove label, mute.
- Thao tác hàng loạt.
- Mở thư gốc trong Gmail.
- Đồng bộ nền bằng polling, delta sync và `historyId` khi có thể.
- Desktop notification, âm thanh theo tài khoản, quiet hours và gom nhóm thông báo.
- Dashboard đầy đủ trong một tab extension, popup cho thao tác nhanh.
- Export/import cấu hình cục bộ và nút xóa toàn bộ token/cache.

### Chưa có trong bản đầu

- Backend lưu email hoặc token.
- Đồng bộ giữa nhiều máy.
- Gmail push realtime qua Google Pub/Sub.
- Outlook/Yahoo.
- AI tóm tắt hoặc tự động gửi email.
- Thanh toán, tài khoản người dùng riêng hoặc hệ thống license.

## 3. Ràng buộc kỹ thuật

- Gmail push realtime chuẩn cần backend nhận Pub/Sub. Khi chưa có backend, extension dùng polling nền và đồng bộ ngay khi popup/dashboard mở.
- Gmail API có quota theo project và user. Sync phải giới hạn concurrency, dùng exponential backoff, retry có giới hạn và ưu tiên delta sync.
- Scope Gmail full access có mức nhạy cảm cao. Onboarding phải giải thích quyền, chỉ xin scope cần thiết và có luồng revoke/xóa token rõ ràng.
- Extension Manifest V3 dùng service worker. Không giả định service worker chạy liên tục. Job sync phải idempotent và khôi phục được sau khi worker bị dừng.
- Không dùng nội dung email làm dữ liệu telemetry. Log cục bộ chỉ ghi metadata cần cho debug.

## 4. Kiến trúc được chọn

### 4.1. Một codebase extension-first

- React + TypeScript cho UI.
- MV3 service worker cho OAuth callback, scheduler, Gmail API client và notification.
- IndexedDB làm cache thư, thread, labels, sync cursor và lịch sử thao tác.
- `chrome.storage.local` cho settings không lớn, account registry và trạng thái UI.
- Popup là surface thao tác nhanh.
- Dashboard là route đầy đủ mở trong tab extension, dùng chung component và state với popup.
- `localhost` chỉ là môi trường phát triển và preview, không phải dependency runtime.

### 4.2. Ranh giới module

- `gmail-client` — gọi Gmail API, chuẩn hóa response, xử lý pagination và lỗi.
- `account-registry` — metadata tài khoản, token reference, trạng thái kết nối, màu và thứ tự.
- `sync-engine` — scheduler, delta sync, backoff, quota guard và cursor.
- `mail-store` — IndexedDB repository cho thread/message/label.
- `mail-actions` — command cho read/unread/archive/trash/star/label/mute và bulk action.
- `notification-engine` — phát hiện thư mới, grouping, sound, desktop notification và quiet hours.
- `search-index` — index metadata cục bộ và fallback Gmail search query.
- `ui-shell` — layout, command palette, keyboard shortcuts, responsive states.
- `future-sync-provider` — interface rỗng cho backend notification/sync sau này, chưa triển khai network.

Mỗi module giao tiếp qua interface typed. UI không gọi Gmail API trực tiếp.

## 5. Luồng dữ liệu

1. Người dùng chọn Add account.
2. Extension mở OAuth flow và nhận authorization code/token qua callback được Google hỗ trợ cho extension.
3. Account registry lưu metadata tài khoản và token trong vùng storage được bảo vệ của extension.
4. Sync engine tạo job theo account, ưu tiên delta từ `historyId`, sau đó cập nhật IndexedDB.
5. UI subscribe vào store cục bộ và render ngay dữ liệu đã cache.
6. Notification engine phát hiện message mới sau mỗi lần sync thành công.
7. Khi người dùng thao tác, mail-actions gọi Gmail API, cập nhật cache lạc quan có kiểm soát, rồi reconcile bằng response thật.
8. Khi token hết hạn hoặc bị revoke, account chuyển sang trạng thái cần re-auth mà không làm hỏng các account khác.

## 6. UI/UX

### Popup

- Header có trạng thái sync tổng thể, nút refresh, settings và mở dashboard.
- Danh sách account dạng row compact, avatar/màu riêng, unread count, trạng thái lỗi và quick actions.
- Nút compose/open Gmail giữ ở vị trí dễ thấy.
- Một thao tác click vào account mở inbox riêng, click unread count mở filtered view.

### Dashboard

- Sidebar gồm All inboxes, từng account, Starred, Snoozed nếu được hỗ trợ, Drafts, labels và Settings.
- Toolbar có search, filter chips, select all, bulk actions và trạng thái sync.
- Danh sách thread tối ưu mật độ, hiển thị account badge, sender, subject, preview, thời gian và unread state.
- Thread view có action bar cố định, nội dung HTML được sanitize, attachment metadata và link mở Gmail.
- Command palette và keyboard shortcuts cho các thao tác đọc, archive, star, label và chuyển account.
- Responsive layout cho popup nhỏ và tab rộng.
- Mọi trạng thái loading, empty, offline, quota, auth error và partial sync đều có thông báo rõ ràng.

### Pattern tham khảo

- Checker Plus cung cấp account switcher nhanh, quick actions, sound và notification controls.
- Gmail Notifier nhấn mạnh unread count và thao tác mở inbox nhanh.
- Mimestream và Shortwave cho thấy giá trị của unified inbox, keyboard-first workflow, search/filter rõ và thread view sạch.
- Thiết kế mới giữ tốc độ thao tác của extension nhưng giảm sự dày đặc của popup bằng dashboard đầy đủ, account color coding và trạng thái sync minh bạch.

## 7. Bảo mật và riêng tư

- Không gửi email, token, subject hoặc sender lên server trong bản đầu.
- Sanitize HTML email trước khi render và chặn script/remote executable content.
- Không render ảnh hoặc nội dung remote theo cách bypass CSP của extension.
- Hỗ trợ revoke account, xóa token, xóa cache theo account và xóa toàn bộ local data.
- Không ghi access token/refresh token vào console hoặc error telemetry.
- Cảnh báo người dùng rằng máy/browser profile có quyền truy cập toàn bộ dữ liệu đã cấp cho extension.

## 8. Xử lý lỗi và giới hạn

- Mỗi account có state độc lập: `connected`, `syncing`, `needs_reauth`, `quota_limited`, `offline`, `error`.
- Lỗi một account không chặn sync hoặc thao tác của account khác.
- Retry dùng exponential backoff có jitter, tối đa số lần cố định trước khi chuyển sang trạng thái cần người dùng xử lý.
- Bulk action hiển thị số thành công, thất bại và retry được.
- Nếu local cache đầy hoặc IndexedDB lỗi, giữ account registry và cho phép rebuild cache từ Gmail.
- Không tự xóa thư vĩnh viễn trong bản đầu. Trash/empty trash phải có xác nhận riêng trong UI.

## 9. Kiểm thử và tiêu chí chấp nhận

- Unit test cho Gmail response normalization, cursor handling, backoff, bulk action aggregation và HTML sanitizer.
- Integration test cho account isolation, token expiry, interrupted sync, duplicate notification và rebuild cache.
- UI test cho add account, unified inbox, thread view, bulk mark read, archive, label và re-auth.
- Kiểm thử tải với 10, 20 và 100 account giả lập, đo số request, memory, IndexedDB size và thời gian render.
- Acceptance criteria bản đầu:
  - Thêm được Gmail cá nhân và Workspace.
  - Đồng bộ và hiển thị inbox của 10 account mà không treo popup/dashboard.
  - Mark read/unread, archive, trash, star và label phản ánh đúng ở Gmail sau khi reconcile.
  - Một account lỗi không làm mất dữ liệu hoặc notification của account khác.
  - Reload/restart browser không mất account registry hoặc cache hợp lệ.
  - Không có network request tới domain riêng của sản phẩm ngoài Google OAuth/Gmail API.

## 10. Đường mở rộng backend sau này

Định nghĩa `SyncProvider`, `NotificationGateway` và `DeviceSyncAdapter` ngay ở mức interface. Bản đầu dùng implementation local. Khi cần realtime hoặc nhiều thiết bị, có thể thêm backend chỉ giữ cursor/notification metadata hoặc mã hóa đầu cuối, không buộc thay đổi UI và command model.

## 11. Quyết định cần xác nhận trước implementation

- Chấp nhận quyền Gmail read/write rộng để hỗ trợ full chức năng.
- Chấp nhận polling ở bản local-first và realtime gần tức thì chỉ có sau khi thêm backend.
- Bản đầu chỉ hỗ trợ Gmail cá nhân và Google Workspace.
- Extension-first là sản phẩm chính, dashboard trong tab extension là web surface chính.
