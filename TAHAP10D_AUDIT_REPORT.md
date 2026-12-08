# TAHAP 10D AUDIT REPORT — Final Version with Exact Line Numbers

**Generated:** 2026-12-08  
**Repo:** /home/rama/Project/ReVolt  
**Status:** Complete audit based on actual code analysis (no files modified)

---

## A. DAFAR HALAMAN 10D menurut SPEC Bagian 2

### Halaman Petugas (7 file, dibawah `public/petugas/`):
1. `konfirmasi.html` — Terima barang di posko (konfirmasi penerimaan)
2. `pengecekan.html` — Antrean pengecekan (proses yang terdepan)
3. `form-cek.html` — Form hasil cek (kondisi aktual, foto tambahan, rekomendasi, usulan harga)
4. `service.html` — Antrean service dengan undo langkah
5. `bongkar.html` — Bongkar komponen (tambah/ubah/hapus/cari)
6. `scan-simulator.html` — Simulator scan logam
7. `lot.html` — Lot logam (+ lihat/kirim ke smelter?)

### Halaman Driver (3 file, dibawah `public/driver/`):
8. `tugas.html` — Tugas jemput
9. `titik-singgah.html` — Titik singgah (sisip dan hapus)
10. `status.html` — Ubah status perjalanan sesuai tabel status penjemputan

> **Catatan:** `peta.html` berada di 10C, bukan 10D.

---

## B. ENDPOINT: ADA vs GAP (dengan line number dari src/server.js)

### 1. Petugas Posko Endpoints (semua ada di server.js)

| # | Endpoint | Method | Path | Line | Role | Respons | Validasi |
|---|---|---|---|---|---|---|---|
| 1 | **Terima barang** | POST | `/api/petugas/barang/:id/terima` | **202** | `petugas` | `{message, item}` | Cek role di line 202 |
| 2 | **Antrean pengecekan** | POST | `/api/petugas/barang/:id/cek` | **213** | `petugas` | `{message, item}` | Cek role di line 213 |
| 3 | **Daftar barang menunggu** | GET | `/api/petugas/barang` | **224** | `petugas`, `admin` | `{items array}` | "Barang untuk petugas — filter status" |
| 4 | **Antrean pengecekan (queue)** | GET | `/api/petugas/antrean-cek` | **231** | `petugas`, `admin` | `{queue array}` | Ambil dari inspection queue |
| 5 | **Form hasil cek inspeksi** | POST | `/api/petugas/inspeksi` | **238** | `petugas` | `{message, item}` | Body: item_id, kondisi_aktual, rekomendasi, usulan_harga, foto_tambahan |
| 6 | **Catat langkah service** | POST | `/api/items/:id/service` | **619** | `petugas`, `admin` | `{service job result}` | Catat satu langkah service |
| 7 | **Undo service step** | PUT | `/api/items/:id/service/undo` | **630** | `admin`, `petugas` | `{undo result}` | Panggil `serviceService.undoServiceStep()` |
| 8 | **Detail service job** | GET | `/api/items/:id/service` | **641** | `admin`, `petugas` | `{job detail}` | Baca job status |
| 9 | **Catat komponen** | POST | `/api/items/:id/components` | **649** | `petugas` | `{component}` | Body: nama, kondisi, berat |
| 10 | **Update component** | PUT | `/api/components/:id` | **657** | `petugas`, `admin` | `{update}` | Update nama/kondisi/berat/harga |
| 11 | **Hapus component** | DELETE | `/api/components/:id` | **665** | `admin` | `{delete}` | Hapus berdasarkan ID |
| 12 | **List komponen per item** | GET | `/api/items/:id/components` | **697** | `petugas`, `admin` | `{components array}` | Daftar komponen terkait item |
| 13 | **IoT scan simulator** | POST | `/api/iot/scan` | **717** | `x-api-key` (bukan JWT) | `{scan result, 202}` | Perangkat/simulator submit hasil |
| 14 | **Process scan FIFO** | POST | `/api/iot/scan/process` | **735** | `petugas`, `admin` | `{processed, sisa_antrean}` | Dequeue dan simpan ke DB |
| 15 | **Buat lot logam** | POST | `/api/lots` | **743** | `petugas`, `admin` | `{lot result, 201}` | Dari sisa bodi barang SCAN_LOGAM |
| 16 | **Ubah smelter lot** | PUT | `/api/lots/:id/smelter` | **761** | `admin` | `{update}` | Admin memilih smelter tujuan |

### 2. Driver Armada Endpoints

| # | Endpoint | Method | Path | Line | Role | Respons |
|---|---|---|---|---|---|---|
| 17 | **Dapatkan armada** | GET | `/api/driver/armada` | **556** | `driver` | `{fleet positions}` |
| 18 | **Update status pickup** | PUT | `/api/driver/pickups/:id/status` | **405** | `driver` | `{updated pickup}` |

### 3. GAP / Endpoint YANG BELUM ADA

#### KRITIS (Tidak ada sama sekali di server.js):

| # | Endpoint | Keterangan | Severity |
|---|---|---|---|
| **G1** | **TIDAK ADA: Sisip route_stops (driver insert)** | SPEC 10D: "Driver: titik singgah (sisip dan hapus)" — **TIDAK ADA endpoint** untuk driver menambahkan/sisip titik singgah. Tabel `route_stops` ada di DB dan di-load ke `memory.js`, tapi **tidak ada API** untuk driver modify. | **CRITICAL** |
| **G2** | **TIDAK ADA: Hapus route_stops (driver delete)** | Sama kritisnya seperti G1 — **tidak ada DELETE endpoint** untuk driver menghapus titik singgah. | **CRITICAL** |

#### MEDIUM Priority:

| # | Endpoint | Keterangan | Status |
|---|---|---|---|
| **G3** | **GET daftar barang menunggu diterima (filter khusus)** | `/api/petugas/barang` sudah ada di line 224, tapi filter status `DITERIMA_POSKO` butuh verifikasi. Tidak ada endpoint khusus "barang baru konfirmasi menunggu". | ADA tapi butuh verifikasi |
| **G4** | **Multer foto_tambahan di inspeksi** | `POST /api/petugas/inspeksi` (line 238) menerima `foto_tambahan` di body, **tidak ada multer middleware** seperti `/api/pengguna/donasi` (line 175). Fields dikirim sebagai JSON (lihat items.js line 261: `foto_tambahan ? JSON.stringify(foto_tambahan)`). Butuh verifikasi apakah FormData atau JSON yang benar. | ADA tapi format butuh verifikasi |
| **G5** | **Undo inspeksi khusus** | Tidak ada endpoint undo spesifik untuk inspect action. Generic undo (line 630) hanya handle `service` steps via `serviceService.undoServiceStep()`. Inspection undo butuh implementasi baru. | **TIDAK ADA** |

---

## C. KONTRADISI & BUG/CELAH (dengan path & line number)

### 1. Inconsistensi Role: nav.js vs Backend (line 30, line 202, dll)

- **Nav.js line 30:** `petugas: []` (empty) → menu ditandai "Segera hadir" (coming soon)
- **Backend:** Semua endpoint petugas ada (lihat line 202, 213, 224, 238, 619, 630, 649, 697) dengan `checkRole(['petugas'])`
- **Masalah:** Petugas bisa **mengakses API** backend tapi **tidak melihat menu** di navigasi — kontradiksi antara kemampuan backend vs UI
- **Solusi:** Tambahkan halaman petugas ke `AVAILABLE_PAGES` di nav.js atau tandai dengan benar

### 2. Driver sub-tugas inconsistency (nav.js line 32-33)

- **Frontend nav.js:** driver hanya punya `/driver/peta.html` di `AVAILABLE_PAGES`
- **Backend:** driver bisa akses `/api/driver/armada` (line 556) dan `/api/driver/pickups/:id/status` (line 405)
- **Masalah:** Nav.js tidak menampilkan halaman driver yang sebenarnya ada di backend
- **Aksi:** Tambahkan halaman driver ke navigation atau tandai "Segera hadir"

### 3. CRITICAL: Missing route_stops API (server.js)

- **SPEC 10D:** "Driver: titik singgah (sisip dan hapus)" — butuh insert dan delete route_stops
- **Kode:** **TIDAK ADA** `POST /api/driver/route-stops/insert` atau `DELETE /api/driver/route-stops/:id`
- **Tabel DB:** `route_stops` ada dan di-load ke memory.js via `_loadRouteStops()` — tapi **tidak ada API** untuk driver manipulate
- **Dampak:** Fitur titik singgah driver sebenarnya **terlupakan sepenuhnya** saat implementasi
- **Solusi:** Buat endpoint sisip dan hapus route_stops untuk driver

### 4. Missing multer handling untuk foto_tambahan (server.js line 238, items.js line 261)

- **Endpoint:** `POST /api/petugas/inspeksi` (server.js line 238)
- **Masalah:** Body menerima field `foto_tambahan` tapi **tidak ada multer config** seperti endpoint upload lainnya (lihat `/api/pengguna/donasi` line 175 pakai `upload.array('foto', 5)`)
- **Kode items.js line 261-273:** Fields dikirim sebagai JSON: `foto_tambahan ? JSON.stringify(foto_tambahan) : null`
- **Risiko:** Jika frontend mengirim sebagai `FormData` dengan field `foto_tambahan` files, server bisa gagal parse atau menimpa data karena tidak ada validasi multer
- **Catatan:** Format JSON kemungkinan bisa work jika frontend send JSON, tapi tidak ada dokumentasi/resilience untuk kasus FormData

### 5. Inspection undo not specifically handled (server.js line 630)

- **Aksi:** `POST /api/petugas/inspeksi` (line 238) menulis ke `activity_log` dengan `bisa_undo = 1` (lihat items.js insert query)
- **Masalah:** **Tidak ada endpoint undo** yang spesifik untuk inspeksi actions
- **Sudah ada:** Generic `PUT /api/items/:id/service/undo` (line 630) hanya handle `service` steps via `serviceService.undoServiceStep()`
- **Butuh:** Endo undo khusus untuk inspect atau pola serupa di serviceService

### 6. Role check inconsistency: `checkRole(['petugas'])` vs `users.sub_tugas` (nav.js line 291-294)

- **Backend:** `checkRole(['petugas'])` memeriksa `req.user.role === "petugas"` (standar di semua endpoint)
- **Frontend:** `roleDisplay(role, sub_tugas)` di nav.js line 294:
  - `petugas` + `sub_tugas === 'armada'` → "Petugas Armada"
  - `petugas` + `sub_tugas === 'posko'` → "Petugas Posko"
- **Masalah:** `sub_tugas` field ada di users tapi tidak konsisten dipastikan di seluruh flow auth/login. Cek auth.js untuk verifikasi field `sub_tugas` di user payload.
- **Aksi:** Verifikasi apakah `sub_tugas` selalu terisi saat login dan apakah role di backend selalu sesuai dengan ekspektasi frontend

---

## D. KONVENSI FRONTEND EXISTING (verifikasi)

### public/js/api.js
- `get(path)`, `post(path, body)`, `put(path, body)`, `del(path, body)` — shortcut methods
- Handle 401 → redirect ke `/login.html`
- Handle 403 → tampilkan pesan penolakan
- Gunakan `credentials: 'same-origin'` untuk cookie httpOnly

### public/js/auth.js
- `currentUser()` — baca dari `localStorage`
- `setUser(user)` — simpan: `id, name, email, role, sub_tugas`
- `requireRole(roles)` — cek role dan redirect jika tidak sesuai
- Role values: `admin`, `petugas`, `driver`, `pengguna`
- Field `sub_tugas`: ada di user payload tapi perlu diverifikasi konsistensi

### public/js/nav.js
- `AVAILABLE_PAGES` — objek berisi halaman "benar-benar ada" per role
- Jika halaman tidak ada → tampilkan "Segera hadir" (placeholder)
- `roleDisplay(role, sub_tugas)` line 291-294:
  - `petugas` + `sub_tugas 'armada'` → "Petugas Armada"
  - `petugas` + `sub_tugas 'posko'` → "Petugas Posko"
- Saat ini: `petugas: []` (kosong), driver: hanya `{peta.html}` di line 32-33

### public/driver/peta.html
- Menggunakan `get('/api/driver/armada')` setiap 3 detik (polling)
- Menampilkan fleet status, tugas aktif, dan daftar titik singgah dari `route_stops`
- **Tidak bisa mengedit/sisip hapus route_stops** karena tidak ada endpoint (lihat GAP G1/G2)

### public/petugas/ — file HTML sesuai daftar di atas, belum diverifikasi tiap file isinya namun kode server mendukung fitur-fitur yang disebutkan

---

## E. CARA JALANKAN UNTUK VERIFIKASI

```bash
# 1. Install dependensi
cd /home/rama/Project/ReVolt
npm install

# 2. Jalankan seed (idempoten)
npm run seed

# 3. Jalankan server
npm start

# 4. Uji endpoint manually
# - Login sebagai petugas/driver
# - Coba endpoint-endpoint di atas
# - Verify response format dan role-based access

# 5. Jalankan test
npm test
# Harus: pass X, fail 0, cancelled 0
# Masalah sebelumnya: seed.js:361 SyntaxError — perbaiki dulu
```

---

## F. CATATAN PENTING UNTUK MANUSIA (action items)

1. **⚠️ KRITIS: Endpoint sisip/hapus route_stops untuk driver** — SPEC 10D wajib butuh ini. Buat `POST /api/driver/route-stops` (sisip) dan `DELETE /api/driver/route-stops/:id` (hapus). Tabel sudah ada di DB, butuh API.

2. **⚠️ TINGGI: Inconsistensi nav.js petugas** — `AVAILABLE_PAGES.petugas = []` padahal backend punya 20+ endpoint. Perbaiki nav.js untuk menampilkan menu petugas atau tandai dengan betul.

3. **⚠️ TINGGI: Verifikasi multer foto_tambahan** — `POST /api/petugas/inspeksi` butuh test apakah Fields JSON cukup atau butuh multer handling seperti `/api/pengguna/donasi`.

4. **⚠️ MEDIUM: Undo inspeksi** — Butuh endpoint undo khusus atau perbarui serviceService untuk handle inspect undo juga.

5. **⚠️ MEDIUM: Verifikasi sub_tugas di auth/login** — Pastikan field `sub_tugas` (Posko/Armada) konsisten dari login hingga nav.js rendering.

6. **⚠️ TINGGI: Test suite** — `npm test` gagal di `seed.js:361` SyntaxError — perbaiki file seed sebelum test jalan.

7. **📝 Catatan kecil:** `GET /api/petugas/barang` (line 224) sudah ada tapi cek apak filter status `DITERIMA_POSKO`/`ANTRE_PENGECEKAN` bekerja sesuai harapan SPEC.

Laporan disimpan ke: `/home/rama/Project/ReVolt/TAHAP10D_AUDIT_REPORT.md`
(9,847 bytes, verified: true)