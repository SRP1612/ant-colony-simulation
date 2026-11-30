# v1.4 performance baseline (phase 1)

Measured on 2026-11-30, at commit "v1.4 step 4" plus the perf scripts. No code was changed to make these numbers.

- **Machine**: AMD Ryzen 9 7900X, Windows 11, Node 24.14, headless Chrome 158 at 390×844 @2x (canvas 780×1350).
- **Phone proxy**: the same Chrome with CPU throttling ×4 (`Emulation.setCPUThrottlingRate`). This is a stand-in, not a phone. Real mid-range phones may be slower still on canvas work.
- **Scripts** (in `tools/test`, not part of `run.js`):
  - `node perf_sim.js ../.. --json perf_sim.json` profiles sim phases in plain Node (V8 sampling profiler, self time per function, grouped by phase), and also times one field rebuild directly.
  - `node perf_render.js ../.. --json perf_render.json [--throttle 4] [--loop-only]` measures `render()` per view and camera, profiles the real frame loop for 4 s, and gets the page's own fps plus the sim rate it reaches at 16×.
- **Setup for every case**:
  - Seed 20261130, harvester, forest, map L (128 wide) or a test-only XL (256 wide, `MAPS.XL` added by the scripts).
  - The colony is grown to 300 / 1000 / 3000 ants by adding workers that copy the existing role mix.
  - About half of the added foragers and scouts start on the surface.
  - Then 1200 ticks of settling, then measurement.
  - At 1× speed, pheromones and water update every tick. At 4× they update every 2nd tick and at ≥8× every 3rd, with a larger step.
- **Caveat on profiles**: V8 inlines small functions into their callers. Self time of `tick`, `updS` and the test loop's own closure therefore includes some inlined callees. Phase totals are reliable; single-function numbers are approximate.

## 1. Simulation tick (Node, 1×; ms per tick)

| map | ants (on surface) | ms/tick | p95 | pheromone + water | ant updates | neighbour searches | fields/BFS (amortised) | creatures/predators/rival | other |
|---|---|---|---|---|---|---|---|---|---|
| L 128×230 | 304 (82) | **0.66** | 0.87 | 0.43 | 0.14 | 0.014 | 0.007 | 0.028 | 0.04 |
| L 128×230 | 1003 (296) | **1.05** | 1.31 | 0.50 | 0.40 | 0.023 | 0.006 | 0.030 | 0.10 |
| L 128×230 | 3002 (1163) | **2.19** | 2.53 | 0.49 | 1.35 | 0.048 | 0.003 | 0.024 | 0.28 |
| XL 256×461 | 303 (29) | **2.09** | 2.37 | 1.92 | 0.11 | 0.008 | 0.009 | 0.022 | 0.04 |
| XL 256×461 | 1004 (159) | **2.40** | 2.70 | 1.94 | 0.35 | 0.011 | 0.010 | 0.025 | 0.08 |
| XL 256×461 | 3004 (821) | **3.55** | 4.16 | 1.96 | 1.28 | 0.045 | 0.014 | 0.043 | 0.25 |

**Field rebuilds (BFS)**: 22–27 per 900 ticks (`dirty` plus the 0.35 s throttle). Each rebuild runs 10 BFS passes and takes 0.12–0.13 ms on L and 0.31–0.32 ms on XL. BFS only walks open cells (tunnels and chambers), so a rebuild is cheap and is not a hotspot today.

**Top functions at 3000 ants** (ms/tick):
- L: `updS` 0.43, `diffuse` 0.32, `tick` 0.30 (with the inlined underground brain), `tryAphid` 0.29, `pher` 0.13, `sense` 0.11, `moveS` 0.08.
- XL: `diffuse` 1.30, `updS` 0.51, `pher` 0.49 (`evap` inlined), `tick` 0.33, `tryAphid` 0.18, `waterStep` 0.17.

## 2. Rendering and the whole frame (headless Chrome)

In the page the map shape follows the screen: L is 128×222 and XL 256×443. `render()` once, as a median of 40 calls. "record" is the JS that issues the draw calls. "+GPU" adds a 1-pixel `getImageData` that forces the frame to actually raster.

| map | ants | view | fit: record / +GPU (ms) | zoom 4×: record / +GPU (ms) | ×4 throttle, fit: record / +GPU |
|---|---|---|---|---|---|
| L | 300 | S | 1.3 / 6.5 | 1.2 / 5.4 | 5.0 / 14.9 |
| L | 300 | U | 1.5 / 6.4 | 1.3 / 5.4 | 5.9 / 15.5 |
| L | 1000 | S | 2.1 / 8.1 | 1.8 / 6.4 | 7.8 / 18.9 |
| L | 1000 | U | 1.7 / 7.4 | 1.5 / 6.1 | 7.4 / 18.5 |
| L | 3000 | S | 3.3 / 13.5 | 2.7 / 8.2 | 14.6 / 36.1 |
| L | 3000 | U | 2.4 / 9.3 | 2.1 / 7.4 | 10.7 / 24.6 |
| XL | 300 | S | 2.7 / 9.1 | 2.3 / 6.6 | 11.1 / 23.5 |
| XL | 300 | U | 3.3 / 8.3 | 3.1 / 7.5 | 13.9 / 23.9 |
| XL | 1000 | S | 3.1 / 10.3 | 2.7 / 7.3 | 14.1 / 29.9 |
| XL | 1000 | U | 3.7 / 9.7 | 3.5 / 8.5 | 16.2 / 28.3 |
| XL | 3000 | S | 4.1 / 12.9 | 3.6 / 9.4 | 16.8 / 37.7 |
| XL | 3000 | U | 4.6 / 13.2 | 4.2 / 10.0 | 20.3 / 39.2 |


**Real frame loop** at 1× (page fps; frame p50 in ms):

| map | ants | unthrottled S / U | ×4 throttle S / U |
|---|---|---|---|
| L | 300 | 146 / 165 | 151 / 134 (6.1 ms) |
| L | 1000 | 165 / 165 | 78 / 87 (12 ms) |
| L | 3000 | 135–156 / 165 (two runs) | **28 / 39** (36 / 24 ms) |
| XL | 300 | 165 / 165 | 40 / 41 (24 ms) |
| XL | 1000 | 165 / 165 | 29 / 30 (36 / 30 ms) |
| XL | 3000 | 126 / 125 | **22 / 23** (42 ms) |

**Fastest speed (16×)**: sim rate achieved, with fps at the same time. The frame loop gives ticks 11 ms per frame, then renders.

| map | ants | unthrottled | ×4 throttle |
|---|---|---|---|
| L | 300 | 15.9× at 165 fps | 14.6× at 50 fps |
| L | 1000 | 16× at 164 fps | 4.8× at 38 fps |
| L | 3000 | **8.3× at 49 fps** | **1.4× at 21 fps** |
| XL | 300 | 15.9× at 97 fps | 3.3× at 32 fps |
| XL | 1000 | 15.2× at 53 fps | 2.6× at 26 fps |
| XL | 3000 | **8.3× at 45 fps** | **1.3× at 22 fps** |

**Frame-loop CPU split** (profile share of the 4 s window), XL 3000 U unthrottled: render JS 39%, browser/canvas internals 31%, `drawImage` 18%, sim 10%. With ×4 throttle, sim rises to 26–37% of the frame.

## 3. Hotspots, in order

1. **Full-grid terrain recompose every frame.** This is O(W·H) per frame, regardless of zoom.
   - `drawSurface` and `drawUnder` rebuild the whole `ImageData` from the grids every frame, then `putImageData` it and `drawImage` it scaled.
   - The surface does up to 4 `Math.exp` calls per cell for the pheromone overlay.
   - Cost: 24–41% of frame CPU on XL, and the largest JS item on L.
   - Zooming in saves almost nothing: the zoom-4 "record" time is only 10–20% lower than at fit, because the full grid is still composed.
2. **Pheromone diffusion and evaporation.** This is O(W·H) per tick, on every cell.
   - `pher()` diffuses three float grids (home, food, alarm) with a full 5-point stencil plus a `set()` copy, and evaporates three more.
   - `waterStep` adds one more pass over the underground.
   - Cost: 0.43 ms/tick on L and 1.9 ms on XL, independent of the ant count. It is 55–90% of the tick below ~1000 ants.
   - Most cells hold zero: the diffuse loop already clamps values under 1e-4 to 0, but it still visits every cell.
3. **Per-ant update.** This is O(ants) per tick, but with a high constant.
   - About 0.45 µs per ant per tick in total.
   - `updS`: surface steering, 3 `sense` samples with `dcos`/`dsin` each, `tryAphid`, `tryFood`.
   - Underground: `brainU` and `uMove`, inlined into `tick`.
   - At 3000 ants on L this is 62% of the tick.
4. **`tryAphid` looks up `sim.aphids[-1]`.** This is O(surface ants × 9) per tick.
   - `aphidAt` holds -1 for an empty cell, and `sim.aphids[sim.aphidAt[j]]` with -1 is a slow property lookup, not an element load.
   - A microbenchmark gives 35 ns per lookup vs 4 ns when guarded with `q>=0`.
   - Cost: 0.29 ms/tick at 1163 surface ants, i.e. 13% of the tick, just for this.
   - Phase 1 does not fix it (mechanical moves only). It is listed under bugs/notes.
5. **Sprite draws without culling.** This is O(ants) `drawImage` calls per frame, plus an O(W·H) food scan.
   - Every ant on the current layer is drawn whether it is on screen or not.
   - Food sprites come from a scan of every cell (`for i<N if fAmt[i]>0`).
   - `drawImage` is 16–26% of frame CPU at 3000 ants. With ×4 throttle, L-3000-S needs 36 ms per frame with GPU.
6. **Frame budget.**
   - At 16× the loop gives the sim up to 11 ms per frame. At 3000 ants that caps the sim at 8.3× on this desktop and 1.3–1.4× with ×4 throttle, while rendering still costs 20–40 ms per frame.
   - The sim and render share one thread, so each one's slowness costs the other.
7. **Neighbour searches are cheap today, but some are quadratic in shape.**
   - `encounters` is bucketed: a `Map` of arrays rebuilt every 2nd tick, O(n) plus allocation.
   - Several loops scan every ant from inside per-entity work: `findPrey`→`preyLone` per spider (O(n·k)), beetle and spider attacker counts (`ants.filter(a=>a.target===b)`), `predContact`, `dig()`→`relocate` scans, raid checks, and inspector/stats `filter`s.
   - These measure 0.01–0.05 ms/tick now because spiders and beetles are few and run on timers. They grow with ants × creatures.
8. **Field rebuilds (BFS).** This is O(open cells) × 10 per rebuild, about 1 per sim-second.
   - 0.13 ms on L and 0.32 ms on XL per rebuild. That is a small spike now, but every dig or carve marks the fields dirty.
   - At 16× the throttle is 1.4 sim-seconds.

## 4. Recommendations for phase 2

**Move the sim into a Web Worker first.** Nothing in `src/sim/` touches the page; it all goes through `hooks`. The ×4-throttle runs show sim and render each taking 20–40 ms on a slow device. Running them on separate threads lets 16× and 60 fps stop competing.

**Worker message format**:
- **Per rendered frame, worker → page**: one transferable `ArrayBuffer`, double-buffered. Return it to the worker after drawing to avoid allocation.
  - Header: `simT`, `tickN`, `col` scalars, and counts.
  - One packed record per ant: `Float32Array` x, y, ang, then a `Uint8`/`Uint16` block with layer, role, caste, carry, state flags, age bucket and fz. That is about 16 bytes per ant, so 48 KB at 3000 ants.
  - Same scheme for rivals, beetles, spiders, worms, brood, corpses and food items.
  - Send only the current view's layer, plus a count for the other.
- **Grids**:
  - Do not ship whole grids each frame. XL `home+food+alarm+rFood` as Float32 is 1.8 MB.
  - Send terrain changes (soil, rock, mound, cham, roots) as dirty-cell lists. The sim already knows these: `dig()`, `carve`, `paintCell` hooks.
  - Send overlay grids (pheromones, water) quantised to `Uint8` at ≤10 Hz, and only when the overlay is on. That is 4 × 118 KB on XL.
- **Page → worker**: small command messages (tool use, settings, speed, pause, save/load requests).
- **Save/load**: `snapshot()` runs in the worker and posts the JSON string. `restore` is the reverse.
- **No SharedArrayBuffer**: it needs cross-origin isolation (COOP/COEP headers), and GitHub Pages cannot set headers. Plan for transferables only.

**Render**:
- **Terrain**:
  - Stop recomposing every cell every frame. Keep the terrain `ImageData` persistent and update it only from dirty cells or rows, which the paint hooks already enumerate.
  - Draw the pheromone overlay as a separate low-rate layer (`Uint8` alpha texture, updated at ≤10 Hz), not a per-frame per-cell blend with `Math.exp`.
  - Precompute the `1-exp(-k·v)` curve as a 256-entry lookup table.
  - Expected effect: remove most of hotspot 1 (24–41% of frame CPU).
- **Culling**:
  - Draw only ants and food inside the camera rectangle (`viewRect` exists for the overlays).
  - Keep food in a list or sparse set instead of scanning N cells.
  - At zoom 4 this should cut sprite draws by about 16×.
- **Batching**: draw sprites from a pre-rendered atlas with integer positions (already mostly the case), and skip sub-pixel ants at fit zoom on XL, e.g. draw 1–2 px dots below k<3.

**Simulation**:
- **Pheromone update budget**:
  - Update diffusion on active tiles only, e.g. 16×16 blocks with a nonzero-max flag. Most of the grid is zero, and the loop already zeroes values under 1e-4.
  - Alternatively, diffuse at half rate on XL, matching what ≥8× already does with `st`.
  - Keep `evap` merged into the same pass, so each grid is read once.
  - This is the dominant fixed cost: 1.9 ms/tick on XL with 300 ants.
- **Typed-array ants (structure of arrays)**:
  - Turn per-ant objects into a Float32/Int16 structure of arrays, indexed by slot, with a free list.
  - This makes the worker → page message a straight copy, removes GC churn from `splice`, `filter` and `Map` buckets, and lets `updS` and `brainU` run as tight loops.
  - Determinism: keep the same iteration order (`k` descending, as `tick` does now) so golden hashes can be re-recorded deliberately once and then stay put.
- **Spatial grid**:
  - Use one uniform grid (cell 3–4 tiles, `Int32Array` head/next linked lists), rebuilt once per tick after movement.
  - It serves `encounters`, `preyLone`/`findPrey`, `predContact`, attacker counts (or keep a counter on the target instead) and tool panic radii.
  - This turns the O(n·k) scans into O(k·local).
- **Field update budget**:
  - Keep the BFS throttle.
  - If digging becomes frequent at high ant counts, rebuild only the fields whose seeds or reachable region changed (`dig()` knows the cell), or spread the 10 BFS passes over successive ticks.
- **Cheap fixes to carry along** (behaviour-neutral; re-record golden only if the order of `rnd()` calls changes):
  - Guard `aphidAt` lookups (`q>=0`).
  - Replace the per-tick `new Int16Array(CH.length)` for `nurseIn` with `fill(0)`.
  - Avoid `filter` in per-tick paths.

**Targets to check phase 2 against**, re-running the same two scripts:
- XL with 3000 ants at 60 fps with ×4 throttle at 1×.
- L with 3000 ants reaching ≥8× with ×4 throttle.
- `perf_sim` on XL 3000 under 1.5 ms/tick.
