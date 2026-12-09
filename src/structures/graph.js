/**
 * Graph implementation using custom linked lists for nodes and adjacency.
 * No Array/Map/Set sebagai penyimpanan inti node/edge.
 * MinHeap: satu-satunya penyimpanan array internal; menunggu keputusan manusia.
 * Menyediakan shortestPath(start, end) -> {distance, path} atau null.
 */
import { Queue } from './queue.js';

export class MinHeap {
  constructor() {
    // satu-satunya penyimpanan array internal; menunggu keputusan manusia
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
 * Node graph: id, meta, dan adjacency linked list (neighborId -> distance).
 */
export class GraphNode {
  constructor(id, meta = {}) {
    this.id = id;
    this.meta = meta;
    this.edgesHead = null; // singly linked list: { neighborId, distance, next }
  }

  addEdge(neighborId, distance) {
    if (distance < 0) throw new Error('Negative weight not allowed');
    let e = this.edgesHead;
    while (e) {
      if (e.neighborId === neighborId) {
        e.distance = distance;
        return;
      }
      e = e.next;
    }
    // Sisip di TAIL untuk mempertahankan urutan insertion (BFS deterministik)
    const newEdge = { neighborId, distance, next: null };
    if (!this.edgesHead) {
      this.edgesHead = newEdge;
    } else {
      e = this.edgesHead;
      while (e.next) e = e.next;
      e.next = newEdge;
    }
  }

  removeEdge(neighborId) {
    let prev = null;
    let e = this.edgesHead;
    while (e) {
      if (e.neighborId === neighborId) {
        if (prev) prev.next = e.next;
        else this.edgesHead = e.next;
        return;
      }
      prev = e;
      e = e.next;
    }
  }

  getNeighbors() {
    const result = [];
    let e = this.edgesHead;
    while (e) {
      result.push({ neighborId: e.neighborId, distance: e.distance });
      e = e.next;
    }
    return result;
  }

  hasEdge(neighborId) {
    let e = this.edgesHead;
    while (e) {
      if (e.neighborId === neighborId) return true;
      e = e.next;
    }
    return false;
  }

  getEdgeDistance(neighborId) {
    let e = this.edgesHead;
    while (e) {
      if (e.neighborId === neighborId) return e.distance;
      e = e.next;
    }
    return undefined;
  }
}

/**
 * Registry node graph sebagai singly linked list (id -> GraphNode). O(n) lookup.
 * Tanpa Map/Set/Array sebagai penyimpanan inti.
 * Mempertahankan insertion order dengan tail pointer.
 */
class _NodeRegistry {
  constructor() {
    this.head = null;
    this.tail = null;
    this._size = 0;
  }

  set(key, value) {
    let entry = this.head;
    while (entry) {
      if (entry.key === key) {
        entry.value = value;
        return this;
      }
      entry = entry.next;
    }
    const newEntry = { key, value, next: null };
    if (!this.head) {
      this.head = this.tail = newEntry;
    } else {
      this.tail.next = newEntry;
      this.tail = newEntry;
    }
    this._size++;
    return this;
  }

  get(key) {
    let entry = this.head;
    while (entry) {
      if (entry.key === key) return entry.value;
      entry = entry.next;
    }
    return undefined;
  }

  has(key) {
    let entry = this.head;
    while (entry) {
      if (entry.key === key) return true;
      entry = entry.next;
    }
    return false;
  }

  delete(key) {
    let prev = null;
    let entry = this.head;
    while (entry) {
      if (entry.key === key) {
        if (prev) prev.next = entry.next;
        else this.head = entry.next;
        if (entry === this.tail) this.tail = prev;
        this._size--;
        return true;
      }
      prev = entry;
      entry = entry.next;
    }
    return false;
  }

  clear() {
    this.head = null;
    this.tail = null;
    this._size = 0;
  }

  size() {
    return this._size;
  }

  *values() {
    let entry = this.head;
    while (entry) {
      yield entry.value;
      entry = entry.next;
    }
  }

  *keys() {
    let entry = this.head;
    while (entry) {
      yield entry.key;
      entry = entry.next;
    }
  }
}

/**
 * Graph: registry node + adjacency sebagai linked list.
 * Status sementara algoritma BFS disimpan pada objek node dengan penanda
 * run-id (node._runId), BUKAN Map/Set. BFS pakai Queue proyek.
 */
export class Graph {
  constructor() {
    this._nodes = new _NodeRegistry();
    this._lastDijkstraStartId = null;
    this._runId = 0;
  }

  addNode(id, meta = {}) {
    let node = this._nodes.get(id);
    if (node) {
      node.meta = { ...node.meta, ...meta };
      return this;
    }
    node = new GraphNode(id, meta);
    this._nodes.set(id, node);
    return this;
  }

  addEdge(a, b, distance) {
    if (distance < 0) throw new Error('Negative weight not allowed (Dijkstra requires non-negative weights)');
    const nodeA = this._nodes.get(a);
    const nodeB = this._nodes.get(b);
    if (!nodeA || !nodeB) throw new Error(`Node not found: ${!nodeA ? a : b}`);
    nodeA.addEdge(b, distance);
    nodeB.addEdge(a, distance); // undirected
    return this;
  }

  removeEdge(a, b) {
    const nodeA = this._nodes.get(a);
    const nodeB = this._nodes.get(b);
    if (nodeA) nodeA.removeEdge(b);
    if (nodeB) nodeB.removeEdge(a);
    return this;
  }

  removeNode(id) {
    const node = this._nodes.get(id);
    if (!node) return false;
    // Hapus edge dari semua neighbor ke node ini
    for (const n of this._nodes.values()) {
      if (n.hasEdge(id)) n.removeEdge(id);
    }
    this._nodes.delete(id);
    return true;
  }

  getNode(id) {
    return this._nodes.get(id) || null;
  }

  hasNode(id) {
    return this._nodes.has(id);
  }

  getNeighbors(id) {
    const node = this._nodes.get(id);
    return node ? node.getNeighbors() : [];
  }

  bfs(startId, visit) {
    const start = this._nodes.get(startId);
    if (!start) return;

    const queue = new Queue();
    this._runId++;
    const runId = this._runId;
    start._runId = runId;
    queue.enqueue(start);

    while (!queue.isEmpty()) {
      const node = queue.dequeue();
      visit(node);
      let e = node.edgesHead;
      while (e) {
        const neighbor = this._nodes.get(e.neighborId);
        if (neighbor && neighbor._runId !== runId) {
          neighbor._runId = runId;
          queue.enqueue(neighbor);
        }
        e = e.next;
      }
    }
  }

  /**
   * Dijkstra from start node. Heap O((V + E) log V), tetapi lookup node
   * pada registry linked list O(V), sehingga total worst-case
   * O(V^2 + V*E + (V + E) log V). Untuk graph aplikasi (V kecil) ini cukup,
   * tetapi target SPEC O((V+E) log V) belum tercapai tanpa indeks tambahan.
   *
   * Status sementara algoritma (jarak, prev, visited) disimpan pada OBJEK NODE
   * dengan penanda run-id (node._dijkstraRun, node._dist, node._prev, node._visited),
   * BUKAN Map/Set. Objek { dist, prev } yang dikembalikan adalah OUTPUT yang
   * dibangun dari field node setelah algoritma selesai (bukan state algoritma).
   * dist punya method get(key) non-enumerable (kompatibel test).
   */
  dijkstra(startId) {
    const start = this._nodes.get(startId);
    if (!start) throw new Error(`Start node not found: ${startId}`);

    this._lastDijkstraStartId = startId;
    this._dijkstraRunId = (this._dijkstraRunId || 0) + 1;
    const runId = this._dijkstraRunId;

    // Inisialisasi state pada objek node (penanda run-id mencegah reset O(V) tambahan
    // pada run berikutnya). Jarak awal: 0 untuk start, Infinity untuk sisanya.
    for (const node of this._nodes.values()) {
      node._dijkstraRun = runId;
      node._dist = node.id === startId ? 0 : Infinity;
      node._prev = undefined;
      node._visited = false;
    }

    const heap = new MinHeap();
    heap.insert(startId, 0);

    while (!heap.isEmpty()) {
      const { value: uId, priority: uDist } = heap.extractMin();
      const u = this._nodes.get(uId);
      if (!u || u._dijkstraRun !== runId) continue;
      if (u._visited) continue;                 // sudah difinalkan
      if (uDist > u._dist) continue;            // entri heap basi
      u._visited = true;

      let e = u.edgesHead;
      while (e) {
        const vId = e.neighborId;
        const v = this._nodes.get(vId);
        if (v && v._dijkstraRun === runId && !v._visited) {
          const alt = uDist + e.distance;
          if (alt < v._dist) {
            v._dist = alt;
            v._prev = uId;
            heap.insert(vId, alt);
          }
        }
        e = e.next;
      }
    }

    // Bangun OUTPUT dist & prev dari field node (kompatibilitas API lama).
    const dist = Object.create(null);
    const prev = Object.create(null);

    for (const node of this._nodes.values()) {
      if (node._dijkstraRun !== runId) {
        // Node ditambahkan setelah run dimulai; tidak punya state -> tak terjangkau.
        dist[node.id] = node.id === startId ? 0 : Infinity;
        continue;
      }
      dist[node.id] = node._dist;
      if (node._prev !== undefined) prev[node.id] = node._prev;
    }

    // dist.get(key) non-enumerable untuk API mirip Map.
    Object.defineProperty(dist, 'get', {
      value: function (key) { return this[key]; },
      writable: false,
      enumerable: false,
      configurable: false
    });

    return { dist, prev };
  }

  /**
   * Path to target dari dijkstra terakhir. Array id atau null.
   * Throw jika dijkstra belum dipanggil (perilaku lama dipertahankan).
   */
  pathTo(prev, targetId) {
    const startId = this._lastDijkstraStartId;
    if (!startId) throw new Error('No previous dijkstra run - call dijkstra() first');
    return Graph.pathTo(prev, targetId, startId);
  }

  /**
   * Static pathTo: rekonstruksi jalur dari prev map.
   * Returns array id start->target, atau null bila target tak terjangkau.
   */
  static pathTo(prev, targetId, startId) {
    if (targetId === startId) return [targetId];

    const has = Object.prototype.hasOwnProperty.call(prev, targetId);
    if (!has) return null;

    const reversed = [];
    let current = targetId;
    while (current !== undefined && Object.prototype.hasOwnProperty.call(prev, current)) {
      reversed.push(current);
      current = prev[current];
    }
    reversed.push(startId);
    // Balik array lokal (output) tanpa unshift
    const path = [];
    for (let i = reversed.length - 1; i >= 0; i--) path.push(reversed[i]);
    return path;
  }

  /**
   * Shortest path convenience: internal dijkstra (MinHeap) + pathTo.
   * Returns { distance, path } atau null.
   * Start==end -> distance 0, path [start]. Graph tak terhubung -> null.
   */
  shortestPath(startId, endId) {
    if (!this.hasNode(startId) || !this.hasNode(endId)) return null;
    if (startId === endId) return { distance: 0, path: [startId] };

    const { dist, prev } = this.dijkstra(startId);
    const path = Graph.pathTo(prev, endId, startId);
    if (!path) return null;
    return { distance: dist[endId], path };
  }

  /**
   * Daftar edge unik (graph tak berarah) untuk output/snapshot.
   * Array hanya untuk hasil; traversal tetap lewat linked list node/edge.
   * Tiap sisi cukup satu kali meski tersimpan di kedua node.
   */
  getEdges() {
    const result = [];
    for (const node of this._nodes.values()) {
      let edge = node.edgesHead;
      while (edge) {
        const neighbor = this._nodes.get(edge.neighborId);
        if (neighbor) {
          const sudahAda = result.some(e =>
            (e.from === node.id && e.to === neighbor.id)
            || (e.from === neighbor.id && e.to === node.id)
          );
          if (!sudahAda) {
            result.push({ from: node.id, to: neighbor.id, distance: edge.distance });
          }
        }
        edge = edge.next;
      }
    }
    return result;
  }

  getAllNodeIds() {
    const arr = [];
    for (const key of this._nodes.keys()) arr.push(key);
    return arr;
  }

  size() { return this._nodes.size(); }
  isEmpty() { return this._nodes.size() === 0; }
  clear() { this._nodes.clear(); this._lastDijkstraStartId = null; }
}
