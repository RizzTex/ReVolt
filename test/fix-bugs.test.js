// test/fix-bugs.test.js — Unit & integrasi test untuk RC-1 s/d RC-6
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DB_PATH = path.join(__dirname, '..', `revolt-fixbugs-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);

let db;
let memory;
let pickupsService;
let itemsService;
let users = {};

function cleanup() {
  db.prepare('DELETE FROM pickups').run();
  db.prepare('DELETE FROM inspections').run();
  db.prepare('DELETE FROM service_jobs').run();
  db.prepare('DELETE FROM route_stops').run();
  db.prepare('DELETE FROM fleet_positions').run();
  db.prepare('DELETE FROM decisions').run();
  db.prepare('DELETE FROM donations').run();
  db.prepare('DELETE FROM item_photos').run();
  db.prepare('DELETE FROM components').run();
  db.prepare('DELETE FROM metal_scans').run();
  db.prepare('DELETE FROM metal_lots').run();
  db.prepare('DELETE FROM items').run();
  db.prepare('DELETE FROM orders').run();
  db.prepare('DELETE FROM activity_log').run();
  db.prepare("UPDATE fleets SET status = 'IDLE', idle_sejak = CURRENT_TIMESTAMP").run();
  db.prepare("UPDATE fleets SET node_id = 'P1' WHERE id = 1").run();
  db.prepare("UPDATE fleets SET node_id = 'R5' WHERE id = 2").run();
  db.prepare("UPDATE fleets SET node_id = 'R2' WHERE id = 3").run();
  db.prepare("UPDATE fleets SET node_id = 'R4' WHERE id = 4").run();
}

function insertItemAndPickup({ judul = 'Item Uji', status = 'MENUNGGU_JEMPUT', pickupStatus = 'MENUNGGU', fleetId = null, nodeId = 'R1' } = {}) {
  const itemRes = db.prepare(`
    INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, is_b3)
    VALUES (?, 6, ?, '', 'berfungsi_baik', 'antar_jemput', ?, 0)
  `).run(users.pengguna.id, judul, status);
  const itemId = Number(itemRes.lastInsertRowid);
  const pickupRes = db.prepare(`
    INSERT INTO pickups (item_id, pengguna_id, titik_node_id, fleet_id, status)
    VALUES (?, ?, ?, ?, ?)
  `).run(itemId, users.pengguna.id, nodeId, fleetId, pickupStatus);
  return { itemId, pickupId: Number(pickupRes.lastInsertRowid) };
}

before(async () => {
  process.env.DB_PATH = DB_PATH;
  process.env.JWT_SECRET = 'test-secret';
  process.env.BCRYPT_ROUNDS = '4';
  try { fs.unlinkSync(DB_PATH); } catch {}

  const sp = spawnSync('node', ['--env-file=.env', 'db/seed.js'], {
    cwd: process.cwd(),
    env: { ...process.env, DB_PATH, JWT_SECRET: 'test-secret', BCRYPT_ROUNDS: '4' },
    encoding: 'utf8',
  });
  if (sp.status !== 0) throw new Error('Seed gagal: ' + sp.stderr);

  db = new Database(DB_PATH);
  cleanup();

  const srv = await import('../src/server.js');
  memory = srv.memory;
  pickupsService = srv.pickupsService;
  const { ItemsService } = await import('../src/services/items.js');
  itemsService = new ItemsService(db, memory);

  for (const u of db.prepare('SELECT id, role FROM users').all()) {
    if (!users[u.role]) users[u.role] = u;
  }
});

after(() => {
  if (db) db.close();
  try { fs.unlinkSync(DB_PATH); } catch {}
});

beforeEach(() => {
  cleanup();
  memory.queues.pickup.clear();
  memory.queues.inspection.clear();
  memory.fleetRouteStops.clear();
});

describe('Fix RC-1 s/d RC-6', () => {
  it('RC-1: moveFleetsOneStep menutup pickup & set armada IDLE saat route_stops kosong', () => {
    const { pickupId } = insertItemAndPickup({ pickupStatus: 'BARANG_DIAMBIL', fleetId: 1 });
    db.prepare("UPDATE fleets SET status = 'BERTUGAS', node_id = 'R1' WHERE id = 1").run();

    pickupsService.moveFleetsOneStep();

    const p = db.prepare('SELECT status FROM pickups WHERE id = ?').get(pickupId);
    const f = db.prepare('SELECT status FROM fleets WHERE id = 1').get();
    assert.equal(p.status, 'TIBA_DI_POSKO');
    assert.equal(f.status, 'IDLE');
  });

  it('RC-1: status pickup monoton naik (tidak turun saat tick bertabrakan dengan update manual)', () => {
    const { pickupId } = insertItemAndPickup({ pickupStatus: 'MENUNGGU', nodeId: 'R1' });
    db.prepare("UPDATE fleets SET status = 'IDLE', node_id = 'P1' WHERE id = 1").run();
    pickupsService.assignFleet(users.admin.id, pickupId, 1);

    // Driver update manual lebih cepat dari tick -> BARANG_DIAMBIL
    db.prepare("UPDATE pickups SET status = 'BARANG_DIAMBIL' WHERE id = ?").run(pickupId);

    // Langkah pertama ke R2 (bukan titik pickup, bukan berangkat dari pickup) -> jangan turun ke MENUJU_LOKASI
    pickupsService.moveFleetsOneStep();

    const p = db.prepare('SELECT status FROM pickups WHERE id = ?').get(pickupId);
    assert.equal(p.status, 'BARANG_DIAMBIL');
  });

  it('RC-2: assignFleet membersihkan route_stops lama milik armada dan menutup pickup basi', () => {
    const { pickupId: oldPickupId } = insertItemAndPickup({ judul: 'Lama', pickupStatus: 'BARANG_DIAMBIL', fleetId: 1 });
    db.prepare("INSERT INTO route_stops (fleet_id, pickup_id, urutan, node_id) VALUES (1, ?, 1, 'R3')").run(oldPickupId);

    const { pickupId: newPickupId } = insertItemAndPickup({ judul: 'Baru', pickupStatus: 'MENUNGGU', nodeId: 'R1' });
    db.prepare("UPDATE fleets SET status = 'IDLE', node_id = 'P1' WHERE id = 1").run();

    pickupsService.assignFleet(users.admin.id, newPickupId, 1);

    const oldP = db.prepare('SELECT status FROM pickups WHERE id = ?').get(oldPickupId);
    const oldStops = db.prepare('SELECT * FROM route_stops WHERE pickup_id = ?').all(oldPickupId);
    const newStops = db.prepare('SELECT * FROM route_stops WHERE fleet_id = 1').all();
    assert.equal(oldP.status, 'TIBA_DI_POSKO');
    assert.equal(oldStops.length, 0);
    assert.ok(newStops.every(s => s.pickup_id === newPickupId));
  });

  it('RC-3: makeDecision dua kali pada item yang sama melakukan upsert tanpa error UNIQUE', () => {
    const { itemId } = insertItemAndPickup({ judul: 'Service Loop', status: 'MENUNGGU_KEPUTUSAN' });

    itemsService.makeDecision(users.admin.id, itemId, { keputusan: 'ANTRE_SERVICE', harga: null });
    // Simulasikan alur service mengembalikan barang ke MENUNGGU_KEPUTUSAN
    db.prepare("UPDATE items SET status = 'MENUNGGU_KEPUTUSAN' WHERE id = ?").run(itemId);

    const updated = itemsService.makeDecision(users.admin.id, itemId, { keputusan: 'TAYANG_JUAL', harga: 150000 });
    const rows = db.prepare('SELECT * FROM decisions WHERE item_id = ?').all(itemId);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].keputusan, 'TAYANG_JUAL');
    assert.equal(rows[0].harga, 150000);
    assert.equal(updated.status, 'TAYANG_JUAL');
  });

  it('RC-5: getItemsForInspection menampilkan item MENUNGGU_JEMPUT yang pickup-nya TIBA_DI_POSKO', () => {
    const { itemId } = insertItemAndPickup({ judul: 'Sudah Tiba', status: 'MENUNGGU_JEMPUT', pickupStatus: 'TIBA_DI_POSKO' });
    insertItemAndPickup({ judul: 'Masih Jalan', status: 'MENUNGGU_JEMPUT', pickupStatus: 'MENUJU_POSKO' });

    const list = itemsService.getItemsForInspection('TIBA_DI_POSKO,DITERIMA_POSKO,ANTRE_PENGECEKAN');
    const found = list.find(i => i.id === itemId);
    assert.ok(found, 'Item yang pickup-nya TIBA_DI_POSKO harus muncul');
    assert.equal(found.pickup_status, 'TIBA_DI_POSKO');
    assert.equal(list.some(i => i.judul === 'Masih Jalan'), false);
  });

  it('RC-6: form-cek.html tidak menawarkan opsi rusak_berat atau donasi', () => {
    const html = fs.readFileSync(path.join(process.cwd(), 'public/petugas/form-cek.html'), 'utf8');
    assert.equal(html.includes('value="rusak_berat"'), false);
    assert.equal(html.includes('value="donasi"'), false);
    assert.ok(html.includes('FR-30'));
  });
});
