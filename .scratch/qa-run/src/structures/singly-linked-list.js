/**
 * Singly Linked List implementation.
 * Used for: driver route waypoints (FR-13), disassembled components list (FR-35).
 * No Array/Map/Set as internal storage.
 */
export class SLLNode {
  constructor(value) {
    this.value = value;
    this.next = null;
  }
}

export class SinglyLinkedList {
  constructor() {
    this.head = null;
    this._size = 0;
  }

  /**
   * Insert at head. O(1).
   */
  insertAtHead(value) {
    const node = new SLLNode(value);
    node.next = this.head;
    this.head = node;
    this._size++;
    return this;
  }

  /**
   * Insert at tail. O(n) - must traverse.
   */
  insertAtTail(value) {
    const node = new SLLNode(value);
    if (this.head === null) {
      this.head = node;
    } else {
      let current = this.head;
      while (current.next) {
        current = current.next;
      }
      current.next = node;
    }
    this._size++;
    return this;
  }

  /**
   * Insert at specific index. O(n).
   * Index 0 = head. Index = size = append at tail.
   * Throws if index < 0 or index > size.
   */
  insertAt(index, value) {
    if (index < 0 || index > this._size) {
      throw new Error(`Index out of bounds: ${index}, size: ${this._size}`);
    }
    if (index === 0) return this.insertAtHead(value);
    if (index === this._size) return this.insertAtTail(value);

    const node = new SLLNode(value);
    let current = this.head;
    for (let i = 0; i < index - 1; i++) {
      current = current.next;
    }
    node.next = current.next;
    current.next = node;
    this._size++;
    return this;
  }

  /**
   * Delete at specific index. O(n).
   * Returns deleted value, or null if index invalid.
   */
  deleteAt(index) {
    if (index < 0 || index >= this._size || this.head === null) {
      return null;
    }
    if (index === 0) {
      const value = this.head.value;
      this.head = this.head.next;
      this._size--;
      return value;
    }
    let current = this.head;
    for (let i = 0; i < index - 1; i++) {
      current = current.next;
    }
    const value = current.next.value;
    current.next = current.next.next;
    this._size--;
    return value;
  }

  /**
   * Delete first node matching predicate. O(n).
   * Returns true if deleted, false if not found.
   */
  deleteWhere(fn) {
    if (this.head === null) return false;

    if (fn(this.head.value)) {
      this.head = this.head.next;
      this._size--;
      return true;
    }

    let current = this.head;
    while (current.next) {
      if (fn(current.next.value)) {
        current.next = current.next.next;
        this._size--;
        return true;
      }
      current = current.next;
    }
    return false;
  }

  /**
   * Search for first node matching predicate. O(n).
   * Returns value if found, null otherwise.
   */
  search(fn) {
    let current = this.head;
    while (current) {
      if (fn(current.value)) return current.value;
      current = current.next;
    }
    return null;
  }

  /**
   * Get value at index. O(n).
   * Returns null if index invalid.
   */
  getAt(index) {
    if (index < 0 || index >= this._size) return null;
    let current = this.head;
    for (let i = 0; i < index; i++) {
      current = current.next;
    }
    return current.value;
  }

  /**
   * Traverse and apply function to each value. O(n).
   * Returns array of values if no function provided, for convenience.
   */
  traverse(fn) {
    if (this.head === null) return [];
    const arr = [];
    let current = this.head;
    while (current) {
      if (fn) {
        fn(current.value);
      }
      arr.push(current.value);
      current = current.next;
    }
    return arr;
  }

  /**
   * Get current size. O(1).
   */
  size() {
    return this._size;
  }

  /**
   * Check if empty. O(1).
   */
  isEmpty() {
    return this.head === null;
  }

  /**
   * Convert to array (head first). O(n).
   * Array only for output, not internal storage.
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
   * Clear the list. O(1).
   */
  clear() {
    this.head = null;
    this._size = 0;
  }
}