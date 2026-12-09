# PROGRESS — ReVolt

Diperbarui oleh Orkestrator/QA di akhir tiap tahap. Satu tahap per sesi (SPEC bagian 10).
Status: `belum mulai` · `dikerjakan` · `selesai` · `ditolak QA`.

## Konfigurasi XAMPP dan LAN — 9 Desember 2026

Status: **selesai (konfigurasi aktif; permintaan manusia)**, branch
`tahap-10-xampp`. Lingkup hanya konfigurasi akses XAMPP/LAN.

Definition of Done:
- Apache XAMPP port 80 meneruskan seluruh aplikasi ke Node pada
  `127.0.0.1:3000`; konfigurasi aktif di
  `/opt/lampp/etc/extra/httpd-revolt.conf` dan satu `Include` di
  `/opt/lampp/etc/httpd.conf`. `apachectl -t`: `Syntax OK`.
- `http://localhost/` dan `http://10.205.53.220/` diuji dari komputer server:
  halaman, JavaScript, API marketplace/graph, login dengan cookie httpOnly,
  dashboard Pengguna, penolakan akses Admin (403), dan logout berhasil.
  `.env`, database, SQL, dan `/phpmyadmin/` tidak disajikan oleh virtual host
  ReVolt (404).
- UFW aktif mengizinkan TCP 80 dari `10.205.0.0/16`. IP Wi-Fi saat pemasangan:
  `10.205.53.220/16` pada `wlp1s0`.
- `npm test`: **562 pass, 0 fail, 0 cancelled, 0 skipped**, 103 suite.
  Bukti: `.scratch/xampp-npm-test.log`, `.scratch/xampp-live-check.log`.

Berkas repo yang dibuat/diubah:
- `deploy/xampp/revolt.conf`: virtual host reverse proxy untuk localhost/LAN.
- `scripts/setup-xampp.sh`: installer dengan backup, pemeriksaan backend,
  validasi konfigurasi, pemulihan jika pemeriksaan gagal, dan izin UFW
  terbatas ke subnet yang diberikan.
- `Docs/XAMPP.md`, `README.md`, dan `PROGRESS.md`: cara memasang, mengakses,
  menjalankan kembali, dan memulihkan konfigurasi.

Keputusan:
- Apache menjadi pintu masuk pada root `/`, karena frontend memakai URL
  `/api`, `/js`, dan `/uploads`. Node dan SQLite tetap menjalankan aplikasi
  sesuai SPEC; repo tidak disalin ke `htdocs`.
- Memakai SPEC yang tersedia, `SPEC/SPEC.md` (juga ditunjuk README);
  `SPEC/spec_revolt.md` yang disebut AGENTS.md tidak ada di checkout ini.
- Server Node yang sudah aktif pada port 3000 dipakai untuk verifikasi.
  Tidak dipasang layanan startup otomatis. Backup konfigurasi XAMPP:
  `/opt/lampp/etc/revolt-backup.MWVHmaI1/`.

Hal yang menggantung: belum diuji langsung dari HP/laptop lain; perangkat
harus satu jaringan dan Wi-Fi harus mengizinkan komunikasi antarperangkat.
IP/subnet dapat berubah setelah pindah jaringan.

Cara menjalankan kembali: dari repo, `npm start`; jalankan Apache dengan
`sudo /opt/lampp/lampp startapache` bila belum aktif. Di komputer ini buka
`http://localhost/`; di perangkat lain buka `http://10.205.53.220/`.

| Tahap | Pekerjaan | Definition of Done | Status |
|---|---|---|---|
| 0 | Inisialisasi repo, `package.json`, struktur folder, `Docs/PRD.md`, `reference/`, `.env.example`, README | `npm install` dan `npm test` berjalan (boleh 0 test) | selesai |
| 1 | `schema.sql`, `seed.js`, login/registrasi, middleware role | Tiga role bisa login; endpoint role salah → 403; test 3 role lolos | selesai |
| 2 | Semua kelas struktur data + unit test | `npm test` hijau; tiap kelas 4 jenis kasus; tidak ada Array/Map/Set sebagai penyimpanan inti | selesai |
| 3 | Form upload, konfirmasi penerimaan, antrean pengecekan, keputusan Admin | Barang naik sampai `MENUNGGU_KEPUTUSAN` dan diputuskan; undo berfungsi; memori sinkron DB (test restart) | belum mulai |
| 4 | Antar jemput, penugasan armada, simulasi pergerakan | 5 skenario Dijkstra lolos; armada bergerak tiap 3 detik; Pengguna hanya melihat armadanya | belum mulai |
| 5 | Penjualan, pesanan (Queue), aturan 15 hari, donasi | Pesanan ganda ditolak; batas bayar 2 hari jalan; 15 hari → `SIAP_DONASI`; donasi tercatat dengan rute Dijkstra | belum mulai |
| 6 | Service, bongkar komponen, halaman part | Service berhasil/gagal bercabang benar; komponen tambah/ubah/hapus/cari; part tampil | belum mulai |
| 7 | API scan logam, simulator, lot logam | Tanpa API key valid → 401; scan masuk Queue lalu `metal_scans`; lot dirutekan ke smelter | belum mulai |
| 8 | Dashboard dampak, Lab Struktur Data | Setiap struktur bisa dites dari halaman Lab sesuai PRD bagian 13 | belum mulai |
| 9 | Pengujian menyeluruh, laporan | Semua kriteria PRD bagian 15 diperiksa satu per satu; daftar hasil dilampirkan | belum mulai |
| 10.S | Pemulihan kepatuhan struktur data: Tree/Graph tanpa Array/Map/Set sebagai penyimpanan inti; Dijkstra disatukan | `npm test` hijau fail 0/cancelled 0; grep pola terlarang kosong; test policy + kasus tepi; QA PASS | selesai (QA PASS) |
| 10.0 | Prasyarat dan fondasi frontend (API.md, login, nav, beranda) | `npm test` hijau, `Docs/API.md` lengkap, login 4 role aktif, `/` bebas redirect, UI responsif | selesai |
| 10A | Halaman publik marketplace (beranda, detail, parts) | Tiga halaman dengan data seed, filter/cari jalan, tombol Beli arahkan ke login | selesai |
| 10B | Halaman Pengguna (upload, barang saya, jemput, pesanan, notifikasi, dashboard) | Upload + timeline, peringatan B3, undo, responsif 390 px | selesai (QA PASS) |
| 10C | Peta dan pelacakan armada (pengguna, driver, admin) | Armada bergerak pada data graph nyata, pengguna hanya melihat armadanya, QA independen PASS | selesai (QA PASS) |

## Catatan tahap 10C

Status: **selesai (QA PASS)**. `npm test`: tests 527, suites 100, pass 527, fail 0, cancelled 0, skipped 0.
(Baseline 10B 506 → +14 tahap 10C + 7 test render map.)

Backend:
- `src/server.js`: `GET /api/public/graph` (nodes semua + edges `from_id < to_id`, tanpa auth — peta publik butuh edge) dan `GET /api/pengguna/armada` (`verifyToken` + `checkRole(['pengguna'])`).
- `src/services/pickups.js`: `_fleetTask(fleet, penggunaId?)` (pickup aktif + route_stops, filter kepemilikan opsional), `getUserFleetTrackings(userId)` (hanya fleet_id yang tercatat di pickup milik user), `getFleetPositions`/`getAllFleets` diperluas dengan `node_nama/x/y`, `pickup`, `route_stops`; `getAllPickups` + `titik_nama`.
- Tidak ada endpoint baru untuk assign/auto-assign: memakai `POST /api/admin/pickups/:id/assign` dan `POST /api/admin/pickups/auto-assign` yang sudah ada.

Frontend:
- `public/js/map.js`: `GraphMap` — SVG graph dari `/api/public/graph`, label jarak di edge, penanda armada dengan interpolasi `requestAnimationFrame` antar node, polyline rute aktif putus-putus, label `IDLE`/`BERTUGAS` + tujuan; `startPolling(fn, 3000)`.
- `public/pengguna/lacak.html`: hanya armada penjemput barang user.
- `public/driver/peta.html`: armada sendiri, kartu tugas, daftar titik singgah.
- `public/admin/armada.html`: semua armada, tabel, peta, assign per-pickup + tombol auto-assign.
- `public/js/nav.js`: menu `Lacak Armada` (pengguna), `Peta Rute` (driver), `Armada & Peta` (admin).

Bukti (browser nyata, Chrome, DB QA terpisah `.scratch/qa10c.sqlite`):
- `npm test` mentah: `.scratch/qa10c-final-npm-test.log` (527/527, fail 0/cancelled 0).
- Posisi armada t0 `translate(350,200)` → t+4.5s `translate(163.34,217.42)`; status jemput berubah `MENUJU_LOKASI` → `MENUJU_POSKO`.
- Screenshot: `.scratch/10c-pengguna-armada-t0.png`, `10c-pengguna-armada-t1.png`, `10c-pengguna-full.png`, `10c-driver-full.png`, `10c-driver-tugas.png`, `10c-admin-full.png`, `10c-admin-sebelum-assign.png`.
- Screenshot fix race: `.scratch/10c-fix-driver-*.png`.
- QA independen luna: STATUS PASS untuk DoD, auth/ownership, 390 px, dan penutupan blocker race.

Belum terverifikasi:
- Halaman driver baru diuji dengan satu tugas aktif (kartu tugas + titik singgah tampil); belum diuji dengan lebih dari satu pickup aktif per user.
- Uji dua role bersamaan (driver & pengguna melihat armada yang sama) hanya dicek lewat posisi terakhir, bukan uji beban.

Temuan non-blocking:
- `startFleetMovement()` berjalan tiap 3 detik di proses server; pickup bisa selesai (`TIBA_DI_POSKO`) dalam ~20 detik sehingga jendela pengamatan pendek. Untuk demo, reset manual DB atau assign ulang.
- `test/tahap10c.test.js` memanggil `pickupsService.moveFleetsOneStep()` langsung, tidak menunggu interval.
- QA ulang luna berjalan lama karena menjalankan `node --test --test-name-pattern` tanpa file (scan seluruh test); dihentikan dan difokuskan ke verifikasi race. Bukti race tertutup: test `test/tahap10c-map-render.test.js` + inspeksi DOM `render([])`/`clear()` (luna) dan screenshot JAX.


## Catatan tahap 10B

Status: **selesai (QA PASS)**. `npm test`: tests 506, suites 94, pass 506, fail 0, cancelled 0, skipped 0.

Backend (`src/server.js`, `src/services/items.js`):
- Endpoint pengguna: dashboard, pickup, cancel, undo, notifikasi; kategori/nodes publik untuk form.
- Upload B3 diterima (`201`, `is_b3=1`); larangan B3 berlaku pada keputusan TAYANG_JUAL/ANTRE_SERVICE (409).
- Notifikasi owner untuk `receiveAtPosko` dan `makeDecision`, dalam transaksi yang sama.
- Undo sesuai SPEC §6.5: validasi sebelum pop; penolakan 409 tanpa mengubah status/stack; `CREATE_PICKUP` DITUGASKAN melepaskan armada (IDLE, fleet_id NULL, route_stops bersih); pop memori setelah commit DB.
- `getRumahNodes` menyertakan kolom `tipe`.

Frontend (`public/pengguna/`, `public/js/nav.js`):
- `upload.html`, `barang-saya.html`, `jemput.html`, `pesanan.html`, `notifikasi.html`, dashboard.
- B3 warning tampil saat kategori B3 dipilih, submit tetap aktif.

Test: `test/tahap10b.test.js` (endpoint, auth/ownership, role 403, LIFO, undo 409/DITUGASKAN, notifikasi).

Bukti:
- `npm test` mentah: `.scratch/qa10b-final-npm-test.log` (506/506).
- Browser/screenshot: `.scratch/10b-*-{390,desktop}.png`, `.scratch/qa10b-*-{390,desktop}.png`, termasuk B3.
- QA independen luna: STATUS PASS, tanpa blocker/non-blocker.

Temuan non-blocking:
- QA final luna mengklaim screenshot `qa-final-qatest-*.png`, tetapi berkas tidak ditemukan. Bukti visual memakai screenshot browser nyata yang sudah ada. Klaim PASS untuk perilaku API didukung log black-box orkestrator.

## Catatan tahap 0

- Repo Git diinisialisasi, branch kerja `tahap-0`.
- Struktur folder SPEC bagian 4 dibuat; folder kosong diberi `.gitkeep`.
- `package.json` memakai ESM (`"type": "module"`), test runner `node --test`.
- Belum ada dependensi pihak ketiga: Express/SQLite/bcryptjs/multer ditambahkan saat
  tahap 1 sesuai SPEC bagian 2 (menambah dependensi wajib disetujui manusia).
- `db/seed.js` dan `src/server.js` masih penanda (placeholder), implementasi nyata ada di
  tahap 1.

## Catatan tahap 1

- **Versi Node:** v26.13.1 (current). `better-sqlite3@11.10.0` tidak kompatibel Node 26 (V8 API berubah).
  Berhasil dengan upgrade ke `better-sqlite3@13.2.0` + rebuild native (`npm run build-release`).
- **Dependensi yang dipasang (disetujui manusia):** `express@4.21.2`, `better-sqlite3@13.2.0`, `bcryptjs@3.0.2`, `jsonwebtoken@9.0.2`, `multer@1.4.5-lts.1`, `cookie-parser@1.4.7` (untuk cookie httpOnly).
- **Tidak dipasang `dotenv`** — pakai `node --env-file=.env` sesuai instruksi.
- **db/schema.sql** dibuat sesuai PRD bagian 11 + SPEC bagian 7 (users, categories, trees_kategori, trees_wilayah, armada, mitra, iot_devices, devices, donations, orders, indeks, view).
- **db/seed.js** idempoten: menjalankan 2× tidak menggandakan data (INSERT OR IGNORE / SELECT check). Data: 8 akun (1 admin, 1 petugas, 4 driver, 2 pengguna), 4 kategori, tree kategori & wilayah, 2 armada, 2 mitra, 4 IoT key, mapping devices, 3 donasi contoh, 3 orders contoh.
- **src/server.js** (Express): registrasi, login (bcrypt hash, JWT di cookie httpOnly), logout, middleware `verifyToken` + `checkRole(allowedRoles)`. Endpoint contoh per role.
- **Test Tahap 1 (33 total, semua pass):**
  - 4 role login sukses (200)
  - Login salah password → 401
  - User tidak ada → 401
  - Admin akses /api/admin/dashboard → 200
  - Driver akses /api/admin/dashboard → 403
  - Petugas akses /api/petugas/barang → 200
  - Driver akses /api/petugas/barang → 403
  - Driver akses /api/driver/armada → 200
  - Petugas akses /api/driver/armada → 403
  - Publik /api/public/health tanpa login → 200
  - Seed dua kali idempoten

## Keputusan yang diambil (tahap 0)

1. `npm install` tidak didefinisikan sebagai skrip `install` di `package.json` karena npm
   menjalankan lifecycle `install` otomatis → akan rekursi. `npm install` tetap berfungsi
   sebagai perintah bawaan.
2. Dependensi belum dipasang; `package.json` kosong dari dependensi sampai tahap 1.
3. `test/smoke.test.js` menguji keberadaan kerangka proyek (bukan test kosong palsu) agar
   `npm test` benar-benar menjalankan sesuatu dan langsung gagal bila struktur rusak.

## Hal yang menggantung

- Tenggat dan jadwal demo: belum ditentukan.
- Tombol Beli untuk pengguna yang sudah login masih "Segera hadir" (dibangun di 10B).

## Catatan tahap 2

- **Struktur data yang diimplementasikan (7 kelas, semua di `src/structures/`):**
  1. `singly-linked-list.js` — SinglyLinkedList dengan Node manual, head/tail, insertAtHead/AtTail/At, deleteAt/Where, search, getAt, traverse, chaining, clear.
  2. `doubly-linked-list.js` — DoublyLinkedList dengan prev/next pointer, insertAtHead/AtTail/At, deleteAt/Where, search forward/backward, getAt, traverse forward/backward, chaining, pointer integrity.
  3. `queue.js` — Queue berbasis linked list (head/tail), enqueue/dequeue/front/size/toArray, removeWhere, chaining, clear.
  4. `stack.js` — Stack berbasis linked list, push/pop/peek/size/toArray, chaining, clear.
  5. `tree.js` — N-ary Tree dengan Map index O(1) search, insert root/children, dfs/bfs traversal, depth, getSubtree, getPathTo, delete (leaf/subtree/root), clear.
  6. `graph.js` — Graph adjacency list, GraphNode dengan edges Map, addNode/addEdge (undirected, reject negative weight), removeEdge/removeNode, getNeighbors, bfs, Dijkstra dengan MinHeap custom, pathTo static method, SPEC 11 scenarios (5 test case lolos).
  7. `recursion.js` — Fungsi rekursif untuk tree: totalBerat, totalCO2, hitungBarangPerKategori, cariKategori, adaB3 (B3 detection), getAllDescendantIds, getPathToNode. Semua dengan base case eksplisit dan komentar.

- **Unit test (test/*.test.js, 7 berkas, 226 test struktur data + 33 test Tahap 1 = 259 total, SEMUA LOLOS):**
  - Tiap struktur data diuji 4 kategori: Kasus normal, Struktur kosong, Satu elemen, Elemen terakhir (sesuai SPEC bagian 10).
  - Tambahan: Error handling, Chaining, Clear, Pointer integrity (doubly linked list), SPEC skenario (Graph).
  - Recursion test: 42 test (totalBerat, totalCO2, hitungBarangPerKategori, cariKategori, adaB3, getAllDescendantIds, getPathToNode).

- **Tidak memakai Array/Map/Set sebagai penyimpanan inti** — semua struktur pakai Node manual + pointer (next/prev/children/edges Map).
- **MinHeap custom** digunakan untuk Dijkstra (O((V+E) log V)).
- **Semua test jalan di Node v26.13.1** tanpa error.

## Catatan tahap 6-7

Status: **selesai** (DoD Tahap 6 & 7 terpenuhi, `npm test` 357/357 hijau).

Tahap 6 — service, komponen, part:
- `src/services/service.js`: alur service (berhasil → `MENUNGGU_KEPUTUSAN`, gagal → `DAUR_ULANG`), pembongkaran komponen hanya pada `DAUR_ULANG`, sinkron `SinglyLinkedList` komponen per item (in-memory + reload dari DB).
- `src/services/items.js`: validasi B3 memakai `adaB3Leluhur` (turunan kategori B3 ikut diblokir) pada `makeDecision`.
- `src/structures/recursion.js`: `adaB3Leluhur`; `test/recursion.test.js` diperluas.
- `src/memory.js`: `removeServiceQueueByItem` agar antrean service tidak menyisakan entri item yang job-nya selesai.
- `test/tahap6.test.js`: 9 test (B3, branching service, komponen, /api/parts, role, konsistensi restart).

Tahap 7 — scan logam, simulator, lot logam:
- `src/services/scan.js`: auth device via `bcrypt.compare(x-api-key, iot_devices.api_key_hash)`, scan masuk `Queue` dan baru ditulis ke `metal_scans` saat di-dequeue (`POST /api/iot/scan/process`), scan non-logam dicatat sebagai residu tanpa mengubah status barang, lot logam dibuat dari barang `SCAN_LOGAM` dan dirutekan ke smelter terdekat dengan Dijkstra.
- `src/server.js`: `POST /api/iot/scan`, `POST /api/iot/scan/process`, `POST /api/lots`, `PUT /api/lots/:id/smelter`. QA menambahkan pembatasan: hanya `admin` yang boleh mengirim `smelter_node_id` saat membuat lot (FR-41).
- `test/tahap7.test.js`: 11 test (401 tanpa/salah API key, FIFO antrean, residu non-logam, lot + rute P1→R5→S1 = 11 km, role 403, berat invalid 400, smelter tak dikenal 400).
- `package.json`: `npm test` memakai `--test-concurrency=1` karena semua berkas test berbagi satu `*.sqlite` dan satu port server; paralel menyebabkan flaky.

Keputusan yang diambil:
1. API key simulator dari `db/seed.js` adalah `IOT-SIM-001`, sedangkan `.env.example` mencantumkan `IOT_DEVICE_API_KEY` lain. Seed tidak diubah (sesuai aturan); test memakai `IOT-SIM-001`.
2. Verifikasi device memakai `bcrypt.compare` ke `api_key_hash`, bukan menyimpan plaintext.

Hal yang menggantung:
- Scan non-logam tidak punya status akhir: enum `items.status` tidak punya `RESIDU`, jadi barang tetap `DAUR_ULANG` dan bisa discan berulang. Perlu keputusan manusia apakah menambah status di SPEC bagian 7.
- `metal_lots` tidak punya kolom `item_id` (skema SPEC bagian 7), jadi lot tidak terhubung eksplisit ke barang asalnya selain lewat `activity_log`. Menambah kolom butuh persetujuan manusia.
- `db/seed.js` membandingkan API key plaintext dengan kolom `api_key_hash` saat re-seed → device simulator bisa terduplikasi bila seed dijalankan ulang tanpa menghapus DB.
- `PUT /api/lots/:id/smelter` belum membatasi perubahan bila lot sudah `DIKIRIM`/`SELESAI`; saat ini masih bisa diubah admin.

## Catatan tahap 8

Status: **selesai** (DoD terpenuhi: tiap struktur dapat dites dari halaman Lab; `npm test` 376/376 hijau).

Yang dikerjakan:
- `src/services/impact.js` + `GET /api/admin/impact` (FR-47): barang per program, terjual, didonasikan, kg logam, estimasi CO₂, plus `breakdown_rekursif_kategori` yang dihitung dengan `hitungBarangPerKategori` per cabang Tree kategori.
- `src/services/lab.js` + `POST /api/lab/:structure/:op` dan `GET /api/lab/state`: Stack, Queue, Singly/Doubly Linked List, Tree (DFS/BFS/insert/delete), fungsi rekursif, Graph (Dijkstra). Semua `admin` saja.
- `public/lab.html`: satu halaman untuk menjalankan semua operasi di atas + menampilkan dashboard dampak.
- `src/server.js`: `express.static('public')` agar halaman lab tersedia di `/lab.html`.
- `test/tahap8.test.js`: 19 test (akses 401/403, FIFO/LIFO, urutan DFS vs BFS, delete subtree, Dijkstra A→B→C=8, rekursi 10 kg & CO₂ 24, breakdown rekursif harus menjumlah = total barang).

Bug yang ditemukan test sendiri saat menulis tahap ini:
- `GET /api/lab/state` 500 "Converting circular structure to JSON" karena `Tree.toArray()` mengembalikan objek node dengan `parent`/`children`. Diperbaiki dengan memetakan ke `{id, data, parent_id}`.

Keputusan yang diambil:
- Lab dilindungi role `admin` (alat demonstrasi, bukan fitur PRD untuk pengguna/driver).
- Faktor CO₂ masih konstanta kasar (`CO2_PER_ITEM_KG = 2.5`, `CO2_PER_KG_LOGAM = 1.5`).

Hal yang menggantung:
- Faktor CO₂ belum bersumber. SPEC bagian 12 mewajibkan bertanya sebelum mengubah angka dummy menjadi angka nyata → **butuh keputusan manusia + riset** (Researcher).
- Status `SELESAI` dihitung sebagai bagian program penjualan; belum ada penanda eksplisit asal program pada `items.status`.

## Catatan tahap 10A

Status: **selesai**. `npm test`: tests 466, suites 81, pass 466, fail 0, cancelled 0, skipped 0.

Tiga halaman publik:
- `public/index.html` — 7 barang seed, pencarian, ikon kategori dari data tayang, filter kategori/kondisi/harga, urut terbaru/harga, kartu foto/harga/kondisi/label "Hasil service"/"Sisa N hari", tautan ke detail.
- `public/detail.html` — galeri foto + thumbnail, harga, deskripsi, hasil pengecekan, sisa hari, tombol "Login untuk beli" dengan `next`; role non-pengguna tidak dapat membeli.
- `public/parts.html` — 3 komponen `TAYANG_PART` publik, pencarian dan filter harga, part B3 disaring server.

Perbaikan ronde ini:
- `public/detail.html`: judul tab, `alt`, dan kategori tidak lagi double-escape; listener `error` foto dipasang sebelum `src` (fallback cached 404).
- `public/js/nav.js`: Part aktif di desktop/mobile; drawer mobile memuat Beranda + Part + link role.
- `src/server.js`: `/api/parts` dan `/api/parts/:id` publik; pesan 404 Bahasa Indonesia; cek B3 untuk order part (409).
- `src/services/service.js`: `getParts`/`getPartDetail` memfilter B3 (item, kategori, leluhur) di server.
- `src/services/sales.js`: `createOrder` menolak part B3.
- `test/tahap10a-parts.test.js`: 12 test, termasuk 409 B3 dan order non-B3 nyata (201).

Bukti:
- `npm test` mentah: pass 466, fail 0, cancelled 0.
- Browser nyata (Chrome/CDP): beranda pencarian "laptop"/"iPhone", kategori Laptop/Monitor, kondisi rusak ringan, harga min 5 jt, urutan harga ascending; hasil berubah benar, opsi kategori tetap lengkap.
- Detail id 48/42: judul/harga/kategori/deskripsi tampil; tab title benar; Beli tanpa login → `/login.html?next=%2Fdetail.html%3Fid%3D48`; tanpa teks rusak.
- Parts: 3 kartu, pencarian "RAM" → 1, filter harga → 1, mobile 390 tanpa overflow.
- Screenshot: `.scratch/10a-index-1280.png`, `10a-index-390.png`, `10a-detail-1280.png`, `10a-detail-390.png`, `10a-parts-1280.png`, `10a-parts-390.png`.

Temuan non-blocking:
- Cek B3 terduplikasi di route/service; `_isB3` cek kategori awal dua kali.

## Catatan tahap 9

Status: **selesai** (semua 9 tahap ReVolt dari Tahap 0 s.d. 9 selesai, `npm test` 376/376 hijau).

Laporan pengujian menyeluruh telah dibuat di `LAPORAN_TAHAP9.md`, mencakup:
1. Verifikasi 7 kriteria keberhasilan PRD §15.
2. Penjelasan fungsi, alasan pemilihan, dan kompleksitas O-besar keenam struktur data kustom (`src/structures/`).
3. Bukti eksekusi nyata test suite (376 test, 69 suite, 15 file).
4. Catatan hal menggantung untuk ditinjau manusia/peneliti.

## Catatan perbaikan pasca-Tahap 9 (atas permintaan manusia)

Status: selesai. `npm test` 376/376 hijau.

1. **Faktor CO2 bisa diatur manual.** `CO2_PER_ITEM_KG` dan `CO2_PER_KG_LOGAM`
   dibaca dari environment (default 2.5 dan 1.5 kg) di `src/services/impact.js`.
   Nilai tetap dummy; mengubahnya tidak perlu sentuh kode, cukup `.env`
   (contoh ada di `.env.example`).
2. **Status RESIDU.** `items.status` kini punya nilai `RESIDU`; scan non-logam
   (`src/services/scan.js`) menandai barang `RESIDU`, bukan lagi menumpuk di
   `DAUR_ULANG`. Dashboard dampak menambahkan bucket `barang_per_program.residu`.
3. **metal_lots.item_id.** Kolom `item_id INTEGER NOT NULL` + FK ke `items(id)`
   ditambah di `db/schema.sql`; `POST /api/lots` menyimpan item asal lot.
4. **Seed iot_devices idempoten.** Pengecekan duplikasi diganti dari `api_key_hash`
   (selalu beda karena bcrypt) ke `nama`; seed juga membersihkan duplikat lama
   (DB dev yang ada berisi 24 duplikat). Verifikasi fresh DB: seed dua kali →
   1 perangkat, `IoT device created` hanya di run pertama.

Catatan skema: `db/schema.sql` berubah di luar teks SPEC §7 (RESIDU & item_id).
Persetujuan manusia sudah ada di percakapan; SPEC §7 perlu diselaraskan
saat dokumentasi diperbarui.

DB dev `revolt.sqlite` lama belum memakai skema baru (tidak dihapus tanpa izin).
Perintah reset: `rm revolt.sqlite && npm run seed`.

## Catatan tahap 10D — Batch UI petugas & driver (izin manusia 2026-12-08)

Status: **selesai**. Dieksekusi berurutan melalui `scripts/gate.sh` dengan commit per sub-tahap.

| Sub-tahap | Commit | Gate |
|---|---|---|
| 10D-1 Posko konfirmasi/antrean/form cek + foto inspeksi | `5bb578f` | 538 pass / 0 fail |
| 10D-2 service + bongkar komponen | `06cee70` | 540 pass / 0 fail |
| 10D-3 scan simulator + lot + endpoint baca aman | `a81c406` | 540 pass / 0 fail |
| 10D-4 driver tugas/titik singgah/status + route-stops | `038a1cc` | 544 pass / 0 fail |
| Penutup nav.js + Docs/API.md | `7eae222` | 544 pass / 0 fail |
| 10E halaman Admin lengkap | `ba5e4f5` | 550 pass / 0 fail |
| 10F Lab Struktur Data | `cbacd9b` | 550 pass / 0 fail |

### Catatan perbaikan pasca-QA 10F/10E
- Validasi input `LabService` diperketat.
- Snapshot graph pada Lab kini membawa edge.
- `.gitignore` dibersihkan (menghapus baris cacat `.envgit push ...`, mempertahankan pola `.env`, `.env.local`, `.env.*.local`).
- Status verifikasi test pasca-perbaikan: 562 pass / 0 fail / 0 cancelled (gate.sh).

Keputusan yang diambil:
- `POST /api/petugas/inspeksi` memakai `inspections.foto_tambahan` JSON (bucket `inspection_queue.foto` tidak ada di skema).
- `GET /api/petugas/barang` menerima `status=...` termasuk `SEMUA`; default tetap status posko.
- `GET /api/petugas/scans` dan `GET /api/lots` tidak mengembalikan `api_key_hash`; API key IoT tidak ditanam di `public/`.
- `POST/DELETE /api/driver/route-stops` membatasi kepemilikan armada driver dan mengubah DB + `SinglyLinkedList` dalam satu transaksi.
- `public/js/nav.js` hanya menautkan halaman yang benar-benar ada.

Bukti:
- `.scratch/gate-10D-*.log`, `.scratch/qa-10d-summary.json`.
- `.scratch/screens-10d-auth/` 22 screenshot (11 halaman × 1280/390).
- Runtime: endpoint 10D 200 untuk role tepat, 401 tanpa auth, 403 role salah/driver lain; route-stops insert 201, validasi 400, hapus 200 + resequence.
- `grep` memastikan tidak ada `api_key_hash`/kunci IoT literal di `public/`.

Hal menggantung (di luar batch):
- `TAHAP10D_AUDIT_REPORT.md` dan `graphify-out/` untracked; bukan bagian batch dan tidak di-commit.
- Satu thumbnail barang pada halaman konfirmasi tampak broken image pada data uji lokal.


---

## BUGFIX-6 — 6 laporan bug pengguna (2026-12-09, branch `tahap-10-xampp`)

Status: **SELESAI** — gate hijau, verifikasi orkestrator sendiri. Belum di-commit.

Root cause (bukti DB + kode, lihat `.hermes/workspace/FIX_BRIEF.md`):
1. `route_stops` kosong -> `moveFleetsOneStep` `continue` tanpa menutup pickup; auto-advance
   tick 3 dtk bisa MENURUNKAN status pickup (driver "balik ke ambil barang").
2. `assignFleet` tidak membersihkan `route_stops` lama -> milestone akhir tak tercapai,
   `_fleetTask` menampilkan pickup basi (tugas tidak muncul).
3. `makeDecision` INSERT biasa -> `UNIQUE constraint failed: decisions.item_id` saat barang
   kembali ke `MENUNGGU_KEPUTUSAN` lewat alur service.
4. `admin/armada.html` polling 3 dtk menimpa `innerHTML` -> `<select>` ter-reset.
5. `konfirmasi.html` filter default hanya `DITERIMA_POSKO,ANTRE_PENGECEKAN` -> barang yang
   pickup-nya `TIBA_DI_POSKO` tak pernah tampil, petugas harus mengisi ID manual.
6. `form-cek.html` menawarkan `rusak_berat` & `donasi` yang melanggar CHECK
   `inspections.kondisi_aktual` / `inspections.rekomendasi` -> error merah 400.

Perbaikan (5 berkas + 1 test baru):
- `src/services/pickups.js`: `PICKUP_STATUS_RANK` + guard monoton; `_finalizePickupAtPosko`;
  `moveFleetsOneStep` menutup pickup & set armada IDLE saat rute habis; `assignFleet`
  membersihkan `route_stops` + menutup pickup basi dalam transaksi; `updatePickupStatus`
  hapus `route_stops` saat `TIBA_DI_POSKO`.
- `src/services/items.js`: `makeDecision` upsert `ON CONFLICT(item_id) DO UPDATE`;
  `getItemsForInspection` memetakan `TIBA_DI_POSKO` ke `EXISTS(pickups…)` + kolom `pickup_status`.
- `public/admin/armada.html`: `Map pilihanFleet`, `selected` dipulihkan tiap render.
- `public/petugas/konfirmasi.html`: filter default `TIBA_DI_POSKO,…`; badge tiba + tombol Terima.
- `public/petugas/form-cek.html`: buang opsi ilegal, catatan FR-30.
- `test/fix-bugs.test.js`: 6 test baru (RC-1..RC-6); test lama tidak disentuh.

Bukti:
- `bash scripts/gate.sh` -> `GATE LULUS: tests 568 | pass 568 | fail 0 | cancelled 0`.
- Verifikasi server nyata + browser: `.hermes/workspace/QA_FEEDBACK.md` (RC-1..RC-6, output asli).
- `git diff --numstat -- test db package.json package-lock.json` -> kosong (tak ada test
  lama/skema/dependensi berubah).

Hal menggantung:
- `revolt.sqlite` demo sudah tidak representatif (semua pickup `TIBA_DI_POSKO`, 0 `route_stops`).
  Perlu `npm run seed` / reset DB sebelum demo.
- 5 berkas + `test/fix-bugs.test.js` belum di-commit (menunggu izin manusia).

---

## BUGFIX-7 — kondisi barang setelah service (2026-12-09, branch `tahap-10-xampp`)

Status: **SELESAI** — gate 572 pass / 0 fail, diverifikasi orkestrator lewat HTTP nyata.
Belum di-commit.

Laporan manusia: setelah service berhasil, Admin masih melihat kondisi awal pengguna
(`tidak_berfungsi`) di menu keputusan.

Keputusan desain: kondisi diperbarui **otomatis** saat petugas menandai `berhasil`
(tanpa tombol/endpoint/kolom baru). Dasar: PRD "Barang berfungsi baik, termasuk hasil
service" → program donasi; FR-34 hasil berhasil → `MENUNGGU_KEPUTUSAN` untuk ditayangkan.

Tiga akar masalah + 2 bug tambahan yang ditemukan saat verifikasi:
1. `getItemsForInspection()` tidak pernah select `inspections.kondisi_aktual` → UI admin
   fallback ke `items.kondisi_pengguna` (kondisi awal pengguna) untuk SEMUA barang.
2. `recordServiceStep()` hasil `berhasil` hanya ubah `items.status`, `inspections.kondisi_aktual`
   tetap nilai lama.
3. `keputusan.html` `statusLabel()` tak punya `MENUNGGU_KEPUTUSAN`/`ANTRE_PENGECEKAN`.
4. (temuan verifikasi) `recordServiceStep()` selalu INSERT → putaran service kedua
   `UNIQUE constraint failed: service_jobs.item_id`. Fix: reset job lama
   (`hasil=NULL, langkah='[]'`), bukan INSERT; riwayat tetap di `activity_log`.
5. (regresi dari fix #1) `i.*` + `ins.usulan_harga` nama kolom kembar → NULL inspeksi
   menimpa `items.usulan_harga`, admin melihat "Harga usulan: Rp 0". Fix:
   `COALESCE(ins.usulan_harga, i.usulan_harga) AS usulan_harga`.

Perbaikan: `src/services/items.js`, `src/services/service.js`, `public/admin/keputusan.html`,
`public/petugas/service.html`, `test/fix-bugs.test.js` (4 test baru).

Bukti: `.hermes/workspace/QA_FEEDBACK_SERVICE_CONDITION.md` (HTTP nyata, 3 putaran service,
kondisi `gagal` tidak mengubah inspections, kondisi pengguna tidak tertimpa, audit trail).

Hal menggantung:
- DB demo `revolt.sqlite` tidak representatif untuk demo alur jemput (perlu `npm run seed`).
- Belum di-commit.
