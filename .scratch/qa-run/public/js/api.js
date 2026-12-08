// api.js — pembungkus fetch tunggal untuk seluruh frontend ReVolt.
// Aturan (SPEC 10.0):
//  - 401: arahkan ke /login.html kecuali sedang di halaman login.
//  - 403: tampilkan pesan penolakan apa adanya.
//  - Galat API ditampilkan apa adanya (dari field `error`/`message`), tidak pernah `undefined`.
//
// Modul ini TIDAK menyimpan token/password. Cookie httpOnly diurus browser otomatis
// lewat opsi credentials: 'same-origin'.

const LOGIN_PATH = '/login.html';

/** Apakah halaman saat ini adalah halaman login (jangan redirect berulang). */
function isLoginPage() {
  return window.location.pathname.endsWith('/login.html') ||
    window.location.pathname.endsWith('/register.html');
}

/** Ambil pesan galat yang selalu berupa string bermakna. */
function extractError(data, status) {
  if (data && typeof data === 'object') {
    const msg = data.error || data.message;
    if (typeof msg === 'string' && msg.trim()) return msg;
    // Fallback untuk objek tanpa pesan standar.
    try {
      return 'Terjadi kesalahan: ' + JSON.stringify(data);
    } catch {
      return 'Terjadi kesalahan (kode ' + status + ').';
    }
  }
  if (typeof data === 'string' && data.trim()) return data;
  return 'Terjadi kesalahan (kode ' + status + ').';
}

/**
 * Panggil API.
 * @param {string} path  contoh: '/api/auth/login'
 * @param {object} [options] { method, body, headers }
 * @returns {Promise<any>} data JSON yang sudah diparse
 * @throws {Error} dengan pesan siap tampil
 */
export async function api(path, options = {}) {
  const { method = 'GET', body, headers = {}, ...rest } = options;

  const init = {
    method,
    credentials: 'same-origin', // kirim/terima cookie httpOnly token
    headers: { Accept: 'application/json', ...headers },
    ...rest,
  };

  if (body !== undefined && body !== null) {
    if (body instanceof FormData) {
      init.body = body; // biarkan browser set Content-Type multipart.
    } else {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
  }

  let res;
  try {
    res = await fetch(path, init);
  } catch (e) {
    throw new Error('Gagal terhubung ke server. Periksa koneksi lalu coba lagi.');
  }

  // 401 — sesi habis / belum login. Redirect kecuali sudah di halaman login.
  if (res.status === 401) {
    const data = await safeJson(res);
    if (!isLoginPage()) {
      window.location.href = LOGIN_PATH;
    }
    throw new Error(extractError(data, res.status) || 'Sesi telah berakhir. Silakan login lagi.');
  }

  const data = await safeJson(res);

  // 403 — tindakan tidak diizinkan untuk role ini. Tampilkan apa adanya.
  if (res.status === 403) {
    const msg = extractError(data, res.status) || 'Akses ditolak.';
    showError(msg);
    throw new Error(msg);
  }

  if (!res.ok) {
    throw new Error(extractError(data, res.status));
  }

  return data;
}

/** Baca body sebagai JSON tanpa melempar bila bukan JSON. */
async function safeJson(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Tampilkan pesan galat sederhana (dipakai internal untuk 403). */
function showError(message) {
  if (typeof window.showToast === 'function') {
    window.showToast(message, 'error');
    return;
  }
  // Fallback: banner sementara di pojok atas.
  try {
    const el = document.createElement('div');
    el.setAttribute('role', 'alert');
    el.textContent = message;
    el.style.cssText =
      'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:9999;' +
      'max-width:90vw;padding:10px 16px;border-radius:8px;background:#b91c1c;color:#fff;' +
      'font:14px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  } catch {
    // abaikan bila DOM belum siap
  }
}

// Pintasan metode umum.
export const get = (path) => api(path);
export const post = (path, body) => api(path, { method: 'POST', body });
export const put = (path, body) => api(path, { method: 'PUT', body });
export const del = (path, body) => api(path, { method: 'DELETE', body });

export default api;
