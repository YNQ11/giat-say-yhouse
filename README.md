# GIẶT SẤY Y.HOUSE – App quản lý tiệm giặt (bản demo)

- **App thành viên (cho khách):** `index.html` – đăng ký, mã QR thành viên, theo dõi đơn, ưu đãi tích lũy.
- **App quầy (cho nhân viên):** `quay.html` – nhận đồ (thành viên / khách vãng lai), cân & thanh toán, in phiếu thu, giao đồ, ghi nợ, quản lý khách, bảng giá, cài đặt.

Dữ liệu lưu ở Google Sheet "GIẶT SẤY Y.HOUSE – Dữ liệu app"; backend là Google Apps Script (`Code.gs`).
Địa chỉ backend nằm trong `config.js`.

## Quy trình
1. Khách đến gửi đồ → nhân viên quét QR (hoặc tìm tên + 3 số cuối SĐT, hoặc chọn khách vãng lai) → cân sơ, báo giá tạm → **Tạo đơn** → ghi `số đơn – tên` lên băng keo giấy dán túi đồ.
2. Giặt xong → mở đơn ở mục **Đơn hàng** → nhập số kg thực tế → **Thanh toán & in phiếu thu** → hệ thống tính ưu đãi, gửi email báo khách.
3. Khách đến lấy → **Khách đã nhận đồ**. Nếu khách lấy đồ mà chưa trả tiền → **ghi nợ**; khi trả → **Khách đã trả nợ**.

PIN app quầy mặc định: `1234` (đổi trong Cài đặt).
