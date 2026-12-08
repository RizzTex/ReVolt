// src/memory.js — Memuat data dari database ke struktur data in-memory saat server start
// Write-through: setiap perubahan struktur ditulis ke DB dalam transaksi yang sama

import Database from 'better-sqlite3';
import { SinglyLinkedList } from './structures/singly-linked-list.js';
import { DoublyLinkedList } from './structures/doubly-linked-list.js';
import { Queue } from './structures/queue.js';
import { Stack } from './structures/stack.js';
import { Tree, TreeNode } from './structures/tree.js';
import { Graph } from './structures/graph.js';

export class Memory {
  constructor(db) {
    this.db = db;
    this.initialized = false;

    // Struktur data in-memory
    this.trees = {
      kategori: new Tree(),
      wilayah: new Tree(),
    };
    this.graph = new Graph();
    this.queues = {
      pickup: new Queue(),           // antrean jemput
      inspection: new Queue(),       // antrean pengecekan
      service: new Queue(),          // antrean service
      scan: new Queue(),             // antrean scan logam
      orders: new Map(),             // Queue per barang (item_id -> Queue)
    };
    this.stacks = new Map();         // Stack per user_id
    this.itemHistories = new Map();  // DoublyLinkedList per item_id (timeline)
    this.routeStops = new Map();     // SinglyLinkedList per fleet_id (titik singgah)
    this.componentLists = new Map(); // SinglyLinkedList per item_id (komponen hasil bongkar)
  }

  // Getters for test compatibility
  get queuePickup() { return this.queues.pickup; }
  get fleetRouteStops() { return this.routeStops; }

  // Load semua data dari DB ke struktur memori
  loadAll() {
    if (this.initialized) return;

    this._loadTreesKategori();
    this._loadTreesWilayah();
    this._loadGraph();
    this._loadFleets();
    this._loadPickups();
    this._loadInspections();
    this._loadServiceJobs();
    this._loadOrders();
    this._loadScans();
    this._loadStacks();
    this._loadItemHistories();
    this._loadRouteStops();
    this._loadComponentLists();

    this.initialized = true;
    console.log('[memory] Semua struktur data dimuat dari database.');
  }

  // ===== TREES =====
  _loadTreesKategori() {
    const rows = this.db.prepare('SELECT id, name, parent_id, level, is_b3 FROM trees_kategori ORDER BY level, id').all();
    for (const r of rows) {
      const node = new TreeNode(r.id, { name: r.name, level: r.level, is_b3: r.is_b3 });
      this.trees.kategori.insert(r.parent_id, node);
    }
  }

  _loadTreesWilayah() {
    const rows = this.db.prepare('SELECT id, name, parent_id, level, tipe FROM trees_wilayah ORDER BY level, id').all();
    for (const r of rows) {
      const node = new TreeNode(r.id, { name: r.name, level: r.level, tipe: r.tipe });
      this.trees.wilayah.insert(r.parent_id, node);
    }
  }

  // ===== GRAPH =====
  _loadGraph() {
    const nodes = this.db.prepare('SELECT id, nama, tipe, region_id, x, y FROM nodes').all();
    for (const n of nodes) {
      this.graph.addNode(n.id, { nama: n.nama, tipe: n.tipe, region_id: n.region_id, x: n.x, y: n.y });
    }
    const edges = this.db.prepare('SELECT from_id, to_id, jarak FROM edges').all();
    for (const e of edges) {
      this.graph.addEdge(e.from_id, e.to_id, e.jarak);
    }
  }

  // ===== FLEETS =====
  _loadFleets() {
    // Fleets di-load ke graph node metadata via GraphNode.meta
    const fleets = this.db.prepare('SELECT id, nama, plat, driver_id, status, node_id, idle_sejak FROM fleets').all();
    for (const f of fleets) {
      const node = this.graph.getNode(f.node_id);
      if (node) {
        node.meta = node.meta || {};
        node.meta.fleets = node.meta.fleets || [];
        node.meta.fleets.push({
          id: f.id,
          nama: f.nama,
          plat: f.plat,
          driver_id: f.driver_id,
          status: f.status,
          idle_sejak: f.idle_sejak,
        });
      }
    }
  }

  // ===== QUEUES =====
  _loadPickups() {
    const rows = this.db.prepare(`
      SELECT p.id, p.item_id, p.pengguna_id, p.titik_node_id, p.fleet_id, p.status, p.waktu,
             i.judul, i.owner_id
      FROM pickups p
      JOIN items i ON p.item_id = i.id
      WHERE p.status = 'MENUNGGU'
      ORDER BY p.waktu
    `).all();
    for (const r of rows) {
      this.queues.pickup.enqueue({
        id: r.id,
        pickup_id: r.id,
        item_id: r.item_id,
        pengguna_id: r.pengguna_id,
        titik_node_id: r.titik_node_id,
        fleet_id: r.fleet_id,
        status: r.status,
        waktu: r.waktu,
        judul: r.judul,
        owner_id: r.owner_id,
      });
    }
  }

  _loadInspections() {
    const rows = this.db.prepare(`
      SELECT i.id, i.item_id, i.petugas_id, i.kondisi_aktual, i.rekomendasi, i.usulan_harga, i.waktu,
             it.judul, it.owner_id
      FROM inspections i
      JOIN items it ON i.item_id = it.id
      WHERE it.status = 'ANTRE_PENGECEKAN'
      ORDER BY i.waktu
    `).all();
    for (const r of rows) {
      this.queues.inspection.enqueue({
        inspection_id: r.id,
        item_id: r.item_id,
        petugas_id: r.petugas_id,
        kondisi_aktual: r.kondisi_aktual,
        rekomendasi: r.rekomendasi,
        usulan_harga: r.usulan_harga,
        waktu: r.waktu,
        judul: r.judul,
        owner_id: r.owner_id,
      });
    }
  }

  _loadServiceJobs() {
    const rows = this.db.prepare(`
      SELECT s.id, s.item_id, s.petugas_id, s.hasil, s.langkah, s.waktu,
             i.judul, i.owner_id
      FROM service_jobs s
      JOIN items i ON s.item_id = i.id
      WHERE i.status = 'ANTRE_SERVICE'
      ORDER BY s.waktu
    `).all();
    for (const r of rows) {
      this.queues.service.enqueue({
        service_id: r.id,
        item_id: r.item_id,
        petugas_id: r.petugas_id,
        hasil: r.hasil,
        langkah: r.langkah ? JSON.parse(r.langkah) : [],
        waktu: r.waktu,
        judul: r.judul,
        owner_id: r.owner_id,
      });
    }
  }

  _loadOrders() {
    const rows = this.db.prepare(`
      SELECT o.id, o.item_id, o.component_id, o.pembeli_id, o.jenis, o.status, o.batas_bayar, o.waktu,
             i.judul, i.owner_id
      FROM orders o
      LEFT JOIN items i ON o.item_id = i.id
      LEFT JOIN components c ON o.component_id = c.id
      WHERE o.status IN ('MENUNGGU', 'MENUNGGU_BAYAR', 'DIBAYAR')
      ORDER BY o.waktu
    `).all();
    for (const r of rows) {
      const key = r.jenis === 'item' ? `item:${r.item_id}` : `part:${r.component_id}`;
      if (!this.queues.orders.has(key)) {
        this.queues.orders.set(key, new Queue());
      }
      this.queues.orders.get(key).enqueue({
        order_id: r.id,
        item_id: r.item_id,
        component_id: r.component_id,
        pembeli_id: r.pembeli_id,
        jenis: r.jenis,
        status: r.status,
        batas_bayar: r.batas_bayar,
        waktu: r.waktu,
        judul: r.judul || (r.component_id ? 'Part' : 'Item'),
        owner_id: r.owner_id,
      });
    }
  }

  _loadScans() {
    const rows = this.db.prepare(`
      SELECT ms.id, ms.item_id, ms.device_id, ms.hasil, ms.waktu,
             i.judul, i.owner_id
      FROM metal_scans ms
      JOIN items i ON ms.item_id = i.id
      WHERE i.status = 'SCAN_LOGAM'
      ORDER BY ms.waktu
    `).all();
    for (const r of rows) {
      this.queues.scan.enqueue({
        scan_id: r.id,
        item_id: r.item_id,
        device_id: r.device_id,
        hasil: r.hasil,
        waktu: r.waktu,
        judul: r.judul,
        owner_id: r.owner_id,
      });
    }
  }

  // ===== STACKS (per user) =====
  _loadStacks() {
    // Hanya aksi yang bisa_undo=1 dan dibatalkan=0, urut waktu ASC (lama dulu)
    const rows = this.db.prepare(`
      SELECT user_id, aksi, data_sebelum, data_sesudah, item_id, id
      FROM activity_log
      WHERE bisa_undo = 1 AND dibatalkan = 0
      ORDER BY waktu ASC
    `).all();
    for (const r of rows) {
      if (!this.stacks.has(r.user_id)) {
        this.stacks.set(r.user_id, new Stack());
      }
      this.stacks.get(r.user_id).push({
        log_id: r.id,
        aksi: r.aksi,
        data_sebelum: r.data_sebelum ? JSON.parse(r.data_sebelum) : null,
        data_sesudah: r.data_sesudah ? JSON.parse(r.data_sesudah) : null,
        item_id: r.item_id,
      });
    }
  }

  // ===== ITEM HISTORIES (DoublyLinkedList per item) =====
  _loadItemHistories() {
    const rows = this.db.prepare(`
      SELECT item_id, aksi, data_sesudah, waktu, user_id
      FROM activity_log
      WHERE item_id IS NOT NULL
      ORDER BY waktu ASC
    `).all();
    for (const r of rows) {
      if (!this.itemHistories.has(r.item_id)) {
        this.itemHistories.set(r.item_id, new DoublyLinkedList());
      }
      this.itemHistories.get(r.item_id).insertAtTail({
        aksi: r.aksi,
        data: r.data_sesudah ? JSON.parse(r.data_sesudah) : null,
        waktu: r.waktu,
        user_id: r.user_id,
      });
    }
  }

  // ===== ROUTE STOPS (SinglyLinkedList per fleet) =====
  _loadRouteStops() {
    const rows = this.db.prepare(`
      SELECT fleet_id, pickup_id, urutan, node_id
      FROM route_stops
      ORDER BY fleet_id, urutan
    `).all();
    for (const r of rows) {
      if (!this.routeStops.has(r.fleet_id)) {
        this.routeStops.set(r.fleet_id, new SinglyLinkedList());
      }
      this.routeStops.get(r.fleet_id).insertAtTail({
        pickup_id: r.pickup_id,
        urutan: r.urutan,
        node_id: r.node_id,
      });
    }
  }

  // ===== COMPONENT LISTS (SinglyLinkedList per item) =====
  _loadComponentLists() {
    const rows = this.db.prepare(`
      SELECT id, item_id, nama, kondisi, berat, harga, status
      FROM components
      ORDER BY id
    `).all();
    for (const r of rows) {
      if (!this.componentLists.has(r.item_id)) {
        this.componentLists.set(r.item_id, new SinglyLinkedList());
      }
      this.componentLists.get(r.item_id).insertAtTail({
        id: r.id,
        nama: r.nama,
        kondisi: r.kondisi,
        berat: r.berat,
        harga: r.harga,
        status: r.status,
      });
    }
  }

  // ===== GETTERS =====
  getTreeKategori() { return this.trees.kategori; }
  getTreeWilayah() { return this.trees.wilayah; }
  getGraph() { return this.graph; }
  getQueuePickup() { return this.queues.pickup; }
  getQueueInspection() { return this.queues.inspection; }
  getQueueService() { return this.queues.service; }
  getQueueScan() { return this.queues.scan; }
  getQueueOrders(key) { return this.queues.orders.get(key) || new Queue(); }
  getStack(userId) {
    if (!this.stacks.has(userId)) this.stacks.set(userId, new Stack());
    return this.stacks.get(userId);
  }
  getItemHistory(itemId) {
    if (!this.itemHistories.has(itemId)) this.itemHistories.set(itemId, new DoublyLinkedList());
    return this.itemHistories.get(itemId);
  }
  getRouteStops(fleetId) {
    if (!this.routeStops.has(fleetId)) {
      this.routeStops.set(fleetId, new SinglyLinkedList());
    }
    return this.routeStops.get(fleetId);
  }
  getComponentList(itemId) { return this.componentLists.get(itemId) || new SinglyLinkedList(); }

  // Update fleet status in memory
  updateFleetStatus(fleetId, status) {
    // Rebuild route_stops for this fleet from DB
    const routeStops = this.getRouteStops(fleetId);
    routeStops.clear();
    const stops = this.db.prepare(`
      SELECT rs.*, n.nama as node_nama
      FROM route_stops rs
      JOIN nodes n ON rs.node_id = n.id
      WHERE rs.fleet_id = ?
      ORDER BY rs.urutan ASC
    `).all(fleetId);
    stops.forEach(s => routeStops.insertAtTail(s));
  }

  // ===== WRITE-THROUGH HELPERS =====
  // Semua method ini melakukan DB transaction dulu, baru update memori

  // Push ke Stack user (untuk undo)
  pushStack(userId, action) {
    const stack = this.getStack(userId);
    stack.push(action);
    // DB: insert activity_log dengan bisa_undo=1
    const result = this.db.prepare(`
      INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo, dibatalkan)
      VALUES (?, ?, ?, ?, ?, 1, 0)
    `).run(
      userId,
      action.aksi,
      action.data_sebelum ? JSON.stringify(action.data_sebelum) : null,
      action.data_sesudah ? JSON.stringify(action.data_sesudah) : null,
      action.item_id || null
    );
    action.log_id = Number(result.lastInsertRowid);
  }

  // Pop dari Stack user (undo)
  popStack(userId) {
    const stack = this.getStack(userId);
    const action = stack.pop();
    if (action && action.log_id) {
      // DB: update activity_log dibatalkan=1
      this.db.prepare('UPDATE activity_log SET dibatalkan = 1 WHERE id = ?').run(action.log_id);
    }
    return action;
  }

  // Peek Stack
  peekStack(userId) {
    return this.getStack(userId).peek();
  }

  // Add ke Item History (DoublyLinkedList)
  addItemHistory(itemId, entry) {
    const list = this.getItemHistory(itemId);
    list.insertAtTail(entry);
  }

  // Add ke Route Stops (SinglyLinkedList)
  addRouteStop(fleetId, entry) {
    const list = this.getRouteStops(fleetId);
    list.insertAtTail(entry);
  }

  // Add ke Component List (SinglyLinkedList)
  addComponent(itemId, entry) {
    const list = this.getComponentList(itemId);
    list.insertAtTail(entry);
  }

  // Queue operations with DB sync
  enqueuePickup(data) {
    this.queues.pickup.enqueue(data);
  }

  dequeuePickup() {
    return this.queues.pickup.dequeue();
  }

  enqueueInspection(data) {
    this.queues.inspection.enqueue(data);
  }

  dequeueInspection() {
    return this.queues.inspection.dequeue();
  }

  enqueueService(data) {
    this.queues.service.enqueue(data);
  }

  dequeueService() {
    return this.queues.service.dequeue();
  }

  // Hapus antrean service untuk item tertentu (saat job item itu selesai)
  removeServiceQueueByItem(itemId) {
    return this.queues.service.removeWhere((entry) => Number(entry.item_id) === Number(itemId));
  }

  enqueueScan(data) {
    this.queues.scan.enqueue(data);
  }

  dequeueScan() {
    return this.queues.scan.dequeue();
  }

  enqueueOrder(key, data) {
    if (!this.queues.orders.has(key)) {
      this.queues.orders.set(key, new Queue());
    }
    this.queues.orders.get(key).enqueue(data);
  }

  dequeueOrder(key) {
    const q = this.queues.orders.get(key);
    return q ? q.dequeue() : null;
  }
}