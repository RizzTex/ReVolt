// test/tahap7.test.js — Tahap 7: API scan logam, simulator, lot logam
// Pola setup mengikuti test/tahap6.test.js (DB unik, seed, server di port sendiri).
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import jwt from 'jsonwebtoken';
import { spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const testDbPath = path.join(projectRoot, `test_tahap7_${Date.now()}.sqlite`);
const JWT_SECRET = 'revolt-secret-key-2024';
const PORT = 3007;
const DEVICE_KEY = 'IOT-SIM-001'; // key dev yang di-seed db/seed.js

process.env.DB_PATH = testDbPath;
process.env.JWT_SECRET = JWT_SECRET;
process.env.SEED_DEMO = '0';
process.env.PORT = String(PORT);

function seedDb() {
  const result = spawnSync('node', ['--env-file=.env', 'db/seed.js'], {
    cwd: projectRoot,
    env: { ...process.env },
    encoding: 'utf-8',
    timeout: 30000,
  });
  if (result.status !== 0) throw new Error(`Seed failed: ${result.stderr}`);
}

function request(method, routePath, token, body, headers = {}) {
  return fetch(`http://localhost:${PORT}${routePath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Cookie: `token=${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (r) => {
    let parsed = {};
    const text = await r.text();
    if (text) { try { parsed = JSON.parse(text); } catch { parsed = { _raw: text }; } }
    return { status: r.status, body: parsed };
  });
}

function tokenFor(db, email) {
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) throw new Error(`User ${email} tidak ada`);
  return jwt.sign({ userId: user.id, role: user.role }, JWT_SECRET);
}

let server;
let db;
const testUsers = {};
let deviceId = null;

// Buat barang langsung di DB dengan status tertentu (alur panjang tidak diuji di sini)
function makeItem(status, title) {
  const owner = db.prepare('SELECT id FROM users WHERE email = ?').get('pengguna1@revolt.test').id;
  const kategori = db.prepare('SELECT id FROM trees_kategori WHERE name = ?').get('Peralatan Rumah');
  const now = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, created_at, updated_at)
    VALUES (?, ?, ?, 'uji tahap 7', 'tidak_berfungsi', 'antar_sendiri', ?, ?, ?)
  `).run(owner, kategori.id, title, status, now, now);
  return Number(info.lastInsertRowid);
}

function scanBody(itemId, hasil = 'logam', waktu = new Date().toISOString()) {
  return { device_id: deviceId, item_id: itemId, hasil, waktu };
}

describe('Tahap 7 — API scan logam, simulator, lot logam', () => {
  before(async () => {
    for (const suffix of ['', '-wal', '-shm']) {
      const p = testDbPath + suffix;
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    seedDb();

    const { default: app } = await import('../src/server.js');
    server = await new Promise((resolve) => {
      const s = app.listen(PORT, () => resolve(s));
    });

    db = new Database(testDbPath);
    testUsers.pengguna = tokenFor(db, 'pengguna1@revolt.test');
    testUsers.admin = tokenFor(db, 'admin@revolt.test');
    testUsers.petugas = tokenFor(db, 'petugas.posko@revolt.test');
    deviceId = db.prepare('SELECT id FROM iot_devices ORDER BY id LIMIT 1').get().id;
  });

  after(async () => {
    if (server) await new Promise((r) => server.close(r));
    if (db) db.close();
    for (const suffix of ['', '-wal', '-shm']) {
      const p = testDbPath + suffix;
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
  });

  // ---------- FR-38: API key ----------
  it('POST /api/iot/scan tanpa API key → 401', async () => {
    const itemId = makeItem('DAUR_ULANG', 'Scan tanpa key');
    const res = await request('POST', '/api/iot/scan', null, scanBody(itemId));
    assert.strictEqual(res.status, 401, JSON.stringify(res.body));
    assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM metal_scans').get().c, 0);
  });

  it('POST /api/iot/scan dengan API key salah → 401', async () => {
    const itemId = makeItem('DAUR_ULANG', 'Scan key salah');
    const res = await request('POST', '/api/iot/scan', null, scanBody(itemId), { 'x-api-key': 'salah' });
    assert.strictEqual(res.status, 401, JSON.stringify(res.body));
  });

  it('POST /api/iot/scan device tidak terdaftar → 401', async () => {
    const itemId = makeItem('DAUR_ULANG', 'Scan device asing');
    const res = await request('POST', '/api/iot/scan', null,
      { ...scanBody(itemId), device_id: 9999 }, { 'x-api-key': DEVICE_KEY });
    assert.strictEqual(res.status, 401, JSON.stringify(res.body));
  });

  // ---------- FR-39: Queue lalu metal_scans ----------
  it('scan valid masuk Queue; metal_scans baru terisi saat di-dequeue', async () => {
    const itemId = makeItem('DAUR_ULANG', 'Scan logam valid');
    const waktu = '2026-12-04T01:00:00.000Z';
    const res = await request('POST', '/api/iot/scan', null,
      scanBody(itemId, 'logam', waktu), { 'x-api-key': DEVICE_KEY });
    assert.strictEqual(res.status, 202, JSON.stringify(res.body));
    assert.strictEqual(res.body.queued, true);
    assert.strictEqual(res.body.scan.device_id, deviceId);

    // Belum ditulis ke DB sebelum dequeue
    assert.strictEqual(
      db.prepare('SELECT COUNT(*) c FROM metal_scans WHERE item_id = ?').get(itemId).c, 0
    );

    const proc = await request('POST', '/api/iot/scan/process', testUsers.petugas, { limit: 10 });
    assert.strictEqual(proc.status, 200, JSON.stringify(proc.body));
    assert.strictEqual(proc.body.sisa_antrean, 0);

    const row = db.prepare('SELECT * FROM metal_scans WHERE item_id = ?').get(itemId);
    assert.ok(row, 'scan tersimpan di metal_scans');
    assert.strictEqual(row.device_id, deviceId);
    assert.strictEqual(row.hasil, 'logam');
    assert.strictEqual(row.waktu, waktu);
    assert.strictEqual(db.prepare('SELECT status FROM items WHERE id = ?').get(itemId).status, 'SCAN_LOGAM');
  });

  it('antrean scan diproses FIFO sesuai urutan masuk', async () => {
    const ids = [
      makeItem('DAUR_ULANG', 'FIFO 1'),
      makeItem('DAUR_ULANG', 'FIFO 2'),
      makeItem('DAUR_ULANG', 'FIFO 3'),
    ];
    const jam = ['2026-12-04T02:00:01.000Z', '2026-12-04T02:00:02.000Z', '2026-12-04T02:00:03.000Z'];

    for (let i = 0; i < ids.length; i++) {
      const res = await request('POST', '/api/iot/scan', null,
        scanBody(ids[i], 'logam', jam[i]), { 'x-api-key': DEVICE_KEY });
      assert.strictEqual(res.status, 202, JSON.stringify(res.body));
    }

    const proc = await request('POST', '/api/iot/scan/process', testUsers.admin, { limit: 3 });
    assert.strictEqual(proc.status, 200, JSON.stringify(proc.body));
    assert.deepStrictEqual(proc.body.processed.map((s) => s.item_id), ids);

    // Baris DB tersimpan berurutan (id naik) sesuai urutan dequeue
    const rows = db.prepare('SELECT item_id FROM metal_scans WHERE item_id IN (?, ?, ?) ORDER BY id ASC')
      .all(...ids);
    assert.deepStrictEqual(rows.map((r) => r.item_id), ids);
  });

  it('scan non_logam menandai barang RESIDU (tidak ikut daur ulang logam)', async () => {
    const itemId = makeItem('DAUR_ULANG', 'Scan non logam');
    const res = await request('POST', '/api/iot/scan', null,
      scanBody(itemId, 'non_logam'), { 'x-api-key': DEVICE_KEY });
    assert.strictEqual(res.status, 202, JSON.stringify(res.body));

    const proc = await request('POST', '/api/iot/scan/process', testUsers.petugas, {});
    assert.strictEqual(proc.status, 200);

    assert.strictEqual(db.prepare('SELECT hasil FROM metal_scans WHERE item_id = ?').get(itemId).hasil, 'non_logam');
    assert.strictEqual(db.prepare('SELECT status FROM items WHERE id = ?').get(itemId).status, 'RESIDU');
  });

  // ---------- FR-41: lot logam → smelter ----------
  it('petugas buat lot logam; rute Dijkstra P1 → S1 = 11.0 km (P1-R5-S1)', async () => {
    const itemId = makeItem('DAUR_ULANG', 'Lot logam tembaga');
    await request('POST', '/api/iot/scan', null, scanBody(itemId), { 'x-api-key': DEVICE_KEY });
    await request('POST', '/api/iot/scan/process', testUsers.petugas, { limit: 10 });

    const res = await request('POST', '/api/lots', testUsers.petugas, { item_id: itemId, berat: 2.5 });
    assert.strictEqual(res.status, 201, JSON.stringify(res.body));

    assert.strictEqual(res.body.lot.berat, 2.5);
    assert.strictEqual(res.body.lot.smelter_node_id, 'S1');
    assert.strictEqual(res.body.lot.item_id, itemId);
    assert.strictEqual(res.body.lot.status, 'SIAP_KIRIM');
    assert.strictEqual(res.body.jarak, 11.0);
    assert.deepStrictEqual(res.body.rute, ['P1', 'R5', 'S1']);

    assert.strictEqual(db.prepare('SELECT status FROM items WHERE id = ?').get(itemId).status, 'LOT_LOGAM');
    assert.strictEqual(
      db.prepare('SELECT COUNT(*) c FROM metal_lots WHERE smelter_node_id = ?').get('S1').c >= 1, true
    );

    // FR-41: admin memilih smelter dan melihat rute Dijkstra
    const smelter = await request('PUT', `/api/lots/${res.body.lot.id}/smelter`, testUsers.admin,
      { smelter_node_id: 'S1' });
    assert.strictEqual(smelter.status, 200, JSON.stringify(smelter.body));
    assert.strictEqual(smelter.body.smelter_node_id, 'S1');
    assert.strictEqual(smelter.body.jarak, 11.0);
    assert.deepStrictEqual(smelter.body.rute, ['P1', 'R5', 'S1']);
  });

  it('lot ditolak bila barang belum SCAN_LOGAM (409) dan role pengguna (403)', async () => {
    const itemId = makeItem('DAUR_ULANG', 'Lot belum discan');

    const notScanned = await request('POST', '/api/lots', testUsers.petugas, { item_id: itemId, berat: 1 });
    assert.strictEqual(notScanned.status, 409, JSON.stringify(notScanned.body));

    const forbidden = await request('POST', '/api/lots', testUsers.pengguna, { item_id: itemId, berat: 1 });
    assert.strictEqual(forbidden.status, 403, JSON.stringify(forbidden.body));
  });

  // ---------- QA adversarial: role & validasi ----------
  it('proses scan dan ubah smelter ditolak untuk role di bawah admin/petugas', async () => {
    const itemId = makeItem('DAUR_ULANG', 'Role check scan');
    const proc = await request('POST', '/api/iot/scan/process', testUsers.pengguna, { limit: 1 });
    assert.strictEqual(proc.status, 403, JSON.stringify(proc.body));

    // petugaan tidak bisa mengubah smelter via PUT (admin only)
    const putPetugas = await request('PUT', '/api/lots/1/smelter', testUsers.petugas, { smelter_node_id: 'S1' });
    assert.strictEqual(putPetugas.status, 403, JSON.stringify(putPetugas.body));
  });

  it('petugas tidak bisa memilih smelter saat buat lot (FR-41: admin yang memilih)', async () => {
    const itemId = makeItem('DAUR_ULANG', 'Petugas coba pilih smelter');
    await request('POST', '/api/iot/scan', null, scanBody(itemId), { 'x-api-key': DEVICE_KEY });
    await request('POST', '/api/iot/scan/process', testUsers.petugas, { limit: 10 });

    // smelter_node_id dari petugas diabaikan, default Dijkstra ke S1
    const res = await request('POST', '/api/lots', testUsers.petugas, {
      item_id: itemId, berat: 1.5, smelter_node_id: 'S_TIDAK_ADA',
    });
    assert.strictEqual(res.status, 201, JSON.stringify(res.body));
    assert.strictEqual(res.body.lot.smelter_node_id, 'S1');
  });

  it('lot menolak berat tidak valid dan admin memilih smelter tak terdaftar', async () => {
    const itemId = makeItem('DAUR_ULANG', 'Berat invalid');
    await request('POST', '/api/iot/scan', null, scanBody(itemId), { 'x-api-key': DEVICE_KEY });
    await request('POST', '/api/iot/scan/process', testUsers.petugas, { limit: 10 });

    const badWeight = await request('POST', '/api/lots', testUsers.petugas, { item_id: itemId, berat: 0 });
    assert.strictEqual(badWeight.status, 400, JSON.stringify(badWeight.body));

    const okLot = await request('POST', '/api/lots', testUsers.petugas, { item_id: itemId, berat: 2 });
    assert.strictEqual(okLot.status, 201, JSON.stringify(okLot.body));

    const badSmelter = await request('PUT', `/api/lots/${okLot.body.lot.id}/smelter`, testUsers.admin,
      { smelter_node_id: 'S_TIDAK_ADA' });
    assert.strictEqual(badSmelter.status, 400, JSON.stringify(badSmelter.body));
  });

  // ---------- 10D-3: GET /api/petugas/scans & GET /api/lots ----------
  it('10D-3: GET /api/petugas/scans cek role, antrean & riwayat tanpa api_key_hash', async () => {
    const itemId = makeItem('DAUR_ULANG', 'Cek snapshot scan 10D-3');
    const enq = await request('POST', '/api/iot/scan', null, scanBody(itemId, 'logam'), { 'x-api-key': DEVICE_KEY });
    assert.strictEqual(enq.status, 202);

    const noAuth = await request('GET', '/api/petugas/scans', null);
    assert.strictEqual(noAuth.status, 401);

    const forbid = await request('GET', '/api/petugas/scans', testUsers.pengguna);
    assert.strictEqual(forbid.status, 403);

    const res = await request('GET', '/api/petugas/scans', testUsers.petugas);
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    assert.ok(Array.isArray(res.body.queue));
    assert.ok(res.body.queue_size >= 1);
    assert.ok(Array.isArray(res.body.scans));
    assert.strictEqual(JSON.stringify(res.body).includes('api_key_hash'), false);

    // Kosongkan antrean agar tidak mempengaruhi test lain
    await request('POST', '/api/iot/scan/process', testUsers.petugas, { limit: 10 });
    const afterProc = await request('GET', '/api/petugas/scans', testUsers.admin);
    assert.strictEqual(afterProc.status, 200);
    assert.strictEqual(afterProc.body.queue_size, 0);
    assert.ok(afterProc.body.scans.some((s) => s.item_id === itemId && s.judul === 'Cek snapshot scan 10D-3'));
  });

  it('10D-3: GET /api/lots cek role, urut terbaru, & tanpa api_key_hash', async () => {
    const noAuth = await request('GET', '/api/lots', null);
    assert.strictEqual(noAuth.status, 401);

    const forbid = await request('GET', '/api/lots', testUsers.pengguna);
    assert.strictEqual(forbid.status, 403);

    const res = await request('GET', '/api/lots', testUsers.petugas);
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    assert.ok(Array.isArray(res.body));
    assert.ok(res.body.length >= 1);
    assert.strictEqual(JSON.stringify(res.body).includes('api_key_hash'), false);
    if (res.body.length >= 2) {
      assert.ok(res.body[0].id >= res.body[1].id, 'urut terbaru (id DESC)');
    }
    assert.ok(res.body[0].item_judul);
    assert.ok(res.body[0].smelter_node_id);
  });
});
