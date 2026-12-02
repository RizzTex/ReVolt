/**
 * Doubly Linked List implementation.
 * Used for: item history/timeline (FR-07).
 * Supports forward and backward traversal.
 */
export class DLLNode {
  constructor(value) {
    this.value = value;
    this.prev = null;
    this.next = null;
  }
}

export class DoublyLinkedList {
  constructor() {
    this.head = null;
    this.tail = null;
    this._size = 0;
  }

  /**
   * Insert at head. O(1).
   */
  insertAtHead(value) {
    const node = new DLLNode(value);
    if (this.head === null) {
      this.head = this.tail = node;
    } else {
      node.next = this.head;
      this.head.prev = node;
      this.head = node;
    }
    this._size++;
    return this;
  }

  /**
   * Insert at tail. O(1).
   */
  insertAtTail(value) {
    const node = new DLLNode(value);
    if (this.tail === null) {
      this.head = this.tail = node;
    } else {
      node.prev = this.tail;
      this.tail.next = node;
      this.tail = node;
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

    const node = new DLLNode(value);
    let current = this.head;
    for (let i = 0; i < index; i++) {
      current = current.next;
    }
    // current is the node at index (will be shifted right)
    node.prev = current.prev;
    node.next = current;
    current.prev.next = node;
    current.prev = node;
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
    let node;
    if (index === 0) {
      node = this.head;
      this.head = this.head.next;
      if (this.head) this.head.prev = null;
      else this.tail = null;
    } else if (index === this._size - 1) {
      node = this.tail;
      this.tail = this.tail.prev;
      this.tail.next = null;
    } else {
      let current = this.head;
      for (let i = 0; i < index; i++) {
        current = current.next;
      }
      node = current;
      current.prev.next = current.next;
      current.next.prev = current.prev;
    }
    this._size--;
    return node.value;
  }

  /**
   * Delete first node matching predicate. O(n).
   * Returns true if deleted, false if not found.
   */
  deleteWhere(fn) {
    let current = this.head;
    while (current) {
      if (fn(current.value)) {
        if (current === this.head) {
          this.head = this.head.next;
          if (this.head) this.head.prev = null;
          else this.tail = null;
        } else if (current === this.tail) {
          this.tail = this.tail.prev;
          this.tail.next = null;
        } else {
          current.prev.next = current.next;
          current.next.prev = current.prev;
        }
        this._size--;
        return true;
      }
      current = current.next;
    }
    return false;
  }

  /**
   * Search for first node matching predicate (forward). O(n).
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
   * Search backward from tail. O(n).
   * Returns value if found, null otherwise.
   */
  searchBackward(fn) {
    let current = this.tail;
    while (current) {
      if (fn(current.value)) return current.value;
      current = current.prev;
    }
    return null;
  }

  /**
   * Get value at index. O(n).
   * Returns null if index invalid.
   */
  getAt(index) {
    if (index < 0 || index >= this._size) return null;
    // Optimize: start from closer end
    let current;
    if (index < this._size / 2) {
      current = this.head;
      for (let i = 0; i < index; i++) current = current.next;
    } else {
      current = this.tail;
      for (let i = this._size - 1; i > index; i--) current = current.prev;
    }
    return current.value;
  }

  /**
   * Traverse forward and apply function. O(n).
   */
  traverse(fn) {
    let current = this.head;
    while (current) {
      fn(current.value);
      current = current.next;
    }
  }

  /**
   * Traverse backward and apply function. O(n).
   */
  traverseBackward(fn) {
    let current = this.tail;
    while (current) {
      fn(current.value);
      current = current.prev;
    }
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
   * Convert to array (tail first). O(n).
   */
  toArrayReverse() {
    const arr = [];
    let current = this.tail;
    while (current) {
      arr.push(current.value);
      current = current.prev;
    }
    return arr;
  }

  /**
   * Clear the list. O(1).
   */
  clear() {
    this.head = this.tail = null;
    this._size = 0;
  }
}