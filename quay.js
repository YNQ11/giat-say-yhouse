/* ============ APP QUẦY – GIẶT SẤY Y.HOUSE ============ */
const S = {
  pin: localStorage.getItem('yh_pin') || '',
  shop: null, services: [], ov: null,
  orders: [], filter: 'dang_giat', q: '',
  view: 'nhan',
  nhan: { loai: 'thanhvien', member: null, results: [], showReg: false },
  khachTab: 'tv', members: null, walkins: null, memberQ: ''
};
const nv = (action, data = {}) => api(action, Object.assign({ pin: S.pin }, data));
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
  // Kéo cửa sổ qua lại mốc máy tính/điện thoại: vẽ lại tab đang chia cột (không đụng tab đang nhập liệu)
  const onWide = () => { if (S.shop && !$('#main').hidden && !sheetOpen() && (S.view === 'don' || S.view === 'khach')) go(S.view); };
  if (WIDE.addEventListener) WIDE.addEventListener('change', onWide); else if (WIDE.addListener) WIDE.addListener(onWide);
  if (S.pin) enter().catch(() => showLogin()); else showLogin();
});

function showLogin() { $('#main').hidden = true; $('#login').hidden = false; setTimeout(() => $('#pin').focus(), 50); }

async function enter() {
  try {
    const d = await nv('nv_dangnhap');
    localStorage.setItem('yh_pin', S.pin);
    S.shop = d.cuaHang; S.services = d.bangGia; S.ov = d.tongQuan;
    $('#login').hidden = true; $('#main').hidden = false;
    renderHeader(); renderStats(); go(S.view);
    loadOrders();
  } catch (e) {
    if (/PIN/i.test(e.message)) { localStorage.removeItem('yh_pin'); }
    throw e;
  }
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
  S.view = view;
  $$('.nav button').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  $$('.view').forEach((v) => (v.hidden = v.id !== 'v-' + view));
  ({ nhan: renderNhan, don: renderDon, khach: renderKhach, bc: renderBaoCao, gia: renderGia, caidat: renderCaiDat })[view]();
  window.scrollTo(0, 0);
}

async function refreshAll(showToast) {
  try {
    const d = await nv('nv_dangnhap');
    S.shop = d.cuaHang; S.services = d.bangGia; S.ov = d.tongQuan;
    renderHeader(); renderStats();
    await loadOrders();
    S.members = null; S.walkins = null;
    if (S.view !== 'nhan') go(S.view);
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

/* ================== NHẬN ĐỒ ================== */
function renderNhan() {
  const n = S.nhan;
  if (n.loai === 'vanglai') return renderVangLai();
  $('#v-nhan').innerHTML = `${pickupBar()}
    <div class="cols2">
    <div class="col">
    <div class="card">
      <div class="card-h"><h2><span class="step">1</span>Khách hàng</h2></div>
      <div class="seg" id="loai-seg">
        <button type="button" data-loai="thanhvien" class="${n.loai === 'thanhvien' ? 'on' : ''}">⭐ Thành viên</button>
        <button type="button" data-loai="vanglai" class="${n.loai === 'vanglai' ? 'on' : ''}">🚶 Khách vãng lai</button>
      </div>
      <div id="kh-box" class="mt"></div>
    </div>
    </div>
    <div class="col">
    <div class="card">
      <div class="card-h"><h2><span class="step">2</span>Thông tin đơn</h2></div>
      <label class="field"><span>Dự kiến khách lấy đồ</span>
        <input class="inp" id="nh-hen" type="datetime-local"></label>
      <div class="chips mt-s" id="hen-chips"></div>
      <label class="field"><span>Ghi chú <em>(đồ ố, rách sẵn, giặt riêng, để quên đồ trong túi…)</em></span>
        <textarea class="inp" id="nh-note" rows="2" placeholder="VD: 1 áo trắng giặt riêng, áo sơ mi ố cổ"></textarea></label>
    </div>
    <button class="btn pri block lg mt" id="nh-tao" data-busy="Đang tạo đơn…">Tạo đơn nhận đồ</button>
    </div>
    </div>`;
  $$('#loai-seg button').forEach((b) => b.addEventListener('click', () => { n.loai = b.dataset.loai; renderNhan(); }));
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
  $('#hen-chips').innerHTML = opts.map(([t, d], i) => `<button type="button" class="chip" data-i="${i}">${t}</button>`).join('');
  $$('#hen-chips .chip').forEach((c) => c.addEventListener('click', () => {
    $('#nh-hen').value = toLocal(opts[+c.dataset.i][1]);
    $$('#hen-chips .chip').forEach((x) => x.classList.toggle('on', x === c));
  }));
  const def = now.getHours() >= 18 ? opts.findIndex((o) => o[0] === 'Sáng mai 9h') : 0;
  $('#nh-hen').value = toLocal(opts[def][1]);
  $$('#hen-chips .chip')[def].classList.add('on');
  $('#nh-hen').addEventListener('input', () => $$('#hen-chips .chip').forEach((x) => x.classList.remove('on')));
  $('#nh-tao').addEventListener('click', (e) => busy(e.currentTarget, taoDon).catch(() => {}));
  bindPickup();
  renderKhBox();
}

function renderKhBox() {
  const n = S.nhan; const box = $('#kh-box');
  if (n.loai === 'vanglai') {
    box.innerHTML = `
      <label class="field"><span>Tên khách</span><input class="inp" id="vl-ten" placeholder="VD: Chị Hoa" autocomplete="off"></label>
      <div class="field-row mt">
        <label class="field"><span>SĐT <em>(nên có)</em></span><input class="inp" id="vl-sdt" inputmode="tel" placeholder="09xx xxx xxx"></label>
        <label class="field"><span>Email <em>(để báo đồ xong)</em></span><input class="inp" id="vl-email" type="email" placeholder="khong bat buoc"></label>
      </div>
      <p class="hint">Khách vãng lai không được tích lũy ưu đãi. Có SĐT thì sau này chuyển thành thành viên được, các đơn cũ tự gắn vào.</p>`;
    return;
  }
  if (n.member) {
    const m = n.member; const N = S.shop.soLanTichLuy;
    box.innerHTML = `
      <div class="row" style="background:var(--pri-l);border-radius:12px;padding:12px">
        <div class="avatar" style="background:#fff">${esc((m.hoTen || '?').trim().split(' ').pop()[0] || '?')}</div>
        <div class="grow">
          <b>${esc(m.hoTen)}</b> <span class="badge b-teal">${esc(m.maKH)}</span><br>
          <span class="small muted">${esc(m.sdt)} ${m.email ? '· ' + esc(m.email) : '· chưa có email'}</span>
          <div class="small mt-s">${m.duocUuDai ? '🎁 <b style="color:var(--warn)">Đơn này được ưu đãi!</b>' : `Tích lũy: <b>${tlNum(m)}/${N}</b> lần${tlCho(m)}`}</div>
        </div>
        <button class="btn sm" id="tv-doi">Đổi</button>
      </div>`;
    $('#tv-doi').addEventListener('click', () => { n.member = null; renderKhBox(); });
    return;
  }
  box.innerHTML = `
    <button class="btn pri block lg" id="tv-scan2">📷 Quét mã QR của khách</button>
    <div class="tiny center mt-s">hoặc khách không mang điện thoại: tìm theo tên + 3 số cuối</div>
    <div class="row mt-s">
      <input class="inp grow" id="tv-q" placeholder="Tên, SĐT, hoặc tên + 3 số cuối (VD: Lan 567)" autocomplete="off">
      <button class="icon-btn" id="tv-scan" title="Quét mã QR của khách" aria-label="Quét mã">📷</button>
    </div>
    <ul class="list" id="tv-res"></ul>
    <button class="btn ghost sm mt-s" id="tv-reg-toggle">＋ Đăng ký thành viên mới cho khách</button>
    <div id="tv-reg" ${n.showReg ? '' : 'hidden'} class="callout mt-s" style="background:#f8fafc;color:inherit">
      <label class="field"><span>Họ tên</span><input class="inp" id="rg-ten"></label>
      <div class="field-row mt">
        <label class="field"><span>SĐT</span><input class="inp" id="rg-sdt" inputmode="tel"></label>
        <label class="field"><span>Email <em>(để báo đồ xong)</em></span><input class="inp" id="rg-email" type="email"></label>
      </div>
      <p class="hint">Mật khẩu đăng nhập app thành viên ban đầu = 6 số cuối SĐT. Khách tự đổi sau.</p>
      <button class="btn pri block mt-s" id="rg-btn" data-busy="Đang tạo…">Tạo thành viên & chọn</button>
    </div>`;
  const q = $('#tv-q');
  const doSearch = debounce(async () => {
    const v = q.value.trim(); const res = $('#tv-res');
    if (v.length < 2) { res.innerHTML = ''; return; }
    res.innerHTML = '<li class="empty">Đang tìm…</li>';
    try { n.results = await nv('nv_timkhach', { q: v }); renderResults(); }
    catch (e) { res.innerHTML = `<li class="empty">${esc(e.message)}</li>`; }
  }, 350);
  q.addEventListener('input', doSearch);
  const onScan = () => scanQR((text) => { q.value = text; doSearch(); });
  $('#tv-scan').addEventListener('click', onScan);
  $('#tv-scan2').addEventListener('click', onScan);
  $('#tv-reg-toggle').addEventListener('click', () => { n.showReg = !n.showReg; $('#tv-reg').hidden = !n.showReg; if (n.showReg) $('#rg-ten').focus(); });
  $('#rg-btn').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const d = await nv('nv_taothanhvien', { hoTen: $('#rg-ten').value, sdt: $('#rg-sdt').value, email: $('#rg-email').value });
    n.member = d.thanhVien; n.showReg = false; S.members = null;
    toast(`Đã tạo thành viên ${d.thanhVien.maKH}. Mật khẩu app: ${d.matKhauMacDinh}` + (d.donDaGan ? ` · gắn ${d.donDaGan} đơn cũ` : ''), 'ok');
    renderKhBox();
  }).catch(() => {}));
}

function renderResults() {
  const n = S.nhan; const res = $('#tv-res'); const N = S.shop.soLanTichLuy;
  if (!n.results.length) { res.innerHTML = '<li class="empty">Không tìm thấy thành viên. Kiểm tra lại, hoặc đăng ký mới / chọn khách vãng lai.</li>'; return; }
  res.innerHTML = n.results.map((m, i) => `
    <li class="item" data-i="${i}">
      <div class="avatar">${esc((m.hoTen || '?').trim().split(' ').pop()[0] || '?')}</div>
      <div class="grow"><b>${esc(m.hoTen)}</b><div class="small muted">${esc(m.maKH)} · ${esc(m.sdt)}</div></div>
      <div class="r small">${m.duocUuDai ? '<span class="badge b-amber">🎁 Ưu đãi</span>' : `${tlNum(m)}/${N}`}</div>
    </li>`).join('');
  $$('#tv-res .item').forEach((li) => li.addEventListener('click', () => { n.member = n.results[+li.dataset.i]; renderKhBox(); }));
  if (n.results.length === 1 && /^YHOUSE:/i.test($('#tv-q').value)) { n.member = n.results[0]; renderKhBox(); }
}

async function taoDon() {
  const n = S.nhan;
  const hen = $('#nh-hen').value;
  const data = { loaiKhach: n.loai, henLay: hen ? hen + ':00+07:00' : '', ghiChu: $('#nh-note').value };
  if (n.loai === 'thanhvien') {
    if (!n.member) throw new Error('Chưa chọn thành viên – hoặc chuyển sang "Khách vãng lai"');
    data.maKH = n.member.maKH;
  } else {
    data.tenKhach = $('#vl-ten').value; data.sdt = $('#vl-sdt').value; data.email = $('#vl-email').value;
  }
  const o = await nv('nv_taodon', data);
  upsertOrder(o);
  if (S.ov) { S.ov.dangGiat++; S.ov.donHomNay++; renderStats(); }
  const body = openSheet(`
    <div class="center">
      <div class="muted">Đã tạo đơn</div>
      <div class="bignum mt-s">#${o.maDon}</div>
      <div class="muted mt-s">Ghi lên băng keo giấy dán túi đồ:</div>
      <div class="tape">${o.maDon}${o.tenKhach ? ' – ' + esc(o.tenKhach) : ''}</div>
      ${o.henLay ? `<p class="mt">Hẹn khách lấy: <b>${fmtTime(o.henLay)}</b></p>` : ''}
      <button class="btn pri block lg mt" id="ok-next">Xong – nhận đơn tiếp</button>
    </div>`, { sticky: true });
  $('#ok-next', body).addEventListener('click', () => { closeSheet(); S.nhan = { loai: 'thanhvien', member: null, results: [], showReg: false }; renderNhan(); });
}

/* Quét QR bằng camera */
function scanQR(onText) {
  if (!window.Html5Qrcode) { toast('Không tải được thư viện quét mã. Hãy nhập tên + số điện thoại.', 'err'); return; }
  const body = openSheet(`<h2>Quét mã thành viên</h2><p class="small muted">Đưa mã QR trên điện thoại của khách vào khung hình.</p><div id="qr-reader" class="mt"></div>`);
  const qr = new Html5Qrcode('qr-reader');
  let done = false;
  const stop = () => { try { qr.stop().catch(() => {}); } catch (e) { /* */ } };
  body.closest('.sheet-wrap')._onClose = stop;
  qr.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } }, (text) => {
    if (done) return; done = true; stop(); closeSheet(); onText(text);
  }).catch(() => { $('#qr-reader').innerHTML = '<div class="empty" style="color:#fff">Không mở được camera. Hãy cho phép quyền camera, hoặc nhập tên + số điện thoại.</div>'; });
}

/* ================== GIAO ĐỒ: khách thành viên đến lấy đồ ================== */
const pickupBar = () => `
    <div class="pickup">
      <div class="grow"><b>📤 Khách đến lấy đồ?</b><div class="small muted">Quét mã thành viên để giao đồ</div></div>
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
    res.innerHTML = '<li class="empty">Đang tìm…</li>';
    try {
      const list = await nv('nv_timkhach', { q: v });
      if (q.value.trim() !== v) return;
      res.innerHTML = list.length ? list.map((m, i) => `
        <li class="item" data-i="${i}">
          <div class="avatar">${esc((m.hoTen || '?').trim().split(' ').pop()[0] || '?')}</div>
          <div class="grow"><b>${esc(m.hoTen)}</b><div class="small muted">${esc(m.maKH)} · ${esc(m.sdt)}</div></div>
        </li>`).join('') : '<li class="empty">Không tìm thấy thành viên. Khách vãng lai: tìm số đơn ở tab Đơn hàng.</li>';
      $$('#gd-res .item', body).forEach((li) => li.addEventListener('click', () => loadGiaoDo(body, list[+li.dataset.i].maKH)));
    } catch (e) { res.innerHTML = `<li class="empty">${esc(e.message)}</li>`; }
  }, 350);
  q.addEventListener('input', () => { $('#gd-box', body).innerHTML = ''; doSearch(); });
  const ma = maFromQR(text);
  if (ma) loadGiaoDo(body, ma);
  else if (text) { q.value = text; doSearch(); }
  else setTimeout(() => q.focus(), 50);
}

async function loadGiaoDo(body, maKH) {
  const box = $('#gd-box', body); if (!box) return;
  $('#gd-res', body).innerHTML = '';
  box.innerHTML = '<div class="empty"><span class="spin"></span> Đang tải đơn của khách…</div>';
  try {
    const d = await nv('nv_khach', { maKH });
    syncOrders(d.donHang);
    const st = {
      m: d.thanhVien,
      cho: d.donHang.filter((o) => o.trangThai === 'cho_lay').sort((a, b) => a.maDon - b.maDon),
      dang: d.donHang.filter((o) => o.trangThai === 'dang_giat'),
      no: d.donHang.filter((o) => o.no)
    };
    st.sel = new Set(st.cho.map((o) => o.maDon));
    drawGiaoDo(body, st);
  } catch (e) { box.innerHTML = `<div class="empty">${esc(/Không tìm thấy/.test(e.message) ? 'Không tìm thấy thành viên với mã này. Thử tìm theo tên + 3 số cuối.' : e.message)}</div>`; }
}

/* Giao nhiều đơn cùng lúc: tích lũy cộng khi giao, nên đơn sau có thể đủ điều kiện ưu đãi mà lúc tính tiền chưa đủ */
function giaoGiftHint(st) {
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
      <div class="avatar" style="background:#fff">${esc((m.hoTen || '?').trim().split(' ').pop()[0] || '?')}</div>
      <div class="grow"><b>${esc(m.hoTen)}</b> <span class="badge b-teal">${esc(m.maKH)}</span><div class="small muted">${esc(m.sdt)}</div></div>
    </div>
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
      <div class="btn-col mt">
        <button class="btn ok block lg" id="gd-ok" data-busy="Đang lưu…" ${selected.length ? '' : 'disabled'}>✅ Khách đã trả tiền & nhận đồ</button>
        <button class="btn warn block" id="gd-no" data-busy="Đang lưu…" ${selected.length ? '' : 'disabled'}>Khách lấy đồ nhưng chưa trả tiền (ghi nợ)</button>
      </div>
      <p class="hint">Kiểm tra số đơn trên băng keo dán túi đồ trước khi giao.</p>`
    : `<div class="callout amber mt">Khách <b>không có đơn nào đang chờ lấy</b>.${st.dang.length ? ` Đang giặt: ${st.dang.map((o) => '#' + o.maDon + (o.henLay ? ' (hẹn ' + fmtTime(o.henLay) + ')' : '')).join(', ')}.` : ''}</div>`}
    ${st.no.length ? `
      <div class="callout red mt">Khách đang nợ <b>${money(debt)}</b> (đơn ${st.no.map((o) => '#' + o.maDon).join(', ')}).</div>
      <button class="btn soft block mt-s" id="gd-trano" data-busy="Đang lưu…">💵 Khách trả hết nợ ${money(debt)}</button>` : ''}
    <button class="btn block mt" id="gd-next">📷 Quét khách khác</button>`;
  $$('input[data-don]', box).forEach((c) => c.addEventListener('change', () => { const id = +c.dataset.don; if (c.checked) st.sel.add(id); else st.sel.delete(id); drawGiaoDo(body, st); }));
  $$('[data-xem]', box).forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openOrder(+a.dataset.xem); }));
  $('#gd-next', box).addEventListener('click', () => scanQR(openGiaoDo));
  const giao = (no) => async () => {
    const d = await nv('nv_giaodo', { maKH: m.maKH, maDons: selected.map((o) => o.maDon), no });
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
  const q = S.q.trim().toLowerCase(); const qd = q.replace(/\D/g, '');
  return S.orders.filter((o) => {
    if (S.filter === 'no' ? !o.no : (S.filter !== 'all' && o.trangThai !== S.filter)) return false;
    if (!q) return true;
    if (qd && (String(o.maDon) === qd || (qd.length >= 3 && (o.sdt || '').includes(qd)))) return true;
    return tenKH(o).toLowerCase().includes(q);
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
        <div class="small muted">${fmtTime(o.taoLuc)} ${o.sdt ? '· ' + maskPhone(o.sdt) : ''}${o.nhanDoBoi === 'khach' ? ' · 🙋 khách tự xác nhận' : ''}</div>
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
  try {
    const d = await nv('nv_xemdon', { maDon });
    if (body._req !== req) return;
    upsertOrder(d.don);
    renderOrder(body, d.don, d.thanhVien, edit);
  } catch (e) { if (body._req === req) body.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}

function orderHead(o) {
  return `
    <div class="row between" style="padding-right:36px">
      <div><div class="tiny">Đơn</div><div style="font-size:30px;font-weight:800;color:var(--pri-d)">#${o.maDon}</div></div>
      <div class="r">${statusBadge(o.trangThai)} ${o.no ? '<span class="badge b-red">Đang nợ</span>' : ''}</div>
    </div>
    <div class="callout mt-s" style="background:#f8fafc;color:inherit">
      <b>${esc(tenKH(o))}</b> ${o.loaiKhach === 'thanhvien' ? `<span class="badge b-teal">${esc(o.maKH)}</span>` : '<span class="badge b-gray">Vãng lai</span>'}
      <div class="small muted">${o.sdt ? esc(o.sdt) : 'Không có SĐT'} · ${o.email ? esc(o.email) : 'không có email'}</div>
      <div class="small mt-s">Nhận đồ: ${fmtTime(o.taoLuc, true)}</div>
      ${o.henLay ? `<div class="small">⏰ Hẹn lấy: <b>${fmtTime(o.henLay, true)}</b></div>` : ''}
      ${o.thanhToanLuc ? `<div class="small">Tính tiền: ${fmtTime(o.thanhToanLuc, true)}</div>` : ''}
      ${o.nhanDoLuc ? `<div class="small">Khách nhận đồ: ${fmtTime(o.nhanDoLuc, true)}${o.nhanDoBoi === 'khach' ? ' <span class="badge b-amber">Khách tự xác nhận trên app</span>' : o.nhanDoBoi === 'nhanvien' ? ' <span class="muted">(nhân viên xác nhận)</span>' : ''}</div>` : ''}
      ${o.ghiChu ? `<div class="small mt-s">📝 ${esc(o.ghiChu)}</div>` : ''}
    </div>`;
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
  body.innerHTML = orderHead(o) + (o.chiTiet.length ? billTable(o) : '') + actions;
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
    showReceipt(d.don, d.thanhVien, d.email);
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
  if (cho) return `Tích lũy ${Math.min(tv.soLanTichLuy, N)}/${N} lần, +1 khi nhận đồ${after >= N ? ' – <b>lần sau được ưu đãi!</b>' : ''}`;
  return `Tích lũy ${Math.min(tv.soLanTichLuy, N)}/${N} lần${tv.duocUuDai ? ' – <b>lần sau được ưu đãi!</b>' : ''}`;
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
    o.sdt ? 'SĐT ' + maskPhone(o.sdt) : '',
    o.thanhToanLuc ? 'Xong ' + fmtTime(o.thanhToanLuc) : '',
    o.henLay ? 'Hẹn lấy <b>' + fmtTime(o.henLay) + '</b>' : ''
  ].filter(Boolean).join(' · ');
  const adj = o.phuThu || o.giamGia;
  const foot = [
    tv && o.loaiKhach === 'thanhvien' ? receiptLoyalty(o, tv, N) : '',
    esc(sh.loiCamOn || 'Cảm ơn quý khách!')
  ].filter(Boolean).join(' · ');
  return `<div class="receipt ${w58 ? 'w58' : ''}">
    <div class="rhead"><img src="logo.png" alt=""><span>${esc(sh.tenTiem)}</span><span class="rtag">PHIẾU THU</span></div>
    ${shopLine ? `<div class="rshop">${shopLine}</div>` : ''}
    ${o.tenKhach ? `<div class="rname">${esc(o.tenKhach)}</div>` : ''}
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
    <div class="mt" style="background:#f1f5f9;padding:14px;border-radius:12px;overflow:auto">${receiptHTML(o, tv)}</div>
    <div class="row mt"><button class="btn pri lg grow" id="r-print">🖨 In phiếu thu</button><button class="btn lg" id="r-close">Đóng</button></div>
    <p class="hint">Khi hộp in mở ra: chọn máy in hóa đơn, khổ giấy ${esc(S.shop.khoGiay)}mm, lề "Không có" (None), tắt "Đầu trang và chân trang".</p>`);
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
  try { if (!S.members) S.members = await nv('nv_dsthanhvien'); drawMembers(); }
  catch (e) { $('#m-list').innerHTML = `<li class="empty">${esc(e.message)}</li>`; }
}

function drawMembers() {
  const el = $('#m-list'); if (!el) return;
  const q = S.memberQ.trim().toLowerCase(); const qd = q.replace(/\D/g, ''); const N = S.shop.soLanTichLuy;
  const list = (S.members || []).filter((m) => !q || m.hoTen.toLowerCase().includes(q) || m.maKH.toLowerCase() === q || (qd.length >= 3 && m.sdt.includes(qd)));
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
  try {
    const d = await nv('nv_khach', { maKH });
    if (body._req !== req) return;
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
      <div class="row between mt"><h3>Lịch sử giặt (${d.donHang.length})</h3><button class="btn sm" id="m-edit">✏️ Sửa thông tin</button></div>
      <ul class="list mt-s">${d.donHang.length ? d.donHang.map((o) => `
        <li class="item" data-id="${o.maDon}"><div class="no">#${o.maDon}</div>
          <div class="grow small">${fmtTime(o.taoLuc, true)}<div class="muted ellip">${o.chiTiet.map((l) => esc(l.ten) + ' ' + num(l.soLuong) + l.donVi).join(', ') || 'Chưa cân'}${o.uuDai ? ' · 🎁' : ''}</div></div>
          <div class="r">${statusBadge(o.trangThai)}${o.no ? ' <span class="badge b-red">Nợ</span>' : ''}<div class="small num mt-s">${o.thanhTien ? money(o.thanhTien) : ''}</div></div></li>`).join('') : '<li class="empty">Chưa có đơn.</li>'}</ul>`;
    $('#m-edit', body).addEventListener('click', () => memberForm(m));
    $$('.item', body).forEach((li) => li.addEventListener('click', () => openOrder(+li.dataset.id)));
  } catch (e) { if (body._req === req) body.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}

async function renderWalkins() {
  const box = $('#kh-body');
  box.innerHTML = '<p class="hint" style="margin-top:0">Danh sách khách gửi đồ không đăng ký thành viên (gộp theo SĐT). Có SĐT thì chuyển thành thành viên được – các đơn cũ sẽ gắn vào tài khoản mới.</p><ul class="list" id="w-list"><li class="empty"><span class="spin"></span> Đang tải…</li></ul>';
  try {
    if (!S.walkins) S.walkins = await nv('nv_vanglai');
    const el = $('#w-list');
    el.innerHTML = S.walkins.length ? S.walkins.map((w, i) => `
      <li class="item" style="cursor:default">
        <div class="avatar" style="background:#f1f5f9;color:var(--ink2)">${esc((w.tenKhach || '?').trim().split(' ').pop()[0] || '?')}</div>
        <div class="grow"><b>${esc(w.tenKhach || (w.sdt ? 'Khách vãng lai' : 'Khách vãng lai không tên'))}</b> ${w.dangNo ? '<span class="badge b-red">Nợ</span>' : ''}
          <div class="small muted">${w.sdt ? esc(w.sdt) : 'không có SĐT'} · ${w.soDon} đơn · ${money(w.tongTien)} · lần cuối ${fmtTime(w.lanCuoi)}</div>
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
  $('#copy-url').addEventListener('click', () => { navigator.clipboard?.writeText($('#cust-url').value).then(() => toast('Đã chép link'), () => $('#cust-url').select()); });
  $('#logout').addEventListener('click', () => { localStorage.removeItem('yh_pin'); S.pin = ''; location.reload(); });
  $('#km-add').addEventListener('click', () => kmForm(null));
  loadKM();
}

/* ================== KHUYẾN MÃI NHỎ ================== */
const KM_ST = {
  chay: { t: 'Đang chạy', c: 'b-green' }, sap: { t: 'Sắp bắt đầu', c: 'b-blue' },
  het: { t: 'Đã kết thúc', c: 'b-gray' }, tat: { t: 'Đang tắt', c: 'b-gray' }
};
const dmy = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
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
    <label class="check mt"><span class="switch"><input type="checkbox" id="km-bat" ${!k || k.bat ? 'checked' : ''}><span></span></span><span>Bật chương trình <span class="tiny">(tắt = ẩn khỏi app khách, không gửi email được)</span></span></label>
    <button class="btn pri block lg mt" id="km-save" data-busy="Đang lưu…">Lưu</button>
    <div id="km-send"></div>`, { wide: true });
  drawKmSend(body, k);
  $('#km-save', body).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const km = { id: k ? k.id : '', ten: $('#km-ten', body).value, moTa: $('#km-mota', body).value, batDau: $('#km-bd', body).value, ketThuc: $('#km-kt', body).value, bat: $('#km-bat', body).checked };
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

/* --- Khách vãng lai: giặt xong mới nhập & tính tiền luôn --- */
function renderVangLai() {
  const n = S.nhan;
  const firstKg = activeSvcs().find((x) => x.donVi === 'kg') || activeSvcs()[0];
  const st = n.vl || (n.vl = { lines: [{ id: firstKg ? firstKg.id : '', soLuong: '' }] });
  $('#v-nhan').innerHTML = `${pickupBar()}
    <div class="cols2">
    <div class="col">
    <div class="card">
      <div class="seg" id="loai-seg">
        <button type="button" data-loai="thanhvien">⭐ Thành viên</button>
        <button type="button" data-loai="vanglai" class="on">🚶 Khách vãng lai</button>
      </div>
      <div class="callout amber mt">Khách vãng lai: lúc nhận đồ <b>không cần tạo đơn</b>, chỉ cần ghi tên khách lên băng keo giấy dán túi đồ. Giặt xong, cân rồi nhập <span class="mobile-only">ở dưới</span><span class="desk-only">ở cột bên phải</span> để tính tiền & in phiếu thu.</div>
    </div>
    <div class="card">
      <div class="card-h"><h2><span class="step">1</span>Khách</h2></div>
      <label class="field"><span>Tên khách <em>(không bắt buộc – đã ghi trên băng keo)</em></span><input class="inp" id="vl-ten" placeholder="VD: Chị Hoa" autocomplete="off"></label>
      <div class="field-row mt">
        <label class="field"><span>SĐT <em>(không bắt buộc)</em></span><input class="inp" id="vl-sdt" inputmode="tel"></label>
        <label class="field"><span>Email <em>(không bắt buộc)</em></span><input class="inp" id="vl-email" type="email"></label>
      </div>
    </div>
    </div>
    <div class="col">
    <div class="card">
      <div class="card-h"><h2><span class="step">2</span>Dịch vụ & số cân</h2></div>
      <div id="vl-lines"></div>
      <button class="btn ghost sm mt-s" id="vl-add">＋ Thêm dịch vụ (chăn, giày…)</button>
      <div id="vl-sum"></div>
      <label class="field mt"><span>Ghi chú <em>(không bắt buộc)</em></span><input class="inp" id="vl-note"></label>
    </div>
    <button class="btn pri block lg mt" id="vl-pay" data-busy="Đang tính tiền…">💳 Thanh toán & in phiếu thu</button>
    </div>
    </div>`;
  $$('#loai-seg button').forEach((b) => b.addEventListener('click', () => { n.loai = b.dataset.loai; renderNhan(); }));
  bindPickup();
  const lineObjs = () => st.lines.map((l) => { const sv = svcById(l.id); const q = parseNum(l.soLuong); return sv ? { id: sv.id, gia: sv.gia, soLuong: q, thanhTien: Math.round(q * sv.gia) } : null; }).filter(Boolean);
  const drawSum = () => {
    const sub = lineObjs().reduce((a, l) => a + l.thanhTien, 0); const pt = phuThuOf(sub);
    $('#vl-sum').innerHTML = `<table class="money-table mt">
      ${pt ? `<tr><td>Tạm tính</td><td>${money(sub)}</td></tr>${minRow({ tamTinhCuoi: sub, phuThu: pt })}` : ''}
      <tr class="total"><td>Tổng cộng</td><td>${money(sub + pt)}</td></tr></table>
      ${pt ? `<div class="hint">Giá tối thiểu một lần giặt là ${money(giaMin())} – sẽ ghi vào ghi chú đơn và phiếu thu.</div>` : ''}`;
  };
  const drawLines = () => {
    $('#vl-lines').innerHTML = st.lines.map((l, i) => {
      const sv = svcById(l.id);
      const opts = activeSvcs().map((x) => `<option value="${esc(x.id)}" ${x.id === l.id ? 'selected' : ''}>${esc(x.ten)} – ${money(x.gia)}/${esc(x.donVi)}</option>`).join('');
      return `<div class="line" data-i="${i}">
        <select class="inp ln-dv">${opts}</select>
        <div class="qty"><input class="inp ln-q" inputmode="decimal" placeholder="0" value="${esc(l.soLuong)}"></div>
        <button class="x ln-x" aria-label="Xóa dòng" ${st.lines.length === 1 ? 'style="visibility:hidden"' : ''}>✕</button>
        <div class="sub"><span>${sv ? esc(sv.donVi) : ''}</span><span class="ln-tt num">${money(parseNum(l.soLuong) * (sv ? sv.gia : 0))}</span></div></div>`;
    }).join('');
    $$('#vl-lines .line').forEach((row) => {
      const i = +row.dataset.i;
      $('.ln-dv', row).addEventListener('change', (e) => { st.lines[i].id = e.target.value; drawLines(); drawSum(); });
      $('.ln-q', row).addEventListener('input', (e) => { st.lines[i].soLuong = e.target.value; const sv = svcById(st.lines[i].id); $('.ln-tt', row).textContent = money(parseNum(e.target.value) * (sv ? sv.gia : 0)); drawSum(); });
      $('.ln-x', row).addEventListener('click', () => { st.lines.splice(i, 1); drawLines(); drawSum(); });
    });
  };
  drawLines(); drawSum();
  $('#vl-add').addEventListener('click', () => { const used = st.lines.map((l) => l.id); const nx = activeSvcs().find((x) => !used.includes(x.id)) || activeSvcs()[0]; st.lines.push({ id: nx ? nx.id : '', soLuong: '' }); drawLines(); drawSum(); });
  $('#vl-pay').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const ten = $('#vl-ten').value.trim(); // không bắt buộc
    const chiTiet = st.lines.map((l) => ({ id: l.id, soLuong: parseNum(l.soLuong) })).filter((l) => l.soLuong > 0);
    if (!chiTiet.length) throw new Error('Nhập số kg / số lượng sau khi cân');
    const o = await nv('nv_taodon', { loaiKhach: 'vanglai', tenKhach: ten, sdt: $('#vl-sdt').value, email: $('#vl-email').value, ghiChu: $('#vl-note').value, dichVuId: chiTiet[0].id });
    const d = await nv('nv_thanhtoan', { maDon: o.maDon, chiTiet });
    upsertOrder(d.don); applyOv(d.tongQuan); S.walkins = null;
    n.vl = null; renderVangLai();
    showReceipt(d.don, null, d.email === 'khong_co_email' ? '' : d.email);
  }).catch(() => {}));
}
