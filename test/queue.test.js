import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Queue } from '../src/structures/queue.js';

describe('Queue (linked list with head/tail)', () => {
  describe('Kasus normal (multiple elements)', () => {
    test('enqueue dan dequeue mengembalikan nilai FIFO', () => {
      const q = new Queue();
      q.enqueue(1).enqueue(2).enqueue(3);
      assert.equal(q.dequeue(), 1);
      assert.equal(q.dequeue(), 2);
      assert.equal(q.dequeue(), 3);
      assert.equal(q.dequeue(), null);
    });

    test('front mengembalikan elemen depan tanpa mengeluarkan', () => {
      const q = new Queue();
      q.enqueue('a').enqueue('b');
      assert.equal(q.front(), 'a');
      assert.equal(q.size(), 2);
      assert.equal(q.dequeue(), 'a');
      assert.equal(q.front(), 'b');
    });

    test('size bertambah dan berkurang dengan benar', () => {
      const q = new Queue();
      assert.equal(q.size(), 0);
      q.enqueue(1);
      assert.equal(q.size(), 1);
      q.enqueue(2);
      assert.equal(q.size(), 2);
      q.dequeue();
      assert.equal(q.size(), 1);
      q.dequeue();
      assert.equal(q.size(), 0);
    });

    test('toArray mengembalikan elemen dari front ke back', () => {
      const q = new Queue();
      q.enqueue(1).enqueue(2).enqueue(3);
      assert.deepEqual(q.toArray(), [1, 2, 3]);
    });
  });

  describe('Struktur kosong', () => {
    test('isEmpty true pada queue baru', () => {
      const q = new Queue();
      assert.equal(q.isEmpty(), true);
    });

    test('dequeue pada queue kosong mengembalikan null', () => {
      const q = new Queue();
      assert.equal(q.dequeue(), null);
    });

    test('front pada queue kosong mengembalikan null', () => {
      const q = new Queue();
      assert.equal(q.front(), null);
    });

    test('size pada queue kosong adalah 0', () => {
      const q = new Queue();
      assert.equal(q.size(), 0);
    });

    test('toArray pada queue kosong mengembalikan []', () => {
      const q = new Queue();
      assert.deepEqual(q.toArray(), []);
    });
  });

  describe('Satu elemen', () => {
    test('enqueue satu elemen lalu dequeue mengembalikan elemen itu', () => {
      const q = new Queue();
      q.enqueue('single');
      assert.equal(q.size(), 1);
      assert.equal(q.dequeue(), 'single');
      assert.equal(q.size(), 0);
      assert.equal(q.isEmpty(), true);
    });

    test('front pada satu elemen mengembalikan elemen itu', () => {
      const q = new Queue();
      q.enqueue(42);
      assert.equal(q.front(), 42);
      assert.equal(q.size(), 1);
    });

    test('toArray pada satu elemen mengembalikan array panjang 1', () => {
      const q = new Queue();
      q.enqueue('only');
      assert.deepEqual(q.toArray(), ['only']);
    });
  });

  describe('Elemen terakhir', () => {
    test('dequeue sampai elemen terakhir lalu queue kosong', () => {
      const q = new Queue();
      q.enqueue(1).enqueue(2).enqueue(3);
      q.dequeue(); // 1
      q.dequeue(); // 2
      assert.equal(q.dequeue(), 3); // last element
      assert.equal(q.isEmpty(), true);
      assert.equal(q.dequeue(), null); // already empty
    });

    test('front pada elemen terakhir', () => {
      const q = new Queue();
      q.enqueue(1).enqueue(2);
      q.dequeue(); // remove 1
      assert.equal(q.front(), 2); // last remaining
      assert.equal(q.size(), 1);
    });
  });

  describe('Chaining enqueue', () => {
    test('enqueue mendukung chaining', () => {
      const q = new Queue();
      const result = q.enqueue(1).enqueue(2).enqueue(3);
      assert.equal(result, q); // returns this
      assert.equal(q.size(), 3);
    });
  });

  describe('removeWhere', () => {
    test('removeWhere menghapus elemen yang cocok di tengah', () => {
      const q = new Queue();
      q.enqueue(1).enqueue(2).enqueue(3).enqueue(4);
      const removed = q.removeWhere(x => x === 3);
      assert.equal(removed, true);
      assert.deepEqual(q.toArray(), [1, 2, 4]);
      assert.equal(q.size(), 3);
    });

    test('removeWhere menghapus elemen di head', () => {
      const q = new Queue();
      q.enqueue(1).enqueue(2);
      const removed = q.removeWhere(x => x === 1);
      assert.equal(removed, true);
      assert.deepEqual(q.toArray(), [2]);
      assert.equal(q.front(), 2);
    });

    test('removeWhere menghapus elemen di tail', () => {
      const q = new Queue();
      q.enqueue(1).enqueue(2);
      const removed = q.removeWhere(x => x === 2);
      assert.equal(removed, true);
      assert.deepEqual(q.toArray(), [1]);
      assert.equal(q.front(), 1);
    });

    test('removeWhere mengembalikan false jika tidak ditemukan', () => {
      const q = new Queue();
      q.enqueue(1).enqueue(2);
      const removed = q.removeWhere(x => x === 99);
      assert.equal(removed, false);
      assert.deepEqual(q.toArray(), [1, 2]);
    });

    test('removeWhere pada queue kosong mengembalikan false', () => {
      const q = new Queue();
      const removed = q.removeWhere(x => x === 1);
      assert.equal(removed, false);
    });

    test('removeWhere hanya menghapus pertama yang cocok', () => {
      const q = new Queue();
      q.enqueue(1).enqueue(2).enqueue(1).enqueue(3);
      q.removeWhere(x => x === 1);
      assert.deepEqual(q.toArray(), [2, 1, 3]); // only first 1 removed
    });
  });

  describe('clear', () => {
    test('clear mengosongkan queue', () => {
      const q = new Queue();
      q.enqueue(1).enqueue(2).enqueue(3);
      q.clear();
      assert.equal(q.isEmpty(), true);
      assert.equal(q.size(), 0);
      assert.equal(q.dequeue(), null);
    });
  });
});