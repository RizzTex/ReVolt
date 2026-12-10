// src/services/pickups.js — Service untuk penjemputan & routing armada

const PICKUP_STATUS_RANK = {
  MENUNGGU: 0,
  DITUGASKAN: 1,
  MENUJU_LOKASI: 2,
  BARANG_DIAMBIL: 3,
  MENUJU_POSKO: 4,
  TIBA_DI_POSKO: 5,
};

class PickupsService {
  constructor(db, memory) {
    this.db = db;
    this.memory = memory;
    this.movementInterval = null; // Interval untuk simulasi gerakan armada
    this._poskoNodeId = null; // Cache untuk posko node_id
  }

  // ==========================================
  // Helper: Get posko node_id (P1)
  // ==========================================
  _getPoskoNodeId() {
    if (!this._poskoNodeId) {
      const posko = this.db.prepare("SELECT id FROM nodes WHERE tipe = 'posko' LIMIT 1").get();
      if (!posko) throw new Error('Posko tidak ditemukan');
      this._poskoNodeId = posko.id;
    }
    return this._poskoNodeId;
  }

  // ==========================================
  // Helper: Cari armada IDLE terdekat ke titik pickup (SPEC 6.1)
  // Menggunakan Dijkstra dari setiap armada IDLE, pilih jarak minimum.
  // Tie-break: armada dengan idle_sejak paling lama (terlama).
  // ==========================================
  _findNearestIdleFleet(titikNodeId) {
    const graph = this.memory.getGraph();
    const idleFleets = this.db.prepare('SELECT * FROM fleets WHERE status = ?').all('IDLE');
    
    let bestFleet = null;
    let bestDistance = Infinity;
    let bestIdleSejak = null;
    
    for (const fleet of idleFleets) {
      const route = graph.shortestPath(fleet.node_id, titikNodeId);
      if (!route || route.distance === Infinity) continue;
      
      if (route.distance < bestDistance || 
          (route.distance === bestDistance && fleet.idle_sejak && 
           (!bestIdleSejak || fleet.idle_sejak < bestIdleSejak))) {
        bestFleet = fleet;
        bestDistance = route.distance;
        bestIdleSejak = fleet.idle_sejak;
      }
    }
    
    return bestFleet ? { fleet: bestFleet, distance: bestDistance } : null;
  }

  // ==========================================
  // FLEET MOVEMENT SIMULATION (Tahap 4)
  // ==========================================
  startFleetMovement() {
    // Hentikan interval yang sudah ada jika ada
    if (this.movementInterval) {
      clearInterval(this.movementInterval);
    }
    
    // Setiap 3 detik, pindahkan armada yang BERTUGAS ke node berikutnya
    this.movementInterval = setInterval(() => {
      this.moveFleetsOneStep();
    }, 3000);
  }

  stopFleetMovement() {
    if (this.movementInterval) {
      clearInterval(this.movementInterval);
      this.movementInterval = null;
    }
  }

  // ==========================================
  // Helper: Finalisasi pickup saat tiba di posko
  // ==========================================
  _finalizePickupAtPosko(pickupId, fleetId = null) {
    this.db.prepare(`
      UPDATE pickups
      SET status = 'TIBA_DI_POSKO', updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status != 'DIBATALKAN'
    `).run(pickupId);
    if (fleetId != null) {
      this.db.prepare('DELETE FROM route_stops WHERE pickup_id = ? AND fleet_id = ?').run(pickupId, fleetId);
    } else {
      this.db.prepare('DELETE FROM route_stops WHERE pickup_id = ?').run(pickupId);
    }
  }

  moveFleetsOneStep() {
    // Ambil semua armada yang status BERTUGAS
    const activeFleets = this.db.prepare('SELECT * FROM fleets WHERE status = ?').all('BERTUGAS');
    
    const poskoNodeId = this._getPoskoNodeId();
    let anyFleetCompleted = false;
    
    for (const fleet of activeFleets) {
      const routeStops = this.db.prepare(`
        SELECT rs.*, n.nama as node_nama, n.x, n.y, n.lat, n.lng
        FROM route_stops rs
        JOIN nodes n ON rs.node_id = n.id
        WHERE rs.fleet_id = ?
        ORDER BY rs.urutan ASC
      `).all(fleet.id);
      
      if (routeStops.length === 0) {
        const lingeringPickups = this.db.prepare(`
          SELECT id FROM pickups
          WHERE fleet_id = ? AND status NOT IN ('TIBA_DI_POSKO', 'DIBATALKAN')
        `).all(fleet.id);
        const trxClose = this.db.transaction(() => {
          for (const lp of lingeringPickups) {
            this._finalizePickupAtPosko(lp.id, fleet.id);
          }
          this.db.prepare('UPDATE fleets SET status = ?, idle_sejak = CURRENT_TIMESTAMP WHERE id = ?')
            .run('IDLE', fleet.id);
        });
        trxClose();
        this.memory.updateFleetStatus(fleet.id, 'IDLE');
        anyFleetCompleted = true;
        continue;
      }
      
      const nextStop = routeStops[0];
      if (!nextStop) continue;
      
      // Ambil pickup terkait (semua route_stops armada ini punya pickup_id yang sama)
      const pickup = this.db.prepare('SELECT * FROM pickups WHERE id = ?').get(nextStop.pickup_id);
      if (!pickup) continue;
      
      const currentNode = fleet.node_id;
      const newNode = nextStop.node_id;
      const isArrivalAtPickup = (newNode === pickup.titik_node_id);
      const isDepartureFromPickup = (currentNode === pickup.titik_node_id && !isArrivalAtPickup);
      const isArrivalAtPosko = (newNode === poskoNodeId);
      
      // Pindahkan armada ke node berikutnya
      const trx = this.db.transaction(() => {
        // Update posisi armada
        this.db.prepare('UPDATE fleets SET node_id = ? WHERE id = ?')
          .run(newNode, fleet.id);
        
        // Log posisi ke fleet_positions
        this.db.prepare(`
          INSERT INTO fleet_positions (fleet_id, node_id)
          VALUES (?, ?)
        `).run(fleet.id, newNode);
        
        // Hapus route_stop yang sudah dilewati
        this.db.prepare('DELETE FROM route_stops WHERE id = ?').run(nextStop.id);
        
        // Cek apakah ini node terakhir (posko P1)
        const remainingStops = this.db.prepare('SELECT * FROM route_stops WHERE fleet_id = ?').all(fleet.id);
        
        // Auto-advance pickup status berdasarkan milestone (SPEC 6.3), monoton naik
        let newPickupStatus = pickup.status;
        
        if (isArrivalAtPickup) {
          // Tiba di titik pickup: DITUGASKAN/MENUJU_LOKASI -> BARANG_DIAMBIL
          if (['DITUGASKAN', 'MENUJU_LOKASI'].includes(pickup.status)) {
            newPickupStatus = 'BARANG_DIAMBIL';
          }
        } else if (isDepartureFromPickup) {
          // Berangkat dari titik pickup: BARANG_DIAMBIL -> MENUJU_POSKO
          if (pickup.status === 'BARANG_DIAMBIL') {
            newPickupStatus = 'MENUJU_POSKO';
          }
        } else if (pickup.status === 'DITUGASKAN') {
          // Gerakan pertama: DITUGASKAN -> MENUJU_LOKASI
          newPickupStatus = 'MENUJU_LOKASI';
        }
        
        const oldRank = PICKUP_STATUS_RANK[pickup.status] ?? -1;
        const newRank = PICKUP_STATUS_RANK[newPickupStatus] ?? -1;
        if (pickup.status !== 'DIBATALKAN' && newRank > oldRank) {
          this.db.prepare('UPDATE pickups SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
            .run(newPickupStatus, pickup.id);
        }
        
        // Jika sampai di posko (node terakhir)
        if (remainingStops.length === 0 && isArrivalAtPosko) {
          // Armada sampai di posko, reset status
          this.db.prepare('UPDATE fleets SET status = ?, idle_sejak = CURRENT_TIMESTAMP WHERE id = ?')
            .run('IDLE', fleet.id);
          
          // Pickup status -> TIBA_DI_POSKO
          this._finalizePickupAtPosko(pickup.id, fleet.id);
          
          anyFleetCompleted = true;
        }
      });
      trx();
      
      // Update memori
      const memoryRouteStops = this.memory.getRouteStops(fleet.id);
      if (!memoryRouteStops.isEmpty()) {
        memoryRouteStops.deleteAt(0);
        if (memoryRouteStops.isEmpty()) {
          // Armada selesai, update status di memori
          this.memory.updateFleetStatus(fleet.id, 'IDLE');
        }
      }
    }
    
    // Jika ada armada yang selesai tugas, coba auto-assign antrean (SPEC skenario 5)
    if (anyFleetCompleted) {
      this._autoAssignForQueue();
    }
  }

  // ==========================================
  // Internal: Auto-assign untuk antrean saat armada jadi IDLE (SPEC 6.1)
  // Dipanggil setelah armada selesai tugas. Mencari armada IDLE terdekat untuk
  // pickup terdepan di antrean.
  // ==========================================
  _autoAssignForQueue() {
    // Ambil admin user untuk activity_log (user_id = 1 adalah admin default)
    const admin = this.db.prepare('SELECT id FROM users WHERE role = ? LIMIT 1').get('admin');
    if (!admin) return;
    
    const queue = this.memory.getQueuePickup();
    let results = [];
    
    while (!queue.isEmpty()) {
      const pickup = queue.front();
      const nearest = this._findNearestIdleFleet(pickup.titik_node_id);
      
      if (!nearest) {
        // Tidak ada armada IDLE yang bisa dijangkau, berhenti
        break;
      }
      
      try {
        const result = this.assignFleet(admin.id, pickup.pickup_id, nearest.fleet.id);
        results.push({ pickup_id: pickup.pickup_id, fleet_id: nearest.fleet.id, success: true });
        queue.dequeue(); // hapus dari antrean
      } catch (e) {
        results.push({ pickup_id: pickup.pickup_id, fleet_id: nearest.fleet.id, success: false, error: e.message });
        // Jika gagal, jangan dequeue - biarkan di antrean untuk dicoba lagi nanti
        break;
      }
    }
    
    return results;
  }

  // ==========================================
  // Helper 10C: ambil tugas aktif + route_stops untuk satu armada.
  // penggunaId opsional -> batasi pickup ke milik pengguna tsb (anti-bocor).
  // ==========================================
  _fleetTask(fleet, penggunaId = null) {
    const ownerFilter = penggunaId != null ? 'AND p.pengguna_id = ?' : '';
    const args = penggunaId != null ? [fleet.id, penggunaId] : [fleet.id];

    const pickup = this.db.prepare(`
      SELECT p.*, i.judul as item_judul, u.name as pengguna_nama,
             tn.nama as tujuan_nama, tn.x as tujuan_x, tn.y as tujuan_y, tn.lat as tujuan_lat, tn.lng as tujuan_lng
      FROM pickups p
      JOIN items i ON p.item_id = i.id
      JOIN users u ON p.pengguna_id = u.id
      JOIN nodes tn ON p.titik_node_id = tn.id
      WHERE p.fleet_id = ? AND p.status NOT IN ('DIBATALKAN', 'TIBA_DI_POSKO') ${ownerFilter}
      ORDER BY p.waktu DESC
      LIMIT 1
    `).get(...args);

    let routeStops = [];
    if (pickup) {
      routeStops = this.db.prepare(`
        SELECT rs.id, rs.urutan, rs.node_id, n.nama as node_nama, n.x, n.y, n.lat, n.lng
        FROM route_stops rs
        JOIN nodes n ON rs.node_id = n.id
        WHERE rs.fleet_id = ? AND rs.pickup_id = ?
        ORDER BY rs.urutan ASC
      `).all(fleet.id, pickup.id);
    }

    return {
      id: fleet.id,
      nama: fleet.nama,
      plat: fleet.plat,
      status: fleet.status,
      node_id: fleet.node_id,
      driver_id: fleet.driver_id,
      idle_sejak: fleet.idle_sejak,
      node_nama: fleet.node_nama ?? null,
      x: fleet.x ?? null,
      y: fleet.y ?? null,
      pickup: pickup ? {
        id: pickup.id,
        item_id: pickup.item_id,
        item_judul: pickup.item_judul,
        pengguna_id: pickup.pengguna_id,
        pengguna_nama: pickup.pengguna_nama,
        titik_node_id: pickup.titik_node_id,
        tujuan_nama: pickup.tujuan_nama,
        status: pickup.status,
      } : null,
      route_stops: routeStops,
    };
  }

  // Get fleet positions for driver (Tahap 4 + 10C: node coords, pickup, route)
  getFleetPositions(driverId) {
    const fleet = this.db.prepare(`
      SELECT f.*, n.nama as node_nama, n.x, n.y, n.lat, n.lng
      FROM fleets f
      JOIN nodes n ON f.node_id = n.id
      WHERE f.driver_id = ?
    `).get(driverId);
    if (!fleet) return null;

    const positions = this.db.prepare(`
      SELECT fp.*, n.nama as node_nama, n.x, n.y, n.lat, n.lng
      FROM fleet_positions fp
      JOIN nodes n ON fp.node_id = n.id
      WHERE fp.fleet_id = ?
      ORDER BY fp.waktu DESC
      LIMIT 20
    `).all(fleet.id);

    const task = this._fleetTask(fleet);

    return {
      fleet: {
        id: fleet.id,
        nama: fleet.nama,
        plat: fleet.plat,
        status: fleet.status,
        node_id: fleet.node_id,
        node_nama: fleet.node_nama,
        x: fleet.x,
        y: fleet.y,
      },
      current_position: positions[0] || null,
      history: positions,
      pickup: task.pickup,
      route_stops: task.route_stops,
    };
  }

  // List semua armada (admin) + posisi & tugas aktif (10C)
  getAllFleets() {
    const fleets = this.db.prepare(`
      SELECT f.*, n.nama as node_nama, n.x, n.y, n.lat, n.lng
      FROM fleets f
      JOIN nodes n ON f.node_id = n.id
      ORDER BY f.id
    `).all();
    return { fleets: fleets.map(f => this._fleetTask(f)) };
  }

  // ==========================================
  // 10C: Lacak armada milik pengguna.
  // Hanya armada yang ditugaskan ke pickup milik pengguna ini.
  // ==========================================
  getUserFleetTrackings(userId) {
    const rows = this.db.prepare(`
      SELECT DISTINCT fleet_id
      FROM pickups
      WHERE pengguna_id = ?
        AND fleet_id IS NOT NULL
        AND status NOT IN ('DIBATALKAN', 'TIBA_DI_POSKO')
    `).all(userId);

    const fleets = [];
    for (const row of rows) {
      const fleet = this.db.prepare(`
        SELECT f.*, n.nama as node_nama, n.x, n.y, n.lat, n.lng
        FROM fleets f
        JOIN nodes n ON f.node_id = n.id
        WHERE f.id = ?
      `).get(row.fleet_id);
      if (!fleet) continue;
      const task = this._fleetTask(fleet, userId);
      if (task.pickup) fleets.push(task);
    }
    return { fleets };
  }

  // ==========================================
  // 1. ASSIGN FLEET (Admin) - tugaskan armada ke pickup
  // POST /api/admin/pickups/:id/assign
  // ==========================================
  assignFleet(adminId, pickupId, fleetId) {
    const pickup = this.db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    if (!pickup) throw new Error('Pickup tidak ditemukan');
    if (pickup.status !== 'MENUNGGU') throw new Error(`Pickup status harus MENUNGGU, sekarang: ${pickup.status}`);

    const fleet = this.db.prepare('SELECT * FROM fleets WHERE id = ?').get(fleetId);
    if (!fleet) throw new Error('Armada tidak ditemukan');
    if (fleet.status !== 'IDLE') throw new Error(`Armada harus IDLE, sekarang: ${fleet.status}`);

    // Hitung rute lengkap: armada → pickup → posko (SPEC 6.2)
    const graph = this.memory.getGraph();
    const poskoNodeId = this._getPoskoNodeId();
    
    // Rute 1: posisi armada → titik pickup
    const route1 = graph.shortestPath(fleet.node_id, pickup.titik_node_id);
    if (!route1 || route1.distance === Infinity) {
      throw new Error('Tidak ada rute tersedia ke titik pickup');
    }
    
    // Rute 2: titik pickup → posko
    const route2 = graph.shortestPath(pickup.titik_node_id, poskoNodeId);
    if (!route2 || route2.distance === Infinity) {
      throw new Error('Tidak ada rute tersedia dari titik pickup ke posko');
    }
    
    // Gabungkan rute: skip node asal armada, skip node pickup duplikat
    const fullPath = [...route1.path, ...route2.path.slice(1)];
    const fullDistance = route1.distance + route2.distance;

    const trx = this.db.transaction(() => {
      // Tutup pickup non-terminal lain milik armada ini & bersihkan route_stops lama
      const lingering = this.db.prepare(`
        SELECT id FROM pickups
        WHERE fleet_id = ? AND id != ? AND status NOT IN ('TIBA_DI_POSKO', 'DIBATALKAN')
      `).all(fleetId, pickupId);
      for (const lp of lingering) {
        this._finalizePickupAtPosko(lp.id, fleetId);
      }
      this.db.prepare('DELETE FROM route_stops WHERE fleet_id = ?').run(fleetId);
      this.db.prepare('DELETE FROM route_stops WHERE pickup_id = ?').run(pickupId);

      // Update pickup
      this.db.prepare('UPDATE pickups SET fleet_id = ?, status = ?, waktu = CURRENT_TIMESTAMP WHERE id = ?')
        .run(fleetId, 'DITUGASKAN', pickupId);

      // Update fleet
      this.db.prepare('UPDATE fleets SET status = ? WHERE id = ?').run('BERTUGAS', fleetId);

      // Simpan route_stops (SinglyLinkedList) - rute lengkap armada → pickup → posko
      fullPath.forEach((nodeId, idx) => {
        if (idx === 0) return; // skip node asal (posisi armada)
        this.db.prepare(`
          INSERT INTO route_stops (fleet_id, pickup_id, urutan, node_id)
          VALUES (?, ?, ?, ?)
        `).run(fleetId, pickupId, idx, nodeId);
      });

      // Activity log
      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(adminId, 'ASSIGN_FLEET', JSON.stringify({ pickup_status: pickup.status, fleet_status: fleet.status }),
        JSON.stringify({ pickup_status: 'DITUGASKAN', fleet_status: 'BERTUGAS', route: fullPath, distance: fullDistance }), pickup.item_id);
    });
    trx();

    // Update memori
    this.memory.pushStack(adminId, {
      aksi: 'ASSIGN_FLEET',
      data_sebelum: { pickup_status: pickup.status, fleet_status: fleet.status },
      data_sesudah: { pickup_status: 'DITUGASKAN', fleet_status: 'BERTUGAS', route: fullPath, distance: fullDistance },
      item_id: pickup.item_id,
    });

    // Rebuild route_stops di memori
    const stops = this.memory.getRouteStops(fleetId);
    stops.clear();
    fullPath.forEach((nodeId, idx) => {
      if (idx === 0) return;
      stops.insertAtTail({ pickup_id: pickupId, urutan: idx, node_id: nodeId });
    });

    return this.getPickupById(pickupId);
  }

  // ==========================================
  // 2. DRIVER UPDATE STATUS (Driver)
  // PUT /api/driver/pickups/:id/status
  // ==========================================
  updatePickupStatus(driverId, pickupId, newStatus) {
    const validTransitions = {
      'DITUGASKAN': ['MENUJU_LOKASI'],
      'MENUJU_LOKASI': ['BARANG_DIAMBIL'],
      'BARANG_DIAMBIL': ['MENUJU_POSKO'],
      'MENUJU_POSKO': ['TIBA_DI_POSKO'],
    };

    const pickup = this.db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    if (!pickup) throw new Error('Pickup tidak ditemukan');
    if (pickup.fleet_id) {
      const fleet = this.db.prepare('SELECT driver_id FROM fleets WHERE id = ?').get(pickup.fleet_id);
      if (fleet && fleet.driver_id !== driverId) {
        throw new Error('Bukan armada Anda');
      }
    }

    if (!validTransitions[pickup.status]?.includes(newStatus)) {
      throw new Error(`Transisi status tidak valid: ${pickup.status} -> ${newStatus}`);
    }

    const trx = this.db.transaction(() => {
      this.db.prepare('UPDATE pickups SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(newStatus, pickupId);

      // Update fleet position jika sampai di node
      if (newStatus === 'TIBA_DI_POSKO') {
        const fleet = this.db.prepare('SELECT * FROM fleets WHERE id = ?').get(pickup.fleet_id);
        if (fleet) {
          this.db.prepare('DELETE FROM route_stops WHERE fleet_id = ? AND pickup_id = ?')
            .run(pickup.fleet_id, pickupId);
          this.db.prepare('UPDATE fleets SET node_id = ?, status = ? WHERE id = ?')
            .run('P1', 'IDLE', pickup.fleet_id); // P1 = posko
          this.db.prepare('UPDATE fleets SET idle_sejak = CURRENT_TIMESTAMP WHERE id = ?')
            .run(pickup.fleet_id);
        }
      }

      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(driverId, 'UPDATE_PICKUP_STATUS', JSON.stringify({ status: pickup.status }), JSON.stringify({ status: newStatus }), pickup.item_id);
    });
    trx();

    this.memory.pushStack(driverId, {
      aksi: 'UPDATE_PICKUP_STATUS',
      data_sebelum: { status: pickup.status },
      data_sesudah: { status: newStatus },
      item_id: pickup.item_id,
    });

    return this.getPickupById(pickupId);
  }

  // ==========================================
  // 3. GET PICKUP BY ID
  // ==========================================
  getPickupById(pickupId) {
    const pickup = this.db.prepare(`
      SELECT p.*, i.judul as item_judul, i.owner_id, u.name as pengguna_nama, f.nama as fleet_nama, f.plat
      FROM pickups p
      JOIN items i ON p.item_id = i.id
      JOIN users u ON p.pengguna_id = u.id
      LEFT JOIN fleets f ON p.fleet_id = f.id
      WHERE p.id = ?
    `).get(pickupId);

    if (!pickup) return null;

    const stops = this.db.prepare(`
      SELECT rs.*, n.nama as node_nama
      FROM route_stops rs
      JOIN nodes n ON rs.node_id = n.id
      WHERE rs.fleet_id = (SELECT fleet_id FROM pickups WHERE id = ?) AND rs.pickup_id = ?
      ORDER BY rs.urutan
    `).all(pickupId, pickupId);

    return { ...pickup, route_stops: stops };
  }

  // ==========================================
  // 10D-4: DRIVER ROUTE STOPS (Sisip & Hapus)
  // ==========================================
  _rebuildMemoryRouteStops(fleetId) {
    const list = this.memory.getRouteStops(fleetId);
    list.clear();
    const rows = this.db.prepare(`
      SELECT rs.id, rs.fleet_id, rs.pickup_id, rs.urutan, rs.node_id, n.nama as node_nama, n.x, n.y, n.lat, n.lng
      FROM route_stops rs
      JOIN nodes n ON rs.node_id = n.id
      WHERE rs.fleet_id = ?
      ORDER BY rs.urutan ASC, rs.id ASC
    `).all(fleetId);
    for (const r of rows) {
      list.insertAtTail({
        id: r.id,
        pickup_id: r.pickup_id,
        urutan: r.urutan,
        node_id: r.node_id,
        node_nama: r.node_nama,
      });
    }
    return rows;
  }

  addRouteStopForDriver(driverId, { pickup_id, node_id, posisi } = {}) {
    const fleet = this.db.prepare('SELECT * FROM fleets WHERE driver_id = ?').get(driverId);
    if (!fleet) {
      const err = new Error('Armada tidak ditemukan untuk driver ini');
      err.status = 404;
      throw err;
    }

    const pickupId = Number(pickup_id);
    if (!Number.isInteger(pickupId) || pickupId <= 0) {
      const err = new Error('pickup_id tidak valid');
      err.status = 400;
      throw err;
    }
    const pickup = this.db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    if (!pickup) {
      const err = new Error('Pickup tidak ditemukan');
      err.status = 404;
      throw err;
    }
    if (pickup.fleet_id !== fleet.id) {
      const err = new Error('Pickup bukan milik armada Anda');
      err.status = 403;
      throw err;
    }

    if (typeof node_id !== 'string' || !node_id.trim()) {
      const err = new Error('node_id wajib diisi');
      err.status = 400;
      throw err;
    }
    const node = this.db.prepare('SELECT id FROM nodes WHERE id = ?').get(node_id.trim());
    if (!node) {
      const err = new Error('Node tidak ditemukan');
      err.status = 404;
      throw err;
    }

    const existing = this.db.prepare(`
      SELECT id, urutan
      FROM route_stops
      WHERE fleet_id = ? AND pickup_id = ?
      ORDER BY urutan ASC, id ASC
    `).all(fleet.id, pickup.id);

    const maxPos = existing.length + 1;
    let targetPos = maxPos;
    if (posisi !== undefined && posisi !== null && posisi !== '') {
      const p = Number(posisi);
      if (!Number.isInteger(p) || p < 1 || p > maxPos) {
        const err = new Error(`posisi harus bilangan bulat 1..${maxPos}`);
        err.status = 400;
        throw err;
      }
      targetPos = p;
    }

    let stops;
    const trx = this.db.transaction(() => {
      this.db.prepare(`
        UPDATE route_stops
        SET urutan = urutan + 1
        WHERE fleet_id = ? AND pickup_id = ? AND urutan >= ?
      `).run(fleet.id, pickup.id, targetPos);

      this.db.prepare(`
        INSERT INTO route_stops (fleet_id, pickup_id, urutan, node_id)
        VALUES (?, ?, ?, ?)
      `).run(fleet.id, pickup.id, targetPos, node.id);

      // Resequence agar rapat 1..N dan sinkronkan SinglyLinkedList dalam transaksi yang sama
      const ordered = this.db.prepare(`
        SELECT id FROM route_stops
        WHERE fleet_id = ? AND pickup_id = ?
        ORDER BY urutan ASC, id ASC
      `).all(fleet.id, pickup.id);
      const upd = this.db.prepare('UPDATE route_stops SET urutan = ? WHERE id = ?');
      ordered.forEach((row, idx) => upd.run(idx + 1, row.id));

      stops = this._rebuildMemoryRouteStops(fleet.id);
    });
    trx();

    return stops;
  }

  deleteRouteStopForDriver(driverId, stopId) {
    const id = Number(stopId);
    if (!Number.isInteger(id) || id <= 0) {
      const err = new Error('ID titik singgah tidak valid');
      err.status = 400;
      throw err;
    }

    const fleet = this.db.prepare('SELECT * FROM fleets WHERE driver_id = ?').get(driverId);
    if (!fleet) {
      const err = new Error('Armada tidak ditemukan untuk driver ini');
      err.status = 404;
      throw err;
    }

    const stop = this.db.prepare(`
      SELECT rs.id, rs.fleet_id, rs.pickup_id, f.driver_id
      FROM route_stops rs
      JOIN fleets f ON rs.fleet_id = f.id
      WHERE rs.id = ?
    `).get(id);

    if (!stop) {
      const err = new Error('Titik singgah tidak ditemukan');
      err.status = 404;
      throw err;
    }
    if (stop.driver_id !== driverId || stop.fleet_id !== fleet.id) {
      const err = new Error('Titik singgah bukan milik armada Anda');
      err.status = 403;
      throw err;
    }

    let stops;
    const trx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM route_stops WHERE id = ? AND fleet_id = ?').run(id, fleet.id);

      const remaining = this.db.prepare(`
        SELECT id FROM route_stops
        WHERE fleet_id = ? AND pickup_id = ?
        ORDER BY urutan ASC, id ASC
      `).all(fleet.id, stop.pickup_id);
      const upd = this.db.prepare('UPDATE route_stops SET urutan = ? WHERE id = ?');
      remaining.forEach((row, idx) => upd.run(idx + 1, row.id));

      stops = this._rebuildMemoryRouteStops(fleet.id);
    });
    trx();

    return stops;
  }

  // ==========================================
  // 4. LIST PICKUPS (Admin)
  // GET /api/admin/pickups
  // ==========================================
  getAllPickups() {
    return this.db.prepare(`
      SELECT p.*, i.judul as item_judul, u.name as pengguna_nama, f.nama as fleet_nama, f.plat,
             n.nama as titik_nama
      FROM pickups p
      JOIN items i ON p.item_id = i.id
      JOIN users u ON p.pengguna_id = u.id
      LEFT JOIN fleets f ON p.fleet_id = f.id
      LEFT JOIN nodes n ON p.titik_node_id = n.id
      ORDER BY p.waktu DESC
    `).all();
  }

  // ==========================================
  // 5. GET PICKUP QUEUE (Admin)
  // GET /api/admin/pickups/queue
  // ==========================================
  getPickupQueue() {
    return this.memory.getQueuePickup().toArray();
  }

  // ==========================================
  // 6. AUTO ASSIGN (Admin) - assign armada terdekat ke pickup (SPEC 6.1)
  // POST /api/admin/pickups/auto-assign
  // ==========================================
  autoAssign(adminId) {
    const queue = this.memory.getQueuePickup();
    const results = [];
    
    while (!queue.isEmpty()) {
      const pickup = queue.front();
      
      // Cari armada IDLE terdekat ke titik pickup (Dijkstra)
      const nearest = this._findNearestIdleFleet(pickup.titik_node_id);
      
      if (!nearest) {
        // Tidak ada armada IDLE yang bisa dijangkau, pickup tetap di antrean
        break;
      }
      
      try {
        const result = this.assignFleet(adminId, pickup.pickup_id, nearest.fleet.id);
        results.push({ pickup_id: pickup.pickup_id, fleet_id: nearest.fleet.id, success: true, distance: nearest.distance });
        queue.dequeue(); // hapus dari antrean
      } catch (e) {
        results.push({ pickup_id: pickup.pickup_id, fleet_id: nearest.fleet.id, success: false, error: e.message });
        // Jika gagal, jangan dequeue - biarkan di antrean untuk dicoba lagi nanti
        break;
      }
    }
    
    return results;
  }
}

// ==========================================
// Export moveFleetsOneStep for testing purposes
// ==========================================
export function moveFleetsOneStep(db, memory) {
  const service = new PickupsService(db, memory);
  return service.moveFleetsOneStep();
}

export { PickupsService };