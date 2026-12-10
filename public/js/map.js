// map.js — komponen peta graph SVG bersama untuk 10C.
//
// Menggambar graph NYATA dari GET /api/public/graph (nodes x,y + edges jarak).
// Armada digambar sebagai penanda yang bergerak (interpolasi visual antar node),
// rute tugas aktif disorot, label status IDLE/BERTUGAS + tujuan.
// Halaman yang memakai: pengguna/lacak.html, driver/peta.html, admin/armada.html.
//
// Catatan: struktur penyimpanan inti (Array/Map/Set) dilarang di src/structures
// backend. Modul ini hanya me-render array respons API, jadi objek/array biasa wajar.

const TIPE_STYLE = {
  posko: { fill: '#186048', stroke: '#0f3d2e', label: 'Posko' },
  rumah: { fill: '#2563eb', stroke: '#1e40af', label: 'Rumah' },
  mitra: { fill: '#7c3aed', stroke: '#5b21b6', label: 'Mitra' },
  smelter: { fill: '#dc2626', stroke: '#991b1b', label: 'Smelter' },
};

const STATUS_STYLE = {
  BERTUGAS: { fill: '#186048', ring: '#d8efe2' },
  IDLE: { fill: '#94a3b8', ring: '#e2e8f0' },
};

export const ANIM_DURATION_MS = 3000;

function getNow() {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

export function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function nodeClearance(cx, cy, w, h, node) {
  const r = node.tipe === 'posko' ? 13 : 9;
  const nearX = clamp(node.x, cx - w / 2, cx + w / 2);
  const nearY = clamp(node.y, cy - h / 2 - 1, cy + h / 2 - 1);
  const distCircle = Math.hypot(node.x - nearX, node.y - nearY) - r;

  const tw = String(node.nama || '').length * 5.6 + 4;
  const th = 12;
  const tx = node.x;
  const ty = node.y + r + 8;
  const ox = (w + tw) / 2 - Math.abs(cx - tx);
  const oy = (h + th) / 2 - Math.abs((cy - 1) - ty);
  const distText = (ox > 0 && oy > 0)
    ? -Math.min(ox, oy)
    : Math.hypot(Math.max(0, -ox), Math.max(0, -oy));

  return Math.min(distCircle, distText);
}

/**
 * Hitung posisi label jarak edge dengan collision-aware offset terhadap semua node & labelnya.
 * Mencoba kedua sisi normal edge dan memilih sisi dengan jarak terjauh dari node terdekat.
 */
export function computeEdgeLabelPos(a, b, nodes, label) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const midX = (a.x + b.x) / 2;
  const midY = (a.y + b.y) / 2;
  const w = Math.max(24, String(label).length * 5.2 + 6);
  const h = 12;

  const nodeList = Array.isArray(nodes) ? nodes : Object.values(nodes || {});
  const validNodes = nodeList.filter((n) => n && Number.isFinite(n.x) && Number.isFinite(n.y));
  const minClear = (cx, cy) => {
    if (!validNodes.length) return Infinity;
    let best = Infinity;
    for (const n of validNodes) {
      const c = nodeClearance(cx, cy, w, h, n);
      if (c < best) best = c;
    }
    return best;
  };

  let best = { x: midX + nx * 10, y: midY + ny * 10, clear: -Infinity };
  for (const off of [10, 16, 22, 28]) {
    let tierBest = null;
    for (const sign of [1, -1]) {
      const cx = midX + nx * off * sign;
      const cy = midY + ny * off * sign;
      const clear = minClear(cx, cy);
      if (!tierBest || clear > tierBest.clear) tierBest = { x: cx, y: cy, clear };
      if (clear > best.clear) best = { x: cx, y: cy, clear };
    }
    if (tierBest && tierBest.clear >= 12) return { x: tierBest.x, y: tierBest.y };
  }
  return { x: best.x, y: best.y };
}

/**
 * Hitung offset posisi untuk armada yang berada di koordinat sama agar tidak saling menutupi.
 * @param {Array<{key:string,x:number,y:number}>} items
 * @returns {Record<string,{dx:number,dy:number}>}
 */
export function computeClusterOffsets(items) {
  const groups = {};
  for (const it of items) {
    const gk = `${Math.round(it.x)},${Math.round(it.y)}`;
    if (!groups[gk]) groups[gk] = [];
    groups[gk].push(it);
  }
  const out = {};
  for (const gk in groups) {
    const g = groups[gk];
    if (g.length === 1) {
      out[g[0].key] = { dx: 0, dy: 0 };
      continue;
    }
    if (g.length === 2) {
      out[g[0].key] = { dx: -28, dy: 0 };
      out[g[1].key] = { dx: 28, dy: 0 };
      continue;
    }
    const r = Math.min(40, 22 + g.length * 3);
    for (let i = 0; i < g.length; i++) {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / g.length;
      out[g[i].key] = {
        dx: Math.cos(angle) * r,
        dy: Math.sin(angle) * r,
      };
    }
  }
  return out;
}

/**
 * Hitung posisi interpolasi berbasis waktu (durasi default 3000 ms).
 * @param {{startX:number,startY:number,targetX:number,targetY:number,startTime:number}} m
 * @param {number} now
 * @param {number} [durationMs]
 */
export function interpolatePosition(m, now, durationMs = ANIM_DURATION_MS) {
  const dur = durationMs > 0 ? durationMs : 1;
  const elapsed = Math.max(0, now - (m.startTime ?? now));
  const t = Math.min(1, elapsed / dur);
  const e = smoothstep(t);
  return {
    x: m.startX + (m.targetX - m.startX) * e,
    y: m.startY + (m.targetY - m.startY) * e,
    t,
    done: t >= 1,
  };
}

/**
 * Tentukan titik polyline rute aktif dari posisi armada saat ini menuju lokasi jemput.
 * Jika titik_node_id tidak ditemukan di route_stops, fallback ke semua route_stops.
 */
export function buildActiveRoutePoints(fleet, curX, curY) {
  if (!fleet || fleet.status !== 'BERTUGAS' || !Array.isArray(fleet.route_stops) || !fleet.route_stops.length) {
    return [];
  }
  const startX = Number.isFinite(curX) ? curX : (Number.isFinite(fleet.x) ? fleet.x : 0);
  const startY = Number.isFinite(curY) ? curY : (Number.isFinite(fleet.y) ? fleet.y : 0);
  const targetId = fleet.pickup && fleet.pickup.titik_node_id != null
    ? String(fleet.pickup.titik_node_id)
    : null;

  let stops = fleet.route_stops;
  if (targetId !== null) {
    const idx = stops.findIndex((s) => s && s.node_id != null && String(s.node_id) === targetId);
    if (idx >= 0) stops = stops.slice(0, idx + 1);
  }

  const pts = [{ x: startX, y: startY }];
  for (const s of stops) {
    if (s && Number.isFinite(s.x) && Number.isFinite(s.y)) {
      pts.push({ x: s.x, y: s.y });
    }
  }
  return pts.length > 1 ? pts : [];
}

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/** Ambil graph nyata dari API. */
export async function fetchGraph() {
  const res = await fetch('/api/public/graph', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('Gagal memuat data peta (kode ' + res.status + ')');
  const data = await res.json();
  if (!data || !Array.isArray(data.nodes)) throw new Error('Data peta tidak valid');
  return { nodes: data.nodes, edges: Array.isArray(data.edges) ? data.edges : [] };
}

export class SvgGraphMap {
  /**
   * @param {SVGSVGElement} svg element <svg> tujuan
   * @param {object} [opts] { showWeights=true, onEmpty }
   */
  constructor(svg, opts = {}) {
    this.svg = svg;
    this.opts = opts;
    this.nodes = {};        // id -> node (index bantu render)
    this.edges = [];
    this.view = null;
    this.markers = {};      // fleet id -> { g, curX, curY, target..., data }
    this.raf = null;
    this._routeGroup = null;
    this._fleetGroup = null;
  }

  /** Muat graph lalu bangun layer statis (edge + node). Panggil sekali. */
  async load() {
    const { nodes, edges } = await fetchGraph();
    this.nodes = {};
    for (const n of nodes) this.nodes[n.id] = n;
    this.edges = edges;
    this._computeView();
    this._buildStatic();
  }

  _computeView() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const id in this.nodes) {
      const n = this.nodes[id];
      if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue;
      if (n.x < minX) minX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.x > maxX) maxX = n.x;
      if (n.y > maxY) maxY = n.y;
    }
    if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = 100; maxY = 100; }
    const pad = 70;
    this.view = { x: minX - pad, y: minY - pad, w: (maxX - minX) + pad * 2, h: (maxY - minY) + pad * 2 };
  }

  _buildStatic() {
    const v = this.view;
    this.svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    const edgeEls = [];
    for (const e of this.edges) {
      const a = this.nodes[e.from_id];
      const b = this.nodes[e.to_id];
      if (!a || !b) continue;
      edgeEls.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#cbd5e1" stroke-width="1.5" />`);
      if (this.opts.showWeights !== false) {
        const label = `${esc(e.jarak)} km`;
        const w = Math.max(24, label.length * 5.2 + 6);
        const pos = computeEdgeLabelPos(a, b, this.nodes, label);
        const mx = pos.x;
        const my = pos.y;
        edgeEls.push(
          `<g class="map-edge-label">` +
          `<rect x="${(mx - w / 2).toFixed(1)}" y="${(my - 7).toFixed(1)}" width="${w.toFixed(1)}" height="12" rx="3" fill="#ffffff" fill-opacity="0.9" />` +
          `<text x="${mx.toFixed(1)}" y="${(my + 2).toFixed(1)}" font-size="8.5" fill="#64748b" text-anchor="middle">${label}</text>` +
          `</g>`
        );
      }
    }

    const nodeEls = [];
    for (const id in this.nodes) {
      const n = this.nodes[id];
      const st = TIPE_STYLE[n.tipe] || TIPE_STYLE.rumah;
      const r = n.tipe === 'posko' ? 13 : 9;
      nodeEls.push(`<g class="map-node" data-node="${esc(n.id)}">
        <circle cx="${n.x}" cy="${n.y}" r="${r}" fill="${st.fill}" stroke="${st.stroke}" stroke-width="1.5" />
        <text x="${n.x}" y="${n.y + r + 12}" font-size="10" fill="#334155" text-anchor="middle" font-weight="500">${esc(n.nama)}</text>
      </g>`);
    }

    this.svg.innerHTML = `
      <g id="map-edges">${edgeEls.join('')}</g>
      <g id="map-routes"></g>
      <g id="map-nodes">${nodeEls.join('')}</g>
      <g id="map-fleets"></g>
    `;
    this._routeGroup = this.svg.querySelector('#map-routes');
    this._fleetGroup = this.svg.querySelector('#map-fleets');
  }

  /**
   * Perbarui penanda armada. Dipanggil tiap polling.
   * @param {Array} fleets array dari API: {id,nama,status,node_id,x,y,pickup,route_stops}
   */
  render(fleets) {
    if (!this._fleetGroup || !this._routeGroup) return;
    const list = Array.isArray(fleets) ? fleets : [];
    // Tidak ada data -> bersihkan semua penanda + rute lama (state kosong/404).
    if (!list.length) { this.clear(); return; }

    const seen = {};
    const items = [];
    for (const f of list) {
      if (!f || f.id == null) continue;
      // Kunci selalu string: id bisa datang sebagai number atau string antar respons.
      const key = String(f.id);
      if (seen[key]) continue; // id ganda dalam satu respons -> gambar sekali
      seen[key] = true;
      const baseX = Number.isFinite(f.x) ? f.x : (this.nodes[f.node_id]?.x ?? 0);
      const baseY = Number.isFinite(f.y) ? f.y : (this.nodes[f.node_id]?.y ?? 0);
      items.push({ key, f, x: baseX, y: baseY });
    }

    const offsets = computeClusterOffsets(items);
    const now = getNow();

    for (const it of items) {
      const { key, f } = it;
      const off = offsets[key] || { dx: 0, dy: 0 };
      const px = it.x + off.dx;
      const py = it.y + off.dy;

      let m = this.markers[key];
      if (!m || !m.g || !m.g.parentNode) {
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('class', 'map-fleet');
        g.setAttribute('data-fleet', key);
        this._fleetGroup.appendChild(g);
        m = {
          g,
          curX: px,
          curY: py,
          startX: px,
          startY: py,
          targetX: px,
          targetY: py,
          startTime: now,
          data: f,
        };
        this.markers[key] = m;
      } else if (m.targetX !== px || m.targetY !== py) {
        // Target berubah di tengah jalan: mulai dari posisi visual saat ini tanpa lompat.
        m.startX = m.curX;
        m.startY = m.curY;
        m.targetX = px;
        m.targetY = py;
        m.startTime = now;
      }
      m.data = f;
      this._paintMarker(m, f);
    }

    // Hapus penanda armada yang tak lagi dikirim.
    for (const id in this.markers) {
      if (!seen[id]) {
        this.markers[id].g.remove();
        delete this.markers[id];
      }
    }

    this._renderRoutes();
    this._startAnim();
  }

  _renderRoutes() {
    if (!this._routeGroup) return;
    const routeParts = [];
    for (const id in this.markers) {
      const m = this.markers[id];
      const pts = buildActiveRoutePoints(m.data, m.curX, m.curY);
      if (pts.length > 1) {
        const str = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
        routeParts.push(
          `<polyline points="${str}" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="6 4" stroke-linecap="round" stroke-linejoin="round" opacity="0.9" />`
        );
      }
    }
    this._routeGroup.innerHTML = routeParts.join('');
  }

  _paintMarker(m, f) {
    const st = STATUS_STYLE[f.status] || STATUS_STYLE.IDLE;
    const x = m.curX;
    const y = m.curY;
    const tujuan = f.pickup && (f.pickup.tujuan_nama || f.pickup.titik_node_id);
    const statusText = f.status === 'BERTUGAS' ? 'BERTUGAS' : 'IDLE';
    const sub = f.status === 'BERTUGAS' && tujuan ? '→ ' + tujuan : '';
    const boxW = Math.max(54, Math.max(statusText.length, sub.length) * 5.6 + 12);
    const boxH = sub ? 24 : 14;
    const boxY = sub ? -42 : -32;

    m.g.setAttribute('transform', `translate(${x},${y})`);
    m.g.innerHTML = `
      <circle r="15" fill="${st.ring}" opacity="0.7" />
      <circle r="11" fill="${st.fill}" stroke="#ffffff" stroke-width="2" />
      <text y="2" font-size="7" fill="#ffffff" text-anchor="middle" font-weight="700">${esc(f.nama || 'F')}</text>
      <rect x="${(-boxW / 2).toFixed(1)}" y="${boxY}" width="${boxW.toFixed(1)}" height="${boxH}" rx="4" fill="#ffffff" fill-opacity="0.92" stroke="#e2e8f0" stroke-width="0.75" />
      <text y="${boxY + 10}" font-size="9" fill="${st.fill}" text-anchor="middle" font-weight="700">${esc(statusText)}</text>
      ${sub ? `<text y="${boxY + 20}" font-size="8.5" fill="#475569" text-anchor="middle">${esc(sub)}</text>` : ''}
    `;
  }

  /** Bersihkan semua penanda armada + rute, tanpa menyentuh layer statis. */
  clear() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    for (const key in this.markers) {
      this.markers[key].g?.remove();
    }
    this.markers = {};
    if (this._routeGroup) this._routeGroup.innerHTML = '';
    if (this._fleetGroup) this._fleetGroup.innerHTML = '';
  }

  _startAnim() {
    if (this.raf) return;
    let needMore = false;
    for (const id in this.markers) {
      const m = this.markers[id];
      if (m.curX !== m.targetX || m.curY !== m.targetY) { needMore = true; break; }
    }
    if (!needMore) return;

    const step = () => {
      const now = getNow();
      let moving = false;
      for (const id in this.markers) {
        const m = this.markers[id];
        if (m.curX === m.targetX && m.curY === m.targetY) continue;
        const pos = interpolatePosition(m, now, ANIM_DURATION_MS);
        m.curX = pos.x;
        m.curY = pos.y;
        m.g.setAttribute('transform', `translate(${m.curX},${m.curY})`);
        if (!pos.done) moving = true;
      }
      this._renderRoutes();
      this.raf = moving ? requestAnimationFrame(step) : null;
    };
    this.raf = requestAnimationFrame(step);
  }

  destroy() {
    this.clear();
  }
}

// ============================================================
// Peta MapLibre GL + Three.js (10D): helper murni & renderer
// ============================================================

// Peta pratinjau ini skematik: 10 node tersebar ~12 km, zoom awal 12 (~38 m/px).
// Ukuran dunia nyata (kotak 26 m, truk 6 m) < 1 px sehingga tak terlihat; pakai
// ukuran visual yang sengaja dibesarkan agar kotak & truk terbaca di zoom 12.
export const NODE_SIZE_M = { posko: 720, rumah: 520, mitra: 620, smelter: 560 };
export const NODE_HEIGHT = { posko: 920, rumah: 340, mitra: 620, smelter: 520 };

const NODE_COLORS = {
  posko: '#186048',
  rumah: '#2563eb',
  mitra: '#7c3aed',
  smelter: '#dc2626',
};
const MAP_FALLBACK_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#e2e8f0' } }],
};
const METERS_PER_DEG_LAT = 111320;
const TRUCK_LENGTH_M = 900;
const TRUCK_COLORS = { IDLE: '#94a3b8', BERTUGAS: '#186048' };
// PNG 1x1 valid (lolos createImageBitmap) untuk mengalihkan tekstur eksternal glTF.
const TRUCK_TEXTURE_DATA_URI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

/** Kotak meter -> ring GeoJSON 5 titik (tertutup) di sekitar [lng,lat]. */
export function nodePolygon(lng, lat, sizeM = 26) {
  const x = Number(lng);
  const y = Number(lat);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const meters = Number.isFinite(Number(sizeM)) ? Number(sizeM) : 26;
  const cos = Math.max(0.01, Math.abs(Math.cos(y * Math.PI / 180)));
  const dLat = meters / 2 / METERS_PER_DEG_LAT;
  const dLng = meters / 2 / (METERS_PER_DEG_LAT * cos);
  const ring = [
    [x - dLng, y - dLat],
    [x + dLng, y - dLat],
    [x + dLng, y + dLat],
    [x - dLng, y + dLat],
    [x - dLng, y - dLat],
  ];
  return {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [ring] },
    properties: {},
  };
}

/** Bearing derajat 0..360 dari a ke b (0 = utara). Input invalid -> null. */
export function bearingBetween(a, b) {
  if (!a || !b) return null;
  const lng1 = Number(a.lng);
  const lat1 = Number(a.lat);
  const lng2 = Number(b.lng);
  const lat2 = Number(b.lat);
  if (![lng1, lat1, lng2, lat2].every(Number.isFinite)) return null;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const meanLat = (lat1 + lat2) / 2 * Math.PI / 180;
  const rad = Math.atan2(dLng * Math.cos(meanLat), dLat);
  return (rad * 180 / Math.PI + 360) % 360;
}

function metersToLatLng(meters, lat) {
  const m = Number.isFinite(Number(meters)) ? Number(meters) : 0;
  const cos = Math.max(0.01, Math.abs(Math.cos(Number(lat) * Math.PI / 180)));
  return {
    dLat: m / METERS_PER_DEG_LAT,
    dLng: m / (METERS_PER_DEG_LAT * cos),
  };
}

/**
 * Offset lat/lng untuk armada yang menumpuk di node sama.
 * Output { [key]: { dLat, dLng } }.
 */
export function clusterOffsetLatLng(items, meters = 22) {
  const groups = {};
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || it.lat == null || it.lng == null) continue;
    const lat = Number(it.lat);
    const lng = Number(it.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const gk = `${Math.round(lat * 1e5)},${Math.round(lng * 1e5)}`;
    if (!groups[gk]) groups[gk] = [];
    groups[gk].push({ key: it.key, lat, lng });
  }
  const out = {};
  for (const gk in groups) {
    const g = groups[gk];
    if (g.length === 1) {
      out[g[0].key] = { dLat: 0, dLng: 0 };
      continue;
    }
    if (g.length === 2) {
      const unit = metersToLatLng(meters, g[0].lat);
      out[g[0].key] = { dLat: 0, dLng: -unit.dLng };
      out[g[1].key] = { dLat: 0, dLng: unit.dLng };
      continue;
    }
    const unit = metersToLatLng(meters, g[0].lat);
    for (let i = 0; i < g.length; i++) {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / g.length;
      out[g[i].key] = {
        dLat: Math.sin(angle) * unit.dLat,
        dLng: Math.cos(angle) * unit.dLng,
      };
    }
  }
  return out;
}

function stopLatLng(s, nodes) {
  if (!s) return null;
  let lat = Number(s.lat);
  let lng = Number(s.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  const node = nodes && s.node_id != null ? nodes[s.node_id] : null;
  if (node) {
    lat = Number(node.lat);
    lng = Number(node.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  return null;
}

/** GeoJSON LineString posisi armada -> titik jemput -> posko (bertugas saja). */
export function buildActiveRouteGeoJSON(fleet, curLng, curLat, nodes) {
  if (!fleet || fleet.status !== 'BERTUGAS') return null;
  const stops = Array.isArray(fleet.route_stops) ? fleet.route_stops : [];
  if (!stops.length) return null;

  const coordinates = [];
  const lng = Number(curLng);
  const lat = Number(curLat);
  if (Number.isFinite(lng) && Number.isFinite(lat)) coordinates.push([lng, lat]);

  const targetId = fleet.pickup && fleet.pickup.titik_node_id != null
    ? String(fleet.pickup.titik_node_id)
    : null;
  let end = stops.length;
  if (targetId !== null) {
    const idx = stops.findIndex((s) => s && s.node_id != null && String(s.node_id) === targetId);
    if (idx >= 0) end = idx + 1;
  }
  for (let i = 0; i < end; i++) {
    const ll = stopLatLng(stops[i], nodes);
    if (ll) coordinates.push([ll.lng, ll.lat]);
  }

  if (coordinates.length > 1) {
    let posko = null;
    for (const id in nodes || {}) {
      const n = nodes[id];
      if (n && n.tipe === 'posko' && Number.isFinite(Number(n.lat)) && Number.isFinite(Number(n.lng))) {
        posko = n;
        break;
      }
    }
    if (posko) {
      const last = coordinates[coordinates.length - 1];
      if (last[0] !== Number(posko.lng) || last[1] !== Number(posko.lat)) {
        coordinates.push([Number(posko.lng), Number(posko.lat)]);
      }
    }
  }
  if (coordinates.length < 2) return null;
  return {
    type: 'Feature',
    properties: { fleet_id: fleet.id ?? null },
    geometry: { type: 'LineString', coordinates },
  };
}

function setSourceData(map, id, fc) {
  const src = map && typeof map.getSource === 'function' ? map.getSource(id) : null;
  if (src && typeof src.setData === 'function') src.setData(fc);
}

function truckLayerAdd(owner, map, gl) {
  const layer = owner.truckLayer;
  if (!layer) return;
  layer.map = map;
  layer.gl = gl;
  layer.scene = null;
  layer.camera = null;
  layer.renderer = null;
  layer.template = null;
  layer.truckScale = TRUCK_LENGTH_M / 2.95;
  const fail = () => {
    owner._trucksReady = false;
    owner._setFleetFallback(true);
    map.triggerRepaint();
  };
  try {
    if (typeof THREE === 'undefined' || !THREE || !THREE.GLTFLoader) {
      fail();
      return;
    }
    layer.scene = new THREE.Scene();
    layer.camera = new THREE.Camera();
    layer.renderer = new THREE.WebGLRenderer({
      canvas: map.getCanvas(),
      context: gl,
      antialias: true,
    });
    layer.renderer.autoClear = false;
    layer.scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const sun = new THREE.DirectionalLight(0xffffff, 0.8);
    sun.position.set(0.5, -1, 1).normalize();
    layer.scene.add(sun);

    // truck.glb memakai tekstur eksternal "Textures/colormap.png" yang tidak
    // ikut dikirim (404). Alihkan tiap permintaan gambar ke PNG 1x1, lalu ganti
    // material jadi MeshLambertMaterial polos per status.
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => (
      typeof url === 'string' && !url.startsWith('data:') && /\.(png|jpe?g|webp)$/i.test(url)
        ? TRUCK_TEXTURE_DATA_URI
        : url
    ));
    new THREE.GLTFLoader(manager).load(
      '/models/truck.glb',
      (gltf) => {
        const template = gltf && gltf.scene ? gltf.scene : null;
        if (!template) { fail(); return; }
        template.traverse((o) => {
          if (!o.isMesh) return;
          o.material = new THREE.MeshLambertMaterial({ color: TRUCK_COLORS.IDLE });
        });
        const box = new THREE.Box3().setFromObject(template);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        layer.truckScale = TRUCK_LENGTH_M / maxDim;
        layer.bbox = { x: size.x, y: size.y, z: size.z, maxDim };
        layer.template = template;
        owner._trucksReady = true;
        owner._setFleetFallback(false);
        owner._syncTrucks();
        map.triggerRepaint();
      },
      undefined,
      () => fail(),
    );
  } catch (err) {
    layer.scene = null;
    layer.renderer = null;
    fail();
  }
}

function applyTruckColor(obj, status) {
  if (!obj || typeof THREE === 'undefined' || !THREE) return;
  const color = TRUCK_COLORS[status] || TRUCK_COLORS.IDLE;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.material = new THREE.MeshLambertMaterial({ color });
  });
  obj.userData.truckStatus = status;
}

// Status armada bisa berubah; ganti material hanya saat status berubah.
function applyTruckColorIfNeeded(obj, status) {
  if (obj.userData && obj.userData.truckStatus === status) return;
  applyTruckColor(obj, status);
}

function truckLayerRender(owner, gl, matrix) {
  const layer = owner.truckLayer;
  if (!layer || !layer.renderer || !layer.scene || !layer.camera || !layer.map) return;
  if (!layer.map.transform || typeof layer.map.transform.mercatorMatrix === 'undefined') return;
  try {
    const cam = new THREE.Matrix4().fromArray(matrix);
    layer.camera.projectionMatrix = cam;
    layer.camera.projectionMatrixInverse.copy(cam).invert();
    layer.renderer.resetState();
    layer.renderer.render(layer.scene, layer.camera);
  } catch (err) {
    // Satu frame gagal tidak boleh memutus peta.
  }
}

function truckLayerRemove(owner) {
  const layer = owner.truckLayer;
  if (!layer) return;
  try {
    if (layer.scene) {
      layer.scene.traverse((o) => {
        if (o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m && typeof m.dispose === 'function') m.dispose();
          }
        }
      });
    }
    if (layer.renderer && typeof layer.renderer.dispose === 'function') layer.renderer.dispose();
  } catch (err) { /* abaikan */ }
  layer.scene = null;
  layer.camera = null;
  layer.renderer = null;
  layer.template = null;
}

export class LibreGraphMap {
  constructor(el, opts = {}) {
    this.el = el;
    this.opts = opts;
    this.map = null;
    this.nodes = {};
    this.edges = [];
    this.markers = {};
    this.mode3d = false;
    this.truckLayer = null;
    this._layersReady = false;
    this._fallbackStyle = false;
    this._trucksReady = false;
    this._fallbackTrucks = false;
    this._needsRepaint = false;
  }

  _nodeFeatures() {
    const features = [];
    const labels = [];
    for (const id in this.nodes) {
      const n = this.nodes[id];
      const lat = Number(n.lat);
      const lng = Number(n.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const poly = nodePolygon(lng, lat, NODE_SIZE_M[n.tipe] ?? NODE_SIZE_M.rumah);
      if (poly) {
        poly.properties = {
          id: n.id,
          nama: n.nama,
          tipe: n.tipe,
          height: NODE_HEIGHT[n.tipe] ?? 60,
          color: NODE_COLORS[n.tipe] || NODE_COLORS.rumah,
        };
        features.push(poly);
      }
      labels.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: { id: n.id, nama: n.nama, tipe: n.tipe },
      });
    }
    return {
      nodes: { type: 'FeatureCollection', features },
      labels: { type: 'FeatureCollection', features: labels },
    };
  }

  _edgeFeatureCollection() {
    const features = [];
    for (const e of this.edges) {
      const a = this.nodes[e.from_id];
      const b = this.nodes[e.to_id];
      if (!a || !b) continue;
      const alat = Number(a.lat);
      const alng = Number(a.lng);
      const blat = Number(b.lat);
      const blng = Number(b.lng);
      if (![alat, alng, blat, blng].every(Number.isFinite)) continue;
      features.push({
        type: 'Feature',
        properties: { from: e.from_id, to: e.to_id, jarak: e.jarak },
        geometry: { type: 'LineString', coordinates: [[alng, alat], [blng, blat]] },
      });
    }
    return { type: 'FeatureCollection', features };
  }

  async load() {
    if (typeof maplibregl === 'undefined' || !maplibregl) {
      // Lingkungan tanpa vendor MapLibre (mis. test DOM): cukup kosong dan aman.
      this.nodes = {};
      this.edges = [];
      return;
    }
    const { nodes, edges } = await fetchGraph();
    this.nodes = {};
    for (const n of nodes) this.nodes[n.id] = n;
    this.edges = edges;

    const el = this.el;
    this.map = new maplibregl.Map({
      container: el,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [112.7375, -7.3003],
      zoom: 12,
      pitch: 0,
      bearing: 0,
      antialias: true,
      attributionControl: false,
    });
    this.map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showCompass: true }));
    this.map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }));

    const fallback = () => {
      if (this._fallbackStyle || !this.map) return;
      this._fallbackStyle = true;
      this.map.setStyle(MAP_FALLBACK_STYLE);
    };
    this.map.on('error', fallback);

    const onStyle = () => {
      if (this._fallbackStyle) {
        if (!this._layersReady) {
          try { this._addSourcesAndLayers(); } catch (err) { this._fallbackTrucks = true; }
        }
        return;
      }
      if (this._layersReady) {
        // setStyle menghapus sumber/layer kustom; siap pasang ulang.
        if (!this.map.getSource || !this.map.getSource('nodes')) {
          this._layersReady = false;
          this._truckObjects = {};
        } else return;
      }
      try { this._addSourcesAndLayers(); } catch (err) { /* style belum siap */ }
    };
    this.map.on('load', onStyle);
    this.map.on('styledata', onStyle);
    this.map.on('data', (ev) => {
      if (!this._layersReady && ev && ev.sourceId === undefined && this.map.isStyleLoaded && this.map.isStyleLoaded()) {
        onStyle();
      }
    });

    this.map.on('click', 'node-extrusion', (ev) => {
      const f = ev && ev.features && ev.features[0];
      if (!f) return;
      const props = f.properties || {};
      let idle = 0;
      for (const k in this.markers) {
        const m = this.markers[k];
        if (m && m.data && m.data.status === 'IDLE' && String(m.data.node_id) === String(props.id)) idle++;
      }
      new maplibregl.Popup()
        .setLngLat(ev.lngLat)
        .setHTML(`<div style="font-family:sans-serif;font-size:12px"><strong>${esc(props.nama)}</strong><br>Tipe: ${esc(props.tipe)}<br>Armada IDLE: ${idle}</div>`)
        .addTo(this.map);
    });
    this.map.on('mouseenter', 'node-extrusion', () => { this.map.getCanvas().style.cursor = 'pointer'; });
    this.map.on('mouseleave', 'node-extrusion', () => { this.map.getCanvas().style.cursor = ''; });
  }

  _addSourcesAndLayers() {
    if (!this.map || this._layersReady) return;
    const { nodes, labels } = this._nodeFeatures();
    const edges = this._edgeFeatureCollection();
    this.map.addSource('nodes', { type: 'geojson', data: nodes });
    this.map.addSource('edges', { type: 'geojson', data: edges });
    this.map.addSource('routes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    this.map.addSource('labels', { type: 'geojson', data: labels });
    this.map.addSource('fleets', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });

    this.map.addLayer({
      id: 'edge-line',
      type: 'line',
      source: 'edges',
      paint: { 'line-color': '#cbd5e1', 'line-width': 1.5 },
    });
    this.map.addLayer({
      id: 'node-extrusion',
      type: 'fill-extrusion',
      source: 'nodes',
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-opacity': 0.85,
      },
    });
    this.map.addLayer({
      id: 'route-line',
      type: 'line',
      source: 'routes',
      paint: { 'line-color': '#f59e0b', 'line-width': 3, 'line-dasharray': [6, 4] },
    });
    // Fallback armada (brief 3): jika THREE/GLTFLoader/GLB gagal, armada tetap
    // terlihat sebagai circle + symbol (bukan flag mati).
    this.map.addLayer({
      id: 'fleet-dot',
      type: 'circle',
      source: 'fleets',
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': 8,
        'circle-color': ['get', 'color'],
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
      },
    });
    try {
      this.map.addLayer({
        id: 'fleet-label',
        type: 'symbol',
        source: 'fleets',
        layout: {
          visibility: 'none',
          'text-field': ['get', 'plate'],
          'text-size': 11,
          'text-offset': [0, 1.2],
          'text-anchor': 'top',
          'text-optional': true,
        },
        paint: { 'text-color': '#0f172a', 'text-halo-color': '#ffffff', 'text-halo-width': 1 },
      });
    } catch (err) {
      // Style tanpa glyph: circle tetap tampil.
    }
    try {
      this.map.addLayer({
        id: 'node-label',
        type: 'symbol',
        source: 'labels',
        layout: {
          'text-field': ['get', 'nama'],
          'text-size': 12,
          'text-offset': [0, 1.4],
          'text-anchor': 'top',
          'text-optional': true,
        },
      });
    } catch (err) {
      // Style tanpa glyph: label non-fatal.
    }

    // Layer ini adalah custom layer. MapLibre tidak menjamin `this` di
    // onAdd/render/onRemove, jadi semua handler harus berupa arrow function.
    const owner = this;
    this.truckLayer = {
      id: 'fleet-3d',
      type: 'custom',
      renderingMode: '3d',
      onAdd: (map, gl) => truckLayerAdd(owner, map, gl),
      render: (gl, matrix) => truckLayerRender(owner, gl, matrix),
      onRemove: () => truckLayerRemove(owner),
    };
    this.map.addLayer(this.truckLayer);
    this._layersReady = true;
    this._syncTrucks();
    if (this._fallbackTrucks) this._setFleetFallback(true);
  }

  _fleetFeatureCollection() {
    const features = [];
    for (const key in this.markers) {
      const m = this.markers[key];
      if (!m) continue;
      const lng = Number(m.lng);
      const lat = Number(m.lat);
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
      const status = (m.data && m.data.status) || 'IDLE';
      features.push({
        type: 'Feature',
        properties: {
          id: key,
          status,
          color: TRUCK_COLORS[status] || TRUCK_COLORS.IDLE,
          plate: (m.data && (m.data.plat_nomor || m.data.nama)) || '',
        },
        geometry: { type: 'Point', coordinates: [lng, lat] },
      });
    }
    return { type: 'FeatureCollection', features };
  }

  _setFleetFallback(on) {
    this._fallbackTrucks = !!on;
    if (!this.map || !this._layersReady) return;
    const visibility = on ? 'visible' : 'none';
    for (const id of ['fleet-dot', 'fleet-label']) {
      try {
        if (this.map.getLayer && this.map.getLayer(id)) {
          this.map.setLayoutProperty(id, 'visibility', visibility);
        }
      } catch (err) { /* style tanpa layer */ }
    }
    this._syncFleets();
  }

  _syncFleets() {
    if (!this.map || !this._layersReady) return;
    setSourceData(this.map, 'fleets', this._fleetFeatureCollection());
  }

  _syncTrucks() {
    // Fallback (THREE/GLTFLoader/GLB gagal) tidak butuh scene; tetap sinkron.
    if (this._fallbackTrucks) this._syncFleets();
    if (!this.truckLayer || !this.truckLayer.scene) return;
    const scene = this.truckLayer.scene;
    const wanted = new Set();
    for (const key in this.markers) {
      const m = this.markers[key];
      if (!m) continue;
      wanted.add(key);
      let obj = this._truckObjects && this._truckObjects[key];
      if (!obj && this.truckLayer.template) {
        obj = this.truckLayer.template.clone(true);
        // glTF y-up -> sumbu z peta; rotasi heading dilakukan setelahnya.
        obj.rotation.order = 'ZYX';
        obj.rotation.x = Math.PI / 2;
        applyTruckColor(obj, m.data && m.data.status);
        scene.add(obj);
        this._truckObjects = this._truckObjects || {};
        this._truckObjects[key] = obj;
      }
      if (obj) {
        applyTruckColorIfNeeded(obj, m.data && m.data.status);
        this._placeTruck(obj, m);
      }
    }
    if (this._truckObjects) {
      for (const key in this._truckObjects) {
        if (!wanted.has(key)) {
          scene.remove(this._truckObjects[key]);
          delete this._truckObjects[key];
        }
      }
    }
  }

  _placeTruck(obj, m) {
    if (!this.map || !this.map.transform || typeof maplibregl === 'undefined') return;
    const lng = Number(m.lng);
    const lat = Number(m.lat);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return;
    const mc = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], 0);
    const scale = mc.meterInMercatorCoordinateUnits();
    const truckScale = (this.truckLayer && this.truckLayer.truckScale) || (TRUCK_LENGTH_M / 2.95);
    obj.position.set(mc.x, mc.y, mc.z);
    obj.scale.set(truckScale * scale, truckScale * scale, truckScale * scale);
    obj.rotation.x = Math.PI / 2;
    obj.rotation.z = -(Number(m.bearing) || 0) * Math.PI / 180;
    obj.visible = true;
  }

  _currentLatLng(m, now) {
    const pos = interpolatePosition(m, now, ANIM_DURATION_MS);
    return { lng: pos.x, lat: pos.y };
  }

  _tick() {
    if (!this.map || !this._layersReady) { this._anim = null; return; }
    const now = getNow();
    let moving = false;
    for (const key in this.markers) {
      const m = this.markers[key];
      if (m.startX !== m.targetX || m.startY !== m.targetY) moving = true;
      const pos = this._currentLatLng(m, now);
      m.lng = pos.lng;
      m.lat = pos.lat;
      if (!m._done) m.bearing = bearingBetween({ lng: m.startX, lat: m.startY }, { lng: m.targetX, lat: m.targetY }) ?? m.bearing ?? 0;
      const obj = this._truckObjects && this._truckObjects[key];
      if (obj) this._placeTruck(obj, m);
    }
    this._syncTrucks();
    this._updateRoutes();
    if (moving) {
      this._needsRepaint = true;
      this.map.triggerRepaint();
      this._anim = requestAnimationFrame(() => this._tick());
    } else {
      this._anim = null;
    }
  }

  _updateRoutes() {
    if (!this.map || !this._layersReady) return;
    const features = [];
    for (const key in this.markers) {
      const m = this.markers[key];
      if (!m.data || m.data.status !== 'BERTUGAS') continue;
      const f = buildActiveRouteGeoJSON(m.data, m.lng, m.lat, this.nodes);
      if (f) features.push(f);
    }
    setSourceData(this.map, 'routes', { type: 'FeatureCollection', features });
  }

  render(fleets) {
    if (!this.map || !this._layersReady) return;
    const list = Array.isArray(fleets) ? fleets : [];
    if (!list.length) { this.clear(); return; }

    const seen = {};
    const items = [];
    for (const f of list) {
      if (!f || f.id == null) continue;
      const key = String(f.id);
      if (seen[key]) continue;
      seen[key] = true;
      const node = this.nodes[f.node_id] || {};
      const lat = Number.isFinite(Number(f.lat)) ? Number(f.lat) : Number(node.lat);
      const lng = Number.isFinite(Number(f.lng)) ? Number(f.lng) : Number(node.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      items.push({ key, f, lat, lng });
    }

    const offsets = clusterOffsetLatLng(items);
    const now = getNow();
    for (const it of items) {
      const { key, f } = it;
      const off = offsets[key] || { dLat: 0, dLng: 0 };
      const px = it.lng + off.dLng;
      const py = it.lat + off.dLat;
      let m = this.markers[key];
      if (!m) {
        m = {
          curX: px,
          curY: py,
          startX: px,
          startY: py,
          targetX: px,
          targetY: py,
          startTime: now,
          lng: px,
          lat: py,
          bearing: 0,
          data: f,
        };
        this.markers[key] = m;
      } else if (m.targetX !== px || m.targetY !== py) {
        m.startX = m.curX;
        m.startY = m.curY;
        m.targetX = px;
        m.targetY = py;
        m.startTime = now;
      }
      m.data = f;
    }
    for (const id in this.markers) {
      if (!seen[id]) {
        if (this._truckObjects && this._truckObjects[id]) {
          if (this.truckLayer && this.truckLayer.scene) this.truckLayer.scene.remove(this._truckObjects[id]);
          delete this._truckObjects[id];
        }
        delete this.markers[id];
      }
    }
    this._updateRoutes();
    this._syncTrucks();
    if (this._fallbackTrucks) this._syncFleets();
    this._needsRepaint = true;
    this.map.triggerRepaint();
    if (!this._anim) this._anim = requestAnimationFrame(() => this._tick());
  }

  clear() {
    if (this._anim) cancelAnimationFrame(this._anim);
    this._anim = null;
    this.markers = {};
    const oldTrucks = this._truckObjects || {};
    this._truckObjects = {};
    if (this.truckLayer && this.truckLayer.scene) {
      const scene = this.truckLayer.scene;
      for (const key in oldTrucks) scene.remove(oldTrucks[key]);
    }
    if (this.map) setSourceData(this.map, 'routes', { type: 'FeatureCollection', features: [] });
    if (this.map) setSourceData(this.map, 'fleets', { type: 'FeatureCollection', features: [] });
    if (this.map) this.map.triggerRepaint();
  }

  toggleMode() {
    this.mode3d = !this.mode3d;
    if (this.map) {
      this.map.easeTo({
        pitch: this.mode3d ? 55 : 0,
        bearing: this.mode3d ? -20 : 0,
        duration: 800,
      });
    }
    return this.mode3d;
  }

  destroy() {
    this.clear();
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
    this.truckLayer = null;
  }
}

/**
 * Facade: SVG lama untuk elemen <svg> (test lama), MapLibre untuk <div>.
 */
export class GraphMap {
  constructor(el, opts = {}) {
    const tag = el && el.tagName ? String(el.tagName).toLowerCase() : '';
    if (tag === 'svg') return new SvgGraphMap(el, opts);
    return new LibreGraphMap(el, opts);
  }
}

/** Polling sederhana: panggil fn segera lalu tiap ms (default 3 detik). */
export function startPolling(fn, ms = 3000) {
  fn();
  return setInterval(fn, ms);
}

export default GraphMap;
