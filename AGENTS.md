# AGENTS.md — Revolt

Aturan proyek untuk semua agent. Detail lengkap ada di SPEC; berkas ini hanya penunjuk dan aturan yang tidak boleh terlewat.

## Baca dulu, sebelum menulis kode

1. `SPEC/spec_revolt.md` — spesifikasi teknis dan tahap kerja.
2. `Docs/PRD.md` — PRD v3.0 (sumber kebenaran perilaku produk).
3. `reference/revolt_prototype.html` — prototipe konsep. **Hanya referensi**, bukan sumber kebenaran.

Urutan otoritas bila bertentangan: **PRD → SPEC → prototipe.** Bila PRD dan SPEC bertentangan, hentikan pekerjaan dan lapor.

Catatan path: SPEC menulis `SPEC.md`, `docs/PRD.md`. Di repo ini artinya `SPEC/spec_revolt.md` dan `Docs/PRD.md`. `PRD.md` adalah hasil konversi dari berkas `.docx` di folder yang sama; bila `PRD.md` belum ada, minta manusia membuatnya, jangan menebak isi PRD.

## Aturan kerja

- **Satu tahap per sesi** (SPEC bagian 10). Setelah Definition of Done terpenuhi, **berhenti dan lapor** memakai format SPEC bagian 13. Jangan lanjut ke tahap berikutnya tanpa persetujuan manusia.
- Perbarui `PROGRESS.md` di akhir tiap tahap: status, keputusan yang diambil, dan hal yang menggantung.
- Bila ada hal yang tidak tercakup di PRD atau SPEC, **tanyakan**. Daftar yang wajib ditanyakan ada di SPEC bagian 12.
- Kerjakan di branch per tahap (`tahap-N`). Bila beberapa agent mengubah kode bersamaan, gunakan worktree terpisah. Jangan mengedit berkas yang sedang dikerjakan agent lain.

## Aturan keras (ringkasan SPEC bagian 3)

- Semua struktur data **ditulis sendiri** di `src/structures/` dengan node dan pointer. Dilarang memakai `Array`, `Map`, atau `Set` bawaan sebagai penyimpanan inti.
- Setiap struktur data punya unit test: kasus normal, kosong, satu elemen, dan elemen terakhir.
- Role diperiksa **di server** pada setiap endpoint, bukan hanya di frontend.
- Perubahan yang menyangkut beberapa tabel dilakukan dalam **satu transaksi**.
- Dilarang: payment gateway, chat, rating, notifikasi push, aplikasi mobile native, peta eksternal, posko kedua, dan menjual atau men-service barang B3.
- Dilarang menambah dependensi, mengubah skema di luar SPEC bagian 7, atau mengubah cakupan tanpa persetujuan manusia.
- **Dilarang menghapus atau melemahkan test** supaya tahap lolos.
- Jangan commit `.env`, `*.sqlite`, atau isi `uploads/`. Password asli tidak pernah disimpan atau dicatat.

## Perintah

```
npm install      # pasang dependensi
npm run seed     # isi data awal (idempoten)
npm start        # jalankan server
npm test         # jalankan semua unit test
```

Sebuah tahap belum selesai bila `npm test` belum hijau.

## Pembagian peran agent

| Agent | Tanggung jawab | Batas |
|---|---|---|
| **Orkestrator** | Memilih tahap berikutnya, membagi tugas, memperbarui `PROGRESS.md`, memastikan aturan "satu tahap lalu berhenti" dipatuhi | Tidak menulis kode fitur |
| **Senior Coder** | Menulis kode dan unit test sesuai SPEC untuk tahap yang sedang berjalan | Tidak mengubah SPEC/PRD; tidak mengerjakan tahap lain |
| **QA** | Menjalankan `npm test`, mencocokkan hasil dengan Definition of Done (bagian 10) dan skenario uji (bagian 11), dan menolak tahap yang belum memenuhinya | Tidak memperbaiki kode sendiri; mengembalikannya ke Senior Coder dengan daftar temuan |
| **Researcher** | Mencari referensi dan data untuk artikel dan dokumentasi (statistik e-waste, regulasi, penelitian serupa) dengan sumber yang bisa dikutip | Tidak menyentuh kode; tidak mengarang angka atau sitasi |
| **Tools caller** | Menjalankan perintah dan operasi berkas yang diminta agent lain | Tidak mengambil keputusan desain |

Keputusan akhir ada pada manusia. Laporan "selesai" dari agent bukan bukti; QA dan manusia memverifikasi sendiri dengan menjalankan test dan membuka aplikasinya.

## Format laporan akhir tiap tahap

Ikuti SPEC bagian 13: tahap dan status Definition of Done, hasil `npm test`, berkas yang berubah, keputusan yang agent ambil sendiri, hal yang menggantung, dan cara menjalankan.

## Batch yang disetujui manusia

Aturan "satu tahap lalu berhenti" boleh dilewati HANYA untuk daftar sub-tahap yang tertulis di `.hermes/workspace/TASKS.md` bagian "BATCH DISETUJUI". Setelah tiap sub-tahap: jalankan `bash scripts/gate.sh`. Bila lolos, commit dengan pesan "10D-N", lalu lanjut ke sub-tahap berikutnya di daftar. Bila gagal, atau terjadi salah satu kondisi berhenti, BERHENTI dan tulis alasannya di `.scratch/BLOCKED.md`.

Kondisi berhenti (wajib):
- gate.sh gagal
- butuh endpoint, dependensi, atau perubahan skema di luar yang disetujui di prompt
- ada pertanyaan yang jawabannya tidak ada di PRD/SPEC
- berkas di luar cakupan sub-tahap berubah
- test lama harus diubah supaya lolos
Setelah daftar batch habis, berhenti dan lapor. Jangan menambah sub-tahap sendiri.
