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
  if (!testUsers[u.role]) testUsers[u.role] = { id: u.id, email: u.email, token: generateToken(u.id, u.role) };
}

// Cleanup (same as test)
db.prepare('DELETE FROM pickups').run();
db.prepare('DELETE FROM route_stops').run();
db.prepare('DELETE FROM item_photos').run();
db.prepare('DELETE FROM items').run();
db.prepare("UPDATE fleets SET status = 'IDLE', node_id = 'P1', idle_sejak = CURRENT_TIMESTAMP").run();
db.prepare("UPDATE fleets SET node_id = 'P1' WHERE id = 1").run();
db.prepare("UPDATE fleets SET node_id = 'R5' WHERE id = 2").run();
db.prepare("UPDATE fleets SET node_id = 'R2' WHERE id = 3").run();
db.prepare("UPDATE fleets SET node_id = 'R4' WHERE id = 4").run();

// Import server (same as test)
const { memory, pickupsService } = await import('./src/server.js');
memory.queues.pickup.clear();
console.log('Queue size after clear:', memory.queues.pickup.size());

// Set all fleets BERTUGAS (test 2.5)
db.prepare('UPDATE fleets SET status = ?').run('BERTUGAS');

// Start server
const app = (await import('./src/server.js')).default;
const server = app.listen(3002);
await new Promise(r => setTimeout(r, 500));

async function request(method, endpoint, token, data = null, files = null) {
  const url = `http://localhost:3002${endpoint}`;
  const headers = { 'Authorization': `Bearer ${token}` };
  const options = { method, headers };
  if (files && files.length > 0) {
    const formData = new FormData();
    if (data) for (const [k, v] of Object.entries(data)) formData.append(k, v);
    for (const file of files) formData.append('foto', file);
    options.body = formData;
  } else if (data) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  const res = await fetch(url, options);
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

const testFile = new File(['fake'], 'test.jpg', { type: 'image/jpeg' });
const createRes = await request('POST', '/api/pengguna/donasi', testUsers.pengguna.token, {
  kategori_id: 6, judul: 'Test Skenario 5', kondisi_pengguna: 'berfungsi_baik', cara_serah: 'antar_jemput',
}, [testFile]);

console.log('Create status:', createRes.status);
console.log('Pickup:', JSON.stringify(createRes.body.pickup));
console.log('Queue size after create:', memory.queues.pickup.size());
console.log('Queue items:', JSON.stringify(memory.queues.pickup.toArray()));

const assignRes = await request('POST', '/api/admin/pickups/auto-assign', testUsers.admin.token);
console.log('Auto-assign:', JSON.stringify(assignRes.body));
console.log('Queue size after assign:', memory.queues.pickup.size());

server.close();
db.close();
process.exit(0);