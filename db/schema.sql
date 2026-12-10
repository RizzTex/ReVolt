-- db/schema.sql — ReVolt Platform Schema
-- Finalizado di tahap 1, diperbarui tahap 3 (sesuai PRD bagian 11 + SPEC bagian 7)
-- Dependencies: express, better-sqlite3, bcryptjs, jsonwebtoken, multer
-- Baca .env dengan: node --env-file=.env

-- =============================================
-- Tabel users — akun sistem (role-based access)
-- =============================================
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,          -- hash bcrypt (rounds=10)
  role TEXT NOT NULL CHECK (role IN ('admin','petugas','driver','pengguna')),
  sub_tugas TEXT,                  -- 'posko', 'armada', atau NULL
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- =============================================
-- Tabel categories — master kategori (flat, untuk dropdown awal)
-- =============================================
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT
);

-- =============================================
-- Tabel trees_kategori — struktur tree kategori (hierarkis)
-- =============================================
CREATE TABLE IF NOT EXISTS trees_kategori (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  parent_id INTEGER,
  level INTEGER DEFAULT 0,
  is_b3 INTEGER DEFAULT 0,         -- 1 = kategori B3 (baterai litium, CRT)
  FOREIGN KEY (parent_id) REFERENCES trees_kategori(id) ON DELETE SET NULL
);

-- =============================================
-- Tabel trees_wilayah — struktur tree wilayah (hierarkis)
-- =============================================
CREATE TABLE IF NOT EXISTS trees_wilayah (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  parent_id INTEGER,
  level INTEGER DEFAULT 0,
  tipe TEXT NOT NULL CHECK (tipe IN ('kota','kecamatan','titik')),
  FOREIGN KEY (parent_id) REFERENCES trees_wilayah(id) ON DELETE SET NULL
);

-- =============================================
-- Tabel nodes — node graph (titik jemput, posko, mitra, smelter)
-- =============================================
CREATE TABLE IF NOT EXISTS nodes (
  id TEXT PRIMARY KEY,             -- e.g. 'P1', 'R1', 'M1', 'S1'
  nama TEXT NOT NULL,
  tipe TEXT NOT NULL CHECK (tipe IN ('rumah','posko','mitra','smelter')),
  region_id INTEGER,               -- FK ke trees_wilayah (tipe='titik')
  x REAL NOT NULL,                 -- koordinat untuk peta SVG
  y REAL NOT NULL,
  lat REAL,                        -- koordinat WGS84 untuk peta MapLibre
  lng REAL,
  FOREIGN KEY (region_id) REFERENCES trees_wilayah(id) ON DELETE SET NULL
);

-- =============================================
-- Tabel edges — edge graph (jarak antar node, tak berarah)
-- =============================================
CREATE TABLE IF NOT EXISTS edges (
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  jarak REAL NOT NULL CHECK (jarak >= 0),
  PRIMARY KEY (from_id, to_id),
  FOREIGN KEY (from_id) REFERENCES nodes(id) ON DELETE CASCADE,
  FOREIGN KEY (to_id) REFERENCES nodes(id) ON DELETE CASCADE
);

-- =============================================
-- Tabel items — barang e-waste yang diserahkan
-- =============================================
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  kategori_id INTEGER NOT NULL,
  judul TEXT NOT NULL,
  deskripsi TEXT,
  kondisi_pengguna TEXT NOT NULL CHECK (kondisi_pengguna IN ('berfungsi_baik','rusak_ringan','tidak_berfungsi')),
  cara_serah TEXT NOT NULL CHECK (cara_serah IN ('antar_sendiri','antar_jemput')),
  status TEXT NOT NULL DEFAULT 'DIAJUKAN' CHECK (status IN (
    'DIAJUKAN',
    'MENUNGGU_JEMPUT',
    'DIANTAR_SENDIRI',
    'DITERIMA_POSKO',
    'ANTRE_PENGECEKAN',
    'MENUNGGU_KEPUTUSAN',
    'TAYANG_JUAL',
    'DIPESAN',
    'TERJUAL',
    'DISERAHKAN',
    'SELESAI',
    'SIAP_DONASI',
    'DIDONASIKAN',
    'ANTRE_SERVICE',
    'DAUR_ULANG',
    'DIBONGKAR',
    'KOMPONEN_TERSEDIA',
    'SCAN_LOGAM',
    'LOT_LOGAM',
    'DIKIRIM_SMELTER',
    'RESIDU'
  )),
  is_b3 INTEGER DEFAULT 0,
  harga REAL,                      -- ditetapkan Admin
  usulan_harga REAL,               -- usulan Petugas
  tayang_at DATETIME,              -- saat status jadi TAYANG_JUAL
  hari_tertunda INTEGER DEFAULT 0, -- SPEC bagian 7: akumulasi hari tertunda saat pesanan aktif
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (kategori_id) REFERENCES trees_kategori(id) ON DELETE RESTRICT
);

-- =============================================
-- Tabel item_photos — foto barang (maks 5, foto pertama = utama)
-- =============================================
CREATE TABLE IF NOT EXISTS item_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL,
  url_foto TEXT NOT NULL,          -- path relatif di /uploads/
  urutan INTEGER NOT NULL,         -- 0 = utama
  is_utama INTEGER DEFAULT 0,
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
);

-- =============================================
-- Tabel inspections — hasil pengecekan Petugas Posko
-- =============================================
CREATE TABLE IF NOT EXISTS inspections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL UNIQUE, -- 1 item = 1 inspeksi
  petugas_id INTEGER NOT NULL,
  kondisi_aktual TEXT NOT NULL CHECK (kondisi_aktual IN ('berfungsi_baik','rusak_ringan','tidak_berfungsi')),
  rekomendasi TEXT NOT NULL CHECK (rekomendasi IN ('jual','service','daur_ulang')),
  usulan_harga REAL,
  foto_tambahan TEXT,              -- JSON array path foto
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
  FOREIGN KEY (petugas_id) REFERENCES users(id) ON DELETE RESTRICT
);

-- =============================================
-- Tabel decisions — keputusan Admin
-- =============================================
CREATE TABLE IF NOT EXISTS decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL UNIQUE, -- 1 item = 1 keputusan
  admin_id INTEGER NOT NULL,
  keputusan TEXT NOT NULL CHECK (keputusan IN ('TAYANG_JUAL','ANTRE_SERVICE','DAUR_ULANG')),
  harga REAL,                      -- harga final (bisa beda dari usulan)
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
  FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE RESTRICT
);

-- =============================================
-- Tabel fleets — armada (untuk penjemputan)
-- =============================================
CREATE TABLE IF NOT EXISTS fleets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  plat TEXT NOT NULL UNIQUE,
  driver_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'IDLE' CHECK (status IN ('IDLE','BERTUGAS')),
  node_id TEXT NOT NULL,           -- posisi node saat ini
  idle_sejak DATETIME,             -- SPEC bagian 7: pemutus seri penugasan
  FOREIGN KEY (driver_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (node_id) REFERENCES nodes(id) ON DELETE RESTRICT
);

-- =============================================
-- Tabel pickups — permintaan penjemputan
-- =============================================
CREATE TABLE IF NOT EXISTS pickups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL UNIQUE, -- 1 item = 1 pickup
  pengguna_id INTEGER NOT NULL,
  titik_node_id TEXT NOT NULL,
  fleet_id INTEGER,                -- armada yang ditugaskan
  status TEXT NOT NULL DEFAULT 'MENUNGGU' CHECK (status IN (
    'MENUNGGU',
    'DITUGASKAN',
    'MENUJU_LOKASI',
    'BARANG_DIAMBIL',
    'MENUJU_POSKO',
    'TIBA_DI_POSKO',
    'DIBATALKAN'
  )),
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
  FOREIGN KEY (pengguna_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (titik_node_id) REFERENCES nodes(id) ON DELETE RESTRICT,
  FOREIGN KEY (fleet_id) REFERENCES fleets(id) ON DELETE SET NULL
);

-- =============================================
-- Tabel route_stops — daftar titik singgah armada (Linked List)
-- =============================================
CREATE TABLE IF NOT EXISTS route_stops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fleet_id INTEGER NOT NULL,
  pickup_id INTEGER NOT NULL,
  urutan INTEGER NOT NULL,
  node_id TEXT NOT NULL,
  FOREIGN KEY (fleet_id) REFERENCES fleets(id) ON DELETE CASCADE,
  FOREIGN KEY (pickup_id) REFERENCES pickups(id) ON DELETE CASCADE,
  FOREIGN KEY (node_id) REFERENCES nodes(id) ON DELETE RESTRICT
);

-- =============================================
-- Tabel fleet_positions — log posisi armada (untuk simulasi peta)
-- =============================================
CREATE TABLE IF NOT EXISTS fleet_positions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fleet_id INTEGER NOT NULL,
  node_id TEXT NOT NULL,
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (fleet_id) REFERENCES fleets(id) ON DELETE CASCADE,
  FOREIGN KEY (node_id) REFERENCES nodes(id) ON DELETE RESTRICT
);

-- =============================================
-- Tabel orders — pesanan (Queue per barang/part)
-- =============================================
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER,                 -- NULL jika pesanan part
  component_id INTEGER,            -- NULL jika pesanan item
  pembeli_id INTEGER NOT NULL,
  jenis TEXT NOT NULL CHECK (jenis IN ('item','part')), -- SPEC bagian 7
  status TEXT NOT NULL DEFAULT 'MENUNGGU' CHECK (status IN (
    'MENUNGGU',
    'MENUNGGU_BAYAR',
    'DIBAYAR',
    'DISERAHKAN',
    'SELESAI',
    'DIBATALKAN',
    'EXPIRED'
  )),
  batas_bayar DATETIME,            -- 2 hari sejak jadi MENUNGGU_BAYAR
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
  FOREIGN KEY (component_id) REFERENCES components(id) ON DELETE CASCADE,
  FOREIGN KEY (pembeli_id) REFERENCES users(id) ON DELETE CASCADE
);

-- =============================================
-- Tabel partners — mitra penerima donasi
-- =============================================
CREATE TABLE IF NOT EXISTS partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  node_id TEXT NOT NULL,           -- lokasi mitra di graph
  FOREIGN KEY (node_id) REFERENCES nodes(id) ON DELETE RESTRICT
);

-- =============================================
-- Tabel donations — pencatatan donasi ke mitra
-- =============================================
CREATE TABLE IF NOT EXISTS donations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL,
  partner_id INTEGER NOT NULL,
  tanggal DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
  FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE RESTRICT
);

-- =============================================
-- Tabel service_jobs — pekerjaan service
-- =============================================
CREATE TABLE IF NOT EXISTS service_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL UNIQUE,
  petugas_id INTEGER NOT NULL,
  hasil TEXT CHECK (hasil IN ('berhasil','gagal')),
  langkah TEXT,                    -- JSON array langkah service (untuk Stack undo)
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
  FOREIGN KEY (petugas_id) REFERENCES users(id) ON DELETE RESTRICT
);

-- =============================================
-- Tabel components — komponen hasil bongkar
-- =============================================
CREATE TABLE IF NOT EXISTS components (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL,
  nama TEXT NOT NULL,
  kondisi TEXT NOT NULL CHECK (kondisi IN ('layak','tidak_layak')),
  berat REAL,
  harga REAL,
  status TEXT NOT NULL DEFAULT 'MENUNGGU_KEPUTUSAN' CHECK (status IN ('MENUNGGU_KEPUTUSAN','TAYANG_PART','TERJUAL')),
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
);

-- =============================================
-- Tabel iot_devices — perangkat IoT untuk scan logam
-- =============================================
CREATE TABLE IF NOT EXISTS iot_devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  api_key_hash TEXT NOT NULL UNIQUE, -- hash bcrypt API key
  aktif INTEGER DEFAULT 1
);

-- =============================================
-- Tabel metal_scans — hasil scan logam
-- =============================================
CREATE TABLE IF NOT EXISTS metal_scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL,
  device_id INTEGER NOT NULL,
  hasil TEXT NOT NULL CHECK (hasil IN ('logam','non_logam')),
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
  FOREIGN KEY (device_id) REFERENCES iot_devices(id) ON DELETE RESTRICT
);

-- =============================================
-- Tabel metal_lots — lot logam untuk dikirim ke smelter
-- =============================================
CREATE TABLE IF NOT EXISTS metal_lots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL,
  berat REAL NOT NULL,
  smelter_node_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'SIAP_KIRIM' CHECK (status IN ('SIAP_KIRIM','DIKIRIM','SELESAI')),
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
  FOREIGN KEY (smelter_node_id) REFERENCES nodes(id) ON DELETE RESTRICT
);

-- =============================================
-- Tabel notifications — notifikasi in-app
-- =============================================
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  pesan TEXT NOT NULL,
  dibaca INTEGER DEFAULT 0,
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- =============================================
-- Tabel activity_log — log aktivitas (untuk rebuild Stack & timeline)
-- =============================================
CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  aksi TEXT NOT NULL,              -- e.g. 'UPLOAD_ITEM', 'CREATE_PICKUP', 'INSPECTION', 'DECISION'
  data_sebelum TEXT,               -- JSON
  data_sesudah TEXT,               -- JSON
  item_id INTEGER,                 -- SPEC bagian 7: untuk rebuild Stack per item
  bisa_undo INTEGER DEFAULT 0,     -- SPEC bagian 7: 1 = bisa di-undo
  dibatalkan INTEGER DEFAULT 0,    -- SPEC bagian 7: 1 = sudah di-undo
  waktu DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE SET NULL
);

-- =============================================
-- Indeks untuk performa
-- =============================================
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_items_owner ON items(owner_id);
CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);
CREATE INDEX IF NOT EXISTS idx_items_kategori ON items(kategori_id);
CREATE INDEX IF NOT EXISTS idx_pickups_status ON pickups(status);
CREATE INDEX IF NOT EXISTS idx_fleets_status ON fleets(status);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_item ON orders(item_id);
CREATE INDEX IF NOT EXISTS idx_activity_log_user ON activity_log(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_log_item ON activity_log(item_id);

-- =============================================
-- View untuk laporan dampak
-- =============================================
CREATE VIEW IF NOT EXISTS v_donation_summary AS
SELECT
  d.status,
  COUNT(*) AS total,
  u.role
FROM items d
JOIN users u ON d.owner_id = u.id
GROUP BY d.status, u.role;