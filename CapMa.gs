/**
 * GIẶT SẤY Y.HOUSE – Nhân viên cấp mã đăng nhập cho khách tại quầy
 * ---------------------------------------------------------------
 * File riêng trong dự án Apps Script (tên: CapMa), đặt SAU file QuenMatKhau. Không cần sửa Mã.gs.
 *
 * nv_capma {maKH}: tạo mã 6 số (hiệu lực 10 phút) cho thành viên, trả mã về app quầy để đọc cho khách.
 *   Mã dùng chung cơ chế với "Quên mật khẩu" (kh_quenmk_doi): khách nhập SĐT + mã + mật khẩu mới
 *   trên app thành viên → đặt mật khẩu mới và đăng nhập luôn. Không cần email.
 *   Mật khẩu cũ của khách không bao giờ hiện ra; mã chỉ lưu dạng mã băm trong bộ nhớ đệm.
 */
API.nv_capma = function (req, s) {
  const m = table_(SH.TV).rows.find(function (r) { return r.maKH === String(req.maKH || ''); });
  if (!m) throw new Error('Không tìm thấy thành viên');
  if (!m.sdt) throw new Error('Thành viên chưa có số điện thoại');
  const phut = typeof QMK_PHUT === 'number' ? QMK_PHUT : 10;
  const ma = String(Math.floor(100000 + Math.random() * 900000));
  CacheService.getScriptCache().put('qmk_' + m.sdt, JSON.stringify({ h: hash_(ma, 'qmk|' + m.sdt), sai: 0 }), phut * 60);
  return { ma: ma, phut: phut, sdt: m.sdt, hoTen: m.hoTen };
};
