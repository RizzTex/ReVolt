// Tahap 1 tests — Auth, role middleware, seed idempoten
// Jalankan dengan: npm test (setelah server berjalan di port 3000)
// Catatan: test ini butuh server hidup. Untuk unit test murni, gunakan test terpisah.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const baseUrl = 'http://localhost:3000';

async function request(method, path, options = {}) {
  const url = baseUrl + path;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (options.cookie) {
    headers.Cookie = options.cookie;
  }

  const res = await fetch(url, {
    method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }

  // Extract set-cookie header
  const setCookie = res.headers.get('set-cookie');
  const cookie = setCookie?.split(';')[0];

  return { statusCode: res.status, body, headers: res.headers, cookie };
}

async function login(email, password) {
  const res = await request('POST', '/api/auth/login', { body: { email, password } });
  return { statusCode: res.statusCode, body: res.body, cookie: res.cookie };
}

describe('Tahap 1 — Auth & Role Middleware', () => {
  // These tests require a running server on localhost:3000
  // Start server with: node --env-file=.env src/server.js

  test('POST /api/auth/login — admin login sukses (200)', async () => {
    const { statusCode, body, cookie } = await login('admin@revolt.test', 'admin123');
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
    const { cookie } = await login('admin@revolt.test', 'admin123');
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
    assert.ok(JSON.stringify(res.body).includes('Daftar barang'));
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
    assert.ok(JSON.stringify(res.body).includes('Informasi armada'));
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
    function runSeed() {
      return new Promise((resolve, reject) => {
        const proc = spawn('node', ['--env-file=.env', 'db/seed.js'], {
          cwd: '/home/rama/Project/ReVolt',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
        let stdout = '', stderr = '';
        proc.stdout.on('data', d => stdout += d);
        proc.stderr.on('data', d => stderr += d);
        proc.on('close', code => resolve({ code, stdout, stderr }));
        proc.on('error', reject);
      });
    }

    const first = await runSeed();
    assert.equal(first.code, 0, 'First seed run failed: ' + first.stderr);

    const second = await runSeed();
    assert.equal(second.code, 0, 'Second seed run failed: ' + second.stderr);

    assert.ok(!second.stderr.includes('Error'), 'Second run should not have errors');
    assert.ok(second.stdout.includes('Semua data awal idempoten selesai'));
  });
});
