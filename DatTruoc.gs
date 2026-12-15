/**
 * GIẶT SẤY Y.HOUSE – Khách đặt đơn gửi đồ trước + mức độ đông của khung giờ hẹn lấy
 * ---------------------------------------------------------------
 * File riêng trong dự án Apps Script (tên: DatTruoc), đặt SAU file Mã.gs. Không cần sửa Mã.gs.
 *
 * - Trang mới "DatTruoc" trong Sheet (tự tạo lần đầu).
 * - Khách (app thành viên) tạo 1 đơn đặt trước: giờ hẹn lấy + ghi chú. Mỗi khách tối đa 1 đơn đang chờ.
 * - Đơn chờ quá 24 giờ mà khách chưa mang đồ đến thì tự hết hạn.
 * - Có đơn đặt trước mới: gửi email báo chủ tiệm + hiện ở tab Nhận đồ của app quầy.
 * - Nhân viên quét thẻ QR thành viên ở Nhận đồ → app quầy điền sẵn giờ hẹn + ghi chú;
 *   bấm Tạo đơn như bình thường (vẫn chụp ảnh, cấp số đơn) → đơn đặt trước tự chuyển "đã nhận".
 * - Mỗi đơn giặt khoảng 3 tiếng (CaiDat: gioGiat): giờ hẹn lấy phải sau lúc mang đồ đến ít nhất 3 tiếng.
 * - Tiệm có 5 máy giặt + 5 máy sấy (CaiDat: soMay) → giặt cùng lúc tối đa ~5 đơn.
 *   Mỗi đơn chiếm máy trong 3 tiếng trước giờ hẹn lấy. Với 1 giờ hẹn, tính số đơn đang giặt cùng lúc
 *   cao nhất trong 3 tiếng trước đó: ≤ 2 = Vắng, 3–4 = Hơi đông, ≥ 5 (đủ máy) = Đông.
 */

SH.DT = 'DatTruoc';
COLS.DatTruoc = ['id', 'taoLuc', 'maKH', 'tenKhach', 'sdt', 'henLay', 'ghiChu', 'trangThai', 'maDon', 'xuLyLuc'];
const DT_HAN_GIO = 24;
/* Khóa giờ "yyyy-MM-ddTHH" theo giờ Việt Nam (UTC+7) từ mốc thời gian ms */
function hk_(ms) { return new Date(ms + 7 * 3600e3).toISOString().slice(0, 13); }
function gioGiat_(s) { return Math.max(1, Math.min(12, +(s && s.gioGiat) || 3)); }

function dtSheet_() {
  if (!ss_().getSheetByName(SH.DT)) {
    const sh = ss_().insertSheet(SH.DT);
    const cols = COLS.DatTruoc;
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#cffafe');
    sh.setFrozenRows(1);
  }
  return table_(SH.DT);
}

function dtHetHan_(r) {
  return r.trangThai === 'cho' && (Date.now() - new Date(r.taoLuc).getTime()) > DT_HAN_GIO * 3600e3;
}
function dtCho_(t) { return t.rows.filter(function (r) { return r.trangThai === 'cho' && !dtHetHan_(r); }); }
function dtView_(r) {
  return {
    id: r.id, taoLuc: r.taoLuc, maKH: r.maKH, tenKhach: r.tenKhach, sdtCuoi: String(r.sdt || '').slice(-3),
    henLay: r.henLay, ghiChu: r.ghiChu,
    hetHanLuc: Utilities.formatDate(new Date(new Date(r.taoLuc).getTime() + DT_HAN_GIO * 3600e3), TZ, "yyyy-MM-dd'T'HH:mm:ss") + '+07:00'
  };
}

/* Số đơn hẹn lấy theo từng tiếng: key "yyyy-MM-ddTHH" (tính cả vài tiếng trước để xét giặt chồng nhau) */
function khungGioDem_() {
  const fromKey = hk_(Date.now() - 12 * 3600e3);
  const dem = {};
  const add = function (hen) { const k = String(hen || '').slice(0, 13); if (k.length === 13 && k >= fromKey) dem[k] = (dem[k] || 0) + 1; };
  table_(SH.DH).rows.forEach(function (o) { if (o.trangThai === 'dang_giat' || o.trangThai === 'cho_lay') add(o.henLay); });
  dtCho_(dtSheet_()).forEach(function (r) { add(r.henLay); });
  return dem;
}
function khungGioNguong_(s) {
  const may = Math.max(1, Math.min(50, +s.soMay || 5));
  return { soMay: may, hoiDong: Math.max(1, may - 2), dong: may, gioGiat: gioGiat_(s) };
}
/* Số đơn đang giặt cùng lúc cao nhất trong G tiếng trước giờ hẹn key.
   Đơn hẹn lấy lúc P chiếm máy trong các tiếng P-G … P-1. */
function khungGioChong_(dem, key, G) {
  const t0 = new Date(key + ':00:00+07:00').getTime(); let peak = 0;
  for (let j = 1; j <= G; j++) {
    const H = t0 - j * 3600e3; let n = 0;
    for (let i = 1; i <= G; i++) n += dem[hk_(H + i * 3600e3)] || 0;
    if (n > peak) peak = n;
  }
  return peak;
}
/* Mức độ đông cho 7 ngày tới: key giờ → 1 (hơi đông) / 2 (đông). Khách chỉ thấy mức, không thấy số đơn */
function khungGioMuc_(s) {
  const g = khungGioNguong_(s); const dem = khungGioDem_(); const out = {};
  if (!Object.keys(dem).length) return out;
  const start = Math.floor(Date.now() / 3600e3) * 3600e3;
  for (let h = 0; h < 7 * 24; h++) {
    const k = hk_(start + h * 3600e3);
    const n = khungGioChong_(dem, k, g.gioGiat);
    if (n >= g.dong) out[k] = 2; else if (n >= g.hoiDong) out[k] = 1;
  }
  return out;
}

function dtEmailChu_(r, s) {
  try {
    const to = Session.getEffectiveUser().getEmail();
    if (!to) return;
    const hen = r.henLay ? Utilities.formatDate(new Date(r.henLay), TZ, 'HH:mm dd/MM') : 'chưa chọn';
    MailApp.sendEmail({
      to: to,
      subject: 'Khách đặt gửi đồ: ' + r.tenKhach + ' – hẹn lấy ' + hen,
      htmlBody: '<div style="font-family:Arial,sans-serif;font-size:15px">' +
        '<p><b>' + esc_(r.tenKhach) + '</b> (' + esc_(r.maKH) + ', SĐT ••••' + esc_(String(r.sdt).slice(-3)) + ') vừa đặt đơn gửi đồ trên app thành viên.</p>' +
        '<p>Hẹn lấy: <b>' + esc_(hen) + '</b>' + (r.ghiChu ? '<br>Ghi chú: ' + esc_(r.ghiChu) : '') + '</p>' +
        '<p style="color:#64748b;font-size:13px">Khách mang đồ đến: quét thẻ QR thành viên ở tab Nhận đồ, app quầy tự điền sẵn thông tin. ' +
        'Đơn tự hết hạn sau ' + DT_HAN_GIO + ' giờ nếu khách không mang đồ đến.</p></div>',
      name: s.tenTiem || 'GIẶT SẤY Y.HOUSE'
    });
  } catch (e) { /* hết hạn mức email: bỏ qua, app quầy vẫn hiện */ }
}

function dtHenHopLe_(hen, s) {
  const v = clean_(hen);
  if (!v) throw new Error('Chọn giờ bạn muốn lấy đồ');
  const d = new Date(v);
  if (isNaN(d.getTime())) throw new Error('Giờ hẹn lấy không hợp lệ');
  const G = gioGiat_(s);
  if (d.getTime() < Date.now() + G * 3600e3 - 5 * 60e3) throw new Error('Mỗi đơn cần khoảng ' + G + ' tiếng để giặt sấy – chọn giờ lấy sau thời điểm hiện tại ít nhất ' + G + ' tiếng');
  if (d.getTime() > Date.now() + 7 * 24 * 3600e3) throw new Error('Chỉ hẹn lấy trong vòng 7 ngày tới');
  return v;
}

/* ---------- App thành viên ---------- */
API.kh_dattruoc_tao = function (req, s) {
  const m = memberByToken_(req.token).m;
  const t = dtSheet_();
  if (dtCho_(t).some(function (r) { return r.maKH === m.maKH; })) throw new Error('Bạn đang có 1 đơn gửi đồ chờ mang đến. Hủy đơn đó trước nếu muốn đặt lại.');
  const r = {
    id: 'DT' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + Math.floor(Math.random() * 90 + 10),
    taoLuc: now_(), maKH: m.maKH, tenKhach: m.hoTen, sdt: m.sdt,
    henLay: dtHenHopLe_(req.henLay, s), ghiChu: clean_(req.ghiChu).slice(0, 300), trangThai: 'cho', maDon: '', xuLyLuc: ''
  };
  save_(t, r);
  dtEmailChu_(r, s);
  return { datTruoc: dtView_(r), khungGio: khungGioMuc_(s), gioGiat: gioGiat_(s) };
};

API.kh_dattruoc_huy = function (req, s) {
  const m = memberByToken_(req.token).m;
  const t = dtSheet_();
  const r = t.rows.find(function (x) { return x.id === req.id && x.maKH === m.maKH; });
  if (!r || r.trangThai !== 'cho') throw new Error('Đơn này không còn chờ – hãy tải lại trang');
  r.trangThai = 'da_huy'; r.xuLyLuc = now_(); save_(t, r);
  return { datTruoc: null, khungGio: khungGioMuc_(s) };
};

/* ---------- App quầy ---------- */
API.nv_dattruoc_huy = function (req) {
  const t = dtSheet_();
  const r = t.rows.find(function (x) { return x.id === req.id; });
  if (!r || r.trangThai !== 'cho') throw new Error('Đơn đặt trước này không còn chờ');
  r.trangThai = 'da_huy'; r.xuLyLuc = now_(); save_(t, r);
  return { datTruoc: dtCho_(t).map(dtView_) };
};

/* Bọc các chức năng có sẵn: thêm dữ liệu đặt trước + khung giờ, đánh dấu đã nhận khi tạo đơn */
(function () {
  const wrap = function (name, after) {
    const fn = API[name];
    if (typeof fn !== 'function' || fn._dt) return;
    const w = function (req, s) { return after(fn(req, s), req, s); };
    w._dt = true; API[name] = w;
  };
  wrap('kh_thongtin', function (d, req, s) {
    try {
      const m = memberByToken_(req.token).m;
      const r = dtCho_(dtSheet_()).find(function (x) { return x.maKH === m.maKH; });
      d.datTruoc = r ? dtView_(r) : null;
      d.khungGio = khungGioMuc_(s); d.gioGiat = gioGiat_(s);
    } catch (e) { /* không làm hỏng màn chính */ }
    return d;
  });
  wrap('nv_khoidong', function (d, req, s) {
    try {
      d.datTruoc = dtCho_(dtSheet_()).map(dtView_).sort(function (a, b) { return String(a.henLay).localeCompare(String(b.henLay)); });
      d.khungGio = khungGioDem_(); d.nguongKhungGio = khungGioNguong_(s);
    } catch (e) { /* bỏ qua */ }
    return d;
  });
  wrap('nv_taodon', function (o, req) {
    try {
      if (o && o.maDon && (req.maDat || o.maKH)) {
        const t = dtSheet_();
        const r = dtCho_(t).find(function (x) { return req.maDat ? x.id === req.maDat : x.maKH === o.maKH; });
        if (r) { r.trangThai = 'da_nhan'; r.maDon = String(o.maDon); r.xuLyLuc = now_(); save_(t, r); }
      }
    } catch (e) { /* đơn đã tạo xong, không báo lỗi */ }
    return o;
  });
})();
