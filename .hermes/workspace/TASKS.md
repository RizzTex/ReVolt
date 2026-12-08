# TASKS.md — ReVolt Orkestrasi

## Riwayat
Tahap 6–9: lihat commit `d55b575`..`d083e34` dan `LAPORAN_TAHAP9.md`.
Catatan: klaim kepatuhan struktur data di laporan tahap 9 dibatalkan oleh pemeriksaan manual 2026-12-05; sub-tahap 10.S memperbaikinya.

## Sub-tahap 10.S — Struktur data tanpa Array/Map/Set sebagai penyimpanan inti
Branch: `tahap-10s`

### Baseline (wajib)
`npm test`: tests 376, suites 69, pass 376, fail 0, cancelled 0, skipped 0, todo 0.

### Rencana
- [x] coup: inventaris pemakai API/internal Tree, Graph, utils/graph (read-only).
- [x] jax: tulis ulang tree.js dan graph.js dengan linked list buatan sendiri + run-id.
- [x] jax: recursion.js tanpa Set default; pickups.js memakai graph.shortestPath; hapus utils/graph.js.
- [x] jax: perbarui akses internal lama di src/ dan test/.
- [x] jax: tambah test/policy-structures.test.js + kasus Tree/Graph wajib.
- [x] jax: jalankan npm test sampai fail 0/cancelled 0.
- [x] luna: verifikasi independen DoD, grep, diff, dan bukti mentah.
- [x] andy: laporkan sesuai SPEC §13 lalu berhenti.

### Batas keras
- Hanya 10.S; tanpa frontend/fitur lain.
- Jangan timpa modifikasi preexisting `src/services/impact.js`; jangan commit `SPEC/spec_tahap10_ui.md`.
- Tidak commit/push.

### Status
SELESAI — QA luna PASS. npm test 440 pass / 0 fail / 0 cancelled. Grep pola terlarang kosong. Tidak commit/push. Laporan akhir sesuai SPEC §13 disampaikan ke manusia; menunggu persetujuan tahap berikutnya.

## Sub-tahap 10.0 — Prasyarat dan Fondasi
Branch: `tahap-10-0`

### Baseline (wajib)
- `npm test`: tests 440, pass 440, fail 0, cancelled 0.
- `node --check db/seed.js`: exit 0, output kosong (SyntaxError lama sudah tidak ada).
- `public/`: hanya `.gitkeep` dan `lab.html`; `Docs/API.md` belum ada.
- `src/server.js`: redirect `/` → `/lab.html` sudah dihapus orkestrator; `express.static` melayani `public/index.html`.

### Rencana
- [ ] coup: Docs/API.md endpoint nyata + contoh curl asli; tandai endpoint PRD yang belum ada.
- [ ] jax: public/js/api.js, auth.js, nav.js, login.html, register.html, index.html.
- [ ] luna: audit seed, grep struktur data, draft PROGRESS.md; QA independen.
- [ ] andy: npm test, verifikasi browser 4 akun, PROGRESS.md, laporan SPEC §13 lalu berhenti.

### DoD
- npm test fail 0, cancelled 0.
- Docs/API.md ada dan sesuai endpoint nyata.
- Login/logout bekerja dari browser untuk admin, petugas, driver, pengguna.
- `/` tidak lagi dialihkan ke `/lab.html`.
- Temuan Map/Set/Array dilaporkan.
- PROGRESS.md: tahap 9 "belum selesai"; baris 10.0–10G ditambahkan.

### Batas keras
- Tidak ada endpoint karangan, dependensi baru, atau 3D.
- Tidak commit/push.

### Status
SELESAI — 10.0 ditutup; fondasi frontend, API.md, login 4 role, dan `/` tanpa redirect sudah diverifikasi.

## Sub-tahap 10A — Halaman publik marketplace
Branch: `tahap-10-0`

### DoD
- [x] Beranda `/`: data seed 7 barang, pencarian, kategori, filter kondisi/harga, urut terbaru/harga.
- [x] Detail `/detail.html?id=`: galeri, harga, deskripsi, hasil cek, sisa hari, Beli tanpa login → `/login.html?next=...`.
- [x] Part `/parts.html`: 3 komponen publik, pencarian dan filter harga.
- [x] Loading/kosong/error jelas; tanpa `undefined`/`null`/`[object Object]`/`NaN`; tanpa JS error.
- [x] Responsif 390 px dan desktop; screenshot `.scratch/10a-{index,detail,parts}-{390,1280}.png`.
- [x] `npm test`: 466 tests, 466 pass, 0 fail, 0 cancelled.
- [x] QA part PASS; verifikasi 10A orkestrator + QA.

### Status
SELESAI — DoD 10A terpenuhi. Belum commit/push.

## Sub-tahap 10B — Halaman Pengguna
Branch: `tahap-10-0`

### Rencana
- [x] coup: riset endpoint/gaps 10B.
- [x] jax: endpoint pengguna (pickups, cancel, undo, notifikasi, dashboard, kategori/nodes) + halaman `public/pengguna/` + nav + test.
- [x] luna: QA independen DoD, auth/ownership, browser, mobile, bukti mentah.
- [x] andy: `npm test`, PROGRESS.md, laporan SPEC §13 lalu berhenti.

### DoD
- [x] Upload dari browser sampai tampil di Barang saya dengan timeline.
- [x] Peringatan B3 muncul untuk kategori B3.
- [x] Undo bekerja.
- [x] Halaman bebas `undefined`/`null`/`[object Object]`/`NaN`; responsif 390 px.
- [x] `npm test` fail 0/cancelled 0.

### Batas keras
- Tanpa dependensi baru, framework, 3D, atau endpoint di luar kebutuhan 10B.
- Tidak commit/push.

### Status
SELESAI — QA PASS (luna). `npm test`: tests 506, pass 506, fail 0, cancelled 0. Undo diperbaiki sesuai SPEC §6.5 (409 setelah diproses; armada dibebaskan). Laporan SPEC §13 disampaikan ke manusia; menunggu persetujuan 10C.
## Sub-tahap 10C — Peta dan pelacakan armada
Branch: `tahap-10-0`

### DoD
- [x] Permintaan jemput sebagai pengguna, assign armada (admin/auto), armada bergerak di tiga halaman sesuai hak.
- [x] Pengguna hanya melihat armada yang menjemput barangnya.
- [x] Bukti API posisi dua kali berselang 3 detik + screenshot sebelum/sesudah.
- [x] `npm test` fail 0/cancelled 0; QA independen PASS.

### Batas keras
- Tanpa dependensi baru/3D; polling 3 detik; tidak commit/push.

### Status
SELESAI — QA PASS (luna). `npm test`: tests 527, pass 527, fail 0, cancelled 0. Blocker race peta driver diperbaiki (clear marker/rute + guard stale fetch) dan diverifikasi ulang. Laporan SPEC §13 disampaikan; menunggu persetujuan 10D.

## BATCH DISETUJUI — Tahap 10D (izin manusia 2026-12-08)
Branch: `tahap-10-0`
Baseline: `tests 536`, `pass 536`, `fail 0`, `cancelled 0`.

Urutan wajib: `10D-1` → `bash scripts/gate.sh` → `git commit -m "10D-1"` → … → `10D-4`.
Setelah tiap sub-tahap jalankan `bash scripts/gate.sh`; gagal/kondisi berhenti → tulis `.scratch/BLOCKED.md` dan berhenti.

### 10D-1 — Posko: konfirmasi, antrean cek, form cek (+foto tambahan)
- [x] Endpoint terverifikasi sebelum pakai: GET `/api/petugas/barang?status=...` (DITERIMA_POSKO/ANTRE_PENGECEKAN).
- [x] `receiveAtPosko` menerima `antar_sendiri` status `DIAJUKAN`/`DIANTAR_SENDIRI`; transisi `DITERIMA_POSKO`; notifikasi + activity_log + history.
- [x] `test/tahap3.test.js:222-235` boleh diperbarui (persetujuan manusia poin 1) agar menguji penolakan status salah yang sah (mis. TAYANG_JUAL), tetap satu test bermakna.
- [x] `POST /api/petugas/inspeksi` menerima multipart `foto` tambahan (multer) dan/atau array path JSON; simpan ke `inspections.foto_tambahan`.
- [x] Halaman `public/petugas/konfirmasi.html`, `pengecekan.html`, `form-cek.html`: loading/kosong/galat, mobile 390 px, tanpa teks `undefined`.

### 10D-2 — Posko: service + bongkar komponen
- [x] Halaman `public/petugas/service.html` dan `bongkar.html` (tambah/ubah/hapus/cari).
- [x] `DELETE /api/components/:id` role `['petugas','admin']`.
- [x] Pencarian komponen di frontend; jangan ubah kontrak `GET /api/items/:id/components`.

### 10D-3 — Posko: simulator scan + lot logam
- [x] Halaman `public/petugas/scan-simulator.html` dan `lot.html`.
- [x] Endpoint baca `GET /api/petugas/scans` dan `GET /api/lots`.
- [x] Tidak ada API key IoT di `public/`; respons tidak memuat `api_key_hash`.

### 10D-4 — Driver: tugas, titik singgah, status
- [x] Halaman `public/driver/tugas.html`, `titik-singgah.html`, `status.html`.
- [x] `POST /api/driver/route-stops`, `DELETE /api/driver/route-stops/:id`.
- [x] Hanya driver pemilik armada; perubahan DB + `SinglyLinkedList` dalam satu transaksi; tanpa ubah skema.
- [x] Unit test route-stops: normal, kosong, satu elemen, elemen terakhir, role salah.

### Penutup
- [x] Update `public/js/nav.js` (petugas + driver) dan `Docs/API.md`.
- [x] Bukti mentah: npm test, git status, git diff --stat, curl, screenshot 1280 & 390 di `.scratch/`.
- [x] Laporan SPEC §13 lalu berhenti (jangan tambah sub-tahap).

### Status batch
SELESAI — batch dieksekusi berurutan. Gate: 538/538, 540/540, 544/544, 544/544, final 544/544. Commit: 5bb578f (10D-1), 06cee70 (10D-2), a81c406 (10D-3), 038a1cc (10D-4), 7eae222 (nav/API). Bukti: `.scratch/qa-10d-summary.json`, `.scratch/screens-10d-auth/` (22 screenshot 1280/390), `.scratch/gate-10D-*.log`. Runtime route-stops dan semua halaman HTTP 200; tidak ada `api_key_hash` di public/endpoint. Menunggu persetujuan tahap berikutnya.
