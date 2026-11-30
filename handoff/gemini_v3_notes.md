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
