/**
 * N-ary Tree implementation.
 * Used for: categories tree and regions tree (loaded from DB with parent_id).
 * Each node can have multiple children.
 */
export class TreeNode {
  constructor(id, data = {}) {
    this.id = id;
    this.data = data; // additional metadata (name, type, etc.)
    this.children = [];
    this.parent = null;
  }

  /**
   * Add child node. O(1) amortized.
   */
  addChild(childNode) {
    childNode.parent = this;
    this.children.push(childNode);
    return childNode;
  }

  /**
   * Remove child node. O(n) where n = number of children.
   */
  removeChild(childNode) {
    const index = this.children.indexOf(childNode);
    if (index !== -1) {
      this.children.splice(index, 1);
      childNode.parent = null;
      return true;
    }
    return false;
  }
}

export class Tree {
  constructor() {
    this.root = null;
    this._nodeMap = new Map(); // id -> TreeNode (for O(1) lookup)
  }

  /**
   * Insert node under parent. O(1) with Map lookup.
   * If parentId is null/undefined, becomes root (replaces existing root).
   * Throws if parentId not found.
   */
  insert(parentId, node) {
    if (this._nodeMap.has(node.id)) {
      throw new Error(`Node with id ${node.id} already exists`);
    }

    if (parentId === null || parentId === undefined) {
      if (this.root) {
        // Remove old root from map
        this._removeFromMap(this.root);
      }
      this.root = node;
    } else {
      const parent = this._nodeMap.get(parentId);
      if (!parent) {
        throw new Error(`Parent node with id ${parentId} not found`);
      }
      parent.addChild(node);
    }
    this._nodeMap.set(node.id, node);
    return node;
  }

  /**
   * Helper to recursively remove node and descendants from map.
   */
  _removeFromMap(node) {
    this._nodeMap.delete(node.id);
    for (const child of node.children) {
      this._removeFromMap(child);
    }
  }

  /**
   * Delete node by id (removes subtree). O(n) where n = subtree size.
   * Returns true if deleted, false if not found.
   * Throws if node is still referenced (in use) - caller should check before deleting.
   */
  delete(id) {
    const node = this._nodeMap.get(id);
    if (!node) return false;

    if (node === this.root) {
      this._removeFromMap(this.root);
      this.root = null;
      return true;
    }

    if (node.parent) {
      node.parent.removeChild(node);
    }
    this._removeFromMap(node);
    return true;
  }

  /**
   * Search node by id or predicate. O(n) worst case, O(1) for id with Map.
   */
  search(idOrFn) {
    if (typeof idOrFn === 'function') {
      // Linear search through all nodes
      for (const node of this._nodeMap.values()) {
        if (idOrFn(node)) return node;
      }
      return null;
    } else {
      // Direct lookup by id
      return this._nodeMap.get(idOrFn) || null;
    }
  }

  /**
   * Depth-first search traversal. O(n).
   * visit(node) called for each node in pre-order.
   */
  dfs(visit) {
    if (!this.root) return;
    const stack = [this.root];
    while (stack.length > 0) {
      const node = stack.pop();
      visit(node);
      // Push children in reverse order for correct left-to-right traversal
      for (let i = node.children.length - 1; i >= 0; i--) {
        stack.push(node.children[i]);
      }
    }
  }

  /**
   * Breadth-first search traversal. O(n).
   * visit(node) called for each node level by level.
   */
  bfs(visit) {
    if (!this.root) return;
    const queue = [this.root];
    while (queue.length > 0) {
      const node = queue.shift();
      visit(node);
      for (const child of node.children) {
        queue.push(child);
      }
    }
  }

  /**
   * Get depth of tree (max depth from root). O(n).
   */
  depth() {
    if (!this.root) return 0;
    let maxDepth = 0;
    const stack = [{ node: this.root, depth: 1 }];
    while (stack.length > 0) {
      const { node, depth } = stack.pop();
      maxDepth = Math.max(maxDepth, depth);
      for (const child of node.children) {
        stack.push({ node: child, depth: depth + 1 });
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
    return Array.from(this._nodeMap.keys());
  }

  /**
   * Get size (number of nodes). O(1).
   */
  size() {
    return this._nodeMap.size;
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
    this._nodeMap.clear();
  }

  /**
   * Get path from root to node (array of node IDs). O(n).
   * Returns null if node not found.
   */
  getPathTo(id) {
    const node = this._nodeMap.get(id);
    if (!node) return null;

    const path = [];
    let current = node;
    while (current) {
      path.unshift(current.id);
      current = current.parent;
    }
    return path;
  }

  /**
   * Get all descendants of a node (including self). O(n) where n = subtree size.
   */
  getSubtree(id) {
    const node = this._nodeMap.get(id);
    if (!node) return [];

    const result = [];
    const stack = [node];
    while (stack.length > 0) {
      const current = stack.pop();
      result.push(current);
      for (const child of current.children) {
        stack.push(child);
      }
    }
    return result;
  }
}