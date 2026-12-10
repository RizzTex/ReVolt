// db/seed.js — Seed data awal idempoten untuk ReVolt
// Jalankan dengan: node --env-file=.env db/seed.js

import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DB_PATH = process.env.DB_PATH || './revolt.sqlite';
const SALT_ROUNDS = Number(process.env.BCRYPT_ROUNDS) || 10;

// --- Koneksi DB ---
const db = new Database(DB_PATH, { verbose: console.log });

// --- Fungsi hash password ---
async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

// --- Eksekusi schema.sql ---
const schemaPath = resolve(process.cwd(), 'db/schema.sql');
const schemaSql = readFileSync(schemaPath, 'utf8');
db.exec(schemaSql);

// Migrasi aman untuk DB lama yang belum punya kolom lat/lng.
// Diekspor agar test tidak menduplikasi DDL.
export function ensureGeoColumns(database) {
  const cols = new Set(database.prepare('PRAGMA table_info(nodes)').all().map((c) => c.name));
  if (!cols.has('lat')) database.exec('ALTER TABLE nodes ADD COLUMN lat REAL');
  if (!cols.has('lng')) database.exec('ALTER TABLE nodes ADD COLUMN lng REAL');
}

ensureGeoColumns(db);
console.log('[seed] Schema database diterapkan.');

// --- Helper: idempoten insert ---
function insertIfNotExists(table, checkSql, checkParams, insertSql, insertParams) {
  const exists = db.prepare(checkSql).get(...checkParams);
  if (!exists) {
    db.prepare(insertSql).run(...insertParams);
    return true;
  }
  return false;
}

// ==========================================
// 1. AKUN CONTOH (password: revolt123 untuk semua akun, sesuai SPEC §8.4)
// ==========================================

async function seedUsers() {
  const users = [
    { name: 'Admin', email: 'admin@revolt.test', password: 'revolt123', role: 'admin', sub_tugas: null },
    { name: 'Petugas Posko', email: 'petugas.posko@revolt.test', password: 'revolt123', role: 'petugas', sub_tugas: 'posko' },
    { name: 'Driver 1', email: 'driver1@revolt.test', password: 'revolt123', role: 'driver', sub_tugas: 'armada' },
    { name: 'Driver 2', email: 'driver2@revolt.test', password: 'revolt123', role: 'driver', sub_tugas: 'armada' },
    { name: 'Driver 3', email: 'driver3@revolt.test', password: 'revolt123', role: 'driver', sub_tugas: 'armada' },
    { name: 'Driver 4', email: 'driver4@revolt.test', password: 'revolt123', role: 'driver', sub_tugas: 'armada' },
    { name: 'Pengguna 1', email: 'pengguna1@revolt.test', password: 'revolt123', role: 'pengguna', sub_tugas: null },
    { name: 'Pengguna 2', email: 'pengguna2@revolt.test', password: 'revolt123', role: 'pengguna', sub_tugas: null },
    { name: 'Pengguna 3', email: 'pengguna3@revolt.test', password: 'revolt123', role: 'pengguna', sub_tugas: null },
  ];

  for (const u of users) {
    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(u.email);
    if (exists) {
      // Sinkronkan akun dev agar perubahan password di seed berlaku juga di DB lama.
      const hashedPw = await hashPassword(u.password);
      db.prepare('UPDATE users SET password = ?, role = ?, sub_tugas = ? WHERE email = ?')
        .run(hashedPw, u.role, u.sub_tugas, u.email);
      console.log(`[seed] User diperbarui: ${u.email} (${u.role})`);
      continue;
    }
    const hashedPw = await hashPassword(u.password);
    db.prepare('INSERT INTO users (name, email, password, role, sub_tugas) VALUES (?, ?, ?, ?, ?)')
      .run(u.name, u.email, hashedPw, u.role, u.sub_tugas);
    console.log(`[seed] User created: ${u.email} (${u.role})`);
  }
}

// ==========================================
// 2. CATEGORIES (flat, untuk dropdown awal)
// ==========================================
function seedCategories() {
  const kategoriNames = ['baterai', 'sensor', 'kabel', 'monitor', 'laptop', 'smartphone', 'tv', 'charger'];
  for (const k of kategoriNames) {
    insertIfNotExists(
      'categories',
      'SELECT 1 FROM categories WHERE name = ?',
      [k],
      'INSERT INTO categories (name) VALUES (?)',
      [k]
    );
  }
  console.log('[seed] Categories seeded.');
}

// ==========================================
// 3. TREES_KATEGORI (Tree kategori e-waste per SPEC 8.2)
// ==========================================
function seedTreesKategori() {
  // Struktur per SPEC 8.2:
  // Elektronik
  // ├─ Komputer
  // │  ├─ Laptop
  // │  ├─ PC Desktop
  // │  ├─ Monitor
  // │  └─ Storage
  // │     ├─ Hard Disk
  // │     └─ SSD
  // ├─ Ponsel & Tablet
  // │  ├─ Smartphone
  // │  └─ Tablet
  // ├─ Peralatan Rumah
  // │  ├─ TV Layar Datar
  // │  └─ TV Tabung (CRT)          ← B3
  // └─ Aksesori
  //    ├─ Kabel & Charger
  //    └─ Baterai & Power Bank     ← B3

  const trees = [
    // level 0
    { id: 1, name: 'Elektronik', parent_id: null, level: 0, is_b3: 0 },
    // level 1
    { id: 2, name: 'Komputer', parent_id: 1, level: 1, is_b3: 0 },
    { id: 3, name: 'Ponsel & Tablet', parent_id: 1, level: 1, is_b3: 0 },
    { id: 4, name: 'Peralatan Rumah', parent_id: 1, level: 1, is_b3: 0 },
    { id: 5, name: 'Aksesori', parent_id: 1, level: 1, is_b3: 0 },
    // level 2 (Komputer)
    { id: 6, name: 'Laptop', parent_id: 2, level: 2, is_b3: 0 },
    { id: 7, name: 'PC Desktop', parent_id: 2, level: 2, is_b3: 0 },
    { id: 8, name: 'Monitor', parent_id: 2, level: 2, is_b3: 0 },
    { id: 9, name: 'Storage', parent_id: 2, level: 2, is_b3: 0 },
    // level 2 (Ponsel & Tablet)
    { id: 10, name: 'Smartphone', parent_id: 3, level: 2, is_b3: 0 },
    { id: 11, name: 'Tablet', parent_id: 3, level: 2, is_b3: 0 },
    // level 2 (Peralatan Rumah)
    { id: 12, name: 'TV Layar Datar', parent_id: 4, level: 2, is_b3: 0 },
    { id: 13, name: 'TV Tabung (CRT)', parent_id: 4, level: 2, is_b3: 1 },  // B3
    // level 2 (Aksesori)
    { id: 14, name: 'Kabel & Charger', parent_id: 5, level: 2, is_b3: 0 },
    { id: 15, name: 'Baterai & Power Bank', parent_id: 5, level: 2, is_b3: 1 }, // B3
    // level 3 (Storage)
    { id: 16, name: 'Hard Disk', parent_id: 9, level: 3, is_b3: 0 },
    { id: 17, name: 'SSD', parent_id: 9, level: 3, is_b3: 0 },
  ];

  for (const t of trees) {
    insertIfNotExists(
      'trees_kategori',
      'SELECT 1 FROM trees_kategori WHERE id = ?',
      [t.id],
      'INSERT INTO trees_kategori (id, name, parent_id, level, is_b3) VALUES (?, ?, ?, ?, ?)',
      [t.id, t.name, t.parent_id, t.level, t.is_b3]
    );
  }
  console.log('[seed] trees_kategori seeded.');
}

// ==========================================
// 4. TREES_WILAYAH (Tree wilayah geografis per SPEC 8.3)
// ==========================================
function seedTreesWilayah() {
  // Kota Surabaya → kecamatan (Wiyung, Jambangan, Gubeng, Tegalsari, Gayungan, Darmo) → titik graph
  const trees = [
    { id: 1, name: 'Kota Surabaya', parent_id: null, level: 0, tipe: 'kota' },
    // Kecamatan
    { id: 2, name: 'Wiyung', parent_id: 1, level: 1, tipe: 'kecamatan' },
    { id: 3, name: 'Jambangan', parent_id: 1, level: 1, tipe: 'kecamatan' },
    { id: 4, name: 'Gubeng', parent_id: 1, level: 1, tipe: 'kecamatan' },
    { id: 5, name: 'Tegalsari', parent_id: 1, level: 1, tipe: 'kecamatan' },
    { id: 6, name: 'Gayungan', parent_id: 1, level: 1, tipe: 'kecamatan' },
    { id: 7, name: 'Darmo', parent_id: 1, level: 1, tipe: 'kecamatan' },
    // Titik graph (node graph)
    { id: 10, name: 'P1 Posko', parent_id: 2, level: 2, tipe: 'titik' }, // Darmo area
    { id: 11, name: 'R1 Wiyung', parent_id: 2, level: 2, tipe: 'titik' },
    { id: 12, name: 'R2 Jambangan', parent_id: 3, level: 2, tipe: 'titik' },
    { id: 13, name: 'R3 Darmo', parent_id: 7, level: 2, tipe: 'titik' },
    { id: 14, name: 'R4 Tegalsari', parent_id: 5, level: 2, tipe: 'titik' },
    { id: 15, name: 'R5 Gubeng', parent_id: 4, level: 2, tipe: 'titik' },
    { id: 16, name: 'R6 Gayungan', parent_id: 6, level: 2, tipe: 'titik' },
    { id: 17, name: 'M1 Mitra A', parent_id: 4, level: 2, tipe: 'titik' },
    { id: 18, name: 'M2 Mitra B', parent_id: 6, level: 2, tipe: 'titik' },
    { id: 19, name: 'S1 Smelter', parent_id: 4, level: 2, tipe: 'titik' },
  ];

  for (const t of trees) {
    insertIfNotExists(
      'trees_wilayah',
      'SELECT 1 FROM trees_wilayah WHERE id = ?',
      [t.id],
      'INSERT INTO trees_wilayah (id, name, parent_id, level, tipe) VALUES (?, ?, ?, ?, ?)',
      [t.id, t.name, t.parent_id, t.level, t.tipe]
    );
  }
  console.log('[seed] trees_wilayah seeded.');
}

// ==========================================
// 5. NODES (Graph nodes per SPEC 8.1)
// ==========================================
function seedNodes() {
  const nodes = [
    // id, nama, tipe, region_id, x, y, lat, lng
    ['P1', 'Posko Revolt', 'posko', 10, 350, 200, -7.3003, 112.7375],
    ['R1', 'Wiyung', 'rumah', 11, 110, 170, -7.3114, 112.6878],
    ['R2', 'Jambangan', 'rumah', 12, 200, 250, -7.3221, 112.7137],
    ['R3', 'Darmo', 'rumah', 13, 230, 130, -7.2917, 112.7380],
    ['R4', 'Tegalsari', 'rumah', 14, 370, 90, -7.2764, 112.7367],
    ['R5', 'Gubeng', 'rumah', 15, 490, 150, -7.2700, 112.7500],
    ['R6', 'Gayungan', 'rumah', 16, 300, 320, -7.3300, 112.7261],
    ['M1', 'Sekolah Mitra A (contoh)', 'mitra', 17, 620, 100, -7.2658, 112.7881],
    ['M2', 'Panti Mitra B (contoh)', 'mitra', 18, 560, 280, -7.3150, 112.7850],
    ['S1', 'Smelter Mitra (contoh)', 'smelter', 19, 650, 200, -7.3208, 112.7956],
  ];

  const updateGeo = db.prepare(
    'UPDATE nodes SET lat = ?, lng = ? WHERE id = ? AND (lat IS NULL OR lng IS NULL)'
  );
  for (const n of nodes) {
    insertIfNotExists(
      'nodes',
      'SELECT 1 FROM nodes WHERE id = ?',
      [n[0]],
      'INSERT INTO nodes (id, nama, tipe, region_id, x, y, lat, lng) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      n
    );
    // DB lama: baris sudah ada, lat/lng masih NULL.
    updateGeo.run(n[6], n[7], n[0]);
  }
  console.log('[seed] nodes seeded.');
}

// ==========================================
// 6. EDGES (Graph edges per SPEC 8.1)
// ==========================================
function seedEdges() {
  const edges = [
    // from, to, jarak
    ['P1', 'R3', 3.0],
    ['R3', 'P1', 3.0],
    ['P1', 'R2', 4.5],
    ['R2', 'P1', 4.5],
    ['P1', 'R6', 4.0],
    ['R6', 'P1', 4.0],
    ['P1', 'R5', 6.0],
    ['R5', 'P1', 6.0],
    ['R3', 'R1', 7.0],
    ['R1', 'R3', 7.0],
    ['R3', 'R4', 3.5],
    ['R4', 'R3', 3.5],
    ['R4', 'R5', 3.0],
    ['R5', 'R4', 3.0],
    ['R1', 'R2', 5.0],
    ['R2', 'R1', 5.0],
    ['R2', 'R6', 3.5],
    ['R6', 'R2', 3.5],
    ['R5', 'M1', 6.5],
    ['M1', 'R5', 6.5],
    ['R5', 'S1', 5.0],
    ['S1', 'R5', 5.0],
    ['M1', 'S1', 5.5],
    ['S1', 'M1', 5.5],
    ['R6', 'M2', 9.0],
    ['M2', 'R6', 9.0],
    ['R5', 'M2', 7.0],
    ['M2', 'R5', 7.0],
    ['M2', 'S1', 4.0],
    ['S1', 'M2', 4.0],
  ];

  for (const e of edges) {
    // Upsert: seed idempoten sekaligus mengoreksi bobot lama agar sesuai SPEC 8.1
    db.prepare(`
      INSERT INTO edges (from_id, to_id, jarak) VALUES (?, ?, ?)
      ON CONFLICT (from_id, to_id) DO UPDATE SET jarak = excluded.jarak
    `).run(...e);
  }
  console.log('[seed] edges seeded.');
}

// ==========================================
// 7. FLEETS (Armada per SPEC 8.5)
// ==========================================
function seedFleets() {
  // Ambil driver IDs
  const drivers = db.prepare('SELECT id, email FROM users WHERE role = ?').all('driver');
  const driverMap = {};
  for (const d of drivers) {
    driverMap[d.email] = d.id;
  }

  const fleets = [
    { nama: 'F1', plat: 'B 1111 AA', driver_email: 'driver1@revolt.test', node_id: 'P1', idle_order: 1 },
    { nama: 'F2', plat: 'B 2222 BB', driver_email: 'driver2@revolt.test', node_id: 'R5', idle_order: 2 },
    { nama: 'F3', plat: 'B 3333 CC', driver_email: 'driver3@revolt.test', node_id: 'R2', idle_order: 3 },
    { nama: 'F4', plat: 'B 4444 DD', driver_email: 'driver4@revolt.test', node_id: 'R4', idle_order: 4 },
  ];

  // Base time for idle_sejak (F1 paling lama, lalu F2, F3, F4)
  const baseTime = Date.now() - 4 * 3600 * 1000; // 4 jam lalu

  for (let i = 0; i < fleets.length; i++) {
    const f = fleets[i];
    const driverId = driverMap[f.driver_email];
    if (!driverId) continue;

    const idleSince = new Date(baseTime + i * 3600 * 1000).toISOString().replace('T', ' ').substring(0, 19);

    // Update existing fleet status to IDLE (for test repeatability)
    db.prepare('UPDATE fleets SET status = ?, idle_sejak = ? WHERE plat = ?').run('IDLE', idleSince, f.plat);

    insertIfNotExists(
      'fleets',
      'SELECT 1 FROM fleets WHERE plat = ?',
      [f.plat],
      'INSERT INTO fleets (nama, plat, driver_id, status, node_id, idle_sejak) VALUES (?, ?, ?, ?, ?, ?)',
      [f.nama, f.plat, driverId, 'IDLE', f.node_id, idleSince]
    );
  }
  console.log('[seed] fleets seeded.');
}

// ==========================================
// 8. PARTNERS (Mitra penerima donasi per SPEC 8.4/8.5)
// ==========================================
function seedPartners() {
  const partners = [
    { nama: 'SDN Wiyung 1', node_id: 'M1' },
    { nama: 'Panti Asuhan Harapan', node_id: 'M2' },
  ];

  for (const p of partners) {
    insertIfNotExists(
      'partners',
      'SELECT 1 FROM partners WHERE nama = ?',
      [p.nama],
      'INSERT INTO partners (nama, node_id) VALUES (?, ?)',
      [p.nama, p.node_id]
    );
  }
  console.log('[seed] partners seeded.');
}

// ==========================================
// 9. IOT_DEVICES (Perangkat IoT untuk scan logam)
// ==========================================
async function seedIotDevices() {
  // API key dev: 'IOT-SIM-001' (hash akan disimpan)
  // Untuk demo, hash bcrypt dari 'IOT-SIM-001'
  const keys = [
    { nama: 'Simulator IoT', api_key: 'IOT-SIM-001' },
  ];

  // Perbaiki duplikat dari seed lama (hash bcrypt acak membuat cek duplikasi
  // lewat api_key_hash tidak pernah cocok). Sisakan id terkecil per nama.
  db.prepare(`
    DELETE FROM iot_devices
    WHERE id NOT IN (SELECT MIN(id) FROM iot_devices GROUP BY nama)
  `).run();

  for (const k of keys) {
    // Hash bcrypt tidak bisa dibandingkan langsung; cek idempotensi by nama.
    const existing = db.prepare('SELECT 1 FROM iot_devices WHERE nama = ?').get(k.nama);
    if (!existing) {
      const hashed = await hashPassword(k.api_key);
      db.prepare('INSERT INTO iot_devices (nama, api_key_hash, aktif) VALUES (?, ?, ?)')
        .run(k.nama, hashed, 1);
      console.log(`[seed] IoT device created: ${k.nama}`);
    }
  }
  console.log('[seed] iot_devices seeded.');
}

// ==========================================
// 10. SHOWCASE SAMPLE ITEMS (TAYANG_JUAL) — only in dev
// ==========================================
async function seedShowcaseItems() {
  if (process.env.NODE_ENV === 'production') {
    console.log('[seed] Skip showcase sample items (production)');
    return;
  }

  // Ambil admin dan petugas IDs
  const admin = db.prepare('SELECT id FROM users WHERE role = ?').get('admin');
  const petugas = db.prepare('SELECT id FROM users WHERE role = ?').get('petugas');
  if (!admin || !petugas) {
    console.log('[seed] Admin/petugas not found, skip showcase items');
    return;
  }

  // Kategori level 2 IDs dari trees_kategori
  // 6: Laptop, 7: PC Desktop, 8: Monitor, 10: Smartphone, 11: Tablet, 12: TV Layar Datar, 14: Kabel & Charger
  // B3 (TV Tabung/CRT dan Baterai & Power Bank) tidak boleh dijual, jadi tidak di-seed (PRD FR-42).
  const showcaseItems = [
    {
      title: 'Laptop Gaming ASUS ROG',
      deskripsi: 'Laptop gaming performa tinggi, RAM 16GB, SSD 512GB. Masih bagus, jarang dipakai.',
      kategori_id: 6,
      kondisi: 'berfungsi_baik',
      harga: 7500000,
      photo: '/img/demo/laptop.svg',
      service: false,
      daysAgo: 2, // baru ditayangkan
    },
    {
      title: 'PC Desktop Rakitan Custom',
      deskripsi: 'PC desktop rakitan, Ryzen 5, RTX 3060, 32GB RAM. Cocok gaming & kerja.',
      kategori_id: 7,
      kondisi: 'berfungsi_baik',
      harga: 6800000,
      photo: '/img/demo/pc-desktop.svg',
      service: true, // Hasil service
      daysAgo: 5,
    },
    {
      title: 'Monitor Dell 27" IPS',
      deskripsi: 'Monitor Dell UltraSharp 27 inci, resolusi 1440p, 144Hz. Kondisi mulus, no dead pixel.',
      kategori_id: 8,
      kondisi: 'berfungsi_baik',
      harga: 2200000,
      photo: '/img/demo/monitor.svg',
      service: false,
      daysAgo: 10, // mendekati 15 hari
    },
    {
      title: 'iPhone 13 Pro 128GB',
      deskripsi: 'iPhone 13 Pro warna Sierra Blue, baterai 85%, tidak ada goresan layar. Lengkap box.',
      kategori_id: 10,
      kondisi: 'berfungsi_baik',
      harga: 8500000,
      photo: '/img/demo/smartphone.svg',
      service: false,
      daysAgo: 14, // sangat mendekati 15 hari
    },
    {
      title: 'iPad Air Gen 5 WiFi 64GB',
      deskripsi: 'iPad Air 5 warna Space Gray, kondisi bagus, pencil support. Cocok untuk desain.',
      kategori_id: 11,
      kondisi: 'rusak_ringan',
      harga: 4500000,
      photo: '/img/demo/tablet.svg',
      service: true, // Hasil service
      daysAgo: 3,
    },
    {
      title: 'Smart TV Samsung 55" 4K',
      deskripsi: 'Smart TV Samsung Crystal UHD 55 inci, Tizen OS, remote original. Sudah servis panel.',
      kategori_id: 12,
      kondisi: 'berfungsi_baik',
      harga: 3800000,
      photo: '/img/demo/tv.svg',
      service: true, // Hasil service
      daysAgo: 12, // mendekati 15 hari
    },
    {
      title: 'Set Kabel & Charger Lengkap',
      deskripsi: 'Paket kabel USB-C, Lightning, MicroUSB + charger 65W GaN. Baru dibuka.',
      kategori_id: 14,
      kondisi: 'berfungsi_baik',
      harga: 350000,
      photo: '/img/demo/kabel.svg',
      service: false,
      daysAgo: 1,
    },
  ];

  let created = 0;
  let skipped = 0;

  // Seed hanya kategori yang punya barang tayang yang boleh dijual.
  // B3 (mis. TV Tabung/CRT, Baterai & Power Bank) tidak pernah di-seed/ditampilkan.
  const b3Rows = db.prepare('SELECT id, parent_id FROM trees_kategori WHERE is_b3 = 1').all();
  const b3Ids = new Set(b3Rows.map(r => r.id));

  const kategoriLaris = new Set();
  for (const item of showcaseItems) {
    const kategori = db.prepare('SELECT id, parent_id, is_b3 FROM trees_kategori WHERE id = ?').get(item.kategori_id);
    if (!kategori || kategori.is_b3 === 1 || b3Ids.has(kategori.id) || b3Ids.has(kategori.parent_id)) {
      console.log(`[seed] Lewati item B3: ${item.title}`);
      continue;
    }
    kategoriLaris.add(item);
  }

  for (const item of kategoriLaris) {
    // Idempotensi: cek apakah item dengan judul ini sudah ada
    const existing = db.prepare('SELECT id FROM items WHERE judul = ?').get(item.title);
    if (existing) {
      skipped++;
      continue;
    }

    // Hitung tayang_at berdasarkan daysAgo
    const tayangAt = new Date(Date.now() - item.daysAgo * 24 * 60 * 60 * 1000)
      .toISOString()
      .replace('T', ' ')
      .substring(0, 19);

    // Insert item dengan status TAYANG_JUAL
    const itemResult = db.prepare(`
      INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, is_b3, harga, usulan_harga, tayang_at, hari_tertunda, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'TAYANG_JUAL', 0, ?, ?, ?, 0, ?, ?)
    `).run(
      admin.id,
      item.kategori_id,
      item.title,
      item.deskripsi,
      item.kondisi,
      'antar_sendiri',
      item.harga,
      item.harga,
      tayangAt,
      tayangAt,
      tayangAt
    );
    const itemId = itemResult.lastInsertRowid;

    // Insert photo (foto utama)
    db.prepare(`
      INSERT INTO item_photos (item_id, url_foto, urutan, is_utama)
      VALUES (?, ?, 0, 1)
    `).run(itemId, item.photo);

    // Insert decision (Admin keputusan TAYANG_JUAL)
    db.prepare(`
      INSERT INTO decisions (item_id, admin_id, keputusan, harga, waktu)
      VALUES (?, ?, 'TAYANG_JUAL', ?, ?)
    `).run(itemId, admin.id, item.harga, tayangAt);

    // Insert inspection (Petugas inspeksi)
    const inspeksiWaktu = new Date(Date.now() - (item.daysAgo + 1) * 24 * 60 * 60 * 1000)
      .toISOString()
      .replace('T', ' ')
      .substring(0, 19);
    db.prepare(`
      INSERT INTO inspections (item_id, petugas_id, kondisi_aktual, rekomendasi, usulan_harga, waktu)
      VALUES (?, ?, ?, 'jual', ?, ?)
    `).run(itemId, petugas.id, item.kondisi, item.harga, inspeksiWaktu);

    // Jika service = true, insert service_jobs untuk data nyata
    if (item.service) {
      db.prepare(`
        INSERT INTO service_jobs (item_id, petugas_id, hasil, langkah, waktu)
        VALUES (?, ?, 'berhasil', ?, ?)
      `).run(itemId, petugas.id, JSON.stringify(['cek', 'bersihkan', 'test']), inspeksiWaktu);
    }

    created++;
  }

  // Hapus semua item showcase lama B3 yang pernah tersimpan agar katalog bersih.
  const b3Items = db.prepare(`
    SELECT i.id FROM items i
    JOIN trees_kategori k ON i.kategori_id = k.id
    WHERE k.is_b3 = 1
  `).all();
  for (const { id } of b3Items) {
    db.prepare('DELETE FROM decisions WHERE item_id = ?').run(id);
    db.prepare('DELETE FROM inspections WHERE item_id = ?').run(id);
    db.prepare('DELETE FROM service_jobs WHERE item_id = ?').run(id);
    db.prepare('DELETE FROM item_photos WHERE item_id = ?').run(id);
    db.prepare('DELETE FROM items WHERE id = ?').run(id);
  }

  console.log(`[seed] Showcase sample items: ${created} created, ${skipped} skipped (idempotent).`);
}

// ==========================================
// MAIN
// ==========================================
async function main() {
  await seedUsers();
  seedCategories();
  seedTreesKategori();
  seedTreesWilayah();
  seedNodes();
  seedEdges();
  seedFleets();
  seedPartners();
  await seedIotDevices();
  await seedShowcaseItems();
  console.log('[seed] Semua data awal idempoten selesai diinisialisasi.');
}

main().catch((err) => {
  console.error('[seed] Error:', err);
  process.exit(1);
});