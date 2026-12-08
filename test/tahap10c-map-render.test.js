// test/tahap10c-map-render.test.js — regresi pembersihan penanda di GraphMap.
//
// Bug QA 10C: saat driver kehilangan armada / task berubah / respons 404, marker
// dan polyline rute lama bisa tertinggal di peta. render([]) wajib mengosongkan
// keduanya, dan id armada tidak boleh menghasilkan penanda ganda.
//
// Tanpa browser & tanpa dependensi: stub DOM/SVG minimal di bawah cukup untuk
// _buildStatic(), render(), dan clear().
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';

class El {
  constructor(tag) {
    this.tagName = tag;
    this.attrs = {};
    this.children = [];
    this.parentNode = null;
    this._html = '';
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  remove() {
    if (!this.parentNode) return;
    const i = this.parentNode.children.indexOf(this);
    if (i >= 0) this.parentNode.children.splice(i, 1);
    this.parentNode = null;
  }
  set innerHTML(v) { this._html = String(v); this.children = []; }
  get innerHTML() { return this._html; }
  querySelector(sel) {
    if (!sel.startsWith('#')) return null;
    return this.children.find((c) => c.attrs.id === sel.slice(1)) || null;
  }
}

// <svg> khusus: innerHTML-nya membuat grup #map-edges/#map-routes/#map-nodes/#map-fleets
// seperti string dari _buildStatic().
class SvgEl extends El {
  constructor() { super('svg'); }
  set innerHTML(v) {
    super.innerHTML = v;
    for (const id of ['map-edges', 'map-routes', 'map-nodes', 'map-fleets']) {
      const g = new El('g');
      g.setAttribute('id', id);
      this.appendChild(g);
    }
  }
  get innerHTML() { return super.innerHTML; }
}

globalThis.document = { createElementNS: (_ns, tag) => new El(tag) };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};

const { GraphMap } = await import('../public/js/map.js');

const NODES = {
  A: { id: 'A', nama: 'Posko', tipe: 'posko', x: 0, y: 0 },
  B: { id: 'B', nama: 'Rumah', tipe: 'rumah', x: 100, y: 50 },
};

function newMap() {
  const svg = new SvgEl();
  const map = new GraphMap(svg);
  map.nodes = { ...NODES };
  map.edges = [{ from_id: 'A', to_id: 'B', jarak: 3 }];
  map._computeView();
  map._buildStatic();
  return map;
}

const fleet = (over = {}) => ({
  id: 1, nama: 'F1', status: 'BERTUGAS', node_id: 'B', x: 100, y: 50,
  pickup: { tujuan_nama: 'Rumah' },
  route_stops: [{ x: 100, y: 50 }, { x: 0, y: 0 }], ...over,
});

const markerCount = (map) => map._fleetGroup.children.length;
const routeHtml = (map) => map._routeGroup.innerHTML;

describe('GraphMap (10C): pembersihan marker & rute', () => {
  let map;
  beforeEach(() => { map = newMap(); });

  it('render satu armada BERTUGAS menggambar 1 penanda + rute', () => {
    map.render([fleet()]);
    assert.strictEqual(markerCount(map), 1);
    assert.match(routeHtml(map), /polyline/);
  });

  it('render([]) menghapus semua penanda dan rute', () => {
    map.render([fleet(), fleet({ id: 2, nama: 'F2' })]);
    assert.strictEqual(markerCount(map), 2);
    map.render([]);
    assert.strictEqual(markerCount(map), 0);
    assert.deepStrictEqual(Object.keys(map.markers), []);
    assert.strictEqual(routeHtml(map), '');
  });

  it('data kosong (null/undefined) juga membersihkan peta', () => {
    map.render([fleet()]);
    map.render(null);
    assert.strictEqual(markerCount(map), 0);
    map.render([fleet()]);
    map.render(undefined);
    assert.strictEqual(markerCount(map), 0);
  });

  it('id armada number vs string tidak membuat penanda ganda', () => {
    map.render([fleet({ id: 1 })]);
    map.render([fleet({ id: '1' })]);
    assert.strictEqual(markerCount(map), 1);
    assert.deepStrictEqual(Object.keys(map.markers), ['1']);
  });

  it('id ganda dalam satu respons hanya digambar sekali', () => {
    map.render([fleet({ id: 1 }), fleet({ id: 1, nama: 'F1-dup' })]);
    assert.strictEqual(markerCount(map), 1);
  });

  it('task berganti: armada baru menggantikan penanda lama', () => {
    map.render([fleet({ id: 1 })]);
    map.render([fleet({ id: 5, nama: 'F5', status: 'IDLE', pickup: null, route_stops: [] })]);
    assert.strictEqual(markerCount(map), 1);
    assert.deepStrictEqual(Object.keys(map.markers), ['5']);
    assert.strictEqual(routeHtml(map), ''); // IDLE tanpa rute -> rute lama hilang
  });

  it('marker yang sudah dilepas DOM dibuat ulang (tidak menyimpan node yatim)', () => {
    map.render([fleet()]);
    map.markers['1'].g.remove(); // simulasi DOM diganti / node lepas
    map.render([fleet()]);
    assert.strictEqual(markerCount(map), 1);
  });
});
