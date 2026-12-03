process.env.DB_PATH = './revolt.sqlite';
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_ROUNDS = '4';
const { default: app } = await import('./src/server.js');
const server = app.listen(3004);
await new Promise(r => setTimeout(r, 500));

const jwt = (await import('jsonwebtoken')).default;
const Database = (await import('better-sqlite3')).default;
const db = new Database('./revolt.sqlite');
const users = db.prepare('SELECT id, email, role FROM users').all();
const admin = users.find(u => u.role === 'admin');
const token = jwt.sign({ userId: admin.id, role: admin.role }, 'test-secret', { expiresIn: '1h' });

// Check what's in queue before
const { Memory } = await import('./src/memory.js');
const { PickupsService } = await import('./src/services/pickups.js');
const memory2 = new Memory(db);
memory2.loadAll();
const queueBefore = memory2.getQueuePickup().toArray();
console.log('Queue before (MENUNGGU only):', queueBefore.filter(p => p.status === 'MENUNGGU').length);
console.log('Queue before (all):', queueBefore.length);

// Reset fleets
db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP').run('IDLE', 'P1');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 1').run('P1');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 2').run('R5');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 3').run('R2');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 4').run('R4');

const res = await fetch('http://localhost:3004/api/admin/pickups/auto-assign', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}` }
});
console.log('auto-assign status:', res.status);
const body = await res.json();
console.log('body:', JSON.stringify(body, null, 2));

server.close();
