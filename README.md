# Ant Colony Simulation

A living ant farm for the phone browser: a canvas, plain ES modules, no build step to run it.

**Play it:** https://srp1612.github.io/ant-colony-simulation/ (on a phone, use Share → Add to Home Screen to install it; it then works offline). Every push to `main` redeploys the site, so merge only tested work.

**Instruction booklet:** https://srp1612.github.io/ant-colony-simulation/docs/booklet/ (also linked from the Controls sheet), or the [PDF](docs/booklet/Ant_Colony_Simulation_Booklet.pdf) (A5, 33 pages).

| Who | Owns |
|---|---|
| The Keeper | Direction, play-testing, final say |
| Gemini | Design bible, **pixel art and sound recipes** (the asset pack) |
| Claude | Engine, simulation, UI, testing, the brief Gemini works from, the instruction booklet |

## Files

| Path | What it is |
|---|---|
| `index.html` | The page: HTML, CSS and the Gemini brief (`<script id="brief">`, which the in-game **Copy brief for Gemini** button copies). It loads `src/main.js` as a module |
| `src/` | The game code as ES modules, served as-is (GitHub Pages runs it with no build) |
| `src/sim/`, `src/world/`, `src/util/`, `src/config.js` | The simulation. It never touches the page (no document, canvas, audio or storage): it runs in a Web Worker in the game, and in Node for tests. `sim/state.js` holds all world state in one object, `sim`; `sim/hooks.js` is how the sim tells the page about toasts, sounds and repaints; `sim/index.js` is the headless entry; `sim/worker.js` + `sim/host.js` are the worker; `sim/commands.js`, `inspect.js`, `summary.js` are what the page asks of the sim |
| `src/bridge.js` | The page's one line to the sim, in either mode (see **The worker** below) |
| `src/render/`, `src/ui/`, `src/audio.js`, `src/view.js`, `src/settings.js`, `src/main.js` | The page: drawing, controls, sound, the minimap. `view.js` holds the UI state (`page`); `settings.js` loads and stores the settings; `main.js` wires it all up and runs the frame loop |
| `assets.json` | The current art and sound pack (Gemini's), loaded on first run |
| `manifest.json`, `icon.svg`, `sw.js` | Home-screen install and offline play. Bump `VERSION` in `sw.js` on every release; `tools/build.js` keeps its file list current |
| `dist/Ant_Colony_Simulation.html` | The whole game in one file that works offline from `file://` (built, see below) |
| `handoff/` | Briefs and contracts (`v1.4_contract.md` .. `v1.7_contract.md`), and `perf_baseline.md` |
| `handoff/brief_v3.txt` | Source of the current brief. After editing it, run `node tools/splice_brief.js .` to copy it into `index.html` |
| `docs/booklet/` | The instruction booklet: `index.html` (the source and the web version), `booklet.css`, the screenshots in `shots/`, the sprites in `sprites/` and the built PDF |
| `original/` | The published v1.0 files, untouched, for comparison |
| `tools/build.js` | Builds `dist/` and updates the file list in `sw.js` |
| `tools/booklet/` | Rebuilds the booklet (needs `npm install` in `tools/test` once, and the network for its fonts). `node tools/booklet/shots.js` retakes every screenshot from the game (seeded, 390×844 @2x); `node tools/booklet/build.js` fills its tables from `src/`, checks that every page fits and renders the PDF (`--png <dir>` also saves the pages as PNG) |
| `tools/test/` | Tests (headless Chrome and plain Node) |
| `tools/artcheck/`, `tools/soundcheck/` | Pack validators: `node artcheck/check.js ..\assets.json --draw`, `node soundcheck/check.js ..` (from `tools/`) |

## The worker

The simulation runs in a module worker (`src/sim/worker.js`), so ticking and drawing never wait for each other. The page keeps a mirror of `sim` that the worker fills, and the renderer and UI read the same names either way.

- **Out of the worker**: render frames (ants, rivals, brood, aphids, corpses and the like as fixed records in one transferable `ArrayBuffer`, plus a small header; requested once per animation frame), terrain changes (changed cells, at most 10 Hz), the pheromone or water overlay of the view on screen (changed cells, at most 10 Hz), colony state, Stats counts, chamber temperatures and the inspector's rows (4 Hz), and the hooks as ordered events (toasts, buzzes, sounds with positions, goals, alerts).
- **Into the worker**: commands (tools, Rainburst, new colony, load, predators, test hooks), settings, pause and view, the inspected entity, and queries (snapshot, a packed save, grow).
- **Local mode**: `?worker=0`, browsers without module workers, and automated browsers (`navigator.webdriver`, so the tests drive the sim directly) run the sim on the page as before. `?worker=1` forces the worker. If the worker fails to start, the page falls back to local mode.
- **dist**: the build inlines the bundled worker and starts it from a Blob, so the single file still works offline from `file://`. No SharedArrayBuffer (Pages can't send the COOP/COEP headers).

Map sizes: Small 64, Medium 96, Large 128, XL 192, XXL 256 cells wide; the height follows the screen. On XL and XXL a colony scale `popB` (1.5 and 2; exactly 1 on S/M/L) lets colonies reach about 1,000 and 2,500–3,000 ants. While zoomed in, a minimap in the corner shows where you are; tap or drag it to move. Save slots are stored as one binary record, gzip-compressed where the browser can (an XXL colony of 2,000 ants: 8.5 MB raw, 1.9 MB stored); older slots still load.

## Running it locally

Modules don't load from `file://`, so serve the folder over http, for example `npx http-server .` or `python -m http.server`, and open `http://localhost:8080/` (or 8000). For a single file that does open from `file://`, build `dist/`.

## Building the single file

```
cd tools
npm install          # once: esbuild, used only by the build
node build.js        # writes dist/Ant_Colony_Simulation.html and the file list in sw.js
```

The game itself has no dependencies; esbuild only bundles `src/` into the dist file.

## Tests

From `tools/test` (run `npm install` there once; the tests drive the installed Chrome through puppeteer-core):

| Command | What it checks |
|---|---|
| `node run.js ..\.. quick` | The quick suite (a few minutes): sim health, predators, save/load, goals, sound, 3 golden runs, screenshots. Writes JSON to stdout |
| `node run.js ..\..` | The full suite, including all 9 golden runs |
| `node validate_pack.js ..\..\assets.json` | The asset pack loads in the game: `PROBLEMS: none` |
| `node golden.js ..\..` | Golden runs only: 3 seeds × 3 species/biomes, 10,800 ticks each, the snapshot hashed and compared with `golden.json`. `--record` re-records them (only for a deliberate change to the simulation) |
| `node node_sim.js ..\..` | The same golden runs in plain Node: proves the sim imports with no page and matches the browser exactly. Also runs the save/load drift cases (`drift.js`) |
| `node drift.js ..\..` | v1.5: save → load → continue runs exactly like just continuing (S to XXL; also in `run.js` with the sim on the page and in its worker, and in `wk_check.js`); a save without the resume state still loads |
| `node rival_balance.js ..\.. [--maps L,XL,XXL] [--seeds 1,2,3] [--aggr 30] [--preset balanced]` | v1.5: long headless games (3 sim-years each) measuring the rival: populations, raids each way, defeats. Behind `handoff/rival_balance.md` (not pass/fail) |
| `node ui_check.js ..\..` | Phone-size (390×844 @2x) smoke test: both views draw, speed/pause/tool/stats work. `--dist` runs it on the dist file over `file://` with the network off |
| `node wk_check.js ..\..` | The page with the sim in its worker (`?worker=1`): boot, run, speed, pause, inspector, Stats, Rainburst, save/load, snapshot, an XL grow, the XXL minimap and the size of a compressed XXL save. `--shots <dir>` saves screenshots |
| `node perf_sim.js ..\..`, `node perf_render.js ..\..`, `node perf_scale.js ..\..` | Performance measurements behind `handoff/perf_baseline.md` (not pass/fail). `perf_scale.js` runs XL/XXL with 1000/3000 ants at 1× and 16× on both views (`--worker 0|1`, `--throttle 4`); `run.js` runs the same cases in the worker, unthrottled and at ×4 throttle (`scale_*`) |
| `node worldgen_check.js ..\..` | World generation in plain Node: every generated world (3 biomes × 5 sizes, up to 256 wide, × 4 seeds) has the entrance, rival nest, open ground and food reachable, and underground the founding chambers reachable, the shaft clear, no stone beside the nest and no diggable cell walled off; same seed, same world; saves round-trip; seasonal props come and go; generation time at 256 wide |
| `node wk_ug.js ..\..` | The underground with the sim in its worker: buried things reach the page, hand-carving to a fossil finds it, a tap inspects it, a save in the worker keeps the find |
| `node title_check.js ..\..` | The title screen (v1.6) in local and worker mode: first run, founding with every starting option, Continue after a reload, reopening from Controls, temperatures in °F |
| `node mechanics_check.js ..\..` | v1.7 mechanics in plain Node: honeypot ceiling repletes, flooded granary seed sprouts, fire-ant flood survival, leafcutter leaves & garden tending, Keeper beacons, ordered raids, chamber roles/locks, Sandbox Lab, carried brood stages |
| `node graphics_check.js ..\..` | v1.7 rendering: single & split-screen views, coordinate round-trips, living underground sky/horizon silhouettes, fireflies, repletes, sprouts, beacon flags, carried brood sprites |
| `node share_ui_check.js ..\..` | v1.7 UI & URL sharing: `?seed=...` share links (local & worker), Daily terrarium, species-aware food tool, Nudge/Trail/Rally cycle, rival & chamber inspectors, split view, Postcard PNG, Sandbox Lab |
| `node ug_shots.js ..\.. [--minutes=N] [--map=M] [--carve]` | Phone screenshots of the underground in each biome after N sim-minutes of digging (default 12), fit, nest and a find, into `tools/test/ug_shots/` |
| `node worldgen_insp.js ..\..` | Tapping a log, stone or toadstool opens the inspector; ants still win taps; placeholder props draw without the pack |
| `node worldgen_shots.js ..\.. [--night] [--rain] [--season=Autumn]` | Phone screenshots of each biome on M and on a 256-wide map, zoomed out and in, into `tools/test/worldgen_shots/` |

The surface is generated (`src/world/worldgen.js`): coherent noise for each biome's ground, and terrain props (logs, stones, pebbles, twigs, leaf litter, toadstools, grass tufts) placed by biome, all from the colony seed on the generator's own random stream. The tuning tables are `WG` and `SPACING` (worldgen.js) and `PROPS`, `CLEAR` and `SEASON` (`src/world/props.js`). Logs and stones are obstacles (`sim.rock` = 2 under them; the Rock tool's rocks are 1). A save of a generated world stores only what changed since generation and rebuilds the rest from the seed.

The underground is generated too (`src/world/underground.js`, version `UV`): strata with wandering boundaries, moisture (damp deep down and beside clay, dry desert topsoil, jungle humus), desert caliche bands, and buried things on their own seeded stream: buried stones and boulders (can't be dug; the dig planner and chamber placement route round them), clay lenses (slow to dig; hold water, so puddles pool above), root masses under the surface's trees and logs (slow to dig; no cave-ins nearby), grubs (reached by a digger: meat for the granary) and fossils (a find: log, toast, the goal "Unearth a fossil"). They show only once a tunnel comes within 2 cells, with a faint speckle in the soil before that. The tuning tables are `UG`, `UGEN` and `UGS`. A save keeps only which buried things were seen, reached or are gone; the strata and soil brightness are rebuilt from the seed.

The simulation is deterministic: a seed (saved with the colony) replays the same colony on any engine. It uses its own seeded RNG (`src/util/rng.js`) and engine-independent sin/cos/atan2/exp (`src/util/math.js`); `Math.random` and `Math` trig are only for sound and cosmetic rendering. Any intended change to the simulation changes the golden hashes; re-record them in the same commit and say why.

## The art and sound loop

1. In the game: Controls → Art & sound pack → **Copy brief for Gemini**, paste it to Gemini.
2. Paste Gemini's whole reply (one or several ```json blocks) into **Paste asset pack** → Apply.
3. If the game lists problems, **Copy problems for Gemini** and send them back.
4. When happy, save the pack JSON as `assets.json` here and commit.

## Releasing

GitHub Pages serves `main` as-is. For a release: merge, run the tests, bump `VERSION` in `sw.js` (so installed copies update), rebuild `dist/Ant_Colony_Simulation.html` (`node tools/build.js`) for anyone who wants a single offline file, then push.

See `REVIEW.md` for the v1.1 review and the roadmap.
