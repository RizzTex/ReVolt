// test/tahap10a-parts.test.js — GET /api/parts publik + B3-safe
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'node:url';
import fs from 'fs';
import jwt from 'jsonwebtoken';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DB_PATH = path.join(__dirname, '..', `revolt-tahap10a-parts-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);

let db;
let server;
const baseUrl = 'http://localhost:3011';

async function reqJson(method, endpoint, body = null, token = null) {
  const options = { method, headers: {} };
  if (body) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  if (token) options.headers['Authorization'] = `Bearer ${token}`;
  // Tanpa header Authorization: membuktikan *** publik.
  const res = await fetch(`${baseUrl}${endpoint}`, options);
  const data = await res.json().catch(() => null);
  return { status: res.status, body: data };
}

let ownerId;
let katNonB3;
let katB3;
let buyerToken;

// Insert item + component TAYANG_PART langsung (fixture). B3 flag pada item/kategori dikontrol.
function buatItem({ kategoriId, isB3 = 0, judul }) {
  const r = db.prepare(`
    INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, is_b3)
    VALUES (?, ?, ?, 'fixture', 'rusak_ringan', 'antar_sendiri', 'DAUR_ULANG', ?)
  `).run(ownerId, kategoriId, judul, isB3);
  return Number(r.lastInsertRowid);
}

function buatKomponen(itemId, nama, harga = 50000) {
  const r = db.prepare(`
    INSERT INTO components (item_id, nama, kondisi, berat, harga, status)
    VALUES (?, ?, 'layak', 1.25, ?, 'TAYANG_PART')
  `).run(itemId, nama, harga);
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
    encoding: 'utf8'
  });
  if (sp.status !== 0) throw new Error('Seed gagal: ' + sp.stderr);

  db = new Database(DB_PATH);

  const { default: app } = await import('../src/server.js');
  server = app.listen(3011);
  await new Promise(resolve => setTimeout(resolve, 400));

  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  assert.ok(admin, 'seed harus punya admin');
  ownerId = admin.id;

  const buyer = db.prepare("SELECT id, role FROM users WHERE role = 'pengguna' LIMIT 1").get();
  assert.ok(buyer, 'seed harus punya pengguna');
  buyerToken = jwt.sign({ userId: buyer.id, role: buyer.role }, 'test-secret', { expiresIn: '1h' });

  katNonB3 = db.prepare('SELECT id FROM trees_kategori WHERE is_b3 = 0 AND parent_id IS NOT NULL LIMIT 1').get().id;
  katB3 = db.prepare('SELECT id FROM trees_kategori WHERE is_b3 = 1 LIMIT 1').get().id;
  assert.ok(katNonB3 && katB3, 'seed harus punya kategori non-B3 dan B3');
});

after(async () => {
  if (server) server.close();
  if (db) db.close();
  try { fs.unlinkSync(DB_PATH); } catch {}
});

describe('Tahap 10A: GET /api/parts publik & B3-safe', () => {
  it('1. GET /api/parts tanpa login -> 200 array', async () => {
    const res = await reqJson('GET', '/api/parts');
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body), 'response harus array');
  });

  it('2. Kosong: tanpa komponen TAYANG_PART -> []', async () => {
    const res = await reqJson('GET', '/api/parts');
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(res.body, [], 'harus array kosong saat belum ada komponen tayang');
  });

  it('3. Normal: komponen TAYANG_PART item non-B3 muncul, field aman', async () => {
    const itemId = buatItem({ kategoriId: katNonB3, judul: 'Laptop Uji Parts' });
    const compId = buatKomponen(itemId, 'Motherboard Uji Normal');
    try {
      const res = await reqJson('GET', '/api/parts');
      assert.strictEqual(res.status, 200);
      const found = res.body.find(p => p.id === compId);
      assert.ok(found, 'komponen non-B3 harus muncul di list');
      assert.strictEqual(found.nama, 'Motherboard Uji Normal');
      assert.strictEqual(found.status, 'TAYANG_PART');
      assert.strictEqual(found.item_judul, 'Laptop Uji Parts');
      // field aman: tidak ada email owner
      assert.ok(!('email' in found), 'tidak boleh bocor email owner');
      assert.ok(!('password' in found), 'tidak boleh bocor password');

      // detail publik
      const det = await reqJson('GET', `/api/parts/${compId}`);
      assert.strictEqual(det.status, 200);
      assert.strictEqual(det.body.id, compId);
      assert.ok(!('email' in det.body), 'detail tidak boleh bocor email owner');
    } finally {
      db.prepare('DELETE FROM components WHERE id = ?').run(compId);
      db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
    }
  });

  it('4. B3 via kategori is_b3=1: tidak muncul di list, detail 404', async () => {
    const itemId = buatItem({ kategoriId: katB3, isB3: 0, judul: 'Barang Kategori B3' });
    const compId = buatKomponen(itemId, 'Komponen Kategori B3');
    try {
      const res = await reqJson('GET', '/api/parts');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.find(p => p.id === compId), undefined, 'komponen kategori B3 tidak boleh muncul');

      const det = await reqJson('GET', `/api/parts/${compId}`);
      assert.strictEqual(det.status, 404, 'detail B3 harus 404');
      assert.ok(det.body && typeof det.body.error === 'string' && det.body.error.length > 0, 'pesan error Indonesia');
    } finally {
      db.prepare('DELETE FROM components WHERE id = ?').run(compId);
      db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
    }
  });

  it('5. B3 via item.is_b3=1 (kategori non-B3): tidak muncul, detail 404', async () => {
    const itemId = buatItem({ kategoriId: katNonB3, isB3: 1, judul: 'Barang Flag B3' });
    const compId = buatKomponen(itemId, 'Komponen Flag B3');
    try {
      const res = await reqJson('GET', '/api/parts');
      assert.strictEqual(res.body.find(p => p.id === compId), undefined, 'item is_b3=1 tidak boleh muncul');

      const det = await reqJson('GET', `/api/parts/${compId}`);
      assert.strictEqual(det.status, 404, 'detail item B3 harus 404');
    } finally {
      db.prepare('DELETE FROM components WHERE id = ?').run(compId);
      db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
    }
  });

  it('6. Detail id tidak ada -> 404', async () => {
    const res = await reqJson('GET', '/api/parts/999999999');
    assert.strictEqual(res.status, 404);
  });

  it('6b. Ancestor B3 (kategori anak dari B3): tidak muncul di list, detail 404', async () => {
    // Buat kategori anak dari kategori B3 (level 3, is_b3=0)
    const childKatId = 8888;
    db.prepare(`
      INSERT INTO trees_kategori (id, name, parent_id, level, is_b3)
      VALUES (?, 'Anak Baterai B3', ?, 3, 0)
    `).run(childKatId, katB3);
    try {
      const itemId = buatItem({ kategoriId: childKatId, isB3: 0, judul: 'Item Anak B3' });
      const compId = buatKomponen(itemId, 'Part Anak B3');
      try {
        const list = await reqJson('GET', '/api/parts');
        assert.strictEqual(list.body.find(p => p.id === compId), undefined, 'komponen anak B3 tidak boleh muncul di list');

        const det = await reqJson('GET', `/api/parts/${compId}`);
        assert.strictEqual(det.status, 404, 'detail anak B3 harus 404');
      } finally {
        db.prepare('DELETE FROM components WHERE id = ?').run(compId);
        db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
      }
    } finally {
      db.prepare('DELETE FROM trees_kategori WHERE id = ?').run(childKatId);
    }
  });

  it('7. Filter q dan harga bekerja pada list publik', async () => {
    const itemId = buatItem({ kategoriId: katNonB3, judul: 'Barang Filter' });
    const compId = buatKomponen(itemId, 'SSD Filter Unik', 200000);
    try {
      const byQ = await reqJson('GET', '/api/parts?q=SSD%20Filter%20Unik');
      assert.ok(byQ.body.find(p => p.id === compId), 'q harus menemukan komponen');

      const byPrice = await reqJson('GET', '/api/parts?harga_min=100000&harga_max=300000');
      assert.ok(byPrice.body.find(p => p.id === compId), 'filter harga harus menemukan komponen');

      const outOfRange = await reqJson('GET', '/api/parts?harga_min=999999');
      assert.strictEqual(outOfRange.body.find(p => p.id === compId), undefined, 'di luar rentang tidak muncul');
    } finally {
      db.prepare('DELETE FROM components WHERE id = ?').run(compId);
      db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
    }
  });

  // ---------------------------------------------------------
  // 8. POST /api/orders (jenis: part) — B3 parts ditolak
  // ---------------------------------------------------------
  it('8.1 Part B3 via item.is_b3=1: pesanan ditolak 409, tidak ada order row', async () => {
    const itemId = buatItem({ kategoriId: katNonB3, isB3: 1, judul: 'Item Flag B3' });
    const compId = buatKomponen(itemId, 'Part Flag B3', 50000);
    const beforeCount = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;

    const res = await reqJson('POST', '/api/orders', { jenis: 'part', component_id: compId }, buyerToken);
    assert.strictEqual(res.status, 409, 'harus 409 B3 ditolak');
    assert.ok(res.body && res.body.error && res.body.error.includes('B3'), 'pesan error B3 Indonesia');

    const afterCount = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;
    assert.strictEqual(afterCount, beforeCount, 'tidak boleh ada order row baru');

    db.prepare('DELETE FROM components WHERE id = ?').run(compId);
    db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
  });

  it('8.2 Part B3 via kategori is_b3=1: pesanan ditolak 409, tidak ada order row', async () => {
    const itemId = buatItem({ kategoriId: katB3, isB3: 0, judul: 'Item Kategori B3' });
    const compId = buatKomponen(itemId, 'Part Kategori B3', 50000);
    const beforeCount = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;

    const res = await reqJson('POST', '/api/orders', { jenis: 'part', component_id: compId }, buyerToken);
    assert.strictEqual(res.status, 409, 'harus 409 B3 ditolak');
    assert.ok(res.body && res.body.error && res.body.error.includes('B3'), 'pesan error B3 Indonesia');

    const afterCount = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;
    assert.strictEqual(afterCount, beforeCount, 'tidak boleh ada order row baru');

    db.prepare('DELETE FROM components WHERE id = ?').run(compId);
    db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
  });

  it('8.3 Part B3 via ancestor kategori B3: pesanan ditolak 409, tidak ada order row', async () => {
    // Buat kategori anak dari kategori B3
    const katChild = db.prepare(`
      INSERT INTO trees_kategori (id, name, parent_id, level, is_b3)
      VALUES (?, 'Anak Baterai', ?, 3, 0)
    `).run(9999, katB3);
    const childKatId = Number(katChild.lastInsertRowid);

    const itemId = buatItem({ kategoriId: childKatId, isB3: 0, judul: 'Item Anak B3' });
    const compId = buatKomponen(itemId, 'Part Anak B3', 50000);
    const beforeCount = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;

    const res = await reqJson('POST', '/api/orders', { jenis: 'part', component_id: compId }, buyerToken);
    assert.strictEqual(res.status, 409, 'harus 409 B3 ditolak (ancestor)');
    assert.ok(res.body && res.body.error && res.body.error.includes('B3'), 'pesan error B3 Indonesia');

    const afterCount = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;
    assert.strictEqual(afterCount, beforeCount, 'tidak boleh ada order row baru');

    db.prepare('DELETE FROM components WHERE id = ?').run(compId);
    db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
    db.prepare('DELETE FROM trees_kategori WHERE id = ?').run(childKatId);
  });

  it('8.4 Part non-B3 tetap bisa dipesan (sanity)', async () => {
    const itemId = buatItem({ kategoriId: katNonB3, isB3: 0, judul: 'Item Normal' });
    const compId = buatKomponen(itemId, 'Part Normal', 50000);
    const beforeCount = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;

    const res = await reqJson('POST', '/api/orders', { jenis: 'part', component_id: compId }, buyerToken);
    assert.strictEqual(res.status, 201, 'part non-B3 harus bisa dipesan');

    const afterCount = db.prepare('SELECT COUNT(*) as c FROM orders').get().c;
    assert.strictEqual(afterCount, beforeCount + 1, 'harus ada satu order row baru');
    const order = db.prepare('SELECT * FROM orders WHERE component_id = ?').get(compId);
    assert.ok(order, 'order part non-B3 harus tercatat');

    db.prepare('DELETE FROM orders WHERE component_id = ?').run(compId);
    db.prepare('DELETE FROM components WHERE id = ?').run(compId);
    db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
  });
});