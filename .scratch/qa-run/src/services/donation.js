// src/services/donation.js — Tahap 5: Donasi barang SIAP_DONASI ke mitra (FR-30)
// Diekstrak dari src/services/sales.js.

const POSKO_NODE_ID = 'P1';

export class DonationService {
  constructor(db, memory) {
    this.db = db;
    this.memory = memory;
  }

  // Barang yang sudah lewat 15 hari dan siap didonasikan
  getCandidates() {
    return this.db.prepare(`
      SELECT i.*, k.name AS kategori_nama
      FROM items i
      LEFT JOIN trees_kategori k ON i.kategori_id = k.id
      WHERE i.status = 'SIAP_DONASI'
      ORDER BY i.tayang_at ASC
    `).all();
  }

  // Rute Dijkstra P1 -> setiap mitra: [{ partner_id, nama, node_id, jarak, rute }]
  getRoute(itemId) {
    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Barang tidak ditemukan');

    const partners = this.db.prepare('SELECT * FROM partners ORDER BY id').all();
    if (partners.length === 0) throw new Error('Belum ada mitra penerima');

    return partners.map(p => {
      const { jarak, rute } = this._routeTo(p.node_id);
      return { partner_id: p.id, nama: p.nama, node_id: p.node_id, jarak, rute };
    });
  }

  // Catat donasi: status DIDONASIKAN + donations + activity_log + item_history
  donate(adminId, itemId, partnerId) {
    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Barang tidak ditemukan');
    if (item.status !== 'SIAP_DONASI') throw new Error(`Barang belum SIAP_DONASI (status: ${item.status})`);

    const partner = this.db.prepare('SELECT * FROM partners WHERE id = ?').get(partnerId);
    if (!partner) throw new Error('Mitra tidak ditemukan');

    const trx = this.db.transaction(() => {
      this.db.prepare(
        "UPDATE items SET status = 'DIDONASIKAN', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
      ).run(itemId);
      this.db.prepare('INSERT INTO donations (item_id, partner_id) VALUES (?, ?)')
        .run(itemId, partnerId);
      this._log(adminId, 'DONASI', itemId,
        { status: 'SIAP_DONASI' },
        { status: 'DIDONASIKAN', partner_id: partnerId });
      this._addHistory(itemId, 'DONASI', adminId, { status: 'DIDONASIKAN', partner_id: partnerId });
    });
    trx();

    const { jarak, rute } = this._routeTo(partner.node_id);
    return {
      item_id: itemId,
      partner_id: partnerId,
      partner_nama: partner.nama,
      node_id: partner.node_id,
      jarak,
      rute,
      status: 'DIDONASIKAN',
    };
  }

  // ==========================================
  // HELPERS
  // ==========================================
  _routeTo(nodeId) {
    const { dist, prev } = this.memory.graph.dijkstra(POSKO_NODE_ID);
    const rute = this.memory.graph.pathTo(prev, nodeId);
    const jarak = dist && typeof dist.get === 'function' ? dist.get(nodeId) : dist?.[nodeId];
    return { jarak: Number.isFinite(jarak) ? jarak : null, rute };
  }

  _log(userId, aksi, itemId, before, after) {
    this.db.prepare(`
      INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo, dibatalkan)
      VALUES (?, ?, ?, ?, ?, 0, 0)
    `).run(
      userId,
      aksi,
      before ? JSON.stringify(before) : null,
      after ? JSON.stringify(after) : null,
      itemId
    );
  }

  _addHistory(itemId, aksi, userId, data) {
    this.memory.addItemHistory(itemId, {
      aksi,
      data: data || null,
      waktu: new Date().toISOString(),
      user_id: userId,
    });
  }
}
