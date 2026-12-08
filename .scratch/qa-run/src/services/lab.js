import { Stack } from '../structures/stack.js';
import { Queue } from '../structures/queue.js';
import { SinglyLinkedList } from '../structures/singly-linked-list.js';
import { DoublyLinkedList } from '../structures/doubly-linked-list.js';
import { Tree, TreeNode } from '../structures/tree.js';
import { Graph } from '../structures/graph.js';
import { totalBerat, totalCO2, hitungBarangPerKategori, adaB3Leluhur } from '../structures/recursion.js';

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
      list.insertAtHead(value);
    } else if (action === 'insertTail') {
      list.insertAtTail(value);
    } else if (action === 'insertAt') {
      list.insertAt(Number(index), value);
    } else if (action === 'deleteAt') {
      list.deleteAt(Number(index));
    } else if (action === 'search') {
      const found = list.search(v => v === value || v?.id === value);
      return { ok: true, found };
    } else if (action === 'clear') {
      list.clear();
    }

    return { ok: true, items: list.toArray(), size: list.size() };
  }

  // --- Tree ---
  treeOp(action, { id, parentId, data, method } = {}) {
    if (action === 'insert') {
      const node = new TreeNode(id, data || { nama: `Node ${id}` });
      this.tree.insert(parentId || null, node);
      return { ok: true, size: this.tree.size() };
    } else if (action === 'delete') {
      this.tree.delete(id);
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
      this.graph.addNode(node, { label: node });
      return { ok: true, nodes: this.graph.getAllNodeIds() };
    } else if (action === 'addEdge') {
      this.graph.addEdge(from, to, Number(distance));
      return { ok: true };
    } else if (action === 'dijkstra') {
      const res = this.graph.dijkstra(from);
      const path = Graph.pathTo(res.prev, to, from);
      return {
        ok: true,
        distance: res.dist.get(to),
        path,
      };
    } else if (action === 'get') {
      return {
        ok: true,
        nodes: this.graph.getAllNodeIds(),
        size: this.graph.size(),
      };
    }
    throw new Error('Unknown graph action');
  }
}
