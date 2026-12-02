# SPEC.md — Revolt (Platform Ekonomi Sirkular E-Waste)

Dokumen kerja untuk AI agent yang mengimplementasikan Revolt. Baca seluruh dokumen ini sebelum menulis kode.
Proyek mata kuliah Struktur Data (S1 Pendidikan Teknologi Informasi, Unesa).

---

## 0. Cara memakai dokumen ini

1. **Urutan otoritas bila ada konflik:** `docs/PRD.md` (PRD v3.0) → `SPEC.md` (dokumen ini) → `reference/revolt_prototype.html` (hanya referensi).
2. SPEC ini **tidak mengubah** PRD. SPEC menambah keputusan teknis yang PRD biarkan terbuka (bagian 2, 7, 12). Bila SPEC dan PRD bertentangan soal perilaku produk, PRD menang dan agent melapor.
3. Kerjakan **satu tahap per sesi** (bagian 10). Setelah Definition of Done tahap itu terpenuhi, **berhenti dan lapor** memakai format bagian 13. Jangan lanjut ke tahap berikutnya tanpa persetujuan manusia.
4. Bila ada hal yang tidak tercakup di PRD maupun SPEC, **tanyakan**, jangan menebak. Daftar hal yang wajib ditanyakan ada di bagian 12.

## 1. Berkas yang harus ada di repo

| Berkas | Fungsi |
|---|---|
| `docs/PRD.md` | PRD v3.0 dikonversi dari `PRD_Revolt_Platform_Ekonomi_Sirkular_E-Waste_2.docx`. Isi tidak diubah. |
| `SPEC.md` | Dokumen ini. |
| `reference/revolt_prototype.html` | Prototipe konsep `revolt.html`. **Bukan sumber kebenaran.** |

### Cara memperlakukan prototipe
- **Boleh diadaptasi:** kelas `Queue`, `Graph` (adjacency list), `MinHeap`, `dijkstra`, ide `hitungPotensi` (rekursif), dan visualisasi peta (SVG; versi 3D canvas bersifat opsional).
- **Jangan ditiru:** peran (Donatur/Teknisi/Admin Posko), tiga posko, peta tanpa server, data di localStorage, `Stack` berbasis array, `LinkedList` yang hanya punya `append` dan `find`. Semua itu tidak sesuai PRD v3.0.

## 2. Keputusan teknologi (default; manusia boleh menggantinya)

| Aspek | Keputusan |
|---|---|
| Runtime | Node.js 20 LTS atau lebih baru |
| Server | Express |
| Database | SQLite lewat `better-sqlite3` (satu berkas, tanpa server DB). Skema ditulis dalam SQL biasa agar mudah dipindah ke PostgreSQL/MySQL |
| Autentikasi | `bcryptjs` untuk hash password; token sesi JWT di cookie `httpOnly` |
| Upload foto | `multer`; simpan di `uploads/`, validasi tipe (jpeg/png/webp) dan ukuran (maks 2 MB per foto) |
| Frontend | HTML + JavaScript murni (modul ES) + Tailwind CDN; peta graph digambar dengan SVG |
| Test | `node:test` bawaan Node (`npm test`) |
| Dependensi lain | Dilarang menambah tanpa persetujuan manusia |

Perintah wajib tersedia di `package.json`: `npm install`, `npm run seed`, `npm start`, `npm test`.

## 3. Aturan keras

**WAJIB**
- Semua struktur data (Stack, Queue, SinglyLinkedList, DoublyLinkedList, Tree, Graph, MinHeap) **ditulis sendiri** di `src/structures/`, memakai node dan pointer. Dilarang memakai `Array`, `Map`, `Set` bawaan sebagai **tempat penyimpanan inti** struktur itu. Array hanya boleh untuk keluaran (misalnya `toArray()` untuk ditampilkan).
- Setiap kelas struktur data punya unit test: kasus normal, struktur kosong, satu elemen, dan elemen terakhir.
- Role diperiksa **di server** pada setiap endpoint (FR-02). Memeriksa di frontend saja tidak cukup.
- Setiap perubahan status ditulis ke `activity_log` dan ke Linked List riwayat barang.
- Perubahan yang menyangkut beberapa tabel dilakukan dalam **satu transaksi database**.
- Password tidak pernah disimpan atau dicatat dalam bentuk asli.

**DILARANG**
- Menambah payment gateway, chat, rating, notifikasi push, aplikasi mobile native, atau integrasi peta eksternal (PRD bagian 3, "Tidak termasuk").
- Menambah posko kedua. Hanya ada satu posko.
- Menjual atau men-service barang B3 (bagian 6.6).
- Mengubah skema database di luar PRD bagian 11 dan "Penambahan skema yang disetujui" di bagian 7.
- Menghapus atau melemahkan test supaya tahap lolos.
- Menambah atau mengurangi cakupan fitur tanpa bertanya.

## 4. Struktur folder

```
revolt/
├─ SPEC.md
├─ package.json
├─ docs/PRD.md
├─ reference/revolt_prototype.html
├─ db/
│  ├─ schema.sql
│  └─ seed.js
├─ src/
│  ├─ structures/        stack.js queue.js singly-linked-list.js doubly-linked-list.js
│  │                     tree.js graph.js min-heap.js recursion.js
│  ├─ services/          pickup.js inspection.js order.js donation.js service.js recycling.js impact.js scheduler.js
│  ├─ routes/            auth.js items.js pickups.js showcase.js orders.js admin.js iot.js lab.js
│  ├─ middleware/        auth.js role.js
│  ├─ memory.js          memuat DB ke struktur data saat start
│  └─ server.js
├─ public/               halaman per role (bagian 9 PRD "Halaman per role")
├─ test/                 satu berkas test per struktur data + test layanan
└─ uploads/
```

## 5. Spesifikasi struktur data

Semua kelas diekspor dari `src/structures/`. Kompleksitas di bawah adalah **target**; test harus memverifikasi perilaku, bukan waktu.

### 5.1 Stack (`stack.js`) — linked, bukan array
`push(x)` O(1) · `pop()` O(1), mengembalikan `null` bila kosong · `peek()` O(1) · `isEmpty()` · `size()` · `toArray()` (puncak dulu).

### 5.2 Queue (`queue.js`) — linked dengan pointer `head` dan `tail`
`enqueue(x)` O(1) · `dequeue()` O(1) · `front()` · `isEmpty()` · `size()` · `toArray()` · `removeWhere(fn)` O(n), hanya untuk pembatalan (undo/cancel).
Instans Queue yang dipakai: jemput, pengecekan, service, scan logam (masing-masing satu), dan pesanan (satu **per barang**).

### 5.3 Linked List
- **Singly** (`singly-linked-list.js`): `insertAtHead`, `insertAtTail`, `insertAt(index, x)`, `deleteAt(index)`, `deleteWhere(fn)`, `search(fn)`, `traverse()`, `size()`. Dipakai untuk **titik singgah rute driver** (FR-13) dan **daftar komponen hasil bongkar** (FR-35).
- **Doubly** (`doubly-linked-list.js`): operasi yang sama, ditambah `traverseBackward()`. Dipakai untuk **riwayat perjalanan barang / timeline** (FR-07).

### 5.4 Tree (`tree.js`) — n-ary
`insert(parentId, node)` · `delete(id)` (menghapus beserta subtree; menolak bila masih dipakai, lihat bagian 12) · `search(id | fn)` · `dfs(visit)` · `bfs(visit)` · `depth()`.
Dipakai untuk dua pohon: **kategori barang** dan **wilayah**. Dimuat dari tabel `categories` dan `regions` (kolom `parent_id`).

### 5.5 Rekursif (`recursion.js`)
Fungsi murni dengan base case yang eksplisit dan dikomentari:
- `totalBerat(node)` — total berat komponen pada satu cabang.
- `totalCO2(node)` — estimasi CO₂ per cabang (faktor di bagian 8.6).
- `hitungBarangPerKategori(node, items)` — jumlah barang per cabang.
- `cariKategori(node, id)` — pencarian rekursif.
- `adaB3(node)` — `true` bila kategori atau turunannya termasuk B3 (bagian 6.6).

### 5.6 Graph (`graph.js`) + MinHeap (`min-heap.js`)
Adjacency list. `addNode(id, meta)` · `addEdge(a, b, jarak)` (tak berarah) · `removeNode` · `removeEdge` · `bfs(start, visit)` · `dijkstra(start)` → `{ dist, prev }` · `pathTo(prev, target)`.
Dijkstra memakai `MinHeap` buatan sendiri, kompleksitas O((V+E) log V). Tidak menerima bobot negatif (tolak saat `addEdge`).
Tipe node: `rumah`, `posko`, `mitra`, `smelter`.

## 6. Aturan bisnis yang harus tepat

### 6.1 Penugasan armada (PRD bagian 9)
1. Ambil permintaan terdepan dari Queue jemput.
2. Untuk setiap armada **IDLE**, jalankan Dijkstra dari `node_id` armada ke titik jemput.
3. Pilih jarak terkecil. Bila seri, pilih armada dengan `idle_sejak` paling lama.
4. Ubah armada ke `BERTUGAS`, permintaan ke `DITUGASKAN`.
5. Bila tidak ada armada IDLE, permintaan **tetap di Queue**; layanan mencoba lagi setiap ada armada yang selesai (kembali IDLE).

### 6.2 Pergerakan armada
Armada bergerak **per node** sepanjang jalur Dijkstra. Server memajukan armada **satu node setiap 3 detik** dan menulis `fleet_positions`. Frontend boleh menginterpolasi visual, tetapi sumber kebenaran adalah `node_id` terakhir. Tanpa GPS.
Rute lengkap satu tugas: posisi armada → titik jemput → posko.

### 6.3 Status barang dan status jemput
Ikuti persis tabel "Status barang" dan "Status penjemputan" di PRD bagian 6. Transisi di luar tabel ditolak server dengan kode 409. Nilai status disimpan sebagai teks huruf besar persis seperti di PRD.

### 6.4 Aturan 15 hari dan pesanan
- Hitungan 15 hari dimulai dari `tayang_at` (saat `TAYANG_JUAL`).
- Ada pesanan aktif belum selesai → hitungan **ditunda** (waktu yang berlalu selama pesanan aktif tidak dihitung; simpan akumulasi hari tertunda agar tidak perlu kolom baru yang dilarang, lihat 7).
- Hari ke-15 tanpa pembeli → status `SIAP_DONASI` + notifikasi ke Admin.
- Pesanan masuk Queue per barang. Pesanan terdepan wajib dibayar maksimal **2 hari** sejak menjadi terdepan (`batas_bayar`). Lewat batas → di-dequeue, pesanan berikutnya diproses.
- Barang milik sendiri tidak dapat dipesan (FR-27). Dua pengguna tidak boleh memesan barang yang sama bersamaan: gunakan transaksi database.
- Penjadwal berjalan **tiap jam** (`setInterval`) dan juga lewat tombol manual Admin (`POST /api/admin/jobs/run`).

### 6.5 Undo (Stack)
- Satu Stack **per pengguna** (kunci: `user_id`) berisi aksi yang dapat dibatalkan.
- Aksi yang dapat di-undo: upload barang, permintaan jemput, pesanan, langkah pengecekan, langkah service, bongkar komponen.
- Undo hanya boleh bila barang **belum diproses** pihak berikutnya (misalnya pesanan yang sudah dikonfirmasi tidak bisa di-undo). Bila tidak boleh, kembalikan 409 dengan alasan yang jelas dan jangan men-pop Stack.
- Saat server start, Stack dibangun ulang dari `activity_log` (baris dengan `bisa_undo = 1` dan `dibatalkan = 0`, urut waktu).

### 6.6 Barang B3
Kategori B3: **"Baterai & Power Bank"** dan **"TV Tabung (CRT)"** beserta seluruh turunannya (hasil `adaB3`). Barang B3: `is_b3 = 1`, tampil peringatan di form upload, hanya dicatat dan ditandai, **tidak boleh** berstatus `TAYANG_JUAL` atau `ANTRE_SERVICE`.

### 6.7 Sinkronisasi memori dan database
- `memory.js` memuat dari database ke struktur saat server start: Tree kategori, Tree wilayah, Graph, Queue (jemput, pengecekan, service, scan, pesanan per barang), Stack per pengguna, Linked List riwayat dan titik singgah.
- **Write-through:** setiap perubahan struktur ditulis ke database dalam transaksi yang sama. Bila penulisan DB gagal, struktur di memori **tidak** diubah (urutan: tulis DB dulu, ubah memori setelah commit).
- Test wajib: simpan, restart (buat ulang struktur dari DB), lalu cek isi struktur sama.

## 7. Penambahan skema yang disetujui (di luar PRD bagian 11)

Hanya penambahan ini yang boleh; yang lain harus ditanyakan.

| Tabel | Kolom tambahan | Alasan |
|---|---|---|
| `fleets` | `idle_sejak` (waktu) | Pemutus seri penugasan armada |
| `activity_log` | `bisa_undo` (0/1), `dibatalkan` (0/1), `item_id` | Membangun ulang Stack dan riwayat barang |
| `items` | `hari_tertunda` (integer) | Menunda hitungan 15 hari saat ada pesanan aktif |
| `orders` | `jenis` (`item`/`part`), `posisi_antrean` tidak disimpan (dihitung dari Queue) | Membedakan pesanan barang dan part |

## 8. Data awal (`npm run seed`)

Semua data di bagian ini **dummy**. Jarak, koordinat, dan nama wilayah tidak perlu akurat secara administratif. Seed harus idempoten (aman dijalankan ulang).

### 8.1 Graph (10 node, 15 edge, satu posko)

| id | nama | tipe | x | y |
|---|---|---|---|---|
| P1 | Posko Revolt | posko | 350 | 200 |
| R1 | Wiyung | rumah | 110 | 170 |
| R2 | Jambangan | rumah | 200 | 250 |
| R3 | Darmo | rumah | 230 | 130 |
| R4 | Tegalsari | rumah | 370 | 90 |
| R5 | Gubeng | rumah | 490 | 150 |
| R6 | Gayungan | rumah | 300 | 320 |
| M1 | Sekolah Mitra A (contoh) | mitra | 620 | 100 |
| M2 | Panti Mitra B (contoh) | mitra | 560 | 280 |
| S1 | Smelter Mitra (contoh) | smelter | 650 | 200 |

| Edge | km | Edge | km | Edge | km |
|---|---|---|---|---|---|
| P1–R3 | 3.0 | R3–R1 | 7.0 | R5–M1 | 6.5 |
| P1–R2 | 4.5 | R3–R4 | 3.5 | R5–S1 | 5.0 |
| P1–R6 | 4.0 | R4–R5 | 3.0 | M1–S1 | 5.5 |
| P1–R5 | 6.0 | R1–R2 | 5.0 | M2–S1 | 4.0 |
| R2–R6 | 3.5 | R6–M2 | 9.0 | R5–M2 | 7.0 |

### 8.2 Tree kategori
```
Elektronik
├─ Komputer
│  ├─ Laptop
│  ├─ PC Desktop
│  ├─ Monitor
│  └─ Storage
│     ├─ Hard Disk
│     └─ SSD
├─ Ponsel & Tablet
│  ├─ Smartphone
│  └─ Tablet
├─ Peralatan Rumah
│  ├─ TV Layar Datar
│  └─ TV Tabung (CRT)          ← B3
└─ Aksesori
   ├─ Kabel & Charger
   └─ Baterai & Power Bank     ← B3
```

### 8.3 Tree wilayah
`Kota Surabaya` → kecamatan (Wiyung, Jambangan, Gubeng, Tegalsari, Gayungan, Darmo-contoh) → satu titik per node graph (`regions.tipe` = `kota` / `kecamatan` / `titik`; `nodes.region_id` menunjuk titik).

### 8.4 Akun contoh (hanya untuk pengembangan; password `revolt123`)

| email | role | sub_tugas |
|---|---|---|
| admin@revolt.test | Admin | — |
| petugas.posko@revolt.test | Petugas | Posko |
| driver1@revolt.test … driver4@revolt.test | Petugas | Armada |
| pengguna1@revolt.test, pengguna2@revolt.test | Pengguna | — |

Password dev ini **tidak boleh** dipakai di lingkungan produksi; README menyatakannya.

### 8.5 Armada, mitra, perangkat IoT
- Armada (semua IDLE): F1 di P1, F2 di R5, F3 di R2, F4 di R4; `idle_sejak` berurutan F1 < F2 < F3 < F4. Masing-masing terhubung ke satu akun driver.
- Mitra penerima: node M1 dan M2.
- `iot_devices`: satu perangkat `SIM-001` untuk simulator, dengan API key dev yang ditulis ke `.env.example` (di database disimpan hash-nya).

### 8.6 Faktor dampak (estimasi, label "perkiraan" di UI)
Berat dan CO₂ per jenis barang disimpan sebagai konstanta di satu berkas (`src/services/impact.js`) dan ditandai sebagai **angka asumsi**. Jangan menyebutnya data hasil pengukuran. Bila tim ingin dikutip di artikel, tim yang mencari sumbernya.

## 9. Pemetaan fitur ke struktur data

| Fitur (FR) | Struktur | Berkas utama |
|---|---|---|
| Undo upload/jemput/pesanan/cek/service/bongkar (FR-06, 23, 33) | Stack | `services/*`, `memory.js` |
| Antrean jemput, cek, service, pesanan, scan (FR-11, 19, 27, 32, 39) | Queue | `services/pickup.js` dkk. |
| Titik singgah driver (FR-13) | Singly Linked List | `services/pickup.js` |
| Timeline barang (FR-07) | Doubly Linked List | `services/item-history.js` |
| Komponen hasil bongkar (FR-35) | Singly Linked List | `services/recycling.js` |
| Kategori, wilayah, filter (FR-25, 43) | Tree | `structures/tree.js` |
| Total berat, CO₂, jumlah per kategori, B3 (FR-05, 47) | Rekursif | `structures/recursion.js` |
| Armada terdekat, rute jemput, rute mitra, rute smelter (FR-12, 15, 30, 41) | Graph + Dijkstra, BFS | `structures/graph.js` |

## 10. Tahap pengerjaan dan Definition of Done

Urutan mengikuti PRD bagian 16. **Satu tahap per sesi.**

| Tahap | Pekerjaan | Definition of Done |
|---|---|---|
| 0 | Inisialisasi repo, `package.json`, struktur folder, `docs/PRD.md`, `reference/`, `.env.example`, README singkat | `npm install` dan `npm test` berjalan (boleh 0 test) |
| 1 | `schema.sql`, `seed.js`, login/registrasi, middleware role | Tiga role bisa login; endpoint dengan role salah mengembalikan 403; test untuk 3 role lolos |
| 2 | Semua kelas di bagian 5 + unit test | `npm test` hijau; setiap kelas punya 4 jenis kasus; tidak ada `Array/Map/Set` sebagai penyimpanan inti (cek manual lewat grep) |
| 3 | Form upload gaya marketplace, konfirmasi penerimaan, antrean pengecekan, keputusan Admin | Barang bisa naik sampai `MENUNGGU_KEPUTUSAN` dan diputuskan; undo berfungsi; memori sinkron DB (test restart) |
| 4 | Antar jemput, penugasan armada, simulasi pergerakan di peta | 5 skenario Dijkstra di bagian 11 lolos; armada bergerak tiap 3 detik; Pengguna hanya melihat armadanya |
| 5 | Halaman penjualan, pesanan (Queue), aturan 15 hari, donasi | Pesanan ganda ditolak; batas bayar 2 hari jalan; barang 15 hari menjadi `SIAP_DONASI`; donasi tercatat dengan rute Dijkstra |
| 6 | Service, bongkar komponen, halaman part | Service berhasil/gagal bercabang benar; komponen bisa tambah/ubah/hapus/cari; part tampil di halaman part |
| 7 | API scan logam, simulator, lot logam | Request tanpa API key valid ditolak (401); scan masuk Queue lalu `metal_scans`; lot logam dirutekan ke smelter |
| 8 | Dashboard dampak, Lab Struktur Data | Setiap struktur bisa dites dari halaman Lab sesuai tabel PRD bagian 13 |
| 9 | Pengujian menyeluruh, laporan | Semua kriteria PRD bagian 15 diperiksa satu per satu; daftar hasil dilampirkan |

Bila waktu terbatas, tahap 7 dan 8 dikerjakan paling akhir (PRD bagian 16).

## 11. Skenario uji wajib (Dijkstra dan penugasan)

Posisi awal armada sesuai bagian 8.5. Jarak dihitung dari graph bagian 8.1. Hasil di bawah sudah dihitung; test harus menghasilkan nilai yang sama.

| # | Skenario | Hasil yang diharapkan |
|---|---|---|
| 1 | Jemput di R1 (Wiyung), semua armada IDLE | Jarak F1=9.5, F2=13.5, **F3=5.0**, F4=10.5 → F3 ditugaskan |
| 2 | Jemput di R4 (Tegalsari), F4 berada di R4 | **F4 dengan jarak 0**, ditugaskan |
| 3 | Jemput di R6 (Gayungan), F3 sedang BERTUGAS | Hanya F1=4.0, F2=10.0, F4=10.5 yang dihitung → **F1** |
| 4 | Pemutus seri: F1 dan F3 dipindah ke P1, jemput di R3; `idle_sejak` F1 lebih lama | Keduanya berjarak 3.0 → **F1** ditugaskan |
| 5 | Semua armada BERTUGAS | Permintaan tetap di Queue (`MENUNGGU`); setelah satu armada kembali IDLE, permintaan ditugaskan otomatis |
| 6 | Rute donasi P1 → M1 | 12.5 km, jalur P1–R5–M1 |
| 7 | Rute smelter P1 → S1 | 11.0 km, jalur P1–R5–S1 |
| 8 | Jalur terpendek R1 → S1 | 18.5 km, jalur R1–R3–R4–R5–S1 (bukan lewat P1, yang lebih panjang) |

Skenario uji lain yang wajib ada:
- Pesanan ganda pada barang yang sama dari dua pengguna bersamaan → hanya satu yang masuk terdepan, yang lain antre.
- Pesanan terdepan tidak dibayar lewat 2 hari → di-dequeue, pesanan berikutnya maju.
- Barang B3 tidak dapat diputuskan `TAYANG_JUAL` (409).
- Undo ditolak (409) bila barang sudah diproses pihak berikutnya.
- Restart server → isi Queue, Stack, dan Linked List sama seperti sebelum restart.

## 12. Wajib ditanyakan ke manusia (jangan putuskan sendiri)

- Menambah dependensi baru, mengganti database, atau mengubah skema di luar bagian 7.
- Menghapus node kategori atau wilayah yang masih dipakai barang (default: **tolak**; ubah hanya bila diminta).
- Memasukkan **priority queue** untuk barang urgen (pertanyaan terbuka PRD; default: **tidak** dimasukkan).
- Mengubah harga/berat/CO₂ dummy menjadi angka dari sumber nyata.
- Mengubah peran, status, atau alur yang tertulis di PRD.
- Tenggat dan jadwal demo (belum diketahui).

## 13. Format laporan akhir tiap tahap

Agent mengakhiri tiap tahap dengan laporan singkat:
1. **Tahap yang dikerjakan** dan apakah DoD terpenuhi (ya/tidak, per poin).
2. **Hasil `npm test`** (jumlah lolos/gagal).
3. **Berkas yang dibuat/diubah.**
4. **Keputusan yang agent ambil sendiri** (bila ada) dan alasannya.
5. **Hal yang masih menggantung** atau pertanyaan untuk manusia.
6. **Cara menjalankan** apa yang baru dibuat (perintah dan URL).

## 14. Gaya kode dan Git

- JavaScript modul ES, nama berkas `kebab-case`, nama kelas `PascalCase`. Komentar menjelaskan **mengapa**, terutama pada base case rekursif dan alasan kompleksitas.
- Pesan commit singkat dan berawalan tahap, misalnya `tahap-2: tambah Stack dan Queue linked beserta test`.
- Satu commit per sub-pekerjaan yang utuh; test selalu hijau pada commit yang di-push.
- Jangan commit `.env`, `*.sqlite`, atau isi `uploads/`.
