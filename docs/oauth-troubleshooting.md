# OAuth và xử lý lỗi

## Cấu hình hiện tại

- OAuth client loại Web được cấu hình qua `VITE_GOOGLE_CLIENT_ID` trong `.env`.
- Scope Gmail là `gmail.modify` và `userinfo.email`. Khi kết nối hoặc đăng nhập lại, extension xin thêm `openid` và `userinfo.profile` để lấy ảnh đại diện.
- Extension ID được giữ ổn định bằng `manifest.key`.
- Không ghi giá trị thật của client ID vào docs hoặc commit.

## Cài bản mới

```bash
bun run build
```

Mở `brave://extensions`, tìm `InboxPilot Local`, bấm Reload. Kiểm tra version trên card trước khi thử OAuth. Một popup đang mở từ bundle cũ không tự nhận source mới.

## Flow chính

Bản hiện tại dùng `chrome.identity.launchWebAuthFlow()` với OAuth Web client. Redirect URI phải là `https://<extension-id>.chromiumapp.org/`. Luồng chi tiết và cách gia hạn token nằm ở [Kiến trúc](architecture.md).

## Các lỗi đã gặp

### `redirect_uri_mismatch`

Lỗi này xuất hiện khi Google Cloud chưa có đúng redirect URI của extension hoặc code tự thêm path `/oauth2`. Code hiện tại lấy URI bằng `identity.getRedirectURL()` không truyền path. Web OAuth client mới phải chứa đúng URI gốc đó.

### `Gmail API request failed (403)`

Gmail trả 403 cho nhiều nguyên nhân khác nhau. `classifyError()` đọc `reason` trong response để tách:

- Chạm quota: tự thử lại tối đa 5 lần. Nếu vẫn lỗi, UI báo thử lại sau 1 phút.
- Gmail API chưa bật trong Google Cloud project: bật API rồi thử lại.
- Thiếu quyền Gmail: kết nối lại và tick quyền đọc thư ở màn hình Google.

### Google báo "Access blocked" hoặc "Đã chặn quyền truy cập" (403 `access_denied`)

App trên Google Cloud đang ở chế độ Testing, nên chỉ email có trong danh sách Test users mới đăng nhập được. Đây là cài đặt của Google, không sửa được bằng code.

Thêm tài khoản vào danh sách thử nghiệm:

1. Đăng nhập Google Cloud bằng tài khoản quản lý project OAuth của extension. Trong popup InboxPilot, mở **Thêm hộp thư** và bấm **trang Audience** trong ô hướng dẫn. Cũng có thể vào Google Cloud, chọn đúng project, mở **Google Auth Platform → Audience**.
2. Kiểm tra **Publishing status** là **Testing**. Trong mục **Test users**, bấm **Add users**.
3. Nhập từng địa chỉ Gmail hoặc Google Workspace cần kết nối, nhấn Enter sau mỗi địa chỉ để địa chỉ xuất hiện thành một dòng trong danh sách. Bấm **Save**. Nếu hộp thoại vẫn mở, kiểm tra các địa chỉ đã hiện thành dòng rồi bấm **Save** lại.
4. Chờ hộp thoại đóng và xác nhận các địa chỉ xuất hiện trong bảng **Test users**. Google Cloud hiển thị số người dùng trên tổng giới hạn 100.
5. Quay lại popup InboxPilot, chọn **Thêm hộp thư → Chọn tài khoản Google**, rồi chọn đúng tài khoản vừa thêm. Với ứng dụng đang thử nghiệm, Google có thể hiện màn hình **Google chưa xác minh ứng dụng này**. Đọc thông báo, chọn **Tiếp tục** và đồng ý quyền Gmail khi muốn kết nối.
6. Kiểm tra popup báo **Hộp thư đã sẵn sàng**, địa chỉ xuất hiện trong danh sách và thư được tải. Đóng cửa sổ lỗi cũ rồi mở lại luồng đăng nhập nếu cần thử lại.

Ngày 26/12/2026 đã xác nhận danh sách có đủ bốn tài khoản trong ảnh của bố Toàn. Hai tài khoản đã xuất hiện trong popup, trong đó tài khoản Workspace hiển thị số thư chưa đọc. Sau đó cả bốn tài khoản đều đã kết nối được.

Mail công ty vẫn bị chặn sau bước này thì quản trị viên Google Workspace của công ty phải cho phép app.

Hai điều cần biết khi chọn cách dùng lâu dài:

- Extension dùng access token và thử xin token mới ngầm khi token hết hạn. Nếu Google yêu cầu tương tác, popup hiện **Đăng nhập lại**. Bản này không lưu refresh token, vì vậy không suy ra lịch đăng nhập lại cố định từ hạn của refresh token trong chế độ Testing.
- Chuyển sang production mà chưa xác minh thì Google hiện màn hình cảnh báo và giới hạn tổng cộng 100 người dùng mới, con số này không đặt lại được. Nếu project dùng chung với app khác thì nên tạo project riêng cho InboxPilot trước. Chưa thử cách này với scope `gmail.modify`.

### Popup đóng khi bấm đăng nhập

Đây là hành vi bình thường của Chrome: cửa sổ Google lấy focus thì popup đóng. Đăng nhập chạy trong service worker và popup tự mở lại khi xong. Nếu popup không tự mở, bấm icon InboxPilot để xem kết quả.

### "Đang có cửa sổ Google mở"

Hoàn tất hoặc đóng cửa sổ Google đang mở rồi bấm lại.

### "Hết phiên đăng nhập" ở một tài khoản

Google không cho gia hạn token ngầm, thường vì tài khoản đó đã đăng xuất khỏi browser. Bấm **Đăng nhập lại** ngay dưới tài khoản.

### Đổi ảnh bên Google mà chưa thấy

Extension hỏi lại ảnh mỗi giờ một lần, nên ảnh mới tự hiện trong vòng một giờ. Nếu quá một giờ vẫn là ảnh cũ thì Google chưa trả link ảnh mới.

### Avatar hiển thị chữ cái

Hộp thư kết nối từ bản cũ có thể thiếu quyền ảnh. Khi đó **Cài đặt** hiện nút **Cấp quyền ảnh** ngay ở hộp đó. Bấm vào, chọn đúng tài khoản và đồng ý quyền hồ sơ. Không thấy nút nghĩa là đã đủ quyền. Sau khi kết nối, extension sync và thử tải lại ảnh. Google hoặc quản trị viên Workspace vẫn có thể không cung cấp ảnh; khi đó tem hiển thị chữ cái.

### Bấm vào phải chờ vài giây

Bản 0.3.2 trở về trước bị khi token hết hạn, khoảng mỗi giờ một lần hoặc sau khi mở lại máy: các hộp xếp hàng xin token và thao tác nào cũng phải chờ. Từ 0.3.3 đã sửa, cách làm nằm ở mục Token và Luồng thao tác thư trong [Kiến trúc](architecture.md).

Các tab **Có sao**, **Đã gửi**, **Mọi thư**, **Thùng rác**, thư cũ và tìm kiếm vẫn phải tải thẳng từ Gmail nên chờ 1 đến vài giây là bình thường.

### Bấm icon mà popup không lên hoặc trắng

Từ 0.3.9, popup không còn chờ sync: danh sách hiện từ bản chụp trong `chrome.storage.local` khi IndexedDB đang bận. Cách làm nằm ở mục Mở popup trong [Kiến trúc](architecture.md).

- Cửa sổ hiện ra với dòng **Đang mở hộp thư**: chưa có bản chụp vì chưa sync lần nào hoặc vừa ngắt kết nối một hộp thư, chờ lượt sync kế tiếp.
- Không có cửa sổ nào hiện ra: code của extension chưa được chạy, trình duyệt đang chậm. Bấm thử icon của extension khác. Cũng chậm thì xem **Activity Monitor → Memory**: swap cao thì đóng bớt ứng dụng hoặc khởi động lại máy.

### Không thấy UI hoặc icon mới

Kiểm tra version ở cuối cột hộp thư hoặc trên card, bấm Reload, đóng popup cũ rồi mở popup mới. Icon trên toolbar vẫn là bản cũ thì xóa extension rồi Load unpacked lại từ `dist/`. Cách này xóa tài khoản và thư nháp đã lưu trong extension, phải đăng nhập lại.

## Đã kiểm tra tới đâu

Tính đến 29/12/2026, bản 1.0.1 đã chạy trong Chromium với server Google giả lập: kết nối, gia hạn ngầm, đăng nhập lại, sync nền, đọc, tìm kiếm, trả lời, gửi, tải file đính kèm, thao tác thư, đổi thứ tự hộp thư và xóa dữ liệu.

Ngày 26/12/2026 đã xác nhận đăng nhập và đồng bộ ban đầu với bốn tài khoản thật, gồm Gmail cá nhân và Google Workspace. Ngày 28/12/2026 đã thấy ảnh đại diện hiện đúng trên bốn tài khoản đó. Chưa kiểm tra gửi thư, tải file đính kèm và tốc độ phản hồi trên Gmail thật.
