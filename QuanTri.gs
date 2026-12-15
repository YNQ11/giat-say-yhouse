/**
 * GIẶT SẤY Y.HOUSE – Mật khẩu quản trị (chủ tiệm)
 * ---------------------------------------------------------------
 * Dán nguyên file này thành MỘT FILE MỚI trong dự án Apps Script (tên: QuanTri),
 * đặt SAU file Mã.gs trong danh sách file. Không cần sửa gì trong Mã.gs.
 *
 * - Các thao tác lưu Bảng giá, Cài đặt (kể cả đổi PIN), Khuyến mãi cần thêm mật khẩu quản trị.
 * - Mật khẩu lưu dạng mã băm SHA-256 ở dòng "matKhauQuanTri" trong trang CaiDat.
 * - Quên mật khẩu: xóa giá trị ô của dòng matKhauQuanTri trong Sheet, rồi đặt lại trên app quầy.
 * - Sai 10 lần liên tiếp: khóa 15 phút.
 */

const QT_ACTIONS = ['nv_luubanggia', 'nv_luucaidat', 'nv_km_luu', 'nv_km_gui'];
const QT_SALT = 'yhouse-quantri';

function checkAdmin_(pw, s) {
  const cur = String(s.matKhauQuanTri || '');
  if (!cur) return; // chưa đặt mật khẩu: app quầy sẽ bắt chủ tiệm đặt trước khi vào
  const cache = CacheService.getScriptCache();
  const fails = +(cache.get('qtFail') || 0);
  if (fails >= 10) throw new Error('Nhập sai mật khẩu quản trị quá nhiều lần. Vui lòng thử lại sau 15 phút.');
  if (!pw) throw new Error('Cần mật khẩu quản trị');
  if (hash_(String(pw), QT_SALT) !== cur) {
    cache.put('qtFail', String(fails + 1), 900);
    throw new Error('Sai mật khẩu quản trị');
  }
  if (fails) cache.remove('qtFail');
}

/* Bọc các thao tác quản trị: kiểm mật khẩu trước khi chạy (PIN đã được doPost kiểm trước đó) */
QT_ACTIONS.forEach(function (a) {
  const fn = API[a];
  if (typeof fn !== 'function' || fn._qt) return;
  const wrapped = function (req, s) { checkAdmin_(req.adminPw, s); return fn(req, s); };
  wrapped._qt = true;
  API[a] = wrapped;
});

/* Mở khóa khu quản trị trên app quầy */
API.nv_qt_dangnhap = function (req, s) {
  if (!s.matKhauQuanTri) return { chuaDat: true };
  checkAdmin_(req.adminPw, s);
  return { ok: true };
};

/* Đặt / đổi mật khẩu quản trị (đổi thì phải đúng mật khẩu hiện tại) */
API.nv_qt_doimk = function (req, s) {
  checkAdmin_(req.adminPw, s);
  const moi = String(req.moi || '');
  if (moi.length < 6) throw new Error('Mật khẩu quản trị cần ít nhất 6 ký tự');
  if (moi === String(s.pinNhanVien)) throw new Error('Không đặt trùng PIN nhân viên');
  setSetting_(s, 'matKhauQuanTri', hash_(moi, QT_SALT));
  return { ok: true };
};
