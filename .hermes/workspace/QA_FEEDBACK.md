# QA_FEEDBACK.md — QA ROUND 2: Sub-tahap 10A Halaman Part Publik

**Tanggal**: 2026-12-07
**Agent**: luna (QA / Security Auditor)
**Branch**: `tahap-10-0`
**Scope**: `public/parts.html`, `public/js/nav.js`, `src/server.js`, `src/services/service.js`, `src/services/sales.js`, `test/tahap10a-parts.test.js`

## STATUS: PASS

Dua blocker ronde 1 sudah diperbaiki dan diverifikasi ulang dengan eksekusi nyata:

1. **B3 part tidak bisa dipesan** — `POST /api/orders {jenis:'part'}` kini 409 untuk item-B3, kategori-B3, dan ancestor-B3; tidak ada order row dibuat. Dicek pada salinan DB (bukan `revolt.sqlite` yang berjalan).
2. **Nav mobile saat login** — drawer 390px kini menampilkan Beranda + Part + link role; logged-out tetap Beranda/Part/Login/Daftar; desktop Part `aria-current="page"`.

`npm test`: **466 pass, 0 fail, 0 cancelled, 0 skipped**. Tidak ada kode diubah oleh QA.

---

## 1. Hasil `npm test` (nyata)

```
ℹ tests 466
ℹ suites 81
ℹ pass 466
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 32977.051105
```

Test baru `test/tahap10a-parts.test.js` dijalankan terpisah: 12/12 pass, 0 skipped, durasi ~2.7 s. Kasus 8.1/8.2/8.3 benar-benar memanggil endpoint dan menghitung `orders` sebelum/sesudah:

```
✔ 8.1 Part B3 via item.is_b3=1: pesanan ditolak 409, tidak ada order row
✔ 8.2 Part B3 via kategori is_b3=1: pesanan ditolak 409, tidak ada order row
✔ 8.3 Part B3 via ancestor kategori B3: pesanan ditolak 409, tidak ada order row
✔ 8.4 Part non-B3 tetap bisa dipesan (sanity)
```

Tidak ada `skip`/`todo`/`cancelled`.

## 2. Bukti B3 order rejection (DB salinan, terisolasi)

Skenario: `sqlite3 revolt.sqlite ".backup ..."`, lalu fixture item-B3 / kategori 13 (B3) / kategori anak 77777 dari 13 (`is_b3=0`), semua komponen `TAYANG_PART`; login `pengguna1`, POST tiap komponen. Server dijalankan pada port 3101 dengan `DB_PATH` salinan.

```json
{
  "before": 0,
  "results": {
    "itemB3":     {"status": 409, "body": {"error": "Part B3 tidak dapat dipesan"}},
    "katB3":      {"status": 409, "body": {"error": "Part B3 tidak dapat dipesan"}},
    "ancestorB3": {"status": 409, "body": {"error": "Part B3 tidak dapat dipesan"}},
    "legacyComp4":{"status": 409, "body": {"error": "Part B3 tidak dapat dipesan"}},
    "normal":     {"status": 201, "body": {"order": {"jenis": "part", "component_id": 8}}}
  },
  "orderCountAfter": 1,
  "orderRows": [{"jenis": "part", "component_id": 8}]
}
```

Hanya part non-B3 yang menghasilkan order row. Salinan DB dihapus setelah uji; `revolt.sqlite` yang berjalan tetap `SELECT COUNT(*) FROM orders` = **0** (tidak ada order tertinggal).

Server-side: cek B3 ada di route (`src/server.js:357-377`, walk ancestor via DB) dan di service (`src/services/sales.js:292-315`). Cek route menutup jalur HTTP yang dipakai; `createOrder` hanya dipanggil dari route itu (`grep createOrder src/`).

## 3. Bukti API & halaman publik (port 3000)

```
GET /api/parts          -> 200  ids [3,2,1]  (id 4 B3 absen; tiap row is_b3=0)
GET /api/parts/4        -> 404  {"error":"Part tidak ditemukan atau tidak tayang"}
GET /api/parts/99999    -> 404  {"error":"Part tidak ditemukan atau tidak tayang"}
GET /parts.html         -> 200
```

## 4. Nav (browser nyata, 390px & 1280px)

```
desktop logged-out : href=/parts.html aria-current=page visible=true
mobile logged-out  : Beranda:/  Part:/parts.html  Login:/login.html  Daftar:/register.html   (drawer visible)
mobile logged-in   : Beranda:/  Part:/parts.html  Lab Struktur Data:/lab.html              (admin; drawer visible)
mobile logged-in   : Beranda:/  Part:/parts.html  Dashboard Pengguna (Segera hadir)         (pengguna)
desktop logged-in  : nav-parts aria-current=page visible=true
```

`aria-current` kini juga ada di drawer mobile (`Part` = `page` saat di `/parts.html`). Minor: link Login/Daftar di drawer tidak ber-`aria-current` — bukan halaman aktif, non-blocking.

## 5. UI parts.html (browser nyata)

| Cek | Hasil |
|---|---|
| Normal | 3 kartu, ringkasan "Menampilkan 3 komponen."; kartu: "LCD Panel 14 inci Demo / Dari: Demo Laptop Bongkar / Rp 420.000 / Layak pakai / 0.30 kg" |
| Loading | `#state-loading` tampil, teks "Memuat daftar komponen…", grid tersembunyi; setelah data masuk grid tampil 3 kartu |
| Empty | `#state-empty` tampil, "Belum ada komponen yang cocok" + "Belum ada komponen yang dijual saat ini. Silakan kembali lagi nanti." |
| Error | `#state-error` tampil, "Gagal memuat komponen" + "Layanan sedang sibuk" + tombol "Coba lagi" (semua Indonesia) |
| Retry | klik "Coba lagi" → 3 kartu tampil, error hilang |
| Teks rusak | `undefined` / `null` / `[object Object]` / `NaN` tidak ada di body pada semua state |
| JS error | `window.__errs` kosong (error + unhandledrejection) di semua state |
| Overflow 390 | `scrollWidth=390`, `innerWidth=390` (normal/loading/empty/error) |
| Overflow 1280 | `scrollWidth=1280`, grid 4 kolom 268px |

## 6. Cakupan diff

```
M public/js/nav.js
M src/server.js
M src/services/sales.js
M src/services/service.js
?? public/parts.html
?? test/tahap10a-parts.test.js
```

Sesuai scope sub-tugas. Tidak ada dependensi baru, tidak ada halaman lain disentuh, tidak ada test lama dilemahkan/dihapus. Artefak QA (`.scratch/qa2-b3-isolated.mjs`) dihapus setelah uji.

## 7. Temuan non-blocking

1. `test/tahap10a-parts.test.js:271-283` — kasus **8.4 "Part non-B3 tetap bisa dipesan"** hanya mengecek jumlah order sebelum/sesudah dan **tidak pernah POST order**. Judul menyesatkan; ganti dengan POST nyata + assert 201 (seperti bukti manual di atas) atau hapus.
2. Cek B3 terduplikasi di `src/server.js` dan `src/services/sales.js`; `sales.js` memakai memory tree (bisa basi untuk kategori baru) sedangkan route memakai walk DB. Aman saat ini karena route selalu dijalankan lebih dulu, tapi rawan drift — satukan ke satu helper DB-walk bila disederhanakan.
3. `_isB3()` di `service.js` memeriksa kategori awal dua kali (query langsung + loop ancestor); redundan, bukan bug.

**STATUS: PASS** — kedua blocker ronde 1 tertutup, Definition of Done sub-tugas terpenuhi. Non-blocking di atas boleh masuk backlog, tidak menghalangi close.
