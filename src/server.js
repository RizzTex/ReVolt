import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Database from 'better-sqlite3';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Memory } from './memory.js';
import { ItemsService } from './services/items.js';
import { PickupsService } from './services/pickups.js';
import { SalesService } from './services/sales.js';
import { DonationService } from './services/donation.js';
import { ScanService } from './services/scan.js';
import { Scheduler } from './services/scheduler.js';
import { ImpactService } from './services/impact.js';
import { LabService } from './services/lab.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const uploadDir = path.join(__dirname, '..', 'uploads');

// --- Konfigurasi ---
const app = express();
const port = process.env.PORT ? Number(process.env.PORT) : 3000;
const jwtSecret = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '24h';

// --- Middleware Express ---
app.use(express.json());
app.use(cookieParser());
app.use('/uploads', express.static(uploadDir));
// Frontend statis (index.html menjadi beranda publik; lab.html tetap di /lab.html)
app.use(express.static(path.join(__dirname, '..', 'public')));

// --- Koneksi Database ---
const db = new Database(process.env.DB_PATH || './revolt.sqlite', { verbose: console.log });

// --- Setup Multer (upload foto) ---
const upload = multer({ dest: uploadDir });

// --- Inisialisasi Memory & Services ---
const memory = new Memory(db);
// Export memory for tests
export { memory };
memory.loadAll();

const itemsService = new ItemsService(db, memory);
const pickupsService = new PickupsService(db, memory);
const salesService = new SalesService(db, memory);
const donationService = new DonationService(db, memory);
const scanService = new ScanService(db, memory);
const scheduler = new Scheduler(salesService);
const impactService = new ImpactService(db, memory);
const labService = new LabService();
// Export services for tests
export { pickupsService };

// --- Fungsi hash password ---
const hashPassword = (password) => bcrypt.hash(password, Number(process.env.BCRYPT_ROUNDS) || 10);

// --- Fungsi verifikasi password ---
const verifyPassword = async (candidate, hashed) => bcrypt.compare(candidate, hashed);

// --- Generate JWT ---
const generateToken = (userId, role) => jwt.sign({ userId, role }, jwtSecret, { expiresIn: jwtExpiresIn });

// ==========================================
// ROUTES: Auth (Registrasi & Login)
// ==========================================

// Registrasi pengguna baru
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'Semua field wajib diisi' });
  }
  if (!['admin', 'petugas', 'driver', 'pengguna'].includes(role)) {
    return res.status(400).json({ error: 'Role tidak valid' });
  }

  // Cek apakah email sudah terdaftar
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'Email sudah terdaftar' });
  }

  const hashedPw = await hashPassword(password);
  const stmt = db.prepare('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)');
  const info = stmt.run(name, email, hashedPw, role);

  res.status(201).json({
    message: 'Registrasi berhasil',
    user: { id: info.lastInsertRowid, name, email, role },
  });
});

// Login — mengembalikan token di cookie httpOnly
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) {
    return res.status(401).json({ error: 'Kredensial salah' });
  }

  const valid = await verifyPassword(password, user.password);
  if (!valid) {
    return res.status(401).json({ error: 'Kredensial salah' });
  }

  // Hapus password dari respons
  const { password: _pw, ...userWithoutPw } = user;

  const token = generateToken(user.id, user.role);

  // Set cookie httpOnly + optional SameSite
  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000, // 1 hari
  });

  res.json({ message: 'Login berhasil', user: userWithoutPw });
});

// Logout — hapus cookie
app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('token', { httpOnly: true, sameSite: 'lax' });
  res.json({ message: 'Logout berhasil' });
});

// --- Middleware: Verify token dari cookie atau Authorization header ---
const verifyToken = (req, res, next) => {
  // Cek cookie dulu
  let token = req.cookies?.token;
  
  // Fallback ke Authorization header
  if (!token) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    }
  }

  if (!token) {
    return res.status(401).json({ error: 'Token tidak ditemukan' });
  }

  try {
    const decoded = jwt.verify(token, jwtSecret);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Token tidak valid atau kadaluarsa' });
  }
};

// --- Middleware: Cek role ---
const checkRole = (allowedRoles) => (req, res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Akses ditolak: role tidak diizinkan' });
  }
  next();
};

// ==========================================
// TAHAP 3: ROUTES ITEMS & PICKUPS
// ==========================================

// --- Helper error handler ---
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// 1. UPLOAD FORM BARANG (Pengguna)
// POST /api/pengguna/donasi
app.post('/api/pengguna/donasi', verifyToken, checkRole(['pengguna']), upload.array('foto', 5), asyncHandler(async (req, res) => {
  try {
    const result = await itemsService.uploadItem(req.user.userId, req.body, req.files);
    res.status(201).json({ message: 'Barang berhasil diunggah', ...result });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

// 2. LIST DONASI PENGGUNA
// GET /api/pengguna/donasi
app.get('/api/pengguna/donasi', verifyToken, checkRole(['pengguna']), (req, res) => {
  const donations = itemsService.getUserDonations(req.user.userId);
  res.json(donations);
});

// 3. DETAIL ITEM
// GET /api/items/:id (semua role yang login)
app.get('/api/items/:id', verifyToken, (req, res) => {
  const item = itemsService.getItemById(Number(req.params.id));
  if (!item) return res.status(404).json({ error: 'Barang tidak ditemukan' });
  res.json(item);
});

// 4. KONFIRMASI PENERIMAAN DI POSKO (Petugas Posko)
// POST /api/petugas/barang/:id/terima
app.post('/api/petugas/barang/:id/terima', verifyToken, checkRole(['petugas']), asyncHandler(async (req, res) => {
  try {
    const item = itemsService.receiveAtPosko(req.user.userId, Number(req.params.id));
    res.json({ message: 'Barang diterima di posko', item });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

// 5. MASUKKAN KE ANTREAN PENGECEKAN (Petugas Posko)
// POST /api/petugas/barang/:id/cek
app.post('/api/petugas/barang/:id/cek', verifyToken, checkRole(['petugas']), asyncHandler(async (req, res) => {
  try {
    const item = itemsService.queueForInspection(req.user.userId, Number(req.params.id));
    res.json({ message: 'Barang masuk antrean pengecekan', item });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

// 6. LIST BARANG MENUNGGU PENGECEKAN (Petugas Posko)
// GET /api/petugas/barang
app.get('/api/petugas/barang', verifyToken, checkRole(['petugas', 'admin']), (req, res) => {
  const items = itemsService.getItemsForInspection(req.query.status);
  res.json(items);
});

// 7. ANTREAN PENGECEKAN (Petugas Posko)
// GET /api/petugas/antrean-cek
app.get('/api/petugas/antrean-cek', verifyToken, checkRole(['petugas', 'admin']), (req, res) => {
  const queue = itemsService.getInspectionQueue();
  res.json(queue);
});

// 8. INSPEKSI BARANG - isi form hasil cek (Petugas Posko)
// POST /api/petugas/inspeksi
app.post('/api/petugas/inspeksi', verifyToken, checkRole(['petugas']), upload.array('foto', 5), asyncHandler(async (req, res) => {
  try {
    const { item_id, kondisi_aktual, rekomendasi, usulan_harga, foto_tambahan } = req.body || {};
    const uploadedPaths = Array.isArray(req.files) && req.files.length > 0
      ? req.files.map(f => `/uploads/${f.filename}`)
      : [];
    let bodyPaths = [];
    if (Array.isArray(foto_tambahan)) {
      bodyPaths = foto_tambahan;
    } else if (typeof foto_tambahan === 'string' && foto_tambahan.trim()) {
      try {
        const parsed = JSON.parse(foto_tambahan);
        bodyPaths = Array.isArray(parsed) ? parsed : [foto_tambahan];
      } catch {
        bodyPaths = [foto_tambahan];
      }
    }
    const combinedFoto = [...bodyPaths, ...uploadedPaths];
    const parsedHarga = usulan_harga !== undefined && usulan_harga !== '' && usulan_harga !== null
      ? Number(usulan_harga)
      : null;

    const item = itemsService.submitInspection(req.user.userId, Number(item_id), {
      kondisi_aktual,
      rekomendasi,
      usulan_harga: Number.isFinite(parsedHarga) ? parsedHarga : null,
      foto_tambahan: combinedFoto.length > 0 ? combinedFoto : null,
    });
    res.json({ message: 'Inspeksi disimpan, barang menunggu keputusan admin', item });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

// 9. KEPUTUSAN ADMIN
// POST /api/admin/barang/:id/keputusan
app.post('/api/admin/barang/:id/keputusan', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  try {
    const { keputusan, harga } = req.body;
    const item = itemsService.makeDecision(req.user.userId, Number(req.params.id), { keputusan, harga });
    res.json({ message: 'Keputusan disimpan', item });
  } catch (e) {
    res.status(e.statusCode || 400).json({ error: e.message });
  }
}));

// 10. UNDO KEPUTUSAN / AKSI (Admin)
// PUT /api/admin/barang/:id/undo
app.put('/api/admin/barang/:id/undo', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  try {
    const item = itemsService.undoAction(req.user.userId, Number(req.params.id), true);
    res.json({ message: 'Aksi dibatalkan (undo)', item });
  } catch (e) {
    res.status(e.statusCode || 400).json({ error: e.message });
  }
}));

// Admin: daftar semua item (opsional ?status=... atau ?tayang=jual)
app.get('/api/admin/items', verifyToken, checkRole(['admin']), (req, res) => {
  const { status, tayang } = req.query;
  let where = '';
  const params = [];
  if (tayang === 'jual') {
    where = "WHERE i.status = 'TAYANG_JUAL'";
  } else if (status) {
    where = 'WHERE i.status = ?';
    params.push(status);
  }
  const rows = db.prepare(`
    SELECT i.*, c.name as kategori_nama, u.name as pengguna_nama,
           (SELECT url_foto FROM item_photos WHERE item_id = i.id AND urutan = 0) as foto_utama
    FROM items i
    JOIN trees_kategori c ON i.kategori_id = c.id
    JOIN users u ON i.owner_id = u.id
    ${where}
    ORDER BY i.updated_at DESC
  `).all(...params);
  res.json(rows);
});

// ==========================================
// TAHAP 10B: ROUTES PENGGUNA
// ==========================================

// User: buat permintaan jemput untuk barang yang sudah ada
// POST /api/pengguna/pickups { item_id, titik_node_id }
app.post('/api/pengguna/pickups', verifyToken, checkRole(['pengguna']), asyncHandler(async (req, res) => {
  try {
    const { item_id, titik_node_id } = req.body || {};
    const itemId = Number(item_id);
    if (!itemId) return res.status(400).json({ error: 'item_id wajib diisi' });
    if (!titik_node_id) return res.status(400).json({ error: 'titik_node_id wajib diisi' });

    // Validasi node: tipe rumah
    const node = db.prepare('SELECT id, tipe FROM nodes WHERE id = ?').get(titik_node_id);
    if (!node) return res.status(400).json({ error: 'Titik jemput tidak valid' });
    if (node.tipe !== 'rumah') return res.status(400).json({ error: 'Titik jemput harus node rumah' });

    // Validasi kepemilikan + cara_serah handled in createPickupRequest
    const pickup = await itemsService.createPickupRequest(req.user.userId, itemId, titik_node_id);
    res.status(201).json({ message: 'Permintaan jemput dibuat', pickup });
  } catch (e) {
    const code = e.message === 'Bukan pemilik barang' ? 403 : 400;
    res.status(code).json({ error: e.message });
  }
}));

// User: daftar pickup miliknya
// GET /api/pengguna/pickups
app.get('/api/pengguna/pickups', verifyToken, checkRole(['pengguna']), (req, res) => {
  const pickups = itemsService.getUserPickups(req.user.userId);

  // Sertakan posisi antrean dari memory queue (1-indexed)
  const queueArr = memory.getQueuePickup().toArray();
  const withQueue = pickups.map(p => {
    let posisi = null;
    if (p.status === 'MENUNGGU') {
      const idx = queueArr.findIndex(q => Number(q.pickup_id) === Number(p.id));
      if (idx >= 0) posisi = idx + 1;
    }
    return { ...p, posisi_antrean: posisi };
  });

  res.json(withQueue);
});

// User: batalkan pickup (FR-18: selama belum MENUJU_LOKASI)
// PUT /api/pengguna/pickups/:id/cancel
app.put('/api/pengguna/pickups/:id/cancel', verifyToken, checkRole(['pengguna']), asyncHandler(async (req, res) => {
  try {
    const result = itemsService.cancelPickup(req.user.userId, Number(req.params.id));
    res.json(result);
  } catch (e) {
    const code = e.message.startsWith('Bukan pemilik') ? 403 : 400;
    res.status(code).json({ error: e.message });
  }
}));

// User: undo aksi terakhir pada barang miliknya
// PUT /api/pengguna/barang/:id/undo
app.put('/api/pengguna/barang/:id/undo', verifyToken, checkRole(['pengguna']), asyncHandler(async (req, res) => {
  try {
    const item = itemsService.undoAction(req.user.userId, Number(req.params.id), false);
    res.json({ message: 'Aksi dibatalkan (undo)', item });
  } catch (e) {
    const code = e.message === 'Bukan pemilik barang' ? 403 : (e.statusCode || 400);
    res.status(code).json({ error: e.message });
  }
}));

// User: notifikasi
// GET /api/pengguna/notifikasi
app.get('/api/pengguna/notifikasi', verifyToken, checkRole(['pengguna']), (req, res) => {
  res.json(itemsService.getUserNotifications(req.user.userId));
});

// User: dashboard pribadi
// GET /api/pengguna/dashboard
app.get('/api/pengguna/dashboard', verifyToken, checkRole(['pengguna']), (req, res) => {
  res.json(itemsService.getUserDashboard(req.user.userId));
});

// Public: kategori tree (flat) untuk form upload
// GET /api/public/kategori
app.get('/api/public/kategori', (req, res) => {
  res.json(ItemsService.getKategoriTree(db));
});

// Public: node rumah untuk pilihan titik jemput
// GET /api/public/nodes
app.get('/api/public/nodes', (req, res) => {
  res.json(ItemsService.getRumahNodes(db));
});

// Public: graph lengkap (nodes + edges) untuk peta SVG
// GET /api/public/graph
app.get('/api/public/graph', (req, res) => {
  const nodes = db.prepare('SELECT id, nama, tipe, region_id, x, y, lat, lng FROM nodes ORDER BY id').all();
  // Edge tak berarah disimpan berpasangan; kirim sekali saja (from_id < to_id).
  const edges = db.prepare(
    'SELECT from_id, to_id, jarak FROM edges WHERE from_id < to_id ORDER BY from_id, to_id'
  ).all();
  res.json({ nodes, edges });
});

// Pengguna: lacak armada yang menjemput barangnya saja (10C)
// GET /api/pengguna/armada
app.get('/api/pengguna/armada', verifyToken, checkRole(['pengguna']), (req, res) => {
  res.json(pickupsService.getUserFleetTrackings(req.user.userId));
});

// ==========================================
// PICKUP ROUTES
// ==========================================

// Assign fleet ke pickup (Admin)
// POST /api/admin/pickups/:id/assign
app.post('/api/admin/pickups/:id/assign', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  try {
    const { fleet_id } = req.body;
    const pickup = pickupsService.assignFleet(req.user.userId, Number(req.params.id), fleet_id);
    res.json({ message: 'Armada ditugaskan', pickup });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

// Driver update pickup status
// PUT /api/driver/pickups/:id/status
app.put('/api/driver/pickups/:id/status', verifyToken, checkRole(['driver']), asyncHandler(async (req, res) => {
  try {
    const { status } = req.body;
    const pickup = pickupsService.updatePickupStatus(req.user.userId, Number(req.params.id), status);
    res.json({ message: 'Status pickup diperbarui', pickup });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

// Driver route-stops (10D-4)
app.post('/api/driver/route-stops', verifyToken, checkRole(['driver']), asyncHandler(async (req, res) => {
  try {
    const route_stops = pickupsService.addRouteStopForDriver(req.user.userId, req.body || {});
    res.status(201).json({ message: 'Titik singgah ditambahkan', route_stops });
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
}));

app.delete('/api/driver/route-stops/:id', verifyToken, checkRole(['driver']), asyncHandler(async (req, res) => {
  try {
    const route_stops = pickupsService.deleteRouteStopForDriver(req.user.userId, req.params.id);
    res.json({ message: 'Titik singgah dihapus', route_stops });
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
}));

// Get pickup by ID
// GET /api/pickups/:id
app.get('/api/pickups/:id', verifyToken, (req, res) => {
  const pickup = pickupsService.getPickupById(Number(req.params.id));
  if (!pickup) return res.status(404).json({ error: 'Pickup tidak ditemukan' });
  res.json(pickup);
});

// List all pickups (Admin)
// GET /api/admin/pickups
app.get('/api/admin/pickups', verifyToken, checkRole(['admin']), (req, res) => {
  const pickups = pickupsService.getAllPickups();
  res.json(pickups);
});

// Get pickup queue (Admin)
// GET /api/admin/pickups/queue
app.get('/api/admin/pickups/queue', verifyToken, checkRole(['admin']), (req, res) => {
  const queue = pickupsService.getPickupQueue();
  res.json(queue);
});

// Auto assign (Admin)
// POST /api/admin/pickups/auto-assign
app.post('/api/admin/pickups/auto-assign', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const results = pickupsService.autoAssign(req.user.userId);
  res.json({ message: 'Auto assign selesai', results });
}));

// ==========================================
// TAHAP 5: SHOWCASE, ORDERS, DONASI, SCHEDULER
// ==========================================

// --- SHOWCASE (Publik, FR-24/25/26) ---
app.get('/api/showcase', (req, res) => {
  const items = salesService.getShowcase({
    kategori_id: req.query.kategori_id,
    kondisi: req.query.kondisi,
    q: req.query.q,
    harga_min: req.query.harga_min,
    harga_max: req.query.harga_max,
    urut: req.query.urut,
  });
  res.json(items);
});

app.get('/api/showcase/:id', (req, res) => {
  const item = salesService.getShowcaseDetail(Number(req.params.id));
  if (!item) return res.status(404).json({ error: 'Barang tidak ditemukan atau tidak tayang' });
  res.json(item);
});

// --- ORDERS (FR-27/28/29/31) ---
app.post('/api/orders', verifyToken, checkRole(['pengguna']), asyncHandler(async (req, res) => {
  // B3 check for part orders (SPEC 6.6) — must return 409
  if (req.body.jenis === 'part' && req.body.component_id) {
    const comp = salesService.db.prepare(`
      SELECT c.*, i.is_b3 AS item_is_b3, i.kategori_id
      FROM components c
      JOIN items i ON c.item_id = i.id
      WHERE c.id = ?
    `).get(req.body.component_id);
    if (!comp) return res.status(404).json({ error: 'Part tidak ditemukan' });
    if (comp.status !== 'TAYANG_PART') return res.status(409).json({ error: 'Part tidak sedang dijual' });
    if (comp.item_is_b3 === 1) return res.status(409).json({ error: 'Part B3 tidak dapat dipesan' });
    // Walk ancestor chain di DB (bukan memory tree — tree bisa basi setelah insert baru).
    let katId = comp.kategori_id;
    while (katId != null) {
      const k = salesService.db.prepare('SELECT is_b3, parent_id FROM trees_kategori WHERE id = ?').get(katId);
      if (!k) break;
      if (k.is_b3 === 1) return res.status(409).json({ error: 'Part B3 tidak dapat dipesan' });
      katId = k.parent_id;
    }
  }

  try {
    const order = salesService.createOrder(req.user.userId, req.body);
    res.status(201).json({ message: 'Pesanan dibuat', order });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

app.get('/api/orders/my', verifyToken, checkRole(['pengguna']), (req, res) => {
  res.json(salesService.getMyOrders(req.user.userId));
});

app.post('/api/orders/:id/confirm', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  try {
    const order = salesService.confirmPayment(req.user.userId, Number(req.params.id));
    res.json({ message: 'Pembayaran dikonfirmasi', order });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

app.post('/api/orders/:id/handover', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  try {
    const order = salesService.handover(req.user.userId, Number(req.params.id));
    res.json({ message: 'Serah terima dicatat', order });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

// --- DONASI (FR-30) ---
app.get('/api/admin/donation/candidates', verifyToken, checkRole(['admin']), (req, res) => {
  res.json(donationService.getCandidates());
});

app.get('/api/admin/donation/route/:itemId', verifyToken, checkRole(['admin']), (req, res) => {
  try {
    res.json(donationService.getRoute(Number(req.params.itemId)));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/admin/donation', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  try {
    const { item_id, partner_id } = req.body;
    const result = donationService.donate(req.user.userId, Number(item_id), Number(partner_id));
    res.status(201).json({ message: 'Donasi dicatat', ...result });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

// --- SCHEDULER MANUAL (Admin) ---
app.post('/api/admin/jobs/run', verifyToken, checkRole(['admin']), (req, res) => {
  const result = scheduler.runOnce();
  res.json({ message: 'Scheduler dijalankan', result });
});

// ==========================================
// ROUTE CONTOH: Proteksi per role (legacy Tahap 1)
// ==========================================
app.get('/api/admin/dashboard', verifyToken, checkRole(['admin']), (req, res) => {
  res.json({ message: 'Dashboard admin', user: req.user.role });
});

app.get('/api/driver/armada', verifyToken, checkRole(['driver']), asyncHandler(async (req, res) => {
  const positions = pickupsService.getFleetPositions(req.user.userId);
  if (!positions) {
    return res.status(404).json({ message: 'Armada tidak ditemukan untuk driver ini' });
  }
  res.json(positions);
}));

// Admin: lihat semua armada
app.get('/api/admin/fleets', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  res.json(pickupsService.getAllFleets());
}));

// Admin: daftar semua pesanan (dengan join judul item/part & nama pembeli)
app.get('/api/admin/orders', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const orders = salesService.getSalesOrders(req.user.userId, true);
  const enriched = [];
  for (const o of orders) {
    const item = o.item_id ? db.prepare('SELECT judul, harga FROM items WHERE id = ?').get(o.item_id) : null;
    const comp = o.component_id ? db.prepare('SELECT nama, harga FROM components WHERE id = ?').get(o.component_id) : null;
    const buyerId = o.buyer_id || o.pembeli_id;
    const buyer = buyerId ? db.prepare('SELECT name, email FROM users WHERE id = ?').get(buyerId) : null;
    enriched.push({
      ...o,
      item_judul: item?.judul || comp?.nama || null,
      harga: item?.harga ?? comp?.harga ?? null,
      buyer_name: buyer?.name || null,
      buyer_email: buyer?.email || null,
    });
  }
  res.json(enriched);
}));

// Admin: daftar pengguna (tanpa password_hash)
app.get('/api/admin/users', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const users = db.prepare('SELECT id, name, email, role, sub_tugas, created_at FROM users ORDER BY id').all();
  res.json(users);
}));

// Admin: ubah role pengguna
app.put('/api/admin/users/:id/role', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const targetId = Number(req.params.id);
  const { role } = req.body || {};
  const validRoles = ['pengguna', 'petugas', 'driver', 'admin'];
  if (!validRoles.includes(role)) {
    return res.status(400).json({ error: 'Role tidak valid' });
  }
  if (targetId === req.user.userId) {
    return res.status(409).json({ error: 'Tidak bisa mengubah role sendiri' });
  }
  const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(targetId);
  if (!user) {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
  }
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
  res.json({ message: 'Role diperbarui', user: { id: targetId, role } });
}));

// ==========================================
// MASTER DATA ADMIN (Kategori, Nodes, Partners)
// ==========================================

// Kategori: list (tree flat)
app.get('/api/admin/kategori', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const rows = db.prepare('SELECT id, name, parent_id, level, is_b3 FROM trees_kategori ORDER BY level, id').all();
  res.json(rows);
}));

// Kategori: create
app.post('/api/admin/kategori', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const { name, parent_id, is_b3 } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Nama kategori wajib diisi' });
  }
  const pid = parent_id ? Number(parent_id) : null;
  if (pid) {
    const parent = db.prepare('SELECT * FROM trees_kategori WHERE id = ?').get(pid);
    if (!parent) return res.status(400).json({ error: 'Parent kategori tidak ditemukan' });
  }
  const level = pid ? (db.prepare('SELECT level FROM trees_kategori WHERE id = ?').get(pid).level + 1) : 0;
  const info = db.prepare('INSERT INTO trees_kategori (name, parent_id, level, is_b3) VALUES (?, ?, ?, ?)')
    .run(name.trim(), pid, level, is_b3 ? 1 : 0);
  const newId = info.lastInsertRowid;
  // Reload memory tree
  memory.trees.kategori = new (await import('./structures/tree.js')).Tree();
  memory._loadTreesKategori();
  res.status(201).json({ id: newId, name: name.trim(), parent_id: pid, level, is_b3: is_b3 ? 1 : 0 });
}));

// Kategori: update
app.put('/api/admin/kategori/:id', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { name, parent_id, is_b3 } = req.body;
  const existing = db.prepare('SELECT * FROM trees_kategori WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Kategori tidak ditemukan' });
  if (name !== undefined) {
    if (!name.trim()) return res.status(400).json({ error: 'Nama tidak boleh kosong' });
    db.prepare('UPDATE trees_kategori SET name = ? WHERE id = ?').run(name.trim(), id);
  }
  if (parent_id !== undefined) {
    const pid = parent_id ? Number(parent_id) : null;
    if (pid) {
      if (pid === id) return res.status(400).json({ error: 'Tidak bisa jadi parent diri sendiri' });
      // Cek siklus: parent tidak boleh di subtree ini
      const checkCycle = db.prepare('WITH RECURSIVE subtree(id) AS (SELECT ? UNION ALL SELECT t.id FROM trees_kategori t JOIN subtree s ON t.parent_id = s.id) SELECT id FROM subtree').all(id);
      if (checkCycle.some(r => r.id === pid)) return res.status(400).json({ error: 'Parent tidak boleh di subtree kategori ini' });
      const parent = db.prepare('SELECT * FROM trees_kategori WHERE id = ?').get(pid);
      if (!parent) return res.status(400).json({ error: 'Parent kategori tidak ditemukan' });
    }
    const level = pid ? (db.prepare('SELECT level FROM trees_kategori WHERE id = ?').get(pid).level + 1) : 0;
    // Update level untuk subtree ini
    const updateLevel = (nodeId, newLevel) => {
      db.prepare('UPDATE trees_kategori SET level = ? WHERE id = ?').run(newLevel, nodeId);
      const children = db.prepare('SELECT id FROM trees_kategori WHERE parent_id = ?').all(nodeId);
      for (const c of children) updateLevel(c.id, newLevel + 1);
    };
    db.prepare('UPDATE trees_kategori SET parent_id = ?, level = ? WHERE id = ?').run(pid, level, id);
    updateLevel(id, level);
  }
  if (is_b3 !== undefined) {
    db.prepare('UPDATE trees_kategori SET is_b3 = ? WHERE id = ?').run(is_b3 ? 1 : 0, id);
  }
  // Reload memory tree
  memory.trees.kategori = new (await import('./structures/tree.js')).Tree();
  memory._loadTreesKategori();
  res.json({ message: 'Kategori diperbarui' });
}));

// Kategori: delete
app.delete('/api/admin/kategori/:id', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM trees_kategori WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Kategori tidak ditemukan' });
  // Cek anak
  const children = db.prepare('SELECT id FROM trees_kategori WHERE parent_id = ?').all(id);
  if (children.length > 0) return res.status(409).json({ error: 'Kategori punya anak, hapus anak dulu' });
  // Cek item yang pakai
  const items = db.prepare('SELECT id FROM items WHERE kategori_id = ? LIMIT 1').get(id);
  if (items) return res.status(409).json({ error: 'Kategori dipakai item, tidak bisa dihapus' });
  db.prepare('DELETE FROM trees_kategori WHERE id = ?').run(id);
  // Reload memory tree
  memory.trees.kategori = new (await import('./structures/tree.js')).Tree();
  memory._loadTreesKategori();
  res.json({ message: 'Kategori dihapus' });
}));

// Nodes: list
app.get('/api/admin/nodes', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const rows = db.prepare('SELECT id, nama, tipe, region_id, x, y FROM nodes ORDER BY id').all();
  res.json(rows);
}));

// Nodes: create
app.post('/api/admin/nodes', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const { id, nama, tipe, region_id, x, y } = req.body || {};
  if (!nama || !String(nama).trim() || !tipe) return res.status(400).json({ error: 'nama dan tipe wajib diisi' });
  const validTipe = ['rumah', 'posko', 'mitra', 'smelter'];
  if (!validTipe.includes(tipe)) return res.status(400).json({ error: 'tipe tidak valid' });
  const nodeId = (id && String(id).trim()) ? String(id).trim() : `${tipe[0].toUpperCase()}${Date.now()}`;
  const existing = db.prepare('SELECT id FROM nodes WHERE id = ?').get(nodeId);
  if (existing) return res.status(409).json({ error: 'ID node sudah digunakan' });
  const nx = Number.isFinite(Number(x)) ? Number(x) : 0;
  const ny = Number.isFinite(Number(y)) ? Number(y) : 0;
  db.prepare('INSERT INTO nodes (id, nama, tipe, region_id, x, y) VALUES (?, ?, ?, ?, ?, ?)')
    .run(nodeId, String(nama).trim(), tipe, region_id || null, nx, ny);
  // Reload graph + fleets
  memory.graph = new (await import('./structures/graph.js')).Graph();
  memory._loadGraph();
  memory._loadFleets();
  res.status(201).json({ id: nodeId, nama: String(nama).trim(), tipe, region_id: region_id || null, x: nx, y: ny });
}));

// Nodes: update
app.put('/api/admin/nodes/:id', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const id = String(req.params.id);
  const { nama, tipe, region_id, x, y } = req.body || {};
  const existing = db.prepare('SELECT * FROM nodes WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Node tidak ditemukan' });
  const updates = [], values = [];
  if (nama !== undefined) { updates.push('nama = ?'); values.push(String(nama).trim()); }
  if (tipe !== undefined) {
    const validTipe = ['rumah', 'posko', 'mitra', 'smelter'];
    if (!validTipe.includes(tipe)) return res.status(400).json({ error: 'tipe tidak valid' });
    updates.push('tipe = ?'); values.push(tipe);
  }
  if (region_id !== undefined) { updates.push('region_id = ?'); values.push(region_id || null); }
  if (x !== undefined) { updates.push('x = ?'); values.push(Number(x)); }
  if (y !== undefined) { updates.push('y = ?'); values.push(Number(y)); }
  if (updates.length) {
    values.push(id);
    db.prepare(`UPDATE nodes SET ${updates.join(', ')} WHERE id = ?`).run(...values);
    // Reload graph + fleets
    memory.graph = new (await import('./structures/graph.js')).Graph();
    memory._loadGraph();
    memory._loadFleets();
  }
  res.json({ message: 'Node diperbarui' });
}));

// Nodes: delete
app.delete('/api/admin/nodes/:id', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM nodes WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Node tidak ditemukan' });
  const edges = db.prepare('SELECT 1 FROM edges WHERE from_id = ? OR to_id = ? LIMIT 1').get(id, id);
  if (edges) return res.status(409).json({ error: 'Node punya edge, hapus edge dulu' });
  const fleet = db.prepare('SELECT 1 FROM fleets WHERE node_id = ? LIMIT 1').get(id);
  if (fleet) return res.status(409).json({ error: 'Node dipakai armada' });
  const pickup = db.prepare('SELECT 1 FROM pickups WHERE titik_node_id = ? LIMIT 1').get(id);
  if (pickup) return res.status(409).json({ error: 'Node dipakai pickup' });
  const partner = db.prepare('SELECT 1 FROM partners WHERE node_id = ? LIMIT 1').get(id);
  if (partner) return res.status(409).json({ error: 'Node dipakai mitra' });
  db.prepare('DELETE FROM nodes WHERE id = ?').run(id);
  // Reload graph + fleets
  memory.graph = new (await import('./structures/graph.js')).Graph();
  memory._loadGraph();
  memory._loadFleets();
  res.json({ message: 'Node dihapus' });
}));

// Partners: list
app.get('/api/admin/partners', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const rows = db.prepare(`
    SELECT p.id, p.nama, p.node_id, n.nama as node_nama, n.x, n.y
    FROM partners p
    JOIN nodes n ON p.node_id = n.id
    ORDER BY p.id
  `).all();
  res.json(rows);
}));

// Partners: create
app.post('/api/admin/partners', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const { nama, node_id } = req.body || {};
  if (!nama || !String(nama).trim() || !node_id) return res.status(400).json({ error: 'nama dan node_id wajib diisi' });
  const node = db.prepare('SELECT * FROM nodes WHERE id = ? AND tipe = ?').get(String(node_id), 'mitra');
  if (!node) return res.status(400).json({ error: 'Node harus tipe mitra' });
  const info = db.prepare('INSERT INTO partners (nama, node_id) VALUES (?, ?)').run(String(nama).trim(), String(node_id));
  res.status(201).json({ id: info.lastInsertRowid, nama: String(nama).trim(), node_id: String(node_id) });
}));

// Partners: update
app.put('/api/admin/partners/:id', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { nama, node_id } = req.body || {};
  const existing = db.prepare('SELECT * FROM partners WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Mitra tidak ditemukan' });
  if (node_id !== undefined) {
    const node = db.prepare('SELECT * FROM nodes WHERE id = ? AND tipe = ?').get(String(node_id), 'mitra');
    if (!node) return res.status(400).json({ error: 'Node harus tipe mitra' });
  }
  const updates = [], values = [];
  if (nama !== undefined) { updates.push('nama = ?'); values.push(String(nama).trim()); }
  if (node_id !== undefined) { updates.push('node_id = ?'); values.push(String(node_id)); }
  if (updates.length) {
    values.push(id);
    db.prepare(`UPDATE partners SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  }
  res.json({ message: 'Mitra diperbarui' });
}));

// Partners: delete
app.delete('/api/admin/partners/:id', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM partners WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Mitra tidak ditemukan' });
  // Cek donasi
  const donasi = db.prepare('SELECT 1 FROM donations WHERE partner_id = ? LIMIT 1').get(id);
  if (donasi) return res.status(409).json({ error: 'Mitra punya riwayat donasi, tidak bisa dihapus' });
  db.prepare('DELETE FROM partners WHERE id = ?').run(id);
  res.json({ message: 'Mitra dihapus' });
}));

app.get('/api/petugas/barang-legacy', verifyToken, checkRole(['petugas', 'admin']), (req, res) => {
  res.json({ message: 'Daftar barang untuk petugas', user: req.user.role });
});

// Contoh endpoint publik (bisa diakses tanpa login)
app.get('/api/public/health', (req, res) => {
  res.json({ status: 'ok', tahap: 3 });
});

// ==========================================
// ERROR HANDLER
// ==========================================
app.use((err, req, res, next) => {
  console.error('[server] Error:', err);
  res.status(500).json({ error: 'Internal server error', detail: err.message });
});

// ==========================================
// START SERVER
// ==========================================
export function startServer() {
  return app.listen(port, () => {
    console.log(`[revolt] Server berjalan di http://localhost:${port}`);
    console.log(`[revolt] Gunakan node --env-file=.env untuk load konfigurasi`);
    console.log(`[revolt] Tahap 5: Penjualan, Pesanan, Aturan 15 Hari, Donasi`);
    // Tahap 4: Mulai simulasi gerakan armada setiap 3 detik
    pickupsService.startFleetMovement();
    // Tahap 5: penjadwal batas bayar dan listing 15 hari (satu-satunya scheduler)
    scheduler.start();
  });
}

// Auto-start only when run directly (not imported as module)
if (import.meta.url === `file://${process.argv[1]}`) {
  startServer();
}

// Export untuk test (jika ada)
export default app;
import { ServiceService } from './services/service.js';
const serviceService = new ServiceService(db, memory);

// ... existing endpoints after admin dashboard ...

// ==========================================
// SERVICE & COMPONENTS (Tahap 6 Modul F & G)
// ==========================================

// POST /api/items/:id/service - Petugas catat langkah service
// Role: petugas, admin
app.post('/api/items/:id/service', verifyToken, checkRole(['petugas', 'admin']), asyncHandler(async (req, res) => {
  const { langkah, hasil } = req.body;
  if (!langkah || !hasil) {
    return res.status(400).json({ error: 'langkah dan hasil wajib diisi' });
  }
  const result = serviceService.recordServiceStep(req.user.userId, Number(req.params.id), { langkah, hasil });
  return res.json(result);
}));

// PUT /api/items/:id/service/undo - Undo last service step (Admin/Petugas)
// Role: admin/petugas
app.put('/api/items/:id/service/undo', verifyToken, checkRole(['admin', 'petugas']), asyncHandler(async (req, res) => {
  try {
    const result = serviceService.undoServiceStep(req.user.userId, Number(req.params.id));
    return res.json(result);
  } catch (e) {
    return res.status(409).json({ error: e.message });
  }
}));

// GET /api/items/:id/service - Get service job detail
// Role: petugas/admin
app.get('/api/items/:id/service', verifyToken, checkRole(['admin', 'petugas']), asyncHandler(async (req, res) => {
  const job = serviceService.getServiceJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'Service job not found' });
  return res.json(job);
}));

// POST /api/items/:id/components - Petugas catat komponen hasil bongkar
// Role: petugas
app.post('/api/items/:id/components', verifyToken, checkRole(['petugas']), asyncHandler(async (req, res) => {
  const { nama, kondisi, berat } = req.body;
  const result = serviceService.addComponent(req.user.userId, Number(req.params.id), { nama, kondisi, berat });
  res.status(201).json(result);
}));

// PUT /api/components/:id - Update component
// Role: petugas/admin
app.put('/api/components/:id', verifyToken, checkRole(['petugas', 'admin']), asyncHandler(async (req, res) => {
  const { nama, kondisi, berat, harga, status } = req.body;
  const result = serviceService.updateComponent(req.user.userId, Number(req.params.id), { nama, kondisi, berat, harga, status });
  res.json(result);
}));

// DELETE /api/components/:id - Petugas/Admin hapus komponen
// Role: petugas, admin
app.delete('/api/components/:id', verifyToken, checkRole(['petugas', 'admin']), asyncHandler(async (req, res) => {
  const result = serviceService.deleteComponent(req.user.userId, Number(req.params.id));
  return res.json(result);
}));

// GET /api/petugas/service-queue - Daftar barang ANTRE_SERVICE
// Role: petugas, admin
app.get('/api/petugas/service-queue', verifyToken, checkRole(['petugas', 'admin']), asyncHandler(async (req, res) => {
  const items = itemsService.getItemsForInspection('ANTRE_SERVICE');
  return res.json(items);
}));

// GET /api/petugas/daur-ulang - Daftar barang DAUR_ULANG untuk bongkar komponen
// Role: petugas, admin
app.get('/api/petugas/daur-ulang', verifyToken, checkRole(['petugas', 'admin']), asyncHandler(async (req, res) => {
  const items = itemsService.getItemsForInspection('DAUR_ULANG');
  return res.json(items);
}));

// GET /api/parts - List parts for sale (TAYANG_PART status)
// Role: public (no auth)
app.get('/api/parts', asyncHandler(async (req, res) => {
  const parts = serviceService.getParts(req.query);
  return res.json(parts);
}));

// GET /api/parts/:id - Detail part
// Role: public
app.get('/api/parts/:id', asyncHandler(async (req, res) => {
  const part = serviceService.getPartDetail(Number(req.params.id));
  if (!part) return res.status(404).json({ error: 'Part tidak ditemukan atau tidak tayang' });
  return res.json(part);
}));

// Admin publish component to part page (alternative endpoint)
// PUT /api/admin/components/:id/publish
// Role: admin
app.put('/api/admin/components/:id/publish', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const { harga } = req.body;
  const result = serviceService.publishComponent(req.user.userId, Number(req.params.id), { harga });
  return res.json(result);
}));

// Get components linked list for item
// GET /api/items/:id/components - List teardown components
// Role: petugas/admin
app.get('/api/items/:id/components', verifyToken, checkRole(['petugas', 'admin']), asyncHandler(async (req, res) => {
  const components = serviceService.getComponents(req.params.id);
  return res.json(components);
}));

// Admin: daftar semua komponen (untuk halaman tayangan)
app.get('/api/admin/components', verifyToken, checkRole(['admin']), (req, res) => {
  const rows = db.prepare(`
    SELECT c.*, i.judul as item_judul, i.owner_id, i.kategori_id
    FROM components c
    JOIN items i ON c.item_id = i.id
    ORDER BY c.id DESC
  `).all();
  res.json(rows);
});

// Scheduler: run service & component jobs
// POST /api/admin/jobs/service-run - Run scheduled service jobs
// Role: admin
app.post('/api/admin/jobs/service-run', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  // Process any pending service steps, auto-complete, etc.
  // For now, return status
  return res.json({ message: 'Service job scheduler endpoint' });
}));

// ==========================================
// SCAN LOGAM & LOT LOGAM (Tahap 7, FR-38..FR-41)
// ==========================================

// POST /api/iot/scan - perangkat/simulator kirim hasil deteksi logam
// Auth: header x-api-key (hash bcrypt di iot_devices), bukan JWT
app.post('/api/iot/scan', asyncHandler(async (req, res) => {
  const apiKey = req.headers['x-api-key'];
  const { device_id, item_id, hasil, waktu } = req.body || {};

  const device = scanService.authenticate(device_id, apiKey);
  if (!device) return res.status(401).json({ error: 'API key tidak valid' });

  const result = scanService.enqueueScan({
    deviceId: device.id,
    itemId: item_id,
    hasil,
    waktu,
  });
  return res.status(202).json(result);
}));

// GET /api/petugas/scans - antrean scan in-memory & riwayat metal_scans (tanpa api_key_hash)
// Role: petugas, admin
app.get('/api/petugas/scans', verifyToken, checkRole(['petugas', 'admin']), asyncHandler(async (req, res) => {
  return res.json(scanService.getScansSnapshot(req.query.limit));
}));

// POST /api/iot/scan/process - dequeue scan FIFO lalu simpan ke metal_scans
// Role: petugas, admin
app.post('/api/iot/scan/process', verifyToken, checkRole(['petugas', 'admin']), asyncHandler(async (req, res) => {
  const limit = Number(req.body?.limit) || 1;
  const processed = scanService.processNext(limit);
  return res.json({ processed, sisa_antrean: memory.getQueueScan().size() });
}));

// GET /api/lots - daftar metal_lots dengan join items & nodes (tanpa api_key_hash)
// Role: petugas, admin
app.get('/api/lots', verifyToken, checkRole(['petugas', 'admin']), asyncHandler(async (req, res) => {
  return res.json(scanService.listLots());
}));

// POST /api/lots - petugas buat lot logam dari sisa bodi (barang SCAN_LOGAM)
// Role: petugas, admin (admin boleh memilih smelter via smelter_node_id)
app.post('/api/lots', verifyToken, checkRole(['petugas', 'admin']), asyncHandler(async (req, res) => {
  try {
    const { item_id, berat, smelter_node_id } = req.body || {};
    // Hanya admin yang boleh menentukan smelter spesifik saat buat lot; petugas selalu default terdekat
    const chosenSmelter = req.user.role === 'admin' ? smelter_node_id : undefined;
    const result = scanService.createLot(req.user.userId, {
      itemId: item_id,
      berat,
      smelterNodeId: chosenSmelter,
    });
    return res.status(201).json(result);
  } catch (e) {
    return res.status(e.statusCode || 400).json({ error: e.message });
  }
}));

// PUT /api/lots/:id/smelter - admin memilih/mengubah smelter tujuan lot
// Role: admin
app.put('/api/lots/:id/smelter', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  try {
    const { smelter_node_id } = req.body || {};
    const result = scanService.updateLotSmelter(req.params.id, smelter_node_id);
    return res.json(result);
  } catch (e) {
    return res.status(e.statusCode || 400).json({ error: e.message });
  }
}));

// ==========================================
// DASHBOARD DAMPAK & LAB STRUKTUR DATA (Tahap 8)
// ==========================================

// GET /api/admin/impact - Dashboard dampak lingkungan (FR-47)
// Role: admin
app.get('/api/admin/impact', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  return res.json(impactService.getImpactSummary());
}));

// POST /api/lab/:structure/:op - Menjalankan operasi struktur data untuk halaman Lab
// Role: admin (lab adalah alat demonstrasi, bukan fitur pengguna)
const LAB_HANDLERS = {
  stack: (op, body) => labService.stackOp(op, body.value),
  queue: (op, body) => labService.queueOp(op, body.value),
  list: (op, body) => labService.listOp(body.type || 'singly', op, body),
  tree: (op, body) => labService.treeOp(op, body),
  recursion: (op, body) => labService.recursionOp(op, body),
  graph: (op, body) => labService.graphOp(op, body),
};

app.post('/api/lab/:structure/:op', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  const handler = LAB_HANDLERS[req.params.structure];
  if (!handler) return res.status(404).json({ error: 'Struktur data tidak dikenal' });
  try {
    return res.json(handler(req.params.op, req.body || {}));
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
}));

// GET /api/lab/state - Snapshot semua struktur untuk halaman Lab
// Role: admin
app.get('/api/lab/state', verifyToken, checkRole(['admin']), asyncHandler(async (req, res) => {
  return res.json({
    stack: labService.stack.toArray(),
    queue: labService.queue.toArray(),
    singly_list: labService.singlyList.toArray(),
    doubly_list: labService.doublyList.toArray(),
    tree: {
      nodes: labService.tree.toArray().map(n => ({ id: n.id, data: n.data, parent_id: n.parent ? n.parent.id : null })),
      size: labService.tree.size(),
    },
    graph: {
      nodes: labService.graph.getAllNodeIds(),
      edges: labService.graph.getEdges(),
      size: labService.graph.size(),
    },
  });
}));

