// src/services/scan.js — Tahap 7: scan logam (FR-38..FR-40) + lot logam (FR-41)
// Scan diterima lewat API (device + API key), masuk Queue, baru ditulis ke
// metal_scans saat di-dequeue. Lot logam dirutekan ke smelter dengan Dijkstra.

import bcrypt from 'bcryptjs';

const POSKO_NODE_ID = 'P1';

export class ScanService {
  constructor(db, memory) {
    this.db = db;
    this.memory = memory;
  }

  // Device terdaftar & aktif + API key cocok dengan hash bcrypt di iot_devices.
  authenticate(deviceId, apiKey) {
    const device = this.db.prepare('SELECT * FROM iot_devices WHERE id = ?').get(Number(deviceId));
    if (!device || !device.aktif || !apiKey) return null;
    return bcrypt.compareSync(String(apiKey), device.api_key_hash) ? device : null;
  }

  // FR-38/39: hasil valid masuk antrean scan (belum ditulis ke DB)
  enqueueScan({ deviceId, itemId, hasil, waktu }) {
    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(Number(itemId));
    if (!item) throw this._error('Barang tidak ditemukan', 404);
    if (!['DAUR_ULANG', 'DIBONGKAR', 'KOMPONEN_TERSEDIA'].includes(item.status)) {
      throw this._error(`Barang tidak dalam proses daur ulang (status: ${item.status})`, 409);
    }
    if (!['logam', 'non_logam'].includes(hasil)) {
      throw this._error('hasil harus logam atau non_logam', 400);
    }

    const entry = {
      item_id: Number(itemId),
      device_id: deviceId,
      hasil,
      waktu: waktu || new Date().toISOString(),
    };
    this.memory.enqueueScan(entry);
    return { queued: true, position: this.memory.getQueueScan().size(), scan: entry };
  }

  // FR-39: dequeue FIFO lalu simpan ke metal_scans
  processNext(limit = 1) {
    const processed = [];
    for (let i = 0; i < limit; i++) {
      const entry = this.memory.dequeueScan();
      if (!entry) break;

      // Hasil scan lama (dimuat dari DB saat restart) sudah punya scan_id
      if (entry.scan_id) { processed.push(entry); continue; }

      const scanId = this.db.transaction(() => {
        const info = this.db.prepare(
          'INSERT INTO metal_scans (item_id, device_id, hasil, waktu) VALUES (?, ?, ?, ?)'
        ).run(entry.item_id, entry.device_id, entry.hasil, entry.waktu);
        // Hanya logam yang mengubah status barang
        if (entry.hasil === 'logam') {
          this.db.prepare("UPDATE items SET status = 'SCAN_LOGAM', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
            .run(entry.item_id);
        } else {
          this.db.prepare("UPDATE items SET status = 'RESIDU', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
            .run(entry.item_id);
        }
        return Number(info.lastInsertRowid);
      })();

      this.memory.addItemHistory(entry.item_id, {
        aksi: 'METAL_SCAN',
        data: { scan_id: scanId, hasil: entry.hasil },
        waktu: entry.waktu,
        user_id: null,
      });
      processed.push({ ...entry, id: scanId });
    }
    return processed;
  }

  // FR-41: petugas membuat lot logam dari sisa bodi; smelter boleh dipilih admin
  // lewat smelter_node_id, default = smelter terdekat dari posko (Dijkstra).
  createLot(userId, { itemId, berat, smelterNodeId }) {
    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(Number(itemId));
    if (!item) throw this._error('Barang tidak ditemukan', 404);
    if (item.status !== 'SCAN_LOGAM') {
      throw this._error(`Barang harus SCAN_LOGAM, sekarang: ${item.status}`, 409);
    }
    const weight = Number(berat);
    if (!Number.isFinite(weight) || weight <= 0) {
      throw this._error('berat wajib angka > 0', 400);
    }

    const smelter = smelterNodeId ? this._smelter(smelterNodeId) : this._nearestSmelter();
    if (!smelter) throw this._error('Smelter tidak ditemukan', 400);

    const lotId = this.db.transaction(() => {
      const info = this.db.prepare(
        "INSERT INTO metal_lots (item_id, berat, smelter_node_id, status) VALUES (?, ?, ?, 'SIAP_KIRIM')"
      ).run(item.id, weight, smelter.id);
      this.db.prepare("UPDATE items SET status = 'LOT_LOGAM', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(item.id);
      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo, dibatalkan)
        VALUES (?, 'LOT_LOGAM', ?, ?, ?, 0, 0)
      `).run(userId, JSON.stringify({ status: item.status }),
        JSON.stringify({ status: 'LOT_LOGAM', lot_id: Number(info.lastInsertRowid), berat: weight, smelter_node_id: smelter.id }),
        item.id);
      return Number(info.lastInsertRowid);
    })();

    const { jarak, rute } = this._routeTo(smelter.id);
    return {
      lot: this.db.prepare('SELECT * FROM metal_lots WHERE id = ?').get(lotId),
      item_id: item.id,
      smelter_node_id: smelter.id,
      jarak,
      rute,
    };
  }

  // FR-41: admin memilih smelter untuk lot yang sudah dibuat petugas
  updateLotSmelter(lotId, smelterNodeId) {
    const lot = this.db.prepare('SELECT * FROM metal_lots WHERE id = ?').get(Number(lotId));
    if (!lot) throw this._error('Lot tidak ditemukan', 404);
    const smelter = this._smelter(smelterNodeId);
    if (!smelter) throw this._error('Smelter tidak ditemukan', 400);
    this.db.prepare('UPDATE metal_lots SET smelter_node_id = ? WHERE id = ?').run(smelter.id, lot.id);
    const { jarak, rute } = this._routeTo(smelter.id);
    return {
      lot: this.db.prepare('SELECT * FROM metal_lots WHERE id = ?').get(lot.id),
      smelter_node_id: smelter.id,
      jarak,
      rute,
    };
  }

  // Baca antrean scan in-memory + riwayat metal_scans (aman, tanpa api_key_hash)
  getScansSnapshot(limit = 50) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const queue = this.memory.getQueueScan().toArray().map((q) => ({
      item_id: q.item_id,
      device_id: q.device_id,
      hasil: q.hasil,
      waktu: q.waktu,
    }));
    const scans = this.db.prepare(`
      SELECT ms.id, ms.item_id, i.judul, ms.device_id, ms.hasil, ms.waktu
      FROM metal_scans ms
      JOIN items i ON ms.item_id = i.id
      ORDER BY ms.id DESC
      LIMIT ?
    `).all(safeLimit);
    return { queue, queue_size: queue.length, scans };
  }

  // Baca daftar metal_lots dengan join items & nodes (aman, tanpa api_key_hash)
  listLots() {
    return this.db.prepare(`
      SELECT ml.id, ml.item_id, i.judul AS item_judul, i.status AS item_status,
             ml.berat, ml.smelter_node_id, n.nama AS smelter_nama, ml.status, ml.waktu
      FROM metal_lots ml
      JOIN items i ON ml.item_id = i.id
      LEFT JOIN nodes n ON ml.smelter_node_id = n.id
      ORDER BY ml.id DESC
    `).all();
  }

  // ==========================================
  // HELPERS
  // ==========================================
  _smelter(nodeId) {
    return this.db.prepare("SELECT * FROM nodes WHERE id = ? AND tipe = 'smelter'").get(nodeId) || null;
  }

  _nearestSmelter() {
    const smelters = this.db.prepare("SELECT * FROM nodes WHERE tipe = 'smelter'").all();
    if (smelters.length === 0) return null;
    let best = null;
    let bestJarak = Infinity;
    for (const s of smelters) {
      const { jarak } = this._routeTo(s.id);
      if (jarak != null && jarak < bestJarak) { best = s; bestJarak = jarak; }
    }
    return best || smelters[0];
  }

  _routeTo(nodeId) {
    const { dist, prev } = this.memory.graph.dijkstra(POSKO_NODE_ID);
    const rute = this.memory.graph.pathTo(prev, nodeId);
    const jarak = dist && typeof dist.get === 'function' ? dist.get(nodeId) : dist?.[nodeId];
    return { jarak: Number.isFinite(jarak) ? jarak : null, rute };
  }

  _error(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
  }
}
