# LAPORAN PENGUJIANKAN & AUDIT STRUKTUR DATA REVOLT (TAHAP 9)

**Tanggal Audit:** 4 Desember 2026  
**Status Proyek:** **Selesai (PASS)**  
**Cakupan Test Suite:** 376 / 376 test hijau (0 gagal, 0 skip)

---

## 1. Verifikasi Kriteria Keberhasilan (PRD Bagian 15)

| # | Kriteria Keberhasilan PRD §15 | Status | Bukti Verifikasi |
|---|---|---|---|
| 1 | **Keenam struktur data & DB multi-user** berfungsi dan dapat didemokan. | **PASS** | `src/structures/*` (Stack, Queue, SinglyLinkedList, DoublyLinkedList, Tree, Graph) dibuat tanpa Array/Map/Set bawaan sebagai inti. Unit test per struktur (6 file) + `GET /api/lab/state` & `/lab.html`. |
| 2 | **Form upload barang** gaya marketplace & **simulasi pergerakan armada**. | **PASS** | `POST /api/items` + `item_photos`. `POST /api/fleets/:id/tick` menggerakkan armada sepanjang rute Dijkstra setiap 3 detik. Tested di `tahap3.test.js` & `tahap4.test.js`. |
| 3 | **Dijkstra memilih armada IDLE terdekat** pada min 5 skenario uji. | **PASS** | 8 skenario SPEC §11 diuji di `tahap4.test.js` (Skenario 1-5 armada jemput, Skenario 6-8 rute P1→M1 12.5km, P1→S1 11km, R1→S1 18.5km). Hasil presisi. |
| 4 | **Penjualan, antrean pesanan (Queue), aturan 15 hari → donasi**. | **PASS** | `POST /api/orders` memasukkan pembeli ke antrean Queue per barang. Scheduler `checkTertunda15Hari()` mengubah barang tayang >15 hari menjadi `SIAP_DONASI`. Tested di `tahap5.test.js`. |
| 5 | **Jalur service & daur ulang** (komponen, lot logam). | **PASS** | `src/services/service.js` (branching MENUNGGU_KEPUTUSAN / DAUR_ULANG, SinglyLinkedList komponen per item, `/api/parts`). `src/services/scan.js` (API key device, metal_scans Queue, lot logam). Tested di `tahap6.test.js` & `tahap7.test.js`. |
| 6 | **Role-Based Access Control (RBAC)** Pengguna, Petugas, Driver, Admin. | **PASS** | `verifyToken` & `checkRole` dipasang di seluruh endpoint. Pengguna/petugas mengakses resource luar role menerima `403 Forbidden`. Tested di seluruh `tahap*.test.js`. |
| 7 | **Laporan fungsi, operasi, alasan pemilihan & perbandingan struktur**. | **PASS** | Dicakup pada Bagian 2 dokumen ini. |

---

## 2. Dokumentasi & Perbandingan Struktur Data Costum

Semua struktur data ditulis manual dari scratch memakai Node & Pointer (`src/structures/`):

### A. Stack (`src/structures/stack.js`)
- **Fungsi:** Menyimpan riwayat perubahan status barang (undo stack) & audit log per user/item.
- **Operasi Utama:** `push(v)` $O(1)$, `pop()` $O(1)$, `peek()` $O(1)$.
- **Alasan Pemilihan:** Sifat LIFO (Last-In First-Out) sangat cocok untuk fitur **Undo** langkah service & aksi terakhir.
- **Perbandingan:** Memakai pointer `top`, tanpa re-allocation array, menghindari alokasi memori berlebih.

### B. Queue (`src/structures/queue.js`)
- **Fungsi:** Antrean penjemputan barang, antrean pengecekan, antrean pesanan per barang, dan antrean scan logam.
- **Operasi Utama:** `enqueue(v)` $O(1)$, `dequeue()` $O(1)$, `front()` $O(1)$, `removeWhere(fn)` $O(n)$.
- **Alasan Pemilihan:** Sifat FIFO (First-In First-Out) menjamin keadilan (fairness) urutan pembeli dan urutan jemput.
- **Perbandingan:** Memakai `head` & `tail` pointer, menghindarkan `Array.prototype.shift()` yang bernilai $O(n)$.

### C. Singly Linked List (`src/structures/singly-linked-list.js`)
- **Fungsi:** Daftar komponen hasil pembongkaran barang daur ulang.
- **Operasi Utama:** `insertAtHead` $O(1)$, `insertAtTail` $O(n)$, `deleteAt(idx)` $O(n)$, `search(fn)` $O(n)$.
- **Alasan Pemilihan:** Fleksibel menambah komponen dinamis per item tanpa pra-alokasi memori.
- **Perbandingan:** Sederhana, hemat memori pointer dibanding Doubly.

### D. Doubly Linked List (`src/structures/doubly-linked-list.js`)
- **Fungsi:** Riwayat perhentian rute armada (`fleetRouteStops`).
- **Operasi Utama:** `insertAtTail` $O(1)$ dengan tail, `traverseBackward` $O(n)$, `deleteAt` $O(n)$.
- **Alasan Pemilihan:** Memungkinkan penelusuran rute dua arah (maju & mundur) saat armada menyelesaikan perhentian.

### E. N-ary Tree (`src/structures/tree.js` + `recursion.js`)
- **Fungsi:** Hierarki kategori e-waste dan hierarki wilayah operasional (Surabaya).
- **Operasi Utama:** `insert(parentId, node)` $O(1)$ dengan map internal, `dfs` $O(n)$, `bfs` $O(n)$, `totalBerat` / `totalCO2` (rekursif) $O(n)$.
- **Alasan Pemilihan:** Kategori e-waste dan wilayah adalah struktur bertingkat (pohon n-anak).
- **Rekursi:** `adaB3Leluhur` menelusuri ke atas ($O(d)$ depth) untuk memblokir B3 pada kategori turunan. `hitungBarangPerKategori` menelusuri subtree.

### F. Graph (`src/structures/graph.js`)
- **Fungsi:** Peta lokasi posko (P), wilayah (R), penerima donasi (M), dan smelter (S).
- **Operasi Utama:** `addNode` $O(1)$, `addEdge` $O(1)$, `dijkstra(startId)` $O((V + E) \log V)$ menggunakan MinHeap kustom.
- **Alasan Pemilihan:** Menghitung jalur terpendek (jarak tempuh tergolong akurat) untuk penugasan armada jemput & pengiriman lot/donasi.

---

## 3. Ringkasan Eksekusi Test Suite

```
npm test

ℹ tests 376
ℹ suites 69
ℹ pass 376
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 47581.068094
```

Total: 376 test dalam 69 suite dari 15 file test (`test/*.test.js` + `test/tahap1..8.test.js`), semua lulus.

Catatan: jumlah test dan suite di atas adalah hasil eksekusi nyata, bukan taksiran. File test per tahap:
- `smoke.test.js`, `*structure*.test.js` — unit test tiap struktur.
- `tahap1` — auth & role; `tahap3` — upload & keputusan admin; `tahap4` — Dijkstra & armada; `tahap5` — penjualan/pesanan/donasi; `tahap6` — service/komponen/part; `tahap7` — scan & lot logam; `tahap8` — dashboard dampak & lab.

---

## 4. Daftar Hal Menggantung & Catatan Akhir

1. **Status RESIDU:** Barang non-logam hasil scan tetap berstatus `DAUR_ULANG` karena enum `items.status` di skema DB SPEC §7 tidak memiliki status `RESIDU`.
2. **Kolom `item_id` di `metal_lots`:** Lot logam tidak memiliki FK eksplisit ke `items.id` di skema database SPEC §7; keterhubungan dicatat di `activity_log`.
3. **Faktor Estimasi CO₂:** Saat ini menggunakan konstanta `2.5 kg CO2/item` dan `1.5 kg CO2/kg logam`. Disarankan tim peneliti (Researcher) memperbarui dengan angka baku spesifik e-waste Surabaya.
4. **Mode Tes Serial:** `package.json` dikonfigurasi dengan `--test-concurrency=1` karena semua file test berbagi SQLite dan port HTTP yang sama.

**Kesimpulan:** Seluruh 9 Tahap pengerjaan per SPEC/PRD ReVolt telah selesai dengan sukses, terverifikasi otomatis, dan siap diserahkan ke manusia.
