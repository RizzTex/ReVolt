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
// 1. AKUN CONTOH (password: revolt123, admin123 untuk admin)
// ==========================================

async function seedUsers() {
  const users = [
    { name: 'Admin', email: 'admin@revolt.test', password: 'admin123', role: 'admin' },
    { name: 'Petugas', email: 'petugas.posko@revolt.test', password: 'revolt123', role: 'petugas' },
    { name: 'Driver 1', email: 'driver1@revolt.test', password: 'revolt123', role: 'driver' },
    { name: 'Driver 2', email: 'driver2@revolt.test', password: 'revolt123', role: 'driver' },
    { name: 'Driver 3', email: 'driver3@revolt.test', password: 'revolt123', role: 'driver' },
    { name: 'Driver 4', email: 'driver4@revolt.test', password: 'revolt123', role: 'driver' },
    { name: 'Pengguna 1', email: 'pengguna1@revolt.test', password: 'revolt123', role: 'pengguna' },
    { name: 'Pengguna 2', email: 'pengguna2@revolt.test', password: 'revolt123', role: 'pengguna' },
  ];

  for (const u of users) {
    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(u.email);
    if (!exists) {
      const hashedPw = await hashPassword(u.password);
      db.prepare('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)')
        .run(u.name, u.email, hashedPw, u.role);
      console.log(`[seed] User created: ${u.email} (${u.role})`);
    } else {
      console.log(`[seed] User exists: ${u.email}`);
    }
  }
}

// ==========================================
// 2. CATEGORIES
// ==========================================
function seedCategories() {
  const kategoriNames = ['baterai', 'sensor', 'kabel', 'monitor'];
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
// 3. TREES_KATEGORI (Tree kategori e-waste)
// ==========================================
function seedTreesKategori() {
  const trees = [
    { name: 'Elektronik', parent_id: null, level: 0 },
    { name: 'Komponen', parent_id: 1, level: 1 },
    { name: 'Baterai', parent_id: null, level: 0 },
    { name: 'Sensor', parent_id: null, level: 0 },
    { name: 'Kabel', parent_id: null, level: 0 },
    { name: 'Monitor', parent_id: null, level: 0 },
  ];
  for (const t of trees) {
    insertIfNotExists(
      'trees_kategori',
      'SELECT 1 FROM trees_kategori WHERE name = ? AND parent_id IS ?',
      [t.name, t.parent_id],
      'INSERT INTO trees_kategori (name, parent_id, level) VALUES (?, ?, ?)',
      [t.name, t.parent_id, t.level]
    );
  }
  console.log('[seed] trees_kategori seeded.');
}

// ==========================================
// 4. TREES_WILAYAH (Tree wilayah geografis)
// ==========================================
function seedTreesWilayah() {
  const trees = [
    { name: 'Wilayah Utama', parent_id: null, level: 0 },
    { name: 'Kota A', parent_id: 1, level: 1 },
    { name: 'Kota B', parent_id: 1, level: 1 },
    { name: 'Kota C', parent_id: null, level: 0 },
  ];
  for (const t of trees) {
    insertIfNotExists(
      'trees_wilayah',
      'SELECT 1 FROM trees_wilayah WHERE name = ? AND parent_id IS ?',
      [t.name, t.parent_id],
      'INSERT INTO trees_wilayah (name, parent_id, level) VALUES (?, ?, ?)',
      [t.name, t.parent_id, t.level]
    );
  }
  console.log('[seed] trees_wilayah seeded.');
}

// ==========================================
// 5. ARMADA
// ==========================================
function seedArmada() {
  const armada = [
    { plat: 'B 1234 AB', jenis: 'pickup' },
    { plat: 'B 5678 CD', jenis: 'truck' },
  ];
  for (const a of armada) {
    insertIfNotExists(
      'armada',
      'SELECT 1 FROM armada WHERE plat_kendaraan = ?',
      [a.plat],
      'INSERT INTO armada (plat_kendaraan, jenis, status) VALUES (?, ?, ?)',
      [a.plat, a.jenis, 'tersedia']
    );
  }
  console.log('[seed] armada seeded.');
}

// ==========================================
// 6. MITRA
// ==========================================
function seedMitra() {
  const mitra = [
    { nama: 'SMK Telkom Malang', alamat: 'Jl. Pahlawan No. 1', tipe: 'service' },
    { nama: 'Kawasan Daur Ulang X', alamat: 'Jl. Raya No. 42', tipe: 'daur_ulang' },
  ];
  for (const m of mitra) {
    insertIfNotExists(
      'mitra',
      'SELECT 1 FROM mitra WHERE nama = ?',
      [m.nama],
      'INSERT INTO mitra (nama, alamat, tipe) VALUES (?, ?, ?)',
      [m.nama, m.alamat, m.tipe]
    );
  }
  console.log('[seed] mitra seeded.');
}

// ==========================================
// 7. IOT_DEVICES
// ==========================================
function seedIotDevices() {
  const keys = ['IOT-KEY-ADMIN', 'IOT-KEY-PETUGAS', 'IOT-KEY-DRIVER-1', 'IOT-KEY-DRIVER-2'];
  for (const key of keys) {
    insertIfNotExists(
      'iot_devices',
      'SELECT 1 FROM iot_devices WHERE device_key = ?',
      [key],
      'INSERT INTO iot_devices (device_key, status) VALUES (?, ?)',
      [key, 'offline']
    );
  }
  console.log('[seed] iot_devices seeded.');
}

// ==========================================
// 8. DEVICES (user-device mapping)
// ==========================================
function seedDevices() {
  const driverEmails = [
    'driver1@revolt.test',
    'driver2@revolt.test',
    'driver3@revolt.test',
    'driver4@revolt.test',
  ];
  const iotKeys = ['IOT-KEY-ADMIN', 'IOT-KEY-PETUGAS', 'IOT-KEY-DRIVER-1', 'IOT-KEY-DRIVER-2'];

  for (let i = 0; i < driverEmails.length; i++) {
    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(driverEmails[i]);
    if (user) {
      insertIfNotExists(
        'devices',
        'SELECT 1 FROM devices WHERE user_id = ? AND device_key = ?',
        [user.id, iotKeys[i]],
        'INSERT INTO devices (user_id, device_key) VALUES (?, ?)',
        [user.id, iotKeys[i]]
      );
    }
  }
  console.log('[seed] devices seeded.');
}

// ==========================================
// 9. DONATIONS (contoh donasi/serahkan barang)
// ==========================================
function seedDonations() {
  // Ambil ID referensi
  const admin = db.prepare('SELECT id FROM users WHERE email = ?').get('admin@revolt.test');
  const petugas = db.prepare('SELECT id FROM users WHERE email = ?').get('petugas.posko@revolt.test');
  const driver1 = db.prepare('SELECT id FROM users WHERE email = ?').get('driver1@revolt.test');

  const kategoriBaterai = db.prepare('SELECT id FROM categories WHERE name = ?').get('baterai');
  const kategoriSensor = db.prepare('SELECT id FROM categories WHERE name = ?').get('sensor');
  const kategoriKabel = db.prepare('SELECT id FROM categories WHERE name = ?').get('kabel');

  const mitra1 = db.prepare('SELECT id FROM mitra WHERE nama = ?').get('SMK Telkom Malang');
  const mitra2 = db.prepare('SELECT id FROM mitra WHERE nama = ?').get('Kawasan Daur Ulang X');

  const armada1 = db.prepare('SELECT id FROM armada WHERE plat_kendaraan = ?').get('B 1234 AB');
  const armada2 = db.prepare('SELECT id FROM armada WHERE plat_kendaraan = ?').get('B 5678 CD');

  const donations = [
    { user_id: admin?.id, kategori_id: kategoriBaterai?.id, mitra_id: mitra1?.id, armada_id: armada1?.id, status: 'accepted' },
    { user_id: petugas?.id, kategori_id: kategoriSensor?.id, mitra_id: mitra2?.id, armada_id: armada2?.id, status: 'pending' },
    { user_id: driver1?.id, kategori_id: kategoriKabel?.id, mitra_id: mitra1?.id, armada_id: armada1?.id, status: 'recycled' },
  ];

  for (const d of donations) {
    if (d.user_id && d.kategori_id && d.mitra_id && d.armada_id) {
      insertIfNotExists(
        'donations',
        'SELECT 1 FROM donations WHERE user_id = ? AND kategori_id = ? AND mitra_id = ? AND armada_id = ?',
        [d.user_id, d.kategori_id, d.mitra_id, d.armada_id],
        'INSERT INTO donations (user_id, kategori_id, mitra_id, armada_id, status) VALUES (?, ?, ?, ?, ?)',
        [d.user_id, d.kategori_id, d.mitra_id, d.armada_id, d.status]
      );
    }
  }
  console.log('[seed] donations seeded.');
}

// ==========================================
// 10. ORDERS (contoh pesanan antrean, aturan 15 hari)
// ==========================================
function seedOrders() {
  const users = db.prepare('SELECT id FROM users').all();
  for (let i = 0; i < Math.min(3, users.length); i++) {
    insertIfNotExists(
      'orders',
      'SELECT 1 FROM orders WHERE user_id = ? AND status = ?',
      [users[i].id, 'active'],
      'INSERT INTO orders (user_id, status) VALUES (?, ?)',
      [users[i].id, 'active']
    );
  }
  console.log('[seed] orders seeded.');
}

// ==========================================
// MAIN
// ==========================================
async function main() {
  await seedUsers();
  seedCategories();
  seedTreesKategori();
  seedTreesWilayah();
  seedArmada();
  seedMitra();
  seedIotDevices();
  seedDevices();
  seedDonations();
  seedOrders();
  console.log('[seed] Semua data awal idempoten selesai diinisialisasi.');
}

main().catch((err) => {
  console.error('[seed] Error:', err);
  process.exit(1);
});
