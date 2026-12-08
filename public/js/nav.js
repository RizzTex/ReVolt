// nav.js — render navigasi sesuai role & halaman yang benar-benar ada.
//
// Aturan (SPEC 10.0):
//  - Publik: Beranda (/), Part (/parts.html), Login (/login.html), Register (/register.html).
//  - Role pengguna, petugas, driver: belum ada halaman khusus di 10.0.
//    Tampilkan label "Segera hadir" tanpa link untuk menu yang belum ada.
//  - Admin: Lab (/lab.html) tersedia.
//  - Jangan buat tautan mati. Hanya halaman yang sudah dibuat yang mendapat link.
//  - SPEC 10B: Tambah halaman pengguna (dashboard, upload, barang-saya, jemput, pesanan, notifikasi).
//
// Struktur menu yang ditampilkan (desktop/mobile):
//  1) Publik selalu lihat: Beranda, Part, Login, Daftar.
//  2) Setelah login: menu login/daftar diganti profil + logout + menu per role.
//  3) Sub-menu per role hanya berisi halaman yang benar-benar ada.

import { currentUser, currentRole } from './auth.js';

/** Konfigurasi halaman yang SUDAH ADA di 10.0. */
const AVAILABLE_PAGES = {
  public: [
    { href: '/', label: 'Beranda', id: 'nav-home' },
    { href: '/parts.html', label: 'Part', id: 'nav-parts' },
  ],
  // 10E: halaman admin lengkap. 10F: lab struktur data.
  admin: [
    { href: '/admin/keputusan.html', label: 'Keputusan', id: 'nav-admin-keputusan' },
    { href: '/admin/tayangan.html', label: 'Tayangan & Part', id: 'nav-admin-tayangan' },
    { href: '/admin/pesanan.html', label: 'Pesanan', id: 'nav-admin-pesanan' },
    { href: '/admin/donasi.html', label: 'Donasi', id: 'nav-admin-donasi' },
    { href: '/admin/master.html', label: 'Master Data', id: 'nav-admin-master' },
    { href: '/admin/armada.html', label: 'Armada & Peta', id: 'nav-admin-armada' },
    { href: '/admin/pengguna.html', label: 'Pengguna', id: 'nav-admin-pengguna' },
    { href: '/admin/dampak.html', label: 'Dashboard Dampak', id: 'nav-admin-dampak' },
    { href: '/lab.html', label: 'Lab Struktur Data', id: 'nav-lab' },
  ],
  // Role lain: menu kosong di 10.0; tampilkan "Segera hadir" sebagai placeholder.
  // 10D: halaman petugas posko.
  petugas: [
    { href: '/petugas/konfirmasi.html', label: 'Konfirmasi', id: 'nav-pt-konfirmasi' },
    { href: '/petugas/pengecekan.html', label: 'Pengecekan', id: 'nav-pt-pengecekan' },
    { href: '/petugas/form-cek.html', label: 'Form Cek', id: 'nav-pt-form-cek' },
    { href: '/petugas/service.html', label: 'Service', id: 'nav-pt-service' },
    { href: '/petugas/bongkar.html', label: 'Bongkar', id: 'nav-pt-bongkar' },
    { href: '/petugas/scan-simulator.html', label: 'Scan Logam', id: 'nav-pt-scan' },
    { href: '/petugas/lot.html', label: 'Lot Logam', id: 'nav-pt-lot' },
  ],
  // 10C-10D: halaman driver.
  driver: [
    { href: '/driver/peta.html', label: 'Peta Rute', id: 'nav-driver-peta' },
    { href: '/driver/tugas.html', label: 'Tugas', id: 'nav-driver-tugas' },
    { href: '/driver/titik-singgah.html', label: 'Titik Singgah', id: 'nav-driver-titik' },
    { href: '/driver/status.html', label: 'Status', id: 'nav-driver-status' },
  ],
  // 10B: halaman pengguna sudah tersedia. 10C: tambah lacak armada.
  pengguna: [
    { href: '/pengguna/dashboard.html', label: 'Dashboard', id: 'nav-pg-dashboard' },
    { href: '/pengguna/upload.html', label: 'Unggah Barang', id: 'nav-pg-upload' },
    { href: '/pengguna/barang-saya.html', label: 'Barang Saya', id: 'nav-pg-barang' },
    { href: '/pengguna/jemput.html', label: 'Jemput', id: 'nav-pg-jemput' },
    { href: '/pengguna/lacak.html', label: 'Lacak Armada', id: 'nav-pg-lacak' },
    { href: '/pengguna/pesanan.html', label: 'Pesanan Saya', id: 'nav-pg-pesanan' },
    { href: '/pengguna/notifikasi.html', label: 'Notifikasi', id: 'nav-pg-notif' },
  ],
};

/** Label untuk menu yang belum tersedia. */
const COMING_SOON = 'Segera hadir';

/** Mount navigasi ke elemen <nav id="site-nav"> atau buat baru bila belum ada. */
export function renderNav() {
  const user = currentUser();
  const role = currentRole();
  const isLoggedIn = !!user;

  let nav = document.getElementById('site-nav');
  if (!nav) {
    nav = document.createElement('nav');
    nav.id = 'site-nav';
    nav.setAttribute('aria-label', 'Navigasi utama');
    // Sisipkan di awal body jika belum ada placeholder.
    document.body.prepend(nav);
  }

  // Bangun HTML.
  const parts = [];

  // --- Bagian kiri: brand + link publik ---
  parts.push(`
    <div class="nav-left flex items-center gap-4">
      <a href="/" class="nav-brand font-semibold text-lg text-gray-900 hover:text-green-700 transition-colors" aria-label="ReVolt Beranda">
        ReVolt
      </a>
      <div class="nav-public hidden md:flex items-center gap-1">
        ${AVAILABLE_PAGES.public.map(p => p.href ? navLink(p.href, p.label, p.id) : navPlaceholder(p.label, p.id)).join('')}
      </div>
    </div>
  `);

  // --- Bagian kanan: aksi user / login ---
  if (isLoggedIn) {
    parts.push(buildLoggedInNav(user, role));
  } else {
    parts.push(buildLoggedOutNav());
  }

  nav.innerHTML = `
    <div class="nav-wrap flex items-center justify-between px-4 py-3 bg-white border-b border-gray-200 sticky top-0 z-40">
      ${parts.join('')}
    </div>
    ${buildMobileDrawer()}
  `;

  // Pasang listener logout & mobile toggle setelah DOM siap.
  bindNavEvents();
}

/** Nav link biasa (desktop). */
function navLink(href, label, id) {
  return `<a href="${href}" id="${id}" class="nav-link px-3 py-2 text-sm text-gray-700 hover:text-green-700 hover:bg-green-50 rounded-lg transition-colors" aria-current="${window.location.pathname === href ? 'page' : 'false'}">${label}</a>`;
}

/** Nav item yang disabled/placeholder (tanpa link). */
function navPlaceholder(label, id) {
  return `<span id="${id}" class="nav-placeholder px-3 py-2 text-sm text-gray-400 cursor-default" aria-disabled="true">${label} (${COMING_SOON})</span>`;
}

/** Dropdown item untuk menu user (mobile & desktop). */
function dropdownItem(href, label, id) {
  if (!href) {
    return `<span id="${id}" class="dropdown-placeholder px-4 py-2 text-sm text-gray-400 cursor-default">${label} (${COMING_SOON})</span>`;
  }
  return `<a href="${href}" id="${id}" class="dropdown-link block px-4 py-2 text-sm text-gray-700 hover:bg-green-50 hover:text-green-700">${label}</a>`;
}

/** Navigasi untuk user yang sudah login. */
function buildLoggedInNav(user, role) {
  const userLabel = user.name || user.email || 'Pengguna';
  const roleLabel = roleDisplay(role, user.sub_tugas);
  const avatarInitial = (user.name || user.email || 'U').charAt(0).toUpperCase();

  // Menu per role (hanya halaman yang ada).
  const rolePages = AVAILABLE_PAGES[role] || [];
  const hasRolePages = rolePages.length > 0;

  return `
    <div class="nav-right flex items-center gap-3">
      <!-- Tombol hamburger mobile -->
      <button id="nav-mobile-toggle" type="button" class="md:hidden p-2 rounded-lg text-gray-600 hover:bg-gray-100" aria-label="Buka menu" aria-expanded="false" aria-controls="nav-mobile-drawer">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>

      <!-- Dropdown user (desktop) -->
      <div class="hidden md:block" id="user-menu">
        <button id="user-menu-btn" type="button" class="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-50 hover:bg-green-50 transition-colors" aria-haspopup="true" aria-expanded="false" aria-controls="user-dropdown">
          <span class="avatar w-8 h-8 rounded-full bg-green-100 text-green-700 flex items-center justify-center text-sm font-medium">${avatarInitial}</span>
          <span class="text-sm font-medium text-gray-900">${escapeHtml(userLabel)}</span>
          <span class="text-xs text-gray-500 px-2 py-0.5 rounded-full bg-gray-100">${roleLabel}</span>
          <svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
        </button>
        <div id="user-dropdown" class="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-lg border border-gray-200 py-1 hidden" role="menu">
          <div class="px-4 py-2 border-b border-gray-100">
            <p class="text-xs text-gray-500">Login sebagai</p>
            <p class="text-sm font-medium text-gray-900">${escapeHtml(userLabel)}</p>
            <p class="text-xs text-gray-500">${roleLabel}</p>
          </div>
          ${rolePages.map(p => dropdownItem(p.href, p.label, p.id)).join('')}
          ${!hasRolePages ? dropdownItem(null, 'Dashboard ' + roleLabel, 'nav-dashboard-placeholder') : ''}
          <div class="border-t border-gray-100"></div>
          <button id="nav-logout" type="button" class="dropdown-link block w-full text-left text-red-600 hover:bg-red-50" role="menuitem">Logout</button>
        </div>
      </div>

      <!-- Mobile: avatar + nama (tanpa dropdown, pakai drawer) -->
      <div class="md:hidden flex items-center gap-2">
        <span class="avatar w-8 h-8 rounded-full bg-green-100 text-green-700 flex items-center justify-center text-sm font-medium">${avatarInitial}</span>
        <div class="hidden sm:block">
          <p class="text-sm font-medium text-gray-900">${escapeHtml(userLabel)}</p>
          <p class="text-xs text-gray-500">${roleLabel}</p>
        </div>
      </div>
    </div>
  `;
}

/** Navigasi untuk user yang belum login. */
function buildLoggedOutNav() {
  return `
    <div class="nav-right flex items-center gap-2">
      <!-- Tombol hamburger mobile -->
      <button id="nav-mobile-toggle" type="button" class="md:hidden p-2 rounded-lg text-gray-600 hover:bg-gray-100" aria-label="Buka menu" aria-expanded="false" aria-controls="nav-mobile-drawer">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>
      <a href="/login.html" id="nav-login" class="px-4 py-2 text-sm font-medium text-gray-700 hover:text-green-700 transition-colors">Login</a>
      <a href="/register.html" id="nav-register" class="px-4 py-2 text-sm font-medium text-white bg-green-600 hover:bg-green-700 rounded-lg transition-colors">Daftar</a>
    </div>
  `;
}

/** Drawer mobile (slide-in dari kanan). */
function buildMobileDrawer() {
  const user = currentUser();
  const role = currentRole();
  const isLoggedIn = !!user;
  const rolePages = isLoggedIn ? (AVAILABLE_PAGES[role] || []) : [];

  const publicLinks = AVAILABLE_PAGES.public.map(p => p.href
    ? `<a href="${p.href}" class="mobile-nav-link block px-4 py-3 text-base font-medium text-gray-700 hover:bg-green-50 hover:text-green-700 border-b border-gray-100" aria-current="${window.location.pathname === p.href ? 'page' : 'false'}">${p.label}</a>`
    : `<span class="block px-4 py-3 text-base text-gray-400 border-b border-gray-100">${p.label} (${COMING_SOON})</span>`
  ).join('');

  const roleLinks = rolePages.map(p => p.href
    ? `<a href="${p.href}" class="mobile-nav-link block px-4 py-3 text-base font-medium text-gray-700 hover:bg-green-50 hover:text-green-700 border-b border-gray-100" aria-current="${window.location.pathname === p.href ? 'page' : 'false'}">${p.label}</a>`
    : `<span class="block px-4 py-3 text-base text-gray-400 border-b border-gray-100">${p.label} (${COMING_SOON})</span>`
  ).join('');

  const rolePlaceholder = roleLinks.length === 0 && isLoggedIn
    ? `<span class="block px-4 py-3 text-base text-gray-400 border-b border-gray-100">Dashboard ${roleDisplay(role, user.sub_tugas)} (${COMING_SOON})</span>`
    : '';

  return `
    <div id="nav-mobile-drawer" class="fixed inset-0 z-50 hidden" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div class="absolute inset-0 bg-black/50" id="drawer-backdrop"></div>
      <div class="absolute right-0 top-0 h-full w-full max-w-sm bg-white shadow-xl flex flex-col" id="drawer-panel">
        <div class="flex items-center justify-between px-4 py-4 border-b border-gray-200">
          <h2 id="drawer-title" class="text-lg font-semibold text-gray-900">Menu</h2>
          <button id="drawer-close" type="button" class="p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100" aria-label="Tutup menu">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>

        <nav class="flex-1 overflow-y-auto px-2 py-4 space-y-1">
          ${isLoggedIn ? `
            <div class="px-4 py-3 bg-green-50 rounded-lg">
              <p class="text-xs text-gray-500">Login sebagai</p>
              <p class="font-medium text-gray-900">${escapeHtml(user.name || user.email)}</p>
              <p class="text-xs text-gray-500">${roleDisplay(role, user.sub_tugas)}</p>
            </div>
            ${publicLinks}
            ${roleLinks}
            ${rolePlaceholder}
            <div class="pt-2 border-t border-gray-100"></div>
            <button id="mobile-logout" type="button" class="w-full text-left px-4 py-3 text-base font-medium text-red-600 hover:bg-red-50 rounded-lg">Logout</button>
          ` : `
            ${publicLinks}
            <div class="pt-2 border-t border-gray-100"></div>
            <a href="/login.html" class="mobile-nav-link block px-4 py-3 text-base font-medium text-gray-700 hover:bg-green-50 hover:text-green-700">Login</a>
            <a href="/register.html" class="mobile-nav-link block px-4 py-3 text-base font-medium text-white bg-green-600 hover:bg-green-700 text-center rounded-lg mx-4 mt-2">Daftar</a>
          `}
        </nav>
      </div>
    </div>
  `;
}

/** Pasang event listener untuk logout, dropdown, mobile drawer. */
function bindNavEvents() {
  // Logout (desktop + mobile)
  const logoutBtn = document.getElementById('nav-logout');
  const mobileLogoutBtn = document.getElementById('mobile-logout');
  const doLogout = async () => {
    const { logout } = await import('./auth.js');
    await logout();
    window.location.href = '/';
  };
  if (logoutBtn) logoutBtn.addEventListener('click', doLogout);
  if (mobileLogoutBtn) mobileLogoutBtn.addEventListener('click', doLogout);

  // Dropdown user (desktop)
  const userMenuBtn = document.getElementById('user-menu-btn');
  const userDropdown = document.getElementById('user-dropdown');
  if (userMenuBtn && userDropdown) {
    userMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = userDropdown.classList.toggle('hidden');
      userMenuBtn.setAttribute('aria-expanded', String(!open));
    });
    document.addEventListener('click', () => {
      if (!userDropdown.classList.contains('hidden')) {
        userDropdown.classList.add('hidden');
        userMenuBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // Mobile drawer
  const mobileToggle = document.getElementById('nav-mobile-toggle');
  const drawer = document.getElementById('nav-mobile-drawer');
  const drawerClose = document.getElementById('drawer-close');
  const drawerBackdrop = document.getElementById('drawer-backdrop');
  const openDrawer = () => {
    drawer.classList.remove('hidden');
    mobileToggle.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  };
  const closeDrawer = () => {
    drawer.classList.add('hidden');
    mobileToggle.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  };
  if (mobileToggle && drawer) {
    mobileToggle.addEventListener('click', openDrawer);
    drawerClose?.addEventListener('click', closeDrawer);
    drawerBackdrop?.addEventListener('click', closeDrawer);
    // Tutup drawer saat klik link di dalamnya
    drawer.querySelectorAll('a').forEach(a => a.addEventListener('click', closeDrawer));
  }
}

/** Tampilan nama role (Bahasa Indonesia). sub_tugas for petugas posko/armada. */
function roleDisplay(role, sub_tugas) {
  switch (role) {
    case 'pengguna': return 'Pengguna';
    case 'petugas': return sub_tugas === 'armada' ? 'Petugas Armada' : 'Petugas Posko';
    case 'driver': return 'Driver';
    case 'admin': return 'Admin';
    default: return role || 'Tamu';
  }
}

/** Escape HTML sederhana untuk mencegah XSS pada nama user. */
function escapeHtml(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Auto-render bila dipasang di halaman yang sudah memuat auth.js.
if (typeof document !== 'undefined' && document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    // renderNav() dipanggil manual di tiap halaman HTML via <script type="module">.
  });
}
