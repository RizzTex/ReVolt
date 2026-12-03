import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DB_PATH = path.join(__dirname, 'revolt.sqlite');

let db;
let memory;
let pickupsService;
let testUsers = {};
let testKategoriIds = {};
let server;
const baseUrl = 'http://localhost:3002';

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

  db = new Database(DB_PATH);

  const userRows = db.prepare('SELECT id, email, role FROM users').all();
  for (const u of userRows) {
    if (!testUsers[u.role]) {
      testUsers[u.role] = { id: u.id, email: u.email, token: generateToken(u.id, u.role) };
    }
  }

  const { Memory } = await import('./src/memory.js');
  const { PickupsService } = await import('./src/services/pickups.js');

  memory = new Memory(db);
  memory.loadAll();
  pickupsService = new PickupsService(db, memory);

  testKategoriIds.Laptop = 6;
  testKategoriIds.Baterai = 15;

  const { default: app } = await import('./src/server.js');
  server = app.listen(3002);
  await new Promise(resolve => setTimeout(resolve, 500));
});

after(async () => {
  if (server) server.close();
  if (db) db.close();
});

describe('Tahap 4: Debug queue isolation', () => {
  it('check queue before and after create pickup', async () => {
    db.prepare("UPDATE fleets SET status='IDLE', node_id='P1', idle_sejak=CURRENT_TIMESTAMP").run();
    db.prepare("UPDATE fleets SET node_id='P1' WHERE id=1").run();
    db.prepare("UPDATE fleets SET node_id='R5' WHERE id=2").run();
    db.prepare("UPDATE fleets SET node_id='R2' WHERE id=3").run();
    db.prepare("UPDATE fleets SET node_id='R4' WHERE id=4").run();

    let res = await request('GET', '/api/admin/pickups/queue', testUsers.admin.token);
    console.log('Queue BEFORE create:', JSON.stringify(res.body));
    console.log('Queue size BEFORE:', res.body.length);

    const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
    const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
      kategori_id: testKategoriIds.Laptop,
      judul: 'Test Skenario 1 - R1',
      kondisi_pengguna: 'berfungsi_baik',
      cara_serah: 'antar_jemput',
    }, [testFile]);

    console.log('Create pickup status:', createRes.status);
    console.log('Created pickup:', JSON.stringify(createRes.body.pickup));

    res = await request('GET', '/api/admin/pickups/queue', testUsers.admin.token);
    console.log('Queue AFTER create:', JSON.stringify(res.body));
    console.log('Queue size AFTER:', res.body.length);

    const assignRes = await request('POST', '/api/admin/pickups/auto-assign', testUsers.admin.token);
    console.log('Auto-assign:', JSON.stringify(assignRes.body.results));

    const pid = createRes.body.pickup.id;
    const pickupRow = db.prepare('SELECT id, status, fleet_id FROM pickups WHERE id = ?').get(pid);
    console.log('Pickup in DB after assign:', JSON.stringify(pickupRow));

    res = await request('GET', '/api/admin/pickups/queue', testUsers.admin.token);
    console.log('Queue AFTER assign:', JSON.stringify(res.body));
    console.log('Queue size AFTER assign:', res.body.length);

    assert.strictEqual(pickupRow.status, 'DITUGASKAN', 'Pickup harus DITUGASKAN');
    assert.strictEqual(pickupRow.fleet_id, 3, 'F3 harus ditugaskan (jarak 5.0)');
  });
});
