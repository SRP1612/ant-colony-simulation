# v1.5 rival balance on big maps (feat/rival-scale)

Measured 2026-11-30 in plain Node 24 (AMD Ryzen 9 7900X), one worker thread per game.

## The problem

v1.4 gave XL and XXL a colony scale `popB` (1.5 / 2), so the player's colony grows to 1,000–3,000 ants there. The rival's economy did not scale with it:
- Its foragers cover the same few cells on a map 4–9× larger.
- Every 3 food it brought home became an ant at once, so its stores stayed near zero.
- Morale only rises while food > 8, so it sat around 0.3. That is below the 0.5 a raid needs, and at the 0.3 that growth needs.
- **It never raided on XL/XXL** (2 raids in 30 games).
- Meanwhile the player's raid column grows with its soldiers (50–230 ants). At the crater each soldier kills independently, so one raid killed 50–150 rivals. On XXL, fire ants won in about half a year.

## Method

`node tools/test/rival_balance.js <folder> [--maps L,XL,XXL] [--seeds 1,2,3,4,5] [--years 3] [--aggr 30] [--preset balanced] [--set key=value,...] [--json out.json]`

**Settings for each game:**
- The Balanced preset (food 40, decay 40, rain 25, Rival aggression 30, seasons auto, predators on).
- Map height = width × 1.8.
- No player input: the colony's own AI decides everything, including when it raids the rival.
- 3 sim-years (1 year = 540 s = 9 sim-minutes), at the fixed 1/30 s step.

**Recorded:**
- Each sim-minute: rival population, rivals out, rival food and morale, player population and soldiers.
- Every rival raid (size, raiders lost, food stolen) and every raid of yours (size, kills, loot).
- Skirmishes and the time of each rival defeat.

**Runs:**
- Main tables: 3 maps × 3 species/biomes (harvester/forest, leafcutter/jungle, fire/desert) × seeds 1–5, i.e. 45 games each for before and after.
- `--set` overrides the `RIVAL` table for tuning experiments.

**Before** is v1.4's `rival.js` with one fix from this branch: the `stepField` crash. Without it, one XL game in the first baseline died with an undefined navigation field. A chamber can become the preferred nursery before the next field rebuild gives it a field, so a nurse stepped along `undefined`. That fix only changes the path that used to crash, so the goldens are identical.

**After** is this branch.

These colonies have no player. A real player can drop food, carve, fill pits and so on. Single games are chaotic: any change to the sim moves every later random number. So read the rates over many games, not single rows.

## Balanced (Rival aggression 30), 15 games per map

| map | rival alive at end of year 1 | first defeat (median, years) | rival defeated by year 3 | rival raids per game | games with a rival raid | food stolen per game | your raids per game | rivals killed per raid of yours | player ants y1 / y3 (median) | colonies under 50 ants at y3 |
|---|---|---|---|---|---|---|---|---|---|---|
| L before | 15/15 | 2.37 | 3/15 | 1.1 | 10/15 | 5 | 1.9 | 13 | 137 / 175 | 6/15 |
| **L after** | 15/15 | 2.37 | 3/15 | 1.1 | 10/15 | 5 | 1.9 | 13 | 137 / 175 | 6/15 |
| XL before | 12/15 | 1.54 | 12/15 | 0.1 | 2/15 | 1 | 2.5 | 50 | 367 / 820 | 1/15 |
| **XL after** | **15/15** | **2.11** | 7/15 | **1.5** | **13/15** | 2 | 2.3 | 46 | 388 / 861 | 1/15 |
| XXL before | 12/15 | 1.27 | 12/15 | 0.0 | 0/15 | 0 | 2.1 | 72 | 584 / 1274 | 1/15 |
| **XXL after** | **14/15** | **1.77** | 8/15 | **0.8** | **8/15** | 2 | 1.7 | 108 | 595 / 1499 | 2/15 |

**L is identical game for game**: all 15 rows match the baseline exactly, as they must. The S/M/L golden hashes also did not change. L's low player numbers and collapses come from the headless colony, not the rival; they are the same before and after.

**Against the targets:**
- **The rival survives the first year**: in 29 of 30 big-map games (before: 24/30, fire ants won in under 0.7 years).
- **Raids are a real threat.** Before, the rival never raided on XL/XXL. Now it raids in 21 of 30 games: 1–3 times on XL, 0–3 on XXL.
  - Columns are 12–90 strong, at most 20% of your colony. The first raid comes after 40% of year 1.
  - 16 of the 34 rival raids came while your own raid column was out: counter-raids on a nest with its soldiers away.
  - The AI colony's soldiers meet them at the entrance. Most raids are repelled with nearly every raider lost, so food stolen stays small (the 35% loot cap also limits it).
  - The 9 raids in year 1 lost 28–78 raiders each and stole 0–12 food. A colony that leaves its entrance unguarded loses up to a third of its granary per raid.
  - Those three limits (the grace period, the 35% loot cap and the 20% size cap) came out of the tuning runs:
    - A 69-strong raid in the first spring on a 200-ant XXL colony cost it about 50 ants and its whole granary, and the colony stalled for five minutes.
    - At aggression 80, one raid emptied the autumn granary and the colony starved over its first winter.
- **A well-run colony can still win.** Even the hands-off AI colony defeats the rival by year 3 in 15 of 30 games (median 2.1 years on XL, 1.8 on XXL). Fire ants usually win, harvesters often, and leafcutters rarely (the jungle leafcutter colony struggles on big maps with or without the rival).
- **The player is not starved by it**: median player populations at year 1 and year 3 are slightly higher than before.

## Rival aggression (the slider) on XL/XXL, seeds 1–2, 12 games each

The `Rival aggression` setting (`S.aggr`, 0–100, Balanced 30, Turf War 80, Lush 10) already drove:
- raid frequency (no raids below 25%);
- how many of the rival's ants are majors;
- how readily they pick fights;
- whether its majors march on your entrance (above 50%).

The new big-map economy (cap, territory food, haul, food reserve) and the crater-fight limits scale with it through `econ = (0.9 − aggr/100) / 0.6`, clamped to 0–1.2. That is 1 at Balanced 30%, 0.17 at 80%, and 1.2 at 18% or below. A warlike rival spends on war, not growth. Without this, a strong rival at 80% that also patrols your entrance collapsed 6 of 12 Turf War colonies.

| setting | rival alive at end of y1 | first defeat (median, years) | defeated by y3 | games with a rival raid | player ants y1 / y3 (median) | colonies under 50 at y3 |
|---|---|---|---|---|---|---|
| aggression 10, before | 8/12 | 1.63 (XL), 1.32 (XXL) | 8/12 | 0/12 | 425–593 / 1061–2084 | 1/12 |
| aggression 10, after | 11/12 | 2.04 | 3/12 | 0/12 | 382–491 / 1274–1894 | 2/12 |
| Turf War (80), before | 10/12 | 2.01 (XL), 0.55 (XXL) | 7/12 | 0/12 | 314–416 / 281–843 | 1/12 |
| Turf War (80), after | 10/12 | 2.28 (XL), 2.51 (XXL) | 6/12 | 1/12 | 276–287 / 266–531 | 3/12 |

(Medians are per map; ranges show XL–XXL.) At 10% the rival grows big but never raids, a peaceful neighbour you have to work to beat. Turf War stays the harshest preset, close to v1.4: a few more colonies collapse, and the rival raids rarely there because of the longer big-map raid gap.

## What changed (all in `src/sim/rival.js`, table `RIVAL`)

Every lever is multiplied by `s = popB() − 1`: 0 on S/M/L, 0.5 on XL, 1 on XXL. The levers in the economy and the crater fight are also multiplied by `econ` (above).

| key | value | what it does |
|---|---|---|
| `cap` | 0.5 | rival colony cap × (1 + cap·s): XL 153 → 191, XXL 272 → 408 at Balanced |
| `forage` | 0.08 | its territory feeds it: forage·s·SC food/s × season food × its morale (a beaten rival forages less) |
| `haul` | 1 | each forager's load is worth × (1 + haul·s) at home |
| `reserve` | 8 | it keeps 3 + reserve·2s food before turning food into ants, so stores and morale rise and it can raid |
| `out` | 1 | only 1/popB^out of the old share of the colony forages on the surface, so a bigger colony doesn't strip your food (it lives off its territory) |
| `raid` | 0.5 | raid columns × (1 + raid·s) |
| `vs` | 0.2 | a raid column is at most vs × your colony (at least 12) |
| `grace` | 0.4 | no rival raid before 0.4 of the first year |
| `loot` | 0.35 | a raid can carry off at most 35% of your granary as it was when the raid set out; each raider carries 1.5 × popB |
| (fixed) | | raids need popB × the old minimum gap and are 1/popB as likely per second (long marches, big columns) |
| `counter` | 6 | while your raid column is out, a counter-raid is 6× as likely and the gap is the minimum 150 s |
| `front` | 8 | at the rival crater only front·popB of your raiders can fight at once (XL 12, XXL 16); the rest wait their turn |
| `guard` | 4 | your raiders at the crater take × (1 + R.pop / (guard × raiders there)) damage: a big colony bites back |
| `defend` | 9 | up to defend·popB defenders pour out when you raid (6 before) |
| `refound` | 0.25 | a refounded rival starts at 25% of its cap |
| `peace` | 0.7 | and after 210 s of peace instead of 300 |

Not done: **a second rival colony on XXL.** One `sim.rival` is assumed by the renderer, the minimap, the frame wire format, the Stats panel and both rival goals. A second nest would touch all of those, outside this stream's files. Making the one rival scale got the targets without it. It is the natural next step if XXL should feel more crowded.

**Possible follow-ups (not done, other files):**
- The player cannot order a raid; only the colony AI launches one (`colony.js`: 6+ soldiers, ants ≥ 1.6 × rival pop, food > 40·√SC, ≥ 240 s apart, not winter).
- A "March on the rivals" button would make "a well-run colony can win" a player choice.

## Goals (`src/sim/goals.js`)

- **Survive a rival raid** (`rival.raids ≥ 1` and the raid is over). Before this change it could not be reached on XL/XXL, since the rival never raided there. Now it is reached in most big-map games after the first-year grace period. Its hint ("Rivals raid at 25%+ aggression. Soldiers meet them at the entrance.") is still right.
- **Defeat the rival colony** (`rival.defeats ≥ 1`). It is now a year-2/3 goal on big maps instead of a near-automatic year-1 one. The hint ("Win skirmishes and raids until their crater collapses") is still right.
- No change to either goal was needed.

## Reproducing

```
cd tools/test
node rival_balance.js ..\.. --seeds 1,2,3,4,5 --json after.json         # the Balanced table (about 2 min on 22 threads)
node rival_balance.js ..\.. --maps XL,XXL --seeds 1,2 --aggr 80 --preset turf
node rival_balance.js ..\.. --maps XL,XXL --seeds 1,2 --aggr 10
```
For "before", run the same against a copy of `src/` with `rival.js` from commit `ef17d48`.
