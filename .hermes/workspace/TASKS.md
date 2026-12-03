# TASKS.md — ReVolt Tahap 5: Halaman Penjualan, Pesanan (Queue), Aturan 15 Hari, Donasi

## Dependency Graph
```
[T1: Dev — Sales Service & Route (POST /api/penjualan, GET /api/penjualan, Pesanan Queue)]
         │
         ├──▶ [T2: Dev — 15-hari Scheduler (SIAP_DONASI cron + notifikasi Admin)]
         │
         ▼
[T3: Dev — Donasi Service & Route (POST /api/donasi, route Dijkstra P1→M1/M2)]
         │
         ▼
[T4: QA — Verifikasi Build & Test (npm test, skenario Tahap 5 SPEC bagian 11)]
```

## Task Breakdown

- [ ] **T1 (Dev — `jax`)**: Implement Sales Service (`src/services/sales.js`) + Route (`src/routes/sales.js`)
  - `POST /api/penjualan` — buat pesanan (validasi barang `TAYANG_JUAL`, tolak pesanan ganda, set `DIPESAN` + batas bayar 2 hari)
  - `GET /api/penjualan` — list pesanan per role (pengguna: miliknya; admin: semua)
  - Pesanan Queue (FIFO): `POST /api/penjualan/:id/bayar` → `TERJUAL` → antre pickup; timeout 2 hari → dequeue, next maju
  - Integrasi `memory.queueOrder` (Queue) untuk antrean pesanan per barang

- [x] **T2 (Dev — `jax`)**: Scheduler 15 hari (`src/services/scheduler.js`)
  - `checkExpiredListings(db, memory)` — barang `TAYANG_JUAL` dengan `created_at` ≥ 15 hari → `SIAP_DONASI` (dalam `db.transaction`)
  - `startScheduler(db, memory, intervalMs=3600000)` — dipanggil di `startServer()`
  - Notifikasi Admin: `activity_log` aksi `ITEM_EXPIRED_LISTING` (data_sebelum/data_sesudah JSON) + push ke stack admin via `memory.pushStack`
  - Test: `test/tahap5.test.js` — `9.1 Scheduler expires listings older than 15 days and logs change`
  - Item B3 tidak boleh jadi `TAYANG_JUAL` (sudah di validation)

- [ ] **T3 (Dev — `jax`)**: Donasi Service (`src/services/donation.js`) + Route (`src/routes/donation.js`)
  - `POST /api/donasi` — user donasi barang (pilih mitra M1/M2), status `DIDONASIKAN` → pickup dijadwalkan
  - Route Dijkstra P1→M1/M2 (pakai graph SPEC 8.1), simpan `route_stops`
  - Integrasi `pickupsService.autoAssign` untuk armada donasi

- [ ] **T4 (QA — `luna`)**: `npm test` hijau, verifikasi skenario Tahap 5:
  - Pesanan ganda ditolak (409)
  - Batas bayar 2 hari dequeue otomatis
  - Barang 15 hari → `SIAP_DONASI` + notif admin
  - Donasi P1→M1 = 12.5km (P1-R5-M1), P1→M2 = 11.0km (P1-R5-M2 per graph)

## Current State
- Tahap 4: **DONE** (26/26 test PASS)
- Branch: `tahap-4` (ready for `tahap-5` branch)
- Files modified in Tahap 4: `test/tahap4.test.js`, `src/memory.js`, `db/schema.sql`, `src/services/pickups.js`, `src/server.js`