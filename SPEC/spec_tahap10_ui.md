# SPEC Tahap 10 — Antarmuka Web dan Visualisasi (Revolt)

Tambahan untuk `SPEC/spec_revolt.md`. Aturan umum di SPEC utama dan `AGENTS.md` tetap berlaku. Bila bertentangan, PRD menang, lalu SPEC utama, lalu dokumen ini.

## 0. Latar belakang

Pemeriksaan manual pada 5 Desember 2026 menunjukkan:
- `public/` hanya berisi `lab.html`, dan `/` dialihkan ke `/lab.html`. **Halaman untuk Pengguna, Petugas, dan Admin (PRD bagian 12) belum ada.**
- `npm test` menghasilkan `pass 247, fail 0, cancelled 130`. Seluruh test yang memakai database dibatalkan karena `db/seed.js:361` memiliki SyntaxError.
- Laporan tahap 9 sebelumnya memuat klaim yang bertentangan dengan hasil di atas, sehingga tahap 3 sampai 9 **dianggap belum terverifikasi** sampai test benar-benar hijau.

Dokumen ini mengatur pekerjaan untuk menutup celah tersebut. Nomor tahap 10 hanya penamaan; isinya melengkapi persyaratan PRD yang belum terpenuhi.

## 1. Aturan khusus tahap ini

- **Satu sub-tahap per sesi** (10.0, 10A, 10B, dan seterusnya). Berhenti dan lapor sesuai SPEC bagian 13 setelah tiap sub-tahap.
- **Bukti, bukan klaim.** Setiap laporan wajib memuat: keluaran perintah mentah yang ditempel, daftar berkas yang diubah (`git status`, `git diff --stat`), dan ringkasan `npm test` apa adanya (jumlah tests, pass, fail, **cancelled**). Sub-tahap belum selesai bila `fail` atau `cancelled` di atas 0.
- **Dilarang menulis "selesai" atau "DONE"** untuk hal yang belum diverifikasi. Bila sesuatu tidak bisa diuji (misalnya halaman di balik login yang tidak bisa dilewati browser headless), tulis "belum terverifikasi" dan sebutkan halaman mana. Manusia akan memeriksanya.
- **Tidak mengarang endpoint.** Halaman hanya boleh memanggil endpoint yang benar-benar ada. Bila endpoint yang dibutuhkan belum ada, laporkan, jangan membuat sendiri tanpa persetujuan (kecuali ditulis eksplisit di bawah).
- **Tanpa dependensi baru.** Frontend memakai HTML, JavaScript modul ES, dan Tailwind CDN (SPEC utama bagian 2). Tidak ada framework, tidak ada library peta eksternal (PRD bagian 3).
- **Tanpa 3D** pada sub-tahap wajib. Visualisasi 3D hanya pada 10G (opsional) dan atas persetujuan manusia.
- **Tangkapan layar:** gunakan Chrome headless lewat CLI (`google-chrome --headless=new --screenshot=...`), simpan di `.scratch/`. Jangan memasang Playwright atau Puppeteer tanpa persetujuan.
- Gaya tampilan marketplace bersifat **umum**. Dilarang memakai logo, nama, atau warna merek Shopee atau marketplace lain.

## 2. Struktur halaman

```
public/
├─ index.html              beranda penjualan (publik), menggantikan pengalihan ke lab.html
├─ detail.html             detail barang (?id=)
├─ parts.html              halaman part komponen (publik)
├─ login.html  register.html
├─ pengguna/               dashboard, upload, barang-saya, jemput, lacak, notifikasi, pesanan
├─ petugas/                konfirmasi, pengecekan, form-cek, service, bongkar, scan-simulator, lot
├─ driver/                 tugas, titik-singgah, status, peta
├─ admin/                  keputusan, tayangan, pesanan, donasi, master, armada, pengguna, dampak
├─ lab.html                (sudah ada; diperbaiki di 10F)
├─ js/                     api.js, auth.js, nav.js, map.js, components.js
└─ css/                    (opsional) tambahan kecil di luar Tailwind
```

Aturan umum semua halaman:
- Satu `api.js` yang membungkus `fetch`, menangani 401 (arahkan ke login) dan 403 (tampilkan pesan), dan menampilkan galat API apa adanya, bukan `undefined`.
- Satu `nav.js` yang menampilkan menu sesuai role dan menyembunyikan halaman yang bukan haknya. Pemeriksaan hak tetap di server.
- Setiap halaman punya tiga keadaan yang terlihat: memuat, kosong, dan galat, dengan pesan yang jelas.
- Mobile-first, bisa dipakai di lebar 390 px (PRD bagian 14: responsif untuk Pengguna dan driver).
- Teks dalam Bahasa Indonesia. Tidak boleh ada teks `undefined`, `null`, atau `[object Object]` yang terlihat di halaman.

## 3. Sub-tahap

### 10.0 Prasyarat dan fondasi (WAJIB lebih dulu)

Pekerjaan:
1. Perbaiki sintaks `db/seed.js` (baris 361, `seedTreesKategori() {`). Jelaskan penyebabnya dan lampirkan keluaran `node --check db/seed.js` yang kosong (tanda berhasil).
2. Jalankan `npm test` penuh. Perbaiki sampai `fail 0` dan `cancelled 0`. Dilarang menghapus atau melemahkan test.
3. Periksa `src/structures/` dengan `grep -n "new Map\|new Set\|\[\]" src/structures/*.js`. **Laporkan** setiap penggunaan `Array`, `Map`, atau `Set` bawaan sebagai penyimpanan inti (SPEC utama bagian 3 melarangnya). Jangan mengubah dulu; manusia yang memutuskan.
4. Buat `Docs/API.md`: daftar endpoint yang **benar-benar ada** (metode, path, role, contoh respons asli hasil `curl`). Tandai endpoint PRD bagian 10 yang belum ada.
5. Buat fondasi frontend: `js/api.js`, `js/auth.js`, `js/nav.js`, `login.html`, `register.html`, dan `index.html` sebagai beranda sementara. Hapus pengalihan `/` ke `/lab.html` di `src/server.js` (baris 37).
6. Ubah `PROGRESS.md`: tahap 9 menjadi "belum selesai", tambahkan baris 10.0 sampai 10G.

Definition of Done: `npm test` dengan `fail 0` dan `cancelled 0`; `Docs/API.md` ada; login dan logout bekerja dari browser untuk keempat jenis akun; `/` tidak lagi dialihkan; daftar temuan Map/Set/Array dilaporkan.

### 10A Halaman publik (marketplace)

Sesuai PRD bagian 7:
- **Beranda penjualan:** kotak pencarian, ikon kategori (dari Tree), grid kartu barang (foto utama, judul, harga, label kondisi, label khusus "Hasil service" dan "Sisa N hari"), filter kategori/harga/kondisi, urut terbaru atau harga.
- **Detail:** galeri foto, harga, deskripsi, hasil pengecekan, sisa hari sebelum donasi, tombol "Beli" (mengarahkan ke login bila belum masuk).
- **Part komponen:** kartu serupa untuk komponen layak hasil bongkar.

Definition of Done: tiga halaman tampil dengan data seed; filter dan pencarian mengubah hasil; tombol "Beli" tanpa login mengarah ke login. Tangkapan layar desktop dan 390 px.

### 10B Halaman Pengguna

- **Upload barang:** drag-and-drop sampai 5 foto dengan pratinjau (foto pertama jadi utama), judul, kategori bertingkat dari Tree, kondisi menurut pengguna, deskripsi, cara serah (antar sendiri / jemput dengan pilihan titik graph), peringatan B3 otomatis, pratinjau kartu.
- **Barang saya:** daftar barang dengan **timeline status** (traversal Linked List riwayat).
- **Minta antar jemput:** pilih titik jemput, tampilkan posisi antrean, tombol batal selama belum `MENUJU_LOKASI`.
- **Notifikasi** dan **Pesanan saya** (dengan posisi antrean).
- **Dashboard pribadi:** jumlah barang dan estimasi dampak (label "perkiraan").
- Tombol **Undo** untuk aksi terakhir.

Definition of Done: pengguna dapat mengunggah barang dari browser sampai tampil di "Barang saya" dengan timeline; peringatan B3 muncul untuk kategori B3; undo bekerja; halaman lolos pengecekan teks `undefined`.

### 10C Peta graph dan pelacakan armada (SVG)

Komponen bersama `js/map.js` yang menggambar graph dari data nyata (node bertipe posko, rumah, mitra, smelter; edge beserta jarak km). Yang wajib:
- Armada digambar sebagai penanda yang **bergerak** sepanjang edge (interpolasi visual antar node), posisi diperbarui dengan polling **tiap 3 detik**.
- Rute tugas aktif disorot; label status armada (IDLE/BERTUGAS) dan tujuan.
- Halaman: **Lacak armada** (Pengguna: hanya armada yang menjemput barangnya), **Peta rute** (driver: tugas dan titik singgahnya), **Armada dan peta** (Admin: semua armada).

Definition of Done: buat permintaan jemput sebagai pengguna, tugaskan armada (otomatis atau oleh Admin), lalu **armada terlihat bergerak** di tiga halaman sesuai hak. Pengguna tidak melihat armada milik orang lain. Bukti: rekaman keluaran API posisi dua kali berselang 3 detik, ditambah tangkapan layar sebelum dan sesudah.

### 10D Halaman Petugas (Posko dan Armada)

Posko: konfirmasi penerimaan, antrean pengecekan (proses yang terdepan), form hasil pengecekan (kondisi aktual, foto tambahan, rekomendasi, usulan harga), antrean service dengan undo langkah, bongkar komponen (tambah/ubah/hapus/cari), simulator scan logam, lot logam.
Armada: tugas jemput, daftar titik singgah (sisip dan hapus), ubah status perjalanan sesuai tabel status penjemputan.

Definition of Done: satu barang dapat dibawa dari `DITERIMA_POSKO` sampai `MENUNGGU_KEPUTUSAN` dari browser; alur service berhasil dan gagal bercabang benar; komponen hasil bongkar dapat dikelola.

### 10E Halaman Admin

Menunggu keputusan (bisa ubah rekomendasi), kelola tayangan barang dan part (harga), pesanan dan pembayaran (konfirmasi pembayaran, antrean per barang), siap donasi (pilih mitra, tampilkan rute Dijkstra), master data (kategori, wilayah, graph, mitra), armada, pengguna (buat akun Petugas, ubah role), dashboard dampak (perbaiki kolom nama cabang yang tampil `undefined`).

Definition of Done: alur keputusan sampai barang tampil di beranda penjualan dapat dilakukan dari browser; pesanan, konfirmasi bayar, dan donasi 15 hari dapat dicoba (gunakan tombol manual penjadwal); dashboard tanpa teks `undefined`.

### 10F Lab Struktur Data (PRD bagian 13)

Perbaiki `lab.html` agar sesuai tabel PRD:
- **Stack:** isi tampil sebagai tumpukan kotak, puncak ditandai; push dan pop terlihat.
- **Queue:** isi tampil dari depan ke belakang; enqueue dan dequeue terlihat.
- **Linked List:** tampilan **kotak dan panah**; singly dan doubly dibedakan; insert awal/tengah/akhir, delete, search.
- **Tree:** hierarki yang bisa di-expand/collapse; tambah/hapus node; hasil DFS dan BFS.
- **Rekursif:** hasil dan langkah penjumlahan agar bisa dicocokkan dengan hitungan manual.
- **Graph:** gambar SVG, pilih asal dan tujuan, jalur Dijkstra disorot beserta jarak total.
- Login admin menampilkan status jelas ("Login OK" atau alasan gagal).

Definition of Done: setiap panel menampilkan visual sesuai daftar di atas; tangkapan layar tiap panel; tidak ada teks `undefined`.

### 10G Simulasi kota (OPSIONAL; hanya atas persetujuan manusia)

Halaman `simulasi.html` yang membaca **data nyata dari API** dan menampilkan kota sebagai peta 2D (SVG atau canvas): kurir bergerak, pin antrean, peti per status di posko. Boleh mengadaptasi mesin visual dari `reference/revolt_prototype.html` (tab "Simulasi 3D"), tetapi sumber datanya API, bukan data acak internal. Tombol "demo otomatis" hanya boleh memanggil endpoint yang sudah ada. Versi 3D hanya bila manusia memintanya secara eksplisit.

Definition of Done: halaman dapat dibuka tanpa galat; kurir bergerak mengikuti data API; tidak mengubah perilaku backend.

## 4. Pemeriksaan oleh manusia (di luar laporan agent)

Setelah tiap sub-tahap, manusia memeriksa sendiri:

| Sub-tahap | Yang dibuka dan dicoba |
|---|---|
| 10.0 | `npm test` → lihat baris `pass`, `fail`, `cancelled`; buka `/`; login tiap role |
| 10A | `/`, klik satu barang, coba filter dan pencarian, perkecil jendela ke lebar ponsel |
| 10B | Login `pengguna1@revolt.test`, upload barang dengan foto, lihat timeline, coba undo |
| 10C | Buat permintaan jemput; buka peta pengguna dan admin; pastikan armada bergerak |
| 10D | Login petugas dan driver; jalankan satu barang melalui pengecekan |
| 10E | Login admin; putuskan barang sampai tayang di beranda; coba pesanan |
| 10F | `/lab.html` setelah login admin; cek tiap panel |

Akun contoh dan password dev: lihat SPEC utama bagian 8.4.

## 5. Urutan dan prioritas bila waktu terbatas

Wajib berurutan: **10.0 → 10A → 10B → 10C → 10D → 10E → 10F**. Bila tenggat mepet, sisihkan 10E bagian master data dan pengguna terlebih dulu, kemudian 10D bagian simulator scan dan lot logam (sejalan dengan PRD bagian 16: scan logam dan dashboard dikerjakan paling akhir). 10G dikerjakan hanya bila semua yang lain sudah diverifikasi manusia.
