# ReVolt melalui XAMPP dan Wi-Fi lokal

ReVolt berjalan dengan Node.js + SQLite. Apache XAMPP meneruskan semua request
HTTP port 80 ke ReVolt pada `127.0.0.1:3000`, mengikuti [konfigurasi reverse proxy
Apache](https://httpd.apache.org/docs/2.4/howto/reverse_proxy.html).
Repo tetap di folder proyek; `htdocs` tidak perlu diisi salinan repo.
URL frontend, API, cookie login, dan foto tetap berasal dari satu alamat.

## Pemasangan XAMPP Linux

XAMPP harus tersedia di `/opt/lampp`. Dari folder repo:

1. Jalankan `npm start` di terminal tersendiri dan biarkan berjalan. `.env` harus
   memakai `PORT=3000`. Jika ini instalasi baru, ikuti langkah `npm install`,
   pembuatan `.env`, dan `npm run seed` di README terlebih dahulu.
2. Cari subnet Wi-Fi lewat `ip -4 route`. Pada komputer yang dikonfigurasi
   9 Desember 2026, subnetnya `10.205.0.0/16` dan IP-nya `10.205.53.220`.
3. Pasang konfigurasi dan izinkan HTTP dari subnet Wi-Fi:

   ```bash
   sudo bash scripts/setup-xampp.sh 10.205.0.0/16
   ```

   Ganti subnet sesuai jaringan saat ini. Skrip membuat backup di
   `/opt/lampp/etc/revolt-backup.XXXXXXXX/`, memasang
   `/opt/lampp/etc/extra/httpd-revolt.conf`, menambahkan satu `Include` ke
   `/opt/lampp/etc/httpd.conf`, memvalidasi konfigurasi, lalu me-reload/start
   Apache. Menjalankannya ulang tidak menggandakan `Include`.
   Jika validasi atau pemeriksaan backend melalui port 80 gagal, konfigurasi
   Apache dikembalikan. Jika UFW aktif, skrip mengizinkan TCP 80 hanya dari
   subnet yang diberikan. Tanpa argumen subnet, firewall tidak diubah.

## Mengakses aplikasi

- Komputer server: <http://localhost/>.
- HP/laptop lain pada Wi-Fi yang sama: <http://10.205.53.220/>.
- Untuk mengecek koneksi: <http://10.205.53.220/api/public/health>.

Gunakan `http://` untuk konfigurasi demo LAN ini. `localhost` pada HP menunjuk
ke HP tersebut. IP komputer bisa berubah ketika Wi-Fi berubah atau DHCP
memberikan alamat baru; cek dengan `ip -brief -4 address`. Sambungkan kedua
perangkat ke jaringan yang sama dan gunakan IP Wi-Fi terbaru.

## Menjalankan kembali dan pemeriksaan

Konfigurasi Apache tersimpan setelah reboot, tetapi backend Node perlu
dijalankan kembali. Di folder repo, jalankan `npm start`; di terminal lain:

```bash
sudo /opt/lampp/lampp startapache
curl --noproxy '*' http://localhost/api/public/health
```

- Jika muncul `503`, pastikan `npm start` masih berjalan di port 3000.
- Jika halaman XAMPP masih tampil, periksa `sudo /opt/lampp/bin/apachectl -S`;
  virtual host port 80 harus menggunakan `httpd-revolt.conf`. Konfigurasi ini
  ditujukan untuk XAMPP dengan port 80 yang belum dipakai virtual host lain.
- Jika server bisa diakses sendiri tetapi HP tidak bisa, periksa subnet di
  `sudo ufw status`, VPN, dan isolasi perangkat pada Wi-Fi tamu/hotspot.
- `.env` untuk HTTP lokal memakai mode development (jangan set
  `NODE_ENV=production`, karena cookie login production memerlukan HTTPS).
- Dashboard XAMPP pada root port 80 digantikan beranda ReVolt. MySQL XAMPP
  tidak diperlukan oleh ReVolt; database aplikasi tetap memakai SQLite.

## Mengembalikan konfigurasi Apache

Pilih folder backup yang dicetak skrip. Contoh perintah (ganti `XXXXXXXX`):

```bash
sudo cp -p /opt/lampp/etc/revolt-backup.XXXXXXXX/httpd.conf /opt/lampp/etc/httpd.conf
sudo /opt/lampp/bin/apachectl -t
sudo /opt/lampp/bin/apachectl -k graceful
```

Jika backup memuat `httpd-revolt.conf` dari pemasangan terdahulu, pulihkan juga
berkas itu ke `/opt/lampp/etc/extra/httpd-revolt.conf` sebelum validasi/reload.
Untuk menghapus izin firewall yang dibuat untuk contoh jaringan ini:

```bash
sudo ufw delete allow from 10.205.0.0/16 to any port 80 proto tcp
```
