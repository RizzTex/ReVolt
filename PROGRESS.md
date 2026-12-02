# PROGRESS — ReVolt

Diperbarui oleh Orkestrator/QA di akhir tiap tahap. Satu tahap per sesi (SPEC bagian 10).
Status: `belum mulai` · `dikerjakan` · `selesai` · `ditolak QA`.

| Tahap | Pekerjaan | Definition of Done | Status |
|---|---|---|---|
| 0 | Inisialisasi repo, `package.json`, struktur folder, `Docs/PRD.md`, `reference/`, `.env.example`, README | `npm install` dan `npm test` berjalan (boleh 0 test) | dikerjakan |
| 1 | `schema.sql`, `seed.js`, login/registrasi, middleware role | Tiga role bisa login; endpoint role salah → 403; test 3 role lolos | belum mulai |
| 2 | Semua kelas struktur data + unit test | `npm test` hijau; tiap kelas 4 jenis kasus; tidak ada Array/Map/Set sebagai penyimpanan inti | belum mulai |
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

## Keputusan yang diambil (tahap 0)

1. `npm install` tidak didefinisikan sebagai skrip `install` di `package.json` karena npm
   menjalankan lifecycle `install` otomatis → akan rekursi. `npm install` tetap berfungsi
   sebagai perintah bawaan.
2. Dependensi belum dipasang; `package.json` kosong dari dependensi sampai tahap 1.
3. `test/smoke.test.js` menguji keberadaan kerangka proyek (bukan test kosong palsu) agar
   `npm test` benar-benar menjalankan sesuatu dan langsung gagal bila struktur rusak.

## Hal yang menggantung

- Konfirmasi manusia: apakah dependensi SPEC bagian 2 (Express, better-sqlite3, bcryptjs,
  jsonwebtoken, multer, dotenv) boleh dipasang pada tahap 1.
- Tenggat dan jadwal demo belum diketahui (SPEC bagian 12).
