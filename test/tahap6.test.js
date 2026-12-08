// test/tahap6.test.js — Unit test Tahap 6: Service perangkat, bongkar komponen, halaman part
// Mengikuti pola setup dari test/tahap5.test.js (DB unik, seed, server, token)
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'node:url';
import fs from 'fs';
import jwt from 'jsonwebtoken';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const testDbPath = path.join(projectRoot, 'test_tahap6.sqlite');
const JWT_SECRET = 'revolt-secret-key-2024';
const PORT = 3006;

process.env.DB_PATH = testDbPath;
process.env.JWT_SECRET = JWT_SECRET;
process.env.ADMIN_EMAIL = 'admin@revolt.test';
process.env.ADMIN_PASSWORD = 'revolt123';
process.env.PETUGAS_PASSWORD = 'petugas123';
process.env.SEED_DEMO = '0';
process.env.UPLOAD_DIR = path.join(projectRoot, 'uploads-test');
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
import { spawnSync, execSync } from 'child_process';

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
let uploadedItemId = null; // petugas1 upload (dien)
let b3ItemId = null; // petugas1 B3 (charger);

async function makeItemThroughInspection(tokenUser, petugasToken, adminToken, kategoriName, title, petugasId) {
  // 1. Upload via petugas (foto wajib, stub file karena kita langsung pakai service layer? 
  //    Kita pakai HTTP multipart dengan form-data is tidak tersedia; lebih mudah buat via DB langsung
  //    tapi tetap uji HTTP endpoint untuk service.
  const db = new Database(testDbPath);
  const kategori = db.prepare('SELECT id FROM trees_kategori WHERE name = ?').get(kategoriName);
  const now = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'rusak_ringan', 'antar_sendiri', 'MENUNGGU_KEPUTUSAN', ?, ?)
  `).run(petugasId, kategori.id, title, 'deskripsi ' + title, now, now);
  db.close();
  return info.lastInsertRowid;
}

describe('Tahap 6 — Service, bongkar komponen, halaman part', () => {
  before(async () => {
    for (const suffix of ['', '-wal', '-shm']) {
      const p = testDbPath + suffix;
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    seedDb();
    // Kategori turunan B3 untuk test SPEC 6.6 (harus ada sebelum memory tree dimuat)
    {
      const seedDbConn = new Database(testDbPath);
      seedDbConn.prepare("INSERT OR IGNORE INTO trees_kategori (id, name, parent_id, level, is_b3) VALUES (99, 'Aki Motor', 15, 3, 0)").run();
      seedDbConn.close();
    }

    const { default: app } = await import('../src/server.js');
    server = await new Promise((resolve) => {
      const s = app.listen(PORT, () => resolve(s));
    });

    db = new Database(testDbPath);
    testUsers.pengguna = tokenFor(db, 'pengguna1@revolt.test');
    testUsers.admin = tokenFor(db, 'admin@revolt.test');
    testUsers.petugas = tokenFor(db, 'petugas.posko@revolt.test');

    uploadedItemId = await makeItemThroughInspection(
      testUsers.pengguna, testUsers.petugas, testUsers.admin,
      'Peralatan Rumah', 'Kipas angin service test', db.prepare('SELECT id FROM users WHERE email = ?').get('pengguna1@revolt.test').id
    );
    b3ItemId = await makeItemThroughInspection(
      testUsers.pengguna, testUsers.petugas, testUsers.admin,
      'Baterai & Power Bank', 'Baterai lithium B3 test', db.prepare('SELECT id FROM users WHERE email = ?').get('pengguna1@revolt.test').id
    );
    // Mark item B3 di items (alur: petugas mengisi is_b3 saat intake)
    db.prepare('UPDATE items SET is_b3 = 1 WHERE id = ?').run(b3ItemId);
  });

  after(async () => {
    if (server) await new Promise((r) => server.close(r));
    if (db) db.close();
    for (const suffix of ['', '-wal', '-shm']) {
      const p = testDbPath + suffix;
      if (fs.existsSync(p)) { try { fs.unlinkSync(p); } catch {} }
    }
  });

  it('admin decision: B3 tidak boleh ANTRE_SERVICE (SPEC 6.6)', async () => {
    const res = await request('POST', `/api/admin/barang/${b3ItemId}/keputusan`, testUsers.admin, {
      keputusan: 'ANTRE_SERVICE',
      harga: 0,
    });
    assert.strictEqual(res.status, 409);
  });

  it('admin decision: non-B3 -> ANTRE_SERVICE; service success flow', async () => {
    const dec = await request('POST', `/api/admin/barang/${uploadedItemId}/keputusan`, testUsers.admin, {
      keputusan: 'ANTRE_SERVICE',
      harga: 50000,
    });
    assert.strictEqual(dec.status, 200, JSON.stringify(dec.body));

    let item = db.prepare('SELECT * FROM items WHERE id = ?').get(uploadedItemId);
    assert.strictEqual(item.status, 'ANTRE_SERVICE');

    // Service steps: lanjut, lanjut, berhasil
    const s1 = await request('POST', `/api/items/${uploadedItemId}/service`, testUsers.petugas, {
      langkah: 'Cek kipas macet',
      hasil: 'lanjut',
    });
    assert.strictEqual(s1.status, 200, JSON.stringify(s1.body));
    const s2 = await request('POST', `/api/items/${uploadedItemId}/service`, testUsers.petugas, {
      langkah: 'Ganti kapasitor',
      hasil: 'lanjut',
    });
    assert.strictEqual(s2.status, 200, JSON.stringify(s2.body));
    const s3 = await request('POST', `/api/items/${uploadedItemId}/service`, testUsers.petugas, {
      langkah: 'Tes putar',
      hasil: 'berhasil',
    });
    assert.strictEqual(s3.status, 200, JSON.stringify(s3.body));

    item = db.prepare('SELECT * FROM items WHERE id = ?').get(uploadedItemId);
    assert.strictEqual(item.status, 'MENUNGGU_KEPUTUSAN');
    const job = db.prepare('SELECT * FROM service_jobs WHERE item_id = ?').get(uploadedItemId);
    assert.strictEqual(job.hasil, 'berhasil');
    assert.strictEqual(JSON.parse(job.langkah).length, 3);
  });

  it('undo service step removes last step pada job yang masih berjalan', async () => {
    const itemUndo = await makeItemThroughInspection(
      testUsers.pengguna, testUsers.petugas, testUsers.admin,
      'Peralatan Rumah', 'Mesin cuci service undo', db.prepare('SELECT id FROM users WHERE email = ?').get('pengguna1@revolt.test').id
    );
    await request('POST', `/api/admin/barang/${itemUndo}/keputusan`, testUsers.admin, {
      keputusan: 'ANTRE_SERVICE', harga: 100000,
    });
    await request('POST', `/api/items/${itemUndo}/service`, testUsers.petugas, {
      langkah: 'Cek dinamo', hasil: 'lanjut',
    });
    const before = await request('GET', `/api/items/${itemUndo}/service`, testUsers.petugas);
    const stepsBefore = JSON.parse(before.body.langkah || '[]').length;
    assert.strictEqual(stepsBefore, 1);

    const undo = await request('PUT', `/api/items/${itemUndo}/service/undo`, testUsers.petugas);
    assert.strictEqual(undo.status, 200, JSON.stringify(undo.body));
    const stepsAfter = JSON.parse(undo.body.langkah || '[]').length;
    assert.strictEqual(stepsAfter, stepsBefore - 1);
  });

  it('component CRUD & search via Linked List after DAUR_ULANG', async () => {
    // Item baru -> keputusan DAUR_ULANG
    const daurItem = await makeItemThroughInspection(
      testUsers.pengguna, testUsers.petugas, testUsers.admin,
      'Peralatan Rumah', 'Radio daur ulang test', db.prepare('SELECT id FROM users WHERE email = ?').get('pengguna1@revolt.test').id
    );
    const dec = await request('POST', `/api/admin/barang/${daurItem}/keputusan`, testUsers.admin, {
      keputusan: 'DAUR_ULANG', harga: 0,
    });
    assert.strictEqual(dec.status, 200, JSON.stringify(dec.body));

    // Tambah komponen
    const add1 = await request('POST', `/api/items/${daurItem}/components`, testUsers.petugas, {
      nama: 'Kumparan tembaga', kondisi: 'layak', berat: 0.4,
    });
    assert.strictEqual(add1.status, 201, JSON.stringify(add1.body));
    const add2 = await request('POST', `/api/items/${daurItem}/components`, testUsers.petugas, {
      nama: 'PCB hijau', kondisi: 'tidak_layak', berat: 0.2,
    });
    assert.strictEqual(add2.status, 201);

    // Search via Linked List (memory)
    const search = await request('GET', `/api/items/${daurItem}/components`, testUsers.petugas);
    assert.strictEqual(search.status, 200);
    const list = search.body;
    assert.strictEqual(list.length, 2);
    const found = list.find((c) => c.nama === 'Kumparan tembaga');
    assert.ok(found, 'komponen tembaga ditemukan');

    // Update komponen by petugas, lalu admin tetapkan harga & tayangkan (FR-36)
    const compId = list[0].id;
    const upd = await request('PUT', `/api/components/${compId}`, testUsers.petugas, {
      kondisi: 'layak',
    });
    assert.strictEqual(upd.status, 200, JSON.stringify(upd.body));
    const pub = await request('PUT', `/api/admin/components/${compId}/publish`, testUsers.admin, {
      harga: 15000,
    });
    assert.strictEqual(pub.status, 200, JSON.stringify(pub.body));
    const comp = db.prepare('SELECT * FROM components WHERE id = ?').get(compId);
    assert.strictEqual(comp.status, 'TAYANG_PART');

    // Halaman part
    const parts = await request('GET', '/api/parts', testUsers.pengguna);
    assert.strictEqual(parts.status, 200);
    assert.ok(parts.body.some((p) => p.nama === 'Kumparan tembaga' && p.harga === 15000));

    // Detail part
    const detail = await request('GET', `/api/parts/${compId}`, testUsers.pengguna);
    assert.strictEqual(detail.status, 200);
    assert.strictEqual(detail.body.nama, 'Kumparan tembaga');

    // Hapus komponen lain via Linked List
    const comp2 = db.prepare("SELECT id FROM components WHERE item_id = ? AND nama = 'PCB hijau'").get(daurItem);
    const del = await request('DELETE', `/api/components/${comp2.id}`, testUsers.admin);
    assert.strictEqual(del.status, 200, JSON.stringify(del.body));
    const search2 = await request('GET', `/api/items/${daurItem}/components`, testUsers.petugas);
    assert.strictEqual(search2.body.length, 1);
  });

  it('service gagal -> DAUR_ULANG, komponen baru bisa ditambah', async () => {
    const item2 = await makeItemThroughInspection(
      testUsers.pengguna, testUsers.petugas, testUsers.admin,
      'Peralatan Rumah', 'Setrika gagal service', db.prepare('SELECT id FROM users WHERE email = ?').get('pengguna1@revolt.test').id
    );
    const dec = await request('POST', `/api/admin/barang/${item2}/keputusan`, testUsers.admin, {
      keputusan: 'ANTRE_SERVICE', harga: 30000,
    });
    assert.strictEqual(dec.status, 200);
    const service = await request('POST', `/api/items/${item2}/service`, testUsers.petugas, {
      langkah: 'Cek elemen pemanas gosong', hasil: 'gagal',
    });
    assert.strictEqual(service.status, 200);
    const item = db.prepare('SELECT * FROM items WHERE id = ?').get(item2);
    assert.strictEqual(item.status, 'DAUR_ULANG');
    const comp = await request('POST', `/api/items/${item2}/components`, testUsers.petugas, {
      nama: 'Elemen pemanas', kondisi: 'tidak_layak', berat: 0.3,
    });
    assert.strictEqual(comp.status, 201);
  });


  it('B3 turunan (kategori anak dari B3) tidak boleh service/diputuskan', async () => {
    const childB3 = await makeItemThroughInspection(
      testUsers.pengguna, testUsers.petugas, testUsers.admin,
      'Kabel & Charger', 'Charger turunan B3 test', db.prepare('SELECT id FROM users WHERE email = ?').get('pengguna1@revolt.test').id
    );
    // Ubah kategori ke anak dari Baterai & Power Bank (id 15) tanpa is_b3=1
    db.prepare('UPDATE items SET kategori_id = ?, is_b3 = 0 WHERE id = ?').run(15, childB3);
    db.prepare('UPDATE items SET kategori_id = 99 WHERE id = ?').run(childB3);

    const dec = await request('POST', `/api/admin/barang/${childB3}/keputusan`, testUsers.admin, {
      keputusan: 'ANTRE_SERVICE', harga: 0,
    });
    assert.strictEqual(dec.status, 409, 'turunan B3 wajib 409 untuk ANTRE_SERVICE');
  });

  it('service queue: menyelesaikan item ke-2 tidak menghapus antrean item lain', async () => {
    // Gunakan dua item service; item kedua selesai lebih dulu
    const itemA = await makeItemThroughInspection(
      testUsers.pengguna, testUsers.petugas, testUsers.admin,
      'Peralatan Rumah', 'Queue item A', db.prepare('SELECT id FROM users WHERE email = ?').get('pengguna1@revolt.test').id
    );
    const itemB = await makeItemThroughInspection(
      testUsers.pengguna, testUsers.petugas, testUsers.admin,
      'Peralatan Rumah', 'Queue item B', db.prepare('SELECT id FROM users WHERE email = ?').get('pengguna1@revolt.test').id
    );
    for (const id of [itemA, itemB]) {
      await request('POST', `/api/admin/barang/${id}/keputusan`, testUsers.admin, {
        keputusan: 'ANTRE_SERVICE', harga: 1000,
      });
    }
    // Mulai service A lalu B (keduanya masuk queue)
    await request('POST', `/api/items/${itemA}/service`, testUsers.petugas, { langkah: 'A1', hasil: 'lanjut' });
    await request('POST', `/api/items/${itemB}/service`, testUsers.petugas, { langkah: 'B1', hasil: 'lanjut' });
    // Selesaikan B
    await request('POST', `/api/items/${itemB}/service`, testUsers.petugas, { langkah: 'B2', hasil: 'berhasil' });

    const { Memory } = await import('../src/memory.js');
    const Database = (await import('better-sqlite3')).default;
    const memDb = new Database(testDbPath);
    const mem = new Memory(memDb);
    mem.loadAll();
    const queueItems = mem.getQueueService().toArray().map((q) => q.item_id);
    assert.ok(queueItems.includes(itemA), 'item A tetap di antrean service');
    assert.ok(!queueItems.includes(itemB), 'item B sudah keluar dari antrean');
    memDb.close();
  });

  it('role check: pengguna tidak boleh akses endpoint service/komponen petugas', async () => {
    const r1 = await request('POST', `/api/items/${uploadedItemId}/service`, testUsers.pengguna, {
      langkah: 'x', hasil: 'lanjut',
    });
    assert.strictEqual(r1.status, 403);
    const r2 = await request('POST', `/api/items/${uploadedItemId}/components`, testUsers.pengguna, {
      nama: 'x', kondisi: 'layak', berat: 1,
    });
    assert.strictEqual(r2.status, 403);
  });

  it('restart: memory service queue & komponen Linked List konsisten', async () => {
    const { Memory } = await import('../src/memory.js');
    const Database = (await import('better-sqlite3')).default;
    const memDb = new Database(testDbPath);
    const mem2 = new Memory(memDb);
    mem2.loadAll();
    // Komponen Linked List untuk item DAUR_ULANG ada
    const itemWithParts = db.prepare("SELECT DISTINCT item_id FROM components").get();
    const list = mem2.getComponentList(itemWithParts.item_id);
    assert.ok(list.size() >= 1);
    assert.ok(list.search((c) => c.nama === 'Kumparan tembaga'));
  });

  it('10D-2: petugas bisa DELETE component MENUNGGU_KEPUTUSAN; pengguna ditolak 403', async () => {
    const daur = await makeItemThroughInspection(
      testUsers.pengguna, testUsers.petugas, testUsers.admin,
      'Peralatan Rumah', 'Item hapus petugas 10D-2', db.prepare('SELECT id FROM users WHERE email = ?').get('pengguna1@revolt.test').id
    );
    await request('POST', `/api/admin/barang/${daur}/keputusan`, testUsers.admin, {
      keputusan: 'DAUR_ULANG', harga: 0,
    });
    const add = await request('POST', `/api/items/${daur}/components`, testUsers.petugas, {
      nama: 'Kabel power', kondisi: 'layak', berat: 0.1,
    });
    assert.strictEqual(add.status, 201);
    const compId = add.body.id;

    const rUser = await request('DELETE', `/api/components/${compId}`, testUsers.pengguna);
    assert.strictEqual(rUser.status, 403);

    const rPetugas = await request('DELETE', `/api/components/${compId}`, testUsers.petugas);
    assert.strictEqual(rPetugas.status, 200, JSON.stringify(rPetugas.body));
    assert.strictEqual(rPetugas.body.deleted, true);
  });

  it('10D-2: GET /api/petugas/service-queue & /api/petugas/daur-ulang role check dan status filter', async () => {
    const rSvcUser = await request('GET', '/api/petugas/service-queue', testUsers.pengguna);
    assert.strictEqual(rSvcUser.status, 403);
    const rDaurUser = await request('GET', '/api/petugas/daur-ulang', testUsers.pengguna);
    assert.strictEqual(rDaurUser.status, 403);

    const rSvcPetugas = await request('GET', '/api/petugas/service-queue', testUsers.petugas);
    assert.strictEqual(rSvcPetugas.status, 200);
    assert.ok(Array.isArray(rSvcPetugas.body));
    assert.ok(rSvcPetugas.body.every((it) => it.status === 'ANTRE_SERVICE'));

    const rDaurAdmin = await request('GET', '/api/petugas/daur-ulang', testUsers.admin);
    assert.strictEqual(rDaurAdmin.status, 200);
    assert.ok(Array.isArray(rDaurAdmin.body));
    assert.ok(rDaurAdmin.body.every((it) => it.status === 'DAUR_ULANG'));
  });
});