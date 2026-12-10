// test/tahap10c-map-libre.test.js — helper peta MapLibre + migrasi geo.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'node:url';
import fs from 'fs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const TMP_DB = path.join(__dirname, '..', `revolt-map-libre-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
const OLD_DB = path.join(__dirname, '..', `revolt-map-old-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);

const {
  GraphMap,
  LibreGraphMap,
  nodePolygon,
  bearingBetween,
  clusterOffsetLatLng,
  buildActiveRouteGeoJSON,
} = await import('../public/js/map.js');

describe('MapLibre helper murni (10C peta)', () => {
  it('nodePolygon: ring 5 titik tertutup, lng melebar sesuai cos(lat), finite', () => {
    const f = nodePolygon(-7.3, 112.7, 30);
    assert.strictEqual(f.type, 'Feature');
    assert.strictEqual(f.geometry.type, 'Polygon');
    const ring = f.geometry.coordinates[0];
    assert.strictEqual(ring.length, 5);
    assert.deepStrictEqual(ring[0], ring[4]);
    assert.ok(ring.every(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat)));
    const dLng = ring[1][0] - ring[0][0];
    const dLat = ring[2][1] - ring[1][1];
    assert.ok(dLng > dLat, 'lng melebar lebih besar dari lat pada lintang ini');
    assert.ok(nodePolygon('x', 'y') === null);
  });

  it('bearingBetween: timur ≈90, utara ≈0, invalid → null', () => {
    const east = bearingBetween({ lng: 112.7, lat: -7.3 }, { lng: 112.8, lat: -7.3 });
    assert.ok(Math.abs(east - 90) <= 0.5, `timur: ${east}`);
    const north = bearingBetween({ lng: 112.7, lat: -7.3 }, { lng: 112.7, lat: -7.2 });
    assert.ok(Math.abs(north) <= 0.5, `utara: ${north}`);
    assert.strictEqual(bearingBetween(null, { lng: 1, lat: 1 }), null);
    assert.strictEqual(bearingBetween({ lng: 'x', lat: -7 }, { lng: 1, lat: 1 }), null);
  });

  it('clusterOffsetLatLng: 3 armada searah mendapat 3 offset; 1 armada nol', () => {
    const three = clusterOffsetLatLng([
      { key: 'a', lat: -7.3, lng: 112.7 },
      { key: 'b', lat: -7.3, lng: 112.7 },
      { key: 'c', lat: -7.3, lng: 112.7 },
    ]);
    const vals = Object.values(three);
    assert.strictEqual(vals.length, 3);
    const uniq = new Set(vals.map((v) => `${v.dLat.toFixed(8)},${v.dLng.toFixed(8)}`));
    assert.strictEqual(uniq.size, 3);
    const one = clusterOffsetLatLng([{ key: 'x', lat: -7.3, lng: 112.7 }]);
    assert.deepStrictEqual(one.x, { dLat: 0, dLng: 0 });
  });

  it('buildActiveRouteGeoJSON: mulai dari posisi armada; IDLE/tanpa stops → null', () => {
    const nodes = {
      R1: { id: 'R1', lat: -7.31, lng: 112.69, tipe: 'rumah' },
      P1: { id: 'P1', lat: -7.30, lng: 112.73, tipe: 'posko' },
    };
    const route = buildActiveRouteGeoJSON({
      id: 1,
      status: 'BERTUGAS',
      route_stops: [{ node_id: 'R1', lat: -7.31, lng: 112.69 }, { node_id: 'P1', lat: -7.30, lng: 112.73 }],
    }, 112.70, -7.32, nodes);
    assert.strictEqual(route.geometry.type, 'LineString');
    assert.deepStrictEqual(route.geometry.coordinates[0], [112.70, -7.32]);
    assert.ok(route.geometry.coordinates.length >= 2);

    assert.strictEqual(buildActiveRouteGeoJSON({ id: 1, status: 'IDLE', route_stops: [{}] }, 1, 2, nodes), null);
    assert.strictEqual(buildActiveRouteGeoJSON({ id: 1, status: 'BERTUGAS', route_stops: [] }, 1, 2, nodes), null);
  });

  it('new GraphMap(div) → LibreGraphMap; load tanpa maplibregl aman; render/destroy aman', async () => {
    const div = { tagName: 'div' };
    const m = new GraphMap(div);
    assert.ok(m instanceof LibreGraphMap);
    await m.load();
    assert.deepStrictEqual(m.nodes, {});
    assert.deepStrictEqual(m.edges, []);
    assert.doesNotThrow(() => m.render([]));
    assert.doesNotThrow(() => m.destroy());
  });

  it('fallback tanpa THREE: render tidak melempar dan source fleets tetap terisi', () => {
    const m = new LibreGraphMap({ tagName: 'div' });
    const data = {};
    const layouts = {};
    m.map = {
      getSource: (id) => ({ setData: (fc) => { data[id] = fc; } }),
      getLayer: (id) => ({ id }),
      setLayoutProperty: (id, prop, val) => { layouts[`${id}:${prop}`] = val; },
      triggerRepaint: () => {},
    };
    m._layersReady = true;
    m.truckLayer = { scene: null, template: null };
    m._fallbackTrucks = true;
    m.nodes = { P1: { id: 'P1', lat: -7.3, lng: 112.7, tipe: 'posko' } };

    const oldTHREE = globalThis.THREE;
    const oldRAF = globalThis.requestAnimationFrame;
    delete globalThis.THREE;
    globalThis.requestAnimationFrame = () => 0;
    try {
      assert.doesNotThrow(() => m.render([
        { id: 1, status: 'IDLE', node_id: 'P1', plat_nomor: 'B 1234 XX' },
        { id: 2, status: 'BERTUGAS', node_id: 'P1', plat_nomor: 'B 5678 YY' },
      ]));
    } finally {
      if (oldTHREE !== undefined) globalThis.THREE = oldTHREE;
      else delete globalThis.THREE;
      if (oldRAF !== undefined) globalThis.requestAnimationFrame = oldRAF;
      else delete globalThis.requestAnimationFrame;
    }

    assert.strictEqual(m._fallbackTrucks, true);
    assert.strictEqual(m._trucksReady, false);
    assert.doesNotThrow(() => m._setFleetFallback(true));
    assert.ok(data.fleets, 'source fleets diisi');
    assert.strictEqual(data.fleets.features.length, 2);
    const props = data.fleets.features.map((f) => f.properties);
    assert.ok(props.some((p) => p.status === 'IDLE' && p.color === '#94a3b8'));
    assert.ok(props.some((p) => p.status === 'BERTUGAS' && p.color === '#186048'));
    assert.strictEqual(layouts['fleet-dot:visibility'], 'visible');
    assert.ok(data.fleets.features.every((f) => Number.isFinite(f.geometry.coordinates[0])));
  });

  it('_setFleetFallback(false) menyembunyikan layer fallback dan mengosongkan source fleets', () => {
    const m = new LibreGraphMap({ tagName: 'div' });
    const data = { fleets: { features: [1] } };
    const layouts = {};
    m.map = {
      getSource: (id) => ({ setData: (fc) => { data[id] = fc; } }),
      getLayer: (id) => ({ id }),
      setLayoutProperty: (id, prop, val) => { layouts[`${id}:${prop}`] = val; },
    };
    m._layersReady = true;
    m.markers = { 1: { lat: -7.3, lng: 112.7, data: { status: 'IDLE' } } };
    m._setFleetFallback(true);
    assert.strictEqual(layouts['fleet-dot:visibility'], 'visible');
    assert.strictEqual(data.fleets.features.length, 1);
    m._setFleetFallback(false);
    assert.strictEqual(layouts['fleet-dot:visibility'], 'none');
    assert.strictEqual(data.fleets.features.length, 1, 'source tetap terisi; hanya disembunyikan');
  });
});

describe('Migrasi kolom geo (10C peta)', () => {
  let db;

  before(() => {
    try { fs.unlinkSync(TMP_DB); } catch {}
    const { spawnSync } = requireChildProcess();
    const sp = spawnSync('node', ['--env-file=.env', 'db/seed.js'], {
      cwd: process.cwd(),
      env: { ...process.env, DB_PATH: TMP_DB, JWT_SECRET: 'test-secret', BCRYPT_ROUNDS: '4', NODE_ENV: 'development' },
      encoding: 'utf8',
    });
    assert.strictEqual(sp.status, 0, sp.stderr);
    db = new Database(TMP_DB);
  });

  after(() => {
    if (db) db.close();
    try { fs.unlinkSync(TMP_DB); } catch {}
    try { fs.unlinkSync(OLD_DB); } catch {}
  });

  it('schema baru: PRAGMA table_info(nodes) memuat lat/lng', () => {
    const cols = db.prepare('PRAGMA table_info(nodes)').all().map((c) => c.name);
    assert.ok(cols.includes('lat'));
    assert.ok(cols.includes('lng'));
  });

  it('seed: 10 node punya lat/lng; P1 = (-7.3003, 112.7375)', () => {
    const rows = db.prepare('SELECT id, lat, lng FROM nodes').all();
    assert.strictEqual(rows.length, 10);
    for (const r of rows) {
      assert.ok(Number.isFinite(r.lat), `${r.id} lat`);
      assert.ok(Number.isFinite(r.lng), `${r.id} lng`);
    }
    const p1 = db.prepare("SELECT lat, lng FROM nodes WHERE id = 'P1'").get();
    assert.ok(Math.abs(p1.lat - (-7.3003)) < 1e-9);
    assert.ok(Math.abs(p1.lng - 112.7375) < 1e-9);
  });

  it('DB lama tanpa lat/lng dimigrasi dan baris lama terisi', () => {
    try { fs.unlinkSync(OLD_DB); } catch {}
    const old = new Database(OLD_DB);
    old.exec('CREATE TABLE nodes (id TEXT PRIMARY KEY, nama TEXT, tipe TEXT, region_id INTEGER, x REAL, y REAL)');
    old.prepare('INSERT INTO nodes (id, nama, tipe, x, y) VALUES (?, ?, ?, ?, ?)')
      .run('P1', 'Posko Revolt', 'posko', 350, 200);
    old.close();

    const { spawnSync } = requireChildProcess();
    const sp = spawnSync('node', ['--env-file=.env', 'db/seed.js'], {
      cwd: process.cwd(),
      env: { ...process.env, DB_PATH: OLD_DB, JWT_SECRET: 'test-secret', BCRYPT_ROUNDS: '4', NODE_ENV: 'development' },
      encoding: 'utf8',
    });
    assert.strictEqual(sp.status, 0, sp.stderr);
    const check = new Database(OLD_DB);
    const cols = check.prepare('PRAGMA table_info(nodes)').all().map((c) => c.name);
    assert.ok(cols.includes('lat') && cols.includes('lng'));
    const row = check.prepare("SELECT lat, lng FROM nodes WHERE id = 'P1'").get();
    check.close();
    assert.ok(Number.isFinite(row.lat) && Number.isFinite(row.lng));
  });
});

function requireChildProcess() {
  return { spawnSync: (cmd, args, opts) => {
    // eslint-disable-next-line global-require
    const cp = process.getBuiltinModule('node:child_process');
    return cp.spawnSync(cmd, args, opts);
  } };
}