// Usage: node tools/artcheck/check.js <assets.json> [--draw]
// Validates antsim-assets/3 packs (res 1..4, up to 64 palette colours at res > 1,
// derived sprites via {"derive": base, "remap": {...}}, all 58 v1.7 sprites, and idle/idle_se frames).
const fs = require('fs');

const p = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const DRAW = process.argv.includes('--draw');
const errs = [];

if (p.format && !['antsim-assets/1', 'antsim-assets/2', 'antsim-assets/3'].includes(p.format)) {
  errs.push(`format: "${p.format}" (expected "antsim-assets/3")`);
}

const rawRes = p.res == null ? 1 : p.res;
const resInt = rawRes | 0;
if (!(Number.isInteger(rawRes) && resInt >= 1 && resInt <= 4)) {
  errs.push(`res: must be a whole number from 1 to 4 (got ${JSON.stringify(p.res)})`);
}
const R = resInt >= 1 && resInt <= 4 ? resInt : 1;
const MAXP = R > 1 ? 64 : 32;

// Base sizes at res 1 (multiplied by R for res-N packs); 3rd element = 1 for directional ("e"/"se") sprites
const REQ = {
  worker: [9, 9, 1], soldier: [11, 11, 1], queen: [15, 15, 1],
  seed: [3, 3], berry: [3, 3], dirt: [3, 3], egg: [3, 3], larva: [3, 3], pupa: [3, 4],
  corpse: [4, 3], waste: [3, 3], fungus: [3, 3], entrance: [9, 9], entrance_plugged: [9, 9]
};

const OPT = {
  // v1.2 optional castes, creatures & items
  callow: [9, 9, 1], rival_entrance: [9, 9], beetle: [11, 11, 1], alate: [13, 13, 1],
  aphid: [4, 3], honeydew: [3, 3], meat: [4, 4],
  rival_worker: [9, 9, 1], rival_soldier: [11, 11, 1],
  leafcutter_worker: [9, 9, 1], fire_worker: [9, 9, 1], worm: [9, 9, 1],
  leaf: [4, 3], fungus_garden: [4, 4], cactus_fruit: [4, 4], root: [3, 3],
  // v1.3 predators, species castes & surface hazards
  spider: [13, 13, 1], leafcutter_soldier: [11, 11, 1], fire_soldier: [11, 11, 1],
  leafcutter_queen: [15, 15, 1], fire_queen: [15, 15, 1],
  antlion_pit: [9, 9], web: [9, 9],
  // v1.4 surface terrain props
  log: [18, 9], stone: [9, 9], pebbles: [6, 6], twig: [12, 6],
  leaf_litter: [9, 9], mushrooms: [6, 6], grass_tuft: [6, 6],
  // v1.5 underground cross-section features
  buried_stone: [9, 9], boulder: [18, 12], fossil: [9, 9],
  root_mass: [12, 12], grub: [6, 6], clay: [9, 9],
  // v1.6 title banner
  title_art: [96, 48],
  // v1.7 honeypot castes, hanging replete, keeper rally flag, granary sprout, nocturnal firefly
  honeypot_worker: [9, 9, 1], honeypot_soldier: [11, 11, 1], honeypot_queen: [15, 15, 1],
  replete: [9, 9], rally_flag: [6, 9], sprout: [3, 4], firefly: [3, 3]
};

const fallback = {
  callow: 'worker sprite', rival_entrance: 'tinted entrance', beetle: 'placeholder squares',
  alate: 'placeholder squares', aphid: 'placeholder rect', honeydew: 'placeholder square',
  meat: 'placeholder square', rival_worker: 'tinted worker', rival_soldier: 'tinted soldier',
  leafcutter_worker: 'tinted worker', fire_worker: 'tinted worker', worm: 'placeholder squares',
  leaf: 'placeholder square', fungus_garden: 'placeholder square', cactus_fruit: 'placeholder square',
  root: 'placeholder square', spider: 'vector wolf spider', leafcutter_soldier: 'soldier sprite',
  fire_soldier: 'soldier sprite', leafcutter_queen: 'queen sprite', fire_queen: 'queen sprite',
  antlion_pit: 'gradient funnel', web: 'vector silk spokes',
  log: 'procedural prop', stone: 'procedural prop', pebbles: 'procedural prop', twig: 'procedural prop',
  leaf_litter: 'procedural prop', mushrooms: 'procedural prop', grass_tuft: 'procedural prop',
  buried_stone: 'procedural rock', boulder: 'procedural boulder', fossil: 'procedural fossil',
  root_mass: 'procedural roots', grub: 'procedural grub', clay: 'procedural clay',
  title_art: 'procedural title vignette',
  honeypot_worker: 'tinted worker', honeypot_soldier: 'soldier sprite', honeypot_queen: 'queen sprite',
  replete: 'vector hanging replete', rally_flag: 'vector beacon flag', sprout: 'placeholder square',
  firefly: 'glowing dot'
};

const pal = p.palette || {};
const palKeys = Object.keys(pal).filter(k => k !== '.');
if (palKeys.length > MAXP) errs.push(`palette has ${palKeys.length} colours (max ${MAXP} at res ${R})`);
for (const [k, v] of Object.entries(pal)) {
  if ([...k].length !== 1) errs.push(`palette key "${k}" must be a single character`);
  if (k === '.') continue;
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(v))) {
    errs.push(`palette "${k}": "${v}" is not a valid hex colour`);
  }
}

const hexRgba = h => {
  h = String(h || '#000000').replace('#', '');
  if (h.length === 3) h = [...h].map(c => c + c).join('') + 'ff';
  else if (h.length === 6) h += 'ff';
  return [0, 2, 4, 6].map(i => parseInt(h.slice(i, i + 2), 16));
};
const blend = (rgba, bg) => {
  const a = (rgba[3] ?? 255) / 255;
  return [
    rgba[0] * a + bg[0] * (1 - a),
    rgba[1] * a + bg[1] * (1 - a),
    rgba[2] * a + bg[2] * (1 - a)
  ];
};
const lum = ([r, g, b]) => {
  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const cr = (a, b) => {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

console.log(`palette size: ${palKeys.length} (max ${MAXP}, res ${R})`);

// Expand {"derive": base, "remap": {...}} before checking sizes/frames/contrast
const rawS = p.sprites || {};
const S = {};
for (const [key, def] of Object.entries(rawS)) {
  if (!def || typeof def !== 'object' || def.derive == null) {
    S[key] = def;
    continue;
  }
  const base = rawS[def.derive];
  if (!base || typeof base !== 'object' || base.derive != null) {
    errs.push(`sprites.${key}: derive "${def.derive}" must name a non-derived sprite in this pack`);
    continue;
  }
  const rm = def.remap && typeof def.remap === 'object' ? def.remap : {};
  if (Object.keys(rm).some(k => [...k].length !== 1 || [...String(rm[k])].length !== 1)) {
    errs.push(`sprites.${key}: remap keys and values must be single palette characters`);
    continue;
  }
  const sw = rows => Array.isArray(rows) ? rows.map(r => [...String(r)].map(ch => rm[ch] ?? ch).join('')) : rows;
  const out = { w: base.w, h: base.h, _derivedFrom: def.derive };
  for (const f of ['e', 'se', 'idle', 'idle_se', 'frames']) {
    if (Array.isArray(base[f])) out[f] = base[f].map(sw);
  }
  S[key] = out;
}

const BG = {
  moss1: [92, 110, 52], moss2: [62, 128, 44], litter1: [104, 78, 52], litter2: [128, 92, 56], pebble: [122, 120, 116],
  tunnel: [54, 36, 24], chamber: [68, 45, 31], topsoil: [92, 64, 44], loam: [124, 90, 58], clay: [150, 94, 62], sand: [188, 158, 110],
  d_moss: [158, 148, 86], d_litter: [224, 184, 126], d_tunnel: [74, 44, 28], d_chamber: [92, 56, 36], d_clay: [148, 78, 54], d_sand: [218, 186, 134],
  j_moss: [42, 112, 54], j_litter: [68, 52, 36], j_tunnel: [38, 26, 18], j_chamber: [50, 34, 24], j_topsoil: [58, 42, 28]
};

const surfaceOnly = new Set([
  'entrance', 'entrance_plugged', 'rival_entrance', 'beetle', 'aphid', 'alate', 'cactus_fruit', 'leaf',
  'spider', 'antlion_pit', 'web', 'log', 'stone', 'pebbles', 'twig', 'leaf_litter', 'mushrooms', 'grass_tuft',
  'rally_flag', 'firefly', 'title_art'
]);
const underOnly = new Set([
  'worm', 'root', 'egg', 'larva', 'pupa', 'fungus_garden', 'waste',
  'buried_stone', 'boulder', 'fossil', 'root_mass', 'grub', 'clay', 'replete', 'sprout'
]);

function frames(k, d) {
  if (d.e) {
    return [
      ...d.e.map((f, i) => ['e' + i, f]),
      ...(d.se || []).map((f, i) => ['se' + i, f]),
      ...(d.idle || []).map((f, i) => ['idle' + i, f]),
      ...(d.idle_se || []).map((f, i) => ['idle_se' + i, f])
    ];
  }
  return (d.frames || []).map((f, i) => ['f' + i, f]);
}

const ALL_SPECS = { ...REQ, ...OPT };
const used = new Set();

for (const [k, spec] of Object.entries(ALL_SPECS)) {
  const d = S[k];
  if (!d) {
    if (REQ[k]) errs.push(`MISSING REQUIRED ${k}`);
    continue;
  }
  const ew = spec[0] * R, eh = spec[1] * R;
  if (d.w !== ew || d.h !== eh) {
    errs.push(`${k}: size ${d.w}x${d.h}, brief says ${ew}x${eh}${R > 1 ? ` at res ${R}` : ''}`);
  }
  if (spec[2]) {
    if (!Array.isArray(d.e) || !d.e.length) errs.push(`${k}: directional but no "e"`);
    else if (d.e.length > 4) errs.push(`${k}.e: ${d.e.length} frames > max 4`);
    if (!Array.isArray(d.se) || !d.se.length) errs.push(`${k}: no "se"`);
    else if (d.se.length > 4) errs.push(`${k}.se: ${d.se.length} frames > max 4`);
    if (d.idle != null && (!Array.isArray(d.idle) || d.idle.length < 1 || d.idle.length > 2)) {
      errs.push(`${k}.idle: must have 1 or 2 frames`);
    }
    if (d.idle_se != null) {
      if (!d.idle) errs.push(`${k}.idle_se: supplied without "idle"`);
      if (!Array.isArray(d.idle_se) || d.idle_se.length < 1 || d.idle_se.length > 2) {
        errs.push(`${k}.idle_se: must have 1 or 2 frames`);
      }
    }
  } else {
    if (!Array.isArray(d.frames) || !d.frames.length) errs.push(`${k}: needs "frames"`);
    else if (d.frames.length > 4) errs.push(`${k}.frames: ${d.frames.length} frames > max 4`);
  }
  for (const [n, f] of frames(k, d)) {
    if (!Array.isArray(f) || f.length !== d.h) {
      errs.push(`${k}.${n}: ${Array.isArray(f) ? f.length : 0} rows != ${d.h}`);
      continue;
    }
    f.forEach((r, y) => {
      const chars = [...String(r)];
      if (chars.length !== d.w) errs.push(`${k}.${n} row${y + 1}: len ${chars.length} != ${d.w}`);
      for (const c of chars) {
        if (c === '.') continue;
        used.add(c);
        if (!pal[c]) errs.push(`${k}.${n}: unknown char "${c}"`);
      }
    });
  }
}

for (const k of Object.keys(rawS)) {
  if (!ALL_SPECS[k]) errs.push(`unknown sprite ${k}`);
}

console.log(`sprites checked: ${Object.keys(S).length} / ${Object.keys(ALL_SPECS).length} (${Object.values(S).filter(d => d._derivedFrom).length} derived)`);
console.log('errors:', errs.length ? errs : 'none');
console.log('unused palette keys:', palKeys.filter(c => !used.has(c)).join(' ') || 'none');
console.log('optional missing:', Object.keys(OPT).filter(k => !S[k]).map(k => `${k} -> ${fallback[k]}`).join('; ') || 'none');
console.log('multi-frame items (2-4 frames):', Object.entries(S).filter(([, d]) => d.frames && d.frames.length > 1).map(([k, d]) => k + ':' + d.frames.length).join(' ') || 'none');

// Contrast of silhouette-edge pixels (opaque pixel with transparent/out-of-bounds 4-neighbour)
console.log('\nEDGE CONTRAST (median WCAG ratio of silhouette-edge pixels vs bg; * = <1.6, i.e. edge nearly vanishes)');
const bgk = Object.keys(BG);
for (const [k, d] of Object.entries(S)) {
  const f = d.e ? d.e[0] : (d.frames && d.frames[0]);
  if (!f || !f.length) continue;
  const edge = [];
  for (let y = 0; y < d.h; y++) {
    for (let x = 0; x < d.w; x++) {
      const c = f[y][x];
      if (!c || c === '.') continue;
      const t = (xx, yy) => xx < 0 || yy < 0 || xx >= d.w || yy >= d.h || f[yy][xx] === '.';
      if (t(x - 1, y) || t(x + 1, y) || t(x, y - 1) || t(x, y + 1)) edge.push(c);
    }
  }
  if (!edge.length) continue;
  const row = bgk
    .filter(b => !(surfaceOnly.has(k) && /tunnel|chamber|soil|loam|clay|sand/.test(b) && !/litter/.test(b)) && !(underOnly.has(k) && /moss|litter|pebble/.test(b)))
    .map(b => {
      const rs = edge.map(c => cr(blend(hexRgba(pal[c]), BG[b]), BG[b])).sort((a, z) => a - z);
      const m = rs[rs.length >> 1];
      return `${b}:${m.toFixed(1)}${m < 1.6 ? '*' : ''}`;
    });
  const cnt = {};
  edge.forEach(c => { cnt[c] = (cnt[c] || 0) + 1; });
  console.log(`${k.padEnd(20)} edge chars ${JSON.stringify(cnt)}\n   ${row.join(' ')}`);
}

// Frame differences
console.log('\nFRAME DIFFS');
for (const [k, d] of Object.entries(S)) {
  for (const fam of ['e', 'se', 'idle', 'idle_se', 'frames']) {
    const L = d[fam];
    if (!L || L.length < 2) continue;
    let n = 0;
    for (let y = 0; y < d.h; y++) {
      for (let x = 0; x < d.w; x++) {
        if (L[0][y][x] !== L[1][y][x]) n++;
      }
    }
    console.log(`${k}.${fam}: ${L.length} frames, f0 vs f1 differ in ${n} px`);
  }
}

if (DRAW) {
  const rot = f => {
    const h = f.length, w = f[0].length, o = [];
    for (let x = 0; x < w; x++) {
      let s = '';
      for (let y = h - 1; y >= 0; y--) s += f[y][x];
      o.push(s);
    }
    return o;
  };
  for (const [k, d] of Object.entries(S)) {
    if (d.w > 40) { console.log(`\n== ${k} ${d.w}x${d.h} (${(d.frames || []).length} frames, skipped ASCII dump >40w)`); continue; }
    console.log(`\n== ${k} ${d.w}x${d.h}`);
    const fsList = d.e
      ? [['e0', d.e[0]], ['e1', d.e[1]], ['se0', d.se && d.se[0]], ['se1', d.se && d.se[1]], ['sw(se0 rot)', d.se && rot(d.se[0])]]
      : d.frames.map((f, i) => ['f' + i, f]);
    const ok = fsList.filter(x => x[1]);
    console.log(ok.map(x => x[0].padEnd(d.w * 2 + 3)).join(''));
    for (let y = 0; y < Math.max(d.w, d.h); y++) {
      console.log(ok.map(([, f]) => (f[y] || '').split('').map(c => c === '.' ? '  ' : c + c).join('').padEnd(d.w * 2) + ' | ').join(''));
    }
  }
}

if (errs.length) process.exit(1);
