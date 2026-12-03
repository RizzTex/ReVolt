process.env.DB_PATH = './revolt.sqlite';
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_ROUNDS = '4';

// First server instance - load memory
const { default: app } = await import('./src/server.js');
const server = app.listen(3012);
await new Promise(r => setTimeout(r, 500));

const jwt = (await import('jsonwebtoken')).default;
const Database = (await import('better-sqlite3')).default;
const db = new Database('./revolt.sqlite');
const users = db.prepare('SELECT id, email, role FROM users').all();
const admin = users.find(u => u.role === 'admin');
const pengguna = users.find(u => u.role === 'pengguna');
const adminToken = jwt.sign({ userId: admin.id, role: admin.role }, 'test-secret', { expiresIn: '1h' });
const penggunaToken = jwt.sign({ userId: pengguna.id, role: pengguna.role }, 'test-secret', { expiresIn: '1h' });

// Reset fleets
db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP').run('IDLE', 'P1');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 1').run('P1');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 2').run('R5');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 3').run('R2');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 4').run('R4');

server.close();
await new Promise(r => setTimeout(r, 200));

// NEW server instance - should reload memory with FIXED query
const { default: app2 } = await import('./src/server.js');
const server2 = app2.listen(3013);
await new Promise(r => setTimeout(r, 500));

// Create pickup
const formData = new FormData();
formData.append('kategori_id', '6');
formData.append('judul', 'Test Restart');
formData.append('kondisi_pengguna', 'berfungsi_baik');
formData.append('cara_serah', 'antar_jemput');
formData.append('foto', new Blob(['fake'], { type: 'image/jpeg' }), 'test.jpg');
const res = await fetch('http://localhost:3013/api/pengguna/donasi', {
  method: 'POST',
  headers: { Authorization: `Bearer ${penggunaToken}` },
  body: formData
});
const createBody = await res.json();
const pickupId = createBody.pickup.id;

console.log('Pickup created:', pickupId);

// Auto assign
const assignRes = await fetch('http://localhost:3013/api/admin/pickups/auto-assign', {
  method: 'POST',
  headers: { Authorization: `Bearer ${adminToken}` }
});
const assignBody = await assignRes.json();
console.log('Auto assign results:', JSON.stringify(assignBody.results));

// Check pickup in test db
console.log('Pickup in test db after:', db.prepare('SELECT status, fleet_id FROM pickups WHERE id = ?').get(pickupId));

server2.close();
