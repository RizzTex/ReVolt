// src/services/scheduler.js — Penjadwal berkala (Tahap 5)
// Jalan tiap jam (setInterval) dan lewat tombol manual Admin.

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