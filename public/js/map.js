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
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        edgeEls.push(`<text x="${mx}" y="${my}" font-size="9" fill="#94a3b8" text-anchor="middle" dy="-2">${esc(e.jarak)} km</text>`);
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
    const routeParts = [];

    for (const f of list) {
      if (!f || f.id == null) continue;
      // Kunci selalu string: id bisa datang sebagai number atau string antar respons.
      const key = String(f.id);
      if (seen[key]) continue; // id ganda dalam satu respons -> gambar sekali
      seen[key] = true;
      const px = Number.isFinite(f.x) ? f.x : (this.nodes[f.node_id]?.x ?? 0);
      const py = Number.isFinite(f.y) ? f.y : (this.nodes[f.node_id]?.y ?? 0);

      let m = this.markers[key];
      if (!m || !m.g || !m.g.parentNode) {
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('class', 'map-fleet');
        g.setAttribute('data-fleet', key);
        this._fleetGroup.appendChild(g);
        m = { g, curX: px, curY: py, targetX: px, targetY: py };
        this.markers[key] = m;
      }
      m.targetX = px;
      m.targetY = py;
      m.data = f;
      this._paintMarker(m, f);

      // Rute tugas aktif: posisi armada -> sisa titik singgah.
      if (f.status === 'BERTUGAS' && Array.isArray(f.route_stops) && f.route_stops.length) {
        const pts = [`${px},${py}`];
        for (const s of f.route_stops) {
          pts.push(`${s.x},${s.y}`);
        }
        routeParts.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="6 4" stroke-linecap="round" stroke-linejoin="round" opacity="0.9" />`);
      }
    }

    // Hapus penanda armada yang tak lagi dikirim.
    for (const id in this.markers) {
      if (!seen[id]) {
        this.markers[id].g.remove();
        delete this.markers[id];
      }
    }

    this._routeGroup.innerHTML = routeParts.join('');
    this._startAnim();
  }

  _paintMarker(m, f) {
    const st = STATUS_STYLE[f.status] || STATUS_STYLE.IDLE;
    const x = m.curX;
    const y = m.curY;
    const tujuan = f.pickup && (f.pickup.tujuan_nama || f.pickup.titik_node_id);
    const statusText = f.status === 'BERTUGAS' ? 'BERTUGAS' : 'IDLE';
    const sub = f.status === 'BERTUGAS' && tujuan ? '→ ' + tujuan : '';
    m.g.setAttribute('transform', `translate(${x},${y})`);
    m.g.innerHTML = `
      <circle r="15" fill="${st.ring}" opacity="0.7" />
      <circle r="11" fill="${st.fill}" stroke="#ffffff" stroke-width="2" />
      <text y="2" font-size="7" fill="#ffffff" text-anchor="middle" font-weight="700">${esc(f.nama || 'F')}</text>
      <text y="30" font-size="9.5" fill="${st.fill}" text-anchor="middle" font-weight="700">${esc(statusText)}</text>
      ${sub ? `<text y="42" font-size="9" fill="#475569" text-anchor="middle">${esc(sub)}</text>` : ''}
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
    const step = () => {
      let moving = false;
      for (const id in this.markers) {
        const m = this.markers[id];
        const dx = m.targetX - m.curX;
        const dy = m.targetY - m.curY;
        if (Math.abs(dx) > 0.4 || Math.abs(dy) > 0.4) {
          // easing visual antar node
          m.curX += dx * 0.16;
          m.curY += dy * 0.16;
          m.g.setAttribute('transform', `translate(${m.curX},${m.curY})`);
          moving = true;
        } else if (dx !== 0 || dy !== 0) {
          m.curX = m.targetX;
          m.curY = m.targetY;
          m.g.setAttribute('transform', `translate(${m.curX},${m.curY})`);
        }
      }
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
