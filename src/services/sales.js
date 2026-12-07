// src/services/sales.js — Tahap 5: Penjualan, Pesanan (Queue), Aturan 15 Hari, Donasi

import { Queue } from '../structures/queue.js';
import { adaB3Leluhur } from '../structures/recursion.js';

const ORDER_EXPIRY_MS = 2 * 24 * 60 * 60 * 1000;   // 2 hari
const LISTING_DAYS = 15;                            // aturan 15 hari

export class SalesService {
  constructor(db, memory) {
    this.db = db;
    this.memory = memory;
    this.adaB3Leluhur = adaB3Leluhur;
  }

  // ==========================================
  // Stage 5 order API (compatible with current legacy schema)
  // ==========================================
  createPendingOrder({ itemId, buyerId }) {
    if (!Number.isInteger(Number(itemId)) || Number(itemId) < 1 ||
        !Number.isInteger(Number(buyerId)) || Number(buyerId) < 1) {
      const error = new Error('itemId dan buyerId harus berupa ID valid');
      error.statusCode = 400;
      throw error;
    }

    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) {
      const error = new Error('Barang tidak ditemukan');
      error.statusCode = 404;
      throw error;
    }
    if (!['TAYANG_JUAL', 'DIPESAN'].includes(item.status)) {
      const error = new Error('Barang tidak sedang TAYANG_JUAL');
      error.statusCode = 409;
      throw error;
    }

    const key = `item:${itemId}`;
    const queue = this.memory.getQueueOrders(key);
    if (queue.toArray().some(order => order.pembeli_id === Number(buyerId) || order.buyer_id === Number(buyerId))) {
      const error = new Error('Pesanan aktif untuk barang ini sudah ada');
      error.statusCode = 409;
      throw error;
    }

    const columns = this.db.prepare('PRAGMA table_info(orders)').all();
    const has = name => columns.some(column => column.name === name);
    const legacy = !has('buyer_id');
    const buyerColumn = legacy ? 'pembeli_id' : 'buyer_id';
    const deadlineColumn = legacy ? 'batas_bayar' : 'payment_deadline';
    const pendingStatus = legacy ? 'MENUNGGU_BAYAR' : 'PENDING_PAYMENT';
    const deadline = new Date(Date.now() + ORDER_EXPIRY_MS).toISOString();
    const insertColumns = ['item_id', buyerColumn];
    const values = [Number(itemId), Number(buyerId)];
    if (has('seller_id')) { insertColumns.push('seller_id'); values.push(item.owner_id); }
    if (has('jenis')) { insertColumns.push('jenis'); values.push('item'); }
    if (has('component_id')) { insertColumns.push('component_id'); values.push(null); }
    if (has('status')) { insertColumns.push('status'); values.push(pendingStatus); }
    if (has('amount')) { insertColumns.push('amount'); values.push(item.harga || 0); }
    if (has(deadlineColumn)) { insertColumns.push(deadlineColumn); values.push(deadline); }

    const trx = this.db.transaction(() => {
      const placeholders = insertColumns.map(() => '?').join(', ');
      const result = this.db.prepare(
        `INSERT INTO orders (${insertColumns.join(', ')}) VALUES (${placeholders})`
      ).run(...values);
      this.db.prepare("UPDATE items SET status = 'DIPESAN', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(itemId);
      return Number(result.lastInsertRowid);
    });
    const orderId = trx();
    const order = {
      id: orderId,
      item_id: Number(itemId),
      buyer_id: Number(buyerId),
      seller_id: item.owner_id,
      amount: item.harga || 0,
      status: 'PENDING_PAYMENT',
      payment_deadline: deadline,
    };
    queue.enqueue(order);
    return order;
  }

  payOrder(orderId, buyerId) {
    const columns = this.db.prepare('PRAGMA table_info(orders)').all();
    const has = name => columns.some(column => column.name === name);
    const buyerColumn = has('buyer_id') ? 'buyer_id' : 'pembeli_id';
    const order = this.db.prepare(`SELECT * FROM orders WHERE id = ? AND ${buyerColumn} = ?`)
      .get(orderId, buyerId);
    if (!order) {
      const error = new Error('Pesanan tidak ditemukan');
      error.statusCode = 404;
      throw error;
    }
    const legacy = !has('buyer_id');
    const pendingStatus = legacy ? 'MENUNGGU_BAYAR' : 'PENDING_PAYMENT';
    if (order.status !== pendingStatus) {
      const error = new Error('Pesanan tidak menunggu pembayaran');
      error.statusCode = 409;
      throw error;
    }
    const paidStatus = legacy ? 'DIBAYAR' : 'PAYMENT_VERIFIED';
    const paidAt = has('paid_at') ? ', paid_at = CURRENT_TIMESTAMP' : '';
    const transaction = this.db.transaction(() => {
      this.db.prepare(`UPDATE orders SET status = ?${paidAt} WHERE id = ?`).run(paidStatus, orderId);
      if (order.item_id != null) {
        this.db.prepare("UPDATE items SET status = 'TERJUAL', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
          .run(order.item_id);
      }
    });
    transaction();
    return { ...order, id: Number(order.id), status: 'PAYMENT_VERIFIED' };
  }

  getOrderQueue(itemId) {
    return this.memory.getQueueOrders(`item:${itemId}`);
  }

  cancelExpiredOrders() {
    const columns = this.db.prepare('PRAGMA table_info(orders)').all();
    const has = name => columns.some(column => column.name === name);
    const legacy = !has('buyer_id');
    const deadlineColumn = legacy ? 'batas_bayar' : 'payment_deadline';
    const pendingStatus = legacy ? 'MENUNGGU_BAYAR' : 'PENDING_PAYMENT';
    const canceledStatus = legacy ? 'EXPIRED' : 'CANCELED_REFUNDED';
    const expired = this.db.prepare(`
      SELECT * FROM orders
      WHERE status = ? AND ${deadlineColumn} IS NOT NULL
        AND datetime(${deadlineColumn}) <= datetime('now')
      ORDER BY ${deadlineColumn}, id
    `).all(pendingStatus);
    let canceled = 0;

    for (const order of expired) {
      const queue = this.getOrderQueue(order.item_id);
      const next = queue.toArray().find(entry => entry.id !== order.id && entry.order_id !== order.id);
      const transaction = this.db.transaction(() => {
        this.db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(canceledStatus, order.id);
        if (next) {
          this.db.prepare(`UPDATE orders SET status = ?, ${deadlineColumn} = ? WHERE id = ?`)
            .run(pendingStatus, new Date(Date.now() + ORDER_EXPIRY_MS).toISOString(), next.id || next.order_id);
          if (order.item_id != null) {
            this.db.prepare("UPDATE items SET status = 'DIPESAN', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
              .run(order.item_id);
          }
        } else if (order.item_id != null) {
          this.db.prepare("UPDATE items SET status = 'TAYANG_JUAL', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
            .run(order.item_id);
        }
      });
      transaction();
      queue.removeWhere(entry => entry.id === order.id || entry.order_id === order.id);
      if (next) {
        next.status = 'PENDING_PAYMENT';
        next.payment_deadline = new Date(Date.now() + ORDER_EXPIRY_MS).toISOString();
      }
      canceled++;
    }
    return canceled;
  }

  getSalesOrders(userId, isAdmin = false) {
    const columns = this.db.prepare('PRAGMA table_info(orders)').all();
    const buyerColumn = columns.some(column => column.name === 'buyer_id') ? 'buyer_id' : 'pembeli_id';
    return isAdmin
      ? this.db.prepare('SELECT * FROM orders ORDER BY id DESC').all()
      : this.db.prepare(`SELECT * FROM orders WHERE ${buyerColumn} = ? ORDER BY id DESC`).all(userId);
  }

  // ==========================================
  // SHOWCASE (FR-24, FR-25, FR-26)
  // ==========================================
  getShowcase(filters = {}) {
    let sql = `
      SELECT i.id, i.judul, i.deskripsi, i.harga, i.kondisi_pengguna, i.kategori_id,
             i.status, i.tayang_at, i.hari_tertunda, i.is_b3, i.created_at,
             k.name AS kategori_nama,
             (SELECT url_foto FROM item_photos WHERE item_id = i.id AND is_utama = 1 LIMIT 1) AS foto_utama
      FROM items i
      LEFT JOIN trees_kategori k ON i.kategori_id = k.id
      WHERE i.status IN ('TAYANG_JUAL', 'DIPESAN')
    `;
    const params = [];

    if (filters.kategori_id) {
      sql += ' AND i.kategori_id = ?';
      params.push(Number(filters.kategori_id));
    }
    if (filters.kondisi) {
      sql += ' AND i.kondisi_pengguna = ?';
      params.push(filters.kondisi);
    }
    if (filters.q) {
      sql += ' AND (i.judul LIKE ? OR i.deskripsi LIKE ?)';
      const like = `%${filters.q}%`;
      params.push(like, like);
    }
    if (filters.harga_min != null && filters.harga_min !== '') {
      sql += ' AND i.harga >= ?';
      params.push(Number(filters.harga_min));
    }
    if (filters.harga_max != null && filters.harga_max !== '') {
      sql += ' AND i.harga <= ?';
      params.push(Number(filters.harga_max));
    }

    // Sorting: terbaru (default) atau harga_asc/harga_desc
    if (filters.urut === 'harga_asc') sql += ' ORDER BY i.harga ASC';
    else if (filters.urut === 'harga_desc') sql += ' ORDER BY i.harga DESC';
    else sql += ' ORDER BY i.tayang_at DESC';

    const rows = this.db.prepare(sql).all(...params);
    // SPEC bagian 6: B3 (kategori B3 dan turunannya) tidak boleh tampil/dijual.
    // Filter di server memakai is_b3 pada item, flag kategori, dan pohon kategori.
    const kategoriTree = this.memory.getTreeKategori();
    return rows
      .filter(r => !this._kategoriB3(r, kategoriTree))
      .map(r => ({ ...r, sisa_hari: this._sisaHari(r) }));
  }

  _kategoriB3(item, kategoriTree) {
    if (item.is_b3 === 1) return true;
    const kategori = this.db.prepare('SELECT is_b3 FROM trees_kategori WHERE id = ?').get(item.kategori_id);
    if (kategori?.is_b3 === 1) return true;
    const node = kategoriTree.search(item.kategori_id);
    return node ? adaB3Leluhur(node) : false;
  }

  getShowcaseDetail(itemId) {
    const item = this.db.prepare(`
      SELECT i.*, k.name AS kategori_nama
      FROM items i
      LEFT JOIN trees_kategori k ON i.kategori_id = k.id
      WHERE i.id = ? AND i.status = 'TAYANG_JUAL'
    `).get(itemId);
    if (!item) return null;

    // B3 check (server-side): reject B3 items entirely
    const kategoriTree = this.memory.getTreeKategori();
    if (this._kategoriB3(item, kategoriTree)) return null;

    item.photos = this.db.prepare(
      'SELECT id, url_foto, urutan, is_utama FROM item_photos WHERE item_id = ? ORDER BY urutan'
    ).all(itemId);

    item.inspection = this.db.prepare(
      'SELECT kondisi_aktual, rekomendasi, usulan_harga, waktu FROM inspections WHERE item_id = ? ORDER BY id DESC LIMIT 1'
    ).get(itemId) || null;

    item.service_jobs = this.db.prepare(
      'SELECT id, hasil FROM service_jobs WHERE item_id = ?'
    ).all(itemId);

    item.sisa_hari = this._sisaHari(item);
    return item;
  }

  // Sisa hari sebelum donasi: 15 - hari berjalan + hari_tertunda
  _sisaHari(item) {
    if (!item.tayang_at) return LISTING_DAYS;
    const elapsedMs = Date.now() - new Date(item.tayang_at).getTime();
    const elapsedDays = Math.floor(elapsedMs / (24 * 60 * 60 * 1000));
    const tertunda = item.hari_tertunda || 0;
    return Math.max(0, LISTING_DAYS - elapsedDays + tertunda);
  }

  // ==========================================
  // ORDERS (FR-27, FR-28)
  // ==========================================
  createOrder(buyerId, { item_id, component_id, jenis } = {}) {
    // Form baru (Tahap 5): createOrder({ itemId, buyerId })
    if (buyerId && typeof buyerId === 'object') {
      return this.createPendingOrder({ itemId: buyerId.itemId, buyerId: buyerId.buyerId });
    }
    if (!jenis || !['item', 'part'].includes(jenis)) {
      throw new Error('jenis pesanan harus item atau part');
    }

    if (jenis === 'item') {
      if (!item_id) throw new Error('item_id wajib untuk pesanan barang');
      const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(item_id);
      if (!item) throw new Error('Barang tidak ditemukan');
      if (item.owner_id === buyerId) throw new Error('Tidak bisa memesan barang milik sendiri');
      if (!['TAYANG_JUAL', 'DIPESAN'].includes(item.status)) {
        throw new Error('Barang tidak sedang dijual');
      }
      if (item.is_b3) throw new Error('Barang B3 tidak dapat dipesan');
    } else {
      if (!component_id) throw new Error('component_id wajib untuk pesanan part');
      const comp = this.db.prepare(`
        SELECT c.*, i.is_b3 AS item_is_b3, i.kategori_id
        FROM components c
        JOIN items i ON c.item_id = i.id
        WHERE c.id = ?
      `).get(component_id);
      if (!comp) throw new Error('Part tidak ditemukan');
      if (comp.status !== 'TAYANG_PART') throw new Error('Part tidak sedang dijual');

      // B3 check (SPEC 6.6): reject if item.is_b3=1 OR kategori.is_b3=1 OR ancestor kategori B3
      if (comp.item_is_b3 === 1) {
        throw new Error('Part B3 tidak dapat dipesan');
      }
      const kat = this.db.prepare('SELECT is_b3 FROM trees_kategori WHERE id = ?').get(comp.kategori_id);
      if (kat?.is_b3 === 1) {
        throw new Error('Part B3 tidak dapat dipesan');
      }
      const tree = this.memory.getTreeKategori();
      const node = tree.search(comp.kategori_id);
      if (node && adaB3Leluhur(node)) {
        throw new Error('Part B3 tidak dapat dipesan');
      }
    }

    const key = jenis === 'item' ? `item:${item_id}` : `part:${component_id}`;
    const existingQueue = this.memory.getQueueOrders(key);

    // Cek pesanan ganda: satu pengguna hanya boleh punya satu pesanan aktif per barang
    const active = existingQueue.toArray().find(o => o.pembeli_id === buyerId);
    if (active) throw new Error('Anda sudah punya pesanan aktif untuk barang ini');

    // Transaksi: insert order, tentukan posisi antrean
    const trx = this.db.transaction(() => {
      const info = this.db.prepare(`
        INSERT INTO orders (item_id, component_id, pembeli_id, jenis, status)
        VALUES (?, ?, ?, ?, 'MENUNGGU')
      `).run(jenis === 'item' ? item_id : null, jenis === 'part' ? component_id : null, buyerId, jenis);

      const orderId = info.lastInsertRowid;
      const isFirst = existingQueue.isEmpty();

      if (isFirst) {
        // Pesanan pertama langsung jadi terdepan, mulai batas bayar 2 hari
        const batas = new Date(Date.now() + ORDER_EXPIRY_MS).toISOString();
        this.db.prepare(
          "UPDATE orders SET status = 'MENUNGGU_BAYAR', batas_bayar = ? WHERE id = ?"
        ).run(batas, orderId);

        if (jenis === 'item') {
          this.db.prepare(
            "UPDATE items SET status = 'DIPESAN', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
          ).run(item_id);
          this._log(buyerId, 'PESAN', item_id, null, { order_id: orderId, status: 'MENUNGGU_BAYAR' });
          this._addHistory(item_id, 'PESAN', buyerId, { order_id: orderId, status: 'MENUNGGU_BAYAR' });
        }

        const order = this._getOrder(orderId);
        this.memory.enqueueOrder(key, order);
        return order;
      }

      // Antre di belakang
      const order = this._getOrder(orderId);
      this.memory.enqueueOrder(key, order);
      if (jenis === 'item') {
        this._log(buyerId, 'PESAN', item_id, null, { order_id: orderId, status: 'MENUNGGU' });
        this._addHistory(item_id, 'PESAN', buyerId, { order_id: orderId, status: 'MENUNGGU' });
      }
      return order;
    });

    return trx();
  }

  _getOrder(orderId) {
    const o = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    return {
      order_id: o.id,
      id: o.id,
      item_id: o.item_id,
      component_id: o.component_id,
      pembeli_id: o.pembeli_id,
      jenis: o.jenis,
      status: o.status,
      batas_bayar: o.batas_bayar,
      waktu: o.waktu,
    };
  }

  // Admin konfirmasi pembayaran (FR-28)
  confirmPayment(adminId, orderId) {
    const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) throw new Error('Pesanan tidak ditemukan');
    if (order.status !== 'MENUNGGU_BAYAR') {
      throw new Error(`Pesanan tidak bisa dikonfirmasi (status: ${order.status})`);
    }

    const trx = this.db.transaction(() => {
      this.db.prepare("UPDATE orders SET status = 'DIBAYAR' WHERE id = ?").run(orderId);
      if (order.jenis === 'item' && order.item_id) {
        this.db.prepare(
          "UPDATE items SET status = 'TERJUAL', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
        ).run(order.item_id);
        this._log(adminId, 'KONFIRMASI_BAYAR', order.item_id, { status: 'DIPESAN' }, { status: 'TERJUAL' });
        this._addHistory(order.item_id, 'KONFIRMASI_BAYAR', adminId, { order_id: orderId, status: 'TERJUAL' });
      } else if (order.jenis === 'part' && order.component_id) {
        this.db.prepare("UPDATE components SET status = 'TERJUAL' WHERE id = ?").run(order.component_id);
      }
    });
    trx();

    // Update in-memory queue
    const key = order.jenis === 'item' ? `item:${order.item_id}` : `part:${order.component_id}`;
    const q = this.memory.queues.orders.get(key);
    if (q) {
      q.removeWhere(o => o.order_id === orderId);
      const updated = this._getOrder(orderId);
      q.enqueue(updated);
    }

    return this._getOrder(orderId);
  }

  // Admin catat serah terima (FR-29)
  handover(adminId, orderId) {
    const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) throw new Error('Pesanan tidak ditemukan');
    if (order.status !== 'DIBAYAR') throw new Error('Pesanan belum dibayar');

    const trx = this.db.transaction(() => {
      this.db.prepare("UPDATE orders SET status = 'SELESAI' WHERE id = ?").run(orderId);
      if (order.jenis === 'item' && order.item_id) {
        this.db.prepare(
          "UPDATE items SET status = 'SELESAI', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
        ).run(order.item_id);
        this._log(adminId, 'SERAH_TERIMA', order.item_id, { status: 'TERJUAL' }, { status: 'SELESAI' });
        this._addHistory(order.item_id, 'SERAH_TERIMA', adminId, { order_id: orderId, status: 'SELESAI' });
      } else if (order.jenis === 'part' && order.component_id) {
        this.db.prepare("UPDATE components SET status = 'TERJUAL' WHERE id = ?").run(order.component_id);
      }
    });
    trx();

    // Hapus dari queue memori
    const key = order.jenis === 'item' ? `item:${order.item_id}` : `part:${order.component_id}`;
    const q = this.memory.queues.orders.get(key);
    if (q) q.removeWhere(o => o.order_id === orderId);

    return this._getOrder(orderId);
  }

  getMyOrders(userId) {
    const rows = this.db.prepare(`
      SELECT o.*, i.judul AS item_judul, c.nama AS component_nama
      FROM orders o
      LEFT JOIN items i ON o.item_id = i.id
      LEFT JOIN components c ON o.component_id = c.id
      WHERE o.pembeli_id = ?
      ORDER BY o.waktu DESC
    `).all(userId);

    return rows.map(o => {
      const key = o.jenis === 'item' ? `item:${o.item_id}` : `part:${o.component_id}`;
      const q = this.memory.queues.orders.get(key);
      let posisi = null;
      if (q) {
        const arr = q.toArray();
        const idx = arr.findIndex(x => x.order_id === o.id);
        if (idx >= 0) posisi = idx + 1;
      }
      return { ...o, posisi_antrean: posisi };
    });
  }

  // ==========================================
  // SCHEDULER: aturan 15 hari & batas bayar
  // ==========================================
  runScheduledJobs() {
    const result = { expiredOrders: 0, readyForDonation: 0, processedOrders: 0 };

    // --- 1. Pesanan terdepan lewat batas bayar -> dequeue, proses berikutnya ---
    // Bandingkan epoch: batas_bayar disimpan sebagai ISO ('...T..Z'), lebih besar dari
    // datetime('now') secara string di hari yang sama (QA #3).
    const expired = this.db.prepare(`
      SELECT * FROM orders
      WHERE status = 'MENUNGGU_BAYAR' AND batas_bayar IS NOT NULL
        AND strftime('%s', batas_bayar) < strftime('%s', 'now')
    `).all();

    for (const order of expired) {
      const key = order.jenis === 'item' ? `item:${order.item_id}` : `part:${order.component_id}`;
      const trx = this.db.transaction(() => {
        this.db.prepare("UPDATE orders SET status = 'EXPIRED' WHERE id = ?").run(order.id);
        if (order.jenis === 'item' && order.item_id) {
          this._log(order.pembeli_id, 'PESANAN_EXPIRED', order.item_id,
            { order_id: order.id, status: 'MENUNGGU_BAYAR' }, { status: 'EXPIRED' });
          this._addHistory(order.item_id, 'PESANAN_EXPIRED', order.pembeli_id, { order_id: order.id, status: 'EXPIRED' });
        }
      });
      trx();

      // Hapus dari queue
      const q = this.memory.queues.orders.get(key);
      if (q) q.removeWhere(o => o.order_id === order.id);
      result.expiredOrders++;

      // Proses pesanan berikutnya di queue
      if (q && !q.isEmpty()) {
        const next = q.front();
        const batas = new Date(Date.now() + ORDER_EXPIRY_MS).toISOString();
        const trx2 = this.db.transaction(() => {
          this.db.prepare(
            "UPDATE orders SET status = 'MENUNGGU_BAYAR', batas_bayar = ? WHERE id = ?"
          ).run(batas, next.order_id);
          if (order.jenis === 'item' && order.item_id) {
            this.db.prepare(
              "UPDATE items SET status = 'DIPESAN', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
            ).run(order.item_id);
            this._log(next.pembeli_id, 'PESANAN_AKTIF', order.item_id,
              { order_id: next.order_id, status: 'MENUNGGU' }, { status: 'MENUNGGU_BAYAR' });
          }
        });
        trx2();
        // Update in-memory node
        next.status = 'MENUNGGU_BAYAR';
        next.batas_bayar = batas;
        result.processedOrders++;
      } else if (order.jenis === 'item' && order.item_id) {
        // Tidak ada antrean, kembalikan ke TAYANG_JUAL
        this.db.prepare(
          "UPDATE items SET status = 'TAYANG_JUAL', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
        ).run(order.item_id);
      }
    }

    // --- 2. Aturan 15 hari: TAYANG_JUAL tanpa pesanan aktif -> SIAP_DONASI ---
    const candidates = this.db.prepare(`
      SELECT i.* FROM items i
      WHERE i.status IN ('TAYANG_JUAL', 'DIPESAN')
        AND i.tayang_at IS NOT NULL
        AND julianday('now') - julianday(i.tayang_at) >= ?
    `).all(LISTING_DAYS);

    for (const item of candidates) {
      // Hitung hari tertunda: jika ada pesanan aktif, tambah hari tertunda dan skip
      const activeOrder = this.db.prepare(`
        SELECT id FROM orders
        WHERE item_id = ? AND status IN ('MENUNGGU', 'MENUNGGU_BAYAR', 'DIBAYAR')
        LIMIT 1
      `).get(item.id);

      if (activeOrder) {
        // Tunda: accumulate 1 hari tertunda per run (scheduler hourly, tapi hitung per hari)
        const alreadyCounted = this.db.prepare(`
          SELECT COUNT(*) as c FROM activity_log
          WHERE item_id = ? AND aksi = 'HARI_TERTUNDA' AND date(waktu) = date('now')
        `).get(item.id);
        if (alreadyCounted.c === 0) {
          this.db.prepare(
            'UPDATE items SET hari_tertunda = hari_tertunda + 1 WHERE id = ?'
          ).run(item.id);
          this._log(1, 'HARI_TERTUNDA', item.id, null, { hari_tertunda: (item.hari_tertunda || 0) + 1 });
        }
        continue;
      }

      // Cek ulang dengan hari_tertunda
      const elapsed = this.db.prepare(
        "SELECT julianday('now') - julianday(?) AS d"
      ).get(item.tayang_at).d;
      if (elapsed - (item.hari_tertunda || 0) >= LISTING_DAYS) {
        const admin = this.db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
        const before = { status: item.status };
        const after = { status: 'SIAP_DONASI' };
        const trx = this.db.transaction(() => {
          this.db.prepare(
            "UPDATE items SET status = 'SIAP_DONASI', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
          ).run(item.id);
          // Notifikasi admin: stack + activity_log ITEM_EXPIRED_LISTING (QA #5)
          if (admin) {
            this.memory.pushStack(admin.id, {
              aksi: 'ITEM_EXPIRED_LISTING',
              data_sebelum: before,
              data_sesudah: after,
              item_id: item.id,
            });
          }
          this._addHistory(item.id, 'SIAP_DONASI', null, after);
        });
        trx();
        result.readyForDonation++;
      }
    }

    return result;
  }

  // ==========================================
  // HELPERS
  // ==========================================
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