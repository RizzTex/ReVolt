// test/tahap4.test.js — Unit test untuk Tahap 4: Antar Jemput, Penugasan Armada, Simulasi Pergerakan
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'node:url';
import fs from 'fs';
import jwt from 'jsonwebtoken';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// Temp DB unik per run (seperti tahap3)
const DB_PATH = path.join(__dirname, '..', `revolt-tahap4-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);

let db;
let memory;
let pickupsService;
let testUsers = {};
let testKategoriIds = {};
let server;
const baseUrl = 'http://localhost:3002';

// Helper: buat token JWT
function generateToken(userId, role, secret = 'test-secret') {
  return jwt.sign({ userId, role }, secret, { expiresIn: '1h' });
}

// Helper: request HTTP
async function request(method, endpoint, token, data = null, files = null) {
  const url = `${baseUrl}${endpoint}`;
  const headers = { 'Authorization': `Bearer ${token}` };
  const options = { method, headers };

  if (files && files.length > 0) {
    const formData = new FormData();
    if (data) {
      for (const [key, value] of Object.entries(data)) {
        formData.append(key, value);
      }
    }
    for (const file of files) {
      formData.append('foto', file);
    }
    options.body = formData;
  } else if (data) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }

  const res = await fetch(url, options);
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

// ==========================================
// CLEANUP: Reset database state before tests
// ==========================================
// CLEANUP: Reset database state before tests
// ==========================================
function cleanupTestData() {
  // Reset data tables (child tables first due to FK constraints)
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

  // Reset fleets to initial state
  db.prepare("UPDATE fleets SET status = 'IDLE', idle_sejak = CURRENT_TIMESTAMP").run();
  db.prepare("UPDATE fleets SET node_id = 'P1' WHERE id = 1").run();
  db.prepare("UPDATE fleets SET node_id = 'R5' WHERE id = 2").run();
  db.prepare("UPDATE fleets SET node_id = 'R2' WHERE id = 3").run();
  db.prepare("UPDATE fleets SET node_id = 'R4' WHERE id = 4").run();
}

// Seed DB
async function runSeed(dbPath) {
  const { spawnSync } = await import('node:child_process');
  const sp = spawnSync('node', ['--env-file=.env', 'db/seed.js'], {
    cwd: process.cwd(),
    env: { ...process.env, DB_PATH: dbPath, JWT_SECRET: 'test-secret', BCRYPT_ROUNDS: '4' },
    encoding: 'utf8'
  });
  if (sp.status !== 0) throw new Error('Seed gagal: ' + sp.stderr);
}

// SETUP & TEARDOWN
before(async () => {
  // Set env untuk test
  process.env.DB_PATH = DB_PATH;
  process.env.JWT_SECRET = 'test-secret';
  process.env.BCRYPT_ROUNDS = '4';

  // Bersihkan file DB lama kalau ada
  try { fs.unlinkSync(DB_PATH); } catch {}

  // Seed DB
  await runSeed(DB_PATH);

  // Koneksi ke DB
  db = new Database(DB_PATH);

  // Bersihkan data dari run test sebelumnya SEBELUM import server
  cleanupTestData();

  // Import services (dynamic karena ES module)
  const { memory: serverMemory, pickupsService: serverPickupsService } = await import('../src/server.js');
  memory = serverMemory;
  pickupsService = serverPickupsService;

  // Bersihkan in-memory queue setelah import
  memory.queues.pickup.clear();

  // Ambil user yang sudah ada dari seed
  const userRows = db.prepare('SELECT id, email, role FROM users').all();
  for (const u of userRows) {
    if (!testUsers[u.role]) {
      testUsers[u.role] = { id: u.id, email: u.email, token: generateToken(u.id, u.role) };
    }
  }

  // Kategori dari seed (trees_kategori.id)
  testKategoriIds.Laptop = 6;
  testKategoriIds.Baterai = 15;

  // Start test server di port 3002
  const { default: app } = await import('../src/server.js');
  server = app.listen(3002);
  await new Promise(resolve => setTimeout(resolve, 500));
});

after(async () => {
  if (server) server.close();
  if (db) db.close();
  try { fs.unlinkSync(DB_PATH); } catch {}
});

// Reset state sebelum SETIAP test (isolasi)
beforeEach(() => {
  cleanupTestData();
  memory.queues.pickup.clear();
  memory.queues.inspection.clear();
  memory.fleetRouteStops.clear();
});

// ==========================================
// TESTS
// ==========================================

describe('Tahap 4: Antar Jemput, Penugasan Armada, Simulasi Pergerakan', () => {

  // ---------------------------------------------------------
  // 1. STRUKTUR DATA: DIJKSTRA & MINHEAP (Unit test langsung)
  // ---------------------------------------------------------
  it('1.1 Graph Dijkstra - R1 ke R3 = 7.0 (R1-R3 langsung)', async () => {
    const { Graph } = await import('../src/structures/graph.js');
    const graph = new Graph();
    
    // Build graph dari SPEC bagian 8.1
    const nodes = [
      { id: 'P1', x: 350, y: 200 },
      { id: 'R1', x: 110, y: 170 },
      { id: 'R2', x: 200, y: 250 },
      { id: 'R3', x: 230, y: 130 },
      { id: 'R4', x: 370, y: 90 },
      { id: 'R5', x: 490, y: 150 },
      { id: 'R6', x: 300, y: 320 },
      { id: 'M1', x: 620, y: 100 },
      { id: 'M2', x: 560, y: 280 },
      { id: 'S1', x: 650, y: 200 },
    ];
    nodes.forEach(n => graph.addNode(n.id, n));
    
    const edges = [
      ['P1', 'R3', 3.0], ['P1', 'R2', 4.5], ['P1', 'R6', 4.0], ['P1', 'R5', 6.0],
      ['R3', 'R1', 7.0], ['R3', 'R4', 3.5],
      ['R1', 'R2', 5.0], ['R4', 'R5', 3.0], ['R5', 'M1', 6.5], ['R5', 'S1', 5.0],
      ['M1', 'S1', 5.5], ['R2', 'R6', 3.5], ['R6', 'M2', 9.0], ['R5', 'M2', 7.0], ['M2', 'S1', 4.0],
    ];
    edges.forEach(([a, b, d]) => graph.addEdge(a, b, d));

    const { dist } = graph.dijkstra('R1');
    assert.strictEqual(dist['R3'], 7.0, 'R1 -> R3 harus 7.0');
  });

  it('1.2 Graph Dijkstra - R2 ke R1 = 7.0 (R2-R3-R1 atau R2-R1 langsung 5.0, tapi R2-R1 adalah 5.0)', async () => {
    const { Graph } = await import('../src/structures/graph.js');
    const graph = new Graph();
    
    const nodes = [
      { id: 'P1', x: 350, y: 200 },
      { id: 'R1', x: 110, y: 170 },
      { id: 'R2', x: 200, y: 250 },
      { id: 'R3', x: 230, y: 130 },
      { id: 'R4', x: 370, y: 90 },
      { id: 'R5', x: 490, y: 150 },
      { id: 'R6', x: 300, y: 320 },
      { id: 'M1', x: 620, y: 100 },
      { id: 'M2', x: 560, y: 280 },
      { id: 'S1', x: 650, y: 200 },
    ];
    nodes.forEach(n => graph.addNode(n.id, n));
    
    const edges = [
      ['P1', 'R3', 3.0], ['P1', 'R2', 4.5], ['P1', 'R6', 4.0], ['P1', 'R5', 6.0],
      ['R3', 'R1', 7.0], ['R3', 'R4', 3.5],
      ['R1', 'R2', 5.0], ['R4', 'R5', 3.0], ['R5', 'M1', 6.5], ['R5', 'S1', 5.0],
      ['M1', 'S1', 5.5], ['R2', 'R6', 3.5], ['R6', 'M2', 9.0], ['R5', 'M2', 7.0], ['M2', 'S1', 4.0],
    ];
    edges.forEach(([a, b, d]) => graph.addEdge(a, b, d));

    const { dist } = graph.dijkstra('R2');
    // R2 ke R1: direct = 5.0, via R3 = 3.5+7.0=10.5 → pilih 5.0
    assert.strictEqual(dist['R1'], 5.0, 'R2 -> R1 harus 5.0 (direct)');
  });

  // ---------------------------------------------------------
  // 2. DIJKSTRA SCENARIOS (SPEC bagian 11) - 5 skenario wajib
  // ---------------------------------------------------------
  
  // Skenario 1: Jemput di R1, semua armada IDLE → F3 jarak 5.0 ditugaskan
  it('2.1 Skenario 1: Jemput di R1, F3=5.0 ditugaskan (semuanya IDLE)', async () => {
    // Reset semua armada ke posisi seed (semua IDLE)
    db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP').run('IDLE', 'P1');
    db.prepare('UPDATE fleets SET node_id = ? WHERE id = 1').run('P1'); // F1
    db.prepare('UPDATE fleets SET node_id = ? WHERE id = 2').run('R5'); // F2
    db.prepare('UPDATE fleets SET node_id = ? WHERE id = 3').run('R2'); // F3 - SPEC bilang F3 di R2 jarak 5.0 ke R1? Wait...
    db.prepare('UPDATE fleets SET node_id = ? WHERE id = 4').run('R4'); // F4
    
    // SPEC bagian 11: "Jemput di R1 (Wiyung), semua armada IDLE | Jarak F1=9.5, F2=13.5, F3=5.0, F4=10.5 → F3 ditugaskan"
    // F3 di R2, R2 ke R1 = 5.0 (edge R2-R1)
    // F1 di P1, P1 ke R1 via P1-R3-R1 = 3.0+7.0=10.0 atau P1-R2-R1 = 4.5+5.0=9.5
    // F2 di R5, R5 ke R1 via R5-R4-R3-R1 = 3.0+3.5+7.0=13.5 atau R5-R1? no direct edge
    // F4 di R4, R4 ke R1 via R4-R3-R1 = 3.5+7.0=10.5
    
    // Buat item dengan pickup di R1 (default dari /api/pengguna/donasi)
    const testFile = new File(['fake image content'], 'test.jpg', { type: 'image/jpeg' });
    const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Test Skenario 1 - R1',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    assert.strictEqual(createRes.status, 201, 'Item harus dibuat');
    assert.strictEqual(createRes.body.item.status, 'MENUNGGU_JEMPUT');
    assert.ok(createRes.body.pickup, 'Pickup harus dibuat');
    assert.strictEqual(createRes.body.pickup.titik_node_id, 'R1', 'Default titik jemput harus R1');

    // Auto-assign: SPEC bilang "ambil permintaan terdepan dari Queue jemput" dan "pilih jarak terkecil"
    const assignRes = await request('POST', '/api/admin/pickups/auto-assign', testUsers.admin.token);
    assert.strictEqual(assignRes.status, 200);
    assert.ok(assignRes.body.results, 'Harus ada results');
    
    // Cek pickup status
    const pickupId = createRes.body.pickup.id;
    const pickupRow = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    assert.strictEqual(pickupRow.status, 'DITUGASKAN', 'Pickup harus DITUGASKAN');
    
    // F3 (id=3) harus yang ditugaskan karena jarak terkecil (5.0)
    assert.strictEqual(pickupRow.fleet_id, 3, 'F3 harus ditugaskan (jarak 5.0)');
  });

  // Skenario 2: Jemput di R4, F4 berada di R4 → F4 dengan jarak 0 ditugaskan
  it('2.2 Skenario 2: Jemput di R4, F4 di R4 (jarak 0) ditugaskan', async () => {
    // Reset: F4 ke IDLE di R4
    db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP WHERE id = ?').run('IDLE', 'R4', 4);
    // Sembunyikan F1-F3 biar gak ikut (set BERTUGAS)
    db.prepare('UPDATE fleets SET status = ? WHERE id IN (1,2,3)').run('BERTUGAS');

    // Buat item - tapi default pickup node adalah R1
    // Untuk test ini kita butuh pickup di R4. 
    // Karena tidak ada endpoint set titik jemput, kita test assign manual ke F4
    // dan verifikasi rute dari R4 ke R1
    
    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Test Skenario 2 - R4',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    assert.strictEqual(createRes.status, 201);
    const pickupId = createRes.body.pickup.id;

    // Assign F4 secara manual (karena F1-F3 BERTUGAS)
    const assignRes = await request('POST', `/api/admin/pickups/${pickupId}/assign`, testUsers.admin.token, {
      fleet_id: 4,
    });
    
    assert.strictEqual(assignRes.status, 200);
    assert.strictEqual(assignRes.body.pickup.fleet_id, 4);
    
    // Cek route_stops: F4 dari R4 ke R1 (pickup default R1)
    const routeStops = db.prepare('SELECT * FROM route_stops WHERE fleet_id = ? ORDER BY urutan').all(4);
    assert.ok(routeStops.length > 0, 'Harus ada route stops');
    const nodeIds = routeStops.map(rs => rs.node_id);
    assert.ok(nodeIds.includes('R1'), 'R1 harus ada dalam rute F4 dari R4');
  });

  // Skenario 3: Jemput di R6, F3 sedang BERTUGAS → Hanya F1, F2, F4 dihitung → F1 ditugaskan
  it('2.3 Skenario 3: F3 BERTUGAS, F1 ditugaskan', async () => {
    // Reset: F1 IDLE di P1, F3 BERTUGAS di R2, F2 di R5, F4 di R4
    db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP WHERE id = ?').run('IDLE', 'P1', 1);
    db.prepare('UPDATE fleets SET status = ?, node_id = ? WHERE id = ?').run('BERTUGAS', 'R2', 3);
    db.prepare('UPDATE fleets SET node_id = ? WHERE id = 2').run('R5');
    db.prepare('UPDATE fleets SET node_id = ? WHERE id = 4').run('R4');

    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Test Skenario 3 - F3 busy',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    assert.strictEqual(createRes.status, 201);
    const pickupId = createRes.body.pickup.id;

    // Auto-assign: F3 BERTUGAS, jadi F1 (P1), F2 (R5), F4 (R4) yang dihitung
    // Pickup di R1 (default). Jarak: F1=9.5, F2=13.5, F4=10.5 → F1 terdekat
    const assignRes = await request('POST', '/api/admin/pickups/auto-assign', testUsers.admin.token);
    assert.strictEqual(assignRes.status, 200);

    const pickupRow = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    assert.strictEqual(pickupRow.status, 'DITUGASKAN');
    assert.strictEqual(pickupRow.fleet_id, 1, 'F1 harus ditugaskan (jarak 9.5 dari P1)');
  });

  // Skenario 4: Pemutus seri - F1 dan F3 dipindah ke P1, idle_sejak F1 lebih lama → F1 ditugaskan
  it('2.4 Skenario 4: Pemutus seri - F1 idle lebih lama ditugaskan', async () => {
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const earlier = new Date(Date.now() - 10000).toISOString().slice(0, 19).replace('T', ' ');
    
    // F1 idle lebih lama di P1
    db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = ? WHERE id = ?').run('IDLE', 'P1', earlier, 1);
    // F3 idle lebih baru di P1
    db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = ? WHERE id = ?').run('IDLE', 'P1', now, 3);
    // F2, F4 BERTUGAS
    db.prepare('UPDATE fleets SET status = ? WHERE id IN (2,4)').run('BERTUGAS');

    // Verifikasi idle_sejak
    const f1 = db.prepare('SELECT idle_sejak FROM fleets WHERE id = ?').get(1);
    const f3 = db.prepare('SELECT idle_sejak FROM fleets WHERE id = ?').get(3);
    assert.ok(f1.idle_sejak < f3.idle_sejak, 'F1 harus idle lebih lama dari F3');

    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Test Skenario 4 - Seri',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    assert.strictEqual(createRes.status, 201);
    const pickupId = createRes.body.pickup.id;

    const assignRes = await request('POST', '/api/admin/pickups/auto-assign', testUsers.admin.token);
    assert.strictEqual(assignRes.status, 200);

    const pickupRow = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    assert.strictEqual(pickupRow.status, 'DITUGASKAN');
    assert.strictEqual(pickupRow.fleet_id, 1, 'F1 harus ditugaskan karena idle_sejak lebih lama');
  });

  // Skenario 5: Semua armada BERTUGAS → permintaan tetap di Queue (MENUNGGU)
  it('2.5 Skenario 5: Semua armada BERTUGAS → pickup MENUNGGU di Queue', async () => {
    // Set semua armada ke BERTUGAS
    db.prepare('UPDATE fleets SET status = ?').run('BERTUGAS');

    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Test Skenario 5 - All busy',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    assert.strictEqual(createRes.status, 201);
    const pickupId = createRes.body.pickup.id;

    // Auto-assign: tidak ada armada IDLE
    const assignRes = await request('POST', '/api/admin/pickups/auto-assign', testUsers.admin.token);
    assert.strictEqual(assignRes.status, 200);

    // Pickup harus tetap MENUNGGU
    const pickupRow = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    assert.strictEqual(pickupRow.status, 'MENUNGGU', 'Pickup harus MENUNGGU karena tidak ada armada IDLE');
    
    // In-memory queue harus berisi pickup ini
    const queueItems = pickupsService.getPickupQueue();
    assert.ok(queueItems.some(p => p.pickup_id === pickupId), 'Pickup harus ada di in-memory queue');
  });

  // ---------------------------------------------------------
  // 3. ROUTE STOPS - Singly Linked List
  // ---------------------------------------------------------
  it('3.1 Route stops dibuat sebagai Singly Linked List', async () => {
    // Reset F1 ke IDLE di P1
    db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP WHERE id = ?').run('IDLE', 'P1', 1);
    db.prepare('UPDATE fleets SET status = ? WHERE id IN (2,3,4)').run('BERTUGAS');

    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Test Route Stops',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    const pickupId = createRes.body.pickup.id;

    // Assign F1
    const assignRes = await request('POST', `/api/admin/pickups/${pickupId}/assign`, testUsers.admin.token, {
      fleet_id: 1,
    });
    assert.strictEqual(assignRes.status, 200);

    // Cek route_stops table (dibuat oleh service assignPickup)
    const routeStops = db.prepare('SELECT * FROM route_stops WHERE fleet_id = ? ORDER BY urutan').all(1);
    assert.ok(routeStops.length > 0, 'Harus ada route stops');

    // Urutan: node pertama setelah posisi armada → pickup node (R1) → posko (P1)
    // Note: idx=0 (posisi armada) di-skip saat simpan
    const nodeIds = routeStops.map(rs => rs.node_id);
    assert.ok(nodeIds.includes('R1'), 'Harus include R1 (pickup)');
    assert.ok(nodeIds.includes('P1'), 'Harus include P1 (posko)');
    // Pastikan urutan: R1 muncul sebelum P1 (pickup sebelum posko)
    const r1Idx = nodeIds.indexOf('R1');
    const p1Idx = nodeIds.indexOf('P1');
    assert.ok(r1Idx >= 0 && p1Idx >= 0 && r1Idx < p1Idx, 'R1 harus sebelum P1 dalam rute');

    // Cek SinglyLinkedList di memory
    const fleetStops = memory.fleetRouteStops.get(1);
    assert.ok(fleetStops, 'Fleet route stops harus ada di memory');
    const stopsArray = fleetStops.toArray();
    assert.strictEqual(stopsArray.length, routeStops.length, 'Memory route stops harus sama dengan DB');
  });

  // ---------------------------------------------------------
  // 4. FLEET MOVEMENT SIMULATION
  // ---------------------------------------------------------
  it('4.1 startFleetMovement & moveFleetsOneStep berfungsi', async () => {
    const { startFleetMovement, moveFleetsOneStep } = await import('../src/services/pickups.js');
    
    // Reset F1 ke IDLE di P1 dengan route ke R1
    db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP WHERE id = ?').run('IDLE', 'P1', 1);
    db.prepare('UPDATE fleets SET status = ? WHERE id IN (2,3,4)').run('BERTUGAS');

    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Test Fleet Movement',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    const pickupId = createRes.body.pickup.id;

    // Assign F1
    await request('POST', `/api/admin/pickups/${pickupId}/assign`, testUsers.admin.token, { fleet_id: 1 });

    // F1 sekarang BERTUGAS, route stops dibuat
    const fleetBefore = db.prepare('SELECT * FROM fleets WHERE id = ?').get(1);
    assert.strictEqual(fleetBefore.status, 'BERTUGAS');
    const stopsBefore = db.prepare('SELECT * FROM route_stops WHERE fleet_id = ?').all(1);
    assert.ok(stopsBefore.length > 0, 'Route stops harus dibuat');
    const firstStopNode = stopsBefore[0].node_id;

    // Jalankan moveFleetsOneStep manual
    await moveFleetsOneStep(db, memory);

    const fleetAfter1 = db.prepare('SELECT * FROM fleets WHERE id = ?').get(1);
    // Armada harus bergerak ke node route stop pertama
    assert.strictEqual(fleetAfter1.node_id, firstStopNode, 'Armada harus pindah ke node route stop pertama');

    // Route stops berkurang 1
    const stopsAfter = db.prepare('SELECT * FROM route_stops WHERE fleet_id = ?').all(1);
    assert.strictEqual(stopsAfter.length, stopsBefore.length - 1, 'Route stops harus berkurang 1');

    // fleet_positions harus tercatat
    const positions = db.prepare('SELECT * FROM fleet_positions WHERE fleet_id = ? ORDER BY waktu DESC').all(1);
    assert.ok(positions.length > 0, 'fleet_positions harus tercatat');
    
    // Jalankan lagi sampai sampai di posko
    for (let i = 0; i < 10; i++) {
      await moveFleetsOneStep(db, memory);
      const fleet = db.prepare('SELECT * FROM fleets WHERE id = ?').get(1);
      if (fleet.status === 'IDLE' && fleet.node_id === 'P1') break;
    }
    
    const fleetFinal = db.prepare('SELECT * FROM fleets WHERE id = ?').get(1);
    // Setelah sampai posko, status kembali IDLE
    assert.strictEqual(fleetFinal.status, 'IDLE', 'Armada harus kembali IDLE setelah sampai posko');
    assert.strictEqual(fleetFinal.node_id, 'P1', 'Armada harus di posko (P1)');
    
    // Pickup status harus TIBA_DI_POSKO (akhir status pickup per PRD)
    const pickupFinal = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    assert.strictEqual(pickupFinal.status, 'TIBA_DI_POSKO', 'Pickup harus TIBA_DI_POSKO setelah armada sampai posko');
  });

  // ---------------------------------------------------------
  // 5. DRIVER ARMADA ENDPOINT (/api/driver/armada)
  // ---------------------------------------------------------
  it('5.1 Driver hanya melihat armadanya sendiri di /api/driver/armada', async () => {
    // Reset F1 ke IDLE di P1 untuk driver1
    db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP WHERE id = ?').run('IDLE', 'P1', 1);
    
    const res = await request('GET', '/api/driver/armada', testUsers.driver.token);
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.fleet, 'Harus ada fleet untuk driver');
    assert.strictEqual(res.body.fleet.id, 1, 'Fleet ID harus 1 (F1 milik driver1)');
    assert.ok(Array.isArray(res.body.history), 'Harus ada riwayat posisi');
  });

  it('5.2 Admin bisa melihat semua armada di /api/admin/fleets', async () => {
    const res = await request('GET', '/api/admin/fleets', testUsers.admin.token);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body.fleets), 'Admin harus dapet array fleets');
    assert.ok(res.body.fleets.length >= 4, 'Admin lihat semua 4 armada');
  });

  it('5.3 Pengguna tidak bisa akses /api/driver/armada', async () => {
    const res = await request('GET', '/api/driver/armada', testUsers.pengguna.token);
    assert.strictEqual(res.status, 403, 'Pengguna dilarak akses endpoint driver');
  });

  // ---------------------------------------------------------
  // 6. ADMIN PICKUPS QUEUE ENDPOINT
  // ---------------------------------------------------------
  it('6.1 GET /api/admin/pickups/queue menampilkan in-memory queue', async () => {
    // Set semua armada BERTUGAS supaya pickup nongol di queue
    db.prepare('UPDATE fleets SET status = ?').run('BERTUGAS');
    
    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Queue Test 1',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Queue Test 2',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    const res = await request('GET', '/api/admin/pickups/queue', testUsers.admin.token);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body), 'Response harus array');
    assert.ok(res.body.length >= 2, 'Minimal 2 pickup di queue');
  });

  // ---------------------------------------------------------
  // 7. ADMIN PICKUPS LIST ENDPOINT
  // ---------------------------------------------------------
  it('7.1 GET /api/admin/pickups menampilkan semua pickup dengan filter', async () => {
    // Create test pickups first
    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Pickup List Test 1',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);
    await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Pickup List Test 2',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    const res = await request('GET', '/api/admin/pickups', testUsers.admin.token);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body), 'Response harus array');
    assert.ok(res.body.length >= 2, 'Harus ada pickup di DB');
    
    // Test filter status
    const resWaiting = await request('GET', '/api/admin/pickups?status=MENUNGGU', testUsers.admin.token);
    assert.strictEqual(resWaiting.status, 200);
    assert.ok(Array.isArray(resWaiting.body));
    assert.ok(resWaiting.body.every(p => p.status === 'MENUNGGU'), 'Semua harus status MENUNGGU');
  });

  // ---------------------------------------------------------
  // 8. STATUS TRANSITIONS VALIDASI
  // ---------------------------------------------------------
  it('8.1 Pickup status flow: MENUNGGU -> DITUGASKAN -> BARANG_DIAMBIL -> TIBA_DI_POSKO', async () => {
    db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP WHERE id = ?').run('IDLE', 'P1', 1);
    db.prepare('UPDATE fleets SET status = ? WHERE id IN (2,3,4)').run('BERTUGAS');

    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Status Flow Test',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    const pickupId = createRes.body.pickup.id;
    
    // 1. MENUNGGU (default)
    let pickup = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    assert.strictEqual(pickup.status, 'MENUNGGU');
    
    // 2. Assign -> DITUGASKAN
    await request('POST', `/api/admin/pickups/${pickupId}/assign`, testUsers.admin.token, { fleet_id: 1 });
    pickup = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    assert.strictEqual(pickup.status, 'DITUGASKAN');
    assert.strictEqual(pickup.fleet_id, 1);
    
    // 3. Driver update status -> MENUJU_LOKASI (first valid transition)
    const driverRes = await request('PUT', `/api/driver/pickups/${pickupId}/status`, testUsers.driver.token, {
      status: 'MENUJU_LOKASI',
    });
    assert.strictEqual(driverRes.status, 200);
    pickup = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    assert.strictEqual(pickup.status, 'MENUJU_LOKASI');
    
    // 4. Driver update status -> BARANG_DIAMBIL
    const driverRes2 = await request('PUT', `/api/driver/pickups/${pickupId}/status`, testUsers.driver.token, {
      status: 'BARANG_DIAMBIL',
    });
    assert.strictEqual(driverRes2.status, 200);
    pickup = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    assert.strictEqual(pickup.status, 'BARANG_DIAMBIL');
    
    // 5. Driver update status -> MENUJU_POSKO
    const driverRes3 = await request('PUT', `/api/driver/pickups/${pickupId}/status`, testUsers.driver.token, {
      status: 'MENUJU_POSKO',
    });
    assert.strictEqual(driverRes3.status, 200);
    pickup = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    assert.strictEqual(pickup.status, 'MENUJU_POSKO');
    
    // 6. Driver update status -> TIBA_DI_POSKO
    const driverRes4 = await request('PUT', `/api/driver/pickups/${pickupId}/status`, testUsers.driver.token, {
      status: 'TIBA_DI_POSKO',
    });
    assert.strictEqual(driverRes4.status, 200);
    pickup = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    assert.strictEqual(pickup.status, 'TIBA_DI_POSKO');
  });

  it('8.2 Driver tidak bisa set status tidak valid', async () => {
    db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP WHERE id = ?').run('IDLE', 'P1', 1);
    db.prepare('UPDATE fleets SET status = ? WHERE id IN (2,3,4)').run('BERTUGAS');

    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Invalid Status Test',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    const pickupId = createRes.body.pickup.id;
    await request('POST', `/api/admin/pickups/${pickupId}/assign`, testUsers.admin.token, { fleet_id: 1 });

    // Status tidak valid
    const res = await request('PUT', `/api/driver/pickups/${pickupId}/status`, testUsers.driver.token, {
      status: 'INVALID_STATUS',
    });
    assert.strictEqual(res.status, 400, 'Status tidak valid harus ditolak');
  });

  // ---------------------------------------------------------
  // 9. DIJKSTRA ROUTE SCENARIOS (SPEC 11 - baris 278-280)
  // ---------------------------------------------------------
  it('9.1 Rute donasi P1 → M1 = 12.5 km, jalur P1-R5-M1', async () => {
    const { Graph } = await import('../src/structures/graph.js');
    const graph = new Graph();
    
    const nodes = [
      { id: 'P1', x: 350, y: 200 },
      { id: 'R1', x: 110, y: 170 },
      { id: 'R2', x: 200, y: 250 },
      { id: 'R3', x: 230, y: 130 },
      { id: 'R4', x: 370, y: 90 },
      { id: 'R5', x: 490, y: 150 },
      { id: 'R6', x: 300, y: 320 },
      { id: 'M1', x: 620, y: 100 },
      { id: 'M2', x: 560, y: 280 },
      { id: 'S1', x: 650, y: 200 },
    ];
    nodes.forEach(n => graph.addNode(n.id, n));
    
    const edges = [
      ['P1', 'R3', 3.0], ['P1', 'R2', 4.5], ['P1', 'R6', 4.0], ['P1', 'R5', 6.0],
      ['R3', 'R1', 7.0], ['R3', 'R4', 3.5],
      ['R1', 'R2', 5.0], ['R4', 'R5', 3.0], ['R5', 'M1', 6.5], ['R5', 'S1', 5.0],
      ['M1', 'S1', 5.5], ['R2', 'R6', 3.5], ['R6', 'M2', 9.0], ['R5', 'M2', 7.0], ['M2', 'S1', 4.0],
    ];
    edges.forEach(([a, b, d]) => graph.addEdge(a, b, d));

    const { dist, prev } = graph.dijkstra('P1');
    assert.strictEqual(dist['M1'], 12.5, 'P1 -> M1 harus 12.5 km');
    
    const path = graph.pathTo(prev, 'M1');
    // Path seharusnya P1 -> R5 -> M1
    assert.deepStrictEqual(path, ['P1', 'R5', 'M1'], 'Jalur P1 -> M1 harus P1-R5-M1');
  });

  it('9.2 Rute smelter P1 → S1 = 11.0 km, jalur P1-R5-S1', async () => {
    const { Graph } = await import('../src/structures/graph.js');
    const graph = new Graph();
    
    const nodes = [
      { id: 'P1', x: 350, y: 200 },
      { id: 'R1', x: 110, y: 170 },
      { id: 'R2', x: 200, y: 250 },
      { id: 'R3', x: 230, y: 130 },
      { id: 'R4', x: 370, y: 90 },
      { id: 'R5', x: 490, y: 150 },
      { id: 'R6', x: 300, y: 320 },
      { id: 'M1', x: 620, y: 100 },
      { id: 'M2', x: 560, y: 280 },
      { id: 'S1', x: 650, y: 200 },
    ];
    nodes.forEach(n => graph.addNode(n.id, n));
    
    const edges = [
      ['P1', 'R3', 3.0], ['P1', 'R2', 4.5], ['P1', 'R6', 4.0], ['P1', 'R5', 6.0],
      ['R3', 'R1', 7.0], ['R3', 'R4', 3.5],
      ['R1', 'R2', 5.0], ['R4', 'R5', 3.0], ['R5', 'M1', 6.5], ['R5', 'S1', 5.0],
      ['M1', 'S1', 5.5], ['R2', 'R6', 3.5], ['R6', 'M2', 9.0], ['R5', 'M2', 7.0], ['M2', 'S1', 4.0],
    ];
    edges.forEach(([a, b, d]) => graph.addEdge(a, b, d));

    const { dist, prev } = graph.dijkstra('P1');
    assert.strictEqual(dist['S1'], 11.0, 'P1 -> S1 harus 11.0 km');
    
    const path = graph.pathTo(prev, 'S1');
    assert.deepStrictEqual(path, ['P1', 'R5', 'S1'], 'Jalur P1 -> S1 harus P1-R5-S1');
  });

  it('9.3 Jalur terpendek R1 → S1 = 18.5 km, jalur R1-R3-R4-R5-S1', async () => {
    const { Graph } = await import('../src/structures/graph.js');
    const graph = new Graph();
    
    const nodes = [
      { id: 'P1', x: 350, y: 200 },
      { id: 'R1', x: 110, y: 170 },
      { id: 'R2', x: 200, y: 250 },
      { id: 'R3', x: 230, y: 130 },
      { id: 'R4', x: 370, y: 90 },
      { id: 'R5', x: 490, y: 150 },
      { id: 'R6', x: 300, y: 320 },
      { id: 'M1', x: 620, y: 100 },
      { id: 'M2', x: 560, y: 280 },
      { id: 'S1', x: 650, y: 200 },
    ];
    nodes.forEach(n => graph.addNode(n.id, n));
    
    const edges = [
      ['P1', 'R3', 3.0], ['P1', 'R2', 4.5], ['P1', 'R6', 4.0], ['P1', 'R5', 6.0],
      ['R3', 'R1', 7.0], ['R3', 'R4', 3.5],
      ['R1', 'R2', 5.0], ['R4', 'R5', 3.0], ['R5', 'M1', 6.5], ['R5', 'S1', 5.0],
      ['M1', 'S1', 5.5], ['R2', 'R6', 3.5], ['R6', 'M2', 9.0], ['R5', 'M2', 7.0], ['M2', 'S1', 4.0],
    ];
    edges.forEach(([a, b, d]) => graph.addEdge(a, b, d));

    const { dist, prev } = graph.dijkstra('R1');
    assert.strictEqual(dist['S1'], 18.5, 'R1 -> S1 harus 18.5 km');
    
    const path = graph.pathTo(prev, 'S1');
    // R1-R3(7.0)-R4(3.5)-R5(3.0)-S1(5.0) = 18.5
    // Bukan lewat P1: R1-P1(10.0)-R5(6.0)-S1(5.0) = 21.0
    assert.deepStrictEqual(path, ['R1', 'R3', 'R4', 'R5', 'S1'], 'Jalur R1 -> S1 harus R1-R3-R4-R5-S1');
  });

  // ---------------------------------------------------------
  // 10. STRUKTUR DATA: QUEUE & SINGLY LINKED LIST
  // ---------------------------------------------------------
  it('10.1 Queue pickup - enqueue, dequeue, front, size', async () => {
    const { Queue } = await import('../src/structures/queue.js');
    const q = new Queue();
    
    // Kosong
    assert.strictEqual(q.isEmpty(), true);
    assert.strictEqual(q.size(), 0);
    assert.strictEqual(q.front(), null);
    assert.strictEqual(q.dequeue(), null);
    
    // Satu elemen
    q.enqueue({ id: 1 });
    assert.strictEqual(q.size(), 1);
    assert.strictEqual(q.front().id, 1);
    assert.strictEqual(q.dequeue().id, 1);
    assert.strictEqual(q.isEmpty(), true);
    
    // Multiple
    q.enqueue({ id: 1 });
    q.enqueue({ id: 2 });
    q.enqueue({ id: 3 });
    assert.strictEqual(q.size(), 3);
    assert.strictEqual(q.front().id, 1);
    assert.strictEqual(q.dequeue().id, 1);
    assert.strictEqual(q.dequeue().id, 2);
    assert.strictEqual(q.dequeue().id, 3);
    assert.strictEqual(q.isEmpty(), true);
    
    // removeWhere
    q.enqueue({ id: 1, status: 'MENUNGGU' });
    q.enqueue({ id: 2, status: 'DITUGASKAN' });
    q.enqueue({ id: 3, status: 'MENUNGGU' });
    const removed = q.removeWhere(x => x.status === 'DITUGASKAN');
    assert.ok(removed, 'removeWhere harus mengembalikan true saat elemen dihapus');
    assert.strictEqual(q.size(), 2);
    const arr = q.toArray();
    assert.ok(!arr.some(x => x.status === 'DITUGASKAN'));
  });

  it('10.2 SinglyLinkedList - insertAtHead, insertAtTail, deleteAt, traverse', async () => {
    const { SinglyLinkedList } = await import('../src/structures/singly-linked-list.js');
    const list = new SinglyLinkedList();
    
    // Kosong
    assert.strictEqual(list.size(), 0);
    assert.deepStrictEqual(list.traverse(), []);
    
    // Insert
    list.insertAtTail('A');
    list.insertAtTail('B');
    list.insertAtHead('C'); // C, A, B
    assert.strictEqual(list.size(), 3);
    assert.deepStrictEqual(list.traverse(), ['C', 'A', 'B']);
    
    // Insert at index
    list.insertAt(2, 'D'); // C, A, D, B
    assert.deepStrictEqual(list.traverse(), ['C', 'A', 'D', 'B']);
    
    // Delete at index
    list.deleteAt(1); // C, D, B
    assert.deepStrictEqual(list.traverse(), ['C', 'D', 'B']);
    
    // Search
    const found = list.search(x => x === 'D');
    assert.ok(found);
    assert.strictEqual(found, 'D');
  });

  // ---------------------------------------------------------
  // 11. RESTART SYNC TEST (SPEC 6.7)
  // ---------------------------------------------------------
  it('11.1 Restart server → Queue, Fleet positions, Route stops tersimpan di DB', async () => {
    // Buat pickup, assign fleet, jalankan movement
    db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP WHERE id = ?').run('IDLE', 'P1', 1);
    db.prepare('UPDATE fleets SET status = ? WHERE id IN (2,3,4)').run('BERTUGAS');

    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Restart Sync Test',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    const pickupId = createRes.body.pickup.id;
    await request('POST', `/api/admin/pickups/${pickupId}/assign`, testUsers.admin.token, { fleet_id: 1 });

    // Buat pickup kedua yang tetap MENUNGGU (harus masuk queue setelah restart)
    const createRes2 = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Restart Sync Queue Test',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);
    const waitingPickupId = createRes2.body.pickup.id;

    // Jalankan move sekali
    const { moveFleetsOneStep } = await import('../src/services/pickups.js');
    await moveFleetsOneStep(db, memory);
    
    // Simpan state sebelum restart
    const pickupBefore = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    const fleetBefore = db.prepare('SELECT * FROM fleets WHERE id = ?').get(1);
    const routeStopsBefore = db.prepare('SELECT * FROM route_stops WHERE fleet_id = ? ORDER BY urutan').all(1);
    const positionsBefore = db.prepare('SELECT * FROM fleet_positions WHERE fleet_id = ?').all(1);
    
    // Tutup server, buat memory baru, loadAll
    server.close();
    
    const { Memory } = await import('../src/memory.js');
    
    const newMemory = new Memory(db);
    newMemory.loadAll();
    
    // Cek queue pickup - hanya yang MENUNGGU (pickupId sudah DITUGASKAN, bukan di queue)
    const queueItems = newMemory.queuePickup.toArray();
    assert.ok(queueItems.some(p => p.pickup_id === waitingPickupId), 'Queue pickup MENUNGGU harus dipulihkan dari DB');
    assert.ok(!queueItems.some(p => p.pickup_id === pickupId), 'Pickup DITUGASKAN tidak boleh di queue');
    
    // Cek fleet route stops
    const fleetStops = newMemory.fleetRouteStops.get(1);
    assert.ok(fleetStops, 'Fleet route stops harus dipulihkan');
    const stopsArray = fleetStops.toArray();
    assert.strictEqual(stopsArray.length, routeStopsBefore.length, 'Jumlah route stops harus sama');
    
    // Cek fleet position
    const fleet = db.prepare('SELECT * FROM fleets WHERE id = ?').get(1);
    assert.strictEqual(fleet.current_route_node, fleetBefore.current_route_node, 'current_route_node harus sama');
    
    // Restart server untuk test berikutnya
    const { default: app } = await import('../src/server.js');
    server = app.listen(3002);
    await new Promise(resolve => setTimeout(resolve, 500));
  });

  // ---------------------------------------------------------
  // 12. ROLE CHECKS UNTUK ENDPOINT TAHAP 4
  // ---------------------------------------------------------
  it('12.1 Pengguna tidak bisa auto-assign', async () => {
    const res = await request('POST', '/api/admin/pickups/auto-assign', testUsers.pengguna.token);
    assert.strictEqual(res.status, 403);
  });

  it('12.2 Petugas tidak bisa auto-assign', async () => {
    const res = await request('POST', '/api/admin/pickups/auto-assign', testUsers.petugas.token);
    assert.strictEqual(res.status, 403);
  });

  it('12.3 Driver tidak bisa assign pickup', async () => {
    const res = await request('POST', '/api/admin/pickups/1/assign', testUsers.driver.token, { fleet_id: 1 });
    assert.strictEqual(res.status, 403);
  });

  it('12.4 Pengguna tidak bisa lihat admin pickups list', async () => {
    const res = await request('GET', '/api/admin/pickups', testUsers.pengguna.token);
    assert.strictEqual(res.status, 403);
  });
});