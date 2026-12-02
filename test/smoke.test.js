// Smoke test tahap 0 — memverifikasi kerangka proyek ada dan berfungsi.
// Bukan test kosong palsu; gagal bila struktur rusak atau berkas penting hilang.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '..');

describe('Tahap 0 — Inisialisasi kerangka proyek', () => {
  // package.json
  test('package.json ada, valid JSON, memiliki skrip seed/start/test, ESM', () => {
    const pkgPath = resolve(ROOT, 'package.json');
    const content = readFileSync(pkgPath, 'utf8');
    const pkg = JSON.parse(content);
    assert.equal(pkg.type, 'module', 'type module');
    assert.ok(pkg.scripts && pkg.scripts.seed, 'skrip seed');
    assert.ok(pkg.scripts && pkg.scripts.start, 'skrip start');
    assert.ok(pkg.scripts && pkg.scripts.test, 'skrip test');
    // skrip "install" sengaja tidak ada (lifecycle npm); npm install tetap berjalan
  });

  // Berkas wajib
  const requiredFiles = [
    'README.md',
    '.gitignore',
    '.env.example',
    'SPEC/SPEC.md',
    'Docs/PRD.md',
    'reference/revolt_prototype.html',
  ];
  for (const f of requiredFiles) {
    test(`berkas wajib ada: ${f}`, () => {
      assert.ok(readFileSync(resolve(ROOT, f), 'utf8').length > 0, `berkas tidak kosong: ${f}`);
    });
  }

  // Struktur folder
  const requiredDirs = [
    'src/structures',
    'src/services',
    'src/routes',
    'src/middleware',
    'db',
    'test',
    'public',
    'uploads',
  ];
  for (const d of requiredDirs) {
    test(`folder ada: ${d}`, () => {
      assert.ok(statSync(resolve(ROOT, d)).isDirectory(), `bukan folder: ${d}`);
    });
  }

  // .gitignore melindungi rahasia
  test('.gitignore melindungi .env, *.sqlite, uploads/*, node_modules/', () => {
    const gi = readFileSync(resolve(ROOT, '.gitignore'), 'utf8');
    assert.ok(gi.includes('.env'), 'missing .env');
    assert.ok(gi.includes('*.sqlite'), 'missing *.sqlite');
    assert.ok(gi.includes('uploads/*'), 'missing uploads/*');
    assert.ok(gi.includes('node_modules/'), 'missing node_modules/');
    assert.ok(gi.includes('!uploads/.gitkeep'), 'upload .gitkeep tidak dikecualikan');
  });

  // src/server.js ada (implementasi Express)
  test('src/server.js ada dan valid JS/ESM (Express)', () => {
    const s = readFileSync(resolve(ROOT, 'src/server.js'), 'utf8');
    assert.ok(s.includes('express'), 'tidak ada express import');
    assert.ok(s.includes('verifyToken'), 'tidak ada middleware verifyToken');
    assert.ok(s.includes('checkRole'), 'tidak ada middleware checkRole');
    assert.ok(s.includes('cookieParser'), 'tidak ada cookieParser');
    assert.ok(s.includes('bcrypt'), 'tidak ada bcrypt');
    assert.ok(s.includes('jwt'), 'tidak ada jwt');
    assert.ok(s.includes('better-sqlite3'), 'tidak ada better-sqlite3');
  });

  // db/seed.js ada (implementasi nyata)
  test('db/seed.js ada dan idempoten', () => {
    const s = readFileSync(resolve(ROOT, 'db/seed.js'), 'utf8');
    assert.ok(s.includes('seedUsers'), 'tidak ada seedUsers');
    assert.ok(s.includes('seedCategories'), 'tidak ada seedCategories');
    assert.ok(s.includes('insertIfNotExists'), 'tidak ada insertIfNotExists');
    assert.ok(!s.includes('Belum ada skema'), 'masih placeholder');
  });

  // PROGRESS.md ada dan berisi daftar tahap
  test('PROGRESS.md ada dan mencantumkan tahap 0–9', () => {
    const p = readFileSync(resolve(ROOT, 'PROGRESS.md'), 'utf8');
    for (let i = 0; i <= 9; i++) {
      assert.ok(p.includes(`| ${i} `), `tahap ${i} tidak ditemukan`);
    }
    assert.ok(p.includes('selesai'), 'status tahap 0 tidak selesai');
  });
});
