// auth.js — sesi & info user untuk KEPERLUAN UI saja.
//
// CATATAN KEAMANAN:
//  - Tidak ada endpoint /me. Info user non-sensitif (id, name, email, role,
//    sub_tugas) disimpan di localStorage HANYA untuk menyesuaikan tampilan.
//  - Token autentikasi sesungguhnya ada di cookie httpOnly (diurus server).
//    JANGAN pernah menyimpan token atau password di sini.
//  - Ini bukan pengaman. Semua pemeriksaan hak yang sebenarnya dilakukan server
//    pada tiap endpoint (lihat verifyToken + checkRole di src/server.js).

import { api } from './api.js';

const STORAGE_KEY = 'revolt.user';

/** Normalisasi user dari respons server agar hanya field aman yang disimpan. */
function pickSafeUser(user) {
  if (!user || typeof user !== 'object') return null;
  return {
    id: user.id ?? null,
    name: user.name ?? '',
    email: user.email ?? '',
    role: user.role ?? '',
    sub_tugas: user.sub_tugas ?? null,
  };
}

/** User yang sedang login menurut localStorage, atau null. */
export function currentUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const u = JSON.parse(raw);
    if (!u || typeof u !== 'object') return null;
    return pickSafeUser(u);
  } catch {
    return null;
  }
}

/** Simpan info user non-sensitif. (Tidak menyimpan token/password.) */
export function setUser(user) {
  const safe = pickSafeUser(user);
  if (!safe) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
}

/** Hapus info user lokal (dipakai saat logout). */
export function clearUser() {
  localStorage.removeItem(STORAGE_KEY);
}

/** Apakah ada user yang tercatat (indikatif UI saja). */
export function isLoggedIn() {
  return currentUser() !== null;
}

/** Role user saat ini, atau '' bila belum login. */
export function currentRole() {
  const u = currentUser();
  return u ? u.role : '';
}

/**
 * Pastikan user sudah login (dan opsional punya salah satu role).
 * Bila belum login -> arahkan ke /login.html.
 * Bila role tidak cocok -> tampilkan pesan + arahkan ke '/'.
 * @param {string|string[]} [roles] role yang diizinkan (opsional)
 * @returns {object|null} user bila lolos, selain itu null (sambil redirect)
 */
export function requireRole(roles) {
  const user = currentUser();
  if (!user) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.href = '/login.html?next=' + next;
    return null;
  }
  if (roles) {
    const allowed = Array.isArray(roles) ? roles : [roles];
    if (allowed.length && !allowed.includes(user.role)) {
      if (typeof window.showToast === 'function') {
        window.showToast('Halaman ini hanya untuk: ' + allowed.join(', ') + '.', 'error');
      }
      window.location.href = '/';
      return null;
    }
  }
  return user;
}

/**
 * Login: panggil /api/auth/login, simpan info user non-sensitif.
 * @returns {Promise<object>} user yang login
 * @throws {Error} pesan siap tampil (mis. 'Kredensial salah')
 */
export async function login(email, password) {
  const data = await api('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  const user = pickSafeUser(data && data.user);
  setUser(user);
  return user;
}

/**
 * Logout: panggil /api/auth/logout, lalu bersihkan info user lokal.
 * Tetap membersihkan lokal walau panggilan server gagal, agar UI tidak nyangkut.
 */
export async function logout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {
    // abaikan: cookie mungkin sudah hilang; yang penting state lokal bersih.
  } finally {
    clearUser();
  }
}

/** Redirect tujuan setelah login berdasarkan role. */
export function homeForRole(role) {
  switch (role) {
    case 'admin':
      return '/lab.html'; // sementara sampai dashboard admin (10E) ada
    default:
      return '/';
  }
}
