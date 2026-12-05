import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Graph, GraphNode, MinHeap } from '../src/structures/graph.js';

describe('MinHeap', () => {
  describe('Kasus normal', () => {
    test('insert dan extractMin mengembalikan prioritas terendah', () => {
      const h = new MinHeap();
      h.insert('a', 5).insert('b', 2).insert('c', 8);
      assert.deepEqual(h.extractMin(), { value: 'b', priority: 2 });
      assert.deepEqual(h.extractMin(), { value: 'a', priority: 5 });
      assert.deepEqual(h.extractMin(), { value: 'c', priority: 8 });
      assert.equal(h.extractMin(), null);
    });

    test('peek mengembalikan minimum tanpa mengeluarkan', () => {
      const h = new MinHeap();
      h.insert('x', 10).insert('y', 1);
      assert.deepEqual(h.peek(), { value: 'y', priority: 1 });
      assert.equal(h.size(), 2);
    });

    test('size bertambah dan berkurang', () => {
      const h = new MinHeap();
      assert.equal(h.size(), 0);
      h.insert('a', 1);
      assert.equal(h.size(), 1);
      h.insert('b', 2);
      assert.equal(h.size(), 2);
      h.extractMin();
      assert.equal(h.size(), 1);
    });

    test('insert mendukung chaining', () => {
      const h = new MinHeap();
      const result = h.insert(1, 5).insert(2, 3);
      assert.equal(result, h);
    });
  });

  describe('Struktur kosong', () => {
    test('isEmpty true pada heap baru', () => {
      const h = new MinHeap();
      assert.equal(h.isEmpty(), true);
    });

    test('extractMin pada heap kosong mengembalikan null', () => {
      const h = new MinHeap();
      assert.equal(h.extractMin(), null);
    });

    test('peek pada heap kosong mengembalikan null', () => {
      const h = new MinHeap();
      assert.equal(h.peek(), null);
    });

    test('size pada heap kosong adalah 0', () => {
      const h = new MinHeap();
      assert.equal(h.size(), 0);
    });
  });

  describe('Satu elemen', () => {
    test('insert satu elemen lalu extractMin', () => {
      const h = new MinHeap();
      h.insert('only', 42);
      assert.deepEqual(h.extractMin(), { value: 'only', priority: 42 });
      assert.equal(h.isEmpty(), true);
    });
  });

  describe('Error handling', () => {
    test('insert dengan priority negatif melempar error', () => {
      const h = new MinHeap();
      assert.throws(() => h.insert('a', -1), /non-negative/);
    });

    test('insert dengan priority non-number melempar error', () => {
      const h = new MinHeap();
      assert.throws(() => h.insert('a', 'invalid'), /non-negative/);
    });
  });

  describe('clear', () => {
    test('clear mengosongkan heap', () => {
      const h = new MinHeap();
      h.insert('a', 1).insert('b', 2);
      h.clear();
      assert.equal(h.isEmpty(), true);
      assert.equal(h.size(), 0);
    });
  });
});

describe('Graph (adjacency list)', () => {
  describe('Kasus normal', () => {
    test('addNode menambah node dengan meta', () => {
      const g = new Graph();
      g.addNode('P1', { nama: 'Posko', tipe: 'posko', x: 10, y: 20 });
      const node = g.getNode('P1');
      assert.ok(node);
      assert.equal(node.meta.nama, 'Posko');
      assert.equal(node.meta.tipe, 'posko');
    });

    test('addEdge tak berarah (undirected)', () => {
      const g = new Graph();
      g.addNode('A').addNode('B');
      g.addEdge('A', 'B', 5.5);
      const a = g.getNode('A');
      const b = g.getNode('B');
      assert.equal(a.getEdgeDistance('B'), 5.5);
      assert.equal(b.getEdgeDistance('A'), 5.5);
    });

    test('addEdge menolak bobot negatif', () => {
      const g = new Graph();
      g.addNode('A').addNode('B');
      assert.throws(() => g.addEdge('A', 'B', -1), /Negative weight not allowed/);
    });

    test('addEdge melempar error jika node tidak ada', () => {
      const g = new Graph();
      g.addNode('A');
      assert.throws(() => g.addEdge('A', 'B', 5), /Node not found/);
    });

    test('removeEdge menghapus edge dari kedua sisi', () => {
      const g = new Graph();
      g.addNode('A').addNode('B').addNode('C');
      g.addEdge('A', 'B', 5);
      g.addEdge('B', 'C', 3);
      g.removeEdge('A', 'B');
      assert.equal(g.getNode('A').hasEdge('B'), false);
      assert.equal(g.getNode('B').hasEdge('A'), false);
      // B-C should remain
      assert.equal(g.getNode('B').getEdgeDistance('C'), 3);
    });

    test('removeNode menghapus node dan semua edge-nya', () => {
      const g = new Graph();
      g.addNode('A').addNode('B').addNode('C');
      g.addEdge('A', 'B', 5);
      g.addEdge('B', 'C', 3);
      g.removeNode('B');
      assert.equal(g.hasNode('B'), false);
      assert.equal(g.getNode('A').hasEdge('B'), false);
      assert.equal(g.getNode('C').hasEdge('B'), false);
    });

    test('getNeighbors mengembalikan tetangga dengan jarak', () => {
      const g = new Graph();
      g.addNode('A').addNode('B').addNode('C');
      g.addEdge('A', 'B', 5);
      g.addEdge('A', 'C', 3);
      const neighbors = g.getNode('A').getNeighbors();
      assert.equal(neighbors.length, 2);
      assert.ok(neighbors.some(n => n.neighborId === 'B' && n.distance === 5));
      assert.ok(neighbors.some(n => n.neighborId === 'C' && n.distance === 3));
    });

    test('bfs traversal dari start node', () => {
      const g = new Graph();
      g.addNode('A').addNode('B').addNode('C').addNode('D');
      g.addEdge('A', 'B', 1);
      g.addEdge('A', 'C', 1);
      g.addEdge('B', 'D', 1);

      const visited = [];
      g.bfs('A', node => visited.push(node.id));
      // BFS: A, B, C, D
      assert.deepEqual(visited, ['A', 'B', 'C', 'D']);
    });

    test('bfs pada node yang tidak ada tidak memanggil visit', () => {
      const g = new Graph();
      g.addNode('A');
      let called = false;
      g.bfs('nonexistent', () => { called = true; });
      assert.equal(called, false);
    });
  });

  describe('Struktur kosong', () => {
    test('isEmpty true pada graph baru', () => {
      const g = new Graph();
      assert.equal(g.isEmpty(), true);
    });

    test('size pada graph kosong adalah 0', () => {
      const g = new Graph();
      assert.equal(g.size(), 0);
    });

    test('getNode pada graph kosong mengembalikan null', () => {
      const g = new Graph();
      assert.equal(g.getNode('A'), null);
    });

    test('hasNode pada graph kosong false', () => {
      const g = new Graph();
      assert.equal(g.hasNode('A'), false);
    });
  });

  describe('Satu node', () => {
    test('addNode satu node', () => {
      const g = new Graph();
      g.addNode('only', { x: 1, y: 2 });
      assert.equal(g.size(), 1);
      assert.ok(g.hasNode('only'));
    });

    test('bfs pada satu node', () => {
      const g = new Graph();
      g.addNode('only');
      const visited = [];
      g.bfs('only', node => visited.push(node.id));
      assert.deepEqual(visited, ['only']);
    });
  });

  describe('Dijkstra', () => {
    test('dijkstra pada graph sederhana', () => {
      const g = new Graph();
      g.addNode('A').addNode('B').addNode('C');
      g.addEdge('A', 'B', 5);
      g.addEdge('B', 'C', 3);
      g.addEdge('A', 'C', 10);

      const { dist, prev } = g.dijkstra('A');
      assert.equal(dist.get('A'), 0);
      assert.equal(dist.get('B'), 5);
      assert.equal(dist.get('C'), 8); // A->B->C = 8, shorter than A->C = 10
    });

    test('dijkstra melempar error jika start node tidak ada', () => {
      const g = new Graph();
      g.addNode('A');
      assert.throws(() => g.dijkstra('nonexistent'), /Start node not found/);
    });

    test('pathTo merekonstruksi jalur dari prev', () => {
      const g = new Graph();
      g.addNode('A').addNode('B').addNode('C').addNode('D');
      g.addEdge('A', 'B', 1);
      g.addEdge('B', 'C', 1);
      g.addEdge('C', 'D', 1);

      const { prev } = g.dijkstra('A');
      const path = Graph.pathTo(prev, 'D', 'A');
      assert.deepEqual(path, ['A', 'B', 'C', 'D']);
    });

    test('pathTo ke start node mengembalikan [start]', () => {
      const g = new Graph();
      g.addNode('A');
      const { prev } = g.dijkstra('A');
      const path = Graph.pathTo(prev, 'A', 'A');
      assert.deepEqual(path, ['A']);
    });

    test('pathTo ke node tak terjangkau mengembalikan null', () => {
      const g = new Graph();
      g.addNode('A').addNode('B'); // no edge
      const { prev } = g.dijkstra('A');
      const path = Graph.pathTo(prev, 'B', 'A');
      assert.equal(path, null);
    });

    test('Skenario SPEC 11 #1: Jemput di R1, semua armada IDLE', () => {
      // Graph dari SPEC bagian 8.1
      const g = new Graph();
      // Nodes
      g.addNode('P1', { nama: 'Posko Revolt', tipe: 'posko' });
      g.addNode('R1', { nama: 'Wiyung', tipe: 'rumah' });
      g.addNode('R2', { nama: 'Jambangan', tipe: 'rumah' });
      g.addNode('R3', { nama: 'Darmo', tipe: 'rumah' });
      g.addNode('R4', { nama: 'Tegalsari', tipe: 'rumah' });
      g.addNode('R5', { nama: 'Gubeng', tipe: 'rumah' });
      g.addNode('R6', { nama: 'Gayungan', tipe: 'rumah' });
      g.addNode('M1', { nama: 'Sekolah Mitra A', tipe: 'mitra' });
      g.addNode('M2', { nama: 'Panti Mitra B', tipe: 'mitra' });
      g.addNode('S1', { nama: 'Smelter Mitra', tipe: 'smelter' });
      // Edges
      g.addEdge('P1', 'R3', 3.0);
      g.addEdge('P1', 'R2', 4.5);
      g.addEdge('P1', 'R6', 4.0);
      g.addEdge('P1', 'R5', 6.0);
      g.addEdge('R3', 'R1', 7.0);
      g.addEdge('R3', 'R4', 3.5);
      g.addEdge('R4', 'R5', 3.0);
      g.addEdge('R1', 'R2', 5.0);
      g.addEdge('R2', 'R6', 3.5);
      g.addEdge('R5', 'M1', 6.5);
      g.addEdge('R5', 'S1', 5.0);
      g.addEdge('M1', 'S1', 5.5);
      g.addEdge('R6', 'M2', 9.0);
      g.addEdge('R5', 'M2', 7.0);
      g.addEdge('M2', 'S1', 4.0);

      // Armada positions: F1=P1, F2=R5, F3=R2, F4=R4
      // Pickup at R1
      const { dist } = g.dijkstra('R1');
      // F1 at P1: P1-R3-R1 = 3+7=10, wait... P1 to R1: P1-R3-R1 = 3+7=10
      // Let me recalculate: P1-R3=3, R3-R1=7, total=10
      // But SPEC says F1=9.5... Let me check graph again
      // Actually SPEC 8.1 edges: P1–R3 3.0, R3–R1 7.0 = 10.0
      // Hmm SPEC says 9.5 for F1. Let me check if there's another path.
      // P1-R5=6, R5-R4=3, R4-R3=3.5, R3-R1=7 = 19.5
      // P1-R2=4.5, R2-R1=5 = 9.5! That's it.
      assert.equal(dist.get('P1'), 9.5); // F1 at P1
      assert.equal(dist.get('R5'), 13.5); // F2 at R5: R5-R4-R3-R1 = 3+3.5+7 = 13.5 or R5-R2-R1 = 7.5+5=12.5? Wait R5-R2 not direct. R5-R4-R3-R1 or R5-M2-R6-R2-R1?
      // R5-R4=3, R4-R3=3.5, R3-R1=7 = 13.5
      // R5-R2: not direct. R5-M2=7, M2-R6=9, R6-R2=3.5, R2-R1=5 = 24.5
      // So R5 to R1 = 13.5
      assert.equal(dist.get('R2'), 5.0); // F3 at R2: R2-R1 = 5.0
      assert.equal(dist.get('R4'), 10.5); // F4 at R4: R4-R3-R1 = 3.5+7 = 10.5

      // F3 (at R2) is closest with 5.0
    });

    test('Skenario SPEC 11 #2: Jemput di R4, F4 berada di R4', () => {
      const g = new Graph();
      g.addNode('P1').addNode('R2').addNode('R3').addNode('R4').addNode('R5').addNode('R6');
      g.addEdge('P1', 'R3', 3.0);
      g.addEdge('P1', 'R2', 4.5);
      g.addEdge('P1', 'R6', 4.0);
      g.addEdge('P1', 'R5', 6.0);
      g.addEdge('R3', 'R2', 5.0);
      g.addEdge('R3', 'R4', 3.5);
      g.addEdge('R4', 'R5', 3.0);
      g.addEdge('R2', 'R6', 3.5);

      const { dist } = g.dijkstra('R4');
      assert.equal(dist.get('R4'), 0); // F4 at R4
    });

    test('Skenario SPEC 11 #6: Rute donasi P1 → M1 = 12.5 km', () => {
      const g = new Graph();
      g.addNode('P1').addNode('R3').addNode('R4').addNode('R5').addNode('M1');
      g.addEdge('P1', 'R3', 3.0);
      g.addEdge('R3', 'R4', 3.5);
      g.addEdge('R4', 'R5', 3.0);
      g.addEdge('R5', 'M1', 6.5);
      g.addEdge('P1', 'R5', 6.0);

      const { dist, prev } = g.dijkstra('P1');
      // P1-R5-M1 = 6.0 + 6.5 = 12.5 (shorter than P1-R3-R4-R5-M1 = 3+3.5+3+6.5 = 16)
      assert.equal(dist.get('M1'), 12.5);
      const path = Graph.pathTo(prev, 'M1', 'P1');
      assert.deepEqual(path, ['P1', 'R5', 'M1']);
    });

    test('Skenario SPEC 11 #7: Rute smelter P1 → S1 = 11.0 km', () => {
      const g = new Graph();
      g.addNode('P1').addNode('R3').addNode('R4').addNode('R5').addNode('S1');
      g.addEdge('P1', 'R3', 3.0);
      g.addEdge('R3', 'R4', 3.5);
      g.addEdge('R4', 'R5', 3.0);
      g.addEdge('R5', 'S1', 5.0);
      g.addEdge('P1', 'R5', 6.0);

      const { dist, prev } = g.dijkstra('P1');
      // P1-R5-S1 = 6.0 + 5.0 = 11.0
      assert.equal(dist.get('S1'), 11.0);
      const path = Graph.pathTo(prev, 'S1', 'P1');
      assert.deepEqual(path, ['P1', 'R5', 'S1']);
    });

    test('Skenario SPEC 11 #8: Jalur terpendek R1 → S1 = 18.5 km', () => {
      const g = new Graph();
      g.addNode('P1').addNode('R1').addNode('R2').addNode('R3').addNode('R4').addNode('R5').addNode('S1').addNode('R6').addNode('M2');
      g.addEdge('P1', 'R3', 3.0);
      g.addEdge('P1', 'R2', 4.5);
      g.addEdge('P1', 'R6', 4.0);
      g.addEdge('P1', 'R5', 6.0);
      g.addEdge('R3', 'R1', 7.0);
      g.addEdge('R3', 'R4', 3.5);
      g.addEdge('R4', 'R5', 3.0);
      g.addEdge('R1', 'R2', 5.0);
      g.addEdge('R2', 'R6', 3.5);
      g.addEdge('R5', 'S1', 5.0);
      g.addEdge('R6', 'M2', 9.0);
      g.addEdge('R5', 'M2', 7.0);
      g.addEdge('M2', 'S1', 4.0);

      const { dist, prev } = g.dijkstra('R1');
      // R1-R3-R4-R5-S1 = 7 + 3.5 + 3 + 5 = 18.5
      // R1-R2-R6-M2-S1 = 5 + 3.5 + 9 + 4 = 21.5
      // R1-R2-P1-R5-S1 = 5 + 4.5 + 6 + 5 = 20.5
      assert.equal(dist.get('S1'), 18.5);
      const path = Graph.pathTo(prev, 'S1', 'R1');
      assert.deepEqual(path, ['R1', 'R3', 'R4', 'R5', 'S1']);
    });
  });

  describe('clear', () => {
    test('clear mengosongkan graph', () => {
      const g = new Graph();
      g.addNode('A').addNode('B');
      g.addEdge('A', 'B', 1);
      g.clear();
      assert.equal(g.isEmpty(), true);
      assert.equal(g.size(), 0);
    });
  });
});