/**
 * Test tambahan untuk kasus tepi Tree & Graph (sub-tahap 10.S).
 * Fokus: struktur kosong, satu node, node terakhir, hapus subtree,
 * graph tak terhubung untuk shortestPath/BFS/Dijkstra.
 * Tidak melonggarkan assertion existing; hanya menambah cakupan.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { Tree, TreeNode } from '../src/structures/tree.js';
import { Graph } from '../src/structures/graph.js';

describe('Tree — kasus tepi (10.S)', () => {
  it('tree kosong: getAllIds, toArray, getPathTo, getSubtree konsisten', () => {
    const t = new Tree();
    assert.deepEqual(t.getAllIds(), []);
    assert.deepEqual(t.toArray(), []);
    assert.equal(t.getPathTo('x'), null);
    assert.deepEqual(t.getSubtree('x'), []);
    assert.equal(t.search('x'), null);
  });

  it('satu node: path ke root, subtree, dan delete root', () => {
    const t = new Tree();
    t.insert(null, new TreeNode('r', { name: 'Root' }));
    assert.deepEqual(t.getPathTo('r'), ['r']);
    assert.deepEqual(t.getSubtree('r').map(n => n.id), ['r']);
    assert.equal(t.size(), 1);
    assert.equal(t.delete('r'), true);
    assert.equal(t.isEmpty(), true);
  });

  it('delete subtree node terakhir anak (last child) menghapus subtree tanpa menyisakan sibling rusak', () => {
    const t = new Tree();
    t.insert(null, new TreeNode('r'));
    t.insert('r', new TreeNode('a'));
    t.insert('r', new TreeNode('b'));
    t.insert('r', new TreeNode('c'));
    t.insert('a', new TreeNode('a1'));
    t.insert('a', new TreeNode('a2'));

    // hapus anak terakhir (c) lalu pastikan sibling a,b tetap utuh
    assert.equal(t.delete('c'), true);
    const childIds = t.search('r').children.map(n => n.id);
    assert.deepEqual(childIds, ['a', 'b']);

    // hapus node 'a' (punya 2 anak) -> subtree hilang, 'b' sisa
    assert.equal(t.delete('a'), true);
    assert.equal(t.search('a1'), null);
    assert.equal(t.search('a2'), null);
    assert.deepEqual(t.search('r').children.map(n => n.id), ['b']);
    assert.equal(t.size(), 2); // r, b
  });

  it('urutan DFS pre-order dan BFS level-order deterministik (insertion order)', () => {
    const t = new Tree();
    t.insert(null, new TreeNode('r'));
    t.insert('r', new TreeNode('a'));
    t.insert('r', new TreeNode('b'));
    t.insert('a', new TreeNode('a1'));
    t.insert('a', new TreeNode('a2'));

    const dfs = [];
    t.dfs((n) => dfs.push(n.id));
    assert.deepEqual(dfs, ['r', 'a', 'a1', 'a2', 'b']);

    const bfs = [];
    t.bfs((n) => bfs.push(n.id));
    assert.deepEqual(bfs, ['r', 'a', 'b', 'a1', 'a2']);
  });

  it('depth tree bercabang tak seimbang = kedalaman maksimum', () => {
    const t = new Tree();
    t.insert(null, new TreeNode('r'));
    t.insert('r', new TreeNode('a'));
    t.insert('r', new TreeNode('b'));
    t.insert('a', new TreeNode('a1'));
    t.insert('a1', new TreeNode('a1x'));
    // path terpanjang: r -> a -> a1 -> a1x = 4
    assert.equal(t.depth(), 4);
  });
});

describe('Graph — kasus tepi & ketidakterhubungan (10.S)', () => {
  it('graph kosong: getAllNodeIds, getNeighbors, shortestPath = null', () => {
    const g = new Graph();
    assert.deepEqual(g.getAllNodeIds(), []);
    assert.deepEqual(g.getNeighbors('x'), []);
    assert.equal(g.hasNode('x'), false);
    assert.equal(g.shortestPath('a', 'b'), null);
    assert.equal(g.isEmpty(), true);
  });

  it('satu node: shortestPath(start==end) = {distance:0, path:[start]}', () => {
    const g = new Graph();
    g.addNode('A');
    assert.deepEqual(g.shortestPath('A', 'A'), { distance: 0, path: ['A'] });
    assert.equal(g.size(), 1);
  });

  it('shortestPath ke node tak terjangkau (graph tak terhubung) = null', () => {
    const g = new Graph();
    g.addNode('A').addNode('B').addNode('C');
    g.addEdge('A', 'B', 1);
    // C terisolasi
    assert.equal(g.shortestPath('A', 'C'), null);
    assert.equal(g.shortestPath('C', 'A'), null);
  });

  it('BFS pada graph tak terhubung hanya mengunjungi komponen start', () => {
    const g = new Graph();
    g.addNode('A').addNode('B').addNode('X').addNode('Y');
    g.addEdge('A', 'B', 1);
    g.addEdge('X', 'Y', 1);
    const visited = [];
    g.bfs('A', (n) => visited.push(n.id));
    assert.deepEqual(visited.sort(), ['A', 'B']);
    assert.equal(visited.includes('X'), false);
  });

  it('Dijkstra graph tak terhubung: dist node lain = Infinity', () => {
    const g = new Graph();
    g.addNode('A').addNode('B').addNode('Z');
    g.addEdge('A', 'B', 2);
    const { dist, prev } = g.dijkstra('A');
    assert.equal(dist.get('A'), 0);
    assert.equal(dist.get('B'), 2);
    assert.equal(dist.get('Z'), Infinity);
    assert.equal(Graph.pathTo(prev, 'Z', 'A'), null);
  });

  it('shortestPath memilih jalur lebih pendek (bobot) bukan jalur langsung', () => {
    const g = new Graph();
    g.addNode('A').addNode('B').addNode('C');
    g.addEdge('A', 'B', 3);
    g.addEdge('B', 'C', 5);
    g.addEdge('A', 'C', 10);
    const sp = g.shortestPath('A', 'C');
    assert.equal(sp.distance, 8);
    assert.deepEqual(sp.path, ['A', 'B', 'C']);
  });

  it('removeNode node terakhir -> graph kosong, size 0', () => {
    const g = new Graph();
    g.addNode('only');
    assert.equal(g.removeNode('only'), true);
    assert.equal(g.size(), 0);
    assert.equal(g.isEmpty(), true);
    assert.deepEqual(g.getAllNodeIds(), []);
  });

  it('getNeighbors mengembalikan tetangga sesuai urutan insertion', () => {
    const g = new Graph();
    g.addNode('A').addNode('B').addNode('C').addNode('D');
    g.addEdge('A', 'B', 1);
    g.addEdge('A', 'C', 2);
    g.addEdge('A', 'D', 3);
    const neighbors = g.getNeighbors('A').map(n => n.neighborId);
    assert.deepEqual(neighbors, ['B', 'C', 'D']);
  });
});
