// Tahap 1 tests — Auth, role middleware, seed idempoten
// DB terisolasi per test run, server distart di before()

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const TEST_DB = path.join('/tmp', `revolt-tahap1-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
const PORT = 3004;
const BASE_URL = `http://localhost:${PORT}`;

let server;
let testDbPath = TEST_DB;

async function runSeed(dbPath) {
  return new Promise((resolve, reject) => {
    const proc = spawn('node', ['--env-file=.env', 'db/seed.js'], {
      cwd: '/home/rama/Project/ReVolt',
      env: { ...process.env, DB_PATH: dbPath, BCRYPT_ROUNDS: '4', JWT_SECRET: 'test-secret' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '', stderr = '';
    proc.stdout.on('data', d => stdout += d);
    proc.stderr.on('data', d => stderr += d);
    proc.on('close', code => resolve({ code, stdout, stderr }));
    proc.on('error', reject);
  });
}

async function request(method, endpoint, options = {}) {
  const url = BASE_URL + endpoint;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (options.cookie) headers.Cookie = options.cookie;

  const res = await fetch(url, {
    method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }

  const setCookie = res.headers.get('set-cookie');
  const cookie = setCookie?.split(';')[0];
  return { statusCode: res.status, body, headers: res.headers, cookie };
}

async function login(email, password) {
  const res = await request('POST', '/api/auth/login', { body: { email, password } });
  return { statusCode: res.statusCode, body: res.body, cookie: res.cookie };
}

before(async () => {
  // Set env BEFORE importing server (server reads DB_PATH at module scope)
  process.env.DB_PATH = testDbPath;
  process.env.JWT_SECRET = 'test-secret';
  process.env.BCRYPT_ROUNDS = '4';
  process.env.PORT = String(PORT);

  // Run seed on test DB
  const seedResult = await runSeed(testDbPath);
  assert.equal(seedResult.code, 0, 'Seed failed: ' + seedResult.stderr);

  // Import server AFTER env is set
  const { default: app } = await import('../src/server.js');
  server = app.listen(PORT);
  await new Promise(r => setTimeout(r, 300));
});

after(async () => {
  if (server) server.close();
  // Clean up test DB
  try { await import('node:fs').then(fs => fs.unlinkSync(testDbPath)); } catch {}
});

describe('Tahap 1 — Auth & Role Middleware', () => {
  test('POST /api/auth/login — admin login sukses (200)', async () => {
    const { statusCode, body, cookie } = await login('admin@revolt.test', 'revolt123');
    assert.equal(statusCode, 200);
    assert.ok(body.user);
    assert.equal(body.user.role, 'admin');
    assert.ok(cookie && cookie.startsWith('token='), 'cookie httpOnly diset');
  });

  test('POST /api/auth/login — petugas login sukses (200)', async () => {
    const { statusCode, body, cookie } = await login('petugas.posko@revolt.test', 'revolt123');
    assert.equal(statusCode, 200);
    assert.ok(body.user);
    assert.equal(body.user.role, 'petugas');
    assert.ok(cookie && cookie.startsWith('token='));
  });

  test('POST /api/auth/login — driver login sukses (200)', async () => {
    const { statusCode, body, cookie } = await login('driver1@revolt.test', 'revolt123');
    assert.equal(statusCode, 200);
    assert.ok(body.user);
    assert.equal(body.user.role, 'driver');
    assert.ok(cookie && cookie.startsWith('token='));
  });

  test('POST /api/auth/login — pengguna login sukses (200)', async () => {
    const { statusCode, body, cookie } = await login('pengguna1@revolt.test', 'revolt123');
    assert.equal(statusCode, 200);
    assert.ok(body.user);
    assert.equal(body.user.role, 'pengguna');
    assert.ok(cookie && cookie.startsWith('token='));
  });

  test('POST /api/auth/login — password salah → 401', async () => {
    const { statusCode, body } = await login('admin@revolt.test', 'wrongpassword');
    assert.equal(statusCode, 401);
    assert.equal(body.error, 'Kredensial salah');
  });

  test('POST /api/auth/login — user tidak ada → 401', async () => {
    const { statusCode, body } = await login('tidakada@revolt.test', 'revolt123');
    assert.equal(statusCode, 401);
    assert.equal(body.error, 'Kredensial salah');
  });

  // Role middleware tests
  test('GET /api/admin/dashboard — admin bisa akses (200)', async () => {
    const { cookie } = await login('admin@revolt.test', 'revolt123');
    const res = await request('GET', '/api/admin/dashboard', { cookie });
    assert.equal(res.statusCode, 200);
    assert.ok(JSON.stringify(res.body).includes('Dashboard admin'));
  });

  test('GET /api/admin/dashboard — driver TIDAK bisa akses (403)', async () => {
    const { cookie } = await login('driver1@revolt.test', 'revolt123');
    const res = await request('GET', '/api/admin/dashboard', { cookie });
    assert.equal(res.statusCode, 403);
    assert.ok(JSON.stringify(res.body).includes('Akses ditolak'));
  });

  test('GET /api/petugas/barang — petugas bisa akses (200)', async () => {
    const { cookie } = await login('petugas.posko@revolt.test', 'revolt123');
    const res = await request('GET', '/api/petugas/barang', { cookie });
    assert.equal(res.statusCode, 200);
    assert.ok(Array.isArray(res.body));
  });

  test('GET /api/petugas/barang — driver TIDAK bisa akses (403)', async () => {
    const { cookie } = await login('driver1@revolt.test', 'revolt123');
    const res = await request('GET', '/api/petugas/barang', { cookie });
    assert.equal(res.statusCode, 403);
    assert.ok(JSON.stringify(res.body).includes('Akses ditolak'));
  });

  test('GET /api/driver/armada — driver bisa akses (200)', async () => {
    const { cookie } = await login('driver1@revolt.test', 'revolt123');
    const res = await request('GET', '/api/driver/armada', { cookie });
    assert.equal(res.statusCode, 200);
    assert.ok(res.body.fleet);
    assert.ok(res.body.fleet.nama);
  });

  test('GET /api/driver/armada — petugas TIDAK bisa akses (403)', async () => {
    const { cookie } = await login('petugas.posko@revolt.test', 'revolt123');
    const res = await request('GET', '/api/driver/armada', { cookie });
    assert.equal(res.statusCode, 403);
    assert.ok(JSON.stringify(res.body).includes('Akses ditolak'));
  });

  test('GET /api/public/health — publik tanpa login (200)', async () => {
    const res = await request('GET', '/api/public/health');
    assert.equal(res.statusCode, 200);
    assert.ok(JSON.stringify(res.body).includes('ok'));
  });
});

describe('Tahap 1 — Seed Idempoten', () => {
  test('Menjalankan seed dua kali tidak menggandakan data', async () => {
    const first = await runSeed(testDbPath);
    assert.equal(first.code, 0, 'First seed run failed: ' + first.stderr);

    const second = await runSeed(testDbPath);
    assert.equal(second.code, 0, 'Second seed run failed: ' + second.stderr);

    assert.ok(!second.stderr.includes('Error'), 'Second run should not have errors');
    assert.ok(second.stdout.includes('Semua data awal idempoten selesai'));
    // iot_devices: hash bcrypt acak tiap seed, jadi idempotensi dicek by nama
    assert.ok(!second.stdout.includes('IoT device created'), 'IoT device tidak boleh dibuat ulang saat seed kedua');
  });
});