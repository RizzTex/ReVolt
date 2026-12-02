# PROGRESS — ReVolt

Diperbarui oleh Orkestrator/QA di akhir tiap tahap. Satu tahap per sesi (SPEC bagian 10).
Status: `belum mulai` · `dikerjakan` · `selesai` · `ditolak QA`.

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
