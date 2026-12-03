process.env.DB_PATH = './revolt.sqlite';
const Database = (await import('better-sqlite3')).default;
const db = new Database('./revolt.sqlite');
console.log('DB path:', db.name);

// Check fleets in test db
const fleets = db.prepare('SELECT id, status, node_id FROM fleets ORDER BY id').all();
console.log('Test DB fleets:', fleets);

// Now check if there's a second connection issue - let's try to use the same file
const db2 = new Database('./revolt.sqlite');
const fleets2 = db2.prepare('SELECT id, status, node_id FROM fleets ORDER BY id').all();
console.log('Test DB2 fleets:', fleets2);
