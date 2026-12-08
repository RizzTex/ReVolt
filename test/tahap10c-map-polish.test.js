// test/tahap10c-map-polish.test.js — unit test interpolasi 3 detik, rute aktif, dan label peta 10C.
import { describe, it } from 'node:test';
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

if (!globalThis.document) {
  globalThis.document = { createElementNS: (_ns, tag) => new El(tag) };
}
if (!globalThis.requestAnimationFrame) {
  globalThis.requestAnimationFrame = () => 1;
}
if (!globalThis.cancelAnimationFrame) {
  globalThis.cancelAnimationFrame = () => {};
}

const {
  GraphMap,
  ANIM_DURATION_MS,
  interpolatePosition,
  buildActiveRoutePoints,
  computeEdgeLabelPos,
  computeClusterOffsets,
} = await import('../public/js/map.js');

describe('GraphMap (10C polish): interpolasi 3 detik & rute aktif', () => {
  it('ANIM_DURATION_MS tepat 3000 ms', () => {
    assert.strictEqual(ANIM_DURATION_MS, 3000);
  });

  it('interpolatePosition berjalan halus dari start ke target selama 3000 ms', () => {
    const m = { startX: 0, startY: 100, targetX: 200, targetY: 300, startTime: 1000 };

    const p0 = interpolatePosition(m, 1000);
    assert.strictEqual(p0.x, 0);
    assert.strictEqual(p0.y, 100);
    assert.strictEqual(p0.t, 0);
    assert.strictEqual(p0.done, false);

    const pMid = interpolatePosition(m, 2500); // t = 0.5 -> smoothstep(0.5) = 0.5
    assert.strictEqual(pMid.t, 0.5);
    assert.strictEqual(pMid.x, 100);
    assert.strictEqual(pMid.y, 200);
    assert.strictEqual(pMid.done, false);

    const pEnd = interpolatePosition(m, 4000);
    assert.strictEqual(pEnd.x, 200);
    assert.strictEqual(pEnd.y, 300);
    assert.strictEqual(pEnd.t, 1);
    assert.strictEqual(pEnd.done, true);

    const pOver = interpolatePosition(m, 9999);
    assert.strictEqual(pOver.x, 200);
    assert.strictEqual(pOver.y, 300);
    assert.strictEqual(pOver.done, true);
  });

  it('target berubah di tengah animasi mulai dari curX/curY saat ini (tanpa lompat)', () => {
    const svg = new SvgEl();
    const map = new GraphMap(svg);
    map.nodes = {
      A: { id: 'A', nama: 'Posko', tipe: 'posko', x: 0, y: 0 },
      B: { id: 'B', nama: 'Rumah', tipe: 'rumah', x: 100, y: 0 },
      C: { id: 'C', nama: 'Mitra', tipe: 'mitra', x: 200, y: 100 },
    };
    map.edges = [];
    map._computeView();
    map._buildStatic();

    map.render([{ id: 1, nama: 'F1', status: 'BERTUGAS', node_id: 'A', x: 0, y: 0, pickup: null, route_stops: [] }]);
    // Simulasikan posisi visual sudah berada di tengah jalan (45, 0)
    map.markers['1'].curX = 45;
    map.markers['1'].curY = 0;

    map.render([{ id: 1, nama: 'F1', status: 'BERTUGAS', node_id: 'C', x: 200, y: 100, pickup: null, route_stops: [] }]);
    assert.strictEqual(map.markers['1'].startX, 45);
    assert.strictEqual(map.markers['1'].startY, 0);
    assert.strictEqual(map.markers['1'].targetX, 200);
    assert.strictEqual(map.markers['1'].targetY, 100);
  });

  it('buildActiveRoutePoints memotong route_stops sampai titik_node_id pickup', () => {
    const fleet = {
      status: 'BERTUGAS',
      x: 0,
      y: 0,
      pickup: { titik_node_id: 'R2', tujuan_nama: 'Rumah 2' },
      route_stops: [
        { urutan: 1, node_id: 'R1', x: 50, y: 20 },
        { urutan: 2, node_id: 'R2', x: 120, y: 60 },
        { urutan: 3, node_id: 'P1', x: 0, y: 0 },
      ],
    };
    const pts = buildActiveRoutePoints(fleet, 10, 5);
    assert.deepStrictEqual(pts, [
      { x: 10, y: 5 },
      { x: 50, y: 20 },
      { x: 120, y: 60 },
    ]);
  });

  it('buildActiveRoutePoints fallback ke semua route_stops jika titik_node_id tidak ditemukan', () => {
    const fleet = {
      status: 'BERTUGAS',
      x: 0,
      y: 0,
      pickup: { titik_node_id: 'TIDAK_ADA' },
      route_stops: [
        { urutan: 1, node_id: 'R1', x: 50, y: 20 },
        { urutan: 2, node_id: 'P1', x: 0, y: 0 },
      ],
    };
    const pts = buildActiveRoutePoints(fleet, 0, 0);
    assert.deepStrictEqual(pts, [
      { x: 0, y: 0 },
      { x: 50, y: 20 },
      { x: 0, y: 0 },
    ]);
  });

  it('buildActiveRoutePoints mengembalikan [] untuk armada IDLE atau tanpa route_stops', () => {
    assert.deepStrictEqual(buildActiveRoutePoints({ status: 'IDLE', route_stops: [{ x: 1, y: 1 }] }, 0, 0), []);
    assert.deepStrictEqual(buildActiveRoutePoints({ status: 'BERTUGAS', route_stops: [] }, 0, 0), []);
  });

  it('label jarak edge punya latar putih dan label armada di atas penanda (y negatif)', () => {
    const svg = new SvgEl();
    const map = new GraphMap(svg);
    map.nodes = {
      P1: { id: 'P1', nama: 'Posko', tipe: 'posko', x: 0, y: 0 },
      M1: { id: 'M1', nama: 'Sekolah Mitra A', tipe: 'mitra', x: 100, y: 0 },
    };
    map.edges = [{ from_id: 'P1', to_id: 'M1', jarak: 6.5 }];
    map._computeView();
    map._buildStatic();

    assert.match(svg.innerHTML, /class="map-edge-label"/);
    assert.match(svg.innerHTML, /fill-opacity="0\.9"/);
    assert.match(svg.innerHTML, /6\.5 km/);

    map.render([{
      id: 1, nama: 'F1', status: 'BERTUGAS', node_id: 'P1', x: 0, y: 0,
      pickup: { titik_node_id: 'M1', tujuan_nama: 'Sekolah Mitra A' },
      route_stops: [{ urutan: 1, node_id: 'M1', x: 100, y: 0 }],
    }]);
    const fleetHtml = map.markers['1'].g.innerHTML;
    assert.match(fleetHtml, /y="-32"|y="-42"/);
    assert.match(fleetHtml, /BERTUGAS/);
    assert.doesNotMatch(fleetHtml, /undefined|null/);
  });

  it('computeEdgeLabelPos menghindari tabrakan dengan node M1 dan labelnya pada graph nyata', () => {
    const nodes = {
      P1: { id: 'P1', nama: 'Posko Revolt', tipe: 'posko', x: 350, y: 200 },
      R5: { id: 'R5', nama: 'Gubeng', tipe: 'rumah', x: 490, y: 150 },
      M1: { id: 'M1', nama: 'Sekolah Mitra A (contoh)', tipe: 'mitra', x: 620, y: 100 },
      S1: { id: 'S1', nama: 'Smelter Mitra (contoh)', tipe: 'smelter', x: 650, y: 200 },
    };
    const label = '6.5 km';
    const w = Math.max(24, label.length * 5.2 + 6);
    const pos = computeEdgeLabelPos(nodes.R5, nodes.M1, nodes, label);
    const box = { x1: pos.x - w / 2, x2: pos.x + w / 2, y1: pos.y - 7, y2: pos.y + 5 };
    const hits = (r) => box.x1 < r.x2 && box.x2 > r.x1 && box.y1 < r.y2 && box.y2 > r.y1;
    for (const n of [nodes.R5, nodes.M1]) {
      const r = n.tipe === 'posko' ? 13 : 9;
      assert.ok(!hits({ x1: n.x - r, x2: n.x + r, y1: n.y - r, y2: n.y + r }), `label menimpa lingkaran ${n.id}`);
      const tw = n.nama.length * 5.6 + 4;
      assert.ok(!hits({ x1: n.x - tw / 2, x2: n.x + tw / 2, y1: n.y + r + 2, y2: n.y + r + 14 }), `label menimpa nama ${n.id}`);
    }
    // Sisi default (offset +8) menimpa area M1; hasil harus bergeser dari titik itu.
    assert.ok(Math.hypot(pos.x - 555, pos.y - 125) > 8);
  });

  it('computeClusterOffsets & render memisahkan armada yang menumpuk di node sama', () => {
    const offsets = computeClusterOffsets([
      { key: '1', x: 350, y: 200 },
      { key: '2', x: 350, y: 200 },
      { key: '3', x: 350, y: 200 },
    ]);
    const coords = new Set(['1', '2', '3'].map((k) => `${offsets[k].dx.toFixed(1)},${offsets[k].dy.toFixed(1)}`));
    assert.strictEqual(coords.size, 3);

    const svg = new SvgEl();
    const map = new GraphMap(svg);
    map.nodes = { P1: { id: 'P1', nama: 'Posko Revolt', tipe: 'posko', x: 350, y: 200 } };
    map.edges = [];
    map._computeView();
    map._buildStatic();
    map.render([
      { id: 1, nama: 'F1', status: 'IDLE', node_id: 'P1', x: 350, y: 200, pickup: null, route_stops: [] },
      { id: 2, nama: 'F2', status: 'BERTUGAS', node_id: 'P1', x: 350, y: 200, pickup: null, route_stops: [] },
      { id: 3, nama: 'F3', status: 'IDLE', node_id: 'P1', x: 350, y: 200, pickup: null, route_stops: [] },
    ]);
    const transforms = new Set(['1', '2', '3'].map((k) => map.markers[k].g.attrs.transform));
    assert.strictEqual(transforms.size, 3);
  });
});
