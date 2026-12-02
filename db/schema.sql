-- db/schema.sql — ReVolt Platform Schema
-- Finalizado di tahap 1 (SPEC bagian 10)
-- Dependencies: express, better-sqlite3, bcryptjs, jsonwebtoken, multer
-- Baca .env dengan: node --env-file=.env
-- Tidak gunakan dotenv secara langsung di kode; gunakan process.env yang sudah di-set

-- =============================================
-- Tabel users — akun sistem (role-based access)
-- =============================================
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,          -- hash bcrypt (rounds=10)
  role TEXT NOT NULL CHECK (role IN ('admin','petugas','driver','pengguna')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- =============================================
-- Tabel categories — klasifikasi jenis barang e-waste
-- =============================================
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT
);

-- =============================================
-- Tabel trees_kategori — struktur tree kategori
-- Setiap node punya pointer ke parent (NULL = root)
-- Digunakan untuk hierarki jenis sampah
-- =============================================
CREATE TABLE IF NOT EXISTS trees_kategori (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  parent_id INTEGER,
  level INTEGER DEFAULT 0,
  FOREIGN KEY (parent_id) REFERENCES trees_kategori(id) ON DELETE SET NULL
);

-- =============================================
-- Tabel trees_wilayah — struktur tree wilayah
-- Representasi geografis/polisial area penampungan
-- Setiap node punya pointer ke parent (NULL = root)
-- =============================================
CREATE TABLE IF NOT EXISTS trees_wilayah (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  parent_id INTEGER,
  level INTEGER DEFAULT 0,
  FOREIGN KEY (parent_id) REFERENCES trees_wilayah(id) ON DELETE SET NULL
);

-- =============================================
-- Tabel armada — armada pengumpulan/simpan
-- =============================================
CREATE TABLE IF NOT EXISTS armada (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plat_kendaraan TEXT NOT NULL UNIQUE,
  jenis TEXT NOT NULL CHECK (jenis IN ('pickup', 'truck')),
  status TEXT DEFAULT 'tersedia',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- =============================================
-- Tabel mitra — mitra/SMK yang bekerja sama
-- =============================================
CREATE TABLE IF NOT EXISTS mitra (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  alamat TEXT,
  telepon TEXT,
  tipe TEXT NOT NULL CHECK (tipe IN ('smelter','daur_ulang','service')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- =============================================
-- Tabel iot_devices — perangkat IoT untuk tracking
-- Setiap perangkat punya key yang terverifikasi di server
-- =============================================
CREATE TABLE IF NOT EXISTS iot_devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_key TEXT NOT NULL UNIQUE,   -- key yang dikirim dari perangkat
  status TEXT DEFAULT 'offline',
  last_seen DATETIME,
  mitra_id INTEGER,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE SET NULL
);

-- =============================================
-- Tabel devices — catatan perangkat yang terdaftar per pengguna
-- =============================================
CREATE TABLE IF NOT EXISTS devices (
  user_id INTEGER NOT NULL,
  mitra_id INTEGER,
  device_key TEXT NOT NULL,
  PRIMARY KEY (user_id, device_key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE SET NULL
);

-- =============================================
-- Tabel donations — riwayat donasi/serahkan barang
-- =============================================
CREATE TABLE IF NOT EXISTS donations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kategori_id INTEGER,
  mitra_id INTEGER,
  armada_id INTEGER,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','accepted','recycled','donated')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  solved_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (kategori_id) REFERENCES trees_kategori(id) ON DELETE SET NULL,
  FOREIGN KEY (mitra_id) REFERENCES mitra(id) ON DELETE SET NULL,
  FOREIGN KEY (armada_id) REFERENCES armada(id) ON DELETE SET NULL
);

-- =============================================
-- Tabel orders — pesanan (Queue-based, aturan 15 hari)
-- =============================================
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  donation_id INTEGER,
  status TEXT DEFAULT 'active' CHECK (status IN ('active','completed','expired','cancelled')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  expired_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (donation_id) REFERENCES donations(id) ON DELETE SET NULL
);

-- Indeks untuk performa query role & email
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_donations_status ON donations(status);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

-- View untuk laporan dampak (digunakan di dashboard)
CREATE VIEW IF NOT EXISTS v_donation_summary AS
SELECT
  d.status,
  COUNT(*) AS total,
  u.role
FROM donations d
JOIN users u ON d.user_id = u.id
GROUP BY d.status, u.role;
