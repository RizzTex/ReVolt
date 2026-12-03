import Database from 'better-sqlite3';
import { Memory } from './src/memory.js';
const { default: app } = await import('./src/server.js');

const db = new Database('./revolt.sqlite');
const memory = new Memory(db);
memory.loadAll();

const server = app.listen(3002);
await new Promise(r => setTimeout(r, 500));

let r = await fetch('http://localhost:3002/api/health');
console.log('first:', r.status);

server.close();
await new Promise(r => setTimeout(r, 100));

const server2 = app.listen(3002);
await new Promise(r => setTimeout(r, 500));

r = await fetch('http://localhost:3002/api/health');
console.log('second:', r.status);

server2.close();
db.close();
console.log('done');
