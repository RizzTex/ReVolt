/**
 * Stack implementation using linked list (not Array).
 * LIFO: Last In, First Out.
 * All operations O(1).
 */
export class StackNode {
  constructor(value) {
    this.value = value;
    this.next = null;
  }
}

export class Stack {
  constructor() {
    this.top = null;
    this._size = 0;
  }

  /**
   * Push a value onto the stack. O(1).
   */
  push(value) {
    const node = new StackNode(value);
    node.next = this.top;
    this.top = node;
    this._size++;
    return this;
  }

  /**
   * Pop the top value from the stack. O(1).
   * Returns null if stack is empty.
   */
  pop() {
    if (this.isEmpty()) return null;
    const value = this.top.value;
    this.top = this.top.next;
    this._size--;
    return value;
  }

  /**
   * View the top value without removing it. O(1).
   * Returns null if stack is empty.
   */
  peek() {
    return this.top ? this.top.value : null;
  }

  /**
   * Check if stack is empty. O(1).
   */
  isEmpty() {
    return this.top === null;
  }

  /**
   * Get current size. O(1).
   */
  size() {
    return this._size;
  }

  /**
   * Convert to array (top first). O(n).
   * Array is only for output/display, not internal storage.
   */
  toArray() {
    const arr = [];
    let current = this.top;
    while (current) {
      arr.push(current.value);
      current = current.next;
    }
    return arr;
  }

  /**
   * Clear the stack. O(1).
   */
  clear() {
    this.top = null;
    this._size = 0;
  }
}