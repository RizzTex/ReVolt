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
    // id, nama, tipe, region_id, x, y
    ['P1', 'Posko Revolt', 'posko', 10, 350, 200],
    ['R1', 'Wiyung', 'rumah', 11, 110, 170],
    ['R2', 'Jambangan', 'rumah', 12, 200, 250],
    ['R3', 'Darmo', 'rumah', 13, 230, 130],
    ['R4', 'Tegalsari', 'rumah', 14, 370, 90],
    ['R5', 'Gubeng', 'rumah', 15, 490, 150],
    ['R6', 'Gayungan', 'rumah', 16, 300, 320],
    ['M1', 'Sekolah Mitra A (contoh)', 'mitra', 17, 620, 100],
    ['M2', 'Panti Mitra B (contoh)', 'mitra', 18, 560, 280],
    ['S1', 'Smelter Mitra (contoh)', 'smelter', 19, 650, 200],
  ];

  for (const n of nodes) {
    insertIfNotExists(
      'nodes',
      'SELECT 1 FROM nodes WHERE id = ?',
      [n[0]],
      'INSERT INTO nodes (id, nama, tipe, region_id, x, y) VALUES (?, ?, ?, ?, ?, ?)',
      n
    );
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
  console.log('[seed] Semua data awal idempoten selesai diinisialisasi.');
}

main().catch((err) => {
  console.error('[seed] Error:', err);
  process.exit(1);
});