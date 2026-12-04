// src/services/items.js — Service untuk item e-waste (Tahap 3)

import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';
import { adaB3Leluhur } from '../structures/recursion.js';

export class ItemsService {
  constructor(db, memory) {
    this.db = db;
    this.memory = memory;
    this.uploadDir = path.resolve(process.cwd(), 'uploads');
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  // ==========================================
  // 1. UPLOAD FORM BARANG (Pengguna)
  // POST /api/pengguna/donasi
  // ==========================================
  async uploadItem(userId, data, files) {
    const {
      kategori_id,
      judul,
      deskripsi,
      kondisi_pengguna,
      cara_serah,
    } = data;

    // Validasi kategori B3
    const kategori = this.db.prepare('SELECT is_b3, name FROM trees_kategori WHERE id = ?').get(kategori_id);
    if (!kategori) throw new Error('Kategori tidak valid');
    const is_b3 = kategori.is_b3;

    // Validasi file (maks 5, pertama = utama)
    if (!files || files.length === 0) throw new Error('Minimal 1 foto wajib');
    if (files.length > 5) throw new Error('Maksimal 5 foto');

    // Transaksi: insert item + photos
    const insertItem = this.db.prepare(`
      INSERT INTO items (owner_id, kategori_id, judul, deskripsi, kondisi_pengguna, cara_serah, status, is_b3)
      VALUES (?, ?, ?, ?, ?, ?, 'DIAJUKAN', ?)
    `);
    const insertPhoto = this.db.prepare(`
      INSERT INTO item_photos (item_id, url_foto, urutan, is_utama)
      VALUES (?, ?, ?, ?)
    `);

    let itemId;
    const trx = this.db.transaction(() => {
      const result = insertItem.run(userId, kategori_id, judul, deskripsi || '', kondisi_pengguna, cara_serah, is_b3);
      itemId = result.lastInsertRowid;

      files.forEach((file, idx) => {
        // Handle both memory storage (file.buffer) and disk storage (file.path)
        let fileBuffer;
        if (file.buffer) {
          fileBuffer = file.buffer;
        } else if (file.path) {
          fileBuffer = fs.readFileSync(file.path);
          // Clean up temp file
          fs.unlinkSync(file.path);
        } else {
          throw new Error('File tidak valid');
        }
        const filename = `${itemId}_${uuidv4()}${path.extname(file.originalname)}`;
        const filepath = path.join(this.uploadDir, filename);
        fs.writeFileSync(filepath, fileBuffer);
        const url_foto = `/uploads/${filename}`;
        insertPhoto.run(itemId, url_foto, idx, idx === 0 ? 1 : 0);
      });
    });
    trx();

    // Update struktur memori
    this.memory.pushStack(userId, {
      aksi: 'UPLOAD_ITEM',
      data_sebelum: null,
      data_sesudah: { itemId, status: 'DIAJUKAN' },
      item_id: itemId,
    });
    this.memory.addItemHistory(itemId, {
      aksi: 'UPLOAD_ITEM',
      data: { status: 'DIAJUKAN', owner_id: userId },
      waktu: new Date().toISOString(),
      user_id: userId,
    });

    // Jika antar_jemput, buat pickup request
    if (cara_serah === 'antar_jemput') {
      // Titik node default: node rumah user (perlu mapping user->node, untuk sekarang gunakan R1)
      const pickup = await this.createPickupRequest(userId, itemId, 'R1');
      return { item: this.getItemById(itemId), pickup };
    }

    return { item: this.getItemById(itemId) };
  }

  // ==========================================
  // 2. LIST DONASI PENGGUNA
  // GET /api/pengguna/donasi
  // ==========================================
  getUserDonations(userId) {
    const rows = this.db.prepare(`
      SELECT i.*, c.name as kategori_name,
             (SELECT url_foto FROM item_photos WHERE item_id = i.id AND urutan = 0) as foto_utama
      FROM items i
      JOIN trees_kategori c ON i.kategori_id = c.id
      WHERE i.owner_id = ?
      ORDER BY i.created_at DESC
    `).all(userId);
    return rows;
  }

  // ==========================================
  // 3. DETAIL ITEM
  // GET /api/items/:id
  // ==========================================
  getItemById(itemId) {
    const item = this.db.prepare(`
      SELECT i.*, u.name as owner_name, u.email as owner_email, c.name as kategori_name, c.is_b3 as kategori_b3
      FROM items i
      JOIN users u ON i.owner_id = u.id
      JOIN trees_kategori c ON i.kategori_id = c.id
      WHERE i.id = ?
    `).get(itemId);

    if (!item) return null;

    const photos = this.db.prepare('SELECT * FROM item_photos WHERE item_id = ? ORDER BY urutan').all(itemId);
    const history = this.memory.getItemHistory(itemId).toArray();

    return { ...item, photos, history };
  }

  // ==========================================
  // 4. KONFIRMASI PENERIMAAN DI POSKO (Petugas Posko)
  // POST /api/petugas/barang/:id/terima
  // ==========================================
  receiveAtPosko(userId, itemId) {
    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Barang tidak ditemukan');
    if (item.cara_serah !== 'antar_jemput') throw new Error('Barang ini tidak melalui penjemputan');
    if (!['DIAJUKAN', 'MENUNGGU_JEMPUT', 'DIANTAR_SENDIRI', 'TIBA_DI_POSKO'].includes(item.status)) {
      throw new Error(`Status tidak valid untuk penerimaan: ${item.status}`);
    }

    const trx = this.db.transaction(() => {
      this.db.prepare('UPDATE items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run('DITERIMA_POSKO', itemId);
      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(userId, 'RECEIVE_POSKO', JSON.stringify({ status: item.status }), JSON.stringify({ status: 'DITERIMA_POSKO' }), itemId);
    });
    trx();

    this.memory.pushStack(userId, {
      aksi: 'RECEIVE_POSKO',
      data_sebelum: { status: item.status },
      data_sesudah: { status: 'DITERIMA_POSKO' },
      item_id: itemId,
    });
    this.memory.addItemHistory(itemId, {
      aksi: 'RECEIVE_POSKO',
      data: { status: 'DITERIMA_POSKO' },
      waktu: new Date().toISOString(),
      user_id: userId,
    });

    return this.getItemById(itemId);
  }

  // ==========================================
  // 5. MASUKKAN KE ANTREAN PENGECEKAN (Petugas Posko)
  // POST /api/petugas/barang/:id/cek
  // ==========================================
  queueForInspection(userId, itemId) {
    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Barang tidak ditemukan');
    if (item.status !== 'DITERIMA_POSKO') {
      throw new Error(`Barang harus DITERIMA_POSKO, sekarang: ${item.status}`);
    }

    const trx = this.db.transaction(() => {
      this.db.prepare('UPDATE items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run('ANTRE_PENGECEKAN', itemId);
      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(userId, 'QUEUE_INSPECTION', JSON.stringify({ status: item.status }), JSON.stringify({ status: 'ANTRE_PENGECEKAN' }), itemId);
    });
    trx();

    this.memory.pushStack(userId, {
      aksi: 'QUEUE_INSPECTION',
      data_sebelum: { status: item.status },
      data_sesudah: { status: 'ANTRE_PENGECEKAN' },
      item_id: itemId,
    });
    this.memory.enqueueInspection({
      item_id: itemId,
      judul: item.judul,
      owner_id: item.owner_id,
    });
    this.memory.addItemHistory(itemId, {
      aksi: 'QUEUE_INSPECTION',
      data: { status: 'ANTRE_PENGECEKAN' },
      waktu: new Date().toISOString(),
      user_id: userId,
    });

    return this.getItemById(itemId);
  }

  // ==========================================
  // 6. LIST BARANG MENUNGGU PENGECEKAN (Petugas Posko)
  // GET /api/petugas/barang?status=DITERIMA_POSKO,ANTRE_PENGECEKAN
  // ==========================================
  getItemsForInspection() {
    return this.db.prepare(`
      SELECT i.*, c.name as kategori_name,
             (SELECT url_foto FROM item_photos WHERE item_id = i.id AND urutan = 0) as foto_utama
      FROM items i
      JOIN trees_kategori c ON i.kategori_id = c.id
      WHERE i.status IN ('DITERIMA_POSKO', 'ANTRE_PENGECEKAN')
      ORDER BY i.updated_at ASC
    `).all();
  }

  // ==========================================
  // 7. ANTREAN PENGECEKAN (Petugas Posko)
  // GET /api/petugas/antrean-cek
  // ==========================================
  getInspectionQueue() {
    return this.memory.getQueueInspection().toArray();
  }

  // ==========================================
  // 8. INSPEKSI BARANG (Petugas Posko) - isi form hasil cek
  // POST /api/petugas/inspeksi
  // ==========================================
  submitInspection(userId, itemId, data) {
    const { kondisi_aktual, rekomendasi, usulan_harga, foto_tambahan } = data;

    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Barang tidak ditemukan');
    if (item.status !== 'ANTRE_PENGECEKAN') {
      throw new Error(`Barang harus ANTRE_PENGECEKAN, sekarang: ${item.status}`);
    }

    const trx = this.db.transaction(() => {
      this.db.prepare(`
        INSERT INTO inspections (item_id, petugas_id, kondisi_aktual, rekomendasi, usulan_harga, foto_tambahan)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(itemId, userId, kondisi_aktual, rekomendasi, usulan_harga || null, foto_tambahan ? JSON.stringify(foto_tambahan) : null);

      this.db.prepare('UPDATE items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run('MENUNGGU_KEPUTUSAN', itemId);

      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(userId, 'INSPECTION', JSON.stringify({ status: item.status }), JSON.stringify({ status: 'MENUNGGU_KEPUTUSAN', kondisi_aktual, rekomendasi, usulan_harga }), itemId);
    });
    trx();

    this.memory.pushStack(userId, {
      aksi: 'INSPECTION',
      data_sebelum: { status: item.status },
      data_sesudah: { status: 'MENUNGGU_KEPUTUSAN', kondisi_aktual, rekomendasi, usulan_harga },
      item_id: itemId,
    });
    this.memory.dequeueInspection(); // hapus dari antrean in-memory
    this.memory.addItemHistory(itemId, {
      aksi: 'INSPECTION',
      data: { status: 'MENUNGGU_KEPUTUSAN', kondisi_aktual, rekomendasi, usulan_harga },
      waktu: new Date().toISOString(),
      user_id: userId,
    });

    return this.getItemById(itemId);
  }

  // ==========================================
  // 9. KEPUTUSAN ADMIN
  // POST /api/admin/barang/:id/keputusan
  // ==========================================
  makeDecision(userId, itemId, data) {
    const { keputusan, harga } = data; // keputusan: 'TAYANG_JUAL' | 'ANTRE_SERVICE' | 'DAUR_ULANG'

    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Barang tidak ditemukan');
    if (item.status !== 'MENUNGGU_KEPUTUSAN') {
      throw new Error(`Barang harus MENUNGGU_KEPUTUSAN, sekarang: ${item.status}`);
    }
    if (!['TAYANG_JUAL', 'ANTRE_SERVICE', 'DAUR_ULANG'].includes(keputusan)) {
      throw new Error('Keputusan tidak valid');
    }

    // SPEC 6.6/11: barang B3 tidak boleh TAYANG_JUAL atau ANTRE_SERVICE (409)
    // is_b3 bisa berasal dari kategori langsung atau turunan pohon kategori (adaB3)
    if (keputusan === 'TAYANG_JUAL' || keputusan === 'ANTRE_SERVICE') {
      const kategori = this.db.prepare('SELECT is_b3 FROM trees_kategori WHERE id = ?').get(item.kategori_id);
      const treeNode = this.memory.getTreeKategori().search(item.kategori_id);
      if (item.is_b3 === 1 || kategori?.is_b3 === 1 || adaB3Leluhur(treeNode)) {
        const error = new Error(`Barang B3 tidak dapat diputuskan ${keputusan}`);
        error.statusCode = 409;
        throw error;
      }
    }

    let newStatus;
    switch (keputusan) {
      case 'TAYANG_JUAL': newStatus = 'TAYANG_JUAL'; break;
      case 'ANTRE_SERVICE': newStatus = 'ANTRE_SERVICE'; break;
      case 'DAUR_ULANG': newStatus = 'DAUR_ULANG'; break;
    }

    const trx = this.db.transaction(() => {
      this.db.prepare(`
        INSERT INTO decisions (item_id, admin_id, keputusan, harga)
        VALUES (?, ?, ?, ?)
      `).run(itemId, userId, keputusan, harga || null);

      this.db.prepare('UPDATE items SET status = ?, harga = ?, tayang_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(newStatus, harga || null, keputusan === 'TAYANG_JUAL' ? new Date().toISOString() : null, itemId);

      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(userId, 'DECISION', JSON.stringify({ status: item.status }), JSON.stringify({ status: newStatus, keputusan, harga }), itemId);
    });
    trx();

    this.memory.pushStack(userId, {
      aksi: 'DECISION',
      data_sebelum: { status: item.status },
      data_sesudah: { status: newStatus, keputusan, harga },
      item_id: itemId,
    });

    if (keputusan === 'ANTRE_SERVICE') {
      this.memory.enqueueService({ item_id: itemId, judul: item.judul, owner_id: item.owner_id });
    }

    this.memory.addItemHistory(itemId, {
      aksi: 'DECISION',
      data: { status: newStatus, keputusan, harga },
      waktu: new Date().toISOString(),
      user_id: userId,
    });

    return this.getItemById(itemId);
  }

  // ==========================================
  // 10. UNDO KEPUTUSAN / AKSI (Admin/Petugas)
  // PUT /api/admin/barang/:id/undo
  // ==========================================
  undoAction(userId, itemId) {
    const item = this.db.prepare('SELECT id, status FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Barang tidak ditemukan');

    // SPEC 6.5/11: undo ditolak (409) bila barang sudah diproses pihak berikutnya
    if (['TERJUAL', 'DIPESAN', 'SIAP_DONASI', 'DIDONASIKAN', 'SELESAI'].includes(item.status)) {
      const error = new Error(`Barang sudah diproses (status: ${item.status}), undo ditolak`);
      error.statusCode = 409;
      throw error;
    }

    // Peek dulu: jangan pop sebelum validasi lolos
    const action = this.memory.peekStack(userId);
    if (!action) throw new Error('Tidak ada aksi yang bisa di-undo');
    if (action.item_id !== itemId) {
      throw new Error('Aksi terakhir tidak berkaitan dengan barang ini');
    }
    this.memory.popStack(userId);

    // Rollback status di DB
    const prevStatus = action.data_sebelum?.status;
    const newStatus = action.data_sesudah?.status;

    const trx = this.db.transaction(() => {
      this.db.prepare('UPDATE items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(prevStatus, itemId);

      // Hapus record terkait jika perlu
      if (action.aksi === 'DECISION') {
        this.db.prepare('DELETE FROM decisions WHERE item_id = ?').run(itemId);
      } else if (action.aksi === 'INSPECTION') {
        this.db.prepare('DELETE FROM inspections WHERE item_id = ?').run(itemId);
      } else if (action.aksi === 'RECEIVE_POSKO') {
        // Cek pickup status
      } else if (action.aksi === 'QUEUE_INSPECTION') {
        // Hapus dari antrean in-memory (sudah di-dequeue saat inspection)
      }

      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 0)
      `).run(userId, 'UNDO', JSON.stringify({ status: newStatus }), JSON.stringify({ status: prevStatus }), itemId);
    });
    trx();

    this.memory.addItemHistory(itemId, {
      aksi: 'UNDO',
      data: { status: prevStatus, undone_action: action.aksi },
      waktu: new Date().toISOString(),
      user_id: userId,
    });

    return this.getItemById(itemId);
  }

  // ==========================================
  // Helper: Create Pickup Request
  // ==========================================
  async createPickupRequest(userId, itemId, titikNodeId) {
    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Item tidak ditemukan');
    if (item.cara_serah !== 'antar_jemput') throw new Error('Bukan barang antar jemput');

    const insertPickup = this.db.prepare(`
      INSERT INTO pickups (item_id, pengguna_id, titik_node_id, status)
      VALUES (?, ?, ?, 'MENUNGGU')
    `);
    const updateItem = this.db.prepare('UPDATE items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');

    let pickupId;
    const trx = this.db.transaction(() => {
      const result = insertPickup.run(itemId, userId, titikNodeId);
      pickupId = result.lastInsertRowid;
      updateItem.run('MENUNGGU_JEMPUT', itemId);
    });
    trx();

    this.memory.enqueuePickup({
      pickup_id: pickupId,
      item_id: itemId,
      pengguna_id: userId,
      titik_node_id: titikNodeId,
      fleet_id: null,
      status: 'MENUNGGU',
      waktu: new Date().toISOString(),
      judul: item.judul,
      owner_id: item.owner_id,
    });

    this.memory.pushStack(userId, {
      aksi: 'CREATE_PICKUP',
      data_sebelum: { status: 'DIAJUKAN' },
      data_sesudah: { status: 'MENUNGGU_JEMPUT', pickup_id: pickupId },
      item_id: itemId,
    });

    return this.db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
  }
}