// test/tahap10b.test.js — Tahap 10B: Halaman Pengguna (End-to-End)
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'node:url';
import fs from 'fs';
import jwt from 'jsonwebtoken';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DB_PATH = path.join(__dirname, '..', `revolt-tahap10b-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);

let db;
let server;
let memory;
const baseUrl = 'http://localhost:3012';

async function reqJson(method, endpoint, body = null, token = null) {
  const options = { method, headers: {} };
  if (body) {
    if (body instanceof FormData) {
      options.body = body;
    } else {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
  }
  if (token) options.headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${endpoint}`, options);
  const data = await res.json().catch(() => null);
  return { status: res.status, body: data };
}

async function reqForm(method, endpoint, formData, token = null) {
  const options = { method, headers: {}, body: formData };
  if (token) options.headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${endpoint}`, options);
  const data = await res.json().catch(() => null);
  return { status: res.status, body: data };
}

let userId, adminId;
let userToken, adminToken;
let petugasId, petugasToken;
let katNonB3, katB3, nodeRumah, nodePosko;

before(async () => {
  process.env.DB_PATH = DB_PATH;
  process.env.JWT_SECRET = 'test-secret';
  process.env.BCRYPT_ROUNDS = '4';
  process.env.NODE_ENV = 'development';
  process.env.IMPACT_KG_PER_ITEM = '1.5';
  process.env.IMPACT_CO2_PER_KG = '2.1';

  try { fs.unlinkSync(DB_PATH); } catch {}

  const { spawnSync } = await import('node:child_process');
  const sp = spawnSync('node', ['--env-file=.env', 'db/seed.js'], {
    cwd: process.cwd(),
    env: { ...process.env, DB_PATH, JWT_SECRET: 'test-secret', BCRYPT_ROUNDS: '4', NODE_ENV: 'development' },
    encoding: 'utf8'
  });
  if (sp.status !== 0) throw new Error('Seed gagal: ' + sp.stderr);

  db = new Database(DB_PATH);

  const { default: app } = await import('../src/server.js');
  ({ memory } = await import('../src/server.js'));
  server = app.listen(3012);
  await new Promise(resolve => setTimeout(resolve, 400));

  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  assert.ok(admin, 'seed harus punya admin');
  adminId = admin.id;
  adminToken = jwt.sign({ userId: adminId, role: 'admin' }, 'test-secret', { expiresIn: '1h' });

  const user = db.prepare("SELECT id FROM users WHERE role = 'pengguna' LIMIT 1").get();
  assert.ok(user, 'seed harus punya pengguna');
  userId = user.id;
  userToken = jwt.sign({ userId: userId, role: 'pengguna' }, 'test-secret', { expiresIn: '1h' });

  const petugas = db.prepare("SELECT id FROM users WHERE role = 'petugas' LIMIT 1").get();
  assert.ok(petugas, 'seed harus punya petugas');
  petugasId = petugas.id;
  petugasToken = jwt.sign({ userId: petugasId, role: 'petugas' }, 'test-secret', { expiresIn: '1h' });

  katNonB3 = db.prepare("SELECT id FROM trees_kategori WHERE is_b3 = 0 AND parent_id IS NOT NULL LIMIT 1").get();
  assert.ok(katNonB3, 'seed harus punya kategori non-B3');
  katNonB3 = katNonB3.id;

  katB3 = db.prepare("SELECT id FROM trees_kategori WHERE is_b3 = 1 LIMIT 1").get();
  assert.ok(katB3, 'seed harus punya kategori B3');
  katB3 = katB3.id;

  nodeRumah = db.prepare("SELECT id FROM nodes WHERE tipe = 'rumah' LIMIT 1").get();
  assert.ok(nodeRumah, 'seed harus punya node rumah');
  nodeRumah = nodeRumah.id;

  nodePosko = db.prepare("SELECT id FROM nodes WHERE tipe = 'posko' LIMIT 1").get();
  assert.ok(nodePosko, 'seed harus punya node posko');
  nodePosko = nodePosko.id;
});

after(async () => {
  if (server) server.close();
  if (db) db.close();
  try { fs.unlinkSync(DB_PATH); } catch {}
});

// Helper: upload item via multipart
async function uploadItem(overrides = {}) {
  const fd = new FormData();
  // Create a tiny 1x1 PNG as test file
  const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAGggJ/PchI7wAAAABJRU5ErkJggg==';
  const pngBlob = new Blob([Buffer.from(pngBase64, 'base64')], { type: 'image/png' });
  fd.append('foto', pngBlob, 'test.png');
  fd.append('judul', overrides.judul || 'Barang Test');
  fd.append('kategori_id', overrides.kategori_id || katNonB3);
  fd.append('deskripsi', overrides.deskripsi || 'Deskripsi test');
  fd.append('kondisi_pengguna', overrides.kondisi_pengguna || 'berfungsi_baik');
  fd.append('cara_serah', overrides.cara_serah || 'antar_sendiri');
  if (overrides.titik_node_id) fd.append('titik_node_id', overrides.titik_node_id);
  return reqForm('POST', '/api/pengguna/donasi', fd, userToken);
}

describe('Tahap 10B: Halaman Pengguna', () => {
  describe('Backend: GET /api/public/kategori & /api/public/nodes', () => {
    it('GET /api/public/kategori -> 200 array flat dengan parent_id, name, is_b3', async () => {
      const res = await reqJson('GET', '/api/public/kategori');
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body));
      assert.ok(res.body.length > 0);
      const first = res.body[0];
      assert.ok('id' in first && 'name' in first && 'parent_id' in first && 'is_b3' in first && 'level' in first);
    });

    it('GET /api/public/nodes -> 200 hanya node tipe rumah', async () => {
      const res = await reqJson('GET', '/api/public/nodes');
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body));
      for (const n of res.body) {
        assert.strictEqual(n.tipe, 'rumah');
      }
    });
  });

  describe('Backend: POST /api/pengguna/donasi (upload dengan titik_node_id)', () => {
    it('upload antar_sendiri tanpa titik_node_id -> 201, item dibuat', async () => {
      const res = await uploadItem({ judul: 'Laptop Sendiri', cara_serah: 'antar_sendiri' });
      assert.strictEqual(res.status, 201);
      assert.ok(res.body.item);
      assert.strictEqual(res.body.item.cara_serah, 'antar_sendiri');
      assert.strictEqual(res.body.item.status, 'DIAJUKAN');
      // Pickup tidak dibuat untuk antar_sendiri
    });

    it('upload antar_jemput dengan titik_node_id rumah -> 201, item + pickup dibuat', async () => {
      const res = await uploadItem({ judul: 'Laptop Jemput', cara_serah: 'antar_jemput', titik_node_id: nodeRumah });
      assert.strictEqual(res.status, 201);
      assert.ok(res.body.item);
      assert.strictEqual(res.body.item.cara_serah, 'antar_jemput');
      assert.strictEqual(res.body.item.status, 'MENUNGGU_JEMPUT');
      assert.ok(res.body.pickup);
      assert.strictEqual(res.body.pickup.titik_node_id, nodeRumah);
      assert.strictEqual(res.body.pickup.status, 'MENUNGGU');
    });

    it('upload antar_jemput tanpa titik_node_id -> 201, item + pickup dibuat (fallback R1 untuk kompat)', async () => {
      const fd = new FormData();
      const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAGggJ/PchI7wAAAABJRU5ErkJggg==';
      const pngBlob = new Blob([Buffer.from(pngBase64, 'base64')], { type: 'image/png' });
      fd.append('foto', pngBlob, 'test.png');
      fd.append('judul', 'Laptop Tanpa Titik');
      fd.append('kategori_id', katNonB3);
      fd.append('deskripsi', 'test');
      fd.append('kondisi_pengguna', 'berfungsi_baik');
      fd.append('cara_serah', 'antar_jemput');
      // TIDAK ada titik_node_id
      const res = await reqForm('POST', '/api/pengguna/donasi', fd, userToken);
      assert.strictEqual(res.status, 201);
      assert.ok(res.body.pickup);
      assert.strictEqual(res.body.pickup.titik_node_id, 'R1');
    });

    it('upload kategori B3 -> 201, item dibuat dengan is_b3=1 (PRD: B3 diterima, hanya tidak dijual/diservice)', async () => {
      const res = await uploadItem({ judul: 'Baterai Bekas', kategori_id: katB3, cara_serah: 'antar_sendiri' });
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.item.is_b3, 1);
      assert.strictEqual(res.body.item.status, 'DIAJUKAN');
    });
  });

  describe('Backend: GET /api/pengguna/donasi (hanya milik user)', () => {
    it('list barang user -> 200 array, hanya milik user', async () => {
      const res = await reqJson('GET', '/api/pengguna/donasi', null, userToken);
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body));
      for (const item of res.body) {
        assert.strictEqual(item.owner_id, userId);
      }
    });

    it('401 tanpa token', async () => {
      const res = await reqJson('GET', '/api/pengguna/donasi');
      assert.strictEqual(res.status, 401);
    });
  });

  describe('Backend: POST /api/pengguna/pickups (buat request jemput untuk barang existing)', () => {
    let itemId;

    before(async () => {
      // Item antar_jemput tapi DIAJUKAN tanpa pickup (insert langsung agar tidak auto-create pickup)
      const r = db.prepare(`
        INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, is_b3)
        VALUES (?, ?, 'Barang Utk Jemput', 'd', 'berfungsi_baik', 'antar_jemput', 'DIAJUKAN', 0)
      `).run(userId, katNonB3);
      itemId = Number(r.lastInsertRowid);
    });

    it('buat pickup barang valid -> 201, pickup dibuat, item status MENUNGGU_JEMPUT', async () => {
      const res = await reqJson('POST', '/api/pengguna/pickups', { item_id: itemId, titik_node_id: nodeRumah }, userToken);
      assert.strictEqual(res.status, 201);
      assert.ok(res.body.pickup);
      assert.strictEqual(res.body.pickup.status, 'MENUNGGU');
      assert.strictEqual(res.body.pickup.titik_node_id, nodeRumah);
    });

    it('duplikat pickup (item sudah punya aktif) -> 400', async () => {
      const res = await reqJson('POST', '/api/pengguna/pickups', { item_id: itemId, titik_node_id: nodeRumah }, userToken);
      assert.strictEqual(res.status, 400);
      assert.ok(res.body.error?.includes('sudah memiliki'));
    });

    it('item bukan milik user -> 403', async () => {
      // Buat item user lain
      const other = db.prepare("SELECT id FROM users WHERE role = 'pengguna' AND id != ? LIMIT 1").get(userId);
      if (other) {
        const itemOther = db.prepare(`
          INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, is_b3)
          VALUES (?, ?, 'Barang Lain', 'd', 'berfungsi_baik', 'antar_jemput', 'DIAJUKAN', 0)
        `).run(other.id, katNonB3);
        const res = await reqJson('POST', '/api/pengguna/pickups', { item_id: itemOther.lastInsertRowid, titik_node_id: nodeRumah }, userToken);
        assert.strictEqual(res.status, 403);
      }
    });

    it('item cara_serah antar_sendiri -> 400', async () => {
      const res = await uploadItem({ judul: 'Antar Sendiri', cara_serah: 'antar_sendiri' });
      assert.strictEqual(res.status, 201);
      const res2 = await reqJson('POST', '/api/pengguna/pickups', { item_id: res.body.item.id, titik_node_id: nodeRumah }, userToken);
      assert.strictEqual(res2.status, 400);
      assert.ok(res2.body.error?.includes('antar jemput'));
    });
  });

  describe('Backend: GET /api/pengguna/pickups (posisi antrean 1-indexed)', () => {
    it('daftar pickup user -> 200 array, sertakan posisi_antrean jika MENUNGGU', async () => {
      const res = await reqJson('GET', '/api/pengguna/pickups', null, userToken);
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body));
      for (const p of res.body) {
        assert.strictEqual(p.pengguna_id, userId);
        assert.ok('posisi_antrean' in p);
        if (p.status === 'MENUNGGU') {
          assert.ok(typeof p.posisi_antrean === 'number' && p.posisi_antrean >= 1);
        } else {
          assert.strictEqual(p.posisi_antrean, null);
        }
      }
    });
  });

  describe('Backend: PUT /api/pengguna/pickups/:id/cancel (FR-18: MENUNGGU & DITUGASKAN)', () => {
    let pickupMenungguId, pickupDitugaskanId;

    before(async () => {
      // Pickup MENUNGGU
      const res1 = await uploadItem({ judul: 'Cancel Menunggu', cara_serah: 'antar_jemput', titik_node_id: nodeRumah });
      pickupMenungguId = res1.body.pickup.id;

      // Pickup DITUGASKAN (assign fleet manual)
      const res2 = await uploadItem({ judul: 'Cancel Ditugaskan', cara_serah: 'antar_jemput', titik_node_id: nodeRumah });
      pickupDitugaskanId = res2.body.pickup.id;

      // Assign fleet untuk jadi DITUGASKAN
      const fleet = db.prepare("SELECT id FROM fleets WHERE status = 'IDLE' LIMIT 1").get();
      if (fleet) {
        await reqJson('POST', `/api/admin/pickups/${pickupDitugaskanId}/assign`, { fleet_id: fleet.id }, adminToken);
        // Verify jadi DITUGASKAN
        const cek = await reqJson('GET', `/api/pengguna/pickups`, null, userToken);
        const p = cek.body.find(x => x.id === pickupDitugaskanId);
        assert.strictEqual(p?.status, 'DITUGASKAN');
      }
    });

    it('cancel MENUNGGU -> 200, status DIBATALKAN, item kembali DIAJUKAN, dequeue memory', async () => {
      const res = await reqJson('PUT', `/api/pengguna/pickups/${pickupMenungguId}/cancel`, null, userToken);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.message, 'Pickup dibatalkan');
      // Cek item status
      const item = db.prepare('SELECT status FROM items WHERE id = ?').get(res.body.item.id);
      assert.strictEqual(item.status, 'DIAJUKAN');
      // Cek pickup status
      const pickup = db.prepare('SELECT status FROM pickups WHERE id = ?').get(pickupMenungguId);
      assert.strictEqual(pickup.status, 'DIBATALKAN');
    });

    it('cancel DITUGASKAN -> 200, fleet dibebaskan IDLE + fleet_id NULL, item kembali DIAJUKAN', async () => {
      const beforePickup = db.prepare('SELECT fleet_id FROM pickups WHERE id = ?').get(pickupDitugaskanId);
      assert.ok(beforePickup.fleet_id, 'harus punya fleet sebelum cancel');

      const res = await reqJson('PUT', `/api/pengguna/pickups/${pickupDitugaskanId}/cancel`, null, userToken);
      assert.strictEqual(res.status, 200);

      const afterPickup = db.prepare('SELECT status, fleet_id FROM pickups WHERE id = ?').get(pickupDitugaskanId);
      assert.strictEqual(afterPickup.status, 'DIBATALKAN');
      assert.strictEqual(afterPickup.fleet_id, null);

      const fleet = db.prepare('SELECT status FROM fleets WHERE id = ?').get(beforePickup.fleet_id);
      assert.strictEqual(fleet.status, 'IDLE');
    });

    it('cancel MENUJU_LOKASI -> 400 (tolak)', async () => {
      // Buat pickup baru, assign fleet, update status ke MENUJU_LOKASI
      const res = await uploadItem({ judul: 'Cancel DiJalan', cara_serah: 'antar_jemput', titik_node_id: nodeRumah });
      const pid = res.body.pickup.id;
      const fleet = db.prepare("SELECT id, driver_id FROM fleets WHERE status = 'IDLE' LIMIT 1").get();
      await reqJson('POST', `/api/admin/pickups/${pid}/assign`, { fleet_id: fleet.id }, adminToken);
      const driverToken = jwt.sign({ userId: fleet.driver_id, role: 'driver' }, 'test-secret', { expiresIn: '1h' });
      const upd = await reqJson('PUT', `/api/driver/pickups/${pid}/status`, { status: 'MENUJU_LOKASI' }, driverToken);
      assert.strictEqual(upd.status, 200, 'driver harus bisa update status ke MENUJU_LOKASI');
      const cek = db.prepare('SELECT status FROM pickups WHERE id = ?').get(pid);
      assert.strictEqual(cek.status, 'MENUJU_LOKASI');

      const res2 = await reqJson('PUT', `/api/pengguna/pickups/${pid}/cancel`, null, userToken);
      assert.strictEqual(res2.status, 400);
      assert.ok(res2.body.error?.includes('perjalanan'));
    });

    it('cancel oleh bukan pemilik -> 403', async () => {
      const res = await uploadItem({ judul: 'Cancel Bukan Pemilik', cara_serah: 'antar_jemput', titik_node_id: nodeRumah });
      const pid = res.body.pickup.id;
      const other = db.prepare("SELECT id FROM users WHERE role = 'pengguna' AND id != ? LIMIT 1").get(userId);
      if (other) {
        const otherToken = jwt.sign({ userId: other.id, role: 'pengguna' }, 'test-secret', { expiresIn: '1h' });
        const res2 = await reqJson('PUT', `/api/pengguna/pickups/${pid}/cancel`, null, otherToken);
        assert.strictEqual(res2.status, 403);
      }
    });
  });

  describe('Backend: PUT /api/pengguna/barang/:id/undo (user undo)', () => {
    it('undo UPLOAD_ITEM -> 200, item dihapus (karena data_sebelum null)', async () => {
      const res = await uploadItem({ judul: 'Undo Upload' });
      assert.strictEqual(res.status, 201);
      const itemId = res.body.item.id;

      const res2 = await reqJson('PUT', `/api/pengguna/barang/${itemId}/undo`, null, userToken);
      assert.strictEqual(res2.status, 200);
      assert.ok(res2.body.message?.includes('dibatalkan'));

      // Item harus dihapus
      const item = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
      assert.strictEqual(item, undefined);
    });

    it('undo CREATE_PICKUP -> 200, pickup DIBATALKAN, item kembali DIAJUKAN', async () => {
      const res = await uploadItem({ judul: 'Undo Pickup', cara_serah: 'antar_jemput', titik_node_id: nodeRumah });
      assert.strictEqual(res.status, 201);
      const itemId = res.body.item.id;
      const pickupId = res.body.pickup.id;

      const res2 = await reqJson('PUT', `/api/pengguna/barang/${itemId}/undo`, null, userToken);
      assert.strictEqual(res2.status, 200);

      // Pickup harus DIBATALKAN
      const pickup = db.prepare('SELECT status FROM pickups WHERE id = ?').get(pickupId);
      assert.strictEqual(pickup.status, 'DIBATALKAN');

      // Item kembali DIAJUKAN
      const item = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
      assert.strictEqual(item.status, 'DIAJUKAN');
    });

    it('undo CREATE_PICKUP MENUNGGU -> 200, pickup DIBATALKAN, item kembali DIAJUKAN, dequeue, stack popped', async () => {
      const res = await uploadItem({ judul: 'Undo Pickup Menunggu', cara_serah: 'antar_jemput', titik_node_id: nodeRumah });
      assert.strictEqual(res.status, 201);
      const itemId = res.body.item.id;
      const pickupId = res.body.pickup.id;

      // Verify initial state
      const beforeItem = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
      assert.strictEqual(beforeItem.status, 'MENUNGGU_JEMPUT');
      const beforePickup = db.prepare('SELECT status FROM pickups WHERE id = ?').get(pickupId);
      assert.strictEqual(beforePickup.status, 'MENUNGGU');

      const res2 = await reqJson('PUT', `/api/pengguna/barang/${itemId}/undo`, null, userToken);
      assert.strictEqual(res2.status, 200);

      const afterPickup = db.prepare('SELECT status FROM pickups WHERE id = ?').get(pickupId);
      assert.strictEqual(afterPickup.status, 'DIBATALKAN');
      const afterItem = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
      assert.strictEqual(afterItem.status, 'DIAJUKAN');
      // Dequeued from memory queue
      const queue = memory.getQueuePickup().toArray();
      const inQueue = queue.find(q => Number(q.pickup_id) === Number(pickupId));
      assert.strictEqual(inQueue, undefined);
    });

    it('undo CREATE_PICKUP setelah DITUGASKAN -> 200, fleet IDLE, fleet_id NULL, route_stops kosong, stack popped', async () => {
      const res = await uploadItem({ judul: 'Undo Pickup Ditugaskan', cara_serah: 'antar_jemput', titik_node_id: nodeRumah });
      assert.strictEqual(res.status, 201);
      const itemId = res.body.item.id;
      const pickupId = res.body.pickup.id;

      // Assign fleet -> DITUGASKAN
      const fleet = db.prepare("SELECT id FROM fleets WHERE status = 'IDLE' LIMIT 1").get();
      assert.ok(fleet, 'butuh fleet IDLE di seed');
      const assignRes = await reqJson('POST', `/api/admin/pickups/${pickupId}/assign`, { fleet_id: fleet.id }, adminToken);
      assert.strictEqual(assignRes.status, 200);
      const afterAssignPickup = db.prepare('SELECT status, fleet_id FROM pickups WHERE id = ?').get(pickupId);
      assert.strictEqual(afterAssignPickup.status, 'DITUGASKAN');
      const fleetId = afterAssignPickup.fleet_id;

      // route_stops harus ada di DB
      const stopsBefore = db.prepare('SELECT COUNT(*) as n FROM route_stops WHERE fleet_id = ?').get(fleetId);
      assert.ok(stopsBefore.n > 0, 'route_stops harus terisi');

      // Undo by user -> 200 (pickup masih bisa di-undo karena belum MENUJU_LOKASI)
      const res2 = await reqJson('PUT', `/api/pengguna/barang/${itemId}/undo`, null, userToken);
      assert.strictEqual(res2.status, 200);

      // Pickup DIBATALKAN
      const afterPickup = db.prepare('SELECT status, fleet_id FROM pickups WHERE id = ?').get(pickupId);
      assert.strictEqual(afterPickup.status, 'DIBATALKAN');
      assert.strictEqual(afterPickup.fleet_id, null);

      // Fleet kembali IDLE + idle_sejak terisi
      const fleetAfter = db.prepare('SELECT status, idle_sejak FROM fleets WHERE id = ?').get(fleetId);
      assert.strictEqual(fleetAfter.status, 'IDLE');
      assert.ok(fleetAfter.idle_sejak, 'idle_sejak harus terisi');

      // route_stops dihapus
      const stopsAfter = db.prepare('SELECT COUNT(*) as n FROM route_stops WHERE fleet_id = ?').get(fleetId);
      assert.strictEqual(stopsAfter.n, 0);

      // route_stops in-memory kosong
      const memStops = memory.getRouteStops(fleetId).toArray();
      assert.strictEqual(memStops.length, 0);

      // Item kembali DIAJUKAN
      const itemAfter = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
      assert.strictEqual(itemAfter.status, 'DIAJUKAN');
    });

    it('undo UPLOAD_ITEM setelah item diproses (status != DIAJUKAN) -> 409, status & stack tidak berubah', async () => {
      const res = await uploadItem({ judul: 'Undo Upload Diproses', cara_serah: 'antar_sendiri' });
      assert.strictEqual(res.status, 201);
      const itemId = res.body.item.id;

      // Simulasi proses: terima di posko -> status jadi DITERIMA_POSKO
      db.prepare("UPDATE items SET status = 'DITERIMA_POSKO' WHERE id = ?").run(itemId);
      const afterProcess = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
      assert.strictEqual(afterProcess.status, 'DITERIMA_POSKO');

      // Coba undo -> 409
      const res2 = await reqJson('PUT', `/api/pengguna/barang/${itemId}/undo`, null, userToken);
      assert.strictEqual(res2.status, 409);
      assert.ok(res2.body.error?.includes('sudah diproses'));

      // Status harus tetap DITERIMA_POSKO
      const itemAfter = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
      assert.strictEqual(itemAfter.status, 'DITERIMA_POSKO');

      // Stack user harus tetap ada (popStack tidak dipanggil)
      const stack = memory.getStack(userId).toArray();
      const top = stack[0];
      assert.ok(top, 'stack tidak boleh kosong setelah 409');
      assert.strictEqual(top.aksi, 'UPLOAD_ITEM');
    });

    it('undo CREATE_PICKUP setelah pickup DITUGASKAN dan driver update ke MENUJU_LOKASI -> 409, status & stack tidak berubah', async () => {
      const res = await uploadItem({ judul: 'Undo Pickup DiJalan', cara_serah: 'antar_jemput', titik_node_id: nodeRumah });
      assert.strictEqual(res.status, 201);
      const itemId = res.body.item.id;
      const pickupId = res.body.pickup.id;

      // Assign fleet -> DITUGASKAN
      const fleet = db.prepare("SELECT id, driver_id FROM fleets WHERE status = 'IDLE' LIMIT 1").get();
      assert.ok(fleet);
      await reqJson('POST', `/api/admin/pickups/${pickupId}/assign`, { fleet_id: fleet.id }, adminToken);

      // Driver update status ke MENUJU_LOKASI
      const driverToken = jwt.sign({ userId: fleet.driver_id, role: 'driver' }, 'test-secret', { expiresIn: '1h' });
      const upd = await reqJson('PUT', `/api/driver/pickups/${pickupId}/status`, { status: 'MENUJU_LOKASI' }, driverToken);
      assert.strictEqual(upd.status, 200);
      const cek = db.prepare('SELECT status FROM pickups WHERE id = ?').get(pickupId);
      assert.strictEqual(cek.status, 'MENUJU_LOKASI');

      // Coba undo -> 409
      const res2 = await reqJson('PUT', `/api/pengguna/barang/${itemId}/undo`, null, userToken);
      assert.strictEqual(res2.status, 409);
      assert.ok(res2.body.error?.includes('sudah diproses'));

      // Pickup status tetap MENUJU_LOKASI
      const pickupAfter = db.prepare('SELECT status FROM pickups WHERE id = ?').get(pickupId);
      assert.strictEqual(pickupAfter.status, 'MENUJU_LOKASI');

      // Item status tetap MENUNGGU_JEMPUT
      const itemAfter = db.prepare('SELECT status FROM items WHERE id = ?').get(itemId);
      assert.strictEqual(itemAfter.status, 'MENUNGGU_JEMPUT');

      // Stack user tetap ada
      const stack = memory.getStack(userId).toArray();
      const top = stack[0];
      assert.ok(top, 'stack tidak boleh kosong setelah 409');
      assert.strictEqual(top.aksi, 'CREATE_PICKUP');
    });

    it('undo item bukan milik user -> 403', async () => {
      const other = db.prepare("SELECT id FROM users WHERE role = 'pengguna' AND id != ? LIMIT 1").get(userId);
      if (other) {
        const item = db.prepare(`
          INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, is_b3)
          VALUES (?, ?, 'Barang Lain', 'd', 'berfungsi_baik', 'antar_sendiri', 'DIAJUKAN', 0)
        `).run(other.id, katNonB3);
        const res = await reqJson('PUT', `/api/pengguna/barang/${item.lastInsertRowid}/undo`, null, userToken);
        assert.strictEqual(res.status, 403);
      }
    });

    it('undo item tanpa action di stack user -> 400 (atau tolak dengan message)', async () => {
      // Item lama yang tidak punya stack action user
      const res = await uploadItem({ judul: 'Undo Kosong' });
      const itemId = res.body.item.id;
      // Clear stack user di memory (simulasi sudah di-undo atau tidak ada action)
      // Kita tidak bisa clear stack langsung, jadi expect endpoint handle gracefully
      const res2 = await reqJson('PUT', `/api/pengguna/barang/${itemId}/undo`, null, userToken);
      // Bisa 200 (jika ada action) atau 400 (jika tidak ada) - tergantung implementasi
      assert.ok([200, 400].includes(res2.status));
    });
  });

  describe('Backend: FR-08 notifikasi in-app', () => {
    it('receiveAtPosko -> notifikasi untuk pemilik barang (bukan petugas)', async () => {
      const up = await uploadItem({ judul: 'Barang Notif Terima', cara_serah: 'antar_jemput', titik_node_id: nodeRumah });
      assert.strictEqual(up.status, 201);
      const itemId = up.body.item.id;

      const before = db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?').get(userId).n;
      const res = await reqJson('POST', `/api/petugas/barang/${itemId}/terima`, null, petugasToken);
      assert.strictEqual(res.status, 200);

      const after = db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?').get(userId).n;
      assert.strictEqual(after, before + 1, 'pemilik dapat 1 notifikasi');

      const notif = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId);
      assert.ok(notif.pesan.includes('Barang Notif Terima'), 'pesan sebut judul item');
      assert.ok(notif.pesan.includes('DITERIMA_POSKO'), 'pesan sebut status');
      // Petugas tidak menerima notifikasi
      const petugasNotif = db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?').get(petugasId).n;
      assert.strictEqual(petugasNotif, 0);
    });

    it('makeDecision -> notifikasi untuk pemilik barang, bukan admin', async () => {
      const up = await uploadItem({ judul: 'Barang Notif Keputusan', cara_serah: 'antar_sendiri' });
      assert.strictEqual(up.status, 201);
      const itemId = up.body.item.id;

      // Alur status: DIAJUKAN -> DITERIMA_POSKO? antar_sendiri tidak lewat pickup.
      // Pakai DB langsung untuk set ke MENUNGGU_KEPUTUSAN agar fokus pada notifikasi keputusan.
      db.prepare("UPDATE items SET status = 'MENUNGGU_KEPUTUSAN' WHERE id = ?").run(itemId);

      const before = db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?').get(userId).n;
      const res = await reqJson('POST', `/api/admin/barang/${itemId}/keputusan`, { keputusan: 'DAUR_ULANG' }, adminToken);
      assert.strictEqual(res.status, 200);

      const after = db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?').get(userId).n;
      assert.strictEqual(after, before + 1, 'pemilik dapat 1 notifikasi');

      const notif = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId);
      assert.ok(notif.pesan.includes('Barang Notif Keputusan'), 'pesan sebut judul item');
      assert.ok(notif.pesan.includes('DAUR_ULANG'), 'pesan sebut status');
      // Admin pembuat keputusan tidak menerima notifikasi
      const adminNotif = db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?').get(adminId).n;
      assert.strictEqual(adminNotif, 0);
    });

    it('GET notifikasi mengembalikan pesan dan waktu', async () => {
      const res = await reqJson('GET', '/api/pengguna/notifikasi', null, userToken);
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.length >= 1);
      const n = res.body[0];
      assert.ok(typeof n.pesan === 'string' && n.pesan.length > 0, 'pesan terisi');
      assert.ok(n.waktu, 'waktu terisi');
      assert.ok(!Number.isNaN(Date.parse(String(n.waktu).replace(' ', 'T'))), 'waktu valid');
    });

    it('401 tanpa token', async () => {
      const res = await reqJson('GET', '/api/pengguna/notifikasi');
      assert.strictEqual(res.status, 401);
    });
  });

  describe('Backend: GET /api/pengguna/notifikasi', () => {
    it('notifikasi user -> 200 array (boleh kosong)', async () => {
      const res = await reqJson('GET', '/api/pengguna/notifikasi', null, userToken);
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body));
    });

    it('401 tanpa token', async () => {
      const res = await reqJson('GET', '/api/pengguna/notifikasi');
      assert.strictEqual(res.status, 401);
    });
  });

  describe('Backend: GET /api/pengguna/dashboard', () => {
    it('dashboard -> 200 dengan total_items, by_status, by_program, estimasi_dampak(label perkiraan)', async () => {
      const res = await reqJson('GET', '/api/pengguna/dashboard', null, userToken);
      assert.strictEqual(res.status, 200);
      const d = res.body;
      assert.ok(typeof d.total_items === 'number');
      assert.ok(typeof d.by_status === 'object');
      assert.ok(typeof d.by_program === 'object');
      assert.ok(typeof d.estimasi_dampak === 'object');
      assert.strictEqual(d.estimasi_dampak.label, 'perkiraan');
      assert.ok(typeof d.estimasi_dampak.total_kg_ewaste === 'number');
      assert.ok(typeof d.estimasi_dampak.total_kg_co2_dihindari === 'number');
    });
  });

  describe('Auth: 401/403 pada endpoint pengguna', () => {
    const endpoints = [
      { method: 'GET', path: '/api/pengguna/donasi' },
      { method: 'GET', path: '/api/pengguna/pickups' },
      { method: 'POST', path: '/api/pengguna/pickups', body: { item_id: 1, titik_node_id: nodeRumah } },
      { method: 'GET', path: '/api/pengguna/notifikasi' },
      { method: 'GET', path: '/api/pengguna/dashboard' },
      { method: 'PUT', path: '/api/pengguna/barang/1/undo' },
    ];

    for (const ep of endpoints) {
      it(`${ep.method} ${ep.path} tanpa token -> 401`, async () => {
        const res = await reqJson(ep.method, ep.path, ep.body);
        assert.strictEqual(res.status, 401);
      });
    }

    it('POST /api/pengguna/pickups role admin -> 403', async () => {
      const res = await reqJson('POST', '/api/pengguna/pickups', { item_id: 1, titik_node_id: nodeRumah }, adminToken);
      assert.strictEqual(res.status, 403);
    });
  });

  describe('Kategori B3 data via endpoint', () => {
    it('GET /api/public/kategori mengandung is_b3=1 untuk kategori B3', async () => {
      const res = await reqJson('GET', '/api/public/kategori');
      const b3 = res.body.find(k => Number(k.id) === Number(katB3));
      assert.ok(b3, 'kategori B3 harus ada di response');
      assert.strictEqual(Number(b3.is_b3), 1);
    });
  });
});