/**
 * GIẶT SẤY Y.HOUSE – Backend (Google Apps Script + Google Sheets)
 * ---------------------------------------------------------------
 * - Dữ liệu lưu trong 4 trang: CaiDat, BangGia, ThanhVien, DonHang
 * - App quầy (quay.html) và app thành viên (index.html) gọi API này qua doPost
 * - Gửi email báo khách khi đơn được tính tiền (giặt xong)
 *
 * Lần đầu: chạy hàm caiDatBanDau() trong trình soạn thảo để tạo các trang và cấp quyền.
 */

const TZ = 'Asia/Ho_Chi_Minh';
const SH = { CD: 'CaiDat', BG: 'BangGia', TV: 'ThanhVien', DH: 'DonHang' };
const COLS = {
  CaiDat: ['key', 'value', 'moTa'],
  BangGia: ['id', 'ten', 'gia', 'donVi', 'dangBan', 'thuTu'],
  ThanhVien: ['maKH', 'hoTen', 'sdt', 'email', 'matKhauHash', 'salt', 'token', 'ngayDangKy', 'soLanTichLuy', 'soLanDaDoi', 'ghiChu'],
  DonHang: ['maDon', 'taoLuc', 'loaiKhach', 'maKH', 'tenKhach', 'sdt', 'email', 'dichVuDuKien', 'kgUocTinh', 'tamTinh',
    'ghiChu', 'trangThai', 'chiTiet', 'tamTinhCuoi', 'uuDai', 'giamGia', 'thanhTien', 'thanhToanLuc', 'nhanDoLuc',
    'no', 'traNoLuc', 'emailDaGui', 'tichLuy', 'henLay', 'phuThu']
};
const DEFAULT_SETTINGS = [
  ['tenTiem', 'GIẶT SẤY Y.HOUSE', 'Tên tiệm (hiện trên app, phiếu thu, email)'],
  ['diaChi', '', 'Địa chỉ tiệm'],
  ['sdtTiem', '', 'Số điện thoại tiệm'],
  ['pinNhanVien', '1234', 'Mã PIN đăng nhập app quầy'],
  ['soLanTichLuy', '5', 'Giặt đủ bao nhiêu lần thì lần kế tiếp được ưu đãi'],
  ['loaiUuDai', 'kg', 'kg = tặng số kg; phantram = giảm %'],
  ['giaTriUuDai', '2', 'Số kg được tặng hoặc số % được giảm'],
  ['kgToiThieu', '0', 'Đơn từ bao nhiêu kg mới được tính 1 lần (0 = đơn nào cũng tính)'],
  ['giaToiThieu', '30000', 'Giá tối thiểu 1 lần giặt (đ): tiền dịch vụ thấp hơn mức này thì tính bằng mức này (0 = không áp)'],
  ['maDonTiepTheo', '1', 'Số của đơn kế tiếp'],
  ['maKHTiepTheo', '1', 'Số của thành viên kế tiếp'],
  ['khoGiay', '80', 'Khổ giấy máy in hóa đơn: 80 hoặc 58 (mm)'],
  ['nganHang', '', 'Mã ngân hàng cho VietQR, VD: VCB, MB, TCB, ACB, BIDV'],
  ['soTaiKhoan', '', 'Số tài khoản nhận chuyển khoản'],
  ['chuTaiKhoan', '', 'Tên chủ tài khoản'],
  ['loiCamOn', 'Cảm ơn quý khách! Hẹn gặp lại.', 'Dòng cuối phiếu thu']
];
const EDITABLE_SETTINGS = ['tenTiem', 'diaChi', 'sdtTiem', 'soLanTichLuy', 'loaiUuDai', 'giaTriUuDai', 'kgToiThieu',
  'giaToiThieu', 'maDonTiepTheo', 'khoGiay', 'nganHang', 'soTaiKhoan', 'chuTaiKhoan', 'loiCamOn'];

/* ============================ CÀI ĐẶT BAN ĐẦU ============================ */

function caiDatBanDau() {
  const ss = ss_();
  Object.keys(COLS).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const cols = COLS[name];
    if (sh.getMaxColumns() < cols.length) sh.insertColumnsAfter(sh.getMaxColumns(), cols.length - sh.getMaxColumns());
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@');
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#cffafe');
    sh.setFrozenRows(1);
  });
  const cd = ss.getSheetByName(SH.CD);
  if (cd.getLastRow() < 2) {
    cd.getRange(2, 1, DEFAULT_SETTINGS.length, 3).setValues(DEFAULT_SETTINGS);
  } else {
    const keys = cd.getRange(2, 1, cd.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); });
    DEFAULT_SETTINGS.filter(function (r) { return keys.indexOf(r[0]) < 0; }).forEach(function (r) { cd.appendRow(r); });
  }
  const bg = ss.getSheetByName(SH.BG);
  if (bg.getLastRow() < 2) bg.getRange(2, 1, 1, 6).setValues([['DV1', 'Giặt sấy quần áo', '13000', 'kg', '1', '1']]);
  // Xóa trang trống mặc định nếu còn
  ss.getSheets().forEach(function (sh) {
    if (Object.keys(COLS).indexOf(sh.getName()) < 0 && sh.getLastRow() === 0 && ss.getSheets().length > 4) ss.deleteSheet(sh);
  });
  return 'Đã cài đặt xong';
}

/** Gửi thử 1 email cho chính chủ tài khoản – dùng để cấp quyền gửi email */
function guiEmailThu() {
  const to = Session.getActiveUser().getEmail();
  MailApp.sendEmail(to, 'Thử gửi email – ' + settings_().tenTiem, 'Email thử từ app quản lý tiệm giặt. Nếu bạn nhận được thư này, chức năng báo khách đã sẵn sàng.');
  return 'Đã gửi tới ' + to;
}

/* ================================ API ================================ */

function doGet() {
  return json_({ ok: true, app: 'GIẶT SẤY Y.HOUSE API', time: now_() });
}

function doPost(e) {
  let req = {};
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ' });
  }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    if (!ss_().getSheetByName(SH.CD)) caiDatBanDau();
    const fn = API[req.action];
    if (!fn) throw new Error('Không có chức năng: ' + req.action);
    const s = settings_();
    if (String(req.action).indexOf('nv_') === 0) checkPin_(req.pin, s);
    return json_({ ok: true, data: fn(req, s) });
  } catch (err) {
    return json_({ ok: false, error: (err && err.message) || String(err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) { /* ignore */ }
  }
}

function checkPin_(pin, s) {
  const cache = CacheService.getScriptCache();
  const fails = +(cache.get('pinFail') || 0);
  if (fails >= 20) throw new Error('Nhập sai PIN quá nhiều lần. Vui lòng thử lại sau 10 phút.');
  if (String(pin || '') !== String(s.pinNhanVien)) {
    cache.put('pinFail', String(fails + 1), 600);
    throw new Error('Sai mã PIN');
  }
}

const API = {
  /* ---------- Công khai ---------- */
  public_info: function (req, s) {
    return { cuaHang: publicSettings_(s), bangGia: services_(false) };
  },

  /* ---------- App thành viên ---------- */
  kh_dangky: function (req, s) {
    const hoTen = clean_(req.hoTen), sdt = digits_(req.sdt), email = clean_(req.email), mk = String(req.matKhau || '');
    validateMember_(hoTen, sdt, email);
    if (mk.length < 6) throw new Error('Mật khẩu cần ít nhất 6 ký tự');
    const t = table_(SH.TV);
    if (t.rows.some(function (r) { return r.sdt === sdt; })) {
      throw new Error('Số điện thoại này đã là thành viên. Hãy đăng nhập (nếu tiệm tạo giúp, mật khẩu ban đầu là 6 số cuối SĐT).');
    }
    const m = newMember_(t, s, hoTen, sdt, email, mk, true);
    linkWalkins_(m);
    return { token: m.token, thanhVien: memberView_(m, s) };
  },

  kh_dangnhap: function (req, s) {
    const sdt = digits_(req.sdt);
    const t = table_(SH.TV);
    const m = t.rows.find(function (r) { return r.sdt === sdt; });
    if (!m || hash_(String(req.matKhau || ''), m.salt) !== m.matKhauHash) throw new Error('Sai số điện thoại hoặc mật khẩu');
    if (!m.token) { m.token = Utilities.getUuid(); save_(t, m); }
    return { token: m.token, thanhVien: memberView_(m, s) };
  },

  kh_thongtin: function (req, s) {
    const m = memberByToken_(req.token).m;
    const orders = table_(SH.DH).rows
      .filter(function (o) { return o.maKH === m.maKH && o.trangThai !== 'da_huy'; })
      .map(orderView_)
      .sort(function (a, b) { return b.maDon - a.maDon; });
    return { thanhVien: memberView_(m, s), donHang: orders, cuaHang: publicSettings_(s), bangGia: services_(false) };
  },

  kh_capnhat: function (req, s) {
    const x = memberByToken_(req.token);
    const hoTen = clean_(req.hoTen), email = clean_(req.email);
    validateMember_(hoTen, x.m.sdt, email);
    x.m.hoTen = hoTen; x.m.email = email;
    save_(x.t, x.m);
    return memberView_(x.m, s);
  },

  kh_doimatkhau: function (req, s) {
    const x = memberByToken_(req.token);
    if (hash_(String(req.matKhauCu || ''), x.m.salt) !== x.m.matKhauHash) throw new Error('Mật khẩu hiện tại không đúng');
    const moi = String(req.matKhauMoi || '');
    if (moi.length < 6) throw new Error('Mật khẩu mới cần ít nhất 6 ký tự');
    x.m.salt = Utilities.getUuid().slice(0, 8);
    x.m.matKhauHash = hash_(moi, x.m.salt);
    x.m.token = Utilities.getUuid();
    save_(x.t, x.m);
    return { token: x.m.token };
  },

  /* ---------- App quầy (cần PIN) ---------- */
  nv_dangnhap: function (req, s) {
    return { cuaHang: staffSettings_(s), bangGia: services_(true), tongQuan: overview_() };
  },

  nv_tongquan: function () { return overview_(); },

  nv_timkhach: function (req, s) {
    const q = String(req.q || '').trim();
    if (!q) return [];
    return table_(SH.TV).rows.filter(function (m) { return matchMember_(m, q); }).slice(0, 20)
      .map(function (m) { return memberView_(m, s); });
  },

  nv_dsthanhvien: function (req, s) {
    const orders = table_(SH.DH).rows.filter(function (o) { return o.trangThai !== 'da_huy'; });
    return table_(SH.TV).rows.map(function (m) {
      const v = memberView_(m, s);
      const mine = orders.filter(function (o) { return o.maKH === m.maKH; });
      v.soDon = mine.length;
      v.lanCuoi = mine.reduce(function (a, o) { return o.taoLuc > a ? o.taoLuc : a; }, '');
      v.dangNo = mine.some(function (o) { return o.no === '1'; });
      return v;
    }).sort(function (a, b) { return (b.lanCuoi || b.ngayDangKy) > (a.lanCuoi || a.ngayDangKy) ? 1 : -1; });
  },

  nv_taothanhvien: function (req, s) {
    const hoTen = clean_(req.hoTen), sdt = digits_(req.sdt), email = clean_(req.email);
    validateMember_(hoTen, sdt, email);
    const t = table_(SH.TV);
    const dup = t.rows.find(function (r) { return r.sdt === sdt; });
    if (dup) throw new Error('SĐT này đã là thành viên: ' + dup.hoTen + ' (' + dup.maKH + ')');
    const m = newMember_(t, s, hoTen, sdt, email, sdt.slice(-6), false);
    const linked = linkWalkins_(m);
    return { thanhVien: memberView_(m, s), matKhauMacDinh: sdt.slice(-6), donDaGan: linked };
  },

  nv_suathanhvien: function (req, s) {
    const t = table_(SH.TV);
    const m = t.rows.find(function (r) { return r.maKH === req.maKH; });
    if (!m) throw new Error('Không tìm thấy thành viên');
    const hoTen = clean_(req.hoTen), sdt = digits_(req.sdt), email = clean_(req.email);
    validateMember_(hoTen, sdt, email);
    if (sdt !== m.sdt && t.rows.some(function (r) { return r.sdt === sdt; })) throw new Error('SĐT mới đã thuộc về thành viên khác');
    m.hoTen = hoTen; m.sdt = sdt; m.email = email; m.ghiChu = clean_(req.ghiChu);
    let matKhauMoi = '';
    if (req.datLaiMatKhau) {
      matKhauMoi = sdt.slice(-6);
      m.salt = Utilities.getUuid().slice(0, 8);
      m.matKhauHash = hash_(matKhauMoi, m.salt);
      m.token = '';
    }
    save_(t, m);
    // cập nhật tên/SĐT/email trên các đơn chưa nhận
    const dt = table_(SH.DH);
    dt.rows.forEach(function (o) {
      if (o.maKH === m.maKH && o.trangThai !== 'da_nhan') { o.tenKhach = m.hoTen; o.sdt = m.sdt; o.email = m.email; save_(dt, o); }
    });
    return { thanhVien: memberView_(m, s), matKhauMoi: matKhauMoi };
  },

  nv_khach: function (req, s) {
    const m = table_(SH.TV).rows.find(function (r) { return r.maKH === req.maKH; });
    if (!m) throw new Error('Không tìm thấy thành viên');
    const orders = table_(SH.DH).rows.filter(function (o) { return o.maKH === m.maKH; }).map(orderView_)
      .sort(function (a, b) { return b.maDon - a.maDon; });
    return { thanhVien: memberView_(m, s), donHang: orders };
  },

  nv_vanglai: function () {
    const groups = {};
    table_(SH.DH).rows.forEach(function (o) {
      if (o.loaiKhach !== 'vanglai' || o.trangThai === 'da_huy') return;
      const key = o.sdt ? 'p' + o.sdt : 'n' + norm_(o.tenKhach);
      const g = groups[key] || (groups[key] = { tenKhach: o.tenKhach, sdt: o.sdt, email: o.email, soDon: 0, tongTien: 0, lanCuoi: '', dsDon: [], dangNo: false });
      g.soDon++;
      g.tongTien += +o.thanhTien || 0;
      if (o.taoLuc > g.lanCuoi) { g.lanCuoi = o.taoLuc; g.tenKhach = o.tenKhach; if (o.email) g.email = o.email; }
      if (o.no === '1') g.dangNo = true;
      g.dsDon.push(+o.maDon);
    });
    return Object.keys(groups).map(function (k) { return groups[k]; })
      .sort(function (a, b) { return b.lanCuoi > a.lanCuoi ? 1 : -1; });
  },

  nv_taodon: function (req, s) {
    const loai = req.loaiKhach === 'thanhvien' ? 'thanhvien' : 'vanglai';
    let maKH = '', ten = '', sdt = '', email = '';
    if (loai === 'thanhvien') {
      const m = table_(SH.TV).rows.find(function (r) { return r.maKH === req.maKH; });
      if (!m) throw new Error('Chưa chọn thành viên');
      maKH = m.maKH; ten = m.hoTen; sdt = m.sdt; email = m.email;
    } else {
      ten = clean_(req.tenKhach); sdt = digits_(req.sdt); email = clean_(req.email);
      if (!ten) throw new Error('Vui lòng nhập tên khách');
      if (email && !isEmail_(email)) throw new Error('Email không hợp lệ');
    }
    const svs = services_(true);
    const sv = svs.find(function (x) { return x.id === req.dichVuId; }) ||
      svs.find(function (x) { return x.dangBan && x.donVi === 'kg'; }) || svs.find(function (x) { return x.dangBan; }) || svs[0];
    const kg = Math.max(0, round2_(+req.kgUocTinh || 0));
    const n = Math.max(1, +s.maDonTiepTheo || 1);
    const t = table_(SH.DH);
    const o = {
      maDon: String(n), taoLuc: now_(), loaiKhach: loai, maKH: maKH, tenKhach: ten, sdt: sdt, email: email,
      dichVuDuKien: sv ? sv.id : '', kgUocTinh: kg ? String(kg) : '', tamTinh: String(sv && kg ? Math.round(kg * sv.gia) : 0),
      ghiChu: clean_(req.ghiChu), trangThai: 'dang_giat', henLay: clean_(req.henLay)
    };
    save_(t, o);
    setSetting_(s, 'maDonTiepTheo', n + 1);
    return orderView_(o);
  },

  nv_donhang: function () {
    const orders = table_(SH.DH).rows.map(orderView_).sort(function (a, b) { return b.maDon - a.maDon; }).slice(0, 800);
    return { donHang: orders, tongQuan: overview_() };
  },

  nv_xemdon: function (req, s) {
    const o = findOrder_(table_(SH.DH), req.maDon);
    let tv = null;
    if (o.maKH) {
      const m = table_(SH.TV).rows.find(function (r) { return r.maKH === o.maKH; });
      if (m) tv = memberView_(m, s);
    }
    return { don: orderView_(o), thanhVien: tv };
  },

  nv_thanhtoan: function (req, s) {
    const t = table_(SH.DH);
    const o = findOrder_(t, req.maDon);
    if (o.trangThai === 'da_huy') throw new Error('Đơn này đã hủy');
    if (o.trangThai === 'da_nhan') throw new Error('Khách đã nhận đồ, không sửa đơn được nữa');
    const svs = services_(true);
    const lines = (req.chiTiet || []).map(function (l) {
      const sv = svs.find(function (x) { return x.id === l.id; });
      const sl = round2_(+l.soLuong || 0);
      if (!sv || sl <= 0) return null;
      return { id: sv.id, ten: sv.ten, donVi: sv.donVi, gia: sv.gia, soLuong: sl, thanhTien: Math.round(sv.gia * sl) };
    }).filter(Boolean);
    if (!lines.length) throw new Error('Nhập ít nhất 1 dịch vụ có số lượng lớn hơn 0');
    const tamTinh = lines.reduce(function (a, l) { return a + l.thanhTien; }, 0);
    // Giá tối thiểu 1 lần giặt: tiền dịch vụ chưa đủ thì bù lên cho đủ (áp TRƯỚC ưu đãi để quà tặng giữ nguyên giá trị)
    const giaMin = giaToiThieu_(s);
    const phuThu = tamTinh > 0 && tamTinh < giaMin ? giaMin - tamTinh : 0;
    const tinhTien = tamTinh + phuThu;

    let tvT = null, m = null;
    if (o.loaiKhach === 'thanhvien' && o.maKH) {
      tvT = table_(SH.TV);
      m = tvT.rows.find(function (r) { return r.maKH === o.maKH; }) || null;
    }
    if (m) revertLoyalty_(o, m, s);
    const r = computeReward_(lines, tinhTien, m, s, req.apDungUuDai !== false);

    o.chiTiet = JSON.stringify(lines);
    o.tamTinhCuoi = String(tamTinh);
    o.uuDai = r.text;
    o.giamGia = String(r.giam);
    o.phuThu = String(phuThu);
    o.thanhTien = String(Math.max(0, tinhTien - r.giam));
    o.ghiChu = minNote_(o.ghiChu, phuThu, giaMin);
    o.tichLuy = r.tichLuy;
    if (m) { m.soLanTichLuy = String(r.soLanMoi); m.soLanDaDoi = String(r.soLanDaDoiMoi); save_(tvT, m); }

    const lanDau = o.trangThai === 'dang_giat';
    o.trangThai = 'cho_lay';
    if (lanDau || !o.thanhToanLuc) o.thanhToanLuc = now_();
    save_(t, o);

    let email = '';
    if (lanDau) {
      if (o.email && o.emailDaGui !== '1') {
        email = sendDoneEmail_(o, s);
        if (email === 'ok') { o.emailDaGui = '1'; save_(t, o); }
      } else if (!o.email) {
        email = 'khong_co_email';
      }
    }
    return { don: orderView_(o), email: email, thanhVien: m ? memberView_(m, s) : null, tongQuan: overview_() };
  },

  nv_guilaiemail: function (req, s) {
    const t = table_(SH.DH);
    const o = findOrder_(t, req.maDon);
    if (!o.email) throw new Error('Đơn này không có email khách');
    if (o.trangThai === 'dang_giat') throw new Error('Đơn chưa tính tiền');
    const kq = sendDoneEmail_(o, s);
    if (kq !== 'ok') throw new Error(kq);
    o.emailDaGui = '1';
    save_(t, o);
    return true;
  },

  nv_nhando: function (req) {
    const t = table_(SH.DH);
    const o = findOrder_(t, req.maDon);
    if (o.trangThai !== 'cho_lay') throw new Error('Chỉ đơn đã giặt xong (chờ lấy) mới giao cho khách được');
    o.trangThai = 'da_nhan';
    o.nhanDoLuc = now_();
    o.no = req.no ? '1' : '';
    save_(t, o);
    return { don: orderView_(o), tongQuan: overview_() };
  },

  nv_no: function (req) {
    const t = table_(SH.DH);
    const o = findOrder_(t, req.maDon);
    if (o.trangThai !== 'da_nhan') throw new Error('Chỉ ghi nợ cho đơn khách đã nhận đồ');
    if (req.no) { o.no = '1'; o.traNoLuc = ''; } else { o.no = ''; o.traNoLuc = now_(); }
    save_(t, o);
    return { don: orderView_(o), tongQuan: overview_() };
  },

  nv_huydon: function (req) {
    const t = table_(SH.DH);
    const o = findOrder_(t, req.maDon);
    if (o.trangThai !== 'dang_giat') throw new Error('Chỉ hủy được đơn đang giặt (chưa tính tiền)');
    o.trangThai = 'da_huy';
    save_(t, o);
    return { don: orderView_(o), tongQuan: overview_() };
  },

  nv_luubanggia: function (req) {
    const t = table_(SH.BG);
    const list = req.bangGia || [];
    let maxId = t.rows.reduce(function (a, r) { return Math.max(a, +(String(r.id).replace(/\D/g, '')) || 0); }, 0);
    const rows = list.filter(function (x) { return clean_(x.ten); }).map(function (x, i) {
      let id = x.id;
      if (!id) { maxId++; id = 'DV' + maxId; }
      return [id, clean_(x.ten), String(Math.max(0, Math.round(+x.gia || 0))), clean_(x.donVi) || 'kg', x.dangBan === false ? '' : '1', String(i + 1)];
    });
    if (!rows.length) throw new Error('Bảng giá cần ít nhất 1 dịch vụ');
    const last = t.sh.getLastRow();
    if (last >= 2) t.sh.getRange(2, 1, last - 1, t.cols.length).clearContent();
    t.sh.getRange(2, 1, rows.length, t.cols.length).setNumberFormat('@').setValues(rows);
    return services_(true);
  },

  nv_luucaidat: function (req, s) {
    const c = req.caiDat || {};
    if (c.soLanTichLuy !== undefined && !(+c.soLanTichLuy >= 1)) throw new Error('Số lần tích lũy phải từ 1 trở lên');
    if (c.maDonTiepTheo !== undefined && !(+c.maDonTiepTheo >= 1)) throw new Error('Số đơn kế tiếp không hợp lệ');
    if (c.giaToiThieu !== undefined) {
      if (!(+c.giaToiThieu >= 0)) throw new Error('Giá tối thiểu không hợp lệ');
      c.giaToiThieu = String(Math.round(+c.giaToiThieu));
    }
    EDITABLE_SETTINGS.forEach(function (k) {
      if (c[k] !== undefined && c[k] !== null) setSetting_(s, k, clean_(c[k]));
    });
    if (req.pinMoi) {
      if (!/^\d{4,8}$/.test(String(req.pinMoi))) throw new Error('PIN mới phải gồm 4–8 chữ số');
      setSetting_(s, 'pinNhanVien', String(req.pinMoi));
    }
    return staffSettings_(s);
  }
};

/* ============================== NGHIỆP VỤ ============================== */

function computeReward_(lines, tamTinh, m, s, apDung) {
  const N = Math.max(1, +s.soLanTichLuy || 5);
  const loai = s.loaiUuDai || 'kg';
  const v = +s.giaTriUuDai || 0;
  const kgMin = +s.kgToiThieu || 0;
  const res = { giam: 0, text: '', tichLuy: '', soLanMoi: m ? (+m.soLanTichLuy || 0) : 0, soLanDaDoiMoi: m ? (+m.soLanDaDoi || 0) : 0 };
  if (!m) return res;
  const tongKg = lines.filter(function (l) { return l.donVi === 'kg'; }).reduce(function (a, l) { return a + l.soLuong; }, 0);
  if (res.soLanMoi >= N) {
    if (apDung && v > 0) {
      let giam = 0, text = '';
      if (loai === 'phantram') {
        giam = Math.round(tamTinh * v / 100);
        text = 'Ưu đãi lần thứ ' + (N + 1) + ': giảm ' + v + '%';
      } else {
        const kgLine = lines.find(function (l) { return l.donVi === 'kg'; });
        if (kgLine) {
          const kg = Math.min(v, kgLine.soLuong);
          giam = Math.round(kg * kgLine.gia);
          text = 'Ưu đãi lần thứ ' + (N + 1) + ': tặng ' + fmtNum_(kg) + 'kg';
        }
      }
      if (giam > 0) {
        res.giam = Math.min(giam, tamTinh);
        res.text = text;
        res.tichLuy = 'doi';
        res.soLanMoi = 0;
        res.soLanDaDoiMoi += 1;
      }
    }
    return res;
  }
  if (kgMin <= 0 || tongKg >= kgMin) { res.soLanMoi += 1; res.tichLuy = 'cong'; }
  return res;
}

/** Giá tối thiểu 1 lần giặt (đ). Chưa có dòng giaToiThieu trong CaiDat thì mặc định 30.000đ; 0 = không áp. */
function giaToiThieu_(s) {
  if (s.giaToiThieu === undefined || s.giaToiThieu === '') return 30000;
  return Math.max(0, Math.round(+s.giaToiThieu || 0));
}

const MIN_NOTE_RE = /\s*·?\s*Giá tối thiểu một lần giặt là [\d.]+đ/g;
/** Thêm/bỏ dòng "Giá tối thiểu…" trong ghi chú đơn, giữ nguyên ghi chú nhân viên, không ghi trùng khi sửa cân. */
function minNote_(ghiChu, phuThu, giaMin) {
  let n = String(ghiChu || '').replace(MIN_NOTE_RE, '').replace(/^\s*·\s*/, '').trim();
  if (phuThu > 0) n = (n ? n + ' · ' : '') + 'Giá tối thiểu một lần giặt là ' + money_(giaMin);
  return n;
}

function revertLoyalty_(o, m, s) {
  const N = Math.max(1, +s.soLanTichLuy || 5);
  if (o.tichLuy === 'cong') m.soLanTichLuy = String(Math.max(0, (+m.soLanTichLuy || 0) - 1));
  else if (o.tichLuy === 'doi') { m.soLanTichLuy = String(N); m.soLanDaDoi = String(Math.max(0, (+m.soLanDaDoi || 0) - 1)); }
  o.tichLuy = '';
}

function newMember_(t, s, hoTen, sdt, email, matKhau, withToken) {
  const n = Math.max(+s.maKHTiepTheo || 1, t.rows.length + 1);
  const salt = Utilities.getUuid().slice(0, 8);
  const m = {
    maKH: 'YH' + String(n).padStart(4, '0'), hoTen: hoTen, sdt: sdt, email: email, salt: salt,
    matKhauHash: hash_(matKhau, salt), token: withToken ? Utilities.getUuid() : '', ngayDangKy: now_(),
    soLanTichLuy: '0', soLanDaDoi: '0', ghiChu: ''
  };
  save_(t, m);
  setSetting_(s, 'maKHTiepTheo', n + 1);
  return m;
}

/** Gắn các đơn khách vãng lai trước đây (cùng SĐT) vào thành viên mới */
function linkWalkins_(m) {
  if (!m.sdt) return 0;
  const t = table_(SH.DH);
  let n = 0;
  t.rows.forEach(function (o) {
    if (o.loaiKhach === 'vanglai' && o.sdt === m.sdt) {
      o.loaiKhach = 'thanhvien'; o.maKH = m.maKH; o.tenKhach = m.hoTen;
      if (m.email && !o.email) o.email = m.email;
      save_(t, o); n++;
    }
  });
  return n;
}

function matchMember_(m, q) {
  const raw = String(q || '').trim();
  if (!raw) return false;
  const code = raw.toUpperCase().replace(/^YHOUSE:/, '').trim();
  if (m.maKH === code) return true;
  const d = digits_(raw);
  const name = norm_(raw.replace(/[\d\-\.\,]+/g, ' ')).replace(/\s+/g, ' ').trim();
  if (!name && !d) return false;
  const nameOk = !name || norm_(m.hoTen).indexOf(name) >= 0;
  const digitOk = !d || (d.length >= 3 && m.sdt.indexOf(d) >= 0);
  return nameOk && digitOk;
}

function overview_() {
  const today = today_();
  const r = { dangGiat: 0, choLay: 0, dangNo: 0, tienNo: 0, donHomNay: 0, doanhThuHomNay: 0 };
  table_(SH.DH).rows.forEach(function (o) {
    if (o.trangThai === 'da_huy') return;
    if (o.trangThai === 'dang_giat') r.dangGiat++;
    if (o.trangThai === 'cho_lay') r.choLay++;
    if (o.no === '1') { r.dangNo++; r.tienNo += +o.thanhTien || 0; }
    if (String(o.taoLuc).slice(0, 10) === today) r.donHomNay++;
    if (String(o.thanhToanLuc).slice(0, 10) === today) r.doanhThuHomNay += +o.thanhTien || 0;
  });
  return r;
}

function sendDoneEmail_(o, s) {
  try {
    if (!isEmail_(o.email)) return 'Email khách không hợp lệ';
    const v = orderView_(o);
    const rows = v.chiTiet.map(function (l) {
      return '<tr><td style="padding:8px 0;border-bottom:1px solid #e2e8f0">' + esc_(l.ten) +
        '<br><span style="color:#64748b;font-size:13px">' + fmtNum_(l.soLuong) + ' ' + esc_(l.donVi) + ' × ' + money_(l.gia) + '</span></td>' +
        '<td style="padding:8px 0;border-bottom:1px solid #e2e8f0;text-align:right;white-space:nowrap">' + money_(l.thanhTien) + '</td></tr>';
    }).join('');
    const minRow = v.phuThu > 0
      ? '<tr><td style="padding:6px 0">Bù đủ giá tối thiểu ' + money_(v.tamTinhCuoi + v.phuThu) + '/lần</td><td style="text-align:right">+' + money_(v.phuThu) + '</td></tr>' : '';
    const discount = v.giamGia > 0
      ? '<tr><td style="padding:6px 0;color:#0f766e">' + esc_(v.uuDai) + '</td><td style="text-align:right;color:#0f766e">−' + money_(v.giamGia) + '</td></tr>' : '';
    const contact = [s.diaChi, s.sdtTiem].filter(String).map(esc_).join(' · ');
    const html =
      '<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;color:#0f172a">' +
      '<div style="background:#3d9596;color:#fff;padding:18px 22px;border-radius:14px 14px 0 0">' +
      '<img src="https://ynq11.github.io/giat-say-yhouse/logo-white.png" alt="Yhouse" width="72" style="display:block;margin-bottom:8px">' +
      '<div style="font-size:13px;opacity:.85">' + esc_(s.tenTiem) + '</div>' +
      '<div style="font-size:22px;font-weight:bold;margin-top:4px">Đồ của bạn đã giặt xong! 🧺</div></div>' +
      '<div style="border:1px solid #e2e8f0;border-top:0;padding:20px 22px;border-radius:0 0 14px 14px">' +
      '<p>Chào <b>' + esc_(o.tenKhach) + '</b>,</p>' +
      '<p>Đơn <b>#' + esc_(o.maDon) + '</b> đã giặt sấy xong. Mời bạn ghé tiệm lấy đồ nhé.</p>' +
      '<table style="width:100%;border-collapse:collapse;font-size:15px">' + rows +
      '<tr><td style="padding:8px 0">Tạm tính</td><td style="text-align:right">' + money_(v.tamTinhCuoi) + '</td></tr>' + minRow + discount +
      '<tr><td style="padding:10px 0;font-weight:bold;font-size:17px">Cần thanh toán</td><td style="text-align:right;font-weight:bold;font-size:17px">' + money_(v.thanhTien) + '</td></tr>' +
      '</table>' +
      '<p style="background:#fef3c7;padding:10px 12px;border-radius:10px;font-size:14px">Khi đến lấy, bạn đưa mã thành viên trong app hoặc đọc <b>số đơn #' + esc_(o.maDon) + '</b> cho nhân viên.</p>' +
      (contact ? '<p style="color:#64748b;font-size:13px">' + contact + '</p>' : '') +
      '</div></div>';
    MailApp.sendEmail({
      to: o.email,
      subject: '[' + s.tenTiem + '] Đơn #' + o.maDon + ' đã giặt xong – mời bạn ghé lấy đồ',
      htmlBody: html,
      name: s.tenTiem
    });
    return 'ok';
  } catch (e) {
    return 'Lỗi gửi email: ' + e.message;
  }
}

/* =============================== DỮ LIỆU =============================== */

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function table_(name) {
  const sh = ss_().getSheetByName(name);
  const cols = COLS[name];
  if (sh.getLastColumn() < cols.length) {
    if (sh.getMaxColumns() < cols.length) sh.insertColumnsAfter(sh.getMaxColumns(), cols.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#cffafe');
  }
  const last = sh.getLastRow();
  const rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, cols.length).getValues().map(function (r, i) {
    const o = { _row: i + 2 };
    cols.forEach(function (c, j) { o[c] = r[j] === null || r[j] === undefined ? '' : String(r[j]); });
    return o;
  }).filter(function (o) { return o[cols[0]] !== ''; });
  return { sh: sh, cols: cols, rows: rows };
}

function save_(t, o) {
  const vals = [t.cols.map(function (c) { return o[c] === undefined || o[c] === null ? '' : String(o[c]); })];
  if (!o._row) {
    o._row = t.sh.getLastRow() + 1;
    if (o._row > t.sh.getMaxRows()) t.sh.insertRowsAfter(t.sh.getMaxRows(), 100);
    t.rows.push(o);
  }
  t.sh.getRange(o._row, 1, 1, t.cols.length).setNumberFormat('@').setValues(vals);
  return o;
}

function findOrder_(t, maDon) {
  const o = t.rows.find(function (r) { return String(r.maDon) === String(maDon); });
  if (!o) throw new Error('Không tìm thấy đơn #' + maDon);
  return o;
}

function memberByToken_(token) {
  if (!token) throw new Error('Vui lòng đăng nhập lại');
  const t = table_(SH.TV);
  const m = t.rows.find(function (r) { return r.token && r.token === token; });
  if (!m) throw new Error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
  return { t: t, m: m };
}

function settings_() {
  const t = table_(SH.CD);
  const s = {};
  t.rows.forEach(function (r) { s[r.key] = r.value; });
  Object.defineProperty(s, '_t', { value: t, enumerable: false });
  return s;
}

function setSetting_(s, key, value) {
  const r = s._t.rows.find(function (x) { return x.key === key; });
  if (r) { r.value = String(value); save_(s._t, r); }
  else save_(s._t, { key: key, value: String(value), moTa: '' });
  s[key] = String(value);
}

function publicSettings_(s) {
  return {
    tenTiem: s.tenTiem || 'GIẶT SẤY Y.HOUSE', diaChi: s.diaChi || '', sdtTiem: s.sdtTiem || '',
    soLanTichLuy: Math.max(1, +s.soLanTichLuy || 5), loaiUuDai: s.loaiUuDai || 'kg', giaTriUuDai: +s.giaTriUuDai || 0,
    kgToiThieu: +s.kgToiThieu || 0, giaToiThieu: giaToiThieu_(s), khoGiay: s.khoGiay || '80', nganHang: s.nganHang || '', soTaiKhoan: s.soTaiKhoan || '',
    chuTaiKhoan: s.chuTaiKhoan || '', loiCamOn: s.loiCamOn || ''
  };
}

function staffSettings_(s) {
  const p = publicSettings_(s);
  p.maDonTiepTheo = +s.maDonTiepTheo || 1;
  return p;
}

function services_(all) {
  return table_(SH.BG).rows
    .filter(function (r) { return r.id && (all || r.dangBan === '1'); })
    .map(function (r) { return { id: r.id, ten: r.ten, gia: +r.gia || 0, donVi: r.donVi || 'kg', dangBan: r.dangBan === '1', thuTu: +r.thuTu || 0 }; })
    .sort(function (a, b) { return a.thuTu - b.thuTu; });
}

function memberView_(m, s) {
  const N = Math.max(1, +s.soLanTichLuy || 5);
  const n = +m.soLanTichLuy || 0;
  return {
    maKH: m.maKH, hoTen: m.hoTen, sdt: m.sdt, email: m.email, ngayDangKy: m.ngayDangKy,
    soLanTichLuy: n, soLanDaDoi: +m.soLanDaDoi || 0, duocUuDai: n >= N, ghiChu: m.ghiChu || ''
  };
}

function orderView_(o) {
  let ct = [];
  try { ct = o.chiTiet ? JSON.parse(o.chiTiet) : []; } catch (e) { ct = []; }
  return {
    maDon: +o.maDon, taoLuc: o.taoLuc, loaiKhach: o.loaiKhach, maKH: o.maKH, tenKhach: o.tenKhach, sdt: o.sdt,
    email: o.email, dichVuDuKien: o.dichVuDuKien, kgUocTinh: +o.kgUocTinh || 0, tamTinh: +o.tamTinh || 0,
    ghiChu: o.ghiChu, trangThai: o.trangThai, chiTiet: ct, tamTinhCuoi: +o.tamTinhCuoi || 0, uuDai: o.uuDai || '',
    giamGia: +o.giamGia || 0, thanhTien: +o.thanhTien || 0, thanhToanLuc: o.thanhToanLuc || '', nhanDoLuc: o.nhanDoLuc || '',
    no: o.no === '1', traNoLuc: o.traNoLuc || '', emailDaGui: o.emailDaGui === '1', tichLuy: o.tichLuy || '',
    henLay: o.henLay || '', phuThu: +o.phuThu || 0
  };
}

/* =============================== TIỆN ÍCH =============================== */

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function now_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss") + '+07:00'; }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function digits_(x) { return String(x || '').replace(/\D/g, ''); }
function clean_(x) { return String(x === undefined || x === null ? '' : x).replace(/\s+/g, ' ').trim(); }
function round2_(x) { return Math.round((+x || 0) * 100) / 100; }
function isEmail_(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '')); }
function norm_(x) {
  return String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').trim();
}
function hash_(pw, salt) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8));
}
function money_(n) { return String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ'; }
function fmtNum_(n) { return String(round2_(n)).replace('.', ','); }
function esc_(x) {
  return String(x === undefined || x === null ? '' : x).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function validateMember_(hoTen, sdt, email) {
  if (!hoTen) throw new Error('Vui lòng nhập họ tên');
  if (sdt.length < 9 || sdt.length > 11) throw new Error('Số điện thoại không hợp lệ');
  if (email && !isEmail_(email)) throw new Error('Email không hợp lệ');
}
