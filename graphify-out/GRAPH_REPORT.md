# Graph Report - ReVolt  (2026-12-08)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1179 nodes · 2138 edges · 65 communities (40 shown, 25 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 150 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8d6e17e2`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64

## God Nodes (most connected - your core abstractions)
1. `Memory` - 50 edges
2. `Memory` - 49 edges
3. `better-sqlite3` - 27 edges
4. `SinglyLinkedList` - 24 edges
5. `Graph` - 23 edges
6. `DoublyLinkedList` - 23 edges
7. `Queue` - 23 edges
8. `Queue` - 22 edges
9. `DoublyLinkedList` - 22 edges
10. `SinglyLinkedList` - 22 edges

## Surprising Connections (you probably didn't know these)
- `login()` --calls--> `api()`  [EXTRACTED]
  public/js/auth.js → public/js/api.js
- `logout()` --calls--> `api()`  [EXTRACTED]
  public/js/auth.js → public/js/api.js
- `buildMobileDrawer()` --calls--> `currentRole()`  [EXTRACTED]
  public/js/nav.js → public/js/auth.js
- `renderNav()` --calls--> `currentRole()`  [EXTRACTED]
  public/js/nav.js → public/js/auth.js
- `buildMobileDrawer()` --calls--> `currentUser()`  [EXTRACTED]
  public/js/nav.js → public/js/auth.js

## Import Cycles
- None detected.

## Communities (65 total, 25 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.05
Nodes (18): CO2_PER_ITEM_KG, CO2_PER_KG_LOGAM, ImpactService, LabService, Queue, QueueNode, adaB3(), adaB3Leluhur() (+10 more)

### Community 1 - "Community 1"
Cohesion: 0.06
Nodes (20): ANIM_DURATION_MS, buildActiveRoutePoints(), clamp(), computeClusterOffsets(), computeEdgeLabelPos(), esc(), fetchGraph(), getNow() (+12 more)

### Community 2 - "Community 2"
Cohesion: 0.07
Nodes (4): Graph, GraphNode, MinHeap, _NodeRegistry

### Community 3 - "Community 3"
Cohesion: 0.09
Nodes (6): LabService, Queue, QueueNode, Stack, StackNode, Tree

### Community 4 - "Community 4"
Cohesion: 0.06
Nodes (36): adm, auth, call(), callAdm(), callPet(), cookie, db, fleet (+28 more)

### Community 5 - "Community 5"
Cohesion: 0.13
Nodes (29): api(), del(), extractError(), get(), isLoginPage(), post(), put(), safeJson() (+21 more)

### Community 6 - "Community 6"
Cohesion: 0.13
Nodes (29): api(), del(), extractError(), get(), isLoginPage(), post(), put(), safeJson() (+21 more)

### Community 7 - "Community 7"
Cohesion: 0.09
Nodes (4): moveFleetsOneStep(), PickupsService, _isB3(), ServiceService

### Community 8 - "Community 8"
Cohesion: 0.11
Nodes (22): db, hashPassword(), insertIfNotExists(), main(), schemaPath, schemaSql, seedCategories(), seedEdges() (+14 more)

### Community 11 - "Community 11"
Cohesion: 0.07
Nodes (18): app, db, __dirname, donationService, impactService, itemsService, LAB_HANDLERS, labService (+10 more)

### Community 12 - "Community 12"
Cohesion: 0.08
Nodes (9): _isB3(), ServiceService, db, item, item2, item3, memory, MockStack (+1 more)

### Community 14 - "Community 14"
Cohesion: 0.14
Nodes (4): DB_PATH, __dirname, testKategoriIds, testUsers

### Community 15 - "Community 15"
Cohesion: 0.10
Nodes (22): allowScripts, better-sqlite3@11.10.0, dependencies, better-sqlite3@^13.2.0, cookie-parser@^1.4.7, express@^4.21.2, jsonwebtoken@^9.0.2, multer@^1.4.5-lts.1 (+14 more)

### Community 16 - "Community 16"
Cohesion: 0.08
Nodes (16): app, db, __dirname, donationService, impactService, itemsService, LAB_HANDLERS, labService (+8 more)

### Community 17 - "Community 17"
Cohesion: 0.19
Nodes (11): CO2_PER_ITEM_KG, CO2_PER_KG_LOGAM, ImpactService, adaB3(), adaB3Leluhur(), cariKategori(), getAllDescendantIds(), getPathToNode() (+3 more)

### Community 26 - "Community 26"
Cohesion: 0.25
Nodes (16): db, hashPassword(), insertIfNotExists(), main(), schemaPath, schemaSql, seedCategories(), seedEdges() (+8 more)

### Community 29 - "Community 29"
Cohesion: 0.15
Nodes (9): better-sqlite3, db, memory, server, server2, DB_PATH, __dirname, testKategoriIds (+1 more)

### Community 30 - "Community 30"
Cohesion: 0.15
Nodes (5): DB_PATH, __dirname, DB_PATH, __dirname, runSeed()

### Community 31 - "Community 31"
Cohesion: 0.17
Nodes (9): db, db2, fleets, fleets2, admin, db, server, token (+1 more)

### Community 32 - "Community 32"
Cohesion: 0.23
Nodes (5): uuid, DB_PATH, __dirname, testKategoriIds, testUsers

### Community 33 - "Community 33"
Cohesion: 0.17
Nodes (6): DB_PATH, __dirname, testKategoriB3, testKategoriIds, testUsers, UPLOAD_DIR

### Community 35 - "Community 35"
Cohesion: 0.18
Nodes (10): db, DB_PATH, __dirname, itemsService, memory, pickupId, pickupRow, pickupsService (+2 more)

### Community 36 - "Community 36"
Cohesion: 0.18
Nodes (8): db, DB_PATH, __dirname, pickupRow, server, testFile, testUsers, userRows

### Community 39 - "Community 39"
Cohesion: 0.18
Nodes (10): admin, adminToken, db, fakeFile, formData, pengguna, penggunaToken, pickupRow (+2 more)

### Community 40 - "Community 40"
Cohesion: 0.20
Nodes (7): db, DB_PATH, __dirname, server, testFile, testUsers, userRows

### Community 41 - "Community 41"
Cohesion: 0.20
Nodes (4): __dirname, projectRoot, testDbPath, testUsers

### Community 42 - "Community 42"
Cohesion: 0.20
Nodes (5): jsonwebtoken, token1, token2, DB_PATH, __dirname

### Community 43 - "Community 43"
Cohesion: 0.20
Nodes (9): admin, adminToken, db, formData, pengguna, penggunaToken, server, server2 (+1 more)

### Community 44 - "Community 44"
Cohesion: 0.20
Nodes (4): __dirname, projectRoot, testDbPath, testUsers

### Community 49 - "Community 49"
Cohesion: 0.22
Nodes (8): admin, adminToken, db, formData, pengguna, penggunaToken, server, users

### Community 50 - "Community 50"
Cohesion: 0.22
Nodes (8): admin, adminToken, db, pengguna, penggunaToken, pickupRow, server, users

### Community 51 - "Community 51"
Cohesion: 0.22
Nodes (8): admin, adminToken, db, formData, pengguna, penggunaToken, server, users

### Community 52 - "Community 52"
Cohesion: 0.22
Nodes (8): admin, adminToken, db, formData, pengguna, penggunaToken, server, users

### Community 53 - "Community 53"
Cohesion: 0.25
Nodes (7): admin, db, fleets, pickupRow, server, token, users

### Community 54 - "Community 54"
Cohesion: 0.25
Nodes (7): admin, db, memory2, queueBefore, server, token, users

### Community 55 - "Community 55"
Cohesion: 0.25
Nodes (7): admin, db, fleets, pickupRow, server, token, users

### Community 56 - "Community 56"
Cohesion: 0.25
Nodes (4): files, FORBIDDEN, minHeapFiles, STRUCTURES_DIR

### Community 57 - "Community 57"
Cohesion: 0.29
Nodes (5): admin, db, server, token, users

### Community 58 - "Community 58"
Cohesion: 0.33
Nodes (4): __dirname, login(), request(), TEST_DB

### Community 62 - "Community 62"
Cohesion: 0.40
Nodes (4): DB_PATH, __dirname, reqForm(), uploadItem()

## Knowledge Gaps
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `better-sqlite3` connect `Community 29` to `Community 0`, `Community 4`, `Community 8`, `Community 11`, `Community 12`, `Community 14`, `Community 15`, `Community 16`, `Community 26`, `Community 30`, `Community 32`, `Community 33`, `Community 35`, `Community 36`, `Community 40`, `Community 41`, `Community 42`, `Community 44`, `Community 58`, `Community 62`?**
  _High betweenness centrality (0.328) - this node is a cross-community bridge._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.05364314400458979 - nodes in this community are weakly interconnected._
- **Why does `Memory` connect `Community 10` to `Community 34`, `Community 3`, `Community 11`, `Community 13`, `Community 14`, `Community 25`, `Community 29`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.05878084179970972 - nodes in this community are weakly interconnected._
- **Why does `Memory` connect `Community 9` to `Community 0`, `Community 2`, `Community 45`, `Community 16`, `Community 27`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.06561085972850679 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.08897959183673469 - nodes in this community are weakly interconnected._