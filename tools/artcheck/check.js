// Usage: node tools/artcheck/check.js <assets.json> [--draw]
// Validates antsim-assets/1..4 packs:
//   - v1..3: res 1..4, up to 32/64 single-char palette colours, 1..4 walk/item frames, 1..2 idle frames
//   - v4:    res 1..8, unlimited palette + palWidth 1|2 (".."/"  " transparent), up to 8 walk/item frames,
//            up to 4 idle frames, PNG/WebP "sheets" with IHDR bounds check, "dirs" (8 or 16 explicit directions),
//            "style": "pixel"|"smooth", "rotate": "8dir"|"smooth"
//   - Derived sprites via {"derive": base, "remap": {...}}, all 58 v1.7 sprites.
const fs = require('fs');
const path = require('path');

const packPath = process.argv[2];
if (!packPath) {
  console.error('Usage: node tools/artcheck/check.js <assets.json> [--draw]');
  process.exit(2);
}

const p = JSON.parse(fs.readFileSync(packPath, 'utf8'));
const DRAW = process.argv.includes('--draw');
const errs = [];

const VALID_FORMATS = ['antsim-assets/1', 'antsim-assets/2', 'antsim-assets/3', 'antsim-assets/4'];
if (p.format && !VALID_FORMATS.includes(p.format)) {
  errs.push(`format: "${p.format}" (expected "antsim-assets/3" or "antsim-assets/4")`);
}
const isV4 = p.format === 'antsim-assets/4';

const maxRes = isV4 ? 8 : 4;
const rawRes = p.res == null ? 1 : p.res;
const resInt = rawRes | 0;
if (!(Number.isInteger(rawRes) && resInt >= 1 && resInt <= maxRes)) {
  errs.push(`res: must be a whole number from 1 to ${maxRes} (got ${JSON.stringify(p.res)})`);
}
const R = resInt >= 1 && resInt <= maxRes ? resInt : 1;
const MAXP = isV4 ? Infinity : (R > 1 ? 64 : 32);
const MAX_WALK = isV4 ? 8 : 4;
const MAX_IDLE = isV4 ? 4 : 2;

if (p.style != null && p.style !== 'pixel' && p.style !== 'smooth') {
  errs.push(`style: must be "pixel" or "smooth" (got ${JSON.stringify(p.style)})`);
}

let palWidth = 1;
if (p.palWidth != null) {
  if (!isV4 && p.palWidth !== 1) {
    errs.push(`palWidth: ${JSON.stringify(p.palWidth)} requires "antsim-assets/4"`);
  } else if (p.palWidth !== 1 && p.palWidth !== 2) {
    errs.push(`palWidth: must be 1 or 2 (got ${JSON.stringify(p.palWidth)})`);
  } else {
    palWidth = p.palWidth;
  }
}
const DOT_TOK = '.'.repeat(palWidth);
const SPC_TOK = ' '.repeat(palWidth);

const splitTokens = row => {
  const chars = [...String(row)];
  if (palWidth === 1) return chars;
  const out = [];
  for (let i = 0; i < chars.length; i += palWidth) {
    out.push(chars.slice(i, i + palWidth).join(''));
  }
  return out;
};

// Base sizes at res 1 (multiplied by R for res-N packs); 3rd element = 1 for directional ("e"/"se"/"dirs") sprites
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

// -------------------- Sheet Validation (v4) --------------------

function parsePngDimensions(buf) {
  if (!buf || buf.length < 24) return null;
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) if (buf[i] !== sig[i]) return null;
  if (buf.readUInt32BE(8) !== 13 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (!(width > 0 && height > 0)) return null;
  return { width, height, kind: 'png' };
}

function parseWebpDimensions(buf) {
  if (!buf || buf.length < 16) return null;
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8 ' && buf.length >= 30 && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return width > 0 && height > 0 ? { width, height, kind: 'webp' } : null;
  }
  if (chunk === 'VP8L' && buf.length >= 25 && buf[20] === 0x2f) {
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >>> 14) & 0x3fff) + 1;
    return width > 0 && height > 0 ? { width, height, kind: 'webp' } : null;
  }
  if (chunk === 'VP8X' && buf.length >= 30) {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return width > 0 && height > 0 ? { width, height, kind: 'webp' } : null;
  }
  return null;
}

const sheetMeta = {};
if (p.sheets != null) {
  if (!isV4) errs.push('sheets: requires format "antsim-assets/4"');
  if (typeof p.sheets !== 'object' || Array.isArray(p.sheets)) {
    errs.push('sheets: must be an object mapping sheet names to { src, smooth? }');
  } else {
    const packDir = path.dirname(path.resolve(packPath));
    for (const [name, def] of Object.entries(p.sheets)) {
      if (!def || typeof def !== 'object' || Array.isArray(def)) {
        errs.push(`sheets.${name}: must be an object with a "src" string`);
        continue;
      }
      if (def.smooth != null && typeof def.smooth !== 'boolean') {
        errs.push(`sheets.${name}.smooth: must be a boolean`);
      }
      if (typeof def.src !== 'string' || !def.src.trim()) {
        errs.push(`sheets.${name}.src: must be a non-empty string`);
        continue;
      }
      const src = def.src.trim();
      const dataMatch = /^data:image\/(png|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(src);
      if (dataMatch) {
        const mime = dataMatch[1].toLowerCase();
        const b64 = dataMatch[2].replace(/\s+/g, '');
        const buf = Buffer.from(b64, 'base64');
        const dims = mime === 'png' ? parsePngDimensions(buf) : parseWebpDimensions(buf);
        if (!dims) {
          errs.push(`sheets.${name}: invalid ${mime.toUpperCase()} data URL header`);
          sheetMeta[name] = { width: null, height: null };
        } else {
          sheetMeta[name] = dims;
        }
      } else if (src.startsWith('data:')) {
        errs.push(`sheets.${name}.src: data URL must be image/png or image/webp base64`);
      } else if (/^[a-z][a-z0-9+.-]*:/i.test(src)) {
        errs.push(`sheets.${name}.src: must be a data:image/(png|webp);base64 URL or relative path (got "${src.slice(0, 48)}")`);
      } else if (!/\.(png|webp)$/i.test(src.split('?')[0].split('#')[0])) {
        errs.push(`sheets.${name}.src: relative sheet path must end in .png or .webp (got "${src}")`);
      } else {
        const cleanRel = src.split('?')[0].split('#')[0];
        const full = path.resolve(packDir, cleanRel);
        if (fs.existsSync(full)) {
          const buf = fs.readFileSync(full);
          const dims = /\.png$/i.test(cleanRel) ? parsePngDimensions(buf) : parseWebpDimensions(buf);
          if (!dims) {
            errs.push(`sheets.${name}: file "${cleanRel}" has invalid image header`);
            sheetMeta[name] = { width: null, height: null };
          } else {
            sheetMeta[name] = dims;
          }
        } else {
          sheetMeta[name] = { width: null, height: null, external: cleanRel };
        }
      }
    }
  }
}

// -------------------- Palette Validation --------------------

const pal = p.palette || {};
const palKeys = Object.keys(pal).filter(k => k !== DOT_TOK && k !== SPC_TOK);
if (palKeys.length > MAXP) errs.push(`palette has ${palKeys.length} colours (max ${MAXP} at res ${R})`);
for (const [k, v] of Object.entries(pal)) {
  if ([...k].length !== palWidth) {
    errs.push(`palette key "${k}" must be ${palWidth === 1 ? 'a single character' : `${palWidth} characters (palWidth ${palWidth})`}`);
  }
  if (k === DOT_TOK || k === SPC_TOK) continue;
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

const maxPLabel = Number.isFinite(MAXP) ? `max ${MAXP}` : 'unlimited';
console.log(`format: ${p.format || 'unspecified'}, palette size: ${palKeys.length} (${maxPLabel}, palWidth ${palWidth}, res ${R})`);
if (Object.keys(sheetMeta).length) {
  console.log('sheets:', Object.entries(sheetMeta).map(([k, m]) => `${k}:${m.width && m.height ? `${m.width}x${m.height}` : 'external'}`).join(', '));
}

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
  if (base.sheet != null) {
    errs.push(`sprites.${key}: cannot derive/remap from sheet sprite "${def.derive}"`);
    continue;
  }
  const rm = def.remap && typeof def.remap === 'object' ? def.remap : {};
  if (Object.keys(rm).some(k => [...k].length !== palWidth || [...String(rm[k])].length !== palWidth)) {
    errs.push(`sprites.${key}: remap keys and values must be ${palWidth}-character palette tokens`);
    continue;
  }
  const sw = rows => Array.isArray(rows) ? rows.map(r => splitTokens(r).map(tok => rm[tok] ?? tok).join('')) : rows;
  const out = { w: base.w, h: base.h, _derivedFrom: def.derive };
  if (def.rotate != null) out.rotate = def.rotate;
  else if (base.rotate != null) out.rotate = base.rotate;
  for (const f of ['e', 'se', 'idle', 'idle_se', 'frames']) {
    if (Array.isArray(base[f])) out[f] = base[f].map(sw);
  }
  if (Array.isArray(base.dirs)) {
    out.dirs = base.dirs.map(dirFrames => Array.isArray(dirFrames) ? dirFrames.map(sw) : dirFrames);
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
  const out = [];
  if (Array.isArray(d.dirs)) {
    d.dirs.forEach((dirFrames, di) => {
      if (Array.isArray(dirFrames)) {
        dirFrames.forEach((f, fi) => out.push([`d${di}_${fi}`, f]));
      }
    });
  }
  if (Array.isArray(d.e)) d.e.forEach((f, i) => out.push(['e' + i, f]));
  if (Array.isArray(d.se)) d.se.forEach((f, i) => out.push(['se' + i, f]));
  if (Array.isArray(d.idle)) d.idle.forEach((f, i) => out.push(['idle' + i, f]));
  if (Array.isArray(d.idle_se)) d.idle_se.forEach((f, i) => out.push(['idle_se' + i, f]));
  if (Array.isArray(d.frames)) d.frames.forEach((f, i) => out.push(['f' + i, f]));
  return out;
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
  if (d.rotate != null && d.rotate !== '8dir' && d.rotate !== 'smooth') {
    errs.push(`${k}.rotate: must be "8dir" or "smooth" (got ${JSON.stringify(d.rotate)})`);
  }

  const isSheet = d.sheet != null;
  let shInfo = null;
  if (isSheet) {
    if (!isV4) errs.push(`${k}.sheet: requires format "antsim-assets/4"`);
    if (typeof d.sheet !== 'string' || !sheetMeta[d.sheet]) {
      errs.push(`${k}.sheet: unknown sheet "${d.sheet}"`);
    } else {
      shInfo = sheetMeta[d.sheet];
    }
  }

  if (spec[2]) {
    if (d.dirs != null) {
      if (!isV4) errs.push(`${k}.dirs: requires format "antsim-assets/4"`);
      if (!Array.isArray(d.dirs) || (d.dirs.length !== 8 && d.dirs.length !== 16)) {
        errs.push(`${k}.dirs: must be an array of 8 or 16 direction frame lists`);
      } else {
        d.dirs.forEach((dl, di) => {
          if (!Array.isArray(dl) || !dl.length) errs.push(`${k}.dirs[${di}]: must have at least 1 frame`);
          else if (dl.length > MAX_WALK) errs.push(`${k}.dirs[${di}]: ${dl.length} frames > max ${MAX_WALK}`);
        });
      }
      if (d.e != null && (!Array.isArray(d.e) || d.e.length < 1 || d.e.length > MAX_WALK)) {
        errs.push(`${k}.e: must have 1..${MAX_WALK} frames`);
      }
      if (d.se != null && (!Array.isArray(d.se) || d.se.length < 1 || d.se.length > MAX_WALK)) {
        errs.push(`${k}.se: must have 1..${MAX_WALK} frames`);
      }
    } else {
      if (!Array.isArray(d.e) || !d.e.length) errs.push(`${k}: directional but no "e"`);
      else if (d.e.length > MAX_WALK) errs.push(`${k}.e: ${d.e.length} frames > max ${MAX_WALK}`);
      if (d.se != null) {
        if (!Array.isArray(d.se) || !d.se.length) errs.push(`${k}: "se" must be a non-empty array`);
        else if (d.se.length > MAX_WALK) errs.push(`${k}.se: ${d.se.length} frames > max ${MAX_WALK}`);
      } else if (!(isV4 && d.rotate === 'smooth')) {
        errs.push(`${k}: no "se"`);
      }
    }
    if (d.idle != null && (!Array.isArray(d.idle) || d.idle.length < 1 || d.idle.length > MAX_IDLE)) {
      errs.push(`${k}.idle: must have 1 to ${MAX_IDLE} frames`);
    }
    if (d.idle_se != null) {
      if (!d.idle) errs.push(`${k}.idle_se: supplied without "idle"`);
      if (!Array.isArray(d.idle_se) || d.idle_se.length < 1 || d.idle_se.length > MAX_IDLE) {
        errs.push(`${k}.idle_se: must have 1 to ${MAX_IDLE} frames`);
      }
    }
  } else {
    if (!Array.isArray(d.frames) || !d.frames.length) errs.push(`${k}: needs "frames"`);
    else if (d.frames.length > MAX_WALK) errs.push(`${k}.frames: ${d.frames.length} frames > max ${MAX_WALK}`);
  }

  for (const [n, f] of frames(k, d)) {
    if (isSheet) {
      if (!Array.isArray(f) || (f.length !== 2 && f.length !== 4)) {
        errs.push(`${k}.${n}: sheet frame must be [sx, sy] or [sx, sy, sw, sh]`);
        continue;
      }
      const sx = f[0], sy = f[1];
      const sw = f.length === 4 ? f[2] : d.w;
      const sh = f.length === 4 ? f[3] : d.h;
      if (!Number.isInteger(sx) || !Number.isInteger(sy) || sx < 0 || sy < 0) {
        errs.push(`${k}.${n}: sheet coords [${sx}, ${sy}] must be non-negative integers`);
        continue;
      }
      if (!Number.isInteger(sw) || !Number.isInteger(sh) || sw <= 0 || sh <= 0) {
        errs.push(`${k}.${n}: sheet rect size ${sw}x${sh} must be positive integers`);
        continue;
      }
      if (shInfo && shInfo.width && shInfo.height) {
        if (sx + sw > shInfo.width || sy + sh > shInfo.height) {
          errs.push(`${k}.${n}: rect [${sx},${sy},${sw},${sh}] exceeds sheet "${d.sheet}" (${shInfo.width}x${shInfo.height})`);
        }
      }
    } else {
      if (!Array.isArray(f) || f.length !== d.h) {
        errs.push(`${k}.${n}: ${Array.isArray(f) ? f.length : 0} rows != ${d.h}`);
        continue;
      }
      f.forEach((r, y) => {
        const chars = [...String(r)];
        if (chars.length !== d.w * palWidth) {
          errs.push(`${k}.${n} row${y + 1}: len ${chars.length} != ${d.w * palWidth}`);
        }
        const toks = splitTokens(r);
        for (const c of toks) {
          if (c === DOT_TOK || c === SPC_TOK) continue;
          used.add(c);
          if (!pal[c]) errs.push(`${k}.${n}: unknown ${palWidth === 1 ? 'char' : 'token'} "${c}"`);
        }
      });
    }
  }
}

for (const k of Object.keys(rawS)) {
  if (!ALL_SPECS[k]) errs.push(`unknown sprite ${k}`);
}

const sheetSprCount = Object.values(S).filter(d => d && d.sheet != null).length;
console.log(`sprites checked: ${Object.keys(S).length} / ${Object.keys(ALL_SPECS).length} (${Object.values(S).filter(d => d && d._derivedFrom).length} derived, ${sheetSprCount} sheet-backed)`);
console.log('errors:', errs.length ? errs : 'none');
console.log('unused palette keys:', palKeys.filter(c => !used.has(c)).join(' ') || 'none');
console.log('optional missing:', Object.keys(OPT).filter(k => !S[k]).map(k => `${k} -> ${fallback[k]}`).join('; ') || 'none');
console.log(`multi-frame items (2-${MAX_WALK} frames):`, Object.entries(S).filter(([, d]) => d && d.frames && d.frames.length > 1).map(([k, d]) => k + ':' + d.frames.length).join(' ') || 'none');

// Contrast of silhouette-edge pixels (pixel-map sprites only)
const pixelSprites = Object.entries(S).filter(([, d]) => d && d.sheet == null);
if (pixelSprites.length) {
  console.log('\nEDGE CONTRAST (median WCAG ratio of silhouette-edge pixels vs bg; * = <1.6, i.e. edge nearly vanishes)');
  const bgk = Object.keys(BG);
  for (const [k, d] of pixelSprites) {
    const f = (d.dirs && d.dirs[0] && d.dirs[0][0]) || (d.e && d.e[0]) || (d.frames && d.frames[0]);
    if (!Array.isArray(f) || !f.length) continue;
    const grid = f.map(splitTokens);
    const edge = [];
    for (let y = 0; y < d.h; y++) {
      for (let x = 0; x < d.w; x++) {
        const c = grid[y] && grid[y][x];
        if (!c || c === DOT_TOK || c === SPC_TOK || !pal[c]) continue;
        const t = (xx, yy) => xx < 0 || yy < 0 || xx >= d.w || yy >= d.h || !grid[yy] || grid[yy][xx] === DOT_TOK || grid[yy][xx] === SPC_TOK;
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
}

// Frame differences
console.log('\nFRAME DIFFS');
for (const [k, d] of Object.entries(S)) {
  if (!d) continue;
  for (const fam of ['e', 'se', 'idle', 'idle_se', 'frames']) {
    const L = d[fam];
    if (!Array.isArray(L) || L.length < 2) continue;
    if (d.sheet != null) {
      const sameCoord = JSON.stringify(L[0]) === JSON.stringify(L[1]);
      console.log(`${k}.${fam}: ${L.length} sheet frames, f0 ${sameCoord ? '==' : '!='} f1 (${JSON.stringify(L[0])} vs ${JSON.stringify(L[1])})`);
      continue;
    }
    let n = 0;
    const g0 = L[0].map(splitTokens);
    const g1 = L[1].map(splitTokens);
    for (let y = 0; y < d.h; y++) {
      for (let x = 0; x < d.w; x++) {
        if ((g0[y] && g0[y][x]) !== (g1[y] && g1[y][x])) n++;
      }
    }
    console.log(`${k}.${fam}: ${L.length} frames, f0 vs f1 differ in ${n} px`);
  }
}

if (DRAW) {
  const rot = f => {
    const g = f.map(splitTokens);
    const h = g.length, w = g[0].length, o = [];
    for (let x = 0; x < w; x++) {
      let s = '';
      for (let y = h - 1; y >= 0; y--) s += g[y][x];
      o.push(s);
    }
    return o;
  };
  for (const [k, d] of Object.entries(S)) {
    if (!d) continue;
    if (d.sheet != null) {
      console.log(`\n== ${k} ${d.w}x${d.h} (sheet "${d.sheet}", skipped ASCII dump)`);
      continue;
    }
    if (d.w > 40) { console.log(`\n== ${k} ${d.w}x${d.h} (${(d.frames || []).length} frames, skipped ASCII dump >40w)`); continue; }
    console.log(`\n== ${k} ${d.w}x${d.h}`);
    const fsList = d.e
      ? [['e0', d.e[0]], ['e1', d.e[1]], ['se0', d.se && d.se[0]], ['se1', d.se && d.se[1]], ['sw(se0 rot)', d.se && rot(d.se[0])]]
      : (d.frames || []).map((f, i) => ['f' + i, f]);
    const ok = fsList.filter(x => x[1]);
    console.log(ok.map(x => x[0].padEnd(d.w * 2 + 3)).join(''));
    for (let y = 0; y < Math.max(d.w, d.h); y++) {
      console.log(ok.map(([, f]) => splitTokens(f[y] || '').map(c => (c === DOT_TOK || c === SPC_TOK) ? '  ' : (palWidth === 1 ? c + c : c)).join('').padEnd(d.w * 2) + ' | ').join(''));
    }
  }
}

if (errs.length) process.exit(1);
