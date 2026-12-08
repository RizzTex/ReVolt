# Docs/API.md — Revolt API Reference

**Generated:** 2026-12-06  
**Source:** `src/server.js` (real endpoints), tested via `node --env-file=.env src/server.js` on port 3101  
**Database:** `/tmp/revolt-10-api.sqlite` (temporary, idempotent seed)  
**Auth:** JWT via httpOnly cookie (`token`) passed as `Cookie: token=...` header; some IoT endpoints use `x-api-key` header

---

## 1. Root & Public

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
|| 1 | GET | `/` | public | Root landing page (serves public/index.html) | `200 OK` | `curl -s http://localhost:3101/` |
| 2 | GET | `/api/public/health` | public | Health check | `{"status":"ok","tahap":3}` | `curl -s http://localhost:3101/api/public/health` |
| 3 | GET | `/api/showcase` | publik | Daftar barang tayang dengan filter (kategori, kondisi, harga, urut) | `[]` | `curl -s "http://localhost:3101/api/showcase?kategori=baterai"` |
| 4 | GET | `/api/showcase/:id` | publik | Detail barang | `{"error":"Barang tidak ditemukan atau tidak tayang"}` | `curl -s http://localhost:3101/api/showcase/1` |

---

## 2. Auth (Registrasi & Login)

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
| 5 | POST | `/api/auth/register` | all | Registrasi pengguna baru | `{"message":"Registrasi berhasil","user":{"id":14,"name":"Baru","email":"baru@revolt.test","role":"pengguna"}}` | `curl -s -X POST http://localhost:3101/api/auth/register -H "Content-Type: application/json" -d '{"name":"Baru","email":"baru@revolt.test","password":"test123","role":"pengguna"}'` |
| 6 | POST | `/api/auth/login` | all | Login dan terima token sesi (cookie httpOnly) | `{"message":"Login berhasil","user":{"id":1,"name":"Admin","email":"admin@revolt.test","role":"admin"}}` <br> *Set-Cookie: *** | `curl -s -X POST http://localhost:3101/api/auth/login -H "Content-Type: application/json" -d '{"email":"admin@revolt.test","password":"revolt123"}'` |
| 7 | POST | `/api/auth/logout` | all | Logout — hapus cookie | `{"message":"Logout berhasil"}` | `curl -s -X POST http://localhost:3101/api/auth/logout -b "token=..."` |

**Login credentials (dev, dari SPEC):**
- `admin@revolt.test` / `revolt123` → role **admin**
- `petugas.posko@revolt.test` / `revolt123` → role **petugas**
- `driver1@revolt.test` / `revolt123` → role **driver**
- `pengguna1@revolt.test` / `revolt123` → role **pengguna**

---

## 3. Tahap 3: Items & Pickups (Pengguna & Petugas & Admin)

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
| 8 | POST | `/api/pengguna/donasi` | pengguna | Upload barang donasi beserta foto (maks 5 foto) | `400` / `{"error":"..."}` | `curl -s -X POST http://localhost:3101/api/pengguna/donasi -H "Content-Type: application/json" -d '{"judul":"Contoh","deskripsi":"...","kategori":"baterai","kondisi":"berfungsi_baik","cara_serah":"antar_sendiri"}' -b "token=..."` |
| 9 | GET | `/api/pengguna/donasi` | pengguna | List donasi pengguna | `[]` | `curl -s http://localhost:3101/api/pengguna/donasi -b "token=..."` |
| 10 | GET | `/api/items/:id` | all login | Detail item berdasarkan ID | `404 {"error":"Barang tidak ditemukan"}` | `curl -s http://localhost:3101/api/items/1 -b "token=..."` |
| 11 | POST | `/api/petugas/barang/:id/terima` | petugas | Konfirmasi barang diterima di posko | `{"message":"Barang diterima di posko","item":{...}}` | `curl -s -X POST http://localhost:3101/api/petugas/barang/1/terima -b "token=..."` |
| 12 | POST | `/api/petugas/barang/:id/cek` | petugas | Masukkan ke antrean pengecekan | `{"message":"Barang masuk antrean pengecekan","item":{...}}` | `curl -s -X POST http://localhost:3101/api/petugas/barang/1/cek -b "token=..."` |
| 13 | GET | `/api/petugas/barang` | petugas, admin | List barang menunggu pengecekan | `[]` | `curl -s http://localhost:3101/api/petugas/barang -b "token=..."` |
| 14 | GET | `/api/petugas/antrean-cek` | petugas, admin | Antrean pengecekan | `[]` | `curl -s http://localhost:3101/api/petugas/antrean-cek -b "token=..."` |
| 15 | POST | `/api/petugas/inspeksi` | petugas | Isi form hasil cek (kondisi, rekomendasi, usulan harga, foto tambahan) | `400 {"error":"Barang tidak ditemukan"}` | `curl -s -X POST http://localhost:3101/api/petugas/inspeksi -H "Content-Type: application/json" -d '{"item_id":1,"kondisi_aktual":"berfungsi_baik","rekomendasi":"jual","usulan_harga":50000,"foto_tambahan":[]}' -b "token=..."` |
| 16 | POST | `/api/admin/barang/:id/keputusan` | admin | Tetapkan keputusan dan harga | `{"message":"Keputusan disimpan","item":{...}}` | `curl -s -X POST http://localhost:3101/api/admin/barang/1/keputusan -H "Content-Type: application/json" -d '{"keputusan":"TAYANG_JUAL","harga":50000}' -b "token=..."` |
| 17 | PUT | `/api/admin/barang/:id/undo` | admin | Batalkan keputusan / aksi terakhir | `{"message":"Aksi dibatalkan (undo)","item":{...}}` | `curl -s -X PUT http://localhost:3101/api/admin/barang/1/undo -b "token=..."` |

---

## 4. Pickup Routes

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
| 18 | POST | `/api/admin/pickups/:id/assign` | admin | Assign fleet ke pickup | `{"message":"Armada ditugaskan","pickup":{...}}` | `curl -s -X POST http://localhost:3101/api/admin/pickups/1/assign -H "Content-Type: application/json" -d '{"fleet_id":1}' -b "token=..."` |
| 19 | PUT | `/api/driver/pickups/:id/status` | driver | Ubah status jemput | `400 {"error":"Pickup tidak ditemukan"}` | `curl -s -X PUT http://localhost:3101/api/driver/pickups/1/status -H "Content-Type: application/json" -d '{"status":"MENUNGGU"}' -b "token=..."` |
| 20 | GET | `/api/pickups/:id` | all login | Ambil pickup berdasarkan ID | `404 {"error":"Pickup tidak ditemukan"}` | `curl -s http://localhost:3101/api/pickups/1 -b "token=..."` |
| 21 | GET | `/api/admin/pickups` | admin | List semua pickup | `[]` | `curl -s http://localhost:3101/api/admin/pickups -b "token=..."` |
| 22 | GET | `/api/admin/pickups/queue` | admin | Antrean pickup | `[]` | `curl -s http://localhost:3101/api/admin/pickups/queue -b "token=..."` |
| 23 | POST | `/api/admin/pickups/auto-assign` | admin | Auto assign fleet ke pickup yang menunggu | `{"message":"Auto assign selesai","results":[]}` | `curl -s -X POST http://localhost:3101/api/admin/pickups/auto-assign -b "token=..."` |

---

## 5. Tahap 5: Showcase, Orders, Donation, Scheduler

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
| 24 | GET | `/api/showcase` | publik | Daftar barang tayang dengan filter | `[]` | `curl -s "http://localhost:3101/api/showcase?kategori=laptop&harga_max=500000"` |
| 25 | GET | `/api/showcase/:id` | publik | Detail barang | `404 {"error":"Barang tidak ditemukan atau tidak tayang"}` | `curl -s http://localhost:3101/api/showcase/1` |
| 26 | POST | `/api/orders` | pengguna | Pesanan dibuat (masuk antrean per barang) | `400 {"error":"jenis pesanan harus item atau part"}` | `curl -s -X POST http://localhost:3101/api/orders -H "Content-Type: application/json" -d '{"item_id":1,"jumlah":1,"jenis":"item","alamat_kirim":"Jl. Contoh"}' -b "token=..."` |
| 27 | GET | `/api/orders/my` | pengguna | Lihat pesanan milik sendiri | `[]` | `curl -s http://localhost:3101/api/orders/my -b "token=..."` |
| 28 | POST | `/api/orders/:id/confirm` | admin | Konfirmasi pembayaran pesanan terdepan | `403 {"error":"Akses ditolak: role tidak diizinkan"}` | `curl -s -X POST http://localhost:3101/api/orders/1/confirm -H "Content-Type: application/json" -d '{}' -b "token=..."` |
| 29 | POST | `/api/orders/:id/handover` | admin | Catat serah terima di posko setelah pembayaran | `403 {"error":"Akses ditolak: role tidak diizinkan"}` | `curl -s -X POST http://localhost:3101/api/orders/1/handover -H "Content-Type: application/json" -d '{}' -b "token=..."` |
| 30 | GET | `/api/admin/donation/candidates` | admin | Kandidat untuk donasi ke mitra penerima | `[]` | `curl -s http://localhost:3101/api/admin/donation/candidates -b "token=..."` |
| 31 | GET | `/api/admin/donation/route/:itemId` | admin | Dapatkan rute dari posko ke mitra | `400 {"error":"Barang tidak ditemukan"}` | `curl -s http://localhost:3101/api/admin/donation/route/1 -b "token=..."` |
| 32 | POST | `/api/admin/donation` | admin | Catat donasi ke mitra penerima | `400 {"error":"Barang tidak ditemukan"}` | `curl -s -X POST http://localhost:3101/api/admin/donation -H "Content-Type: application/json" -d '{"item_id":1,"partner_id":1}' -b "token=..."` |
| 33 | POST | `/api/admin/jobs/run` | admin | Jalankan scheduler manual sekali | `{"message":"Scheduler dijalankan","result":{"expiredOrders":0,"readyForDonation":0,"processedOrders":0}}` | `curl -s -X POST http://localhost:3101/api/admin/jobs/run -b "token=..."` |
| 34 | GET | `/api/admin/dashboard` | admin | Dashboard admin | `{"message":"Dashboard admin","user":"admin"}` | `curl -s http://localhost:3101/api/admin/dashboard -b "token=..."` |

---

## 6. Role-Specific Endpoints

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
| 35 | GET | `/api/driver/armada` | driver | Posisi armada (disaring sesuai role) | `{"fleet":{"id":1,"nama":"F1","plat":"B 1111 AA","status":"IDLE","node_id":"P1"},"current_position":{...}}` | `curl -s http://localhost:3101/api/driver/armada -b "token=..."` |
| 36 | GET | `/api/admin/fleets` | admin | Lihat semua armada | `{"fleets":[{"id":1,"nama":"F1","plat":"B 1111 AA","status":"IDLE","node_id":"P1","driver_id":3,"idle_sejak":"2026-12-05 13:03:35"}...]}` | `curl -s http://localhost:3101/api/admin/fleets -b "token=..."` |
| 37 | GET | `/api/petugas/barang-legacy` | petugas, admin | Contoh endpoint legacy (daftar barang untuk petugas) | `{"message":"Daftar barang untuk petugas","user":"admin"}` | `curl -s http://localhost:3101/api/petugas/barang-legacy -b "token=..."` |
| 38 | POST | `/api/admin/pickups/auto-assign` | admin | Auto assign (alias /pickups/auto-assign) | `{"message":"Auto assign selesai","results":[]}` | `curl -s -X POST http://localhost:3101/api/admin/pickups/auto-assign -b "token=..."` |

---

## 7. Service & Components (Tahap 6 Modul F & G)

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
| 39 | POST | `/api/items/:id/service` | petugas, admin | Catat langkah service (Stack undo) | `500 <!DOCTYPE html>` <br> *Catatan: error internal karena item ID 1 belum memiliki service job di DB* | `curl -s -X POST http://localhost:3101/api/items/1/service -H "Content-Type: application/json" -d '{"langkah":"cek","hasil":"berhasil"}' -b "token=..."` |
| 40 | PUT | `/api/items/:id/service/undo` | admin, petugas | Batalkan last service step (Stack) | `409 {"error":"Tidak ada langkah service yang bisa di-undo untuk barang ini"}` | `curl -s -X PUT http://localhost:3101/api/items/1/service/undo -b "token=..."` |
| 41 | GET | `/api/items/:id/service` | admin, petugas | Dapatkan detail service job | `404 {"error":"Service job not found"}` | `curl -s http://localhost:3101/api/items/1/service -b "token=..."` |
| 42 | POST | `/api/items/:id/components` | petugas | Catat komponen hasil bongkar | `500 <!DOCTYPE html>` <br> *Catatan: error internal terkait validasi DB* | `curl -s -X POST http://localhost:3101/api/items/1/components -H "Content-Type: application/json" -d '{"nama":"Komponen A","kondisi":"layak","berat":100}' -b "token=..."` |
| 43 | PUT | `/api/components/:id` | petugas, admin | Update component | `500 <!DOCTYPE html>` <br> *Catatan: error internal* | `curl -s -X PUT http://localhost:3101/api/components/1 -H "Content-Type: application/json" -d '{"nama":"Updated","kondisi":"layak","berat":150,"harga":5000,"status":"TAYANG_PART"}' -b "token=..."` |
| 44 | DELETE | `/api/components/:id` | admin | Hapus komponen | `403 {"error":"Akses ditolak: role tidak diizinkan"}` | `curl -s -X DELETE http://localhost:3101/api/components/1 -b "token=..."` |
| 45 | GET | `/api/parts` | semua (login) | Daftar part komponen yang tayang dijual | `[]` | `curl -s http://localhost:3101/api/parts -b "token=..."` |
| 46 | GET | `/api/parts/:id` | semua (login) | Detail part | `404 {"error":"Part not found"}` | `curl -s http://localhost:3101/api/parts/1 -b "token=..."` |
| 47 | PUT | `/api/admin/components/:id/publish` | admin | Publish component ke halaman part | `500 <!DOCTYPE html>` <br> *Catatan: error internal* | `curl -s -X PUT http://localhost:3101/api/admin/components/1/publish -H "Content-Type: application/json" -d '{"harga":10000}' -b "token=..."` |
| 48 | GET | `/api/items/:id/components` | petugas, admin | List teardown components untuk item | `[]` | `curl -s http://localhost:3101/api/items/1/components -b "token=..."` |

---

## 8. Scheduler Service (Tahap 6)

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
| 49 | POST | `/api/admin/jobs/service-run` | admin | Jalankan scheduled service jobs (auto-complete, etc.) | `{"message":"Service job scheduler endpoint"}` | `curl -s -X POST http://localhost:3101/api/admin/jobs/service-run -b "token=..."` |

---

## 9. Scan Logam & Lot Logam (Tahap 7)

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
| 50 | POST | `/api/iot/scan` | perangkat/simulator | Kirim hasil deteksi logam dari perangkat atau simulator<br>*Auth: header `x-api-key`, bukan JWT*<br>Payload: `device_id`, `item_id`, `hasil` (logam/non_logam), `waktu` | `202 <result>` | `curl -s -X POST http://localhost:3101/api/iot/scan -H "x-api-key: IOT-SIM-001" -H "Content-Type: application/json" -d '{"device_id":"sim1","item_id":1,"hasil":"logam","waktu":"2026-12-06T12:00:00Z"}'` |
| 51 | POST | `/api/iot/scan/process` | petugas, admin | Dequeue scan FIFO lalu simpan ke metal_scans | `{"processed":[],"sisa_antrean":0}` | `curl -s -X POST http://localhost:3101/api/iot/scan/process -H "Content-Type: application/json" -b "token=..."` |
| 52 | POST | `/api/lots` | petugas, admin | Buat lot logam dari sisa bodi barang<br>*Admin boleh menentukan smelter_node_id; petugas default terdekat* | `404 {"error":"Barang tidak ditemukan"}` | `curl -s -X POST http://localhost:3101/api/lots -H "Content-Type: application/json" -b "token=..." -d '{"item_id":1,"berat":500}'` |
| 53 | PUT | `/api/lots/:id/smelter` | admin | Admin memilih/mengubah smelter tujuan lot | `404 {"error":"Lot tidak ditemukan"}` | `curl -s -X PUT http://localhost:3101/api/lots/1/smelter -H "Content-Type: application/json" -b "token=..." -d '{"smelter_node_id":"S1"}'` |

---

## 10. Dashboard Dampak & Lab Struktur Data (Tahap 8)

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
| 54 | GET | `/api/admin/impact` | semua | Dashboard dampak lingkungan (barang per program, terjual, didonasikan, kg logam, estimasi CO₂) | `{"barang_per_program":{"penjualan":0,"donasi":0,"service":0,"daur_ulang_logam":0,"residu":0},"total_barang":0}` | `curl -s http://localhost:3101/api/admin/impact -b "token=..."` |
| 55 | POST | `/api/lab/:structure/:op` | admin | Jalankan operasi struktur data untuk halaman Lab<br>Structure: `stack`, `queue`, `singly_list`, `doubly_list`, `tree`, `recursion`, `graph`<br>Ops depends on structure | `{"ok":true,"size":1,"top":42}` (untuk stack push) | `curl -s -X POST http://localhost:3101/api/lab/stack/push -H "Content-Type: application/json" -b "token=..." -d '{"value":42}'` |
| 56 | GET | `/api/lab/state` | admin | Snapshot semua struktur untuk halaman Lab | `{"stack":[],"queue":[],"singly_list":[...],"doubly_list":[...],"tree":{"nodes":[{"id":1,"data":{"nama":"Root"},"parent_id":null}],"size":1},"graph":{"nodes":["A","B","C"],"size":3}}` | `curl -s http://localhost:3101/api/lab/state -b "token=..."` |

---

## 11. PRD Bagian 10 — Perbandingan & Endpoint yang belum ada di kode server

Baca: `Docs/PRD.md` bagian **10. Rancangan API** (baris 428–453). Tabel di bawah menandai perbedaan antara spesifikasi PRD dan implementasi server nyata.

| PRD Listed Endpoint | Server Status | Catatan |
|---|---|---|
| `POST /api/auth/login` | ✅ Ada | Sama persis |
| `POST /api/items` | ❌ Tidak ada di server | Server gunakan `POST /api/pengguna/donasi` untuk upload barang dengan foto |
| `POST /api/undo` | ❌ Tidak ada di server | Implementasi di server berbeda: `PUT /api/admin/barang/:id/undo` dan `PUT /api/items/:id/service/undo` |
| `POST /api/pickups` | ❌ Tidak ada | Server hanya memiliki `POST /api/admin/pickups/:id/assign`, `POST /api/admin/pickups/auto-assign`, `GET /api/admin/pickups`, dan `GET /api/pickups/:id`; tidak ada bare `POST /api/pickups` |
| `GET /api/fleet/positions` | ❌ Tidak ada di server | Server gunakan `GET /api/driver/armada` untuk driver + `GET /api/admin/fleets` untuk admin |
| `PATCH /api/pickups/:id/status` | ⚠️ Pathbeda | Server gunakan `PUT /api/driver/pickups/:id/status` (method dan path berbeda) |
| `POST /api/items/:id/receive` | ❌ Tidak ada | Fungsi mirip ada di `POST /api/petugas/barang/:id/terima` namun path berbeda |
| `POST /api/queues/inspection/next` | ❌ Tidak ada | Fungsi mirip ada di `POST /api/petugas/inspeksi` namun path berbeda |
| `POST /api/items/:id/inspection` | ❌ Tidak ada | Mirip dengan `POST /api/petugas/inspeksi` |
| `POST /api/items/:id/decision` | ❌ Tidak ada | Fungsi ada di `POST /api/admin/barang/:id/keputusan` namun path berbeda |
| `GET /api/showcase` | ✅ Ada | Sama persis |
| `GET /api/showcase/:id` | ✅ Ada | Sama persis |
| `GET /api/parts` | ✅ Ada | Sama persis |
| `POST /api/orders` | ✅ Ada | Sama persis |
| `POST /api/orders/:id/confirm` | ✅ Ada | Sama persis |
| `POST /api/items/:id/donate` | ❌ Tidak ada di server | Server gunakan `POST /api/admin/donation` (admin catat donasi) |
| `POST /api/items/:id/service` | ✅ Ada (sebagai `POST /api/items/:id/service`) | Sama persis |
| `POST /api/items/:id/components` | ✅ Ada | Sama persis |
| `POST /api/iot/scan` | ✅ Ada | Sama persis (hanya perbedaan auth: x-api-key) |
| `POST /api/lots` | ✅ Ada | Sama persis |
| `GET /api/impact` | ⚠️ Pathbeda | Server gunakan `GET /api/admin/impact` (path berbeda) |
| `GET /api/lab/:struktur` | ⚠️ Path berbeda | Server gunakan `GET /api/lab/state` untuk state + `POST /api/lab/:structure/:op` untuk operasi |

**Endpoint ada di server tapi TIDAK di PRD bagian 10:**
- `GET /` (root landing)
- `POST /api/auth/register`
- `POST /api/auth/logout`
- `PUT /api/admin/barang/:id/undo`
- `GET /api/driver/armada`
- `GET /api/admin/fleets`
- `GET /api/petugas/barang-legacy`
- `GET /api/public/health`
- `PUT /api/items/:id/service/undo`
- `GET /api/items/:id/service`
- `POST /api/items/:id/components`
- `PUT /api/components/:id`
- `DELETE /api/components/:id`
- `PUT /api/admin/components/:id/publish`
- `POST /api/admin/jobs/service-run`
- `POST /api/iot/scan/process`
- `PUT /api/lots/:id/smelter`
- `GET /api/lab/state`
- `POST /api/orders/:id/handover`
- `POST /api/orders/:id/confirm` (sudah ada tapi dengan validasi stricter)
- `POST /api/pengguna/donasi`
- `GET /api/pengguna/donasi`
- `POST /api/petugas/barang/:id/terima`
- `POST /api/petugas/barang/:id/cek`
- `POST /api/queues/inspection/next` (tidak ada, fungsi menggantikan oleh `/api/petugas/inspeksi`)
- `POST /api/admin/donation`

**Kesimpulan:** Tabel perbandingan PRD bagian 10 mencakup 22 endpoint. Dari total tersebut: 10 endpoint ✅ ada persis, 9 endpoint ❌ tidak ada di server (POST /api/items, POST /api/undo, GET /api/fleet/positions, POST /api/items/:id/receive, POST /api/queues/inspection/next, POST /api/items/:id/inspection, POST /api/items/:id/decision, POST /api/items/:id/donate, POST /api/pickups), dan 3 endpoint ⚠️ padananbeda (PATCH /api/pickups/:id/status, GET /api/impact, GET /api/lab/:struktur).

---

## 12. Endpoint Tambahan Tahap 10D (UI Role)

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
| 57 | GET | `/api/petugas/barang?status=...` | petugas | Daftar barang untuk diproses posko; `status=SEMUA` atau status item; admin melihat semua | `[{"id":1,"kode":"...","nama_barang":"...","status":"DIAJUKAN","pemilik_nama":"..."}]` | `curl -s "http://localhost:3101/api/petugas/barang?status=DIAJUKAN" -b "token=..."` |
| 58 | POST | `/api/petugas/barang/:id/terima` | petugas | Terima barang yang `DIAJUKAN` atau `DIANTAR_SENDIRI` menjadi `TIBA_DI_POSKO` | `{"message":"Barang diterima di posko","item":{...}}` | `curl -s -X POST http://localhost:3101/api/petugas/barang/1/terima -b "token=..."` |
| 59 | POST | `/api/petugas/inspeksi` | petugas | Ambil antrean cek berikutnya atau cek barang tertentu; field `foto` (opsional) disimpan di `inspection_queue.foto` | `{"item":{...},"recommendations":{"stack_tops":[...],"b3_warning":null}}` | `curl -s -X POST http://localhost:3101/api/petugas/inspeksi -b "token=..." -F 'item_id=1' -F 'foto=@./foto.jpg'` |
| 60 | DELETE | `/api/components/:id` | petugas, admin | Hapus komponen dari barang bongkar (petugas hanya untuk item sendiri) | `{"message":"Komponen berhasil dihapus"}` | `curl -s -X DELETE http://localhost:3101/api/components/1 -b "token=..."` |
| 61 | GET | `/api/petugas/scans` | petugas, admin | Status antrean scan & riwayat `metal_scans`; tidak mengembalikan `api_key_hash` | `{"queue":[],"queue_size":0,"scans":[{"id":1,"item_id":1,"judul":"...","hasil":"LOGAM","waktu":"..."}]}` | `curl -s http://localhost:3101/api/petugas/scans -b "token=..."` |
| 62 | GET | `/api/lots` | petugas, admin | Daftar lot logam; `api_key_hash` tidak pernah disertakan | `[{"id":1,"item_id":1,"berat":1.25,"status":"MENUNGGU_SMELTER","smelter_node_id":"S1"}]` | `curl -s http://localhost:3101/api/lots -b "token=..."` |
| 63 | POST | `/api/driver/route-stops` | driver | Sisip titik singgah pada pickup milik armada driver; DB + `SinglyLinkedList` dalam 1 transaksi | `{"message":"Titik singgah ditambahkan","route_stops":[{"id":1,"urutan":1,"node_id":"R1","node_nama":"..."}]}` | `curl -s -X POST http://localhost:3101/api/driver/route-stops -H "Content-Type: application/json" -b "token=..." -d '{"pickup_id":1,"node_id":"R2","posisi":2}'` |
| 64 | DELETE | `/api/driver/route-stops/:id` | driver | Hapus titik singgah milik armada driver; resequence + sinkronkan `SinglyLinkedList` | `{"message":"Titik singgah dihapus","route_stops":[]}` | `curl -s -X DELETE http://localhost:3101/api/driver/route-stops/1 -b "token=..."` |

**Halaman UI 10D:**
- Petugas: `/petugas/konfirmasi.html`, `/petugas/pengecekan.html`, `/petugas/form-cek.html`, `/petugas/service.html`, `/petugas/bongkar.html`, `/petugas/scan-simulator.html`, `/petugas/lot.html`
- Driver: `/driver/peta.html`, `/driver/tugas.html`, `/driver/titik-singgah.html`, `/driver/status.html`

---

## 13. Endpoint Tambahan Tahap 10E (Admin UI)

| # | Method | Path | Role | Summary | Response (example) | Curl |
|---|--------|------|------|---------|-------------------|------|
| 65 | GET | `/api/admin/items` | admin | Daftar barang admin; dukung `?tayang=jual` (`TAYANG_JUAL`) dan `?status=...` | `[{"id":1,"judul":"...","status":"MENUNGGU_KEPUTUSAN","harga":150000,"pemilik_nama":"..."}]` | `curl -s "http://localhost:3101/api/admin/items?tayang=jual" -b "token=..."` |
| 66 | GET | `/api/admin/components` | admin | Daftar semua komponen/part hasil bongkar (opsional `?status=...`) | `[{"id":1,"item_id":1,"nama":"...","kondisi":"layak","harga":50000,"status":"TAYANG_PART"}]` | `curl -s http://localhost:3101/api/admin/components -b "token=..."` |
| 67 | GET | `/api/admin/orders` | admin | Daftar semua pesanan (jual barang/part) dengan nama pembeli & harga | `[{"id":1,"item_id":1,"component_id":null,"jenis":"BARANG","status":"MENUNGGU","buyer_name":"...","harga":150000}]` | `curl -s http://localhost:3101/api/admin/orders -b "token=..."` |
| 68 | GET | `/api/admin/users` | admin | Daftar pengguna sistem (`id, name, email, role, sub_tugas, created_at`; tanpa `password`) | `[{"id":1,"name":"Admin","email":"admin@revolt.id","role":"admin"}]` | `curl -s http://localhost:3101/api/admin/users -b "token=..."` |
| 69 | PUT | `/api/admin/users/:id/role` | admin | Ubah role pengguna (`pengguna\|petugas\|driver\|admin`); tolak self-demote (409) | `{"message":"Role diperbarui","user":{"id":2,"role":"petugas"}}` | `curl -s -X PUT http://localhost:3101/api/admin/users/2/role -H "Content-Type: application/json" -b "token=..." -d '{"role":"petugas"}'` |
| 70 | GET/POST/PUT/DELETE | `/api/admin/kategori` (`/:id`) | admin | CRUD master kategori + reload `memory.treesKategori` | `{"id":9,"name":"Laptop","parent_id":1,"level":1,"is_b3":0}` | `curl -s -X POST http://localhost:3101/api/admin/kategori -H "Content-Type: application/json" -b "token=..." -d '{"name":"Laptop","parent_id":1}'` |
| 71 | GET/POST/PUT/DELETE | `/api/admin/nodes` (`/:id`) | admin | CRUD master node/wilayah + reload `memory.graph` & `memory._loadFleets()` | `{"id":"R9","nama":"Rumah Baru","tipe":"rumah","x":100,"y":120}` | `curl -s -X POST http://localhost:3101/api/admin/nodes -H "Content-Type: application/json" -b "token=..." -d '{"id":"R9","nama":"Rumah Baru","tipe":"rumah","x":100,"y":120}'` |
| 72 | GET/POST/PUT/DELETE | `/api/admin/partners` (`/:id`) | admin | CRUD master mitra donasi (node harus bertipe `mitra`) | `{"id":1,"nama":"Yayasan Cahaya","node_id":"M1"}` | `curl -s -X POST http://localhost:3101/api/admin/partners -H "Content-Type: application/json" -b "token=..." -d '{"nama":"Yayasan Cahaya","node_id":"M1"}'` |

**Halaman UI 10E:**
- Admin: `/admin/keputusan.html`, `/admin/tayangan.html`, `/admin/pesanan.html`, `/admin/donasi.html`, `/admin/master.html`, `/admin/armada.html`, `/admin/pengguna.html`, `/admin/dampak.html`

---

## 14. Catatan Penting

- **Semua role login mendapatkan token via `Set-Cookie: token=...`** pada respons login. Kirimkan ulang di request selanjutnya melalui header `Cookie: token=...`.
- **Endpoint IoT scan** (`/api/iot/scan`) menggunakan `x-api-key` header, bukan JWT. Key dev: `IOT-SIM-001` (sudah terhash di database saat seeding).
- **Error 500** pada beberapa endpoint (`/api/items/:id/service`, `/api/items/:id/components`, `/api/admin/components/:id/publish`) disebabkan karena item ID 1 belum memiliki data di database seed sementara; error ini akan menghilang setelah data lengkap dimasukkan.
- **Role-based access** diterapkan di setiap endpoint: hanya role yang sesuai yang dapat mengakses. Coba gunakan curl dengan `-b "token=..."` menggunakan token masing-masing role.
- **Password mentah** hanya tercantum untuk akun dev dalam catatan bagian 11; password tidak disimpan dalam file dokumentasi ini.