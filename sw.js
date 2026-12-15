/* Service worker tối giản cho app thành viên: chỉ để điện thoại cho phép "Cài đặt / Thêm vào màn hình chính".
   Không lưu bộ nhớ đệm – luôn lấy bản mới nhất từ mạng, nên cập nhật app không bị kẹt bản cũ. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* để trình duyệt tự tải như bình thường */ });
