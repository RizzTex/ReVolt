import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DB_PATH = path.join(__dirname, 'revolt.sqlite');

process.env.DB_PATH = DB_PATH;
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_ROUNDS = '4';

const db = new Database(DB_PATH);

function generateToken(userId, role, secret = 'test-secret') {
  return jwt.sign({ userId, role }, secret, { expiresIn: '1h' });
}

const userRows = db.prepare('SELECT id, email, role FROM users').all();
const testUsers = {};
for (const u of userRows) {
  if (!testUsers[u.role]) {
    testUsers[u.role] = { id: u.id, email: u.email, token: generateToken(u.id, u.role) };
  }
}

// Import server module
const serverModule = await import('./src/server.js');
const memory = serverModule.memory;
const pickupsService = serverModule.pickupsService;
const app = serverModule.default;

// Clean data
db.prepare('DELETE FROM pickups').run();
db.prepare('DELETE FROM route_stops').run();
db.prepare('DELETE FROM item_photos').run();
db.prepare('DELETE FROM items').run();

memory.queues.pickup.clear();

// Reset fleets - Test 2.3 setup
db.prepare("UPDATE fleets SET status='IDLE', node_id='P1', idle_sejak=CURRENT_TIMESTAMP").run();
db.prepare("UPDATE fleets SET node_id='P1' WHERE id=1").run();
db.prepare("UPDATE fleets SET node_id='R5' WHERE id=2").run();
db.prepare("UPDATE fleets SET node_id='R2' WHERE id=3").run();
db.prepare("UPDATE fleets SET node_id='R4' WHERE id=4").run();
db.prepare("UPDATE fleets SET status = 'BERTUGAS', node_id = 'R2' WHERE id = 3").run();

console.log('Fleets:');
console.log(db.prepare('SELECT id, status, node_id, idle_sejak FROM fleets').all());

// Create pickup via itemsService
const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });

// Call itemsService directly via app request handler simulation
// Actually, let's just use the service directly since it's not exported
// We'll use the internal itemsService from the module

// The server doesn't export itemsService, so we need to call the HTTP endpoint
// Start server
const server = app.listen(3002);
await new Promise(resolve => setTimeout(resolve, 500));

async function request(method, endpoint, token, data = null, files = null) {
  const url = `http://localhost:3002${endpoint}`;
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

const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
  kategori_id: 6,
  judul: 'Test Skenario 3 - F3 busy',
  kondisi_pengguna: 'berfungsi_baik',
  cara_serah: 'antar_jemput',
}, [testFile]);

console.log('\nCreate pickup status:', createRes.status);
console.log('Created pickup:', JSON.stringify(createRes.body.pickup));

console.log('\nQueue after create:', memory.queues.pickup.size());
console.log('Queue items:', memory.queues.pickup.toArray().map(x => ({ id: x.pickup_id, node: x.titik_node_id })));

const assignRes = await request('POST', '/api/admin/pickups/auto-assign', testUsers.admin.token);
console.log('\nAuto-assign:', JSON.stringify(assignRes.body.results));

const pid = createRes.body.pickup.id;
const pickupRow = db.prepare('SELECT id, status, fleet_id FROM pickups WHERE id = ?').get(pid);
console.log('\nPickup in DB after assign:', JSON.stringify(pickupRow));

console.log('\nQueue after assign:', memory.queues.pickup.size());

server.close();
db.close();
