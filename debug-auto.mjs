import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DB_PATH = path.join(__dirname, 'revolt.sqlite');

process.env.DB_PATH = DB_PATH;
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_ROUNDS = '4';

const db = new Database(DB_PATH);

const { Memory } = await import('./src/memory.js');
const { PickupsService } = await import('./src/services/pickups.js');
const { ItemsService } = await import('./src/services/items.js');

const memory = new Memory(db);
memory.loadAll();
memory.queues.pickup.clear();

const pickupsService = new PickupsService(db, memory);
const itemsService = new ItemsService(db, memory);

// Clean data
db.prepare('DELETE FROM pickups').run();
db.prepare('DELETE FROM route_stops').run();
db.prepare('DELETE FROM item_photos').run();
db.prepare('DELETE FROM items').run();

// Reset fleets
db.prepare("UPDATE fleets SET status='IDLE', node_id='P1', idle_sejak=CURRENT_TIMESTAMP").run();
db.prepare("UPDATE fleets SET node_id='P1' WHERE id=1").run();
db.prepare("UPDATE fleets SET node_id='R5' WHERE id=2").run();
db.prepare("UPDATE fleets SET node_id='R2' WHERE id=3").run();
db.prepare("UPDATE fleets SET node_id='R4' WHERE id=4").run();

// Test 2.3: F3 BERTUGAS, F1 IDLE at P1
db.prepare("UPDATE fleets SET status = 'BERTUGAS', node_id = 'R2' WHERE id = 3").run();

console.log('Fleets after setup:');
console.log(db.prepare('SELECT id, status, node_id, idle_sejak FROM fleets').all());

// Create item + pickup via service directly (skip file validation)
const userId = 7; // pengguna
const result = db.prepare(`
  INSERT INTO items (owner_id, kategori_id, judul, kondisi_pengguna, cara_serah, status, is_b3)
  VALUES (?, 6, 'Test Auto', 'berfungsi_baik', 'antar_jemput', 'DIAJUKAN', 0)
`).run(userId);
const itemId = result.lastInsertRowid;
const pickupId = itemsService.createPickupRequest(userId, itemId, 'R1');

console.log('\nCreated pickup:', JSON.stringify(pickupId));

// Check queue
console.log('\nQueue before auto-assign:', memory.queues.pickup.size());
console.log('Queue items:', JSON.stringify(memory.queues.pickup.toArray().map(x => ({ id: x.pickup_id, node: x.titik_node_id }))));

// Auto assign
const results = pickupsService.autoAssign(1);
console.log('\nAuto-assign results:', JSON.stringify(results, null, 2));

// Check queue after
console.log('\nQueue after auto-assign:', memory.queues.pickup.size());

// Check pickup in DB
const pickupRow = db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId.id);
console.log('\nPickup in DB:', JSON.stringify(pickupRow, null, 2));

// Check fleet statuses
console.log('\nFleets after auto-assign:');
console.log(db.prepare('SELECT id, status, node_id FROM fleets').all());

db.close();