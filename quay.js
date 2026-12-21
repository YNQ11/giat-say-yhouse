/* ============ APP QUẦY – GIẶT SẤY Y.HOUSE ============ */
const S = {
  pin: localStorage.getItem('yh_pin') || '',
  shop: null, services: [], ov: null,
  orders: [], filter: 'dang_giat', q: '',
  view: 'nhan',
  nhan: null,
  khachTab: 'tv', members: null, walkins: null, memberQ: ''
};
/* Thao tác chỉ đọc. Mọi thao tác khác (ghi) xong thì tải lại danh sách thành viên ở nền (tích lũy, nợ thay đổi). */
const READ_ACTIONS = new Set(['nv_qt_dangnhap', 'nv_dangnhap', 'nv_khoidong', 'nv_tongquan', 'nv_timkhach', 'nv_dsthanhvien', 'nv_khach', 'nv_vanglai', 'nv_timlaydo', 'nv_donhang', 'nv_xemdon', 'nv_xemanh', 'nv_km_ds']);
/* Khu quản trị (Doanh thu, Bảng giá, Cài đặt): cần mật khẩu quản trị của chủ tiệm.
   Mật khẩu chỉ giữ trong bộ nhớ (tải lại trang là khóa), tự khóa sau 10 phút không thao tác.
   Máy chủ kiểm lại mật khẩu ở mọi thao tác lưu (bảng giá, cài đặt, PIN, khuyến mãi). */
const ADMIN_VIEWS = new Set(['bc', 'gia', 'caidat']);
const ADMIN_ACTIONS = new Set(['nv_luubanggia', 'nv_luucaidat', 'nv_km_luu', 'nv_km_gui', 'nv_qt_doimk']);
const QT_IDLE = 10 * 60 * 1000;
const QT = { pw: '', until: 0 };
const nv = (action, data = {}) => {
  const base = { pin: S.pin };
  if (ADMIN_ACTIONS.has(action) && QT.pw) base.adminPw = QT.pw;
  return api(action, Object.assign(base, data)).then((d) => {
    if (ADMIN_ACTIONS.has(action)) qtTouch();
    if (!READ_ACTIONS.has(action)) membersStale();
    return d;
  }, (e) => {
    if (ADMIN_ACTIONS.has(action) && /mật khẩu quản trị/i.test(e.message)) setTimeout(qtLock, 1500);
    throw e;
  });
};

/* ---------- Tốc độ: dùng ngay dữ liệu đã tải trên máy, máy chủ cập nhật lại sau ----------
   - Mở app: hiện ngay dữ liệu lần trước (lưu trên máy quầy), đồng thời tải mới bằng 1 lần gọi (nv_khoidong).
   - Tìm thành viên / tìm khách lấy đồ: tìm ngay trên danh sách đã tải; không thấy mới hỏi máy chủ.
   - Mở đơn / thành viên: hiện ngay bản đã có, bản mới từ máy chủ về thì cập nhật (nếu nhân viên chưa thao tác). */
const BOOT_KEY = 'yh_quay_cache_v1';
function saveBoot(d) { try { localStorage.setItem(BOOT_KEY, JSON.stringify(d)); } catch (e) { /* bộ nhớ máy đầy: bỏ qua */ } }
function readBoot() { try { return JSON.parse(localStorage.getItem(BOOT_KEY) || 'null'); } catch (e) { return null; } }
function applyBoot(d, fresh) {
  S.shop = d.cuaHang; S.services = d.bangGia; S.ov = d.tongQuan;
  if ('datTruoc' in d) { S.datTruoc = d.datTruoc || []; S.khungGio = d.khungGio || {}; S.nguongKG = d.nguongKhungGio || null; }
  if (d.donHang) S.orders = d.donHang;
  if (d.thanhVien) { S.members = d.thanhVien; S.membersAt = fresh ? Date.now() : 0; }
}
let memTimer = null;
function membersStale() { clearTimeout(memTimer); memTimer = setTimeout(() => loadMembers().catch(() => {}), 1200); }
async function loadMembers() {
  const list = await nv('nv_dsthanhvien');
  S.members = list; S.membersAt = Date.now();
  if (S.view === 'khach' && S.khachTab === 'tv') drawMembers();
  return list;
}
/* Danh sách đã tải quá 3 phút (khách có thể vừa tự đăng ký trên app): tải lại ở nền */
function ensureFreshMembers() { if (!S.membersAt || Date.now() - S.membersAt > 180000) loadMembers().catch(() => {}); }
function matchMemberLocal(m, q) { // giống matchMember_ ở máy chủ
  const raw = String(q || '').trim(); if (!raw) return false;
  if (m.maKH === raw.toUpperCase().replace(/^YHOUSE:/, '').trim()) return true;
  const d = raw.replace(/\D/g, ''); const name = normVN(raw.replace(/[\d\-.,]+/g, ' ')).replace(/\s+/g, ' ').trim();
  if (!name && !d) return false;
  return (!name || normVN(m.hoTen).includes(name)) && (!d || (d.length >= 3 && String(m.sdt).includes(d)));
}
const findMembersLocal = (q) => (S.members || []).filter((m) => matchMemberLocal(m, q)).slice(0, 20);
function matchWalkinLocal(o, q) { // giống matchWalkin_ ở máy chủ
  const raw = String(q || '').trim(); const d = raw.replace(/\D/g, '');
  const name = normVN(raw.replace(/[\d\-.,#]+/g, ' ')).replace(/\s+/g, ' ').trim();
  if (!name && d.length < 3) return false;
  const cuoi = o.sdtCuoi || String(o.sdt || '').slice(-3);
  const nameOk = !name || normVN(o.tenKhach).includes(name);
  const digitOk = !d || (d.length >= 3 && ((o.sdt && o.sdt.includes(d)) || (cuoi && (d === cuoi || (d.length > 3 && d.slice(-3) === cuoi)))));
  return nameOk && digitOk;
}
function findWalkinsLocal(q) {
  const groups = new Map();
  S.orders.forEach((o) => {
    if (o.loaiKhach !== 'vanglai' || !(o.trangThai === 'dang_giat' || o.trangThai === 'cho_lay' || o.no) || !matchWalkinLocal(o, q)) return;
    const cuoi = o.sdtCuoi || String(o.sdt || '').slice(-3); const key = normVN(o.tenKhach) + '|' + cuoi;
    if (!groups.has(key)) groups.set(key, { tenKhach: o.tenKhach, sdtCuoi: cuoi, donHang: [] });
    groups.get(key).donHang.push(o);
  });
  const vl = [...groups.values()].slice(0, 20); vl.forEach((g) => g.donHang.sort((a, b) => a.maDon - b.maDon));
  return vl;
}
const memberLocal = (maKH) => (maKH && S.members ? S.members.find((m) => m.maKH === maKH) || null : null);
const tvKey = (m) => (m ? [m.soLanTichLuy, m.duocUuDai, m.choCong, m.soLanDaDoi, m.hoTen, m.sdt, m.email].join('|') : '');
/* Nhân viên đã bấm / gõ gì trong khung chưa – có rồi thì không vẽ lại khung khi dữ liệu mới về */
function watchDirty(el) {
  el._dirty = false;
  if (el._watch) return; el._watch = true;
  ['input', 'change', 'click'].forEach((ev) => el.addEventListener(ev, () => { el._dirty = true; }, true));
}
const svcById = (id) => S.services.find((s) => s.id === id);
const activeSvcs = () => S.services.filter((s) => s.dangBan);
/* Tích lũy chỉ cộng khi khách ĐÃ NHẬN ĐỒ. m.choCong = số đơn đã tính tiền, chờ khách lấy (sẽ cộng khi giao). */
const tlNum = (m) => Math.min(m.soLanTichLuy, S.shop.soLanTichLuy);
const tlCho = (m) => (m.choCong ? ` <span class="muted">(+${m.choCong} khi nhận đồ)</span>` : '');

/* Màn hình máy tính (rộng ≥ 1024px): Đơn hàng & Thành viên chia 2 cột,
   chi tiết hiện ở cột phải thay vì bảng trượt đè lên. Điện thoại giữ nguyên. */
const WIDE = window.matchMedia('(min-width: 1024px)');
const isWide = () => WIDE.matches;
const sheetOpen = () => !!$('.sheet-wrap');
const panelFor = (id) => { const p = $('#' + id); return p && isWide() && !sheetOpen() ? p : null; };
const DON_EMPTY = '<div class="panel-empty"><div class="ic">🧾</div><b>Chọn một đơn ở danh sách bên trái</b><div class="small">để xem chi tiết, cân & tính tiền, giao đồ.</div></div>';
const KH_EMPTY = '<div class="panel-empty"><div class="ic">⭐</div><b>Chọn một thành viên ở danh sách bên trái</b><div class="small">để xem tích lũy, nợ và lịch sử giặt.</div></div>';
function markSel(listSel, val) { $$(listSel + ' .item').forEach((li) => li.classList.toggle('sel', String(li.dataset.id) === String(val))); }
/* Máy tính: đơn đang mở ở cột phải vừa đổi trạng thái từ chỗ khác (giao đồ, trả nợ) thì tải lại */
function reloadDonPanel(maDons) {
  const p = $('#don-detail');
  if (!p || !isWide() || !S.selDon || !maDons.includes(S.selDon)) return;
  const maDon = S.selDon; const req = (p._req = (p._req || 0) + 1);
  nv('nv_xemdon', { maDon }).then((d) => { if (p._req === req && p.isConnected) renderOrder(p, d.don, d.thanhVien); }).catch(() => {});
}
/* Đóng chi tiết: trong bảng trượt thì đóng bảng, trong cột phải thì về trạng thái trống */
function closeDetail(body) {
  if (body.closest('.sheet-wrap')) return closeSheet();
  if (body.id === 'don-detail') { S.selDon = null; body.innerHTML = DON_EMPTY; markSel('#don-list', null); }
}

/* ---------------- Khởi động ---------------- */
document.addEventListener('DOMContentLoaded', () => {
  $('#login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    busy($('#login-btn'), async () => { S.pin = $('#pin').value.trim(); await enter(); }).catch(() => {});
  });
  $$('.nav button').forEach((b) => b.addEventListener('click', () => go(b.dataset.view)));
  $('#refresh-btn').addEventListener('click', () => refreshAll(true));
  ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { if (ADMIN_VIEWS.has(S.view) && qtOpen()) qtTouch(); }, true));
  setInterval(() => { if (QT.pw && !qtOpen()) qtLock(); }, 20000);
  // Kéo cửa sổ qua lại mốc máy tính/điện thoại: vẽ lại tab đang chia cột (không đụng tab đang nhập liệu)
  const onWide = () => { if (S.shop && !$('#main').hidden && !sheetOpen() && (S.view === 'don' || S.view === 'khach')) go(S.view); };
  if (WIDE.addEventListener) WIDE.addEventListener('change', onWide); else if (WIDE.addListener) WIDE.addListener(onWide);
  const boot = S.pin ? readBoot() : null;
  if (boot && boot.cuaHang) { // mở app: hiện ngay dữ liệu lần trước, tải mới ở nền
    applyBoot(boot, false);
    $('#login').hidden = true; $('#main').hidden = false;
    renderHeader(); renderStats(); go(S.view);
  }
  if (S.pin) enter().catch((e) => { if (/PIN/i.test(e.message) || $('#main').hidden) showLogin(); else toast(e.message, 'err'); }); else showLogin();
});

function showLogin() { $('#main').hidden = true; $('#login').hidden = false; setTimeout(() => $('#pin').focus(), 50); }

/* Tải dữ liệu mở app: 1 lần gọi (trước đây 2 lần nối tiếp: đăng nhập rồi mới tải đơn) */
async function fetchBoot() {
  try { return await nv('nv_khoidong'); } catch (e) {
    if (!/Không có chức năng/.test(e.message)) throw e;
    const a = await nv('nv_dangnhap'); const b = await nv('nv_donhang'); // máy chủ chưa cập nhật bản mới
    return { cuaHang: a.cuaHang, bangGia: a.bangGia, tongQuan: b.tongQuan, donHang: b.donHang };
  }
}

async function enter() {
  let d;
  try { d = await fetchBoot(); } catch (e) {
    if (/PIN/i.test(e.message)) { localStorage.removeItem('yh_pin'); localStorage.removeItem(BOOT_KEY); }
    throw e;
  }
  localStorage.setItem('yh_pin', S.pin);
  if (!S.syncOn) { S.syncOn = true; startSync(syncNow, 12000); setTimeout(() => { loadScript(SCAN_LIB).catch(() => {}); needQR().catch(() => {}); }, 4000); }
  const first = $('#main').hidden;
  applyBoot(d, true); saveBoot(d);
  $('#login').hidden = true; $('#main').hidden = false;
  renderHeader(); renderStats();
  if (first) go(S.view); else { refreshView(); if (S.view === 'nhan') { renderDatTruoc(); henChipDots(); henMuc(); } }
}

/* Máy khác vừa thay đổi dữ liệu: tải lại ở nền, chỉ vẽ lại danh sách / số liệu (không đụng ô đang nhập) */
async function syncNow() {
  if (!S.pin || $('#main').hidden) return;
  const d = await fetchBoot();
  applyBoot(d, true); saveBoot(d);
  renderStats(); refreshView();
  if (S.view === 'nhan') { renderDatTruoc(); henChipDots(); henMuc(); }
}

/* Dữ liệu mới về: vẽ lại phần danh sách đang xem, không đụng ô đang nhập (Nhận đồ, Bảng giá, Cài đặt) */
function refreshView() {
  if (S.view === 'don') renderDonList();
  else if (S.view === 'khach' && S.khachTab === 'tv') drawMembers();
  else if (S.view === 'bc') drawBaoCao();
}

function renderHeader() {
  $('#shop-name').innerHTML = `${esc(S.shop.tenTiem)}<small>App quầy · nhân viên</small>`;
  document.title = 'App quầy – ' + S.shop.tenTiem;
}

function renderStats() {
  const o = S.ov || {};
  $('#stats').innerHTML = `
    <div class="stat" data-f="dang_giat"><b>${o.dangGiat || 0}</b><span>Đang giặt</span></div>
    <div class="stat" data-f="cho_lay"><b>${o.choLay || 0}</b><span>Chờ khách lấy</span></div>
    <div class="stat" data-f="all"><b>${money(o.doanhThuHomNay || 0)}</b><span>Đã tính tiền hôm nay</span></div>
    <div class="stat" data-f="no"><b style="color:${o.dangNo ? 'var(--err)' : 'inherit'}">${money(o.tienNo || 0)}</b><span>Đang nợ (${o.dangNo || 0} đơn)</span></div>`;
  $$('#stats .stat').forEach((el) => el.addEventListener('click', () => { S.filter = el.dataset.f; go('don'); }));
}

function go(view) {
  if (view !== 'nhan') camStop();
  S.view = view;
  $$('.nav button').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  $$('.view').forEach((v) => (v.hidden = v.id !== 'v-' + view));
  qtNav();
  if (ADMIN_VIEWS.has(view) && !qtOpen()) renderQtLock(view);
  else ({ nhan: renderNhan, don: renderDon, khach: renderKhach, bc: renderBaoCao, gia: renderGia, caidat: renderCaiDat })[view]();
  window.scrollTo(0, 0);
}

async function refreshAll(showToast) {
  try {
    const d = await fetchBoot();
    applyBoot(d, true); saveBoot(d);
    renderHeader(); renderStats();
    S.walkins = null;
    if (S.view !== 'nhan') go(S.view); else { renderDatTruoc(); henChipDots(); henMuc(); }
    if (showToast) toast('Đã cập nhật dữ liệu mới nhất');
  } catch (e) { toast(e.message, 'err'); }
}

async function loadOrders() {
  try {
    const d = await nv('nv_donhang');
    S.orders = d.donHang; S.ov = d.tongQuan;
    renderStats();
    if (S.view === 'don') renderDonList();
    if (S.view === 'bc') drawBaoCao();
  } catch (e) { toast(e.message, 'err'); }
}

function applyOv(ov) { if (ov) { S.ov = ov; renderStats(); } }
function upsertOrder(o) {
  const i = S.orders.findIndex((x) => x.maDon === o.maDon);
  if (i >= 0) S.orders[i] = o; else S.orders.unshift(o);
  if (S.view === 'don') renderDonList();
}
/* Cập nhật nhiều đơn đã có trong danh sách (không chèn đơn cũ lên đầu), vẽ lại 1 lần */
function syncOrders(list) {
  list.forEach((o) => { const i = S.orders.findIndex((x) => x.maDon === o.maDon); if (i >= 0) S.orders[i] = o; });
  if (S.view === 'don') renderDonList();
}

/* ================== KHU QUẢN TRỊ (mật khẩu chủ tiệm) ================== */
function qtOpen() { return !!QT.pw && Date.now() < QT.until; }
function qtTouch() { if (QT.pw) QT.until = Date.now() + QT_IDLE; }
function qtNav() {
  const open = qtOpen();
  $$('.nav button').forEach((b) => b.classList.toggle('locked', ADMIN_VIEWS.has(b.dataset.view) && !open));
  const bar = $('#qt-bar');
  if (!bar) return;
  bar.hidden = !(open && ADMIN_VIEWS.has(S.view));
  if (!bar.hidden && !bar.dataset.bound) {
    bar.dataset.bound = '1';
    bar.innerHTML = `<span>🔓 Đang mở khu quản trị · tự khóa sau 10 phút không thao tác</span><button class="btn sm" id="qt-lock">🔒 Khóa ngay</button>`;
    $('#qt-lock', bar).addEventListener('click', () => { qtLock(); toast('Đã khóa khu quản trị'); });
  }
}
function qtUnlock(pw) { QT.pw = pw; qtTouch(); }
function qtLock() {
  QT.pw = ''; QT.until = 0;
  ADMIN_VIEWS.forEach((v) => { const el = $('#v-' + v); if (el) el.innerHTML = ''; }); // xóa số liệu còn trong trang
  if (ADMIN_VIEWS.has(S.view) && !$('#main').hidden) { if (sheetOpen()) closeSheet(); go(S.view); } else qtNav();
}
const QT_NAMES = { bc: 'Doanh thu', gia: 'Bảng giá', caidat: 'Cài đặt' };
const qtOldServer = (e) => /Không có chức năng/.test(e.message)
  ? new Error('Máy chủ (Apps Script) chưa có chức năng mật khẩu quản trị. Hãy cập nhật Apps Script theo hướng dẫn rồi thử lại.') : e;

function renderQtLock(view) {
  const box = $('#v-' + view);
  box.innerHTML = `
    <div class="card qt-lock">
      <div class="qt-ic">🔒</div>
      <h2>${esc(QT_NAMES[view])} – dành cho chủ tiệm</h2>
      <p class="small muted">Doanh thu, Bảng giá và Cài đặt cần <b>mật khẩu quản trị</b>. Nhân viên dùng các mục Nhận đồ, Đơn hàng, Khách như bình thường.</p>
      <div id="qt-form" class="mt">
        <label class="field"><span>Mật khẩu quản trị</span><input class="inp" id="qt-pw" type="password" autocomplete="off" data-lpignore="true"></label>
        <button class="btn pri block lg mt" id="qt-go" data-busy="Đang kiểm tra…">Mở khóa</button>
        <p class="tiny center mt">Quên mật khẩu: chủ tiệm mở Google Sheet dữ liệu → trang CaiDat → xóa giá trị dòng <b>matKhauQuanTri</b>, rồi vào lại đây đặt mật khẩu mới.</p>
      </div>
    </div>`;
  const inp = $('#qt-pw', box);
  const submit = () => busy($('#qt-go', box), async () => {
    const pw = inp.value;
    if (!pw) { inp.focus(); throw new Error('Nhập mật khẩu quản trị'); }
    let d;
    try { d = await nv('nv_qt_dangnhap', { adminPw: pw }); } catch (e) { inp.value = ''; inp.focus(); throw qtOldServer(e); }
    if (d && d.chuaDat) return qtSetup(view, box);
    qtUnlock(pw); go(view);
  }).catch(() => {});
  $('#qt-go', box).addEventListener('click', submit);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  setTimeout(() => inp.focus(), 50);
}

/* Lần đầu (máy chủ chưa có mật khẩu): đặt mật khẩu quản trị */
function qtSetup(view, box) {
  $('#qt-form', box).innerHTML = `
    <div class="callout amber">Tiệm <b>chưa có mật khẩu quản trị</b>. Chủ tiệm đặt ngay để nhân viên không vào được các mục này.</div>
    <label class="field mt"><span>Mật khẩu mới <em>(ít nhất 6 ký tự)</em></span><input class="inp" id="qt-n1" type="password" autocomplete="off"></label>
    <label class="field"><span>Nhập lại</span><input class="inp" id="qt-n2" type="password" autocomplete="off"></label>
    <button class="btn pri block lg mt" id="qt-set" data-busy="Đang lưu…">Đặt mật khẩu quản trị</button>
    <p class="tiny center mt">Đừng đặt trùng PIN nhân viên. Nếu trình duyệt hỏi lưu mật khẩu, chọn <b>Không bao giờ</b>.</p>`;
  $('#qt-set', box).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const a = $('#qt-n1', box).value, b = $('#qt-n2', box).value;
    if (a.length < 6) throw new Error('Mật khẩu quản trị cần ít nhất 6 ký tự');
    if (a !== b) throw new Error('Hai lần nhập không giống nhau');
    if (a === S.pin) throw new Error('Không đặt trùng PIN nhân viên');
    try { await nv('nv_qt_doimk', { moi: a }); } catch (err) { throw qtOldServer(err); }
    qtUnlock(a); toast('Đã đặt mật khẩu quản trị', 'ok'); go(view);
  }).catch(() => {}));
  setTimeout(() => $('#qt-n1', box).focus(), 50);
}

/* ================== NHẬN ĐỒ ==================
   Quy trình 1 bước (bộ nhando-1buoc): hỏi khách tên + 3 số cuối SĐT, gõ vào 1 ô
   → thành viên khớp hiện kèm huy hiệu "Thành viên"; dòng cuối là chính tên + 3 số vừa gõ kèm huy hiệu "Vãng lai".
   Bấm 1 dòng là chọn xong khách. Thành viên có app thì quét QR; khách muốn đăng ký thì bấm Đăng ký.
   Khách đọc sai tên: chấp nhận, lúc khách đến lấy đồ nhân viên hỏi lại rồi bấm ✏️ Sửa khách trên đơn.
   Sau đó: chụp ảnh đồ khách (bắt buộc; không chụp được thì ghi lý do) → Tạo đơn, ghi số đơn lên băng keo */
const newNhan = () => ({ step: 'chup', mode: 'tim', member: null, results: [], q: '', vl: { ten: '', sdt: '', email: '' }, reg: null, photos: [], skip: false, lyDo: '' });
const APP_KHACH = () => (window.APP_KHACH_URL || location.href.replace(/[^/]*([?#].*)?$/, ''));
const ANH_TOI_DA = 3;
const LY_DO = ['Camera điện thoại bị lỗi', 'Máy tính không có camera', 'Khách vội, không kịp chụp'];

/* Nhận đồ 2 bước (dễ dùng cho người lớn tuổi):
   Bước 1 – mở app là thấy camera: chụp đồ khách (1–3 ảnh) → "Tiếp tục".
   Bước 2 – điền khách, giờ hẹn lấy, ghi chú → "Tạo đơn". */
function renderNhan() {
  if (!S.nhan) S.nhan = newNhan();
  if (S.nhan.step === 'dien') return renderNhanDien();
  renderNhanChup();
}

/* ---------- Bước 1: chụp ảnh ---------- */
function renderNhanChup() {
  const n = S.nhan;
  $('#v-nhan').innerHTML = `
    <div id="dt-box"></div>
    <div class="card cam-card">
      <div class="big-step"><span class="step">1</span>Chụp ảnh đồ của khách</div>
      <div class="cam-wrap" id="cam-wrap">
        <video id="cam-video" playsinline muted autoplay></video>
        <div class="cam-msg" id="cam-msg"><span class="spin"></span> Đang mở camera…</div>
      </div>
      <div class="cam-bar">
        <div class="cam-thumbs" id="cam-thumbs"></div>
        <button class="shutter" id="cam-shot" aria-label="Chụp ảnh" disabled><span></span></button>
        <div class="cam-count" id="cam-count"></div>
      </div>
      <label class="btn soft block mt-s" id="cam-file-btn" hidden>📁 Chọn / chụp ảnh bằng ứng dụng camera
        <input type="file" accept="image/*" capture="environment" id="cam-file" class="file-vh" multiple></label>
      <button class="btn pri block xl mt" id="cam-next" disabled>Tiếp tục: điền thông tin ›</button>
      <button class="btn ghost block mt-s" id="cam-skip">Không chụp được ảnh</button>
    </div>
    <button class="btn block lg mt big-link" id="go-can">⚖️ Đồ giặt xong – cân & tính tiền</button>
    ${pickupBar()}`;
  bindPickup(); renderDatTruoc();
  $('#go-can').addEventListener('click', () => { camStop(); S.filter = 'dang_giat'; go('don'); });
  $('#cam-shot').addEventListener('click', camShot);
  $('#cam-next').addEventListener('click', () => { camStop(); n.step = 'dien'; renderNhan(); });
  $('#cam-skip').addEventListener('click', camSkipSheet);
  $('#cam-file').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []).slice(0, ANH_TOI_DA - n.photos.length);
    try { for (const f of files) n.photos.push(await compressPhoto(f)); n.skip = false; n.lyDo = ''; }
    catch (err) { toast(err.message, 'err'); }
    e.target.value = ''; camThumbs();
  });
  camThumbs();
  camStart();
}

function camThumbs() {
  const n = S.nhan; const box = $('#cam-thumbs'); if (!box) return;
  box.innerHTML = n.photos.map((p, i) => `<div class="ph"><img src="${p}" alt="Ảnh ${i + 1}"><button class="ph-x" data-i="${i}" aria-label="Xóa ảnh">✕</button></div>`).join('');
  $$('.ph-x', box).forEach((b) => b.addEventListener('click', () => { n.photos.splice(+b.dataset.i, 1); camThumbs(); }));
  const full = n.photos.length >= ANH_TOI_DA;
  $('#cam-count').innerHTML = n.photos.length ? `<b>${n.photos.length}</b>/${ANH_TOI_DA} ảnh` : `Tối đa ${ANH_TOI_DA} ảnh`;
  const shot = $('#cam-shot'); if (shot) shot.disabled = full || !S.camStream;
  const nx = $('#cam-next'); if (nx) { nx.disabled = !n.photos.length; nx.classList.toggle('pulse', n.photos.length > 0); }
  const fb = $('#cam-file-btn'); if (fb) fb.classList.toggle('disabled', full);
}

async function camStart() {
  camStop();
  const video = $('#cam-video'); const msg = $('#cam-msg');
  if (!video) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return camFail('Trình duyệt này không mở được camera trực tiếp.');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
    if (!video.isConnected || S.view !== 'nhan' || (S.nhan && S.nhan.step === 'dien')) { stream.getTracks().forEach((t) => t.stop()); return; }
    S.camStream = stream; video.srcObject = stream;
    await video.play().catch(() => {});
    if (msg) msg.hidden = true;
    camThumbs();
  } catch (e) {
    camFail(/NotAllowed|Permission/i.test(e.name + e.message) ? 'Chưa cho phép dùng camera. Bấm biểu tượng 🔒 trên thanh địa chỉ → Cho phép Camera, rồi tải lại trang.' : 'Không mở được camera trên máy này.');
  }
}
function camFail(text) {
  const msg = $('#cam-msg'); if (msg) { msg.hidden = false; msg.innerHTML = `📷 ${esc(text)}<br><span class="small">Dùng nút bên dưới để chụp bằng ứng dụng camera.</span>`; }
  const fb = $('#cam-file-btn'); if (fb) fb.hidden = false;
  camThumbs();
}
function camStop() {
  if (S.camStream) { S.camStream.getTracks().forEach((t) => t.stop()); S.camStream = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) camStop();
  else if (S.view === 'nhan' && S.nhan && S.nhan.step !== 'dien' && $('#cam-video')) camStart();
});

async function camShot() {
  const n = S.nhan; const video = $('#cam-video');
  if (!video || !video.videoWidth || n.photos.length >= ANH_TOI_DA) return;
  const wrap = $('#cam-wrap'); wrap.classList.remove('flash'); void wrap.offsetWidth; wrap.classList.add('flash');
  let w = video.videoWidth, h = video.videoHeight;
  let scale = Math.min(1, PH_MAX_SIDE / Math.max(w, h)); let out = '';
  for (let pass = 0; pass < 4 && !out; pass++) {
    const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    for (const q of [0.72, 0.6, 0.5, 0.4]) { const d = c.toDataURL('image/jpeg', q); if (b64Bytes(d) <= PH_TARGET) { out = d; break; } }
    scale *= 0.75;
  }
  if (!out) { toast('Không lưu được ảnh, chụp lại giúp', 'err'); return; }
  n.photos.push(out); n.skip = false; n.lyDo = '';
  camThumbs();
  if (n.photos.length >= ANH_TOI_DA) toast(`Đủ ${ANH_TOI_DA} ảnh – bấm "Tiếp tục"`, 'ok');
}

function camSkipSheet() {
  const n = S.nhan;
  const body = openSheet(`
    <h2>Không chụp được ảnh?</h2>
    <p class="small muted">Chọn lý do rồi bấm Tiếp tục.</p>
    <div class="btn-col mt">${LY_DO.map((t) => `<button class="btn block lg ly-btn" data-ly="${esc(t)}">${esc(t)}</button>`).join('')}</div>
    <input class="inp mt" id="ly-khac" placeholder="Lý do khác…">
    <button class="btn pri block xl mt" id="ly-ok">Tiếp tục: điền thông tin ›</button>`);
  let ly = '';
  $$('.ly-btn', body).forEach((b) => b.addEventListener('click', () => { ly = b.dataset.ly; $('#ly-khac', body).value = ''; $$('.ly-btn', body).forEach((x) => x.classList.toggle('pri', x === b)); }));
  $('#ly-khac', body).addEventListener('input', (e) => { ly = e.target.value; $$('.ly-btn', body).forEach((x) => x.classList.remove('pri')); });
  $('#ly-ok', body).addEventListener('click', () => {
    if (!ly.trim()) { toast('Chọn hoặc ghi lý do', 'err'); return; }
    n.photos = []; n.skip = true; n.lyDo = ly.trim(); n.step = 'dien';
    closeSheet(); camStop(); renderNhan();
  });
}

/* ---------- Bước 2: điền thông tin ---------- */
function renderNhanDien() {
  const n = S.nhan;
  n.maDat = ''; // vẽ lại form: điền lại thông tin đặt trước (nếu có)
  $('#v-nhan').innerHTML = `
    <div class="card">
      <div class="row between">
        <div class="big-step" style="margin:0"><span class="step done">✓</span>Ảnh đồ khách</div>
        <button class="btn sm" id="back-cam">📷 Chụp lại</button>
      </div>
      ${n.photos.length ? `<div class="ph-strip mt-s">${n.photos.map((p, i) => `<img src="${p}" alt="Ảnh ${i + 1}">`).join('')}</div>`
        : `<div class="callout amber mt-s small">Không có ảnh – lý do: <b>${esc(n.lyDo)}</b></div>`}
    </div>
    <div id="dt-box"></div>
    <div class="card big-form">
      <div class="big-step"><span class="step">2</span>Khách hàng</div>
      <div id="kh-box"></div>
      <a href="#" class="small" id="qr-app" style="display:inline-block;margin-top:10px">📱 QR app thành viên</a>
    </div>
    <div class="card big-form">
      <div class="big-step"><span class="step">3</span>Khi nào khách lấy đồ?</div>
      <div class="chips chips-big" id="hen-chips"></div>
      <label class="field mt-s"><span>Hoặc chọn ngày giờ khác</span>
        <input class="inp" id="nh-hen" type="datetime-local"></label>
      <div id="hen-muc"></div>
      <label class="field"><span>Ghi chú <em>(không bắt buộc: đồ ố, rách sẵn, giặt riêng…)</em></span>
        <textarea class="inp" id="nh-note" rows="2" placeholder="VD: 1 áo trắng giặt riêng"></textarea></label>
    </div>
    <button class="btn pri block xl mt" id="nh-tao" data-busy="Đang tạo đơn…">✅ Xong – Tạo đơn</button>
    <button class="btn ghost block mt-s" id="nh-huy">Hủy, nhận khách khác</button>`;
  const pad = (x) => String(x).padStart(2, '0');
  const toLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const at = (addDay, h) => { const d = new Date(); d.setDate(d.getDate() + addDay); d.setHours(h, 0, 0, 0); return d; };
  const now = new Date();
  const opts = [];
  const in3 = new Date(now.getTime() + 3 * 3600e3); in3.setMinutes(in3.getMinutes() < 30 ? 30 : 60, 0, 0);
  if (now.getHours() < 18) opts.push(['Sau 3 tiếng', in3]);
  if (now.getHours() < 16) opts.push(['Chiều nay 17h', at(0, 17)]);
  if (now.getHours() < 19) opts.push(['Tối nay 20h', at(0, 20)]);
  opts.push(['Sáng mai 9h', at(1, 9)], ['Chiều mai 17h', at(1, 17)]);
  S.henOpts = opts;
  $('#hen-chips').innerHTML = opts.map(([t], i) => `<button type="button" class="chip" data-i="${i}">${t}</button>`).join('');
  henChipDots();
  $$('#hen-chips .chip').forEach((c) => c.addEventListener('click', () => {
    $('#nh-hen').value = toLocal(opts[+c.dataset.i][1]);
    $$('#hen-chips .chip').forEach((x) => x.classList.toggle('on', x === c));
    henMuc();
  }));
  const def = now.getHours() >= 18 ? opts.findIndex((o) => o[0] === 'Sáng mai 9h') : 0;
  $('#nh-hen').value = toLocal(opts[def][1]);
  $$('#hen-chips .chip')[def].classList.add('on');
  $('#nh-hen').addEventListener('input', () => { $$('#hen-chips .chip').forEach((x) => x.classList.remove('on')); henMuc(); });
  henMuc(); renderDatTruoc();
  $('#nh-tao').addEventListener('click', (e) => busy(e.currentTarget, taoDon).catch(() => {}));
  $('#qr-app').addEventListener('click', (e) => { e.preventDefault(); showAppQR(); });
  $('#back-cam').addEventListener('click', () => { n.step = 'chup'; renderNhan(); });
  $('#nh-huy').addEventListener('click', (e) => confirmTap(e.currentTarget, 'Bấm lần nữa để hủy', () => { S.nhan = newNhan(); renderNhan(); }));
  renderKhBox();
}

/* Chấm màu mức độ đông trên các nút giờ hẹn nhanh (vẽ lại khi dữ liệu mới về) */
function henChipDots() {
  if (!S.nguongKG || !S.henOpts) return;
  $$('#hen-chips .chip').forEach((c) => {
    const o = S.henOpts[+c.dataset.i]; if (!o) return;
    const old = $('.dong-dot', c); if (old) old.remove();
    c.insertAdjacentHTML('afterbegin', dongDot(mucDong(o[1].getTime(), S.khungGio, S.nguongKG)));
  });
}

/* Mức độ đông quanh giờ hẹn đang chọn (mỗi đơn giặt ~3 tiếng; đơn có giờ hẹn cách dưới 3 tiếng = giặt chồng nhau) */
function henMuc() {
  const box = $('#hen-muc'); const inp = $('#nh-hen'); if (!box || !inp) return;
  const ms = fromLocalInput(inp.value); const G = (S.nguongKG && S.nguongKG.gioGiat) || 3;
  let html = '';
  if (!isNaN(ms) && ms < Date.now() + G * 3600e3 - 5 * 60e3) {
    const som = Math.ceil((Date.now() + G * 3600e3) / 1800e3) * 1800e3;
    html += `<div class="dong-line" style="background:#fee2e2;color:#b91c1c">⚠️ Giờ hẹn sớm hơn ${G} tiếng giặt sấy. Hẹn lại với khách? <div class="goi-y"><button type="button" data-t="${som}">Dời thành ${fmtTime(new Date(som).toISOString())}</button></div></div>`;
  }
  if (S.nguongKG && !isNaN(ms)) {
    const lv = mucDong(ms, S.khungGio, S.nguongKG);
    if (lv) {
      const gy = goiYVang(ms, Date.now() + G * 3600e3, S.khungGio, S.nguongKG);
      html += `<div class="dong-line" style="background:${MUC_DONG[lv].nen};color:${MUC_DONG[lv].mau}">${dongDot(lv)}<b>${MUC_DONG[lv].ten}</b> quanh giờ này.${gy.length ? ` Giờ vắng gần nhất:<div class="goi-y">${gy.map((t) => `<button type="button" data-t="${t}">${fmtTime(new Date(t).toISOString())}</button>`).join('')}</div>` : ''}</div>`;
    }
  }
  box.innerHTML = html;
  $$('.goi-y button', box).forEach((b) => b.addEventListener('click', () => { inp.value = toLocalInput(+b.dataset.t); $$('#hen-chips .chip').forEach((x) => x.classList.remove('on')); henMuc(); }));
}

/* Khách đặt gửi đồ trước trên app thành viên: danh sách ở đầu tab Nhận đồ.
   Bấm "Nhận đồ" (hoặc quét thẻ QR của khách) → chọn khách + điền sẵn giờ hẹn, ghi chú; vẫn chụp ảnh rồi Tạo đơn như thường. */
const dtOf = (maKH) => (S.datTruoc || []).find((r) => r.maKH === maKH);
function renderDatTruoc() {
  const box = $('#dt-box'); if (!box) return;
  const ds = S.datTruoc || [];
  if (!ds.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="card dt-card">
    <div class="card-h"><h2>📦 Khách đặt gửi đồ trước <span class="badge b-amber">${ds.length}</span></h2><span class="tiny">Tự hủy sau 24 giờ nếu không mang đồ đến</span></div>
    <ul class="list">${ds.map((r) => `<li class="item" data-id="${esc(r.id)}">
      <div class="avatar">${avatarOf(r.tenKhach)}</div>
      <div class="grow"><b>${esc(r.tenKhach)}</b> <span class="small muted">${esc(r.maKH)} · ••••${esc(r.sdtCuoi)}</span>
        <div class="small">Hẹn lấy <b>${fmtTime(r.henLay)}</b>${r.ghiChu ? ' · ' + esc(r.ghiChu) : ''}</div></div>
      <button class="btn pri sm dt-nhan">Nhận đồ</button>
      <button class="btn ghost sm dt-huy" data-busy="…">Hủy</button>
    </li>`).join('')}</ul></div>`;
  $$('.dt-nhan', box).forEach((b) => b.addEventListener('click', () => busy(b, async () => {
    const r = ds.find((x) => x.id === b.closest('.item').dataset.id);
    let m = (S.members || []).find((x) => x.maKH === r.maKH);
    if (!m) { const res = await nv('nv_timkhach', { q: 'YHOUSE:' + r.maKH }); m = res.find((x) => x.maKH === r.maKH); }
    if (!m) throw new Error('Không tìm thấy thành viên ' + r.maKH);
    S.nhan.member = m; S.nhan.reg = null; S.nhan.mode = 'tim'; renderKhBox();
    const f = $('#kh-box'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else toast(`Đã chọn khách ${m.hoTen}. Chụp ảnh đồ rồi bấm "Tiếp tục"`, 'ok');
  }).catch(() => {})));
  $$('.dt-huy', box).forEach((b) => b.addEventListener('click', () => confirmTap(b, 'Hủy?', () => busy(b, async () => {
    const d = await nv('nv_dattruoc_huy', { id: b.closest('.item').dataset.id });
    S.datTruoc = d.datTruoc; toast('Đã hủy đơn đặt trước'); renderDatTruoc();
  }).catch(() => {}))));
}
/* Đã chọn thành viên có đơn đặt trước → điền giờ hẹn + ghi chú (1 lần cho mỗi đơn đặt trước) */
function applyDatTruoc() {
  const n = S.nhan; const r = n.member && dtOf(n.member.maKH);
  if (!r) { n.maDat = ''; return ''; }
  if (n.maDat !== r.id) {
    n.maDat = r.id;
    const h = $('#nh-hen'); if (h && r.henLay) { h.value = toLocalInput(new Date(r.henLay).getTime()); $$('#hen-chips .chip').forEach((x) => x.classList.remove('on')); }
    const g = $('#nh-note'); if (g && r.ghiChu && !g.value.includes(r.ghiChu)) g.value = (g.value ? g.value + '\n' : '') + r.ghiChu;
    henMuc();
  }
  return `<div class="callout amber mt-s small">📦 Khách đã <b>đặt gửi đồ trước</b> trên app lúc ${fmtTime(r.taoLuc)} – đã điền sẵn giờ hẹn lấy ${fmtTime(r.henLay)}${r.ghiChu ? ' và ghi chú' : ''}. Kiểm tra lại, chụp ảnh đồ rồi Tạo đơn.</div>`;
}

/* Tách "Lan 567" → tên "Lan", số "567" (để điền sẵn khi chuyển sang đăng ký / vãng lai) */
function splitQ(q) {
  const raw = String(q || '').trim();
  if (/^YHOUSE:/i.test(raw)) return { ten: '', so: '' };
  return { ten: raw.replace(/[\d\-.,#]+/g, ' ').replace(/\s+/g, ' ').trim(), so: raw.replace(/\D/g, '') };
}

const avatarOf = (name) => esc((name || '?').trim().split(' ').pop()[0] || '?');
/* "chị lan" → "Chị Lan" (chỉ viết hoa chữ đầu mỗi từ, không đổi phần còn lại) */
const titleCase = (t) => String(t || '').split(' ').map((w) => (w ? w[0].toLocaleUpperCase('vi') + w.slice(1) : w)).join(' ');
/* Ô tìm → khách vãng lai: cần có tên và 3 số cuối (hoặc cả SĐT 9–11 số) */
function walkinFromQ(q) {
  const g = splitQ(q); if (!g.ten) return null;
  if (!(g.so.length === 3 || (g.so.length >= 9 && g.so.length <= 11))) return null;
  return { ten: titleCase(g.ten), so: g.so };
}
const soHien = (so) => (String(so || '').length === 3 ? '••••' + so : so);

/* Ô tìm khách 1 bước – dùng ở Nhận đồ và Sửa khách của đơn.
   Gõ "tên + 3 số cuối": thành viên khớp hiện trước (huy hiệu Thành viên), dòng cuối là tên + 3 số vừa gõ (huy hiệu Vãng lai).
   opts: { q, onInput(v), onMember(m), onWalkin({ ten, so }) } */
function khachPicker(wrap, opts) {
  const N = S.shop.soLanTichLuy;
  wrap.innerHTML = `
    <div class="row">
      <input class="inp grow kp-q" placeholder="Tên + 3 số cuối SĐT (VD: Lan 567)" autocomplete="off" value="${esc(opts.q || '')}">
      <button class="icon-btn kp-scan" title="Quét mã QR thành viên" aria-label="Quét mã QR thành viên">📷</button>
    </div>
    <ul class="list kp-res"></ul>`;
  const q = $('.kp-q', wrap); const res = $('.kp-res', wrap);
  let members = []; let loading = false; let err = ''; let seq = 0; let vl = null;
  const pickVl = () => { if (vl) opts.onWalkin(vl); };
  const draw = () => {
    if (!res.isConnected) return;
    const v = q.value.trim();
    if (v.length < 2) { res.innerHTML = ''; vl = null; return; }
    const isQR = /^YHOUSE:/i.test(v);
    vl = isQR ? null : walkinFromQ(v);
    let html = members.map((m, i) => `
      <li class="item kp-tv" data-i="${i}">
        <div class="avatar">${avatarOf(m.hoTen)}</div>
        <div class="grow"><b>${esc(m.hoTen)}</b> <span class="badge b-teal">⭐ Thành viên</span><div class="small muted">${esc(m.maKH)} · ${esc(m.sdt)}</div></div>
        <div class="r small">${m.duocUuDai ? '<span class="badge b-amber">🎁 Ưu đãi</span>' : `${tlNum(m)}/${N}`}</div>
      </li>`).join('');
    if (loading) html += '<li class="empty small"><span class="spin"></span> Đang tìm thêm thành viên…</li>';
    if (err) html += `<li class="empty small">${esc(err)}</li>`;
    if (vl) {
      html += `
      <li class="item kp-vl" data-vl="1">
        <div class="avatar" style="background:#e2e8f0;color:var(--ink2)">${avatarOf(vl.ten)}</div>
        <div class="grow"><b>${esc(vl.ten)}</b> <span class="badge b-gray">🚶 Vãng lai</span><div class="small muted">${esc(soHien(vl.so))} · ${members.length ? 'không phải các thành viên trên' : 'chưa là thành viên, không tích điểm'}</div></div>
        <div class="r small muted">Chọn ›</div>
      </li>`;
    } else if (isQR) {
      if (!members.length && !loading) html += '<li class="empty">Không tìm thấy thành viên với mã này. Hỏi khách tên + 3 số cuối.</li>';
    } else if (!loading) {
      html += `<li class="empty small">${members.length ? 'Không phải các thành viên trên? ' : 'Chưa thấy thành viên nào. '}Gõ đủ <b>tên + 3 số cuối</b> (VD: Lan 567) để nhận khách vãng lai.</li>`;
    }
    res.innerHTML = html;
    $$('.kp-tv', res).forEach((li) => li.addEventListener('click', () => opts.onMember(members[+li.dataset.i])));
    const r = $('.kp-vl', res); if (r) r.addEventListener('click', pickVl);
    if (isQR && members.length === 1 && !loading) opts.onMember(members[0]); // quét mã: chọn luôn
  };
  const search = debounce(async () => {
    const v = q.value.trim(); const my = ++seq; err = '';
    if (v.length < 2) { members = []; loading = false; draw(); return; }
    if (S.members) { // tìm ngay trên danh sách đã tải
      ensureFreshMembers();
      const loc = findMembersLocal(v);
      if (loc.length) { members = loc; loading = false; draw(); return; }
    }
    members = []; loading = true; draw(); // dòng Vãng lai hiện ngay, máy chủ tìm thêm thành viên (vừa tự đăng ký trên app…)
    try { const r = await nv('nv_timkhach', { q: v }); if (my !== seq) return; members = r; }
    catch (e) { if (my !== seq) return; members = []; err = e.message; }
    loading = false; draw();
  }, 200);
  q.addEventListener('input', () => { if (opts.onInput) opts.onInput(q.value.trim()); search(); });
  q.addEventListener('keydown', (e) => { // Enter: chỉ có 1 lựa chọn thì chọn luôn
    if (e.key !== 'Enter') return; e.preventDefault();
    if (members.length === 1 && !vl) opts.onMember(members[0]); else if (!members.length && vl && !loading) pickVl();
  });
  $('.kp-scan', wrap).addEventListener('click', () => scanQR((text) => { q.value = text; if (opts.onInput) opts.onInput(text); search(); }));
  if (q.value.trim().length >= 2) search();
  return { input: q };
}

function renderKhBox() {
  const n = S.nhan; const box = $('#kh-box'); if (!box) return;
  const N = S.shop.soLanTichLuy;
  // Đã chọn thành viên (tìm thấy hoặc vừa đăng ký)
  if (n.member) {
    const m = n.member;
    box.innerHTML = `
      <div class="row" style="background:var(--pri-l);border-radius:12px;padding:12px">
        <div class="avatar" style="background:#fff">${avatarOf(m.hoTen)}</div>
        <div class="grow">
          <b>${esc(m.hoTen)}</b> <span class="badge b-teal">${esc(m.maKH)}</span><br>
          <span class="small muted">${esc(m.sdt)} ${m.email ? '· ' + esc(m.email) : '· chưa có email'}</span>
          <div class="small mt-s">${m.duocUuDai ? '🎁 <b style="color:var(--warn)">Đơn này được ưu đãi!</b>' : `Tích lũy: <b>${tlNum(m)}/${N}</b> lần${tlCho(m)}`}</div>
        </div>
        <button class="btn sm" id="tv-doi">Đổi</button>
      </div>
      ${n.reg ? `<div class="callout green mt-s">✅ Đã đăng ký thành viên <b>${esc(m.maKH)}</b>.
          Khách đăng nhập app bằng <b>SĐT ${esc(m.sdt)}</b>, mật khẩu ban đầu <b>${esc(n.reg.matKhau)}</b> (6 số cuối SĐT) – app sẽ nhắc khách đổi.${n.reg.donDaGan ? ` Đã gắn ${n.reg.donDaGan} đơn vãng lai cũ.` : ''}</div>
        <button class="btn soft block mt-s" id="reg-qr">📱 Cho khách quét QR để vào app</button>` : ''}`;
    box.insertAdjacentHTML('beforeend', applyDatTruoc());
    $('#tv-doi').addEventListener('click', () => { n.member = null; n.reg = null; n.mode = 'tim'; n.maDat = ''; renderKhBox(); });
    const rq = $('#reg-qr'); if (rq) rq.addEventListener('click', () => showAppQR(m, n.reg.matKhau));
    return;
  }
  // Khách vãng lai: chọn dòng "Vãng lai" (tên + 3 số vừa gõ)
  if (n.mode === 'vanglai') {
    box.innerHTML = `
      <div class="row" style="background:#f1f5f9;border-radius:12px;padding:12px">
        <div class="avatar" style="background:#fff;color:var(--ink2)">${avatarOf(n.vl.ten)}</div>
        <div class="grow"><b>${esc(n.vl.ten)}</b> <span class="badge b-gray">🚶 Vãng lai</span><br>
          <span class="small muted">${esc(soHien(n.vl.sdt))}${n.vl.email ? ' · ' + esc(n.vl.email) : ''}</span></div>
        <button class="btn sm" id="vl-doi">Đổi</button>
      </div>
      ${n.vl.showEmail || n.vl.email ? `<label class="field mt-s"><span>Email <em>(không bắt buộc – để báo đồ xong)</em></span><input class="inp" id="vl-email" type="email" value="${esc(n.vl.email)}"></label>`
        : '<a href="#" class="small" id="vl-addmail" style="display:inline-block;margin-top:8px">＋ Thêm email để báo đồ xong</a>'}
      <p class="hint">Khách vãng lai không tích điểm. Khách đọc sai tên cũng không sao: lúc lấy đồ tìm theo <b>3 số cuối</b>, hỏi lại rồi bấm <b>✏️ Sửa khách</b> trên đơn.</p>`;
    $('#vl-doi').addEventListener('click', () => { n.mode = 'tim'; renderKhBox(); });
    const em = $('#vl-email'); if (em) em.addEventListener('input', (e) => { n.vl.email = e.target.value; });
    const am = $('#vl-addmail'); if (am) am.addEventListener('click', (e) => { e.preventDefault(); n.vl.showEmail = true; renderKhBox(); setTimeout(() => { const f = $('#vl-email'); if (f) f.focus(); }, 30); });
    return;
  }
  // Đăng ký thành viên nhanh tại quầy
  if (n.mode === 'dangky') {
    const g = splitQ(n.q);
    box.innerHTML = `
      <div class="row between"><b>＋ Đăng ký thành viên mới</b><button class="btn ghost sm" id="rg-back">← Tìm thành viên</button></div>
      <label class="field mt"><span>Họ tên</span><input class="inp" id="rg-ten" value="${esc(titleCase(g.ten))}" autocomplete="off"></label>
      <div class="field-row mt">
        <label class="field"><span>SĐT</span><input class="inp" id="rg-sdt" inputmode="tel" value="${esc(g.so.length >= 9 ? g.so : '')}" autocomplete="off"></label>
        <label class="field"><span>Email <em>(để báo đồ xong)</em></span><input class="inp" id="rg-email" type="email"></label>
      </div>
      <p class="hint">Mật khẩu đăng nhập app ban đầu = 6 số cuối SĐT. Khách đăng nhập lần đầu sẽ được nhắc đổi mật khẩu.</p>
      <button class="btn pri block mt-s" id="rg-btn" data-busy="Đang tạo…">Tạo thành viên & dùng cho đơn này</button>`;
    $('#rg-back').addEventListener('click', () => { n.mode = 'tim'; renderKhBox(); });
    setTimeout(() => { const f = $(g.ten ? '#rg-sdt' : '#rg-ten'); if (f) f.focus(); }, 50);
    $('#rg-btn').addEventListener('click', (e) => busy(e.currentTarget, async () => {
      const sdt = $('#rg-sdt').value;
      try {
        const d = await nv('nv_taothanhvien', { hoTen: $('#rg-ten').value, sdt, email: $('#rg-email').value });
        n.member = d.thanhVien; n.reg = { matKhau: d.matKhauMacDinh, donDaGan: d.donDaGan }; n.mode = 'tim'; S.members = null; S.walkins = null;
        toast(`Đã tạo thành viên ${d.thanhVien.maKH}`, 'ok');
        renderKhBox();
      } catch (err) {
        if (/đã là thành viên/i.test(err.message)) { // SĐT đã đăng ký: chuyển sang tìm để chọn luôn
          n.mode = 'tim'; n.q = sdt.replace(/\D/g, ''); renderKhBox();
          throw new Error(err.message + ' – đã tìm sẵn bên dưới, bấm để chọn.');
        }
        throw err;
      }
    }).catch(() => {}));
    return;
  }
  // Ô tìm 1 bước: tên + 3 số cuối → thành viên (huy hiệu Thành viên) hoặc dòng Vãng lai
  box.innerHTML = `
    <p class="small muted" style="margin:0 0 8px">Hỏi khách: <b>"Cho em xin tên và 3 số cuối điện thoại"</b> (thành viên có app thì bấm 📷 quét mã).</p>
    <div id="kp"></div>
    <div class="row mt-s" style="gap:8px">
      <span class="small muted grow">Chưa là thành viên? Mời khách đăng ký để theo dõi đồ giặt, tích điểm.</span>
      <button class="btn soft sm" id="go-reg">⭐ Đăng ký</button>
    </div>`;
  khachPicker($('#kp'), {
    q: n.q,
    onInput: (v) => { n.q = v; },
    onMember: (m) => { n.member = m; n.reg = null; renderKhBox(); },
    onWalkin: (vl) => { n.mode = 'vanglai'; n.vl = { ten: vl.ten, sdt: vl.so, email: n.vl.email || '' }; renderKhBox(); }
  });
  $('#go-reg').addEventListener('click', () => { n.mode = 'dangky'; renderKhBox(); });
}

/* Mã QR dẫn tới app thành viên – khách quét bằng camera điện thoại */
function showAppQR(m, mk) {
  const url = APP_KHACH();
  const body = openSheet(`
    <div class="center">
      <h2>📱 App thành viên ${esc(S.shop.tenTiem)}</h2>
      <p class="small muted">Khách mở camera điện thoại, quét mã này để vào app.</p>
      <div class="qr-big mt"><div id="app-qr"></div></div>
      <div class="tiny mt-s" style="word-break:break-all">${esc(url)}</div>
      ${m ? `<div class="callout mt" style="text-align:left">Đăng nhập bằng <b>SĐT ${esc(m.sdt)}</b><br>Mật khẩu ban đầu: <b style="font-size:20px;letter-spacing:2px">${esc(mk)}</b> <span class="small">(6 số cuối SĐT)</span><br><span class="small">Lần đầu đăng nhập, app sẽ nhắc khách đổi mật khẩu.</span></div>`
        : `<p class="small mt">Khách đã đăng ký tại quầy: đăng nhập bằng <b>SĐT</b> và mật khẩu ban đầu là <b>6 số cuối SĐT</b> (app sẽ nhắc đổi).</p>`}
      <button class="btn pri block lg mt" id="qr-ok">Xong</button>
    </div>`);
  $('#qr-ok', body).addEventListener('click', closeSheet);
  const el = $('#app-qr', body);
  needQR().then(() => new QRCode(el, { text: url, width: 220, height: 220, correctLevel: QRCode.CorrectLevel.M }))
    .catch(() => { el.innerHTML = `<div class="small" style="padding:20px">Không tải được thư viện tạo mã QR.<br>Đọc cho khách địa chỉ: <b>${esc(url)}</b></div>`; });
}

/* --- Ảnh đồ khách: chụp bằng camera điện thoại, nén trước khi gửi (~200KB/ảnh) --- */
const PH_MAX_SIDE = 1280; const PH_TARGET = 200 * 1024;
const b64Bytes = (dataUrl) => Math.floor((dataUrl.length - dataUrl.indexOf(',') - 1) * 3 / 4);
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Không đọc được ảnh này. Chụp lại giúp.')); };
    img.src = url;
  });
}
async function compressPhoto(file) {
  if (!/^image\//.test(file.type || 'image/')) throw new Error('Chỉ nhận file ảnh');
  const img = await loadImage(file);
  let w = img.naturalWidth || img.width; let h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error('Ảnh bị lỗi. Chụp lại giúp.');
  let scale = Math.min(1, PH_MAX_SIDE / Math.max(w, h));
  let out = '';
  for (let pass = 0; pass < 4; pass++) {
    const cw = Math.max(1, Math.round(w * scale)); const ch = Math.max(1, Math.round(h * scale));
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch); ctx.drawImage(img, 0, 0, cw, ch);
    for (const q of [0.72, 0.6, 0.5, 0.4]) {
      out = c.toDataURL('image/jpeg', q);
      if (b64Bytes(out) <= PH_TARGET) return out;
    }
    scale *= 0.75;
  }
  if (!/^data:image\/jpeg/.test(out)) throw new Error('Trình duyệt không nén được ảnh');
  return out;
}

function renderPhotos() {
  const n = S.nhan; const box = $('#ph-box'); if (!box) return;
  const full = n.photos.length >= ANH_TOI_DA;
  $('#ph-count').textContent = `${n.photos.length}/${ANH_TOI_DA} ảnh`;
  box.innerHTML = `
    <div class="ph-grid">${n.photos.map((p, i) => `<div class="ph"><img src="${p}" alt="Ảnh ${i + 1}"><button class="ph-x" data-i="${i}" aria-label="Xóa ảnh">✕</button></div>`).join('')}
      ${full ? '' : `<label class="ph add" id="ph-add"><input type="file" accept="image/*" capture="environment" id="ph-file" class="file-vh"><span>📷</span><b>${n.photos.length ? 'Chụp thêm' : 'Chụp ảnh'}</b></label>`}
    </div>
    <p class="hint">Chụp túi/đồ của khách (mở túi cho thấy đồ bên trong, đồ ố/rách nếu có). Tối đa ${ANH_TOI_DA} ảnh, tự xóa 30 ngày sau khi khách nhận đồ. Thành viên xem được ảnh đơn mình trong app, nên chụp gọn túi và số lượng đồ, tránh để lộ đồ lót, giấy tờ cá nhân.</p>
    ${n.photos.length ? '' : `
      <label class="check mt-s"><input type="checkbox" id="ph-skip" ${n.skip ? 'checked' : ''}><span class="small">Không chụp được ảnh (camera lỗi, máy tính không có camera…)</span></label>
      <div id="ph-why" ${n.skip ? '' : 'hidden'} class="mt-s">
        <div class="chips">${LY_DO.map((t) => `<button type="button" class="chip ${n.lyDo === t ? 'on' : ''}" data-ly="${esc(t)}">${esc(t)}</button>`).join('')}</div>
        <input class="inp mt-s" id="ph-lydo" placeholder="Lý do không chụp ảnh (bắt buộc)" value="${esc(n.lyDo)}">
      </div>`}`;
  $$('.ph-x', box).forEach((b) => b.addEventListener('click', () => { n.photos.splice(+b.dataset.i, 1); renderPhotos(); }));
  const file = $('#ph-file', box);
  if (file) file.addEventListener('change', async () => {
    const files = Array.from(file.files || []).slice(0, ANH_TOI_DA - n.photos.length);
    if (!files.length) return;
    const add = $('#ph-add', box); if (add) add.classList.add('loading');
    try {
      for (const f of files) n.photos.push(await compressPhoto(f));
      n.skip = false; n.lyDo = '';
    } catch (e) { toast(e.message, 'err'); }
    renderPhotos();
  });
  const sk = $('#ph-skip', box);
  if (sk) sk.addEventListener('change', () => { n.skip = sk.checked; $('#ph-why', box).hidden = !n.skip; if (n.skip) $('#ph-lydo', box).focus(); });
  const ly = $('#ph-lydo', box);
  if (ly) ly.addEventListener('input', () => { n.lyDo = ly.value; $$('#ph-why .chip', box).forEach((c) => c.classList.toggle('on', c.dataset.ly === ly.value)); });
  $$('#ph-why .chip', box).forEach((c) => c.addEventListener('click', () => { n.lyDo = c.dataset.ly; ly.value = n.lyDo; $$('#ph-why .chip', box).forEach((x) => x.classList.toggle('on', x === c)); }));
}

async function taoDon() {
  const n = S.nhan;
  const hen = $('#nh-hen').value;
  const data = { henLay: hen ? hen + ':00+07:00' : '', ghiChu: $('#nh-note').value };
  if (n.member) { data.loaiKhach = 'thanhvien'; data.maKH = n.member.maKH; if (n.maDat) data.maDat = n.maDat; }
  else if (n.mode === 'vanglai') {
    const ten = n.vl.ten.trim(); const so = n.vl.sdt.replace(/\D/g, '');
    if (!ten || !(so.length === 3 || (so.length >= 9 && so.length <= 11))) { n.mode = 'tim'; renderKhBox(); throw new Error('Gõ tên + 3 số cuối SĐT của khách rồi chọn lại'); }
    Object.assign(data, { loaiKhach: 'vanglai', tenKhach: ten, sdt: so, email: n.vl.email.trim() });
  } else {
    const f = $('#kh-box .kp-q'); if (f) f.focus();
    throw new Error('Chưa chọn khách: gõ tên + 3 số cuối rồi bấm chọn thành viên hoặc dòng Vãng lai');
  }
  if (n.photos.length) data.anh = n.photos;
  else if (n.skip && n.lyDo.trim()) data.anhBoQua = n.lyDo.trim();
  else { n.step = 'chup'; renderNhan(); throw new Error('Chưa có ảnh đồ khách – chụp ít nhất 1 ảnh'); }
  if (data.anh) $('#nh-tao').innerHTML = '<span class="spin"></span>Đang gửi ảnh & tạo đơn…';
  const o = await nv('nv_taodon', data);
  upsertOrder(o);
  if (data.maKH && S.datTruoc) S.datTruoc = S.datTruoc.filter((r) => r.maKH !== data.maKH);
  if (S.khungGio && o.henLay) { const k = String(o.henLay).slice(0, 13); if (!data.maDat) S.khungGio[k] = (S.khungGio[k] || 0) + 1; }
  if (S.ov) { S.ov.dangGiat++; S.ov.donHomNay++; renderStats(); }
  if (o.loaiKhach === 'vanglai') S.walkins = null;
  // Băng keo: số đơn – tên ngắn, VD "13 – Trâm 567" (giống tên in trên phiếu thu)
  const nhan = tenNgan(o, n.member && n.member.sdt);
  const body = openSheet(`
    <div class="center">
      <div class="muted">Đã tạo đơn${o.soAnh ? ` · ${o.soAnh} ảnh` : ' · không có ảnh'}</div>
      <div class="bignum mt-s">#${o.maDon}</div>
      <div class="muted mt-s">Ghi lên băng keo giấy dán túi đồ:</div>
      <div class="tape">${o.maDon} – ${esc(nhan)}</div>
      ${nhan !== String(o.tenKhach || '').trim() ? `<div class="small muted">${esc(o.tenKhach)}</div>` : ''}
      ${o.henLay ? `<p class="mt">Hẹn khách lấy: <b>${fmtTime(o.henLay)}</b></p>` : ''}
      ${o.loaiKhach === 'vanglai' ? `<p class="small muted">Khách đến lấy: tìm "<b>${esc(o.tenKhach)} ${esc(o.sdtCuoi)}</b>" ở thanh Khách đến lấy đồ.</p>` : ''}
      <button class="btn pri block lg mt" id="ok-next">Xong – nhận đơn tiếp</button>
    </div>`, { sticky: true });
  $('#ok-next', body).addEventListener('click', () => { closeSheet(); S.nhan = newNhan(); renderNhan(); window.scrollTo(0, 0); });
}

/* Quét QR bằng camera */
async function scanQR(onText) {
  if (!window.Html5Qrcode) {
    toast('Đang mở trình quét mã…');
    try { await loadScript(SCAN_LIB); } catch (e) { toast('Không tải được thư viện quét mã. Hãy nhập tên + số điện thoại.', 'err'); return; }
  }
  const body = openSheet(`<h2>Quét mã thành viên</h2><p class="small muted">Đưa mã QR trên điện thoại của khách vào khung hình.</p><div id="qr-reader" class="mt"></div>`);
  const qr = new Html5Qrcode('qr-reader');
  let done = false;
  const stop = () => { try { qr.stop().catch(() => {}); } catch (e) { /* */ } };
  body.closest('.sheet-wrap')._onClose = stop;
  qr.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } }, (text) => {
    if (done) return; done = true; stop(); closeSheet(); onText(text);
  }).catch(() => { $('#qr-reader').innerHTML = '<div class="empty" style="color:#fff">Không mở được camera. Hãy cho phép quyền camera, hoặc nhập tên + số điện thoại.</div>'; });
}

/* ================== GIAO ĐỒ: khách đến lấy đồ (thành viên hoặc vãng lai) ================== */
const pickupBar = () => `
    <div class="pickup">
      <div class="grow"><b>📤 Khách đến lấy đồ?</b><div class="small muted">Quét mã thành viên, hoặc 🔎 tìm tên + 3 số cuối (cả khách vãng lai)</div></div>
      <button class="btn ok" data-pickup="scan">📷 Quét mã</button>
      <button class="icon-btn" data-pickup="find" title="Tìm theo tên + 3 số cuối" aria-label="Tìm khách lấy đồ">🔎</button>
    </div>`;
function bindPickup() {
  $$('[data-pickup]').forEach((b) => b.addEventListener('click', () => (b.dataset.pickup === 'scan' ? scanQR(openGiaoDo) : openGiaoDo(''))));
}
const maFromQR = (t) => { const m = String(t || '').trim().toUpperCase().match(/^YHOUSE:\s*(\S+)$/); return m ? m[1] : ''; };

function openGiaoDo(text) {
  const body = openSheet(`
    <h2 style="padding-right:36px">📤 Giao đồ cho khách</h2>
    <div class="row mt-s">
      <input class="inp grow" id="gd-q" placeholder="Tên + 3 số cuối (VD: Lan 567) hoặc SĐT" autocomplete="off">
      <button class="icon-btn" id="gd-scan" title="Quét mã QR" aria-label="Quét mã">📷</button>
    </div>
    <ul class="list" id="gd-res"></ul>
    <div id="gd-box"></div>`, { wide: true });
  const q = $('#gd-q', body);
  $('#gd-scan', body).addEventListener('click', () => scanQR(openGiaoDo));
  const doSearch = debounce(async () => {
    const v = q.value.trim(); const res = $('#gd-res', body);
    if (v.length < 2) { res.innerHTML = ''; return; }
    try {
      let r = S.members ? { thanhVien: findMembersLocal(v), vangLai: findWalkinsLocal(v) } : null; // tìm ngay trên máy
      if (!r || (!r.thanhVien.length && !r.vangLai.length)) {
        res.innerHTML = '<li class="empty">Đang tìm…</li>';
        r = await nv('nv_timlaydo', { q: v });
      } else ensureFreshMembers();
      if (q.value.trim() !== v) return;
      const list = r.thanhVien; const vl = r.vangLai;
      const st = (g) => { const c = g.donHang.filter((o) => o.trangThai === 'cho_lay').length; const d = g.donHang.filter((o) => o.trangThai === 'dang_giat').length; return [c ? c + ' đơn chờ lấy' : '', d ? d + ' đang giặt' : '', g.donHang.some((o) => o.no) ? 'đang nợ' : ''].filter(Boolean).join(' · '); };
      res.innerHTML = (list.length || vl.length) ? list.map((m, i) => `
        <li class="item" data-i="${i}">
          <div class="avatar">${avatarOf(m.hoTen)}</div>
          <div class="grow"><b>${esc(m.hoTen)}</b> <span class="badge b-teal">TV</span><div class="small muted">${esc(m.maKH)} · ${esc(m.sdt)}</div></div>
        </li>`).join('') + vl.map((g, i) => `
        <li class="item" data-v="${i}">
          <div class="avatar" style="background:#f1f5f9;color:var(--ink2)">${avatarOf(g.tenKhach)}</div>
          <div class="grow"><b>${esc(g.tenKhach || 'Khách vãng lai')}</b> <span class="badge b-gray">Vãng lai</span><div class="small muted">••••${esc(g.sdtCuoi)} · đơn ${g.donHang.map((o) => '#' + o.maDon).join(', ')} · ${st(g)}</div></div>
        </li>`).join('') : '<li class="empty">Không tìm thấy thành viên hay đơn vãng lai nào còn ở tiệm. Thử tìm số đơn ở tab Đơn hàng.</li>';
      $$('#gd-res .item[data-i]', body).forEach((li) => li.addEventListener('click', () => loadGiaoDo(body, list[+li.dataset.i].maKH)));
      $$('#gd-res .item[data-v]', body).forEach((li) => li.addEventListener('click', () => { $('#gd-res', body).innerHTML = ''; drawGiaoDo(body, walkinState(vl[+li.dataset.v])); }));
    } catch (e) { res.innerHTML = `<li class="empty">${esc(e.message)}</li>`; }
  }, 200);
  q.addEventListener('input', () => { $('#gd-box', body).innerHTML = ''; doSearch(); });
  const ma = maFromQR(text);
  if (ma) loadGiaoDo(body, ma);
  else if (text) { q.value = text; doSearch(); }
  else setTimeout(() => q.focus(), 50);
}

function giaoState(m, donHang) {
  const st = {
    m,
    cho: donHang.filter((o) => o.trangThai === 'cho_lay').sort((a, b) => a.maDon - b.maDon),
    dang: donHang.filter((o) => o.trangThai === 'dang_giat'),
    no: donHang.filter((o) => o.no)
  };
  st.sel = new Set(st.cho.map((o) => o.maDon));
  return st;
}
const giaoKey = (st) => JSON.stringify([tvKey(st.m), st.cho.map((o) => [o.maDon, o.thanhTien, o.tichLuy]), st.dang.map((o) => o.maDon), st.no.map((o) => o.maDon)]);

async function loadGiaoDo(body, maKH) {
  const box = $('#gd-box', body); if (!box) return;
  $('#gd-res', body).innerHTML = '';
  const req = (box._req = (box._req || 0) + 1);
  // Hiện ngay theo dữ liệu đã tải, máy chủ trả về bản mới thì cập nhật
  const mLoc = memberLocal(maKH); let shown = null;
  if (mLoc) { shown = giaoState(mLoc, S.orders.filter((o) => o.maKH === maKH)); drawGiaoDo(body, shown); watchDirty(box); }
  else box.innerHTML = '<div class="empty"><span class="spin"></span> Đang tải đơn của khách…</div>';
  try {
    const d = await nv('nv_khach', { maKH });
    if (box._req !== req || !box.isConnected) return;
    syncOrders(d.donHang);
    const st = giaoState(d.thanhVien, d.donHang);
    if (shown && giaoKey(shown) === giaoKey(st)) { kmMerge(shown, st.cho); drawGiaoKM(body, shown); return; }
    if (shown && box._dirty) { st.sel = new Set(st.cho.map((o) => o.maDon).filter((x) => shown.sel.has(x))); toast('Đơn của khách vừa được cập nhật', ''); }
    drawGiaoDo(body, st);
  } catch (e) { if (!shown) box.innerHTML = `<div class="empty">${esc(/Không tìm thấy/.test(e.message) ? 'Không tìm thấy thành viên với mã này. Thử tìm theo tên + 3 số cuối.' : e.message)}</div>`; }
}

/* Khách vãng lai đến lấy: các đơn tìm theo tên + 3 số cuối */
function walkinState(g) {
  const st = {
    vl: true,
    m: { hoTen: g.tenKhach || 'Khách vãng lai', maKH: '', sdt: '••••' + g.sdtCuoi, soLanTichLuy: 0 },
    cho: g.donHang.filter((o) => o.trangThai === 'cho_lay').sort((a, b) => a.maDon - b.maDon),
    dang: g.donHang.filter((o) => o.trangThai === 'dang_giat'),
    no: g.donHang.filter((o) => o.no)
  };
  st.sel = new Set(st.cho.map((o) => o.maDon));
  return st;
}

/* Giao nhiều đơn cùng lúc: tích lũy cộng khi giao, nên đơn sau có thể đủ điều kiện ưu đãi mà lúc tính tiền chưa đủ */
function giaoGiftHint(st) {
  if (st.vl) return '';
  const N = S.shop.soLanTichLuy; let count = st.m.soLanTichLuy; const flag = [];
  st.cho.forEach((o) => {
    if (count >= N && o.tichLuy !== 'doi') flag.push(o.maDon);
    if (o.tichLuy === 'cho' && st.sel.has(o.maDon)) count++;
  });
  if (!flag.length) return '';
  return `<div class="callout amber mt-s small">🎁 Khách đủ ${N} lần sau khi nhận các đơn trước, nhưng đơn ${flag.map((x) => '#' + x).join(', ')} chưa có ưu đãi (tính tiền lúc chưa đủ). Muốn áp: bỏ chọn đơn đó, giao các đơn còn lại, rồi mở đơn đó bấm <b>✏️ Sửa số cân</b> → Thanh toán lại.</div>`;
}

function drawGiaoDo(body, st) {
  const box = $('#gd-box', body); if (!box) return;
  const m = st.m;
  const selected = st.cho.filter((o) => st.sel.has(o.maDon));
  const total = selected.reduce((a, o) => a + o.thanhTien, 0);
  const debt = st.no.reduce((a, o) => a + o.thanhTien, 0);
  const lines = (o) => o.chiTiet.map((l) => esc(l.ten) + ' ' + num(l.soLuong) + esc(l.donVi)).join(', ');
  box.innerHTML = `
    <div class="row mt" style="background:var(--pri-l);border-radius:12px;padding:12px">
      <div class="avatar" style="background:#fff">${avatarOf(m.hoTen)}</div>
      <div class="grow"><b>${esc(m.hoTen)}</b> ${st.vl ? '<span class="badge b-gray">🚶 Vãng lai</span>' : `<span class="badge b-teal">⭐ ${esc(m.maKH)}</span>`}<div class="small muted">${esc(m.sdt)}</div></div>
      ${st.vl ? '<button class="btn sm" id="gd-sua" style="flex:none">✏️ Sửa khách</button>' : ''}
    </div>
    ${st.vl ? '<div class="tiny mt-s">Hỏi lại tên, SĐT của khách. Sai tên hoặc khách là thành viên thì bấm ✏️ Sửa khách trước khi giao.</div>' : ''}
    ${st.cho.length ? `
      <h3 class="mt">Đồ chờ lấy (${st.cho.length} đơn)</h3>
      <ul class="list mt-s">${st.cho.map((o) => `
        <li class="item gd-o" style="cursor:default">
          <label class="check grow"><input type="checkbox" data-don="${o.maDon}" ${st.sel.has(o.maDon) ? 'checked' : ''}>
            <span class="grow"><b>Đơn #${o.maDon}</b><div class="small muted">${lines(o) || 'Chưa cân'} · xong ${fmtTime(o.thanhToanLuc)}</div></span></label>
          <div class="r"><b class="num">${money(o.thanhTien)}</b><div><a href="#" class="small" data-xem="${o.maDon}">Chi tiết</a></div></div>
        </li>`).join('')}</ul>
      <table class="money-table mt-s"><tr class="total"><td>Cần thu (${selected.length} đơn)</td><td>${money(total)}</td></tr></table>
      ${giaoGiftHint(st)}
      <div id="gd-km"></div>
      <div class="btn-col mt">
        <button class="btn ok block lg" id="gd-ok" data-busy="Đang lưu…" ${selected.length ? '' : 'disabled'}>✅ Khách đã trả tiền & nhận đồ</button>
        <button class="btn warn block" id="gd-no" data-busy="Đang lưu…" ${selected.length ? '' : 'disabled'}>Khách lấy đồ nhưng chưa trả tiền (ghi nợ)</button>
      </div>
      <p class="hint">Kiểm tra số đơn trên băng keo dán túi đồ trước khi giao.</p>`
    : `<div class="callout amber mt">Khách <b>không có đơn nào đang chờ lấy</b>.${st.dang.length ? ` Đang giặt: ${st.dang.map((o) => '#' + o.maDon + (o.henLay ? ' (hẹn ' + fmtTime(o.henLay) + ')' : '')).join(', ')}.` : ''}</div>
      ${st.vl && st.dang.length ? `<p class="hint">Giặt xong: mở đơn${st.dang.map((o) => ` <a href="#" data-xem="${o.maDon}">#${o.maDon}</a>`).join(',')} → cân & <b>Thanh toán</b>, rồi giao đồ.</p>` : ''}`}
    ${st.no.length ? `
      <div class="callout red mt">Khách đang nợ <b>${money(debt)}</b> (đơn ${st.no.map((o) => '#' + o.maDon).join(', ')}).</div>
      <button class="btn soft block mt-s" id="gd-trano" data-busy="Đang lưu…">💵 Khách trả hết nợ ${money(debt)}</button>` : ''}
    <button class="btn block mt" id="gd-next">📷 Quét khách khác</button>`;
  drawGiaoKM(body, st);
  $$('input[data-don]', box).forEach((c) => c.addEventListener('change', () => { const id = +c.dataset.don; if (c.checked) st.sel.add(id); else st.sel.delete(id); drawGiaoDo(body, st); }));
  $$('[data-xem]', box).forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openOrder(+a.dataset.xem); }));
  $('#gd-next', box).addEventListener('click', () => scanQR(openGiaoDo));
  const gs = $('#gd-sua', box);
  if (gs) gs.addEventListener('click', () => {
    const ds = []; [...st.cho, ...st.dang, ...st.no].forEach((o) => { if (!ds.some((x) => x.maDon === o.maDon)) ds.push(o); });
    ds.sort((a, b) => a.maDon - b.maDon);
    suaKhachUI(box, ds, (d) => {
      const o1 = d.donHang[0];
      if (o1.loaiKhach === 'thanhvien') loadGiaoDo(body, o1.maKH);
      else drawGiaoDo(body, walkinState({ tenKhach: o1.tenKhach, sdtCuoi: o1.sdtCuoi, donHang: d.donHang }));
    }, () => drawGiaoDo(body, st));
  });
  const giao = (no) => async () => {
    const d = await nv('nv_giaodo', { maKH: st.vl ? '' : m.maKH, maDons: selected.map((o) => o.maDon), no });
    syncOrders(d.giao); applyOv(d.tongQuan);
    reloadDonPanel(d.giao.map((o) => o.maDon));
    const ids = d.giao.map((o) => '#' + o.maDon).join(', ');
    if (d.giao.length) toast(`Đã giao ${ids} cho ${m.hoTen}` + (no ? ' (ghi nợ)' : ''), 'ok');
    box.innerHTML = `
      <div class="center mt">
        ${d.giao.length ? `<div style="font-size:48px">✅</div><h2>Đã giao đồ cho ${esc(m.hoTen)}</h2>
          <p class="muted">Đơn ${ids}${no ? ` · <b style="color:var(--err)">ghi nợ ${money(d.giao.reduce((a, o) => a + o.thanhTien, 0))}</b>` : ''}</p>` : ''}
        ${d.boQua.length ? `<div class="callout amber mt" style="text-align:left">Bỏ qua: ${d.boQua.map((x) => '#' + x.maDon + ' – ' + esc(x.lyDo)).join('; ')}.</div>` : ''}
        <button class="btn pri block lg mt" id="gd-next2">📷 Quét khách tiếp theo</button>
        <button class="btn block mt-s" id="gd-close">Đóng</button>
      </div>`;
    $('#gd-next2', box).addEventListener('click', () => scanQR(openGiaoDo));
    $('#gd-close', box).addEventListener('click', closeSheet);
  };
  const ok = $('#gd-ok', box); if (ok) ok.addEventListener('click', () => busy(ok, giao(false)).catch(() => {}));
  const gno = $('#gd-no', box); if (gno) gno.addEventListener('click', () => confirmTap(gno, 'Bấm lần nữa để giao & ghi nợ ' + money(total), () => busy(gno, giao(true)).catch(() => {})));
  const tn = $('#gd-trano', box);
  if (tn) tn.addEventListener('click', () => confirmTap(tn, 'Bấm lần nữa: khách đã trả ' + money(debt), () => busy(tn, async () => {
    for (const o of st.no) { const d = await nv('nv_no', { maDon: o.maDon, no: false }); syncOrders([d.don]); applyOv(d.tongQuan); }
    toast('Đã ghi nhận trả nợ ' + money(debt), 'ok');
    reloadDonPanel(st.no.map((o) => o.maDon));
    st.no = []; drawGiaoDo(body, st);
  }).catch(() => {})));
}

/* ================== ĐƠN HÀNG ================== */
function renderDon() {
  const wide = isWide();
  const listCard = `
    <div class="card">
      <div class="row mb"><input class="inp grow" id="don-q" placeholder="Tìm số đơn, tên, SĐT…" value="${esc(S.q)}"></div>
      <div class="chips" id="don-chips"></div>
      <ul class="list" id="don-list"></ul>
    </div>`;
  $('#v-don').innerHTML = pickupBar() + (wide
    ? `<div class="split"><div class="split-l">${listCard}</div><div class="card panel" id="don-detail">${DON_EMPTY}</div></div>`
    : listCard);
  $('#don-q').addEventListener('input', debounce((e) => { S.q = e.target.value; renderDonList(); }, 200));
  bindPickup();
  renderDonList();
  if (wide && S.selDon) openOrder(S.selDon); // quay lại tab: mở lại đơn đang xem
}

/* Tên hiển thị: khách vãng lai có thể không nhập tên */
const tenKH = (o) => (o && o.tenKhach) || 'Khách vãng lai';

function filterOrders() {
  const q = normVN(S.q); const qd = q.replace(/\D/g, '');
  return S.orders.filter((o) => {
    if (S.filter === 'no' ? !o.no : (S.filter !== 'all' && o.trangThai !== S.filter)) return false;
    if (!q) return true;
    if (qd && (String(o.maDon) === qd || (qd.length >= 3 && ((o.sdt || '').includes(qd) || o.sdtCuoi === qd)))) return true;
    const qn = q.replace(/[\d#]+/g, ' ').trim(); // "Hoa 567": tên + 3 số cuối
    if (qn && qd.length >= 3 && normVN(tenKH(o)).includes(qn) && (o.sdtCuoi === qd.slice(-3) || (o.sdt || '').includes(qd))) return true;
    return normVN(tenKH(o)).includes(q);
  });
}

function renderDonList() {
  const cnt = (f) => S.orders.filter((o) => (f === 'no' ? o.no : f === 'all' ? true : o.trangThai === f)).length;
  const chips = [['dang_giat', 'Đang giặt'], ['cho_lay', 'Chờ lấy'], ['da_nhan', 'Đã nhận đồ'], ['no', 'Đang nợ'], ['all', 'Tất cả']];
  const chipEl = $('#don-chips'); if (!chipEl) return;
  chipEl.innerHTML = chips.map(([f, t]) => `<button class="chip ${S.filter === f ? 'on' : ''}" data-f="${f}">${t}<span class="n">${cnt(f)}</span></button>`).join('');
  $$('#don-chips .chip').forEach((c) => c.addEventListener('click', () => { S.filter = c.dataset.f; renderDonList(); }));
  const list = filterOrders();
  $('#don-list').innerHTML = list.length ? list.slice(0, 300).map((o) => `
    <li class="item${isWide() && o.maDon === S.selDon ? ' sel' : ''}" data-id="${o.maDon}">
      <div class="no">#${o.maDon}</div>
      <div class="grow">
        <div class="ellip"><b>${esc(tenKH(o))}</b> <span class="badge ${o.loaiKhach === 'thanhvien' ? 'b-teal' : 'b-gray'}">${o.loaiKhach === 'thanhvien' ? 'TV' : 'Vãng lai'}</span></div>
        <div class="small muted">${fmtTime(o.taoLuc)} ${o.sdt || o.sdtCuoi ? '· ' + maskPhone(o.sdt || o.sdtCuoi) : ''}${o.nhanDoBoi === 'khach' ? ' · 🙋 khách tự xác nhận' : ''}</div>
      </div>
      <div class="r">
        ${statusBadge(o.trangThai)} ${o.no ? '<span class="badge b-red">Nợ</span>' : ''}
        <div class="small mt-s num">${o.trangThai === 'dang_giat' ? (o.henLay ? '⏰ ' + fmtTime(o.henLay) : '') : '<b>' + money(o.thanhTien) + '</b>'}</div>
      </div>
    </li>`).join('') : '<li class="empty">Không có đơn nào.</li>';
  $$('#don-list .item').forEach((li) => li.addEventListener('click', () => openOrder(+li.dataset.id)));
}

async function openOrder(maDon, edit) {
  const loading = '<div class="empty"><span class="spin"></span> Đang tải đơn…</div>';
  // Máy tính, đang ở tab Đơn hàng và không có bảng nào mở: hiện ở cột phải
  const panel = S.view === 'don' ? panelFor('don-detail') : null;
  let body;
  if (panel) { body = panel; body.innerHTML = loading; body.scrollTop = 0; S.selDon = maDon; markSel('#don-list', maDon); }
  else body = openSheet(loading, { wide: true });
  const req = (body._req = (body._req || 0) + 1); // bấm nhanh sang đơn khác: bỏ kết quả cũ
  // Hiện ngay đơn đã có trong danh sách, đồng thời hỏi máy chủ bản mới nhất
  const cached = S.orders.find((x) => x.maDon === maDon);
  const tvLoc = cached ? memberLocal(cached.maKH) : null;
  if (cached) { renderOrder(body, cached, tvLoc, edit); watchDirty(body); }
  try {
    const d = await nv('nv_xemdon', { maDon });
    if (body._req !== req) return;
    upsertOrder(d.don);
    if (!cached) return renderOrder(body, d.don, d.thanhVien, edit);
    const same = JSON.stringify(cached) === JSON.stringify(d.don) && tvKey(tvLoc) === tvKey(d.thanhVien);
    if (same || !body.isConnected) return;
    const statusChanged = cached.trangThai !== d.don.trangThai || cached.no !== d.don.no;
    if (!body._dirty || statusChanged) { renderOrder(body, d.don, d.thanhVien, edit); watchDirty(body); if (statusChanged && body._dirty) toast(`Đơn #${maDon} vừa được cập nhật ở máy khác`); }
    else if (d.don.khuyenMai && $('.km-don', body)) { cached.khuyenMai = d.don.khuyenMai; drawKmDon($('.km-don', body), cached); } // đang nhập: chỉ cập nhật phần quà
  } catch (e) { if (body._req === req && !cached) body.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}

function orderHead(o) {
  return `
    <div class="row between" style="padding-right:36px">
      <div><div class="tiny">Đơn</div><div style="font-size:30px;font-weight:800;color:var(--pri-d)">#${o.maDon}</div></div>
      <div class="r">${statusBadge(o.trangThai)} ${o.no ? '<span class="badge b-red">Đang nợ</span>' : ''}</div>
    </div>
    <div class="callout mt-s kh-co" style="background:#f8fafc;color:inherit">
      <div class="row between" style="align-items:flex-start">
        <div class="grow"><b>${esc(tenKH(o))}</b> ${o.loaiKhach === 'thanhvien' ? `<span class="badge b-teal">⭐ Thành viên ${esc(o.maKH)}</span>` : '<span class="badge b-gray">🚶 Vãng lai</span>'}
          <div class="small muted">${o.sdt ? esc(o.sdt) : o.sdtCuoi ? '3 số cuối SĐT: ' + esc(o.sdtCuoi) : 'Không có SĐT'} · ${o.email ? esc(o.email) : 'không có email'}</div></div>
        ${o.trangThai !== 'da_huy' ? '<button class="btn ghost sm" data-suakh style="flex:none">✏️ Sửa khách</button>' : ''}
      </div>
      ${o.suaKhach ? `<details class="small mt-s"><summary>Đã sửa khách ${o.suaKhach.split('\n').length} lần</summary>${o.suaKhach.split('\n').map((x) => `<div class="muted">${esc(x)}</div>`).join('')}</details>` : ''}
      <div class="small mt-s">Nhận đồ: ${fmtTime(o.taoLuc, true)}</div>
      ${o.henLay ? `<div class="small">⏰ Hẹn lấy: <b>${fmtTime(o.henLay, true)}</b></div>` : ''}
      ${o.thanhToanLuc ? `<div class="small">Tính tiền: ${fmtTime(o.thanhToanLuc, true)}</div>` : ''}
      ${o.nhanDoLuc ? `<div class="small">Khách nhận đồ: ${fmtTime(o.nhanDoLuc, true)}${o.nhanDoBoi === 'khach' ? ' <span class="badge b-amber">Khách tự xác nhận trên app</span>' : o.nhanDoBoi === 'nhanvien' ? ' <span class="muted">(nhân viên xác nhận)</span>' : ''}</div>` : ''}
      ${o.ghiChu ? `<div class="small mt-s">📝 ${esc(o.ghiChu)}</div>` : ''}
      <div class="ph-wrap">${photoBlock(o)}</div>
    </div>`;
}

/* --- Ảnh đồ khách trong chi tiết đơn: xem (tải khi bấm, để đỡ tốn mạng), chụp bổ sung --- */
function photoBlock(o) {
  const canAdd = !o.anhXoaLuc && (o.soAnh || 0) < ANH_TOI_DA && (o.trangThai === 'dang_giat' || o.trangThai === 'cho_lay');
  const add = canAdd ? `<label class="btn ghost sm ph-add-btn"><input type="file" accept="image/*" capture="environment" class="file-vh">📷 ${o.soAnh ? 'Chụp thêm' : o.anhBoQua ? 'Chụp bổ sung' : 'Thêm ảnh đồ khách'}</label>` : '';
  let info = '';
  if (o.anhXoaLuc) info = `<span class="small muted">🗑 Ảnh đồ khách đã tự xóa lúc ${fmtTime(o.anhXoaLuc, true)} (30 ngày sau khi khách nhận đồ)</span>`;
  else if (o.soAnh) info = `<button class="btn soft sm ph-see" data-busy="Đang tải ảnh…">🖼 Xem ${o.soAnh} ảnh đồ khách</button>`;
  else if (o.anhBoQua) info = `<span class="small" style="color:var(--warn)">⚠️ Không có ảnh – lý do: <b>${esc(o.anhBoQua)}</b></span>`;
  if (!info && !add) return '';
  return `<div class="row wrap mt-s" style="gap:8px">${info}${add}</div><div class="ph-view"></div>`;
}
function bindPhotoBlock(body, o) {
  const wrap = $('.ph-wrap', body); if (!wrap) return;
  const see = $('.ph-see', wrap);
  if (see) see.addEventListener('click', () => busy(see, async () => {
    const d = await nv('nv_xemanh', { maDon: o.maDon });
    const view = $('.ph-view', wrap); if (!view) return;
    view.innerHTML = (d.anh.length ? `<div class="ph-grid mt-s">${d.anh.map((a, i) => `<div class="ph view"><img src="${a.data}" alt="Ảnh ${i + 1} đơn #${o.maDon}"></div>`).join('')}</div>
      <div class="tiny mt-s">Chụp lúc nhận đồ ${d.anh[0] ? fmtTime(d.anh[0].luc, true) : ''} · bấm ảnh để phóng to / thu nhỏ</div>` : '')
      + (d.mat ? `<div class="small muted mt-s">${d.mat} ảnh không còn trên Google Drive (đã bị xóa).</div>` : '');
    $$('.ph.view', view).forEach((x) => x.addEventListener('click', () => x.classList.toggle('big')));
    see.hidden = true;
  }).catch(() => {}));
  const inp = $('.ph-add-btn input', wrap);
  if (inp) inp.addEventListener('change', async () => {
    const files = Array.from(inp.files || []).slice(0, ANH_TOI_DA - (o.soAnh || 0));
    if (!files.length) return;
    const lb = inp.parentElement; lb.classList.add('loading'); lb.lastChild.textContent = ' Đang gửi ảnh…';
    try {
      const anh = []; for (const f of files) anh.push(await compressPhoto(f));
      const d = await nv('nv_themanh', { maDon: o.maDon, anh });
      Object.assign(o, d.don); upsertOrder(d.don);
      toast(`Đã lưu ${anh.length} ảnh cho đơn #${o.maDon}`, 'ok');
    } catch (e) { toast(e.message, 'err'); }
    wrap.innerHTML = photoBlock(o); bindPhotoBlock(body, o);
  });
}

/* --- Sửa khách của đơn: khách đọc sai tên lúc nhận, hoặc gắn nhầm thành viên ---
   Hỏi lại khách (tên + 3 số cuối / quét mã) → chọn đúng khách → Lưu. Máy chủ tự chuyển tích lũy / quà ưu đãi theo đơn
   và ghi lịch sử sửa vào đơn. ds: 1 đơn hoặc cả nhóm đơn vãng lai cùng tên + 3 số. */
const khLabel = (o) => (o.loaiKhach === 'thanhvien' ? `${o.tenKhach} (${o.maKH})` : `${o.tenKhach || 'Khách vãng lai'} ${soHien(o.sdtCuoi)} – vãng lai`);
function suaKhachUI(wrap, ds, onDone, onCancel) {
  const o0 = ds[0];
  const ids = ds.map((o) => o.maDon);
  wrap.innerHTML = `
    <div class="sk">
      <div class="row between"><b>✏️ Sửa khách ${ds.length > 1 ? `cho ${ds.length} đơn ${ids.map((x) => '#' + x).join(', ')}` : `đơn #${o0.maDon}`}</b><button class="btn ghost sm sk-x">Hủy</button></div>
      <div class="small muted mt-s">Đang ghi: <b>${esc(khLabel(o0))}</b>. Hỏi lại khách tên + 3 số cuối (hoặc quét mã thành viên), sửa ô dưới rồi chọn đúng khách.</div>
      <div class="sk-pick mt-s"></div>
      <div class="sk-ok"></div>
    </div>`;
  $('.sk-x', wrap).addEventListener('click', onCancel);
  const okBox = $('.sk-ok', wrap);
  const confirmBox = (target, label) => {
    const vlTarget = target.loaiKhach === 'vanglai';
    const email0 = vlTarget && o0.loaiKhach === 'vanglai' ? (o0.email || '') : '';
    const daTinhTien = ds.some((o) => o.trangThai !== 'dang_giat');
    okBox.innerHTML = `
      <div class="callout mt-s" style="background:var(--pri-l);color:inherit">
        <div class="small">Đổi khách: <s class="muted">${esc(khLabel(o0))}</s> → <b>${esc(label)}</b></div>
        ${vlTarget ? `<label class="field mt-s"><span>Email <em>(không bắt buộc)</em></span><input class="inp sk-email" type="email" value="${esc(email0)}"></label>` : ''}
        ${daTinhTien ? `<div class="small mt-s">Tích lũy, quà ưu đãi của đơn tự chuyển theo khách mới${target.loaiKhach === 'thanhvien' ? ' (đơn chưa giao: cộng khi giao đồ; đơn đã giao: cộng ngay)' : ''}. Nếu tiền đơn đổi, app sẽ báo sau khi lưu.</div>` : ''}
        <button class="btn pri block mt-s sk-save" data-busy="Đang lưu…">Lưu khách mới cho ${ds.length > 1 ? ds.length + ' đơn' : 'đơn #' + o0.maDon}</button>
      </div>`;
    const sv = $('.sk-save', okBox);
    sv.addEventListener('click', () => busy(sv, async () => {
      const em = $('.sk-email', okBox);
      const d = await nv('nv_suakhachdon', Object.assign({ maDons: ids }, target, vlTarget ? { email: em ? em.value.trim() : '' } : {}));
      d.donHang.forEach(upsertOrder); applyOv(d.tongQuan); S.walkins = null;
      if (d.thayDoi.length) toast('Đã sửa khách. ' + d.thayDoi.join(' · '), 'ok'); else toast('Không có gì thay đổi');
      onDone(d);
    }).catch(() => {}));
  };
  const q0 = o0.loaiKhach === 'vanglai' ? `${o0.tenKhach || ''} ${o0.sdtCuoi || ''}`.trim() : '';
  const kp = khachPicker($('.sk-pick', wrap), {
    q: q0,
    onInput: () => { okBox.innerHTML = ''; },
    onMember: (m) => confirmBox({ loaiKhach: 'thanhvien', maKH: m.maKH }, `${m.hoTen} (${m.maKH}) – thành viên`),
    onWalkin: (vl) => confirmBox({ loaiKhach: 'vanglai', tenKhach: vl.ten, sdt: vl.so }, `${vl.ten} ${soHien(vl.so)} – vãng lai`)
  });
  setTimeout(() => { if (kp.input.isConnected) { kp.input.focus(); kp.input.select(); } }, 50);
}
function bindSuaKhach(body, o) {
  const b = $('[data-suakh]', body); if (!b) return;
  b.addEventListener('click', () => {
    const co = $('.kh-co', body); const keep = co.innerHTML;
    body._dirty = true; // đang sửa: dữ liệu mới về không vẽ đè
    suaKhachUI(co, [o], (d) => renderOrder(body, d.donHang[0], d.thanhVien), () => { co.innerHTML = keep; bindPhotoBlock(body, o); bindSuaKhach(body, o); });
  });
}

function billTable(o) {
  return `<table class="money-table mt">
    ${o.chiTiet.map((l) => `<tr><td>${esc(l.ten)}<div class="small muted">${num(l.soLuong)} ${esc(l.donVi)} × ${money(l.gia)}</div></td><td>${money(l.thanhTien)}</td></tr>`).join('')}
    <tr><td>Tạm tính</td><td>${money(o.tamTinhCuoi)}</td></tr>
    ${minRow(o)}
    ${o.giamGia ? `<tr class="disc"><td>🎁 ${esc(o.uuDai)}</td><td>−${money(o.giamGia)}</td></tr>` : ''}
    <tr class="total"><td>Tổng cộng</td><td>${money(o.thanhTien)}</td></tr></table>`;
}

/* Khách vừa đủ lần (VD: đơn trước mới giao xong) mà đơn đang chờ lấy này chưa dùng ưu đãi → gợi ý sửa cân để áp */
function giftHint(o, tv) {
  if (!tv || o.loaiKhach !== 'thanhvien' || o.tichLuy === 'doi' || !tv.duocUuDai) return '';
  return `<div class="callout amber mt">🎁 Khách <b>đã đủ ${S.shop.soLanTichLuy} lần</b> nhưng đơn này tính tiền lúc khách chưa đủ nên chưa có ưu đãi. Muốn áp ưu đãi: bấm <b>✏️ Sửa số cân</b> → Thanh toán lại <b>trước</b> khi giao.</div>`;
}

function renderOrder(body, o, tv, edit) {
  if (body.id === 'don-detail') { S.selDon = o.maDon; markSel('#don-list', o.maDon); }
  if (o.trangThai === 'dang_giat' || (edit && o.trangThai === 'cho_lay')) return renderCalc(body, o, tv);
  let actions = '';
  if (o.trangThai === 'cho_lay') {
    actions = `
      <div class="btn-col mt">
        <button class="btn ok block lg" id="a-nhan" data-busy="Đang lưu…">✅ Khách đã nhận đồ</button>
        <button class="btn warn block" id="a-no" data-busy="Đang lưu…">Khách lấy đồ nhưng chưa trả tiền (ghi nợ)</button>
      </div>
      <div class="row wrap mt">
        <button class="btn soft grow" id="a-in">🖨 In lại phiếu thu</button>
        <button class="btn grow" id="a-sua">✏️ Sửa số cân</button>
        ${o.email ? `<button class="btn grow" id="a-mail" data-busy="Đang gửi…">✉️ ${o.emailDaGui ? 'Gửi lại' : 'Gửi'} email</button>` : ''}
      </div>
      ${giftHint(o, tv)}
      <p class="hint">Trước khi giao đồ, hỏi khách số đơn hoặc quét mã thành viên để tránh giao nhầm.${o.loaiKhach === 'thanhvien' && o.tichLuy === 'cho' ? ' Đơn này được cộng 1 lần tích lũy khi bấm giao đồ.' : ''}</p>`;
  } else if (o.trangThai === 'da_nhan') {
    actions = o.no ? `
      <div class="callout red mt">Khách đã lấy đồ nhưng <b>còn nợ ${money(o.thanhTien)}</b>.</div>
      <button class="btn ok block lg mt" id="a-trano" data-busy="Đang lưu…">💵 Khách đã trả nợ</button>`
      : `${o.traNoLuc ? `<div class="callout green mt">Đã trả nợ lúc ${fmtTime(o.traNoLuc, true)}</div>`
          : o.nhanDoBoi === 'khach' ? `<div class="callout amber mt">🙋 Khách tự bấm <b>"Đã nhận đồ"</b> trên app thành viên (nhân viên chưa xác nhận). Nếu khách lấy đồ mà chưa trả ${money(o.thanhTien)}, bấm <b>Ghi nợ</b> bên dưới.</div>` : ''}
         <button class="btn danger sm mt" id="a-ghino">Ghi nợ cho đơn này</button>`;
    actions += `<button class="btn soft block mt" id="a-in">🖨 In lại phiếu thu</button>`;
  }
  body.innerHTML = orderHead(o) + (o.chiTiet.length ? billTable(o) : '') + '<div class="km-don"></div>' + actions;
  drawKmDon($('.km-don', body), o);
  bindPhotoBlock(body, o);
  bindSuaKhach(body, o);
  const on = (id, fn) => { const b = $('#' + id, body); if (b) b.addEventListener('click', (e) => fn(e.currentTarget)); };
  const after = (d, msg) => { upsertOrder(d.don); applyOv(d.tongQuan); toast(msg, 'ok'); renderOrder(body, d.don, tv); };
  on('a-nhan', (b) => busy(b, async () => after(await nv('nv_nhando', { maDon: o.maDon, no: false }), `Đơn #${o.maDon}: khách đã nhận đồ`)).catch(() => {}));
  on('a-no', (b) => confirmTap(b, 'Bấm lần nữa để ghi nợ ' + money(o.thanhTien), () => busy(b, async () => after(await nv('nv_nhando', { maDon: o.maDon, no: true }), `Đã giao đồ và ghi nợ đơn #${o.maDon}`)).catch(() => {})));
  on('a-trano', (b) => busy(b, async () => after(await nv('nv_no', { maDon: o.maDon, no: false }), 'Đã ghi nhận trả nợ')).catch(() => {}));
  on('a-ghino', (b) => confirmTap(b, 'Bấm lần nữa để ghi nợ', () => busy(b, async () => after(await nv('nv_no', { maDon: o.maDon, no: true }), 'Đã ghi nợ')).catch(() => {})));
  on('a-in', () => showReceipt(o, tv));
  on('a-sua', () => renderCalc(body, o, tv));
  on('a-mail', (b) => busy(b, async () => { await nv('nv_guilaiemail', { maDon: o.maDon }); toast('Đã gửi email cho khách', 'ok'); }).catch(() => {}));
}

/* --- Cân & tính tiền --- */
// Giá tối thiểu 1 lần giặt: tiền dịch vụ chưa đủ thì bù lên (giống backend nv_thanhtoan)
const giaMin = () => Math.max(0, +S.shop.giaToiThieu || 0);
const phuThuOf = (sub) => (sub > 0 && sub < giaMin() ? giaMin() - sub : 0);
const minRow = (o) => (o.phuThu ? `<tr><td>Bù đủ giá tối thiểu ${money(o.tamTinhCuoi + o.phuThu)}/lần</td><td>+${money(o.phuThu)}</td></tr>` : '');

function previewReward(lines, sub, o, tv, apply) {
  const shop = S.shop; const N = shop.soLanTichLuy;
  if (!tv || o.loaiKhach !== 'thanhvien') return { giam: 0, text: '', eligible: false, count: 0 };
  let count = tv.soLanTichLuy;
  if (o.tichLuy === 'cong') count = Math.max(0, count - 1); // đơn cũ đã cộng lúc thanh toán → sửa cân sẽ hoàn tác
  else if (o.tichLuy === 'doi') count += N;                  // sửa cân đơn đã dùng ưu đãi → trả lại N lần
  const eligible = count >= N;
  if (!eligible || !apply || !(shop.giaTriUuDai > 0)) return { giam: 0, text: '', eligible, count };
  if (shop.loaiUuDai === 'phantram') return { giam: Math.min(sub, Math.round(sub * shop.giaTriUuDai / 100)), text: `Ưu đãi lần thứ ${N + 1}: giảm ${shop.giaTriUuDai}%`, eligible, count };
  const kl = lines.find((l) => l.donVi === 'kg' && l.soLuong > 0);
  if (!kl) return { giam: 0, text: '', eligible, count, noKg: true };
  const kg = Math.min(shop.giaTriUuDai, kl.soLuong);
  return { giam: Math.min(sub, Math.round(kg * kl.gia)), text: `Ưu đãi lần thứ ${N + 1}: tặng ${num(kg)}kg`, eligible, count };
}

function renderCalc(body, o, tv) {
  const st = {
    lines: o.chiTiet.length ? o.chiTiet.map((l) => ({ id: l.id, soLuong: l.soLuong })) : [{ id: o.dichVuDuKien || (activeSvcs()[0] || {}).id, soLuong: '' }],
    apply: true
  };
  const N = S.shop.soLanTichLuy;
  body.innerHTML = orderHead(o) + `
    <h3 class="mt">⚖️ Cân lại sau khi giặt & tính tiền</h3>
    <div id="lines"></div>
    <button class="btn ghost sm mt-s" id="add-line">＋ Thêm dịch vụ (chăn, giày…)</button>
    <div id="reward"></div>
    <div id="sum"></div>
    <button class="btn pri block lg mt" id="pay" data-busy="Đang tính tiền…">💳 Thanh toán & in phiếu thu</button>
    ${o.trangThai === 'dang_giat' ? '<button class="btn danger sm mt" id="cancel">Hủy đơn</button>' : '<button class="btn ghost sm mt" id="back">← Quay lại</button>'}`;
  bindPhotoBlock(body, o);
  bindSuaKhach(body, o);

  const lineObjs = () => st.lines.map((l) => { const sv = svcById(l.id); const q = parseNum(l.soLuong); return sv ? { id: sv.id, ten: sv.ten, donVi: sv.donVi, gia: sv.gia, soLuong: q, thanhTien: Math.round(q * sv.gia) } : null; }).filter(Boolean);

  const drawLines = () => {
    $('#lines', body).innerHTML = st.lines.map((l, i) => {
      const opts = S.services.filter((s) => s.dangBan || s.id === l.id).map((s) => `<option value="${esc(s.id)}" ${s.id === l.id ? 'selected' : ''}>${esc(s.ten)} – ${money(s.gia)}/${esc(s.donVi)}</option>`).join('');
      const sv = svcById(l.id);
      return `<div class="line" data-i="${i}">
        <select class="inp ln-dv">${opts}</select>
        <div class="qty"><input class="inp ln-q" inputmode="decimal" placeholder="0" value="${esc(l.soLuong === '' ? '' : num(l.soLuong))}"></div>
        <button class="x ln-x" aria-label="Xóa dòng" ${st.lines.length === 1 ? 'disabled style="visibility:hidden"' : ''}>✕</button>
        <div class="sub"><span>${sv ? esc(sv.donVi) : ''}</span><span class="ln-tt num">${money(parseNum(l.soLuong) * (sv ? sv.gia : 0))}</span></div>
      </div>`;
    }).join('');
    $$('.line', body).forEach((row) => {
      const i = +row.dataset.i;
      $('.ln-dv', row).addEventListener('change', (e) => { st.lines[i].id = e.target.value; drawLines(); drawSum(); });
      $('.ln-q', row).addEventListener('input', (e) => { st.lines[i].soLuong = e.target.value; const sv = svcById(st.lines[i].id); $('.ln-tt', row).textContent = money(parseNum(e.target.value) * (sv ? sv.gia : 0)); drawSum(); });
      $('.ln-x', row).addEventListener('click', () => { st.lines.splice(i, 1); drawLines(); drawSum(); });
    });
  };
  const drawSum = () => {
    const ls = lineObjs(); const sub = ls.reduce((a, l) => a + l.thanhTien, 0);
    const pt = phuThuOf(sub); const base = sub + pt;
    const r = previewReward(ls, base, o, tv, st.apply);
    let rw = '';
    if (tv && o.loaiKhach === 'thanhvien') {
      if (r.eligible) {
        rw = `<label class="check callout amber mt"><input type="checkbox" id="apply" ${st.apply ? 'checked' : ''}>
          <span>🎁 Khách đã nhận đồ đủ ${N} lần – <b>áp dụng ưu đãi</b>${r.noKg ? '<br><span class="small">Cần có dịch vụ tính theo kg để tặng kg.</span>' : ''}</span></label>`;
      } else {
        rw = `<div class="hint mt">⭐ Thành viên: khi khách <b>nhận đồ</b>, đơn này được cộng 1 lần tích lũy (hiện ${Math.min(N, r.count)}/${N}${tv.choCong && o.tichLuy !== 'cho' ? `, thêm ${tv.choCong} đơn khác đang chờ lấy` : ''})${S.shop.kgToiThieu > 0 ? ` nếu từ ${num(S.shop.kgToiThieu)}kg` : ''}.</div>`;
      }
    }
    $('#reward', body).innerHTML = rw;
    const ap = $('#apply', body); if (ap) ap.addEventListener('change', (e) => { st.apply = e.target.checked; drawSum(); });
    $('#sum', body).innerHTML = `<table class="money-table mt">
      <tr><td>Tạm tính</td><td>${money(sub)}</td></tr>
      ${minRow({ tamTinhCuoi: sub, phuThu: pt })}
      ${r.giam ? `<tr class="disc"><td>🎁 ${esc(r.text)}</td><td>−${money(r.giam)}</td></tr>` : ''}
      <tr class="total"><td>Tổng cộng</td><td>${money(Math.max(0, base - r.giam))}</td></tr></table>
      ${pt ? `<div class="hint">Giá tối thiểu một lần giặt là ${money(giaMin())} – sẽ ghi vào ghi chú đơn và phiếu thu.</div>` : ''}`;
  };
  drawLines(); drawSum();
  setTimeout(() => { const f = $('.ln-q', body); if (f && !f.value) f.focus(); }, 60);

  $('#add-line', body).addEventListener('click', () => { const used = st.lines.map((l) => l.id); const nx = activeSvcs().find((s) => !used.includes(s.id)) || activeSvcs()[0]; st.lines.push({ id: nx ? nx.id : '', soLuong: '' }); drawLines(); drawSum(); });
  $('#pay', body).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const chiTiet = st.lines.map((l) => ({ id: l.id, soLuong: parseNum(l.soLuong) })).filter((l) => l.soLuong > 0);
    if (!chiTiet.length) throw new Error('Nhập số kg / số lượng sau khi cân');
    const d = await nv('nv_thanhtoan', { maDon: o.maDon, chiTiet, apDungUuDai: st.apply });
    upsertOrder(d.don); applyOv(d.tongQuan);
    renderOrder(body, d.don, d.thanhVien);
    showReceipt(d.don, d.thanhVien, d.email === 'khong_co_email' && d.don.loaiKhach === 'vanglai' ? '' : d.email);
  }).catch(() => {}));
  const c = $('#cancel', body);
  if (c) c.addEventListener('click', () => confirmTap(c, 'Bấm lần nữa để hủy đơn #' + o.maDon, () => busy(c, async () => {
    const d = await nv('nv_huydon', { maDon: o.maDon }); upsertOrder(d.don); applyOv(d.tongQuan); closeDetail(body); toast('Đã hủy đơn #' + o.maDon);
  }).catch(() => {})));
  const bk = $('#back', body); if (bk) bk.addEventListener('click', () => renderOrder(body, o, tv));
}

/* Dòng tích lũy trên phiếu: số lần đã nhận đồ; đơn đang chờ lấy (tichLuy 'cho') ghi "+1 khi nhận đồ" */
function receiptLoyalty(o, tv, N) {
  const cho = o.tichLuy === 'cho' && o.trangThai === 'cho_lay';
  const after = tv.soLanTichLuy + (cho ? 1 : 0);
  // Phiếu in đã tính luôn lần giặt này cho khách; hệ thống vẫn chỉ cộng khi bấm nhận đồ
  if (cho) return `Tích lũy ${Math.min(after, N)}/${N} lần${after >= N ? ' – <b>lần sau được ưu đãi!</b>' : ''}`;
  return `Tích lũy ${Math.min(tv.soLanTichLuy, N)}/${N} lần${tv.duocUuDai ? ' – <b>lần sau được ưu đãi!</b>' : ''}`;
}

/* --- Mã QR đăng ký thành viên in trên phiếu thu khách vãng lai ---
   Dẫn tới app thành viên, mở sẵn tab Đăng ký (?dk=1). Tạo ảnh PNG ngay trên máy (không cần mạng), lưu lại dùng tiếp. */
const DK_URL = () => APP_KHACH() + '?dk=1';
const dkQrCache = {};
function dkQR() {
  const url = DK_URL();
  if (dkQrCache[url] !== undefined) return dkQrCache[url];
  if (!window.QRCode) { needQR().then(() => dkQR()).catch(() => {}); return ''; }
  let src = '';
  try {
    if (window.QRCode) {
      const d = document.createElement('div');
      new QRCode(d, { text: url, width: 264, height: 264, correctLevel: QRCode.CorrectLevel.M });
      const c = $('canvas', d);
      src = c ? c.toDataURL('image/png') : (($('img', d) || {}).src || '');
    }
  } catch (e) { src = ''; }
  dkQrCache[url] = src;
  return src;
}

/* Tên ngắn ghi trên băng keo và in trên phiếu thu: tên gọi (chữ cuối) + 3 số cuối SĐT, VD "Trâm 567" */
function tenNgan(o, sdtPhu) {
  const ten = String(o.tenKhach || '').trim().split(/\s+/).pop() || '';
  const cuoi = String(o.sdtCuoi || String(o.sdt || sdtPhu || '').replace(/\D/g, '').slice(-3));
  return [ten, cuoi].filter(Boolean).join(' ');
}

/* --- Phiếu thu (bản gọn: tên + mã khách in to để tìm túi đồ trên kệ) --- */
function receiptHTML(o, tv) {
  const sh = S.shop; const w58 = String(sh.khoGiay) === '58';
  const qr = sh.nganHang && sh.soTaiKhoan && o.thanhTien > 0
    ? `https://img.vietqr.io/image/${encodeURIComponent(sh.nganHang)}-${encodeURIComponent(sh.soTaiKhoan)}-qr_only.png?amount=${o.thanhTien}&addInfo=${encodeURIComponent('YHOUSE DON ' + o.maDon)}&accountName=${encodeURIComponent(sh.chuTaiKhoan || '')}` : '';
  const N = sh.soLanTichLuy;
  const tvien = o.loaiKhach === 'thanhvien' && o.maKH;
  const shopLine = [sh.diaChi ? esc(sh.diaChi) : '', sh.sdtTiem ? '<span style="white-space:nowrap">ĐT ' + esc(sh.sdtTiem) + '</span>' : ''].filter(Boolean).join(' · ');
  const meta = [
    o.sdt || o.sdtCuoi ? 'SĐT ' + maskPhone(o.sdt || o.sdtCuoi) : '',
    o.thanhToanLuc ? 'Xong ' + fmtTime(o.thanhToanLuc) : '',
    o.henLay ? 'Hẹn lấy <b>' + fmtTime(o.henLay) + '</b>' : ''
  ].filter(Boolean).join(' · ');
  const adj = o.phuThu || o.giamGia;
  const dk = tvien ? '' : dkQR();
  const foot = [
    tv && o.loaiKhach === 'thanhvien' ? receiptLoyalty(o, tv, N) : '',
    esc(sh.loiCamOn || 'Cảm ơn quý khách!')
  ].filter(Boolean).join(' · ');
  return `<div class="receipt ${w58 ? 'w58' : ''}">
    <div class="rhead"><img src="logo.png" alt=""><span>${esc(sh.tenTiem)}</span><span class="rtag">PHIẾU THU</span></div>
    ${shopLine ? `<div class="rshop">${shopLine}</div>` : ''}
    ${o.tenKhach ? `<div class="rname">${esc(tenNgan(o))}</div>` : ''}
    <div class="rcode${o.tenKhach ? '' : ' rtop'}">${tvien
      ? `<span class="rkh">${esc(o.maKH)}</span><span class="rdon">Đơn #${o.maDon}</span>`
      : `<span class="rkh">#${o.maDon}</span><span class="rdon">Vãng lai</span>`}</div>
    ${meta ? `<div class="rmeta">${meta}</div>` : ''}
    <table class="rlines">${o.chiTiet.map((l) => `<tr><td>${esc(l.ten)} <span class="q">${num(l.soLuong)}${esc(l.donVi)}×${money(l.gia).replace('đ', '')}</span></td><td class="r">${money(l.thanhTien)}</td></tr>`).join('')}
      ${adj ? `<tr class="sub"><td>Tạm tính</td><td class="r">${money(o.tamTinhCuoi)}</td></tr>` : ''}
      ${o.phuThu ? `<tr><td>Bù đủ giá tối thiểu</td><td class="r">+${money(o.phuThu)}</td></tr>` : ''}
      ${o.giamGia ? `<tr><td>${esc(o.uuDai)}</td><td class="r">-${money(o.giamGia)}</td></tr>` : ''}
      <tr class="tot"><td>TỔNG${o.no ? ' <span class="rno">CHƯA TRẢ</span>' : ''}</td><td class="r">${money(o.thanhTien)}</td></tr>
    </table>
    ${o.phuThu ? `<div class="rnote">* Giá tối thiểu một lần giặt là ${money(o.tamTinhCuoi + o.phuThu)}</div>` : ''}
    ${qr ? `<div class="rqr"><img src="${qr}" alt="VietQR"><div>Quét mã để chuyển khoản<br><b>${esc(sh.nganHang)} · ${esc(sh.soTaiKhoan)}</b><br>${esc(sh.chuTaiKhoan || '')}</div></div>` : ''}
    ${dk ? `<div class="rqr rdk"><img src="${dk}" alt="QR đăng ký thành viên"><div><b class="rdk-t">ĐĂNG KÝ THÀNH VIÊN</b><br>Mở camera điện thoại, quét mã để đăng ký miễn phí.<br><b>${esc(rewardText(sh))}</b>${o.sdt ? '<br>Đăng ký bằng SĐT ' + esc(maskPhone(o.sdt)) + ' để đơn này được ghi vào tài khoản.' : ''}</div></div>` : ''}
    <div class="rfoot">${foot}</div>
  </div>`;
}

function showReceipt(o, tv, emailRes) {
  let note = '';
  if (emailRes === 'ok') note = `<div class="callout green">✉️ Đã gửi email báo khách ra lấy đồ (${esc(o.email)}).</div>`;
  else if (emailRes === 'khong_co_email') note = `<div class="callout amber">Khách không có email – hãy gọi/nhắn ${o.sdt ? esc(o.sdt) : 'khách'} báo đồ đã xong.</div>`;
  else if (emailRes) note = `<div class="callout red">${esc(emailRes)}</div>`;
  const body = openSheet(`
    <h2>Phiếu thu đơn #${o.maDon}</h2>
    <div class="mt-s">${note}</div>
    <div class="km-don"></div>
    <div class="mt" style="background:#f1f5f9;padding:14px;border-radius:12px;overflow:auto">${receiptHTML(o, tv)}</div>
    <div class="row mt"><button class="btn pri lg grow" id="r-print">🖨 In phiếu thu</button><button class="btn lg" id="r-close">Đóng</button></div>
    <p class="hint">Khi hộp in mở ra: chọn máy in hóa đơn, khổ giấy ${esc(S.shop.khoGiay)}mm, lề "Không có" (None), tắt "Đầu trang và chân trang".</p>`);
  drawKmDon($('.km-don', body), o);
  $('#r-print', body).addEventListener('click', () => printReceipt(o, tv));
  $('#r-close', body).addEventListener('click', () => { closeSheet(); openOrder(o.maDon); });
}

function printReceipt(o, tv) {
  const w = String(S.shop.khoGiay) === '58' ? 58 : 80;
  let st = $('#page-style');
  if (!st) { st = document.createElement('style'); st.id = 'page-style'; document.head.appendChild(st); }
  st.textContent = `@media print { @page { size: ${w}mm auto; margin: 0; } }`;
  $('#print-area').innerHTML = receiptHTML(o, tv);
  const imgs = $$('#print-area img');
  const go = () => setTimeout(() => window.print(), 50);
  if (!imgs.length) return go();
  let left = imgs.length; const t = setTimeout(go, 2500);
  imgs.forEach((im) => { if (im.complete) { if (--left === 0) { clearTimeout(t); go(); } } else im.onload = im.onerror = () => { if (--left === 0) { clearTimeout(t); go(); } }; });
}

/* ================== KHÁCH HÀNG ================== */
function renderKhach() {
  const split = isWide() && S.khachTab === 'tv';
  const card = `
    <div class="card">
      <div class="seg" id="kh-seg">
        <button data-t="tv" class="${S.khachTab === 'tv' ? 'on' : ''}">⭐ Thành viên</button>
        <button data-t="vl" class="${S.khachTab === 'vl' ? 'on' : ''}">🚶 Khách vãng lai</button>
      </div>
      <div id="kh-body" class="mt"></div>
    </div>`;
  $('#v-khach').innerHTML = split
    ? `<div class="split"><div class="split-l">${card}</div><div class="card panel" id="kh-detail">${KH_EMPTY}</div></div>`
    : card;
  $$('#kh-seg button').forEach((b) => b.addEventListener('click', () => { S.khachTab = b.dataset.t; renderKhach(); }));
  if (S.khachTab === 'tv') renderMembers(); else renderWalkins();
  if (split && S.selKH) openMember(S.selKH); // quay lại tab: mở lại thành viên đang xem
}

async function renderMembers() {
  const box = $('#kh-body');
  box.innerHTML = `<div class="row"><input class="inp grow" id="m-q" placeholder="Tìm tên, SĐT, mã thành viên" value="${esc(S.memberQ)}"><button class="btn pri" id="m-add">＋ Thêm</button></div><ul class="list mt-s" id="m-list"><li class="empty"><span class="spin"></span> Đang tải…</li></ul>`;
  $('#m-add').addEventListener('click', () => memberForm());
  $('#m-q').addEventListener('input', debounce((e) => { S.memberQ = e.target.value; drawMembers(); }, 150));
  try { if (S.members) { drawMembers(); ensureFreshMembers(); } else { await loadMembers(); drawMembers(); } }
  catch (e) { $('#m-list').innerHTML = `<li class="empty">${esc(e.message)}</li>`; }
}

function drawMembers() {
  const el = $('#m-list'); if (!el) return;
  const q = S.memberQ.trim().toLowerCase(); const qd = q.replace(/\D/g, ''); const qn = normVN(q); const N = S.shop.soLanTichLuy;
  const list = (S.members || []).filter((m) => !q || normVN(m.hoTen).includes(qn) || m.maKH.toLowerCase() === q || (qd.length >= 3 && m.sdt.includes(qd)) || matchMemberLocal(m, q));
  el.innerHTML = list.length ? list.map((m) => `
    <li class="item${isWide() && m.maKH === S.selKH ? ' sel' : ''}" data-id="${esc(m.maKH)}">
      <div class="avatar">${esc((m.hoTen || '?').trim().split(' ').pop()[0] || '?')}</div>
      <div class="grow"><b>${esc(m.hoTen)}</b> ${m.dangNo ? '<span class="badge b-red">Nợ</span>' : ''}<div class="small muted">${esc(m.maKH)} · ${esc(m.sdt)} · ${m.soDon} đơn</div></div>
      <div class="r small">${m.duocUuDai ? '<span class="badge b-amber">🎁 Ưu đãi</span>' : `${tlNum(m)}/${N}`}</div>
    </li>`).join('') : `<li class="empty">${S.members && S.members.length ? 'Không tìm thấy.' : 'Chưa có thành viên nào.'}</li>`;
  $$('#m-list .item').forEach((li) => li.addEventListener('click', () => openMember(li.dataset.id)));
}

function memberForm(m) {
  const body = openSheet(`
    <h2>${m ? 'Sửa thông tin thành viên' : 'Thêm thành viên mới'}</h2>
    <label class="field mt"><span>Họ tên</span><input class="inp" id="f-ten" value="${esc(m ? m.hoTen : '')}"></label>
    <div class="field-row mt">
      <label class="field"><span>SĐT</span><input class="inp" id="f-sdt" inputmode="tel" value="${esc(m ? m.sdt : '')}"></label>
      <label class="field"><span>Email</span><input class="inp" id="f-email" type="email" value="${esc(m ? m.email : '')}"></label>
    </div>
    ${m ? `<label class="field mt"><span>Ghi chú nội bộ</span><input class="inp" id="f-note" value="${esc(m.ghiChu || '')}"></label>
      <label class="check mt"><input type="checkbox" id="f-reset"><span>Đặt lại mật khẩu app thành viên về 6 số cuối SĐT <span class="tiny">(khi khách quên mật khẩu)</span></span></label>`
      : '<p class="hint">Mật khẩu app thành viên ban đầu = 6 số cuối SĐT. Nếu khách từng gửi đồ dạng vãng lai cùng SĐT, các đơn cũ sẽ tự gắn vào.</p>'}
    <button class="btn pri block lg mt" id="f-save" data-busy="Đang lưu…">Lưu</button>`);
  $('#f-save', body).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    if (m) {
      const d = await nv('nv_suathanhvien', { maKH: m.maKH, hoTen: $('#f-ten').value, sdt: $('#f-sdt').value, email: $('#f-email').value, ghiChu: $('#f-note').value, datLaiMatKhau: $('#f-reset').checked });
      toast('Đã lưu' + (d.matKhauMoi ? ` · mật khẩu mới: ${d.matKhauMoi}` : ''), 'ok');
      S.members = null; S.selKH = m.maKH; closeSheet();
      if (S.view === 'khach') renderKhach(); // tải lại danh sách (máy tính: tự mở lại ở cột phải)
      if (!$('#kh-detail')) openMember(m.maKH);
    } else {
      const d = await nv('nv_taothanhvien', { hoTen: $('#f-ten').value, sdt: $('#f-sdt').value, email: $('#f-email').value });
      toast(`Đã tạo ${d.thanhVien.maKH} · mật khẩu app: ${d.matKhauMacDinh}` + (d.donDaGan ? ` · gắn ${d.donDaGan} đơn cũ` : ''), 'ok');
      S.members = null; S.walkins = null; closeSheet(); if (S.view === 'khach') renderKhach();
    }
  }).catch(() => {}));
}

async function openMember(maKH) {
  const loading = '<div class="empty"><span class="spin"></span> Đang tải…</div>';
  const panel = S.view === 'khach' ? panelFor('kh-detail') : null;
  let body;
  if (panel) { body = panel; body.innerHTML = loading; body.scrollTop = 0; S.selKH = maKH; markSel('#m-list', maKH); }
  else body = openSheet(loading, { wide: true });
  const req = (body._req = (body._req || 0) + 1);
  // Hiện ngay theo danh sách đã tải (đơn gần đây), máy chủ trả về đủ lịch sử thì cập nhật
  const mLoc = memberLocal(maKH); let shown = '';
  if (mLoc) {
    const loc = { thanhVien: mLoc, donHang: S.orders.filter((o) => o.maKH === maKH).sort((a, b) => b.maDon - a.maDon) };
    drawMember(body, loc); watchDirty(body); shown = JSON.stringify(loc);
  }
  try {
    const d = await nv('nv_khach', { maKH });
    if (body._req !== req || !body.isConnected) return;
    syncOrders(d.donHang);
    if (shown && (shown === JSON.stringify(d) || body._dirty)) return;
    drawMember(body, d);
  } catch (e) { if (body._req === req && !shown) body.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}

function drawMember(body, d) {
  const m = d.thanhVien; const N = S.shop.soLanTichLuy;
  const dots = Array.from({ length: N + 1 }, (_, i) => i < N ? `<span class="dot ${i < m.soLanTichLuy ? 'on' : (i < m.soLanTichLuy + m.choCong ? 'wait' : '')}">${i < m.soLanTichLuy ? '✓' : ''}</span>` : `<span class="dot gift ${m.duocUuDai ? 'on' : ''}">🎁</span>`).join('');
  const debt = d.donHang.filter((o) => o.no).reduce((a, o) => a + o.thanhTien, 0);
  body.innerHTML = `
    <div class="row" style="padding-right:36px"><div class="avatar" style="width:52px;height:52px;font-size:20px">${esc((m.hoTen || '?').trim().split(' ').pop()[0] || '?')}</div>
      <div class="grow"><h2>${esc(m.hoTen)}</h2><div class="small muted">${esc(m.maKH)} · ${esc(m.sdt)}<br>${m.email ? esc(m.email) : 'chưa có email'} · tham gia ${fmtTime(m.ngayDangKy, true).split(' ').pop()}</div></div></div>
    ${m.ghiChu ? `<div class="callout mt">📝 ${esc(m.ghiChu)}</div>` : ''}
    <div class="card" style="box-shadow:none;border:1.5px solid var(--line)">
      <div class="row between"><b>Tích lũy ưu đãi</b><span class="small muted">Đã đổi quà ${m.soLanDaDoi} lần</span></div>
      <div class="dots mt-s">${dots}</div>
      <div class="small mt-s">${m.duocUuDai ? '🎁 <b>Đơn kế tiếp được ưu đãi.</b>' : `${tlNum(m)}/${N} lần – còn ${N - tlNum(m)} lần nữa.`}${m.choCong ? ` <b>+${m.choCong}</b> lần sẽ cộng khi khách nhận đồ (đơn đã tính tiền, chưa lấy).` : ''} <span class="muted">${esc(rewardText(S.shop))}. Chỉ tính đơn khách đã nhận đồ.</span></div>
    </div>
    ${debt ? `<div class="callout red mt">Đang nợ <b>${money(debt)}</b></div>` : ''}
    <div class="row between mt"><h3>Lịch sử giặt (${d.donHang.length})</h3><div class="row" style="gap:6px"><button class="btn sm" id="m-capma" data-busy="…">🔑 Cấp mã đăng nhập</button><button class="btn sm" id="m-edit">✏️ Sửa thông tin</button></div></div>
    <ul class="list mt-s">${d.donHang.length ? d.donHang.map((o) => `
      <li class="item" data-id="${o.maDon}"><div class="no">#${o.maDon}</div>
        <div class="grow small">${fmtTime(o.taoLuc, true)}<div class="muted ellip">${o.chiTiet.map((l) => esc(l.ten) + ' ' + num(l.soLuong) + l.donVi).join(', ') || 'Chưa cân'}${o.uuDai ? ' · 🎁' : ''}</div></div>
        <div class="r">${statusBadge(o.trangThai)}${o.no ? ' <span class="badge b-red">Nợ</span>' : ''}<div class="small num mt-s">${o.thanhTien ? money(o.thanhTien) : ''}</div></div></li>`).join('') : '<li class="empty">Chưa có đơn.</li>'}</ul>`;
  $('#m-edit', body).addEventListener('click', () => memberForm(m));
  $('#m-capma', body).addEventListener('click', (e) => busy(e.currentTarget, () => capMa(m)).catch(() => {}));
  $$('.item', body).forEach((li) => li.addEventListener('click', () => openOrder(+li.dataset.id)));
}


async function renderWalkins() {
  const box = $('#kh-body');
  box.innerHTML = '<p class="hint" style="margin-top:0">Danh sách khách gửi đồ không đăng ký thành viên (gộp theo SĐT, hoặc tên + 3 số cuối). Có đủ SĐT thì chuyển thành thành viên được – các đơn cũ sẽ gắn vào tài khoản mới. Khách chỉ cho 3 số cuối: đăng ký ở tab Nhận đồ lần sau.</p><ul class="list" id="w-list"><li class="empty"><span class="spin"></span> Đang tải…</li></ul>';
  try {
    if (!S.walkins) S.walkins = await nv('nv_vanglai');
    const el = $('#w-list');
    el.innerHTML = S.walkins.length ? S.walkins.map((w, i) => `
      <li class="item" style="cursor:default">
        <div class="avatar" style="background:#f1f5f9;color:var(--ink2)">${esc((w.tenKhach || '?').trim().split(' ').pop()[0] || '?')}</div>
        <div class="grow"><b>${esc(w.tenKhach || (w.sdt ? 'Khách vãng lai' : 'Khách vãng lai không tên'))}</b> ${w.dangNo ? '<span class="badge b-red">Nợ</span>' : ''}
          <div class="small muted">${w.sdt ? esc(w.sdt) : w.sdtCuoi ? '••••' + esc(w.sdtCuoi) : 'không có SĐT'} · ${w.soDon} đơn · ${money(w.tongTien)} · lần cuối ${fmtTime(w.lanCuoi)}</div>
          <div class="small muted">Đơn: ${w.dsDon.map((x) => `<a href="#" data-don="${x}">#${x}</a>`).join(' ')}</div></div>
        <div class="r">${w.sdt && w.tenKhach ? `<button class="btn soft sm" data-i="${i}">⭐ Lên thành viên</button>` : ''}</div>
      </li>`).join('') : '<li class="empty">Chưa có khách vãng lai.</li>';
    $$('#w-list [data-don]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openOrder(+a.dataset.don); }));
    $$('#w-list button[data-i]').forEach((b) => b.addEventListener('click', () => {
      const w = S.walkins[+b.dataset.i];
      confirmTap(b, 'Bấm lần nữa', () => busy(b, async () => {
        const d = await nv('nv_taothanhvien', { hoTen: w.tenKhach, sdt: w.sdt, email: w.email });
        toast(`Đã tạo ${d.thanhVien.maKH} cho ${w.tenKhach} · mật khẩu app: ${d.matKhauMacDinh} · gắn ${d.donDaGan} đơn`, 'ok');
        S.walkins = null; S.members = null; loadOrders(); renderWalkins();
      }).catch(() => {}));
    }));
  } catch (e) { $('#w-list').innerHTML = `<li class="empty">${esc(e.message)}</li>`; }
}

/* ================== BẢNG GIÁ ================== */
function renderGia() {
  const rows = S.services.map((s) => ({ ...s }));
  const units = ['kg', 'cái', 'đôi', 'bộ', 'túi', 'lần', 'm²'];
  const draw = () => {
    $('#v-gia').innerHTML = `
      <div class="card gia-main">
        <div class="card-h"><h2>Bảng giá dịch vụ</h2><span class="tiny">Tắt = ẩn khỏi menu</span></div>
        <div id="svc-list">${rows.map((s, i) => `
          <div class="svc" data-i="${i}">
            <input class="inp svc-name ${s.dangBan ? '' : 'off'}" data-k="ten" value="${esc(s.ten)}" placeholder="Tên dịch vụ">
            <input class="inp" data-k="gia" inputmode="numeric" value="${s.gia || ''}" placeholder="Giá (đ)">
            <select class="inp" data-k="donVi">${[...new Set([...units, s.donVi])].map((u) => `<option ${u === s.donVi ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select>
            <label class="switch" title="Đang dùng"><input type="checkbox" data-k="dangBan" ${s.dangBan ? 'checked' : ''}><span></span></label>
          </div>`).join('')}</div>
        <button class="btn ghost sm mt-s" id="svc-add">＋ Thêm dịch vụ</button>
        <p class="hint">Đơn cũ vẫn giữ giá lúc tính tiền, đổi giá chỉ áp dụng cho đơn mới. Muốn bỏ một dịch vụ, nên tắt thay vì xóa tên.</p>
        <button class="btn pri block lg mt" id="svc-save" data-busy="Đang lưu…">Lưu bảng giá</button>
      </div>
      <div class="card">
        <h2>Giá tối thiểu 1 lần giặt</h2>
        <label class="field mt"><span>Số tiền (đ) <em>0 = không áp</em></span><input class="inp" id="min-gia" inputmode="numeric" value="${giaMin() || 0}"></label>
        <p class="hint">Đơn có tiền dịch vụ (số cân × đơn giá) thấp hơn mức này sẽ tính bằng mức này. Phiếu thu và ghi chú đơn sẽ ghi "Giá tối thiểu một lần giặt là …". Ưu đãi thành viên trừ sau khi đã bù.</p>
        <button class="btn block mt" id="min-save" data-busy="Đang lưu…">Lưu giá tối thiểu</button>
      </div>`;
    $$('#svc-list .svc').forEach((row) => {
      const i = +row.dataset.i;
      $$('[data-k]', row).forEach((inp) => inp.addEventListener(inp.type === 'checkbox' || inp.tagName === 'SELECT' ? 'change' : 'input', () => {
        const k = inp.dataset.k;
        rows[i][k] = k === 'dangBan' ? inp.checked : k === 'gia' ? parseNum(inp.value.replace(/\./g, '')) : inp.value;
        if (k === 'dangBan') $('.svc-name', row).classList.toggle('off', !inp.checked);
      }));
    });
    $('#svc-add').addEventListener('click', () => { rows.push({ id: '', ten: '', gia: 0, donVi: 'cái', dangBan: true }); draw(); const n = $$('#svc-list .svc-name'); n[n.length - 1].focus(); });
    $('#svc-save').addEventListener('click', (e) => busy(e.currentTarget, async () => {
      S.services = await nv('nv_luubanggia', { bangGia: rows });
      toast('Đã lưu bảng giá', 'ok'); renderGia();
    }).catch(() => {}));
    $('#min-save').addEventListener('click', (e) => busy(e.currentTarget, async () => {
      const v = Math.max(0, Math.round(parseNum($('#min-gia').value.replace(/\./g, ''))));
      S.shop = await nv('nv_luucaidat', { caiDat: { giaToiThieu: String(v) } });
      toast(v ? 'Giá tối thiểu: ' + money(v) + '/lần' : 'Đã tắt giá tối thiểu', 'ok'); renderGia();
    }).catch(() => {}));
  };
  draw();
}

/* ================== CÀI ĐẶT ================== */
function renderCaiDat() {
  const s = S.shop;
  const custUrl = location.href.replace(/quay\.html.*$/, '');
  $('#v-caidat').innerHTML = `
    <div class="card">
      <h2>Thông tin tiệm</h2>
      <label class="field mt"><span>Tên tiệm</span><input class="inp" data-k="tenTiem" value="${esc(s.tenTiem)}"></label>
      <label class="field"><span>Địa chỉ</span><input class="inp" data-k="diaChi" value="${esc(s.diaChi)}"></label>
      <label class="field"><span>SĐT tiệm</span><input class="inp" data-k="sdtTiem" inputmode="tel" value="${esc(s.sdtTiem)}"></label>
    </div>
    <div class="card">
      <h2>Ưu đãi thành viên</h2>
      <div class="field-row mt">
        <label class="field"><span>Giặt đủ (lần)</span><input class="inp" data-k="soLanTichLuy" inputmode="numeric" value="${s.soLanTichLuy}"></label>
        <label class="field"><span>Kiểu ưu đãi</span><select class="inp" data-k="loaiUuDai"><option value="kg" ${s.loaiUuDai === 'kg' ? 'selected' : ''}>Tặng số kg</option><option value="phantram" ${s.loaiUuDai === 'phantram' ? 'selected' : ''}>Giảm %</option></select></label>
      </div>
      <div class="field-row mt">
        <label class="field"><span>Số kg tặng / % giảm</span><input class="inp" data-k="giaTriUuDai" inputmode="decimal" value="${num(s.giaTriUuDai)}"></label>
        <label class="field"><span>Đơn tối thiểu (kg) <em>0 = mọi đơn</em></span><input class="inp" data-k="kgToiThieu" inputmode="decimal" value="${num(s.kgToiThieu)}"></label>
      </div>
      <div class="callout mt" id="rw-text">${esc(rewardText(s))}</div>
    </div>
    <div class="card">
      <h2>Phiếu thu & chuyển khoản</h2>
      <label class="field mt"><span>Khổ giấy máy in hóa đơn</span><select class="inp" data-k="khoGiay"><option value="80" ${String(s.khoGiay) === '80' ? 'selected' : ''}>80mm (phổ biến)</option><option value="58" ${String(s.khoGiay) === '58' ? 'selected' : ''}>58mm (máy nhỏ)</option></select></label>
      <div class="field-row mt">
        <label class="field"><span>Ngân hàng <em>(VCB, MB, TCB…)</em></span><input class="inp" data-k="nganHang" value="${esc(s.nganHang)}" placeholder="Để trống = không in QR"></label>
        <label class="field"><span>Số tài khoản</span><input class="inp" data-k="soTaiKhoan" inputmode="numeric" value="${esc(s.soTaiKhoan)}"></label>
      </div>
      <label class="field"><span>Chủ tài khoản</span><input class="inp" data-k="chuTaiKhoan" value="${esc(s.chuTaiKhoan)}"></label>
      <label class="field"><span>Dòng cuối phiếu thu</span><input class="inp" data-k="loiCamOn" value="${esc(s.loiCamOn)}"></label>
      <p class="hint">Điền ngân hàng + số tài khoản thì phiếu thu sẽ có mã VietQR kèm sẵn số tiền.</p>
    </div>
    <div class="card">
      <h2>Mã đơn & bảo mật</h2>
      <div class="field-row mt">
        <label class="field"><span>Số đơn kế tiếp</span><input class="inp" data-k="maDonTiepTheo" inputmode="numeric" value="${s.maDonTiepTheo}"></label>
        <label class="field"><span>Đổi PIN <em>(để trống = giữ nguyên)</em></span><input class="inp" id="pin-new" inputmode="numeric" maxlength="8" placeholder="4–8 số"></label>
      </div>
    </div>
    <button class="btn pri block lg mt" id="cd-save" data-busy="Đang lưu…">Lưu cài đặt</button>
    <div class="card">
      <h2>🔒 Mật khẩu quản trị</h2>
      <p class="hint" style="margin-top:4px">Dùng để mở Doanh thu, Bảng giá, Cài đặt. Khác với PIN nhân viên – chỉ chủ tiệm biết.</p>
      <div class="field-row mt">
        <label class="field"><span>Mật khẩu mới <em>(≥ 6 ký tự)</em></span><input class="inp" id="qt-m1" type="password" autocomplete="off"></label>
        <label class="field"><span>Nhập lại</span><input class="inp" id="qt-m2" type="password" autocomplete="off"></label>
      </div>
      <button class="btn block mt" id="qt-save" data-busy="Đang lưu…">Đổi mật khẩu quản trị</button>
    </div>
    <div class="card" id="km-card">
      <div class="card-h"><h2>🎉 Khuyến mãi nhỏ</h2><button class="btn pri sm" id="km-add">＋ Thêm chương trình</button></div>
      <p class="hint" style="margin-top:4px">VD: "Giặt đồ tặng nước". Chương trình <b>đang bật và trong thời gian áp dụng</b> tự hiện thông báo trên app thành viên. Email chỉ gửi khi bấm <b>Gửi email</b> trong từng chương trình.</p>
      <ul class="list mt-s" id="km-list"><li class="empty"><span class="spin"></span> Đang tải…</li></ul>
    </div>
    <div class="card">
      <h2>App thành viên cho khách</h2>
      <p class="small muted">Gửi link này cho khách để đăng ký thành viên, lấy mã QR và xem lịch sử giặt:</p>
      <div class="row"><input class="inp grow" readonly value="${esc(custUrl)}" id="cust-url"><button class="btn" id="copy-url">Chép</button></div>
      <button class="btn danger block mt" id="logout">Đăng xuất app quầy</button>
    </div>`;
  const collect = () => { const c = {}; $$('#v-caidat [data-k]').forEach((i) => (c[i.dataset.k] = i.value)); ['giaTriUuDai', 'kgToiThieu'].forEach((k) => (c[k] = String(parseNum(c[k])))); return c; };
  $$('#v-caidat [data-k]').forEach((i) => i.addEventListener('input', () => { const c = collect(); $('#rw-text').textContent = rewardText({ soLanTichLuy: +c.soLanTichLuy || 1, loaiUuDai: c.loaiUuDai, giaTriUuDai: +c.giaTriUuDai, kgToiThieu: +c.kgToiThieu }); }));
  $('#cd-save').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const pinMoi = $('#pin-new').value.trim();
    S.shop = await nv('nv_luucaidat', { caiDat: collect(), pinMoi });
    if (pinMoi) { S.pin = pinMoi; localStorage.setItem('yh_pin', pinMoi); }
    renderHeader(); toast('Đã lưu cài đặt', 'ok'); renderCaiDat();
  }).catch(() => {}));
  $('#qt-save').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const a = $('#qt-m1').value, b = $('#qt-m2').value;
    if (a.length < 6) throw new Error('Mật khẩu quản trị cần ít nhất 6 ký tự');
    if (a !== b) throw new Error('Hai lần nhập không giống nhau');
    if (a === S.pin) throw new Error('Không đặt trùng PIN nhân viên');
    await nv('nv_qt_doimk', { moi: a });
    qtUnlock(a); $('#qt-m1').value = ''; $('#qt-m2').value = '';
    toast('Đã đổi mật khẩu quản trị', 'ok');
  }).catch(() => {}));
  $('#copy-url').addEventListener('click', () => { navigator.clipboard?.writeText($('#cust-url').value).then(() => toast('Đã chép link'), () => $('#cust-url').select()); });
  $('#logout').addEventListener('click', () => { localStorage.removeItem('yh_pin'); S.pin = ''; location.reload(); });
  $('#km-add').addEventListener('click', () => kmForm(null));
  loadKM();
}

/* ================== QUÀ KHUYẾN MÃI TRÊN ĐƠN ==================
   Đơn đã tính tiền + chương trình đang chạy: hiện quà kèm nút "Đã tặng" (ở chi tiết đơn, phiếu thu vừa thanh toán, màn giao đồ).
   Máy chủ kiểm lại điều kiện và lượt (nv_km_tang). Bấm nhầm: "Bỏ đánh dấu" (bấm 2 lần).
   Khách vãng lai không có tài khoản: không giới hạn lượt, nhân viên tự quyết; vẫn ghi "Đã tặng" trên đơn nhưng không tính lượt. */
function kmLuot(k) {
  if (k.vangLai) return 'Khách vãng lai: không giới hạn lượt, bạn tự quyết';
  return k.gioiHan ? `Thành viên đã nhận ${k.daNhan}/${k.gioiHan} lần · đơn này là lần ${k.daNhan + 1}` : 'Không giới hạn số lần';
}
function kmDonHTML(o, title) {
  const ds = o.khuyenMai || [];
  if (!ds.length) return '';
  return `<div class="km-don-box mt">
    <div class="km-don-h">🎁 ${title ? esc(title) : 'Quà khuyến mãi'}</div>
    ${ds.map((k) => {
    if (k.daTang) {
      return `<div class="km-don-i ok">
        <div class="grow"><b>${esc(k.ten)}</b> <span class="badge b-green">✓ Đã tặng</span>
          <div class="tiny">Tặng lúc ${fmtTime(k.tangLuc)}${k.vangLai ? ' · khách vãng lai, không tính lượt' : k.gioiHan ? ` · thành viên đã nhận ${k.daNhan + 1}/${k.gioiHan} lần` : ''}</div>
          ${k.vuotGioiHan ? `<div class="tiny warn-t">⚠️ Khách này đã nhận ${k.daNhan + 1} lần, quá giới hạn ${k.gioiHan} lần (do sửa khách).</div>` : ''}
          ${k.thieuTien ? `<div class="tiny warn-t">⚠️ Tiền đơn giờ là ${money(k.thanhTien)}, chưa đủ ${money(k.donToiThieu)}.</div>` : ''}</div>
        <button class="btn ghost sm" data-km-huy="${esc(k.id)}" data-busy="Đang lưu…">Bỏ đánh dấu</button>
      </div>`;
    }
    if (k.duDieuKien) {
      return `<div class="km-don-i">
        <div class="grow"><b>${esc(k.ten)}</b>${k.moTa ? `<div class="small" style="white-space:pre-line">${esc(k.moTa)}</div>` : ''}<div class="tiny">${esc(kmLuot(k))}</div></div>
        <button class="btn pri sm" data-km-tang="${esc(k.id)}" data-busy="Đang lưu…">✅ Đã tặng</button>
      </div>`;
    }
    return `<div class="km-don-i off"><div class="grow"><b>${esc(k.ten)}</b><div class="tiny">${k.hetLuot ? '🚫 ' : ''}${esc(k.lyDo)}</div></div></div>`;
  }).join('')}
  </div>`;
}
function bindKmDon(wrap, o, onDone) {
  const act = async (idKM, huy) => {
    const d = await nv('nv_km_tang', { maDon: o.maDon, idKM, huy });
    o.khuyenMai = d.don.khuyenMai; upsertOrder(d.don);
    toast(huy ? `Đã bỏ đánh dấu quà đơn #${o.maDon}` : `Đã ghi tặng quà cho đơn #${o.maDon}`, 'ok');
    onDone(huy);
  };
  $$('[data-km-tang]', wrap).forEach((b) => b.addEventListener('click', () => busy(b, () => act(b.dataset.kmTang, false)).catch(() => {})));
  $$('[data-km-huy]', wrap).forEach((b) => b.addEventListener('click', () => confirmTap(b, 'Bấm lần nữa để bỏ đánh dấu', () => busy(b, () => act(b.dataset.kmHuy, true)).catch(() => {}))));
}
function drawKmDon(wrap, o) {
  if (!wrap) return;
  wrap.innerHTML = kmDonHTML(o);
  bindKmDon(wrap, o, () => drawKmDon(wrap, o));
}
/* Màn giao đồ: quà của từng đơn chờ lấy (tặng lúc khách lấy đồ) */
function kmMerge(st, cho) { cho.forEach((x) => { const o = st.cho.find((y) => y.maDon === x.maDon); if (o && x.khuyenMai) o.khuyenMai = x.khuyenMai; }); }
function drawGiaoKM(body, st) {
  const wrap = $('#gd-km', body); if (!wrap) return;
  const ds = st.cho.filter((o) => o.khuyenMai && o.khuyenMai.length);
  wrap.innerHTML = ds.map((o) => `<div data-kmd="${o.maDon}">${kmDonHTML(o, st.cho.length > 1 ? `Quà khuyến mãi · Đơn #${o.maDon}` : '')}</div>`).join('');
  ds.forEach((o) => bindKmDon($(`[data-kmd="${o.maDon}"]`, wrap), o, () => {
    drawGiaoKM(body, st);
    if (st.vl || st.cho.length < 2) return;
    // Thành viên nhiều đơn: lượt thay đổi ảnh hưởng các đơn khác → hỏi lại máy chủ
    nv('nv_khach', { maKH: st.m.maKH }).then((d) => { if (!wrap.isConnected) return; kmMerge(st, d.donHang); drawGiaoKM(body, st); }).catch(() => {});
  }));
  // Khách vãng lai tìm ngay trên máy: đơn chưa có thông tin quà thì hỏi máy chủ (thành viên đã có nv_khach lo)
  const thieu = st.vl ? st.cho.filter((o) => !o.khuyenMai && !o._kmHoi) : [];
  thieu.forEach((o) => { o._kmHoi = 1; });
  if (thieu.length) {
    Promise.all(thieu.map((o) => nv('nv_xemdon', { maDon: o.maDon }).then((d) => { o.khuyenMai = d.don.khuyenMai || []; }).catch(() => {})))
      .then(() => { if (wrap.isConnected) drawGiaoKM(body, st); });
  }
}

/* ================== KHUYẾN MÃI NHỎ ================== */
const KM_ST = {
  chay: { t: 'Đang chạy', c: 'b-green' }, sap: { t: 'Sắp bắt đầu', c: 'b-blue' },
  het: { t: 'Đã kết thúc', c: 'b-gray' }, tat: { t: 'Đang tắt', c: 'b-gray' }
};
const dmy = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
const kmRule = (k) => [k.gioiHan ? `tối đa ${k.gioiHan} lần/thành viên` : '', k.donToiThieu ? `đơn từ ${money(k.donToiThieu)}` : ''].filter(Boolean).join(' · ');
const kmRange = (k) => (k.batDau && k.ketThuc ? `${dmy(k.batDau)} – ${dmy(k.ketThuc)}` : k.ketThuc ? `đến ${dmy(k.ketThuc)}` : k.batDau ? `từ ${dmy(k.batDau)}` : 'không giới hạn ngày');

async function loadKM() {
  try { S.km = await nv('nv_km_ds'); drawKM(); }
  catch (e) { const el = $('#km-list'); if (el) el.innerHTML = `<li class="empty">${esc(e.message)}</li>`; }
}

function drawKM() {
  const el = $('#km-list'); if (!el || !S.km) return;
  const ds = S.km.ds;
  el.innerHTML = ds.length ? ds.map((k) => `
    <li class="item" data-id="${esc(k.id)}">
      <div class="grow"><b>${esc(k.ten)}</b> <span class="badge ${KM_ST[k.trangThai].c}">${KM_ST[k.trangThai].t}</span>
        <div class="small muted ellip">${esc(kmRange(k))}${k.moTa ? ' · ' + esc(k.moTa) : ''}</div>
        ${kmRule(k) || k.soLanTang ? `<div class="tiny">🎁 ${[kmRule(k), k.soLanTang ? `đã tặng ${k.soLanTang} lần` : ''].filter(Boolean).join(' · ')}</div>` : ''}
        <div class="tiny">✉️ Đã gửi email ${k.daGui} người${k.conLai && k.trangThai !== 'tat' && k.trangThai !== 'het' ? ` · còn ${k.conLai} người chưa nhận` : ''}</div></div>
      <div class="r">›</div>
    </li>`).join('') : '<li class="empty">Chưa có chương trình nào. Bấm "＋ Thêm chương trình".</li>';
  $$('#km-list .item').forEach((li) => li.addEventListener('click', () => kmForm(S.km.ds.find((k) => k.id === li.dataset.id))));
}

function kmForm(k) {
  const body = openSheet(`
    <h2 style="padding-right:36px">${k ? 'Chương trình khuyến mãi' : 'Thêm chương trình khuyến mãi'}</h2>
    <label class="field mt"><span>Tên chương trình</span><input class="inp" id="km-ten" maxlength="80" placeholder="VD: Giặt đồ tặng nước" value="${esc(k ? k.ten : '')}"></label>
    <label class="field"><span>Mô tả <em>(khách sẽ đọc trên app và email)</em></span><textarea class="inp" id="km-mota" rows="3" maxlength="600" placeholder="VD: Mỗi đơn giặt từ 5kg được tặng 1 ly nước ép tại quầy.">${esc(k ? k.moTa : '')}</textarea></label>
    <div class="field-row mt">
      <label class="field"><span>Bắt đầu <em>(trống = ngay)</em></span><input class="inp" type="date" id="km-bd" value="${esc(k ? k.batDau : ymd(new Date()))}"></label>
      <label class="field"><span>Kết thúc <em>(trống = không hạn)</em></span><input class="inp" type="date" id="km-kt" value="${esc(k ? k.ketThuc : '')}"></label>
    </div>
    <div class="field-row mt">
      <label class="field"><span>Mỗi thành viên được nhận tối đa <em>(lần, trống = không giới hạn)</em></span><input class="inp" id="km-gh" inputmode="numeric" placeholder="Không giới hạn" value="${esc(k && k.gioiHan ? k.gioiHan : '')}"></label>
      <label class="field"><span>Đơn tối thiểu <em>(đ, trống = đơn nào cũng được)</em></span><input class="inp" id="km-min" inputmode="numeric" placeholder="VD: 50000" value="${esc(k && k.donToiThieu ? k.donToiThieu : '')}"></label>
    </div>
    <p class="hint" style="margin-top:0">Đơn tối thiểu tính theo tiền khách trả. Lúc thanh toán / giao đồ, đơn đủ điều kiện hiện nút <b>Đã tặng</b>; thành viên dùng hết lượt thì app báo "đã nhận đủ". Khách vãng lai không có tài khoản nên không giới hạn, nhân viên tự quyết.</p>
    <label class="check mt"><span class="switch"><input type="checkbox" id="km-bat" ${!k || k.bat ? 'checked' : ''}><span></span></span><span>Bật chương trình <span class="tiny">(tắt = ẩn khỏi app khách, không gửi email được)</span></span></label>
    ${k && k.soLanTang ? `<p class="small mt-s">🎁 Đã tặng <b>${k.soLanTang}</b> lần.</p>` : ''}
    <button class="btn pri block lg mt" id="km-save" data-busy="Đang lưu…">Lưu</button>
    <div id="km-send"></div>`, { wide: true });
  drawKmSend(body, k);
  $('#km-save', body).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const km = { id: k ? k.id : '', ten: $('#km-ten', body).value, moTa: $('#km-mota', body).value, batDau: $('#km-bd', body).value, ketThuc: $('#km-kt', body).value, bat: $('#km-bat', body).checked,
      gioiHan: $('#km-gh', body).value.trim(), donToiThieu: $('#km-min', body).value.trim() };
    const ten = km.ten.trim();
    if (!ten) throw new Error('Vui lòng nhập tên chương trình');
    const before = new Set((S.km ? S.km.ds : []).map((x) => x.id));
    S.km = await nv('nv_km_luu', { km });
    drawKM();
    const saved = k ? S.km.ds.find((x) => x.id === k.id) : S.km.ds.find((x) => !before.has(x.id)) || S.km.ds.find((x) => x.ten === ten);
    toast(k ? 'Đã lưu chương trình' : 'Đã tạo chương trình' + (saved && saved.trangThai === 'chay' ? ' – đang hiện trên app thành viên' : ''), 'ok');
    if (saved) { k = saved; $('h2', body).textContent = 'Chương trình khuyến mãi'; drawKmSend(body, k); }
  }).catch(() => {}));
}

/* Khu vực gửi email của 1 chương trình: chỉ gửi khi bấm, bấm lần nữa để xác nhận (nêu số người nhận) */
function drawKmSend(body, k) {
  const box = $('#km-send', body); if (!box) return;
  if (!k) { box.innerHTML = '<p class="hint mt">Lưu chương trình xong mới gửi email được.</p>'; return; }
  const hm = S.km ? S.km.hanMucConLai : 0;
  const canSend = k.trangThai === 'chay' || k.trangThai === 'sap';
  const n = Math.min(k.conLai, hm);
  box.innerHTML = `
    <div class="card" style="box-shadow:none;border:1.5px solid var(--line);margin-top:16px">
      <h3>✉️ Gửi email cho thành viên</h3>
      <p class="small mt-s" style="margin-bottom:0">Đã gửi: <b>${k.daGui}</b> người${k.guiLanCuoi ? ` (lần cuối ${fmtTime(k.guiLanCuoi)})` : ''}. Chưa nhận: <b>${k.conLai}</b> người <span class="muted">(thành viên có email, không tắt nhận khuyến mãi)</span>.</p>
      <p class="small" style="margin:4px 0 0">Hôm nay còn gửi được <b>${hm}</b> email khuyến mãi <span class="muted">(Gmail giới hạn ~100 email/ngày, đã chừa ${S.km ? S.km.duPhong : 10} email báo đồ giặt xong)</span>.</p>
      ${!canSend ? `<div class="callout amber mt-s">Chương trình ${k.trangThai === 'tat' ? 'đang tắt' : 'đã kết thúc'} nên không gửi email được.</div>`
        : !k.conLai ? '<div class="callout green mt-s">Tất cả thành viên có email đã nhận email chương trình này.</div>'
        : !hm ? '<div class="callout amber mt-s">Hôm nay đã hết lượt gửi email. Ngày mai bấm gửi tiếp – người đã nhận sẽ không nhận lại.</div>'
        : `<button class="btn pri block lg mt" id="km-go" data-busy="Đang gửi…">✉️ Gửi email cho ${n} thành viên</button>
           ${k.conLai > hm ? `<p class="hint">Hôm nay gửi được ${hm}/${k.conLai} người. ${k.conLai - hm} người còn lại: ngày mai mở lại chương trình này bấm gửi tiếp (không gửi trùng).</p>` : ''}`}
      <div id="km-prog"></div>
    </div>`;
  const go = $('#km-go', box);
  if (go) go.addEventListener('click', () => confirmTap(go, `Bấm lần nữa để gửi email cho ${n} người`, () => busy(go, async () => {
    let tong = 0; let last = null; const loi = [];
    for (let vong = 0; vong < 20; vong++) {
      const d = await nv('nv_km_gui', { id: k.id, apiUrl: window.API_URL || '' });
      last = d; tong += d.daGuiLanNay; loi.push(...d.loi);
      S.km = d.ds; S.km.hanMucConLai = d.hanMucConLai;
      $('#km-prog', box).innerHTML = `<div class="hint">Đã gửi ${tong} email…</div>`;
      if (!d.daGuiLanNay || !d.conLai || !d.hanMucConLai || d.loi.length) break;
    }
    drawKM();
    k = S.km.ds.find((x) => x.id === k.id) || k;
    drawKmSend(body, k);
    const msg = `Đã gửi ${tong} email` + (last && last.conLai ? ` · còn ${last.conLai} người chưa nhận` : '');
    toast(msg, tong ? 'ok' : 'err');
    if (loi.length) $('#km-prog', box).innerHTML = `<div class="callout red mt-s small">Một số email lỗi: ${loi.map(esc).join('; ')}</div>`;
  }).catch(() => {})));
}

/* ================== DOANH THU ================== */
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function renderBaoCao() {
  const now = new Date();
  if (!S.bc) S.bc = { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now), preset: 'thang' };
  $('#v-bc').innerHTML = `
    <div class="card bc-filter">
      <h2>Thống kê doanh thu</h2>
      <div class="field-row mt">
        <label class="field"><span>Từ ngày</span><input class="inp" type="date" id="bc-from" value="${S.bc.from}"></label>
        <label class="field"><span>Đến ngày</span><input class="inp" type="date" id="bc-to" value="${S.bc.to}"></label>
      </div>
      <div class="chips mt-s" id="bc-pre">
        <button class="chip" data-p="homnay">Hôm nay</button>
        <button class="chip" data-p="7ngay">7 ngày qua</button>
        <button class="chip" data-p="thang">Tháng này</button>
        <button class="chip" data-p="thangtruoc">Tháng trước</button>
      </div>
    </div>
    <div id="bc-body"></div>`;
  const set = (f, t, p) => { S.bc = { from: ymd(f), to: ymd(t), preset: p }; $('#bc-from').value = S.bc.from; $('#bc-to').value = S.bc.to; drawBaoCao(); };
  $$('#bc-pre .chip').forEach((c) => c.addEventListener('click', () => {
    const n = new Date(), p = c.dataset.p;
    if (p === 'homnay') set(n, n, p);
    if (p === '7ngay') set(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 6), n, p);
    if (p === 'thang') set(new Date(n.getFullYear(), n.getMonth(), 1), n, p);
    if (p === 'thangtruoc') set(new Date(n.getFullYear(), n.getMonth() - 1, 1), new Date(n.getFullYear(), n.getMonth(), 0), p);
  }));
  ['#bc-from', '#bc-to'].forEach((id) => $(id).addEventListener('change', () => { S.bc = { from: $('#bc-from').value, to: $('#bc-to').value, preset: '' }; drawBaoCao(); }));
  drawBaoCao();
}

function drawBaoCao() {
  const box = $('#bc-body'); if (!box) return;
  $$('#bc-pre .chip').forEach((c) => c.classList.toggle('on', c.dataset.p === S.bc.preset));
  let { from, to } = S.bc;
  if (!from || !to) { box.innerHTML = ''; return; }
  if (from > to) [from, to] = [to, from];
  const days = [];
  for (let d = new Date(from + 'T00:00:00'); ymd(d) <= to; d.setDate(d.getDate() + 1)) { days.push(ymd(d)); if (days.length > 400) break; }
  const map = {}; days.forEach((d) => (map[d] = { tien: 0, don: 0 }));
  let tong = 0, soDon = 0, kg = 0, giam = 0, no = 0, tv = 0, vl = 0, moi = 0;
  S.orders.forEach((o) => {
    if (o.trangThai === 'da_huy') return;
    const nd = String(o.taoLuc).slice(0, 10);
    if (nd >= from && nd <= to) moi++;
    const d = String(o.thanhToanLuc || '').slice(0, 10);
    if (!d || d < from || d > to) return;
    map[d].tien += o.thanhTien; map[d].don++;
    tong += o.thanhTien; soDon++; giam += o.giamGia;
    if (o.no) no += o.thanhTien;
    if (o.loaiKhach === 'thanhvien') tv += o.thanhTien; else vl += o.thanhTien;
    o.chiTiet.forEach((l) => { if (l.donVi === 'kg') kg += l.soLuong; });
  });
  const vals = days.map((d) => map[d].tien);
  const max = Math.max(...vals, 1);
  const best = days.reduce((a, d) => (map[d].tien > (map[a] || { tien: -1 }).tien ? d : a), days[0]);
  const dm = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
  // biểu đồ cột SVG (trục tiền bên trái + đường kẻ ngang)
  const short = (n) => n >= 1e6 ? (Math.round(n / 1e5) / 10 + ' tr').replace('.', ',') : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);
  const niceStep = (m) => { const raw = m / 5; const p = Math.pow(10, Math.floor(Math.log10(raw || 1))); const f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
  const stepY = niceStep(max); const top = Math.ceil(max / stepY) * stepY || stepY; const ticks = Math.round(top / stepY);
  const W = Math.max(720, days.length * 28), H = 320, padL = 58, padR = 12, padT = 18, padB = 34;
  const cw = W - padL - padR, ch = H - padT - padB, slot = cw / days.length, bw = Math.min(46, slot * 0.42);
  const labelEvery = Math.ceil(days.length / 16);
  let grid = '';
  for (let i = 0; i <= ticks; i++) {
    const v = stepY * i, y = padT + ch - ch * v / top;
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${i ? '#e5e7eb' : '#9ca3af'}"></line>
      <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="12" fill="#6b7280">${short(v)}</text>`;
  }
  const bars = days.map((d, i) => {
    const v = map[d].tien, h = ch * v / top;
    const cx = padL + slot * i + slot / 2, x = cx - bw / 2, y = padT + ch - h;
    return `<g><title>${dm(d)}: ${money(v)} · ${map[d].don} đơn</title>
      <rect x="${cx - slot / 2}" y="${padT}" width="${slot}" height="${ch}" fill="transparent"></rect>
      ${v ? `<rect x="${x}" y="${y}" width="${bw}" height="${h}" fill="var(--pri)"></rect>` : ''}
      <line x1="${cx}" y1="${padT + ch}" x2="${cx}" y2="${padT + ch + 4}" stroke="#9ca3af"></line>
      ${i % labelEvery === 0 ? `<text x="${cx}" y="${H - 12}" text-anchor="middle" font-size="12" fill="#4b5563">${+d.slice(8, 10)}/${+d.slice(5, 7)}</text>` : ''}</g>`;
  }).join('');
  const avg = days.length ? Math.round(tong / days.length) : 0;
  box.innerHTML = `
    <div class="card bc-total" style="background:var(--pri);color:#fff">
      <div class="small" style="opacity:.85">Tổng doanh thu ${from === to ? 'ngày ' + dm(from) : `từ ${dm(from)} đến ${dm(to)}/${to.slice(0, 4)}`}</div>
      <div style="font-size:32px;font-weight:800;margin-top:2px" class="num">${money(tong)}</div>
      <div class="small" style="opacity:.9">${soDon} đơn đã tính tiền · ${num(kg)} kg · trung bình ${money(avg)}/ngày</div>
    </div>
    <div class="stats bc-stats" style="margin-top:12px">
      <div class="stat"><b>${money(tv)}</b><span>Từ thành viên</span></div>
      <div class="stat"><b>${money(vl)}</b><span>Từ khách vãng lai</span></div>
      <div class="stat"><b>${money(giam)}</b><span>Đã giảm (ưu đãi)</span></div>
      <div class="stat"><b style="color:${no ? 'var(--err)' : 'inherit'}">${money(no)}</b><span>Trong đó còn nợ</span></div>
    </div>
    <div class="card bc-chart${tong ? '' : ' full'}">
      <div class="row between"><h3 style="color:var(--pri-d);text-transform:uppercase;font-size:14px">Doanh thu theo ngày</h3>${tong ? `<span class="tiny">Cao nhất: ${dm(best)} · ${money(map[best].tien)}</span>` : ''}</div>
      ${tong ? `<div style="overflow-x:auto;margin-top:10px"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="display:block;width:100%;min-width:${days.length > 31 ? W : 560}px;height:auto">
        ${grid}${bars}</svg></div><p class="tiny">Chạm/rê chuột vào cột để xem số tiền và số đơn của ngày đó.</p>`
        : '<div class="empty">Chưa có doanh thu trong khoảng thời gian này.</div>'}
      <p class="hint">Doanh thu tính theo ngày bấm "Thanh toán" (cân & in phiếu). ${moi} đơn được nhận trong khoảng này.</p>
    </div>
    ${tong ? `<div class="card bc-detail"><h3>Chi tiết từng ngày</h3><table class="money-table mt-s">
      ${days.filter((d) => map[d].don).reverse().map((d) => `<tr><td>${dm(d)} <span class="tiny">· ${map[d].don} đơn</span></td><td>${money(map[d].tien)}</td></tr>`).join('')}
      <tr class="total"><td>Tổng</td><td>${money(tong)}</td></tr></table></div>` : ''}`;
}

/* ================== CẤP MÃ ĐĂNG NHẬP CHO KHÁCH (khách quên mật khẩu, không có email) ==================
   Máy chủ tạo mã 6 số hiệu lực 10 phút. Khách mở app → "Quên mật khẩu / có mã từ tiệm" → nhập SĐT, mã, mật khẩu mới. */
async function capMa(m) {
  let d;
  try { d = await nv('nv_capma', { maKH: m.maKH }); }
  catch (e) {
    if (/Không có chức năng/.test(e.message)) throw new Error('Máy chủ chưa cài chức năng cấp mã (file CapMa.gs). Báo người quản lý app.');
    throw e;
  }
  const body = openSheet(`
    <div class="center">
      <h2>🔑 Mã đăng nhập cho ${esc(d.hoTen || m.hoTen)}</h2>
      <div class="bignum mt" style="letter-spacing:8px">${esc(d.ma)}</div>
      <p class="small muted mt-s">Hiệu lực <b>${d.phut} phút</b> · chỉ dùng 1 lần</p>
      <div class="callout mt" style="text-align:left">Đọc cho khách làm theo:<br>
        1. Mở app thành viên → bấm <b>"Quên mật khẩu / có mã từ tiệm?"</b><br>
        2. Bấm <b>"Tôi có mã từ tiệm"</b>, nhập SĐT <b>${esc(d.sdt)}</b><br>
        3. Nhập mã <b>${esc(d.ma)}</b> và đặt mật khẩu mới → vào app luôn.</div>
      <p class="tiny mt">Mật khẩu cũ của khách được giữ kín, tiệm không xem được.</p>
      <button class="btn pri block lg mt" id="cm-ok">Xong</button>
    </div>`);
  $('#cm-ok', body).addEventListener('click', closeSheet);
}
