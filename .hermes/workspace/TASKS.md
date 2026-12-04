# TASKS.md — ReVolt Orkestrasi Tahap 6–9

## Tim
- **Orkestrator**: Hermes (session ini)
- **Dev (Senior Coder)**: sub-agent `sa-0-ca759959`
- **QA (Adversarial)**: sub-agent `sa-1-5a878c1b`
- **Researcher**: sub-agent untuk Tahap 9 (laporan)

## Alur
Tahap 6 → QA loop → Tahap 7 → QA loop → Tahap 8 → QA loop → Tahap 9

---

## Tahap 6 — Service, bongkar komponen, halaman part
- [ ] Dev: test/tahap6.test.js (alur service, komponen CRUD, part, undo, B3, restart)
- [ ] Dev: fix bug implementasi yang ditemukan
- [ ] QA: npm test hijau + audit edge cases + DoD SPEC §10
- [ ] Orkestrator: update PROGRESS.md, commit, lanjut Tahap 7

## Tahap 7 — API scan logam, simulator, lot logam
- [ ] Dev: POST /api/iot/scan (device_id + API key, enqueue scan -> metal_scans saat dequeue)
- [ ] Dev: POST /api/lots (petugas buat lot logam, admin pilih smelter, Dijkstra P1->S1)
- [ ] Dev: test/tahap7.test.js
- [ ] QA: verifikasi 401 tanpa API key, FIFO scan, lot -> smelter (11.0 km)
- [ ] Orkestrator: update PROGRESS.md, commit, lanjut Tahap 8

## Tahap 8 — Dashboard dampak + Lab Struktur Data
- [ ] Dev: GET /api/impact (rekursif per cabang Tree)
- [ ] Dev: GET /api/lab/:struktur (stack, queue, linked list, tree, rekursif, graph)
- [ ] Dev: test/tahap8.test.js
- [ ] QA: verifikasi setiap struktur via Lab sesuai PRD §13
- [ ] Orkestrator: update PROGRESS.md, commit, lanjut Tahap 9

## Tahap 9 — Pengujian menyeluruh + laporan
- [ ] QA: cek semua kriteria PRD §15 satu per satu
- [ ] Researcher: kumpulkan sumber untuk statistik e-waste/regulasi (jika dipakai)
- [ ] Dev: perbaiki temuan
- [ ] Orkestrator: laporan akhir + commit

## Current State
- Branch: `tahap-4` (Tahap 4-5 sudah di-commit)
- Test: 336 pass / 0 fail (baseline sebelum Tahap 6)
- Tahap 6: IN PROGRESS (dev + QA subagent)
