# Hướng dẫn UI InboxPilot

## Mục đích chính

Người dùng mở popup để kiểm tra thư chưa đọc của mọi hộp. Vì vậy tab **Chưa đọc** đứng đầu và là tab mặc định, **Hộp thư đến** đứng thứ hai, mọi tab đều có số đếm. Làm được hết trong popup, không có màn hình lớn.

## Ý tưởng

Mỗi hộp thư là một con tem chân dung: ảnh Google của tài khoản trong khung màu riêng, số chưa đọc nằm ở góc tem. Tem và dấu bưu điện là điểm nhấn duy nhất, phần còn lại giữ yên để đọc thư.

## Màu

Token nằm ở đầu `src/ui/app/app.css`, mỗi màu khai báo cả hai bản bằng `light-dark(<sáng>, <tối>)`. Không dùng `@media (prefers-color-scheme)`, vì khối đó không biết người dùng đã bấm nút.

Mặc định theo hệ điều hành. Công tắc sáng/tối ở cuối cột trái đặt `data-theme` trên thẻ `html` và nhớ lựa chọn (`src/ui/theme.ts`). Chọn lại đúng nền của hệ điều hành thì quay về chế độ tự theo.

- Đỏ chỉ có nghĩa "chưa đọc", "đang chọn tab" hoặc "cần chú ý". Không dùng để trang trí, và không có trong bảng màu tem.
- Mực xanh đen dùng cho chữ và nút chính.
- Màu hộp thư lấy từ `ACCOUNT_COLORS`, đều đủ tương phản với chữ trắng.
- Viền giao diện dùng `--edge`. `--stamp-edge` chỉ dành cho mép tem, vì ở dark mode nó gần như trắng.
- Email HTML luôn hiển thị trên nền trắng, kể cả dark mode.

Chữ dùng Be Vietnam Pro, đóng gói sẵn trong extension. Chrome chèn `font-size: 75%` vào `body` của trang extension, nên font phải đặt tại `body`, đặt ở `:root` sẽ bị đè.

## Avatar và email

- `AccountStamp` dùng ảnh Google của chính tài khoản. Không có ảnh hoặc ảnh hỏng thì in chữ cái đầu của tên hộp thư.
- Đầu thư hiển thị tem hộp thư nhận riêng và thời gian nhận dưới thông tin người gửi.
- `SenderAvatar` là vòng tròn chữ cái đầu của người gửi, màu cố định theo địa chỉ. Gmail API không trả ảnh người gửi. Muốn có ảnh thật phải xin thêm quyền Danh bạ và bắt mọi tài khoản đăng nhập lại.
- Rê chuột vào dòng thư thì avatar nhường chỗ cho ô chọn. Khi đang chọn thư, mọi dòng đều hiện ô chọn.
- Email của hộp thư luôn hiện đủ ở cột trái, dài thì xuống dòng ngay trước `@`. Không cắt bằng dấu ba chấm.
- Nút **Cấp quyền ảnh** trong Cài đặt chỉ hiện ở hộp thư thiếu quyền đó. Quyền nào đủ rồi thì không hiện nút.
- `CopyEmail` báo "Đã copy" ngay tại nút, không dùng toast, để khỏi che mất nút Hoàn tác.

## Khung popup

800×600 là kích thước lớn nhất Chrome cho phép. Cột trái 212px là hộp thư, phần còn lại đổi theo màn đang mở. Danh sách luôn nằm trong DOM và chỉ ẩn đi, để quay lại đúng vị trí cuộn.

- Cột trái: ô tem trống **Thêm hộp thư** nằm ngay sau hộp thư cuối cùng, vì nó thêm vào chính danh sách đó. Chữ có hai dòng như các hộp thư để cả cột thẳng hàng. Cuối cột có **Cài đặt**, công tắc sáng/tối và một dòng nhỏ ở giữa ghi tên tác giả, phiên bản. Tên tác giả có màu riêng là `--author`, không dùng màu này cho thứ khác. Tên app không ghi ở cột trái, chỉ có trong mục **Giới thiệu** cuối màn Cài đặt.
- Kéo hộp thư ở cột trái để đổi thứ tự (`use-reorder.ts`), hoặc chọn hộp rồi bấm Alt cùng mũi tên. **Tất cả** luôn ở đầu, hộp mới thêm nằm cuối. Nhích dưới 5px vẫn là bấm, Esc lúc đang kéo chỉ hủy kéo. Thứ tự này dùng chung cho Cài đặt và ô chọn người gửi.
- Màn **Thêm hộp thư** luôn hiện hướng dẫn Test users: trước khi chọn tài khoản, trong lúc cửa sổ Google đang mở và sau khi cửa sổ đóng. Không gập lại, vì popup không biết Google đang hiện trang chặn.
- Bấm chuột vào nút ở cột trái thì nhả focus ngay. Giữ focus thì lần gõ phím sau Chrome vẽ viền quanh nút đó. Đi bằng phím Tab vẫn có viền.

- Hàng tab có 6 mục nên số từ 1.000 viết gọn (`3,9k`), rê chuột thấy số đủ. Riêng số chưa đọc ghi đủ tới 9.999. Thêm tab hoặc đổi tên dài hơn phải kiểm tra lại với số lớn.
- **Đọc hết** áp dụng cho hộp đang chọn, hỏi lại ngay tại chỗ, có hoàn tác, và tắt khi không còn thư chưa đọc.
- Khung đọc phải giữ `scrollbar-gutter: stable`. Email rộng được thu nhỏ theo bề ngang đo lúc tải, thanh cuộn hiện ra sau đó sẽ làm email tràn ngang.
- Phím tắt xử lý ở `App.tsx`, bảng hướng dẫn ở `SHORTCUTS` trong `SettingsView.tsx`. Đổi một bên phải đổi bên kia.
- `MessageRow` dùng `memo`, nên callback truyền vào phải bọc bằng `useLatest`.

## Trạng thái

Nút cập nhật hiện số giây tới lượt kiểm tra nền kế tiếp, đọc từ lịch thật của `chrome.alarms`. Icon xoay khi đang kiểm tra, kể cả lượt nền. Bấm nút thì kiểm tra mọi hộp thư, dù đang xem hộp nào. Trong lúc đó số để trống, xong mới đếm lại từ 30. Không hiện số khi chỉ có hộp demo hoặc hộp cần đăng nhập lại, vì lịch nền bỏ qua các hộp đó.

Bấm sao, đã đọc, lưu trữ hoặc xóa thì màn hình đổi ngay, không chờ Gmail. Gmail từ chối thì thư trở lại như cũ kèm thông báo lỗi.

Khung đầu tiên của popup không được chờ mạng hoặc chờ sync. Mỗi màn phải có đủ loading, empty, error và disabled, viết bằng chữ và chỉ rõ bước tiếp theo. Lỗi của một hộp thư hiện ngay dưới hộp đó.

## Icon extension

PNG 16/48/128px trong `public/icons/`: tem đỏ có răng cưa, phong bì trắng. Bản 16px vẽ riêng cho rõ nét trên toolbar sáng và tối.
