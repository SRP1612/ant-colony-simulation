// Assembles assets.json (v4 / v1.3 contract) and runs strict art, proportion, palette, sound, and ambience QA checks.
const fs = require('fs');
const path = require('path');
const { PALETTE, BIOMES, SOUNDS, AMBIENCE } = require('./palette_biomes_sounds');
const { ITEM_SPRITES } = require('./sprites_items');
const { ANT_SPRITES } = require('./sprites_ants');

const root = path.resolve(__dirname, '..', '..');
const outPath = path.join(root, 'assets.json');

const pack = {
  format: 'antsim-assets/3',
  res: 2,
  palette: PALETTE,
  sprites: {
    ...ANT_SPRITES,
    ...ITEM_SPRITES
  },
  sounds: SOUNDS,
  biomes: BIOMES,
  ambience: AMBIENCE
};

// ---------------- Automated QA Checks ----------------
const errors = [];
const warnings = [];

// 1. Palette count & near-duplicate check
const palKeys = Object.keys(PALETTE).filter(k => k !== '.');
console.log(`Palette colors: ${palKeys.length} / 64`);
if (palKeys.length > 64) errors.push(`Too many palette colors: ${palKeys.length}`);

function hexToRgba(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = [...h].map(c => c + c).join('') + 'ff';
  if (h.length === 6) h += 'ff';
  return [0, 2, 4, 6].map(i => parseInt(h.slice(i, i + 2), 16));
}

for (let i = 0; i < palKeys.length; i++) {
  for (let j = i + 1; j < palKeys.length; j++) {
    const a = hexToRgba(PALETTE[palKeys[i]]);
    const b = hexToRgba(PALETTE[palKeys[j]]);
    const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3]);
    if (d < 16) warnings.push(`Near-duplicate colors: "${palKeys[i]}" (${PALETTE[palKeys[i]]}) vs "${palKeys[j]}" (${PALETTE[palKeys[j]]}) dist=${d.toFixed(1)}`);
  }
}

// 2. Check all 37 sprites, exact sizes, valid chars, idle poses, unused palette keys
const EXPECTED = {
  worker: [18, 18, 1], callow: [18, 18, 1], soldier: [22, 22, 1], queen: [30, 30, 1],
  rival_worker: [18, 18, 1], rival_soldier: [22, 22, 1], beetle: [22, 22, 1],
  alate: [26, 26, 1], leafcutter_worker: [18, 18, 1], fire_worker: [18, 18, 1], worm: [18, 18, 1],
  spider: [26, 26, 1], leafcutter_soldier: [22, 22, 1], fire_soldier: [22, 22, 1],
  leafcutter_queen: [30, 30, 1], fire_queen: [30, 30, 1],
  seed: [6, 6], berry: [6, 6], dirt: [6, 6], egg: [6, 6], larva: [6, 6], pupa: [6, 8],
  corpse: [8, 6], waste: [6, 6], fungus: [6, 6],
  entrance: [18, 18], entrance_plugged: [18, 18], rival_entrance: [18, 18],
  aphid: [8, 6], honeydew: [6, 6], meat: [8, 8], leaf: [8, 6],
  fungus_garden: [8, 8], cactus_fruit: [8, 8], root: [6, 6],
  antlion_pit: [18, 18], web: [18, 18]
};

const NEED_IDLE = [
  'worker', 'callow', 'soldier', 'queen',
  'leafcutter_worker', 'leafcutter_soldier', 'leafcutter_queen',
  'fire_worker', 'fire_soldier', 'fire_queen',
  'rival_worker', 'rival_soldier'
];

const usedKeys = new Set();
const opCount = f => f.join('').replace(/\./g, '').length;
const bodyCount = f => f.join('').replace(/[.kN]/g, '').length;
const enclosedHoles = f => {
  const h = f.length, w = f[0].length, out = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (f[y][x] === '.' && f[y][x - 1] !== '.' && f[y][x + 1] !== '.' && f[y - 1][x] !== '.' && f[y + 1][x] !== '.') {
        out.push(`(${x},${y})`);
      }
    }
  }
  return out;
};

console.log('\n=== DIRECTIONAL SPRITE MASS, PROPORTION & IDLE AUDIT ===');
for (const [k, [ew, eh, isDir]] of Object.entries(EXPECTED)) {
  const sp = pack.sprites[k];
  if (!sp) { errors.push(`Missing sprite: ${k}`); continue; }
  if (sp.w !== ew || sp.h !== eh) errors.push(`${k}: size ${sp.w}x${sp.h}, expected ${ew}x${eh}`);
  const fams = isDir ? [['e', sp.e], ['se', sp.se]] : [['frames', sp.frames]];
  if (isDir && (sp.idle || NEED_IDLE.includes(k))) {
    fams.push(['idle', sp.idle], ['idle_se', sp.idle_se]);
  }
  for (const [fam, list] of fams) {
    if (!Array.isArray(list) || !list.length) { errors.push(`${k}.${fam}: missing frames`); continue; }
    if ((fam === 'idle' || fam === 'idle_se') && list.length > 2) {
      errors.push(`${k}.${fam}: ${list.length} frames > max 2`);
    }
    list.forEach((fr, idx) => {
      if (fr.length !== eh) errors.push(`${k}.${fam}[${idx}]: ${fr.length} rows != ${eh}`);
      fr.forEach((row, ry) => {
        if ([...row].length !== ew) errors.push(`${k}.${fam}[${idx}] r${ry}: len ${[...row].length} != ${ew}`);
        for (const ch of row) {
          if (ch === '.') continue;
          usedKeys.add(ch);
          if (!PALETTE[ch]) errors.push(`${k}.${fam}[${idx}] r${ry}: unknown char "${ch}"`);
        }
      });
    });
  }
  if (isDir) {
    const eo = opCount(sp.e[0]), seo = opCount(sp.se[0]);
    const eb = bodyCount(sp.e[0]), seb = bodyCount(sp.se[0]);
    const rOp = seo / eo, rBody = seb / eb;
    const hE = enclosedHoles(sp.e[0]), hSE = enclosedHoles(sp.se[0]);
    const idleTag = sp.idle ? `idle:${sp.idle.length}f/${sp.idle_se?.length || 0}f` : 'no-idle';
    console.log(
      `${k.padEnd(20)} op e=${String(eo).padStart(3)} se=${String(seo).padStart(3)} (${(rOp * 100).toFixed(0)}%) | ` +
      `body e=${String(eb).padStart(3)} se=${String(seb).padStart(3)} (${(rBody * 100).toFixed(0)}%) | ` +
      `holes e:${hE.length ? hE.join(',') : '-'} se:${hSE.length ? hSE.join(',') : '-'} | ${idleTag}`
    );
    if (rOp < 0.85 || rOp > 1.18) warnings.push(`${k}: opaque mass ratio se/e = ${(rOp * 100).toFixed(1)}%`);
    if (rBody < 0.85 || rBody > 1.18) warnings.push(`${k}: body mass ratio se/e = ${(rBody * 100).toFixed(1)}%`);
    if (hE.length) warnings.push(`${k}.e[0] has enclosed holes: ${hE.join(',')}`);
    if (hSE.length) warnings.push(`${k}.se[0] has enclosed holes: ${hSE.join(',')}`);
    // Verify idle frames are vertically symmetric (e) and diagonally symmetric (se)
    if (sp.idle) {
      sp.idle.forEach((fr, idx) => {
        for (let y = 0; y < eh; y++) {
          if (fr[y] !== fr[eh - 1 - y]) warnings.push(`${k}.idle[${idx}] not vertically symmetric at row ${y}`);
        }
      });
    }
    if (sp.idle_se) {
      sp.idle_se.forEach((fr, idx) => {
        for (let y = 0; y < eh; y++) {
          for (let x = y + 1; x < ew; x++) {
            if (fr[y][x] !== fr[x][y]) {
              warnings.push(`${k}.idle_se[${idx}] not diagonally symmetric at (${x},${y})`);
              break;
            }
          }
        }
      });
    }
  }
}

// 3. Unused palette keys
const unused = palKeys.filter(k => !usedKeys.has(k));
if (unused.length) warnings.push(`Unused palette keys: ${unused.join(', ')}`);

// 4. Shared item silhouettes check + web transparency check
const silMap = {};
for (const [k, sp] of Object.entries(ITEM_SPRITES)) {
  const s = sp.frames[0].map(r => r.replace(/[^.]/g, '#')).join('/');
  (silMap[s] = silMap[s] || []).push(k);
}
console.log('\n=== ITEM SILHOUETTE & TRANSPARENCY AUDIT ===');
let sharedCount = 0;
for (const [s, ks] of Object.entries(silMap)) {
  const nonEnt = ks.filter(x => !x.includes('entrance'));
  if (nonEnt.length > 1) {
    errors.push(`Shared item silhouette: ${nonEnt.join(', ')}`);
    sharedCount++;
  }
}
if (!sharedCount) console.log('All non-entrance items have 100% unique silhouettes!');
const webOp = opCount(ITEM_SPRITES.web.frames[0]);
const webPct = (100 * (1 - webOp / (18 * 18))).toFixed(1);
console.log(`web transparency: ${webPct}% transparent (${webOp} / 324 strand pixels)`);
if (webOp > 130) warnings.push(`web has too many opaque pixels (${webOp}/324); should be mostly transparent`);

// 5. Sound check against brief + v1.3 contract limits
console.log('\n=== SOUND AUDIT ===');
const SOUND_LIMITS = {
  dig: { durMax: 0.08, volMax: 0.15 },
  pick: { durMax: 0.04, volMax: 0.08 },
  drop: { durMax: 0.08, volMax: 0.15 },
  store: { volMax: 0.12 },
  enter: { volMax: 0.05 },
  exit: { volMax: 0.05 },
  eat: { volMax: 0.10 },
  rain: { durAbout: 1.5 },
  place: { volMax: 0.12 },
  flip: { durAbout: 0.25 },
  skirmish: { durMax: 0.10, volMax: 0.15 },
  speed: { volMax: 0.09 },
  carve: { durMax: 0.10 },
  cavein: { durAbout: 0.25 },
  milk: { volMax: 0.10 },
  snip: { durMax: 0.05, volMax: 0.12 },
  raid: { durAbout: 0.40 },
  collapse: { durAbout: 0.40 },
  fightStart: { volMax: 0.12 },
  milestone: { volMax: 0.15 },
  warning: { volMax: 0.15 }
};
const soundKeys = Object.keys(SOUNDS);
console.log(`Sounds defined: ${soundKeys.length} / 34`);
if (soundKeys.length !== 34) errors.push(`Expected 34 sounds, got ${soundKeys.length}`);
for (const [ev, def] of Object.entries(SOUNDS)) {
  const L = Array.isArray(def) ? def : [def];
  let maxEnd = 0, maxVol = 0;
  for (const r of L) {
    const end = (r.delay || 0) + (r.repeat || 1) * r.dur + ((r.repeat || 1) - 1) * (r.gap || 0);
    maxEnd = Math.max(maxEnd, end);
    maxVol = Math.max(maxVol, r.vol);
    if ((r.wave === 'square' || r.wave === 'sawtooth') && !r.lowpass) {
      warnings.push(`sounds.${ev}: unfiltered ${r.wave}`);
    }
  }
  const lim = SOUND_LIMITS[ev] || {};
  if (lim.durMax && maxEnd > lim.durMax) errors.push(`sounds.${ev}: dur ${maxEnd.toFixed(3)}s > ${lim.durMax}s`);
  if (lim.durAbout && Math.abs(maxEnd - lim.durAbout) / lim.durAbout > 0.25) warnings.push(`sounds.${ev}: dur ${maxEnd.toFixed(3)}s vs ~${lim.durAbout}s`);
  if (lim.volMax && maxVol > lim.volMax) errors.push(`sounds.${ev}: vol ${maxVol} > ${lim.volMax}`);
}

// 6. Ambience check against v1.3 contract
console.log('\n=== AMBIENCE AUDIT ===');
const AMB_EXPECTED = ['forest', 'desert', 'jungle', 'underground', 'rain', 'night'];
for (const k of AMB_EXPECTED) {
  const bed = AMBIENCE[k];
  if (!bed) { errors.push(`Missing ambience bed: ${k}`); continue; }
  const layers = bed.layers || [];
  const chirps = bed.chirps || [];
  if (layers.length < 1 || layers.length > 4) errors.push(`ambience.${k}: ${layers.length} layers (need 1..4)`);
  if (chirps.length > 6) errors.push(`ambience.${k}: ${chirps.length} chirps (max 6)`);
  let totalVol = 0;
  layers.forEach((l, i) => {
    totalVol += l.vol;
    if (l.vol > 0.2) errors.push(`ambience.${k}.layers[${i}]: vol ${l.vol} > 0.2`);
    if (l.lfo && l.lfo.rate >= 0.5) warnings.push(`ambience.${k}.layers[${i}]: fast LFO rate ${l.lfo.rate} Hz`);
    if ((l.wave === 'square' || l.wave === 'sawtooth') && !l.lowpass) warnings.push(`ambience.${k}.layers[${i}]: unfiltered ${l.wave}`);
  });
  chirps.forEach((c, i) => {
    if (!Array.isArray(c.every) || c.every.length !== 2 || c.every[0] > c.every[1]) {
      errors.push(`ambience.${k}.chirps[${i}]: invalid every ${JSON.stringify(c.every)}`);
    }
  });
  console.log(`${k.padEnd(13)} layers=${layers.length} (sum vol=${totalVol.toFixed(3)}) | chirps=${chirps.length}`);
}

console.log('\nErrors:', errors.length ? errors : 'none');
console.log('Warnings:', warnings.length ? warnings : 'none');

fs.writeFileSync(outPath, JSON.stringify(pack, null, 1) + '\n', 'utf8');
console.log(`\nWrote ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
if (errors.length) process.exit(1);
