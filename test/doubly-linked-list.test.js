import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { DoublyLinkedList } from '../src/structures/doubly-linked-list.js';

describe('DoublyLinkedList', () => {
  describe('Kasus normal (multiple elements)', () => {
    test('insertAtHead menambah di depan', () => {
      const list = new DoublyLinkedList();
      list.insertAtHead(1).insertAtHead(2).insertAtHead(3);
      assert.deepEqual(list.toArray(), [3, 2, 1]);
      assert.deepEqual(list.toArrayReverse(), [1, 2, 3]);
      assert.equal(list.size(), 3);
    });

    test('insertAtTail menambah di belakang', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      assert.deepEqual(list.toArray(), [1, 2, 3]);
      assert.deepEqual(list.toArrayReverse(), [3, 2, 1]);
      assert.equal(list.size(), 3);
    });

    test('insertAt di tengah', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(3);
      list.insertAt(1, 2);
      assert.deepEqual(list.toArray(), [1, 2, 3]);
    });

    test('insertAt di head (index 0)', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(2).insertAtTail(3);
      list.insertAt(0, 1);
      assert.deepEqual(list.toArray(), [1, 2, 3]);
    });

    test('insertAt di tail (index = size)', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2);
      list.insertAt(2, 3);
      assert.deepEqual(list.toArray(), [1, 2, 3]);
    });

    test('deleteAt mengembalikan nilai yang dihapus', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      assert.equal(list.deleteAt(1), 2);
      assert.deepEqual(list.toArray(), [1, 3]);
      assert.equal(list.size(), 2);
    });

    test('deleteAt di head', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2);
      assert.equal(list.deleteAt(0), 1);
      assert.deepEqual(list.toArray(), [2]);
    });

    test('deleteAt di tail', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2);
      assert.equal(list.deleteAt(1), 2);
      assert.deepEqual(list.toArray(), [1]);
    });

    test('deleteWhere menghapus elemen yang cocok', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      assert.equal(list.deleteWhere(x => x === 2), true);
      assert.deepEqual(list.toArray(), [1, 3]);
    });

    test('search forward mengembalikan nilai pertama yang cocok', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      assert.equal(list.search(x => x > 1), 2);
      assert.equal(list.search(x => x > 10), null);
    });

    test('searchBackward mengembalikan nilai pertama dari belakang yang cocok', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      assert.equal(list.searchBackward(x => x < 3), 2); // dari belakang: 3, 2, 1 -> 2 adalah < 3
      assert.equal(list.searchBackward(x => x > 10), null);
    });

    test('getAt mengembalikan nilai di index', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail('a').insertAtTail('b').insertAtTail('c');
      assert.equal(list.getAt(0), 'a');
      assert.equal(list.getAt(1), 'b');
      assert.equal(list.getAt(2), 'c');
      assert.equal(list.getAt(3), null);
      assert.equal(list.getAt(-1), null);
    });

    test('traverse forward memanggil fungsi untuk setiap elemen', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      const visited = [];
      list.traverse(x => visited.push(x * 2));
      assert.deepEqual(visited, [2, 4, 6]);
    });

    test('traverseBackward memanggil fungsi untuk setiap elemen dari belakang', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      const visited = [];
      list.traverseBackward(x => visited.push(x * 2));
      assert.deepEqual(visited, [6, 4, 2]);
    });
  });

  describe('Struktur kosong', () => {
    test('isEmpty true pada list baru', () => {
      const list = new DoublyLinkedList();
      assert.equal(list.isEmpty(), true);
    });

    test('size pada list kosong adalah 0', () => {
      const list = new DoublyLinkedList();
      assert.equal(list.size(), 0);
    });

    test('toArray pada list kosong mengembalikan []', () => {
      const list = new DoublyLinkedList();
      assert.deepEqual(list.toArray(), []);
    });

    test('toArrayReverse pada list kosong mengembalikan []', () => {
      const list = new DoublyLinkedList();
      assert.deepEqual(list.toArrayReverse(), []);
    });

    test('deleteAt pada list kosong mengembalikan null', () => {
      const list = new DoublyLinkedList();
      assert.equal(list.deleteAt(0), null);
    });

    test('deleteWhere pada list kosong mengembalikan false', () => {
      const list = new DoublyLinkedList();
      assert.equal(list.deleteWhere(x => x === 1), false);
    });

    test('search pada list kosong mengembalikan null', () => {
      const list = new DoublyLinkedList();
      assert.equal(list.search(x => x === 1), null);
    });

    test('searchBackward pada list kosong mengembalikan null', () => {
      const list = new DoublyLinkedList();
      assert.equal(list.searchBackward(x => x === 1), null);
    });

    test('getAt pada list kosong mengembalikan null', () => {
      const list = new DoublyLinkedList();
      assert.equal(list.getAt(0), null);
    });

    test('traverse pada list kosong tidak memanggil fungsi', () => {
      const list = new DoublyLinkedList();
      let called = false;
      list.traverse(() => { called = true; });
      assert.equal(called, false);
    });

    test('traverseBackward pada list kosong tidak memanggil fungsi', () => {
      const list = new DoublyLinkedList();
      let called = false;
      list.traverseBackward(() => { called = true; });
      assert.equal(called, false);
    });
  });

  describe('Satu elemen', () => {
    test('insertAtHead satu elemen', () => {
      const list = new DoublyLinkedList();
      list.insertAtHead('only');
      assert.equal(list.size(), 1);
      assert.deepEqual(list.toArray(), ['only']);
      assert.deepEqual(list.toArrayReverse(), ['only']);
    });

    test('insertAtTail satu elemen', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail('only');
      assert.equal(list.size(), 1);
      assert.deepEqual(list.toArray(), ['only']);
    });

    test('deleteAt satu elemen mengosongkan list', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(42);
      assert.equal(list.deleteAt(0), 42);
      assert.equal(list.isEmpty(), true);
      assert.equal(list.size(), 0);
    });

    test('deleteWhere satu elemen', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(42);
      assert.equal(list.deleteWhere(x => x === 42), true);
      assert.equal(list.isEmpty(), true);
    });

    test('search satu elemen', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(42);
      assert.equal(list.search(x => x === 42), 42);
      assert.equal(list.search(x => x === 99), null);
    });

    test('searchBackward satu elemen', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(42);
      assert.equal(list.searchBackward(x => x === 42), 42);
      assert.equal(list.searchBackward(x => x === 99), null);
    });

    test('getAt index 0 pada satu elemen', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail('only');
      assert.equal(list.getAt(0), 'only');
    });
  });

  describe('Elemen terakhir', () => {
    test('deleteAt elemen terakhir dari list 3 elemen', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      list.deleteAt(0);
      list.deleteAt(0);
      assert.equal(list.deleteAt(0), 3);
      assert.equal(list.isEmpty(), true);
    });

    test('deleteWhere elemen terakhir', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2);
      list.deleteWhere(x => x === 1);
      assert.equal(list.deleteWhere(x => x === 2), true);
      assert.equal(list.isEmpty(), true);
    });
  });

  describe('Error handling', () => {
    test('insertAt index negatif melempar error', () => {
      const list = new DoublyLinkedList();
      assert.throws(() => list.insertAt(-1, 1), /Index out of bounds/);
    });

    test('insertAt index > size melempar error', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1);
      assert.throws(() => list.insertAt(5, 2), /Index out of bounds/);
    });
  });

  describe('clear', () => {
    test('clear mengosongkan list', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      list.clear();
      assert.equal(list.isEmpty(), true);
      assert.equal(list.size(), 0);
    });
  });

  describe('Chaining', () => {
    test('insertAtHead mendukung chaining', () => {
      const list = new DoublyLinkedList();
      const result = list.insertAtHead(1).insertAtHead(2);
      assert.equal(result, list);
    });

    test('insertAtTail mendukung chaining', () => {
      const list = new DoublyLinkedList();
      const result = list.insertAtTail(1).insertAtTail(2);
      assert.equal(result, list);
    });
  });

  describe('Pointer integrity (prev/next consistency)', () => {
    test('setelah insertAtHead, head.prev adalah null', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2);
      list.insertAtHead(0);
      assert.equal(list.head.prev, null);
      assert.equal(list.head.next.value, 1);
      assert.equal(list.head.next.prev.value, 0);
    });

    test('setelah insertAtTail, tail.next adalah null', () => {
      const list = new DoublyLinkedList();
      list.insertAtHead(2).insertAtHead(1);
      list.insertAtTail(3);
      assert.equal(list.tail.next, null);
      assert.equal(list.tail.prev.value, 2);
      assert.equal(list.tail.prev.next.value, 3);
    });

    test('setelah deleteAt di tengah, pointer prev/next tetap konsisten', () => {
      const list = new DoublyLinkedList();
      list.insertAtTail(1).insertAtTail(2).insertAtTail(3);
      list.deleteAt(1); // remove 2
      assert.equal(list.head.value, 1);
      assert.equal(list.head.next.value, 3);
      assert.equal(list.head.next.prev.value, 1);
      assert.equal(list.tail.value, 3);
      assert.equal(list.tail.prev.value, 1);
    });
  });
});