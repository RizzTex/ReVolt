# QA Feedback - Tahap 4

## Status: **REJECTED** ❌

Tahap 4 tidak memenuhi Definition of Done. `npm test` menunjukkan 10 test gagal.

## Test Results Summary
```
✔ pass  16
✖ fail  10
```
(Tahap 4 total 26 test, 10 gagal)

## Failed Tests (10)

| # | Test | Failure Reason |
|---|------|----------------|
| 1 | 2.3 Skenario 3: F3 BERTUGAS, F1 ditugaskan | Pickup stays `MENUNGGU`, expected `DITUGASKAN` |
| 2 | 2.4 Skenario 4: Tie-break idle_sejak | Pickup stays `MENUNGGU`, expected `DITUGASKAN` |
| 3 | 2.5 Skenario 5: All fleets BERTUGAS | Pickup becomes `DITUGASKAN`, expected `MENUNGGU` in queue |
| 4 | 3.1 Route stops as Singly Linked List | `memory.fleetRouteStops.get(1)` empty after assign |
| 5 | 4.1 startFleetMovement & moveFleetsOneStep | Pickup status `TIBA_DI_POSKO`, expected `SELESAI` |
| 6 | 7.1 GET /api/admin/pickups with filter | Filter `?status=MENUNGGU` not implemented |
| 7 | 8.1 Pickup status flow MENUNGGU→SELESAI | Final status `TIBA_DI_POSKO`, not `SELESAI` |
| 8 | 11.1 Restart server → Queue/Route stops restored | Queue & route stops not reloaded from DB |
| 9 | 12.1-12.4 Role checks | `ECONNREFUSED` - server closed in test 11.1, not restarted |

## Root Cause Analysis

### 1. Test Isolation (Critical - affects tests 2.3, 2.4, 2.5)
- **File**: `test/tahap4.test.js`
- **Problem**: No `beforeEach` cleanup. In-memory queue accumulates pickups from all previous tests. `autoAssign()` processes ALL queued pickups, not just the newly created one.
- **Evidence**: Test output shows `SELECT * FROM pickups WHERE id = 14.0` (old pickup from Skenario 2) being queried during Skenario 3's auto-assign.
- **Fix**: Add `beforeEach` to reset fleets to seed state AND clear `memory.queues.pickup` before each test.

### 2. Missing `SELESAI` Status Transition (Critical - affects tests 4.1, 8.1)
- **File**: `src/services/pickups.js` lines 148-161, 369-377
- **Problem**: Fleet movement sets pickup to `TIBA_DI_POSKO` when fleet reaches posko, but never transitions to `SELESAI`. Test expects `SELESAI` per PRD status table.
- **Code**: Line 156 sets `TIBA_DI_POSKO`; no subsequent transition to `SELESAI`.

### 3. Route Stops Not Synced to Memory (Critical - affects test 3.1)
- **File**: `src/services/pickups.js` lines 328-334
- **Problem**: `assignFleet()` rebuilds route stops in memory via `memory.getRouteStops(fleetId)`, but `memory.getRouteStops()` returns a NEW `SinglyLinkedList` each time (line 333 in memory.js: `return this.routeStops.get(fleetId) || new SinglyLinkedList()`). The cleared list is a temporary object, not stored back.
- **Fix**: After clearing and populating, store back to `this.routeStops.set(fleetId, stops)`.

### 4. Admin Pickups Filter Not Implemented (test 7.1)
- **File**: `src/server.js` line 304-306, `src/services/pickups.js` line 426-435
- **Problem**: `GET /api/admin/pickups?status=MENUNGGU` ignores query parameter. `getAllPickups()` has no filter logic.
- **Fix**: Add optional `status` filter to `getAllPickups()` and pass `req.query.status` from route.

### 5. Restart Sync Incomplete (test 11.1)
- **File**: `src/memory.js` `_loadRouteStops()` and `_loadPickups()`
- **Problem**: 
  - `_loadPickups()` only loads pickups with status `MENUNGGU` (correct for queue)
  - `_loadRouteStops()` loads route stops but `updateFleetStatus()` is never called after restart to rebuild in-memory lists
  - Fleet `current_route_node` column doesn't exist in schema (referenced line 348 in memory.js)
- **Fix**: Ensure `loadAll()` rebuilds all structures correctly; add `current_route_node` to fleets table if needed.

### 6. Server Lifecycle in Tests (tests 12.1-12.4)
- **File**: `test/tahap4.test.js` line 828 (`server.close()`) and line 851 (restart attempt)
- **Problem**: Test 11.1 closes server to simulate restart, but the restart at line 851 uses `app.listen(3002)` where `app` is not in scope (imported as `serverMemory`/`pickupsService`, not the Express app).
- **Fix**: Import the Express app properly, or don't close server in test - use a separate test DB for restart test.

## Required Fixes (Priority Order)

1. **Add `beforeEach` cleanup** in test file - reset fleet statuses, clear in-memory queue
2. **Add `SELESAI` transition** in `moveFleetsOneStep()` after `TIBA_DI_POSKO`
3. **Fix route stops memory sync** in `assignFleet()` - store list back to Map
4. **Implement status filter** in `getAllPickups()` and admin route
5. **Fix restart test** - don't close main test server, use separate test or proper app reference
6. **Verify schema** has `current_route_node` for fleets (referenced in memory.js)

## Compliance with SPEC

| SPEC Requirement | Status |
|------------------|--------|
| 5 skenario Dijkstra (SPEC 11) | ❌ 3/5 fail |
| Armada bergerak tiap 3 detik | ❌ Movement works but status wrong |
| Pengguna hanya lihat armadanya | ✅ Pass (test 5.1) |
| Queue, Stack, Linked List persist | ❌ Restart sync fails |
| Role check di server | ❌ Tests 12.x fail due to server closed |

## Files to Modify

1. `test/tahap4.test.js` - Add `beforeEach` for test isolation
2. `src/services/pickups.js` - Add `SELESAI` transition, fix route stops memory sync
3. `src/memory.js` - Fix `getRouteStops` usage, ensure restart loads correctly
4. `src/server.js` - Add filter to admin pickups endpoint
5. `db/schema.sql` - Add `current_route_node` column if needed

## Next Steps

Senior Coder harus memperbaiki 6 root cause di atas. Setelah fix, jalankan `npm test` dan pastikan semua 26 test Tahap 4 lolos sebelum mengirim ulang ke QA.