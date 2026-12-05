/**
 * Policy test: struktur data dilarang pakai Array/Map/Set sebagai penyimpanan inti.
 * Cek seluruh src/structures/.
 * MinHeap adalah SATU-SATUNYA pengecualian array internal (lihat komentar
 * "satu-satunya penyimpanan array internal; menunggu keputusan manusia").
 * Pengecualian diterapkan HANYA pada blok class MinHeap, bukan seluruh file,
 * supaya sisa kode di file yang sama (mis. class Graph) tetap diperiksa.
 * Dilarang: new Map, new Set, new WeakMap, .shift(, .unshift(, .splice(,
 * inisialisasi field array `this.x = [`.
 * Array lokal untuk OUTPUT (const arr = []) diizinkan — yang dicek hanya field instance.
 */

import fs from 'fs';
import path from 'path';
import { describe, it } from 'node:test';
import assert from 'node:assert';

const STRUCTURES_DIR = path.resolve('src/structures');

function readFiles(dir) {
  const files = {};
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isFile() && name.endsWith('.js')) {
      files[name] = fs.readFileSync(full, 'utf8');
    }
  }
  return files;
}

function stripComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
}

// Hapus blok `class MinHeap { ... }` (beserta komentar pengecualiannya) dari source
// sebelum pengecekan pola, supaya sisa file tetap diperiksa.
// Penghapusan berbasis brace matching sederhana.
function stripMinHeapClass(code) {
  const marker = /class\s+MinHeap\b[^{]*\{/;
  const m = code.match(marker);
  if (!m) return { code, found: false };

  const start = m.index;
  let i = start + m[0].length; // setelah '{'
  let depth = 1;
  while (i < code.length && depth > 0) {
    const ch = code[i];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    i++;
  }
  const end = i; // posisi setelah '}' penutup class
  const without = code.slice(0, start) + code.slice(end);
  const removed = code.slice(start, end);
  const hasExemption = removed.includes('satu-satunya penyimpanan array internal; menunggu keputusan manusia');
  return { code: without, found: true, hasExemption };
}

const files = readFiles(STRUCTURES_DIR);

const FORBIDDEN = [
  { regex: /new\s+Map\s*\(/, desc: 'new Map()' },
  { regex: /new\s+Set\s*\(/, desc: 'new Set()' },
  { regex: /new\s+WeakMap\s*\(/, desc: 'new WeakMap()' },
  { regex: /\.shift\s*\(/, desc: '.shift(' },
  { regex: /\.unshift\s*\(/, desc: '.unshift(' },
  { regex: /\.splice\s*\(/, desc: '.splice(' },
  { regex: /this\.\w+\s*=\s*\[/, desc: 'inisialisasi field array this.xxx = [...]' },
];

// File yang memuat class MinHeap (harus ada tepat satu & berkomentar pengecualian)
const minHeapFiles = [];
for (const [name, content] of Object.entries(files)) {
  const { found } = stripMinHeapClass(content);
  if (found) minHeapFiles.push(name);
}

describe('Policy: Struktur Data — dilarang Array/Map/Set sebagai penyimpanan inti', () => {
  it('Ada tepat satu class MinHeap dan berkomentar pengecualian eksplisit', () => {
    assert.equal(minHeapFiles.length, 1, `Diharapkan tepat satu file class MinHeap, ditemukan: ${minHeapFiles.join(', ')}`);
    const { hasExemption } = stripMinHeapClass(files[minHeapFiles[0]]);
    assert.ok(hasExemption, 'Blok class MinHeap wajib memuat komentar "satu-satunya penyimpanan array internal; menunggu keputusan manusia"');
  });

  for (const [filename, content] of Object.entries(files)) {
    const { code: withoutMinHeap } = stripMinHeapClass(content);
    const stripped = stripComments(withoutMinHeap);

    describe(`File: ${filename}`, () => {
      for (const { regex, desc } of FORBIDDEN) {
        it(`tidak mengandung ${desc} (di luar MinHeap)`, () => {
          const match = stripped.match(regex);
          assert.ok(!match, `${filename} mengandung "${desc}" pada offset ${match?.index} (setelah komentar di-strip, di luar blok MinHeap)`);
        });
      }
    });
  }

  it('Semua file struktur wajib ada', () => {
    const required = [
      'stack.js', 'queue.js', 'singly-linked-list.js', 'doubly-linked-list.js',
      'tree.js', 'graph.js', 'recursion.js'
    ];
    for (const req of required) {
      assert.ok(files[req], `File wajib ${req} tidak ditemukan di src/structures/`);
    }
  });
});
