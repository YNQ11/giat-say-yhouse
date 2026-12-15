/**
 * GIẶT SẤY Y.HOUSE – Đăng nhập bằng Face ID / vân tay trên app thành viên
 * ---------------------------------------------------------------
 * File riêng trong dự án Apps Script (tên: SinhTrac), đặt SAU các file khác. Không cần sửa Mã.gs.
 *
 * Cách hoạt động:
 * - Khách đang đăng nhập bật "Đăng nhập bằng Face ID / vân tay" trên điện thoại của mình.
 *   Máy chủ cấp cho điện thoại đó 1 "khóa thiết bị" ngẫu nhiên (chỉ lưu mã băm trong trang ThietBi).
 * - Khóa thiết bị được giữ trên điện thoại, chỉ dùng được sau khi điện thoại xác nhận Face ID / vân tay
 *   (chuẩn WebAuthn của trình duyệt, dấu vân tay/khuôn mặt KHÔNG gửi lên máy chủ).
 * - Đổi mật khẩu hoặc lấy lại mật khẩu → mọi khóa thiết bị của khách bị thu hồi.
 * - Khách tắt trên app, hoặc chủ tiệm xóa dòng trong trang ThietBi → khóa hết hiệu lực.
 */

SH.TB = 'ThietBi';
COLS.ThietBi = ['id', 'maKH', 'khoaHash', 'ten', 'taoLuc', 'dungLuc'];

function tbSheet_() {
  if (!ss_().getSheetByName(SH.TB)) {
    const sh = ss_().insertSheet(SH.TB);
    const cols = COLS.ThietBi;
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#cffafe');
    sh.setFrozenRows(1);
  }
  return table_(SH.TB);
}
function tbThuHoi_(maKH) {
  if (!maKH) return;
  const t = tbSheet_();
  t.rows.forEach(function (r) { if (r.maKH === maKH && r.khoaHash) { r.khoaHash = ''; save_(t, r); } });
}

/* Bật trên điện thoại đang đăng nhập */
API.kh_sinhtrac_bat = function (req) {
  const m = memberByToken_(req.token).m;
  const t = tbSheet_();
  if (req.idCu) { // bật lại trên cùng máy: thu hồi khóa cũ của máy đó
    const cu = t.rows.find(function (r) { return r.id === req.idCu && r.maKH === m.maKH; });
    if (cu && cu.khoaHash) { cu.khoaHash = ''; save_(t, cu); }
  }
  const id = 'TB' + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  const khoa = Utilities.getUuid() + Utilities.getUuid();
  save_(t, { id: id, maKH: m.maKH, khoaHash: hash_(khoa, 'tb|' + id), ten: clean_(req.ten).slice(0, 80), taoLuc: now_(), dungLuc: '' });
  return { id: id, khoa: khoa };
};

/* Đăng nhập bằng khóa thiết bị (điện thoại đã xác nhận Face ID / vân tay) */
API.kh_sinhtrac_dangnhap = function (req, s) {
  const t = tbSheet_();
  const r = t.rows.find(function (x) { return x.id === req.id; });
  if (!r || !r.khoaHash || hash_(String(req.khoa || ''), 'tb|' + r.id) !== r.khoaHash) {
    throw new Error('Đăng nhập bằng Face ID / vân tay đã bị tắt trên máy này. Vui lòng đăng nhập bằng mật khẩu.');
  }
  const tv = table_(SH.TV);
  const m = tv.rows.find(function (x) { return x.maKH === r.maKH; });
  if (!m) throw new Error('Không tìm thấy tài khoản. Vui lòng đăng nhập bằng mật khẩu.');
  if (!m.token) { m.token = Utilities.getUuid(); save_(tv, m); }
  r.dungLuc = now_(); save_(t, r);
  return { token: m.token, thanhVien: memberView_(m, s) };
};

/* Tắt trên điện thoại này */
API.kh_sinhtrac_tat = function (req) {
  const t = tbSheet_();
  const r = t.rows.find(function (x) { return x.id === req.id; });
  if (r && r.khoaHash && hash_(String(req.khoa || ''), 'tb|' + r.id) === r.khoaHash) { r.khoaHash = ''; save_(t, r); }
  return { ok: true };
};

/* Đổi / lấy lại mật khẩu → thu hồi mọi khóa thiết bị của khách */
(function () {
  const wrap = function (name, findMaKH) {
    const fn = API[name];
    if (typeof fn !== 'function' || fn._tb) return;
    const w = function (req, s) {
      let maKH = '';
      try { maKH = findMaKH(req); } catch (e) { /* để hàm gốc báo lỗi */ }
      const out = fn(req, s);
      try { tbThuHoi_(maKH); } catch (e) { /* bỏ qua */ }
      return out;
    };
    w._tb = true; API[name] = w;
  };
  wrap('kh_doimatkhau', function (req) { return memberByToken_(req.token).m.maKH; });
  wrap('kh_quenmk_doi', function (req) {
    const sdt = digits_(req.sdt);
    const m = table_(SH.TV).rows.find(function (r) { return r.sdt === sdt; });
    return m ? m.maKH : '';
  });
  wrap('nv_suathanhvien', function (req) { return req.datLaiMatKhau || req.resetMk || req.matKhauMoi ? req.maKH : ''; });
})();
