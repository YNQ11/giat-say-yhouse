/* ============ APP THÀNH VIÊN – GIẶT SẤY Y.HOUSE ============ */
const K = { token: localStorage.getItem('yh_token') || '', me: null, orders: [], shop: null, services: [], promos: [], view: 'the', open: {}, anh: {} };

document.addEventListener('DOMContentLoaded', () => {
  $$('#auth-seg button').forEach((b) => b.addEventListener('click', () => {
    $$('#auth-seg button').forEach((x) => x.classList.toggle('on', x === b));
    $('#f-in').hidden = b.dataset.t !== 'in'; $('#f-up').hidden = b.dataset.t !== 'up';
  }));
  $('#f-in').addEventListener('submit', (e) => {
    e.preventDefault(); const f = e.target;
    busy($('button', f), async () => {
      const d = await api('kh_dangnhap', { sdt: f.sdt.value, matKhau: f.mk.value });
      setToken(d.token); await load(); toast('Chào ' + d.thanhVien.hoTen + '!', 'ok');
      if (d.thanhVien.mkMacDinh) askChangePw(f.mk.value); // tài khoản tiệm tạo tại quầy: nhắc đổi mật khẩu ban đầu
      else offerBio();
      f.mk.value = '';
    }).catch(() => {});
  });
  $('#f-up').addEventListener('submit', (e) => {
    e.preventDefault(); const f = e.target;
    busy($('button', f), async () => {
      const d = await api('kh_dangky', { hoTen: f.ten.value, sdt: f.sdt.value, email: f.email.value, matKhau: f.mk.value });
      setToken(d.token); await load(); toast('Đăng ký thành công! Đây là thẻ thành viên của bạn.', 'ok');
    }).catch(() => {});
  });
  // Quét QR đăng ký trên phiếu thu (?dk=1): mở sẵn tab Đăng ký
  if (/[?&]dk=/.test(location.search)) { $('#auth-seg [data-t="up"]').click(); history.replaceState(null, '', location.pathname); }
  $('#qmk-link').addEventListener('click', (e) => { e.preventDefault(); openQuenMK($('#f-in').sdt.value); });
  $$('.nav button').forEach((b) => b.addEventListener('click', () => go(b.dataset.view)));
  $('#refresh-btn').addEventListener('click', () => load(true).catch(() => {}));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && K.token && K.me) load().catch(() => {}); });
  // Tự cập nhật khi tiệm thay đổi dữ liệu (đồ giặt xong, đơn mới…) – hỏi nhẹ mỗi 20 giây khi app đang mở
  startSync(() => (K.token && K.me ? load() : null), 20000);

  // Mở app: hiện ngay thẻ & đơn lần trước (lưu trên máy), đồng thời tải bản mới
  const c = K.token ? readCache() : null;
  if (c) { applyInfo(c); showMain(); go(K.view); }
  if (K.token) load().catch(() => { if ($('#main').hidden) showAuth(); }); else showAuth();
});

function setToken(t) {
  const c = K.token ? readCache() : null; // đổi mật khẩu → phiên mới: giữ bản lưu cho phiên mới
  K.token = t; localStorage.setItem('yh_token', t); K.anh = {};
  if (c) saveCache(c);
}
let shopAsked = false;
function showAuth() {
  $('#main').hidden = true; $('#auth').hidden = false;
  drawA2hs($('#a2hs-auth'), true); drawBioLogin();
  if (!shopAsked) { shopAsked = true; api('public_info').then((d) => { $('#auth-shop').textContent = d.cuaHang.tenTiem; }).catch(() => {}); }
}
function showMain() {
  $('#auth').hidden = true; $('#main').hidden = false;
  $('#shop-name').innerHTML = `${esc(K.shop.tenTiem)}<small>Thành viên · ${esc(K.me.maKH)}</small>`;
}
/* Bản lưu trên máy của lần tải gần nhất (chỉ dữ liệu của chính khách này, gắn với phiên đăng nhập) */
const CACHE_KEY = 'yh_kh_cache_v1';
function readCache() { try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); return c && c.token === K.token ? c.d : null; } catch (e) { return null; } }
function saveCache(d) { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ token: K.token, d })); } catch (e) { /* bỏ qua */ } }

function applyInfo(d) {
  K.me = d.thanhVien; K.orders = d.donHang; K.shop = d.cuaHang; K.services = d.bangGia; K.promos = d.khuyenMai || [];
  K.coDatTruoc = 'khungGio' in d; // máy chủ đã có chức năng đặt gửi đồ trước
  K.datTruoc = d.datTruoc || null; K.khungGio = d.khungGio || {}; K.gioGiat = d.gioGiat || 3;
  markNav();
}

/* ---------- Nhắc đổi mật khẩu ban đầu (6 số cuối SĐT – dễ đoán) ---------- */
function askChangePw(oldPw) {
  const body = openSheet(`
    <h2>🔒 Đổi mật khẩu</h2>
    <p class="small">Bạn đang dùng <b>mật khẩu ban đầu</b> (6 số cuối số điện thoại) – người khác dễ đoán được. Hãy đặt mật khẩu mới để bảo vệ tài khoản và điểm tích lũy của bạn.</p>
    ${oldPw ? '' : '<label class="field mt"><span>Mật khẩu hiện tại <em>(6 số cuối SĐT)</em></span><input class="inp" id="cp-old" type="password" inputmode="numeric" autocomplete="current-password"></label>'}
    <label class="field mt"><span>Mật khẩu mới <em>(ít nhất 6 ký tự)</em></span><input class="inp" id="cp-new" type="password" autocomplete="new-password" minlength="6"></label>
    <label class="field"><span>Nhập lại mật khẩu mới</span><input class="inp" id="cp-new2" type="password" autocomplete="new-password" minlength="6"></label>
    <button class="btn pri block lg mt" id="cp-save" data-busy="Đang đổi…">Đổi mật khẩu</button>
    <button class="btn ghost block mt-s" id="cp-later">Để sau</button>`, { sticky: true });
  setTimeout(() => { const f = $(oldPw ? '#cp-new' : '#cp-old', body); if (f) f.focus(); }, 80);
  $('#cp-later', body).addEventListener('click', closeSheet);
  $('#cp-save', body).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const moi = $('#cp-new', body).value;
    if (moi.length < 6) throw new Error('Mật khẩu mới cần ít nhất 6 ký tự');
    if (moi !== $('#cp-new2', body).value) throw new Error('Hai lần nhập mật khẩu mới chưa giống nhau');
    const d = await api('kh_doimatkhau', { token: K.token, matKhauCu: oldPw || $('#cp-old', body).value, matKhauMoi: moi });
    setToken(d.token); K.me.mkMacDinh = false;
    closeSheet(); toast('Đã đổi mật khẩu. Lần sau đăng nhập bằng mật khẩu mới nhé!', 'ok');
    go(K.view);
  }).catch(() => {}));
}

/* ---------- Quên mật khẩu: mã 6 số gửi về email của tài khoản ----------
   Máy chủ luôn trả cùng 1 câu (không cho biết SĐT có phải thành viên / có email hay không). */
function openQuenMK(sdt0) {
  let sdt = String(sdt0 || '').replace(/\D/g, ''); let cho = 0; let timer = null;
  const body = openSheet(`
    <h2>🔑 Lấy lại mật khẩu</h2>
    <div id="qmk-b1">
      <p class="small muted">Nhập số điện thoại đã đăng ký. Nếu tài khoản có email, tiệm sẽ gửi <b>mã 6 số</b> vào email đó.</p>
      <label class="field mt"><span>Số điện thoại</span><input class="inp" id="qmk-sdt" inputmode="tel" autocomplete="tel" value="${esc(sdt)}"></label>
      <button class="btn pri block lg mt" id="qmk-gui" data-busy="Đang gửi mã…">Gửi mã qua email</button>
      <button class="btn soft block mt-s" id="qmk-co">🏪 Tôi có mã từ tiệm</button>
    </div>
    <div id="qmk-b2" hidden>
      <div class="callout small" id="qmk-note"></div>
      <label class="field mt"><span id="qmk-lbl">Mã 6 số trong email</span><input class="inp center" id="qmk-ma" inputmode="numeric" maxlength="6" autocomplete="one-time-code" style="font-size:22px;letter-spacing:6px"></label>
      <label class="field"><span>Mật khẩu mới <em>(ít nhất 6 ký tự)</em></span><input class="inp" id="qmk-mk" type="password" autocomplete="new-password" minlength="6"></label>
      <label class="field"><span>Nhập lại mật khẩu mới</span><input class="inp" id="qmk-mk2" type="password" autocomplete="new-password" minlength="6"></label>
      <button class="btn pri block lg mt" id="qmk-doi" data-busy="Đang đổi…">Đặt mật khẩu mới</button>
      <button class="btn ghost block mt-s" id="qmk-lai">Gửi lại mã</button>
    </div>
    <p class="tiny center mt">Tài khoản chưa có email? Ra quầy nhờ nhân viên <b>cấp mã đăng nhập</b> rồi bấm "Tôi có mã từ tiệm".</p>`, { sticky: true });
  body.closest('.sheet-wrap')._onClose = () => clearInterval(timer);
  const lai = $('#qmk-lai', body);
  const dem = () => { clearInterval(timer); cho = 60; const t = () => { lai.disabled = cho > 0; lai.textContent = cho > 0 ? `Gửi lại mã (${cho}s)` : 'Gửi lại mã'; cho--; if (cho < 0) clearInterval(timer); }; t(); timer = setInterval(t, 1000); };
  const gui = async () => {
    sdt = $('#qmk-sdt', body).value.replace(/\D/g, '');
    if (sdt.length < 9 || sdt.length > 11) throw new Error('Nhập đúng số điện thoại đã đăng ký');
    const d = await api('kh_quenmk_guima', { sdt });
    $('#qmk-b1', body).hidden = true; $('#qmk-b2', body).hidden = false;
    $('#qmk-note', body).innerHTML = `Nếu SĐT <b>${esc(sdt)}</b> là thành viên và có email, mã đã được gửi tới email đó (hiệu lực ${d.phut || 10} phút). Kiểm tra cả thư mục <b>Spam / Quảng cáo</b> nhé.`;
    dem(); setTimeout(() => $('#qmk-ma', body).focus(), 50);
  };
  $('#qmk-gui', body).addEventListener('click', (e) => busy(e.currentTarget, gui).catch(() => {}));
  $('#qmk-co', body).addEventListener('click', () => { // mã do nhân viên cấp tại quầy: bỏ bước gửi email
    sdt = $('#qmk-sdt', body).value.replace(/\D/g, '');
    if (sdt.length < 9 || sdt.length > 11) { toast('Nhập đúng số điện thoại đã đăng ký', 'err'); $('#qmk-sdt', body).focus(); return; }
    $('#qmk-b1', body).hidden = true; $('#qmk-b2', body).hidden = false; lai.hidden = true;
    $('#qmk-lbl', body).textContent = 'Mã 6 số nhân viên đọc cho bạn';
    $('#qmk-note', body).innerHTML = `Nhập mã nhân viên vừa cấp cho SĐT <b>${esc(sdt)}</b> (hiệu lực 10 phút) và đặt mật khẩu mới.`;
    setTimeout(() => $('#qmk-ma', body).focus(), 50);
  });
  lai.addEventListener('click', () => busy(lai, gui).catch(() => {}));
  $('#qmk-doi', body).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const ma = $('#qmk-ma', body).value.replace(/\D/g, ''); const mk = $('#qmk-mk', body).value;
    if (ma.length !== 6) throw new Error('Nhập đủ 6 số của mã');
    if (mk.length < 6) throw new Error('Mật khẩu mới cần ít nhất 6 ký tự');
    if (mk !== $('#qmk-mk2', body).value) throw new Error('Hai lần nhập mật khẩu mới chưa giống nhau');
    const d = await api('kh_quenmk_doi', { sdt, ma, matKhauMoi: mk });
    clearInterval(timer); closeSheet();
    setToken(d.token); await load(); toast('Đã đặt mật khẩu mới và đăng nhập!', 'ok');
  }).catch(() => {}));
  if (sdt.length >= 9) setTimeout(() => $('#qmk-gui', body).focus(), 50); else setTimeout(() => $('#qmk-sdt', body).focus(), 50);
}

/* ---------- Khuyến mãi: đánh dấu đã xem (lưu trên máy của khách) ---------- */
const seenKey = () => 'yh_km_seen_' + (K.me ? K.me.maKH : '');
function seenIds() { try { return JSON.parse(localStorage.getItem(seenKey()) || '[]'); } catch (e) { return []; } }
function markSeen(ids) {
  const keep = K.promos.map((p) => p.id); // chỉ giữ id còn chạy cho gọn
  const all = [...new Set([...seenIds().filter((x) => keep.includes(x)), ...ids])];
  localStorage.setItem(seenKey(), JSON.stringify(all)); markNav();
}
const unseen = () => { const s = seenIds(); return K.promos.filter((p) => !s.includes(p.id)); };
function markNav() {
  const b = $('.nav button[data-view="the"]'); if (!b) return;
  let dot = $('.nav-dot', b); const n = K.me ? unseen().length : 0;
  if (!n) { if (dot) dot.remove(); return; }
  if (!dot) { dot = document.createElement('span'); dot.className = 'nav-dot'; b.appendChild(dot); }
  dot.textContent = n;
}
const dmy = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '');
const promoRange = (p) => (p.ketThuc ? `Đến hết ${dmy(p.ketThuc)}` : p.batDau ? `Từ ${dmy(p.batDau)}` : '');
// Giới hạn lượt và điều kiện đơn (máy chủ tính sẵn daNhan / conLai: -1 = không giới hạn)
function promoLuot(p) {
  const l = [];
  if (p.donToiThieu) l.push(`<div class="tiny">🧾 Áp dụng cho đơn từ ${money(p.donToiThieu)}</div>`);
  if (p.gioiHan) {
    l.push(p.conLai > 0
      ? `<div class="km-luot">🎁 Mỗi thành viên nhận tối đa ${p.gioiHan} lần · Bạn còn <b>${p.conLai}</b> lượt</div>`
      : `<div class="km-luot het">✓ Bạn đã nhận đủ ${p.gioiHan} lần của chương trình này</div>`);
  } else if (p.daNhan) l.push(`<div class="tiny">🎁 Bạn đã nhận ${p.daNhan} lần</div>`);
  return l.join('');
}
function promoBlock() {
  if (!K.promos.length) return '';
  const s = seenIds(); const n = K.promos.filter((p) => !s.includes(p.id)).length;
  return `<div class="card km-card">
    <div class="row between"><h2>🎉 Khuyến mãi${n ? ` <span class="badge b-red">${n} mới</span>` : ''}</h2>${n ? '<button class="btn sm" id="km-seen">Đã xem</button>' : ''}</div>
    ${K.promos.map((p) => `<div class="km-item ${s.includes(p.id) ? '' : 'new'}">
      <b>${esc(p.ten)}</b>${s.includes(p.id) ? '' : ' <span class="badge b-amber">Mới</span>'}
      ${p.moTa ? `<div class="small" style="white-space:pre-line">${esc(p.moTa)}</div>` : ''}
      ${promoRange(p) ? `<div class="tiny">⏰ ${promoRange(p)}</div>` : ''}
      ${promoLuot(p)}
    </div>`).join('')}
  </div>`;
}

async function load(showToast) {
  try {
    const d = await api('kh_thongtin', { token: K.token });
    const same = !$('#main').hidden && JSON.stringify(readCache()) === JSON.stringify(d);
    saveCache(d);
    if (!same) { // có thay đổi mới vẽ lại (không làm mất chữ khách đang gõ)
      applyInfo(d); showMain(); go(K.view);
    }
    if (showToast) toast('Đã cập nhật');
  } catch (e) {
    if (/đăng nhập/i.test(e.message)) { localStorage.removeItem('yh_token'); localStorage.removeItem(CACHE_KEY); K.token = ''; showAuth(); }
    else toast(e.message, 'err');
    throw e;
  }
}

function go(view) {
  K.view = view;
  $$('.nav button').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  $$('.view').forEach((v) => (v.hidden = v.id !== 'v-' + view));
  ({ the: renderThe, don: renderDon, gia: renderGia, tk: renderTk })[view]();
}

const lastName = (n) => (String(n || '').trim().split(/\s+/).pop() || '');

/* ---------- Thẻ thành viên ---------- */
function renderThe() {
  const m = K.me; const s = K.shop; const N = s.soLanTichLuy;
  const active = K.orders.filter((o) => o.trangThai === 'dang_giat' || o.trangThai === 'cho_lay');
  const debt = K.orders.filter((o) => o.no);
  const n = Math.min(m.soLanTichLuy, N); // chỉ tính đơn bạn đã nhận đồ
  const dots = Array.from({ length: N + 1 }, (_, i) => i < N
    ? `<span class="dot ${i < n ? 'on' : (i < n + m.choCong ? 'wait' : '')}">${i < n ? '✓' : i + 1}</span>`
    : `<span class="dot gift ${m.duocUuDai ? 'on' : ''}">🎁</span>`).join('');
  const gift = s.loaiUuDai === 'phantram' ? `giảm ${s.giaTriUuDai}%` : `tặng ${num(s.giaTriUuDai)}kg`;
  $('#v-the').innerHTML = `
    ${m.mkMacDinh ? `<div class="callout amber mt mk-banner"><span class="grow small">🔒 Bạn đang dùng <b>mật khẩu ban đầu</b> (6 số cuối SĐT). Đổi mật khẩu để bảo vệ tài khoản.</span><button class="btn sm" id="mk-doi">Đổi ngay</button></div>` : ''}
    <div class="member-card mt">
      <div class="row between"><div class="row" style="gap:8px"><img src="logo-badge.png" alt="" style="width:32px;height:32px"><div class="small" style="opacity:.9">${esc(s.tenTiem)}</div></div><span class="badge" style="background:rgba(255,255,255,.18);color:#fff">THÀNH VIÊN</span></div>
      <div style="font-size:22px;font-weight:800;margin-top:6px">${esc(m.hoTen)}</div>
      <div class="small" style="opacity:.85">Mã: ${esc(m.maKH)}</div>
      <div class="qr-box"><div id="qr"></div></div>
      <div class="center small" style="opacity:.9">Đưa mã này cho nhân viên quét khi gửi hoặc nhận đồ</div>
      <div class="speak">📣 Không mang điện thoại? Đọc cho nhân viên: <b>${esc(lastName(m.hoTen))} – ${esc(String(m.sdt).slice(-3))}</b></div>
    </div>

    ${promoBlock()}

    ${debt.length ? `<div class="callout red mt">Bạn còn nợ <b>${money(debt.reduce((a, o) => a + o.thanhTien, 0))}</b> (đơn ${debt.map((o) => '#' + o.maDon).join(', ')}). Vui lòng thanh toán lần tới nhé.</div>` : ''}

    <div class="card">
      <div class="row between"><h2>Ưu đãi của bạn</h2><span class="tiny">Đã nhận quà ${m.soLanDaDoi} lần</span></div>
      <div class="dots mt">${dots}</div>
      <p class="small mt-s" style="margin-bottom:0">${m.duocUuDai
        ? `🎉 <b>Đơn giặt tiếp theo của bạn được ${gift}!</b>`
        : `Bạn đã giặt <b>${n}/${N}</b> lần. Còn <b>${N - n}</b> lần nữa, lần thứ ${N + 1} được <b>${gift}</b>.`}</p>
      ${m.choCong ? `<p class="tiny" style="margin:6px 0 0">🧺 +${m.choCong} lần sẽ được cộng khi bạn nhận đồ (đơn đã giặt xong, đang chờ lấy).</p>` : ''}
      <p class="tiny" style="margin:6px 0 0">Mỗi lần được tính khi bạn đã nhận đồ.</p>
      ${s.kgToiThieu > 0 ? `<p class="tiny">Mỗi đơn từ ${num(s.kgToiThieu)}kg được tính 1 lần.</p>` : ''}
    </div>

    <div id="a2hs-the"></div>
    ${datTruocBlock()}

    <div class="card">
      <h2>Đồ đang ở tiệm</h2>
      ${active.length ? active.map((o) => `
        <div class="mt" style="border:1.5px solid var(--line);border-radius:12px;padding:12px">
          <div class="row between"><b style="font-size:18px">Đơn #${o.maDon}</b>${statusBadge(o.trangThai)}</div>
          <div class="timeline"><div class="on"></div><div class="${o.trangThai !== 'dang_giat' ? 'on' : ''}"></div><div></div></div>
          <div class="row between tiny mt-s"><span>Đã nhận</span><span>Giặt xong</span><span>Bạn lấy đồ</span></div>
          <p class="small" style="margin:10px 0 0">${o.trangThai === 'dang_giat'
            ? `Gửi lúc ${fmtTime(o.taoLuc)}. Tiệm đang giặt sấy đồ của bạn${o.henLay ? ` – hẹn lấy <b>${fmtTime(o.henLay)}</b>` : ''}.`
            : `✅ <b>Đã giặt xong!</b> Mời bạn ghé lấy đồ. Cần thanh toán: <b>${money(o.thanhTien)}</b>${o.giamGia ? ` (đã giảm ${money(o.giamGia)})` : ''}.`}</p>
          ${photoLine(o)}
          ${o.trangThai === 'cho_lay' ? nhanBtn(o) : ''}
        </div>`).join('') : '<p class="muted small">Hiện không có đồ nào đang gửi ở tiệm.</p>'}
    </div>`;
  bindNhan($('#v-the')); bindAnh($('#v-the')); bindDatTruoc($('#v-the')); drawA2hs($('#a2hs-the'), false);
  const mk = $('#mk-doi'); if (mk) mk.addEventListener('click', () => askChangePw(''));
  const ks = $('#km-seen'); if (ks) ks.addEventListener('click', () => { markSeen(K.promos.map((p) => p.id)); renderThe(); });
  const qrEl = $('#qr');
  const drawQR = () => { if (!qrEl.isConnected) return; qrEl.innerHTML = ''; new QRCode(qrEl, { text: 'YHOUSE:' + m.maKH, width: 200, height: 200, correctLevel: QRCode.CorrectLevel.M }); };
  if (window.QRCode) drawQR();
  else {
    qrEl.innerHTML = `<div style="color:#000;font-weight:800;font-size:28px;padding:30px 10px">${esc(m.maKH)}</div>`;
    needQR().then(drawQR).catch(() => {});
  }
}

/* ---------- Đặt gửi đồ trước ----------
   Khách chọn giờ muốn lấy đồ (cần sau hiện tại ≥ 3 tiếng giặt) + ghi chú. Mỗi giờ hiện mức độ đông của tiệm.
   Đến tiệm: đưa thẻ QR thành viên, nhân viên quét là đơn được điền sẵn. Chưa mang đồ đến sau 24 giờ thì đơn tự hủy. */
function datTruocBlock() {
  if (!K.coDatTruoc) return '';
  const r = K.datTruoc;
  if (!r) {
    return `<div class="card">
      <div class="row between"><h2>🧺 Gửi đồ giặt</h2></div>
      <p class="small muted" style="margin:4px 0 10px">Đặt trước giờ lấy đồ, đến tiệm chỉ cần đưa thẻ QR – không phải chờ ghi thông tin.</p>
      <button class="btn pri block lg" id="dt-new">＋ Đặt gửi đồ trước</button>
    </div>`;
  }
  const hen = new Date(r.henLay).getTime(); const muon = hen - K.gioGiat * 3600e3;
  return `<div class="card dt-card">
    <div class="row between"><h2>📦 Đơn gửi đồ đã đặt</h2><span class="badge b-amber">Chờ mang đồ đến</span></div>
    <p style="margin:8px 0 4px">Hẹn lấy: <b>${fmtTime(r.henLay)}</b></p>
    ${r.ghiChu ? `<p class="small" style="margin:0 0 4px">Ghi chú: ${esc(r.ghiChu)}</p>` : ''}
    <div class="callout mt-s small">👉 Mang đồ đến tiệm <b>trước ${fmtTime(new Date(muon).toISOString())}</b> (mỗi đơn cần khoảng ${K.gioGiat} tiếng giặt sấy) và đưa <b>thẻ QR ở trên</b> cho nhân viên.</div>
    <p class="tiny" style="margin:8px 0 0">Đơn tự hủy lúc ${fmtTime(r.hetHanLuc)} nếu bạn chưa mang đồ đến.</p>
    <button class="btn ghost block mt-s" id="dt-huy" data-busy="Đang hủy…">Hủy đơn đặt trước</button>
  </div>`;
}
function bindDatTruoc(root) {
  const nb = $('#dt-new', root); if (nb) nb.addEventListener('click', openDatTruoc);
  const hb = $('#dt-huy', root);
  if (hb) hb.addEventListener('click', () => confirmTap(hb, 'Bấm lần nữa để hủy đơn', () => busy(hb, async () => {
    await api('kh_dattruoc_huy', { token: K.token, id: K.datTruoc.id });
    toast('Đã hủy đơn đặt trước'); await load();
  }).catch(() => {})));
}
function openDatTruoc() {
  const G = K.gioGiat; const now = Date.now();
  const minMs = Math.ceil((now + G * 3600e3) / 1800e3) * 1800e3; // sớm nhất: sau 3 tiếng, làm tròn 30 phút
  const at = (addDay, h) => { const d = new Date(now + 7 * 3600e3); d.setUTCDate(d.getUTCDate() + addDay); d.setUTCHours(h, 0, 0, 0); return d.getTime() - 7 * 3600e3; };
  const opts = [['Sớm nhất ' + toLocalInput(minMs).slice(11, 16), minMs]];
  [[0, 17, 'Chiều nay 17h'], [0, 20, 'Tối nay 20h'], [1, 9, 'Sáng mai 9h'], [1, 12, 'Trưa mai 12h'], [1, 17, 'Chiều mai 17h'], [1, 20, 'Tối mai 20h']]
    .forEach(([d, h, t]) => { const ms = at(d, h); if (ms > minMs) opts.push([t, ms]); });
  const body = openSheet(`
    <h2>🧺 Đặt gửi đồ trước</h2>
    <p class="small muted">Chọn giờ bạn muốn <b>lấy đồ</b>. Mỗi đơn cần khoảng ${G} tiếng giặt sấy, nên hãy mang đồ đến trước giờ đó ít nhất ${G} tiếng.</p>
    <label class="field mt"><span>Giờ muốn lấy đồ</span><input class="inp" id="dt-hen" type="datetime-local"></label>
    <div class="chips mt-s" id="dt-chips">${opts.map(([t, ms], i) => `<button type="button" class="chip" data-i="${i}">${dongDot(mucDong(ms, K.khungGio))}${t}</button>`).join('')}</div>
    <div id="dt-muc"></div>
    <p class="tiny" style="margin:6px 0 0">${MUC_DONG.map((m, i) => dongDot(i) + m.ten).join(' &nbsp; ')} – mức độ đông của tiệm quanh giờ bạn chọn.</p>
    <label class="field mt"><span>Ghi chú <em>(không bắt buộc)</em></span><textarea class="inp" id="dt-note" rows="2" maxlength="300" placeholder="VD: có 1 áo trắng giặt riêng, 1 chăn đôi"></textarea></label>
    <button class="btn pri block lg mt" id="dt-ok" data-busy="Đang đặt…">Đặt gửi đồ</button>
    <button class="btn ghost block mt-s" id="dt-cancel">Để sau</button>`);
  const inp = $('#dt-hen', body); const mucBox = $('#dt-muc', body);
  inp.min = toLocalInput(minMs);
  const pick = (ms) => { inp.value = toLocalInput(ms); show(); };
  const show = () => {
    const ms = fromLocalInput(inp.value);
    $$('#dt-chips .chip', body).forEach((c) => c.classList.toggle('on', opts[+c.dataset.i][1] === ms));
    if (isNaN(ms)) { mucBox.innerHTML = ''; return; }
    if (ms < minMs - 60e3) { mucBox.innerHTML = `<div class="dong-line" style="background:#fee2e2;color:#b91c1c">Giờ này sớm quá – cần sau hiện tại ít nhất ${G} tiếng (từ ${fmtTime(new Date(minMs).toISOString())}).</div>`; return; }
    const lv = mucDong(ms, K.khungGio); const m = MUC_DONG[lv];
    const gy = lv ? goiYVang(ms, minMs, K.khungGio) : [];
    mucBox.innerHTML = `<div class="dong-line" style="background:${m.nen};color:${m.mau}">${dongDot(lv)}<b>${m.ten}</b> – ${lv === 0 ? 'tiệm đang thoáng quanh giờ này.' : lv === 1 ? 'tiệm khá nhiều đơn quanh giờ này, đồ vẫn xong đúng hẹn.' : 'tiệm rất nhiều đơn quanh giờ này, có thể phải chờ thêm.'}
      ${gy.length ? `<div class="small" style="margin-top:4px">Giờ vắng gần nhất:</div><div class="goi-y">${gy.map((t) => `<button type="button" data-t="${t}">${fmtTime(new Date(t).toISOString())}</button>`).join('')}</div>` : ''}</div>`;
    $$('.goi-y button', mucBox).forEach((b) => b.addEventListener('click', () => pick(+b.dataset.t)));
  };
  $$('#dt-chips .chip', body).forEach((c) => c.addEventListener('click', () => pick(opts[+c.dataset.i][1])));
  inp.addEventListener('input', show);
  pick(opts[0][1]);
  $('#dt-cancel', body).addEventListener('click', closeSheet);
  $('#dt-ok', body).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    if (!inp.value) throw new Error('Chọn giờ bạn muốn lấy đồ');
    await api('kh_dattruoc_tao', { token: K.token, henLay: inp.value + ':00+07:00', ghiChu: $('#dt-note', body).value });
    closeSheet(); toast('Đã đặt gửi đồ! Nhớ mang đồ đến tiệm và đưa thẻ QR nhé.', 'ok');
    await load();
  }).catch(() => {}));
}

/* ---------- Lịch sử đơn ---------- */
function renderDon() {
  const list = K.orders;
  $('#v-don').innerHTML = `<div class="card"><h2>Lịch sử giặt</h2>
    <ul class="list mt-s">${list.length ? list.map((o) => `
      <li class="item" data-id="${o.maDon}" style="flex-wrap:wrap">
        <div class="no">#${o.maDon}</div>
        <div class="grow"><div class="small"><b>${fmtTime(o.taoLuc, true)}</b></div>
          <div class="small muted ellip">${o.chiTiet.map((l) => esc(l.ten) + ' ' + num(l.soLuong) + esc(l.donVi)).join(', ') || 'Đang giặt – chưa cân'}</div></div>
        <div class="r">${statusBadge(o.trangThai)}${o.no ? ' <span class="badge b-red">Nợ</span>' : ''}<div class="small num mt-s"><b>${o.thanhTien ? money(o.thanhTien) : ''}</b></div></div>
        <div class="detail" style="width:100%" ${K.open[o.maDon] ? '' : 'hidden'}>${orderDetail(o)}</div>
      </li>`).join('') : '<li class="empty">Bạn chưa có đơn giặt nào.<br>Lần tới ghé tiệm, đưa mã QR ở mục "Thẻ của tôi" cho nhân viên nhé!</li>'}</ul></div>`;
  $$('#v-don .item').forEach((li) => li.addEventListener('click', () => { const id = li.dataset.id; K.open[id] = !K.open[id]; $('.detail', li).hidden = !K.open[id]; }));
  bindNhan($('#v-don')); bindAnh($('#v-don'));
}

/* ---------- Thành viên tự xác nhận đã nhận đồ (phòng khi nhân viên quên bấm) ---------- */
function nhanBtn(o) {
  return `<button class="btn ok block mt-s" data-nhan="${o.maDon}" data-busy="Đang lưu…">✅ Tôi đã nhận đồ</button>
    <p class="tiny center" style="margin:6px 0 0">Bấm khi bạn đã lấy đồ ở tiệm, phòng khi nhân viên quên xác nhận.</p>`;
}
function bindNhan(root) {
  $$('[data-nhan]', root).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const maDon = +b.dataset.nhan;
    confirmTap(b, `Bấm lần nữa nếu bạn đã lấy đơn #${maDon}`, () => busy(b, async () => {
      const d = await api('kh_danhando', { token: K.token, maDon });
      applyInfo(d); go(K.view);
      toast(d.daNhanTruoc ? `Đơn #${maDon} đã được ghi nhận nhận đồ trước đó` : `Cảm ơn bạn! Đã ghi nhận bạn nhận đơn #${maDon}.`, 'ok');
    }).catch(() => {}));
  }));
}

function orderDetail(o) {
  if (!o.chiTiet.length) return `<div class="callout mt-s small">Gửi đồ lúc ${fmtTime(o.taoLuc, true)}${o.henLay ? ` · hẹn lấy ${fmtTime(o.henLay, true)}` : ''}.${o.ghiChu ? '<br>Ghi chú: ' + esc(o.ghiChu) : ''}</div>${photoLine(o)}`;
  return `<table class="money-table mt-s small" style="background:#f8fafc;border-radius:10px;padding:4px 10px;display:table">
    ${o.chiTiet.map((l) => `<tr><td>${esc(l.ten)}<div class="tiny">${num(l.soLuong)} ${esc(l.donVi)} × ${money(l.gia)}</div></td><td>${money(l.thanhTien)}</td></tr>`).join('')}
    ${o.phuThu ? `<tr><td>Bù đủ giá tối thiểu ${money(o.tamTinhCuoi + o.phuThu)}/lần</td><td>+${money(o.phuThu)}</td></tr>` : ''}
    ${o.giamGia ? `<tr class="disc"><td>🎁 ${esc(o.uuDai)}</td><td>−${money(o.giamGia)}</td></tr>` : ''}
    <tr class="total"><td style="font-size:15px">Tổng</td><td style="font-size:15px">${money(o.thanhTien)}</td></tr>
  </table>
  <div class="tiny mt-s">Giặt xong: ${fmtTime(o.thanhToanLuc, true) || '—'}${o.nhanDoLuc ? ` · Đã lấy: ${fmtTime(o.nhanDoLuc, true)}${o.nhanDoBoi === 'khach' ? ' (bạn tự xác nhận)' : ''}` : ''}</div>
  ${photoLine(o)}
  ${o.trangThai === 'cho_lay' ? nhanBtn(o) : ''}`;
}

/* ---------- Ảnh đồ bạn đã gửi (tiệm chụp lúc nhận đồ). Chỉ tải khi bấm, để app mở nhanh. ---------- */
const ANH_GIU_NGAY = 30;
const dmyy = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
function photoLine(o) {
  if (o.soAnh) return `<button class="btn soft sm block mt-s" data-anh="${o.maDon}" data-busy="Đang tải ảnh…">🖼 Xem ${o.soAnh} ảnh đồ bạn đã gửi</button>`;
  if (o.anhDaXoa) return `<p class="tiny" style="margin:8px 0 0">🗑 Ảnh đồ của đơn này đã tự xóa (${ANH_GIU_NGAY} ngày sau khi bạn nhận đồ).</p>`;
  if (o.khongAnh) return `<p class="tiny" style="margin:8px 0 0">📷 Đơn này không có ảnh đồ lúc nhận.</p>`;
  return '';
}
function bindAnh(root) {
  $$('[data-anh]', root).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation(); // không đóng/mở dòng đơn trong Lịch sử
    const maDon = +b.dataset.anh;
    const o = K.orders.find((x) => x.maDon === maDon) || {};
    const key = maDon + ':' + (o.soAnh || 0); // tiệm chụp thêm ảnh → tải lại
    if (K.anh[key]) return showPhotos(K.anh[key]);
    busy(b, async () => {
      const d = await api('kh_xemanh', { token: K.token, maDon });
      if (d.anh.length) K.anh[key] = d; // chỉ giữ trong bộ nhớ, không lưu xuống máy
      showPhotos(d);
    }).catch((err) => { if (/đăng nhập/i.test(err.message)) load().catch(() => {}); });
  }));
}
function showPhotos(d) {
  let note = `Ảnh tự xóa ${ANH_GIU_NGAY} ngày sau khi bạn nhận đồ`;
  if (d.xoaDuKien) note += ` (khoảng ngày ${dmyy(d.xoaDuKien)})`;
  let main;
  if (d.anh.length) {
    main = `<div class="ph-grid mt">${d.anh.map((a, i) => `<div class="ph view"><img src="${a.data}" alt="Ảnh ${i + 1} đơn #${d.maDon}"></div>`).join('')}</div>
      <div class="tiny mt-s">Tiệm chụp lúc nhận đồ ${fmtTime(d.anh[0].luc, true)} · bấm ảnh để phóng to / thu nhỏ</div>`
      + (d.mat ? `<div class="small muted mt-s">${d.mat} ảnh không còn lưu.</div>` : '');
  } else if (d.daXoa) {
    main = `<p class="small mt">🗑 Ảnh đồ của đơn này đã tự xóa (${ANH_GIU_NGAY} ngày sau khi bạn nhận đồ).</p>`;
  } else {
    main = `<p class="small mt">Đơn này hiện không có ảnh đồ.</p>`;
  }
  const body = openSheet(`<h2>📷 Ảnh đồ bạn gửi – Đơn #${d.maDon}</h2>${main}
    <div class="callout mt small">Tiệm chụp ảnh lúc nhận đồ để bạn và tiệm cùng đối chiếu số lượng, tình trạng đồ. Chỉ bạn xem được khi đăng nhập, ảnh không chia sẻ công khai.${d.anh.length ? '<br>' + note + '.' : ''}</div>`);
  $$('.ph.view', body).forEach((x) => x.addEventListener('click', () => x.classList.toggle('big')));
}

/* ---------- Bảng giá ---------- */
function renderGia() {
  const s = K.shop;
  $('#v-gia').innerHTML = `<div class="card"><h2>Bảng giá</h2>
    <ul class="list mt-s">${K.services.map((v) => `<li class="item" style="cursor:default"><div class="grow"><b>${esc(v.ten)}</b></div><div class="r"><b class="num">${money(v.gia)}</b><span class="muted small">/${esc(v.donVi)}</span></div></li>`).join('')}</ul>
    ${s.giaToiThieu > 0 ? `<p class="small mt-s">Giá tối thiểu một lần giặt là <b>${money(s.giaToiThieu)}</b>.</p>` : ''}
    <div class="callout mt">⭐ ${esc(rewardText(s))}.</div>
    ${s.diaChi || s.sdtTiem ? `<p class="small muted mt">${s.diaChi ? '📍 ' + esc(s.diaChi) + '<br>' : ''}${s.sdtTiem ? '📞 <a href="tel:' + esc(s.sdtTiem) + '">' + esc(s.sdtTiem) + '</a>' : ''}</p>` : ''}
  </div>`;
}

/* ---------- Tài khoản ---------- */
function renderTk() {
  const m = K.me;
  $('#v-tk').innerHTML = `
    ${m.email ? '' : '<div class="callout amber mt small">📧 Thêm <b>email</b> để nhận báo đồ giặt xong và <b>tự lấy lại mật khẩu</b> khi quên.</div>'}
    <div class="card">
      <h2>Thông tin của bạn</h2>
      <label class="field mt"><span>Họ tên</span><input class="inp" id="t-ten" value="${esc(m.hoTen)}"></label>
      <label class="field"><span>Số điện thoại</span><input class="inp" value="${esc(m.sdt)}" disabled></label>
      <label class="field"><span>Email <em>(nhận báo đồ giặt xong)</em></span><input class="inp" id="t-email" type="email" value="${esc(m.email)}"></label>
      <label class="check mt"><span class="switch"><input type="checkbox" id="t-km" ${m.nhanKM ? 'checked' : ''}><span></span></span><span>Nhận email khuyến mãi <span class="tiny">(chương trình ưu đãi nhỏ của tiệm; email báo đồ giặt xong vẫn gửi)</span></span></label>
      <p class="hint">Muốn đổi SĐT, vui lòng nhờ nhân viên tại quầy.</p>
      <button class="btn pri block mt" id="t-save" data-busy="Đang lưu…">Lưu thông tin</button>
    </div>
    <div class="card">
      <h2>Đổi mật khẩu</h2>
      <label class="field mt"><span>Mật khẩu hiện tại</span><input class="inp" id="p-old" type="password" autocomplete="current-password"></label>
      <label class="field"><span>Mật khẩu mới</span><input class="inp" id="p-new" type="password" autocomplete="new-password" minlength="6"></label>
      <button class="btn block mt" id="p-save" data-busy="Đang đổi…">Đổi mật khẩu</button>
    </div>
    <div class="card" id="bio-card" hidden></div>
    <button class="btn danger block mt" id="logout">Đăng xuất</button>
    <p class="tiny center mt">Mẹo: trên điện thoại, chọn "Thêm vào Màn hình chính" để mở app nhanh như ứng dụng.</p>`;
  drawBioCard();
  $('#t-save').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    K.me = await api('kh_capnhat', { token: K.token, hoTen: $('#t-ten').value, email: $('#t-email').value, nhanKM: $('#t-km').checked });
    toast('Đã lưu thông tin', 'ok');
  }).catch(() => {}));
  $('#t-km').addEventListener('change', (e) => {
    const c = e.target; c.disabled = true;
    api('kh_capnhat', { token: K.token, hoTen: $('#t-ten').value, email: $('#t-email').value, nhanKM: c.checked })
      .then((me) => { K.me = me; toast(c.checked ? 'Đã bật nhận email khuyến mãi' : 'Đã tắt email khuyến mãi', 'ok'); })
      .catch((err) => { c.checked = !c.checked; toast(err.message, 'err'); })
      .finally(() => { c.disabled = false; });
  });
  $('#p-save').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const d = await api('kh_doimatkhau', { token: K.token, matKhauCu: $('#p-old').value, matKhauMoi: $('#p-new').value });
    setToken(d.token); K.me.mkMacDinh = false; $('#p-old').value = ''; $('#p-new').value = ''; toast('Đã đổi mật khẩu', 'ok');
  }).catch(() => {}));
  $('#logout').addEventListener('click', () => { localStorage.removeItem('yh_token'); localStorage.removeItem(CACHE_KEY); location.reload(); });
}


/* ================== THÊM APP RA MÀN HÌNH CHÍNH ==================
   - Android (Chrome, Samsung Internet…): bắt sự kiện beforeinstallprompt → nút "Cài app" mở hộp cài của máy.
   - iPhone/iPad: Safari không cho nút tự cài → hiện hướng dẫn 3 bước (Chia sẻ → Thêm vào MH chính).
   - Mở trong Zalo / Facebook / Messenger (quét QR bằng Zalo hay gặp): hướng dẫn mở bằng trình duyệt trước.
   - Đã mở từ màn hình chính (chế độ app) thì không hiện gì. Khách bấm "Để sau" → ẩn 14 ngày. */
let a2hsPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); a2hsPrompt = e; refreshA2hs(); });
window.addEventListener('appinstalled', () => { a2hsPrompt = null; try { localStorage.setItem('yh_a2hs_xong', '1'); } catch (e) { /* */ } refreshA2hs(); toast('Đã thêm app vào màn hình chính!', 'ok'); });
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
const UA = navigator.userAgent || '';
const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const inAppName = () => (/Zalo/i.test(UA) ? 'Zalo' : /FBAN|FBAV|FB_IAB|Messenger/i.test(UA) ? 'Facebook' : /Instagram/i.test(UA) ? 'Instagram' : /TikTok|musical_ly/i.test(UA) ? 'TikTok' : '');
function a2hsHidden() {
  if (isStandalone()) return true;
  try {
    if (localStorage.getItem('yh_a2hs_xong')) return true;
    return Date.now() < +(localStorage.getItem('yh_a2hs_an') || 0);
  } catch (e) { return false; }
}
function drawA2hs(box, compact) {
  if (!box) return;
  if (a2hsHidden()) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="a2hs ${compact ? 'compact' : ''}">
    <img src="apple-touch-icon.png" alt="" class="a2hs-ic">
    <div class="grow"><b>Thêm app ra màn hình chính</b><div class="small">Mở thẻ thành viên nhanh như ứng dụng, không cần quét mã lại.</div></div>
    <div class="a2hs-btns"><button class="btn pri sm a2hs-go">${a2hsPrompt ? 'Cài app' : 'Thêm'}</button><button class="a2hs-x" aria-label="Để sau">✕</button></div>
  </div>`;
  $('.a2hs-go', box).addEventListener('click', a2hsGo);
  $('.a2hs-x', box).addEventListener('click', () => { try { localStorage.setItem('yh_a2hs_an', String(Date.now() + 14 * 864e5)); } catch (e) { /* */ } refreshA2hs(); });
}
function refreshA2hs() { drawA2hs($('#a2hs-auth'), true); drawA2hs($('#a2hs-the'), false); }
async function a2hsGo() {
  if (a2hsPrompt) {
    const p = a2hsPrompt; a2hsPrompt = null;
    p.prompt();
    try { const r = await p.userChoice; if (r && r.outcome === 'accepted') localStorage.setItem('yh_a2hs_xong', '1'); } catch (e) { /* */ }
    refreshA2hs(); return;
  }
  const app = inAppName(); const url = location.origin + location.pathname;
  let html;
  if (app) {
    html = `<h2>📲 Mở bằng trình duyệt trước</h2>
      <p class="small">Bạn đang mở trong <b>${app}</b> – ${app} không cho thêm vào màn hình chính.</p>
      <ol class="a2hs-steps">
        <li>Bấm nút <b>⋯</b> (hoặc <b>⋮</b>) ở góc trên bên phải.</li>
        <li>Chọn <b>${isIOS() ? 'Mở bằng Safari' : 'Mở bằng trình duyệt'}</b>.</li>
        <li>Trong trình duyệt, bấm lại nút <b>Thêm</b> trên app này.</li>
      </ol>
      <p class="small mt">Hoặc chép link rồi dán vào ${isIOS() ? 'Safari' : 'Chrome'}:</p>
      <div class="row"><input class="inp grow" readonly value="${esc(url)}" id="a2hs-url"><button class="btn" id="a2hs-copy">Chép</button></div>`;
  } else if (isIOS()) {
    return iosGuide();
  } else {
    html = `<h2>📲 Thêm vào màn hình chính</h2>
      <ol class="a2hs-steps">
        <li>Bấm nút <b>⋮</b> (menu) ở góc trên bên phải trình duyệt.</li>
        <li>Chọn <b>Thêm vào màn hình chính</b> hoặc <b>Cài đặt ứng dụng</b>.</li>
        <li>Bấm <b>Thêm / Cài đặt</b> để xác nhận.</li>
      </ol>`;
  }
  const body = openSheet(html + '<button class="btn pri block lg mt" id="a2hs-ok">Đã hiểu</button>');
  $('#a2hs-ok', body).addEventListener('click', closeSheet);
  const cp = $('#a2hs-copy', body);
  if (cp) cp.addEventListener('click', () => { const i = $('#a2hs-url', body); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(() => toast('Đã chép link'), () => { i.select(); document.execCommand('copy'); toast('Đã chép link'); }); });
}


/* ================== ĐĂNG NHẬP BẰNG FACE ID / VÂN TAY ==================
   Dùng chuẩn WebAuthn của trình duyệt (Face ID, Touch ID, vân tay, khuôn mặt Android).
   Dấu vân tay / khuôn mặt nằm trong điện thoại, không gửi đi đâu. Bật xong, máy chủ cấp 1 "khóa thiết bị"
   lưu trên điện thoại này; chỉ dùng được sau khi điện thoại xác nhận đúng chủ máy.
   Đổi / lấy lại mật khẩu → khóa bị thu hồi, phải bật lại. */
const BIO_KEY = 'yh_sinhtrac';
const bioName = () => (isIOS() ? 'Face ID / Touch ID' : 'vân tay / khuôn mặt');
function bioSaved() { try { return JSON.parse(localStorage.getItem(BIO_KEY) || 'null'); } catch (e) { return null; } }
function bioSave(x) { try { if (x) localStorage.setItem(BIO_KEY, JSON.stringify(x)); else localStorage.removeItem(BIO_KEY); } catch (e) { /* */ } }
let bioOk = null;
async function bioSupported() {
  if (bioOk !== null) return bioOk;
  try { bioOk = !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); }
  catch (e) { bioOk = false; }
  return bioOk;
}
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const randBytes = (n) => crypto.getRandomValues(new Uint8Array(n));
const BIO_ICON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3H5a2 2 0 0 0-2 2v2M17 3h2a2 2 0 0 1 2 2v2M7 21H5a2 2 0 0 1-2-2v-2M17 21h2a2 2 0 0 0 2-2v-2"/><path d="M9 9v1M15 9v1M12 9v4h-1M9 16c1.7 1.3 4.3 1.3 6 0"/></svg>';

async function bioEnable() {
  const m = K.me;
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: randBytes(32),
    rp: { name: (K.shop && K.shop.tenTiem) || 'GIẶT SẤY Y.HOUSE' },
    user: { id: new TextEncoder().encode(m.maKH), name: m.sdt, displayName: m.hoTen },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
    timeout: 60000
  } });
  const cu = bioSaved();
  const d = await api('kh_sinhtrac_bat', { token: K.token, ten: (isIOS() ? 'iPhone/iPad' : 'Điện thoại') + ' · ' + new Date().toLocaleDateString('vi-VN'), idCu: cu && cu.maKH === m.maKH ? cu.id : '' });
  bioSave({ id: d.id, khoa: d.khoa, cred: b64u(cred.rawId), maKH: m.maKH, ten: lastName(m.hoTen) });
}
async function bioVerify(x) {
  await navigator.credentials.get({ publicKey: {
    challenge: randBytes(32),
    allowCredentials: [{ type: 'public-key', id: unb64u(x.cred), transports: ['internal'] }],
    userVerification: 'required', timeout: 60000
  } });
}
const bioErr = (e) => (e && e.name === 'NotAllowedError' ? 'Đã hủy hoặc chưa xác nhận được – thử lại nhé.' : (e && e.message) || 'Không dùng được Face ID / vân tay trên máy này.');

/* Màn đăng nhập: nút đăng nhập nhanh nếu máy này đã bật */
async function drawBioLogin() {
  const box = $('#bio-login'); if (!box) return;
  const x = bioSaved();
  if (!x || !(await bioSupported())) { box.innerHTML = ''; return; }
  box.innerHTML = `<button type="button" class="btn pri block lg bio-btn" id="bio-go" data-busy="Đang đăng nhập…">${BIO_ICON}<span>Đăng nhập bằng ${bioName()}</span></button>
    <p class="tiny center" style="margin:6px 0 14px">Tài khoản: <b>${esc(x.ten || x.maKH)}</b> · hoặc đăng nhập bằng mật khẩu bên dưới</p>`;
  $('#bio-go', box).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    try { await bioVerify(x); } catch (err) { throw new Error(bioErr(err)); }
    try {
      const d = await api('kh_sinhtrac_dangnhap', { id: x.id, khoa: x.khoa });
      setToken(d.token); await load(); toast('Chào ' + d.thanhVien.hoTen + '!', 'ok');
    } catch (err) {
      if (/tắt|mật khẩu/i.test(err.message)) { bioSave(null); drawBioLogin(); }
      throw err;
    }
  }).catch(() => {}));
}

/* Tài khoản: bật / tắt trên máy này */
async function drawBioCard() {
  const box = $('#bio-card'); if (!box) return;
  if (!(await bioSupported())) { box.hidden = true; return; }
  const x = bioSaved(); const on = !!(x && K.me && x.maKH === K.me.maKH);
  box.hidden = false;
  box.innerHTML = `<h2>${BIO_ICON} Đăng nhập bằng ${bioName()}</h2>
    <p class="small muted" style="margin:6px 0 10px">${on ? 'Đang bật trên máy này. Lần sau chỉ cần xác nhận ' + bioName() + ' là vào app.' : 'Lần sau vào app chỉ cần ' + bioName() + ', không phải gõ mật khẩu. Dấu vân tay / khuôn mặt nằm trong điện thoại, tiệm không nhận được.'}</p>
    <button class="btn ${on ? 'ghost' : 'pri'} block" id="bio-toggle" data-busy="Đang xử lý…">${on ? 'Tắt trên máy này' : 'Bật trên máy này'}</button>`;
  $('#bio-toggle', box).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    if (on) {
      try { await api('kh_sinhtrac_tat', { id: x.id, khoa: x.khoa }); } catch (err) { /* vẫn xóa trên máy */ }
      bioSave(null); toast('Đã tắt đăng nhập bằng ' + bioName());
    } else {
      try { await bioEnable(); } catch (err) { throw new Error(bioErr(err)); }
      toast('Đã bật! Lần sau đăng nhập bằng ' + bioName(), 'ok');
    }
    drawBioCard();
  }).catch(() => {}));
}

/* Sau khi đăng nhập bằng mật khẩu: gợi ý bật (hỏi 1 lần mỗi máy) */
async function offerBio() {
  if (!(await bioSupported()) || bioSaved()) return;
  try { if (localStorage.getItem('yh_bio_hoi')) return; localStorage.setItem('yh_bio_hoi', '1'); } catch (e) { return; }
  const body = openSheet(`<div class="center"><div style="color:var(--pri,#3d9596)">${BIO_ICON.replace(/22/g, '48')}</div>
    <h2>Lần sau đăng nhập bằng ${bioName()}?</h2>
    <p class="small muted">Không cần nhớ mật khẩu. Dấu vân tay / khuôn mặt nằm trong điện thoại, tiệm không nhận được.</p>
    <button class="btn pri block lg mt" id="ob-yes" data-busy="Đang bật…">Bật ${bioName()}</button>
    <button class="btn ghost block mt-s" id="ob-no">Để sau</button></div>`);
  $('#ob-no', body).addEventListener('click', closeSheet);
  $('#ob-yes', body).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    try { await bioEnable(); } catch (err) { throw new Error(bioErr(err)); }
    closeSheet(); toast('Đã bật! Lần sau đăng nhập bằng ' + bioName(), 'ok');
  }).catch(() => {}));
}


/* ---------- Hướng dẫn iPhone/iPad: hình minh họa từng bước (khoanh đúng nút cần bấm) ----------
   - Safari iOS 26 trở lên (bố cục mặc định): nút ⋯ ở góc phải thanh địa chỉ dưới → Chia sẻ → Thêm vào MH chính.
   - Safari iOS 18 trở xuống: nút Chia sẻ ở giữa thanh dưới.
   - Chrome trên iPhone: nút Chia sẻ ở góc trên bên phải. */
function iosGuide() {
  const chrome = /CriOS/i.test(UA);
  const sv = +((UA.match(/Version\/(\d+)/) || [])[1] || 0);
  const moi = !chrome && sv >= 26; // Safari bố cục mới: Chia sẻ nằm trong nút ⋯
  const HL = '#ff9f0a';
  const shareIc = (x, y, c) => `<g transform="translate(${x - 9},${y - 11})" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2v12"/><path d="M5 6l4-4 4 4"/><path d="M2 10v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></g>`;
  const ring = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${HL}" stroke-width="3" class="ig-pulse"/>`;
  // Hình bước 1: thanh trình duyệt
  const b1 = chrome
    ? `<svg viewBox="0 0 260 64" class="ig-svg"><rect x="4" y="8" width="252" height="48" rx="12" fill="#f2f2f7"/><rect x="14" y="18" width="180" height="28" rx="8" fill="#fff"/><text x="26" y="37" font-size="12" fill="#8e8e93">ynq11.github.io</text>${shareIc(222, 33, '#007aff')}${ring(222, 32, 16)}</svg>`
    : moi
      ? `<svg viewBox="0 0 260 64" class="ig-svg"><rect x="4" y="8" width="252" height="48" rx="24" fill="#f2f2f7"/><text x="24" y="38" font-size="18" fill="#007aff">‹</text><rect x="44" y="16" width="164" height="32" rx="16" fill="#fff"/><text x="70" y="37" font-size="12" fill="#3c3c43">ynq11.github.io</text><text x="222" y="38" font-size="20" font-weight="700" fill="#007aff">⋯</text>${ring(230, 32, 16)}</svg>`
      : `<svg viewBox="0 0 260 64" class="ig-svg"><rect x="4" y="8" width="252" height="48" rx="12" fill="#f2f2f7"/><text x="26" y="39" font-size="20" fill="#007aff">‹</text><text x="74" y="39" font-size="20" fill="#c7c7cc">›</text>${shareIc(130, 33, '#007aff')}<rect x="176" y="22" width="18" height="16" rx="3" fill="none" stroke="#007aff" stroke-width="2"/><rect x="220" y="22" width="16" height="16" rx="3" fill="none" stroke="#007aff" stroke-width="2"/>${ring(130, 32, 18)}</svg>`;
  // Hình bước phụ (Safari mới): menu ⋯ → Chia sẻ
  const bMenu = `<svg viewBox="0 0 260 92" class="ig-svg"><rect x="60" y="4" width="196" height="84" rx="14" fill="#fff" stroke="#e5e5ea"/><text x="78" y="28" font-size="13" fill="#3c3c43">Dấu trang</text><line x1="72" y1="38" x2="244" y2="38" stroke="#e5e5ea"/><rect x="66" y="42" width="184" height="26" rx="8" fill="${HL}" opacity=".18"/><text x="78" y="60" font-size="13" font-weight="700" fill="#1c1c1e">Chia sẻ</text>${shareIc(232, 56, '#007aff')}<text x="78" y="82" font-size="13" fill="#3c3c43">Thêm vào mục ưa thích</text></svg>`;
  // Hình bước 2: bảng Chia sẻ → Thêm vào MH chính
  const b2 = `<svg viewBox="0 0 260 104" class="ig-svg"><rect x="4" y="4" width="252" height="96" rx="14" fill="#f2f2f7"/><rect x="14" y="12" width="232" height="24" rx="7" fill="#fff"/><text x="26" y="29" font-size="12" fill="#3c3c43">Sao chép</text><rect x="14" y="40" width="232" height="24" rx="7" fill="#fff"/><text x="26" y="57" font-size="12" fill="#3c3c43">Thêm vào danh sách đọc</text><rect x="14" y="68" width="232" height="26" rx="7" fill="#fff" stroke="${HL}" stroke-width="2.5"/><text x="26" y="86" font-size="12.5" font-weight="700" fill="#1c1c1e">Thêm vào MH chính</text><rect x="216" y="73" width="16" height="16" rx="4" fill="none" stroke="#1c1c1e" stroke-width="1.6"/><path d="M224 77v8M220 81h8" stroke="#1c1c1e" stroke-width="1.6"/></svg>`;
  // Hình bước 3: bấm Thêm
  const b3 = `<svg viewBox="0 0 260 92" class="ig-svg"><rect x="4" y="4" width="252" height="84" rx="14" fill="#f2f2f7"/><text x="18" y="28" font-size="12" fill="#007aff">Hủy</text><text x="130" y="28" font-size="12" font-weight="700" fill="#1c1c1e" text-anchor="middle">Thêm vào MH chính</text><rect x="206" y="12" width="44" height="24" rx="12" fill="${HL}" opacity=".2"/><text x="228" y="29" font-size="13" font-weight="700" fill="#007aff" text-anchor="middle">Thêm</text><image href="apple-touch-icon.png" x="18" y="44" width="34" height="34"/><text x="62" y="58" font-size="12.5" font-weight="700" fill="#1c1c1e">Y.HOUSE</text><text x="62" y="74" font-size="10.5" fill="#8e8e93">ynq11.github.io</text>${ring(228, 24, 22)}</svg>`;
  const steps = [];
  if (chrome) steps.push([b1, 'Bấm nút <b>Chia sẻ</b> ở góc <b>trên bên phải</b> thanh địa chỉ.']);
  else if (moi) {
    steps.push([b1, 'Bấm nút <b>⋯</b> ở bên phải thanh địa chỉ (dưới cùng màn hình).']);
    steps.push([bMenu, 'Chọn <b>Chia sẻ</b>.']);
  } else steps.push([b1, 'Bấm nút <b>Chia sẻ</b> ở <b>giữa thanh dưới</b> của Safari.']);
  steps.push([b2, 'Kéo xuống, chọn <b>Thêm vào MH chính</b>.']);
  steps.push([b3, `Bấm <b>Thêm</b>${moi ? ' (giữ bật “Mở dưới dạng ứng dụng web”)' : ''}. Xong!`]);
  const ov = document.createElement('div');
  ov.className = 'ig-ov';
  ov.innerHTML = `<div class="ig-card" role="dialog" aria-label="Hướng dẫn thêm app vào màn hình chính">
      <div class="row between"><b style="font-size:17px">📲 Thêm Y.HOUSE ra màn hình chính</b><button class="ig-x" aria-label="Đóng">✕</button></div>
      <ol class="ig-steps">${steps.map(([svg, t], i) => `<li><div class="ig-n">${i + 1}</div><div class="grow">${svg}<div class="ig-t">${t}</div></div></li>`).join('')}</ol>
      <p class="tiny" style="margin:8px 0 0">Không thấy “Thêm vào MH chính”? Kéo xuống cuối bảng Chia sẻ, bấm <b>Sửa tác vụ</b> rồi thêm nó vào.</p>
      <button class="btn pri block mt-s ig-ok">Đã hiểu</button>
    </div>`;
  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  $('.ig-x', ov).addEventListener('click', close);
  $('.ig-ok', ov).addEventListener('click', close);
}
