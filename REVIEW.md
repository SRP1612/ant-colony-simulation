# Review log

The v1.1 review pass (four parallel reviews of v1.0: code, art pack, sound, and booklet-vs-game) and how its open
findings were settled in v1.2–v1.7, then the v1.7 audit.

# v1.1 review pass

Fixed items are in v1.1. The open items it listed have all been resolved since (see the table below).

## Fixed in v1.1

**Stability and saves**
- One error anywhere used to freeze the game for good (the frame loop stopped). The loop now always continues and logs the problem.
- Caving in a core chamber (Queen, Granary, Nursery) with Block crashed ants that idled there. It now gives "no route" and they wander.
- A damaged or hand-edited save could leave the farm half-replaced. Saves and imports are now checked in full before anything is applied.
- Autosave could swallow a manual save, or stamp the new colony's details onto the old slot's card. Saves now queue, and the details are captured with the colony.
- Reset and Map size silently overwrote the colony saved in the slot at the next autosave. The new colony now starts unsaved, and the old one is kept.
- Text from imported saves was put into the page as HTML. It is now escaped.

**Art (renderer side)**
- Underground ants get a 1-pixel pale soil rim, so dark ants no longer vanish in dark tunnels. Surface ants get a soft drop shadow.
- Art pixels snap to whole screen pixels, so sprites stop shimmering as they move.
- Packs can be drawn at 2× to 4× detail (`"res"`, format `antsim-assets/3`), with up to 64 colours.
- Items with several frames now idle-animate.
- The pack checker now reports wrong sprite sizes. The current pack has three: seed, egg and larva.
- Gemini can split a big pack across several replies; pasting them together merges them.

**Sound engine**
- Added a limiter and highpass on the master bus. Stacked sounds used to be able to clip.
- Added a voice cap of 24. Ambient chatter is dropped first; player actions are never dropped.
- Frequent sounds vary their pitch (±6%) and volume, and noise grains start at random points, so they no longer machine-gun.
- Sounds from the half of the farm you are not viewing are muffled.
- Cooldowns now cover every event. The alarm could fire 25 times a second in fights; rain could stack.

**UX**
- Messages queue instead of overwriting each other, and duplicates are dropped.
- "Colony founded" no longer greets returning players.
- Follow now zooms in, so it does something at the starting zoom.
- Vibration waits for the first tap.

**Performance**
- Search fields reuse their buffers: the sim runs about 22% faster per sim-minute (670 → 521 ms in the test).
- The stats panel is only rebuilt while it is open.

**Offline**
- The service worker now caches the art pack and font, uses a versioned cache, and checks the network first, so updates reach installed copies.

## v1.1 open findings: all resolved

| Area | Finding | Resolved |
|---|---|---|
| Sim | At 4× and above, trail spread and water drainage didn't scale with the larger time step, so the nest flooded more at 16× | v1.4: every speed runs the same fixed `DT` tick (faster speeds run more ticks per frame, within a frame budget), with a seeded RNG and golden-run hashes |
| Sim | Minor issues: `init` didn't reset `wormE`, `camAnim` and `lastCarve`; `aphidAt` went stale; edge food wrapped; heap cache keyed by cell count | v1.4: `init` resets the leftovers (a seeded colony no longer depends on what ran before it); the golden run and drift test guard it |
| Perf | Full-grid pheromone copies, terrain rebuilt every frame, `encounters` allocating, one `dirty` flag rebuilding every field | v1.4 scale: persistent map and overlay layers with culling, a food list, home and food diffused in one sweep, hot paths reworked (bit-identical) |
| Code | Rules scattered in `if` chains; no `world` object; no sim→UI events (needed before a Web Worker sim) | v1.4: ES modules under `src/`, species/biome/preset tables in `config.js`, the sim reaching the page only through hooks, and the sim in a Web Worker |
| Sound | No stereo pan by screen position; no ambient beds | v1.3 soundscape: positional sound (pan by screen x, fade with distance), ambience beds per biome, season, weather and underground; v1.6.2 separate effects and ambience volumes |
| UX | No goals; bad news log-only; tool hints vanished; Colonies buried; a 40-row Stats panel | v1.3: 17 goals, alert banners with auto-slow, the pinned tool hint and first-run coach, six key numbers first in Stats; v1.6 the title screen (Continue, New colony, Saved colonies) |
| Booklet | Chamber limits, heat-spot timing, brood timing, autumn flights, root and collapse rules, raid threshold | Booklet rewritten for v1.4 and updated for v1.5 and v1.6 against the game |
| Art | 2× detail, distinct item shapes, consistent diagonals, tripod gait, species differences | Gemini's res-2 packs v2–v7 (`handoff/brief_v3.txt`), checked by `tools/artcheck` |

# v1.7 audit and additions

**Settled audit issues**
- Leafcutters ignored the Seeds the food tool dropped: for a leafcutter colony the tool now drops Leaves (and Berries), and the first-run coach says "Drop some leaves".
- A pinch that began mid-stroke with the Block tool skipped `blockEnd`, so the bypass check never ran: the pinch now ends the stroke properly.
- The seed box kept the last colony's seed, so a "new" world could silently repeat; it now starts blank. A save slot's New colony opens the title screen's full setup (all four species, season, rival, predators, seed) instead of the older, smaller dialog.
- Offline, a launch with a query (`?seed=…`, `?worker=1`) missed the cache: the service worker now falls back to the cached file without the query, and navigations to the cached `index.html`. The manifest icon's `"any maskable"` is split into two entries.

**New for players (UI stream)**
- Shareable worlds: Share world link (Stats and the setup screen) makes a `?seed=…&sp=…&bi=…&map=…&pr=…&aggr=…&pred=…` link; opening one goes straight to New colony, filled in, and the address is cleaned once the colony is founded.
- Daily terrarium: one curated world per UTC day, the same for everyone.
- Postcard snapshot: the surface and the cross-section on one walnut-framed card, with the colony's name, species, biome, year, population, goals and seed.
- Keeper beacons: the Nudge tool cycles Nudge → Trail (gold beacon for scouts and foragers) → Rally (red banner for soldiers). Tap the rival nest's crater to inspect it and March on rival.
- Chambers: tap one underground to see its role, size, temperature, ceiling stress and stores, give it a job (granary or garden, nursery, midden, spare) or hold its size. Honeypot repletes can be inspected too.
- Split view (HUD and Controls): surface above, underground below; touching or zooming a half makes it the active view.
- Sandbox lab in Controls: +20 ants, meat, beetle, wolf spider, earthworm, aphid patch, antlion pit, clear the storm. A colony that used it is marked (Sandbox) in Stats.

## Testing

`tools/test/run.js` runs 18 sim-minutes of six species/biome combinations, a Large-map 16× speed check, a save/load round trip, a cave-in-everything test and a damaged-save test, and takes screenshots. Every run so far: no errors and no NaN ants.
