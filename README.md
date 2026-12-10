# ReVolt — Platform Ekonomi Sirkular E-Waste

Aplikasi web untuk satu posko pengelolaan sampah elektronik. Warga menyerahkan barang
elektronik bekas — antar sendiri atau dijemput armada — lalu posko memeriksa dan
menyalurkannya lewat tiga program: **donasi**, **service perangkat**, dan **daur ulang**.

Proyek mata kuliah **Struktur Data** (S1 Pendidikan Teknologi Informasi, Unesa).
Node.js + Express + SQLite (`better-sqlite3`), frontend HTML/JS murni tanpa framework.
Seluruh struktur data — Stack, Queue, Singly/Doubly Linked List, N-ary Tree,
Graph + Dijkstra, MinHeap — **ditulis sendiri** di `src/structures/`, tanpa
`Array`/`Map`/`Set` sebagai penyimpanan inti.

![Beranda ReVolt](Docs/screenshots/10a-beranda-900.png)

---

## Fitur per peran

| Peran | Kemampuan |
|---|---|
| **Pengguna** | Unggah barang (foto, kategori, kondisi), minta jemput, lacak armada, pesan barang layak pakai, notifikasi, undo |
| **Petugas posko** | Konfirmasi penerimaan, antrean pengecekan (FIFO), form cek, service perangkat, bongkar komponen, simulator scan logam, lot logam |
| **Driver** | Tugas jemput, atur titik singgah, ubah status perjalanan, peta rute 2D/3D |
| **Admin** | Keputusan barang, pesanan & konfirmasi bayar, donasi 15 hari, master data, penugasan armada, dashboard dampak, Lab Struktur Data |
| **Publik** | Beranda marketplace, detail barang, daftar part |

---

## Tangkapan layar

**Marketplace publik**

![Beranda](Docs/screenshots/10a-beranda-900.png)
![Detail barang](Docs/screenshots/10a-detail-900.png)
![Daftar part](Docs/screenshots/10a-part-900.png)

**Pengguna & petugas posko**

![Unggah barang](Docs/screenshots/10b-upload-900.png)
![Konfirmasi posko](Docs/screenshots/10d-petugas-konfirmasi-900.png)
![Antrean pengecekan](Docs/screenshots/10d-petugas-pengecekan-900.png)
![Simulator scan logam](Docs/screenshots/10d-petugas-scan-simulator-900.png)

**Driver & admin**

![Tugas driver](Docs/screenshots/10d-driver-tugas-900.png)
![Keputusan admin](Docs/screenshots/10e-admin-keputusan-900.png)
![Armada & peta admin](Docs/screenshots/10e-admin-armada-900.png)
![Dashboard dampak](Docs/screenshots/10e-admin-dampak-900.png)
![Lab struktur data](Docs/screenshots/10f-lab-900.png)

**Peta interaktif MapLibre + Three.js** — kotak `fill-extrusion` per node
(posko hijau, rumah biru, mitra ungu, smelter merah) dan truk `truck.glb` sebagai custom layer:

![Peta 2D](Docs/screenshots/10g-map-2d-900.png)
![Peta 3D](Docs/screenshots/10g-map-3d-900.png)

Peta driver dengan 10 node dan truk `truck.glb`:

![Peta driver 3D](Docs/screenshots/10g-driver-peta-3d.png)

**Mobile 390 px**

<p>
  <img src="Docs/screenshots/10a-beranda-390.png" alt="Beranda mobile" width="240">
  <img src="Docs/screenshots/10b-upload-390.png" alt="Unggah mobile" width="240">
</p>

Screenshot lain ada di [`Docs/screenshots/`](Docs/screenshots/); dibuat ulang dengan
`bash scripts/collect-screenshots.sh`.

---

## Struktur data yang ditulis sendiri

| Berkas | Isi | Dipakai untuk |
|---|---|---|
| `singly-linked-list.js` | SinglyLinkedList (head/tail) | Daftar komponen per barang |
| `doubly-linked-list.js` | DoublyLinkedList (prev/next) | Riwayat dua arah |
| `queue.js` | Queue berbasis linked list | Antrean cek, pesanan, scan |
| `stack.js` | Stack berbasis linked list | Undo aksi (LIFO) |
| `tree.js` | N-ary Tree + DFS/BFS | Kategori barang, wilayah |
| `graph.js` | Graph adjacency list + **Dijkstra (MinHeap custom)** | Rute armada & donasi |
| `recursion.js` | Fungsi rekursif (berat, CO₂, cek B3) | Dashboard dampak |

Tiap struktur punya unit test untuk empat kasus wajib: **normal, kosong, satu elemen,
elemen terakhir**.

---

## Alur utama

```
DIAJUKAN → DITERIMA_POSKO → ANTRE_PENGECEKAN → MENUNGGU_KEPUTUSAN
   → TAYANG_JUAL | ANTRE_SERVICE | DAUR_ULANG | DONASI | RESIDU
```

Barang yang tayang tapi tak terjual 15 hari otomatis jadi `SIAP_DONASI`.

Penjemputan: pengguna minta jemput → admin menugaskan armada (manual/auto) → rute
dihitung Dijkstra (armada → titik jemput → posko) → armada bergerak tiap 3 detik →
`MENUJU_LOKASI` → `BARANG_DIAMBIL` → `TIBA_DI_POSKO`.

Role diperiksa **di server** pada setiap endpoint (`verifyToken` + `checkRole`), dan
perubahan multi-tabel dibungkus satu `db.transaction()`.

---

## Progres pengerjaan

| Tahap | Pekerjaan |
|---|---|
| 0 | Inisialisasi repo, `Docs/PRD.md`, `.env.example` |
| 1 | Skema DB, seed, login/registrasi, middleware role |
| 2 | 7 struktur data + unit test 4 kasus wajib |
| 3 | Upload, konfirmasi posko, antrean cek, keputusan admin, undo |
| 4 | Penjemputan, penugasan armada, simulasi gerak (Dijkstra) |
| 5 | Penjualan, pesanan, aturan 15 hari, donasi |
| 6 | Service perangkat, bongkar komponen, halaman part |
| 7 | Scan logam (IoT), simulator, lot ke smelter |
| 8 | Dashboard dampak + Lab Struktur Data |
| 9 | Pengujian menyeluruh (376 test) |
| 10.S | Pemulihan kepatuhan struktur data |
| 10.0 | Fondasi frontend: API.md, login 4 role, nav, beranda |
| 10A | Marketplace publik (466 test) |
| 10B | Halaman pengguna (506 test) |
| 10C | Peta & pelacakan armada versi SVG (527 test) |
| 10D | Halaman petugas posko + driver |
| 10E | Halaman admin lengkap |
| 10F | Lab Struktur Data interaktif |
| 10EF-FIX | Perbaikan hasil QA |
| BUGFIX-6/7 | Bug alur jemput/assign/keputusan, kondisi setelah service |
| 10G | Peta interaktif MapLibre GL JS + Three.js (**582 test**) |

Riwayat dan keputusan per tahap: [PROGRESS.md](PROGRESS.md).

---

## Menjalankan

Prasyarat: Node.js 20 LTS+.

```bash
npm install
cp .env.example .env
npm run seed     # idempoten
npm start        # http://localhost:3000
npm test         # semua unit test
bash scripts/gate.sh   # gagal bila fail != 0 atau cancelled != 0
```

Status terakhir: **582 test, 582 pass, 0 fail, 0 cancelled** (106 suite).

Akun contoh (password `revolt123`): `admin@revolt.test`, `petugas.posko@revolt.test`,
`driver1..4@revolt.test`, `pengguna1..2@revolt.test`.
**Hanya untuk pengembangan lokal — jangan dipakai di produksi.**

---

## Akses dari perangkat lain (XAMPP/LAN)

```bash
sudo bash scripts/setup-xampp.sh 10.205.0.0/16   # ganti subnet sesuai `ip -4 route`
```

Server Node harus tetap berjalan. Detail di [Docs/XAMPP.md](Docs/XAMPP.md).

---

## Struktur repo

```
SPEC/SPEC.md, SPEC/spec_tahap10_ui.md   spesifikasi
Docs/PRD.md                             PRD v3.0 (sumber kebenaran produk)
Docs/API.md                             daftar endpoint + contoh curl
Docs/screenshots/                       bukti tangkapan layar
PROGRESS.md                             riwayat & keputusan tiap tahap
db/                                     schema.sql + seed.js
src/structures/                         7 struktur data buatan sendiri
src/services/                           logika layanan
src/memory.js                           muat DB ke struktur saat start
src/server.js                           entry point + 85 endpoint
public/                                 halaman per role, vendor peta, truck.glb
test/                                   26 berkas unit test
scripts/                                gate.sh, setup-xampp.sh, collect-screenshots.sh
uploads/                                foto unggahan (isi tidak di-commit)
```

---

## Keputusan teknis penting

1. Struktur data ditulis sendiri; `Map` hanya boleh jadi indeks bantu, bukan penyimpanan inti.
2. Role dicek di server pada setiap endpoint, bukan disembunyikan di frontend.
3. Undo, konfirmasi posko, dan keputusan admin berjalan dalam satu transaksi.
4. JWT di cookie **httpOnly**, bukan localStorage.
5. `better-sqlite3` 13.2.0 (versi 11 tidak kompatibel dengan Node 26).
6. `--test-concurrency=1` karena semua test berbagi satu port dan satu file SQLite.
7. `GraphMap` façade: `<svg>` pakai renderer SVG lama, `<div>` pakai MapLibre —
   migrasi peta selesai tanpa mengubah satu pun test lama.
8. Kotak node dan truk sengaja dibesarkan: peta 10 node ~12 km pada zoom 12 (~38 m/px).

## Yang menggantung

- Faktor CO₂ masih konstanta kasar di `.env`, belum bersumber dari penelitian.
- Style tile `tiles.openfreemap.org` butuh internet; tanpa jaringan peta jatuh ke latar
  polos sementara kotak 3D dan armada tetap tampil.
- Belum diuji beban: banyak driver memantau armada bersamaan.

---

Kode proyek mata kuliah. Peta memakai [MapLibre GL JS](https://maplibre.org/) (BSD-3),
[Three.js](https://threejs.org/) (MIT), dan data [OpenFreeMap](https://openfreemap.org/) /
OpenStreetMap.
