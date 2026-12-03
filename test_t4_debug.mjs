process.env.DB_PATH = './revolt.sqlite';
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_ROUNDS = '4';
const { default: app } = await import('./src/server.js');
const server = app.listen(3002);
await new Promise(r => setTimeout(r, 500));

const jwt = (await import('jsonwebtoken')).default;
const Database = (await import('better-sqlite3')).default;
const db = new Database('./revolt.sqlite');
const users = db.prepare('SELECT id, email, role FROM users').all();
console.log('users:', users);
const admin = users.find(u => u.role === 'admin');
const token = jwt.sign({ userId: admin.id, role: admin.role }, 'test-secret', { expiresIn: '1h' });

const res = await fetch('http://localhost:3002/api/admin/pickups', { headers: { Authorization: `Bearer ${token}` } });
console.log('admin pickups status:', res.status);
console.log('body:', (await res.text()).slice(0, 200));

server.close();
