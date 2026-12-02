import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { SinglyLinkedList } from '../src/structures/singly-linked-list.js';

describe('SinglyLinkedList', () => {
  describe('Kasus normal (multiple elements)', () => {
    test('insertAtHead menambah di depan', () => {
      const list = new SinglyLinkedList();
      list.insertAtHead(1).insertAtHead(2).insertAtHead(3);
      assert.deepEqual(list.toArray(), [3, 2, 1]);
      assert.equal(list.size(), 3);
    });

    test('insertAtTail menambah di belakang', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      assert.deepEqual(list.toArray(), [1, 2, 3]);
      assert.equal(list.size(), 3);
    });

    test('insertAt di tengah', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(3);
      list.insertAt(1, 2); // insert at index 1
      assert.deepEqual(list.toArray(), [1, 2, 3]);
    });

    test('insertAt di head (index 0)', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(2).insertAtTail(3);
      list.insertAt(0, 1);
      assert.deepEqual(list.toArray(), [1, 2, 3]);
    });

    test('insertAt di tail (index = size)', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(2);
      list.insertAt(2, 3);
      assert.deepEqual(list.toArray(), [1, 2, 3]);
    });

    test('deleteAt mengembalikan nilai yang dihapus', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      assert.equal(list.deleteAt(1), 2);
      assert.deepEqual(list.toArray(), [1, 3]);
      assert.equal(list.size(), 2);
    });

    test('deleteAt di head', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(2);
      assert.equal(list.deleteAt(0), 1);
      assert.deepEqual(list.toArray(), [2]);
    });

    test('deleteAt di tail', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(2);
      assert.equal(list.deleteAt(1), 2);
      assert.deepEqual(list.toArray(), [1]);
    });

    test('deleteWhere menghapus elemen yang cocok', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      assert.equal(list.deleteWhere(x => x === 2), true);
      assert.deepEqual(list.toArray(), [1, 3]);
    });

    test('search mengembalikan nilai pertama yang cocok', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      assert.equal(list.search(x => x > 1), 2);
      assert.equal(list.search(x => x > 10), null);
    });

    test('getAt mengembalikan nilai di index', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail('a').insertAtTail('b').insertAtTail('c');
      assert.equal(list.getAt(0), 'a');
      assert.equal(list.getAt(1), 'b');
      assert.equal(list.getAt(2), 'c');
      assert.equal(list.getAt(3), null);
      assert.equal(list.getAt(-1), null);
    });

    test('traverse memanggil fungsi untuk setiap elemen', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      const visited = [];
      list.traverse(x => visited.push(x * 2));
      assert.deepEqual(visited, [2, 4, 6]);
    });
  });

  describe('Struktur kosong', () => {
    test('isEmpty true pada list baru', () => {
      const list = new SinglyLinkedList();
      assert.equal(list.isEmpty(), true);
    });

    test('size pada list kosong adalah 0', () => {
      const list = new SinglyLinkedList();
      assert.equal(list.size(), 0);
    });

    test('toArray pada list kosong mengembalikan []', () => {
      const list = new SinglyLinkedList();
      assert.deepEqual(list.toArray(), []);
    });

    test('deleteAt pada list kosong mengembalikan null', () => {
      const list = new SinglyLinkedList();
      assert.equal(list.deleteAt(0), null);
    });

    test('deleteWhere pada list kosong mengembalikan false', () => {
      const list = new SinglyLinkedList();
      assert.equal(list.deleteWhere(x => x === 1), false);
    });

    test('search pada list kosong mengembalikan null', () => {
      const list = new SinglyLinkedList();
      assert.equal(list.search(x => x === 1), null);
    });

    test('getAt pada list kosong mengembalikan null', () => {
      const list = new SinglyLinkedList();
      assert.equal(list.getAt(0), null);
    });

    test('traverse pada list kosong tidak memanggil fungsi', () => {
      const list = new SinglyLinkedList();
      let called = false;
      list.traverse(() => { called = true; });
      assert.equal(called, false);
    });
  });

  describe('Satu elemen', () => {
    test('insertAtHead satu elemen', () => {
      const list = new SinglyLinkedList();
      list.insertAtHead('only');
      assert.equal(list.size(), 1);
      assert.deepEqual(list.toArray(), ['only']);
    });

    test('insertAtTail satu elemen', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail('only');
      assert.equal(list.size(), 1);
      assert.deepEqual(list.toArray(), ['only']);
    });

    test('deleteAt satu elemen mengosongkan list', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(42);
      assert.equal(list.deleteAt(0), 42);
      assert.equal(list.isEmpty(), true);
      assert.equal(list.size(), 0);
    });

    test('deleteWhere satu elemen', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(42);
      assert.equal(list.deleteWhere(x => x === 42), true);
      assert.equal(list.isEmpty(), true);
    });

    test('search satu elemen', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(42);
      assert.equal(list.search(x => x === 42), 42);
      assert.equal(list.search(x => x === 99), null);
    });

    test('getAt index 0 pada satu elemen', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail('only');
      assert.equal(list.getAt(0), 'only');
    });
  });

  describe('Elemen terakhir', () => {
    test('deleteAt elemen terakhir dari list 3 elemen', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      list.deleteAt(0); // remove 1
      list.deleteAt(0); // remove 2
      assert.equal(list.deleteAt(0), 3); // last element
      assert.equal(list.isEmpty(), true);
    });

    test('deleteWhere elemen terakhir', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(2);
      list.deleteWhere(x => x === 1);
      assert.equal(list.deleteWhere(x => x === 2), true); // last remaining
      assert.equal(list.isEmpty(), true);
    });
  });

  describe('Error handling', () => {
    test('insertAt index negatif melempar error', () => {
      const list = new SinglyLinkedList();
      assert.throws(() => list.insertAt(-1, 1), /Index out of bounds/);
    });

    test('insertAt index > size melempar error', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1);
      assert.throws(() => list.insertAt(5, 2), /Index out of bounds/);
    });
  });

  describe('clear', () => {
    test('clear mengosongkan list', () => {
      const list = new SinglyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      list.clear();
      assert.equal(list.isEmpty(), true);
      assert.equal(list.size(), 0);
    });
  });

  describe('Chaining', () => {
    test('insertAtHead mendukung chaining', () => {
      const list = new SinglyLinkedList();
      const result = list.insertAtHead(1).insertAtHead(2);
      assert.equal(result, list);
    });

    test('insertAtTail mendukung chaining', () => {
      const list = new SinglyLinkedList();
      const result = list.insertAtTail(1).insertAtTail(2);
      assert.equal(result, list);
    });
  });
});