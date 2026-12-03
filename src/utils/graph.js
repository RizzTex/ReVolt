// src/utils/graph.js — Algoritma graph (Dijkstra, BFS, DFS)

/**
 * Dijkstra shortest path
 * @param {Graph} graph - instance Graph dari structures/graph.js
 * @param {string} start - node ID awal
 * @param {string} end - node ID tujuan
 * @returns {Object|null} { distance, path: [nodeId...] } atau null jika tidak ada jalur
 */
export function dijkstra(graph, start, end) {
  const nodes = graph.getAllNodeIds();
  if (!nodes.includes(start) || !nodes.includes(end)) return null;

  const distances = new Map();
  const previous = new Map();
  const visited = new Set();

  // Inisialisasi
  for (const nodeId of nodes) {
    distances.set(nodeId, Infinity);
    previous.set(nodeId, null);
  }
  distances.set(start, 0);

  // Priority queue sederhana (array + sort)
  const pq = [{ node: start, dist: 0 }];

  while (pq.length > 0) {
    // Ambil node dengan distance terkecil
    pq.sort((a, b) => a.dist - b.dist);
    const { node: current, dist } = pq.shift();

    if (visited.has(current)) continue;
    visited.add(current);

    if (current === end) break;

    const neighbors = graph.getNode(current).getNeighbors();
    for (const { neighborId, distance } of neighbors) {
      if (visited.has(neighborId)) continue;
      const alt = dist + distance;
      if (alt < distances.get(neighborId)) {
        distances.set(neighborId, alt);
        previous.set(neighborId, current);
        pq.push({ node: neighborId, dist: alt });
      }
    }
  }

  // Rekonstruksi path
  if (distances.get(end) === Infinity) return null;

  const path = [];
  let current = end;
  while (current !== null) {
    path.unshift(current);
    current = previous.get(current);
  }

  return { distance: distances.get(end), path };
}

/**
 * BFS untuk mencari semua node yang terhubung
 */
export function bfs(graph, start) {
  const visited = new Set();
  const queue = [start];
  const order = [];

  while (queue.length > 0) {
    const node = queue.shift();
    if (visited.has(node)) continue;
    visited.add(node);
    order.push(node);

    const neighbors = graph.getNeighbors(node);
    for (const { node: n } of neighbors) {
      if (!visited.has(n)) queue.push(n);
    }
  }

  return order;
}

/**
 * DFS untuk topological sort (pada DAG)
 */
export function dfsTopological(graph) {
  const visited = new Set();
  const result = [];

  function visit(nodeId) {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const neighbors = graph.getNeighbors(nodeId);
    for (const { node: n } of neighbors) {
      visit(n);
    }
    result.push(nodeId);
  }

  const nodes = graph.getAllNodes();
  for (const nodeId of nodes.keys()) {
    visit(nodeId);
  }

  return result.reverse();
}

/**
 * Cek apakah graph memiliki cycle (menggunakan DFS)
 */
export function hasCycle(graph) {
  const visited = new Set();
  const recStack = new Set();

  function dfs(nodeId) {
    visited.add(nodeId);
    recStack.add(nodeId);

    const neighbors = graph.getNeighbors(nodeId);
    for (const { node: n } of neighbors) {
      if (!visited.has(n)) {
        if (dfs(n)) return true;
      } else if (recStack.has(n)) {
        return true;
      }
    }

    recStack.delete(nodeId);
    return false;
  }

  const nodes = graph.getAllNodes();
  for (const nodeId of nodes.keys()) {
    if (!visited.has(nodeId)) {
      if (dfs(nodeId)) return true;
    }
  }

  return false;
}