# Hướng dẫn UI InboxPilot

## Mục đích chính

Người dùng mở popup để kiểm tra thư chưa đọc của mọi hộp. Vì vậy tab **Chưa đọc** đứng đầu và là tab mặc định, **Hộp thư đến** đứng thứ hai, mọi tab đều có số đếm. Làm được hết trong popup, không có màn hình lớn.

## Ý tưởng

Mỗi hộp thư là một con tem chân dung: ảnh Google của tài khoản trong khung màu riêng, số chưa đọc nằm ở góc tem. Tem và dấu bưu điện là điểm nhấn duy nhất, phần còn lại giữ yên để đọc thư.

## Màu

Token nằm ở đầu `src/ui/app/app.css`, có bộ light và dark theo hệ điều hành.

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
- `CopyEmail` báo "Đã copy" ngay tại nút, không dùng toast, để khỏi che mất nút Hoàn tác.

## Khung popup

800×600 là kích thước lớn nhất Chrome cho phép. Cột trái 212px là hộp thư, phần còn lại đổi theo màn đang mở. Danh sách luôn nằm trong DOM và chỉ ẩn đi, để quay lại đúng vị trí cuộn.

- Hàng tab có 6 mục nên số từ 1.000 viết gọn (`3,9k`), rê chuột thấy số đủ. Riêng số chưa đọc ghi đủ tới 9.999. Thêm tab hoặc đổi tên dài hơn phải kiểm tra lại với số lớn.
- **Đọc hết** áp dụng cho hộp đang chọn, hỏi lại ngay tại chỗ, có hoàn tác, và tắt khi không còn thư chưa đọc.
- Khung đọc phải giữ `scrollbar-gutter: stable`. Email rộng được thu nhỏ theo bề ngang đo lúc tải, thanh cuộn hiện ra sau đó sẽ làm email tràn ngang.
- Phím tắt xử lý ở `App.tsx`, bảng hướng dẫn ở `SHORTCUTS` trong `SettingsView.tsx`. Đổi một bên phải đổi bên kia.
- `MessageRow` dùng `memo`, nên callback truyền vào phải bọc bằng `useLatest`.

## Trạng thái

Bấm sao, đã đọc, lưu trữ hoặc xóa thì màn hình đổi ngay, không chờ Gmail. Gmail từ chối thì thư trở lại như cũ kèm thông báo lỗi.

Mỗi màn phải có đủ loading, empty, error và disabled, viết bằng chữ và chỉ rõ bước tiếp theo. Lỗi của một hộp thư hiện ngay dưới hộp đó.

## Icon extension

PNG 16/48/128px trong `public/icons/`: tem đỏ có răng cưa, phong bì trắng. Bản 16px vẽ riêng cho rõ nét trên toolbar sáng và tối.
