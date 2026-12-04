import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  totalBerat,
  totalCO2,
  hitungBarangPerKategori,
  cariKategori,
  adaB3,
  adaB3Leluhur,
  getAllDescendantIds,
  getPathToNode
} from '../src/structures/recursion.js';

// Helper to create tree nodes matching TreeNode structure
function createNode(id, data = {}, children = []) {
  return { id, data, children };
}

describe('Recursion functions', () => {
  // Build a sample category tree for testing
  // Elektronik
  // ├─ Komputer
  // │  ├─ Laptop (berat: 2, co2: 10)
  // │  └─ Desktop (berat: 5, co2: 20)
  // ├─ Ponsel
  // │  └─ Smartphone (berat: 0.2, co2: 5)
  // └─ Aksesori
  //    └─ Baterai & Power Bank (B3) (berat: 0.1, co2: 2)

  const laptop = createNode('laptop', { name: 'Laptop', berat: 2, co2: 10 });
  const desktop = createNode('desktop', { name: 'Desktop', berat: 5, co2: 20 });
  const komputer = createNode('komputer', { name: 'Komputer' }, [laptop, desktop]);

  const smartphone = createNode('smartphone', { name: 'Smartphone', berat: 0.2, co2: 5 });
  const ponsel = createNode('ponsel', { name: 'Ponsel' }, [smartphone]);

  const baterai = createNode('baterai-power-bank', { name: 'Baterai & Power Bank', berat: 0.1, co2: 2 });
  const aksesori = createNode('aksesori', { name: 'Aksesori' }, [baterai]);

  const root = createNode('elektronik', { name: 'Elektronik' }, [komputer, ponsel, aksesori]);

  const items = [
    { id: 'item1', category_id: 'laptop' },
    { id: 'item2', category_id: 'laptop' },
    { id: 'item3', category_id: 'desktop' },
    { id: 'item4', category_id: 'smartphone' },
    { id: 'item5', category_id: 'baterai-power-bank' },
  ];

  describe('totalBerat', () => {
    test('Kasus normal: menghitung total berat subtree', () => {
      // komputer: laptop(2) + desktop(5) = 7
      assert.equal(totalBerat(komputer), 7);
      // root: 7 + 0.2 + 0.1 = 7.3
      assert.equal(totalBerat(root), 7.3);
    });

    test('Custom getWeight function', () => {
      const node = createNode('test', { weight: 100 });
      assert.equal(totalBerat(node, n => n.data.weight), 100);
    });

    test('Struktur kosong (null node)', () => {
      assert.equal(totalBerat(null), 0);
    });

    test('Satu elemen tanpa children', () => {
      const node = createNode('single', { berat: 42 });
      assert.equal(totalBerat(node), 42);
    });

    test('Node dengan data berat undefined (default 0)', () => {
      const node = createNode('no-weight', { name: 'No Weight' });
      assert.equal(totalBerat(node), 0);
    });
  });

  describe('totalCO2', () => {
    test('Kasus normal: menghitung total CO2 subtree', () => {
      // komputer: laptop(10) + desktop(20) = 30
      assert.equal(totalCO2(komputer), 30);
      // root: 30 + 5 + 2 = 37
      assert.equal(totalCO2(root), 37);
    });

    test('Custom getCO2 function', () => {
      const node = createNode('test', { emission: 50 });
      assert.equal(totalCO2(node, n => n.data.emission), 50);
    });

    test('Struktur kosong (null node)', () => {
      assert.equal(totalCO2(null), 0);
    });

    test('Satu elemen tanpa children', () => {
      const node = createNode('single', { co2: 15 });
      assert.equal(totalCO2(node), 15);
    });
  });

  describe('hitungBarangPerKategori', () => {
    test('Kasus normal: menghitung item di kategori dan subkategori', () => {
      // komputer: 2 laptop + 1 desktop = 3
      assert.equal(hitungBarangPerKategori(komputer, items), 3);
      // ponsel: 1 smartphone = 1
      assert.equal(hitungBarangPerKategori(ponsel, items), 1);
      // aksesori: 1 baterai = 1
      assert.equal(hitungBarangPerKategori(aksesori, items), 1);
      // root: all 5
      assert.equal(hitungBarangPerKategori(root, items), 5);
    });

    test('Kategori tanpa item', () => {
      const emptyCat = createNode('empty', { name: 'Empty' });
      assert.equal(hitungBarangPerKategori(emptyCat, items), 0);
    });

    test('Items array kosong', () => {
      assert.equal(hitungBarangPerKategori(root, []), 0);
    });

    test('Items null/undefined', () => {
      assert.equal(hitungBarangPerKategori(root, null), 0);
      assert.equal(hitungBarangPerKategori(root, undefined), 0);
    });

    test('Struktur kosong (null node)', () => {
      assert.equal(hitungBarangPerKategori(null, items), 0);
    });

    test('Satu elemen', () => {
      const node = createNode('single', {});
      const testItems = [{ category_id: 'single' }, { category_id: 'other' }];
      assert.equal(hitungBarangPerKategori(node, testItems), 1);
    });
  });

  describe('cariKategori', () => {
    test('Kasus normal: menemukan node di subtree', () => {
      const found = cariKategori(root, 'laptop');
      assert.ok(found);
      assert.equal(found.id, 'laptop');
      assert.equal(found.data.name, 'Laptop');
    });

    test('Menemukan root node', () => {
      const found = cariKategori(root, 'elektronik');
      assert.equal(found.id, 'elektronik');
    });

    test('Tidak ditemukan mengembalikan null', () => {
      const found = cariKategori(root, 'nonexistent');
      assert.equal(found, null);
    });

    test('Struktur kosong (null node)', () => {
      assert.equal(cariKategori(null, 'any'), null);
    });

    test('Satu elemen - ditemukan', () => {
      const node = createNode('only', {});
      assert.equal(cariKategori(node, 'only').id, 'only');
    });

    test('Satu elemen - tidak ditemukan', () => {
      const node = createNode('only', {});
      assert.equal(cariKategori(node, 'other'), null);
    });
  });

  describe('adaB3', () => {
    test('Kasus normal: kategori B3 di subtree', () => {
      // aksesori memiliki child B3
      assert.equal(adaB3(aksesori), true);
      // root memiliki descendant B3
      assert.equal(adaB3(root), true);
    });

    test('Kategori B3 itu sendiri', () => {
      assert.equal(adaB3(baterai), true);
    });

    test('Kategori non-B3 tanpa descendant B3', () => {
      assert.equal(adaB3(komputer), false);
      assert.equal(adaB3(ponsel), false);
    });

    test('Custom B3 category IDs', () => {
      const customB3 = new Set(['custom-b3']);
      const node = createNode('custom-b3', {});
      assert.equal(adaB3(node, customB3), true);
      assert.equal(adaB3(node, new Set(['other'])), false);
    });

    test('Deteksi by name (fallback)', () => {
      const node1 = createNode('x', { name: 'Baterai Lithium' });
      const node2 = createNode('y', { name: 'TV Tabung CRT' });
      const node3 = createNode('z', { name: 'Regular Item' });
      assert.equal(adaB3(node1), true);
      assert.equal(adaB3(node2), true);
      assert.equal(adaB3(node3), false);
    });

    test('Struktur kosong (null node)', () => {
      assert.equal(adaB3(null), false);
    });

    test('Satu elemen B3', () => {
      assert.equal(adaB3(baterai), true);
    });

    test('Satu elemen non-B3', () => {
      assert.equal(adaB3(laptop), false);
    });

    test('adaB3Leluhur: kategori turunan B3 ikut terdeteksi', () => {
      const b3 = createNode('baterai-power-bank', { name: 'Baterai & Power Bank', is_b3: 1 });
      const aksesoris = createNode('aksesori', { name: 'Aksesori' }, [b3]);
      b3.parent = aksesoris;
      const anak = createNode('aki', { name: 'Aki Motor' }, []);
      anak.parent = b3;
      const laptopChild = createNode('laptop', { name: 'Laptop' }, []);
      laptopChild.parent = komputer;
      assert.equal(adaB3Leluhur(anak), true, 'turunan B3 = B3');
      assert.equal(adaB3Leluhur(laptopChild), false, 'bukan turunan B3');
      assert.equal(adaB3Leluhur(null), false);
    });
  });

  describe('getAllDescendantIds', () => {
    test('Kasus normal: mengembalikan semua ID descendant termasuk self', () => {
      const ids = getAllDescendantIds(komputer);
      assert.deepEqual(ids.sort(), ['komputer', 'laptop', 'desktop'].sort());
    });

    test('Root mengembalikan semua ID di tree', () => {
      const ids = getAllDescendantIds(root);
      const expected = ['elektronik', 'komputer', 'laptop', 'desktop', 'ponsel', 'smartphone', 'aksesori', 'baterai-power-bank'];
      assert.deepEqual(ids.sort(), expected.sort());
    });

    test('Leaf node mengembalikan hanya dirinya', () => {
      const ids = getAllDescendantIds(laptop);
      assert.deepEqual(ids, ['laptop']);
    });

    test('Struktur kosong (null node)', () => {
      assert.deepEqual(getAllDescendantIds(null), []);
    });
  });

  describe('getPathToNode', () => {
    test('Kasus normal: jalur dari root ke target', () => {
      const path = getPathToNode(root, 'laptop');
      assert.ok(path);
      assert.equal(path.length, 3);
      assert.equal(path[0].id, 'elektronik');
      assert.equal(path[1].id, 'komputer');
      assert.equal(path[2].id, 'laptop');
    });

    test('Target adalah root', () => {
      const path = getPathToNode(root, 'elektronik');
      assert.deepEqual(path.map(n => n.id), ['elektronik']);
    });

    test('Target tidak ditemukan mengembalikan null', () => {
      const path = getPathToNode(root, 'nonexistent');
      assert.equal(path, null);
    });

    test('Struktur kosong (null node)', () => {
      assert.equal(getPathToNode(null, 'any'), null);
    });

    test('Satu elemen - target ditemukan', () => {
      const node = createNode('only', {});
      const path = getPathToNode(node, 'only');
      assert.deepEqual(path.map(n => n.id), ['only']);
    });

    test('Satu elemen - target tidak ditemukan', () => {
      const node = createNode('only', {});
      assert.equal(getPathToNode(node, 'other'), null);
    });
  });
});