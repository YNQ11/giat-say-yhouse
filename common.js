/* Tiện ích dùng chung cho app quầy và app thành viên */
const $ = (sel, root = document) => root.querySelector(sel);
/* Tải thư viện ngoài khi cần (không chặn lúc mở app) */
const _libs = {};
function loadScript(src) {
  if (!_libs[src]) _libs[src] = new Promise((resolve, reject) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = resolve; s.onerror = () => { delete _libs[src]; reject(new Error('Không tải được thư viện, kiểm tra mạng')); };
    document.head.appendChild(s);
  });
  return _libs[src];
}
const QR_LIB = 'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js';
const SCAN_LIB = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';
const needQR = () => (window.QRCode ? Promise.resolve() : loadScript(QR_LIB));
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

async function api(action, data = {}) {
  const url = window.API_URL || '';
  if (!/^https?:\/\//.test(url)) throw new Error('Chưa cấu hình API_URL trong config.js');
  let res;
  try {
    res = await fetch(url, { method: 'POST', body: JSON.stringify(Object.assign({ action }, data)) });
  } catch (e) {
    throw new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  }
  let j;
  try { j = await res.json(); } catch (e) { throw new Error('Máy chủ trả về dữ liệu lạ (mã ' + res.status + ')'); }
  if (!j.ok) throw new Error(j.error || 'Có lỗi xảy ra');
  return j.data;
}

const money = (n) => String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ';
const num = (n) => String(Math.round((+n || 0) * 100) / 100).replace('.', ',');
const parseNum = (v) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(x) ? 0 : x; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* Bỏ dấu để tìm kiếm: "Hòa" = "hoa", "Đức" = "duc" */
const normVN = (x) => String(x ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
const maskPhone = (p) => (p ? '••••' + String(p).slice(-3) : '');

function fmtTime(iso, withYear) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return String(iso);
  const opt = { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' };
  if (withYear) opt.year = 'numeric';
  return d.toLocaleString('vi-VN', opt);
}

const STATUS = {
  dang_giat: { t: 'Đang giặt', c: 'b-blue' },
  cho_lay: { t: 'Xong – chờ lấy', c: 'b-amber' },
  da_nhan: { t: 'Đã nhận đồ', c: 'b-green' },
  da_huy: { t: 'Đã hủy', c: 'b-gray' }
};
const statusBadge = (st) => `<span class="badge ${(STATUS[st] || {}).c || 'b-gray'}">${(STATUS[st] || {}).t || st}</span>`;

function rewardText(shop) {
  const n = shop.soLanTichLuy || 5;
  const v = shop.giaTriUuDai || 0;
  const gift = shop.loaiUuDai === 'phantram' ? `giảm ${v}%` : `được tặng ${num(v)}kg`;
  const min = shop.kgToiThieu > 0 ? ` (mỗi đơn từ ${num(shop.kgToiThieu)}kg được tính 1 lần)` : '';
  return `Giặt đủ ${n} lần, lần thứ ${n + 1} ${gift}${min}`;
}

let toastTimer;
function toast(msg, type = '') {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.className = 'toast show ' + type;
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), type === 'err' ? 4500 : 2800);
}

/* Bottom sheet / modal đơn giản */
function openSheet(html, opts = {}) {
  closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <button class="sheet-close" aria-label="Đóng">✕</button>
      <div class="sheet-body">${html}</div></div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  wrap.addEventListener('click', (e) => { if (e.target === wrap && !opts.sticky) closeSheet(); });
  $('.sheet-close', wrap).addEventListener('click', closeSheet);
  requestAnimationFrame(() => wrap.classList.add('show'));
  return $('.sheet-body', wrap);
}
function closeSheet() {
  $$('.sheet-wrap').forEach((w) => { if (w._onClose) w._onClose(); w.remove(); });
  document.body.classList.remove('no-scroll');
}

/* Nút bấm có trạng thái đang xử lý */
async function busy(btn, fn) {
  if (btn.disabled) return;
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span class="spin"></span>' + (btn.dataset.busy || 'Đang xử lý…');
  try { return await fn(); }
  catch (e) { toast(e.message, 'err'); throw e; }
  finally { btn.disabled = false; btn.innerHTML = old; }
}

/* Nút cần bấm 2 lần để xác nhận (không dùng hộp thoại của trình duyệt) */
function confirmTap(btn, label, fn) {
  if (btn.dataset.armed === '1') { btn.dataset.armed = ''; return fn(); }
  const old = btn.innerHTML;
  btn.dataset.armed = '1';
  btn.innerHTML = label;
  btn.classList.add('armed');
  setTimeout(() => { if (btn.isConnected && btn.dataset.armed === '1') { btn.dataset.armed = ''; btn.innerHTML = old; btn.classList.remove('armed'); } }, 4000);
}

function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

/* ---------- Khung giờ hẹn lấy: mức độ đông (dùng chung app khách + app quầy) ----------
   Mỗi đơn giặt khoảng gioGiat tiếng (mặc định 3), tiệm có soMay bộ máy (mặc định 5).
   Mức đông của 1 giờ hẹn = số đơn giặt cùng lúc cao nhất trong 3 tiếng trước đó (≤ soMay-3 vắng, < soMay hơi đông, ≥ soMay đông).
   App khách nhận sẵn mức theo từng giờ (khung[key] = 1 hơi đông / 2 đông); app quầy nhận số đơn theo giờ (dem) + mốc. */
const hkey = (ms) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 13);
const MUC_DONG = [
  { ten: 'Vắng', mau: '#15803d', nen: '#dcfce7' },
  { ten: 'Hơi đông', mau: '#b45309', nen: '#fef3c7' },
  { ten: 'Đông', mau: '#b91c1c', nen: '#fee2e2' }
];
function mucDong(ms, khung, nguong) {
  if (!khung || isNaN(ms)) return 0;
  if (!nguong) return khung[hkey(ms)] || 0; // app khách: máy chủ tính sẵn mức
  // Số đơn giặt cùng lúc cao nhất trong G tiếng trước giờ hẹn (đơn hẹn lấy lúc P chiếm máy từ P-G đến P)
  const G = nguong.gioGiat || 3; const t0 = Math.floor(ms / 3600e3) * 3600e3; let n = 0;
  for (let j = 1; j <= G; j++) {
    let c = 0; for (let i = 1; i <= G; i++) c += khung[hkey(t0 - j * 3600e3 + i * 3600e3)] || 0;
    if (c > n) n = c;
  }
  return n >= nguong.dong ? 2 : n >= nguong.hoiDong ? 1 : 0;
}
const dongDot = (lv) => `<span class="dong-dot" style="background:${MUC_DONG[lv].mau}" title="${MUC_DONG[lv].ten}"></span>`;
/* Gợi ý giờ vắng gần nhất (8h–21h, trong 48 giờ tới, không sớm hơn minMs) */
function goiYVang(fromMs, minMs, khung, nguong) {
  const out = []; const base = Math.ceil(Math.max(fromMs - 6 * 3600e3, minMs) / 3600e3) * 3600e3;
  const cand = [];
  for (let h = 0; h < 54; h++) {
    const t = base + h * 3600e3; const gio = new Date(t + 7 * 3600e3).getUTCHours();
    if (t < minMs || gio < 8 || gio > 21) continue;
    if (mucDong(t, khung, nguong) === 0) cand.push(t);
  }
  cand.sort((a, b) => Math.abs(a - fromMs) - Math.abs(b - fromMs));
  cand.slice(0, 3).sort((a, b) => a - b).forEach((t) => out.push(t));
  return out;
}
const toLocalInput = (ms) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 16);
const fromLocalInput = (v) => (v ? new Date(v + ':00+07:00').getTime() : NaN);

/* ---------- Tự đồng bộ giữa các máy ----------
   Hỏi máy chủ "số phiên bản dữ liệu" (rất nhẹ) mỗi vài giây khi app đang mở trên màn hình.
   Số đổi (máy khác vừa tạo đơn, thanh toán, khách đặt trước…) → gọi onChange để tải lại dữ liệu.
   Đang gõ chữ hoặc đang mở hộp thoại thì để lần sau, không làm mất thao tác. */
function startSync(onChange, ms) {
  let last = null; let busyNow = false; let pending = false;
  const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
  const tick = async () => {
    if (document.hidden || busyNow) return;
    busyNow = true;
    try {
      if (!pending) {
        const d = await api('ver');
        if (last !== null && d.v !== last) pending = true;
        last = d.v;
      }
      if (pending && !typing() && !$('.sheet-wrap')) { pending = false; await onChange(); }
    } catch (e) { /* mạng chập chờn: thử lại lần sau */ }
    busyNow = false;
  };
  setInterval(tick, ms || 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  tick();
}
