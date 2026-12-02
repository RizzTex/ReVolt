import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Stack } from '../src/structures/stack.js';

describe('Stack (linked list based)', () => {
  describe('Kasus normal (multiple elements)', () => {
    test('push dan pop mengembalikan nilai LIFO', () => {
      const s = new Stack();
      s.push(1).push(2).push(3);
      assert.equal(s.pop(), 3);
      assert.equal(s.pop(), 2);
      assert.equal(s.pop(), 1);
      assert.equal(s.pop(), null);
    });

    test('peek mengembalikan top tanpa mengeluarkan', () => {
      const s = new Stack();
      s.push('a').push('b');
      assert.equal(s.peek(), 'b');
      assert.equal(s.size(), 2);
      assert.equal(s.pop(), 'b');
      assert.equal(s.peek(), 'a');
    });

    test('size bertambah dan berkurang dengan benar', () => {
      const s = new Stack();
      assert.equal(s.size(), 0);
      s.push(1);
      assert.equal(s.size(), 1);
      s.push(2);
      assert.equal(s.size(), 2);
      s.pop();
      assert.equal(s.size(), 1);
      s.pop();
      assert.equal(s.size(), 0);
    });

    test('toArray mengembalikan elemen dari top ke bottom', () => {
      const s = new Stack();
      s.push(1).push(2).push(3);
      assert.deepEqual(s.toArray(), [3, 2, 1]);
    });
  });

  describe('Struktur kosong', () => {
    test('isEmpty true pada stack baru', () => {
      const s = new Stack();
      assert.equal(s.isEmpty(), true);
    });

    test('pop pada stack kosong mengembalikan null', () => {
      const s = new Stack();
      assert.equal(s.pop(), null);
    });

    test('peek pada stack kosong mengembalikan null', () => {
      const s = new Stack();
      assert.equal(s.peek(), null);
    });

    test('size pada stack kosong adalah 0', () => {
      const s = new Stack();
      assert.equal(s.size(), 0);
    });

    test('toArray pada stack kosong mengembalikan []', () => {
      const s = new Stack();
      assert.deepEqual(s.toArray(), []);
    });
  });

  describe('Satu elemen', () => {
    test('push satu elemen lalu pop mengembalikan elemen itu', () => {
      const s = new Stack();
      s.push('single');
      assert.equal(s.size(), 1);
      assert.equal(s.pop(), 'single');
      assert.equal(s.size(), 0);
      assert.equal(s.isEmpty(), true);
    });

    test('peek pada satu elemen mengembalikan elemen itu', () => {
      const s = new Stack();
      s.push(42);
      assert.equal(s.peek(), 42);
      assert.equal(s.size(), 1);
    });

    test('toArray pada satu elemen mengembalikan array panjang 1', () => {
      const s = new Stack();
      s.push('only');
      assert.deepEqual(s.toArray(), ['only']);
    });
  });

  describe('Elemen terakhir', () => {
    test('pop sampai elemen terakhir lalu stack kosong', () => {
      const s = new Stack();
      s.push(1).push(2).push(3);
      s.pop(); // 3
      s.pop(); // 2
      assert.equal(s.pop(), 1); // last element
      assert.equal(s.isEmpty(), true);
      assert.equal(s.pop(), null); // already empty
    });

    test('peek pada elemen terakhir', () => {
      const s = new Stack();
      s.push(1).push(2);
      s.pop(); // remove 2
      assert.equal(s.peek(), 1); // last remaining
      assert.equal(s.size(), 1);
    });
  });

  describe('Chaining push', () => {
    test('push mendukung chaining', () => {
      const s = new Stack();
      const result = s.push(1).push(2).push(3);
      assert.equal(result, s); // returns this
      assert.equal(s.size(), 3);
    });
  });

  describe('clear', () => {
    test('clear mengosongkan stack', () => {
      const s = new Stack();
      s.push(1).push(2).push(3);
      s.clear();
      assert.equal(s.isEmpty(), true);
      assert.equal(s.size(), 0);
      assert.equal(s.pop(), null);
    });
  });
});