# BÀN GIAO – App quản lý tiệm GIẶT SẤY Y.HOUSE (Yhouse Wash & Juice)

Cập nhật: **21/12/2026** (nhận đồ camera trước) · kiểm tra toàn bộ: 18/12/2026 (kiểm tra lại toàn bộ repo + dữ liệu Sheet). Bản trước: 14/12/2026.

## 0. Tóm tắt tình trạng

- Repo có commit cuối **15/12/2026 17:44** ("iPhone: bỏ mũi tên nhấp nháy trong hướng dẫn"). Từ 15/12 đến 18/12 không có thay đổi mới.
- Dữ liệu thật (Sheet, 18/12): **6 đơn** (#1–#6, số đơn kế tiếp = 7), **13 thành viên** (mã kế tiếp YH0014), bảng giá 5 dịch vụ, chưa có chương trình khuyến mãi nào.
- Toàn bộ file JS/GS trong repo đều đúng cú pháp.
- ⚠️ **Code máy chủ trong repo CHƯA ĐỦ** (21/12: Apps Script có 7 file: Mã.gs ~86 nghìn ký tự, QuanTri, DatTruoc, QuenMatKhau, DongBo, SinhTrac, CapMa; `Code.gs` trong repo chỉ ~33 nghìn – cần chép bản Mã.gs mới về) – xem mục 6. Bản đang chạy thật nằm trong Apps Script; repo thiếu các file máy chủ cho: ảnh đồ khách, giao đồ, khuyến mãi, sửa khách của đơn, khởi động nhanh.

## 1. Đường link & tài khoản

| Thứ | Ở đâu |
|---|---|
| App quầy (nhân viên) | https://ynq11.github.io/giat-say-yhouse/quay.html · PIN nhân viên vẫn là **1234** (nên đổi) |
| App thành viên (khách) | https://ynq11.github.io/giat-say-yhouse/ (cài được ra màn hình chính – PWA) |
| Mã nguồn | GitHub `YNQ11/giat-say-yhouse` (public, nhánh `main`, GitHub Pages từ thư mục gốc) |
| Dữ liệu | Google Sheet "GIẶT SẤY Y.HOUSE – Dữ liệu app" (Drive của ynhatquang37@gmail.com) |
| Backend | Apps Script gắn với Sheet, dự án "GIAT SAY Y.HOUSE - API" (mở từ Sheet: Tiện ích → Apps Script) |
| URL API | `https://script.google.com/macros/s/AKfycbxV34sDORQLu5qAcOsuW67NgM0GgB1BSx-HlGj4ghrpVdjOG0Qce9i-w3WDKNYbz2gRSA/exec` (Thực thi: Tôi · Truy cập: Bất kỳ ai) |
| Mật khẩu quản trị | Đã đặt (lưu dạng mã băm ở dòng `matKhauQuanTri` trong CaiDat). Quên: xóa ô giá trị dòng đó rồi đặt lại trên app quầy |

Thông tin tiệm đã điền: Số 4 Bàu Bàng, Phường Tân Bình, TP. Hồ Chí Minh · 0339486331. Chưa điền ngân hàng/STK (phiếu thu chưa có VietQR).

## 2. Tính năng hiện có

### App quầy (`quay.html` + `quay.js`)
Menu: **Nhận đồ · Đơn hàng · Khách · Doanh thu · Bảng giá · Cài đặt**. Ba mục *Doanh thu, Bảng giá, Cài đặt* cần **mật khẩu quản trị** (tự khóa sau 10 phút không thao tác).

- **Nhận đồ – camera trước (21/12, cho người lớn tuổi)**: mở app là hiện **khung camera** (getUserMedia, camera sau). Bấm nút tròn để chụp 1–3 ảnh → **Tiếp tục: điền thông tin** → chọn khách, giờ hẹn (nút to), ghi chú → **✅ Xong – Tạo đơn** → hiện số đơn ghi băng keo → bấm Xong là quay lại camera. Không mở được camera trực tiếp thì hiện nút chụp bằng ứng dụng camera; "Không chụp được ảnh" chọn lý do bằng nút to. Bên dưới camera: nút **⚖️ Đồ giặt xong – cân & tính tiền** (mở Đơn hàng, lọc Đang giặt) và ô Khách đến lấy đồ. Camera tự tắt khi chuyển tab/ẩn app.
- **Nhận đồ (cách chọn khách)**: gõ "tên + 3 số cuối SĐT" vào 1 ô → thành viên khớp hiện huy hiệu *Thành viên*, dòng cuối là chính tên vừa gõ với huy hiệu *Vãng lai*; hoặc 📷 quét QR thẻ thành viên; hoặc Đăng ký thành viên tại chỗ (hiện QR để khách mở app). Chọn **giờ hẹn lấy** (chip có chấm mức độ đông) + ghi chú → **chụp ảnh đồ khách (bắt buộc, tối đa 3 ảnh, nén ~200KB; không chụp được phải chọn lý do)** → Tạo đơn → ghi `số đơn – tên – 3 số cuối` lên băng keo.
- **Đơn khách đặt trước**: khách đặt trên app → hiện ở Nhận đồ + email báo chủ tiệm; quét thẻ khách là điền sẵn giờ hẹn/ghi chú.
- **Mức độ đông giờ hẹn**: 5 máy (CaiDat `soMay`, mặc định 5), mỗi đơn ~3 tiếng (`gioGiat`, mặc định 3): ≤2 đơn cùng lúc = Vắng, 3–4 = Hơi đông, ≥5 = Đông.
- **Giặt xong**: mở đơn → nhập kg từng dịch vụ → **Thanh toán & in phiếu thu**. Áp **giá tối thiểu 30.000đ/lần** (`giaToiThieu`, mặc định 30.000; 0 = tắt) – bù phần thiếu, ghi chú trên đơn, áp trước ưu đãi. Gửi email báo khách.
- **Phiếu thu (bản gọn)**: tên + mã khách in to để tìm túi trên kệ, tích lũy tính luôn lần này, mã QR đăng ký thành viên in trên phiếu của khách vãng lai, logo xám cho máy in nhiệt 80/58mm.
- **Giao đồ**: ô "📤 Khách đến lấy đồ?" → quét mã hoặc 🔎 tìm tên + 3 số cuối (cả vãng lai) → giao các đơn chờ lấy, ghi nợ nếu chưa trả.
- **Đơn hàng**: lọc Đang giặt / Chờ lấy / Đã nhận / Đang nợ; xem ảnh đồ; ✏️ **Sửa khách của đơn** (khách đọc sai tên lúc nhận); hủy đơn đang giặt.
- **Quà khuyến mãi**: tạo chương trình (thời gian, giới hạn lượt, đơn tối thiểu), gửi thông báo cho thành viên; trên đơn đã tính tiền hiện quà + nút "Đã tặng" (máy chủ kiểm điều kiện, bấm nhầm thì "Bỏ đánh dấu").
- **🔑 Cấp mã đăng nhập (21/12)**: Khách → chọn thành viên → "Cấp mã đăng nhập" → mã 6 số hiệu lực 10 phút (file máy chủ `CapMa.gs`, dùng chung cơ chế mã của Quên mật khẩu). Khách vào app → "Quên mật khẩu / có mã từ tiệm?" → "Tôi có mã từ tiệm" → nhập SĐT, mã, mật khẩu mới → đăng nhập luôn. Mật khẩu khách lưu dạng mã băm, **không ai xem được** (kể cả chủ tiệm) – đây là chủ ý.
- **Khách**: Thành viên (tích lũy, lịch sử, sửa, đặt lại mật khẩu về 6 số cuối) và Vãng lai (gộp theo tên/SĐT, chuyển lên thành viên, đơn cũ tự gắn).
- **Doanh thu**: chọn khoảng ngày / Hôm nay / 7 ngày / Tháng này / Tháng trước → tổng tiền, số đơn, kg, thành viên vs vãng lai, đã giảm, còn nợ, biểu đồ cột theo ngày, bảng chi tiết.
- **Tốc độ & đồng bộ**: mở app hiện ngay dữ liệu lần trước (lưu trên máy) rồi tải mới bằng 1 lần gọi `nv_khoidong`; các máy tự đồng bộ bằng cách hỏi `ver` vài giây một lần.

### App thành viên (`index.html` + `khach.js`)
Thẻ QR · tích lũy · **đặt gửi đồ trước** (giờ hẹn + ghi chú, tối đa 1 đơn chờ, hết hạn sau 24 giờ) · đơn đang ở tiệm + lịch sử + **xem ảnh đồ đã gửi** · **tự xác nhận đã nhận đồ** (khi nhân viên quên bấm) · khuyến mãi (chấm báo mới) · bảng giá · tài khoản · **quên mật khẩu bằng mã 6 số gửi email** (hết hạn 10 phút, 3 lần/giờ) · nhắc đổi mật khẩu ban đầu · **đăng nhập Face ID / vân tay** (WebAuthn, khóa thiết bị lưu ở trang ThietBi) · hướng dẫn thêm vào màn hình chính (có hình cho iPhone) · đăng ký nhanh qua link `?dk=1`.

## 3. Quy tắc nghiệp vụ hiện hành (CaiDat ngày 18/12)

| Cài đặt | Giá trị |
|---|---|
| Ưu đãi | Giặt đủ **5** lần → lần 6 **tặng 2kg** |
| Đơn tối thiểu để tính 1 lần tích lũy | **3 kg** (đã đổi từ 0) |
| Giá tối thiểu 1 lần giặt | 30.000đ (mặc định trong code – dòng `giaToiThieu` chưa có trong Sheet) |
| Khổ giấy | 80mm |
| Số đơn kế tiếp | 7 |

**Bảng giá**: Giặt sấy quần áo 13.000đ/kg · Giặt chăn mền mỏng 22.000đ/kg · Giặt gấu bông, balo 30.000đ/kg · Giặt Topper, nệm, mền dày, thảm, rèm cửa 30.000đ/kg · Tẩy đồ (chưa tính tiền giặt lại) 15.000đ/cái.

## 4. Dữ liệu (Google Sheet – 9 trang)

`CaiDat`, `BangGia`, `ThanhVien`, `DonHang`, `DatTruoc` (đơn đặt trước), `ThietBi` (khóa Face ID/vân tay), `KhuyenMai` (id, ten, moTa, batDau, ketThuc, bat, taoLuc, capNhatLuc, guiLanCuoi, gioiHan, donToiThieu), `KhuyenMaiGui`, `KhuyenMaiDung`.

`DonHang` hiện có 31 cột: … `henLay, phuThu, nhanDoBoi, sdtCuoi, anh, anhBoQua, anhXoaLuc, suaKhach` (6 cột cuối do các file máy chủ chưa có trong repo tạo ra).

## 5. Các file trong repo

| File | Vai trò |
|---|---|
| `index.html`, `khach.js`, `manifest.webmanifest`, `sw.js`, `icon-*.png`, `apple-touch-icon.png` | App thành viên (PWA; service worker không lưu đệm, luôn lấy bản mới) |
| `quay.html`, `quay.js` | App quầy |
| `common.js`, `style.css`, `config.js` | Dùng chung, giao diện, URL API |
| `Code.gs` | File chính Apps Script (trong Apps Script tên là `Mã.gs`) – có thêm giá tối thiểu |
| `QuanTri.gs` | Mật khẩu quản trị (`nv_qt_dangnhap`, `nv_qt_doimk`; sai 10 lần khóa 15 phút) |
| `DatTruoc.gs` | Đặt gửi đồ trước + mức độ đông (`kh_dattruoc_tao/huy`, `nv_dattruoc_huy`) |
| `QuenMatKhau.gs` | `kh_quenmk_guima`, `kh_quenmk_doi` |
| `SinhTrac.gs` | `kh_sinhtrac_bat/tat/dangnhap` |
| `CapMa.gs` | `nv_capma` – cấp mã đăng nhập cho khách (đã thêm vào Apps Script 21/12, triển khai **phiên bản 16**) |
| `DongBo.gs` | `ver` – số phiên bản dữ liệu để các máy tự đồng bộ (đặt CUỐI danh sách file) |
| `khach.txt`, `quay.txt` | Bản sao cũ ngày 14/12 – không dùng, có thể xóa |
| `logo*.png` | Logo |

## 6. ⚠️ Lệch giữa repo và máy chủ đang chạy

Giao diện gọi 12 chức năng **không có trong bất kỳ file .gs nào của repo**:
`nv_khoidong, nv_themanh, nv_xemanh, kh_xemanh, nv_timlaydo, nv_giaodo, kh_danhando, nv_suakhachdon, nv_km_ds, nv_km_luu, nv_km_gui, nv_km_tang`.

Sheet đã có các trang/cột do chúng tạo (KhuyenMai*, cột `anh`, `suaKhach`…), nên **app thật đang chạy được** – code nằm trong Apps Script nhưng chưa được chép lên GitHub (có thể là các file kiểu `AnhDon.gs`, `GiaoDo.gs`, `KhuyenMai.gs`, `KhoiDong.gs`).

**Việc cần làm sớm**: mở Apps Script → chép **tất cả** file `.gs` (đúng tên) về repo. Nếu không, khi phải dựng lại máy chủ từ repo sẽ mất các tính năng trên. Ảnh đồ khách có thể đang lưu trong một thư mục Google Drive – ghi lại tên thư mục khi chép.

## 7. Cách cập nhật

- **Giao diện**: sửa file → push lên `main` (hoặc GitHub → Add file → Upload files). Pages cập nhật sau ~1 phút (Ctrl+Shift+R).
- **Backend**: sửa trong Apps Script → Lưu → Triển khai → Quản lý các tùy chọn triển khai → ✏️ → **Phiên bản mới** → Triển khai (giữ nguyên URL). Sau đó chép file đã sửa về repo.
- Thêm cột cho `DonHang`: thêm vào **cuối** mảng `COLS.DonHang`; `table_()` tự ghi lại tiêu đề.

## 8. Việc còn dở

- [ ] Chép đủ code máy chủ từ Apps Script về repo (mục 6).
- [ ] Đổi PIN nhân viên (đang là 1234).
- [ ] Điền ngân hàng/STK nếu muốn in VietQR trên phiếu.
- [ ] Xóa dữ liệu thử (thành viên "Khách Thử Demo" YH0001 và các đơn thử) nếu còn, trước khi dùng thật.
- [ ] Thử in phiếu bằng máy in hóa đơn thật và quét QR bằng camera điện thoại trên máy của tiệm.
- [ ] Doanh thu đang tính trên các đơn tải về máy (tối đa 800 đơn gần nhất) → khi nhiều đơn, chuyển sang tính ở máy chủ.
- [ ] Xóa `khach.txt`, `quay.txt`; cập nhật `README.md` nếu cần.

## 9. Lưu ý kỹ thuật

- **Tốc độ tải (21/12)**: font Google tải không chặn hiển thị (preconnect + `media=print onload`), bỏ `@import` trong CSS; thư viện quét QR `html5-qrcode` (~370KB) chỉ tải khi cần (và tải ngầm sau 4 giây); `qrcodejs` tải `async` (`needQR()` / `loadScript()` trong common.js); logo đã thu nhỏ/nén (tổng ảnh giảm ~300KB → ~60KB). Phần chờ còn lại chủ yếu là máy chủ Apps Script (1–3 giây/lần gọi); hai app đã hiện dữ liệu lưu trên máy trước rồi mới cập nhật.

- Repo public nhưng dữ liệu khách chỉ nằm trong Sheet; thao tác nhân viên cần PIN, mục quản trị cần thêm mật khẩu quản trị (kiểm tra phía máy chủ).
- Mật khẩu khách: SHA-256 + salt; Face ID/vân tay chỉ lưu mã băm khóa thiết bị.
- Mọi ghi dữ liệu chạy trong `LockService`; mỗi lần ghi tăng số phiên bản (`ver`) để các máy đồng bộ.
- Email gửi bằng MailApp từ Gmail chủ tiệm (giới hạn ~100 email/ngày). Các email: báo đồ xong, mã quên mật khẩu, báo chủ tiệm có đơn đặt trước, thông báo khuyến mãi.
- Không dùng hộp thoại `alert/confirm`; xác nhận bằng "bấm lần nữa".
