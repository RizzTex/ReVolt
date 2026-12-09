# ReVolt — Platform Ekonomi Sirkular E-Waste

Aplikasi web untuk satu posko pengelolaan sampah elektronik. Warga menyerahkan barang
elektronik bekas (antar sendiri atau dijemput armada); posko memeriksa lalu menyalurkannya
lewat tiga program: **donasi**, **service perangkat**, dan **daur ulang**.

Proyek mata kuliah Struktur Data (S1 Pendidikan Teknologi Informasi, Unesa).
Implementasi memakai Node.js + Express, SQLite (`better-sqlite3`), HTML/JS murni, dan
seluruh struktur data (Stack, Queue, Linked List, Tree, Graph, MinHeap) ditulis sendiri
di `src/structures/`.

## Prasyarat

- Node.js 20 LTS atau lebih baru
- npm

## Perintah

```bash
npm install      # pasang dependensi (perintah bawaan npm; tidak ada skrip kustom)
cp .env.example .env   # siapkan konfigurasi lokal
npm run seed     # isi data awal (idempoten)
npm start        # jalankan server (http://localhost:3000)
npm test         # jalankan semua unit test (node:test)
```

`npm install` adalah perintah bawaan npm, jadi sengaja **tidak** didefinisikan sebagai
skrip di `package.json`: skrip bernama `install` akan dijalankan otomatis oleh siklus
`npm install` dan menyebabkan rekursi.

## Struktur repo

```
SPEC/SPEC.md                  spesifikasi teknis
Docs/PRD.md                   PRD v3.0 (sumber kebenaran perilaku produk)
reference/revolt_prototype.html   prototipe konsep (referensi saja)
db/                           schema.sql + seed.js
src/structures/               struktur data buatan sendiri
src/services/                 logika layanan
src/routes/                   endpoint HTTP
src/middleware/               auth + role
src/memory.js                 muat DB ke struktur saat start
src/server.js                 entry point server
public/                       halaman per role
test/                         unit test
uploads/                      foto unggahan (isi tidak di-commit)
```

## Akun contoh (hanya untuk pengembangan)

Dibuat oleh `npm run seed`. Password semua akun contoh adalah `revolt123`.

| Email | Role |
|---|---|
| admin@revolt.test | Admin |
| petugas.posko@revolt.test | Petugas (Posko) |
| driver1@revolt.test … driver4@revolt.test | Petugas (Armada) |
| pengguna1@revolt.test, pengguna2@revolt.test | Pengguna |

> **Peringatan:** password contoh ini hanya untuk pengembangan lokal. Jangan dipakai di
> lingkungan produksi, dan jangan menuliskan kredensial asli ke dalam repo.

## Akses melalui XAMPP dari perangkat lain

Untuk XAMPP Linux, jalankan `npm start`, lalu pasang reverse proxy Apache:

```bash
sudo bash scripts/setup-xampp.sh 10.205.0.0/16
```

Ganti subnet sesuai hasil `ip -4 route`. Buka `http://localhost/` di komputer
server, atau `http://10.205.53.220/` dari HP/laptop satu Wi-Fi (ganti dengan IP
komputer saat ini). Server Node harus tetap berjalan. Petunjuk pemasangan,
firewall, dan pemulihan konfigurasi ada di [Docs/XAMPP.md](Docs/XAMPP.md).

## Status pengerjaan

Lihat `PROGRESS.md`. Pekerjaan dilakukan satu tahap per sesi sesuai SPEC bagian 10.
