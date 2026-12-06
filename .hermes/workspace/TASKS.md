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
IN PROGRESS — fondasi frontend, API.md, dan audit berjalan paralel.