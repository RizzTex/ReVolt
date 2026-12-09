// src/services/service.js — Tahap 6: Service perangkat, bongkar komponen, halaman part

import { Stack } from '../structures/stack.js';
import { SinglyLinkedList } from '../structures/singly-linked-list.js';

/**
 * Cek B3: item.is_b3, kategori.is_b3, atau leluhur kategori B3.
 * Walk ancestor chain di DB (bukan memory tree — tree bisa basi setelah insert baru).
 * @param {object} row - Row join (is_b3, kategori_id)
 * @param {Database} db
 */
function _isB3(row, db) {
  if (row.is_b3 === 1) return true;
  const kat = db.prepare('SELECT is_b3 FROM trees_kategori WHERE id = ?').get(row.kategori_id);
  if (kat?.is_b3 === 1) return true;
  // Walk ancestor chain di DB
  let katId = row.kategori_id;
  while (katId != null) {
    const k = db.prepare('SELECT is_b3, parent_id FROM trees_kategori WHERE id = ?').get(katId);
    if (!k) break;
    if (k.is_b3 === 1) return true;
    katId = k.parent_id;
  }
  return false;
}

export class ServiceService {
  constructor(db, memory) {
    this.db = db;
    this.memory = memory;
  }

  // ==========================================
  // SERVICE JOBS (FR-32, FR-33, FR-34)
  // POST /api/items/:id/service
  // ==========================================
  recordServiceStep(petugasId, itemId, { langkah, hasil }) {
    // Validate item status: must be ANTRE_SERVICE
    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Barang tidak ditemukan');
    if (item.status !== 'ANTRE_SERVICE') {
      throw new Error(`Barang harus ANTRE_SERVICE, sekarang: ${item.status}`);
    }

    // SPEC 6.6: B3 tidak boleh diservice, termasuk kategori turunan B3
    if (_isB3(item, this.db)) {
      const error = new Error('Barang B3 tidak dapat diservice');
      error.statusCode = 409;
      throw error;
    }

    // Validate step result
    if (!['berhasil', 'gagal', 'lanjut'].includes(hasil)) {
      throw new Error('hasil harus berhasil, gagal, atau lanjut');
    }
    if (!langkah || langkah.trim() === '') {
      throw new Error('langkah tidak boleh kosong');
    }

    // Get existing service job or create new
    let serviceJob = this.db.prepare(
      'SELECT * FROM service_jobs WHERE item_id = ? AND hasil IS NULL'
    ).get(itemId);

    if (!serviceJob) {
      const selesai = this.db.prepare(
        'SELECT * FROM service_jobs WHERE item_id = ?'
      ).get(itemId);

      if (selesai) {
        // Putaran service baru: reset job lama (bukan INSERT -> melanggar UNIQUE item_id)
        this.db.prepare(
          "UPDATE service_jobs SET hasil = NULL, langkah = '[]', petugas_id = ?, waktu = CURRENT_TIMESTAMP WHERE id = ?"
        ).run(petugasId, selesai.id);
        serviceJob = this.db.prepare('SELECT * FROM service_jobs WHERE id = ?').get(selesai.id);
      } else {
        // Create new service job
        const info = this.db.prepare(
          'INSERT INTO service_jobs (item_id, petugas_id, langkah) VALUES (?, ?, \'[]\')'
        ).run(itemId, petugasId);
        serviceJob = this.db.prepare('SELECT * FROM service_jobs WHERE id = ?').get(info.lastInsertRowid);
      }

      // Add to service queue in memory
      this.memory.enqueueService({ item_id: itemId, service_job_id: serviceJob.id });
    } else if (serviceJob.petugas_id !== petugasId) {
      // Different petugas - could be allowed for handover, but let's track it
      this.db.prepare('UPDATE service_jobs SET petugas_id = ? WHERE id = ?').run(petugasId, serviceJob.id);
    }

    // Parse existing steps
    let steps = [];
    try {
      steps = JSON.parse(serviceJob.langkah || '[]');
    } catch {
      steps = [];
    }

    // Add new step
    const newStep = {
      langkah: langkah.trim(),
      hasil,
      waktu: new Date().toISOString(),
    };
    steps.push(newStep);

    // Update in DB
    const trx = this.db.transaction(() => {
      this.db.prepare('UPDATE service_jobs SET langkah = ? WHERE id = ?')
        .run(JSON.stringify(steps), serviceJob.id);

      // Log activity with bisa_undo = 1 for Stack undo
      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(petugasId, 'SERVICE_STEP', 
        JSON.stringify({ step_count: steps.length - 1 }),
        JSON.stringify({ step_count: steps.length, last_step: newStep }),
        itemId
      );
    });
    trx();

    // Push to petugas Stack for undo
    this.memory.pushStack(petugasId, {
      aksi: 'SERVICE_STEP',
      item_id: itemId,
      service_job_id: serviceJob.id,
      step_index: steps.length - 1,
      step_data: newStep,
    });

    // If hasil is 'berhasil' -> item to MENUNGGU_KEPUTUSAN
    // If hasil is 'gagal' -> item to DAUR_ULANG
    if (hasil === 'berhasil' || hasil === 'gagal') {
      const newStatus = hasil === 'berhasil' ? 'MENUNGGU_KEPUTUSAN' : 'DAUR_ULANG';
      // FR-34: hasil berhasil -> barang berfungsi baik; kondisi aktual ikut diperbarui
      const endTrx = this.db.transaction(() => {
        const kondisiSebelum = hasil === 'berhasil'
          ? this.db.prepare('SELECT kondisi_aktual FROM inspections WHERE item_id = ?').get(itemId)?.kondisi_aktual ?? null
          : null;

        this.db.prepare('UPDATE service_jobs SET hasil = ? WHERE id = ?')
          .run(hasil, serviceJob.id);

        this.db.prepare('UPDATE items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
          .run(newStatus, itemId);

        if (hasil === 'berhasil') {
          this.db.prepare("UPDATE inspections SET kondisi_aktual = 'berfungsi_baik' WHERE item_id = ?")
            .run(itemId);
        }

        this.db.prepare(`
          INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
          VALUES (?, ?, ?, ?, ?, 0)
        `).run(petugasId, 'SERVICE_SELESAI',
          JSON.stringify({ status: 'ANTRE_SERVICE', ...(hasil === 'berhasil' ? { kondisi_aktual: kondisiSebelum } : {}) }),
          JSON.stringify({ status: newStatus, hasil, ...(hasil === 'berhasil' ? { kondisi_aktual: 'berfungsi_baik' } : {}) }),
          itemId
        );

        // Remove from service queue (hanya entri item ini, bukan head buta)
        this.memory.removeServiceQueueByItem(itemId);
      });
      endTrx();

      this.memory.addItemHistory(itemId, {
        aksi: 'SERVICE_SELESAI',
        data: { status: newStatus, hasil, service_job_id: serviceJob.id },
        waktu: new Date().toISOString(),
        user_id: petugasId,
      });
    } else {
      this.memory.addItemHistory(itemId, {
        aksi: 'SERVICE_STEP',
        data: { step: newStep, step_count: steps.length },
        waktu: new Date().toISOString(),
        user_id: petugasId,
      });
    }

    return this.db.prepare('SELECT * FROM service_jobs WHERE id = ?').get(serviceJob.id);
  }

  // Undo last service step (FR-33)
  undoServiceStep(petugasId, itemId) {
    // Check stack for last SERVICE_STEP action for this item
    const stack = this.memory.getStack(petugasId);
    const stackArr = stack.toArray();
    
    // Find last SERVICE_STEP for this item
    let lastStepIdx = -1;
    let lastStepAction = null;
    for (let i = stackArr.length - 1; i >= 0; i--) {
      if (stackArr[i].aksi === 'SERVICE_STEP' && stackArr[i].item_id === itemId) {
        lastStepIdx = i;
        lastStepAction = stackArr[i];
        break;
      }
    }

    if (lastStepAction === null) {
      throw new Error('Tidak ada langkah service yang bisa di-undo untuk barang ini');
    }

    // Check if service job is already SELESAI
    const serviceJob = this.db.prepare(
      'SELECT * FROM service_jobs WHERE item_id = ? AND hasil IS NULL'
    ).get(itemId);

    if (!serviceJob) {
      throw new Error('Service job sudah selesai, tidak bisa di-undo');
    }

    // Get current steps
    let steps = [];
    try {
      steps = JSON.parse(serviceJob.langkah || '[]');
    } catch {
      steps = [];
    }

    // Verify step index matches
    if (lastStepAction.step_index >= steps.length) {
      throw new Error('Data langkah tidak konsisten');
    }

    // Remove the step
    const removedStep = steps.splice(lastStepAction.step_index, 1)[0];

    // Update DB
    const trx = this.db.transaction(() => {
      this.db.prepare('UPDATE service_jobs SET langkah = ? WHERE id = ?')
        .run(JSON.stringify(steps), serviceJob.id);

      // Log undo
      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo, dibatalkan)
        VALUES (?, ?, ?, ?, ?, 0, 1)
      `).run(petugasId, 'UNDO_SERVICE_STEP',
        JSON.stringify({ step_count: steps.length + 1, last_step: removedStep }),
        JSON.stringify({ step_count: steps.length }),
        itemId
      );
    });
    trx();

    // Remove from stack (pop to that index)
    // Since we only allow undo of last step for this item, we need to remove from stack
    // Rebuild stack without the undone action
    const newStackArr = stackArr.filter((_, idx) => idx !== lastStepIdx);
    // Note: Stack structure uses array internally, we need to reconstruct
    const StackClass = stack.constructor;
    const newStack = new StackClass();
    for (const action of newStackArr) {
      newStack.push(action);
    }
    this.memory.stacks.set(petugasId, newStack);

    this.memory.addItemHistory(itemId, {
      aksi: 'UNDO_SERVICE_STEP',
      data: { removed_step: removedStep, remaining_steps: steps.length },
      waktu: new Date().toISOString(),
      user_id: petugasId,
    });

    return this.db.prepare('SELECT * FROM service_jobs WHERE id = ?').get(serviceJob.id);
  }

  // Get service job detail
  getServiceJob(itemId) {
    return this.db.prepare('SELECT * FROM service_jobs WHERE item_id = ? ORDER BY id DESC LIMIT 1').get(itemId);
  }

  // ==========================================
  // COMPONENTS (FR-35, FR-36, FR-37)
  // Linked List operations for components
  // ==========================================

  // Add component from teardown (POST /api/items/:id/components)
  addComponent(petugasId, itemId, { nama, kondisi, berat }) {
    // Verify item is DAUR_ULANG
    const item = this.db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!item) throw new Error('Barang tidak ditemukan');
    if (item.status !== 'DAUR_ULANG') {
      throw new Error(`Barang harus DAUR_ULANG, sekarang: ${item.status}`);
    }

    if (!nama || nama.trim() === '') throw new Error('nama komponen wajib');
    if (kondisi && !['layak', 'tidak_layak'].includes(kondisi)) {
      throw new Error('kondisi harus layak atau tidak_layak');
    }

    // Insert component with status MENUNGGU_KEPUTUSAN
    const info = this.db.prepare(`
      INSERT INTO components (item_id, nama, kondisi, berat, harga, status)
      VALUES (?, ?, ?, ?, 0, 'MENUNGGU_KEPUTUSAN')
    `).run(itemId, nama.trim(), kondisi || null, berat || null);

    const componentId = info.lastInsertRowid;

    // Add to Linked List in memory (per item)
    this.memory.addComponent(itemId, {
      id: componentId,
      nama: nama.trim(),
      kondisi: kondisi || null,
      berat: berat || null,
      harga: 0,
      status: 'MENUNGGU_KEPUTUSAN'
    });

    // Log activity with bisa_undo = 1 for component operations
    this.db.prepare(`
      INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
      VALUES (?, ?, ?, ?, ?, 1)
    `).run(petugasId, 'ADD_COMPONENT',
      null,
      JSON.stringify({ component_id: componentId, nama }),
      itemId
    );

    this.memory.addItemHistory(itemId, {
      aksi: 'ADD_COMPONENT',
      data: { component_id: componentId, nama, status: 'MENUNGGU_KEPUTUSAN' },
      waktu: new Date().toISOString(),
      user_id: petugasId,
    });

    return this.db.prepare('SELECT * FROM components WHERE id = ?').get(componentId);
  }

  // Update component (Admin sets price and publishes)
  updateComponent(adminId, componentId, { nama, kondisi, berat, harga, status }) {
    const comp = this.db.prepare('SELECT * FROM components WHERE id = ?').get(componentId);
    if (!comp) throw new Error('Komponen tidak ditemukan');

    const updates = [];
    const params = [];
    const before = { ...comp };

    if (nama !== undefined) { updates.push('nama = ?'); params.push(nama); }
    if (kondisi !== undefined) { updates.push('kondisi = ?'); params.push(kondisi); }
    if (berat !== undefined) { updates.push('berat = ?'); params.push(berat); }
    if (harga !== undefined) { updates.push('harga = ?'); params.push(harga); }
    if (status !== undefined) {
      if (!['MENUNGGU_KEPUTUSAN', 'TAYANG_PART', 'TERJUAL'].includes(status)) {
        throw new Error('Status komponen tidak valid');
      }
      // Admin can set TAYANG_PART
      updates.push('status = ?'); params.push(status);
    }

    if (updates.length === 0) return comp;

    params.push(componentId);
    const trx = this.db.transaction(() => {
      this.db.prepare(`UPDATE components SET ${updates.join(', ')} WHERE id = ?`).run(...params);
      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 0)
      `).run(adminId, 'UPDATE_COMPONENT',
        JSON.stringify(before),
        JSON.stringify(this.db.prepare('SELECT * FROM components WHERE id = ?').get(componentId)),
        comp.item_id
      );
    });
    trx();

    // Update in-memory Linked List
    this._rebuildComponentList(comp.item_id);

    return this.db.prepare('SELECT * FROM components WHERE id = ?').get(componentId);
  }

  // Delete component
  deleteComponent(petugasId, componentId) {
    const comp = this.db.prepare('SELECT * FROM components WHERE id = ?').get(componentId);
    if (!comp) throw new Error('Komponen tidak ditemukan');
    if (comp.status !== 'MENUNGGU_KEPUTUSAN') {
      throw new Error('Hanya komponen MENUNGGU_KEPUTUSAN yang bisa dihapus');
    }

    const trx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM components WHERE id = ?').run(componentId);
      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(petugasId, 'DELETE_COMPONENT',
        JSON.stringify({ component_id: componentId, nama: comp.nama }),
        null,
        comp.item_id
      );
    });
    trx();

    // Rebuild Linked List
    this._rebuildComponentList(comp.item_id);

    this.memory.addItemHistory(comp.item_id, {
      aksi: 'DELETE_COMPONENT',
      data: { component_id: componentId, nama: comp.nama },
      waktu: new Date().toISOString(),
      user_id: petugasId,
    });

    return { deleted: true, component_id: componentId };
  }

  // Search components in item's teardown (Linked List traversal)
  searchComponents(itemId, { nama, status } = {}) {
    let sql = 'SELECT * FROM components WHERE item_id = ?';
    const params = [itemId];

    if (nama) { sql += ' AND nama LIKE ?'; params.push(`%${nama}%`); }
    if (status) { sql += ' AND status = ?'; params.push(status); }

    sql += ' ORDER BY id ASC';
    return this.db.prepare(sql).all(...params);
  }

  // Get all components for an item
  getComponents(itemId) {
    return this.db.prepare('SELECT * FROM components WHERE item_id = ? ORDER BY id ASC').all(itemId);
  }

  // Admin publish component to part page (TAYANG_PART)
  publishComponent(adminId, componentId, { harga }) {
    const comp = this.db.prepare('SELECT * FROM components WHERE id = ?').get(componentId);
    if (!comp) throw new Error('Komponen tidak ditemukan');
    if (comp.status !== 'MENUNGGU_KEPUTUSAN') {
      throw new Error('Hanya komponen MENUNGGU_KEPUTUSAN yang bisa ditayangkan');
    }
    if (!harga || harga <= 0) throw new Error('Harga wajib dan > 0 untuk tayang part');

    const trx = this.db.transaction(() => {
      this.db.prepare('UPDATE components SET status = \'TAYANG_PART\', harga = ? WHERE id = ?')
        .run(harga, componentId);
      this.db.prepare(`
        INSERT INTO activity_log (user_id, aksi, data_sebelum, data_sesudah, item_id, bisa_undo)
        VALUES (?, ?, ?, ?, ?, 0)
      `).run(adminId, 'PUBLISH_COMPONENT',
        JSON.stringify({ status: 'MENUNGGU_KEPUTUSAN', harga: comp.harga }),
        JSON.stringify({ status: 'TAYANG_PART', harga }),
        comp.item_id
      );
    });
    trx();

    this._rebuildComponentList(comp.item_id);

    return this.db.prepare('SELECT * FROM components WHERE id = ?').get(componentId);
  }

  // ==========================================
  // PARTS PAGE (FR-37)
  // GET /api/parts
  // ==========================================
  getParts(filters = {}) {
    let sql = `
      SELECT c.*, i.judul AS item_judul, i.owner_id, i.kategori_id, i.is_b3
      FROM components c
      JOIN items i ON c.item_id = i.id
      WHERE c.status = 'TAYANG_PART'
    `;
    const params = [];

    if (filters.q) {
      sql += ' AND c.nama LIKE ?';
      const like = `%${filters.q}%`;
      params.push(like);
    }
    if (filters.harga_min != null) {
      sql += ' AND c.harga >= ?';
      params.push(Number(filters.harga_min));
    }
    if (filters.harga_max != null) {
      sql += ' AND c.harga <= ?';
      params.push(Number(filters.harga_max));
    }

    sql += ' ORDER BY c.id DESC';
    const rows = this.db.prepare(sql).all(...params);

    // Filter B3 di server: exclude items where item.is_b3=1 OR kategori.is_b3=1 OR ancestor is B3
    return rows.filter(r => !_isB3(r, this.db));
  }

  getPartDetail(componentId) {
    const comp = this.db.prepare(`
      SELECT c.*, i.judul AS item_judul, i.owner_id, i.kategori_id, i.is_b3
      FROM components c
      JOIN items i ON c.item_id = i.id
      WHERE c.id = ? AND c.status = 'TAYANG_PART'
    `).get(componentId);
    if (!comp) return null;

    // B3 check: return null (-> 404) for B3 items
    if (_isB3(comp, this.db)) return null;

    return comp;
  }

  // ==========================================
  // HELPERS
  // ==========================================
  _rebuildComponentList(itemId) {
    const list = this.memory.getComponentList(itemId);
    list.clear();
    const components = this.db.prepare('SELECT * FROM components WHERE item_id = ? ORDER BY id ASC').all(itemId);
    for (const c of components) {
      list.insertAtTail(c);
    }
  }
}