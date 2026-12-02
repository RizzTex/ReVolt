import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Database from 'better-sqlite3';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

// --- Koneksi Database ---
const db = new Database(process.env.DB_PATH || './revolt.sqlite', { verbose: console.log });

// --- Setup Multer (upload foto) ---
const upload = multer({ dest: uploadDir });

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

// --- Middleware: Verify token dari cookie ---
const verifyToken = (req, res, next) => {
  const cookie = req.cookies.token;
  if (!cookie) {
    return res.status(401).json({ error: 'Token tidak ditemukan' });
  }

  try {
    const decoded = jwt.verify(cookie, jwtSecret);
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
// ROUTE CONTOH: Proteksi per role
// ==========================================

// Contoh endpoint hanya untuk admin
app.get('/api/admin/dashboard', verifyToken, checkRole(['admin']), (req, res) => {
  res.json({ message: 'Dashboard admin', user: req.user.role });
});

// Contoh endpoint hanya untuk petugas
app.get('/api/petugas/barang', verifyToken, checkRole(['petugas', 'admin']), (req, res) => {
  res.json({ message: 'Daftar barang untuk petugas', user: req.user.role });
});

// Contoh endpoint hanya untuk driver
app.get('/api/driver/armada', verifyToken, checkRole(['driver', 'admin']), (req, res) => {
  res.json({ message: 'Informasi armada', user: req.user.role });
});

// Contoh endpoint publik (bisa diakses tanpa login)
app.get('/api/public/health', (req, res) => {
  res.json({ status: 'ok', tahap: 1 });
});

// ==========================================
// START SERVER
// ==========================================

app.listen(port, () => {
  console.log(`[revolt] Server berjalan di http://localhost:${port}`);
  console.log(`[revolt] Gunakan node --env-file=.env untuk load konfigurasi`);
});

// Export untuk test (jika ada)
export default app;