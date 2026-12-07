# QA_FEEDBACK.md — QA ROUND 1: Halaman Detail Barang Publik

**Tanggal**: 2026-12-07
**Agent**: luna (QA / Security Auditor)
**Branch**: tahap-10-0
**Scope**: `public/detail.html`, `GET /api/showcase/:id`, B3/status rejection, test suite

## STATUS: PASS (dengan temuan non-blocking)

Semua requirement fungsional terpenuhi dan diverifikasi dengan eksekusi nyata. Tidak ada kegagalan test, tidak ada celah keamanan kritis. Tiga cacat kecil di bawah harus diperbaiki di round berikutnya, bukan alasan menolak tahap.

---

## 1. Test Suite

```
$ npm test
ℹ tests 454
ℹ suites 80
ℹ pass 454
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
exit 0
```

Test detail di `test/tahap10a-seed.test.js` (14 pass) — 3.1 valid 200, 3.2 B3 404, 3.3 random 404, 3.4 DIPESAN 404, 3.5 SIAP_DONASI 404.

**Catatan**: 3.4 dan 3.5 mencetak `[test] Skip 3.4: tidak ada item DIPESAN di seed` lalu `return` — assertion 404 tidak pernah dieksekusi. Test terlihat hijau tanpa benar-benar menguji. Perbaiki dengan INSERT fixture sementara seperti pola 3.2.

## 2. Bukti curl mentah (server port 3000, sudah berjalan)

```
=== valid /api/showcase/42
{"id":42,...,"judul":"Laptop Gaming ASUS ROG","status":"TAYANG_JUAL","is_b3":0,"harga":7500000,
 "kategori_nama":"Laptop","photos":[{"url_foto":"/img/demo/laptop.svg","is_utama":1}],
 "inspection":{...},"service_jobs":[],"sisa_hari":12}
HTTP 200

=== B3 kategori /api/showcase/64   (is_b3=0, kategori_id=15 "Baterai & Power Bank")
{"error":"Barang tidak ditemukan atau tidak tayang"}   HTTP 404

=== B3 flag /api/showcase/65       (is_b3=1, kategori non-B3)
{"error":"Barang tidak ditemukan atau tidak tayang"}   HTTP 404

=== non-TAYANG_JUAL /api/showcase/1 (status MENUNGGU_JEMPUT)
{"error":"Barang tidak ditemukan atau tidak tayang"}   HTTP 404

=== random /api/showcase/999999999
{"error":"Barang tidak ditemukan atau tidak tayang"}   HTTP 404

=== non-numeric /api/showcase/abc
{"error":"Barang tidak ditemukan atau tidak tayang"}   HTTP 404
```

Fixture 64/65 dihapus setelah uji; DB kembali 7 TAYANG_JUAL, 54 MENUNGGU_JEMPUT. `/api/showcase` = 7 item, tanpa id 64/65.

Jalur B3 di service terbukti dua arah: flag item (`item.is_b3===1`) dan flag kategori (`trees_kategori.is_b3===1`) — keduanya 404 walau status TAYANG_JUAL.

## 3. Verifikasi UI (browser, id=42)

| State | Hasil |
|---|---|
| Judul/harga/kondisi | "Laptop Gaming ASUS ROG" / "Rp 7.500.000" / badge "Berfungsi baik" |
| Kategori | "Kategori: Laptop" |
| Sisa hari | badge "Sisa 12 hari" (tayang 2026-12-04, LISTING_DAYS 15 → 12) |
| Deskripsi | tampil penuh |
| Foto | `/img/demo/laptop.svg` tampil, thumbnail 1, border hijau |
| Hasil service | badge "Hasil service" muncul untuk item dengan `service_jobs.hasil='berhasil'` (fixture id=68) |
| Foto rusak | `naturalWidth=0` → placeholder "Belum ada foto" tampil, thumbnail disembunyikan (fixture id=69) |
| Tanpa foto | placeholder tampil, `img.src` kosong (fixture id=66) |
| Belum login | "Login untuk beli" → `/login.html?next=%2Fdetail.html%3Fid%3D42` |
| Login role `pengguna` | tombol `disabled` "Segera hadir" |
| Login role `admin` | teks "Hanya pengguna yang dapat membeli", tanpa aksi |
| id=1 / id=999999999 | kartu "Barang tidak ditemukan" + pesan server, konten disembunyikan |
| id=abc / tanpa id | kartu "Barang tidak ditemukan" + "ID barang tidak valid." |
| `undefined`/`null`/`[object Object]`/`NaN` di body | tidak ada di semua state |
| Mobile 390px | `scrollWidth=390`, tanpa overflow horizontal, sticky CTA tidak menutupi baris terakhir saat scroll maksimum (baris bawah 579.9 < buy top 616.9) |

XSS: fixture judul `<img src=x onerror=window.__xss=1>` dan deskripsi `<script>window.__xss2=1</script>` dirender sebagai teks; `#detail-title img` / `#detail-description script` = 0 node; `window.__xss` dan `window.__xss2` tetap undefined.

## 4. Temuan non-blocking (wajib diperbaiki round berikut)

1. **`public/detail.html:299` double-escape judul tab.** `document.title = escapeHtml(titleEl.textContent) + ' — ReVolt'` menghasilkan tab "Set Kabel &amp; Charger Lengkap — ReVolt". `textContent` sudah aman; pakai `titleEl.textContent` langsung.
2. **`public/detail.html:184` double-escape `alt`.** `mainImg.alt = escapeHtml(...)` membuat screen reader membaca entitas (`&amp;`). Set `alt` sebagai teks biasa.
3. **`public/detail.html:330-333` race fallback foto.** Listener `error` dipasang setelah `setMainPhoto()` menetapkan `src`. Untuk gambar 404 dari cache, event bisa selesai sebelum listener terpasang. Pasang listener sekali di awal (sebelum `src`), dan re-arm setiap `setMainPhoto()`.

## 5. Temuan di luar scope round ini (pre-existing, belum di-commit)

- `db/seed.js` (mtime 02:35, bukan perubahan round ini) menambahkan blok yang **menghapus permanen** semua item berkategori B3 beserta `decisions`/`inspections`/`service_jobs`/`item_photos` setiap `npm run seed`. Seed idempoten seharusnya hanya melewati pembuatan, bukan menghapus data. Jalankan di DB berisi data nyata = kehilangan data. Harus dihapus atau digerbangi flag eksplisit.
- `public/index.html` (mtime 02:22) menambah filter nama kategori via regex `/baterai|power bank|tv tabung|\bcrt\b/i`. Redundan — server sudah memfilter item B3 — dan rapuh terhadap nama kategori. Di luar scope "hanya detail.html".

## 6. Kesimpulan

Requirement round 1 terpenuhi: route `/detail.html?id=N`, foto + fallback, judul/harga/kondisi, badge "Hasil service" bila ada service berhasil, "Sisa N hari", kategori, deskripsi, kembali ke beranda, pesan ramah untuk B3/status lain/id tak dikenal, aturan beli sesuai role, tanpa implementasi order. `npm test` 454/454 hijau. **PASS**, dengan 3 perbaikan kecil pada `detail.html` dan 1 perbaikan kualitas test (3.4/3.5 skip senyap). Item bagian 5 harus diputuskan manusia sebelum `npm run seed` dijalankan pada DB non-test.
