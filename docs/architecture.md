# Kiến trúc InboxPilot Local

## Runtime

Extension có một trang là `popup.html` và một MV3 service worker là `background.js`. Mọi màn (danh sách, đọc, soạn, thêm hộp thư, cài đặt) nằm trong popup.

Popup đóng ngay khi mất focus, nên việc nào kéo dài hoặc làm mất focus phải chạy ở service worker: đăng nhập Google, sync và gửi thư. UI gửi yêu cầu qua `askWorker()` (`src/shared/messages.ts`).

| Dữ liệu | Nơi lưu | Lý do |
| --- | --- | --- |
| Tài khoản, thư đã tải, sync state | IndexedDB (Dexie) | UI đọc qua `liveQuery` nên worker ghi là popup tự cập nhật |
| Token, cài đặt thông báo, thư nháp | `chrome.storage.local` | Còn nguyên khi tắt trình duyệt |
| Nền sáng hoặc tối đã chọn | `localStorage` | Đọc được ngay trước lần vẽ đầu tiên nên popup không chớp màu |
| Bản chụp danh sách thư, không có nội dung thư | `chrome.storage.local` | Popup dùng khi IndexedDB đang bị sync giữ, xem mục Mở popup |
| Màn đang mở, tiến trình đăng nhập | `chrome.storage.session` | Mở lại popup trong 5 phút thì về đúng chỗ đang dở |

Hai bảng `labels` và `threads` còn trong schema nhưng không có code nào ghi vào.

## Mở popup

Popup phải lên ngay kể cả khi đang sync. IndexedDB không cho đọc một bảng trong lúc bảng đó đang được ghi, nên không được để khung đầu tiên phụ thuộc hẳn vào nó.

1. Sau mỗi lượt sync và mỗi thao tác thư, worker gọi `saveSnapshot()` để lưu tài khoản và danh sách thư vào `chrome.storage.local`. Bản chụp bỏ nội dung thư.
2. Popup đọc IndexedDB như bình thường. Quá 150 ms chưa có kết quả thì `useMailbox` hiện bản chụp.
3. IndexedDB trả lời xong thì dữ liệu thật thay bản chụp. Mở một thư trong lúc đó vẫn được, vì nội dung tải thẳng từ Gmail.

Bản chụp còn nguyên khi tắt trình duyệt, nên lần mở đầu tiên có thể hiện danh sách của lần dùng trước trong chốc lát rồi mới cập nhật. Chỉ khi chưa sync lần nào, hoặc vừa ngắt kết nối một hộp thư, thì mới chưa có bản chụp. Khi đó popup báo **Đang mở hộp thư** nếu IndexedDB trả lời chậm.

## Luồng thêm tài khoản Google

1. Popup gửi message `connect`. Service worker chạy `runConnect()` và ghi từng bước vào `chrome.storage.session`.
2. `accountService.connectGoogle(email?)` mở cửa sổ Google bằng `chrome.identity.launchWebAuthFlow()`. Lúc này popup đóng.
3. `parseRedirect()` đọc token và kiểm tra quyền Gmail có thật sự được cấp không.
4. Email lấy từ Gmail profile. Trùng email đã có thì dùng lại tài khoản cũ.
5. Token được lưu theo `accountId`, tài khoản được sync lần đầu.
6. Worker gọi `chrome.action.openPopup()` để mở lại popup ở màn kết quả. Chrome chỉ cho mở trên cửa sổ đang focus nên worker thử tối đa 4 lần. Vẫn không được thì hiện thông báo.

## Token

Extension dùng implicit flow nên access token sống khoảng 1 giờ và không có refresh token. Khi token sắp hết hạn hoặc bị Gmail trả 401, `getAccessToken()` xin token mới ngầm bằng `prompt=none` và `login_hint`. Cách này cần phiên Google của tài khoản đó còn đăng nhập trong browser. Nếu không còn, tài khoản chuyển sang `needs_reauth`, UI hiện **Đăng nhập lại** và sync nền bỏ qua tài khoản đó.

Xin token ngầm mất vài giây, nên có hai cách để người dùng không phải chờ:

- Sau mỗi lượt sync nền, `renewExpiringToken()` xin sẵn token mới cho tài khoản còn dưới 5 phút. Trong lúc đó token cũ vẫn được dùng.
- Mỗi tài khoản có khóa xin token riêng (`google-oauth:<accountId>`). Không dùng chung một khóa, vì các hộp sẽ phải chờ nhau và chờ cả cửa sổ đăng nhập đang mở.

## Luồng đồng bộ

`syncAccount()` không tải cả hộp thư. Mỗi lần chạy:

1. Lấy ID của 40 thư mới nhất, ID thư chưa đọc, ID thư có sao, và tổng số thư từng mục.
2. Cập nhật trạng thái đã đọc và gắn sao, xóa khỏi cache những thư không còn trong danh sách.
3. Chỉ tải thư chưa có trong cache. Từ 10 thư trở xuống thì tải cả nội dung để mở là đọc được ngay, nhiều hơn thì chỉ tải phần đầu thư.

Thư mới có phần đầu được `fillContent()` tải bù nội dung sau mỗi lượt sync nền, 10 thư một lượt, thư chưa đọc trước. Hàm này chỉ chạy theo lịch nền. Gọi ở mọi lượt sync thì bấm **Cập nhật** vài lần là gần hết quota.

Giới hạn nằm ở `INBOX_WINDOW` và `UNREAD_WINDOW` trong `src/shared/constants.ts`. Lý do là quota: Gmail cho mỗi user 6.000 đơn vị mỗi phút, tải đủ nội dung một thư tốn 60, chỉ phần đầu tốn 20. Bản đầu tiên tải toàn bộ hộp thư, 50 request song song, và gặp lỗi 403.

Spec ban đầu dự định dùng `historyId`. Bản hiện tại dùng snapshot vì đơn giản hơn và không phải xử lý `historyId` hết hạn.

Mọi tài khoản được kiểm tra trong cùng một lượt, hai tài khoản chạy một lúc. Lỗi của một tài khoản không chặn tài khoản khác. Mỗi tài khoản có một lock (`navigator.locks`) dùng chung giữa popup và service worker.

`chrome.alarms` đặt lịch sync mỗi 30 giây. Lượt chạy nền tiếp theo được bỏ qua nếu lượt trước chưa hoàn tất; trình duyệt có thể trì hoãn alarm. Khi popup yêu cầu sync đủ mọi hộp, `syncNow()` đặt lại alarm lúc bắt đầu, để lượt nền không chạy chồng, và lúc xong, để lượt kế tiếp cách đúng 30 giây. Sync riêng vài hộp thì giữ nguyên lịch, nếu không các hộp còn lại bị kiểm tra trễ.

Thông báo chỉ hiện từ lần sync thứ hai trở đi, để lần kết nối đầu không báo dồn thư cũ.

## Ảnh đại diện

`refreshAvatar()` chạy cuối mỗi lần sync, hỏi Google mỗi giờ một lần và lưu link vào `Account.avatarUrl`. Lỗi thì bỏ qua, không làm hỏng lần sync. Không hỏi ở mỗi lần bấm **Cập nhật**, vì ảnh hiếm khi đổi mà Google trả chậm thì nút phải xoay thêm tới 5 giây.

Link lấy từ endpoint `oauth2/v3/userinfo`. Luồng kết nối và đăng nhập lại xin thêm quyền `userinfo.profile`; Google vẫn có thể không trả ảnh. Tài khoản đã kết nối trước thay đổi tiếp tục gia hạn bằng quyền cũ cho đến khi được kết nối lại. Sau khi kết nối lại, extension bỏ cache avatar cũ và lấy lại ảnh ở lần sync ngay sau đó.

## Số đếm trên tab

Số lấy từ Gmail (`labels.get` và `profile`), không đếm từ cache, vì cache chỉ giữ phần thư mới nhất. Chúng được lưu ở `Account.unreadCount` và `Account.counts`. Khi người dùng thao tác, `applyMailAction()` cộng trừ phần vừa đổi, lần sync sau ghi lại theo Gmail.

Số của tab **Mọi thư** là `messagesTotal` của Gmail profile. Chưa xác nhận số này có tính thư rác và thùng rác hay không, nên có thể lớn hơn số thư hiện trong danh sách.

## Đọc thư cũ và tìm kiếm

Danh sách ghép thư trong cache với thư tải thẳng từ Gmail khi cuộn xuống. Mỗi tài khoản có một mốc thời gian riêng (`Cursor` trong `src/ui/feed.ts`). Khi xem nhiều hộp cùng lúc, chỉ hiện thư mới hơn mốc của mọi hộp, để thư tải sau không chen vào giữa phần đã xem.

Tìm kiếm gửi thẳng câu tìm cho Gmail nên dùng được cú pháp như `from:` và `has:attachment`.

Nội dung thư đã mở được ghi lại vào cache. `mergeCached()` giữ nội dung đó khi một lần sync chỉ có phần đầu thư.

## Luồng thao tác thư

Bấm là màn hình đổi ngay, Gmail làm phía sau:

1. `useMailbox().act()` thêm một `PendingAction`. `useFeed()` phủ thao tác đó lên danh sách, không ghi vào cache.
2. `requestMailAction()` giao việc cho service worker, để đóng popup ngay sau khi bấm không làm mất thao tác.
3. Worker chạy `applyMailAction()` trong khóa của tài khoản, dùng chung với sync. Nếu không, một lượt sync đang dở sẽ ghi trạng thái cũ đè lên. Hàm này gọi Gmail trước, chỉ sửa cache khi Gmail báo thành công.
4. Gmail từ chối thì bỏ lớp phủ, thư hiện lại như cũ và UI báo lỗi.

Hoàn tác và khôi phục từ thùng rác không hiện trước, vì phải chờ thư quay lại cache. Lưu trữ, xóa và đọc hết có nút **Hoàn tác** trong 6 giây. Xóa nghĩa là chuyển vào thùng rác, UI không có xóa vĩnh viễn.

Thư được đánh dấu đã đọc sau khi mở 1 giây, để lướt bằng phím J/K không làm mất trạng thái chưa đọc. Trong tab **Chưa đọc**, thư vừa đọc vẫn giữ chỗ cho tới khi quay lại danh sách.

## Gửi thư

Thư nháp tự lưu khi gõ, mỗi cuộc trò chuyện một nháp và thư mới một nháp. Worker gửi xong mới xóa nháp. Gửi lỗi thì nháp còn nguyên. Chưa hỗ trợ chuyển tiếp và gửi kèm file.

## Bảo mật dữ liệu

- Email, token và tiêu đề không gửi tới server nào ngoài Google.
- HTML của email được lọc rồi hiển thị trong iframe sandbox không cho chạy script. Ảnh từ xa vẫn được tải, nên người gửi có thể biết thư đã được mở.
- Ngắt kết nối một tài khoản sẽ xóa dữ liệu cục bộ và thu hồi quyền đã cấp cho Google Cloud project này. Các browser khác đang dùng cùng project với tài khoản đó cũng phải đăng nhập lại.
