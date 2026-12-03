import { ServiceService } from './src/services/service.js';
import { SinglyLinkedList } from './src/structures/singly-linked-list.js';
import Database from 'better-sqlite3';

const db = new Database('./revolt.sqlite');
const memory = {
  stacks: new Map(),
  linkedLists: new Map(),
  addItemHistory: () => {},
  enqueueService: () => {},
  dequeueService: () => {},
};

// Mock memory properly
class MockStack {
  constructor() { this.items = []; }
  push(item) { this.items.push(item); }
  pop() { return this.items.pop() || null; }
  peek() { return this.items[this.items.length - 1] || null; }
  isEmpty() { return this.items.length === 0; }
  toArray() { return [...this.items]; }
}
memory.stacks = new Map();
memory.getStack = (id) => {
  if (!memory.stacks.has(id)) memory.stacks.set(id, new MockStack());
  return memory.stacks.get(id);
};
memory.pushStack = (id, action) => {
  if (!memory.stacks.has(id)) memory.stacks.set(id, new MockStack());
  memory.stacks.get(id).push(action);
};

const svc = new ServiceService(db, memory);

// Test 1: Service berhasil
console.log('=== Test 1: Service berhasil ===');
const item = db.prepare('SELECT * FROM items WHERE status = \'ANTRE_SERVICE\' LIMIT 1').get();
console.log('Item found:', item?.id, item?.judul, item?.status);
if (item) {
  const result = svc.recordServiceStep(2, item.id, { langkah: 'Cek komponen', hasil: 'berhasil' });
  console.log('Service job:', result);
  const updated = db.prepare('SELECT status FROM items WHERE id = ?').get(item.id);
  console.log('Item status after service:', updated.status);
  console.log('Should be MENUNGGU_KEPUTUSAN:', updated.status === 'MENUNGGU_KEPUTUSAN');
}

// Test 2: Service gagal
console.log('\n=== Test 2: Service gagal ===');
const item2 = db.prepare('SELECT * FROM items WHERE status = \'ANTRE_SERVICE\' LIMIT 1').get();
console.log('Item found:', item2?.id, item2?.judul, item2?.status);
if (item2) {
  const result = svc.recordServiceStep(2, item2.id, { langkah: 'Tes voltase', hasil: 'gagal' });
  console.log('Service job:', result);
  const updated = db.prepare('SELECT status FROM items WHERE id = ?').get(item2.id);
  console.log('Item status after service:', updated.status);
  console.log('Should be DAUR_ULANG:', updated.status === 'DAUR_ULANG');
}

// Test 3: Add component
console.log('\n=== Test 3: Add component ===');
const item3 = db.prepare('SELECT * FROM items WHERE status = \'DAUR_ULANG\' LIMIT 1').get();
console.log('Item found:', item3?.id, item3?.judul, item3?.status);
if (item3) {
  const comp = svc.addComponent(2, item3.id, { nama: 'RAM DDR4 8GB', kondisi: 'layak', berat: 100 });
  console.log('Component added:', comp);
  
  // Search component
  const search = svc.searchComponents(item3.id, { nama: 'RAM' });
  console.log('Search result count:', search.length);
  
  // Publish component
  const published = svc.publishComponent(1, comp.id, { harga: 200000 });
  console.log('Published:', published);
  
  // Get parts
  const parts = svc.getParts();
  console.log('Parts count:', parts.length);
  console.log('Part in list:', parts.find(p => p.id === comp.id));
  
  // Update component
  const updatedComp = svc.updateComponent(1, comp.id, { nama: 'RAM DDR4 16GB', harga: 250000 });
  console.log('Updated component:', updatedComp);
  
  // Delete component
  const deleted = svc.deleteComponent(2, comp.id);
  console.log('Deleted:', deleted);
}

console.log('\nAll tests completed');
db.close();
