/**
 * MinHeap implementation (binary heap).
 * Used by Dijkstra's algorithm in Graph.
 * O(log n) for insert and extractMin.
 */
export class MinHeap {
  constructor() {
    this.heap = [];
  }

  /**
   * Get parent index.
   */
  _parent(i) {
    return Math.floor((i - 1) / 2);
  }

  /**
   * Get left child index.
   */
  _left(i) {
    return 2 * i + 1;
  }

  /**
   * Get right child index.
   */
  _right(i) {
    return 2 * i + 2;
  }

  /**
   * Swap two elements.
   */
  _swap(i, j) {
    [this.heap[i], this.heap[j]] = [this.heap[j], this.heap[i]];
  }

  /**
   * Bubble up (sift up). O(log n).
   */
  _bubbleUp(i) {
    while (i > 0) {
      const parent = this._parent(i);
      if (this.heap[i].priority >= this.heap[parent].priority) break;
      this._swap(i, parent);
      i = parent;
    }
  }

  /**
   * Bubble down (sift down). O(log n).
   */
  _bubbleDown(i) {
    const length = this.heap.length;
    while (true) {
      const left = this._left(i);
      const right = this._right(i);
      let smallest = i;

      if (left < length && this.heap[left].priority < this.heap[smallest].priority) {
        smallest = left;
      }
      if (right < length && this.heap[right].priority < this.heap[smallest].priority) {
        smallest = right;
      }
      if (smallest === i) break;

      this._swap(i, smallest);
      i = smallest;
    }
  }

  /**
   * Insert value with priority. O(log n).
   * Priority must be a number (lower = higher priority).
   * Throws if priority is negative (Dijkstra doesn't support negative weights).
   */
  insert(value, priority) {
    if (typeof priority !== 'number' || priority < 0) {
      throw new Error('Priority must be a non-negative number');
    }
    this.heap.push({ value, priority });
    this._bubbleUp(this.heap.length - 1);
    return this;
  }

  /**
   * Extract and return minimum priority element. O(log n).
   * Returns { value, priority } or null if empty.
   */
  extractMin() {
    if (this.isEmpty()) return null;
    const min = this.heap[0];
    const end = this.heap.pop();
    if (!this.isEmpty()) {
      this.heap[0] = end;
      this._bubbleDown(0);
    }
    return min;
  }

  /**
   * View minimum without removing. O(1).
   */
  peek() {
    return this.heap[0] || null;
  }

  /**
   * Check if empty. O(1).
   */
  isEmpty() {
    return this.heap.length === 0;
  }

  /**
   * Get size. O(1).
   */
  size() {
    return this.heap.length;
  }

  /**
   * Clear heap. O(1).
   */
  clear() {
    this.heap = [];
  }

  /**
   * Convert to array (for debugging/output). O(n).
   */
  toArray() {
    return [...this.heap];
  }
}

/**
 * Graph implementation using adjacency list.
 * Used for: route finding (pickup, donation, smelter).
 * Supports Dijkstra with custom MinHeap.
 */
export class GraphNode {
  constructor(id, meta = {}) {
    this.id = id;
    this.meta = meta; // { nama, tipe, x, y, region_id }
    this.edges = new Map(); // neighborId -> { distance, neighborNode }
  }

  addEdge(neighborId, distance) {
    if (distance < 0) {
      throw new Error('Negative weight not allowed');
    }
    this.edges.set(neighborId, distance);
  }

  removeEdge(neighborId) {
    this.edges.delete(neighborId);
  }

  getNeighbors() {
    const result = [];
    for (const [neighborId, distance] of this.edges) {
      result.push({ neighborId, distance });
    }
    return result;
  }
}

export class Graph {
  constructor() {
    this.nodes = new Map(); // id -> GraphNode
  }

  /**
   * Add node to graph. O(1).
   * Returns the graph for chaining.
   */
  addNode(id, meta = {}) {
    if (this.nodes.has(id)) {
      // Update meta if node exists
      const node = this.nodes.get(id);
      node.meta = { ...node.meta, ...meta };
      return this;
    }
    const node = new GraphNode(id, meta);
    this.nodes.set(id, node);
    return this;
  }

  /**
   * Add undirected edge between two nodes. O(1).
   * Throws if negative weight.
   */
  addEdge(a, b, distance) {
    if (distance < 0) {
      throw new Error('Negative weight not allowed (Dijkstra requires non-negative weights)');
    }
    const nodeA = this.nodes.get(a);
    const nodeB = this.nodes.get(b);
    if (!nodeA || !nodeB) {
      throw new Error(`Node not found: ${!nodeA ? a : b}`);
    }
    nodeA.addEdge(b, distance);
    nodeB.addEdge(a, distance); // undirected
    return this;
  }

  /**
   * Remove edge. O(1).
   */
  removeEdge(a, b) {
    const nodeA = this.nodes.get(a);
    const nodeB = this.nodes.get(b);
    if (nodeA) nodeA.removeEdge(b);
    if (nodeB) nodeB.removeEdge(a);
    return this;
  }

  /**
   * Remove node and all its edges. O(degree).
   */
  removeNode(id) {
    const node = this.nodes.get(id);
    if (!node) return false;
    // Remove edges from neighbors
    for (const neighborId of node.edges.keys()) {
      const neighbor = this.nodes.get(neighborId);
      if (neighbor) neighbor.removeEdge(id);
    }
    this.nodes.delete(id);
    return true;
  }

  /**
   * Get node by id. O(1).
   */
  getNode(id) {
    return this.nodes.get(id) || null;
  }

  /**
   * Check if node exists. O(1).
   */
  hasNode(id) {
    return this.nodes.has(id);
  }

  /**
   * BFS traversal from start node. O(V + E).
   */
  bfs(startId, visit) {
    const start = this.nodes.get(startId);
    if (!start) return;

    const visited = new Set();
    const queue = [start];
    visited.add(startId);

    while (queue.length > 0) {
      const node = queue.shift();
      visit(node);
      for (const { neighborId } of node.getNeighbors()) {
        if (!visited.has(neighborId)) {
          visited.add(neighborId);
          queue.push(this.nodes.get(neighborId));
        }
      }
    }
  }

  /**
   * Dijkstra's algorithm from start node. O((V + E) log V).
   * Returns { dist: Object<id, distance>, prev: Object<id, previousNodeId> }
   * Uses custom MinHeap.
   */
  dijkstra(startId) {
    const start = this.nodes.get(startId);
    if (!start) {
      throw new Error(`Start node not found: ${startId}`);
    }

    // Store the startId for later use by pathTo instance method
    this._lastDijkstraStartId = startId;

    const dist = Object.create(null);
    const prev = Object.create(null);
    const heap = new MinHeap();

    // Initialize distances
    for (const [id] of this.nodes) {
      dist[id] = id === startId ? 0 : Infinity;
    }

    // Add .get method to dist (non-enumerable) for Map-like API
    Object.defineProperty(dist, 'get', {
      value: function(key) { return this[key]; },
      writable: false,
      enumerable: false,
      configurable: false
    });

    heap.insert(startId, 0);

    while (!heap.isEmpty()) {
      const { value: uId, priority: uDist } = heap.extractMin();

      // Skip if we've found a better path already
      if (uDist > dist[uId]) continue;

      const u = this.nodes.get(uId);
      for (const { neighborId: vId, distance } of u.getNeighbors()) {
        const alt = uDist + distance;
        if (alt < dist[vId]) {
          dist[vId] = alt;
          prev[vId] = uId;
          heap.insert(vId, alt);
        }
      }
    }

    return { dist, prev };
  }

  /**
   * Get path from prev map to target using last dijkstra start node.
   * Returns array of node IDs from start to target, or null if no path.
   */
  pathTo(prev, targetId) {
    const startId = this._lastDijkstraStartId;
    if (!startId) {
      throw new Error('No previous dijkstra run - call dijkstra() first');
    }
    return Graph.pathTo(prev, targetId, startId);
  }

  /**
   * Get path from prev map to target. O(path length).
   * Returns array of node IDs from start to target, or null if no path.
   */
  static pathTo(prev, targetId, startId) {
    // If target is the start node, return single-element path
    if (targetId === startId) return [targetId];

    // If target not in prev map, no path exists
    const has = (map, key) => map instanceof Map ? map.has(key) : Object.prototype.hasOwnProperty.call(map, key);
    const get = (map, key) => map instanceof Map ? map.get(key) : map[key];

    if (!has(prev, targetId)) return null;

    const path = [];
    let current = targetId;
    while (current !== undefined && has(prev, current)) {
      path.unshift(current);
      current = get(prev, current);
    }
    // Add the start node
    path.unshift(startId);
    return path;
  }

  /**
   * Get all node IDs. O(V).
   */
  getAllNodeIds() {
    return Array.from(this.nodes.keys());
  }

  /**
   * Get size (number of nodes). O(1).
   */
  size() {
    return this.nodes.size;
  }

  /**
   * Check if empty. O(1).
   */
  isEmpty() {
    return this.nodes.size === 0;
  }

  /**
   * Clear graph. O(1).
   */
  clear() {
    this.nodes.clear();
  }
}