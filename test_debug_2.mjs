process.env.DB_PATH = './revolt.sqlite';
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_ROUNDS = '4';
const { default: app } = await import('./src/server.js');
const server = app.listen(3006);
await new Promise(r => setTimeout(r, 500));

const jwt = (await import('jsonwebtoken')).default;
const Database = (await import('better-sqlite3')).default;
const db = new Database('./revolt.sqlite');
const users = db.prepare('SELECT id, email, role FROM users').all();
const admin = users.find(u => u.role === 'admin');
const token = jwt.sign({ userId: admin.id, role: admin.role }, 'test-secret', { expiresIn: '1h' });

// Reset all fleets - EXACTLY like the test
db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP').run('IDLE', 'P1');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 1').run('P1');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 2').run('R5');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 3').run('R2');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 4').run('R4');

// Check fleets from test's db
const fleets = db.prepare('SELECT id, status, node_id, idle_sejak FROM fleets ORDER BY id').all();
console.log('Test db fleets:', JSON.stringify(fleets, null, 2));

// Create pickup
const res = await fetch('http://localhost:3006/api/pengguna/donasi', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}` },
  body: JSON.stringify({
    kategori_id: 6,
    judul: 'Test Skenario 1',
    kondisi_pengguna: 'berfungsi_baik',
    cara_serah: 'antar_jemput',
  })
});
console.log('Create status:', res.status);
const createBody = await res.json();
console.log('Pickup:', createBody.pickup);

// Auto assign
const assignRes = await fetch('http://localhost:3006/api/admin/pickups/auto-assign', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}` }
});
console.log('Auto assign status:', assignRes.status);
const assignBody = await assignRes.json();
console.log('Assign body:', JSON.stringify(assignBody, null, 2));

// Check pickup in test's db
const pickupRow = db.prepare('SELECT * FROM pickups WHERE id = ?').get(createBody.pickup.id);
console.log('Pickup in test db:', pickupRow);

server.close();
