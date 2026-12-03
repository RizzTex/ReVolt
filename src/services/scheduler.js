// src/services/scheduler.js — Penjadwal berkala (Tahap 5)
// Jalan tiap jam (setInterval) dan lewat tombol manual Admin.

const LISTING_DAYS = 15; // aturan 15 hari: TAYANG_JUAL -> SIAP_DONASI

// Cek barang TAYANG_JUAL yang sudah lewat 15 hari sejak dibuat.
// Update status + catat activity_log (bisa_undo=1) + notifikasi stack admin.
// Kembalikan jumlah barang yang di-expire.
export function checkExpiredListings(db, memory) {
  const items = db.prepare(`
    SELECT id, status FROM items
    WHERE status = 'TAYANG_JUAL' AND created_at <= datetime('now', ?)
  `).all(`-${LISTING_DAYS} days`);

  if (items.length === 0) return 0;

  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
  if (!admin) throw new Error('Admin tidak ditemukan');
  let expired = 0;

  for (const item of items) {
    const before = { status: item.status };
    const after = { status: 'SIAP_DONASI' };

    const trx = db.transaction(() => {
      db.prepare("UPDATE items SET status = 'SIAP_DONASI', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(item.id);

      // pushStack juga menulis activity_log dalam transaksi ini
      memory.pushStack(admin.id, {
        aksi: 'ITEM_EXPIRED_LISTING',
        data_sebelum: before,
        data_sesudah: after,
        item_id: item.id,
      });
    });
    trx();
    expired++;
  }

  return expired;
}

// Jalankan checkExpiredListings tiap intervalMs (default 1 jam).
export function startScheduler(db, memory, intervalMs = 60 * 60 * 1000) {
  const timer = setInterval(() => {
    try {
      const n = checkExpiredListings(db, memory);
      if (n > 0) console.log(`[scheduler] ${n} barang -> SIAP_DONASI`);
    } catch (e) {
      console.error('[scheduler] gagal cek kadaluarsa listing:', e.message);
    }
  }, intervalMs);
  if (timer.unref) timer.unref(); // jangan blok proses node
  return timer;
}

export class Scheduler {
  constructor(salesService, intervalMs = 60 * 60 * 1000) {
    this.sales = salesService;
    this.intervalMs = intervalMs;
    this.timer = null;
  }

  runOnce() {
    return this.sales.runScheduledJobs();
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      try {
        const r = this.sales.runScheduledJobs();
        console.log(`[scheduler] jobs: expired=${r.expiredOrders} siapDonasi=${r.readyForDonation} next=${r.processedOrders}`);
      } catch (e) {
        console.error('[scheduler] error:', e.message);
      }
    }, this.intervalMs);
    // Jangan blok proses node
    if (this.timer.unref) this.timer.unref();
    console.log(`[scheduler] aktif tiap ${Math.round(this.intervalMs / 1000)}s`);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
