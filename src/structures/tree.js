/**
 * N-ary Tree implementation using custom linked list for children.
 * No Array/Map/Set as internal storage.
 * Children disimpan sebagai singly linked list lewat pointer firstChild/nextSibling.
 * TreeNode.addChild/removeChild dipertahankan untuk kompatibilitas.
 * node.children tetap ada sebagai GETTER read-only yang membangun array KELUARAN
 * dari linked list (dipakai recursion.js, impact.js, lab.js).
 */
import { Stack } from './stack.js';
import { Queue } from './queue.js';

export class TreeNode {
  constructor(id, data = {}) {
    this.id = id;
    this.data = data; // additional metadata (name, type, etc.)
    this.parent = null;
    this.firstChild = null;
    this.nextSibling = null;
    this._size = 1; // jumlah node di subtree ini, termasuk diri sendiri
  }

  /**
   * Add child node. O(k) where k = number of children: sisip di tail
   * untuk mempertahankan urutan insertion (DFS/BFS deterministik).
   */
  addChild(childNode) {
    if (!childNode) return null;
    childNode.parent = this;
    childNode.nextSibling = null;
    if (!this.firstChild) {
      this.firstChild = childNode;
    } else {
      let current = this.firstChild;
      while (current.nextSibling) current = current.nextSibling;
      current.nextSibling = childNode;
    }
    this._updateSize(childNode._size);
    return childNode;
  }

  /**
   * Remove child node. O(k) where k = number of children.
   */
  removeChild(childNode) {
    if (!childNode || childNode.parent !== this) return false;

    let prev = null;
    let current = this.firstChild;
    while (current) {
      if (current === childNode) {
        if (prev) {
          prev.nextSibling = current.nextSibling;
        } else {
          this.firstChild = current.nextSibling;
        }
        current.parent = null;
        current.nextSibling = null;
        this._updateSize(-childNode._size);
        return true;
      }
      prev = current;
      current = current.nextSibling;
    }
    return false;
  }

  _updateSize(delta) {
    this._size += delta;
    if (this.parent) {
      this.parent._updateSize(delta);
    }
  }

  /**
   * Children sebagai array (getter read-only, array hanya untuk keluaran).
   * Kode lama yang mengiterasi node.children tetap jalan.
   */
  get children() {
    const arr = [];
    let current = this.firstChild;
    while (current) {
      arr.push(current);
      current = current.nextSibling;
    }
    return arr;
  }
}

export class Tree {
  constructor() {
    this.root = null;
  }

  /**
   * Cari node by id lewat traversal DFS memakai Stack proyek. O(n).
   * @returns {TreeNode|null}
   */
  _findNode(id) {
    if (!this.root) return null;
    const stack = new Stack();
    stack.push(this.root);
    while (!stack.isEmpty()) {
      const node = stack.pop();
      if (node.id === id) return node;
      let child = node.firstChild;
      while (child) {
        stack.push(child);
        child = child.nextSibling;
      }
    }
    return null;
  }

  /**
   * Insert node under parent. O(n) karena pencarian parent via traversal.
   * If parentId is null/undefined, becomes root (replaces existing root).
   * Throws if parentId not found.
   */
  insert(parentId, node) {
    if (this._findNode(node.id)) {
      throw new Error(`Node with id ${node.id} already exists`);
    }

    if (parentId === null || parentId === undefined) {
      // Root baru menggantikan seluruh tree lama.
      this.root = node;
      node.parent = null;
    } else {
      const parent = this._findNode(parentId);
      if (!parent) {
        throw new Error(`Parent node with id ${parentId} not found`);
      }
      parent.addChild(node);
    }
    return node;
  }

  /**
   * Delete node by id (removes subtree). O(n) pencarian + O(k) unlink.
   * Returns true if deleted, false if not found.
   */
  delete(id) {
    const node = this._findNode(id);
    if (!node) return false;

    if (node === this.root) {
      this.root = null;
      return true;
    }

    if (node.parent) {
      node.parent.removeChild(node);
    }
    return true;
  }

  /**
   * Search node by id or predicate.
   * O(n) untuk id (traversal DFS), O(n) untuk predicate.
   */
  search(idOrFn) {
    if (typeof idOrFn === 'function') {
      if (!this.root) return null;
      const stack = new Stack();
      stack.push(this.root);
      while (!stack.isEmpty()) {
        const node = stack.pop();
        if (idOrFn(node)) return node;
        let child = node.firstChild;
        while (child) {
          stack.push(child);
          child = child.nextSibling;
        }
      }
      return null;
    }
    return this._findNode(idOrFn);
  }

  /**
   * Depth-first search traversal using project Stack. O(n).
   * visit(node) called for each node in pre-order.
   */
  dfs(visit) {
    if (!this.root) return;
    const stack = new Stack();
    stack.push(this.root);
    while (!stack.isEmpty()) {
      const node = stack.pop();
      visit(node);
      // Push children in reverse order for correct left-to-right traversal
      const children = [];
      let child = node.firstChild;
      while (child) {
        children.push(child);
        child = child.nextSibling;
      }
      for (let i = children.length - 1; i >= 0; i--) {
        stack.push(children[i]);
      }
    }
  }

  /**
   * Breadth-first search traversal using project Queue. O(n).
   * visit(node) called for each node level by level.
   */
  bfs(visit) {
    if (!this.root) return;
    const queue = new Queue();
    queue.enqueue(this.root);
    while (!queue.isEmpty()) {
      const node = queue.dequeue();
      visit(node);
      let child = node.firstChild;
      while (child) {
        queue.enqueue(child);
        child = child.nextSibling;
      }
    }
  }

  /**
   * Get depth of tree (max depth from root). O(n).
   */
  depth() {
    if (!this.root) return 0;
    let maxDepth = 0;
    const stack = new Stack();
    stack.push({ node: this.root, depth: 1 });
    while (!stack.isEmpty()) {
      const { node, depth } = stack.pop();
      if (depth > maxDepth) maxDepth = depth;
      let child = node.firstChild;
      while (child) {
        stack.push({ node: child, depth: depth + 1 });
        child = child.nextSibling;
      }
    }
    return maxDepth;
  }

  /**
   * Get all nodes as array. O(n).
   */
  toArray() {
    const arr = [];
    this.dfs(node => arr.push(node));
    return arr;
  }

  /**
   * Get all node IDs. O(n).
   */
  getAllIds() {
    const arr = [];
    this.dfs(node => arr.push(node.id));
    return arr;
  }

  /**
   * Get size (number of nodes). O(1) via root._size.
   */
  size() {
    return this.root ? this.root._size : 0;
  }

  /**
   * Check if empty. O(1).
   */
  isEmpty() {
    return this.root === null;
  }

  /**
   * Clear the tree. O(1).
   */
  clear() {
    this.root = null;
  }

  /**
   * Get path from root to node (array of node IDs). O(depth).
   * Returns null if node not found.
   */
  getPathTo(id) {
    const node = this._findNode(id);
    if (!node) return null;

    // Bangun dari node ke atas, lalu balik (tanpa unshift).
    const reversed = [];
    let current = node;
    while (current) {
      reversed.push(current.id);
      current = current.parent;
    }
    return reversed.reverse();
  }

  /**
   * Get all descendants of a node (including self). O(n) where n = subtree size.
   */
  getSubtree(id) {
    const node = this._findNode(id);
    if (!node) return [];

    const result = [];
    const stack = new Stack();
    stack.push(node);
    while (!stack.isEmpty()) {
      const current = stack.pop();
      result.push(current);
      let child = current.firstChild;
      while (child) {
        stack.push(child);
        child = child.nextSibling;
      }
    }
    return result;
  }
}
