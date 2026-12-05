# QA_FEEDBACK.md — Sub-tahap 10.S (Adversarial QA)

**Tanggal**: 2026-12-05
**Agent**: luna (QA / Security Auditor)
**Branch**: tahap-10s

## STATUS: PASS

---

## 1. Evidence Run (raw)

### 1.1 Banned patterns grep
```
$ grep -rn "new Map\|new Set\|\.shift(\|\.splice(" src/structures/ src/utils/ src/services/pickups.js
EXIT:1
```
No `new Map`, `new Set`, `.shift(`, `.splice(` (also checked `.unshift(`) in restricted paths.

### 1.2 Git diff --stat
```
 .hermes/workspace/TASKS.md  |  72 +++-----
 src/services/impact.js      |   2 +-
 src/services/pickups.js     |   8 +-
 src/structures/graph.js     | 434 +++++++++++++++++++++++++++++---------------
 src/structures/recursion.js |  16 +-
 src/structures/tree.js      | 222 ++++++++++++++--------
 src/utils/graph.js          | 143 ---------------
 test/graph.test.js          |  14 +-
 8 files changed, 494 insertions(+), 417 deletions(-)
```
Untracked: `SPEC/spec_tahap10_ui.md`, `test/policy-structures.test.js`, `test/tree-graph-edge.test.js`.

### 1.3 npm test tail
```
✔ insert root saat sudah ada root menggantikan root lama (0.235496ms)
  ✔ Error handling (1.257921ms)
  ▶ clear
    ✔ clear mengosongkan tree (0.152175ms)
  ✔ clear (0.24172ms)
✔ Tree (n-ary) (14.537415ms)
ℹ tests 440
ℹ suites 79
ℹ pass 440
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 28641.156674
```
Target **440 pass / 0 fail / 0 cancelled** achieved.

### 1.4 test/graph.test.js diff (only accessor migration)
```diff
-      assert.equal(a.edges.get('B'), 5.5);
+      assert.equal(a.getEdgeDistance('B'), 5.5);
...
-      assert.equal(g.getNode('A').edges.has('B'), false);
+      assert.equal(g.getNode('A').hasEdge('B'), false);
...
-      assert.equal(g.getNode('B').edges.get('C'), 3);
+      assert.equal(g.getNode('B').getEdgeDistance('C'), 3);
```
All 14 changed lines strictly `edges.get/has` → `getEdgeDistance/hasEdge`. No assertion weakened.

### 1.5 Runtime shortestPath / pathTo verification
```js
connected A->D: {"distance":9,"path":["A","B","C","D"]}
start==end A: {"distance":0,"path":["A"]}
disconnected A->Z: null
getAllNodeIds: ["A","B","C","D","Z"]
dist.get(D): 9 dist.D: 9
Graph.pathTo(prev,D,A): ["A","B","C","D"]
graph.pathTo(prev,D): ["A","B","C","D"]
shortestPath C->D: {"distance":1,"path":["C","D"]}
```

### 1.6 MinHeap identity check
Extracted `class MinHeap` block from `HEAD:src/structures/graph.js` and working tree, stripped comments, normalized whitespace:
```
current MinHeap normalized len: 1421
HEAD    MinHeap normalized len: 1421
IDENTICAL(normalized): true
```
Only the required exemption comment was added; body unchanged.

### 1.7 Other checks
- `node --check` on tree.js, graph.js, recursion.js, pickups.js → `SYNTAX OK`
- `git diff --check` → `DIFF CHECK OK`
- repo-wide grep: no `utils/graph` imports/refs remain
- no `.nodes` / `.edges` / `_nodeMap` internal accesses in src/ or test/
- `SPEC/spec_tahap10_ui.md` still untracked; `impact.js` and `TASKS.md` changes preserved

---

## 2. Design Rule Compliance (User Rules 1–6)

| Rule | Requirement | Verified |
|------|-------------|----------|
| 1 | Tree: linked-list children, DFS Stack / BFS Queue, parent pointer + size, `node.children` getter read-only array | ✅ `tree.js:12-87`, `98-321` |
| 2 | Graph: custom registry + adjacency linked list, run-id state on node objects, BFS uses Queue, `shortestPath` returns `{distance,path}` | ✅ `graph.js:222-536` |
| 3 | MinHeap only internal array; comment present; body identical to HEAD | ✅ proof 1.6 |
| 4 | `src/utils/graph.js` deleted; pickups uses `graph.shortestPath`; existing Dijkstra scenarios unchanged | ✅ |
| 5 | `recursion.js` no default `new Set`; `adaB3` accepts Set/Array/null | ✅ `recursion.js:132-147` |
| 6 | Old internal accesses removed/updated in src/ and test/ | ✅ grep clean |

API completeness also verified:
- Tree: insert, delete, search, dfs, bfs, depth, toArray, getAllIds, size, getSubtree, getPathTo, clear, isEmpty ✅
- Graph: addNode, addEdge, removeEdge, removeNode, getNode, getAllNodeIds, getNeighbors, hasNode, size, isEmpty, clear, dijkstra, bfs, pathTo, shortestPath ✅

---

## 3. Complexity Analysis (Honest Assessment)

| Operation | Actual | Note |
|-----------|--------|------|
| Tree insert | O(n) | duplicate check O(n) + parent find O(n) + addChild O(k) + size update O(depth) |
| Tree search | O(n) | DFS via custom Stack |
| Tree delete | O(n) | find O(n) + unlink O(k) + ancestor size update O(depth) |
| Tree size | O(1) | cached `_size` on each node |
| Graph lookup node (`getNode`/`hasNode`) | **O(V)** | `_NodeRegistry` is a singly linked list |
| Graph addEdge | O(V + deg) | 2 registry scans + 2 adjacency tail scans |
| Graph dijkstra | **O(V·E + (V+E) log V)** | Heap ops O((V+E)logV), but every `_nodes.get()` is O(V); up to O(E) heap operations → O(V·E) dominates |

⚠️ **Documentation mismatch**: `src/structures/graph.js:402` comment, `SPEC/SPEC.md`, and `LAPORAN_TAHAP9.md:58` state dijkstra is `O((V+E) log V)`. Actual asymptotic is worse because node lookup is linear. Functionally correct for app-sized graphs (V small), but the claim is not honest asymptotically.

---

## 4. Policy Test Effectiveness (`test/policy-structures.test.js`)

The test strips comments, removes the whole `class MinHeap` block, then regex-checks forbidden patterns.

### 4.1 Effective for explicitly listed patterns
`new Map()`, `new Set()`, `new WeakMap()`, `.shift(`, `.unshift(`, `.splice(`, `this.xxx = [...]` — all detected, no false positives in current code.

### 4.2 Gaps / looseness (non-blocking)

| Evasion | Caught? | Detail |
|---------|---------|--------|
| `node.children = []` | **✗** | regex only targets `this\.\w+\s*=\s*\[` |
| `this.x = new Array()` | **✗** | `new Array` not in FORBIDDEN |
| `this["x"] = []` | **✗** | bracket notation not matched |
| `new globalThis.Map()` | **✗** | regex requires literal `new Map(` |
| `new Map()` inside `class MinHeap` | **✗** | entire class stripped before checking; exemption is broader than "array only" |
| `//` appearing inside string/regex | **✗** | naive `//.*$` strip can hide code after a URL on same line |

Demonstrated mechanically:
```
node.children = []                 => caught by: NONE
this.heap = new Array()            => caught by: NONE
this["m"] = {} map-like            => caught by: NONE
new Map() inside MinHeap (stripped)=> caught by: NONE
new globalThis.Map()               => caught by: NONE
```

### 4.3 Verdict on test
Adequate for the literal patterns required by the task, but not a general proof. Current implementation independently grep-verified clean, so this is future-proofing, not a current violation.

---

## 5. Edge-Case Coverage (`test/tree-graph-edge.test.js`)

| Case | Covered |
|------|---------|
| Tree empty (getAllIds/toArray/getPathTo/getSubtree/search) | ✅ |
| Tree single node (path/subtree/size/delete root) | ✅ |
| Delete last child + delete subtree (sibling integrity) | ✅ |
| DFS pre-order / BFS level-order determinism | ✅ |
| Unbalanced depth | ✅ |
| Graph empty (getAllNodeIds/getNeighbors/hasNode/shortestPath) | ✅ |
| Graph single node, start==end | ✅ |
| Disconnected graph: shortestPath null, BFS component-only, dijkstra Infinity | ✅ |
| Weighted shortest vs direct edge | ✅ |
| removeNode last node → empty | ✅ |
| getNeighbors insertion order | ✅ |

---

## 6. Non-Blocking Findings (Recommendations)

1. **`graph.js:402` + SPEC/LAPORAN complexity claim** — dijkstra is not truly `O((V+E) log V)` due to O(V) registry lookup. Correct the docs or add an index if approved.
2. **`graph.js:485`** — instance `pathTo` throws when `_lastDijkstraStartId` is falsy (`0` or `""`). Node IDs are strings today; edge case only.
3. **`tree.js:303-320` `getSubtree`** — uses stack LIFO without reversing children, so result order is root then children in *reverse* insertion order; inconsistent with `dfs()`. No test asserts order.
4. **Policy test hardening** — add `node\.children\s*=` and bracket-notation checks; narrow MinHeap exemption to array-literal field only.
5. **`src/memory.js`** uses `new Map()` for service-level caches. Allowed by SPEC main (structure-layer ban only), but note it.
6. **Graph node mutation** — dijkstra writes enumerable `_dist/_prev/_visited/_dijkstraRun` onto node objects returned by `getNode`; serialization of a node would expose internal state.

---

## 7. Files Changed (Summary)

- `src/structures/tree.js` — linked-list children, custom Stack/Queue traversals, parent pointer, subtree size, full API
- `src/structures/graph.js` — custom `_NodeRegistry`, adjacency linked lists, run-id algorithm state, unchanged MinHeap, `shortestPath`
- `src/structures/recursion.js` — removed default `new Set`; `adaB3` accepts Set/Array/null
- `src/services/pickups.js` — `utils/graph.dijkstra` → `graph.shortestPath`
- `src/services/impact.js` — `childNode.name` → `childNode.data?.name` (preexisting, preserved)
- `src/utils/graph.js` — deleted
- `test/graph.test.js` — accessor migration only
- `test/policy-structures.test.js` — new policy test
- `test/tree-graph-edge.test.js` — new edge-case tests
- `.hermes/workspace/TASKS.md` — updated (preexisting, preserved)

---

## 8. Final Verdict

**SUB-TAHAP 10.S: PASS**

All DoD criteria met: `npm test` = **440 pass, 0 fail, 0 cancelled**; all six user design rules verified against actual code; no banned patterns; MinHeap body identical to HEAD; `utils/graph.js` fully removed; existing assertions intact; edge-case coverage added; no unrelated/frontend changes.

Findings in sections 3, 4, and 6 are non-blocking quality notes, not DoD failures.
