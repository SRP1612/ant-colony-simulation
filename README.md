# Ant Colony Simulation

A living ant farm for the phone browser: one HTML file, a canvas, no build step.

**Play it:** https://srp1612.github.io/ant-colony-simulation/ (on a phone, use Share → Add to Home Screen to install it; it then works offline). Every push to `main` redeploys the site, so merge only tested work.

| Who | Owns |
|---|---|
| The Keeper | Direction, play-testing, final say |
| Gemini | Design bible, **pixel art and sound recipes** (the asset pack) |
| Claude | Engine, simulation, UI, testing, the brief Gemini works from |

## Files

| Path | What it is |
|---|---|
| `index.html` | The whole game. Contains the Gemini brief (`<script id="brief">`), which the in-game **Copy brief for Gemini** button copies |
| `assets.json` | The current art and sound pack (Gemini's), loaded on first run |
| `manifest.json`, `icon.svg`, `sw.js` | Home-screen install and offline play. Bump `VERSION` in `sw.js` on every release |
| `handoff/brief_v3.txt` | Source of the current brief. After editing it, run `node tools/splice_brief.js .` to copy it into `index.html` |
| `original/` | The published v1.0 files, untouched, for comparison |
| `tools/test/` | Headless Chrome tests (`npm i` there once, then `node run.js ..\..` from that folder) |
| `tools/artcheck/`, `tools/soundcheck/` | Pack validators: `node check.js ..\..\assets.json --draw` |

## The art and sound loop

1. In the game: Controls → Art & sound pack → **Copy brief for Gemini**, paste it to Gemini.
2. Paste Gemini's whole reply (one or several ```json blocks) into **Paste asset pack** → Apply.
3. If the game lists problems, **Copy problems for Gemini** and send them back.
4. When happy, save the pack JSON as `assets.json` here and commit.

## Releasing

GitHub Pages serves `main` as-is. For a release: merge, run the tests, bump `VERSION` in `sw.js` (so installed copies update), rebuild `dist/Ant_Colony_Simulation.html` for anyone who wants a single offline file, then push.

See `REVIEW.md` for the v1.1 review and the roadmap.
