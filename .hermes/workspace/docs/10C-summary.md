# Sub-tahap 10C — Peta Graph dan Pelacakan Armada

## 1. Endpoint nyata untuk graph/nodes/edges, posisi armada, pickup

### Graph data (untuk map.js)
- **Nodes**: `GET /api/public/nodes` → returns rumah nodes only: `id, nama, tipe, x, y`
  - DB query: `SELECT id, nama, tipe, region_id, x, y FROM nodes`
- **Edges**: No direct HTTP endpoint. Data dari DB: `SELECT from_id, to_id, jarak FROM edges`
  - Dimuat ke struktur `Graph` di `src/memory.js _loadGraph()` dan `src/structures/graph.js`
  - Memiliki metode: `shortestPath(from, to)`, `dijkstra(start)`, `getNode(id)`, `getNeighbors()`

### Posisi armada
- **Driver**: `GET /api/driver/armada` — role-filtered, return `{ fleet: {id, nama, plat, status, node_id}, current_position: {node_nama, x, y}, history: [...] }`
  - Diimplementasi via `pickupsService.getFleetPositions(driverId)` di `src/services/pickups.js:217`
  - Menggunakan `fleet_positions` table + `nodes` join untuk koordinat x,y
- **Admin**: `GET /api/admin/fleets` — semua armada: `{[{id, nama, plat, status, node_id, driver_id, idle_sejak}]}`
  - Diimplementasi via `pickupsService.getAllFleets()` di `src/services/pickups.js:244`
- **Pengguna**: Tidak ada endpoint khusus. Baru butuh filtering role-based agar hanya armada yang menjemput barang pengguna.

### Data pickup
- **GET /api/pickups/:id** — detail pickup beserta route_stops (all login)
  - Response mencakup `route_stops: [{urutan, node_nama}]` untuk rute visualisasi

## 2. Mekanisme pergerakan armada saat ini

- **Interval**: `setInterval(() => this.moveFleetsOneStep(), 3000)` setiap 3 detik
- **Diimplementasi di**: `src/services/pickups.js:55-64` (`startFleetMovement()`)
- **Dijalankan otomatis**: `src/server.js:578` — `pickupsService.startFleetMovement()` saat server start
- **Alur pergerakan** (`moveFleetsOneStep`):
  1. Ambil semua armada status `BERTUGAS`
  2. Ambil `route_stops` untuk setiap fleet dari DB
  3. Pindahkan ke node berikutnya (`UPDATE fleets SET node_id`)
  4. Log posisi ke `fleet_positions` table
  5. Hapus route_stop yang sudah dilewati
  6. Update status pickup berdasarkan milestone (DITUGASKAN → MENUJU_LOKASI → BARANG_DIAMBIL → MENUJU_POSKO → TIBA_DI_POSKO)
  7. Jika sampai posko (P1), reset fleet jadi `IDLE`
- **Posisi dihitung**: Via Dijkstra shortest path dari node armada ke titik pickup, lalu ke posko P1. Disimpan di `route_stops` saat `assignFleet`.

## 3. Cara membuat permintaan jemput dari UI yang sudah ada

- **Endpoint**: `POST /api/pengguna/pickups`
- **Dari server.js:282-301**: Validasi:
  - `item_id` wajib diisi
  - `titik_node_id` wajib diisi dan harus tipe `rumah`
  - Validasi kepemilikan barang melalui `itemsService.createPickupRequest()`
- **Alur UI**:
  1. User upload barang dengan `cara_serah: antar_jemput` dan `titik_node_id`
  2. Item dibuat dengan status `MENUNGGU_JEMPUT`
  3. Pickup dibuat dengan status `MENUNGGU`
  4. Antrean memory queue updated (posisi_antrean 1-indexed)
  5. Admin/tahapan assign fleet via `POST /api/admin/pickups/:id/assign`
  6. Armada bergerak otomatis setiap 3 detik ke pickup → posko

## 4. Kesenjangan minimum untuk tiga halaman

| Halaman | Kesenjangan | Solusi |
|---|---|---|
| **Lacak armada (Pengguna)** | Tidak ada endpoint yang filter armada hanya berdasarkan pickup pengguna | Butuh endpoint role-based atau filter di `GET /api/driver/armada`/`GET /api/admin/fleets` supaya pengguna hanya armada yang menjemput barang mereka |
| **Peta rute (Driver)** | Visualisasi route stops tidak langsung tersedia via API | `getFleetPositions()` sudah mengembalikan history dari `fleet_positions`, butuh UI layer yang menampilkan steps beserta nama node |
| **Armada & Peta (Admin)** | Cukup sudah: `GET /api/admin/fleets` + route_stops dari DB | Hanya butuh UI menggabungkan fleet positions + route lines di map |

## 5. Apakah perlu endpoint baru?

**Tidak perlu endpoint baru untuk polling tiap 3 detik** — mekanisme sudah ada di `startFleetMovement()` yang setiap 3 detik update `fleet_positions` table. Frontend cukup polling endpoint yang sudah ada:

- Driver: `GET /api/driver/armada` setiap 3 detik
- Admin: `GET /api/admin/fleets` setiap 3 detik

**Yang perlu (role-based filtering)**:
- Endpoint baru atau filter: `GET /api/user/fleets` → hanya armada yang punya pickup milik user yang status-nya BERTUGAS/MENUJU_LOKASI
- Atau filter di server saat query `fleet_positions` berdasarkan `pickups.pengguna_id`

**Untuk map.js (graph data)**:
- Graph nodes/edges sudah ada di DB, di-load ke `Memory.graph`
- Butuh `js/map.js` yang membaca `Memory.getGraph()` dan menampilkan SVG dengan:
  - Node markers di koordinat x,y
  - Edge lines dengan label jarak
  - Armada penanda yang bergerak sepanjang edge (interpolasi)
  - Rute tugas terhighlight

## 6. Data graph nyata untuk js/map.js

### Contoh node dari DB:
```sql
SELECT id, nama, tipe, x, y FROM nodes;
```
Contoh hasil:
```
P1 | Posko Revolt | posko | 100.5 | 200.3
R1 | Rumah Wiyung | rumah | 50.2 | 150.8
R2 | Rumah Jambangan | rumah | 80.1 | 180.2
M1 | Sekolah Mitra A | mitra | 120.0 | 90.0
S1 | Smelter Mitra | smelter | 200.0 | 300.5
```

### Contoh edge dari DB:
```sql
SELECT from_id, to_id, jarak FROM edges;
```
Contoh hasil:
```
P1 | R3 | 3.0
P1 | R2 | 4.5
P1 | R6 | 4.0
P1 | R5 | 6.0
R3 | R1 | 7.0
R3 | R4 | 3.5
R4 | R5 | 3.0
R2 | R6 | 3.5
R5 | M1 | 6.5
R5 | S1 | 5.0
M1 | S1 | 5.5
R6 | M2 | 9.0
R5 | M2 | 7.0
M2 | S1 | 4.0
```

### Contoh curl respons armada (driver):
```bash
curl -s http://localhost:3101/api/driver/armada -b "token=..."
```
```json
{
  "fleet": {"id": 1, "nama": "F1", "plat": "B 1111 AA", "status": "BERTUGAS", "node_id": "R1"},
  "current_position": {"node_id": "R1", "node_nama": "Rumah Wiyung", "x": 50.2, "y": 150.8},
  "history": [
    {"node_id": "R1", "node_nama": "Rumah Wiyung", "x": 50.2, "y": 150.8},
    {"node_id": "R2", "node_nama": "Rumah Jambangan", "x": 80.1, "y": 180.2}
  ]
}
```

### Contoh curl respons armada (admin):
```bash
curl -s http://localhost:3101/api/admin/fleets -b "token=..."
```
```json
{
  "fleets": [
    {"id": 1, "nama": "F1", "plat": "B 1111 AA", "status": "BERTUGAS", "node_id": "R1", "driver_id": 3, "idle_sejak": "2026-12-05 13:03:35"},
    {"id": 2, "nama": "F2", "plat": "B 2222 AA", "status": "IDLE", "node_id": "P1", "driver_id": null, "idle_sejak": null}
  ]
}
```

### Contoh curl respons pickup:
```bash
curl -s http://localhost:3101/api/pickups/1 -b "token=..."
```
```json
{
  "id": 1,
  "item_id": 1,
  "pengguna_id": 1,
  "titik_node_id": "R1",
  "fleet_id": 1,
  "status": "DITUGASKAN",
  "route_stops": [
    {"urutan": 1, "node_id": "R3", "node_nama": "Tegalsari"},
    {"urutan": 2, "node_id": "R1", "node_nama": "Rumah Wiyung"}
  ],
  "item_judul": "Laptop Lama"
}
```

## Catatan implementasi

- **Posisi 3-detik polling**: Sudah aktif via `src/server.js:578` - `pickupsService.startFleetMovement()`. Tidak perlu endpoint baru.
- **Graph data**: Sudah ada di DB (`nodes` dengan x,y; `edges` dengan jarak), di-load ke `Memory` saat server start.
- **Tiga halaman**:
  1. *Lacak armada pengguna*: Butuh filter role di backend atau endpoint baru `GET /me/fleets`
  2. *Peta rute driver*: Gunakan `getFleetPositions()` history + route_stops data
  3. *Armada & peta admin*: Sudah bisa dengan `GET /api/admin/fleets` + route_stops query
- **Tidak mengarang endpoint**: Semua endpoint di atas sudah ada di `src/server.js` dan `Docs/API.md`. Hanya butuh UI layer yang memanggil dan memvisualisasikan data yang sudah ada.