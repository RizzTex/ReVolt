/**
 * Queue implementation using linked list with head and tail pointers.
 * FIFO: First In, First Out.
 * All operations O(1) except removeWhere which is O(n).
 */
export class QueueNode {
  constructor(value) {
    this.value = value;
    this.next = null;
  }
}

export class Queue {
  constructor() {
    this.head = null;
    this.tail = null;
    this._size = 0;
  }

  /**
   * Add value to the back of the queue. O(1).
   */
  enqueue(value) {
    const node = new QueueNode(value);
    if (this.isEmpty()) {
      this.head = this.tail = node;
    } else {
      this.tail.next = node;
      this.tail = node;
    }
    this._size++;
    return this;
  }

  /**
   * Remove and return value from front of queue. O(1).
   * Returns null if queue is empty.
   */
  dequeue() {
    if (this.isEmpty()) return null;
    const value = this.head.value;
    this.head = this.head.next;
    if (this.head === null) {
      this.tail = null;
    }
    this._size--;
    return value;
  }

  /**
   * View front value without removing. O(1).
   * Returns null if queue is empty.
   */
  front() {
    return this.head ? this.head.value : null;
  }

  /**
   * Check if queue is empty. O(1).
   */
  isEmpty() {
    return this.head === null;
  }

  /**
   * Get current size. O(1).
   */
  size() {
    return this._size;
  }

  /**
   * Convert to array (front first). O(n).
   * Array is only for output/display, not internal storage.
   */
  toArray() {
    const arr = [];
    let current = this.head;
    while (current) {
      arr.push(current.value);
      current = current.next;
    }
    return arr;
  }

  /**
   * Remove first element matching predicate. O(n).
   * Used for cancellation (undo/cancel).
   * Returns true if an element was removed, false otherwise.
   */
  removeWhere(fn) {
    if (this.isEmpty()) return false;

    // Check head
    if (fn(this.head.value)) {
      this.head = this.head.next;
      if (this.head === null) {
        this.tail = null;
      }
      this._size--;
      return true;
    }

    // Check rest
    let current = this.head;
    while (current.next) {
      if (fn(current.next.value)) {
        current.next = current.next.next;
        if (current.next === null) {
          this.tail = current;
        }
        this._size--;
        return true;
      }
      current = current.next;
    }
    return false;
  }

  /**
   * Clear the queue. O(1).
   */
  clear() {
    this.head = this.tail = null;
    this._size = 0;
  }
}