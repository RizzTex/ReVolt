// test/tahap10a-seed.test.js — Unit test untuk Sub-Tahap 10A: Seed showcase sample items
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'node:url';
import fs from 'fs';
import jwt from 'jsonwebtoken';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
// Temp DB unik per run (seperti tahap5)
const DB_PATH = path.join(__dirname, '..', `revolt-tahap10a-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);

let db;
let memory;
let server;
const baseUrl = 'http://localhost:3010';

function generateToken(userId, role, secret = 'test-secret') {
  return jwt.sign({ userId, role }, secret, { expiresIn: '1h' });
}

async function request(method, endpoint, token, data = null) {
  const url = `${baseUrl}${endpoint}`;
  const headers = { 'Authorization': `Bearer ${token}` };
  const options = { method, headers };

  if (data) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }

  const res = await fetch(url, options);
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

before(async () => {
  process.env.DB_PATH = DB_PATH;
  process.env.JWT_SECRET = 'test-secret';
  process.env.BCRYPT_ROUNDS = '4';
  process.env.NODE_ENV = 'development';

  // Bersihkan file DB lama kalau ada
  try { fs.unlinkSync(DB_PATH); } catch {}

  // Seed DB pertama kali
  const { spawnSync } = await import('node:child_process');
  const sp1 = spawnSync('node', ['--env-file=.env', 'db/seed.js'], {
    cwd: process.cwd(),
    env: { ...process.env, DB_PATH, JWT_SECRET: 'test-secret', BCRYPT_ROUNDS: '4', NODE_ENV: 'development' },
    encoding: 'utf8'
  });
  if (sp1.status !== 0) throw new Error('Seed 1 gagal: ' + sp1.stderr);

  // Seed DB kedua kali (idempotensi)
  const sp2 = spawnSync('node', ['--env-file=.env', 'db/seed.js'], {
    cwd: process.cwd(),
    env: { ...process.env, DB_PATH, JWT_SECRET: 'test-secret', BCRYPT_ROUNDS: '4', NODE_ENV: 'development' },
    encoding: 'utf8'
  });
  if (sp2.status !== 0) throw new Error('Seed 2 gagal: ' + sp2.stderr);

  db = new Database(DB_PATH);

  const { Memory } = await import('../src/memory.js');
  memory = new Memory(db);
  memory.loadAll();

  const { default: app } = await import('../src/server.js');
  server = app.listen(3010);
  await new Promise(resolve => setTimeout(resolve, 500));
});

after(async () => {
  if (server) server.close();
  if (db) db.close();
  try { fs.unlinkSync(DB_PATH); } catch {}
});

describe('Sub-Tahap 10A: Seed Showcase Sample Items', () => {
  // ---------------------------------------------------------
  // 1. Idempotensi: seed dijalankan 2x tidak menggandakan barang
  // ---------------------------------------------------------
  it('1.1 Seed dijalankan 2x tidak menggandakan item showcase', () => {
    const count = db.prepare(`SELECT COUNT(*) as c FROM items WHERE status = 'TAYANG_JUAL'`).get();
    // Seed awal (tahap5) sudah membuat beberapa item TAYANG_JUAL,
    // showcase seed menambah 7 item baru (tanpa B3). Total seharusnya konsisten setelah 2x run.
    // Kita cek apakah ada item showcase spesifik berdasarkan judul unik.
    const showcaseTitles = [
      'Laptop Gaming ASUS ROG',
      'PC Desktop Rakitan Custom',
      'Monitor Dell 27" IPS',
      'iPhone 13 Pro 128GB',
      'iPad Air Gen 5 WiFi 64GB',
      'Smart TV Samsung 55" 4K',
      'Set Kabel & Charger Lengkap',
    ];

    for (const title of showcaseTitles) {
      const c = db.prepare('SELECT COUNT(*) as c FROM items WHERE judul = ?').get(title);
      assert.strictEqual(c.c, 1, `Item "${title}" harus tepat 1 (idempoten), ditemukan ${c.c}`);
    }
  });

  it('1.2 Foto item showcase terhubung ke /img/demo/*.svg', () => {
    const items = db.prepare(`
      SELECT i.judul, p.url_foto
      FROM items i
      JOIN item_photos p ON p.item_id = i.id AND p.is_utama = 1
      WHERE i.judul IN (
        'Laptop Gaming ASUS ROG',
        'PC Desktop Rakitan Custom',
        'Monitor Dell 27" IPS',
        'iPhone 13 Pro 128GB',
        'iPad Air Gen 5 WiFi 64GB',
        'Smart TV Samsung 55" 4K',
        'Set Kabel & Charger Lengkap'
      )
    `).all();

    assert.strictEqual(items.length, 7, 'Semua 7 item showcase harus punya foto utama');
    for (const item of items) {
      assert.ok(item.url_foto.startsWith('/img/demo/'), `Foto ${item.judul} harus path /img/demo/: ${item.url_foto}`);
      assert.ok(item.url_foto.endsWith('.svg'), `Foto ${item.judul} harus .svg`);
    }
  });

  it('1.3 Service jobs dibuat untuk item dengan label Hasil service', () => {
    // 3 item dengan service = true: PC Desktop, iPad Air, Smart TV
    const serviceItems = db.prepare(`
      SELECT i.id, i.judul
      FROM items i
      WHERE i.judul IN ('PC Desktop Rakitan Custom', 'iPad Air Gen 5 WiFi 64GB', 'Smart TV Samsung 55" 4K')
    `).all();

    for (const item of serviceItems) {
      const job = db.prepare('SELECT * FROM service_jobs WHERE item_id = ?').get(item.id);
      assert.ok(job, `service_jobs harus ada untuk "${item.judul}"`);
      assert.strictEqual(job.hasil, 'berhasil');
      const langkah = JSON.parse(job.langkah);
      assert.ok(Array.isArray(langkah) && langkah.length > 0);
    }
  });

  // ---------------------------------------------------------
  // 2. Endpoint GET /api/showcase hanya mengembalikan TAYANG_JUAL / DIPESAN
  // ---------------------------------------------------------
  it('2.1 GET /api/showcase tanpa auth mengembalikan 200 dan array', async () => {
    const res = await request('GET', '/api/showcase', null);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body), 'Response body harus array');
  });

  it('2.2 Hanya item status TAYANG_JUAL dan DIPESAN yang muncul di showcase', async () => {
    const res = await request('GET', '/api/showcase', null);
    assert.strictEqual(res.status, 200);

    for (const item of res.body) {
      assert.ok(
        item.status === 'TAYANG_JUAL' || item.status === 'DIPESAN',
        `Item ${item.id} status "${item.status}" tidak boleh di showcase (hanya TAYANG_JUAL/DIPESAN)`
      );
    }
  });

  it('2.3 Item TAYANG_JUAL dari seed showcase muncul di response', async () => {
    const res = await request('GET', '/api/showcase', null);
    assert.strictEqual(res.status, 200);

    const showcaseTitles = [
      'Laptop Gaming ASUS ROG',
      'PC Desktop Rakitan Custom',
      'Monitor Dell 27" IPS',
      'iPhone 13 Pro 128GB',
      'iPad Air Gen 5 WiFi 64GB',
      'Smart TV Samsung 55" 4K',
      'Set Kabel & Charger Lengkap',
    ];

    for (const title of showcaseTitles) {
      const found = res.body.find(x => x.judul === title);
      assert.ok(found, `Item "${title}" harus muncul di /api/showcase`);
      assert.ok(found.foto_utama, `Item "${title}" harus punya foto`);
      assert.ok(found.foto_utama.startsWith('/img/demo/'), `Foto "${title}" harus path /img/demo/`);
      assert.strictEqual(typeof found.sisa_hari, 'number', `Item "${title}" harus punya sisa_hari`);
    }
  });

  it('2.4 GET /api/showcase/:id detail lengkap termasuk foto', async () => {
    const listRes = await request('GET', '/api/showcase', null);
    const firstItem = listRes.body[0];
    assert.ok(firstItem, 'Harus ada minimal 1 item di showcase');

    const detailRes = await request('GET', `/api/showcase/${firstItem.id}`, null);
    assert.strictEqual(detailRes.status, 200);
    assert.strictEqual(detailRes.body.id, firstItem.id);
    assert.ok(Array.isArray(detailRes.body.photos), 'photos harus array');
    assert.ok(detailRes.body.photos.length > 0, 'Minimal 1 foto');
    assert.ok(detailRes.body.inspection !== undefined, 'inspection harus ada');
    assert.ok(typeof detailRes.body.sisa_hari === 'number', 'sisa_hari harus number');
  });

  it('2.5 Filter kategori, harga, urut berfungsi', async () => {
    // Filter kategori (Laptop = 6)
    const byCat = await request('GET', '/api/showcase?kategori_id=6', null);
    assert.strictEqual(byCat.status, 200);
    for (const item of byCat.body) {
      assert.strictEqual(item.kategori_id, 6);
    }

    // Filter harga
    const byPrice = await request('GET', '/api/showcase?harga_min=500000&harga_max=5000000', null);
    assert.strictEqual(byPrice.status, 200);
    for (const item of byPrice.body) {
      assert.ok(item.harga >= 500000 && item.harga <= 5000000);
    }

    // Urut harga asc
    const asc = await request('GET', '/api/showcase?urut=harga_asc', null);
    assert.strictEqual(asc.status, 200);
    if (asc.body.length > 1) {
      for (let i = 1; i < asc.body.length; i++) {
        assert.ok(asc.body[i-1].harga <= asc.body[i].harga);
      }
    }
  });

  it('2.6 Item B3 tidak boleh tayang di showcase meskipun di-INSERT langsung dengan status TAYANG_JUAL', async () => {
    const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
    const kategoriB3 = db.prepare('SELECT id, name FROM trees_kategori WHERE is_b3 = 1 LIMIT 1').get();
    assert.ok(kategoriB3, 'Harus ada kategori B3 di seed');

    const judulB3 = 'Power Bank Uji B3 Langsung SQL';
    const result = db.prepare(`
      INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, is_b3, harga, tayang_at)
      VALUES (?, ?, ?, 'Barang B3 ilegal untuk katalog', 'rusak_ringan', 'antar_sendiri', 'TAYANG_JUAL', 0, 999999, CURRENT_TIMESTAMP)
    `).run(admin.id, kategoriB3.id, judulB3);
    const itemId = Number(result.lastInsertRowid);

    try {
      const res = await request('GET', '/api/showcase', null);
      assert.strictEqual(res.status, 200);
      const found = res.body.find(x => x.id === itemId);
      assert.strictEqual(found, undefined, 'Item B3 tidak boleh muncul di /api/showcase');
      const bySearch = await request('GET', '/api/showcase?q=Uji%20B3', null);
      assert.strictEqual(bySearch.status, 200);
      assert.strictEqual(
        bySearch.body.find(x => x.id === itemId),
        undefined,
        'Item B3 tidak boleh muncul meski pencarian atau filter kategori'
      );
    } finally {
      db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
    }
  });

  // ---------------------------------------------------------
  // 3. Endpoint GET /api/showcase/:id (detail)
  // ---------------------------------------------------------
  it('3.1 Valid non-B3 TAYANG_JUAL detail -> 200 dengan data lengkap', async () => {
    const listRes = await request('GET', '/api/showcase', null);
    assert.strictEqual(listRes.status, 200);
    const firstItem = listRes.body[0];
    assert.ok(firstItem, 'Harus ada minimal 1 item di showcase');

    const detailRes = await request('GET', `/api/showcase/${firstItem.id}`, null);
    assert.strictEqual(detailRes.status, 200);
    assert.strictEqual(detailRes.body.id, firstItem.id);
    assert.ok(Array.isArray(detailRes.body.photos), 'photos harus array');
    assert.ok(detailRes.body.photos.length > 0, 'Minimal 1 foto');
    assert.ok(detailRes.body.inspection !== undefined, 'inspection harus ada (bisa null)');
    assert.ok(typeof detailRes.body.sisa_hari === 'number', 'sisa_hari harus number');
    assert.ok(typeof detailRes.body.judul === 'string', 'judul harus string');
    assert.ok(typeof detailRes.body.harga === 'number', 'harga harus number');
    assert.ok(typeof detailRes.body.kondisi_pengguna === 'string', 'kondisi_pengguna harus string');
    assert.ok(typeof detailRes.body.kategori_nama === 'string', 'kategori_nama harus string');
    assert.ok(typeof detailRes.body.deskripsi === 'string', 'deskripsi harus string');
  });

  it('3.2 Item B3 -> 404 meski status TAYANG_JUAL', async () => {
    // Insert B3 item directly with TAYANG_JUAL status
    const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
    const kategoriB3 = db.prepare('SELECT id FROM trees_kategori WHERE is_b3 = 1 LIMIT 1').get();
    assert.ok(kategoriB3, 'Harus ada kategori B3 di seed');

    const judulB3 = 'B3 Test Item Detail';
    const result = db.prepare(`
      INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, is_b3, harga, tayang_at)
      VALUES (?, ?, ?, 'Item B3 untuk test detail', 'rusak_ringan', 'antar_sendiri', 'TAYANG_JUAL', 0, 100000, CURRENT_TIMESTAMP)
    `).run(admin.id, kategoriB3.id, judulB3);
    const itemId = Number(result.lastInsertRowid);

    try {
      const res = await request('GET', `/api/showcase/${itemId}`, null);
      assert.strictEqual(res.status, 404, 'B3 item harus return 404');
      assert.ok(res.body.error && res.body.error.includes('tidak ditemukan'), 'Pesan error harus ramah');
    } finally {
      db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
    }
  });

  it('3.3 Random ID tidak ada -> 404', async () => {
    const res = await request('GET', '/api/showcase/999999999', null);
    assert.strictEqual(res.status, 404, 'ID tidak exist harus return 404');
    assert.ok(res.body.error && res.body.error.includes('tidak ditemukan'), 'Pesan error harus ramah');
  });

  it('3.4 Item status DIPESAN -> 404 (hanya TAYANG_JUAL yang boleh detail)', async () => {
    const dipesan = db.prepare("SELECT id FROM items WHERE status = 'DIPESAN' LIMIT 1").get();
    if (!dipesan) {
      console.log('[test] Skip 3.4: tidak ada item DIPESAN di seed');
      return;
    }
    const res = await request('GET', `/api/showcase/${dipesan.id}`, null);
    assert.strictEqual(res.status, 404, 'Item DIPESAN tidak boleh muncul di detail publik');
  });

  it('3.5 Item status SIAP_DONASI -> 404', async () => {
    const donasi = db.prepare("SELECT id FROM items WHERE status = 'SIAP_DONASI' LIMIT 1").get();
    if (!donasi) {
      console.log('[test] Skip 3.5: tidak ada item SIAP_DONASI di seed');
      return;
    }
    const res = await request('GET', `/api/showcase/${donasi.id}`, null);
    assert.strictEqual(res.status, 404, 'Item SIAP_DONASI tidak boleh muncul di detail publik');
  });
});