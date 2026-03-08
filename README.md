# Antigravity Sync

Antigravity Sync là một extension dành cho trình soạn thảo code **Antigravity** (được phát triển dựa trên nền tảng VS Code). Extension này cho phép bạn đồng bộ hóa cài đặt (settings), phím tắt (keybindings) và danh sách các extension đã cài đặt lên một Gist ẩn (private Gist) trên GitHub. Nhờ đó, bạn có thể dễ dàng sao lưu và khôi phục môi trường làm việc của mình trên nhiều thiết bị khác nhau một cách an toàn và liền mạch.

## Tính năng nổi bật

- **Đồng bộ hóa toàn diện:** Hỗ trợ đồng bộ `settings.json`, `keybindings.json` và danh sách các extensions đang được cài đặt trong Antigravity.
- **Sử dụng GitHub Gist (Private):** Bảo vệ dữ liệu cấu hình của bạn bằng cách lưu trữ trong một Private Gist trên GitHub.
- **Tự động tải lên (Auto Upload):** Theo dõi sự thay đổi của các file cấu hình và tự động tải lên Gist (có tính năng debounce 5 giây).
- **Đăng nhập bằng GitHub:** Sử dụng trình xác thực an toàn tích hợp sẵn của Antigravity để xác thực tài khoản GitHub.

## Yêu cầu (Requirements)

- Cài đặt Antigravity (dựa trên VS Code engine phiên bản `1.85.0` trở lên).
- Có tài khoản GitHub.

## Hướng dẫn sử dụng

1. Mở Command Palette trên Antigravity bằng cách nhấn `Ctrl+Shift+P` (hoặc `Cmd+Shift+P` trên macOS).
2. Chạy lệnh: **`Antigravity Sync: Login with GitHub`** để kết nối extension với tài khoản GitHub của bạn. Trình soạn thảo sẽ yêu cầu bạn cấp quyền truy cập.
3. Chạy lệnh: **`Antigravity Sync: Upload`** nếu bạn muốn tải cấu hình từ thiết bị hiện tại lên GitHub Gist. Dữ liệu sẽ được lưu trong một Private Gist mới (nếu bạn chưa cấu hình Gist ID) hoặc cập nhật vào Gist mà bạn đã thiết lập sẵn.
4. Trên một máy tính khác, hoặc khi bạn cần khôi phục sau khi cài lại máy, hãy đăng nhập GitHub qua lệnh Login và chạy **`Antigravity Sync: Download`** để tải toàn bộ cài đặt về máy.

## Các lệnh hỗ trợ (Commands)

Extension cung cấp các lệnh (commands) sau trong Command Palette:

- **`Antigravity Sync: Login with GitHub`**: Đăng nhập vào GitHub để xác thực (yêu cầu quyền ghi Gist).
- **`Antigravity Sync: Logout`**: Đăng xuất tài khoản GitHub.
- **`Antigravity Sync: Upload`**: Ghi lại cài đặt hiện tại của bạn (settings, keybindings, extensions) và tải lên GitHub Gist.
- **`Antigravity Sync: Download`**: Lấy cấu hình từ GitHub Gist đã lưu và áp dụng cho trình soạn thảo Antigravity hiện tại.

## Cài đặt mở rộng (Extension Settings)

Bạn có thể thay đổi cách thức hoạt động của extension thông qua Settings (`Ctrl+,` hoặc `Cmd+,`) của Antigravity.

- `antigravitySync.gistId`: ID của GitHub Gist được dùng để đồng bộ. Nếu bạn để trống, extension sẽ tự động tạo một Gist mới vào lần upload đầu tiên, sau đó tự cập nhật giá trị ID này vào cài đặt.
- `antigravitySync.autoUpload`: Kích hoạt chế độ tự động đồng bộ (`true` / `false`). Khi bạn chỉnh sửa file cấu hình của Antigravity, extension sẽ chờ 5 giây rồi tự động tải lên Gist. Mặc định là `false`.

---

**Được phát triển bởi LofA và AI.**
