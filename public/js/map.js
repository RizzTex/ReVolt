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

export class GraphMap {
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

/** Polling sederhana: panggil fn segera lalu tiap ms (default 3 detik). */
export function startPolling(fn, ms = 3000) {
  fn();
  return setInterval(fn, ms);
}

export default GraphMap;
