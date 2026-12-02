# **PRD Revolt: Platform Ekonomi Sirkular E-Waste** 

Versi 3.0 (rombak alur) · Proyek mata kuliah Struktur Data · Status: Draf 

## **1. Ringkasan produk** 

Revolt adalah aplikasi web untuk satu posko pengelolaan sampah elektronik. Warga menyerahkan barang elektronik bekas dengan mengantar sendiri atau dijemput armada. Posko memeriksa barang, lalu menyalurkannya lewat tiga program: **donasi** (barang berfungsi baik dipasang di halaman penjualan bergaya marketplace, dan didonasikan bila 15 hari tidak laku), **service perangkat** (barang yang masih bisa diperbaiki), dan **daur ulang** (barang tidak berfungsi dibongkar; komponen layak dijual sebagai part, sisanya dicatat sebagai lot logam). Ada tiga role: Pengguna, Petugas, dan Admin. PRD versi 3.0 ini merombak alur sesuai masukan terbaru dan hanya mencakup **aplikasi web** . 

### **Keputusan final** 

|Topik|Keputusan|
|---|---|
|Role|Pengguna, Petugas (karyawan), Admin|
|Posko|Satu posko dengan tiga program: donasi, service perangkat, daur<br>ulang|
|Pintu masuk barang|Antar sendiri ke posko, atau dijemput armada|
|Keputusan hasil|Petugas mencatat hasil pengecekan dan rekomendasi; Admin<br>menetapkan keputusan akhir dan menayangkan barang|
|Barang berfungsi baik|Tayang di halaman penjualan bergaya marketplace|
|Batas 15 hari|Barang tayang yang tidak laku selama 15 hari didonasikan ke mitra<br>penerima|
|Barang rusak|Bisa diperbaiki masuk service; tidak bisa diperbaiki atau tidak<br>berfungsi masuk daur ulang|
|Part komponen|Komponen layak hasil bongkar dijual di halaman part|
|Transaksi|Pesanan lewat antrean; pembayaran dikonfirmasi manual oleh<br>Admin, tanpa payment gateway|
|Pelacakan armada|Simulasi pergerakan pada graph, diperbarui tiap 3 detik|
|Peleburan logam|Dilakukan di luar aplikasi; aplikasi mencatat lot logam dan<br>merutekannya ke smelter mitra|
|IoT|Hanya endpoint API dan simulator di web; perangkat keras di luar<br>lingkup|



|Topik|Keputusan|
|---|---|
|Cakupan|Satu kota, satu posko, sekitar 10 node, dan 3 sampai 5 armada<br>dummy|



## **2. Masalah, tujuan, dan SDGs** 

**Masalah:** warga tidak tahu ke mana menyerahkan perangkat elektronik bekas. Barang yang masih berfungsi ikut terbuang, dan komponen serta logam bernilai tidak kembali ke siklus pakai. 

### **Tujuan produk** 

1. Menyediakan satu posko dan satu alur terpadu untuk donasi, service, dan daur ulang. 

2. Memudahkan penyerahan barang lewat antar sendiri atau penjemputan armada yang dapat dilacak. 

3. Memberi barang berfungsi baik kesempatan terjual, dan bila tidak laku, tetap bermanfaat lewat donasi. 

4. Mengembalikan komponen layak dan logam ke siklus pakai. 

5. Menjadi implementasi nyata dan dapat diuji dari seluruh struktur data yang diwajibkan tugas. 

### **SDGs** 

|SDG|Keterkaitan|
|---|---|
|SDG 12 (utama)|Konsumsi dan produksi bertanggung jawab, target 12.5: kurangi limbah<br>lewat daur ulang dan penggunaan kembali|
|SDG 11|Kota berkelanjutan: pengelolaan limbah kota lewat posko dan armada|
|SDG 9|Inovasi: integrasi data deteksi logam dari IoT|
|SDG 13|Aksi iklim: mengurangi kebutuhan penambangan logam baru|



## **3. Ruang lingkup** 

### **Termasuk** 

- Registrasi, login, dan akses berbasis role (3 role). 

- Upload barang dengan tampilan bergaya marketplace, pilihan antar sendiri atau antar jemput, dan pelacakan armada. 

- Konfirmasi penerimaan barang di posko dan notifikasi dalam aplikasi. 

- Pengecekan, keputusan hasil, halaman penjualan barang, halaman part komponen, dan pesanan. 

- Aturan 15 hari dan pencatatan donasi ke mitra penerima. 

- Service perangkat, bongkar komponen, penerimaan data scan logam lewat API, dan lot logam. 

- Dashboard dampak dan halaman Lab Struktur Data. 

### **Tidak termasuk** 

- Desain perangkat keras dan firmware IoT. 

- Payment gateway (pembayaran dikonfirmasi manual), chat, rating, dan notifikasi push. 

- Proses peleburan logam itu sendiri dan optimasi rute multi-armada yang rumit. 

- Aplikasi mobile native dan integrasi peta eksternal. 

### **Batasan** 

- Hanya satu posko; graph tetap memuat titik jemput, mitra penerima, dan smelter. 

- Barang B3 (baterai litium, CRT) hanya ditandai dan dicatat; tidak dijual dan tidak diservice. 

- Satu akun memiliki satu role. 

- Titik jemput dipilih dari node graph, alamat teks hanya catatan. 

## **4. Role dan hak akses** 

|Role|Deskripsi|Tugas utama|
|---|---|---|
|Pengguna|Warga, sekolah, atau komunitas|Upload barang donasi atau yang tidak terpakai,<br>minta antar jemput, lacak armada, menerima<br>konfirmasi penerimaan di posko, membeli barang<br>atau part di halaman penjualan|
|Petugas|Karyawan posko dengan dua sub-<br>tugas|**Petugas Posko:**konfirmasi penerimaan,<br>pengecekan, service, bongkar komponen, input scan<br>logam.**Petugas Armada (driver):**terima tugas<br>jemput dan perbarui status perjalanan|
|Admin|Pengelola dengan akses penuh<br>atas kegiatan posko|Menerima informasi barang dari Petugas,<br>menetapkan keputusan, menayangkan barang di<br>halaman penjualan atau part, mengonfirmasi<br>pembayaran, mengatur donasi, mengelola data<br>master dan armada|



|Aksi|Pengguna|Petugas|Admin|
|---|---|---|---|
|Upload barang|✔|||
|Minta antar jemput dan batalkan (undo)|✔|||
|Lacak armada|(miliknya)<br>✔|(tugasnya)<br>✔|(semua)<br>✔|
|Menerima konfirmasi penerimaan di posko|✔|||
|Membeli barang atau part|✔|||
|Konfirmasi penerimaan barang di posko||✔|✔|



|Aksi|Pengguna|Petugas|Admin|
|---|---|---|---|
|Pengecekan dan catat hasil dengan rekomendasi||✔|✔|
|Service, bongkar komponen, input scan logam||✔|✔|
|Menjalankan tugas jemput||(driver)<br>✔|✔|
|Menetapkan keputusan dan menayangkan barang<br>atau part|||✔|
|Konfirmasi pembayaran dan serah terima|||✔|
|Donasi ke mitra penerima|||✔|
|Kelola kategori, wilayah, graph, armada, mitra,<br>akun|||✔|
|Dashboard dampak|pribadi|posko|semua|
|Lab Struktur Data|||✔|



Admin memiliki akses penuh, sehingga dapat melakukan aksi Petugas bila diperlukan. 

## **5. Satu posko, tiga program** 

|Program|Tujuan|Barang yang<br>masuk|Dikerjakan<br>oleh|Hasil|
|---|---|---|---|---|
|Donasi|Barang<br>berfungsi baik<br>berpindah<br>tangan|Barang berfungsi<br>baik, termasuk<br>hasil service|Petugas<br>(cek), Admin<br>(tayang dan<br>donasi)|Terjual lewat halaman penjualan;<br>bila 15 hari tidak laku, didonasikan<br>ke mitra penerima|
|Service<br>perangkat|Memperbaiki<br>barang yang<br>masih bisa<br>dipakai|Barang rusak<br>yang dinilai bisa<br>diperbaiki|Petugas|Berhasil: kembali menunggu<br>keputusan untuk ditayangkan.<br>Gagal: masuk daur ulang|
|Daur ulang|Mengambil<br>kembali<br>komponen dan<br>logam|Barang tidak<br>berfungsi atau<br>service gagal|Petugas<br>(bongkar),<br>Admin (part<br>dan lot)|Komponen layak dijual sebagai<br>part; sisa bodi dicatat sebagai lot<br>logam menuju smelter; non-logam<br>jadi residu|



## **6. Alur sistem** 

Pengguna upload barang + foto → pilih cara serah │ 

- ├─ ANTAR SENDIRI → bawa barang ke posko └─ MINTA ANTAR JEMPUT → [Queue jemput] → armada IDLE terdekat (Dijkstra) 

- → driver terima tugas → daftar titik singgah [Linked List] 

- → armada bergerak, posisi tampil di peta Pengguna dan Admin → barang diambil → diantar ke posko 

Barang tiba → Petugas konfirmasi diterima → Pengguna menerima konfirmasi → [Queue pengecekan] → Petugas cek fisik, catat hasil dan rekomendasi → Admin menetapkan keputusan │ 

- ├─ BERFUNGSI BAIK → PROGRAM DONASI → halaman penjualan │ ├─ Ada pembeli → [Queue pesanan] → bayar dikonfirmasi → diserahkan → Selesai │ └─ 15 hari tanpa pembeli → didonasikan ke mitra penerima → Selesai │ ├─ BISA DIPERBAIKI → PROGRAM SERVICE → [Queue service] 

- │ ├─ Berhasil → kembali menunggu keputusan → ditayangkan 

- │ └─ Gagal → daur ulang │ 

- └─ TIDAK BERFUNGSI → PROGRAM DAUR ULANG → bongkar → daftar komponen [Linked List] ├─ Komponen layak → halaman part → dijual 

   - └─ Sisa bodi → [Queue scan] ← data dari API IoT / simulator 

      - ├─ Logam → Lot logam → rute ke smelter (Graph) └─ Non-logam → residu 

### **Status barang** 

|Status|Pemicu|Status berikutnya|
|---|---|---|
|DIAJUKAN|Pengguna memilih<br>cara serah|MENUNGGU_JEMPUT atau<br>DIANTAR_SENDIRI|
|MENUNGGU_JEMPUT /<br>DIANTAR_SENDIRI|Petugas konfirmasi<br>barang diterima|DITERIMA_POSKO, lalu<br>ANTRE_PENGECEKAN|
|ANTRE_PENGECEKAN|Petugas mencatat<br>hasil dan<br>rekomendasi|MENUNGGU_KEPUTUSAN|
|MENUNGGU_KEPUTUSAN|Admin menetapkan|TAYANG_JUAL, ANTRE_SERVICE, atau<br>DAUR_ULANG|
|TAYANG_JUAL|Pesanan masuk dan<br>dibayar|DIPESAN, TERJUAL, DISERAHKAN, SELESAI|
|TAYANG_JUAL|15 hari tanpa pembeli|SIAP_DONASI, lalu DIDONASIKAN dan<br>SELESAI|
|ANTRE_SERVICE|Petugas mencatat<br>hasil|MENUNGGU_KEPUTUSAN (berhasil) atau<br>DAUR_ULANG (gagal)|
|DAUR_ULANG|Petugas membongkar|DIBONGKAR, lalu KOMPONEN_TERSEDIA|



|Status|Pemicu|Status berikutnya|
|---|---|---|
|||dan/atau SCAN_LOGAM|
|SCAN_LOGAM|Logam terdeteksi|LOT_LOGAM, lalu DIKIRIM_SMELTER|



### **Status penjemputan** 

|Status|Pemicu|
|---|---|
|MENUNGGU|Permintaan masuk antrean|
|DITUGASKAN|Sistem memilih armada IDLE terdekat|
|MENUJU_LOKASI|Driver menerima tugas dan berangkat|
|BARANG_DIAMBIL|Driver konfirmasi barang diambil|
|MENUJU_POSKO|Armada bergerak ke posko|
|TIBA_DI_POSKO|Armada tiba; menunggu konfirmasi Petugas Posko|
|DIBATALKAN|Pengguna membatalkan sebelum MENUJU_LOKASI|



### **Aturan 15 hari dan pesanan** 

1. Hitungan 15 hari dimulai saat barang berstatus TAYANG_JUAL. 

2. Selama ada pesanan aktif yang belum selesai, hitungan ditunda. 

3. Pada hari ke-15 tanpa pembeli, sistem menandai barang SIAP_DONASI dan memberi tahu Admin. 

4. Admin memilih mitra penerima; sistem menampilkan rute dari posko ke mitra (Dijkstra) dan mencatat donasi. 

5. Pesanan masuk Queue per barang. Pesanan terdepan harus dibayar maksimal 2 hari; bila lewat, pesanan di-dequeue dan pesanan berikutnya yang diproses. 

Setiap perubahan status dicatat ke <mark>activity_log</mark> , ditambahkan ke Linked List riwayat barang, dan aksi yang dapat dibatalkan di-push ke Stack. 

## **7. Tampilan marketplace (gaya Shopee)** 

Ada dua sisi tampilan: form upload untuk Pengguna, dan halaman penjualan untuk pembeli. 

### **Form upload barang (Pengguna)** 

|Elemen|Isi|
|---|---|
|Kotak foto|Grid foto, unggah sampai 5 foto dengan drag-and-drop dan pratinjau; foto|
||pertama menjadi foto utama|
|Data barang|Judul,kategori(dropdown bertingkat dari Tree),kondisi menurut|



|Elemen|Isi|
|---|---|
||pengguna (berfungsi baik, rusak ringan, tidak berfungsi), deskripsi|
|Cara serah|Pilihan antar sendiri atau minta antar jemput, lengkap dengan titik jemput|
|Peringatan B3|Muncul otomatis bila kategori memuat baterai litium atau CRT|
|Pratinjau kartu|Menampilkan bagaimana barang terlihat sebelum dikirim|



### **Halaman penjualan (semua pengunjung)** 

|Elemen|Isi|
|---|---|
|Beranda|Pencarian, ikon kategori, grid kartu barang|
|Kartu barang|Foto utama, judul, harga, label kondisi, label khusus ("Hasil<br>service", "Sisa 5 hari")|
|Filter dan urutan|Kategori (Tree), rentang harga, kondisi; urut terbaru atau harga|
|Halaman detail|Galeri foto, harga, deskripsi, hasil pengecekan, tombol "Beli"|
|Halaman part komponen|Tampilan kartu serupa untuk komponen layak hasil bongkar|
|Pesanan saya|Status pesanan dan posisi antrean|



Harga ditetapkan Admin dengan acuan usulan Petugas. Label "Sisa N hari" menunjukkan waktu sebelum barang didonasikan. Pengunjung boleh melihat tanpa login; membeli memerlukan login sebagai Pengguna. 

## **8. Kebutuhan fungsional** 

**Modul A: Akun dan akses** 

|ID|Kebutuhan|
|---|---|
|FR-01|Pengguna dapat registrasi dan login; password di-hash|
|FR-02|Setiap halaman dan endpoint memeriksa role di sisi server|
|FR-03|Admin dapat membuat akun Petugas (Posko atau Armada) dan mengubah role|



**Modul B: Pengguna dan serah barang** 

|ID|Kebutuhan|
|---|---|
|FR-04|Pengguna mengunggah barang lewat form bergaya marketplace (judul, deskripsi,|
||sampai 5 foto, kategori, kondisi, cara serah)|
|FR-05|BarangB3 ditandai dan menampilkanperingatan|



|ID|Kebutuhan|
|---|---|
|FR-06|Pengguna dapat membatalkan aksi terakhir (undo) selama barang belum diproses|
|FR-07|Pengguna melihat timeline status barang (traversal Linked List)|
|FR-08|Pengguna menerima notifikasi dalam aplikasi saat barang dikonfirmasi diterima di<br>posko dan saat keputusan ditetapkan|
|FR-09|Pengguna melihat dampak pribadi (jumlah barang dan estimasi kg yang diselamatkan)|



### **Modul C: Antar jemput dan armada** 

|ID|Kebutuhan|
|---|---|
|FR-10|Pengguna membuat permintaan jemput: titik jemput (node graph) dan catatan alamat|
|FR-11|Permintaan masuk antrean jemput (Queue) dan menampilkan posisi antrean|
|FR-12|Sistem menugaskan armada IDLE terdekat (Dijkstra); bila tidak ada, permintaan tetap<br>menunggu|
|FR-13|Driver melihat tugas dan daftar titik singgah (Linked List); titik dapat disisipkan atau<br>dihapus|
|FR-14|Driver memperbarui status jemput sesuai tabel status penjemputan|
|FR-15|Posisi armada bergerak di peta graph, diperbarui tiap 3 detik|
|FR-16|Pengguna hanya melihat armada yang menjemput barangnya; Admin melihat semua<br>armada|
|FR-17|Saat armada tiba, Petugas Posko mengonfirmasi penerimaan dan Pengguna menerima<br>konfirmasinya|
|FR-18|Pengguna dapat membatalkan permintaan selama status belum MENUJU_LOKASI|



**Modul D: Pengecekan dan keputusan** 

|ID|Kebutuhan|
|---|---|
|FR-19|Petugas Posko melihat antrean pengecekan dan memproses yang terdepan|
|FR-20|Petugas mencatat hasil: kondisi aktual, foto tambahan, rekomendasi (jual, service,<br>atau daur ulang), dan usulan harga|
|FR-21|Admin melihat daftar MENUNGGU_KEPUTUSAN dan menetapkan keputusan akhir|
|FR-22|Admin dapat mengubah rekomendasi Petugas sebelum menetapkan|
|FR-23|Petugas dapat membatalkan langkah terakhir(undo)|



|ID|Kebutuhan|
|---|---|



### **Modul E: Penjualan, pesanan, dan donasi** 

|ID|Kebutuhan|
|---|---|
|FR-24|Halaman penjualan publik menampilkan grid kartu barang berstatus TAYANG_JUAL|
|FR-25|Filter berdasarkan kategori (Tree), harga, kondisi, dan kata kunci; urut terbaru atau<br>harga|
|FR-26|Halaman detail menampilkan galeri foto, harga, deskripsi, hasil pengecekan, dan sisa<br>hari sebelum donasi|
|FR-27|Pengguna login dapat memesan; pesanan masuk Queue per barang; barang milik<br>sendiri tidak dapat dibeli|
|FR-28|Admin mengonfirmasi pembayaran pesanan terdepan; bila lewat 2 hari tanpa bayar,<br>pesanan di-dequeue|
|FR-29|Admin mencatat serah terima di posko setelah pembayaran|
|FR-30|Pada hari ke-15 tanpa penjualan, barang ditandai SIAP_DONASI; Admin memilih mitra<br>penerima, melihat rute (Dijkstra), dan mencatat donasi|
|FR-31|Pengguna melihat halaman Pesanan saya beserta posisi antrean|



**Modul F: Service perangkat** 

|ID|Kebutuhan|
|---|---|
|FR-32|Barang yang diputuskan service masuk antrean service (Queue)|
|FR-33|Petugas mencatat langkah service dan dapat membatalkan langkah terakhir (Stack)|
|FR-34|Hasil berhasil mengembalikan barang ke MENUNGGU_KEPUTUSAN untuk<br>ditayangkan; gagal otomatis ke DAUR_ULANG|



**Modul G: Daur ulang, part, dan logam** 

|ID|Kebutuhan|
|---|---|
|FR-35|Petugas mencatat komponen hasil bongkar: tambah, ubah, hapus, cari (Linked List)|
|FR-36|Komponen layak menunggu keputusan; Admin menetapkan harga dan<br>menayangkannya di halaman part|
|FR-37|Part dijual lewat mekanisme pesanan yang sama|



|ID|Kebutuhan|
|---|---|
|FR-38|Endpoint API menerima hasil deteksi logam dari perangkat atau simulator|
|FR-39|Hasil scan masuk antrean scan dan diproses berurutan|
|FR-40|Halaman simulator scan menghasilkan data uji tanpa perangkat keras|
|FR-41|Petugas membuat lot logam dari sisa bodi; Admin memilih smelter dan melihat rute di<br>graph|
|FR-42|Barang B3 hanya dicatat dan ditandai; tidak dapat ditayangkan atau dijual|



### **Modul H: Admin dan dampak** 

|ID|Kebutuhan|
|---|---|
|FR-43|Admin mengelola Tree kategori dan Tree wilayah|
|FR-44|Admin mengelola node dan edge graph (posko, titik jemput, mitra penerima, smelter)|
|FR-45|Admin mengelola armada dan memantau semuanya pada satu peta|
|FR-46|Admin mengelola daftar mitra penerima donasi|
|FR-47|Dashboard dampak: barang per program, terjual, didonasikan, kg logam, estimasi CO₂<br>(dihitung rekursif per cabang Tree)|
|FR-48|Halaman Lab Struktur Data untuk demo dan pengujian|



## **9. Struktur data yang dipakai** 

Semua struktur ditulis sendiri tanpa library bawaan. Struktur memuat logika aktif di memori, sedangkan database menyimpan data permanen. Saat server start, data dimuat dari database ke struktur, dan setiap perubahan disimpan kembali. 

|Struktur|Dipakai di fitur|Operasi|Alasan pemilihan|
|---|---|---|---|
|Stack|Undo upload, permintaan jemput,<br>pesanan, langkah pengecekan, service,<br>dan bongkar|push, pop, peek,<br>isEmpty|LIFO cocok untuk<br>membatalkan aksi<br>terakhir|
|Queue|Antrean jemput, pengecekan, service,<br>pesanan per barang, scan logam|enqueue, dequeue,<br>front, size, tampilkan|FIFO menjamin<br>keadilan layanan|
|Linked List|Titik singgah rute driver (singly);<br>riwayat perjalanan barang (doubly);<br>daftar komponen hasil bongkar|insert<br>awal/tengah/akhir,<br>delete, search,<br>traversal|Ukuran dinamis,<br>sisip dan hapus<br>tanpa menggeser<br>data|
|Rekursif|Penelusuran Tree,total berat dan CO₂|fungsi dengan base|Data bertingkat|



|Struktur|Dipakai di fitur|Operasi|Alasan pemilihan|
|---|---|---|---|
||per cabang, jumlah barang per kategori,<br>pencarian kategori|case|alami ditelusuri<br>rekursif|
|Tree|Kategori barang (Elektronik →<br>Komputer → Laptop); wilayah (Kota →<br>Kecamatan → Titik)|insert, delete, search,<br>DFS, BFS|Hubungan induk-<br>anak yang<br>hierarkis|
|Graph|Node: titik jemput, posko, mitra<br>penerima, smelter. Edge: jarak. Dipakai<br>untuk armada terdekat, rute jemput,<br>rute ke mitra, rute ke smelter, dan<br>pergerakan armada|tambah node/edge,<br>BFS, Dijkstra,<br>adjacency list|Memodelkan<br>jaringan dan<br>mencari jalur<br>terpendek|
|Database|Akun, barang, foto, pesanan, armada,<br>donasi, lot, log|CRUD, relasi, transaksi|Data persisten<br>dan multi-user|



### **Kelebihan dan keterbatasan** 

|Struktur|Kelebihan|Keterbatasan|
|---|---|---|
|Stack|Undo sederhana, O(1)|Hanya elemen teratas yang bisa diakses|
|Queue|Adil dan teratur|Tidak bisa melompati antrean (kecuali priority<br>queue)|
|Linked List|Sisip dan hapus fleksibel|Akses acak O(n), memori ekstra untuk pointer|
|Rekursif|Kode ringkas untuk data<br>bertingkat|Risiko stack overflow bila terlalu dalam, lebih boros<br>memori|
|Tree|Hierarkis, pencarian<br>terstruktur|Tidak cocok untuk relasi silang antar kategori|
|Graph|Memodelkan jaringan dan<br>rute|Implementasi kompleks, Dijkstra tidak untuk bobot<br>negatif|
|Database|Persisten, multi-user|Butuh koneksi, lebih lambat dari memori|



### **Aturan penugasan armada** 

1. Ambil permintaan terdepan dari Queue jemput. 

2. Jalankan Dijkstra dari posisi setiap armada IDLE ke titik jemput. 

3. Pilih armada dengan jarak terkecil; bila sama, pilih yang lebih dulu IDLE. 

4. Ubah status armada menjadi BERTUGAS dan permintaan menjadi DITUGASKAN. 

5. Bila tidak ada armada IDLE, permintaan tetap di Queue dan dicoba lagi saat ada armada yang selesai. 

## **10. Rancangan API** 

|Endpoint|Role|Fungsi|
|---|---|---|
|POST /api/auth/login|Semua|Login dan terima token sesi|
|POST /api/items|Pengguna|Upload barang beserta foto|
|POST /api/undo|Pengguna, Petugas|Pop aksi terakhir dari Stack|
|POST /api/pickups|Pengguna|Buat permintaan jemput|
|GET /api/fleet/positions|Pengguna, Petugas, Admin|Posisi armada (disaring sesuai<br>role)|
|PATCH /api/pickups/:id/status|Petugas Armada|Ubah status jemput|
|POST /api/items/:id/receive|Petugas Posko|Konfirmasi barang diterima di<br>posko|
|POST<br>/api/queues/inspection/next|Petugas Posko|Dequeue dan mulai pengecekan|
|POST /api/items/:id/inspection|Petugas Posko|Simpan hasil dan rekomendasi|
|POST /api/items/:id/decision|Admin|Tetapkan keputusan dan harga|
|GET /api/showcase|Publik|Daftar barang tayang dengan<br>filter|
|GET /api/showcase/:id|Publik|Detail barang|
|GET /api/parts|Publik|Daftar part komponen|
|POST /api/orders|Pengguna|Pesan barang atau part|
|POST /api/orders/:id/confirm|Admin|Konfirmasi pembayaran|
|POST /api/items/:id/donate|Admin|Catat donasi ke mitra penerima|
|POST /api/items/:id/service|Petugas Posko|Catat hasil service|
|POST<br>/api/items/:id/components|Petugas Posko|Tambah komponen hasil<br>bongkar|
|POST /api/iot/scan|Perangkat atau simulator|Kirim hasil deteksi logam|
|POST /api/lots|Petugas Posko|Buat lot logam|
|GET /api/impact|Pengguna, Petugas, Admin|Statistik dampak sesuai role|
|GET /api/lab/:struktur|Admin|Data dan operasi untuk Lab|



### **Kontrak endpoint scan logam** 

Payload: <mark>device_id</mark> , <mark>item_id</mark> , <mark>hasil</mark> (logam atau non-logam), <mark>waktu</mark> . Setiap <mark>device_id</mark> terdaftar di database dan wajib menyertakan API key; permintaan tanpa key valid ditolak. Hasil yang valid dienqueue ke antrean scan, lalu disimpan ke <mark>metal_scans</mark> saat di-dequeue. Halaman simulator memakai endpoint yang sama, sehingga perangkat sungguhan kelak dapat dipasang tanpa mengubah aplikasi. 

## **11. Rancangan data** 

|Tabel|Kolom utama|
|---|---|
|users|id, nama, email, password_hash, role, sub_tugas|
|categories|id, parent_id, nama|
|regions|id, parent_id, tipe, nama|
|nodes|id, nama, tipe (rumah, posko, mitra, smelter), region_id, x, y|
|edges|from_id, to_id, jarak|
|items|id, owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah,<br>status, is_b3, harga, tayang_at|
|item_photos|id, item_id, url_foto, urutan, is_utama|
|inspections|id, item_id, petugas_id, kondisi_aktual, rekomendasi, usulan_harga,<br>waktu|
|decisions|id, item_id, admin_id, keputusan, harga, waktu|
|fleets|id, nama, plat, driver_id, status (IDLE, BERTUGAS), node_id|
|pickups|id, item_id, pengguna_id, titik_node_id, fleet_id, status, waktu|
|route_stops|id, fleet_id, pickup_id, urutan, node_id|
|fleet_positions|id, fleet_id, node_id, waktu|
|orders|id, item_id atau component_id, pembeli_id, status, batas_bayar, waktu|
|partners|id, nama, node_id|
|donations|id, item_id, partner_id, tanggal|
|service_jobs|id, item_id, petugas_id, hasil|
|components|id, item_id, nama, kondisi, berat, harga, status|
|iot_devices|id, nama, api_key_hash, aktif|
|metal_scans|id, item_id, device_id, hasil, waktu|
|metal_lots|id,berat,smelter_node_id,status|



|Tabel|Kolom utama|
|---|---|
|notifications|id, user_id, pesan, dibaca, waktu|
|activity_log|id, user_id, aksi, data_sebelum, waktu|



## **12. Halaman per role** 

|Role|Halaman|
|---|---|
|Publik|Halaman penjualan · Detail barang · Halaman part komponen · Login dan<br>registrasi|
|Pengguna|Dashboard · Upload barang · Barang saya (timeline) · Minta antar<br>jemput · Lacak armada (peta) · Notifikasi · Pesanan saya|
|Petugas Posko|Konfirmasi penerimaan · Antrean pengecekan · Form hasil pengecekan ·<br>Antrean service · Bongkar komponen · Simulator scan logam · Lot logam|
|Petugas Armada|Tugas jemput · Daftar titik singgah · Ubah status perjalanan · Peta rute|
|Admin|Menunggu keputusan · Kelola tayangan barang dan part · Pesanan dan<br>pembayaran · Siap donasi · Master data (kategori, wilayah, graph, mitra)<br>· Armada dan peta · Pengguna · Dashboard dampak · Lab Struktur Data|



## **13. Lab Struktur Data dan pengujian** 

Halaman khusus Admin agar dosen dapat menguji setiap struktur langsung tanpa membaca kode. 

|Struktur|Yang dapat diuji di Lab|Hasil yang diharapkan|
|---|---|---|
|Stack|Tombol push dan pop dengan isi stack<br>tampil|Elemen terakhir yang masuk keluar<br>lebih dulu|
|Queue|Tombol enqueue dan dequeue|Elemen pertama yang masuk dilayani<br>lebih dulu|
|Linked List|Insert awal, tengah, akhir; delete; search;<br>tampilan kotak dan panah|Urutan dan pointer benar setelah<br>setiap operasi|
|Tree|Expand kategori, tambah dan hapus node,<br>hasil DFS dan BFS|Traversal sesuai urutan hierarki|
|Rekursif|Hitung total berat atau CO₂ pada satu<br>cabang|Hasil sama dengan penjumlahan<br>manual|
|Graph|Pilih asal dan tujuan; jalur Dijkstra disorot|Jarak total minimum, jalur sesuai edge|



Setiap kelas struktur data memiliki unit test otomatis: kasus normal, struktur kosong, satu elemen, dan elemen terakhir. 

## **14. Kebutuhan non-fungsional dan teknologi** 

|Aspek|Kebutuhan|
|---|---|
|Keamanan|Password di-hash, validasi role di server, validasi input dan tipe file<br>foto, API key untuk perangkat IoT|
|Konkurensi|Dua pengguna tidak boleh memesan atau memproses barang yang<br>sama bersamaan; gunakan transaksi database atau penguncian|
|Konsistensi|Struktur di memori disinkronkan dengan database; dimuat ulang saat<br>server start|
|Pelacakan armada|Polling tiap 3 detik cukup; WebSocket opsional|
|Penjadwalan|Pemeriksaan aturan 15 hari dan batas bayar berjalan terjadwal<br>(misalnya tiap jam)|
|Responsif|Dapat dipakai di ponsel, terutama oleh Pengguna dan driver|
|Teknologi|Rekomendasi: Node.js (Express) atau Python (Flask), database MySQL<br>atau PostgreSQL, peta graph digambar dengan SVG. Pilih satu bahasa<br>yang paling dikuasai tim|



## **15. Kriteria keberhasilan** 

1. Keenam struktur data dan koneksi database multi-user berfungsi dan dapat didemokan. 2. Pengguna dapat upload barang lewat form bergaya marketplace dan melihat armada bergerak di peta. 

3. Dijkstra memilih armada IDLE terdekat dengan benar pada minimal 5 skenario uji. 

4. Barang berfungsi baik tampil di halaman penjualan, dapat dipesan lewat antrean, dan setelah 15 hari tanpa pembeli dapat dicatat sebagai donasi. 

5. Jalur service dan daur ulang berjalan dari awal sampai akhir, termasuk part komponen dan lot logam. 

6. Pengguna, Petugas, dan Admin hanya dapat mengakses halaman dan endpoint miliknya. 

7. Laporan memuat fungsi, operasi, alasan pemilihan, dan perbandingan tiap struktur. 

## **16. Rencana pengerjaan** 

|Tahap|Pekerjaan|Hasil|
|---|---|---|
|1|Database dan login 3 role|Skema dan autentikasi berjalan|
|2|Kelas Stack, Queue, Linked List, Tree, Graph beserta|Struktur data teruji|



|Tahap|Pekerjaan|Hasil|
|---|---|---|
||unit test||
|3|Form upload gaya marketplace, konfirmasi<br>penerimaan, antrean pengecekan|Alur masuk barang berjalan|
|4|Antar jemput, penugasan armada, simulasi<br>pergerakan di peta|Fitur armada berjalan|
|5|Keputusan Admin, halaman penjualan, pesanan,<br>aturan 15 hari, donasi|Program donasi lengkap|
|6|Service, bongkar komponen, halaman part|Program service dan daur ulang|
|7|API scan logam, simulator, lot logam|Alur logam berjalan|
|8|Dashboard dampak dan Lab Struktur Data|Halaman demo siap|
|9|Pengujian menyeluruh dan laporan|Dokumen akhir dan demo|



Jika waktu terbatas, tahap 7 dan 8 dikerjakan paling akhir; tahap 1 sampai 6 sudah memenuhi seluruh persyaratan struktur data. 

## **17. Risiko dan mitigasi** 

|Risiko|Dampak|Mitigasi|
|---|---|---|
|Cakupan membesar karena ada<br>marketplace dan armada|Proyek terlambat|Tanpa payment gateway, pembayaran<br>manual; armada bergerak per node tanpa<br>GPS|
|Struktur di memori tidak sinkron<br>dengan database|Data hilang atau<br>ganda|Muat dari database saat start, simpan<br>setiap perubahan|
|Dua pembeli memesan barang<br>yang sama|Pesanan ganda|Queue per barang dan transaksi database|
|Aturan 15 hari tidak berjalan|Barang tidak<br>pernah<br>didonasikan|Penjadwal berkala dan tombol manual<br>untuk Admin|
|Tidak ada perangkat IoT saat<br>demo|Fitur scan tidak<br>tampil|Simulator memakai endpoint yang sama|
|Struktur data sulit diuji dosen|Nilai berkurang|Lab Struktur Data dan unit test|



## **18. Pertanyaan terbuka** 

1. Bahasa pemrograman dan database yang akan dipakai. 

2. Tenggat pengerjaan dan jadwal demo. 

3. Apakah priority queue (barang urgen) dimasukkan sebagai fitur tambahan. 

4. Siapa saja contoh mitra penerima donasi untuk data dummy (sekolah, panti, komunitas). 

