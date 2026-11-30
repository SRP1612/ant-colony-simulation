# Ant Colony Simulation — Art & Sound Pack v3 Notes (`antsim-assets/3`, `res: 2`)

## 1. Palette Plan (59 of 64 colors, zero near-duplicates)
All 30 sprites share a curated 59-color earthy naturalist palette (minimum RGB/RGBA separation >= 16, zero unused entries). Every material uses a 3-shade ramp (dark, base, highlight) plus crisp outlines, with warm/metallic center-line highlights that stay consistent under quarter-turn rotation:
- **Outlines & Neutrals (6)**: Deep walnut-black (`k`), dark soot-brown (`K`, also used for fire-ant gasters and inner crater shafts), pitch burrow pit (`0`), cool charcoal-navy (`N`, rival outline & rival shaft), and slate greys (`o`, `O`).
- **Harvester Worker & Queen (5)**: Warm espresso-to-chestnut chitin (`d`, `b`, `q`) with caramel (`a`) and honey-ochre (`h`) center-line sheen so ants remain legible in dark tunnels even beneath the engine's pale soil rim.
- **Callow (3)**: Soft warm amber (`c`, `C`, `L`) with a warmer brown (`d`) outer rim instead of black so newly emerged workers look soft and slightly translucent.
- **Soldier (4)**: Bold russet-to-brick reddish-brown (`r`, `R`) with bright copper (`m`) and warm peach-copper (`M`) center sheen and mandibles.
- **Leafcutter (3)**: Matte earthy mahogany (`u`, `U`, `v`), intentionally lower-gloss than harvester/soldier.
- **Fire Ant (2 + `K`/`d`)**: Vivid copper-red/burnt-orange head & thorax (`f`, `F`, `r`) paired with a dark soot-brown gaster (`K`, `d`, `b`) — never orange.
- **Rival Species (4)**: Cool midnight slate-blue to ice-blue (`n`, `i`, `I`, `j`) with `N` outline, immediately distinct from warm colony species.
- **Forest Beetle (3)**: Iridescent dark forest-teal (`B`, `E`, `T` + `j` specular) for hard metallic elytra.
- **Alate Wings & Speculars (3)**: Semi-transparent pearl-blue wing membrane (`W` `#dce8f5cc`), translucent veins (`V` `#8ca2bacc`), and crisp white leading edges/glints (`w`).
- **Brood, Foods & Organic Items (17)**: Warm cream-to-ochre brood (`e`, `p`, `P`), golden wheat seed (`y`, `Y`), crimson berry (`z`, `Z`), orange-amber honeydew (`H`, `A` — clearly distinct from seed yellow), beetle meat (`X`, `x`), three-shade foliage/aphid greens (`1`, `2`, `3`), fuzzy mould (`G`), and ripe magenta cactus fruit (`4`, `5`).
- **Soil, Entrances, Roots & Worm (9)**: Earth/bark/soil ramps (`D`, `s`, `S`, `t`, `l`) with bright sunlit clay (`t`, `l`) for the raised crater rim and rounded soil plug, cool pebble-grey (`6`) for the rival crater rim, and pink-brown earthworm rings + pale clitellum (`7`, `8`, `9`).

## 2. Key Art & Proportion Decisions
- **True 4-Frame Tripod Gait**: All 11 directional sprites provide 4 frames in both `e` and `se` (`f0` Tripod A forward, `f1` neutral passing stance, `f2` exact mirror Tripod B forward, `f3` neutral passing stance with opposite subtle antenna tip). All ants have 6 clearly bent legs (3 per side emerging from the thorax) and elbowed antennae.
- **`e` vs `se` Parity (Zero Diagonal Shrinkage)**: Every directional sprite's `se` frames are built to the exact same Euclidean body-part dimensions as `e`. Across all 11 directional sprites, `se / e` opaque pixel mass sits between **95% and 103%** (and body mass 86%–98%), with **zero enclosed holes**.
- **Distinct Species Anatomy (No Recolors)**:
  - `worker` (18x18): Rounded oval head, pinched 2-px petiole waist, clear neck, glossy center sheen.
  - `callow` (18x18): Same minor pose in warm translucent-looking amber with softer brown outline.
  - `leafcutter_worker` (18x18): Matte mahogany, wider notched heart-shaped head, **visible thorax spines**, longer spindly legs.
  - `fire_worker` (18x18): Copper-red head & thorax, slender 2-node waist, **dark soot-brown gaster**.
  - `rival_worker` (18x18): Cool steel-indigo, **angular squared-front head** with tiny open pincers, tapered pointed gaster.
  - `soldier` (22x22): Reddish-brown major with **solid bulky thorax** (zero gaps), massive heart-shaped head, and **open curved protruding mandibles**.
  - `rival_soldier` (22x22): Cool steel-indigo with **elongated rectangular armored shield head** and straighter jagged steel pincers.
  - `queen` (30x30): Huge banded egg-laying gaster, **broad bulky thorax with symmetrical pale wing-scar marks**, small royal head.
  - `alate` (26x26): Royal body with **two pairs of translucent veined wings** folded back past the gaster, subtle 1-px wing shimmer across frames.
  - `beetle` (22x22): Broad metallic teal elytra divided by a **crisp dark central seam** with symmetrical curved highlights, armored pronotum, short open mandibles.
  - `worm` (18x18): Pink-brown earthworm with alternating ring grooves, **pale fleshy clitellum saddle**, and 4-frame sinusoidal wriggle.
- **19 Unique Item & Entrance Silhouettes**: Zero shared item outlines and zero dark shadow pixels beneath items. Added 2-frame idle animations for `larva` (wriggle), `honeydew` (glint shift), `aphid` (leg/antenna twitch), and `fungus_garden` (shimmer). `root` meets the middle of all four edges so root tiles chain continuously. `entrance` has a bright raised crater rim lighter than the surrounding mound and a visible inner shaft wall; `entrance_plugged` fills the entire hole with a bright rounded light-soil dome; `rival_entrance` uses a cool light grey rim that reads cleanly against leaf litter and moss.

## 3. Sound Design (28 / 28 Events)
- Removed all harsh unfiltered square/sawtooth waves (0 square, 0 sawtooth across all 28 events). Built exclusively from bandpass-filtered noise, triangle, and sine oscillators with warm lowpass cutoffs.
- Frequent events are short and soft (`pick` <= 0.022 s / vol 0.055; `dig` 0.055 s / vol 0.10; `store` vol 0.095 with lowpass 880 Hz; `enter`/`exit` vol 0.04; `skirmish` 0.082 s / vol 0.11; `place` vol 0.10; `speed` vol 0.08).
- Separated biological chime registers cleanly: `lay` (~440→560 Hz soft sine blip), `milk` (~950→1140 Hz tiny wet blip), and `hatch` (~1380→2020 Hz delicate two-note chirp).

## 4. Engine Feature Requests / Observations for Next Iteration
1. **`validate_pack.js` preview screenshot side-effect**: Taking an element screenshot of `#preview` while `#sheet` is collapsed (`translateY(105%)`) causes Puppeteer to scroll `#stage` (which has `overflow: hidden`) down to `#preview`, leaving `#stage.scrollTop` offset so the subsequent surface/underground screenshots capture the dark `#sheet` backdrop unless `#stage.scrollTop` is reset to `0` (or `#preview` is captured via `canvas.toDataURL()` after toggling `#sheet.open`). We used a separate capture helper (`tools/gemini/capture_ingame.js`) to visually verify all live scenes without touching `validate_pack.js`.
2. **Species-specific soldiers & queens**: Right now `leafcutter` and `fire` share `soldier` and `queen` sprites with `harvester`. Optional keys like `leafcutter_soldier`, `fire_soldier`, `leafcutter_queen`, `fire_queen` would let every species have a matching major caste and queen!
3. **Directional idle vs walk**: Currently `fr = a.mv || a.L === 'S' ? ... : 0`, so resting ants underground freeze cleanly on frame 0; having frame 1 (neutral stance) as the resting pose — or supporting an optional `idle` frame — would keep resting legs symmetric rather than mid-stride.
4. **Biome-aware entrance tint or per-biome entrance rim**: Our sunlit light-soil rim reads well on forest, jungle, and desert, and a slight per-biome tint hook (or subtle alpha blending on the outer 1-px crater skirt) would blend the crater base even more seamlessly into desert sand and dark jungle humus.

---

# Art & Sound Pack v4 Notes (v1.3 Features — `feat/art-v4`)

## 1. Palette Extension (64 / 64 colors, zero near-duplicates, zero unused)
All 59 v3 colors remain untouched. Added 5 curated colors in the remaining slots (minimum RGBA distance >= 16 across all 64 entries):
- **Wolf Spider Fur (3)**: Deep smoky charcoal-taupe (`g` `#3d3733`), naturalistic taupe-brown midtone (`Q` `#75685c`), and pale dorsal stripe / leg-band highlight (`J` `#aba092`). Combined with `0` (`#060302`) for the forward eye cluster and `k` outline so the spider reads as a distinct arachnid predator rather than a dark ant or metallic beetle.
- **Translucent Silver Silk (2)**: Primary spiderweb silk (`~` `#e6eef799`, ~60% opacity) and gossamer secondary strand (`_` `#c8d4e055`, ~33% opacity) with crisp `w` dewdrop glints.

## 2. New Sprites (7 Added -> 37 Total, `res: 2`)
All existing 30 v3 sprites are preserved unchanged (with `idle`/`idle_se` added to the ant sprites).
- **`spider` (26×26 directional, 4-frame alternating 4+4 gait + 2-frame `idle`/`idle_se`)**: Naturalistic wolf spider with **two body segments** (plump chevron-patterned abdomen + pear-shaped cephalothorax with a rotation-invariant pale median stripe), tight pedicel waist, dark forward eye cluster (`0`/`J`), short sensory pedipalps, and **8 continuous jointed banded legs** (4 pairs per side radiating cleanly from the cephalothorax, alternating Set A = L1/R2/L3/R4 vs Set B = R1/L2/R3/L4 with neutral passing frames). `se / e` body mass parity: **94%** (opaque 90%), clearly readable as an 8-legged spider at default phone scale on moss, desert sand, and dark jungle humus.
- **`leafcutter_soldier` (22×22 directional + `idle`/`idle_se`)**: Matte mahogany major matching `leafcutter_worker` (`u`/`U`/`v`), featuring a massive bilobed heart-shaped head, protruding curved leaf-cutting mandibles, and two pairs of crisp visible thorax spines (`v`). `se / e` opaque mass: **97%**, zero enclosed holes.
- **`fire_soldier` (22×22 directional + `idle`/`idle_se`)**: Fire-ant major matching `fire_worker`, pairing a large glossy copper-red head and thorax (`r`/`f`/`F`/`M`) and slender 2-node petiole with a **dark soot-brown gaster** (`K`/`d`/`b`, never orange). `se / e` opaque mass: **96%**, zero enclosed holes.
- **`leafcutter_queen` (30×30 directional + `idle`/`idle_se`)**: Matte mahogany queen (`q`/`u`/`U`/`v`) with banded mahogany gaster, broad bulky thorax with wing-scar sockets (`k`/`p`/`v`) and pronotal shoulder spines (`v`), and wider royal mahogany head. `se / e` opaque mass: **97%**, zero enclosed holes.
- **`fire_queen` (30×30 directional + `idle`/`idle_se`)**: Fire-ant queen pairing a vivid glossy copper-red royal head and wing-scar thorax (`r`/`f`/`F`/`M`) with a **huge dark soot-brown banded gaster** (`K`/`d`/`b`/`a`). `se / e` opaque mass: **95%**, zero enclosed holes.
- **`antlion_pit` (18×18 item, 4 frames)**: Sunken conical sand pit seen from above with **inverse concave lighting** (shaded top-left inner wall, sunlit bottom-right inner wall — visually opposite of the raised `entrance` crater), organic scalloped outer rim (unique silhouette), 4 frames of cascading sand grains trickling radially down the funnel slopes, and curved sickle antlion jaws peeking out of the dark bottom apex with a subtle spread on frame 4.
- **`web` (18×18 item, 1 frame)**: Delicate stretched ground spiderweb (**70.1% transparent**, 97/324 pixels) built from 8 radial spokes and 2 organic concentric rings in translucent silver silk (`~`/`_`) with subtle white intersection glints (`w`). Reads cleanly over forest moss, desert sand, jungle humus, and dark ground.

## 3. Symmetric Idle Poses (`idle` & `idle_se`)
Added 2-frame symmetric `idle` and `idle_se` resting poses (100% vertically symmetric in `idle`, 100% diagonally symmetric in `idle_se`, legs locked in neutral resting stance, gentle antenna/palp twitch on frame 2) for all 13 standing directional sprites:
- `worker`, `callow`, `soldier`, `queen`
- `leafcutter_worker`, `leafcutter_soldier`, `leafcutter_queen`
- `fire_worker`, `fire_soldier`, `fire_queen`
- `rival_worker`, `rival_soldier`
- `spider` (bonus crouched ambush idle with subtle pedipalp shift)

## 4. New Sound Events (6 Added -> 34 / 34 Total)
Maintained the warm field-naturalist terrarium style (zero unfiltered square/sawtooth waves across all 34 events):
- **`fightStart`**: Tight 2-pulse bandpass-noise mandible chitter + soft triangle accent, max vol **0.105** (≤ 0.12), clearly quieter and shorter than `alarm`.
- **`victory`**: Warm rising wooden two-note fifth flourish (C5 523 Hz -> G5 784 Hz + gentle D6 shimmer, triangle/sine, lowpass 1600–2200 Hz).
- **`spider`**: Dry creeping 3-tap lowpass arachnid rasp (bandpass noise lowpass 850 Hz + muted 125→82 Hz triangle undercurrent at lowpass 340 Hz).
- **`antlion`**: Downward granular sand slide (`1750→620 Hz` noise, 0.20 s) snapping into a sharp dry chitinous jaw clamp at `delay: 0.165 s`.
- **`milestone`**: Gentle warm wind-chime harmonic pair (F5 698 Hz -> C6 1046 Hz pure sine + soft overtone), max vol **0.11** (≤ 0.15).
- **`warning`**: Soft but unmistakable warm descending two-tone (340 Hz -> 255 Hz muted triangle + low sine body, lowpass 850–950 Hz), max vol **0.13** (≤ 0.15).

## 5. Ambience Beds (6 / 6 Beds: `forest`, `desert`, `jungle`, `underground`, `rain`, `night`)
Every bed uses 2–3 quiet looping layers (per-layer vol `0.018–0.095`, well below the `0.2` cap) modulated by slow, incommensurate LFO rates (`0.04–0.17 Hz`, i.e., 6–25 s organic breathing swells so nothing loops audibly every second) plus 3–4 panned one-shot chirps on wide natural intervals:
- **`forest`** (3 layers, sum vol `0.125`; 3 chirps): Slow canopy leaf breeze, sunlit rustle shimmer, forest-floor air + occasional distant two-note songbird, warbler trill, and dry leaf flutter.
- **`desert`** (3 layers, sum vol `0.104`; 3 chirps): Thin hollow desert wind, fine windblown sand hiss, faint open-air warmth + occasional sun-baked cicada buzz swell, sand skitter gust, and distant desert bird whistle.
- **`jungle`** (3 layers, sum vol `0.132`; 4 chirps): Dense humid canopy air, distant insect chorus shimmer, mossy foliage warmth + occasional tree frog double-croak, katydid triple-chirp, humid leaf water-drop plip, and distant tropical bird call.
- **`underground`** (2 layers, sum vol `0.113`; 3 chirps): Low warm earthen resonance (135 Hz lowpass 310 Hz) + faint cavernous warmth (86 Hz) + occasional cascading soil trickle, cave water drip, and soft settling pebble shift.
- **`rain`** (3 layers, sum vol `0.175`; 3 chirps): Steady warm rain curtain hiss, high rain mist sheen, ground-splash undertone + frequent close leaf raindrop taps, puddle plips, and heavier canopy drips.
- **`night`** (2 layers, sum vol `0.062`; 3 chirps): Hushed nocturnal air + soft distant meadow cricket shimmer + rhythmic field crickets in two distinct registers and a rare distant soft owl hoot.

## 6. Verification
- `node tools/gemini/build_pack.js` rebuilt `assets.json` (162.7 KB, 64/64 palette colors, 37 sprites, 34/34 sounds, 6/6 ambience beds, 0 errors).
- `node validate_pack.js ..\..\assets.json` (from `tools/test`):
  - `STATUS: Pack loaded: 37 sprites, 34 of 34 sounds, 3 biomes.`
  - `PROBLEMS: none`
- Updated `tools/gemini/render_sheet.js` to render both the full 37-sprite + idle sheet (`tools/gemini/sheet_check.png`) and a v4 focus sheet with a 1:1 phone-size readability strip (`tools/gemini/sheet_v4_focus.png`).

---

# Art & Sound Pack v5 Notes (v1.4 Features — `feat/art-v5`)

## 1. Palette Refinement (64 / 64 colors, zero near-duplicates, zero unused)
- Merged the redundant callow-only amber `C` (`#d69642`) into harvester sheen `h` (`#d49452`, previously our #2 closest pair at RGB distance 16.2).
- Used the freed 64th slot for a true **translucent soft contact shadow** `:` (`#0a060252`, ~32% opacity — matching the engine's own `rgba(10,6,2,.32)` surface ant drop shadow). This allows every terrain prop to cast a subtle lower-right shadow that adapts automatically to green forest moss, warm forest litter, pale desert sand, and dark wet jungle humus without muddy opaque shadow edges.
- All 3 biome colour tables (`forest`, `desert`, `jungle`) remain well-balanced from v4 and were kept unchanged so all 44 sprites maintain consistent contrast across views and day/night lighting.

## 2. New Terrain Props (7 Added -> 44 Total, `res: 2`, 4 Variety Frames Each)
Created `tools/gemini/sprites_props.js` containing 7 top-down terrain props with top-left lighting, soft lower-right `:` contact shadows, and **4 distinct silhouettes/variants per prop** (28 unique prop frames total). Every prop was checked at both zoomed (4×–6×) and 1:1 phone scale (2 screen px/art px) on forest moss/litter, desert sand, and dark jungle humus alongside ants and food items so none read as food or ants:
- **`log` (36×18, 4 frames)**: Fallen bark-covered branch-logs with cylindrical top-left lighting, lengthwise bark grain, pale cut/snapped wood ends, and 2-px lower-right `:` shadows:
  - `f0`: Straight tapered mossy forest log with pale snapped right end.
  - `f1`: Curved knotty log with stubby snapped upper-left side branch.
  - `f2`: Gently angled hollow-ended mossy log with pale shelf lichen fleck.
  - `f3`: Weathered grey-brown Y-split deadwood snag with tapered splintered tips.
- **`stone` (18×18, 4 frames)**: Flat-topped stones seen from above with beveled sunlit top-left edges, subtle hairline fractures, and 2-px `:` shadows (solid faceted plateaus so they never read like `rival_entrance` craters):
  - `f0`: Faceted irregular cool river stone.
  - `f1`: Angular flat-topped desert/fieldstone slate slab with stepped ledge and diagonal crack.
  - `f2`: Broad mossy woodland fieldstone with nestled moss patch.
  - `f3`: Paired flat stepping-stones (warm taupe slab + overlapping smaller cool slate cobble).
- **`pebbles` (12×12, 4 frames)**: Airy scatters of 3–4 small smooth pebbles (cool grey + warm fieldstone) with open ground showing between stones and 1-px `:` contact shadows (never lumped like `dirt` or tiny single-px specks like `waste`).
- **`twig` (24×12, 4 frames)**: Slender 2–3 px forked woodland twigs with pale snapped wood tips and delicate 1-px `:` shadows (`f0` arched Y-fork, `f1` diagonal snapped spur, `f2` weathered straight stick with side-spurs, `f3` sweeping curved fork).
- **`leaf_litter` (18×18, 4 frames)**: Dry, flat, veined fallen autumn leaves strictly in muted dry russet (`u`/`U`/`v`), dried brown (`D`/`s`/`S`), and papery tan (`P`/`p`/`Q`) — **zero bright green/red/yellow** so they never read as carried `leaf`, `berry`, or `seed`:
  - `f0`: Pointed russet beech leaf + smaller papery ochre leaf.
  - `f1`: Broad lobed dry oak leaf lying diagonally.
  - `f2`: Pair of separated dry chestnut and parchment leaves.
  - `f3`: Pointed tattered mahogany-russet leaf + tiny dry shard.
- **`mushrooms` (12×12, 4 frames)**: Small woodland toadstool clusters in slight 3/4 top-down view (domed earthy caps, shaded gill undersides, tiny pale cream stems, `:` shadow) — distinct from crimson `berry`, yellow `seed`, white `egg`, and fuzzy green `fungus`:
  - `f0`: Warm fawn-ochre trio.
  - `f1`: Pale cream-taupe woodland bonnet trio.
  - `f2`: Speckled terracotta-fawn parasol pair.
  - `f3`: Staggered ochre-parchment button trio.
- **`grass_tuft` (12×12, 4 frames)**: Open, radiating tufts of thin 1-px curved blades fanning from a tight shaded root (zero overlap with the solid green carried `leaf` silhouette):
  - `f0`: Classic 5-blade lush forest grass tuft.
  - `f1`: Wide low-splayed 6-blade deep emerald-teal woodland sedge.
  - `f2`: Mixed olive-green tuft with sun-dried tips (bridges forest/autumn/desert).
  - `f3`: Windswept sun-dried desert & autumn scrub bunchgrass.

## 3. Derived Sprites Audit (`{"derive": base, "remap": {...}}`)
Audited every same-size sprite pair across the pack:
- **Converted to `derive` (2 sprites, saving 6,115 bytes / 5.97 KB)**:
  - **`callow` <- `worker`**: `{"derive": "worker", "remap": {"k": "d", "d": "c", "b": "h", "a": "L", "h": "e"}}` — **5,716 bytes saved** (122 B vs 5,838 B expanded). Exact same 18×18 minor worker shape and gait; warm brown outline/legs read slightly crisper on desert sand while preserving the pale translucent amber look.
  - **`rival_entrance` <- `entrance`**: `{"derive": "entrance", "remap": {"l": "6", "t": "6", "S": "O", "s": "o", "D": "N", "K": "N"}}` — **399 bytes saved** (145 B vs 544 B expanded). Exact same 18×18 crater geometry in cool stone-ash grey (`6`/`O`/`o`/`N`), popping cleanly on leaf litter and dark humus.
- **Kept as full drawings (deliberately different silhouettes or two-tone anatomy)**:
  - `rival_worker` & `rival_soldier`: distinct angular/shield heads, pincers, and tapered gasters (per brief).
  - `leafcutter_worker`, `leafcutter_soldier`, `leafcutter_queen`: bilobed heart-shaped heads, visible pronotal/thorax spines (`v`), and longer legs.
  - `fire_worker`, `fire_soldier`, `fire_queen`: two-tone body (vivid copper-red head/thorax paired with a dark soot-brown gaster; cannot be expressed as a single-table character remap of uniform-colour base sprites) plus 2-node worker/soldier waists.
  - `entrance_plugged`: replaces the dark burrow shaft with a raised sunlit soil plug dome.

## 4. World Generation Placement Suggestions (for Phase 2 `feat/worldgen`)
Suggested density, clustering, frame-bias, and seasonal rules per prop (assuming surface coordinates with clear buffer rings around nest entrances and antlion pits; remember props draw *under* ants and **avoid idle-animating props** by picking a fixed frame index per prop instance rather than letting `SpriteManager.draw` cycle frames when `frame === 0`, e.g., pass `frame + 1` or explicit non-cycling prop rendering!):
> **Engine note for Phase 2**: In `SpriteManager.draw` (`index.html` line 920), `if (dir < 0 && !frame && sp.frames.length > 1)` auto-animates whenever `frame` is falsy (`0`). When drawing terrain props, either render the chosen frame directly (or pass `frame = prop.variant + 1` / handle `frame != null`) so frame-0 props stay static instead of cycling through all 4 variants!

| Prop | Forest | Desert | Jungle | Clustering & Placement | Seasons & Frame Bias |
|---|---|---|---|---|---|
| **`log`** (obstacle, 6×3 cells) | Medium (1–3 on S/M, 4–8 on L/XL/XXL) | None (or 1 rare `f3` weathered snag on dry edge) | High (3–10, lush mossy understory) | Solitary or loose pairs spaced ≥12 cells apart; never block entrance radius (~8 cells). Ants pathfind around it. Great anchor for nearby `mushrooms` & `leaf_litter`. | All seasons. Forest/jungle: `f0–f2` (mossy); rare dry patch: `f3`. |
| **`stone`** (obstacle/scenery, 3×3 cells) | Low–Medium | High (primary landmark) | Low (mostly `f2` mossy) | Small rocky outcrops of 1–3 stones (5–8 cells apart) ringed by `pebbles`. Avoid overlapping entrances. | All seasons. Desert: prefer `f1`, `f3`, `f0` (skip mossy `f2`). Forest/jungle: all 4, bias `f2` in damp areas. |
| **`pebbles`** (scenery, 2×2 cells) | Low–Medium | High | Low | Cluster 2–4 patches within 3–6 cells of `stone`s, dry washes, and nest rims; occasional lone scatter on litter/sand. | All seasons; all 4 frames uniformly. |
| **`twig`** (scenery, 4×2 cells) | Medium–High | Rare (0–2) | Medium | Scatter loosely on litter patches and near `log`s (1–2 twigs near each fallen log); avoid tight stacking. | All seasons, slight boost in autumn/winter after windstorms; all 4 frames uniformly. |
| **`leaf_litter`** (scenery, 3×3 cells) | High | None | Medium–High | Drift in organic clusters of 2–5 patches along moss/litter transitions and tucked beside `log`s and `stone`s. | Present year-round in forest/jungle; **2×–2.5× denser in autumn** (can fade/thin slightly in spring). All 4 frames uniformly. |
| **`mushrooms`** (scenery, 2×2 cells) | Low (bursts after rain) | None | Medium (bursts after rain) | Tight damp clusters of 1–3 right beside `log`s (`2–4` cells from a log edge) and on deep moss/humus patches. | **Sprout after rain events** in spring/summer/autumn; wither/despawn during dry summer heat or winter frost. All 4 frames uniformly. |
| **`grass_tuft`** (scenery, 2×2 cells) | Medium–High | Low–Medium (dry scrub only) | Medium | Loose clumps of 2–4 tufts on moss edges, around `stone`s, and bordering open sand/litter clearings. | Forest/jungle spring–summer: `f0`, `f1` (lush); forest autumn: `f2`, `f3`; **desert: `f3` (dry bunchgrass) with occasional `f2` on olive scrub tiles**. |

## 5. Verification
- `node tools/gemini/build_pack.js` rebuilt `assets.json` (168.7 KiB, 64/64 palette colors, 44 sprites — 2 derived saving 6,115 B — 34/34 sounds, 6/6 ambience beds, 0 errors).
- Extended `tools/gemini/render_sheet.js` to resolve derived sprites and output `tools/gemini/sheet_v5_props.png` (zoomed 4×–6× all-frame & all-biome grid + 1:1 phone-scale biome dioramas alongside reference ants & food + derived sprite comparison).
- `node validate_pack.js ..\..\assets.json` (from `tools/test`):
  - `STATUS: Pack loaded: 44 sprites, 34 of 34 sounds, 3 biomes.`
  - `PROBLEMS: none`


