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
      titik_node_id,
    } = data;

    // Validasi kategori B3
    const kategori = this.db.prepare('SELECT is_b3, name FROM trees_kategori WHERE id = ?').get(kategori_id);
    if (!kategori) throw new Error('Kategori tidak valid');
    const is_b3 = kategori.is_b3;

    // Validasi titik jemput: node tipe rumah (opsional; fallback R1)
    let titikJemput = 'R1';
    if (cara_serah === 'antar_jemput' && titik_node_id) {
      const node = this.db.prepare('SELECT id, tipe FROM nodes WHERE id = ?').get(titik_node_id);
      if (!node) throw new Error('Titik jemput tidak valid');
      if (node.tipe !== 'rumah') throw new Error('Titik jemput harus node rumah');
      titikJemput = node.id;
    }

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
      const pickup = await this.createPickupRequest(userId, itemId, titikJemput);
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

  // Private helper: insert notification in same transaction
  _insertNotification(userId, pesan) {
    this.db.prepare('INSERT INTO notifications (user_id, pesan) VALUES (?, ?)').run(userId, pesan);
  }

  // ==========================================
  // 4. KONFIRMASI PENERIMAAN DI POSKO (Petugas Posko)
  // POST /api/petugas/barang/:id/terima
  // ==========================================
  receiveAtPosko(userId, itemId) {
    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Barang tidak ditemukan');
    const allowedByCaraSerah = {
      antar_jemput: ['DIAJUKAN', 'MENUNGGU_JEMPUT', 'TIBA_DI_POSKO'],
      antar_sendiri: ['DIAJUKAN', 'DIANTAR_SENDIRI'],
    };
    const allowedStatuses = allowedByCaraSerah[item.cara_serah];
    if (!allowedStatuses) {
      throw new Error(`Cara serah tidak sah untuk penerimaan: ${item.cara_serah}`);
    }
    if (!allowedStatuses.includes(item.status)) {
      throw new Error(`Status tidak valid untuk penerimaan: ${item.status}`);
    }

    const trx = this.db.transaction(() => {
      this.db.prepare('UPDATE items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run('DITERIMA_POSKO', itemId);
      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(userId, 'RECEIVE_POSKO', JSON.stringify({ status: item.status }), JSON.stringify({ status: 'DITERIMA_POSKO' }), itemId);
      // Notifikasi untuk pemilik barang (owner)
      this._insertNotification(item.owner_id, `Barang "${item.judul}" telah diterima di posko. Status: DITERIMA_POSKO`);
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
  getItemsForInspection(status) {
    let statuses = ['DITERIMA_POSKO', 'ANTRE_PENGECEKAN'];
    if (status !== undefined && status !== null && String(status).trim() !== '') {
      const raw = Array.isArray(status) ? status : [status];
      const parsed = raw
        .flatMap(s => String(s).split(','))
        .map(s => s.trim())
        .filter(Boolean);
      if (parsed.length > 0) statuses = parsed;
    }
    // 'TIBA_DI_POSKO' bukan status tabel items (milik pickups) -> pakai EXISTS
    const itemStatuses = statuses.filter(s => s !== 'TIBA_DI_POSKO');
    const includeArrived = statuses.includes('TIBA_DI_POSKO');

    const conditions = [];
    const args = [];
    if (itemStatuses.length > 0) {
      conditions.push(`i.status IN (${itemStatuses.map(() => '?').join(', ')})`);
      args.push(...itemStatuses);
    }
    if (includeArrived) {
      conditions.push(`EXISTS (SELECT 1 FROM pickups p WHERE p.item_id = i.id AND p.status = 'TIBA_DI_POSKO')`);
    }
    const where = conditions.length > 0 ? `(${conditions.join(' OR ')})` : '1 = 0';

    return this.db.prepare(`
      SELECT i.*, c.name as kategori_name,
             (SELECT url_foto FROM item_photos WHERE item_id = i.id AND urutan = 0) as foto_utama,
             (SELECT status FROM pickups WHERE item_id = i.id) as pickup_status,
             ins.kondisi_aktual, ins.rekomendasi,
            COALESCE(ins.usulan_harga, i.usulan_harga) AS usulan_harga,
            ins.waktu as inspected_at,
             (SELECT hasil FROM service_jobs sj WHERE sj.item_id = i.id) as service_hasil
      FROM items i
      JOIN trees_kategori c ON i.kategori_id = c.id
      LEFT JOIN inspections ins ON ins.item_id = i.id
      WHERE ${where}
      ORDER BY i.updated_at ASC
    `).all(...args);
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

    let newStatus, keputusanLabel;
    switch (keputusan) {
      case 'TAYANG_JUAL': newStatus = 'TAYANG_JUAL'; keputusanLabel = 'ditayangkan untuk dijual'; break;
      case 'ANTRE_SERVICE': newStatus = 'ANTRE_SERVICE'; keputusanLabel = 'masuk antrean service'; break;
      case 'DAUR_ULANG': newStatus = 'DAUR_ULANG'; keputusanLabel = 'didaur ulang'; break;
    }

    const trx = this.db.transaction(() => {
      this.db.prepare(`
        INSERT INTO decisions (item_id, admin_id, keputusan, harga)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(item_id) DO UPDATE SET
          admin_id = excluded.admin_id,
          keputusan = excluded.keputusan,
          harga = excluded.harga,
          waktu = CURRENT_TIMESTAMP
      `).run(itemId, userId, keputusan, harga || null);

      this.db.prepare('UPDATE items SET status = ?, harga = ?, tayang_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(newStatus, harga || null, keputusan === 'TAYANG_JUAL' ? new Date().toISOString() : null, itemId);

      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(userId, 'DECISION', JSON.stringify({ status: item.status }), JSON.stringify({ status: newStatus, keputusan, harga }), itemId);
      // Notifikasi untuk pemilik barang (owner), bukan admin pembuat keputusan
      this._insertNotification(item.owner_id, `Barang "${item.judul}" telah diputuskan: ${keputusanLabel}. Status: ${newStatus}`);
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
  // 10. UNDO (dipakai admin & pengguna; lihat method undoAction di bawah)
  // ==========================================

  // ==========================================
  // Helper: Create Pickup Request
  // ==========================================
  async createPickupRequest(userId, itemId, titikNodeId) {
    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Item tidak ditemukan');
    if (item.owner_id !== userId) throw new Error('Bukan pemilik barang');
    if (item.cara_serah !== 'antar_jemput') throw new Error('Bukan barang antar jemput');

    // Cek duplicate active pickup
    const existing = this.db.prepare('SELECT id, status FROM pickups WHERE item_id = ?').get(itemId);
    if (existing && existing.status !== 'DIBATALKAN') {
      throw new Error('Barang sudah memiliki pickup aktif');
    }

    const insertPickup = this.db.prepare(`
      INSERT INTO pickups (item_id, pengguna_id, titik_node_id, status)
      VALUES (?, ?, ?, 'MENUNGGU')
    `);
    const reusePickup = this.db.prepare(`
      UPDATE pickups SET pengguna_id = ?, titik_node_id = ?, fleet_id = NULL,
        status = 'MENUNGGU', waktu = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    const updateItem = this.db.prepare('UPDATE items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');

    let pickupId;
    const trx = this.db.transaction(() => {
      if (existing) {
        // Reuse baris DIBATALKAN (item_id UNIQUE = 1 item 1 pickup)
        pickupId = existing.id;
        reusePickup.run(userId, titikNodeId, pickupId);
      } else {
        const result = insertPickup.run(itemId, userId, titikNodeId);
        pickupId = result.lastInsertRowid;
      }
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
      data_sebelum: { status: item.status },
      data_sesudah: { status: 'MENUNGGU_JEMPUT', pickup_id: pickupId },
      item_id: itemId,
    });

    return this.db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
  }

  // ==========================================
  // User Undo (refactored from admin undo)
  // ==========================================
  undoAction(userId, itemId, isAdmin = false) {
    const item = this.db.prepare('SELECT id, status, owner_id FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Barang tidak ditemukan');

    // Untuk user: hanya pemilik barang. Untuk admin: bebas.
    if (!isAdmin && item.owner_id !== userId) throw new Error('Bukan pemilik barang');

    // Peek dulu: jangan pop sebelum validasi lolos (SPEC 6.5)
    const action = this.memory.peekStack(userId);
    if (!action) throw new Error('Tidak ada aksi yang bisa di-undo');
    if (action.item_id !== itemId) throw new Error('Aksi terakhir tidak berkaitan dengan barang ini');

    const conflict = (msg) => {
      const err = new Error(msg);
      err.statusCode = 409;
      return err;
    };

    if (isAdmin) {
      // Admin undo: blok status lanjutan
      if (['TERJUAL', 'DIPESAN', 'SIAP_DONASI', 'DIDONASIKAN', 'SELESAI'].includes(item.status)) {
        throw conflict(`Barang sudah diproses (status: ${item.status}), undo ditolak`);
      }
    } else {
      // SPEC 6.5 / PRD FR-06: undo hanya bila barang belum diproses pihak berikutnya
      if (!['UPLOAD_ITEM', 'CREATE_PICKUP'].includes(action.aksi)) {
        throw new Error('Aksi ini tidak bisa di-undo oleh pengguna');
      }
      if (action.aksi === 'UPLOAD_ITEM') {
        // Hanya boleh saat item masih DIAJUKAN (belum diterima/diproses posko)
        if (item.status !== 'DIAJUKAN') {
          throw conflict(`Barang sudah diproses (status: ${item.status}), undo upload ditolak`);
        }
      } else {
        // CREATE_PICKUP: pickup belum diproses driver (MENUNGGU/DITUGASKAN) & item masih MENUNGGU_JEMPUT
        const p = this.db.prepare('SELECT status FROM pickups WHERE item_id = ?').get(itemId);
        const undoable = p && ['MENUNGGU', 'DITUGASKAN'].includes(p.status) && item.status === 'MENUNGGU_JEMPUT';
        if (!undoable) {
          throw conflict(`Permintaan jemput sudah diproses (pickup: ${p?.status ?? '-'}, item: ${item.status}), undo ditolak`);
        }
      }
    }

    // Rollback status di DB
    const prevStatus = action.data_sebelum?.status;
    const newStatus = action.data_sesudah?.status;
    const isUpload = action.aksi === 'UPLOAD_ITEM';

    let cancelledPickupId = null;
    let freedFleetId = null;

    const trx = this.db.transaction(() => {
      if (isUpload) {
        // UPLOAD_ITEM: hapus barang (cascade ke foto/pickup/riwayat DB)
        this.db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
      } else {
        this.db.prepare('UPDATE items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
          .run(prevStatus, itemId);
      }

      // Hapus record terkait jika perlu
      if (action.aksi === 'DECISION') {
        this.db.prepare('DELETE FROM decisions WHERE item_id = ?').run(itemId);
      } else if (action.aksi === 'INSPECTION') {
        this.db.prepare('DELETE FROM inspections WHERE item_id = ?').run(itemId);
      } else if (action.aksi === 'CREATE_PICKUP') {
        // Batalkan pickup terkait (pertahankan baris utk riwayat; UNIQUE item_id)
        const pickup = this.db.prepare('SELECT id, status, fleet_id FROM pickups WHERE item_id = ?').get(itemId);
        if (pickup) {
          cancelledPickupId = pickup.id;
          // Bebaskan armada bila sudah ditugaskan (jangan biarkan menggantung)
          if (pickup.fleet_id) {
            freedFleetId = pickup.fleet_id;
            this.db.prepare('DELETE FROM route_stops WHERE fleet_id = ?').run(pickup.fleet_id);
            this.db.prepare("UPDATE fleets SET status = 'IDLE', idle_sejak = CURRENT_TIMESTAMP WHERE id = ?")
              .run(pickup.fleet_id);
            this.db.prepare('UPDATE pickups SET fleet_id = NULL WHERE id = ?').run(pickup.id);
          }
          this.db.prepare('UPDATE pickups SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
            .run('DIBATALKAN', pickup.id);
        }
      }

      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 0)
      `).run(userId, 'UNDO', JSON.stringify({ status: newStatus }), JSON.stringify({ status: prevStatus }), isUpload ? null : itemId);
    });
    trx();

    // Setelah commit: ubah memori (SPEC 6.7 write-through; pop hanya bila DB sukses)
    this.memory.popStack(userId);
    if (cancelledPickupId !== null) {
      this.memory.getQueuePickup().removeWhere(e => Number(e.pickup_id) === Number(cancelledPickupId));
    }
    if (freedFleetId !== null) {
      this.memory.getRouteStops(freedFleetId).clear();
    }

    this.memory.addItemHistory(itemId, {
      aksi: 'UNDO',
      data: { status: prevStatus, undone_action: action.aksi },
      waktu: new Date().toISOString(),
      user_id: userId,
    });

    return this.getItemById(itemId);
  }

  // ==========================================
  // User Pickups (SPEC 10B)
  // ==========================================
  getUserPickups(userId) {
    return this.db.prepare(`
      SELECT p.*, i.judul as item_judul, i.status as item_status,
             n.nama as titik_nama, f.nama as fleet_nama, f.plat as fleet_plat
      FROM pickups p
      JOIN items i ON p.item_id = i.id
      JOIN nodes n ON p.titik_node_id = n.id
      LEFT JOIN fleets f ON p.fleet_id = f.id
      WHERE p.pengguna_id = ?
      ORDER BY p.waktu DESC
    `).all(userId);
  }

  cancelPickup(userId, pickupId) {
    const pickup = this.db.prepare('SELECT * FROM pickups WHERE id = ?').get(pickupId);
    if (!pickup) throw new Error('Pickup tidak ditemukan');
    if (pickup.pengguna_id !== userId) throw new Error('Bukan pemilik pickup');
    // FR-18: boleh dibatalkan selama belum MENUJU_LOKASI (MENUNGGU atau DITUGASKAN)
    if (!['MENUNGGU', 'DITUGASKAN'].includes(pickup.status)) {
      throw new Error(`Pickup tidak bisa dibatalkan pada status ${pickup.status} (sudah dalam perjalanan)`);
    }

    const trx = this.db.transaction(() => {
      this.db.prepare('UPDATE pickups SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run('DIBATALKAN', pickupId);

      // Jika sudah DITUGASKAN: bebaskan armada agar tidak menggantung
      if (pickup.status === 'DITUGASKAN' && pickup.fleet_id) {
        this.db.prepare('DELETE FROM route_stops WHERE fleet_id = ?').run(pickup.fleet_id);
        this.db.prepare('UPDATE fleets SET status = ?, idle_sejak = CURRENT_TIMESTAMP WHERE id = ?')
          .run('IDLE', pickup.fleet_id);
        this.db.prepare('UPDATE pickups SET fleet_id = NULL WHERE id = ?').run(pickupId);
        // Bersihkan antrean memory armada
        this.memory.getRouteStops(pickup.fleet_id)?.clear?.();
      }

      // Item kembali ke DIAJUKAN (karena pickup dibatalkan)
      this.db.prepare('UPDATE items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run('DIAJUKAN', pickup.item_id);

      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 0)
      `).run(userId, 'CANCEL_PICKUP', JSON.stringify({ status: pickup.status }), JSON.stringify({ status: 'DIBATALKAN' }), pickup.item_id);
    });
    trx();

    // Dequeue dari memory queue (jika masih MENUNGGU)
    this.memory.getQueuePickup().removeWhere(e => Number(e.pickup_id) === Number(pickupId));

    this.memory.addItemHistory(pickup.item_id, {
      aksi: 'CANCEL_PICKUP',
      data: { status: 'DIAJUKAN', undone_action: 'CREATE_PICKUP' },
      waktu: new Date().toISOString(),
      user_id: userId,
    });

    return { message: 'Pickup dibatalkan', item: this.getItemById(pickup.item_id) };
  }

  // ==========================================
  // Notifications (SPEC 10B)
  // ==========================================
  getUserNotifications(userId) {
    return this.db.prepare(`
      SELECT * FROM notifications WHERE user_id = ? ORDER BY waktu DESC
    `).all(userId);
  }

  // ==========================================
  // Dashboard (SPEC 10B)
  // ==========================================
  getUserDashboard(userId) {
    const items = this.getUserDonations(userId);
    const total = items.length;
    const byStatus = {};
    const byProgram = { jual: 0, service: 0, daur_ulang: 0, donasi: 0 };
    const statusProgramMap = {
      'TAYANG_JUAL': 'jual',
      'DIPESAN': 'jual',
      'TERJUAL': 'jual',
      'ANTRE_SERVICE': 'service',
      'DISERAHKAN': 'service',
      'SELESAI': 'service',
      'DAUR_ULANG': 'daur_ulang',
      'DIBONGKAR': 'daur_ulang',
      'KOMPONEN_TERSEDIA': 'daur_ulang',
      'SCAN_LOGAM': 'daur_ulang',
      'LOT_LOGAM': 'daur_ulang',
      'DIKIRIM_SMELTER': 'daur_ulang',
      'RESIDU': 'daur_ulang',
      'SIAP_DONASI': 'donasi',
      'DIDONASIKAN': 'donasi',
    };

    for (const item of items) {
      byStatus[item.status] = (byStatus[item.status] || 0) + 1;
      const prog = statusProgramMap[item.status];
      if (prog) byProgram[prog]++;
    }

    // Estimasi dampak sederhana (label "perkiraan")
    // Gunakan faktor dari .env jika ada, fallback default
    const KG_PER_ITEM = Number(process.env.IMPACT_KG_PER_ITEM) || 1.5;
    const CO2_PER_KG = Number(process.env.IMPACT_CO2_PER_KG) || 2.1;
    const totalKg = total * KG_PER_ITEM;
    const totalCo2 = totalKg * CO2_PER_KG;

    return {
      total_items: total,
      by_status: byStatus,
      by_program: byProgram,
      estimasi_dampak: {
        label: 'perkiraan',
        total_kg_ewaste: Math.round(totalKg * 10) / 10,
        total_kg_co2_dihindari: Math.round(totalCo2 * 10) / 10,
      },
    };
  }

  // ==========================================
  // Public: Kategori tree (flat dengan parent_id, is_b3)
  // ==========================================
  static getKategoriTree(db) {
    return db.prepare('SELECT id, name, parent_id, level, is_b3 FROM trees_kategori ORDER BY level, id').all();
  }

  // ==========================================
  // Public: Nodes tipe rumah (untuk pilih titik jemput)
  // ==========================================
  static getRumahNodes(db) {
    return db.prepare('SELECT id, nama, tipe, region_id, x, y FROM nodes WHERE tipe = ? ORDER BY nama').all('rumah');
  }
}