process.env.DB_PATH = './revolt.sqlite';
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_ROUNDS = '4';
const { default: app } = await import('./src/server.js');
const server = app.listen(3003);
await new Promise(r => setTimeout(r, 500));

const jwt = (await import('jsonwebtoken')).default;
const Database = (await import('better-sqlite3')).default;
const db = new Database('./revolt.sqlite');
const users = db.prepare('SELECT id, email, role FROM users').all();
const admin = users.find(u => u.role === 'admin');
const token = jwt.sign({ userId: admin.id, role: admin.role }, 'test-secret', { expiresIn: '1h' });

// Reset fleets
db.prepare('UPDATE fleets SET status = ?, node_id = ?, idle_sejak = CURRENT_TIMESTAMP').run('IDLE', 'P1');
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 1').run('P1'); // F1
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 2').run('R5'); // F2
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 3').run('R2'); // F3 - SPEC bilang F3 di R2 jarak 5.0 ke R1
db.prepare('UPDATE fleets SET node_id = ? WHERE id = 4').run('R4'); // F4

const res = await fetch('http://localhost:3003/api/admin/pickups/auto-assign', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}` }
});
console.log('auto-assign status:', res.status);
console.log('body:', await res.json());

server.close();
