// test/tahap8.test.js — Tahap 8: Dashboard dampak & Lab struktur data
// Pola setup mengikuti test/tahap7.test.js (DB unik, seed, server di port sendiri).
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
const testDbPath = path.join(projectRoot, `test_tahap8_${Date.now()}.sqlite`);
const JWT_SECRET = 'revolt-secret-key-2024';
const PORT = 3008;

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

function request(method, routePath, token, body) {
  return fetch(`http://localhost:${PORT}${routePath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Cookie: `token=${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (r) => {
    let parsed = {};
    const text = await r.text();
    if (text) { try { parsed = JSON.parse(text); } catch { parsed = { _raw: text }; } }
    return { status: r.status, body: parsed };
  });
}

function rawRequest(method, routePath) {
  return fetch(`http://localhost:${PORT}${routePath}`, { method }).then(async (r) => ({
    status: r.status,
    text: await r.text(),
  }));
}

function tokenFor(db, email) {
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) throw new Error(`User ${email} tidak ada`);
  return jwt.sign({ userId: user.id, role: user.role }, JWT_SECRET);
}

let server;
let db;
const testUsers = {};

describe('Tahap 8 — Dashboard Dampak & Lab Struktur Data', () => {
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
    testUsers.admin = tokenFor(db, 'admin@revolt.test');
    testUsers.petugas = tokenFor(db, 'petugas.posko@revolt.test');
    testUsers.pengguna = tokenFor(db, 'pengguna1@revolt.test');
  });

  after(() => {
    if (server) server.close();
    if (db) db.close();
    for (const suffix of ['', '-wal', '-shm']) {
      const p = testDbPath + suffix;
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
  });

  // ---------- 1. Dashboard dampak (FR-47) ----------
  it('GET /api/admin/impact — admin dapat ringkasan dampak (200)', async () => {
    const res = await request('GET', '/api/admin/impact', testUsers.admin);
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    assert.deepStrictEqual(Object.keys(res.body.barang_per_program).sort(),
      ['daur_ulang_logam', 'donasi', 'penjualan', 'residu', 'service']);
    assert.strictEqual(res.body.barang_per_program.residu, 0);
    assert.strictEqual(typeof res.body.kg_logam, 'number');
    assert.strictEqual(typeof res.body.estimasi_co2_kg, 'number');
    assert.ok(Array.isArray(res.body.breakdown_rekursif_kategori));
  });

  it('GET /api/admin/impact — jumlah barang per program konsisten dengan DB', async () => {
    const res = await request('GET', '/api/admin/impact', testUsers.admin);
    const dbCount = db.prepare(`
      SELECT
        SUM(CASE WHEN status IN ('TAYANG_JUAL','DIPESAN','TERJUAL','SELESAI') THEN 1 ELSE 0 END) AS penjualan,
        SUM(CASE WHEN status IN ('SIAP_DONASI','DIDONASIKAN') THEN 1 ELSE 0 END) AS donasi
      FROM items
    `).get();
    assert.strictEqual(res.body.barang_per_program.penjualan, Number(dbCount.penjualan || 0));
    assert.strictEqual(res.body.barang_per_program.donasi, Number(dbCount.donasi || 0));
  });

  it('GET /api/admin/impact — breakdown rekursif menjumlah ke total barang (rekursi benar)', async () => {
    const res = await request('GET', '/api/admin/impact', testUsers.admin);
    const totalBarang = db.prepare('SELECT COUNT(*) AS n FROM items').get().n;
    const sumBreakdown = res.body.breakdown_rekursif_kategori
      .reduce((acc, c) => acc + c.jumlah_barang, 0);
    assert.strictEqual(sumBreakdown, totalBarang,
      'jumlah per cabang harus sama dengan total barang (tidak ada cabang yang terlewat/dobel)');
  });

  it('GET /api/admin/impact — 403 untuk petugas/pengguna, 401 tanpa auth', async () => {
    const pet = await request('GET', '/api/admin/impact', testUsers.petugas);
    assert.strictEqual(pet.status, 403, JSON.stringify(pet.body));
    const usr = await request('GET', '/api/admin/impact', testUsers.pengguna);
    assert.strictEqual(usr.status, 403, JSON.stringify(usr.body));
    const anon = await request('GET', '/api/admin/impact', null);
    assert.strictEqual(anon.status, 401, JSON.stringify(anon.body));
  });

  // ---------- 2. Lab: Stack ----------
  it('Lab stack — push/pop LIFO, pop saat kosong tidak melempar 500', async () => {
    await request('POST', '/api/lab/stack/clear', testUsers.admin);
    const a = await request('POST', '/api/lab/stack/push', testUsers.admin, { value: 'A' });
    const b = await request('POST', '/api/lab/stack/push', testUsers.admin, { value: 'B' });
    assert.strictEqual(a.status, 200, JSON.stringify(a.body));
    assert.strictEqual(b.body.top, 'B');
    assert.strictEqual(b.body.size, 2);

    const pop1 = await request('POST', '/api/lab/stack/pop', testUsers.admin);
    const pop2 = await request('POST', '/api/lab/stack/pop', testUsers.admin);
    assert.strictEqual(pop1.body.popped, 'B');
    assert.strictEqual(pop2.body.popped, 'A');

    const emptyPop = await request('POST', '/api/lab/stack/pop', testUsers.admin);
    assert.ok(emptyPop.status < 500, `pop kosong tidak boleh 500 (dapat ${emptyPop.status})`);
    assert.ok(emptyPop.body.popped === null || emptyPop.body.error, JSON.stringify(emptyPop.body));
  });

  it('Lab stack — push tanpa value ditolak 400', async () => {
    const res = await request('POST', '/api/lab/stack/push', testUsers.admin, {});
    assert.strictEqual(res.status, 400, JSON.stringify(res.body));
  });

  // ---------- 3. Lab: Queue ----------
  it('Lab queue — FIFO order', async () => {
    await request('POST', '/api/lab/queue/clear', testUsers.admin);
    await request('POST', '/api/lab/queue/enqueue', testUsers.admin, { value: '1' });
    await request('POST', '/api/lab/queue/enqueue', testUsers.admin, { value: '2' });
    const front = await request('POST', '/api/lab/queue/front', testUsers.admin);
    assert.strictEqual(front.body.front, '1');
    const d1 = await request('POST', '/api/lab/queue/dequeue', testUsers.admin);
    const d2 = await request('POST', '/api/lab/queue/dequeue', testUsers.admin);
    assert.strictEqual(d1.body.dequeued, '1');
    assert.strictEqual(d2.body.dequeued, '2');
  });

  // ---------- 4. Lab: Linked List ----------
  it('Lab list — singly insertAt/deleteAt/search konsisten dengan index', async () => {
    await request('POST', '/api/lab/list/clear', testUsers.admin, { type: 'singly' });
    await request('POST', '/api/lab/list/insertTail', testUsers.admin, { type: 'singly', value: 'a' });
    await request('POST', '/api/lab/list/insertTail', testUsers.admin, { type: 'singly', value: 'c' });
    const ins = await request('POST', '/api/lab/list/insertAt', testUsers.admin, { type: 'singly', value: 'b', index: 1 });
    assert.deepStrictEqual(ins.body.items, ['a', 'b', 'c'], JSON.stringify(ins.body));

    const del = await request('POST', '/api/lab/list/deleteAt', testUsers.admin, { type: 'singly', index: 0 });
    assert.deepStrictEqual(del.body.items, ['b', 'c']);

    const found = await request('POST', '/api/lab/list/search', testUsers.admin, { type: 'singly', value: 'c' });
    assert.strictEqual(found.body.found, 'c');
  });

  it('Lab list — index di luar batas ditolak (bukan diam-diam sukses)', async () => {
    const res = await request('POST', '/api/lab/list/insertAt', testUsers.admin,
      { type: 'singly', value: 'x', index: 99 });
    assert.ok(res.status === 400 || res.body.error,
      `insertAt out-of-range harus error, dapat ${res.status} ${JSON.stringify(res.body)}`);
  });

  it('Lab list — doubly list insertHead/deleteAt jalan', async () => {
    await request('POST', '/api/lab/list/clear', testUsers.admin, { type: 'doubly' });
    await request('POST', '/api/lab/list/insertHead', testUsers.admin, { type: 'doubly', value: 'z' });
    const res = await request('POST', '/api/lab/list/insertTail', testUsers.admin, { type: 'doubly', value: 'y' });
    assert.deepStrictEqual(res.body.items, ['z', 'y'], JSON.stringify(res.body));
    const del = await request('POST', '/api/lab/list/deleteAt', testUsers.admin, { type: 'doubly', index: 0 });
    assert.deepStrictEqual(del.body.items, ['y']);
  });

  it('Lab list — index NaN/non-integer/di luar batas ditolak dan state tetap', async () => {
    for (const type of ['singly', 'doubly']) {
      const key = type === 'singly' ? 'singly_list' : 'doubly_list';
      await request('POST', '/api/lab/list/clear', testUsers.admin, { type });
      await request('POST', '/api/lab/list/insertTail', testUsers.admin, { type, value: 'a' });

      for (const index of [NaN, 'abc', 1.5, -1, 5]) {
        const ins = await request('POST', '/api/lab/list/insertAt', testUsers.admin,
          { type, value: 'x', index });
        assert.strictEqual(ins.status, 400, `${type} insertAt ${index}: ${JSON.stringify(ins.body)}`);
        const del = await request('POST', '/api/lab/list/deleteAt', testUsers.admin, { type, index });
        assert.strictEqual(del.status, 400, `${type} deleteAt ${index}: ${JSON.stringify(del.body)}`);
        const snap = await request('GET', '/api/lab/state', testUsers.admin);
        assert.deepStrictEqual(snap.body[key], ['a'], `${type} state berubah setelah index ${index}`);
      }
    }
  });

  it('Lab list — insert nilai null/undefined ditolak dan state tetap', async () => {
    for (const type of ['singly', 'doubly']) {
      const key = type === 'singly' ? 'singly_list' : 'doubly_list';
      await request('POST', '/api/lab/list/clear', testUsers.admin, { type });
      await request('POST', '/api/lab/list/insertTail', testUsers.admin, { type, value: 'awal' });

      for (const action of ['insertHead', 'insertTail', 'insertAt']) {
        const res = await request('POST', `/api/lab/list/${action}`, testUsers.admin,
          { type, value: null, index: 0 });
        assert.strictEqual(res.status, 400, `${type} ${action}: ${JSON.stringify(res.body)}`);
        const missing = await request('POST', `/api/lab/list/${action}`, testUsers.admin,
          { type, index: 0 });
        assert.strictEqual(missing.status, 400, `${type} ${action} tanpa value: ${JSON.stringify(missing.body)}`);
        const snap = await request('GET', '/api/lab/state', testUsers.admin);
        assert.deepStrictEqual(snap.body[key], ['awal'], `${type} ${action} mengkorupsi state`);
      }
    }
  });

  // ---------- 5. Lab: Tree ----------
  it('Lab tree — insert anak, DFS vs BFS urutan benar, delete subtree', async () => {
    await request('POST', '/api/lab/tree/insert', testUsers.admin, { id: 20, parentId: 1, data: { nama: 'Anak A' } });
    await request('POST', '/api/lab/tree/insert', testUsers.admin, { id: 21, parentId: 20, data: { nama: 'Cucu A1' } });
    await request('POST', '/api/lab/tree/insert', testUsers.admin, { id: 22, parentId: 1, data: { nama: 'Anak B' } });

    const dfs = await request('POST', '/api/lab/tree/traverse', testUsers.admin, { method: 'dfs' });
    const bfs = await request('POST', '/api/lab/tree/traverse', testUsers.admin, { method: 'bfs' });
    assert.strictEqual(dfs.status, 200, JSON.stringify(dfs.body));
    const dfsIds = dfs.body.traversal.map(n => n.id);
    const bfsIds = bfs.body.traversal.map(n => n.id);
    assert.deepStrictEqual(dfsIds, [1, 20, 21, 22], `DFS: ${dfsIds}`);
    assert.deepStrictEqual(bfsIds, [1, 20, 22, 21], `BFS: ${bfsIds}`);

    const del = await request('POST', '/api/lab/tree/delete', testUsers.admin, { id: 20 });
    assert.strictEqual(del.status, 200, JSON.stringify(del.body));
    const after = await request('POST', '/api/lab/tree/traverse', testUsers.admin, { method: 'dfs' });
    assert.deepStrictEqual(after.body.traversal.map(n => n.id), [1, 22], 'subtree 20 & 21 ikut terhapus');
  });

  it('Lab tree — insert ke parent tidak dikenal ditolak 400', async () => {
    const res = await request('POST', '/api/lab/tree/insert', testUsers.admin, { id: 999, parentId: 12345 });
    assert.strictEqual(res.status, 400, JSON.stringify(res.body));
  });

  it('Lab tree — id/parentId/data invalid ditolak dan tree tetap', async () => {
    const before = await request('POST', '/api/lab/tree/traverse', testUsers.admin, { method: 'dfs' });
    const beforeIds = before.body.traversal.map(n => n.id);

    for (const id of ['abc', 0, -1, 1.5, null]) {
      const res = await request('POST', '/api/lab/tree/insert', testUsers.admin, { id, parentId: 1 });
      assert.strictEqual(res.status, 400, `id ${id}: ${JSON.stringify(res.body)}`);
    }
    for (const parentId of ['abc', 0, -1, 1.5]) {
      const res = await request('POST', '/api/lab/tree/insert', testUsers.admin, { id: 50, parentId });
      assert.strictEqual(res.status, 400, `parentId ${parentId}: ${JSON.stringify(res.body)}`);
    }
    for (const data of ['teks', 7, [], null]) {
      const res = await request('POST', '/api/lab/tree/insert', testUsers.admin, { id: 50, parentId: 1, data });
      assert.strictEqual(res.status, 400, `data ${JSON.stringify(data)}: ${JSON.stringify(res.body)}`);
    }

    const after = await request('POST', '/api/lab/tree/traverse', testUsers.admin, { method: 'dfs' });
    assert.deepStrictEqual(after.body.traversal.map(n => n.id), beforeIds, 'tree berubah setelah input invalid');
  });

  // ---------- 6. Lab: Rekursif ----------
  it('Lab recursion — totalBerat/totalCO2/adaB3Leluhur/hitungKategori konsisten', async () => {
    const berat = await request('POST', '/api/lab/recursion/totalBerat', testUsers.admin);
    assert.strictEqual(berat.status, 200, JSON.stringify(berat.body));
    assert.strictEqual(berat.body.total_berat, 10, '5 + 3 + 2');

    const co2 = await request('POST', '/api/lab/recursion/totalCO2', testUsers.admin);
    assert.strictEqual(co2.body.total_co2, 24, '12 + 7 + 5');

    const b3 = await request('POST', '/api/lab/recursion/adaB3Leluhur', testUsers.admin);
    assert.strictEqual(b3.body.ada_b3_child1, true, 'anak dengan is_b3 sendiri terdeteksi');
    assert.strictEqual(b3.body.ada_b3_root, false, 'root tanpa is_b3 dan tanpa leluhur B3 -> false');

    const kat = await request('POST', '/api/lab/recursion/hitungKategori', testUsers.admin,
      { items: [{ category_id: 11 }, { category_id: 11 }, { category_id: 12 }] });
    assert.strictEqual(kat.body.count, 3);
  });

  // ---------- 7. Lab: Graph ----------
  it('Lab graph — Dijkstra memilih jalur lebih pendek (A→B→C = 8, bukan A→C = 10)', async () => {
    const res = await request('POST', '/api/lab/graph/dijkstra', testUsers.admin, { from: 'A', to: 'C' });
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    assert.strictEqual(res.body.distance, 8);
    assert.deepStrictEqual(res.body.path, ['A', 'B', 'C']);
  });

  it('Lab graph — start node tidak ada ditolak 400', async () => {
    const res = await request('POST', '/api/lab/graph/dijkstra', testUsers.admin, { from: 'ZZZ', to: 'C' });
    assert.strictEqual(res.status, 400, JSON.stringify(res.body));
  });

  it('Lab graph — input node/sisi/target Dijkstra invalid ditolak 400', async () => {
    const noNode = await request('POST', '/api/lab/graph/addNode', testUsers.admin, { node: '  ' });
    assert.strictEqual(noNode.status, 400, JSON.stringify(noNode.body));
    const badEdge = await request('POST', '/api/lab/graph/addEdge', testUsers.admin,
      { from: 'A', to: 'ZZZ', distance: 2 });
    assert.strictEqual(badEdge.status, 400, JSON.stringify(badEdge.body));
    const badDistance = await request('POST', '/api/lab/graph/addEdge', testUsers.admin,
      { from: 'A', to: 'B', distance: -1 });
    assert.strictEqual(badDistance.status, 400, JSON.stringify(badDistance.body));
    const unknownTarget = await request('POST', '/api/lab/graph/dijkstra', testUsers.admin,
      { from: 'A', to: 'ZZZ' });
    assert.strictEqual(unknownTarget.status, 400, JSON.stringify(unknownTarget.body));
  });

  it('Lab graph — get dan state memuat edges unik', async () => {
    await request('POST', '/api/lab/graph/addEdge', testUsers.admin, { from: 'A', to: 'B', distance: 5 });
    const get = await request('POST', '/api/lab/graph/get', testUsers.admin);
    assert.strictEqual(get.status, 200, JSON.stringify(get.body));
    assert.ok(Array.isArray(get.body.edges), 'graph/get harus memuat edges');
    assert.ok(get.body.edges.some(e => e.from === 'A' && e.to === 'B' && e.distance === 5),
      JSON.stringify(get.body.edges));

    const state = await request('GET', '/api/lab/state', testUsers.admin);
    assert.strictEqual(state.status, 200, JSON.stringify(state.body));
    assert.ok(Array.isArray(state.body.graph.edges), 'state.graph harus memuat edges');
    assert.deepStrictEqual(state.body.graph.edges, get.body.edges,
      'edges di state dan graph/get harus sama');
    const unique = new Set(state.body.graph.edges.map(e => [e.from, e.to].sort().join('|')));
    assert.strictEqual(unique.size, state.body.graph.edges.length, 'edges tidak boleh dobel');
  });

  // ---------- 8. Akses & halaman ----------
  it('Lab — endpoint ditolak untuk non-admin (403) dan tanpa auth (401)', async () => {
    const pet = await request('POST', '/api/lab/stack/push', testUsers.petugas, { value: 'no' });
    assert.strictEqual(pet.status, 403, JSON.stringify(pet.body));
    const anon = await request('GET', '/api/lab/state', null);
    assert.strictEqual(anon.status, 401, JSON.stringify(anon.body));
  });

  it('Lab — struktur tak dikenal 404, op tak dikenal 400', async () => {
    const s404 = await request('POST', '/api/lab/heap/push', testUsers.admin, { value: 1 });
    assert.strictEqual(s404.status, 404, JSON.stringify(s404.body));
    const o400 = await request('POST', '/api/lab/stack/lompat', testUsers.admin, { value: 1 });
    assert.strictEqual(o400.status, 400, JSON.stringify(o400.body));
  });

  it('GET /api/lab/state — snapshot berisi keenam struktur', async () => {
    const res = await request('GET', '/api/lab/state', testUsers.admin);
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    for (const key of ['stack', 'queue', 'singly_list', 'doubly_list', 'tree', 'graph']) {
      assert.ok(key in res.body, `snapshot harus punya ${key}`);
    }
  });

  it('GET /lab.html — halaman lab disajikan statis (200)', async () => {
    const res = await rawRequest('GET', '/lab.html');
    assert.strictEqual(res.status, 200);
    assert.ok(res.text.includes('Lab Struktur Data'), 'halaman lab harus memuat judulnya');
  });

  it('Lab list — search tanpa value (null/undefined/missing) ditolak 400 dan state tetap', async () => {
    await request('POST', '/api/lab/list/clear', testUsers.admin, { type: 'singly' });
    await request('POST', '/api/lab/list/insertTail', testUsers.admin, { type: 'singly', value: 'awal' });

    for (const body of [
      { type: 'singly', value: null },
      { type: 'singly', value: undefined },
      { type: 'singly' },
    ]) {
      const res = await request('POST', '/api/lab/list/search', testUsers.admin, body);
      assert.strictEqual(res.status, 400, JSON.stringify(res.body));
      const snap = await request('GET', '/api/lab/state', testUsers.admin);
      assert.deepStrictEqual(snap.body.singly_list, ['awal'], 'state list berubah setelah search invalid');
    }
  });

  it('Lab tree — delete id invalid ditolak 400 dan traversal tetap', async () => {
    const before = await request('POST', '/api/lab/tree/traverse', testUsers.admin, { method: 'dfs' });
    const beforeIds = before.body.traversal.map(n => n.id);

    for (const id of ['abc', 0, -1, 1.5, null]) {
      const res = await request('POST', '/api/lab/tree/delete', testUsers.admin, { id });
      assert.strictEqual(res.status, 400, `id ${JSON.stringify(id)}: ${JSON.stringify(res.body)}`);
    }
    const missing = await request('POST', '/api/lab/tree/delete', testUsers.admin, {});
    assert.strictEqual(missing.status, 400, JSON.stringify(missing.body));

    const after = await request('POST', '/api/lab/tree/traverse', testUsers.admin, { method: 'dfs' });
    assert.deepStrictEqual(after.body.traversal.map(n => n.id), beforeIds,
      'tree berubah setelah delete invalid');
  });

  it('Lab tree — delete id valid tidak ada tidak mengubah tree', async () => {
    const before = await request('POST', '/api/lab/tree/traverse', testUsers.admin, { method: 'dfs' });
    const beforeIds = before.body.traversal.map(n => n.id);

    const res = await request('POST', '/api/lab/tree/delete', testUsers.admin, { id: 999 });
    assert.ok(res.status === 400 || res.status === 200,
      `id 999 harus 400 atau 200, dapat ${res.status}: ${JSON.stringify(res.body)}`);

    const after = await request('POST', '/api/lab/tree/traverse', testUsers.admin, { method: 'dfs' });
    assert.deepStrictEqual(after.body.traversal.map(n => n.id), beforeIds,
      'tree berubah setelah delete id tidak ada');
  });

  it('Lab tree — delete id valid yang ada menghapus node (200)', async () => {
    const ins = await request('POST', '/api/lab/tree/insert', testUsers.admin,
      { id: 60, parentId: 1, data: { nama: 'Node hapus' } });
    assert.strictEqual(ins.status, 200, JSON.stringify(ins.body));

    const del = await request('POST', '/api/lab/tree/delete', testUsers.admin, { id: 60 });
    assert.strictEqual(del.status, 200, JSON.stringify(del.body));

    const after = await request('POST', '/api/lab/tree/traverse', testUsers.admin, { method: 'dfs' });
    assert.ok(!after.body.traversal.some(n => n.id === 60), 'node 60 masih ada setelah delete');
  });

  it('Lab graph — addNode nama dengan spasi disimpan ter-trim', async () => {
    const res = await request('POST', '/api/lab/graph/addNode', testUsers.admin, { node: ' D ' });
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    assert.ok(res.body.nodes.includes('D'), `node D tidak ada: ${JSON.stringify(res.body.nodes)}`);
    assert.ok(!res.body.nodes.includes(' D '), `node dengan spasi tetap tersimpan: ${JSON.stringify(res.body.nodes)}`);

    const get = await request('POST', '/api/lab/graph/get', testUsers.admin);
    assert.ok(get.body.nodes.includes('D'));
    assert.ok(!get.body.nodes.includes(' D '));
  });

  it('Lab graph — addEdge self-loop ditolak 400 dan graph tetap', async () => {
    const before = await request('POST', '/api/lab/graph/get', testUsers.admin);
    const res = await request('POST', '/api/lab/graph/addEdge', testUsers.admin,
      { from: 'A', to: 'A', distance: 2 });
    assert.strictEqual(res.status, 400, JSON.stringify(res.body));

    const after = await request('POST', '/api/lab/graph/get', testUsers.admin);
    assert.deepStrictEqual(after.body.edges, before.body.edges, 'graph berubah setelah self-loop');
  });

  it('Lab graph — addEdge distance string ditolak 400 dan graph tetap', async () => {
    const before = await request('POST', '/api/lab/graph/get', testUsers.admin);
    const res = await request('POST', '/api/lab/graph/addEdge', testUsers.admin,
      { from: 'A', to: 'B', distance: '5' });
    assert.strictEqual(res.status, 400, JSON.stringify(res.body));

    const after = await request('POST', '/api/lab/graph/get', testUsers.admin);
    assert.deepStrictEqual(after.body.edges, before.body.edges, 'graph berubah setelah distance string');
  });
});
