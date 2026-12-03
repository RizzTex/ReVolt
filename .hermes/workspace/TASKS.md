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

- [x] **T1 (Dev — `jax`)**: Implement Sales Service (`src/services/sales.js`) + Routes di `src/server.js`
  - `POST /api/orders` — buat pesanan (validasi barang `TAYANG_JUAL`, tolak pesanan ganda, set `MENUNGGU_BAYAR` + batas bayar 2 hari)
  - `GET /api/orders/my` — list pesanan user login
  - `POST /api/orders/:id/confirm` (admin) — konfirmasi bayar → `TERJUAL` → antre pickup
  - `POST /api/orders/:id/handover` (admin) — catat serah terima → `SELESAI`
  - `GET /api/showcase` & `/api/showcase/:id` — publik lihat barang `TAYANG_JUAL`
  - Pesanan Queue (FIFO) per item via `memory.getQueueOrders(key)` (Queue class)
  - Test: `test/tahap5.test.js` — 3.1-3.5, 4.1, 5.1, 7.1 lolos

- [x] **T2 (Dev — `jax`)**: Scheduler 15 hari (`src/services/scheduler.js`)
  - `checkExpiredListings(db, memory)` — barang `TAYANG_JUAL` dengan `created_at` ≥ 15 hari → `SIAP_DONASI` (dalam `db.transaction`)
  - `startScheduler(db, memory, intervalMs=3600000)` — dipanggil di `startServer()`
  - Notifikasi Admin: `activity_log` aksi `ITEM_EXPIRED_LISTING` (data_sebelum/data_sesudah JSON) + push ke stack admin via `memory.pushStack`
  - Test: `test/tahap5.test.js` — `9.1 Scheduler expires listings older than 15 days and logs change` lolos

- [x] **T3 (Dev — `jax`)**: Donasi Service — extract dari `sales.js` ke `src/services/donation.js` + Routes `src/server.js`
  - `GET /api/admin/donation/candidates` — barang `SIAP_DONASI` (admin)
  - `GET /api/admin/donation/route/:itemId` — route Dijkstra P1→M1/M2 (simpan `route_stops`)
  - `POST /api/admin/donation` — admin pilih mitra, status `DIDONASIKAN` → pickup dijadwalkan + `autoAssign`
  - Gunakan graph SPEC 8.1 (P1-R5-M1 = 12.5km, P1-R5-M2 = 13.0km)
  - Test: tambah di `test/tahap5.test.js` skenario donasi P1→M1/M2 jarak benar
  - Status: `DonationService` (getCandidates/getRoute/donate) + 3 route terdaftar; test 6.1-6.3 lolos

- [x] **FIX-1 (Dev — `jax`)**: B3 ditolak `TAYANG_JUAL` (409) — `src/services/items.js:makeDecision()` cek `item.is_b3` / `trees_kategori.is_b3` sebelum ubah status; route keputusan meneruskan `e.statusCode`. Test `10.1`.
- [x] **FIX-2 (Dev — `jax`)**: Undo setelah diproses → 409 — `undoAction()` baca status item dulu; blok `TERJUAL/DIPESAN/SIAP_DONASI/DIDONASIKAN/SELESAI`; `peekStack` + pop hanya setelah validasi (hapus `stack.items.unshift`). Test `11.1`.
- [x] **FIX-3 (Dev — `jax`)**: Batas bayar ISO — `runScheduledJobs()` pakai `strftime('%s', batas_bayar) < strftime('%s','now')`. Test `7.2` (deadline ISO Z, expired hari sama).
- [x] **FIX-4 (Dev — `jax`)**: Seed R5–M2 balik ke 7.0 (SPEC 8.1); `seedEdges()` jadi upsert agar DB lama ikut terkoreksi; test P1→M2 = 13.0 (jalur tidak di-assert: seri P1–R5–M2 vs P1–R6–M2).
- [x] **FIX-5 (Dev — `jax`)**: Satu scheduler — `SalesService.runScheduledJobs()` jadi satu-satunya jalur 15 hari + `memory.pushStack(admin, ITEM_EXPIRED_LISTING)`; `startScheduler(db,memory)` dihapus dari `src/server.js`. Test `12.1`.

## Verifikasi
- `npm test` → **336 pass, 0 fail** (21 test Tahap 5, termasuk 4 test SPEC §11 baru: B3 409, undo 409, expiry ISO, notifikasi admin)
- `npm run seed` idempoten; `edges` R5–M2 = 7.0 di DB live

- [ ] **T4 (QA — `luna`)**: `npm test` hijau, verifikasi skenario Tahap 5 SPEC bagian 11

## Current State
- Tahap 4: **DONE** (26/26 test PASS)
- Branch: `tahap-4` (ready for `tahap-5` branch)
- Files modified in Tahap 4: `test/tahap4.test.js`, `src/memory.js`, `db/schema.sql`, `src/services/pickups.js`, `src/server.js`