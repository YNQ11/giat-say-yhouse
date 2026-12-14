/* Tiện ích dùng chung cho app quầy và app thành viên */
const $ = (sel, root = document) => root.querySelector(sel);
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
