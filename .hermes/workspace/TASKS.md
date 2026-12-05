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