/**
 * GIẶT SẤY Y.HOUSE – Khách tự lấy lại mật khẩu bằng mã gửi qua email
 * ---------------------------------------------------------------
 * File riêng trong dự án Apps Script (tên: QuenMatKhau), đặt SAU file Mã.gs. Không cần sửa Mã.gs.
 *
 * 1. kh_quenmk_guima {sdt}: nếu SĐT là thành viên và có email → gửi mã 6 số (hết hạn 10 phút).
 *    Luôn trả cùng 1 câu trả lời, để người lạ không dò được SĐT nào là thành viên.
 *    Mỗi SĐT xin mã tối đa 3 lần / giờ.
 * 2. kh_quenmk_doi {sdt, ma, matKhauMoi}: đúng mã → đặt mật khẩu mới, cấp phiên đăng nhập mới
 *    (các máy khác đang đăng nhập tài khoản này bị đăng xuất). Sai 5 lần → mã bị hủy.
 * Không có email: khách ra quầy nhờ nhân viên đặt lại như trước.
 */

const QMK_PHUT = 10, QMK_GUI_TOI_DA = 3, QMK_SAI_TOI_DA = 5;

API.kh_quenmk_guima = function (req, s) {
  const sdt = digits_(req.sdt);
  if (sdt.length < 9 || sdt.length > 11) throw new Error('Số điện thoại không hợp lệ');
  const cache = CacheService.getScriptCache();
  const nKey = 'qmk_n_' + sdt;
  const n = +(cache.get(nKey) || 0);
  if (n >= QMK_GUI_TOI_DA) throw new Error('Bạn đã yêu cầu mã quá nhiều lần. Vui lòng thử lại sau 1 giờ hoặc nhờ nhân viên tại quầy.');
  cache.put(nKey, String(n + 1), 3600);
  const m = table_(SH.TV).rows.find(function (r) { return r.sdt === sdt; });
  if (m && isEmail_(m.email)) {
    const ma = String(Math.floor(100000 + Math.random() * 900000));
    cache.put('qmk_' + sdt, JSON.stringify({ h: hash_(ma, 'qmk|' + sdt), sai: 0 }), QMK_PHUT * 60);
    try {
      MailApp.sendEmail({
        to: m.email,
        subject: 'Mã đặt lại mật khẩu ' + (s.tenTiem || 'GIẶT SẤY Y.HOUSE') + ': ' + ma,
        name: s.tenTiem || 'GIẶT SẤY Y.HOUSE',
        htmlBody: '<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:auto;color:#0f172a">' +
          '<div style="background:#3d9596;color:#fff;padding:16px 20px;border-radius:14px 14px 0 0;font-size:18px;font-weight:bold">' + esc_(s.tenTiem || 'GIẶT SẤY Y.HOUSE') + '</div>' +
          '<div style="border:1px solid #e2e8f0;border-top:0;padding:20px;border-radius:0 0 14px 14px">' +
          '<p>Chào <b>' + esc_(m.hoTen) + '</b>,</p><p>Mã đặt lại mật khẩu app thành viên của bạn:</p>' +
          '<p style="font-size:32px;font-weight:bold;letter-spacing:6px;text-align:center;margin:18px 0">' + ma + '</p>' +
          '<p style="color:#64748b;font-size:13px">Mã có hiệu lực ' + QMK_PHUT + ' phút. Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này – mật khẩu của bạn vẫn giữ nguyên.</p>' +
          '</div></div>'
      });
    } catch (e) { throw new Error('Tiệm tạm thời không gửi được email. Vui lòng thử lại sau hoặc nhờ nhân viên tại quầy.'); }
  }
  return { phut: QMK_PHUT };
};

API.kh_quenmk_doi = function (req, s) {
  const sdt = digits_(req.sdt);
  const cache = CacheService.getScriptCache();
  const key = 'qmk_' + sdt;
  const raw = cache.get(key);
  const sai = new Error('Mã không đúng hoặc đã hết hạn. Kiểm tra lại email hoặc bấm "Gửi lại mã".');
  if (!raw) throw sai;
  const st = JSON.parse(raw);
  if (hash_(String(req.ma || '').replace(/\D/g, ''), 'qmk|' + sdt) !== st.h) {
    st.sai = (st.sai || 0) + 1;
    if (st.sai >= QMK_SAI_TOI_DA) cache.remove(key); else cache.put(key, JSON.stringify(st), QMK_PHUT * 60);
    throw st.sai >= QMK_SAI_TOI_DA ? new Error('Nhập sai mã quá nhiều lần. Vui lòng bấm "Gửi lại mã" để nhận mã mới.') : sai;
  }
  const moi = String(req.matKhauMoi || '');
  if (moi.length < 6) throw new Error('Mật khẩu mới cần ít nhất 6 ký tự');
  const t = table_(SH.TV);
  const m = t.rows.find(function (r) { return r.sdt === sdt; });
  if (!m) throw sai;
  m.salt = Utilities.getUuid().slice(0, 8);
  m.matKhauHash = hash_(moi, m.salt);
  m.token = Utilities.getUuid(); // phiên mới: máy khác bị đăng xuất
  save_(t, m);
  cache.remove(key);
  return { token: m.token, thanhVien: memberView_(m, s) };
};
