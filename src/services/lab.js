import { Stack } from '../structures/stack.js';
import { Queue } from '../structures/queue.js';
import { SinglyLinkedList } from '../structures/singly-linked-list.js';
import { DoublyLinkedList } from '../structures/doubly-linked-list.js';
import { Tree, TreeNode } from '../structures/tree.js';
import { Graph } from '../structures/graph.js';
import { totalBerat, totalCO2, hitungBarangPerKategori, adaB3Leluhur } from '../structures/recursion.js';

// Helper validasi input lab. Semua error dilempar agar server mengembalikan 400.
const requireValue = (value) => {
  if (value === undefined || value === null) {
    throw new Error('Nilai wajib diisi dan tidak boleh null');
  }
  return value;
};

const requireIndex = (value, size) => {
  const index = Number(value);
  if (value === '' || value === null || value === undefined
      || !Number.isInteger(index) || index < 0 || index > size) {
    throw new Error(`Index tidak valid: harus bilangan bulat antara 0 dan ${size}`);
  }
  return index;
};

const requirePositiveInt = (value, label) => {
  const parsed = Number(value);
  if (value === '' || value === null || value === undefined
      || !Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${label} wajib berupa bilangan bulat positif`);
  }
  return parsed;
};

const requireNodeId = (value, label) => {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${label} wajib berupa string tidak kosong`);
  }
  return value.trim();
};

export class LabService {
  constructor() {
    // In-memory lab instances for interactive demonstration
    this.stack = new Stack();
    this.queue = new Queue();
    this.singlyList = new SinglyLinkedList();
    this.doublyList = new DoublyLinkedList();
    this.tree = new Tree();
    this.graph = new Graph();

    // Populate initial lab tree & graph
    this.initSampleData();
  }

  initSampleData() {
    // Tree
    const root = new TreeNode(1, { nama: 'Root' });
    this.tree.insert(null, root);

    // Graph
    this.graph.addNode('A', { label: 'Posko A' });
    this.graph.addNode('B', { label: 'Posko B' });
    this.graph.addNode('C', { label: 'Smelter C' });
    this.graph.addEdge('A', 'B', 5);
    this.graph.addEdge('B', 'C', 3);
    this.graph.addEdge('A', 'C', 10);
  }

  // --- Stack ---
  stackOp(action, value) {
    if (action === 'push') {
      if (value === undefined || value === null) throw new Error('Value required');
      this.stack.push(value);
      return { ok: true, size: this.stack.size(), top: this.stack.peek() };
    } else if (action === 'pop') {
      const popped = this.stack.pop();
      return { ok: true, popped, size: this.stack.size() };
    } else if (action === 'peek') {
      return { ok: true, top: this.stack.peek(), size: this.stack.size() };
    } else if (action === 'get') {
      return { ok: true, items: this.stack.toArray(), size: this.stack.size() };
    } else if (action === 'clear') {
      this.stack.clear();
      return { ok: true, size: 0 };
    }
    throw new Error('Unknown stack action');
  }

  // --- Queue ---
  queueOp(action, value) {
    if (action === 'enqueue') {
      if (value === undefined || value === null) throw new Error('Value required');
      this.queue.enqueue(value);
      return { ok: true, size: this.queue.size(), front: this.queue.front() };
    } else if (action === 'dequeue') {
      const dequeued = this.queue.dequeue();
      return { ok: true, dequeued, size: this.queue.size() };
    } else if (action === 'front') {
      return { ok: true, front: this.queue.front(), size: this.queue.size() };
    } else if (action === 'get') {
      return { ok: true, items: this.queue.toArray(), size: this.queue.size() };
    } else if (action === 'clear') {
      this.queue.clear();
      return { ok: true, size: 0 };
    }
    throw new Error('Unknown queue action');
  }

  // --- Linked List ---
  listOp(type, action, { index, value } = {}) {
    const list = type === 'doubly' ? this.doublyList : this.singlyList;

    if (action === 'insertHead') {
      requireValue(value);
      list.insertAtHead(value);
    } else if (action === 'insertTail') {
      requireValue(value);
      list.insertAtTail(value);
    } else if (action === 'insertAt') {
      requireValue(value);
      list.insertAt(requireIndex(index, list.size()), value);
    } else if (action === 'deleteAt') {
      if (list.size() === 0) throw new Error('List kosong, tidak ada index yang dapat dihapus');
      list.deleteAt(requireIndex(index, list.size() - 1));
    } else if (action === 'search') {
      requireValue(value);
      const found = list.search(v => v === value || v?.id === value);
      return { ok: true, found };
    } else if (action === 'clear') {
      list.clear();
    } else {
      throw new Error('Aksi linked list tidak dikenal');
    }

    return { ok: true, items: list.toArray(), size: list.size() };
  }

  // --- Tree ---
  treeOp(action, { id, parentId, data, method } = {}) {
    if (action === 'insert') {
      const nodeId = requirePositiveInt(id, 'ID node');
      const parent = parentId === undefined || parentId === null
        ? null
        : requirePositiveInt(parentId, 'Parent ID');
      if (parent !== null && !this.tree.search(parent)) {
        throw new Error(`Parent node dengan id ${parent} tidak ditemukan`);
      }
      if (data !== undefined
          && (data === null || typeof data !== 'object' || Array.isArray(data))) {
        throw new Error('Data node harus berupa objek');
      }
      const node = new TreeNode(nodeId, data || { nama: `Node ${nodeId}` });
      this.tree.insert(parent, node);
      return { ok: true, size: this.tree.size() };
    } else if (action === 'delete') {
      const nodeId = requirePositiveInt(id, 'ID node');
      this.tree.delete(nodeId);
      return { ok: true, size: this.tree.size() };
    } else if (action === 'traverse') {
      const result = [];
      if (method === 'bfs') {
        this.tree.bfs(n => result.push({ id: n.id, data: n.data }));
      } else {
        this.tree.dfs(n => result.push({ id: n.id, data: n.data }));
      }
      return { ok: true, traversal: result };
    } else if (action === 'get') {
      return {
        ok: true,
        nodes: this.tree.toArray().map(n => ({ id: n.id, data: n.data, parent_id: n.parent ? n.parent.id : null })),
        ids: this.tree.getAllIds(),
        size: this.tree.size(),
      };
    }
    throw new Error('Unknown tree action');
  }

  // --- Recursion ---
  recursionOp(action, { nodeData, items } = {}) {
    // Demo recursion algorithms on a constructed sample tree
    const root = new TreeNode(10, { berat: 5, co2: 12, is_b3: 0 });
    const child1 = new TreeNode(11, { berat: 3, co2: 7, is_b3: 1 });
    const child2 = new TreeNode(12, { berat: 2, co2: 5, is_b3: 0 });
    root.addChild(child1);
    root.addChild(child2);

    if (action === 'totalBerat') {
      return { ok: true, total_berat: totalBerat(root) };
    } else if (action === 'totalCO2') {
      return { ok: true, total_co2: totalCO2(root) };
    } else if (action === 'adaB3Leluhur') {
      return { ok: true, ada_b3_child1: adaB3Leluhur(child1), ada_b3_root: adaB3Leluhur(root) };
    } else if (action === 'hitungKategori') {
      const sampleItems = items || [{ category_id: 11 }, { category_id: 12 }, { category_id: 11 }];
      return { ok: true, count: hitungBarangPerKategori(root, sampleItems) };
    }
    throw new Error('Unknown recursion action');
  }

  // --- Graph ---
  graphOp(action, { from, to, distance, node } = {}) {
    if (action === 'addNode') {
      const nodeId = requireNodeId(node, 'Node');
      this.graph.addNode(nodeId, { label: nodeId });
      return { ok: true, nodes: this.graph.getAllNodeIds() };
    } else if (action === 'addEdge') {
      const fromId = requireNodeId(from, 'Node asal');
      const toId = requireNodeId(to, 'Node tujuan');
      if (typeof distance !== 'number' || !Number.isFinite(distance) || distance < 0) {
        throw new Error('Jarak wajib berupa angka finite lebih besar atau sama dengan 0');
      }
      if (!this.graph.hasNode(fromId) || !this.graph.hasNode(toId)) {
        throw new Error(`Node tidak ditemukan: ${!this.graph.hasNode(fromId) ? fromId : toId}`);
      }
      if (fromId === toId) {
        throw new Error('Self-loop tidak diizinkan');
      }
      this.graph.addEdge(fromId, toId, distance);
      return { ok: true };
    } else if (action === 'dijkstra') {
      const fromId = requireNodeId(from, 'Node asal');
      const toId = requireNodeId(to, 'Node tujuan');
      if (!this.graph.hasNode(fromId) || !this.graph.hasNode(toId)) {
        throw new Error(`Node tidak ditemukan: ${!this.graph.hasNode(fromId) ? fromId : toId}`);
      }
      const res = this.graph.dijkstra(fromId);
      const path = Graph.pathTo(res.prev, toId, fromId);
      return {
        ok: true,
        distance: res.dist.get(toId),
        path,
      };
    } else if (action === 'get') {
      return {
        ok: true,
        nodes: this.graph.getAllNodeIds(),
        edges: this.graph.getEdges(),
        size: this.graph.size(),
      };
    } else {
      throw new Error('Aksi graph tidak dikenal');
    }
  }
}
