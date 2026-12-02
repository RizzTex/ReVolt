import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Tree, TreeNode } from '../src/structures/tree.js';

describe('Tree (n-ary)', () => {
  describe('Kasus normal (multiple nodes)', () => {
    test('insert root node', () => {
      const tree = new Tree();
      const root = new TreeNode('root', { name: 'Elektronik' });
      tree.insert(null, root);
      assert.equal(tree.root.id, 'root');
      assert.equal(tree.size(), 1);
    });

    test('insert children under root', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root', { name: 'Elektronik' }));
      tree.insert('root', new TreeNode('cat1', { name: 'Komputer' }));
      tree.insert('root', new TreeNode('cat2', { name: 'Ponsel' }));
      assert.equal(tree.size(), 3);
      assert.equal(tree.search('cat1').data.name, 'Komputer');
      assert.equal(tree.search('cat2').parent.id, 'root');
    });

    test('insert nested children (grandchildren)', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root', { name: 'Elektronik' }));
      tree.insert('root', new TreeNode('cat1', { name: 'Komputer' }));
      tree.insert('cat1', new TreeNode('sub1', { name: 'Laptop' }));
      tree.insert('cat1', new TreeNode('sub2', { name: 'Desktop' }));
      assert.equal(tree.size(), 4);
      assert.deepEqual(tree.search('sub1').parent.id, 'cat1');
      assert.deepEqual(tree.getPathTo('sub1'), ['root', 'cat1', 'sub1']);
    });

    test('search by id (O(1) via Map)', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('a'));
      tree.insert('root', new TreeNode('b'));
      assert.ok(tree.search('a'));
      assert.equal(tree.search('a').id, 'a');
      assert.equal(tree.search('nonexistent'), null);
    });

    test('search by predicate', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root', { name: 'A' }));
      tree.insert('root', new TreeNode('a', { name: 'B' }));
      tree.insert('root', new TreeNode('b', { name: 'C' }));
      const found = tree.search(n => n.data.name === 'B');
      assert.equal(found.id, 'a');
    });

    test('dfs traversal pre-order', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('a'));
      tree.insert('root', new TreeNode('b'));
      tree.insert('a', new TreeNode('a1'));
      tree.insert('a', new TreeNode('a2'));

      const visited = [];
      tree.dfs(node => visited.push(node.id));
      // Pre-order: root, a, a1, a2, b
      assert.deepEqual(visited, ['root', 'a', 'a1', 'a2', 'b']);
    });

    test('bfs traversal level-order', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('a'));
      tree.insert('root', new TreeNode('b'));
      tree.insert('a', new TreeNode('a1'));
      tree.insert('a', new TreeNode('a2'));

      const visited = [];
      tree.bfs(node => visited.push(node.id));
      // Level-order: root, a, b, a1, a2
      assert.deepEqual(visited, ['root', 'a', 'b', 'a1', 'a2']);
    });

    test('depth mengembalikan kedalaman maksimum', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('a'));
      tree.insert('a', new TreeNode('b'));
      tree.insert('b', new TreeNode('c'));
      assert.equal(tree.depth(), 4);

      // Sibling doesn't increase depth
      tree.insert('root', new TreeNode('x'));
      assert.equal(tree.depth(), 4);
    });

    test('getSubtree mengembalikan node dan semua keturunan', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('a'));
      tree.insert('root', new TreeNode('b'));
      tree.insert('a', new TreeNode('a1'));
      tree.insert('a', new TreeNode('a2'));
      tree.insert('b', new TreeNode('b1'));

      const subtree = tree.getSubtree('a');
      assert.equal(subtree.length, 3); // a, a1, a2
      assert.deepEqual(subtree.map(n => n.id).sort(), ['a', 'a1', 'a2'].sort());
    });

    test('getPathTo mengembalikan jalur dari root', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('a'));
      tree.insert('a', new TreeNode('b'));
      assert.deepEqual(tree.getPathTo('b'), ['root', 'a', 'b']);
      assert.deepEqual(tree.getPathTo('root'), ['root']);
      assert.equal(tree.getPathTo('nonexistent'), null);
    });

    test('toArray mengembalikan semua node', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('a'));
      tree.insert('root', new TreeNode('b'));
      assert.equal(tree.toArray().length, 3);
    });

    test('getAllIds mengembalikan semua id', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('a'));
      tree.insert('root', new TreeNode('b'));
      assert.deepEqual(tree.getAllIds().sort(), ['root', 'a', 'b'].sort());
    });
  });

  describe('Struktur kosong', () => {
    test('isEmpty true pada tree baru', () => {
      const tree = new Tree();
      assert.equal(tree.isEmpty(), true);
    });

    test('size pada tree kosong adalah 0', () => {
      const tree = new Tree();
      assert.equal(tree.size(), 0);
    });

    test('root pada tree kosong adalah null', () => {
      const tree = new Tree();
      assert.equal(tree.root, null);
    });

    test('search pada tree kosong mengembalikan null', () => {
      const tree = new Tree();
      assert.equal(tree.search('any'), null);
      assert.equal(tree.search(() => true), null);
    });

    test('dfs pada tree kosong tidak memanggil visit', () => {
      const tree = new Tree();
      let called = false;
      tree.dfs(() => { called = true; });
      assert.equal(called, false);
    });

    test('bfs pada tree kosong tidak memanggil visit', () => {
      const tree = new Tree();
      let called = false;
      tree.bfs(() => { called = true; });
      assert.equal(called, false);
    });

    test('depth pada tree kosong adalah 0', () => {
      const tree = new Tree();
      assert.equal(tree.depth(), 0);
    });

    test('getSubtree pada tree kosong mengembalikan []', () => {
      const tree = new Tree();
      assert.deepEqual(tree.getSubtree('any'), []);
    });

    test('getPathTo pada tree kosong mengembalikan null', () => {
      const tree = new Tree();
      assert.equal(tree.getPathTo('any'), null);
    });

    test('toArray pada tree kosong mengembalikan []', () => {
      const tree = new Tree();
      assert.deepEqual(tree.toArray(), []);
    });
  });

  describe('Satu node (root only)', () => {
    test('insert root saja', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('only'));
      assert.equal(tree.size(), 1);
      assert.equal(tree.root.id, 'only');
      assert.equal(tree.search('only').id, 'only');
    });

    test('dfs pada satu node', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('only'));
      const visited = [];
      tree.dfs(n => visited.push(n.id));
      assert.deepEqual(visited, ['only']);
    });

    test('bfs pada satu node', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('only'));
      const visited = [];
      tree.bfs(n => visited.push(n.id));
      assert.deepEqual(visited, ['only']);
    });

    test('depth pada satu node adalah 1', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('only'));
      assert.equal(tree.depth(), 1);
    });

    test('getSubtree root mengembalikan root', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('only'));
      const sub = tree.getSubtree('only');
      assert.equal(sub.length, 1);
      assert.equal(sub[0].id, 'only');
    });

    test('getPathTo root adalah [root]', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('only'));
      assert.deepEqual(tree.getPathTo('only'), ['only']);
    });
  });

  describe('Operasi delete', () => {
    test('delete leaf node', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('child'));
      assert.equal(tree.delete('child'), true);
      assert.equal(tree.size(), 1);
      assert.equal(tree.search('child'), null);
    });

    test('delete node dengan subtree (menghapus beserta keturunan)', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('a'));
      tree.insert('a', new TreeNode('a1'));
      tree.insert('a', new TreeNode('a2'));
      assert.equal(tree.delete('a'), true);
      assert.equal(tree.size(), 1); // only root remains
      assert.equal(tree.search('a'), null);
      assert.equal(tree.search('a1'), null);
      assert.equal(tree.search('a2'), null);
    });

    test('delete root menghapus seluruh tree', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('a'));
      assert.equal(tree.delete('root'), true);
      assert.equal(tree.isEmpty(), true);
      assert.equal(tree.size(), 0);
    });

    test('delete node yang tidak ada mengembalikan false', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      assert.equal(tree.delete('nonexistent'), false);
      assert.equal(tree.size(), 1);
    });
  });

  describe('Error handling', () => {
    test('insert duplicate id melempar error', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      assert.throws(() => tree.insert(null, new TreeNode('root')), /already exists/);
    });

    test('insert dengan parent yang tidak ada melempar error', () => {
      const tree = new Tree();
      assert.throws(() => tree.insert('nonexistent', new TreeNode('child')), /not found/);
    });

    test('insert root saat sudah ada root menggantikan root lama', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root1'));
      tree.insert('root1', new TreeNode('child'));
      tree.insert(null, new TreeNode('root2')); // replaces root1
      assert.equal(tree.root.id, 'root2');
      assert.equal(tree.size(), 1); // root1 and child removed
    });
  });

  describe('clear', () => {
    test('clear mengosongkan tree', () => {
      const tree = new Tree();
      tree.insert(null, new TreeNode('root'));
      tree.insert('root', new TreeNode('a'));
      tree.clear();
      assert.equal(tree.isEmpty(), true);
      assert.equal(tree.size(), 0);
    });
  });
});