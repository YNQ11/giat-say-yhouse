# BÀN GIAO – App quản lý tiệm GIẶT SẤY Y.HOUSE (Yhouse Wash & Juice)

Cập nhật: 14/12/2026 · Trạng thái: **bản demo đang chạy thật**

## 1. Đường link & tài khoản

| Thứ | Ở đâu |
|---|---|
| App quầy (nhân viên) | https://ynq11.github.io/giat-say-yhouse/quay.html · PIN mặc định `1234` |
| App thành viên (khách) | https://ynq11.github.io/giat-say-yhouse/ |
| Mã nguồn | GitHub repo `YNQ11/giat-say-yhouse` (public, nhánh `main`, GitHub Pages từ thư mục gốc) |
| Dữ liệu | Google Sheet "GIẶT SẤY Y.HOUSE – Dữ liệu app" (Drive của ynhatquang37@gmail.com) |
| Backend | Apps Script gắn với Sheet trên, dự án "GIAT SAY Y.HOUSE - API" (mở từ Sheet: Tiện ích → Apps Script) |
| URL API (Web App) | `https://script.google.com/macros/s/AKfycbxV34sDORQLu5qAcOsuW67NgM0GgB1BSx-HlGj4ghrpVdjOG0Qce9i-w3WDKNYbz2gRSA/exec` (Thực thi: Tôi · Truy cập: Bất kỳ ai) – đang ở **Phiên bản 2** |

Thông tin tiệm (trên túi): Zalo/ĐT 0339 486 331 · 4 Bàu Bàng, Phường Tân Bình, TP.HCM – **chưa điền vào Cài đặt** (chờ chủ tiệm đồng ý).

## 2. Cấu trúc file (repo)

| File | Vai trò |
|---|---|
| `index.html` + `khach.js` | App thành viên: đăng ký/đăng nhập (SĐT + mật khẩu), thẻ QR `YHOUSE:<maKH>`, tích lũy ưu đãi, đơn đang ở tiệm, lịch sử, bảng giá, đổi thông tin/mật khẩu |
| `quay.html` + `quay.js` | App quầy: Nhận đồ · Đơn hàng · Khách (Thành viên / Vãng lai) · Doanh thu · Bảng giá · Cài đặt |
| `common.js` | Hàm dùng chung: `api()`, định dạng tiền, toast, bottom sheet, nút xác nhận 2 lần |
| `config.js` | `window.API_URL` = URL Web App |
| `style.css` | Giao diện chung, màu chủ đạo `#3d9596` (lấy từ logo), CSS in phiếu thu |
| `Code.gs` | **Bản sao** code Apps Script (bản chạy thật nằm trong Apps Script) |
| `logo.png`, `logo-white.png`, `logo-icon*.png`, `logo-badge.png` | Logo cắt từ thiết kế túi (nền trong suốt) |

Thư viện CDN: `html5-qrcode@2.3.8` (quét QR, app quầy), `qrcodejs@1.0.0` (tạo QR, app khách), font Be Vietnam Pro, ảnh VietQR từ `img.vietqr.io`.

## 3. Dữ liệu (4 trang trong Sheet, mọi ô định dạng văn bản)

- **CaiDat** `key | value | moTa`: tenTiem, diaChi, sdtTiem, pinNhanVien, soLanTichLuy (5), loaiUuDai (`kg`/`phantram`), giaTriUuDai (2), kgToiThieu (0), maDonTiepTheo, maKHTiepTheo, khoGiay (80/58), nganHang, soTaiKhoan, chuTaiKhoan, loiCamOn
- **BangGia** `id | ten | gia | donVi | dangBan | thuTu` – hiện có `DV1 Giặt sấy quần áo 13000/kg`
- **ThanhVien** `maKH (YH0001…) | hoTen | sdt | email | matKhauHash | salt | token | ngayDangKy | soLanTichLuy | soLanDaDoi | ghiChu`
- **DonHang** `maDon (số chạy liên tục) | taoLuc | loaiKhach (thanhvien/vanglai) | maKH | tenKhach | sdt | email | dichVuDuKien | kgUocTinh | tamTinh | ghiChu | trangThai (dang_giat/cho_lay/da_nhan/da_huy) | chiTiet (JSON các dòng) | tamTinhCuoi | uuDai | giamGia | thanhTien | thanhToanLuc | nhanDoLuc | no ('1' = nợ) | traNoLuc | emailDaGui | tichLuy (cong/doi) | henLay`

Dữ liệu thử còn lại: thành viên "Khách Thử Demo" (YH0001, SĐT 0900000123, email chủ tiệm) và các đơn #1–#3. Khi dùng thật: xóa các dòng này + đặt "Số đơn kế tiếp" = 1 trong Cài đặt.

## 4. API (doPost, body JSON dạng text/plain: `{action, ...}`)

- Công khai: `public_info`
- Khách (cần `token`): `kh_dangky`, `kh_dangnhap`, `kh_thongtin`, `kh_capnhat`, `kh_doimatkhau`
- Nhân viên (cần `pin`, sai 20 lần khóa 10 phút): `nv_dangnhap`, `nv_tongquan`, `nv_timkhach` (tên / SĐT / "tên + 3 số cuối" / `YHOUSE:YH0001`), `nv_dsthanhvien`, `nv_taothanhvien` (mật khẩu mặc định = 6 số cuối SĐT, tự gắn đơn vãng lai cũ cùng SĐT), `nv_suathanhvien` (có đặt lại mật khẩu), `nv_khach`, `nv_vanglai`, `nv_taodon` (`henLay`, `ghiChu`), `nv_donhang` (800 đơn mới nhất), `nv_xemdon`, `nv_thanhtoan` (tính tiền + ưu đãi + gửi email lần đầu), `nv_guilaiemail`, `nv_nhando` (`no:true` = giao đồ + ghi nợ), `nv_no`, `nv_huydon` (chỉ đơn đang giặt), `nv_luubanggia`, `nv_luucaidat`

## 5. Quy trình nghiệp vụ đã chốt với chủ tiệm

1. **Nhận đồ (thành viên)**: quét QR thành viên (hoặc tìm tên + 3 số cuối) → chọn **dự kiến giờ khách lấy** (nút nhanh) + ghi chú → Tạo đơn → ghi `số đơn – tên` lên **băng keo giấy** (tiệm không có máy in tem). *Không* chọn dịch vụ, *không* cân sơ.
1b. **Khách vãng lai**: lúc nhận **không tạo đơn**, nhân viên chỉ ghi tên lên băng keo. Giặt xong → tab Nhận đồ → "Khách vãng lai" → nhập tên (+ SĐT/email tùy chọn), dịch vụ + số kg → **Thanh toán & in phiếu thu** (app tạo đơn và tính tiền 1 bước, đơn ở trạng thái Chờ lấy).
2. **Giặt xong (thành viên)**: mở đơn → nhập kg thật (thêm dòng chăn/giày nếu có) → **Thanh toán & in phiếu thu** → hiện phiếu (in máy in hóa đơn 80mm/58mm), trạng thái → "Xong – chờ lấy", gửi email báo khách (nếu có email).
3. **Khách lấy đồ**: chỉ theo dõi **đã nhận đồ hay chưa** (khách trả tiền rồi mới lấy). Nếu lấy mà chưa trả → **ghi nợ**; trả sau → "Khách đã trả nợ". Lọc "Đang nợ" ở Đơn hàng.
4. **Ưu đãi**: giặt đủ 5 lần → lần 6 **tặng 2kg** (tính theo giá dòng kg đầu tiên). Mọi đơn đều tính 1 lần (kgToiThieu = 0). Sửa cân lại thì hệ thống tự hoàn tác/tính lại tích lũy.
5. **Doanh thu**: chọn khoảng ngày (hoặc Hôm nay / 7 ngày / Tháng này / Tháng trước) → tổng tiền, số đơn, kg, thành viên vs vãng lai, đã giảm, còn nợ, **biểu đồ cột theo ngày** (trục tiền + lưới, kiểu phần mềm KiotViet/POS365) + bảng chi tiết. Tính theo ngày bấm Thanh toán, tính phía trình duyệt.

## 6. Cách cập nhật

- **Giao diện**: sửa file → GitHub repo → Add file → Upload files → Commit. GitHub Pages tự cập nhật sau ~1 phút (Ctrl+Shift+R để xóa cache).
- **Backend**: sửa trong Apps Script → Lưu → Triển khai → Quản lý các tùy chọn triển khai → ✏️ → Phiên bản: **Phiên bản mới** → Triển khai (giữ nguyên URL). Nhớ chép bản mới vào `Code.gs` trong repo.
- Thêm cột mới ở `COLS.DonHang`: chỉ cần thêm vào **cuối** mảng; `table_()` tự ghi lại dòng tiêu đề.

## 7. Việc còn dở / đề xuất làm tiếp

- [ ] Điền địa chỉ + SĐT tiệm (Cài đặt) – chờ chủ tiệm đồng ý; đổi PIN; điền ngân hàng/STK nếu muốn in VietQR.
- [ ] Xóa dữ liệu thử (mục 3).
- [ ] Thử in phiếu thật với máy in hóa đơn của tiệm (chưa test in giấy; logo phiếu đã chuyển xám đậm cho máy in nhiệt).
- [ ] Thử quét QR bằng camera điện thoại (chưa test trên máy thật).
- [ ] Doanh thu chỉ tính trên 800 đơn mới nhất → khi nhiều đơn, chuyển thống kê sang API (thêm action `nv_doanhthu(from,to)` ở backend).
- [ ] Ý tưởng sau: báo Zalo thay email, gói trả trước, nhắc khách chưa lấy đồ, phân quyền chủ/nhân viên, chốt ca, xóa tài khoản khách (Luật BVDLCN), hóa đơn điện tử.

## 8. Lưu ý kỹ thuật

- Repo public nhưng dữ liệu khách chỉ nằm trong Sheet; chặn thao tác nhân viên bằng PIN (lưu trong CaiDat, kiểm tra phía server).
- Mật khẩu khách lưu dạng SHA-256 + salt; token đăng nhập lưu ở cột `token`.
- Mọi ghi dữ liệu chạy trong `LockService` để tránh trùng số đơn.
- Không dùng hộp thoại `alert/confirm` của trình duyệt; xác nhận bằng "bấm lần nữa".
- Email gửi bằng MailApp từ Gmail chủ tiệm (giới hạn ~100 email/ngày với tài khoản thường).
