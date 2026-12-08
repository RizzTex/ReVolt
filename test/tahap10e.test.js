import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const TEST_DB = path.join(__dirname, '..', `revolt-tahap10e-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);

let db;
let server;
let memory;
const baseUrl = 'http://127.0.0.1:3015';

let adminToken;
let userToken;
let petugasToken;
let adminId;
let userId;
let petugasId;

async function req(method, urlPath, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Cookie = `token=${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

describe('Tahap 10E — Admin UI & Endpoints', () => {
  before(async () => {
    try { fs.unlinkSync(TEST_DB); } catch {}
    const schema = fs.readFileSync(path.join(process.cwd(), 'db/schema.sql'), 'utf8');
    db = new Database(TEST_DB);
    db.exec(schema);

    const hash = bcrypt.hashSync('secret123', 4);
    adminId = Number(db.prepare("INSERT INTO users (name, email, password, role) VALUES ('Admin 10E', 'admin10e@revolt.id', ?, 'admin')").run(hash).lastInsertRowid);
    userId = Number(db.prepare("INSERT INTO users (name, email, password, role) VALUES ('Pengguna 10E', 'user10e@revolt.id', ?, 'pengguna')").run(hash).lastInsertRowid);
    petugasId = Number(db.prepare("INSERT INTO users (name, email, password, role) VALUES ('Petugas 10E', 'petugas10e@revolt.id', ?, 'petugas')").run(hash).lastInsertRowid);

    db.prepare("INSERT INTO trees_kategori (id, name, parent_id, level, is_b3) VALUES (1, 'Elektronik', NULL, 0, 0)").run();
    db.prepare("INSERT INTO nodes (id, nama, tipe, x, y) VALUES ('P1', 'Posko Pusat', 'posko', 0, 0)").run();
    db.prepare("INSERT INTO nodes (id, nama, tipe, x, y) VALUES ('R1', 'Rumah 1', 'rumah', 10, 0)").run();
    db.prepare("INSERT INTO nodes (id, nama, tipe, x, y) VALUES ('M1', 'Mitra 1', 'mitra', 20, 0)").run();
    db.prepare("INSERT INTO edges (from_id, to_id, jarak) VALUES ('P1', 'R1', 10), ('R1', 'M1', 10), ('P1', 'M1', 18)").run();
    db.prepare("INSERT INTO partners (id, nama, node_id) VALUES (1, 'Yayasan Harapan', 'M1')").run();
    db.close();

    process.env.DB_PATH = TEST_DB;
    process.env.JWT_SECRET = 'test_secret_10e';
    process.env.NODE_ENV = 'development';

    const mod = await import(`../src/server.js?t=${Date.now()}`);
    const app = mod.default;
    memory = mod.memory;
    db = new Database(TEST_DB);

    await new Promise((resolve) => {
      server = app.listen(3015, resolve);
    });

    adminToken = jwt.sign({ userId: adminId, role: 'admin', name: 'Admin 10E' }, process.env.JWT_SECRET);
    userToken = jwt.sign({ userId: userId, role: 'pengguna', name: 'Pengguna 10E' }, process.env.JWT_SECRET);
    petugasToken = jwt.sign({ userId: petugasId, role: 'petugas', name: 'Petugas 10E' }, process.env.JWT_SECRET);
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (db) db.close();
    try { fs.unlinkSync(TEST_DB); } catch {}
  });

  it('401 tanpa login & 403 untuk non-admin pada endpoint admin baru', async () => {
    for (const p of ['/api/admin/items', '/api/admin/components', '/api/admin/orders', '/api/admin/users', '/api/admin/kategori', '/api/admin/nodes', '/api/admin/partners']) {
      const noAuth = await req('GET', p);
      assert.equal(noAuth.status, 401, `GET ${p} harus 401 tanpa token`);
      const nonAdmin = await req('GET', p, { token: userToken });
      assert.equal(nonAdmin.status, 403, `GET ${p} harus 403 untuk pengguna`);
      const petugas = await req('GET', p, { token: petugasToken });
      assert.equal(petugas.status, 403, `GET ${p} harus 403 untuk petugas`);
    }
  });

  it('GET /api/admin/users tidak mengembalikan password & PUT /api/admin/users/:id/role validasi + cegah self-demote', async () => {
    const res = await req('GET', '/api/admin/users', { token: adminToken });
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.data));
    assert.equal(res.data.length, 3);
    for (const u of res.data) {
      assert.equal(u.password, undefined);
      assert.equal(u.password_hash, undefined);
    }

    const badRole = await req('PUT', `/api/admin/users/${userId}/role`, { token: adminToken, body: { role: 'superadmin' } });
    assert.equal(badRole.status, 400);

    const selfDemote = await req('PUT', `/api/admin/users/${adminId}/role`, { token: adminToken, body: { role: 'pengguna' } });
    assert.equal(selfDemote.status, 409);

    const okRole = await req('PUT', `/api/admin/users/${userId}/role`, { token: adminToken, body: { role: 'driver' } });
    assert.equal(okRole.status, 200);
    assert.equal(okRole.data.user.role, 'driver');

    await req('PUT', `/api/admin/users/${userId}/role`, { token: adminToken, body: { role: 'pengguna' } });
  });

  it('CRUD master kategori, nodes, partners & sinkron dengan memory tree/graph', async () => {
    const badKat = await req('POST', '/api/admin/kategori', { token: adminToken, body: { name: '  ' } });
    assert.equal(badKat.status, 400);

    const addKat = await req('POST', '/api/admin/kategori', { token: adminToken, body: { name: 'Laptop', parent_id: 1, is_b3: 0 } });
    assert.equal(addKat.status, 201);
    const katId = addKat.data.id;
    assert.ok(memory.trees.kategori.search(katId), 'Kategori baru harus sinkron ke memory.trees.kategori');

    const updKat = await req('PUT', `/api/admin/kategori/${katId}`, { token: adminToken, body: { name: 'Laptop Bekas' } });
    assert.equal(updKat.status, 200);
    assert.equal(memory.trees.kategori.search(katId).data.name, 'Laptop Bekas');

    const delKat = await req('DELETE', `/api/admin/kategori/${katId}`, { token: adminToken });
    assert.equal(delKat.status, 200);

    const addNode = await req('POST', '/api/admin/nodes', { token: adminToken, body: { id: 'M2', nama: 'Mitra Dua', tipe: 'mitra', x: 30, y: 40 } });
    assert.equal(addNode.status, 201);
    assert.ok(memory.graph.hasNode('M2'), 'Node baru harus sinkron ke memory.graph');

    const addPartner = await req('POST', '/api/admin/partners', { token: adminToken, body: { nama: 'Panti Asuhan Maju', node_id: 'M2' } });
    assert.equal(addPartner.status, 201);
    const partnerId = addPartner.data.id;

    const delBlocked = await req('DELETE', '/api/admin/nodes/M2', { token: adminToken });
    assert.equal(delBlocked.status, 409);

    const delPartner = await req('DELETE', `/api/admin/partners/${partnerId}`, { token: adminToken });
    assert.equal(delPartner.status, 200);
    const delNode = await req('DELETE', '/api/admin/nodes/M2', { token: adminToken });
    assert.equal(delNode.status, 200);
  });

  it('Alur keputusan -> tayang jual -> pesanan -> konfirmasi bayar -> serah terima', async () => {
    const ins = db.prepare(`
      INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status)
      VALUES (?, 1, 'Monitor 24 inch', 'Bagus', 'berfungsi_baik', 'antar_sendiri', 'MENUNGGU_KEPUTUSAN')
    `).run(petugasId);
    const itemId = Number(ins.lastInsertRowid);

    const decide = await req('POST', `/api/admin/barang/${itemId}/keputusan`, {
      token: adminToken,
      body: { keputusan: 'TAYANG_JUAL', harga: 400000 },
    });
    assert.equal(decide.status, 200);

    const tayangItems = await req('GET', '/api/admin/items?tayang=jual', { token: adminToken });
    assert.equal(tayangItems.status, 200);
    assert.ok(tayangItems.data.some((it) => Number(it.id) === itemId));

    const orderRes = await req('POST', '/api/orders', { token: userToken, body: { item_id: itemId, jenis: 'item' } });
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.data.order.id;

    const adminOrders = await req('GET', '/api/admin/orders', { token: adminToken });
    assert.equal(adminOrders.status, 200);
    const foundOrder = adminOrders.data.find((o) => Number(o.id) === Number(orderId));
    assert.ok(foundOrder, 'Order harus muncul di GET /api/admin/orders');
    assert.equal(foundOrder.buyer_name, 'Pengguna 10E');
    assert.equal(foundOrder.harga, 400000);

    const confirmRes = await req('POST', `/api/orders/${orderId}/confirm`, { token: adminToken });
    assert.equal(confirmRes.status, 200);

    const handoverRes = await req('POST', `/api/orders/${orderId}/handover`, { token: adminToken });
    assert.equal(handoverRes.status, 200);
  });

  it('Alur donasi: kandidat SIAP_DONASI -> rute Dijkstra -> donasikan', async () => {
    const ins = db.prepare(`
      INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, harga, tayang_at)
      VALUES (?, 1, 'Keyboard Kantor', 'Bagus', 'berfungsi_baik', 'antar_sendiri', 'SIAP_DONASI', 0, datetime('now'))
    `).run(userId);
    const itemId = Number(ins.lastInsertRowid);

    const candidates = await req('GET', '/api/admin/donation/candidates', { token: adminToken });
    assert.equal(candidates.status, 200);
    assert.ok(candidates.data.some((c) => Number(c.id) === itemId));

    const routes = await req('GET', `/api/admin/donation/route/${itemId}`, { token: adminToken });
    assert.equal(routes.status, 200);
    assert.ok(Array.isArray(routes.data) && routes.data.length >= 1);
    assert.equal(routes.data[0].partner_id, 1);

    const donateRes = await req('POST', '/api/admin/donation', { token: adminToken, body: { item_id: itemId, partner_id: 1 } });
    assert.equal(donateRes.status, 201);
    assert.equal(donateRes.data.partner_nama, 'Yayasan Harapan');
  });

  it('Semua 8 halaman admin HTML tersedia di public/admin/ & terhubung di nav.js', () => {
    const pages = ['keputusan.html', 'tayangan.html', 'pesanan.html', 'donasi.html', 'master.html', 'armada.html', 'pengguna.html', 'dampak.html'];
    const navContent = fs.readFileSync(path.join(process.cwd(), 'public/js/nav.js'), 'utf8');
    for (const p of pages) {
      const full = path.join(process.cwd(), 'public/admin', p);
      assert.ok(fs.existsSync(full), `${p} harus ada di public/admin/`);
      assert.ok(navContent.includes(`/admin/${p}`), `nav.js harus punya link /admin/${p}`);
    }
    assert.ok(navContent.includes('/lab.html'), 'nav.js harus punya link /lab.html');
  });
});
