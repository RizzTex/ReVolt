// test/tahap10c.test.js — Tahap 10C: Peta Graph & Pelacakan Armada
// Cakupan backend: GET /api/public/graph, GET /api/pengguna/armada (auth + ownership),
// GET /api/driver/armada & GET /api/admin/fleets (data peta), dan gerak armada.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'node:url';
import fs from 'fs';
import jwt from 'jsonwebtoken';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DB_PATH = path.join(__dirname, '..', `revolt-tahap10c-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);

let db;
let server;
let pickupsService;
const baseUrl = 'http://localhost:3013';

async function reqJson(method, endpoint, body = null, token = null) {
  const options = { method, headers: {} };
  if (body) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  if (token) options.headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${endpoint}`, options);
  const data = await res.json().catch(() => null);
  return { status: res.status, body: data };
}

let user1Id, user2Id, user3Id, adminId, driver1Id;
let user1Token, user2Token, user3Token, adminToken, driver1Token;
let katNonB3, nodeRumah, nodePosko;

const sign = (userId, role) => jwt.sign({ userId, role }, 'test-secret', { expiresIn: '1h' });

// Buat item lalu permintaan jemput langsung via API (insert item dulu agar tidak auto-create pickup).
function makePickupFor(userId, judul) {
  const r = db.prepare(`
    INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, is_b3)
    VALUES (?, ?, ?, 'd', 'berfungsi_baik', 'antar_jemput', 'DIAJUKAN', 0)
  `).run(userId, katNonB3, judul);
  return Number(r.lastInsertRowid);
}

before(async () => {
  process.env.DB_PATH = DB_PATH;
  process.env.JWT_SECRET = 'test-secret';
  process.env.BCRYPT_ROUNDS = '4';
  process.env.NODE_ENV = 'development';

  try { fs.unlinkSync(DB_PATH); } catch {}

  const { spawnSync } = await import('node:child_process');
  const sp = spawnSync('node', ['--env-file=.env', 'db/seed.js'], {
    cwd: process.cwd(),
    env: { ...process.env, DB_PATH, JWT_SECRET: 'test-secret', BCRYPT_ROUNDS: '4', NODE_ENV: 'development' },
    encoding: 'utf8',
  });
  if (sp.status !== 0) throw new Error('Seed gagal: ' + sp.stderr);

  db = new Database(DB_PATH);

  const mod = await import('../src/server.js');
  const app = mod.default;
  pickupsService = mod.pickupsService;
  server = app.listen(3013);
  await new Promise(r => setTimeout(r, 400));

  const users = db.prepare("SELECT id FROM users WHERE role = 'pengguna' ORDER BY id LIMIT 3").all();
  assert.ok(users.length >= 3, 'seed butuh minimal 3 pengguna');
  user1Id = users[0].id; user2Id = users[1].id; user3Id = users[2].id;
  user1Token = sign(user1Id, 'pengguna');
  user2Token = sign(user2Id, 'pengguna');
  user3Token = sign(user3Id, 'pengguna');

  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  adminId = admin.id; adminToken = sign(adminId, 'admin');

  const driver = db.prepare("SELECT id FROM users WHERE role = 'driver' ORDER BY id LIMIT 1").get();
  driver1Id = driver.id; driver1Token = sign(driver1Id, 'driver');

  katNonB3 = db.prepare("SELECT id FROM trees_kategori WHERE is_b3 = 0 AND parent_id IS NOT NULL LIMIT 1").get().id;
  nodeRumah = db.prepare("SELECT id FROM nodes WHERE tipe = 'rumah' LIMIT 1").get().id;
  nodePosko = db.prepare("SELECT id FROM nodes WHERE tipe = 'posko' LIMIT 1").get().id;
});

after(async () => {
  if (server) server.close();
  if (db) db.close();
  try { fs.unlinkSync(DB_PATH); } catch {}
});

describe('Tahap 10C: Peta Graph & Pelacakan Armada', () => {
  describe('Backend: GET /api/public/graph', () => {
    it('200 tanpa login, kembalikan nodes (id,nama,tipe,x,y) dan edges (from_id,to_id,jarak)', async () => {
      const res = await reqJson('GET', '/api/public/graph');
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body.nodes) && res.body.nodes.length > 0);
      assert.ok(Array.isArray(res.body.edges) && res.body.edges.length > 0);
      for (const n of res.body.nodes) {
        assert.ok('id' in n && 'nama' in n && 'tipe' in n && 'x' in n && 'y' in n);
        assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y));
      }
      for (const e of res.body.edges) {
        assert.ok('from_id' in e && 'to_id' in e && 'jarak' in e);
        assert.ok(Number.isFinite(e.jarak));
      }
    });

    it('edge tidak berpasangan ganda (from_id < to_id unik) & tipe node valid', async () => {
      const res = await reqJson('GET', '/api/public/graph');
      const seen = new Set();
      const tipeValid = new Set(['rumah', 'posko', 'mitra', 'smelter']);
      for (const e of res.body.edges) {
        const key = e.from_id < e.to_id ? `${e.from_id}|${e.to_id}` : `${e.to_id}|${e.from_id}`;
        assert.ok(!seen.has(key), 'edge duplikat: ' + key);
        seen.add(key);
      }
      for (const n of res.body.nodes) assert.ok(tipeValid.has(n.tipe), 'tipe node tak valid: ' + n.tipe);
    });

    it('graph memuat 4 tipe node (posko, rumah, mitra, smelter)', async () => {
      const res = await reqJson('GET', '/api/public/graph');
      const tipe = new Set(res.body.nodes.map(n => n.tipe));
      for (const t of ['posko', 'rumah', 'mitra', 'smelter']) assert.ok(tipe.has(t), 'tipe hilang: ' + t);
    });
  });

  describe('Backend: GET /api/pengguna/armada (auth + ownership)', () => {
    let fleetA, fleetB;

    before(async () => {
      // Pickup untuk user1 dan user2, tugaskan armada berbeda.
      const itemA = makePickupFor(user1Id, 'Barang User1');
      const rA = await reqJson('POST', '/api/pengguna/pickups', { item_id: itemA, titik_node_id: nodeRumah }, user1Token);
      assert.strictEqual(rA.status, 201);
      const pickupA = rA.body.pickup.id;

      const itemB = makePickupFor(user2Id, 'Barang User2');
      const rB = await reqJson('POST', '/api/pengguna/pickups', { item_id: itemB, titik_node_id: nodeRumah }, user2Token);
      assert.strictEqual(rB.status, 201);
      const pickupB = rB.body.pickup.id;

      const idle = db.prepare("SELECT id FROM fleets WHERE status = 'IDLE' ORDER BY id LIMIT 2").all();
      assert.ok(idle.length >= 2, 'butuh 2 armada IDLE');
      fleetA = idle[0].id;
      fleetB = idle[1].id;

      const asA = await reqJson('POST', `/api/admin/pickups/${pickupA}/assign`, { fleet_id: fleetA }, adminToken);
      assert.strictEqual(asA.status, 200, 'assign A gagal: ' + JSON.stringify(asA.body));
      const asB = await reqJson('POST', `/api/admin/pickups/${pickupB}/assign`, { fleet_id: fleetB }, adminToken);
      assert.strictEqual(asB.status, 200, 'assign B gagal: ' + JSON.stringify(asB.body));
    });

    it('401 tanpa token', async () => {
      const res = await reqJson('GET', '/api/pengguna/armada');
      assert.strictEqual(res.status, 401);
    });

    it('403 untuk role driver (bukan pengguna)', async () => {
      const res = await reqJson('GET', '/api/pengguna/armada', null, driver1Token);
      assert.strictEqual(res.status, 403);
    });

    it('user1 hanya melihat armada penjemput barangnya (bukan armada user2)', async () => {
      const res = await reqJson('GET', '/api/pengguna/armada', null, user1Token);
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body.fleets));
      assert.ok(res.body.fleets.length >= 1, 'user1 harus melihat minimal 1 armada');
      for (const f of res.body.fleets) {
        assert.ok(f.pickup, 'armada harus menyertakan pickup');
        assert.strictEqual(f.pickup.pengguna_id, user1Id, 'armada bocor milik user lain!');
      }
      assert.ok(!res.body.fleets.some(f => f.id === fleetB), 'user1 tidak boleh melihat armada user2');
    });

    it('user2 hanya melihat armada penjemput barangnya', async () => {
      const res = await reqJson('GET', '/api/pengguna/armada', null, user2Token);
      assert.strictEqual(res.status, 200);
      for (const f of res.body.fleets) assert.strictEqual(f.pickup.pengguna_id, user2Id);
      assert.ok(!res.body.fleets.some(f => f.id === fleetA), 'user2 tidak boleh melihat armada user1');
    });

    it('user3 (tanpa pickup) -> daftar kosong', async () => {
      const res = await reqJson('GET', '/api/pengguna/armada', null, user3Token);
      assert.strictEqual(res.status, 200);
      assert.deepStrictEqual(res.body.fleets, []);
    });

    it('armada yang dikirim punya koordinat x,y dan rute (route_stops)', async () => {
      const res = await reqJson('GET', '/api/pengguna/armada', null, user1Token);
      const f = res.body.fleets[0];
      assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y), 'x,y harus tersedia untuk peta');
      assert.ok(Array.isArray(f.route_stops));
      assert.ok(f.route_stops.length >= 1, 'rute aktif harus punya titik singgah');
      for (const s of f.route_stops) assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y));
    });
  });

  describe('Backend: GET /api/driver/armada & /api/admin/fleets (data peta)', () => {
    it('driver/armada memuat fleet.x,y, pickup, dan route_stops', async () => {
      // Pastikan driver1 punya armada (seed menautkan F1 ke driver1).
      const fleet = db.prepare('SELECT id FROM fleets WHERE driver_id = ?').get(driver1Id);
      assert.ok(fleet, 'driver1 harus punya armada dari seed');
      const res = await reqJson('GET', '/api/driver/armada', null, driver1Token);
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.fleet);
      assert.ok(Number.isFinite(res.body.fleet.x) && Number.isFinite(res.body.fleet.y));
      assert.ok('pickup' in res.body);
      assert.ok(Array.isArray(res.body.route_stops));
    });

    it('admin/fleets memuat semua armada dengan x,y,pickup,route_stops', async () => {
      const res = await reqJson('GET', '/api/admin/fleets', null, adminToken);
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body.fleets));
      assert.ok(res.body.fleets.length >= 4, 'seed punya 4 armada');
      for (const f of res.body.fleets) {
        assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y));
        assert.ok('pickup' in f);
        assert.ok(Array.isArray(f.route_stops));
      }
    });

    it('pengguna tidak bisa akses /api/admin/fleets (403)', async () => {
      const res = await reqJson('GET', '/api/admin/fleets', null, user1Token);
      assert.strictEqual(res.status, 403);
    });
  });

  describe('Backend: pergerakan armada antar node (interval 3 dtk)', () => {
    it('moveFleetsOneStep memindahkan armada BERTUGAS ke node berikutnya', async () => {
      // Ambil armada BERTUGAS (hasil assign di describe sebelumnya).
      const active = db.prepare("SELECT id, node_id FROM fleets WHERE status = 'BERTUGAS' LIMIT 1").get();
      assert.ok(active, 'harus ada armada BERTUGAS dari assign sebelumnya');
      const beforeNode = active.node_id;
      const beforePos = db.prepare('SELECT COUNT(*) as c FROM fleet_positions WHERE fleet_id = ?').get(active.id).c;

      pickupsService.moveFleetsOneStep();

      const after = db.prepare('SELECT node_id FROM fleets WHERE id = ?').get(active.id);
      const afterPos = db.prepare('SELECT COUNT(*) as c FROM fleet_positions WHERE fleet_id = ?').get(active.id).c;
      assert.notStrictEqual(after.node_id, beforeNode, 'posisi node armada harus berubah setelah satu langkah');
      assert.ok(afterPos > beforePos, 'fleet_positions harus mencatat posisi baru');
    });

    it('dua langkah berturut-turut menghasilkan posisi berbeda (bukti bergerak)', async () => {
      const active = db.prepare("SELECT id, node_id FROM fleets WHERE status = 'BERTUGAS' LIMIT 1").get();
      if (!active) return; // tugas sudah selesai; tidak ada yang digerakkan
      const p1 = db.prepare('SELECT node_id FROM fleets WHERE id = ?').get(active.id).node_id;
      pickupsService.moveFleetsOneStep();
      const p2 = db.prepare('SELECT node_id FROM fleets WHERE id = ?').get(active.id).node_id;
      assert.notStrictEqual(p1, p2);
    });
  });

  describe('10D-4: Driver route-stops (POST & DELETE)', () => {
    let driver1FleetId, driver2Id, driver2Token, driver2FleetId, pickupDriver1Id, pickupDriver2Id;
    let nodeExtra;

    before(async () => {
      const f1 = db.prepare('SELECT id FROM fleets WHERE driver_id = ?').get(driver1Id);
      assert.ok(f1, 'driver1 harus punya armada');
      driver1FleetId = f1.id;

      // Pastikan armada driver1 IDLE & bersih dari route_stops lama sebelum assign baru
      db.prepare('DELETE FROM route_stops WHERE fleet_id = ?').run(driver1FleetId);
      db.prepare("UPDATE pickups SET status = 'DIBATALKAN' WHERE fleet_id = ? AND status NOT IN ('DIBATALKAN', 'TIBA_DI_POSKO')").run(driver1FleetId);
      db.prepare("UPDATE fleets SET status = 'IDLE', node_id = ? WHERE id = ?").run(nodePosko, driver1FleetId);

      // Siapkan driver2 dengan armada berbeda
      const d2 = db.prepare("SELECT id FROM users WHERE role = 'driver' AND id != ? LIMIT 1").get(driver1Id);
      if (d2) {
        driver2Id = d2.id;
      } else {
        const ins = db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES ('Driver Dua', 'driver2@test.local', 'x', 'driver')").run();
        driver2Id = Number(ins.lastInsertRowid);
      }
      driver2Token = sign(driver2Id, 'driver');

      let f2 = db.prepare('SELECT id FROM fleets WHERE driver_id = ?').get(driver2Id);
      if (!f2) {
        const otherFleet = db.prepare('SELECT id FROM fleets WHERE id != ? LIMIT 1').get(driver1FleetId);
        db.prepare('UPDATE fleets SET driver_id = ? WHERE id = ?').run(driver2Id, otherFleet.id);
        f2 = { id: otherFleet.id };
      }
      driver2FleetId = f2.id;
      db.prepare('DELETE FROM route_stops WHERE fleet_id = ?').run(driver2FleetId);
      db.prepare("UPDATE pickups SET status = 'DIBATALKAN' WHERE fleet_id = ? AND status NOT IN ('DIBATALKAN', 'TIBA_DI_POSKO')").run(driver2FleetId);
      db.prepare("UPDATE fleets SET status = 'IDLE', node_id = ? WHERE id = ?").run(nodePosko, driver2FleetId);

      // Buat pickup untuk driver1 dan driver2
      const item1 = makePickupFor(user1Id, 'Barang Driver1 10D4');
      const r1 = await reqJson('POST', '/api/pengguna/pickups', { item_id: item1, titik_node_id: nodeRumah }, user1Token);
      assert.strictEqual(r1.status, 201);
      pickupDriver1Id = r1.body.pickup.id;
      const a1 = await reqJson('POST', `/api/admin/pickups/${pickupDriver1Id}/assign`, { fleet_id: driver1FleetId }, adminToken);
      assert.strictEqual(a1.status, 200);

      const item2 = makePickupFor(user2Id, 'Barang Driver2 10D4');
      const r2 = await reqJson('POST', '/api/pengguna/pickups', { item_id: item2, titik_node_id: nodeRumah }, user2Token);
      assert.strictEqual(r2.status, 201);
      pickupDriver2Id = r2.body.pickup.id;
      const a2 = await reqJson('POST', `/api/admin/pickups/${pickupDriver2Id}/assign`, { fleet_id: driver2FleetId }, adminToken);
      assert.strictEqual(a2.status, 200);

      nodeExtra = db.prepare("SELECT id FROM nodes WHERE id NOT IN (?, ?) LIMIT 1").get(nodeRumah, nodePosko).id;
    });

    it('role bukan driver (pengguna/admin) ditolak 403', async () => {
      const rUser = await reqJson('POST', '/api/driver/route-stops', { pickup_id: pickupDriver1Id, node_id: nodeExtra }, user1Token);
      assert.strictEqual(rUser.status, 403);
      const rAdmin = await reqJson('DELETE', '/api/driver/route-stops/1', null, adminToken);
      assert.strictEqual(rAdmin.status, 403);
    });

    it('driver lain tidak bisa sisip atau hapus pada armada orang (403)', async () => {
      const rPost = await reqJson('POST', '/api/driver/route-stops', { pickup_id: pickupDriver1Id, node_id: nodeExtra }, driver2Token);
      assert.strictEqual(rPost.status, 403);

      const stopF1 = db.prepare('SELECT id FROM route_stops WHERE fleet_id = ? LIMIT 1').get(driver1FleetId);
      assert.ok(stopF1);
      const rDel = await reqJson('DELETE', `/api/driver/route-stops/${stopF1.id}`, null, driver2Token);
      assert.strictEqual(rDel.status, 403);
    });

    it('kasus normal: sisip posisi tengah & hapus lalu resequence + SinglyLinkedList konsisten', async () => {
      const beforeCount = db.prepare('SELECT COUNT(*) as c FROM route_stops WHERE fleet_id = ?').get(driver1FleetId).c;
      const resAdd = await reqJson('POST', '/api/driver/route-stops', {
        pickup_id: pickupDriver1Id,
        node_id: nodeExtra,
        posisi: 2,
      }, driver1Token);
      assert.strictEqual(resAdd.status, 201);
      assert.strictEqual(resAdd.body.route_stops.length, beforeCount + 1);
      assert.strictEqual(resAdd.body.route_stops[1].node_id, nodeExtra);
      assert.strictEqual(resAdd.body.route_stops[1].urutan, 2);

      const memArrAfterAdd = pickupsService.memory.getRouteStops(driver1FleetId).toArray();
      assert.strictEqual(memArrAfterAdd.length, resAdd.body.route_stops.length);
      assert.strictEqual(memArrAfterAdd[1].node_id, nodeExtra);

      // Posisi di luar batas ditolak 400
      const resBadPos = await reqJson('POST', '/api/driver/route-stops', {
        pickup_id: pickupDriver1Id,
        node_id: nodeExtra,
        posisi: 999,
      }, driver1Token);
      assert.strictEqual(resBadPos.status, 400);

      // Hapus elemen yang baru disisip
      const insertedId = resAdd.body.route_stops[1].id;
      const resDel = await reqJson('DELETE', `/api/driver/route-stops/${insertedId}`, null, driver1Token);
      assert.strictEqual(resDel.status, 200);
      assert.strictEqual(resDel.body.route_stops.length, beforeCount);
      resDel.body.route_stops.forEach((s, idx) => assert.strictEqual(s.urutan, idx + 1));

      const memArrAfterDel = pickupsService.memory.getRouteStops(driver1FleetId).toArray();
      assert.strictEqual(memArrAfterDel.length, beforeCount);
    });

    it('satu elemen & elemen terakhir lalu kosong: hapus hingga 0, hapus saat kosong -> 404', async () => {
      // Kosongkan route_stops driver2 lalu sisip tepat 2 elemen untuk uji hapus elemen terakhir -> 1 elemen -> 0 elemen -> hapus saat kosong
      db.prepare('DELETE FROM route_stops WHERE fleet_id = ?').run(driver2FleetId);
      pickupsService.memory.getRouteStops(driver2FleetId).clear();

      // Sisip elemen 1 (saat kosong)
      const add1 = await reqJson('POST', '/api/driver/route-stops', { pickup_id: pickupDriver2Id, node_id: nodeRumah }, driver2Token);
      assert.strictEqual(add1.status, 201);
      assert.strictEqual(add1.body.route_stops.length, 1);
      assert.strictEqual(add1.body.route_stops[0].urutan, 1);

      // Sisip elemen 2 di akhir
      const add2 = await reqJson('POST', '/api/driver/route-stops', { pickup_id: pickupDriver2Id, node_id: nodeExtra }, driver2Token);
      assert.strictEqual(add2.status, 201);
      assert.strictEqual(add2.body.route_stops.length, 2);

      // Hapus elemen terakhir -> tersisa 1 elemen
      const lastId = add2.body.route_stops[1].id;
      const delLast = await reqJson('DELETE', `/api/driver/route-stops/${lastId}`, null, driver2Token);
      assert.strictEqual(delLast.status, 200);
      assert.strictEqual(delLast.body.route_stops.length, 1);
      assert.strictEqual(delLast.body.route_stops[0].urutan, 1);

      // Hapus satu elemen tersisa -> kosong (0 elemen)
      const onlyId = delLast.body.route_stops[0].id;
      const delOnly = await reqJson('DELETE', `/api/driver/route-stops/${onlyId}`, null, driver2Token);
      assert.strictEqual(delOnly.status, 200);
      assert.deepStrictEqual(delOnly.body.route_stops, []);
      assert.strictEqual(pickupsService.memory.getRouteStops(driver2FleetId).size(), 0);

      // Hapus saat kosong -> 404
      const delEmpty = await reqJson('DELETE', `/api/driver/route-stops/${onlyId}`, null, driver2Token);
      assert.strictEqual(delEmpty.status, 404);
    });
  });
});
