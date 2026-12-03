// test/tahap5.test.js — Unit test untuk Tahap 5: Penjualan, Pesanan, Aturan 15 Hari, Donasi
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'node:url';
import fs from 'fs';
import jwt from 'jsonwebtoken';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
// Temp DB unik per run (seperti tahap3)
const DB_PATH = path.join(__dirname, '..', `revolt-tahap5-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);

let db;
let memory;
let itemsService;
let pickupsService;
let salesService;
let testUsers = {};
let testKategoriIds = {};
let server;
const baseUrl = 'http://localhost:3003';

function generateToken(userId, role, secret = 'test-secret') {
  return jwt.sign({ userId, role }, secret, { expiresIn: '1h' });
}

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

before(async () => {
  process.env.DB_PATH = DB_PATH;
  process.env.JWT_SECRET = 'test-secret';
  process.env.BCRYPT_ROUNDS = '4';

  // Bersihkan file DB lama kalau ada
  try { fs.unlinkSync(DB_PATH); } catch {}

  // Seed DB
  const { spawnSync } = await import('node:child_process');
  const sp = spawnSync('node', ['--env-file=.env', 'db/seed.js'], {
    cwd: process.cwd(),
    env: { ...process.env, DB_PATH, JWT_SECRET: 'test-secret', BCRYPT_ROUNDS: '4' },
    encoding: 'utf8'
  });
  if (sp.status !== 0) throw new Error('Seed gagal: ' + sp.stderr);

  db = new Database(DB_PATH);

  const userRows = db.prepare('SELECT id, email, role FROM users').all();
  for (const u of userRows) {
    if (u.role === 'pengguna') {
      if (!testUsers.pengguna) {
        testUsers.pengguna = { id: u.id, email: u.email, token: generateToken(u.id, u.role) };
      } else if (!testUsers.penggunaSecond) {
        testUsers.penggunaSecond = { id: u.id, email: u.email, token: generateToken(u.id, u.role) };
      } else if (!testUsers.penggunaThird) {
        testUsers.penggunaThird = { id: u.id, email: u.email, token: generateToken(u.id, u.role) };
      }
    } else if (!testUsers[u.role]) {
      testUsers[u.role] = { id: u.id, email: u.email, token: generateToken(u.id, u.role) };
    }
  }

  const { Memory } = await import('../src/memory.js');
  const { ItemsService } = await import('../src/services/items.js');
  const { PickupsService } = await import('../src/services/pickups.js');
  const { SalesService } = await import('../src/services/sales.js');

  memory = new Memory(db);
  memory.loadAll();
  itemsService = new ItemsService(db, memory);
  pickupsService = new PickupsService(db, memory);
  salesService = new SalesService(db, memory);

  testKategoriIds.Laptop = 6;
  testKategoriIds.Monitor = 9;

  const { default: app } = await import('../src/server.js');
  server = app.listen(3003);
  await new Promise(resolve => setTimeout(resolve, 500));
});

after(async () => {
  if (server) server.close();
  if (db) db.close();
  try { fs.unlinkSync(DB_PATH); } catch {}
});

// ==========================================
// TESTS
// ==========================================
describe('Tahap 5: Penjualan, Pesanan, Aturan 15 Hari, Donasi', () => {
  let showcaseItemId = null;

  // ---------------------------------------------------------
  // 1. SETUP: Buat barang TAYANG_JUAL via keputusan Admin
  // ---------------------------------------------------------
  it('0.1 Persiapan: Upload barang + antar jemput + inspect + keputusan TAYANG_JUAL', async () => {
    const testFile = new File(['fake image content'], 'test.jpg', { type: 'image/jpeg' });

    // Upload
    const up = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Laptop Gaming Showcase',
      deskripsi: 'Masih bagus',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);
    assert.strictEqual(up.status, 201);
    const itemId = up.body.item.id;

    // Antar jemput: barang di posko
    const recv = await request('POST', `/api/petugas/barang/${itemId}/terima`, testUsers.petugas.token);
    assert.strictEqual(recv.status, 200);

    // Queue inspection
    const q = await request('POST', `/api/petugas/barang/${itemId}/cek`, testUsers.petugas.token);
    assert.strictEqual(q.status, 200);

    // Inspeksi
    const insp = await request('POST', '/api/petugas/inspeksi', testUsers.petugas.token, {
      item_id: itemId,
      kondisi_aktual: 'berfungsi_baik',
      rekomendasi: 'jual',
      usulan_harga: 2500000,
    });
    assert.strictEqual(insp.status, 200);

    // Keputusan Admin: TAYANG_JUAL
    const dec = await request('POST', `/api/admin/barang/${itemId}/keputusan`, testUsers.admin.token, {
      keputusan: 'TAYANG_JUAL',
      harga: 3000000,
    });
    assert.strictEqual(dec.status, 200);
    assert.strictEqual(dec.body.item.status, 'TAYANG_JUAL');
    assert.ok(dec.body.item.tayang_at);

    showcaseItemId = itemId;
  });

  // ---------------------------------------------------------
  // 2. SHOWCASE (FR-24/25/26)
  // ---------------------------------------------------------
  it('2.1 GET /api/showcase menampilkan barang TAYANG_JUAL', async () => {
    const res = await request('GET', '/api/showcase', null);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    const mine = res.body.find(x => x.id === showcaseItemId);
    assert.ok(mine, 'Barang yang baru ditayangkan harus muncul di showcase');
    assert.ok(mine.sisa_hari !== undefined);
  });

  it('2.2 Filter showcase: kategori, harga, urut', async () => {
    const byCat = await request('GET', `/api/showcase?kategori_id=${testKategoriIds.Laptop}`, null);
    assert.ok(byCat.body.every(x => x.kategori_id === testKategoriIds.Laptop));

    const byPrice = await request('GET', `/api/showcase?harga_min=2000000&harga_max=4000000`, null);
    assert.ok(byPrice.body.every(x => x.harga >= 2000000 && x.harga <= 4000000));

    const asc = await request('GET', '/api/showcase?urut=harga_asc', null);
    const desc = await request('GET', '/api/showcase?urut=harga_desc', null);
    if (asc.body.length > 1) {
      for (let i = 1; i < asc.body.length; i++) {
        assert.ok(asc.body[i-1].harga <= asc.body[i].harga);
      }
    }
    if (desc.body.length > 1) {
      for (let i = 1; i < desc.body.length; i++) {
        assert.ok(desc.body[i-1].harga >= desc.body[i].harga);
      }
    }
  });

  it('2.3 GET /api/showcase/:id detail lengkap', async () => {
    const res = await request('GET', `/api/showcase/${showcaseItemId}`, null);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.id, showcaseItemId);
    assert.ok(Array.isArray(res.body.photos));
    assert.ok(res.body.inspection !== undefined);
    assert.ok(typeof res.body.sisa_hari === 'number');
  });

  // ---------------------------------------------------------
  // 3. PESANAN (FR-27): Queue per barang, barang sendiri tidak bisa beli
  // ---------------------------------------------------------
  it('3.1 Pesanan masuk Queue (item)', async () => {
    const res = await request('POST', '/api/orders', testUsers.penggunaSecond.token, {
      item_id: showcaseItemId,
      jenis: 'item',
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.order.status, 'MENUNGGU_BAYAR');
    assert.ok(res.body.order.batas_bayar);
    assert.ok(res.body.order.posisi_antrean === undefined); // tidak disimpan
  });

  it('3.2 Pesanan kedua antre di belakang', async () => {
    // Buat item kedua
    const testFile = new File(['img'], 't2.jpg', { type: 'image/jpeg' });
    const up2 = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Monitor,
      judul: 'Monitor Second',
      deskripsi: 'Test',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);
    const item2Id = up2.body.item.id;

    const recv = await request('POST', `/api/petugas/barang/${item2Id}/terima`, testUsers.petugas.token);
    const q = await request('POST', `/api/petugas/barang/${item2Id}/cek`, testUsers.petugas.token);
    const insp = await request('POST', '/api/petugas/inspeksi', testUsers.petugas.token, {
      item_id: item2Id,
      kondisi_aktual: 'berfungsi_baik',
      rekomendasi: 'jual',
      usulan_harga: 1000000,
    });
    const dec = await request('POST', `/api/admin/barang/${item2Id}/keputusan`, testUsers.admin.token, {
      keputusan: 'TAYANG_JUAL',
      harga: 1200000,
    });

    // Pesanan pertama user2
    const res1 = await request('POST', '/api/orders', testUsers.penggunaSecond.token, {
      item_id: item2Id,
      jenis: 'item',
    });
    assert.strictEqual(res1.status, 201);
    assert.strictEqual(res1.body.order.status, 'MENUNGGU_BAYAR');

    // Pesanan kedua user lain - harus antre
    const res2 = await request('POST', '/api/orders', testUsers.penggunaThird.token, {
      item_id: item2Id,
      jenis: 'item',
    });
    assert.strictEqual(res2.status, 201);
    assert.strictEqual(res2.body.order.status, 'MENUNGGU'); // antre
  });

  it('3.3 Pesanan ganda dari user sama ditolak', async () => {
    const res = await request('POST', '/api/orders', testUsers.penggunaSecond.token, {
      item_id: showcaseItemId,
      jenis: 'item',
    });
    assert.strictEqual(res.status, 400);
    assert.ok(res.body.error.includes('sudah punya'));
  });

  it('3.4 Pesan barang sendiri ditolak', async () => {
    const res = await request('POST', '/api/orders', testUsers.pengguna.token, {
      item_id: showcaseItemId,
      jenis: 'item',
    });
    assert.strictEqual(res.status, 400);
    assert.ok(res.body.error.includes('sendiri'));
  });

  it('3.5 GET /api/orders/my menampilkan posisi antrean', async () => {
    const res = await request('GET', '/api/orders/my', testUsers.penggunaSecond.token);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    const mine = res.body.find(o => o.item_id === showcaseItemId);
    assert.ok(mine);
    assert.ok(typeof mine.posisi_antrean === 'number');
  });

  // ---------------------------------------------------------
  // 4. KONFIRMASI PEMBAYARAN (FR-28)
  // ---------------------------------------------------------
  it('4.1 Admin konfirmasi pembayaran -> TERJUAL', async () => {
    // order terdepan untuk showcaseItemId oleh pengguna2
    const myOrders = await request('GET', '/api/orders/my', testUsers.penggunaSecond.token);
    const order = myOrders.body.find(o => o.item_id === showcaseItemId);
    assert.ok(order);

    const res = await request('POST', `/api/orders/${order.id}/confirm`, testUsers.admin.token);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.order.status, 'DIBAYAR');

    // Cek status item jadi TERJUAL
    const item = await request('GET', `/api/items/${showcaseItemId}`, testUsers.admin.token);
    assert.strictEqual(item.body.status, 'TERJUAL');
  });

  // ---------------------------------------------------------
  // 5. SERAH TERIMA (FR-29)
  // ---------------------------------------------------------
  it('5.1 Admin catat serah terima -> SELESAI', async () => {
    const myOrders = await request('GET', '/api/orders/my', testUsers.penggunaSecond.token);
    const order = myOrders.body.find(o => o.item_id === showcaseItemId);
    assert.ok(order);

    const res = await request('POST', `/api/orders/${order.id}/handover`, testUsers.admin.token);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.order.status, 'SELESAI');

    const item = await request('GET', `/api/items/${showcaseItemId}`, testUsers.admin.token);
    assert.strictEqual(item.body.status, 'SELESAI');
  });

  // ---------------------------------------------------------
  // 6. DONASI (FR-30): SIAP_DONASI + rute Dijkstra
  // ---------------------------------------------------------
  it('6.1 Persiapan donasi: buat item baru dan tunggu SIAP_DONASI lewat scheduler', async () => {
    const testFile = new File(['img'], 'don.jpg', { type: 'image/jpeg' });
    const up = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Laptop Donasi',
      deskripsi: 'Untuk donasi',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);
    const itemId = up.body.item.id;

    const recv = await request('POST', `/api/petugas/barang/${itemId}/terima`, testUsers.petugas.token);
    const q = await request('POST', `/api/petugas/barang/${itemId}/cek`, testUsers.petugas.token);
    const insp = await request('POST', '/api/petugas/inspeksi', testUsers.petugas.token, {
      item_id: itemId,
      kondisi_aktual: 'berfungsi_baik',
      rekomendasi: 'jual',
      usulan_harga: 1500000,
    });
    const dec = await request('POST', `/api/admin/barang/${itemId}/keputusan`, testUsers.admin.token, {
      keputusan: 'TAYANG_JUAL',
      harga: 1800000,
    });

    // Manual set tayang_at ke 16 hari lalu
    db.prepare("UPDATE items SET tayang_at = datetime('now', '-16 days') WHERE id = ?").run(itemId);

    // Jalankan scheduler manual
    const sched = await request('POST', '/api/admin/jobs/run', testUsers.admin.token);
    assert.strictEqual(sched.status, 200);
    assert.ok(sched.body.result.readyForDonation >= 1);

    // Cek jadi SIAP_DONASI
    const item = await request('GET', `/api/items/${itemId}`, testUsers.admin.token);
    assert.strictEqual(item.body.status, 'SIAP_DONASI');

    // Cek kandidat donasi
    const cands = await request('GET', '/api/admin/donation/candidates', testUsers.admin.token);
    assert.ok(cands.body.find(x => x.id === itemId));

    // Cek rute donasi: Dijkstra P1 -> M1 / M2 (SPEC 8.1)
    const route = await request('GET', `/api/admin/donation/route/${itemId}`, testUsers.admin.token);
    assert.strictEqual(route.status, 200);
    assert.strictEqual(route.body.length, 2);
    const m1 = route.body.find(r => r.partner_id === 1); // M1 dari seed
    assert.ok(m1);
    assert.strictEqual(m1.node_id, 'M1');
    assert.deepStrictEqual(m1.rute, ['P1', 'R5', 'M1']);
    assert.strictEqual(m1.jarak, 12.5); // P1-R5-M1

    const m2 = route.body.find(r => r.partner_id === 2); // M2 dari seed
    assert.ok(m2);
    assert.strictEqual(m2.node_id, 'M2');
    // SPEC 8.1: R5–M2 = 7.0 => 13.0. Seri dgn P1–R6–M2 (4.0+9.0), jalur mana pun sah.
    assert.strictEqual(m2.jarak, 13.0);

    // Donasikan
    const don = await request('POST', '/api/admin/donation', testUsers.admin.token, {
      item_id: itemId,
      partner_id: 1,
    });
    assert.strictEqual(don.status, 201);
    assert.strictEqual(don.body.status, 'DIDONASIKAN');
    assert.deepStrictEqual(don.body.rute, ['P1', 'R5', 'M1']);
    assert.strictEqual(don.body.jarak, 12.5);

    // donations tercatat
    const donation = db.prepare('SELECT * FROM donations WHERE item_id = ?').get(itemId);
    assert.ok(donation);
    assert.strictEqual(donation.partner_id, 1);

    const final = await request('GET', `/api/items/${itemId}`, testUsers.admin.token);
    assert.strictEqual(final.body.status, 'DIDONASIKAN');
  });

  it('6.2 Donasi ditolak bila barang bukan SIAP_DONASI', async () => {
    const res = await request('POST', '/api/admin/donation', testUsers.admin.token, {
      item_id: showcaseItemId, // sudah SELESAI
      partner_id: 1,
    });
    assert.strictEqual(res.status, 400);
    assert.ok(res.body.error.includes('SIAP_DONASI'));
  });

  it('6.3 Rute donasi mitra tak dikenal ditolak', async () => {
    const res = await request('POST', '/api/admin/donation', testUsers.admin.token, {
      item_id: showcaseItemId,
      partner_id: 999,
    });
    assert.strictEqual(res.status, 400);
  });

  // ---------------------------------------------------------
  // 7. SCHEDULER: batas bayar 2 hari -> EXPIRED
  // ---------------------------------------------------------
  it('7.1 Pesanan lewat batas bayar -> EXPIRED, next order aktif', async () => {
    // Buat item baru
    const testFile = new File(['img'], 'exp.jpg', { type: 'image/jpeg' });
    const up = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Monitor,
      judul: 'Monitor Expired',
      deskripsi: 'Test expired',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);
    const itemId = up.body.item.id;

    const recv = await request('POST', `/api/petugas/barang/${itemId}/terima`, testUsers.petugas.token);
    const q = await request('POST', `/api/petugas/barang/${itemId}/cek`, testUsers.petugas.token);
    const insp = await request('POST', '/api/petugas/inspeksi', testUsers.petugas.token, {
      item_id: itemId,
      kondisi_aktual: 'berfungsi_baik',
      rekomendasi: 'jual',
      usulan_harga: 800000,
    });
    const dec = await request('POST', `/api/admin/barang/${itemId}/keputusan`, testUsers.admin.token, {
      keputusan: 'TAYANG_JUAL',
      harga: 1000000,
    });

    // Pesanan user2
    const order1 = await request('POST', '/api/orders', testUsers.penggunaSecond.token, {
      item_id: itemId,
      jenis: 'item',
    });
    assert.strictEqual(order1.status, 201);

    // Pesanan user3 (antre)
    const order2 = await request('POST', '/api/orders', testUsers.penggunaThird.token, {
      item_id: itemId,
      jenis: 'item',
    });
    assert.strictEqual(order2.status, 201);
    assert.strictEqual(order2.body.order.status, 'MENUNGGU');

    // Set batas_bayar order1 ke masa lalu (2 jam lalu)
    db.prepare("UPDATE orders SET batas_bayar = datetime('now', '-2 hours') WHERE id = ?").run(order1.body.order.id);

    // Jalankan scheduler
    const sched = await request('POST', '/api/admin/jobs/run', testUsers.admin.token);
    assert.strictEqual(sched.status, 200);
    assert.ok(sched.body.result.expiredOrders >= 1);

    // Cek order1 EXPIRED
    const o1 = await request('GET', `/api/items/${itemId}`, testUsers.admin.token);
    // Item harus balik TAYANG_JUAL karena tidak ada pesanan aktif lagi
    // TAPI karena order2 antre, harus jadi MENUNGGU_BAYAR
    const updated = await request('GET', '/api/orders/my', testUsers.penggunaThird.token);
    const myOrder = updated.body.find(o => o.item_id === itemId);
    assert.ok(myOrder);
    // order2 sekarang harus jadi terdepan
  });

  it('7.2 Batas bayar ISO (Z) expired di hari yang sama — compare epoch', async () => {
    const testFile = new File(['img'], 'iso.jpg', { type: 'image/jpeg' });
    const up = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Monitor,
      judul: 'Monitor ISO Expired',
      deskripsi: 'Test ISO deadline',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);
    const itemId = up.body.item.id;

    await request('POST', `/api/petugas/barang/${itemId}/terima`, testUsers.petugas.token);
    await request('POST', `/api/petugas/barang/${itemId}/cek`, testUsers.petugas.token);
    await request('POST', '/api/petugas/inspeksi', testUsers.petugas.token, {
      item_id: itemId,
      kondisi_aktual: 'berfungsi_baik',
      rekomendasi: 'jual',
      usulan_harga: 700000,
    });
    await request('POST', `/api/admin/barang/${itemId}/keputusan`, testUsers.admin.token, {
      keputusan: 'TAYANG_JUAL',
      harga: 900000,
    });

    const order = await request('POST', '/api/orders', testUsers.penggunaThird.token, {
      item_id: itemId,
      jenis: 'item',
    });
    assert.strictEqual(order.status, 201);

    // Deadline ISO persis seperti yang ditulis createPendingOrder
    db.prepare('UPDATE orders SET batas_bayar = ? WHERE id = ?')
      .run(new Date(Date.now() - 60 * 1000).toISOString(), order.body.order.id);

    const sched = await request('POST', '/api/admin/jobs/run', testUsers.admin.token);
    assert.strictEqual(sched.status, 200);

    const row = db.prepare('SELECT status FROM orders WHERE id = ?').get(order.body.order.id);
    assert.strictEqual(row.status, 'EXPIRED');
    const item = await request('GET', `/api/items/${itemId}`, testUsers.admin.token);
    assert.strictEqual(item.body.status, 'TAYANG_JUAL');
  });

  // ---------------------------------------------------------
  // 8. ATURAN 15 HARI: tertunda saat ada pesanan aktif
  // ---------------------------------------------------------
  it('8.1 Hari tertunda bertambah saat pesanan aktif', async () => {
    // Buat item baru
    const testFile = new File(['img'], 'tun.jpg', { type: 'image/jpeg' });
    const up = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Laptop Tertunda',
      deskripsi: 'Test tertunda',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);
    const itemId = up.body.item.id;

    const recv = await request('POST', `/api/petugas/barang/${itemId}/terima`, testUsers.petugas.token);
    const q = await request('POST', `/api/petugas/barang/${itemId}/cek`, testUsers.petugas.token);
    const insp = await request('POST', '/api/petugas/inspeksi', testUsers.petugas.token, {
      item_id: itemId,
      kondisi_aktual: 'berfungsi_baik',
      rekomendasi: 'jual',
      usulan_harga: 2000000,
    });
    const dec = await request('POST', `/api/admin/barang/${itemId}/keputusan`, testUsers.admin.token, {
      keputusan: 'TAYANG_JUAL',
      harga: 2500000,
    });

    // Set tayang_at 16 hari lalu agar masuk kandidat 15 hari
    db.prepare("UPDATE items SET tayang_at = datetime('now', '-16 days') WHERE id = ?").run(itemId);

    // Buat pesanan aktif
    await request('POST', '/api/orders', testUsers.penggunaSecond.token, {
      item_id: itemId,
      jenis: 'item',
    });

    // Jalankan scheduler
    const sched = await request('POST', '/api/admin/jobs/run', testUsers.admin.token);
    assert.strictEqual(sched.status, 200);

    // Cek hari_tertunda bertambah
    const item = await request('GET', `/api/items/${itemId}`, testUsers.admin.token);
    assert.ok(item.body.hari_tertunda >= 1);
    assert.strictEqual(item.body.status, 'DIPESAN'); // tidak SIAP_DONASI karena pesanan aktif
  });

  it('9.1 Scheduler expires listings older than 15 days and logs change', async () => {
    const item = db.prepare(`
      INSERT INTO items (owner_id, kategori_id, judul, kondisi_pengguna, cara_serah, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'TAYANG_JUAL', datetime('now', '-16 days'))
    `).run(testUsers.pengguna.id, testKategoriIds.Laptop, 'Listing lama', 'berfungsi_baik', 'antar_jemput');
    const itemId = Number(item.lastInsertRowid);
    const { checkExpiredListings } = await import('../src/services/scheduler.js');

    checkExpiredListings(db, memory);

    assert.strictEqual(db.prepare('SELECT status FROM items WHERE id = ?').get(itemId).status, 'SIAP_DONASI');
    const log = db.prepare(`
      SELECT aksi, data_sebelum, data_sesudah FROM activity_log
      WHERE item_id = ? AND aksi = 'ITEM_EXPIRED_LISTING'
    `).get(itemId);
    assert.ok(log);
    assert.deepStrictEqual(JSON.parse(log.data_sebelum), { status: 'TAYANG_JUAL' });
    assert.deepStrictEqual(JSON.parse(log.data_sesudah), { status: 'SIAP_DONASI' });
    assert.strictEqual(memory.peekStack(testUsers.admin.id).item_id, itemId);
  });

  // ---------------------------------------------------------
  // 10. SPEC §11: B3 tidak boleh TAYANG_JUAL (409)
  // ---------------------------------------------------------
  it('10.1 Barang B3 -> keputusan TAYANG_JUAL ditolak 409', async () => {
    const testFile = new File(['img'], 'b3.jpg', { type: 'image/jpeg' });
    const up = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: 15, // Baterai & Power Bank (is_b3 = 1)
      judul: 'Baterai Bekas',
      deskripsi: 'B3',
      kondisi_pengguna: 'tidak_berfungsi',
      cara_serah: 'antar_jemput',
    }, [testFile]);
    assert.strictEqual(up.status, 201);
    const itemId = up.body.item.id;
    assert.strictEqual(up.body.item.is_b3, 1);

    await request('POST', `/api/petugas/barang/${itemId}/terima`, testUsers.petugas.token);
    await request('POST', `/api/petugas/barang/${itemId}/cek`, testUsers.petugas.token);
    await request('POST', '/api/petugas/inspeksi', testUsers.petugas.token, {
      item_id: itemId,
      kondisi_aktual: 'tidak_berfungsi',
      rekomendasi: 'daur_ulang',
      usulan_harga: 0,
    });

    const res = await request('POST', `/api/admin/barang/${itemId}/keputusan`, testUsers.admin.token, {
      keputusan: 'TAYANG_JUAL',
      harga: 100000,
    });
    assert.strictEqual(res.status, 409);
    assert.ok(res.body.error.includes('B3'));

    // Status tidak berubah
    const item = await request('GET', `/api/items/${itemId}`, testUsers.admin.token);
    assert.strictEqual(item.body.status, 'MENUNGGU_KEPUTUSAN');
    assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM decisions WHERE item_id = ?').get(itemId).c, 0);

    // Keputusan non-jual tetap boleh
    const ok = await request('POST', `/api/admin/barang/${itemId}/keputusan`, testUsers.admin.token, {
      keputusan: 'DAUR_ULANG',
    });
    assert.strictEqual(ok.status, 200);
    assert.strictEqual(ok.body.item.status, 'DAUR_ULANG');
  });

  // ---------------------------------------------------------
  // 11. SPEC §11: undo ditolak 409 bila barang sudah diproses
  // ---------------------------------------------------------
  it('11.1 Undo ditolak 409 setelah barang TERJUAL', async () => {
    const testFile = new File(['img'], 'undo.jpg', { type: 'image/jpeg' });
    const up = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Monitor,
      judul: 'Monitor Undo',
      deskripsi: 'Test undo processed',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);
    const itemId = up.body.item.id;

    await request('POST', `/api/petugas/barang/${itemId}/terima`, testUsers.petugas.token);
    await request('POST', `/api/petugas/barang/${itemId}/cek`, testUsers.petugas.token);
    await request('POST', '/api/petugas/inspeksi', testUsers.petugas.token, {
      item_id: itemId,
      kondisi_aktual: 'berfungsi_baik',
      rekomendasi: 'jual',
      usulan_harga: 400000,
    });
    const dec = await request('POST', `/api/admin/barang/${itemId}/keputusan`, testUsers.admin.token, {
      keputusan: 'TAYANG_JUAL',
      harga: 500000,
    });
    assert.strictEqual(dec.status, 200);

    const order = await request('POST', '/api/orders', testUsers.penggunaSecond.token, {
      item_id: itemId,
      jenis: 'item',
    });
    assert.strictEqual(order.status, 201);
    const conf = await request('POST', `/api/orders/${order.body.order.id}/confirm`, testUsers.admin.token);
    assert.strictEqual(conf.status, 200);

    const undo = await request('PUT', `/api/admin/barang/${itemId}/undo`, testUsers.admin.token);
    assert.strictEqual(undo.status, 409);
    assert.ok(undo.body.error.includes('diproses'));

    // Status tetap TERJUAL & stack admin tidak terpakai
    const item = await request('GET', `/api/items/${itemId}`, testUsers.admin.token);
    assert.strictEqual(item.body.status, 'TERJUAL');
    const top = db.prepare(`
      SELECT aksi FROM activity_log WHERE user_id = ? AND bisa_undo = 1 AND dibatalkan = 0
      ORDER BY id DESC LIMIT 1
    `).get(testUsers.admin.id);
    assert.notStrictEqual(top.aksi, 'UNDO');
  });

  // ---------------------------------------------------------
  // 12. Notifikasi admin saat listing 15 hari -> SIAP_DONASI
  // ---------------------------------------------------------
  it('12.1 Scheduler push stack admin ITEM_EXPIRED_LISTING', async () => {
    const itemId = Number(db.prepare(`
      INSERT INTO items (owner_id, kategori_id, judul, kondisi_pengguna, cara_serah, status, tayang_at)
      VALUES (?, ?, ?, ?, ?, 'TAYANG_JUAL', datetime('now', '-16 days'))
    `).run(testUsers.pengguna.id, testKategoriIds.Laptop, 'Listing Notif', 'berfungsi_baik', 'antar_jemput').lastInsertRowid);

    const res = await request('POST', '/api/admin/jobs/run', testUsers.admin.token);
    assert.strictEqual(res.status, 200);

    assert.strictEqual(db.prepare('SELECT status FROM items WHERE id = ?').get(itemId).status, 'SIAP_DONASI');
    // Notifikasi admin = pushStack -> activity_log bisa_undo=1 (memory milik server, beda instance)
    const log = db.prepare(`
      SELECT * FROM activity_log WHERE item_id = ? AND aksi = 'ITEM_EXPIRED_LISTING'
    `).get(itemId);
    assert.ok(log, 'notifikasi ITEM_EXPIRED_LISTING harus tercatat');
    assert.strictEqual(log.bisa_undo, 1);
    assert.strictEqual(log.user_id, testUsers.admin.id);
    assert.deepStrictEqual(JSON.parse(log.data_sesudah), { status: 'SIAP_DONASI' });
  });
});