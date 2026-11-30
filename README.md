# Ant Colony Simulation

A living ant farm for the phone browser: a canvas, plain ES modules, no build step to run it.

**Play it:** https://srp1612.github.io/ant-colony-simulation/ (on a phone, use Share → Add to Home Screen to install it; it then works offline). Every push to `main` redeploys the site, so merge only tested work.

| Who | Owns |
|---|---|
| The Keeper | Direction, play-testing, final say |
| Gemini | Design bible, **pixel art and sound recipes** (the asset pack) |
| Claude | Engine, simulation, UI, testing, the brief Gemini works from |

## Files

| Path | What it is |
|---|---|
| `index.html` | The page: HTML, CSS and the Gemini brief (`<script id="brief">`, which the in-game **Copy brief for Gemini** button copies). It loads `src/main.js` as a module |
| `src/` | The game code as ES modules, served as-is (GitHub Pages runs it with no build) |
| `src/sim/`, `src/world/`, `src/util/`, `src/config.js` | The simulation. It never touches the page (no document, canvas or audio): it runs in Node and, later, in a Web Worker. `sim/state.js` holds all world state in one object, `sim`; `sim/hooks.js` is how the sim tells the page about toasts, sounds and repaints; `sim/index.js` is the headless entry |
| `src/render/`, `src/ui/`, `src/audio.js`, `src/view.js`, `src/main.js` | The page: drawing, controls, sound. `view.js` holds the UI state (`page`); `main.js` wires it all up and runs the frame loop |
| `assets.json` | The current art and sound pack (Gemini's), loaded on first run |
| `manifest.json`, `icon.svg`, `sw.js` | Home-screen install and offline play. Bump `VERSION` in `sw.js` on every release; `tools/build.js` keeps its file list current |
| `dist/Ant_Colony_Simulation.html` | The whole game in one file that works offline from `file://` (built, see below) |
| `handoff/` | Briefs and contracts (`v1.4_contract.md`), and `perf_baseline.md` |
| `handoff/brief_v3.txt` | Source of the current brief. After editing it, run `node tools/splice_brief.js .` to copy it into `index.html` |
| `original/` | The published v1.0 files, untouched, for comparison |
| `tools/build.js` | Builds `dist/` and updates the file list in `sw.js` |
| `tools/test/` | Tests (headless Chrome and plain Node) |
| `tools/artcheck/`, `tools/soundcheck/` | Pack validators: `node artcheck/check.js ..\assets.json --draw`, `node soundcheck/check.js ..` (from `tools/`) |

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
| `node node_sim.js ..\..` | The same golden runs in plain Node: proves the sim imports with no page and matches the browser exactly |
| `node ui_check.js ..\..` | Phone-size (390×844 @2x) smoke test: both views draw, speed/pause/tool/stats work. `--dist` runs it on the dist file over `file://` with the network off |
| `node worldgen_check.js ..\..` | World generation in plain Node: every generated world (3 biomes × 5 sizes, up to 256 wide, × 4 seeds) has the entrance, rival nest, open ground and food reachable; same seed, same world; saves round-trip; seasonal props come and go; generation time at 256 wide |
| `node worldgen_insp.js ..\..` | Tapping a log, stone or toadstool opens the inspector; ants still win taps; placeholder props draw without the pack |
| `node worldgen_shots.js ..\.. [--night] [--rain] [--season=Autumn]` | Phone screenshots of each biome on M and on a 256-wide map, zoomed out and in, into `tools/test/worldgen_shots/` |
| `node perf_sim.js ..\..`, `node perf_render.js ..\..` | Performance measurements behind `handoff/perf_baseline.md` (not pass/fail) |

The surface is generated (`src/world/worldgen.js`): coherent noise for each biome's ground, and terrain props (logs, stones, pebbles, twigs, leaf litter, toadstools, grass tufts) placed by biome, all from the colony seed on the generator's own random stream. The tuning tables are `WG` and `SPACING` (worldgen.js) and `PROPS`, `CLEAR` and `SEASON` (`src/world/props.js`). Logs and stones are obstacles (`sim.rock` = 2 under them; the Rock tool's rocks are 1). A save of a generated world stores only what changed since generation and rebuilds the rest from the seed.

The simulation is deterministic: a seed (saved with the colony) replays the same colony on any engine. It uses its own seeded RNG (`src/util/rng.js`) and engine-independent sin/cos/atan2/exp (`src/util/math.js`); `Math.random` and `Math` trig are only for sound and cosmetic rendering. Any intended change to the simulation changes the golden hashes; re-record them in the same commit and say why.

## The art and sound loop

1. In the game: Controls → Art & sound pack → **Copy brief for Gemini**, paste it to Gemini.
2. Paste Gemini's whole reply (one or several ```json blocks) into **Paste asset pack** → Apply.
3. If the game lists problems, **Copy problems for Gemini** and send them back.
4. When happy, save the pack JSON as `assets.json` here and commit.

## Releasing

GitHub Pages serves `main` as-is. For a release: merge, run the tests, bump `VERSION` in `sw.js` (so installed copies update), rebuild `dist/Ant_Colony_Simulation.html` (`node tools/build.js`) for anyone who wants a single offline file, then push.

See `REVIEW.md` for the v1.1 review and the roadmap.
