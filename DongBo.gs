/**
 * GIẶT SẤY Y.HOUSE – Đồng bộ nhanh giữa các máy
 * ---------------------------------------------------------------
 * File riêng trong dự án Apps Script (tên: DongBo), đặt CUỐI CÙNG trong danh sách file
 * (sau Mã.gs, QuanTri.gs, DatTruoc.gs, QuenMatKhau.gs). Không cần sửa Mã.gs.
 *
 * - Mỗi thao tác GHI thành công (tạo đơn, thanh toán, giao đồ, khách đặt trước…) đổi "số phiên bản dữ liệu".
 * - Chức năng "ver" chỉ đọc số phiên bản đó từ bộ nhớ đệm (không đọc Sheet) → rất nhẹ.
 * - App quầy / app khách hỏi "ver" vài giây một lần khi đang mở; thấy số đổi thì mới tải lại dữ liệu.
 */

const DB_VER_KEY = 'dataVer';

function dbBump_() {
  try { CacheService.getScriptCache().put(DB_VER_KEY, String(Date.now()), 21600); } catch (e) { /* bỏ qua */ }
}

API.ver = function () {
  return { v: CacheService.getScriptCache().get(DB_VER_KEY) || '0' };
};
READ_ONLY.ver = 1; // chạy không cần khóa, không cần PIN

Object.keys(API).forEach(function (name) {
  const fn = API[name];
  if (name === 'ver' || READ_ONLY[name] || typeof fn !== 'function' || fn._db) return;
  const w = function (req, s) { const out = fn(req, s); dbBump_(); return out; };
  w._db = true;
  API[name] = w;
});
