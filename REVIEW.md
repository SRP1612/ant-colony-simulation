# v1.1 review pass

Four parallel reviews of v1.0: code, art pack, sound, and booklet-vs-game. Fixed items are in v1.1. Open items are listed for the next passes.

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

## Open findings

| Area | Finding | Size |
|---|---|---|
| Sim | At 4× and above, trail spread and water drainage don't scale with the larger time step, so the nest floods more at 16× | M |
| Sim | Minor issues: `init` doesn't reset `wormE`, `camAnim` and `lastCarve`; `aphidAt` goes stale; food near an edge wraps to the opposite side; heap cache keyed by cell count | S |
| Perf | Pheromone passes do a full-grid copy (swap buffers instead and skip empty layers). Terrain is rebuilt every frame (use lookup tables and bake neighbour shading). `encounters` allocates a new Map every 2 ticks. One `dirty` flag rebuilds every field | M |
| Code | Species, biome and item rules are scattered in `if` chains. Should be data tables, one `world` object for saves, and sim→UI events (needed before a Web Worker sim) | L |
| Sound | No stereo pan by screen position; no ambient bed per biome, season, weather or underground | M |
| UX | No goals or milestones. Bad news (outbreak, plugged entrance, heat shelter) is log-only. Tool hints vanish. Colonies is buried under Controls. The Stats panel is about 40 rows | M |
| Booklet | Chamber limit is 4 in total (not 4 extra); heat spots last 60 *sim* seconds; egg-to-adult takes about a minute only in ideal conditions; the nuptial flight can happen in autumn; root and collapse rules; rivals only raid at 25%+ aggression | S |
| Art | All Gemini: see `handoff/brief_v3.txt` (2× detail, distinct item shapes, consistent diagonals, tripod gait, species differences) | Gemini |

## Testing

`tools/test/run.js` runs 18 sim-minutes of six species/biome combinations, a Large-map 16× speed check, a save/load round trip, a cave-in-everything test and a damaged-save test, and takes screenshots. Every run so far: no errors and no NaN ants.
